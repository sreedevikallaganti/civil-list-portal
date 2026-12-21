'use client';

/* "<year>, by section" — one colour-filled tile per kind of person (IAS, IPS, IFS, IRS, Contacts, Employees,
   Associates): how many DIFFERENT people of that kind were met this year (main person and added participants,
   each counted once, cancelled meetings left out), and how many meetings with them fall in this month.
   Colours: lib/sectionColors. Clicking a tile opens the Meetings list filtered to that section. */

import { useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { SECTION_STYLES, peopleInMeeting, type Section } from '@/lib/sectionColors';
import { useNow } from '@/lib/useNow';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Meeting = Record<string, any>;

const ORDER: Section[] = ['IAS', 'IPS', 'IFS', 'IRS', 'Contact', 'Employee', 'Associate'];
/* a tile opens the Meetings list filtered to meetings with people of that section */
const HREF = (s: Section) => `/meetings?section=${s}`;
const PLURAL: Record<Section, string> = {
  IAS: 'IAS', IPS: 'IPS', IFS: 'IFS', IRS: 'IRS', Contact: 'Contacts', Employee: 'Employees', Associate: 'Associates',
};

export default function SectionTiles({ meetings, loading }: { meetings: Meeting[]; loading?: boolean }) {
  const router = useRouter();
  const now = useNow(); // ticks every minute, so the month rolls over by itself
  const counts = useMemo(() => {
    const d = new Date(now);
    const year = String(d.getFullYear());
    const month = `${year}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    const today = `${month}-${String(d.getDate()).padStart(2, '0')}`;
    const people = Object.fromEntries(ORDER.map((s) => [s, new Set<string>()])) as Record<Section, Set<string>>;
    const thisMonth = Object.fromEntries(ORDER.map((s) => [s, 0])) as Record<Section, number>;
    for (const m of meetings) {
      const day = String(m.meeting_date || '').slice(0, 10);
      if (!day.startsWith(year) || /cancel|reject/i.test(String(m.status_flag || m.status || ''))) continue;
      const inMonth = day.startsWith(month);
      const seenHere = new Set<Section>();
      for (const [sec, k] of peopleInMeeting(m)) {
        if (day <= today) people[sec].add(k); // met = held, not just booked
        if (inMonth && !seenHere.has(sec)) { thisMonth[sec] += 1; seenHere.add(sec); }
      }
    }
    return { people, thisMonth, year };
  }, [meetings, now]);

  const monthName = new Date(now).toLocaleDateString('en-IN', { month: 'long' });
  const year = counts.year;

  return (
    <section aria-labelledby="by-section-title" className="anim-fade-up space-y-3">
      <h2 id="by-section-title" className="font-display text-lg font-medium text-slate-900">
        {year}, by section · people met
      </h2>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 xl:grid-cols-7">
        {ORDER.map((s) => {
          const st = SECTION_STYLES[s];
          const met = counts.people[s].size;
          const month = counts.thisMonth[s];
          return (
            <button key={s} type="button" onClick={() => router.push(HREF(s))}
              title={`Different ${PLURAL[s]} met in ${year} (each counted once) and meetings with them in ${monthName} — click to see those meetings`}
              className={`flex flex-col gap-1 rounded-2xl p-4 text-left transition-[filter,transform] duration-150 hover:brightness-[0.97] active:scale-[0.98] ${st.tile}`}>
              <span className="flex items-center gap-2 text-xs font-bold">
                <span className={`h-2 w-2 rounded-full ${st.dot}`} aria-hidden="true" />{PLURAL[s]}
              </span>
              <span className="font-display text-3xl font-medium leading-none tabular-nums">{loading ? '…' : met}</span>
              <span className="text-[11px] font-medium opacity-80">
                {loading ? '\u00a0' : month ? `${month} meeting${month === 1 ? '' : 's'} in ${monthName}` : `None in ${monthName}`}
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
