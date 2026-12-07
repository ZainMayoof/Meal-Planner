import mongoose from 'mongoose';

// Profile fields only. Credentials and roles belong to the auth-admin branch.
const userSchema = new mongoose.Schema({
  name: {type: String, required: true, trim: true, minlength: 2, maxlength: 60},
  email: {type: String, trim: true, lowercase: true},
  preferences: {
    diet: {type: String, enum: ['Vegetarian', 'Balanced', 'Vegan'], default: 'Balanced'},
    calorieTarget: {type: Number, min: 800, max: 5000, default: 2000},
    weeklyBudgetBhd: {type: Number, min: 0.001, default: null},
    allergies: {type: [String], default: []}
  }
}, {timestamps: true});

export const User = mongoose.model('User', userSchema);
