'use client';

/* MeetingContextCards — context shown inside the meeting form while it is being filled in.
     PersonHistoryCard — "You've met X 4 times — last on 12 Oct in Delhi", recent meetings,
                         what's already booked with them, and any open follow-up.
     CityPeopleCard    — people met before in the meeting's city, each addable to this meeting.
   Pure display: the data comes from lib/revisit. */

import { useState } from 'react';
import { AlertCircle, CalendarClock, Check, History, MapPin, Plus, Users } from 'lucide-react';
import { meetingCityKey, type PersonHistory, type RevisitPerson } from '@/lib/revisit';
import { cityLabel } from '@/lib/cities';

const fmtDate = (d: Date | null) =>
  d ? d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '';
const fmtISO = (iso: string) => (iso ? fmtDate(new Date(`${iso.slice(0, 10)}T00:00:00`)) : '');
const daysAgo = (d: Date | null) => {
  if (!d) return '';
  const n = Math.floor((Date.now() - d.getTime()) / 86_400_000);
  if (n <= 0) return 'today';
  if (n === 1) return 'yesterday';
  if (n < 45) return `${n} days ago`;
  if (n < 365) return `${Math.round(n / 30)} months ago`;
  const y = Math.floor(n / 365);
  return `${y} year${y > 1 ? 's' : ''} ago`;
};
const placeOf = (m: any) => {
  const k = meetingCityKey(m);
  return k ? cityLabel(k, m?.city) : String(m?.city || '').trim();
};
const clip = (s: unknown, n = 110) => {
  const t = String(s || '').replace(/\s+/g, ' ').trim();
  return t.length > n ? `${t.slice(0, n - 1)}…` : t;
};

const card = 'rounded-2xl border border-slate-200 bg-white p-3';
const badge = 'rounded-full px-2 py-0.5 text-[10px] font-bold ring-1 ring-inset';

/* ---------------- history with the selected person ---------------- */

export function PersonHistoryCard({ name, history, loading }: { name: string; history: PersonHistory; loading?: boolean }) {
  const [showAll, setShowAll] = useState(false);
  const first = (name || 'this person').split(' ')[0];

  if (loading) {
    return <div className={`${card} text-[12px] text-slate-400`}>Checking past meetings with {first}…</div>;
  }
  if (!history.total && !history.upcoming.length) {
    return (
      <div className={`${card} flex items-center gap-2 text-[12px] text-slate-500`}>
        <History className="h-4 w-4 shrink-0 text-slate-400" />
        First meeting with <b className="font-semibold text-slate-700">{name}</b> — no earlier meetings on record.
      </div>
    );
  }

  const list = showAll ? history.past : history.past.slice(0, 3);
  const fu = history.openFollowUp;
  return (
    <div className={card}>
      <p className="flex items-center gap-2 text-[12px] font-semibold text-slate-800">
        <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-violet-50 text-violet-600"><History className="h-3.5 w-3.5" /></span>
        <span className="min-w-0 flex-1">
          {history.total
            ? <>Met {first} {history.total === 1 ? 'once' : `${history.total} times`} — last {daysAgo(history.lastMetAt)}</>
            : <>No past meetings with {first} yet</>}
        </span>
      </p>

      {/* already booked — the most likely source of a duplicate meeting */}
      {history.upcoming.length > 0 && (
        <div className="mt-2 rounded-xl bg-amber-50 px-3 py-2 text-[11px] text-amber-800 ring-1 ring-inset ring-amber-500/20">
          <p className="flex items-center gap-1.5 font-semibold"><CalendarClock className="h-3.5 w-3.5 shrink-0" />
            Already booked with {first}: {history.upcoming.length === 1 ? '1 upcoming meeting' : `${history.upcoming.length} upcoming meetings`}
          </p>
          {history.upcoming.slice(0, 2).map((m) => (
            <p key={m.id} className="mt-0.5 truncate pl-5">
              {fmtISO(m.meeting_date)}{m.meeting_time ? ` · ${String(m.meeting_time).slice(0, 5)}` : ''}{placeOf(m) ? ` · ${placeOf(m)}` : ''} — {clip(m.agenda, 70) || 'No agenda'}
            </p>
          ))}
        </div>
      )}

      {/* the last follow-up that was agreed */}
      {fu && (
        <div className={`mt-2 rounded-xl px-3 py-2 text-[11px] ring-1 ring-inset ${fu.overdue ? 'bg-rose-50 text-rose-800 ring-rose-500/20' : 'bg-sky-50 text-sky-800 ring-sky-500/20'}`}>
          <p className="flex items-center gap-1.5 font-semibold">
            <AlertCircle className="h-3.5 w-3.5 shrink-0" />
            {fu.overdue ? 'Follow-up overdue' : 'Open follow-up'}{fu.date ? ` · due ${fmtISO(fu.date)}` : ''}
          </p>
          {fu.notes && <p className="mt-0.5 pl-5">{clip(fu.notes, 160)}</p>}
        </div>
      )}

      {list.length > 0 && (
        <ul className="mt-2 space-y-1.5">
          {list.map((m) => (
            <li key={m.id} className="rounded-xl bg-slate-50 px-3 py-2 text-[11px]">
              <p className="flex flex-wrap items-center gap-x-2 text-slate-500">
                <span className="font-semibold text-slate-700">{fmtISO(m.meeting_date)}</span>
                {placeOf(m) && <span className="inline-flex items-center gap-0.5"><MapPin className="h-3 w-3" />{placeOf(m)}</span>}
                {m.status && <span>· {m.status}</span>}
              </p>
              <p className="mt-0.5 text-slate-800">{clip(m.agenda) || 'No agenda'}</p>
              {m.notes && <p className="mt-0.5 text-slate-500">Notes: {clip(m.notes, 140)}</p>}
            </li>
          ))}
        </ul>
      )}
      {history.past.length > 3 && (
        <button type="button" onClick={() => setShowAll((v) => !v)} className="mt-2 text-[11px] font-semibold text-violet-600 hover:underline">
          {showAll ? 'Show fewer' : `Show all ${history.past.length} meetings`}
        </button>
      )}
    </div>
  );
}

