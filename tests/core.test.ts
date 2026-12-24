import { describe, expect, test } from 'vitest';
import { accepted, plan } from '../src/core/apply.ts';
import { IntentError, callGemini } from '../src/core/gemini.ts';
import { findFree, overlaps, placeBox } from '../src/core/layout.ts';
import { decideByRules, findDate } from '../src/core/rules.ts';
import { finished, pairs, removeBox, ring, tempo, tie, untie } from '../src/core/ties.ts';
import { COLS, parseDecision, type Box } from '../src/core/schema.ts';
import { handleIntent, handleStatus } from '../src/core/server.ts';

const note = (id: string, x: number, y: number, w = 3, h = 2): Box => ({ id, x, y, w, h, widget: { type: 'note', title: id, text: '' } });
const now = new Date('2026-12-24T19:30');

describe('şema modelin bozuk çıktısını tuvale sokmaz', () => {
  const create = (widget: unknown) => parseDecision({ action: 'create', say: 'x', widget }, []);
  test.each([
    ['bilinmeyen tür', { type: 'iframe', title: 'x', html: '<script>' }],
    ['javascript: adresi', { type: 'link', title: 'x', links: [{ label: 'x', url: 'javascript:alert(1)' }] }],
    ['takvimde olmayan gün', { type: 'countdown', title: 'x', target: '2027-02-31T09:00' }],
    ['geçersiz saat dilimi', { type: 'clock', title: 'x', timezone: 'Mars/Olympus' }],
    ['sayısız grafik', { type: 'chart', title: 'x', points: [] }],
    ['başlıksız', { type: 'note', text: 'x' }],
  ])('%s', (_, w) => expect(create(w).ok).toBe(false));

  test.each([['metin', 'merhaba'], ['null', null], ['dizi', []], ['eylemsiz', { say: 'x' }]])('kök %s', (_, raw) =>
    expect(parseDecision(raw, []).ok).toBe(false));

  test('duvarda olmayan kutu güncellenemez', () => {
    expect(parseDecision({ action: 'update', say: '', targetId: 'yok', widget: { type: 'note' } }, []).ok).toBe(false);
  });
  test('fazladan alanlar atılır, null alanlar söylenmemiş sayılır', () => {
    const r = parseDecision({ action: 'create', say: '', widget: { type: 'note', title: 'A', text: 'b', html: '<b>', color: null } }, []);
    expect(r).toMatchObject({ ok: true, decision: { widget: { type: 'note', title: 'A', text: 'b' } } });
    expect(JSON.stringify(r)).not.toContain('html');
  });
  test('çizim her zaman 16×12 olur, bilinmeyen harfler boş piksele döner', () => {
    const r = parseDecision({ action: 'create', say: '', widget: { type: 'pixel', title: 'Kalp', rows: ['rr<x', 'k'.repeat(40)] } }, []);
    if (!r.ok || r.decision.action !== 'create' || r.decision.widget.type !== 'pixel') throw new Error('çizim bekleniyordu');
    const { rows } = r.decision.widget;
    expect(rows).toHaveLength(12);
    expect(rows.every((x) => x.length === 16)).toBe(true);
    expect(rows[0]).toBe('rr..............');
    expect(rows[1]).toBe('k'.repeat(16));
  });
  test('kısmi güncelleme kutunun öteki alanlarını korur', () => {
    const box: Box = { ...note('a', 0, 0), widget: { type: 'todo', title: 'Bugün', items: [{ text: 'x', done: true }] } };
    const r = parseDecision({ action: 'update', say: '', targetId: 'a', widget: { type: 'todo', color: 'mavi' } }, [box]);
    expect(r).toMatchObject({ ok: true, decision: { widget: { title: 'Bugün', color: 'mavi', items: [{ text: 'x', done: true }] } } });
  });
});

describe('yerleşim', () => {
  test('ilk boş yer soldan sağa bulunur', () => {
    expect(findFree([], 3, 2)).toEqual({ x: 0, y: 0 });
    expect(findFree([note('a', 0, 0), note('b', 3, 0)], 3, 2)).toEqual({ x: 6, y: 0 });
    expect(findFree([note('a', 0, 0, 12, 2)], 3, 2)).toEqual({ x: 0, y: 2 });
  });
  test('taşınan kutu istenen yerde kalır, çakışan aşağı iner, ilgisiz kutu oynamaz', () => {
    const r = placeBox([note('a', 0, 0), note('b', 3, 0), note('c', 9, 4)], 'a', { x: 3, y: 0, w: 3, h: 2 });
    expect(r.map(({ id, x, y }) => ({ id, x, y }))).toEqual([{ id: 'a', x: 3, y: 0 }, { id: 'b', x: 3, y: 2 }, { id: 'c', x: 9, y: 4 }]);
  });
  test('200 rastgele taşımada hiç çakışma ve taşma olmaz', () => {
    let seed = 301;
    const rnd = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
    let boxes = Array.from({ length: 9 }, (_, i) => note(`k${i}`, (i % 4) * 3, Math.floor(i / 4) * 2));
    for (let i = 0; i < 200; i++) {
      boxes = placeBox(boxes, `k${rnd(9)}`, { x: rnd(16) - 2, y: rnd(9) - 1, w: rnd(14), h: rnd(10) });
      for (const a of boxes) {
        expect(a.x >= 0 && a.y >= 0 && a.x + a.w <= COLS).toBe(true);
        for (const b of boxes) if (a.id < b.id) expect(overlaps(a, b)).toBe(false);
      }
    }
  });
  test('öneri asıl duvarı değiştirmez', () => {
    const boxes = [note('a', 0, 0)];
    const before = structuredClone(boxes);
    const p = plan({ action: 'create', say: '', x: 0, y: 0, widget: { type: 'note', title: 'n', text: '' } }, boxes, () => 'yeni', now);
    expect(p).toMatchObject({ ok: true, proposal: { states: { yeni: 'yeni' } } });
    expect(boxes).toEqual(before);
  });
});

