import {z} from 'zod';
import {ALLERGENS, DIETS} from './domain/preferences.js';

// Shared request schemas. Every route validates on the server, whatever the web app already checked.

// Letters, spaces and simple punctuation only: no markup or control characters.
export const nameSchema = z.string().trim()
  .min(2, 'Use at least 2 characters.')
  .max(60, 'Use at most 60 characters.')
  .regex(/^[\p{L}\p{M}\p{N} .'-]+$/u, 'Use letters, numbers, spaces, dots, hyphens and apostrophes only.');

export const emailSchema = z.string().trim().toLowerCase().max(254).pipe(z.email('Enter a valid email address.'));

export const preferenceFields = {
  diet: z.enum(DIETS),
  allergies: z.array(z.enum(ALLERGENS)).max(ALLERGENS.length).transform(list => [...new Set(list)]),
  dailyCalorieTarget: z.number().int().min(800).max(5000),
  proteinTargetG: z.number().min(0).max(500).nullable(),
  householdServings: z.number().int().min(1).max(8),
  weeklyBudgetBhd: z.number().positive().max(10000)
};

export const preferencesSchema = z.strictObject(preferenceFields).partial();
