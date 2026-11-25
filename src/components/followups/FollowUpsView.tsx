'use client';

/* FollowUpsView — the Follow-ups page (/follow-ups).
   Every meeting's follow-up: which meeting it came from, the planned date, the notes, and where it
   stands (overdue … booked … done), plus held meetings with nothing planned yet.
   Logic: lib/followUps. Scheduling the follow-up meeting is handed to the Meetings page
   (/meetings?followup=<id>), which opens a form pre-filled with the person, place and date. */

import { useEffect, useMemo, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { ArrowLeft, CalendarCheck2, CalendarClock, CalendarDays, CalendarPlus, CheckCircle2, ChevronLeft, ChevronRight, ClipboardList, MapPin, PencilLine, RefreshCw, Search, X } from 'lucide-react';
import pb from '@/lib/pocketbase';
import { useAuth } from '@/contexts/AuthContext';
import { canEdit } from '@/lib/roles';
import { useNow } from '@/lib/useNow';
import { cityLabel } from '@/lib/cities';
import { meetingCityKey } from '@/lib/revisit';
import { buildFollowUps, OPEN_STATES, type FollowUpItem, type FollowUpState } from '@/lib/followUps';

const MeetingDetailsPanel = dynamic(() => import('@/components/MeetingDetailsPanel'), { ssr: false });
const UpdateMeetingPanel = dynamic(() => import('@/components/UpdateMeetingPanel'), { ssr: false });
const CreateMeetingPanel = dynamic(() => import('@/components/CreateMeetingPanel'), { ssr: false });

type Tab = 'open' | 'overdue' | 'week' | 'later' | 'booked' | 'done' | 'none' | 'all';

const TABS: { key: Tab; label: string; states: FollowUpState[]; hint: string }[] = [
  { key: 'open', label: 'To do', states: OPEN_STATES, hint: 'Follow-ups nobody has acted on yet' },
  { key: 'overdue', label: 'Overdue', states: ['overdue'], hint: 'The planned date has passed' },
  { key: 'week', label: 'This week', states: ['today', 'week'], hint: 'Due today or in the next 7 days' },
  { key: 'later', label: 'Later', states: ['later', 'nodate'], hint: 'Due after this week, or no date set' },
  { key: 'booked', label: 'Meeting booked', states: ['booked'], hint: 'The follow-up meeting is already scheduled' },
  { key: 'done', label: 'Done', states: ['done'], hint: 'Met the person again after this meeting' },
  { key: 'none', label: 'No follow-up planned', states: ['none'], hint: 'Completed meetings with no follow-up written down' },
  { key: 'all', label: 'All', states: [], hint: 'Everything above' },
];

const STATE_BADGE: Record<FollowUpState, { label: string; cls: string }> = {
  overdue: { label: 'Overdue', cls: 'bg-rose-50 text-rose-700 ring-rose-500/20' },
  today: { label: 'Due today', cls: 'bg-amber-50 text-amber-800 ring-amber-500/25' },
  week: { label: 'This week', cls: 'bg-amber-50 text-amber-700 ring-amber-500/20' },
  later: { label: 'Upcoming', cls: 'bg-sky-50 text-sky-700 ring-sky-500/20' },
  nodate: { label: 'No date set', cls: 'bg-slate-100 text-slate-600 ring-slate-400/20' },
  booked: { label: 'Meeting booked', cls: 'bg-violet-50 text-violet-700 ring-violet-500/20' },
  done: { label: 'Done', cls: 'bg-emerald-50 text-emerald-700 ring-emerald-500/20' },
  none: { label: 'Not planned', cls: 'bg-slate-100 text-slate-500 ring-slate-400/20' },
};

const fmt = (d: Date | null) => (d ? d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '—');
const fmtISO = (iso: string) => (iso ? fmt(new Date(`${iso}T00:00:00`)) : '');
const relative = (days: number | null) => {
  if (days === null) return '';
  if (days === 0) return 'today';
  if (days === 1) return 'tomorrow';
  if (days === -1) return '1 day overdue';
  return days < 0 ? `${-days} days overdue` : `in ${days} days`;
};
const placeOf = (m: any) => {
  const k = meetingCityKey(m);
  return k ? cityLabel(k, m?.city) : String(m?.city || '').trim();
};
const titleOf = (m: any) => String(m?.agenda || m?.title || 'Untitled meeting');

export default function FollowUpsView() {
  const { user } = useAuth();
  const editable = canEdit(user);
  const now = useNow();

  const [meetings, setMeetings] = useState<any[] | null>(null);
  const [error, setError] = useState('');
  const [tab, setTab] = useState<Tab>('open');
  const [search, setSearch] = useState('');
  const [limit, setLimit] = useState(50);

  const [selected, setSelected] = useState<any | null>(null);
  const [updating, setUpdating] = useState<any | null>(null);
  const [editing, setEditing] = useState<any | null>(null);
  const [editFocus, setEditFocus] = useState<'followup' | undefined>(undefined);
  /* edit a meeting opened at its Follow up section (date + notes) */
  const editFollowUp = async (m: any) => { setSelected(null); setEditFocus('followup'); setEditing(await fresh(m)); };

  /* ?meeting=<id> (the Follow-up button on a meeting, a notification) → jump to that meeting's follow-up */
  const [focusId, setFocusId] = useState('');
  const [day, setDay] = useState(''); // a date picked on the calendar
  const [calOpen, setCalOpen] = useState(false); // the mini calendar opens from its button
  const calRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!calOpen) return;
    const away = (e: MouseEvent) => { if (!calRef.current?.contains(e.target as Node)) setCalOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setCalOpen(false); };
    document.addEventListener('mousedown', away);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('mousedown', away); document.removeEventListener('keydown', esc); };
  }, [calOpen]);
  useEffect(() => {
    const read = () => setFocusId(new URLSearchParams(window.location.search).get('meeting') || '');
    read();
    window.addEventListener('popstate', read);
    return () => window.removeEventListener('popstate', read);
  }, []);
  const focusMeeting = (id: string) => {
    setSelected(null);
    window.history.replaceState(null, '', `/follow-ups?meeting=${encodeURIComponent(id)}`);
    setFocusId(id);
  };
  const clearFocus = () => {
    setFocusId('');
    window.history.replaceState(null, '', '/follow-ups');
  };

  const load = async () => {
    try {
      setError('');
      const list = await pb.collection('meetings').getFullList({ batch: 500, requestKey: null });
      setMeetings(list);
    } catch (e: any) {
      console.error('[follow-ups] load failed:', e);
      setError(e?.message || 'Couldn’t load the meetings.');
      setMeetings((prev) => prev ?? []);
    }
  };

  useEffect(() => {
    load();
    // live: a meeting added / changed anywhere updates this list
    let unsub: (() => void) | null = null;
    let cancelled = false;
    pb.collection('meetings')
      .subscribe('*', ({ action, record }) => {
        setMeetings((prev) => {
          if (!prev) return prev;
          const rest = prev.filter((m) => m.id !== record.id);
          return action === 'delete' ? rest : [...rest, record];
        });
      })
      .then((fn) => { if (cancelled) fn(); else unsub = fn; })
      .catch(() => { /* live updates unavailable — Refresh still works */ });
    return () => { cancelled = true; unsub?.(); };
  }, []);

  const items = useMemo(() => (meetings ? buildFollowUps(meetings, new Date(now)) : []), [meetings, now]);

  const counts = useMemo(() => {
    const c = {} as Record<Tab, number>;
    for (const t of TABS) c[t.key] = t.states.length ? items.filter((i) => t.states.includes(i.state)).length : items.length;
    return c;
  }, [items]);

  const shown = useMemo(() => {
    const t = TABS.find((x) => x.key === tab)!;
    const q = search.trim().toLowerCase();
    return items.filter((i) => {
      if (day) return i.date === day; // a calendar day shows every follow-up on it, whatever the tab
      if (t.states.length && !t.states.includes(i.state)) return false;
      if (!q) return true;
      const m = i.meeting;
      return [m.officer_name, m.designation, m.department, titleOf(m), i.notes, m.city, m.location]
        .join(' ').toLowerCase().includes(q);
    });
  }, [items, tab, search, day]);

  useEffect(() => { setLimit(50); }, [tab, search, day]);

  /* the focused meeting: its follow-up item, or the meeting itself when it has no follow-up yet */
  const focusItem = focusId ? items.find((i) => i.meeting.id === focusId) ?? null : null;
  const focusBare = focusId && !focusItem ? meetings?.find((m) => m.id === focusId) ?? null : null;
  useEffect(() => {
    if (!focusItem) return;
    // make sure it's in the list, then bring it into view
    setDay('');
    setSearch('');
    const t = TABS.find((x) => x.key === tab)!;
    if (t.states.length && !t.states.includes(focusItem.state)) setTab('all');
    const idx = items.indexOf(focusItem);
    if (idx >= limit) setLimit(idx + 10);
    const timer = setTimeout(() => document.getElementById(`fu-${focusId}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 80);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusId, !!focusItem]);

  /* follow-up dates for the calendar: the most pressing state on each day */
  const byDay = useMemo(() => {
    const order: FollowUpState[] = ['overdue', 'today', 'week', 'later', 'booked', 'done'];
    const map = new Map<string, { count: number; state: FollowUpState }>();
    for (const i of items) {
      if (!i.date) continue;
      const cur = map.get(i.date);
      if (!cur) map.set(i.date, { count: 1, state: i.state });
      else map.set(i.date, { count: cur.count + 1, state: order.indexOf(i.state) < order.indexOf(cur.state) ? i.state : cur.state });
    }
    return map;
  }, [items]);

  const fresh = async (m: any) => (await pb.collection('meetings').getOne(m.id, { requestKey: null }).catch(() => null)) || m;
  const loading = meetings === null;
  const activeTab = TABS.find((x) => x.key === tab)!;

  return (
    <div className="relative min-h-screen bg-gradient-to-br from-indigo-200 via-violet-100 to-purple-200 p-0 sm:p-5 lg:p-8">
      <div className="relative mx-auto max-w-[1300px] overflow-hidden bg-white sm:rounded-[1.75rem] sm:shadow-2xl sm:shadow-violet-300/40 sm:ring-1 sm:ring-white/70">
        {/* App bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 bg-white px-4 py-3.5 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <Link href="/meetings" aria-label="Back to Meetings" data-tooltip="Back to Meetings"
              className="flex h-9 w-9 items-center justify-center rounded-full border border-slate-200 text-slate-500 hover:border-violet-200 hover:text-violet-700"><ArrowLeft className="h-4 w-4" /></Link>
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-900 text-white shadow-sm"><ClipboardList className="h-4 w-4" /></span>
            <div className="min-w-0">
              <h1 className="truncate text-sm font-bold text-slate-900">Follow-ups</h1>
              <p className="truncate text-[11px] text-slate-400">
                {loading ? 'Loading meetings…'
                  : counts.overdue ? `${counts.overdue} overdue · ${counts.week} due this week`
                  : counts.week ? `${counts.week} due this week`
                  : 'Meetings held and the follow-ups planned from them'}
              </p>
            </div>
          </div>
          <button type="button" onClick={() => { setMeetings(null); load(); }}
            className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-600 hover:border-violet-200 hover:text-violet-700">
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} /> Refresh
          </button>
        </div>

        <div className="space-y-4 bg-[#f7f6fd] p-3 sm:p-6">
          {error && (
            <p className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">Couldn’t load the meetings — {error}</p>
          )}

          {/* summary */}
          <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {([
              { t: 'overdue', label: 'Overdue', icon: CalendarClock, tone: 'text-rose-600 bg-rose-50' },
              { t: 'week', label: 'Due this week', icon: CalendarClock, tone: 'text-amber-600 bg-amber-50' },
              { t: 'booked', label: 'Follow-up meeting booked', icon: CalendarCheck2, tone: 'text-violet-600 bg-violet-50' },
              { t: 'none', label: 'Held, nothing planned', icon: ClipboardList, tone: 'text-slate-600 bg-slate-100' },
            ] as const).map((c) => (
              <button key={c.t} type="button" onClick={() => { setTab(c.t); setDay(''); }}
                className={`flex items-center gap-3 rounded-2xl border bg-white p-4 text-left transition hover:-translate-y-0.5 hover:shadow-sm ${tab === c.t ? 'border-violet-300 ring-2 ring-violet-500/15' : 'border-slate-200'}`}>
                <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${c.tone}`}><c.icon className="h-5 w-5" /></span>
                <span className="min-w-0">
                  <span className="block text-2xl font-extrabold tabular-nums text-slate-900">{loading ? '…' : counts[c.t]}</span>
                  <span className="block truncate text-[11px] font-medium text-slate-500">{c.label}</span>
                </span>
              </button>
            ))}
          </section>

          {/* opened for a meeting that has no follow-up yet */}
          {focusBare && (
            <section className="flex flex-col gap-3 rounded-2xl border-2 border-violet-300 bg-violet-50/60 p-4 sm:flex-row sm:items-center">
              <div className="min-w-0 flex-1">
                <p className="text-[11px] font-bold uppercase tracking-wider text-violet-700">No follow-up yet</p>
                <p className="mt-0.5 truncate text-sm font-bold text-slate-900">{focusBare.officer_name || 'Meeting'} — {titleOf(focusBare)}</p>
                <p className="text-[11px] text-slate-500">
                  {fmt(focusBare.meeting_date ? new Date(`${String(focusBare.meeting_date).slice(0, 10)}T00:00:00`) : null)}
                  {placeOf(focusBare) ? ` · ${placeOf(focusBare)}` : ''} · Set a follow-up date and notes, or book the next meeting.
                </p>
              </div>
              <div className="flex shrink-0 gap-2">
                {editable && (
                  <button type="button" onClick={() => editFollowUp(focusBare)}
                    className="rounded-full border border-violet-200 bg-white px-4 py-2 text-xs font-semibold text-violet-700 hover:bg-violet-50">
                    Add follow-up date
                  </button>
                )}
                {editable && (
                  <Link href={`/meetings?followup=${focusBare.id}`}
                    className="inline-flex items-center gap-1 rounded-full bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800">
                    <CalendarPlus className="h-3.5 w-3.5" /> Schedule meeting
                  </Link>
                )}
                <button type="button" onClick={clearFocus} aria-label="Close" className="rounded-full p-2 text-slate-400 hover:bg-white"><X className="h-4 w-4" /></button>
              </div>
            </section>
          )}

          {/* tabs + search + calendar button, then the list */}
          <section className="rounded-3xl border border-violet-100 bg-white shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-4 py-3 sm:px-5">
              <div role="tablist" aria-label="Follow-ups" className="flex flex-wrap gap-1.5">
                {TABS.map((t) => (
                  <button key={t.key} type="button" role="tab" aria-selected={!day && tab === t.key} onClick={() => { setTab(t.key); setDay(''); }} title={t.hint}
                    className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition-colors ${
                      !day && tab === t.key ? 'bg-slate-900 text-white' : 'border border-slate-200 bg-white text-slate-600 hover:border-violet-200 hover:text-violet-700'}`}>
                    {t.label}
                    <span className={`tabular-nums ${!day && tab === t.key ? 'text-white/70' : 'text-slate-400'}`}>{loading ? '' : counts[t.key]}</span>
                  </button>
                ))}
              </div>
              <div className="flex w-full items-center gap-2 sm:w-auto">
              {/* mini calendar — every follow-up date highlighted; click a day to list it */}
              <div ref={calRef} className="relative">
                <button type="button" onClick={() => setCalOpen((o) => !o)} aria-expanded={calOpen} data-tooltip="Follow-up dates on a calendar"
                  className={`inline-flex h-9 items-center gap-1.5 rounded-full border px-3 text-xs font-semibold transition-colors ${
                    calOpen || day ? 'border-violet-300 bg-violet-50 text-violet-700' : 'border-slate-200 bg-white text-slate-600 hover:border-violet-200 hover:text-violet-700'}`}>
                  <CalendarDays className="h-3.5 w-3.5" /> Calendar
                </button>
                {calOpen && (
                  <div className="absolute left-0 top-11 z-30 w-[19rem] shadow-2xl shadow-violet-500/10 sm:left-auto sm:right-0">
                    <FollowUpCalendar byDay={byDay} selected={day} focusDate={focusItem?.date || ''}
                      onPick={(d) => { setDay((cur) => (cur === d ? '' : d)); clearFocus(); setCalOpen(false); }} />
                  </div>
                )}
              </div>
              <div className="relative flex-1 sm:w-64 sm:flex-none">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Person, agenda, notes or city"
                  aria-label="Search follow-ups"
                  className="h-9 w-full rounded-full border border-slate-200 bg-slate-50/80 pl-8 pr-8 text-xs text-slate-900 placeholder-slate-400 focus:border-violet-400 focus:bg-white focus:outline-none focus:ring-4 focus:ring-violet-500/10" />
                {search && (
                  <button type="button" onClick={() => setSearch('')} aria-label="Clear search"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-full p-0.5 text-slate-400 hover:bg-slate-100"><X className="h-3.5 w-3.5" /></button>
                )}
              </div>
              </div>
            </div>
            {day ? (
              <p className="flex items-center gap-2 px-4 pt-3 text-[11px] font-semibold text-violet-700 sm:px-5">
                Follow-ups on {fmtISO(day)}
                <button type="button" onClick={() => setDay('')} className="rounded-full bg-violet-50 px-2 py-0.5 hover:bg-violet-100">Show all</button>
              </p>
            ) : (
              <p className="px-4 pt-3 text-[11px] text-slate-400 sm:px-5">{activeTab.hint}</p>
            )}

            <div className="p-3 sm:p-5">
              {loading ? (
                <div className="space-y-2">{[0, 1, 2, 3].map((i) => <div key={i} className="h-20 animate-pulse rounded-2xl bg-slate-100" />)}</div>
              ) : shown.length === 0 ? (
                <div className="flex flex-col items-center gap-2 py-12 text-center">
                  <CheckCircle2 className="h-8 w-8 text-emerald-500" />
                  <p className="text-sm font-semibold text-slate-700">{search ? 'Nothing matches that search' : 'Nothing here'}</p>
                  <p className="text-xs text-slate-400">
                    {search ? 'Try a different name or word.' : tab === 'open' || tab === 'overdue' || tab === 'week' ? 'No follow-ups waiting — all caught up.' : 'No meetings in this list yet.'}
                  </p>
                </div>
              ) : (
                <ul className="space-y-1.5">
                  {shown.slice(0, limit).map((i) => (
                    <FollowUpRow key={i.meeting.id} item={i} editable={editable}
                      highlighted={i.meeting.id === focusId}
                      onOpen={() => setSelected(i.meeting)}
                      onUpdate={() => editFollowUp(i.meeting)} />
                  ))}
                </ul>
              )}
              {shown.length > limit && (
                <button type="button" onClick={() => setLimit((l) => l + 50)}
                  className="mt-3 w-full rounded-full border border-slate-200 bg-white py-2 text-xs font-semibold text-slate-600 hover:border-violet-200 hover:text-violet-700">
                  Show more ({shown.length - limit} left)
                </button>
              )}
            </div>
          </section>
        </div>
      </div>

      {selected && (
        <MeetingDetailsPanel
          meeting={selected}
          onClose={() => setSelected(null)}
          onEdit={async (m: any) => { setSelected(null); setEditFocus(undefined); setEditing(await fresh(m)); }}
          onUpdate={async (m: any) => { setSelected(null); setUpdating(await fresh(m)); }}
          onDeleted={() => { setSelected(null); load(); }}
          onMeetingChange={(u: any) => { setSelected(u); setMeetings((prev) => prev?.map((x) => (x.id === u.id ? u : x)) ?? prev); }}
          onFollowUp={(m: any) => (editable ? editFollowUp(m) : focusMeeting(m.id))}
          openFollowUp
        />
      )}
      {updating && (
        <UpdateMeetingPanel meeting={updating} onClose={() => setUpdating(null)} onSaved={() => { setUpdating(null); load(); }} />
      )}
      {editing && (
        <CreateMeetingPanel key={`edit-${editing.id}`} isOpen meetingToEdit={editing} focusSection={editFocus}
          onClose={() => setEditing(null)} onSuccess={() => { setEditing(null); setFocusId(editing.id); load(); }} />
      )}
    </div>
  );
}

/* the colour each follow-up state gets on the calendar and in the row's date box */
const DAY_TONE: Record<FollowUpState, string> = {
  overdue: 'bg-rose-500 text-white',
  today: 'bg-amber-500 text-white',
  week: 'bg-amber-100 text-amber-800',
  later: 'bg-sky-100 text-sky-800',
  nodate: 'bg-slate-100 text-slate-600',
  booked: 'bg-violet-100 text-violet-800',
  done: 'bg-emerald-100 text-emerald-800',
  none: 'bg-slate-100 text-slate-500',
};

function FollowUpCalendar({ byDay, selected, focusDate, onPick }: {
  byDay: Map<string, { count: number; state: FollowUpState }>;
  selected: string;
  focusDate: string;
  onPick: (iso: string) => void;
}) {
  const today = new Date();
  const [month, setMonth] = useState(() => new Date(today.getFullYear(), today.getMonth(), 1));
  // jump to the month of the follow-up being looked at
  useEffect(() => {
    if (focusDate) setMonth(new Date(Number(focusDate.slice(0, 4)), Number(focusDate.slice(5, 7)) - 1, 1));
  }, [focusDate]);

  const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const todayIso = iso(today);
  const lead = (month.getDay() + 6) % 7; // Monday first
  const daysIn = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const cells: (Date | null)[] = [...Array(lead).fill(null), ...Array.from({ length: daysIn }, (_, i) => new Date(month.getFullYear(), month.getMonth(), i + 1))];
  const inMonth = [...byDay.entries()].filter(([d]) => d.startsWith(iso(month).slice(0, 7))).reduce((n, [, v]) => n + v.count, 0);
  const step = (n: number) => setMonth((m) => new Date(m.getFullYear(), m.getMonth() + n, 1));

  return (
    <div className="rounded-3xl border border-violet-100 bg-white p-4 shadow-sm">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-sm font-bold text-slate-900">{month.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })}</p>
          <p className="text-[11px] text-slate-400">{inMonth ? `${inMonth} follow-up${inMonth > 1 ? 's' : ''} this month` : 'No follow-ups this month'}</p>
        </div>
        <div className="flex gap-1">
          <button type="button" onClick={() => step(-1)} aria-label="Previous month" className="rounded-full p-1.5 text-slate-500 hover:bg-slate-100"><ChevronLeft className="h-4 w-4" /></button>
          <button type="button" onClick={() => setMonth(new Date(today.getFullYear(), today.getMonth(), 1))} className="rounded-full px-2 text-[11px] font-semibold text-violet-700 hover:bg-violet-50">Today</button>
          <button type="button" onClick={() => step(1)} aria-label="Next month" className="rounded-full p-1.5 text-slate-500 hover:bg-slate-100"><ChevronRight className="h-4 w-4" /></button>
        </div>
      </div>

      <div className="mt-3 grid grid-cols-7 gap-1 text-center text-[10px] font-semibold uppercase text-slate-400">
        {['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'].map((d) => <span key={d}>{d}</span>)}
      </div>
      <div className="mt-1 grid grid-cols-7 gap-1">
        {cells.map((d, i) => {
          if (!d) return <span key={`b${i}`} />;
          const key = iso(d);
          const info = byDay.get(key);
          const isSel = key === selected;
          const isFocus = key === focusDate;
          return (
            <button key={key} type="button" disabled={!info} onClick={() => onPick(key)}
              title={info ? `${info.count} follow-up${info.count > 1 ? 's' : ''} — ${STATE_BADGE[info.state].label}` : undefined}
              className={`relative flex aspect-square flex-col items-center justify-center rounded-xl text-xs font-semibold transition ${
                info ? `${DAY_TONE[info.state]} cursor-pointer hover:scale-105` : 'text-slate-500'
              } ${key === todayIso && !info ? 'ring-1 ring-inset ring-violet-400 text-violet-700' : ''} ${
                isSel || isFocus ? 'ring-2 ring-offset-1 ring-violet-600' : ''}`}>
              {d.getDate()}
              {info && info.count > 1 && <span className="text-[8px] font-bold leading-none opacity-80">×{info.count}</span>}
            </button>
          );
        })}
      </div>

      <div className="mt-3 flex flex-wrap gap-x-3 gap-y-1 border-t border-slate-100 pt-3 text-[10px] text-slate-500">
        {(['overdue', 'today', 'week', 'later', 'booked', 'done'] as FollowUpState[]).map((s) => (
          <span key={s} className="inline-flex items-center gap-1"><span className={`h-2.5 w-2.5 rounded ${DAY_TONE[s].split(' ')[0]}`} />{STATE_BADGE[s].label}</span>
        ))}
      </div>
    </div>
  );
}

function FollowUpRow({ item, editable, highlighted, onOpen, onUpdate }: {
  item: FollowUpItem; editable: boolean; highlighted?: boolean; onOpen: () => void; onUpdate: () => void;
}) {
  const { meeting: m, state } = item;
  const badge = STATE_BADGE[state];
  const open = OPEN_STATES.includes(state);
  const place = placeOf(m);
  const date = item.date ? new Date(`${item.date}T00:00:00`) : null;
  const nextOn = item.next ? fmt(new Date(`${String(item.next.meeting_date).slice(0, 10)}T00:00:00`)) : '';
  const when = open ? relative(item.daysFromToday) : state === 'booked' ? `meeting ${nextOn}` : state === 'done' ? `met ${nextOn}` : '';
  const iconBtn = 'flex h-7 w-7 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-500 transition-colors hover:border-violet-200 hover:text-violet-700';

  return (
    <li id={`fu-${m.id}`} className={`scroll-mt-24 flex items-center gap-3 rounded-xl border bg-white px-2.5 py-2 transition hover:bg-slate-50/70 ${
      highlighted ? 'border-violet-400 bg-violet-50/60 ring-2 ring-violet-500/25' : state === 'overdue' ? 'border-rose-200' : 'border-slate-200'}`}>
      {/* follow-up date tile */}
      <div className={`flex h-10 w-11 shrink-0 flex-col items-center justify-center rounded-lg leading-none ${date ? DAY_TONE[state] : 'bg-slate-100 text-slate-400'}`}
        title={date ? `Follow-up ${fmtISO(item.date)}` : state === 'none' ? 'No follow-up written' : 'No date set'}>
        {date ? (
          <>
            <span className="text-sm font-extrabold">{date.getDate()}</span>
            <span className="mt-0.5 text-[9px] font-bold uppercase">{date.toLocaleDateString('en-GB', { month: 'short' })}</span>
          </>
        ) : <span className="text-[10px] font-bold">—</span>}
      </div>

      {/* who + meeting + notes, two lines */}
      <button type="button" onClick={onOpen} className="min-w-0 flex-1 text-left" title={item.notes ? `Follow-up: ${item.notes}` : undefined}>
        <p className="flex min-w-0 items-center gap-1.5 text-[13px]">
          <span className="truncate font-bold text-slate-900">{m.officer_name || 'Unknown person'}</span>
          {m.designation && <span className="hidden truncate text-[11px] text-slate-400 md:inline">· {m.designation}</span>}
        </p>
        <p className="truncate text-[11px] text-slate-500">
          {titleOf(m)} · held {fmt(item.heldAt)}
          {place && <> · <MapPin className="inline h-3 w-3 -translate-y-px" />{place}</>}
          {item.notes && <span className="text-slate-700"> — {item.notes}</span>}
        </p>
      </button>

      {/* state + actions */}
      <div className="flex shrink-0 items-center gap-1.5">
        <span className="hidden text-right sm:block">
          <span className={`block rounded-full px-2 py-0.5 text-[10px] font-bold ring-1 ring-inset ${badge.cls}`}>{badge.label}</span>
          {when && <span className={`mt-0.5 block text-[10px] font-semibold ${state === 'overdue' ? 'text-rose-600' : 'text-slate-400'}`}>{when}</span>}
        </span>
        {editable && (open || state === 'none') && (
          <>
            <button type="button" onClick={onUpdate} aria-label={state === 'none' ? 'Add follow-up' : 'Change follow-up'}
              data-tooltip={state === 'none' ? 'Add a follow-up date and notes' : 'Change the follow-up date or notes'} className={iconBtn}>
              <PencilLine className="h-3.5 w-3.5" />
            </button>
            <Link href={`/meetings?followup=${m.id}`} aria-label="Schedule the follow-up meeting"
              data-tooltip="Book the follow-up meeting — person, place and date filled in"
              className="flex h-7 w-7 items-center justify-center rounded-full bg-slate-900 text-white hover:bg-slate-800">
              <CalendarPlus className="h-3.5 w-3.5" />
            </Link>
          </>
        )}
      </div>
    </li>
  );
}