/* ---------------- others met before in this city ---------------- */

export function CityPeopleCard({ city, people, addedKeys, onAdd }: {
  city: string;                                // label, e.g. "Dubai"
  people: RevisitPerson[];
  addedKeys: Set<string>;                      // person keys already on this meeting
  onAdd?: (p: RevisitPerson) => Promise<void> | void;
}) {
  const [showAll, setShowAll] = useState(false);
  const [busy, setBusy] = useState('');
  if (!people.length) return null;
  const list = showAll ? people : people.slice(0, 4);

  return (
    <div className={`${card} mt-2`}>
      <p className="flex items-center gap-2 text-[12px] font-semibold text-slate-800">
        <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-violet-50 text-violet-600"><Users className="h-3.5 w-3.5" /></span>
        <span className="flex-1">Also in {city}: {people.length === 1 ? '1 person' : `${people.length} people`} you’ve met here before</span>
      </p>
      <p className="mb-2 mt-0.5 pl-8 text-[11px] text-slate-400">Add anyone to this meeting, or meet them separately while you’re there.</p>
      <ul className="space-y-1.5">
        {list.map((p) => {
          const added = addedKeys.has(p.key);
          return (
            <li key={p.key} className="flex items-start gap-2 rounded-xl bg-slate-50 px-3 py-2 text-[11px]">
              <div className="min-w-0 flex-1">
                <p className="flex flex-wrap items-center gap-1.5">
                  <span className="truncate font-semibold text-slate-800">{p.name}</span>
                  {p.followUpOverdue
                    ? <span className={`${badge} bg-rose-50 text-rose-700 ring-rose-500/20`}>Follow-up overdue</span>
                    : p.pendingFollowUp && <span className={`${badge} bg-sky-50 text-sky-700 ring-sky-500/20`}>Follow-up pending</span>}
                  {p.priority.toLowerCase() === 'high' && <span className={`${badge} bg-amber-50 text-amber-700 ring-amber-500/20`}>High priority</span>}
                </p>
                {p.designation && <p className="truncate text-slate-500">{p.designation}</p>}
                <p className="mt-0.5 text-slate-500">
                  Met {p.timesMet === 1 ? 'once' : `${p.timesMet}×`} here · last {fmtDate(p.lastMetAt)}{p.lastAgenda ? ` — ${clip(p.lastAgenda, 60)}` : ''}
                </p>
              </div>
              {onAdd && (
                added ? (
                  <span className="inline-flex shrink-0 items-center gap-1 rounded-lg px-2 py-1 font-semibold text-emerald-700"><Check className="h-3.5 w-3.5" />Added</span>
                ) : (
                  <button
                    type="button"
                    disabled={!!busy}
                    onClick={async () => { setBusy(p.key); try { await onAdd(p); } finally { setBusy(''); } }}
                    className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-violet-200 bg-white px-2 py-1 font-semibold text-violet-700 transition hover:bg-violet-50 disabled:opacity-50"
                  >
                    <Plus className="h-3.5 w-3.5" />{busy === p.key ? 'Adding…' : 'Add'}
                  </button>
                )
              )}
            </li>
          );
        })}
      </ul>
      {people.length > 4 && (
        <button type="button" onClick={() => setShowAll((v) => !v)} className="mt-2 text-[11px] font-semibold text-violet-600 hover:underline">
          {showAll ? 'Show fewer' : `Show all ${people.length}`}
        </button>
      )}
    </div>
  );
}