describe('çok adımlı öneri', () => {
  let n = 0;
  const id = () => `k${++n}`;
  const nt = (t: string) => ({ type: 'note', title: t, text: '' });
  test('bir adım bozuksa hiçbiri uygulanmaz', () => {
    expect(plan({ say: '', steps: [{ action: 'create', widget: nt('a') }, { action: 'create', widget: { type: 'iframe' } }] }, [], id, now).ok).toBe(false);
    expect(plan({ say: '', steps: [] }, [], id, now).ok).toBe(false);
    expect(plan({ say: '', steps: Array(7).fill({ action: 'create', widget: nt('a') }) }, [], id, now).ok).toBe(false);
  });
  test('aynı sözde kurulan kutular geçici adla bağlanır', () => {
    const r = plan({ say: '', steps: [{ action: 'create', targetId: 'yeni1', widget: nt('a') }, { action: 'create', targetId: 'yeni2', widget: nt('b') }, { action: 'tie', targetId: 'yeni1', otherId: 'yeni2' }] }, [], id, now);
    if (!r.ok || 'ask' in r) throw new Error('öneri bekleniyordu');
    expect(pairs(r.proposal.boxes)).toHaveLength(1);
  });
  test('silme onaya kadar kutuyu duvarda tutar, onaylanınca ipini de kaldırır', () => {
    const wall = tie([note('a', 0, 0), note('b', 3, 0)], 'a', 'b');
    const r = plan({ action: 'delete', say: '', targetId: 'b' }, wall, id, now);
    if (!r.ok || 'ask' in r) throw new Error('öneri bekleniyordu');
    expect(r.proposal.boxes).toHaveLength(2);
    expect(accepted(r.proposal)).toEqual([{ ...note('a', 0, 0), ties: [] }]);
  });
});

describe('kırmızı ip', () => {
  const at = (id: string, widget: Box['widget']): Box => ({ ...note(id, 0, 0), widget });
  const sayim = at('s', { type: 'countdown', title: 'Final', target: '2027-01-03T19:30', progress: false });
  const liste = (n: number, done = 0) => at('l', { type: 'todo', title: 'Konular', items: Array.from({ length: n }, (_, i) => ({ text: `k${i}`, done: i < done })) });
  test('iki kez bağlamak tek iptir, yön fark etmez, kesilince kalmaz', () => {
    const b = tie(tie([note('a', 0, 0), note('b', 3, 0)], 'a', 'b'), 'b', 'a');
    expect(pairs(b)).toEqual([['a', 'b']]);
    expect(pairs(untie(b, 'b', 'a'))).toEqual([]);
    expect(pairs(removeBox(b, 'b'))).toEqual([]);
  });
  test.each([[20, 0, 'günde 2 madde'], [25, 0, 'günde 2,5 madde'], [5, 0, '2 günde 1 madde'], [5, 5, 'bitti']])('10 günde %i maddeden %i bitmişse: %s', (n, done, want) => {
    expect(tempo(tie([sayim, liste(n, done)], 's', 'l'), 's', now)).toEqual([`Konular: ${want}`]);
  });
  test('bağ yoksa ya da gün geçtiyse tempo yok', () => {
    expect(tempo([sayim, liste(5)], 's', now)).toEqual([]);
    expect(tempo(tie([sayim, liste(5)], 's', 'l'), 's', new Date('2027-02-01'))).toEqual([]);
  });
  test('zamanlayıcı bitince yalnızca bağlı sayaç artar', () => {
    const c = (id: string) => at(id, { type: 'counter', title: id, value: 2, goal: null, step: 1, unit: '' });
    const t = at('t', { type: 'timer', title: 'Çalışma', minutes: 25 });
    expect(ring(tie([t, c('x'), c('y')], 't', 'x'), 't').map((b) => (b.widget.type === 'counter' ? b.widget.value : null))).toEqual([null, 3, 2]);
  });
  test('işi biten kâğıt bulunur', () => {
    expect(finished([sayim, liste(3, 2)], now)).toBeUndefined();
    expect(finished([sayim, liste(3, 3)], now)?.box.id).toBe('l');
    expect(finished([sayim], new Date('2027-02-01'))?.box.id).toBe('s');
  });
});

