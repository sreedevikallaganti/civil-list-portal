'use client';
/* MoreMenu — the Meetings page's secondary tools (Key persons, Follow-ups, Day brief) behind one
   "More" button, so the header keeps only Search and New Meeting. A dot on the button means
   follow-ups are due (rose when one is overdue). */
import { useEffect, useRef, useState, type ComponentType } from 'react';
import { ChevronDown, MoreHorizontal } from 'lucide-react';

export type MoreItem = {
  label: string;
  hint: string;
  icon: ComponentType<{ className?: string }>;
  count?: number;
  countTone?: 'neutral' | 'amber' | 'rose';
  onSelect: () => void;
};

const TONE = { neutral: 'bg-slate-100 text-slate-600', amber: 'bg-amber-100 text-amber-800', rose: 'bg-rose-100 text-rose-700' };

export default function MoreMenu({ items, dot }: { items: MoreItem[]; dot?: 'amber' | 'rose' | null }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', onDown); document.removeEventListener('keydown', onKey); };
  }, [open]);

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="menu"
        aria-expanded={open}
        className="relative inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-semibold text-slate-600 transition-colors hover:border-royal-200 hover:text-royal-700"
      >
        <MoreHorizontal className="h-3.5 w-3.5" /> More
        <ChevronDown className={`h-3.5 w-3.5 transition-transform ${open ? 'rotate-180' : ''}`} />
        {dot && <span aria-label="Follow-ups due" className={`absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full ring-2 ring-white ${dot === 'rose' ? 'bg-rose-500' : 'bg-amber-500'}`} />}
      </button>
      {open && (
        <div role="menu" className="absolute right-0 z-40 mt-2 w-64 overflow-hidden rounded-2xl border border-slate-200 bg-white p-1.5 shadow-xl shadow-slate-900/10">
          {items.map(({ label, hint, icon: Icon, count, countTone = 'neutral', onSelect }) => (
            <button
              key={label}
              type="button"
              role="menuitem"
              onClick={() => { setOpen(false); onSelect(); }}
              className="flex w-full items-start gap-3 rounded-xl px-3 py-2.5 text-left transition-colors hover:bg-royal-50"
            >
              <Icon className="mt-0.5 h-4 w-4 shrink-0 text-royal-600" />
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold text-slate-800">{label}</span>
                <span className="block text-xs text-slate-500">{hint}</span>
              </span>
              {!!count && <span className={`mt-0.5 rounded-full px-1.5 py-0.5 text-[10px] font-bold tabular-nums ${TONE[countTone]}`}>{count}</span>}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
