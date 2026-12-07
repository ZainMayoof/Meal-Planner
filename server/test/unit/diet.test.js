import {load} from '../../../catalogue/src/io.mjs';
import {dietTags} from '../../src/domain/diet.js';

const {recipes} = load();
const count = (tag, breakfast) => recipes.filter(
  recipe => dietTags(recipe).includes(tag) && (recipe.primaryCategory === 'breakfast') === breakfast
).length;

test('vegetarian options in the real catalogue', () => {
  expect(count('vegetarian', true)).toBe(10);
  expect(count('vegetarian', false)).toBe(7);
});

test('vegan options in the real catalogue', () => {
  expect(count('vegan', true)).toBe(0);
  expect(recipes.filter(recipe => dietTags(recipe).includes('vegan')).map(recipe => recipe.id))
    .toEqual(['cooked-16', 'cooked-34', 'cooked-37']);
});
