import mongoose from 'mongoose';
import {ALLERGENS, DIETS} from '../domain/preferences.js';

const {Schema} = mongoose;
const options = {strict: 'throw', versionKey: false};
const date = {type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/};
const grams = {ingredientId: {type: String, required: true}, grams: {type: Number, required: true, min: 0}};

const meal = new Schema({
  date,
  slot: {type: String, enum: ['breakfast', 'lunch', 'dinner'], required: true},
  recipeId: {type: String, required: true},
  title: {type: String, required: true},
  servings: {type: Number, required: true, min: 1, max: 12},
  kcalPerServing: {type: Number, default: null},
  estCostBhd: {type: Number, default: 0, min: 0},
  locked: {type: Boolean, default: false},
  source: {type: String, enum: ['generated', 'manual'], default: 'generated'},
  status: {type: String, enum: ['planned', 'cooked', 'skipped'], default: 'planned'},
  statusChangedAt: {type: Date, default: null},
  deductions: [new Schema({inventoryItemId: {type: Schema.Types.ObjectId, required: true}, ...grams}, {_id: false, ...options})],
  shortfall: [new Schema(grams, {_id: false, ...options})]
}, options);

const mealPlanSchema = new Schema({
  userId: {type: Schema.Types.ObjectId, ref: 'User', required: true},
  weekStart: date,
  timezone: {type: String, required: true},
  revision: {type: Number, default: 0},
  generatedAt: {type: Date, required: true},
  preferencesSnapshot: new Schema({
    diet: {type: String, enum: DIETS},
    allergies: [{type: String, enum: ALLERGENS}],
    dailyCalorieTarget: Number,
    householdServings: Number,
    weeklyBudgetBhd: Number
  }, {_id: false, ...options}),
  // A flat list, not nested days, so single meals can be updated with $elemMatch.
  meals: [meal],
  budget: new Schema({
    estimatedCostBhd: Number,
    weeklyBudgetBhd: Number,
    overBudget: Boolean,
    priceIsEstimate: {type: Boolean, default: true}
  }, {_id: false, ...options}),
  warnings: [new Schema({code: String, message: String}, {_id: false, ...options})]
}, {...options, timestamps: true});

mealPlanSchema.index({userId: 1, weekStart: 1}, {unique: true});

export const MealPlan = mongoose.model('MealPlan', mealPlanSchema, 'cooked_meal_plans');
