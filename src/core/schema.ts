import { z } from 'zod';

/** Duvar 12 sütunluk bir ızgaradır; satır sayısı sınırsızdır. */
export const COLS = 12;
export const MIN_W = 2;
export const MIN_H = 2;
export const MAX_H = 8;

export const COLORS = ['beyaz', 'sari', 'pembe', 'mavi', 'yesil', 'turuncu'] as const;
export type Color = (typeof COLORS)[number];

/** Çizim kutusunun ızgarası ve boyaları. Her satır, her pikseli bir harf olan bir metindir; "." boş pikseldir.
 * Harfler İngilizce renk adlarından gelir: model Türkçe baş harfleri karıştırıp maviye "b", sarıya "y" yazıyordu. */
export const PIXEL_COLS = 16;
export const PIXEL_ROWS = 12;
export const PAINTS = { k: 'siyah', r: 'kırmızı', o: 'turuncu', y: 'sarı', g: 'yeşil', b: 'mavi', p: 'pembe', n: 'kahverengi', w: 'beyaz' } as const;
export type Paint = keyof typeof PAINTS;

/** Eksik satır ve sütunları boşla doldurur, fazlasını ve bilinmeyen harfleri atar. */
export const fitPixels = (rows: readonly string[]): string[] =>
  Array.from({ length: PIXEL_ROWS }, (_, y) =>
    Array.from({ length: PIXEL_COLS }, (_, x) => {
      const c = rows[y]?.[x] ?? '.';
      return Object.hasOwn(PAINTS, c) ? c : '.';
    }).join(''),
  );

const pad = (n: number) => String(n).padStart(2, '0');

/** Yerel saat, saniyesiz: "2027-01-15T09:00" */
export function toLocalIso(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** "31 Şubat" gibi takvimde olmayan günleri de reddeder. */
export function isLocalIso(s: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(s)) return false;
  const d = new Date(s);
  return !Number.isNaN(d.getTime()) && toLocalIso(d) === s;
}

function isTimezone(tz: string): boolean {
  try {
    new Intl.DateTimeFormat('tr', { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

function isWebUrl(s: string): boolean {
  try {
    const u = new URL(s);
    return u.protocol === 'https:' || u.protocol === 'http:';
  } catch {
    return false;
  }
}

const text = (max: number) => z.string().trim().min(1).max(max);
const localIso = z.string().refine(isLocalIso, 'geçersiz tarih');
const base = { title: text(60), color: z.enum(COLORS).optional() };

export const WidgetSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('note'), ...base, text: z.string().trim().max(1000) }),
  z.object({
    type: z.literal('todo'),
    ...base,
    items: z.array(z.object({ text: text(140), done: z.boolean().default(false) })).max(40),
  }),
  z.object({
    type: z.literal('countdown'),
    ...base,
    /** null: kullanıcı tarihi söylemedi, kutu tarihi kendisi sorar */
    target: localIso.nullable().default(null),
    start: localIso.optional(),
    progress: z.boolean().default(false),
  }),
  z.object({
    type: z.literal('link'),
    ...base,
    links: z.array(z.object({ label: text(60), url: z.string().max(500).refine(isWebUrl, 'geçersiz adres') })).min(1).max(12),
  }),
  z.object({
    type: z.literal('clock'),
    ...base,
    timezone: z.string().refine(isTimezone, 'geçersiz saat dilimi').default('Europe/Istanbul'),
    seconds: z.boolean().default(false),
  }),
  z.object({ type: z.literal('weather'), ...base, city: text(60), days: z.number().int().min(0).max(5).default(3) }),
  z.object({
    type: z.literal('chart'),
    ...base,
    kind: z.enum(['bar', 'line']).default('bar'),
    unit: z.string().trim().max(12).default(''),
    points: z.array(z.object({ label: text(16), value: z.number().finite().min(0) })).min(2).max(14),
  }),
  z.object({
    type: z.literal('counter'),
    ...base,
    value: z.number().finite().min(0).default(0),
    goal: z.number().finite().positive().nullable().default(null),
    step: z.number().finite().positive().default(1),
    unit: z.string().trim().max(12).default(''),
  }),
  z.object({ type: z.literal('timer'), ...base, minutes: z.number().min(1).max(180).default(25) }),
  z.object({ type: z.literal('pixel'), ...base, rows: z.array(z.string().max(200)).max(64).default([]).transform(fitPixels) }),
]);

export type Widget = z.infer<typeof WidgetSchema>;
export type WidgetType = Widget['type'];
export type WidgetOf<T extends WidgetType> = Extract<Widget, { type: T }>;

export const DEFAULT_SIZE: Record<WidgetType, { w: number; h: number }> = {
  note: { w: 3, h: 2 },
  todo: { w: 3, h: 3 },
  countdown: { w: 3, h: 3 },
  link: { w: 3, h: 2 },
  clock: { w: 2, h: 2 },
  weather: { w: 3, h: 3 },
  chart: { w: 4, h: 3 },
  counter: { w: 2, h: 2 },
  timer: { w: 2, h: 2 },
  pixel: { w: 4, h: 4 },
};

