import {addDays, shortDate, todayDate, weekStartOf} from '../format.js';
import {Icon} from './Icons.jsx';

export function WeekPicker({weekStart, onChange}) {
  const current = weekStartOf(todayDate());
  const label = weekStart === current ? 'This week' : weekStart === addDays(current, 7) ? 'Next week' : weekStart === addDays(current, -7) ? 'Last week' : null;
  return (
    <div className="flex items-center gap-2">
      <div className="flex items-center gap-1 rounded-xl border border-line bg-white p-1">
        <button type="button" className="btn btn-quiet btn-small size-8 px-0" aria-label="Show the previous week" onClick={() => onChange(addDays(weekStart, -7))}>
          <Icon name="left" className="size-4" strokeWidth={2.2} />
        </button>
        <p className="min-w-[124px] px-1 text-center leading-tight" aria-live="polite">
          <span className="block text-[13px] font-semibold">{shortDate(weekStart)} to {shortDate(addDays(weekStart, 6))}</span>
          {label && <span className="block text-[11px] text-muted">{label}</span>}
        </p>
        <button type="button" className="btn btn-quiet btn-small size-8 px-0" aria-label="Show the next week" onClick={() => onChange(addDays(weekStart, 7))}>
          <Icon name="right" className="size-4" strokeWidth={2.2} />
        </button>
      </div>
      {weekStart !== current && <button type="button" className="btn btn-small h-[42px]" onClick={() => onChange(current)}>This week</button>}
    </div>
  );
}
