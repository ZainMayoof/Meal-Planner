import mongoose from 'mongoose';

const options = {strict: 'throw', versionKey: false};

// Only the check-off state is stored. The list itself is derived from the plan and fridge.
const item = new mongoose.Schema({
  ingredientId: {type: String, required: true},
  purchased: {type: Boolean, default: false},
  purchasedAt: {type: Date, default: null},
  packs: {type: Number, min: 0, default: null},
  costBhd: {type: Number, min: 0, default: null},
  // No default: rows saved before this field existed must stay unknown.
  addedToInventory: {type: Boolean}
}, {_id: false, ...options});

const shoppingListSchema = new mongoose.Schema({
  userId: {type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true},
  weekStart: {type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/},
  items: [item]
}, {...options, timestamps: true});

shoppingListSchema.index({userId: 1, weekStart: 1}, {unique: true});

export const ShoppingList = mongoose.model('ShoppingList', shoppingListSchema, 'cooked_shopping_lists');
