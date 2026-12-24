import { fold } from '../../src/core/rules.ts';
import { plan } from '../../src/core/apply.ts';
import { BoxSchema, type Box } from '../../src/core/schema.ts';
import type { IntentRequest } from '../../src/core/prompt.ts';
import golden from './golden.json' with { type: 'json' };

interface Step {
  action?: string;
  targetId?: string;
  otherId?: string;
  widget?: Record<string, unknown>;
}
export interface Case {
  id: string;
  utterance: string;
  wall?: boolean;
  selectedId?: string;
  /** Çok adımlı sözlerde steps, tek adımlılarda doğrudan karar */
  expect: Step & { steps?: Step[] };
}
export const cases = golden.cases as Case[];
export const wall: Box[] = golden.wall.map((b) => BoxSchema.parse(b));

export const request = (c: Case): IntentRequest => ({
  utterance: c.utterance,
  boxes: c.wall ? wall : [],
  selectedId: c.selectedId,
  now: golden.now,
});

/** Beklenen alanların tümü sonuçta aynı değerde mi? Metinler büyük/küçük harf ayırmadan karşılaştırılır. */
function diff(want: unknown, got: unknown, path: string): string[] {
  if (Array.isArray(want)) {
    if (!Array.isArray(got) || got.length !== want.length) return [`${path}: ${want.length} öğe beklendi, ${Array.isArray(got) ? got.length : 'yok'}`];
    return want.flatMap((w, i) => diff(w, got[i], `${path}[${i}]`));
  }
  if (want && typeof want === 'object') return Object.entries(want).flatMap(([k, w]) => diff(w, (got as Record<string, unknown> | undefined)?.[k], path ? `${path}.${k}` : k));
  const norm = (v: unknown) => (typeof v === 'string' ? fold(v).replace(/\/$/, '') : v);
  return norm(want) === norm(got) ? [] : [`${path}: ${JSON.stringify(want)} beklendi, ${JSON.stringify(got)} geldi`];
}

export interface Verdict {
  id: string;
  schemaOk: boolean;
  typeOk: boolean;
  problems: string[];
}

export function judge(c: Case, raw: unknown): Verdict {
  let n = 0;
  const p = plan(raw, c.wall ? wall : [], () => `yeni${++n}`, new Date(golden.now));
  if (!p.ok) return { id: c.id, schemaOk: false, typeOk: false, problems: [p.reason] };
  const want: Step[] = c.expect.steps ?? [c.expect];
  const got = ('ask' in p ? [{ action: 'ask' }] : p.steps) as Step[];
  const typeOk = got.length === want.length && want.every((w, i) => got[i]!.action === w.action && (!w.widget || got[i]!.widget?.type === w.widget.type));
  return { id: c.id, schemaOk: true, typeOk, problems: diff(want, got, 'adım') };
}
