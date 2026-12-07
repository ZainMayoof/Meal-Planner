import {readFileSync, readdirSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';

const root = fileURLToPath(new URL('../../src/', import.meta.url));
const files = readdirSync(root, {recursive: true, withFileTypes: true})
  .filter(entry => entry.isFile())
  .map(entry => join(entry.parentPath, entry.name));

// The seeded catalogue is the only recipe source.
test('the server never calls Spoonacular', () => {
  expect(files.length).toBeGreaterThan(10);
  expect(files.filter(file => /api\.spoonacular|SPOONACULAR_API_KEY|complexSearch/.test(readFileSync(file, 'utf8')))).toEqual([]);
});
