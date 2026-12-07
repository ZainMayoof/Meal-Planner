const DAY_MS = 24 * 60 * 60 * 1000;

// The only source of "today". Tests inject a clock.
export function today(clock = () => new Date(), timeZone = 'Asia/Bahrain') {
  return new Intl.DateTimeFormat('en-CA', {timeZone, year: 'numeric', month: '2-digit', day: '2-digit'}).format(clock());
}

// Remembered because the planner compares the same few dates thousands of times.
const parsed = new Map();
function toUtc(date) {
  let ms = parsed.get(date);
  if (ms === undefined) {
    ms = Date.parse(`${date}T00:00:00Z`);
    if (parsed.size < 1000) parsed.set(date, ms);
  }
  return ms;
}
const fromUtc = ms => new Date(ms).toISOString().slice(0, 10);

export const isDate = value => /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(toUtc(value)) && fromUtc(toUtc(value)) === value;
export const addDays = (date, days) => fromUtc(toUtc(date) + days * DAY_MS);
export const daysBetween = (from, to) => Math.round((toUtc(to) - toUtc(from)) / DAY_MS);

const WEEKDAYS = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];
export const weekdayName = date => WEEKDAYS[new Date(toUtc(date)).getUTCDay()];
// Weeks start on Sunday.
export const weekStartOf = date => addDays(date, -new Date(toUtc(date)).getUTCDay());
