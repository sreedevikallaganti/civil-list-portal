'use client';

/* MeetingsOverview — the top of the Meetings page:
     StatusChips     one slim row of clickable status counts (replaces the 5 big tiles + the bar)
     OverdueReview   the overdue banner; "Review now" lists the meetings with Held / Moved / Cancelled
     TodayStrip      today's meetings (the next one highlighted, with Join / Prepare) + a peek at tomorrow
     RowQuickActions the buttons that appear on a meeting row on hover                                  */

import { useMemo, useState } from 'react';
import {
  AlertTriangle, CalendarClock, Check, ChevronRight, Copy, FileText, MapPin, RotateCcw, Video, X, XCircle,
} from 'lucide-react';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type M = Record<string, any>;

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const dayOf = (m: M) => String(m?.meeting_date || '').slice(0, 10);
const statusOf = (m: M) => String(m?.status || 'scheduled').toLowerCase();
const startMin = (m: M) => {
  const t = String(m?.meeting_time || '').trim().match(/^(\d{1,2}):(\d{2})(?:\s*(AM|PM))?/i);
  if (!t) return null;
  const h = t[3] ? (Number(t[1]) % 12) + (t[3].toUpperCase() === 'PM' ? 12 : 0) : Number(t[1]);
  return h * 60 + Number(t[2]);
};
const hhmm = (min: number) => `${String(Math.floor(min / 60) % 24).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;
const timeRange = (m: M) => {
  const s = startMin(m);
  if (s === null) return 'Time not set';
  const d = Number(m?.duration) || 0;
  return d ? `${hhmm(s)} – ${hhmm(s + d)}` : hhmm(s);
};
const placeOf = (m: M) => [m?.location, m?.city].map((x) => String(x || '').trim()).filter(Boolean).join(', ');

/* ─────────────────────────── 1 · status chips ─────────────────────────── */

const CHIPS = [
  { key: 'all', label: 'All', dot: 'bg-slate-400' },
  { key: 'scheduled', label: 'Scheduled', dot: 'bg-royal-500' },
  { key: 'completed', label: 'Completed', dot: 'bg-emerald-500' },
  { key: 'rescheduled', label: 'Rescheduled', dot: 'bg-amber-500' },
  { key: 'cancelled', label: 'Cancelled', dot: 'bg-rose-500' },
];

export function StatusChips({ counts, active, onPick }: {
  counts: Record<string, number>; active: string; onPick: (key: string) => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Filter by status">
      {CHIPS.map((c) => {
        const on = active === c.key;
        return (
          <button
            key={c.key}
            type="button"
            aria-pressed={on}
            onClick={() => onPick(on && c.key !== 'all' ? 'all' : c.key)}
            className={`inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-[13px] font-semibold transition-colors ${
              on ? 'border-royal-900 bg-royal-900 text-white' : 'border-stone-line bg-white text-slate-700 hover:border-royal-200'
            }`}
          >
            <span className={`h-2 w-2 rounded-full ${c.dot}`} aria-hidden="true" />
            {c.label}
            <span className={`tabular-nums ${on ? 'text-white' : 'text-slate-900'}`}>{counts[c.key] ?? 0}</span>
          </button>
        );
      })}
    </div>
  );
}

/* ─────────────────────────── 2 · overdue review ─────────────────────────── */

export function OverdueReview({
  meetings, title, who, fmtDate, onHeld, onMoved, onCancelled, onOpen, onDismiss,
}: {
  meetings: M[];
  title: (m: M) => string;
  who: (m: M) => string;
  fmtDate: (m: M) => string;
  onHeld: (m: M) => void;
  onMoved: (m: M) => void;
  onCancelled: (m: M) => void;
  onOpen: (m: M) => void;
  onDismiss: () => void;
}) {
  const [open, setOpen] = useState(false);
  const n = meetings.length;
  return (
    <div className="anim-fade-up overflow-hidden rounded-xl border border-rose-200 bg-rose-50">
      <div className="flex items-center gap-2.5 px-4 py-2">
        <AlertTriangle className="h-4 w-4 shrink-0 text-rose-600" />
        <p className="min-w-0 flex-1 truncate text-[13px] font-medium text-rose-800">
          <b className="font-semibold">{n} meeting{n > 1 ? 's' : ''} overdue</b>
          <span className="hidden sm:inline">: still marked Scheduled past {n > 1 ? 'their dates' : 'its date'}</span>
        </p>
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          className="shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold text-rose-700 underline-offset-2 transition-colors hover:bg-rose-100 hover:underline"
        >
          {open ? 'Hide' : 'Review'}
        </button>
        <button type="button" onClick={onDismiss} aria-label="Dismiss" className="shrink-0 rounded-full p-1 text-rose-400 transition-colors hover:bg-rose-100 hover:text-rose-600">
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
      {open && (
        <ul className="divide-y divide-rose-100 border-t border-rose-200 bg-white">
          {meetings.map((m) => (
            <li key={m.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-2.5 sm:px-5">
              <span className="w-28 shrink-0 text-xs font-medium text-slate-500">{fmtDate(m)}</span>
              <button type="button" onClick={() => onOpen(m)} className="min-w-0 flex-1 truncate text-left text-sm text-slate-800 hover:text-royal-700">
                <b className="font-semibold">{title(m)}</b>
                {who(m) && <span className="text-slate-500"> · {who(m)}</span>}
              </button>
              <span className="flex shrink-0 gap-1.5">
                <button type="button" onClick={() => onHeld(m)} className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700 hover:bg-emerald-100">
                  <Check className="h-3.5 w-3.5" /> Held
                </button>
                <button type="button" onClick={() => onMoved(m)} className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-700 hover:bg-amber-100">
                  <RotateCcw className="h-3.5 w-3.5" /> Moved
                </button>
                <button type="button" onClick={() => onCancelled(m)} className="inline-flex items-center gap-1 rounded-full border border-rose-200 bg-rose-50 px-3 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-100">
                  <XCircle className="h-3.5 w-3.5" /> Cancelled
                </button>
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/* ─────────────────────────── 3 · today strip ─────────────────────────── */

export function TodayStrip({
  meetings, title, who, onOpen, onHeld, onWeek, now = new Date(),
}: {
  meetings: M[];
  title: (m: M) => string;
  who: (m: M) => string;
  onOpen: (m: M) => void;
  onHeld: (m: M) => void;
  onWeek: () => void;
  now?: Date;
}) {
  const { today, tomorrow, next, nextLater } = useMemo(() => {
    const t = iso(now);
    const tm = iso(new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1));
    const live = meetings.filter((m) => !/cancel|reject/.test(statusOf(m)));
    const byTime = (a: M, b: M) => (startMin(a) ?? 9999) - (startMin(b) ?? 9999);
    const today = live.filter((m) => dayOf(m) === t).sort(byTime);
    const tomorrow = live.filter((m) => dayOf(m) === tm).sort(byTime);
    const nowMin = now.getHours() * 60 + now.getMinutes();
    // the next one = the first today that hasn't finished yet and is still scheduled
    const next = today.find((m) => statusOf(m) === 'scheduled' && ((startMin(m) ?? 0) + (Number(m.duration) || 30)) > nowMin) || null;
    const nextLater = today.length ? null : live
      .filter((m) => dayOf(m) > tm && statusOf(m) === 'scheduled')
      .sort((a, b) => dayOf(a).localeCompare(dayOf(b)) || byTime(a, b))[0] || null;
    return { today, tomorrow, next, nextLater };
  }, [meetings, now]);

  const nowMin = now.getHours() * 60 + now.getMinutes();
  const untilText = (m: M) => {
    const s = startMin(m);
    if (s === null) return '';
    const d = s - nowMin;
    if (d <= 0) return 'happening now';
    if (d < 60) return `in ${d} min`;
    return `in ${Math.floor(d / 60)} h ${d % 60 ? `${d % 60} min` : ''}`.trim();
  };
  const others = today.filter((m) => m !== next).slice(0, next ? 2 : 3);
  const dayLabel = (m: M) => new Date(`${dayOf(m)}T00:00:00`).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });

  return (
    <section aria-label="Today" className="anim-fade-up space-y-2.5">
      <div className="flex flex-wrap items-baseline gap-2">
        <h2 className="text-[15px] font-bold text-slate-900">Today</h2>
        <span className="text-xs text-slate-500">
          {today.length ? `${today.length} meeting${today.length > 1 ? 's' : ''}${next ? ` · next ${untilText(next)}` : ' · all done'}` : 'No meetings today'}
        </span>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {next && (
          <div className="flex flex-col gap-1.5 rounded-2xl bg-peri-500 p-4 text-white shadow-md shadow-peri-900/20">
            <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wide text-gold-100">
              <span>Next · {timeRange(next)}</span><span className="normal-case">{untilText(next)}</span>
            </div>
            <button type="button" onClick={() => onOpen(next)} className="truncate text-left text-[15px] font-semibold hover:underline">{title(next)}</button>
            <span className="truncate text-xs text-peri-50">{[who(next), next.meet_link ? 'Online' : placeOf(next)].filter(Boolean).join(' · ') || ' '}</span>
            <div className="mt-1.5 flex flex-wrap gap-2">
              {next.meet_link ? (
                <a href={next.meet_link} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 rounded-full bg-gold-400 px-3.5 py-1.5 text-xs font-bold text-royal-950 hover:bg-gold-300">
                  <Video className="h-3.5 w-3.5" /> Join
                </a>
              ) : placeOf(next) ? (
                <a href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(placeOf(next))}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 rounded-full bg-gold-400 px-3.5 py-1.5 text-xs font-bold text-royal-950 hover:bg-gold-300">
                  <MapPin className="h-3.5 w-3.5" /> Directions
                </a>
              ) : null}
              <button type="button" onClick={() => onOpen(next)} className="inline-flex items-center gap-1.5 rounded-full border border-white/25 px-3.5 py-1.5 text-xs font-semibold hover:bg-white/10">
                <FileText className="h-3.5 w-3.5" /> Prepare
              </button>
            </div>
          </div>
        )}
        {others.map((m) => (
          <div key={m.id} className="flex flex-col gap-1.5 rounded-2xl border border-stone-line bg-white p-4">
            <span className="text-[11px] font-bold text-royal-700">{timeRange(m)}{statusOf(m) === 'completed' ? ' · held' : ''}</span>
            <button type="button" onClick={() => onOpen(m)} className="truncate text-left text-[15px] font-semibold text-slate-900 hover:text-royal-700">{title(m)}</button>
            <span className="truncate text-xs text-slate-500">{[who(m), placeOf(m)].filter(Boolean).join(' · ') || ' '}</span>
            {statusOf(m) === 'scheduled' && (
              <div className="mt-1.5">
                <button type="button" onClick={() => onHeld(m)} className="inline-flex items-center gap-1.5 rounded-full border border-stone-line px-3 py-1.5 text-xs font-semibold text-slate-700 hover:border-emerald-300 hover:text-emerald-700">
                  <Check className="h-3.5 w-3.5" /> Mark held
                </button>
              </div>
            )}
          </div>
        ))}
        <div className="flex flex-col justify-center gap-1 rounded-2xl border-[1.5px] border-dashed border-stone-line p-4 text-[13px] text-slate-600">
          {tomorrow.length ? (
            <>
              <b className="text-slate-900">Tomorrow</b>
              {tomorrow.slice(0, 2).map((m) => (
                <button key={m.id} type="button" onClick={() => onOpen(m)} className="truncate text-left hover:text-royal-700">
                  {startMin(m) !== null ? `${hhmm(startMin(m)!)} ` : ''}{title(m)}
                </button>
              ))}
              {tomorrow.length > 2 && <span className="text-xs text-slate-500">+{tomorrow.length - 2} more</span>}
            </>
          ) : nextLater ? (
            <>
              <b className="text-slate-900">Nothing tomorrow</b>
              <button type="button" onClick={() => onOpen(nextLater)} className="truncate text-left hover:text-royal-700">
                Next: {dayLabel(nextLater)} · {title(nextLater)}
              </button>
            </>
          ) : (
            <><b className="text-slate-900">Nothing tomorrow</b><span className="text-xs text-slate-500">No upcoming meetings booked.</span></>
          )}
          <button type="button" onClick={onWeek} className="mt-1 inline-flex items-center gap-1 self-start text-xs font-bold text-royal-700 hover:text-royal-900">
            <CalendarClock className="h-3.5 w-3.5" /> See this week <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </section>
  );
}

/* ─────────────────────────── 4 · row quick actions ─────────────────────────── */

export function RowQuickActions({ meeting, canHeld, onHeld, onReschedule, onMinutes, onCopy }: {
  meeting: M;
  canHeld: boolean;
  onHeld: () => void;
  onReschedule: () => void;
  onMinutes: () => void;
  onCopy: () => void;
}) {
  const hasMinutes = !!String(meeting?.minutes || '').trim();
  const btn = 'inline-flex items-center gap-1 whitespace-nowrap rounded-full border border-stone-line bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 transition-colors hover:border-royal-200 hover:text-royal-700';
  const stop = (fn: () => void) => (e: React.MouseEvent) => { e.stopPropagation(); fn(); };
  return (
    <div className="pointer-events-none absolute right-14 top-1/2 z-[5] hidden -translate-y-1/2 items-center gap-1.5 rounded-full bg-white/95 p-1 opacity-0 shadow-md ring-1 ring-slate-200 transition-opacity duration-150 group-hover:pointer-events-auto group-hover:opacity-100 md:flex">
      {canHeld && <button type="button" onClick={stop(onHeld)} className={btn}><Check className="h-3 w-3" /> Held</button>}
      <button type="button" onClick={stop(onReschedule)} className={btn}><RotateCcw className="h-3 w-3" /> Reschedule</button>
      <button type="button" onClick={stop(onMinutes)} className={btn}><FileText className="h-3 w-3" /> {hasMinutes ? 'Minutes' : 'Add minutes'}</button>
      <button type="button" onClick={stop(onCopy)} className={`${btn} border-emerald-200 text-emerald-700 hover:border-emerald-300 hover:text-emerald-800`}><Copy className="h-3 w-3" /> Copy for WhatsApp</button>
    </div>
  );
}
