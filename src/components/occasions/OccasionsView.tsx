'use client';
import DatePicker from '@/components/DatePicker';

/* OccasionsView — /occasions: birthdays, service anniversaries, retirements, national & service
   days and the office's own special events — with one-click wishes.
   Special events are stored in the PocketBase `special_events` collection when it exists
   (shared with everyone); otherwise in this browser, with a note on how to share them.
   "Wished ✓" marks go to the `occasion_wishes` collection the same way (else this browser).

   Officers come straight from the officers directory (ias / ips / ifs / irs_directory):
   birthdays from `date_of_birth`, work anniversaries from `date_of_joining`, retirements
   from the date of birth. Changes made in the Officers Directory show up here live.

   Nothing is ever sent on its own: every email / WhatsApp wish is sent by the person clicking. */

import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react';
import Link from 'next/link';
import {
  Award, Cake, CalendarHeart, CalendarPlus, Check, Copy, Flag, Loader2, Mail, MessageCircle, Phone, Plus, Search,
  Send, Sparkles, Sunset, Trash2, X,
} from 'lucide-react';
import pb from '@/lib/pocketbase';
import { OFFICER_COLLECTION, OFFICER_SERVICES, cadreName, positionOf, serviceOf, type OfficerService } from '@/lib/officerDirectory';
import { useAuth } from '@/contexts/AuthContext';
import { showToast } from '@/components/Toaster';
import SendAsPicker, { useSendAs, type SendAsState } from '@/components/SendAsPicker';
import { apiJSON } from '@/lib/apiClient';
import { occasionDraft, occasionEmail, type OccasionEmailKind, type SendAs } from '@/lib/emailTemplates';
import {
  buildOccasions, isoDay, retirementDate, whatsappUrl,
  type Occasion, type OccasionKind, type OccasionPerson, type SpecialEvent,
} from '@/lib/occasions';

type Tab = 'all' | OccasionKind;
type Scope = 'mine' | 'all';

const TABS: { value: Tab; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'birthday', label: 'Birthdays' },
  { value: 'service', label: 'Service anniversaries' },
  { value: 'retirement', label: 'Retirements' },
  { value: 'national', label: 'National & service days' },
  { value: 'event', label: 'Special events' },
];
const RANGES = [
  { days: 0, label: 'Today' },
  { days: 7, label: 'Next 7 days' },
  { days: 30, label: 'Next 30 days' },
  { days: 90, label: 'Next 90 days' },
  { days: 182, label: 'Next 6 months' },
];
const KIND: Record<OccasionKind, { icon: typeof Cake; tint: string; label: string }> = {
  birthday: { icon: Cake, tint: 'bg-pink-50 text-pink-600', label: 'Birthday' },
  service: { icon: Award, tint: 'bg-amber-50 text-amber-600', label: 'Service anniversary' },
  retirement: { icon: Sunset, tint: 'bg-slate-100 text-slate-600', label: 'Retirement' },
  national: { icon: Flag, tint: 'bg-emerald-50 text-emerald-600', label: 'National / service day' },
  event: { icon: Sparkles, tint: 'bg-royal-50 text-royal-600', label: 'Special event' },
};
const PAGE = 120;
const LOCAL_KEY = 'civillist:special-events';
const WISH_KEY = 'civillist:wished';
const day10 = (v: unknown) => String(v || '').slice(0, 10);
const prettyDate = (iso: string, withWeekday = true) =>
  new Date(`${iso}T00:00:00`).toLocaleDateString('en-IN', { ...(withWeekday && { weekday: 'short' }), day: 'numeric', month: 'short' });
const initialsOf = (name: string) => name.split(/\s+/).filter(Boolean).map((w) => w[0]).slice(0, 2).join('').toUpperCase() || '?';

function describe(o: Occasion) {
  if (o.kind === 'birthday') return `Turns ${o.years}`;
  if (o.kind === 'service') return `${o.years} year${o.years === 1 ? '' : 's'} of service`;
  if (o.kind === 'retirement') {
    const start = o.person?.serviceStart;
    const served = start ? Number(o.date.slice(0, 4)) - Number(start.slice(0, 4)) : 0;
    return served > 0 ? `Retires after ${served} years of service` : 'Retires on superannuation (60)';
  }
  return o.notes || KIND[o.kind].label;
}
function countdown(o: Occasion) {
  if (o.inDays === 0) return 'Today';
  if (o.inDays === 1) return 'Tomorrow';
  return `in ${o.inDays} days`;
}
/** Today · Tomorrow · This week · Later this month · then one group per month */
function bucketOf(o: Occasion, today = new Date()) {
  if (o.inDays === 0) return 'Today';
  if (o.inDays === 1) return 'Tomorrow';
  if (o.inDays <= 6) return 'This week';
  const d = new Date(`${o.date}T00:00:00`);
  if (d.getMonth() === today.getMonth() && d.getFullYear() === today.getFullYear()) return 'Later this month';
  return d.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
}
/** one "wished" mark per occurrence (so next year's birthday starts fresh) */
const wishKey = (o: Occasion) => `${o.id}:${o.date}`;
type Wish = { recId?: string; by: string; at: string; channel: string };

/* ── data ── */
// fields a directory record needs here (a field the collection doesn't have yet is simply left out)
const OFFICER_FIELDS = 'id,name,date_of_birth,date_of_joining,designation,department,contact_number,email,batch,cadre';

