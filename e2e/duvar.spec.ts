import { expect, test, type Page } from '@playwright/test';
import { box, boxes, fillWall, freeze, pin, say, signIn } from './yardim.ts';

test.beforeEach(({ page }) => freeze(page));

test('Z1: her kullanıcı yalnızca kendi duvarını görür, yanlış parola girmez', async ({ page }) => {
  await signIn(page, 'Deniz');
  await pin(page, 'Not al: Denizin notu');
  await page.getByRole('button', { name: 'Çıkış' }).click();
  await signIn(page, 'Ege', 'baska-parola');
  await expect(boxes(page)).toHaveCount(0);
  await page.getByRole('button', { name: 'Çıkış' }).click();

  await page.getByLabel('Adın').fill('deniz');
  await page.getByLabel('Parolan').fill('yanlis-parola');
  await page.getByRole('button', { name: 'Duvarına gir' }).click();
  await expect(page.getByRole('alert')).toContainText('parola tutmuyor');
  await page.getByLabel('Parolan').fill('deneme-1234');
  await page.getByRole('button', { name: 'Duvarına gir' }).click();
  await expect(boxes(page)).toHaveCount(1);
});

test('Z2: ilk girişte duvar bomboş', async ({ page }) => {
  await signIn(page);
  await expect(boxes(page)).toHaveCount(0);
  await expect(page).toHaveScreenshot('bos-duvar.png');
});

test('Z3 ve Z4: kutu önizleme olarak gelir; Hayır kaybeder, Evet saklar', async ({ page }) => {
  await signIn(page);
  await say(page, 'Final sınavıma geri sayım koy');
  await expect(box(page, /geri sayım/)).toHaveClass(/onizleme/);
  await expect(page.getByText('Saklayayım mı?')).toBeVisible();
  await page.reload();
  await expect(boxes(page)).toHaveCount(0);

  await say(page, 'Final sınavıma geri sayım koy');
  await page.getByRole('button', { name: 'Hayır' }).click();
  await expect(boxes(page)).toHaveCount(0);

  await say(page, 'Final sınavıma geri sayım koy');
  await say(page, 'evet');
  await expect(box(page, /geri sayım/)).not.toHaveClass(/onizleme/);
  await page.getByLabel('Ne zaman?').fill('2027-01-15T09:00');
  await expect(box(page, /geri sayım/)).toContainText('21');
});

const rect = async (page: Page, name: RegExp) => (await box(page, name).boundingBox())!;

test('Z5 ve Z7: taşınan ve boyutlandırılan kutu yenileyince yerinde durur', async ({ page }) => {
  await signIn(page);
  await pin(page, 'Not al: taşı beni');
  await page.waitForTimeout(400);
  const a = await rect(page, /not/);
  await page.mouse.move(a.x + 40, a.y + 14);
  await page.mouse.down();
  await page.mouse.move(a.x + 480, a.y + 230, { steps: 8 });
  await page.mouse.up();
  await page.waitForTimeout(400);
  const b = await rect(page, /not/);
  expect(b.x - a.x).toBeGreaterThan(300);
  expect(b.y - a.y).toBeGreaterThan(150);

  await page.mouse.move(b.x + b.width - 6, b.y + b.height - 6);
  await page.mouse.down();
  await page.mouse.move(b.x + b.width + 200, b.y + b.height + 110, { steps: 8 });
  await page.mouse.up();
  await page.waitForTimeout(400);
  const c = await rect(page, /not/);
  expect(c.width).toBeGreaterThan(b.width + 150);
  expect(c.height).toBeGreaterThan(b.height + 80);

  await page.reload();
  expect(await rect(page, /not/)).toEqual(c);
  await page.getByRole('button', { name: 'Çıkış' }).click();
  await signIn(page);
  expect(await rect(page, /not/)).toEqual(c);
});

test('Z5: klavyeyle taşınır ve boyutlanır', async ({ page }) => {
  await signIn(page);
  await pin(page, 'Not al: klavye');
  await page.waitForTimeout(400);
  const a = await rect(page, /not/);
  await box(page, /not/).focus();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Shift+ArrowDown');
  await page.waitForTimeout(400);
  const b = await rect(page, /not/);
  expect(b.x).toBeGreaterThan(a.x + 50);
  expect(b.height).toBeGreaterThan(a.height + 50);
});

test('Z6: kutu yeni bir istekle iyileştirilir, silinir ve geri alınır', async ({ page }) => {
  await signIn(page);
  await pin(page, '15 Ocak finaline geri sayım');
  await expect(page.getByRole('progressbar')).toHaveCount(0);
  await say(page, 'geri sayıma ilerleme çubuğu ekle');
  await expect(page.getByRole('progressbar')).toBeVisible();
  await page.getByRole('button', { name: 'Hayır' }).click();
  await expect(page.getByRole('progressbar')).toHaveCount(0);
  await pin(page, 'geri sayıma ilerleme çubuğu ekle');
  await expect(page.getByRole('progressbar')).toBeVisible();

  await box(page, /geri sayım/).hover();
  await page.getByRole('button', { name: /iyileştir/ }).click();
  await pin(page, 'mavi yap');
  await expect(box(page, /geri sayım/)).toHaveAttribute('data-renk', 'mavi');

  await say(page, 'geri sayımı sil');
  await expect(page.getByText('Sileyim mi?')).toBeVisible();
  await page.getByRole('button', { name: 'Evet, sil' }).click();
  await expect(boxes(page)).toHaveCount(0);
  await page.getByRole('button', { name: 'Geri al' }).click();
  await expect(boxes(page)).toHaveCount(1);
});

