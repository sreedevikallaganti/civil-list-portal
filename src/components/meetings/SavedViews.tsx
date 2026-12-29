'use client';

/* SavedViews — a "Views" dropdown in the filter bar: one-click filter presets, plus the person's
   own saved combinations (kept in this browser). A view = search + status + type + priority +
   sort + "when" (a date / follow-up condition the plain filters can't express). */

import { useEffect, useMemo, useRef, useState } from 'react';
import { Bookmark, BookmarkPlus, Check, ChevronDown, X } from 'lucide-react';
import { readPref } from '@/lib/preferences';
import { showToast } from '@/components/Toaster';

export type When = 'all' | 'today' | 'week' | 'upcoming' | 'past' | 'needs-status' | 'followups' | 'no-minutes';

export const WHEN_OPTIONS: { value: When; label: string }[] = [
  { value: 'all', label: 'Any date' },
  { value: 'today', label: 'Today' },
  { value: 'week', label: 'This week' },
  { value: 'upcoming', label: 'Upcoming' },
  { value: 'past', label: 'Past' },
  { value: 'needs-status', label: 'Needs a status' },
  { value: 'followups', label: 'Follow-ups due' },
  { value: 'no-minutes', label: 'No minutes yet' },
];

export type ViewFilters = { search: string; status: string; type: string; priority: string; sort: string; when: When };
export type SavedView = ViewFilters & { id: string; name: string; builtIn?: boolean; hint?: string };

const KEY = 'civillist:meeting-views';
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const statusOf = (m: any) => String(m?.status || 'scheduled').toLowerCase();
const isOpen = (m: any) => !/complete|done|cancel|reject/.test(statusOf(m));

/** Does a meeting fall in the "when" condition? */
export function matchesWhen(m: any, when: When, now = new Date()): boolean {
  if (when === 'all') return true;
  const today = iso(now);
  const day = String(m?.meeting_date || '').slice(0, 10);
  switch (when) {
    case 'today': return day === today;
    case 'week': {
      const mon = new Date(now.getFullYear(), now.getMonth(), now.getDate() - ((now.getDay() + 6) % 7));
      const sun = new Date(mon.getFullYear(), mon.getMonth(), mon.getDate() + 6);
      return !!day && day >= iso(mon) && day <= iso(sun);
    }
    case 'upcoming': return !!day && day >= today && isOpen(m);
    case 'past': return !!day && day < today;
    case 'needs-status': return !!day && day < today && statusOf(m).trim() === 'scheduled';
    case 'followups': {
      const fu = String(m?.follow_up_date || '').slice(0, 10);
      const soon = iso(new Date(now.getFullYear(), now.getMonth(), now.getDate() + 7));
      return /^\d{4}-\d{2}-\d{2}$/.test(fu) && fu <= soon && !/cancel|reject/.test(statusOf(m));
    }
    case 'no-minutes': return /complete/.test(statusOf(m)) && !String(m?.minutes || '').trim();
  }
}

const ALL: ViewFilters = { search: '', status: 'all', type: 'all', priority: 'all', sort: '', when: 'all' };

/** Ready-made views (sort '' = the page's default sort). */
export const BUILT_IN_VIEWS: SavedView[] = [
  { ...ALL, id: 'all', name: 'All meetings', builtIn: true, hint: 'Clear every filter' },
  { ...ALL, id: 'today', name: 'Today', when: 'today', sort: 'time-asc', builtIn: true, hint: 'Today’s meetings, earliest first' },
  { ...ALL, id: 'week', name: 'This week', when: 'week', sort: 'date-asc', builtIn: true, hint: 'Monday to Sunday of this week' },
  { ...ALL, id: 'upcoming', name: 'Upcoming', when: 'upcoming', sort: 'date-asc', builtIn: true, hint: 'From today on, not completed or cancelled' },
  { ...ALL, id: 'needs-status', name: 'Needs a status', when: 'needs-status', sort: 'date-desc', builtIn: true, hint: 'Past meetings still marked Scheduled' },
  { ...ALL, id: 'followups', name: 'Follow-ups due', when: 'followups', sort: 'date-desc', builtIn: true, hint: 'Follow-up date overdue or within 7 days' },
  { ...ALL, id: 'no-minutes', name: 'No minutes yet', when: 'no-minutes', sort: 'date-desc', builtIn: true, hint: 'Completed, but minutes not recorded' },
  { ...ALL, id: 'high', name: 'High priority', priority: 'high', when: 'upcoming', sort: 'date-asc', builtIn: true, hint: 'Upcoming high-priority meetings' },
];

function readSaved(): SavedView[] {
  try {
    const list = JSON.parse(readPref(KEY) || '[]');
    return Array.isArray(list) ? list.filter((v) => v && v.id && v.name) : [];
  } catch {
    return [];
  }
}
function writeSaved(list: SavedView[]) {
  try { localStorage.setItem(KEY, JSON.stringify(list)); } catch { /* storage blocked */ }
}

type Props = {
  current: ViewFilters;
  defaultSort: string;
  onApply: (v: ViewFilters) => void;
  /** returns how many meetings a view would show (for the count badges) */
  countFor: (v: ViewFilters) => number;
};

