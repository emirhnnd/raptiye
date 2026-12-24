export type Sky = 'gunes' | 'parcali' | 'bulut' | 'sis' | 'yagmur' | 'kar' | 'firtina';
export interface Forecast {
  place: string;
  temp: number;
  code: number;
  days: { date: string; code: number; max: number; min: number }[];
}

/** WMO hava kodları */
export function describe(code: number): { text: string; sky: Sky } {
  if (code === 0) return { text: 'Açık', sky: 'gunes' };
  if (code <= 2) return { text: 'Parçalı bulutlu', sky: 'parcali' };
  if (code === 3) return { text: 'Kapalı', sky: 'bulut' };
  if (code <= 48) return { text: 'Sisli', sky: 'sis' };
  if (code <= 57) return { text: 'Çiseleme', sky: 'yagmur' };
  if (code <= 67 || (code >= 80 && code <= 82)) return { text: 'Yağmurlu', sky: 'yagmur' };
  if (code <= 77 || code === 85 || code === 86) return { text: 'Karlı', sky: 'kar' };
  return { text: 'Fırtınalı', sky: 'firtina' };
}

const cache = new Map<string, { at: number; data: Forecast }>();

/** Open-Meteo: anahtarsız ve ücretsiz. Sonuç 15 dakika bellekte tutulur. */
export async function loadForecast(city: string): Promise<Forecast> {
  const hit = cache.get(city);
  if (hit && Date.now() - hit.at < 15 * 60_000) return hit.data;
  const get = async (url: string) => {
    const r = await fetch(url, { signal: AbortSignal.timeout(10_000) });
    if (!r.ok) throw new Error('Hava durumu şu an alınamıyor.');
    return r.json();
  };
  const geo = await get(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(city)}&count=1&language=tr`);
  const g = geo.results?.[0];
  if (!g) throw new Error(`“${city}” adında bir yer bulunamadı.`);
  const f = await get(
    `https://api.open-meteo.com/v1/forecast?latitude=${g.latitude}&longitude=${g.longitude}&current=temperature_2m,weather_code&daily=weather_code,temperature_2m_max,temperature_2m_min&forecast_days=6&timezone=auto`,
  );
  const data: Forecast = {
    place: g.name,
    temp: Math.round(f.current.temperature_2m),
    code: f.current.weather_code,
    days: f.daily.time.slice(1).map((date: string, i: number) => ({
      date,
      code: f.daily.weather_code[i + 1],
      max: Math.round(f.daily.temperature_2m_max[i + 1]),
      min: Math.round(f.daily.temperature_2m_min[i + 1]),
    })),
  };
  cache.set(city, { at: Date.now(), data });
  return data;
}
