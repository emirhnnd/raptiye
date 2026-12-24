/**
 * Yerleşik kurallar: yapay zekâ anahtarı olmadan da duvarın çalışmasını sağlar.
 * Çıktısı modelinkiyle aynı biçimdedir ve aynı doğrulamadan (parseDecision) geçer.
 */
import type { IntentRequest } from './prompt.ts';
import { COLS, TYPE_NAME, toLocalIso, type Box, type Color, type Widget, type WidgetType } from './schema.ts';

/** Küçük harfe çevirip Türkçe harfleri sadeleştirir; uzunluk korunur, konumlar özgün metinle eşleşir. */
export function fold(s: string): string {
  const map: Record<string, string> = { ı: 'i', ş: 's', ç: 'c', ğ: 'g', ü: 'u', ö: 'o', â: 'a', î: 'i', û: 'u', '’': "'" };
  return [...s.normalize('NFC').toLocaleLowerCase('tr')].map((c) => map[c] ?? c).join('');
}

const MONTHS = ['ocak', 'subat', 'mart', 'nisan', 'mayis', 'haziran', 'temmuz', 'agustos', 'eylul', 'ekim', 'kasim', 'aralik'];
const DAYS = ['pazar', 'pazartesi', 'sali', 'carsamba', 'persembe', 'cuma', 'cumartesi'];

/** Sözün içindeki tarihi ve kapladığı parçaları bulur. */
export function findDate(text: string, now: Date): { iso: string; rest: string } | null {
  let f = fold(text);
  let rest = text;
  const cut = (m: RegExpMatchArray) => {
    const blank = ' '.repeat(m[0].length);
    f = f.slice(0, m.index!) + blank + f.slice(m.index! + m[0].length);
    rest = rest.slice(0, m.index!) + blank + rest.slice(m.index! + m[0].length);
  };
  const SUFFIX = "(?:'?(?:y?[ae]|d[ae]|t[ae]|[iu]n?|n[iu]n))?";
  let day: Date | null = null;
  let relative = false;
  let m: RegExpMatchArray | null;

  if ((m = f.match(new RegExp(`\\b(\\d{1,2}) (${MONTHS.join('|')})${SUFFIX}(?: (\\d{4})${SUFFIX})?(?![a-z])`)))) {
    day = futureDate(Number(m[1]), MONTHS.indexOf(m[2]!), m[3], now);
  } else if ((m = f.match(/\b(\d{1,2})[./](\d{1,2})(?:[./](\d{4}))\b/))) {
    day = futureDate(Number(m[1]), Number(m[2]) - 1, m[3], now);
  } else if ((m = f.match(/\b(\d+) (dakika|saat|gun|hafta|ay) sonra\w*/))) {
    day = new Date(now);
    const n = Number(m[1]);
    if (m[2] === 'dakika') day.setMinutes(day.getMinutes() + n);
    if (m[2] === 'saat') day.setHours(day.getHours() + n);
    if (m[2] === 'gun') day.setDate(day.getDate() + n);
    if (m[2] === 'hafta') day.setDate(day.getDate() + 7 * n);
    if (m[2] === 'ay') day.setMonth(day.getMonth() + n);
    relative = m[2] === 'dakika' || m[2] === 'saat';
  } else if ((m = f.match(/\byilbasi\w*/))) {
    // Başlıkta "Yılbaşı" sözü kalsın diye metinden çıkarılmaz.
    return { iso: `${now.getFullYear() + 1}-01-01T00:00`, rest };
  } else if ((m = f.match(/\b(bugun|yarin)\w*/))) {
    day = new Date(now);
    if (m[1] === 'yarin') day.setDate(day.getDate() + 1);
  } else if ((m = f.match(new RegExp(`\\b(${[...DAYS].sort((a, b) => b.length - a.length).join('|')})(?: gunu\\w*|y?[ae])?(?![a-z])`)))) {
    day = new Date(now);
    day.setDate(day.getDate() + ((DAYS.indexOf(m[1]!) - day.getDay() + 7) % 7 || 7));
  }
  if (!day || !m) return null;
  cut(m);

  const t = f.match(/\b(?:saat )?(\d{1,2})[:.](\d{2})(?:'?[a-z]+)?\b/) ?? f.match(/\bsaat (\d{1,2})(?:'?[a-z]+)?\b/);
  if (t) {
    day.setHours(Number(t[1]), Number(t[2] ?? 0), 0, 0);
    cut(t);
  } else if (!relative) day.setHours(9, 0, 0, 0);
  return { iso: toLocalIso(day), rest };
}

