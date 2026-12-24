/** Kırmızı ip: iki kutuyu birbirine bağlar. Bazı çiftler bağlanınca birlikte çalışır. */
import type { Box, WidgetOf } from './schema.ts';

export type Pair = [string, string];
export const pairKey = (a: string, b: string) => [a, b].sort().join('~');

export function pairs(boxes: readonly Box[]): Pair[] {
  const ids = new Set(boxes.map((b) => b.id));
  const seen = new Map<string, Pair>();
  for (const b of boxes) for (const o of b.ties ?? []) if (o !== b.id && ids.has(o)) seen.set(pairKey(b.id, o), [b.id, o]);
  return [...seen.values()];
}

export const tied = (boxes: readonly Box[], a: string, b: string) => pairs(boxes).some((p) => pairKey(...p) === pairKey(a, b));

export function tie(boxes: readonly Box[], a: string, b: string): Box[] {
  if (a === b || tied(boxes, a, b)) return [...boxes];
  return boxes.map((x) => (x.id === a ? { ...x, ties: [...(x.ties ?? []), b] } : x));
}

export function untie(boxes: readonly Box[], a: string, b: string): Box[] {
  return boxes.map((x) => {
    if (x.id !== a && x.id !== b) return x;
    const other = x.id === a ? b : a;
    return { ...x, ties: (x.ties ?? []).filter((t) => t !== other) };
  });
}

/** Kutuyu, ona uzanan iplerle birlikte kaldırır. */
export const removeBox = (boxes: readonly Box[], id: string): Box[] =>
  boxes.filter((b) => b.id !== id).map((b) => (b.ties?.includes(id) ? { ...b, ties: b.ties.filter((t) => t !== id) } : b));

const neighbours = (boxes: readonly Box[], id: string) =>
  pairs(boxes)
    .filter((p) => p.includes(id))
    .map(([a, b]) => boxes.find((x) => x.id === (a === id ? b : a))!);

const num = (n: number) => n.toLocaleString('tr-TR', { maximumFractionDigits: 1 });

function rate(left: number, days: number, unit: string): string {
  return left >= days ? `günde ${num(Math.ceil((left / days) * 10) / 10)} ${unit}` : `${Math.floor(days / left)} günde 1 ${unit}`;
}

/** Geri sayıma bağlı liste ya da hedefli sayaç varsa yetişmek için gereken tempo. */
export function tempo(boxes: readonly Box[], id: string, now: Date): string[] {
  const me = boxes.find((b) => b.id === id)?.widget;
  if (me?.type !== 'countdown' || !me.target) return [];
  const days = Math.ceil((new Date(me.target).getTime() - now.getTime()) / 86_400_000);
  if (days <= 0) return [];
  return neighbours(boxes, id).flatMap(({ widget: w }) => {
    if (w.type === 'todo' && w.items.length) {
      const left = w.items.filter((i) => !i.done).length;
      return [`${w.title}: ${left ? rate(left, days, 'madde') : 'bitti'}`];
    }
    if (w.type === 'counter' && w.goal !== null) {
      const left = w.goal - w.value;
      return [`${w.title}: ${left > 0 ? rate(Math.ceil(left), days, w.unit || 'adım') : 'bitti'}`];
    }
    return [];
  });
}

/** Zamanlayıcı bitince ona bağlı sayaçlar bir adım artar. */
export function ring(boxes: readonly Box[], timerId: string): Box[] {
  const ids = new Set(neighbours(boxes, timerId).filter((b) => b.widget.type === 'counter').map((b) => b.id));
  return boxes.map((b) => {
    if (!ids.has(b.id)) return b;
    const w = b.widget as WidgetOf<'counter'>;
    return { ...b, widget: { ...w, value: w.value + w.step } };
  });
}

/** İşi biten kâğıtlar: vakti geçmiş geri sayım ya da bütün maddeleri işaretli liste. */
export function finished(boxes: readonly Box[], now: Date): { box: Box; why: string } | undefined {
  for (const box of boxes) {
    const w = box.widget;
    if (w.type === 'countdown' && w.target && new Date(w.target) < now) return { box, why: `“${w.title}” için beklenen gün geçti.` };
    if (w.type === 'todo' && w.items.length > 0 && w.items.every((i) => i.done)) return { box, why: `“${w.title}” listesindeki her şey bitti.` };
  }
  return undefined;
}
