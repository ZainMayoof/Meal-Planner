import {allocate} from '../../src/domain/allocator.js';

const lot = (id, grams, expiryDate, extra = {}) => ({id, ingredientId: 'rice', grams, expiryDate, status: 'active', ...extra});

test('uses the earliest expiry first, skips expired lots and keeps the input unchanged', () => {
  const lots = [lot('later', 100, '2026-12-20'), lot('expired', 500, '2026-12-06'), lot('sooner', 60, '2026-12-08')];
  const before = structuredClone(lots);
  const {byIngredient, remainingLots} = allocate({rice: 100, egg: 50}, lots, '2026-12-07');

  expect(byIngredient.rice).toEqual({
    requiredGrams: 100,
    coveredGrams: 100,
    fromLots: [{lotId: 'sooner', grams: 60, expiryDate: '2026-12-08'}, {lotId: 'later', grams: 40, expiryDate: '2026-12-20'}]
  });
  expect(byIngredient.egg).toEqual({requiredGrams: 50, coveredGrams: 0, fromLots: []});
  expect(remainingLots.map(item => item.grams)).toEqual([60, 500, 0]);
  expect(lots).toEqual(before);
});

test('ignores empty and free-text lots, and reports partial cover', () => {
  const lots = [lot('a', 30, '2026-12-09'), lot('b', 90, '2026-12-09', {status: 'empty'}), lot('c', null, '2026-12-09', {ingredientId: null})];
  expect(allocate({rice: 100}, lots, '2026-12-07').byIngredient.rice.coveredGrams).toBe(30);
});
