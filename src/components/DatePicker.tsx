'use client';

/* DatePicker — the app's mini calendar for picking one date (follow-up dates and the like).

   A field that opens a popover calendar:
     • quick picks — Tomorrow, In 3 days, Next week, In 2 weeks, In a month
     • click the month name for a month grid, then the year for a year grid (birth dates in a click or two)
     • Monday-first weeks, today ringed, weekends tinted, dates before `min` disabled
     • `marks`: dots on days that already have something (meetings, follow-ups) — with a tooltip
     • keyboard: ← → ↑ ↓ move, Enter picks, PageUp / PageDown change month, Esc closes
   Value in and out: 'YYYY-MM-DD' ('' = none). */

import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { CalendarDays, ChevronLeft, ChevronRight, X } from 'lucide-react';

export type DateMark = { count: number; label?: string; tone?: 'violet' | 'amber' | 'rose' | 'emerald' };

const pad = (n: number) => String(n).padStart(2, '0');
export const isoOf = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parse = (iso: string) => {
  const d = new Date(`${iso}T00:00:00`);
  return Number.isNaN(d.getTime()) ? null : d;
};
const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const daysBetween = (a: string, b: string) => Math.round((Date.UTC(+b.slice(0, 4), +b.slice(5, 7) - 1, +b.slice(8, 10)) - Date.UTC(+a.slice(0, 4), +a.slice(5, 7) - 1, +a.slice(8, 10))) / 86_400_000);
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DOT: Record<NonNullable<DateMark['tone']>, string> = {
  violet: 'bg-violet-500', amber: 'bg-amber-500', rose: 'bg-rose-500', emerald: 'bg-emerald-500',
};

/** "in 5 days", "tomorrow", "3 days ago" — relative to today. */
export function relativeDay(iso: string, today = isoOf(new Date())) {
  const n = daysBetween(today, iso);
  if (n === 0) return 'today';
  if (n === 1) return 'tomorrow';
  if (n === -1) return 'yesterday';
  const far = (d: number) => (d < 60 ? `${d} days` : d < 730 ? `${Math.round(d / 30)} months` : `${Math.floor(d / 365)} years`);
  return n > 0 ? `in ${far(n)}` : `${far(-n)} ago`;
}