test('önizleme açıkken söylenen söz önizlemeyi geliştirir', async ({ page }) => {
  await signIn(page);
  await say(page, 'Alışveriş listesi: süt, ekmek');
  await say(page, 'yumurta ekle');
  await expect(box(page, /yapılacaklar/)).toContainText('Yumurta');
  await expect(box(page, /yapılacaklar/)).toHaveClass(/onizleme/);
  await page.getByRole('button', { name: 'Hayır' }).click();
  await expect(boxes(page)).toHaveCount(0);
});

test('liste maddesi işaretlenir, eklenir ve kalıcıdır', async ({ page }) => {
  await signIn(page);
  await pin(page, 'Bugünkü yapılacaklarım: rapor');
  await page.getByRole('checkbox', { name: 'Rapor' }).check();
  await page.getByPlaceholder('Madde ekle').fill('Sunum');
  await page.keyboard.press('Enter');
  await page.reload();
  await expect(page.getByRole('checkbox', { name: 'Rapor' })).toBeChecked();
  await expect(page.getByRole('checkbox', { name: 'Sunum' })).not.toBeChecked();
});

test.describe('Z9: hatalar', () => {
  /** Sunucu vekili varmış gibi davranır; verilen yanıtı döndürür. */
  const proxy = (page: Page, status: number, json: unknown) =>
    page.route('**/api/niyet', (r) => (r.request().method() === 'GET' ? r.fulfill({ json: { ready: true } }) : r.fulfill({ status, json })));

  test('yapay zekânın kararı duvara ulaşır', async ({ page }) => {
    await proxy(page, 200, { decision: { action: 'create', say: 'Hazır.', widget: { type: 'note', title: 'Yapay zekâdan', text: '<img src=x onerror=alert(1)>' } } });
    await signIn(page);
    await expect(page.getByRole('button', { name: 'Yapay zekâ açık' })).toBeVisible();
    await pin(page, 'herhangi bir şey');
    await expect(box(page, /Yapay zekâdan/)).toBeVisible();
    await expect(page.locator('article img')).toHaveCount(0);
  });

  for (const [ad, status, json, mesaj] of [
    ['bozuk çıktı', 200, { decision: { action: 'create', widget: { type: 'iframe' } } }, 'anlaşılır bir kutu tarifi veremedi'],
    ['kota', 502, { error: 'quota' }, 'istek sınırı doldu'],
    ['zaman aşımı', 502, { error: 'timeout' }, 'zamanında yanıt vermedi'],
  ] as const) {
    test(`${ad}: mesaj çıkar, sayfa çökmez, basit kurallarla sürer`, async ({ page }) => {
      await proxy(page, status, json);
      await signIn(page);
      await expect(page.getByRole('button', { name: 'Yapay zekâ açık' })).toBeVisible();
      await say(page, 'Tokyo saati');
      await expect(page.getByRole('alert')).toContainText(mesaj);
      await page.getByRole('button', { name: 'Basit kurallarla dene' }).click();
      await page.getByRole('button', { name: 'Evet, sakla' }).click();
      await expect(box(page, /Tokyo/)).toBeVisible();
    });
  }

  test('bozuk kayıt sayfayı çökertmez, sağlam kutu kurtulur', async ({ page }) => {
    await signIn(page);
    await pin(page, 'Not al: sağlam');
    await page.evaluate(() => {
      const k = 'raptiye:v1:duvar:deniz';
      const w = JSON.parse(localStorage.getItem(k)!);
      w.boxes.push({ id: 'x', widget: { type: 'uzaylı' } });
      localStorage.setItem(k, JSON.stringify(w));
    });
    await page.reload();
    await expect(page.getByRole('alert')).toContainText('bozuk kutular atlandı');
    await expect(boxes(page)).toHaveCount(1);
    await page.evaluate(() => localStorage.setItem('raptiye:v1:duvar:deniz', '{bozuk'));
    await page.reload();
    await expect(page.getByLabel('Ne asalım?')).toBeVisible();
  });

  test('hava sunucusu çökerse yalnızca o kutu hata gösterir', async ({ page }) => {
    await page.route('**/api.open-meteo.com/**', (r) => r.abort());
    await signIn(page);
    await pin(page, 'İstanbul hava durumu');
    await expect(box(page, /hava/)).toContainText('ulaşılamadı');
  });
});

