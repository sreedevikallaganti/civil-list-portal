'use client';

/* Dashboard charts — one row of three equal cards, each a different kind of chart:
     1. Meetings by month — area + line over the last 12 months, crosshair tooltip on hover
     2. Where meetings stand — donut by status (Completed / Scheduled / Rescheduled / Cancelled)
     3. When you meet — heatmap: weekday × time of day, all time or one dated week
   Plain SVG/HTML, no chart library. Categorical colours checked with the dataviz validator
   (#07528B logo blue, #F59E0B amber, #0D9488 teal; Cancelled is a neutral grey). Gold sits below 3:1 on
   white, so every donut slice also has a labelled legend row with its count. */

import { useMemo, useState } from 'react';
import { useNow } from '@/lib/useNow';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Meeting = Record<string, any>;

const ROYAL = '#07528B';

const statusOf = (m: Meeting) => String(m.status_flag || m.status || '').toLowerCase();
const isCancelled = (s: string) => s.includes('cancel') || s.includes('reject');
const dayOf = (m: Meeting) => String(m.meeting_date || '').slice(0, 10);
const pad = (n: number) => String(n).padStart(2, '0');

function Card({ title, sub, children, footer }: { title: string; sub: string; children: React.ReactNode; footer?: React.ReactNode }) {
  return (
    <section className="anim-fade-up flex h-full flex-col rounded-2xl border border-stone-line bg-white p-5 shadow-sm">
      <h2 className="font-display text-lg font-medium text-slate-900">{title}</h2>
      <p className="mt-0.5 text-xs text-slate-500">{sub}</p>
      <div className="mt-4 flex flex-1 flex-col justify-center">{children}</div>
      {footer && <div className="mt-4 border-t border-slate-100 pt-3 text-xs text-slate-500">{footer}</div>}
    </section>
  );
}

const Skeleton = () => <div className="h-52 animate-pulse rounded-xl bg-slate-100" />;
const Empty = ({ text }: { text: string }) => (
  <div className="flex h-52 items-center justify-center rounded-xl bg-slate-50 text-xs text-slate-400">{text}</div>
);

