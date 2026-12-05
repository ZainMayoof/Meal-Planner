import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {readFileSync,readdirSync} from 'node:fs';
import {calculateRecipe} from '../src/calculations.mjs';
import {validateCatalogue} from '../src/validation.mjs';
import {load,root,read} from '../src/io.mjs';
import {Ingredient,Product,Recipe,ImageAsset} from '../src/models.mjs';
const food={id:'oats',productId:'p',nutrition:{per100g:{kcal:400,proteinG:10,carbsG:60,fatG:10,fiberG:8}}};
const pack={id:'p',priceBhd:2,usableGrams:500};
const recipe={servings:2,ingredients:[{ingredientId:'oats',grams:150}]};
test('prorates usage cost and nutrition per serving',()=>{
 const x=calculateRecipe(recipe,[food],[pack]);assert.equal(x.cost.totalBhd,.6);assert.equal(x.cost.perServingBhd,.3);assert.equal(x.nutrition.perServing.kcal,300);
});
test('adds repeated ingredient amounts correctly',()=>{
 const r={servings:2,ingredients:[{ingredientId:'oats',grams:300},{ingredientId:'oats',grams:300}]};const x=calculateRecipe(r,[food],[pack]);assert.equal(x.cost.totalBhd,2.4);assert.equal(x.cost.perServingBhd,1.2);
});
test('missing prices remain null instead of becoming free',()=>{
 const x=calculateRecipe(recipe,[food],[]);assert.equal(x.cost.totalBhd,null);assert.equal(x.cost.perServingBhd,null);assert.deepEqual(x.cost.missingIngredients,['oats']);
});
test('unknown package edible weight cannot produce a price',()=>assert.equal(calculateRecipe(recipe,[food],[{...pack,usableGrams:null}]).cost.totalBhd,null));
test('zero-price product can be represented without treating missing price as zero',()=>assert.equal(calculateRecipe(recipe,[food],[{...pack,priceBhd:0}]).cost.totalBhd,0));
test('missing fibre does not erase known calories or become zero',()=>{
 const f=structuredClone(food);f.nutrition.per100g.fiberG=null;const x=calculateRecipe(recipe,[f],[pack]);assert.equal(x.nutrition.perServing.kcal,300);assert.equal(x.nutrition.perServing.fiberG,null);assert.deepEqual(x.nutrition.missingNutrients,['fiberG']);
});
test('rejects zero or invalid serving and ingredient amounts',()=>{
 for(const servings of [0,-1,NaN,Infinity]) assert.throws(()=>calculateRecipe({...recipe,servings},[food],[pack]));
 for(const grams of [0,-1,NaN,Infinity]) assert.throws(()=>calculateRecipe({...recipe,ingredients:[{ingredientId:'oats',grams}]},[food],[pack]));
});
test('rejects unknown ingredients',()=>assert.throws(()=>calculateRecipe(recipe,[],[pack]),/Unknown ingredient/));
test('real catalogue has unique sources, exact categories and cross-eligible mains',()=>assert.deepEqual(validateCatalogue(load()),[]));
test('every exported record passes its Mongoose schema offline',()=>{
 const d=load();for(const [M,rows] of [[Ingredient,d.ingredients],[Product,d.products],[Recipe,d.recipes],[ImageAsset,d.images]]) for(const r of rows) assert.equal(new M(r).validateSync(),undefined,r.id);
});
test('schema rejects negative product prices and recipe quantities',()=>{
 const d=load();assert.ok(new Product({...d.products[0],priceBhd:-1}).validateSync());const r=structuredClone(d.recipes[0]);r.ingredients[0].grams=-1;assert.ok(new Recipe(r).validateSync());
});
test('validator detects duplicate references and stale totals',()=>{
 const d=load();d.recipes[1].source.spoonacularId=d.recipes[0].source.spoonacularId;d.recipes[0].nutrition.perServing.kcal+=100;const e=validateCatalogue(d);assert.ok(e.some(x=>x.includes('duplicate source')));assert.ok(e.some(x=>x.includes('stale nutrition')));
});
test('validator rejects unsafe image paths',()=>{
 const d=load();Object.assign(d.images[0],{path:'../.env'});const e=validateCatalogue(d);assert.ok(e.some(x=>x.includes('unsafe image')));
});
test('completed catalogue passes import readiness checks',()=>assert.deepEqual(validateCatalogue(load(),{ready:true}),[]));
test('seed dry run opens no database connection',()=>{
 const child=spawnSync(process.execPath,[new URL('../scripts/seed.mjs',import.meta.url).pathname.replace(/^\/(.:)/,'$1')],{encoding:'utf8',env:{...process.env,MONGODB_URI:'mongodb://127.0.0.1:1',MONGODB_DB:'must_not_connect'}});assert.equal(child.status,0);assert.match(child.stdout,/Dry run passed/);
});
test('offline runtime modules never call Spoonacular',()=>{
 for(const name of readdirSync(new URL('src/',root))) {const s=readFileSync(new URL(`src/${name}`,root),'utf8');assert.doesNotMatch(s,/api\.spoonacular|SPOONACULAR_API_KEY|fetch\(/);}
});

test('unknown calories cannot be marked complete',()=>{
 const f=structuredClone(food);f.nutrition.per100g.kcal=null;const x=calculateRecipe(recipe,[f],[pack]);assert.equal(x.nutrition.perServing,null);
});
test('price must match its recorded evidence',()=>{const d=load();d.products[0].evidence.listedPriceBhd+=1;assert.ok(validateCatalogue(d).some(x=>x.includes('price evidence')));});
test('estimated nutrition fields are validated by Mongoose',()=>{const d=load();d.recipes[0].nutrition.perServing.kcal=-1;assert.ok(new Recipe(d.recipes[0]).validateSync());});

test('every recipe source matches a retrieved Spoonacular reference',()=>{const refs=new Map(read('discovery').rows.flatMap(r=>r.candidates).map(r=>[r.id,r]));for(const r of load().recipes){assert.ok(refs.has(r.source.spoonacularId),r.id);assert.equal(r.source.title,refs.get(r.source.spoonacularId).title);}});
