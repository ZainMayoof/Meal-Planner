import {round} from '../../../catalogue/src/calculations.mjs';
import {AppError} from '../middleware/errorHandler.js';
import {daysBetween} from './dates.js';

const SOON_DAYS = 3;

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