export default function SavedViews({ current, defaultSort, onApply, countFor }: Props) {
  const [saved, setSaved] = useState<SavedView[]>([]);
  const [naming, setNaming] = useState(false);
  const [name, setName] = useState('');
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => setSaved(readSaved()), []); // after mount — the server has no localStorage
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) { setOpen(false); setNaming(false); } };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && !naming) setOpen(false); };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', onDown); document.removeEventListener('keydown', onKey); };
  }, [open, naming]);

  const norm = (v: ViewFilters): ViewFilters => ({ ...v, sort: v.sort || defaultSort, search: v.search.trim().toLowerCase() });
  const same = (a: ViewFilters, b: ViewFilters) => JSON.stringify(norm(a)) === JSON.stringify(norm(b));
  const views = useMemo(() => [...BUILT_IN_VIEWS, ...saved], [saved]);
  const activeId = views.find((v) => same(v, current))?.id ?? null;
  const isCustomState = !activeId;

  const apply = (v: SavedView) => onApply({ search: v.search, status: v.status, type: v.type, priority: v.priority, sort: v.sort || defaultSort, when: v.when });

  const save = () => {
    const n = name.trim();
    if (!n) return;
    if (views.some((v) => v.name.toLowerCase() === n.toLowerCase())) { showToast('A view with that name already exists.', 'error'); return; }
    const next = [...saved, { ...current, id: `v${Date.now()}`, name: n.slice(0, 40) }];
    setSaved(next);
    writeSaved(next);
    setNaming(false);
    setName('');
    showToast(`Saved view “${n}”`, 'success');
  };

  const remove = (id: string) => {
    const v = saved.find((x) => x.id === id);
    const next = saved.filter((x) => x.id !== id);
    setSaved(next);
    writeSaved(next);
    if (v) showToast(`Removed view “${v.name}”`, 'success');
  };

  const active = views.find((v) => v.id === activeId);
  const label = active && active.id !== 'all' ? active.name : 'Views';

  return (
    <div ref={box} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="menu"
        aria-expanded={open}
        data-tooltip="Ready-made filters and your saved ones"
        className={`inline-flex w-full items-center gap-2 rounded-full border py-2.5 pl-4 pr-3.5 text-sm font-medium transition-all duration-200 sm:w-auto ${
          active && active.id !== 'all' ? 'border-royal-300 bg-royal-50 text-royal-800' : 'border-slate-200 bg-slate-50/80 text-slate-700 hover:border-slate-300 hover:bg-white'
        }`}
      >
        <Bookmark className="h-4 w-4 text-slate-400" />
        <span className="max-w-[10rem] truncate">{label}</span>
        <ChevronDown className={`ml-auto h-4 w-4 text-slate-400 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && (
        <div role="menu" className="absolute right-0 z-40 mt-2 w-72 overflow-hidden rounded-2xl border border-slate-200 bg-white p-1.5 shadow-xl shadow-slate-900/10">
          {views.map((v) => {
            const on = v.id === activeId;
            const n = countFor(v);
            if (v.builtIn && v.id !== 'all' && n === 0 && !on) return null; // nothing in it: hide
            return (
              <div key={v.id} className={`group flex items-center rounded-xl ${on ? 'bg-royal-50' : 'hover:bg-slate-50'}`}>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => { apply(v); setOpen(false); }}
                  className="flex min-w-0 flex-1 items-center gap-2.5 px-3 py-2 text-left"
                >
                  <span className="flex h-4 w-4 shrink-0 items-center justify-center text-royal-700">{on && <Check className="h-4 w-4" />}</span>
                  <span className="min-w-0 flex-1">
                    <span className={`block truncate text-sm ${on ? 'font-semibold text-royal-800' : 'font-medium text-slate-800'}`}>{v.name}</span>
                    <span className="block truncate text-[11px] text-slate-500">{v.hint || 'Your saved view'}</span>
                  </span>
                  {v.id !== 'all' && <span className="rounded-full bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold tabular-nums text-slate-500">{n}</span>}
                </button>
                {!v.builtIn && (
                  <button type="button" onClick={() => remove(v.id)} aria-label={`Remove view ${v.name}`}
                    className="mr-1.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-slate-400 hover:bg-rose-50 hover:text-rose-600">
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            );
          })}

          <div className="mt-1 border-t border-slate-100 pt-1.5">
            {naming ? (
              <form onSubmit={(e) => { e.preventDefault(); save(); setOpen(false); }} className="flex items-center gap-1 px-1.5 py-1">
                <input autoFocus value={name} onChange={(e) => setName(e.target.value)} maxLength={40}
                  onKeyDown={(e) => { if (e.key === 'Escape') { setNaming(false); setName(''); } }}
                  placeholder="Name this view" aria-label="View name"
                  className="h-8 min-w-0 flex-1 rounded-full border border-royal-300 bg-white px-3 text-xs text-slate-900 focus:outline-none focus:ring-4 focus:ring-royal-500/10" />
                <button type="submit" aria-label="Save view" className="flex h-8 w-8 items-center justify-center rounded-full bg-royal-700 text-white"><Check className="h-3.5 w-3.5" /></button>
                <button type="button" aria-label="Cancel" onClick={() => { setNaming(false); setName(''); }} className="flex h-8 w-8 items-center justify-center rounded-full text-slate-400 hover:bg-slate-100"><X className="h-3.5 w-3.5" /></button>
              </form>
            ) : isCustomState ? (
              <button type="button" onClick={() => setNaming(true)}
                className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sm font-semibold text-royal-700 hover:bg-royal-50">
                <BookmarkPlus className="h-4 w-4" /> Save current filters as a view
              </button>
            ) : (
              <p className="px-3 py-2 text-[11px] text-slate-400">Change the filters to save them as your own view.</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