/* ── 1. area + line: meetings per month ── */
function MonthlyArea({ meetings, now }: { meetings: Meeting[]; now: number }) {
  const [hover, setHover] = useState<number | null>(null);
  const buckets = useMemo(() => {
    const d = new Date(now);
    const today = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
    const list = Array.from({ length: 12 }, (_, i) => {
      const md = new Date(d.getFullYear(), d.getMonth() - 11 + i, 1);
      return {
        key: `${md.getFullYear()}-${pad(md.getMonth() + 1)}`,
        short: md.toLocaleDateString('en-IN', { month: 'short' }),
        full: md.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' }),
        held: 0, upcoming: 0, cancelled: 0, total: 0,
      };
    });
    const byKey = new Map(list.map((b) => [b.key, b]));
    for (const m of meetings) {
      const day = dayOf(m);
      const b = byKey.get(day.slice(0, 7));
      if (!b) continue;
      if (isCancelled(statusOf(m))) b.cancelled += 1;
      else if (day <= today) b.held += 1;
      else b.upcoming += 1;
    }
    for (const b of list) b.total = b.held + b.upcoming;
    return list;
  }, [meetings, now]);

  const sum = buckets.reduce((s, b) => s + b.total, 0);
  if (sum === 0) return <Empty text="No meetings in the last 12 months" />;

  // a "nice" top for the axis: 4, 8, 12, 20, …
  const peak = Math.max(...buckets.map((b) => b.total));
  const top = peak <= 4 ? 4 : Math.ceil(peak / 4) * 4;
  const W = 300, H = 150;
  const x = (i: number) => (i / 11) * W;
  const y = (v: number) => H - (v / top) * H;
  const line = buckets.map((b, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(b.total).toFixed(1)}`).join(' ');
  const area = `${line} L${W},${H} L0,${H} Z`;
  const h = hover !== null ? buckets[hover] : null;

  return (
    <div>
      <div className="flex gap-2">
        {/* y axis */}
        <div className="flex h-[150px] w-5 shrink-0 flex-col justify-between text-right text-[10px] tabular-nums text-slate-400" aria-hidden="true">
          <span>{top}</span><span>{top / 2}</span><span>0</span>
        </div>
        <div className="relative h-[150px] flex-1" role="img" aria-label={`${sum} meetings in the last 12 months; peak ${peak} in one month`}>
          {[0, 50, 100].map((p) => (
            <div key={p} aria-hidden className="absolute inset-x-0 border-t border-slate-100" style={{ top: `${p}%` }} />
          ))}
          <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="absolute inset-0 h-full w-full overflow-visible" aria-hidden="true">
            <defs>
              <linearGradient id="dash-area" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={ROYAL} stopOpacity="0.22" />
                <stop offset="100%" stopColor={ROYAL} stopOpacity="0.02" />
              </linearGradient>
            </defs>
            <path d={area} fill="url(#dash-area)" />
            <path d={line} fill="none" stroke={ROYAL} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
          </svg>
          {/* crosshair + marker */}
          {h && hover !== null && (
            <>
              <div aria-hidden className="pointer-events-none absolute inset-y-0 w-px bg-slate-300" style={{ left: `${(hover / 11) * 100}%` }} />
              <span aria-hidden className="pointer-events-none absolute h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow"
                style={{ left: `${(hover / 11) * 100}%`, top: `${(1 - h.total / top) * 100}%`, background: ROYAL }} />
              <div className={`pointer-events-none absolute top-0 z-20 w-36 rounded-xl bg-slate-900 p-2.5 text-[11px] text-white shadow-xl ${
                hover > 7 ? '-translate-x-[calc(100%+10px)]' : 'translate-x-[10px]'}`} style={{ left: `${(hover / 11) * 100}%` }}>
                <p className="font-semibold">{h.full}</p>
                <p className="mt-1 flex justify-between"><span className="text-slate-300">Held</span><span className="tabular-nums">{h.held}</span></p>
                <p className="flex justify-between"><span className="text-slate-300">Upcoming</span><span className="tabular-nums">{h.upcoming}</span></p>
                {h.cancelled > 0 && <p className="flex justify-between"><span className="text-slate-300">Cancelled</span><span className="tabular-nums">{h.cancelled}</span></p>}
              </div>
            </>
          )}
          {/* hit areas — one per month, wider than the line */}
          <div className="absolute inset-0 flex" onMouseLeave={() => setHover(null)}>
            {buckets.map((b, i) => (
              <div key={b.key} className="h-full flex-1" style={{ marginLeft: i === 0 ? '-4.5%' : 0, marginRight: i === 11 ? '-4.5%' : 0 }}
                onMouseEnter={() => setHover(i)} />
            ))}
          </div>
        </div>
      </div>
      {/* month labels, centred under each point (the 1.75rem = y-axis width + gap) */}
      <div className="relative ml-7 mt-1.5 h-4" aria-hidden="true">
        {buckets.map((b, i) => (
          <span key={b.key} className={`absolute -translate-x-1/2 whitespace-nowrap text-[10px] ${i === 11 ? 'font-semibold text-slate-700' : 'text-slate-400'} ${i % 2 ? 'hidden sm:inline' : ''}`}
            style={{ left: `${(i / 11) * 100}%` }}>
            {b.short.slice(0, 3)}
          </span>
        ))}
      </div>
    </div>
  );
}

/* ── 2. donut: meetings by status ── */
const STATUS_COLORS: Record<string, string> = {
  Completed: '#07528B', Scheduled: '#F59E0B', Rescheduled: '#0D9488', Cancelled: '#B8BDC8',
};

function StatusDonut({ counts }: { counts: Record<string, number> }) {
  const [hover, setHover] = useState<string | null>(null);
  const total = Object.values(counts).reduce((a, b) => a + b, 0);
  const R = 52, STROKE = 18, C = 2 * Math.PI * R, GAP = 2; // 2px surface gap between slices
  const multi = Object.values(counts).filter(Boolean).length > 1;
  let offset = 0;
  const slices = Object.entries(counts).filter(([, v]) => v > 0).map(([label, value]) => {
    const len = (value / total) * C;
    const s = { label, value, dash: Math.max(0, len - (multi ? GAP : 0)), offset };
    offset += len;
    return s;
  });
  const shown = hover ? { label: hover, value: counts[hover] } : null;

  return (
    <div className="flex items-center gap-5">
      <div className="relative h-40 w-40 shrink-0">
        <svg viewBox="0 0 140 140" className="h-full w-full -rotate-90" role="img"
          aria-label={Object.entries(counts).map(([k, v]) => `${k} ${v}`).join(', ')}>
          <circle cx="70" cy="70" r={R} fill="none" stroke="#F1F0EC" strokeWidth={STROKE} />
          {slices.map((s) => (
            <circle key={s.label} cx="70" cy="70" r={R} fill="none" stroke={STATUS_COLORS[s.label]} strokeWidth={hover === s.label ? STROKE + 4 : STROKE}
              strokeDasharray={`${s.dash} ${C - s.dash}`} strokeDashoffset={-s.offset}
              className="cursor-default transition-[stroke-width] duration-150"
              onMouseEnter={() => setHover(s.label)} onMouseLeave={() => setHover(null)} />
          ))}
        </svg>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
          <span className="font-display text-3xl font-medium leading-none tabular-nums text-slate-900">{shown ? shown.value : total}</span>
          <span className="mt-1 text-[11px] text-slate-500">{shown ? shown.label : 'meetings'}</span>
        </div>
      </div>
      <ul className="min-w-0 flex-1 space-y-2.5">
        {Object.entries(counts).map(([label, value]) => (
          <li key={label} onMouseEnter={() => setHover(label)} onMouseLeave={() => setHover(null)}
            className={`flex items-center gap-2 rounded-lg px-1.5 py-1 text-xs transition-colors ${hover === label ? 'bg-slate-50' : ''}`}>
            <span className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ background: STATUS_COLORS[label] }} aria-hidden="true" />
            <span className="flex-1 truncate text-slate-700">{label}</span>
            <span className="font-semibold tabular-nums text-slate-900">{value}</span>
            <span className="w-9 text-right tabular-nums text-slate-400">{total ? Math.round((value / total) * 100) : 0}%</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/* ── 3. heatmap: weekday × time of day ── */
const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const DAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const BANDS = ['Morning', 'Afternoon', 'Evening'];
// sequential, one hue light → dark (royal); 0 is a quiet empty cell
const HEAT = ['#F1F5F9', '#DCEAF4', '#B9D4E9', '#8BB6D8', '#1F6CA6', '#07528B'];

/** "14:00" / "11:00 AM" / "7:30 pm" → hour 0–23, or null */
function hourOf(t: unknown): number | null {
  const m = String(t ?? '').trim().match(/^(\d{1,2})(?::(\d{2}))?\s*(am|pm)?/i);
  if (!m) return null;
  let h = Number(m[1]);
  const ap = m[3]?.toLowerCase();
  if (ap === 'pm' && h < 12) h += 12;
  if (ap === 'am' && h === 12) h = 0;
  return h >= 0 && h < 24 ? h : null;
}

const fmtDay = (iso: string, withYear = false) =>
  new Date(`${iso}T00:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', ...(withYear ? { year: 'numeric' } : {}) });
const isoOf = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

/* All time: every meeting added up by weekday × time of day; hovering a cell lists its dates.
   This week: the same grid for one Monday–Sunday week, each row labelled with its date; ‹ › move by a week. */
function WhenHeatmap({ meetings, now }: { meetings: Meeting[]; now: number }) {
  const [mode, setMode] = useState<'all' | 'week'>('all');
  const [weekShift, setWeekShift] = useState(0);
  const [hover, setHover] = useState<{ r: number; c: number } | null>(null);

  // Monday of the week being shown
  const monday = useMemo(() => {
    const d = new Date(now);
    d.setHours(0, 0, 0, 0);
    d.setDate(d.getDate() - ((d.getDay() + 6) % 7) + weekShift * 7);
    return d;
  }, [now, weekShift]);
  const weekDays = useMemo(() => DAYS.map((_, i) => { const d = new Date(monday); d.setDate(d.getDate() + i); return isoOf(d); }), [monday]);
  const todayIso = isoOf(new Date(now));

  const { grid, first, last } = useMemo(() => {
    const g: string[][][] = DAYS.map(() => [[], [], []]); // dates per cell
    let lo = '', hi = '';
    for (const m of meetings) {
      if (isCancelled(statusOf(m))) continue;
      const day = dayOf(m);
      const [yy, mm, dd] = day.split('-').map(Number);
      const h = hourOf(m.meeting_time);
      if (!yy || !mm || !dd || h === null) continue;
      if (mode === 'week' && (day < weekDays[0] || day > weekDays[6])) continue;
      const wd = (new Date(yy, mm - 1, dd).getDay() + 6) % 7; // Monday = 0
      g[wd][h < 12 ? 0 : h < 16 ? 1 : 2].push(day);
      if (!lo || day < lo) lo = day;
      if (!hi || day > hi) hi = day;
    }
    for (const row of g) for (const cell of row) cell.sort();
    return { grid: g, first: lo, last: hi };
  }, [meetings, mode, weekDays]);

  const counts = grid.map((row) => row.map((cell) => cell.length));
  const max = Math.max(1, ...counts.flat());
  const total = counts.flat().reduce((a, b) => a + b, 0);
  const step = (v: number) => (v === 0 ? 0 : Math.min(5, 1 + Math.floor(((v - 1) / max) * 5)));

  const range = mode === 'week'
    ? `${fmtDay(weekDays[0])} – ${fmtDay(weekDays[6], true)}`
    : first ? `${fmtDay(first, true)} – ${fmtDay(last, true)}` : '';

  const tab = (key: 'all' | 'week', label: string) => (
    <button type="button" onClick={() => { setMode(key); setWeekShift(0); }} aria-pressed={mode === key}
      className={`rounded-full px-3 py-1 text-[11px] font-semibold transition-colors ${mode === key ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}>
      {label}
    </button>
  );

  return (
    <div>
      {/* period + the dates it covers */}
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1 rounded-full bg-slate-100 p-0.5">{tab('all', 'All time')}{tab('week', 'This week')}</div>
        <div className="flex items-center gap-1 text-[11px] font-medium text-slate-600">
          {mode === 'week' && (
            <button type="button" onClick={() => setWeekShift((w) => w - 1)} aria-label="Previous week"
              className="rounded-full px-1.5 text-base leading-none text-slate-500 hover:bg-slate-100 hover:text-slate-800">‹</button>
          )}
          <span className="tabular-nums">{range || 'No dates yet'}</span>
          {mode === 'week' && (
            <button type="button" onClick={() => setWeekShift((w) => w + 1)} aria-label="Next week"
              className="rounded-full px-1.5 text-base leading-none text-slate-500 hover:bg-slate-100 hover:text-slate-800">›</button>
          )}
        </div>
      </div>

      <div role="table" aria-label={`Meetings by weekday and time of day, ${range}`} className="relative">
        <div role="row" className="grid grid-cols-[4rem_repeat(3,minmax(0,1fr))] gap-1.5 pb-1.5">
          <span role="columnheader" />
          {BANDS.map((b) => <span key={b} role="columnheader" className="text-center text-[10px] font-medium text-slate-500">{b}</span>)}
        </div>
        {DAYS.map((d, r) => {
          const isToday = mode === 'week' && weekDays[r] === todayIso;
          return (
            <div key={d} role="row" className="grid grid-cols-[4rem_repeat(3,minmax(0,1fr))] gap-1.5 pb-1.5">
              <span role="rowheader" className={`self-center whitespace-nowrap text-[11px] ${isToday ? 'font-bold text-royal-700' : 'font-medium text-slate-600'}`}>
                {d}{mode === 'week' && <span className={isToday ? '' : 'text-slate-400'}> {Number(weekDays[r].slice(8))}</span>}
              </span>
              {counts[r].map((v, c) => {
                const st = step(v);
                const on = hover?.r === r && hover?.c === c;
                return (
                  <span key={c} role="cell" tabIndex={v ? 0 : -1}
                    onMouseEnter={() => setHover(v ? { r, c } : null)} onMouseLeave={() => setHover(null)}
                    onFocus={() => setHover(v ? { r, c } : null)} onBlur={() => setHover(null)}
                    aria-label={`${d} ${BANDS[c].toLowerCase()}: ${v} meeting${v === 1 ? '' : 's'}${v ? ` — ${grid[r][c].map((x) => fmtDay(x, true)).join(', ')}` : ''}`}
                    className={`relative flex h-[1.4rem] items-center justify-center rounded-md text-[11px] font-semibold tabular-nums ring-2 outline-none ${on ? 'ring-royal-300' : 'ring-white'}`}
                    style={{ background: HEAT[st], color: st >= 4 ? '#FFFFFF' : '#064573' }}>
                    {v || ''}
                    {on && (
                      <span className={`pointer-events-none absolute bottom-full z-20 mb-2 w-44 rounded-xl bg-slate-900 p-2.5 text-left text-[11px] font-normal text-white shadow-xl ${c === 2 ? 'right-0' : c === 0 ? 'left-0' : 'left-1/2 -translate-x-1/2'}`}>
                        <span className="block font-semibold">{DAY_NAMES[r]} {BANDS[c].toLowerCase()} · {v}</span>
                        <span className="mt-1 block leading-relaxed text-slate-300">
                          {grid[r][c].slice(-6).reverse().map((x) => fmtDay(x, true)).join(', ')}
                          {v > 6 && ` +${v - 6} more`}
                        </span>
                      </span>
                    )}
                  </span>
                );
              })}
            </div>
          );
        })}
      </div>

      <div className="mt-2 flex items-center justify-between gap-2 text-[10px] text-slate-400">
        <span>{total ? `${total} meeting${total === 1 ? '' : 's'} · hover a cell for dates` : mode === 'week' ? 'No meetings this week' : ''}</span>
        <span className="flex items-center gap-1">
          Fewer
          {HEAT.slice(1).map((col) => <span key={col} className="h-2.5 w-4 rounded-sm" style={{ background: col }} aria-hidden="true" />)}
          More
        </span>
      </div>
    </div>
  );
}

export default function DashboardCharts({ meetings, loading }: { meetings: Meeting[]; loading?: boolean }) {
  const now = useNow();

  const status = useMemo(() => {
    const c = { Completed: 0, Scheduled: 0, Rescheduled: 0, Cancelled: 0 };
    for (const m of meetings) {
      const s = statusOf(m);
      if (isCancelled(s)) c.Cancelled += 1;
      else if (s.includes('complet')) c.Completed += 1;
      else if (s.includes('reschedul')) c.Rescheduled += 1;
      else c.Scheduled += 1;
    }
    return c;
  }, [meetings]);
  const totalMeetings = meetings.length;
  const completionRate = totalMeetings ? Math.round((status.Completed / totalMeetings) * 100) : 0;

  return (
    <div className="grid grid-cols-1 gap-6 md:grid-cols-2 xl:grid-cols-3">
      <div className="md:col-span-2 xl:col-span-1">
        <Card title="Meetings by month" sub="Last 12 months · hover the line for details">
          {loading ? <Skeleton /> : <MonthlyArea meetings={meetings} now={now} />}
        </Card>
      </div>
      <Card title="Where meetings stand" sub="All meetings, by status"
        footer={!loading && totalMeetings > 0 ? <><span className="font-semibold text-slate-700">{completionRate}% completed</span> · cancelled ones included in the total</> : undefined}>
        {loading ? <Skeleton /> : totalMeetings === 0 ? <Empty text="No meetings yet" /> : <StatusDonut counts={status} />}
      </Card>
      <Card title="When you meet" sub="Weekday and time of day · cancelled left out">
        {loading ? <Skeleton /> : <WhenHeatmap meetings={meetings} now={now} />}
      </Card>
    </div>
  );
}
