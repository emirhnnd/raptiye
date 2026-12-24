import { expect, type Page } from '@playwright/test';

export const NOW = new Date('2026-12-24T19:30:00+03:00');

/** Saat ve hava sabitlenir ki ekran görüntüsü her çalıştırmada aynı olsun. */
export async function freeze(page: Page) {
  await page.clock.setFixedTime(NOW);
  await page.route('**/geocoding-api.open-meteo.com/**', (r) => r.fulfill({ json: { results: [{ name: 'İstanbul', latitude: 41, longitude: 29 }] } }));
  await page.route('**/api.open-meteo.com/**', (r) =>
    r.fulfill({
      json: {
        current: { temperature_2m: 8.4, weather_code: 2 },
        daily: {
          time: ['2026-12-24', '2026-12-25', '2026-12-26', '2026-12-27', '2026-12-28', '2026-12-29'],
          weather_code: [2, 61, 3, 0, 71, 95],
          temperature_2m_max: [9, 10, 8, 11, 3, 6],
          temperature_2m_min: [5, 6, 4, 5, -1, 2],
        },
      },
    }),
  );
}

export async function signIn(page: Page, name = 'Deniz', password = 'deneme-1234') {
  await page.goto('/');
  await page.getByLabel('Adın').fill(name);
  await page.getByLabel('Parolan').fill(password);
  await page.getByRole('button', { name: /Duvarın/ }).click();
  await expect(page.getByLabel('Ne asalım?')).toBeVisible();
}

export async function say(page: Page, text: string) {
  await page.getByLabel('Ne asalım?').fill(text);
  await page.getByRole('button', { name: 'Söyle', exact: true }).click();
}

export async function pin(page: Page, text: string) {
  await say(page, text);
  await page.getByRole('button', { name: 'Evet, sakla' }).click();
}

export const boxes = (page: Page) => page.getByRole('article');
export const box = (page: Page, name: string | RegExp) => page.getByRole('article', { name });

export async function fillWall(page: Page) {
  await pin(page, '15 Ocak saat 09:00 finaline geri sayım, ilerleme çubuğu olsun');
  await pin(page, 'Bugünkü yapılacaklarım: ağlar raporunu bitir, nümerik ödevi, spor');
  await pin(page, 'İstanbul hava durumu');
  await pin(page, 'Çalışma saatlerimin grafiği: Pzt 2, Sal 3, Çar 5, Per 1, Cum 4');
  await pin(page, 'Su takibi, hedef 8 bardak');
  await pin(page, 'Tokyo saati');
  await pin(page, 'Not al: Hocaya proje konusunu sor, sunum cuma günü');
  await pin(page, '25 dakikalık pomodoro');
  await pin(page, 'geri sayımı yapılacaklara bağla');
  await pin(page, 'pomodoroyu sayaca bağla');
}
