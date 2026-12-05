import {load} from '../src/io.mjs';
import {validateCatalogue} from '../src/validation.mjs';
import {Recipe,Ingredient,Product,ImageAsset} from '../src/models.mjs';
const data=load();const errors=validateCatalogue(data,{ready:process.argv.includes('--ready')});
for(const [Model,rows] of [[Recipe,data.recipes],[Ingredient,data.ingredients],[Product,data.products],[ImageAsset,data.images]]) for(const row of rows){const e=new Model(row).validateSync();if(e) errors.push(`${row.id}: ${e.message}`);}
if(errors.length){console.error(errors.join('\n'));process.exitCode=1;}else console.log('Catalogue structure and calculations valid'+(process.argv.includes('--ready')?'; import ready':'; draft gaps retained'));
