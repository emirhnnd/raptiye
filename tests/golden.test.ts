import { describe, expect, test } from 'vitest';
import { decideByRules } from '../src/core/rules.ts';
import { TYPE_NAME } from '../src/core/schema.ts';
import { cases, judge, request } from './golden/check.ts';

describe('golden set', () => {
  test('en az 10 niyet var ve katalogdaki her tür geçiyor', () => {
    expect(cases.length).toBeGreaterThanOrEqual(10);
    const types = new Set(cases.map((c) => c.expect.widget?.type));
    for (const t of Object.keys(TYPE_NAME)) expect(types).toContain(t);
  });

  test.each(cases.map((c) => [c.id, c] as const))('yerleşik kurallar: %s', (_, c) => {
    expect(judge(c, decideByRules(request(c)))).toEqual({ id: c.id, schemaOk: true, typeOk: true, problems: [] });
  });

  test('aynı istek her seferinde aynı kararı verir', () => {
    for (const c of cases) expect(decideByRules(request(c))).toEqual(decideByRules(request(c)));
  });
});
