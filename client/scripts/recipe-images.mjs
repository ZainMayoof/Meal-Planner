// Makes small WebP copies of the recipe photos for the web app: 160, 360 and 720 px wide.
// The originals in catalogue/assets are 300 KB or more each; these are served from the CDN with the app.
// Run after changing catalogue photos: npm run images -w client
import {mkdir, readdir} from 'node:fs/promises';
import {basename, extname} from 'node:path';
import {fileURLToPath} from 'node:url';
import sharp from 'sharp';

const source = fileURLToPath(new URL('../../catalogue/assets/', import.meta.url));
const target = fileURLToPath(new URL('../public/recipes/', import.meta.url));
await mkdir(target, {recursive: true});

const files = (await readdir(source)).filter(file => /^cooked-\d+\.(jpe?g|png|webp)$/i.test(file));
for (const file of files) {
  const name = basename(file, extname(file));
  for (const width of [160, 360, 720]) {
    await sharp(`${source}${file}`)
      .resize({width, height: width, fit: 'cover', withoutEnlargement: true})
      .webp({quality: 72})
      .toFile(`${target}${name}-${width}.webp`);
  }
}
console.log(`Wrote ${files.length * 3} images to client/public/recipes/`);
