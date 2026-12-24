import { clampRect, findFree, placeBox } from './layout.ts';
import { DEFAULT_SIZE, parseDecision, toLocalIso, type Box, type Decision, type Widget } from './schema.ts';
import { removeBox, tie, untie } from './ties.ts';

export type BoxState = 'yeni' | 'degisti' | 'gidiyor';

/** Bir sözün duvardaki önizlemesi. "Evet" denene kadar hiçbir yere kaydedilmez. */
export interface Proposal {
  say: string;
  /** Duvarın öneriyle birlikteki hâli; kaldırılacak kutular hâlâ içindedir */
  boxes: Box[];
  states: Record<string, BoxState>;
}

const MAX_STEPS = 6;

function withStart(w: Widget, now: Date): Widget {
  return w.type === 'countdown' && !w.start ? { ...w, start: toLocalIso(now) } : w;
}

function applyStep(d: Exclude<Decision, { action: 'ask' }>, boxes: Box[], newId: string, now: Date): Box[] {
  switch (d.action) {
    case 'delete':
      return boxes;
    case 'tie':
      return tie(boxes, d.targetId, d.otherId);
    case 'untie':
      return untie(boxes, d.targetId, d.otherId);
    case 'create': {
      const size = DEFAULT_SIZE[d.widget.type];
      const r = clampRect({ x: 0, y: 0, w: d.place.w ?? size.w, h: d.place.h ?? size.h });
      const spot = d.place.x !== undefined && d.place.y !== undefined ? { x: d.place.x, y: d.place.y } : findFree(boxes, r.w, r.h);
      const box: Box = { id: newId, widget: withStart(d.widget, now), ...clampRect({ ...r, ...spot }) };
      return placeBox([...boxes, box], newId, box);
    }
    case 'update': {
      const old = boxes.find((b) => b.id === d.targetId)!;
      const next = boxes.map((b) => (b.id === old.id ? { ...b, widget: withStart(d.widget, now) } : b));
      return placeBox(next, old.id, { x: old.x, y: old.y, w: old.w, h: old.h, ...d.place });
    }
  }
}

export type PlanResult = { ok: true; ask: string } | { ok: true; proposal: Proposal; steps: Decision[] } | { ok: false; reason: string };

/**
 * Modelin ya da kuralların ham çıktısını adım adım doğrulayıp önizlemeye çevirir.
 * Bir adım bile şemaya uymazsa önerinin tamamı reddedilir.
 * "yeni1" gibi geçici adlar, aynı söz içinde kurulan kutulara ip bağlamayı sağlar.
 */
export function plan(raw: unknown, boxes: Box[], makeId: () => string, now: Date, open?: Proposal): PlanResult {
  const top = (raw && typeof raw === 'object' ? raw : {}) as { say?: unknown; steps?: unknown };
  const list = Array.isArray(top.steps) ? top.steps : [raw];
  if (!list.length || list.length > MAX_STEPS) return { ok: false, reason: `1-${MAX_STEPS} adım beklenir, ${list.length} geldi` };
  const say = typeof top.say === 'string' ? top.say.trim().slice(0, 300) : '';

  const names = new Map<string, string>();
  const real = (v: unknown) => (typeof v === 'string' ? (names.get(v) ?? v) : v);
  const states: Record<string, BoxState> = { ...open?.states };
  const steps: Decision[] = [];
  let current = boxes;
  for (const item of list) {
    if (!item || typeof item !== 'object') return { ok: false, reason: 'adım bir nesne değil' };
    const s = item as Record<string, unknown>;
    const isNew = s.action === 'create';
    const parsed = parseDecision({ ...s, say, targetId: isNew ? undefined : real(s.targetId), otherId: real(s.otherId) }, current);
    if (!parsed.ok) return parsed;
    const d = parsed.decision;
    if (d.action === 'ask') return { ok: true, ask: d.say };
    steps.push(d);
    const id = d.action === 'create' ? makeId() : d.targetId;
    if (isNew && typeof s.targetId === 'string') names.set(s.targetId, id);
    current = applyStep(d, current, id, now);
    if (d.action === 'create') states[id] = 'yeni';
    else if (d.action === 'update' && states[id] !== 'yeni') states[id] = 'degisti';
    else if (d.action === 'delete') {
      // Henüz asılmamış kutuyu silmek, onu öneriden çıkarmaktır.
      if (states[id] === 'yeni') {
        current = removeBox(current, id);
        delete states[id];
      } else states[id] = 'gidiyor';
    }
  }
  return { ok: true, steps, proposal: { say, boxes: current, states } };
}

/** Öneri onaylanınca duvarın alacağı hâl. */
export const accepted = (p: Proposal): Box[] =>
  Object.entries(p.states).reduce((b, [id, s]) => (s === 'gidiyor' ? removeBox(b, id) : b), p.boxes);
