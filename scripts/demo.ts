/**
 * Ödevin istediği adımları gerçek tarayıcıda yapıp videoya alır.
 *   node scripts/demo.ts [adres]      çıktı: demo/raptiye-demo.webm
 */
import { mkdirSync } from 'node:fs';
import { chromium, type Page } from '@playwright/test';

const url = process.argv[2] ?? 'http://localhost:4301/';
mkdirSync('demo', { recursive: true });
const size = { width: 1280, height: 720 };
const browser = await chromium.launch();
const context = await browser.newContext({ viewport: size, recordVideo: { dir: 'demo', size }, locale: 'tr-TR', timezoneId: 'Europe/Istanbul' });

// Kayıtta görünen fare imleci ve üst yazı
await context.addInitScript(() => {
  addEventListener('DOMContentLoaded', () => {
    const c = document.createElement('div');
    c.style.cssText = 'position:fixed;z-index:9999;left:-40px;top:0;width:20px;height:20px;margin:-10px;border-radius:50%;background:rgb(29 43 58/.35);border:2px solid #fff;pointer-events:none';
    const t = document.createElement('div');
    t.id = 'altyazi';
    t.style.cssText = "position:fixed;z-index:9998;top:12px;left:50%;translate:-50% 0;padding:8px 18px;border-radius:8px;background:#1d2b3a;color:#fff;font:700 20px 'Sofia Sans Variable',sans-serif;white-space:nowrap;pointer-events:none";
    t.hidden = true;
    document.body.append(c, t);
    addEventListener('pointermove', (e) => ((c.style.left = `${e.clientX}px`), (c.style.top = `${e.clientY}px`)), true);
    addEventListener('pointerdown', () => (c.style.background = '#cf1f3c'), true);
    addEventListener('pointerup', () => (c.style.background = 'rgb(29 43 58/.35)'), true);
  });
});

const page = await context.newPage();
const wait = (ms: number) => page.waitForTimeout(ms);
const caption = async (text: string, ms = 900) => {
  await page.evaluate((x) => {
    const t = document.getElementById('altyazi')!;
    t.textContent = x;
    t.hidden = false;
  }, text);
  await wait(ms);
};
const click = async (name: string | RegExp, p: Page = page) => {
  const b = p.getByRole('button', { name, exact: typeof name === 'string' }).first();
  await b.waitFor({ timeout: 30_000 });
  const r = (await b.boundingBox())!;
  await page.mouse.move(r.x + r.width / 2, r.y + r.height / 2, { steps: 14 });
  await wait(150);
  await b.click();
};
const say = async (text: string) => {
  const i = page.getByLabel('Ne asalım?');
  await i.click();
  await i.pressSequentially(text, { delay: 28 });
  await wait(250);
  await page.keyboard.press('Enter');
  await page.getByRole('button', { name: /^Evet/ }).first().waitFor({ timeout: 30_000 });
  await wait(1800);
};
const keep = () => click('Evet, sakla').then(() => wait(1300));
const box = (n: RegExp) => page.getByRole('article', { name: n }).first();
const drag = async (x: number, y: number, dx: number, dy: number) => {
  await page.mouse.move(x, y, { steps: 12 });
  await page.mouse.down();
  await page.mouse.move(x + dx, y + dy, { steps: 28 });
  await wait(250);
  await page.mouse.up();
  await wait(900);
};

await page.goto(url);
await caption('Raptiye: konuştukça dolan duvar', 1600);
await page.getByLabel('Adın').pressSequentially('Emirhan', { delay: 60 });
await page.getByLabel('Parolan').pressSequentially('demo-duvari', { delay: 40 });
await click(/Duvarın/);
// Canlı sitede yapay zekânın hazır olduğu görülsün; yerelde kurallarla sürer.
await page.getByRole('button', { name: 'Yapay zekâ açık' }).waitFor({ timeout: 8000 }).catch(() => console.log('yapay zekâ kapalı'));
await caption('Giriş yapıldı: duvar bomboş', 1800);

await caption('İstek → önizleme → “Saklayayım mı?”', 300);
await say('15 Ocak saat 09:00 finalime geri sayım koy');
await keep();
await say('Yapılacaklar: konu tekrarı, eski sorular, özet çıkar, deneme çöz');
await keep();
await say('İstanbul hava durumu');
await keep();

await caption('“Hayır” denen kutu kaybolur', 300);
await say('Tokyo saati');
await click('Hayır');
await wait(1000);

await caption('Taşı', 300);
let r = (await box(/hava/).boundingBox())!;
await drag(r.x + 40, r.y + 16, 320, 0);
await caption('Boyutlandır', 300);
r = (await box(/hava/).boundingBox())!;
await drag(r.x + r.width - 7, r.y + r.height - 7, -105, 0);

await caption('Var olan kutuyu iyileştir', 300);
await say('geri sayıma ilerleme çubuğu ekle');
await keep();

await caption('Raptiyeden raptiyeye ip çek: günlük tempoyu hesaplar', 500);
const pin = (await box(/geri sayım/).locator('.raptiye').boundingBox())!;
const list = (await box(/yapılacaklar/).boundingBox())!;
await drag(pin.x + 11, pin.y + 11, list.x + 120 - pin.x, list.y + 190 - pin.y);
await page.mouse.move(640, 610, { steps: 8 });
await wait(2200);

await caption('Tek sözde üç adım', 300);
await say('25 dakikalık pomodoro; tur sayacı, hedef 4; bu ikisini birbirine bağla');
await keep();

await caption('Liste bitince duvar kendini toparlamayı önerir', 700);
for (const c of await page.getByRole('checkbox').all()) {
  await c.click();
  await wait(350);
}
await wait(1600);
await click('Kalsın');
await wait(900);

await caption('Kutuyu sil', 300);
await say('hava durumunu sil');
await click('Evet, sil');
await wait(1100);

await caption('Sayfa yenileniyor…', 700);
await page.reload();
await box(/geri sayım/).waitFor();
await caption('Her şey yerli yerinde', 3500);

const video = page.video()!;
await context.close();
await video.saveAs('demo/raptiye-demo.webm');
await video.delete();
await browser.close();
