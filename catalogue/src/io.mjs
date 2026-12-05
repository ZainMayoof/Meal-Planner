import {readFileSync, writeFileSync} from 'node:fs';
export const root = new URL('../', import.meta.url);
export const read = name => JSON.parse(readFileSync(new URL(`data/${name}.json`, root), 'utf8'));
export const write = (name, data) => writeFileSync(new URL(name, root), JSON.stringify(data, null, 2) + '\n');
export const load = () => ({recipes: read('recipes'), ingredients: read('ingredients'), products: read('products'), images: read('images')});
