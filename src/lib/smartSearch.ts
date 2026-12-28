/* lib/smartSearch.ts — the Meetings search box understands a few plain words besides text:

     today · tomorrow · yesterday · this week · next week · last week · this month · last month
     high / medium / low (priority) · internal / external · scheduled / completed / held /
     cancelled / rescheduled · a date like "24 dec" or "2026-12-24"

   Everything else is ordinary text: every remaining word must appear somewhere in the meeting
   (agenda, place, city, person, designation, participants). Pure — no React, no PocketBase. */

export type SmartQuery = {
  words: string[];               // plain words still to match, lower case
  from?: string;                 // YYYY-MM-DD, inclusive
  to?: string;                   // YYYY-MM-DD, inclusive
  priority?: 'high' | 'medium' | 'low';
  type?: 'internal' | 'external';
  status?: 'scheduled' | 'completed' | 'cancelled' | 'rescheduled';
  chips: string[];               // what was understood, for display ("This week", "High priority")
};

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const monday = (d: Date) => addDays(d, -((d.getDay() + 6) % 7));
const STOP = new Set(['with', 'in', 'at', 'on', 'of', 'for', 'the', 'meeting', 'meetings']);
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

export function parseSmartSearch(input: string, now = new Date()): SmartQuery {
  let q = ` ${String(input || '').toLowerCase().replace(/\s+/g, ' ').trim()} `;
  const out: SmartQuery = { words: [], chips: [] };
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const take = (re: RegExp) => { const m = q.match(re); if (m) q = q.replace(re, ' '); return m; };
  const range = (from: Date, to: Date, chip: string) => { out.from = iso(from); out.to = iso(to); out.chips.push(chip); };

  if (take(/ this week /)) range(monday(today), addDays(monday(today), 6), 'This week');
  else if (take(/ next week /)) range(addDays(monday(today), 7), addDays(monday(today), 13), 'Next week');
  else if (take(/ last week /)) range(addDays(monday(today), -7), addDays(monday(today), -1), 'Last week');
  else if (take(/ this month /)) range(new Date(today.getFullYear(), today.getMonth(), 1), new Date(today.getFullYear(), today.getMonth() + 1, 0), 'This month');
  else if (take(/ last month /)) range(new Date(today.getFullYear(), today.getMonth() - 1, 1), new Date(today.getFullYear(), today.getMonth(), 0), 'Last month');
  else if (take(/ today /)) range(today, today, 'Today');
  else if (take(/ tomorrow /)) range(addDays(today, 1), addDays(today, 1), 'Tomorrow');
  else if (take(/ yesterday /)) range(addDays(today, -1), addDays(today, -1), 'Yesterday');
  else {
    const isoDate = take(/ (\d{4}-\d{2}-\d{2}) /);
    const dm = isoDate ? null : take(new RegExp(` (\\d{1,2}) (${MONTHS.join('|')})[a-z]* `));
    if (isoDate) range(new Date(`${isoDate[1]}T00:00:00`), new Date(`${isoDate[1]}T00:00:00`), isoDate[1]);
    else if (dm) {
      const d = new Date(today.getFullYear(), MONTHS.indexOf(dm[2]), Number(dm[1]));
      if (d.getDate() === Number(dm[1])) range(d, d, d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }));
    }
  }

  const pr = take(/ (high|medium|low)( priority)? /);
  if (pr) { out.priority = pr[1] as SmartQuery['priority']; out.chips.push(`${pr[1][0].toUpperCase()}${pr[1].slice(1)} priority`); }
  const ty = take(/ (internal|external) /);
  if (ty) { out.type = ty[1] as SmartQuery['type']; out.chips.push(ty[1] === 'internal' ? 'Internal' : 'External'); }
  const st = take(/ (scheduled|completed|held|done|cancelled|canceled|rescheduled|moved) /);
  if (st) {
    const s = st[1];
    out.status = s === 'held' || s === 'done' ? 'completed' : s === 'canceled' ? 'cancelled' : s === 'moved' ? 'rescheduled' : s as SmartQuery['status'];
    out.chips.push(out.status![0].toUpperCase() + out.status!.slice(1));
  }

  out.words = q.split(' ').map((w) => w.trim()).filter((w) => w && !STOP.has(w));
  return out;
}

/** Does a meeting match? `haystack` is all its searchable text (any case). */
export function matchesSmart(m: Record<string, unknown>, q: SmartQuery, haystack: string): boolean {
  const day = String(m?.meeting_date || m?.created_date || '').slice(0, 10);
  if (q.from && (!day || day < q.from)) return false;
  if (q.to && (!day || day > q.to)) return false;
  if (q.priority && String(m?.priority || '').toLowerCase() !== q.priority) return false;
  if (q.type && String(m?.meeting_type || '').toLowerCase() !== q.type) return false;
  if (q.status && String(m?.status || 'scheduled').toLowerCase() !== q.status) return false;
  const hay = haystack.toLowerCase();
  return q.words.every((w) => hay.includes(w));
}
