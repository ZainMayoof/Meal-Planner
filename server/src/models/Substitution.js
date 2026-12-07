import mongoose from 'mongoose';
import {Ingredient} from '../../../catalogue/src/models.mjs';

const ingredientId = {
  type: String,
  required: true,
  validate: {validator: async id => Boolean(await Ingredient.exists({id})), message: '{VALUE} is not a catalogue ingredient.'}
};

// Editing this data from an admin screen is UC11 (auth-admin branch).
const substitutionSchema = new mongoose.Schema({
  ingredientId,
  substituteId: ingredientId,
  // Grams of substitute that replace one gram of the ingredient.
  ratio: {type: Number, default: 1, min: 0.01},
  note: {type: String, default: '', trim: true}
}, {strict: 'throw', versionKey: false, timestamps: true});

substitutionSchema.index({ingredientId: 1, substituteId: 1}, {unique: true});

export const Substitution = mongoose.model('Substitution', substitutionSchema, 'cooked_substitutions');