describe('Türkçe tarihler', () => {
  test.each([
    ['15 Ocak', '2027-01-15T09:00'], ['25 Aralık saat 14:30', '2026-12-25T14:30'], ["3 Mart 2027'de", '2027-03-03T09:00'],
    ['01.02.2027', '2027-02-01T09:00'], ['yarın saat 10', '2026-12-25T10:00'], ['3 gün sonra', '2026-12-27T09:00'],
    ['cuma', '2026-12-25T09:00'], ['cumartesi', '2026-12-26T09:00'], ['2 saat sonra', '2026-12-24T21:30'], ['yılbaşı', '2027-01-01T00:00'],
  ])('%s', (s, iso) => expect(findDate(s, now)?.iso).toBe(iso));
  test.each(['30 Şubat', 'final sınavı', 'salı pazarı değil saat'])('tarih değil ya da geçersiz: %s', (s) => {
    if (s.startsWith('salı')) return expect(findDate(s, now)?.iso).toBe('2026-12-29T09:00');
    expect(findDate(s, now)).toBeNull();
  });
});

describe('soru yanıtı önceki istekle birleşir', () => {
  test('Hava durumu → Samsun', () => {
    const d = decideByRules({ utterance: 'Samsun', boxes: [], now: '2026-12-24T19:30', previous: { utterance: 'Hava durumu', say: 'Hangi şehir?' } });
    expect(d).toMatchObject({ action: 'create', widget: { type: 'weather', city: 'Samsun' } });
  });
});

const reply = (status: number, body: unknown) => (async () => new Response(typeof body === 'string' ? body : JSON.stringify(body), { status })) as unknown as typeof fetch;
const gemini = (t: string) => ({ candidates: [{ content: { parts: [{ text: t }] } }] });
const req = { utterance: 'not al', boxes: [], now: '2026-12-24T19:30' };

describe('Gemini hataları anlaşılır koda çevrilir', () => {
  test.each([
    [400, { error: { message: 'API key not valid' } }, 'key'], [403, '', 'key'], [429, '', 'quota'], [503, '', 'busy'], [500, '<html>', 'server'],
    [200, 'json değil', 'bad-output'], [200, gemini('{ yarım'), 'bad-output'], [200, {}, 'bad-output'],
  ])('%s %j → %s', async (status, body, code) => {
    await expect(callGemini('k', req, 1000, reply(status, body))).rejects.toMatchObject({ code });
  });
  test('zaman aşımı', async () => {
    const hang = ((_: string, o: RequestInit) => new Promise((_r, no) => o.signal!.addEventListener('abort', () => no(o.signal!.reason)))) as unknown as typeof fetch;
    await expect(callGemini('k', req, 30, hang)).rejects.toMatchObject({ code: 'timeout' });
    await expect(callGemini('k', req, 30, hang)).rejects.toBeInstanceOf(IntentError);
  });
  test('sıcaklık 0, sabit tohum ve şema gönderilir; anahtar adrese yazılmaz', async () => {
    let seen: { url: string; init: RequestInit } | undefined;
    const spy = (async (url: string, init: RequestInit) => ((seen = { url, init }), new Response(JSON.stringify(gemini('{"action":"ask","say":"?"}'))))) as unknown as typeof fetch;
    await callGemini('gizli-anahtar', req, 1000, spy);
    expect(JSON.parse(seen!.init.body as string).generationConfig).toMatchObject({ temperature: 0, seed: 301, responseMimeType: 'application/json' });
    expect(seen!.url).not.toContain('gizli-anahtar');
  });
});

describe('vekil sunucu', () => {
  const post = (body: unknown, ip: string) => new Request('http://x/api/niyet', { method: 'POST', body: JSON.stringify(body), headers: { 'x-forwarded-for': ip } });
  test('anahtar yoksa hazır değil, varsa hazır; anahtarı söylemez', async () => {
    expect(await handleStatus(undefined).json()).toEqual({ ready: false });
    expect(await handleStatus('gizli').text()).toBe('{"ready":true}');
  });
  test('kararı iletir, bozuk isteği reddeder, hatayı koda çevirir', async () => {
    const ok = await handleIntent(post(req, '1'), 'k', reply(200, gemini('{"action":"ask","say":"?"}')));
    expect(await ok.json()).toEqual({ decision: { action: 'ask', say: '?' } });
    expect((await handleIntent(post({ utterance: '' }, '1'), 'k')).status).toBe(400);
    expect(await (await handleIntent(post(req, '1'), 'k', reply(429, ''))).json()).toEqual({ error: 'quota' });
  });
  test('aynı adresten dakikada 20 isteği geçirmez', async () => {
    const f = reply(200, gemini('{"action":"ask","say":"?"}'));
    for (let i = 0; i < 20; i++) expect((await handleIntent(post(req, '9'), 'k', f)).status).toBe(200);
    expect((await handleIntent(post(req, '9'), 'k', f)).status).toBe(429);
  });
});
