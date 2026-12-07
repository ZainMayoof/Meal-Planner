import mongoose from 'mongoose';
import {ALLERGENS, DIETS} from '../domain/preferences.js';

const options = {strict: 'throw', versionKey: false};

// Password and role fields are deliberately absent: Hamza adds them (auth-admin branch).
const preferences = new mongoose.Schema({
  diet: {type: String, enum: DIETS, default: 'balanced'},
  allergies: {type: [{type: String, enum: ALLERGENS}], default: []},
  dailyCalorieTarget: {type: Number, min: 800, max: 5000, default: 2000},
  proteinTargetG: {type: Number, min: 0},
  householdServings: {type: Number, min: 1, max: 8, default: 2},
  weeklyBudgetBhd: {type: Number, min: 0.001, default: 40}
}, {_id: false, ...options});

const userSchema = new mongoose.Schema({
  name: {type: String, required: true, trim: true, minlength: 2, maxlength: 60},
  email: {type: String, trim: true, lowercase: true, unique: true, sparse: true},
  preferences: {type: preferences, default: () => ({})}
}, {...options, timestamps: true});

export const User = mongoose.model('User', userSchema, 'cooked_users');
