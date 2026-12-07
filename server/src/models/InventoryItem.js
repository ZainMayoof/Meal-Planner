import mongoose from 'mongoose';
import {CATEGORIES, UNITS} from '../domain/units.js';

const inventorySchema = new mongoose.Schema({
  userId: {type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true},
  // Null for free-text items such as "tofu". Those are never used for recipe matching.
  ingredientId: {type: String, default: null},
  name: {type: String, required: true, trim: true, minlength: 2, maxlength: 60},
  category: {type: String, enum: CATEGORIES, default: 'Pantry'},
  quantity: {type: Number, required: true, min: 0},
  unit: {type: String, enum: UNITS, required: true},
  grams: {type: Number, min: 0, default: null},
  gramsIsEstimate: {type: Boolean, default: false},
  expiryDate: {type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/},
  status: {type: String, enum: ['active', 'empty'], default: 'active'}
}, {strict: 'throw', versionKey: false, timestamps: true});

inventorySchema.index({userId: 1, ingredientId: 1, expiryDate: 1});

export const InventoryItem = mongoose.model('InventoryItem', inventorySchema, 'cooked_inventory_items');