test('kırmızı ip: raptiyeden çekilir, tempoyu gösterir, çözülür', async ({ page }) => {
  await signIn(page);
  await pin(page, '3 Ocak finaline geri sayım');
  await pin(page, 'Not al: arada dursun');
  await pin(page, 'yapılacaklar: a1, b2, c3, d4, e5');
  await page.waitForTimeout(400);
  const from = (await box(page, /geri sayım/).locator('.raptiye').boundingBox())!;
  const to = (await box(page, /yapılacaklar/).boundingBox())!;
  await page.mouse.move(from.x + 11, from.y + 11);
  await page.mouse.down();
  await page.mouse.move(to.x + 80, to.y + 200, { steps: 6 });
  await page.mouse.up();
  await expect(box(page, /geri sayım/)).toContainText('Yapılacaklar: 2 günde 1 madde');
  await page.reload();
  await expect(page.locator('.ip')).toHaveCount(1);
  await box(page, /geri sayım/).hover();
  await page.getByRole('button', { name: 'Final: ipi çöz' }).click();
  await expect(page.locator('.ip')).toHaveCount(0);
  await page.getByRole('button', { name: 'Geri al' }).click();
  await expect(page.locator('.ip')).toHaveCount(1);
});

test('tek sözde üç adım: iki kutu ve aralarındaki ip birlikte önizlenir', async ({ page }) => {
  await signIn(page);
  await say(page, '15 Ocak finaline geri sayım; yapılacaklar: konu tekrarı, eski sorular; ikisini birbirine bağla');
  await expect(page.locator('.kutu.onizleme')).toHaveCount(2);
  await expect(page.locator('.ip')).toHaveCount(1);
  await page.getByRole('button', { name: 'Final: bunu asma' }).click();
  await expect(boxes(page)).toHaveCount(1);
  await expect(page.locator('.ip')).toHaveCount(0);
  await page.getByRole('button', { name: 'Evet, sakla' }).click();
  await page.reload();
  await expect(boxes(page)).toHaveCount(1);
});

test('bağlı zamanlayıcı bitince sayaç artar', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-12-24T19:30:00+03:00') });
  await signIn(page);
  await pin(page, '1 dakikalık pomodoro');
  await pin(page, 'Tur sayacı');
  await pin(page, 'pomodoroyu sayaca bağla');
  await page.getByRole('button', { name: 'Başlat' }).click();
  await page.clock.runFor(61_000);
  await expect(box(page, /sayaç/).locator('.dev')).toHaveText('1');
});

test('duvar, işi biten kâğıdı indirmeyi önerir; Kalsın denirse bir daha sormaz', async ({ page }) => {
  await signIn(page);
  await pin(page, 'Bugünkü yapılacaklarım: rapor');
  await page.reload();
  await page.getByRole('checkbox', { name: 'Rapor' }).check();
  await expect(page.getByText('Duvardan indireyim mi?')).toBeVisible();
  await page.getByRole('button', { name: 'Kalsın' }).click();
  await page.reload();
  await expect(boxes(page)).toHaveCount(1);
  await expect(page.getByText('Duvardan indireyim mi?')).toHaveCount(0);
});

test('piksel boyama: sürükleyerek boyanır, silinir, yenileyince kalır; kutu yerinden oynamaz', async ({ page }) => {
  await signIn(page);
  await pin(page, 'Boyama yapabileceğim bir çizim alanı koy');
  await page.waitForTimeout(400);
  const before = await rect(page, /çizim/);
  const g = (await page.locator('.pikseller').boundingBox())!;
  const at = (x: number, y: number) => [g.x + ((x + 0.5) * g.width) / 16, g.y + ((y + 0.5) * g.height) / 12] as const;
  await page.getByRole('button', { name: 'kırmızı' }).click();
  await page.mouse.move(...at(2, 3));
  await page.mouse.down();
  await page.mouse.move(...at(9, 3), { steps: 2 });
  await page.mouse.up();
  await expect(page.locator(".pikseller [data-boya='r']")).toHaveCount(8);
  await page.getByRole('button', { name: 'Silgi' }).click();
  await page.mouse.click(...at(2, 3));
  await page.reload();
  await expect(page.locator(".pikseller [data-boya='r']")).toHaveCount(7);
  expect(await rect(page, /çizim/)).toEqual(before);
  await page.getByRole('button', { name: 'Temizle' }).click();
  await expect(page.locator(".pikseller [data-boya='r']")).toHaveCount(0);
  await page.getByRole('button', { name: 'Geri al' }).click();
  await expect(page.locator(".pikseller [data-boya='r']")).toHaveCount(7);
});

test('dolu duvarın görüntüsü değişmedi', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await signIn(page);
  await fillWall(page);
  await expect(boxes(page)).toHaveCount(8);
  await page.mouse.move(5, 5);
  await page.evaluate(() => (document.activeElement as HTMLElement).blur());
  await expect(page.getByText('Duvara asıldı.')).toBeVisible();
  await expect(page).toHaveScreenshot('dolu-duvar.png', { animations: 'disabled' });
});

test('telefonda kutular alt alta dizilir, taşma olmaz', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 390, height: 844 });
  await signIn(page);
  await fillWall(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await page.evaluate(() => scrollTo(0, 0));
  await expect(page).toHaveScreenshot('telefon.png', { animations: 'disabled' });
});
