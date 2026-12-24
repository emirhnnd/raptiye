import { expect, test } from 'vitest';
import { decideByRules } from '../src/core/rules.ts';

test.each([
  ['15 Ocak saat 09:00 finaline geri sayım', 'Final'],
  ['Final sınavıma geri sayım koy', 'Final sınavı'],
  ['Doğum günüme geri sayım', 'Doğum günü'],
  ['Su takibi, hedef 8 bardak', 'Su'],
  ['Çalışma saatlerimin grafiği: Pzt 2, Sal 3', 'Çalışma saatlerim'],
  ['Yılbaşına kaç gün kaldı?', 'Yılbaşı'],
  ["Samsun'da hava nasıl", 'Samsun'],
])('%s → %s', (utterance, title) => {
  expect(decideByRules({ utterance, boxes: [], now: '2026-12-24T19:30' })).toMatchObject({ widget: { title } });
});

test('içinde sayı olan maddeler grafiğe dönüşmez', () => {
  const d = decideByRules({ utterance: 'yapılacaklar: ünite 1, ünite 2, ünite 3', boxes: [], now: '2026-12-24T19:30' });
  expect(d).toMatchObject({ widget: { type: 'todo', items: [{ text: 'Ünite 1' }, { text: 'Ünite 2' }, { text: 'Ünite 3' }] } });
});
