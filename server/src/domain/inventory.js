import {round} from '../../../catalogue/src/calculations.mjs';
import {AppError} from '../middleware/errorHandler.js';
import {addDays, daysBetween} from './dates.js';

const SOON_DAYS = 3;

export const MAX_EXPIRY_YEARS = 10;

// Not in the past, and not so far ahead that it is clearly a typo (for example 9999-12-31).
export function assertExpiry(date, todayDate) {
  let message;
  if (date < todayDate) message = 'Expiry date cannot be in the past.';
  else if (date > addDays(todayDate, MAX_EXPIRY_YEARS * 366)) message = `Expiry date must be within ${MAX_EXPIRY_YEARS} years.`;
  if (message) throw new AppError('VALIDATION_ERROR', message, [{field: 'expiryDate', message}]);
}

export function presentLot(item, todayDate) {
  const {_id, userId, ...fields} = item;
  return {id: _id, ...fields, ...withExpiry(item, todayDate)};
}

function withExpiry(item, todayDate) {
  const daysToExpiry = daysBetween(todayDate, item.expiryDate);
  const expiryState = daysToExpiry < 0 ? 'expired' : daysToExpiry <= SOON_DAYS ? 'soon' : 'ok';
  return {daysToExpiry, expiryState};
}

// Adding to an existing lot. Mixed units are combined in grams.
export function mergeLot(lot, added) {
  // A free-text item has no grams: only the same unit is merged, by quantity.
  if (lot.grams === null || added.grams === null) return {quantity: round(lot.quantity + added.quantity)};
  const grams = round(lot.grams + added.grams);
  const sameUnit = lot.unit === added.unit;
  return {
    quantity: sameUnit ? round(lot.quantity + added.quantity) : grams,
    unit: sameUnit ? lot.unit : 'g',
    grams,
    gramsIsEstimate: lot.gramsIsEstimate || added.gramsIsEstimate
  };
}

// request is {quantity, unit, grams}. Stock never goes below zero.
export function useStock(item, request) {
  if (item.grams === null) {
    if (request.unit !== item.unit) {
      throw new AppError('UNIT_NOT_CONVERTIBLE', `This item can only be used in ${item.unit}.`);
    }
    const quantity = Math.max(0, round(item.quantity - request.quantity));
    return {changes: {quantity, status: quantity > 0 ? 'active' : 'empty'}, usedGrams: null};
  }
  const usedGrams = Math.min(request.grams, item.grams);
  const grams = round(item.grams - usedGrams);
  const quantity = grams > 0 ? round(item.quantity * grams / item.grams) : 0;
  return {changes: {grams, quantity, status: grams > 0 ? 'active' : 'empty'}, usedGrams};
}
