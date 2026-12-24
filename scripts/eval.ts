/**
 * Golden seti gerçek Gemini ile çalıştırır: npm run eval
 * Anahtar .env dosyasından okunur. Sonuç docs/eval-gemini.md dosyasına yazılır.
 */
import { writeFileSync } from 'node:fs';
import { IntentError, MODEL, callGemini } from '../src/core/gemini.ts';
import { cases, judge, request, type Verdict } from '../tests/golden/check.ts';

try {
  process.loadEnvFile('.env');
} catch {
  /* .env yoksa ortam değişkenine bakılır */
}
const key = process.env.GEMINI_API_KEY;
if (!key) {
  console.error('GEMINI_API_KEY bulunamadı. .env.example dosyasını .env olarak kopyalayıp anahtarını yaz.');
  process.exit(1);
}
const IN = 0.3 / 1e6;
const OUT = 2.5 / 1e6;

const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** Ücretsiz katman dakikada sınırlı istek verir: istekler aralıklı gider, kotaya takılan beklenip yinelenir. */
async function ask(c: (typeof cases)[number]) {
  for (let i = 0; ; i++) {
    await pause(3200);
    const t = Date.now();
    try {
      return { ...(await callGemini(key!, request(c), 30_000)), ms: Date.now() - t };
    } catch (e) {
      if (i === 3 || !(e instanceof IntentError) || !['quota', 'busy', 'network'].includes(e.code)) throw e;
      await pause(15_000);
    }
  }
}

const steps = (raw: unknown) => JSON.stringify((raw as { steps?: unknown }).steps);

const rows: (Verdict & { ms: number; cost: number; same: boolean; sameSteps: boolean })[] = [];
for (const c of cases) {
  try {
    const a = await ask(c);
    const b = await ask(c);
    const v = judge(c, a.raw);
    const cost = (a.usage?.promptTokenCount ?? 0) * IN + (a.usage?.candidatesTokenCount ?? 0) * OUT;
    rows.push({ ...v, ms: a.ms, cost, same: JSON.stringify(a.raw) === JSON.stringify(b.raw), sameSteps: steps(a.raw) === steps(b.raw) });
  } catch (e) {
    rows.push({ id: c.id, schemaOk: false, typeOk: false, problems: [String(e)], ms: 0, cost: 0, same: false, sameSteps: false });
  }
  console.log(JSON.stringify(rows.at(-1)));
}
const n = rows.length;
const count = (f: (r: (typeof rows)[number]) => boolean) => `${rows.filter(f).length}/${n}`;
const avg = (f: (r: (typeof rows)[number]) => number) => rows.reduce((s, r) => s + f(r), 0) / n;
const summary = `| Ölçüt | Sonuç |
|---|---|
| Şemaya uyan | ${count((r) => r.schemaOk)} |
| Eylem ve tür doğru | ${count((r) => r.typeOk)} |
| Beklenen bütün alanlar doğru | ${count((r) => r.schemaOk && !r.problems.length)} |
| İki çağrıda aynı karar (adımlar birebir) | ${count((r) => r.sameSteps)} |
| İki çağrıda açıklama cümlesi de aynı | ${count((r) => r.same)} |
| Ortalama yanıt süresi | ${Math.round(avg((r) => r.ms))} ms |
| Ortalama sorgu maliyeti (ücretli katman) | $${avg((r) => r.cost).toFixed(5)} |`;
writeFileSync(
  'docs/eval-gemini.md',
  `# Golden set, ${MODEL}\n\n${new Date().toISOString().slice(0, 10)}, sıcaklık 0, tohum 301.\n\n${summary}\n\n| Niyet | Tür | Sorunlar |\n|---|---|---|\n${rows.map((r) => `| ${r.id} | ${r.typeOk ? 'doğru' : 'yanlış'} | ${r.problems.join('; ').replaceAll('|', '/') || 'yok'} |`).join('\n')}\n`,
);
console.log(summary);
