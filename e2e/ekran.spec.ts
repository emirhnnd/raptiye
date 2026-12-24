/** README görüntülerini üretir: EKRAN=1 npx playwright test ekran */
import { test } from '@playwright/test';
import { box, fillWall, freeze, pin, say, signIn } from './yardim.ts';

test.skip(!process.env.EKRAN, 'yalnızca README görüntüleri için');
test.setTimeout(40_000);
const shot = (name: string) => ({ path: `docs/ekran/${name}.png`, animations: 'disabled' as const });

test('README ekran görüntüleri', async ({ page }) => {
  await freeze(page);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 1280, height: 860 });
  await page.goto('/');
  await page.screenshot(shot('giris'));
  await signIn(page);
  await page.screenshot(shot('bos-tuval'));
  await fillWall(page);
  await page.getByRole('checkbox').first().check();
  for (let i = 0; i < 5; i++) await page.getByRole('button', { name: '1 artır' }).click();
  await page.reload(); // "Duvara asıldı" şeridi gitsin
  await page.mouse.move(5, 5);
  await page.evaluate(() => (scrollTo(0, 0), (document.activeElement as HTMLElement).blur()));
  await page.waitForTimeout(500);
  await page.screenshot(shot('dolu-tuval'));
  await say(page, 'github.com ve classroom.google.com bağlantılarını koy');
  await box(page, /bağlantı/).waitFor();
  await page.waitForTimeout(800);
  await page.screenshot(shot('onizleme'));
  await page.getByRole('button', { name: 'Hayır' }).click();
  await pin(page, 'çalışma saatlerim grafiğini büyüt');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(600);
  await page.evaluate(() => scrollTo(0, 0));
  await page.reload();
  await page.waitForTimeout(300);
  await page.screenshot(shot('telefon'));
});
