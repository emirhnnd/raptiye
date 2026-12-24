/**
 * Golden seti gerçek Gemini ile çalıştırır: npm run eval
 * Anahtar .env dosyasından okunur. Sonuç docs/eval-gemini.md dosyasına yazılır.
 */
import { writeFileSync } from 'node:fs';
import { MODEL, callGemini } from '../src/core/gemini.ts';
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

const rows: (Verdict & { ms: number; cost: number; same: boolean })[] = [];
for (const c of cases) {
  const t = Date.now();
  try {
    const a = await callGemini(key, request(c), 30_000);
    const ms = Date.now() - t;
    const b = await callGemini(key, request(c), 30_000);
    const v = judge(c, a.raw);
    const cost = (a.usage?.promptTokenCount ?? 0) * IN + (a.usage?.candidatesTokenCount ?? 0) * OUT;
    rows.push({ ...v, ms, cost, same: JSON.stringify(a.raw) === JSON.stringify(b.raw) });
  } catch (e) {
    rows.push({ id: c.id, schemaOk: false, typeOk: false, problems: [String(e)], ms: Date.now() - t, cost: 0, same: false });
  }
  console.log(JSON.stringify(rows.at(-1)));
  await new Promise((r) => setTimeout(r, 2500)); // ücretsiz katmanın dakikalık sınırı
}
const n = rows.length;
const count = (f: (r: (typeof rows)[number]) => boolean) => `${rows.filter(f).length}/${n}`;
const avg = (f: (r: (typeof rows)[number]) => number) => rows.reduce((s, r) => s + f(r), 0) / n;
const summary = `| Ölçüt | Sonuç |
|---|---|
| Şemaya uyan | ${count((r) => r.schemaOk)} |
| Eylem ve tür doğru | ${count((r) => r.typeOk)} |
| Beklenen bütün alanlar doğru | ${count((r) => r.schemaOk && !r.problems.length)} |
| İki çağrıda birebir aynı çıktı | ${count((r) => r.same)} |
| Ortalama yanıt süresi | ${Math.round(avg((r) => r.ms))} ms |
| Ortalama sorgu maliyeti (ücretli katman) | $${avg((r) => r.cost).toFixed(5)} |`;
writeFileSync(
  'docs/eval-gemini.md',
  `# Golden set, ${MODEL}\n\n${new Date().toISOString().slice(0, 10)}, sıcaklık 0, tohum 301.\n\n${summary}\n\n| Niyet | Tür | Sorunlar |\n|---|---|---|\n${rows.map((r) => `| ${r.id} | ${r.typeOk ? 'doğru' : 'yanlış'} | ${r.problems.join('; ').replaceAll('|', '/') || 'yok'} |`).join('\n')}\n`,
);
console.log(summary);