export const TYPE_NAME: Record<WidgetType, string> = {
  note: 'not',
  todo: 'yapılacaklar listesi',
  countdown: 'geri sayım',
  link: 'bağlantı listesi',
  clock: 'saat',
  weather: 'hava durumu',
  chart: 'grafik',
  counter: 'sayaç',
  timer: 'zamanlayıcı',
  pixel: 'çizim',
};

export const BoxSchema = z
  .object({
    id: z.string().min(1).max(40),
    widget: WidgetSchema,
    x: z.number().int().min(0),
    y: z.number().int().min(0).max(500),
    w: z.number().int().min(MIN_W).max(COLS),
    h: z.number().int().min(MIN_H).max(MAX_H),
    /** Bu kutudan kırmızı iple bağlanan kutular (bkz. ties.ts) */
    ties: z.array(z.string().max(40)).max(30).optional(),
  })
  .refine((b) => b.x + b.w <= COLS, 'kutu duvardan taşıyor');
export type Box = z.infer<typeof BoxSchema>;

/** Modelin (ya da yerleşik kuralların) verdiği, doğrulanmış karar. */
export type Place = { x?: number; y?: number; w?: number; h?: number };
export type Decision =
  | { action: 'create'; widget: Widget; place: Place; say: string }
  | { action: 'update'; targetId: string; widget: Widget; place: Place; say: string }
  | { action: 'delete'; targetId: string; say: string }
  | { action: 'tie' | 'untie'; targetId: string; otherId: string; say: string }
  | { action: 'ask'; say: string };

const RawDecision = z.object({
  action: z.enum(['create', 'update', 'delete', 'tie', 'untie', 'ask']),
  say: z.string().trim().max(300).default(''),
  targetId: z.string().optional(),
  otherId: z.string().optional(),
  widget: z.record(z.string(), z.unknown()).optional(),
  x: z.number().optional(),
  y: z.number().optional(),
  w: z.number().optional(),
  h: z.number().optional(),
});

/** null alanları "söylenmemiş" sayar; model isteğe bağlı alanları bazen null döndürür. */
function dropNulls(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(dropNulls);
  if (v && typeof v === 'object') {
    return Object.fromEntries(Object.entries(v).filter(([, x]) => x !== null).map(([k, x]) => [k, dropNulls(x)]));
  }
  return v;
}

export type ParseResult = { ok: true; decision: Decision } | { ok: false; reason: string };

/**
 * Dışarıdan gelen her karar buradan geçer. Şemaya uymayan çıktı tuvale ulaşamaz.
 * Güncellemede model yalnızca değişen alanları verebilir; eksikler eski kutudan tamamlanır.
 */
export function parseDecision(raw: unknown, boxes: readonly Box[]): ParseResult {
  const top = RawDecision.safeParse(dropNulls(raw));
  if (!top.success) return { ok: false, reason: issue(top.error) };
  const d = top.data;
  const place: Place = {};
  for (const k of ['x', 'y', 'w', 'h'] as const) if (d[k] !== undefined) place[k] = Math.round(d[k]);

  if (d.action === 'ask') {
    return d.say ? { ok: true, decision: { action: 'ask', say: d.say } } : { ok: false, reason: 'soru metni boş' };
  }
  if (d.action === 'create') {
    const w = WidgetSchema.safeParse(d.widget);
    return w.success
      ? { ok: true, decision: { action: 'create', widget: w.data, place, say: d.say } }
      : { ok: false, reason: issue(w.error) };
  }
  const target = boxes.find((b) => b.id === d.targetId);
  if (!target) return { ok: false, reason: `duvarda "${d.targetId ?? ''}" kimlikli kutu yok` };
  if (d.action === 'delete') return { ok: true, decision: { action: 'delete', targetId: target.id, say: d.say } };
  if (d.action === 'tie' || d.action === 'untie') {
    const other = boxes.find((b) => b.id === d.otherId);
    if (!other || other.id === target.id) return { ok: false, reason: 'ip için iki ayrı kutu gerekir' };
    return { ok: true, decision: { action: d.action, targetId: target.id, otherId: other.id, say: d.say } };
  }

  const patch = d.widget ?? {};
  const sameType = patch.type === undefined || patch.type === target.widget.type;
  const merged = sameType
    ? { ...target.widget, ...patch }
    : { title: target.widget.title, color: target.widget.color, ...patch };
  const w = WidgetSchema.safeParse(merged);
  if (!w.success) return { ok: false, reason: issue(w.error) };
  return { ok: true, decision: { action: 'update', targetId: target.id, widget: w.data, place, say: d.say } };
}

function issue(e: z.ZodError): string {
  const i = e.issues[0];
  return i ? `${i.path.join('.') || 'kök'}: ${i.message}` : 'bilinmeyen şema hatası';
}