export default function DatePicker({
  value, onChange, min, max, marks, placeholder = 'Pick a date', disabled, clearable = true,
  quickPicks = true, className = '', 'aria-label': ariaLabel,
  id, buttonClassName, showRelative = true, defaultView, required,
}: {
  value: string;
  onChange: (iso: string) => void;
  min?: string;                       // earliest selectable date (inclusive)
  max?: string;                       // latest selectable date (inclusive)
  marks?: Record<string, DateMark>;   // dots on busy days
  placeholder?: string;
  disabled?: boolean;
  clearable?: boolean;
  quickPicks?: boolean;
  className?: string;
  'aria-label'?: string;
  id?: string;
  buttonClassName?: string;          // replaces the field's look (to match a form's own inputs)
  showRelative?: boolean;            // "· in 5 days" after the date
  defaultView?: string;              // month to open on when empty, e.g. ~35 years back for a date of birth
  required?: boolean;
}) {
  const today = isoOf(new Date());
  const [open, setOpen] = useState(false);
  const startOf = () => parse(value) || parse(defaultView || '') || parse(min || '') || new Date();
  const [view, setView] = useState<Date>(() => {
    const d = startOf();
    return new Date(d.getFullYear(), d.getMonth(), 1);
  });
  const [mode, setMode] = useState<'days' | 'months' | 'years'>('days');
  const [cursor, setCursor] = useState(value || min || today); // keyboard focus
  const [upward, setUpward] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const gridRef = useRef<HTMLDivElement>(null);

  const allowed = (iso: string) => (!min || iso >= min) && (!max || iso <= max);

  /* opening: show the chosen month, decide whether to open up or down */
  useEffect(() => {
    if (!open) return;
    const d = startOf();
    setView(new Date(d.getFullYear(), d.getMonth(), 1));
    setCursor(value || (min && min > today ? min : isoOf(d)));
    setMode('days');
    const r = rootRef.current?.getBoundingClientRect();
    setUpward(!!r && window.innerHeight - r.bottom < 420 && r.top > 420);
    const away = (e: MouseEvent) => { if (!rootRef.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('mousedown', away);
    requestAnimationFrame(() => gridRef.current?.focus());
    return () => document.removeEventListener('mousedown', away);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const pick = (iso: string) => {
    if (!allowed(iso)) return;
    onChange(iso);
    setOpen(false);
  };

  /* the 6-week grid, Monday first, with the neighbouring months' days greyed */
  const cells = useMemo(() => {
    const first = new Date(view.getFullYear(), view.getMonth(), 1);
    const start = addDays(first, -((first.getDay() + 6) % 7));
    return Array.from({ length: 42 }, (_, i) => addDays(start, i));
  }, [view]);

  const quick = useMemo(() => {
    const t = new Date();
    const list = [
      { label: 'Tomorrow', d: addDays(t, 1) },
      { label: 'In 3 days', d: addDays(t, 3) },
      { label: 'Next week', d: addDays(t, 7) },
      { label: 'In 2 weeks', d: addDays(t, 14) },
      { label: 'In a month', d: new Date(t.getFullYear(), t.getMonth() + 1, t.getDate()) },
    ];
    return list.map((q) => ({ ...q, iso: isoOf(q.d) })).filter((q) => allowed(q.iso));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [min, max, open]);

  const minMonth = min ? min.slice(0, 7) : '';
  const viewMonth = `${view.getFullYear()}-${pad(view.getMonth() + 1)}`;
  const canPrev = !minMonth || viewMonth > minMonth;
  const canNext = !max || viewMonth < max.slice(0, 7);
  const step = (n: number) => setView((v) => new Date(v.getFullYear(), v.getMonth() + n, 1));
  const yearStart = view.getFullYear() - (((view.getFullYear() % 12) + 12) % 12); // 12-year pages

  const onGridKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const moves: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
    const c = parse(cursor) || new Date();
    let next: Date | null = null;
    if (e.key in moves) next = addDays(c, moves[e.key]);
    else if (e.key === 'PageUp') next = new Date(c.getFullYear(), c.getMonth() - 1, c.getDate());
    else if (e.key === 'PageDown') next = new Date(c.getFullYear(), c.getMonth() + 1, c.getDate());
    else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(cursor); return; }
    else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); e.nativeEvent.stopImmediatePropagation(); setOpen(false); return; }
    if (!next) return;
    e.preventDefault();
    setCursor(isoOf(next));
    if (next.getMonth() !== view.getMonth() || next.getFullYear() !== view.getFullYear()) setView(new Date(next.getFullYear(), next.getMonth(), 1));
  };

  const label = value && parse(value)
    ? parse(value)!.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })
    : '';

  return (
    <div ref={rootRef} className={`relative ${className}`}>
      {/* the field */}
      <button type="button" id={id} disabled={disabled} onClick={() => setOpen((o) => !o)} aria-haspopup="dialog" aria-expanded={open}
        aria-label={ariaLabel || placeholder} aria-required={required || undefined}
        className={`flex w-full items-center gap-2 text-left transition-all focus:outline-none disabled:cursor-not-allowed disabled:opacity-50 ${
          buttonClassName ?? `rounded-xl border bg-white px-3.5 py-2.5 text-sm text-slate-800 focus:ring-4 focus:ring-violet-500/10 ${
            open ? 'border-violet-400 ring-4 ring-violet-500/10' : 'border-slate-200 hover:border-slate-300'}`}`}>
        <CalendarDays className="h-4 w-4 shrink-0 text-violet-500" />
        <span className={`min-w-0 flex-1 truncate ${value ? 'font-medium' : 'opacity-60'}`}>
          {label || placeholder}
          {value && showRelative && <span className="ml-1.5 text-xs font-normal opacity-60">· {relativeDay(value, today)}</span>}
        </span>
        {value && clearable && !disabled && (
          <span role="button" tabIndex={0} aria-label="Clear date"
            onClick={(e) => { e.stopPropagation(); onChange(''); }}
            onKeyDown={(e) => { if (e.key === 'Enter') { e.stopPropagation(); onChange(''); } }}
            className="rounded-full p-1 text-slate-400 transition-colors hover:bg-rose-50 hover:text-rose-500">
            <X className="h-3.5 w-3.5" />
          </span>
        )}
      </button>

      {/* the calendar */}
      {open && (
        <div role="dialog" aria-label="Choose a date"
          className={`absolute left-0 z-40 w-[19.5rem] max-w-[calc(100vw-2rem)] rounded-2xl border border-slate-200 bg-white p-3 shadow-2xl shadow-violet-500/10 ${
            upward ? 'bottom-[calc(100%+6px)]' : 'top-[calc(100%+6px)]'}`}>

          {quickPicks && quick.length > 0 && mode === 'days' && (
            <div className="mb-2.5 flex flex-wrap gap-1">
              {quick.map((q) => (
                <button key={q.label} type="button" onClick={() => pick(q.iso)}
                  className={`rounded-full px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                    value === q.iso ? 'bg-violet-600 text-white' : 'bg-slate-100 text-slate-600 hover:bg-violet-50 hover:text-violet-700'}`}>
                  {q.label}
                </button>
              ))}
            </div>
          )}

          {/* header: ‹ Month Year › — the label switches to the month / year chooser */}
          <div className="mb-1.5 flex items-center justify-between">
            <button type="button" onClick={() => (mode === 'days' ? step(-1) : setView((v) => new Date(v.getFullYear() - (mode === 'years' ? 12 : 1), v.getMonth(), 1)))}
              disabled={mode === 'days' ? !canPrev : !!min && (mode === 'years' ? yearStart : view.getFullYear()) <= +min.slice(0, 4)}
              aria-label={mode === 'days' ? 'Previous month' : mode === 'years' ? 'Earlier years' : 'Previous year'}
              className="flex h-7 w-7 items-center justify-center rounded-full text-slate-500 transition-colors hover:bg-violet-50 hover:text-violet-700 disabled:cursor-not-allowed disabled:opacity-30 disabled:hover:bg-transparent">
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button type="button" onClick={() => setMode((m) => (m === 'days' ? 'months' : m === 'months' ? 'years' : 'days'))}
              className="rounded-lg px-2 py-1 text-xs font-bold text-slate-800 transition-colors hover:bg-violet-50 hover:text-violet-700"
              aria-label={mode === 'days' ? 'Choose month' : mode === 'months' ? 'Choose year' : 'Back to days'}>
              {mode === 'days' ? view.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })
                : mode === 'months' ? view.getFullYear() : `${yearStart} – ${yearStart + 11}`}
            </button>
            <button type="button" onClick={() => (mode === 'days' ? step(1) : setView((v) => new Date(v.getFullYear() + (mode === 'years' ? 12 : 1), v.getMonth(), 1)))}
              disabled={mode === 'days' ? !canNext : !!max && (mode === 'years' ? yearStart + 11 : view.getFullYear()) >= +max.slice(0, 4)}
              aria-label={mode === 'days' ? 'Next month' : mode === 'years' ? 'Later years' : 'Next year'}
              className="flex h-7 w-7 items-center justify-center rounded-full text-slate-500 transition-colors hover:bg-violet-50 hover:text-violet-700 disabled:cursor-not-allowed disabled:opacity-30 disabled:hover:bg-transparent">
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          {mode === 'years' ? (
            <div className="grid grid-cols-3 gap-1.5 py-1">
              {Array.from({ length: 12 }, (_, i) => yearStart + i).map((y) => {
                const off = (!!min && y < +min.slice(0, 4)) || (!!max && y > +max.slice(0, 4));
                const here = y === view.getFullYear();
                return (
                  <button key={y} type="button" disabled={off}
                    onClick={() => { setView(new Date(y, view.getMonth(), 1)); setMode('months'); }}
                    className={`rounded-xl py-2.5 text-xs font-semibold transition-colors disabled:cursor-not-allowed disabled:text-slate-300 ${
                      here ? 'bg-violet-600 text-white' : String(y) === today.slice(0, 4) ? 'text-violet-700 ring-1 ring-inset ring-violet-300 hover:bg-violet-50' : 'text-slate-700 hover:bg-slate-100'}`}>
                    {y}
                  </button>
                );
              })}
            </div>
          ) : mode === 'months' ? (
            <div className="grid grid-cols-3 gap-1.5 py-1">
              {MONTHS.map((name, i) => {
                const ym = `${view.getFullYear()}-${pad(i + 1)}`;
                const off = (!!minMonth && ym < minMonth) || (!!max && ym > max.slice(0, 7));
                const here = ym === viewMonth;
                return (
                  <button key={name} type="button" disabled={off}
                    onClick={() => { setView(new Date(view.getFullYear(), i, 1)); setMode('days'); }}
                    className={`rounded-xl py-2.5 text-xs font-semibold transition-colors disabled:cursor-not-allowed disabled:text-slate-300 ${
                      here ? 'bg-violet-600 text-white' : ym === today.slice(0, 7) ? 'text-violet-700 ring-1 ring-inset ring-violet-300 hover:bg-violet-50' : 'text-slate-700 hover:bg-slate-100'}`}>
                    {name}
                  </button>
                );
              })}
            </div>
          ) : (
            <>
              <div className="grid grid-cols-7 text-center text-[10px] font-bold uppercase text-slate-400">
                {['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'].map((d, i) => <span key={d} className={`py-1 ${i > 4 ? 'text-slate-300' : ''}`}>{d}</span>)}
              </div>
              <div ref={gridRef} tabIndex={0} onKeyDown={onGridKey} role="grid" aria-label="Days"
                className="grid grid-cols-7 gap-0.5 rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-violet-400/40">
                {cells.map((d) => {
                  const iso = isoOf(d);
                  const inMonth = d.getMonth() === view.getMonth();
                  const ok = allowed(iso);
                  const sel = iso === value;
                  const isToday = iso === today;
                  const isCursor = iso === cursor;
                  const weekend = d.getDay() === 0 || d.getDay() === 6;
                  const mark = marks?.[iso];
                  return (
                    <button key={iso} type="button" tabIndex={-1} disabled={!ok} onClick={() => pick(iso)}
                      onMouseEnter={() => ok && setCursor(iso)}
                      title={mark ? `${mark.label || `${mark.count} already`}` : undefined}
                      aria-selected={sel} aria-label={d.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
                      className={`relative flex h-9 flex-col items-center justify-center rounded-lg text-xs transition-all ${
                        sel ? 'bg-violet-600 font-bold text-white shadow-md shadow-violet-500/30'
                          : !ok ? 'cursor-not-allowed text-slate-300 line-through decoration-slate-200'
                          : isCursor ? 'bg-violet-50 font-semibold text-violet-800'
                          : !inMonth ? 'text-slate-300 hover:bg-slate-50'
                          : weekend ? 'bg-slate-50/70 text-slate-500 hover:bg-violet-50'
                          : 'font-medium text-slate-700 hover:bg-violet-50'
                      } ${isToday && !sel ? 'ring-1 ring-inset ring-violet-400 text-violet-700' : ''}`}>
                      {d.getDate()}
                      {mark && ok && (
                        <span className="absolute bottom-1 flex gap-0.5">
                          {Array.from({ length: Math.min(mark.count, 3) }, (_, i) => (
                            <span key={i} className={`h-1 w-1 rounded-full ${sel ? 'bg-white' : DOT[mark.tone || 'violet']}`} />
                          ))}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </>
          )}

          {/* footer */}
          <div className="mt-2 flex items-center justify-between border-t border-slate-100 pt-2 text-[11px]">
            <button type="button" disabled={!allowed(today)} onClick={() => pick(today)}
              className="rounded-full px-2 py-1 font-semibold text-violet-700 hover:bg-violet-50 disabled:cursor-not-allowed disabled:text-slate-300 disabled:hover:bg-transparent">
              Today
            </button>
            {marks && <span className="inline-flex items-center gap-1 text-slate-400"><span className="h-1.5 w-1.5 rounded-full bg-violet-500" />already booked</span>}
            {value && clearable ? (
              <button type="button" onClick={() => { onChange(''); setOpen(false); }}
                className="rounded-full px-2 py-1 font-semibold text-slate-500 hover:bg-rose-50 hover:text-rose-600">Clear</button>
            ) : <span />}
          </div>
        </div>
      )}
    </div>
  );
}

/** Today as 'YYYY-MM-DD'. */
export const todayIso = () => isoOf(new Date());

/** The 1st of this month, `n` years back — where a date-of-birth calendar opens. */
export const yearsAgo = (n: number) => {
  const d = new Date();
  return isoOf(new Date(d.getFullYear() - n, d.getMonth(), 1));
};