/** A directory officer or an employee → a person on the Occasions page. */
function toPerson(kind: OccasionPerson['kind'], o: any): OccasionPerson {
  const officer = kind !== 'Employee';
  return {
    key: `${kind}:${o.id}`, id: o.id, kind,
    name: o.name || '—', role: officer ? positionOf(o) : o.current_position || o.designation || '',
    phone: o.contact_number || o.mobile_no || '', email: o.email || '',
    dob: day10(o.date_of_birth),
    serviceStart: day10(officer ? o.date_of_joining : o.appointment_date || o.joining_date),
    batch: String(o.batch || o.batch_year || ''), cadre: officer ? cadreName(o.cadre) : o.cadre || '',
  };
}
const hasDates = (p: OccasionPerson) => Boolean(p.dob || p.serviceStart);

/** Officers met in meetings, by service → their record ids. */
type MetRefs = Record<OfficerService, Set<string>>;
async function loadMetRefs(): Promise<MetRefs> {
  const refs = Object.fromEntries(OFFICER_SERVICES.map((s) => [s, new Set<string>()])) as MetRefs;
  const rows: any[] = await pb.collection('meetings').getFullList({ fields: 'officer_id,officer_type', batch: 1000, requestKey: null }).catch(() => []);
  for (const r of rows) {
    const s = serviceOf(r.officer_type);
    if (s && r.officer_id) refs[s].add(r.officer_id);
  }
  return refs;
}

/** Only the officers in `refs` (fast — "People I meet"). */
async function loadOfficersById(refs: MetRefs): Promise<OccasionPerson[]> {
  const chunks: [OfficerService, string[]][] = [];
  for (const s of OFFICER_SERVICES) {
    const ids = [...refs[s]].filter((id) => /^[a-z0-9]{15}$/i.test(id));
    for (let i = 0; i < ids.length; i += 40) chunks.push([s, ids.slice(i, i + 40)]);
  }
  const lists = await Promise.all(chunks.map(([s, ids]) =>
    pb.collection(OFFICER_COLLECTION[s])
      .getFullList({ fields: OFFICER_FIELDS, filter: ids.map((id) => `id = "${id}"`).join(' || '), requestKey: null })
      .then((rows: any[]) => rows.map((o) => toPerson(s, o)))
      .catch(() => [] as OccasionPerson[])));
  return lists.flat();
}

/** Every officer in the directory (≈21,000 — loaded only when "Whole directory" is chosen). */
async function loadWholeDirectory(): Promise<OccasionPerson[]> {
  const lists = await Promise.all(OFFICER_SERVICES.map((s) =>
    pb.collection(OFFICER_COLLECTION[s])
      .getFullList({ fields: OFFICER_FIELDS, batch: 1000, requestKey: null })
      .then((rows: any[]) => rows.map((o) => toPerson(s, o)))
      .catch((err) => { console.warn(`[occasions] couldn't load ${OFFICER_COLLECTION[s]}`, err); return [] as OccasionPerson[]; })));
  return lists.flat();
}

async function loadEmployees(): Promise<OccasionPerson[]> {
  const rows: any[] = await pb.collection('employees').getFullList({ batch: 500, requestKey: null }).catch(() => []);
  return rows.map((o) => toPerson('Employee', o));
}

/** Merge people by key (later ones win). */
const mergePeople = (...lists: OccasionPerson[][]) => [...new Map(lists.flat().map((p) => [p.key, p])).values()];

/** The words the email / WhatsApp text is signed with — the chosen sender. */
function signedByOf(sendAs: SendAsState, sender: string): SendAs {
  return sendAs.me
    ? {
      signer: { name: sendAs.me.label, title: sendAs.me.title, email: sendAs.me.email },
      onBehalfOf: sendAs.onBehalf && sendAs.principal ? { name: sendAs.principal.label, title: sendAs.principal.title } : null,
      org: sendAs.org,
    }
    : { signer: { name: sender || 'Brihaspathi Technologies' }, org: sendAs.org };
}
const emailInput = (o: Occasion, sendAs: SendAs) => ({
  kind: o.kind as OccasionEmailKind, recipientName: o.person?.name, years: o.years, title: o.title, notes: o.notes, sendAs,
});

