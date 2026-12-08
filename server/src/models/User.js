import mongoose from 'mongoose';
import {ALLERGENS, DIETS} from '../domain/preferences.js';

const options = {strict: 'throw', versionKey: false};

export const ROLES = ['user', 'admin'];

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
  email: {type: String, trim: true, lowercase: true, unique: true, sparse: true, maxlength: 254},
  // bcrypt hash. Never selected unless a query asks for it with .select('+passwordHash').
  passwordHash: {type: String, select: false},
  role: {type: String, enum: ROLES, default: 'user'},
  // A disabled account cannot sign in, and its existing tokens stop working.
  disabled: {type: Boolean, default: false},
  // Raised to sign the user out everywhere: tokens carrying an older version are refused.
  tokenVersion: {type: Number, default: 0, min: 0},
  lastLoginAt: {type: Date, default: null},
  // Until this time an admin may view the user's kitchen data to help them (Table 2.1).
  supportAccessUntil: {type: Date, default: null},
  preferences: {type: preferences, default: () => ({})}
}, {...options, timestamps: true});

export const User = mongoose.model('User', userSchema, 'cooked_users');
