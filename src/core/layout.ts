import { COLS, MAX_H, MIN_H, MIN_W, type Box } from './schema.ts';

export type Rect = { x: number; y: number; w: number; h: number };

const clampInt = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, Math.round(v)));

export function clampRect(r: Rect): Rect {
  const w = clampInt(r.w, MIN_W, COLS);
  const h = clampInt(r.h, MIN_H, MAX_H);
  return { w, h, x: clampInt(r.x, 0, COLS - w), y: clampInt(r.y, 0, 500) };
}

export const overlaps = (a: Rect, b: Rect) =>
  a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

/** Soldan sağa, yukarıdan aşağıya ilk boş yer. */
export function findFree(boxes: readonly Rect[], w: number, h: number): { x: number; y: number } {
  for (let y = 0; ; y++) {
    for (let x = 0; x + w <= COLS; x++) {
      if (!boxes.some((b) => overlaps({ x, y, w, h }, b))) return { x, y };
    }
  }
}

/**
 * Bir kutuyu istenen yere koyar. Sabitlenen kutu tam oraya gelir; yalnızca
 * onunla (ya da ittiği kutularla) çakışanlar aşağı kayar, kalanlar yerinden oynamaz.
 */
export function placeBox(boxes: readonly Box[], id: string, rect: Rect): Box[] {
  const r = clampRect(rect);
  const placed: Rect[] = [r];
  const moved = new Map<string, Rect>([[id, r]]);
  const others = boxes.filter((b) => b.id !== id).sort((a, b) => a.y - b.y || a.x - b.x);
  for (const b of others) {
    const p: Rect = { x: b.x, y: b.y, w: b.w, h: b.h };
    for (let hit = placed.find((q) => overlaps(p, q)); hit; hit = placed.find((q) => overlaps(p, q))) p.y = hit.y + hit.h;
    placed.push(p);
    moved.set(b.id, p);
  }
  return boxes.map((b) => ({ ...b, ...moved.get(b.id)! }));
}

export const wallRows = (boxes: readonly Rect[]) => boxes.reduce((m, b) => Math.max(m, b.y + b.h), 0);
