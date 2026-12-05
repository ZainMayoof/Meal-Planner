import {read,write} from '../src/io.mjs';
import {calculateRecipe} from '../src/calculations.mjs';
const ingredients=read('ingredients'), products=read('products'), images=read('images');
const recipes=read('formulations').map(r=>{
 const calculated=calculateRecipe(r,ingredients,products);
 return {...r,...calculated};
});
write('data/recipes.json',recipes);
write('reports/status.json',{recipeCount:recipes.length,categoryCounts:Object.fromEntries(['breakfast','lunch','dinner'].map(c=>[c,recipes.filter(r=>r.primaryCategory===c).length])),ingredientCount:ingredients.length,productCount:products.length,completeCostCount:recipes.filter(x=>x.cost.totalBhd!==null).length,completeNutritionCount:recipes.filter(x=>x.nutrition.perServing!==null).length,imageCount:images.filter(x=>x.path).length,missingProductIngredients:ingredients.filter(x=>!x.productId&&!x.costExempt).map(x=>x.id)});
console.log('Built '+recipes.length+' recipes. See reports/status.json for readiness.');
