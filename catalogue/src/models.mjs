import mongoose from 'mongoose';
const {Schema} = mongoose;
const text = {type: String, required: true, trim: true};
const positive = {type: Number, required: true, min: Number.MIN_VALUE};
const nonnegative = {type: Number, required: true, min: 0};
const options = {strict: 'throw', versionKey: false};
const nutrient = new Schema({kcal: nonnegative, proteinG: nonnegative, carbsG: nonnegative, fatG: nonnegative, fiberG: {type:Number,min:0,default:null}}, {_id:false,...options});
const ingredientSchema = new Schema({
  id: {...text, unique:true}, name:text, aliases:[String], state:text, baseUnit:{type:String, enum:['g'], required:true},
  productId: {type:String,default:null}, costExempt:{type:Boolean,default:false}, allergens:[String],
  nutrition:{fdcId:positive, description:text, sourceUrl:text, per100g:{type:nutrient,required:true}},
  notes:[String]
},options);
const productSchema = new Schema({
  id:{...text,unique:true}, name:text, store:text, url:{type:String,required:true,match:/^https:\/\/www\.talabat\.com\/bahrain\/(?:talabat-mart\/product|grocery|restaurant)\//},
  priceBhd:nonnegative, packageQuantity:positive, packageUnit:{type:String,enum:['g','ml','piece'],required:true}, usableGrams:{type:Number,min:Number.MIN_VALUE,default:null},
  conversionNote:text, evidence:{url:text,level:{type:String,enum:['product-page','category-listing','store-listing'],required:true},observedOn:text,crawlAge:text,listedPriceBhd:nonnegative},
  availability:{type:String,enum:['unconfirmed','unavailable'],required:true}, notes:[String]
},options);
const nullableNumber = {type:Number,min:0,default:null};
const nutritionEstimate = new Schema({perServing:{type:nutrient,default:null},missingIngredients:[String],missingNutrients:[String]},{_id:false,...options});
const costEstimate = new Schema({currency:{type:String,enum:['BHD'],required:true},totalBhd:nullableNumber,perServingBhd:nullableNumber,missingIngredients:[String]},{_id:false,...options});
const recipeSchema = new Schema({
  id:{...text,unique:true}, title:text, primaryCategory:{type:String,enum:['breakfast','lunch','dinner'],required:true},
  eligibleMeals:{type:[String],enum:['breakfast','lunch','dinner'],required:true}, servings:positive, servingDescription:text, estimatedMinutes:positive,
  source:{spoonacularId:positive,title:text,url:text,verifiedOn:text},
  authorship:{type:String,enum:['independent Cooked formulation'],required:true}, kitchenTested:{type:Boolean,required:true},
  ingredients:{type:[new Schema({ingredientId:text,grams:positive,preparation:String},{_id:false,...options})],validate:v=>v.length>0},
  instructions:{type:[String],validate:v=>v.length>=3}, allergens:[String], imageId:text,
  nutrition:{type:nutritionEstimate,required:true}, cost:{type:costEstimate,required:true}
},options);
const imageSchema = new Schema({
  id:{...text,unique:true},recipeId:text,path:text,sourceUrl:text
},options);
export const Ingredient=mongoose.model('CookedIngredient',ingredientSchema,'cooked_ingredients');
export const Product=mongoose.model('CookedProduct',productSchema,'cooked_products');
export const Recipe=mongoose.model('CookedRecipe',recipeSchema,'cooked_recipes');
export const ImageAsset=mongoose.model('CookedImageAsset',imageSchema,'cooked_images');
