import {Icon} from './Icons.jsx';

// Three plated recipes on the forest "table": the picture Cooked uses for itself.
export function Plates({className = ''}) {
  return (
    <div aria-hidden="true" className={`relative mx-auto aspect-[5/4] w-full max-w-[460px] ${className}`}>
      <img src="/recipes/cooked-06-720.webp" alt="" width="260" height="260" fetchPriority="high"
        className="plate absolute top-[4%] left-[2%] w-[54%] border-[6px]" />
      <img src="/recipes/cooked-12-360.webp" alt="" width="180" height="180"
        className="plate absolute top-0 right-[4%] w-[38%] border-[5px]" />
      <img src="/recipes/cooked-28-720.webp" alt="" width="220" height="220"
        className="plate absolute right-[14%] bottom-0 w-[46%] border-[6px]" />
      <span className="absolute bottom-[10%] left-0 flex items-center gap-2 rounded-xl bg-paper px-3 py-2 text-[13px] font-semibold text-ink shadow-pop">
        <span className="grid size-6 place-items-center rounded-full bg-amber-soft text-amber"><Icon name="clock" className="size-3.5" strokeWidth={2.2} /></span>
        Spinach used before it expires
      </span>
      <span className="absolute top-[46%] right-0 flex items-center gap-2 rounded-xl bg-paper px-3 py-2 text-[13px] font-semibold text-ink shadow-pop">
        <span className="grid size-6 place-items-center rounded-full bg-mint text-forest"><Icon name="check" className="size-3.5" strokeWidth={2.4} /></span>
        Within budget
      </span>
    </div>
  );
}
