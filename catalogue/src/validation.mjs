import {existsSync} from 'node:fs';
import {resolve, relative, isAbsolute} from 'node:path';
import {fileURLToPath} from 'node:url';
import {calculateRecipe} from './calculations.mjs';
import {root} from './io.mjs';
export function validateCatalogue(data, {ready=false}={}) {
  const errors=[]; const {recipes,ingredients,products,images}=data;
  for(const [name,rows] of Object.entries(data)) {
    const seen=new Set(); for(const row of rows) {if(!row.id || seen.has(row.id)) errors.push(`${name}: duplicate or absent id ${row.id}`); seen.add(row.id);}
  }
  const counts={breakfast:10,lunch:15,dinner:15};
  if(recipes.length!==40) errors.push('Expected 40 recipes');
  for(const [cat,n] of Object.entries(counts)) if(recipes.filter(x=>x.primaryCategory===cat).length!==n) errors.push(`Expected ${n} ${cat} recipes`);
  const sourceIds=new Set();const productIds=new Set(products.map(x=>x.id));
  for(const i of ingredients) if(i.productId && !productIds.has(i.productId)) errors.push(`${i.id}: missing product reference`);
  for(const product of products) {
    if(!Number.isFinite(product.priceBhd) || product.priceBhd<0 || !Number.isFinite(product.packageQuantity) || product.packageQuantity<=0) errors.push(`${product.id}: invalid price or package`);
    if(!product.evidence?.url || !product.evidence?.observedOn || product.priceBhd!==product.evidence.listedPriceBhd) errors.push(`${product.id}: missing or inconsistent price evidence`);
  }
  for(const r of recipes) {
    if(!Number.isInteger(r.source?.spoonacularId) || sourceIds.has(r.source.spoonacularId)) errors.push(`${r.id}: invalid or duplicate source`);
    sourceIds.add(r.source?.spoonacularId);
    if(!r.eligibleMeals.includes(r.primaryCategory) || (r.primaryCategory!=='breakfast' && !['lunch','dinner'].every(m=>r.eligibleMeals.includes(m)))) errors.push(`${r.id}: invalid meal eligibility`);
    if(!r.instructions?.length || !r.servingDescription) errors.push(`${r.id}: instructions/serving absent`);
    try {const calculated=calculateRecipe(r,ingredients,products); for(const key of ['nutrition','cost']) if(JSON.stringify(calculated[key])!==JSON.stringify(r[key])) errors.push(`${r.id}: stale ${key}`);} catch(e){errors.push(`${r.id}: ${e.message}`);}
    const image=images.find(x=>x.id===r.imageId && x.recipeId===r.id);
    if(!image) errors.push(`${r.id}: absent image manifest`);
    if(image) {
      const base=fileURLToPath(new URL('assets/',root)); const path=resolve(fileURLToPath(root),image.path||'');const rel=relative(base,path);
      if(!image.path || rel.startsWith('..') || isAbsolute(rel) || !existsSync(path)) errors.push(`${r.id}: missing or unsafe image path`);
      if(!image.sourceUrl) errors.push(`${r.id}: missing image source`);
    }
    if(ready && (r.cost.totalBhd===null || r.nutrition.perServing===null || !image?.path)) errors.push(`${r.id}: not ready for import`);
  }
  return errors;
}