function futureDate(d: number, month: number, year: string | undefined, now: Date): Date | null {
  const date = new Date(year ? Number(year) : now.getFullYear(), month, d);
  if (date.getDate() !== d) return null;
  if (!year && date.getTime() < new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()) {
    date.setFullYear(date.getFullYear() + 1);
  }
  return date;
}

const FILLER = new Set(
  'bana benim bir yeni lutfen icin koy ekle goster yap olustur ac tut istiyorum olsun kur as hazirla nasil ne kadar kac gun kaldi var bu bugun bugunku yarin yarinki gunluk durumu havasi hava saati saat kacta da de'.split(' '),
);

/** Dolgu sözleri ve kesme işaretli ekleri atıp başlık çıkarır. */
function title(s: string, fallback: string): string {
  const words = s
    .replace(/['’]\p{L}+/gu, '')
    .replace(/[^\p{L}\p{N}\s.-]/gu, ' ')
    .split(/\s+/)
    .filter((w) => w && !FILLER.has(fold(w)) && !/^\d+$/.test(w));
  if (!words.length) return fallback;
  const last = words.length - 1;
  const stem = fold(words[last]!).match(/^(final|vize)/)?.[0];
  words[last] = stem
    ? words[last]!.slice(0, stem.length)
    : words[last]!.replace(/([ıiuü]m)[ıiuü]n$/u, '$1').replace(/([ıiuüae])m[ae]$/u, '$1').replace(/([ıiuü])n[ae]$/u, '$1');
  const t = words.join(' ').slice(0, 60);
  return t[0]!.toLocaleUpperCase('tr') + t.slice(1);
}

const splitItems = (s: string) =>
  s.split(/[,;\n]| ve /).map((x) => x.trim().replace(/[.]$/, '')).filter(Boolean).slice(0, 40);

const afterColon = (s: string) => {
  const i = s.search(/:(?!\/\/|\d{2}\b)/);
  return i < 0 ? '' : s.slice(i + 1).trim();
};

const findPairs = (s: string) =>
  [...s.matchAll(/(\p{L}[\p{L}\d]{0,15})\s*[:=]?\s*(\d+(?:[.,]\d+)?)(?![\d:])/gu)].map((m) => ({
    label: m[1]!,
    value: Number(m[2]!.replace(',', '.')),
  }));

const findLinks = (s: string) =>
  [...s.matchAll(/(?:https?:\/\/)?(?:[\w-]+\.)+[a-z]{2,}(?:\/[^\s,]*)?/gi)].map(([u]) => {
    const url = /^https?:/i.test(u) ? u : `https://${u}`;
    return { url, label: url.replace(/^https?:\/\/(www\.)?/i, '').replace(/\/$/, '').slice(0, 60) };
  });

const ZONES: Record<string, string> = {
  istanbul: 'Europe/Istanbul', ankara: 'Europe/Istanbul', londra: 'Europe/London', berlin: 'Europe/Berlin',
  paris: 'Europe/Paris', roma: 'Europe/Rome', madrid: 'Europe/Madrid', amsterdam: 'Europe/Amsterdam', dublin: 'Europe/Dublin',
  moskova: 'Europe/Moscow', baku: 'Asia/Baku', dubai: 'Asia/Dubai', tokyo: 'Asia/Tokyo', seul: 'Asia/Seoul', pekin: 'Asia/Shanghai',
  'new york': 'America/New_York', 'los angeles': 'America/Los_Angeles', 'san francisco': 'America/Los_Angeles', sidney: 'Australia/Sydney',
};

const COLOR_WORDS: [RegExp, Color][] = [
  [/\bsari\b/, 'sari'], [/\bpembe\b/, 'pembe'], [/\bmavi\b/, 'mavi'], [/\byesil\b/, 'yesil'], [/\bturuncu\b/, 'turuncu'], [/\bbeyaz\b/, 'beyaz'],
];
const findColor = (f: string) => COLOR_WORDS.find(([re]) => re.test(f))?.[1];

const MENTION: Record<WidgetType, RegExp> = {
  pixel: /piksel|\bcizim|\bboya/,
  countdown: /geri say/,
  timer: /zamanlayici|pomodoro/,
  chart: /grafi[kg]/,
  link: /\bbaglanti|\blink/,
  weather: /\bhava\b|\bhavay/,
  counter: /(?<!geri )\bsaya[cg]/,
  todo: /yapilacak|\bliste|\bgorev/,
  clock: /\bsaat(i|e|in|ini)?\b/,
  note: /\bnot(u|a|un|uma|umu)?\b/,
};
const ORDER = Object.keys(MENTION) as WidgetType[];

type Raw = Record<string, unknown>;

export function decideByRules(r: IntentRequest): Raw {
  const text = r.previous && !r.selectedId ? `${r.previous.utterance} ${r.utterance}` : r.utterance;
  // "...; ...", "bir de", "ayrıca" ve satır sonu ayrı isteklerdir.
  const parts = splitParts(text);
  if (parts.length < 2) return decideOne(text, r);
  const steps: Raw[] = [];
  const boxes = [...r.boxes];
  for (const part of parts.slice(0, 6)) {
    const step = decideOne(part, { ...r, boxes });
    // Parça tek başına anlamsızsa noktalı virgül ayraç değil, metnin parçasıdır.
    if (step.action === 'ask') return step.unknown ? decideOne(text, r) : step;
    if (step.action === 'create') {
      step.targetId = `yeni${steps.length + 1}`;
      boxes.push({ id: step.targetId as string, widget: step.widget as Widget, x: 0, y: 0, w: 2, h: 2 });
    }
    steps.push(step);
  }
  return { say: `${steps.length} adımı birlikte hazırladım.`, steps };
}

function splitParts(text: string): string[] {
  const f = fold(text);
  const cuts = [...f.matchAll(/[;\n]|,? (?:bir de|ayrica) /g)];
  let at = 0;
  const out: string[] = [];
  for (const c of cuts) {
    out.push(text.slice(at, c.index));
    at = c.index + c[0].length;
  }
  return [...out, text.slice(at)].map((x) => x.trim()).filter(Boolean);
}

/** Sözde adı ya da türü geçen kutular, söyleniş sırasıyla. */
function mentioned(text: string, boxes: readonly Box[]): Box[] {
  const f = fold(text);
  const hits: { box: Box; at: number }[] = [];
  const add = (box: Box, at: number) => {
    if (at >= 0 && !hits.some((h) => h.box.id === box.id)) hits.push({ box, at });
  };
  for (const b of boxes) if (b.widget.title.length > 2) add(b, f.indexOf(fold(b.widget.title)));
  for (const t of ORDER) {
    const at = f.search(MENTION[t]);
    if (at >= 0 && !hits.some((h) => h.box.widget.type === t)) {
      const b = [...boxes].reverse().find((x) => x.widget.type === t);
      if (b) add(b, at);
    }
  }
  return hits.sort((a, b) => a.at - b.at).map((h) => h.box);
}

function tieBoxes(text: string, r: IntentRequest): Raw | null {
  const f = fold(text);
  const cut = /\bip(i|ini|leri)?\b.*(kes|coz|kopar|kaldir)|bagini (kes|kopar|coz)/.test(f);
  if (!cut && !/\bbagla(?!nti)|\biple\b/.test(f)) return null;
  let found = mentioned(text, r.boxes);
  const selected = r.boxes.find((b) => b.id === r.selectedId);
  if (selected) found = [selected, ...found.filter((b) => b.id !== selected.id)];
  if (found.length < 2 && /birbirine|ikisini|bunlari/.test(f)) found = r.boxes.slice(-2);
  const [a, b] = found;
  if (!a || !b) return { action: 'ask', say: 'Hangi iki kutuyu bağlayayım? Örneğin “geri sayımı listeye bağla”.' };
  const names = `“${a.widget.title}” ile “${b.widget.title}”`;
  return { action: cut ? 'untie' : 'tie', targetId: a.id, otherId: b.id, say: cut ? `${names} arasındaki ipi kestim.` : `${names} arasına ip çektim.` };
}

function decideOne(text: string, r: IntentRequest): Raw {
  const now = new Date(r.now);
  const string = tieBoxes(text, r);
  if (string) return string;
  const target = findTarget(text, r);
  if (target) {
    const edit = editBox(text, target, now);
    if (edit) return edit;
    if (r.selectedId) {
      return { action: 'ask', say: 'Bu kutuda neyi değiştireyim? Örneğin “büyüt”, “sarı yap” ya da “sağa taşı” diyebilirsin.' };
    }
  }
  return createBox(text, now);
}

function findTarget(text: string, r: IntentRequest): Box | undefined {
  if (r.selectedId) return r.boxes.find((b) => b.id === r.selectedId);
  const f = fold(text);
  if (/\b(bir|yeni)\b/.test(f)) return undefined;
  const head = f.split(':')[0]!;
  const type = ORDER.find((t) => MENTION[t].test(head));
  const recent = [...r.boxes].reverse();
  const titled = recent.filter((b) => {
    const t = fold(b.widget.title);
    return t.length > 2 && new RegExp(`(^|[^a-z])${t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`).test(head);
  });
  return titled.find((b) => !type || b.widget.type === type) ?? recent.find((b) => b.widget.type === type);
}

function editBox(text: string, box: Box, now: Date): Raw | null {
  const f = fold(text);
  const w = box.widget;
  const name = `“${w.title}”`;
  const upd = (o: Raw, say: string): Raw => ({ action: 'update', targetId: box.id, say, ...o });
  const set = (patch: Raw, say: string) => upd({ widget: { type: w.type, ...patch } }, say);

  if (w.type === 'countdown' && /ilerleme|cubu[kg]/.test(f)) {
    const off = /kaldir|\bsil|cikar|kapat/.test(f);
    return set({ progress: !off }, off ? 'İlerleme çubuğunu kaldırdım.' : 'Geri sayıma ilerleme çubuğu ekledim.');
  }
  if (w.type === 'clock' && /saniye/.test(f)) return set({ seconds: !/kaldir|gizle|\bsil/.test(f) }, 'Saniye ayarını değiştirdim.');
  if (/\b(sil|siler misin|kaldir|cikar)\b/.test(f)) return { action: 'delete', targetId: box.id, say: `${name} kutusunu duvardan kaldırıyorum.` };

  const rename = f.match(/\b(?:basligi|basligini|adi|adini)\s+(.+?)\s+(?:yap|olsun|olarak|degistir)/);
  if (rename) {
    const at = rename.index! + rename[0].indexOf(rename[1]!);
    return set({ title: text.slice(at, at + rename[1]!.length) }, 'Başlığı değiştirdim.');
  }

  const grow = /buyu[tk]|genislet/.test(f);
  if (grow || /kucu[lk]|daralt/.test(f)) {
    const d = grow ? 1 : -1;
    return upd({ w: Math.min(COLS, Math.max(2, box.w + d)), h: Math.min(8, Math.max(2, box.h + d)) }, `${name} kutusunu ${grow ? 'büyüttüm' : 'küçülttüm'}.`);
  }
  const side = {
    right: /\bsag(a|da|i)?\b/.test(f), left: /\bsol(a|da|u)?\b/.test(f),
    up: /yukari|\bust(e|te|une)?\b|\bbasa\b/.test(f), down: /asagi|\balt(a|ta|ina)?\b/.test(f),
  };
  if ((side.right || side.left || side.up || side.down) && /tasi|kaydir|\bal\b|\bcek\b|\bkoy\b|gotur|gecir/.test(f)) {
    const all = /\ben\b|kose|duvarin/.test(f);
    return upd(
      {
        x: side.right ? (all ? COLS - box.w : Math.min(COLS - box.w, box.x + box.w)) : side.left ? (all ? 0 : Math.max(0, box.x - box.w)) : box.x,
        y: side.up ? (all ? 0 : Math.max(0, box.y - box.h)) : side.down ? box.y + box.h : box.y,
      },
      `${name} kutusunu taşıdım.`,
    );
  }
  const color = findColor(f);
  if (color && /\byap|olsun|renk|rengi|cevir/.test(f)) return set({ color }, 'Rengini değiştirdim.');

  if (w.type === 'pixel' && /temizle|bosalt/.test(f)) return set({ rows: [] }, 'Çizimi temizledim.');

  const num = Number(f.match(/\d+(?:[.,]\d+)?/)?.[0]?.replace(',', '.'));
  if (w.type === 'todo' && /\bekle/.test(f)) {
    const m = f.match(/^(?:.*?\b(?:yapilacak\w*[ae]|liste\w*[ae]|gorev\w*[ae]|buna|buraya)\s+)?(.+?)\s*\bekle\w*\s*$/);
    const raw = afterColon(text) || (m ? text.slice(f.indexOf(m[1]!, m[0].length - m[1]!.length - (m[0].match(/\s*\bekle\w*\s*$/)?.[0].length ?? 0)), m[0].replace(/\s*\bekle\w*\s*$/, '').length) : '');
    const items = splitItems(raw).map((t) => ({ text: t[0]!.toLocaleUpperCase('tr') + t.slice(1), done: false }));
    if (items.length) return set({ items: [...w.items, ...items] }, `Listeye ${items.length} madde ekledim.`);
  }
  if (w.type === 'countdown') {
    const d = findDate(text, now);
    if (d) return set({ target: d.iso }, 'Tarihi değiştirdim.');
  }
  if (w.type === 'weather') {
    const days = f.match(/\b([1-5]) gun/);
    if (days) return set({ days: Number(days[1]) }, `${days[1]} günlük tahmin gösteriyorum.`);
  }
  if (w.type === 'counter' && num > 0 && /hedef/.test(f)) return set({ goal: num }, `Hedefi ${num} yaptım.`);
  if (w.type === 'timer' && num > 0) return set({ minutes: num }, `Süreyi ${num} dakika yaptım.`);
  if (w.type === 'chart') {
    if (/cizgi/.test(f)) return set({ kind: 'line' }, 'Grafiği çizgiye çevirdim.');
    if (/cubuk|sutun/.test(f)) return set({ kind: 'bar' }, 'Grafiği çubuğa çevirdim.');
    const add = findPairs(afterColon(text) || text);
    if (add.length && /ekle/.test(f)) return set({ points: [...w.points, ...add] }, 'Grafiğe veri ekledim.');
  }
  if (w.type === 'link' && findLinks(text).length) return set({ links: [...w.links, ...findLinks(text)] }, 'Bağlantıyı ekledim.');
  if (w.type === 'note' && afterColon(text)) {
    const t = afterColon(text);
    return set({ text: /ekle/.test(f.split(':')[0]!) && w.text ? `${w.text}\n${t}` : t }, 'Notu değiştirdim.');
  }
  return null;
}

function createBox(text: string, now: Date): Raw {
  const f = fold(text);
  const tail = afterColon(text);
  const color = findColor(f.split(':')[0]!);
  const make = (widget: Widget | Raw, say: string): Raw => ({ action: 'create', widget: { ...widget, ...(color && { color }) }, say });
  const before = (re: RegExp) => text.slice(0, Math.max(0, f.search(re)));
  const has = (t: WidgetType) => MENTION[t].test(f);

  if (has('pixel') || /\bciz\b/.test(f)) {
    return make({ type: 'pixel', title: 'Çizim', rows: [] }, 'Boş bir çizim alanı hazırladım, renk seçip boyayabilirsin.');
  }
  if (has('timer') || /\b\d+ dakika(lik)?\b.*(calis|mola|odak)/.test(f)) {
    const n = Number(f.match(/(\d+) ?(dk|dakika)/)?.[1] ?? 25);
    return make({ type: 'timer', title: /mola/.test(f) ? 'Mola' : 'Çalışma', minutes: n }, `${n} dakikalık bir zamanlayıcı hazırladım.`);
  }
  if (has('countdown') || /kac gun|ne kadar (kaldi|var)|kac gun kaldi/.test(f)) {
    const d = findDate(text, now);
    const src = d?.rest ?? text;
    const cut = fold(src).search(/geri say|kac gun|ne kadar/);
    return make(
      { type: 'countdown', title: title(src.slice(0, cut), title(src.slice(cut).replace(/geri say\S*|kaç gün\S*|ne kadar/giu, ''), 'Geri sayım')), target: d?.iso, progress: /ilerleme/.test(f) },
      d ? 'Geri sayımı hazırladım.' : 'Geri sayımı hazırladım, tarihini üzerinden seçebilirsin.',
    );
  }
  const pairs = findPairs(tail || text);
  if (has('chart') || (tail && pairs.length >= 3 && !has('todo') && !has('note') && !/alisveris/.test(f))) {
    if (pairs.length < 2) return { action: 'ask', say: 'Grafikte hangi sayılar olsun? Örneğin “Pzt 2, Sal 3, Çar 5”.' };
    const head = tail ? text.slice(0, text.indexOf(':')) : '';
    return make({ type: 'chart', title: title(head.replace(/grafi\S*/giu, ''), 'Grafik'), kind: /cizgi/.test(f) ? 'line' : 'bar', points: pairs.slice(0, 14) }, 'Sayılarını grafiğe döktüm.');
  }
  const links = findLinks(text);
  if (links.length) return make({ type: 'link', title: 'Bağlantılar', links: links.slice(0, 12) }, 'Bağlantılarını bir araya getirdim.');
  if (has('link')) return { action: 'ask', say: 'Hangi adresleri ekleyeyim? Örneğin “github.com, omu.edu.tr”.' };
  if (has('weather')) {
    const city = title(before(/\bhava/), '') || title(text.slice(f.search(/\bhava/)), '');
    if (!city) return { action: 'ask', say: 'Hangi şehrin havasını göstereyim?' };
    return make({ type: 'weather', title: city, city, days: Number(f.match(/\b([1-5]) gun/)?.[1] ?? 3) }, `${city} için hava durumunu hazırladım.`);
  }
  if (has('counter') || /\btaki[pb]|\bhedef|aliskanlik/.test(f)) {
    const goal = Number(f.match(/hedef\D*(\d+)/)?.[1] ?? f.match(/(\d+)/)?.[1] ?? 0);
    const unit = f.match(/\b(bardak|sayfa|adim|km|kez|saat)\b/)?.[1] ?? '';
    return make({ type: 'counter', title: title(before(/saya[cg]|\btaki[pb]|hedef|\d/), 'Sayaç'), goal: goal || null, unit }, 'Bir sayaç hazırladım.');
  }
  if (has('todo') || /alisveris/.test(f)) {
    const t = /alisveris/.test(f) ? 'Alışveriş' : /bugun/.test(f) ? 'Bugün' : /yarin/.test(f) ? 'Yarın' : 'Yapılacaklar';
    const items = splitItems(tail).map((x) => ({ text: x[0]!.toLocaleUpperCase('tr') + x.slice(1), done: false }));
    return make({ type: 'todo', title: t, items }, items.length ? `${items.length} maddelik bir liste hazırladım.` : 'Boş bir liste hazırladım, maddeleri üzerine yazabilirsin.');
  }
  if (has('clock')) {
    const city = Object.keys(ZONES).find((c) => f.includes(c));
    const at = city ? f.indexOf(city) : 0;
    return make({ type: 'clock', title: city ? title(text.slice(at, at + city.length), 'Saat') : 'Saat', timezone: ZONES[city ?? 'istanbul']!, seconds: /saniye/.test(f) }, 'Saati hazırladım.');
  }
  if (has('note') || /\byaz\b/.test(f)) {
    return make({ type: 'note', title: 'Not', text: tail || text.replace(/^\s*(not al|not|şunu yaz)\s*/iu, '') }, 'Notunu yazdım.');
  }
  return {
    action: 'ask',
    unknown: true,
    say: `Bunu hangi kutuya koyacağımı anlayamadım. Şunları yapabilirim: ${ORDER.map((t) => TYPE_NAME[t]).join(', ')}.`,
  };
}
