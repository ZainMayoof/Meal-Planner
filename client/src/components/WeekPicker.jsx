import {addDays, shortDate} from '../format.js';

export function WeekPicker({weekStart, onChange}) {
  return (
    <div className="flex items-center gap-2">
      <button type="button" className="btn btn-small" aria-label="Previous week" onClick={() => onChange(addDays(weekStart, -7))}>‹</button>
      <span className="text-sm font-bold whitespace-nowrap">{shortDate(weekStart)} to {shortDate(addDays(weekStart, 6))}</span>
      <button type="button" className="btn btn-small" aria-label="Next week" onClick={() => onChange(addDays(weekStart, 7))}>›</button>
    </div>
  );
}
