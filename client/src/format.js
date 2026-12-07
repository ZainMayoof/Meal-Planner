export const SLOTS = ['breakfast', 'lunch', 'dinner'];
export const ALLERGENS = ['egg', 'milk', 'wheat', 'peanut', 'tree-nut', 'fish', 'soy', 'crustacean'];
export const UNITS = ['pcs', 'g', 'kg', 'ml', 'L', 'bags', 'cans', 'boxes', 'cups'];
export const CATEGORIES = ['Produce', 'Pantry', 'Dairy'];

export const capitalise = text => text.charAt(0).toUpperCase() + text.slice(1);
export const bhd = value => (value === null || value === undefined ? 'No price' : `BD ${Number(value).toFixed(3)}`);
export const grams = value => (value >= 1000 ? `${Math.round(value / 10) / 100} kg` : `${Math.round(value * 10) / 10} g`);

// Dates are 'YYYY-MM-DD' strings in Bahrain time. UTC is used only so they never shift a day.
const asUtc = date => new Date(`${date}T00:00:00Z`);
export const todayDate = () => new Intl.DateTimeFormat('en-CA', {timeZone: 'Asia/Bahrain'}).format(new Date());
export function addDays(date, days) {
  const next = asUtc(date);
  next.setUTCDate(next.getUTCDate() + days);
  return next.toISOString().slice(0, 10);
}
export const weekStartOf = date => addDays(date, -asUtc(date).getUTCDay());
export const shortDate = date => asUtc(date).toLocaleDateString('en-GB', {day: 'numeric', month: 'short', timeZone: 'UTC'});
export const weekdayName = date => asUtc(date).toLocaleDateString('en-GB', {weekday: 'short', timeZone: 'UTC'});

export function expiryText(days) {
  if (days < 0) return 'Expired';
  if (days === 0) return 'Today';
  if (days === 1) return 'Tomorrow';
  return `In ${days} days`;
}