export default function OccasionsView() {
  const { user } = useAuth();
  const sender = String(user?.name || '');
  // who greetings come from — "Tejaswi from Brihaspathi Technologies", on behalf of the MD…
  const sendAs = useSendAs();
  const signedBy = signedByOf(sendAs, sender);

  const [people, setPeople] = useState<OccasionPerson[] | null>(null);
  const [metIds, setMetIds] = useState<Set<string>>(new Set());
  const [wholeState, setWholeState] = useState<'no' | 'loading' | 'yes'>('loading'); // loaded on open (the default view)
  const [events, setEvents] = useState<SpecialEvent[]>([]);
  const [eventsShared, setEventsShared] = useState(true);
  const [tab, setTab] = useState<Tab>('all');
  const [scope, setScope] = useState<Scope>('all'); // Whole directory first; "People I meet" narrows it
  const [days, setDays] = useState(30);
  const [limit, setLimit] = useState(PAGE);
  const [adding, setAdding] = useState(false);
  const [search, setSearch] = useState('');
  const [wished, setWished] = useState<Map<string, Wish>>(new Map());
  const [wishesShared, setWishesShared] = useState(true);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [preview, setPreview] = useState<Occasion | null>(null);
  const [bulkOpen, setBulkOpen] = useState(false);

  // the live-update handlers read these without re-subscribing
  const wholeRef = useRef(false);
  const metRef = useRef<Set<string>>(new Set());
  useEffect(() => { wholeRef.current = wholeState === 'yes'; }, [wholeState]);
  useEffect(() => { metRef.current = metIds; }, [metIds]);

  useEffect(() => {
    // first the people you meet (a few records), the whole directory only when asked for
    (async () => {
      const refs = await loadMetRefs();
      setMetIds(new Set(OFFICER_SERVICES.flatMap((s) => [...refs[s]])));
      const [officers, staff] = await Promise.all([loadOfficersById(refs), loadEmployees()]);
      setPeople((prev) => mergePeople(officers, staff, prev ?? []));
    })().catch(() => setPeople((prev) => prev ?? []));
    // the default view is the whole directory — every officer, loaded once
    loadWholeDirectory()
      .then((everyone) => { setPeople((prev) => mergePeople(everyone, prev ?? [])); setWholeState('yes'); })
      .catch(() => setWholeState('yes'));
    pb.collection('special_events').getFullList({ sort: 'date', requestKey: null })
      .then((rows: any[]) => setEvents(rows.map((r) => ({ id: r.id, title: r.title, date: day10(r.date), repeats: !!r.repeats, notes: r.notes || '' }))))
      .catch(() => {
        // no shared collection yet → events kept in this browser
        setEventsShared(false);
        console.info('[occasions] special events are kept in this browser only. To share them, create a PocketBase collection "special_events" with fields title (text), date (date), repeats (bool), notes (text), and let signed-in users list / view / create / delete.');
        try { setEvents(JSON.parse(localStorage.getItem(LOCAL_KEY) || '[]')); } catch { setEvents([]); }
      });
    /* "Wished ✓" marks of the last year — shared when the collection exists */
    const since = new Date(Date.now() - 400 * 86_400_000).toISOString().replace('T', ' ');
    pb.collection('occasion_wishes').getFullList({ filter: `at >= "${since}"`, requestKey: null })
      .then((rows: any[]) => setWished(new Map(rows.map((r) => [String(r.key), { recId: r.id, by: r.by || '', at: String(r.at || ''), channel: r.channel || '' }]))))
      .catch(() => {
        setWishesShared(false);
        console.info('[occasions] "wished" marks are kept in this browser only. To share them, create a PocketBase collection "occasion_wishes" with fields key (text), by (text), at (date), channel (text), and let signed-in users list / view / create / delete.');
        try { setWished(new Map(Object.entries(JSON.parse(localStorage.getItem(WISH_KEY) || '{}')))); } catch { /* nothing kept */ }
      });
  }, []);

  /* "Whole directory" → load every officer once */
  const chooseScope = (v: Scope) => {
    setScope(v);
    setLimit(PAGE);
    if (v !== 'all' || wholeState !== 'no') return;
    setWholeState('loading');
    loadWholeDirectory()
      .then((all) => { setPeople((prev) => mergePeople(all, prev ?? [])); setWholeState('yes'); })
      .catch(() => setWholeState('yes'));
  };

  /* LIVE SYNC — an officer added, edited or deleted in the Officers Directory (or an employee
     on the Employees page) updates this page straight away; a new meeting adds the officer
     to "People I meet". */
  useEffect(() => {
    let alive = true;
    const unsubs: (() => void)[] = [];
    const keep = (u: () => void) => (alive ? unsubs.push(u) : u());
    const upsert = (kind: OccasionPerson['kind'], action: string, rec: any) => setPeople((prev) => {
      if (!prev) return prev;
      const key = `${kind}:${rec.id}`;
      const rest = prev.filter((p) => p.key !== key);
      if (action === 'delete') return rest;
      const tracked = kind === 'Employee' || wholeRef.current || metRef.current.has(rec.id) || rest.length !== prev.length;
      return tracked ? [...rest, toPerson(kind, rec)] : prev;
    });
    const watch = (collection: string, kind: OccasionPerson['kind']) =>
      pb.collection(collection).subscribe('*', (e) => upsert(kind, e.action, e.record))
        .then(keep)
        .catch((err) => console.info(`[occasions] live updates off for ${collection}`, err));

    OFFICER_SERVICES.forEach((s) => watch(OFFICER_COLLECTION[s], s));
    watch('employees', 'Employee');
    pb.collection('meetings').subscribe('*', (e) => {
      const s = serviceOf(e.record.officer_type);
      const id = String(e.record.officer_id || '');
      if (e.action === 'delete' || !s || !id || metRef.current.has(id)) return;
      setMetIds((prev) => new Set(prev).add(id));
      pb.collection(OFFICER_COLLECTION[s]).getOne(id, { fields: OFFICER_FIELDS, requestKey: null })
        .then((rec) => setPeople((prev) => mergePeople(prev ?? [], [toPerson(s, rec)])))
        .catch(() => {});
    }).then(keep).catch(() => {});

    return () => { alive = false; unsubs.forEach((u) => u()); };
  }, []);

  const scoped = useMemo(
    () => (people ?? []).filter((p) => hasDates(p) && (scope === 'all' || metIds.has(p.id))),
    [people, scope, metIds],
  );
  const all = useMemo(() => buildOccasions(scoped, events, { days }), [scoped, events, days]);
  /* search by name, post, cadre or the day's title */
  const q = search.trim().toLowerCase();
  const searched = useMemo(() => (q
    ? all.filter((o) => [o.title, o.person?.role, o.person?.cadre, o.person?.batch, o.notes].filter(Boolean).join(' ').toLowerCase().includes(q))
    : all), [all, q]);
  const counts = useMemo(() => {
    const c: Record<string, number> = { all: searched.length };
    for (const o of searched) c[o.kind] = (c[o.kind] ?? 0) + 1;
    return c;
  }, [searched]);
  const shown = useMemo(() => (tab === 'all' ? searched : searched.filter((o) => o.kind === tab)), [searched, tab]);
  const groups = useMemo(() => {
    const g = new Map<string, Occasion[]>();
    for (const o of shown.slice(0, limit)) { const b = bucketOf(o); g.set(b, [...(g.get(b) ?? []), o]); }
    return [...g.entries()];
  }, [shown, limit]);

  /* ── "Wished ✓" ── */
  const saveLocalWishes = (m: Map<string, Wish>) => {
    try { localStorage.setItem(WISH_KEY, JSON.stringify(Object.fromEntries(m))); } catch { /* storage blocked */ }
  };
  const markWished = async (o: Occasion, channel: string) => {
    const key = wishKey(o);
    if (wished.has(key)) return;
    const wish: Wish = { by: sender || 'You', at: new Date().toISOString(), channel };
    if (wishesShared) {
      try {
        const rec: any = await pb.collection('occasion_wishes').create({ key, by: wish.by, at: wish.at, channel });
        wish.recId = rec.id;
      } catch (err) {
        console.warn('[occasions] could not save the wished mark — check the occasion_wishes collection rules', err);
      }
    }
    setWished((prev) => { const next = new Map(prev).set(key, wish); if (!wishesShared) saveLocalWishes(next); return next; });
  };
  const unmarkWished = async (o: Occasion) => {
    const key = wishKey(o);
    const w = wished.get(key);
    if (w?.recId) await pb.collection('occasion_wishes').delete(w.recId).catch(() => {});
    setWished((prev) => { const next = new Map(prev); next.delete(key); if (!wishesShared) saveLocalWishes(next); return next; });
  };

  /* ── sending emails (always clicked by the person — never automatic) ── */
  const sendEmail = async (o: Occasion, edit?: { subject: string; message: string }) => {
    const p = o.person;
    if (!p?.email) return false;
    try {
      await apiJSON('/api/occasion-email', {
        kind: o.kind, to: p.email, name: p.name, years: o.years, title: o.title, notes: o.notes,
        ...(edit && { subject: edit.subject, message: edit.message }),
        ...sendAs.payload,
      }, { timeoutMs: 60_000 });
      await markWished(o, 'email');
      return true;
    } catch (err: any) {
      console.warn('[occasions] email failed', err);
      showToast(err?.message || `The email to ${p.name} couldn’t be sent — please try again.`, 'error');
      return false;
    }
  };

  const selectable = shown.filter((o) => o.person?.email && !wished.has(wishKey(o)));
  const selectedList = shown.filter((o) => selected.has(o.id));
  const toggleSelect = (o: Occasion) => setSelected((prev) => {
    const next = new Set(prev);
    if (next.has(o.id)) next.delete(o.id); else next.add(o.id);
    return next;
  });

  const saveEvents = (next: SpecialEvent[]) => {
    setEvents(next);
    if (!eventsShared) try { localStorage.setItem(LOCAL_KEY, JSON.stringify(next)); } catch { /* storage blocked */ }
  };
  const addEvent = async (e: Omit<SpecialEvent, 'id'>) => {
    if (eventsShared) {
      try {
        const rec: any = await pb.collection('special_events').create(e);
        saveEvents([...events, { ...e, id: rec.id }]);
      } catch (err) {
        console.warn('[occasions] could not save — check the special_events collection rules in PocketBase', err);
        showToast('Couldn’t save the event — please try again, or ask your administrator.', 'error');
        return false;
      }
    } else {
      saveEvents([...events, { ...e, id: `local-${Date.now()}` }]);
    }
    showToast(`Added “${e.title}”`, 'success');
    return true;
  };
  const removeEvent = async (ev: SpecialEvent) => {
    if (eventsShared) {
      try { await pb.collection('special_events').delete(ev.id); } catch { showToast('Couldn’t delete the event.', 'error'); return; }
    }
    saveEvents(events.filter((x) => x.id !== ev.id));
    showToast(`Removed “${ev.title}”`, 'success');
  };

  const loading = people === null || (scope === 'all' && wholeState !== 'yes');
  const todayCount = all.filter((o) => o.inDays === 0).length;

  return (
    <div className="relative min-h-screen bg-ivory p-0">
      <div className="relative mx-auto max-w-[1300px]">
        {/* App bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 pb-2 pt-6 sm:px-8 lg:px-10">
          <div className="flex min-w-0 items-center gap-3">
            <div className="min-w-0">
              <h1 className="truncate font-display text-[1.75rem] font-medium leading-tight text-slate-900 sm:text-3xl">Occasions</h1>
              <p className="mt-0.5 truncate text-xs text-slate-500">
                {loading ? 'Loading the directory…' : todayCount ? `${todayCount} today — send your wishes` : 'Birthdays, anniversaries, retirements and special days'}
              </p>
            </div>
          </div>
          <button type="button" onClick={() => { setTab('event'); setAdding(true); }}
            className="inline-flex items-center gap-2 rounded-full bg-royal-700 px-5 py-2.5 text-sm font-semibold text-white shadow-lg shadow-royal-900/15 hover:bg-royal-800">
            <Plus className="h-4 w-4" /> Add special event
          </button>
        </div>

        <div className="space-y-4 px-4 py-5 sm:px-8 sm:py-6 lg:px-10">
          {/* Controls — one row: kinds · search · whose dates · period */}
          <div className="flex flex-wrap items-center gap-2 rounded-2xl bg-white p-3 shadow-sm ring-1 ring-slate-100">
            <div role="tablist" aria-label="Kind" className="flex flex-wrap gap-1">
              {TABS.map((t) => {
                const n = counts[t.value] ?? 0;
                const on = tab === t.value;
                return (
                  <button key={t.value} type="button" role="tab" aria-selected={on} onClick={() => { setTab(t.value); setLimit(PAGE); }}
                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11.5px] font-semibold transition-all ${
                      on ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'} ${!on && !loading && n === 0 ? 'opacity-45' : ''}`}>
                    {t.label}
                    <span className={`rounded-full px-1.5 text-[10px] tabular-nums ${on ? 'bg-white/20' : 'bg-white text-slate-500'}`}>{loading ? '…' : n}</span>
                  </button>
                );
              })}
            </div>
            <div className="ml-auto flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input value={search} onChange={(e) => { setSearch(e.target.value); setLimit(PAGE); }} placeholder="Search a name…" aria-label="Search by name"
                  className="h-8 w-44 rounded-full border border-slate-200 bg-slate-50/80 pl-8 pr-7 text-xs text-slate-800 placeholder:text-slate-400 focus:border-royal-400 focus:bg-white focus:outline-none focus:ring-4 focus:ring-royal-500/10" />
                {search && (
                  <button type="button" onClick={() => setSearch('')} aria-label="Clear search"
                    className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded-full p-0.5 text-slate-400 hover:text-slate-600"><X className="h-3 w-3" /></button>
                )}
              </div>
              <div className="flex rounded-full bg-slate-100 p-0.5">
                {([['mine', 'People I meet'], ['all', 'Whole directory']] as const).map(([v, label]) => (
                  <button key={v} type="button" onClick={() => chooseScope(v)} aria-pressed={scope === v}
                    data-tooltip={v === 'mine' ? 'Only officers you have had meetings with' : 'Every IAS, IPS, IFS and IRS officer in the directory, plus employees'}
                    className={`rounded-full px-2.5 py-1 text-[11.5px] font-semibold ${scope === v ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500'}`}>{label}</button>
                ))}
              </div>
              <select value={days} onChange={(e) => { setDays(Number(e.target.value)); setLimit(PAGE); }} aria-label="Period"
                className="h-8 cursor-pointer rounded-full border border-slate-200 bg-white px-3 text-[11.5px] font-semibold text-slate-700 focus:outline-none">
                {RANGES.map((r) => <option key={r.days} value={r.days}>{r.label}</option>)}
              </select>
            </div>
          </div>

          {/* who wishes are sent from — one line, the choices open on "Change" */}
          <SendAsPicker state={sendAs} compact />

          {/* Special events: add form + shared-storage note */}
          {tab === 'event' && (
            <div className="space-y-3">
              {adding && <EventForm onCancel={() => setAdding(false)} onSave={async (e) => { if (await addEvent(e)) setAdding(false); }} />}
              {!eventsShared && (
                <p className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-800">
                  Special events are saved <b>on this computer only</b> for now. To share them with everyone, please ask your administrator.
                </p>
              )}
              {events.length > 0 && (
                <div className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-100">
                  <p className="mb-2 text-[11px] font-bold uppercase tracking-wider text-slate-400">All special events</p>
                  <ul className="divide-y divide-slate-100">
                    {[...events].sort((a, b) => a.date.localeCompare(b.date)).map((ev) => (
                      <li key={ev.id} className="flex items-center gap-3 py-2.5">
                        <span className="w-28 shrink-0 text-xs font-semibold tabular-nums text-slate-500">
                          {new Date(`${ev.date}T00:00:00`).toLocaleDateString('en-IN', ev.repeats ? { day: 'numeric', month: 'short' } : { day: 'numeric', month: 'short', year: 'numeric' })}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-semibold text-slate-800">{ev.title}</span>
                          {(ev.repeats || ev.notes) && <span className="block truncate text-[11px] text-slate-500">{[ev.repeats && 'Every year', ev.notes].filter(Boolean).join(' · ')}</span>}
                        </span>
                        <button type="button" onClick={() => removeEvent(ev)} aria-label={`Delete ${ev.title}`} className="rounded-full p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-600"><Trash2 className="h-4 w-4" /></button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}

          {/* several at once: tick the rows, then send */}
          {selectedList.length > 0 && (
            <div className="sticky top-2 z-20 flex flex-wrap items-center gap-2 rounded-2xl bg-slate-900 px-4 py-2.5 text-white shadow-lg">
              <span className="text-sm font-semibold">{selectedList.length} selected</span>
              <button type="button" onClick={() => setBulkOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-full bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-900 hover:bg-royal-50">
                <Send className="h-3.5 w-3.5" /> Send wishes to {selectedList.length}
              </button>
              <button type="button" onClick={() => setSelected(new Set())} className="ml-auto text-xs font-semibold text-white/70 hover:text-white">Clear</button>
            </div>
          )}

          {/* List */}
          <section className="rounded-2xl bg-white shadow-sm ring-1 ring-slate-100">
            {loading ? (
              <div className="flex items-center justify-center gap-2 py-16 text-sm text-slate-500"><Loader2 className="h-4 w-4 animate-spin text-royal-500" /> Loading the directory…</div>
            ) : shown.length === 0 ? (
              <div className="px-6 py-12 text-center">
                <CalendarHeart className="mx-auto h-8 w-8 text-slate-300" />
                <p className="mt-3 text-sm font-semibold text-slate-700">{q ? `No one matching “${search.trim()}”` : 'Nothing in this period'}</p>
                <div className="mt-4 flex flex-wrap justify-center gap-2">
                  {q && <EmptyAction onClick={() => setSearch('')}>Clear the search</EmptyAction>}
                  {scope === 'mine' && <EmptyAction onClick={() => chooseScope('all')}>Look at the whole directory</EmptyAction>}
                  {days < 182 && <EmptyAction onClick={() => { setDays(days < 90 ? 90 : 182); setLimit(PAGE); }}>Show the next {days < 90 ? '90 days' : '6 months'}</EmptyAction>}
                </div>
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {selectable.length > 1 && (
                  <div className="flex items-center justify-between px-4 py-2 sm:px-6">
                    <span className="text-[11px] text-slate-400">Tick people to send to several at once</span>
                    <button type="button" onClick={() => setSelected((prev) => (selectable.every((o) => prev.has(o.id)) ? new Set() : new Set(selectable.map((o) => o.id))))}
                      className="text-[11px] font-semibold text-royal-700 hover:underline">
                      {selectable.every((o) => selected.has(o.id)) ? 'Unselect all' : `Select all ${selectable.length} with email`}
                    </button>
                  </div>
                )}
                {groups.map(([label, items]) => (
                  <div key={label} className="px-4 py-3 sm:px-6">
                    <p className={`mb-2 text-[11px] font-bold uppercase tracking-wider ${label === 'Today' ? 'text-pink-600' : 'text-slate-400'}`}>
                      {label} <span className="font-semibold text-slate-300">· {items.length}</span>
                    </p>
                    <ul className="space-y-2">
                      {items.map((o) => (
                        <OccasionRow key={o.id} o={o} signedBy={signedBy} sendAs={sendAs}
                          wish={wished.get(wishKey(o))}
                          selected={selected.has(o.id)} onSelect={() => toggleSelect(o)}
                          onEmail={() => setPreview(o)}
                          onWished={(channel) => markWished(o, channel)}
                          onUnwish={() => unmarkWished(o)} />
                      ))}
                    </ul>
                  </div>
                ))}
                {shown.length > limit && (
                  <div className="px-6 py-3 text-center">
                    <button type="button" onClick={() => setLimit((l) => l + PAGE)} className="text-xs font-semibold text-royal-600 hover:underline">
                      Show more ({shown.length - limit} left)
                    </button>
                  </div>
                )}
              </div>
            )}
          </section>
          {!wishesShared && wished.size > 0 && (
            <p className="text-center text-[11px] text-slate-400">“Wished” marks are kept on this computer only — ask your administrator to share them with the team.</p>
          )}
        </div>
      </div>

      {preview && (
        <EmailPreview o={preview} signedBy={signedBy} fromName={sendAs.payload.fromName || ''}
          onClose={() => setPreview(null)}
          onSend={async (edit) => {
            const ok = await sendEmail(preview, edit);
            if (ok) { showToast(`Wishes emailed to ${preview.person?.name}`, 'success'); setPreview(null); }
          }} />
      )}
      {bulkOpen && (
        <BulkSend list={selectedList} fromName={sendAs.payload.fromName || ''}
          onClose={() => setBulkOpen(false)}
          onSend={async (setDone) => {
            let sent = 0;
            for (const o of selectedList) { if (await sendEmail(o)) sent += 1; setDone(sent); }
            showToast(`Wishes emailed to ${sent} of ${selectedList.length}`, sent === selectedList.length ? 'success' : 'error');
            setSelected(new Set());
            setBulkOpen(false);
          }} />
      )}
    </div>
  );
}

function EmptyAction({ onClick, children }: { onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" onClick={onClick}
      className="rounded-full border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-semibold text-royal-700 transition hover:border-royal-300 hover:bg-royal-50">
      {children}
    </button>
  );
}

/* ── one occasion with its actions ── */
function OccasionRow({ o, signedBy, sendAs, wish, selected, onSelect, onEmail, onWished, onUnwish }: {
  o: Occasion; signedBy: SendAs; sendAs: SendAsState; wish?: Wish;
  selected: boolean; onSelect: () => void; onEmail: () => void;
  onWished: (channel: string) => void; onUnwish: () => void;
}) {
  const k = KIND[o.kind];
  const Icon = k.icon;
  const p = o.person;
  // the same words as the email (lib/emailTemplates), signed by the chosen sender
  const mail = occasionEmail(emailInput(o, signedBy));
  const text = mail.text;
  const wa = p ? whatsappUrl(p.phone, text) : null;
  const copy = async () => {
    try { await navigator.clipboard.writeText(text); showToast('Message copied', 'success'); }
    catch { showToast('Copy didn’t work on this browser', 'error'); }
  };
  const btn = 'inline-flex h-8 items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 text-[11px] font-semibold text-slate-600 transition hover:border-royal-200 hover:text-royal-700';
  const officer = p && p.kind !== 'Employee' ? p : null;
  const retired = officer && officer.dob && o.kind !== 'retirement' && retirementDate(officer.dob) < isoDay(new Date());
  const details = p ? [p.role, p.batch && `Batch ${p.batch}`, p.cadre].filter(Boolean).join(' · ') : '';
  const canSelect = Boolean(p?.email) && !wish;

  return (
    <li className={`flex flex-wrap items-center gap-3 rounded-2xl border px-3 py-2.5 transition-colors ${
      selected ? 'border-royal-300 bg-royal-50/50' : o.inDays === 0 ? 'border-pink-200 bg-pink-50/40' : 'border-slate-100'}`}>
      {/* tick (only people with an email who haven't been wished yet) */}
      <span className="flex w-5 shrink-0 justify-center">
        {canSelect && (
          <input type="checkbox" checked={selected} onChange={onSelect} aria-label={`Select ${p?.name}`}
            className="h-4 w-4 cursor-pointer rounded accent-royal-700" />
        )}
      </span>
      {/* who: initials with the occasion's icon, or the icon alone for a national day / event */}
      {p ? (
        <span className="relative shrink-0">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-100 text-[12px] font-bold text-slate-600">{initialsOf(p.name)}</span>
          <span className={`absolute -bottom-1 -right-1 flex h-5 w-5 items-center justify-center rounded-full ring-2 ring-white ${k.tint}`}><Icon className="h-3 w-3" /></span>
        </span>
      ) : (
        <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${k.tint}`}><Icon className="h-5 w-5" /></span>
      )}
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold text-slate-900">
          {officer ? (
            <Link href={`/officers?open=${officer.kind}:${officer.id}`} className="hover:text-royal-700 hover:underline" data-tooltip="Open this officer’s record and past meetings">
              {o.title}
            </Link>
          ) : o.title}
          {p && <span className="ml-2 rounded-md bg-slate-100 px-1.5 py-0.5 align-middle text-[10px] font-bold text-slate-500">{p.kind}</span>}
          {retired && <span className="ml-1.5 rounded-md bg-slate-100 px-1.5 py-0.5 align-middle text-[10px] font-bold text-slate-400">Retired</span>}
          {wish && (
            <button type="button" onClick={onUnwish} data-tooltip={`Wished by ${wish.by}${wish.channel ? ` (${wish.channel})` : ''} on ${prettyDate(wish.at.slice(0, 10), false)} — click to undo`}
              className="ml-1.5 inline-flex items-center gap-0.5 rounded-md bg-emerald-50 px-1.5 py-0.5 align-middle text-[10px] font-bold text-emerald-700 ring-1 ring-inset ring-emerald-200">
              <Check className="h-3 w-3" /> Wished · {wish.by}
            </button>
          )}
        </p>
        <p className="truncate text-[11px] text-slate-500">
          <b className="font-semibold text-slate-700">{describe(o)}</b>
          {details && ` · ${details}`}
        </p>
      </div>
      {/* when */}
      <span className="shrink-0 text-right">
        <span className={`block text-[11px] font-bold ${o.inDays === 0 ? 'text-pink-600' : o.inDays <= 1 ? 'text-royal-700' : 'text-slate-500'}`}>{countdown(o)}</span>
        <span className="block text-[10.5px] tabular-nums text-slate-400">{prettyDate(o.date)}</span>
      </span>
      {p && (
        <div className="flex flex-wrap items-center gap-1.5">
          {wa && (
            <a href={wa} target="_blank" rel="noopener" onClick={() => onWished('WhatsApp')} className={btn} data-tooltip="Open WhatsApp with the message ready to send">
              <MessageCircle className="h-3.5 w-3.5 text-emerald-600" /> Wish
            </a>
          )}
          {p.phone && (
            <a href={`tel:${p.phone.replace(/[^\d+]/g, '')}`} className={btn} data-tooltip={`Call ${p.phone}`}>
              <Phone className="h-3.5 w-3.5" /> Call
            </a>
          )}
          <button type="button" onClick={copy} className={btn} data-tooltip={text}><Copy className="h-3.5 w-3.5" /> Copy</button>
          {p.email && (sendAs.me ? (
            <button type="button" onClick={onEmail} className={btn} data-tooltip={`See and edit the email to ${p.email} before sending`}>
              <Mail className="h-3.5 w-3.5" /> Email
            </button>
          ) : (
            <a href={`mailto:${p.email}?subject=${encodeURIComponent(mail.subject)}&body=${encodeURIComponent(text)}`} onClick={() => onWished('email')} className={btn} data-tooltip={p.email}>
              <Mail className="h-3.5 w-3.5" /> Email
            </a>
          ))}
          {p.kind !== 'Employee' && (
            <Link href={`/meetings?person=${p.kind}:${p.id}`} className={btn} data-tooltip="Schedule a courtesy meeting">
              <CalendarPlus className="h-3.5 w-3.5" /> Meet
            </Link>
          )}
          {!wish && (
            <button type="button" onClick={() => onWished('')} className={btn} data-tooltip="Already wished them another way? Mark it, so nobody wishes twice">
              <Check className="h-3.5 w-3.5" /> Mark wished
            </button>
          )}
        </div>
      )}
    </li>
  );
}

/* ── see (and change) the email before it goes ── */
function EmailPreview({ o, signedBy, fromName, onClose, onSend }: {
  o: Occasion; signedBy: SendAs; fromName: string; onClose: () => void;
  onSend: (edit: { subject: string; message: string }) => Promise<void>;
}) {
  const draft = useMemo(() => occasionDraft(emailInput(o, signedBy)), [o, signedBy]);
  const [subject, setSubject] = useState(draft.subject);
  const [message, setMessage] = useState(draft.message);
  const [busy, setBusy] = useState(false);
  const p = o.person!;
  const field = 'w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 focus:border-royal-400 focus:outline-none focus:ring-4 focus:ring-royal-500/10';
  return (
    <Modal title={`Email to ${p.name}`} onClose={busy ? () => {} : onClose}>
      <p className="mb-3 text-[11px] text-slate-500">To <b className="text-slate-700">{p.email}</b> · from <b className="text-slate-700">{fromName}</b></p>
      <label className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-slate-400">Subject</label>
      <input value={subject} onChange={(e) => setSubject(e.target.value.slice(0, 200))} className={field} />
      <label className="mb-1 mt-3 block text-[11px] font-bold uppercase tracking-wider text-slate-400">Message</label>
      <p className="mb-1 text-xs text-slate-500">Dear {p.name},</p>
      <textarea value={message} onChange={(e) => setMessage(e.target.value.slice(0, 3000))} rows={7} className={`${field} resize-y leading-relaxed`} />
      <p className="mt-1 text-[11px] text-slate-400">Your name and signature are added below the message.</p>
      <div className="mt-4 flex justify-end gap-2">
        {(subject !== draft.subject || message !== draft.message) && (
          <button type="button" onClick={() => { setSubject(draft.subject); setMessage(draft.message); }}
            className="mr-auto text-xs font-semibold text-slate-500 hover:text-royal-700">Use the standard message</button>
        )}
        <button type="button" onClick={onClose} disabled={busy} className="rounded-full border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50">Cancel</button>
        <button type="button" disabled={busy || !message.trim()}
          onClick={async () => { setBusy(true); await onSend({ subject, message }); setBusy(false); }}
          className="inline-flex items-center gap-2 rounded-full bg-royal-700 px-5 py-2 text-sm font-semibold text-white hover:bg-royal-800 disabled:opacity-60">
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />} Send
        </button>
      </div>
    </Modal>
  );
}

/* ── the same standard wishes to several people ── */
function BulkSend({ list, fromName, onClose, onSend }: {
  list: Occasion[]; fromName: string; onClose: () => void;
  onSend: (setDone: (n: number) => void) => Promise<void>;
}) {
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(0);
  return (
    <Modal title={`Send wishes to ${list.length}`} onClose={busy ? () => {} : onClose}>
      <p className="mb-3 text-xs text-slate-500">Each person gets the standard message for their occasion, from <b className="text-slate-700">{fromName}</b>.</p>
      <ul className="nice-scroll max-h-64 space-y-1 overflow-y-auto">
        {list.map((o) => (
          <li key={o.id} className="flex items-center justify-between gap-3 rounded-xl bg-slate-50 px-3 py-2 text-xs">
            <span className="min-w-0 truncate font-semibold text-slate-800">{o.title}</span>
            <span className="shrink-0 text-slate-500">{describe(o)} · {countdown(o)}</span>
          </li>
        ))}
      </ul>
      <div className="mt-4 flex items-center justify-end gap-2">
        {busy && <span className="mr-auto text-xs text-slate-500">Sending… {done} of {list.length}</span>}
        <button type="button" onClick={onClose} disabled={busy} className="rounded-full border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50">Cancel</button>
        <button type="button" disabled={busy} onClick={async () => { setBusy(true); await onSend(setDone); }}
          className="inline-flex items-center gap-2 rounded-full bg-royal-700 px-5 py-2 text-sm font-semibold text-white hover:bg-royal-800 disabled:opacity-60">
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />} Send {list.length}
        </button>
      </div>
    </Modal>
  );
}

function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-[90] flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-slate-900/50 backdrop-blur-[2px]" onClick={onClose} aria-hidden="true" />
      <div role="dialog" aria-modal="true" aria-label={title} className="relative w-full max-w-lg rounded-2xl bg-white p-5 shadow-2xl">
        <div className="mb-3 flex items-center justify-between">
          <p className="text-base font-bold text-slate-900">{title}</p>
          <button type="button" onClick={onClose} aria-label="Close" className="rounded-full p-1.5 text-slate-400 hover:bg-slate-100"><X className="h-4 w-4" /></button>
        </div>
        {children}
      </div>
    </div>
  );
}

/* ── add a special event ── */
function EventForm({ onSave, onCancel }: { onSave: (e: Omit<SpecialEvent, 'id'>) => void; onCancel: () => void }) {
  const [title, setTitle] = useState('');
  const [date, setDate] = useState(isoDay(new Date()));
  const [repeats, setRepeats] = useState(false);
  const [notes, setNotes] = useState('');
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    if (!date) { showToast('Pick the date of the event.', 'error'); return; }
    onSave({ title: title.trim().slice(0, 120), date, repeats, notes: notes.trim().slice(0, 300) });
  };
  const input = 'w-full rounded-xl border border-slate-200 bg-slate-50/80 px-3.5 py-2.5 text-sm text-slate-900 focus:border-royal-400 focus:bg-white focus:outline-none focus:ring-4 focus:ring-royal-500/10';
  return (
    <form onSubmit={submit} className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-royal-200">
      <div className="mb-3 flex items-center justify-between">
        <p className="text-sm font-bold text-slate-900">New special event</p>
        <button type="button" onClick={onCancel} aria-label="Close" className="rounded-full p-1.5 text-slate-400 hover:bg-slate-100"><X className="h-4 w-4" /></button>
      </div>
      <div className="grid gap-3 sm:grid-cols-[2fr_1fr]">
        <Field label="What">
          <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Office Diwali celebration, Department foundation day" className={input} required />
        </Field>
        <Field label="Date"><DatePicker value={date} onChange={setDate} buttonClassName={input} required showRelative placeholder="Pick the date" /></Field>
      </div>
      <div className="mt-3"><Field label="Notes (optional)"><input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Venue, who to invite…" className={input} /></Field></div>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
        <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-slate-600">
          <input type="checkbox" checked={repeats} onChange={(e) => setRepeats(e.target.checked)} className="h-4 w-4 accent-royal-600" /> Repeats every year
        </label>
        <button type="submit" className="inline-flex items-center gap-2 rounded-full bg-royal-700 px-5 py-2 text-sm font-semibold text-white hover:bg-royal-800"><Plus className="h-4 w-4" /> Add event</button>
      </div>
    </form>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-slate-400">{label}</span>
      {children}
    </label>
  );
}
