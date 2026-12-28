/* lib/followUps.ts — the Follow-ups page: every meeting's follow-up and where it stands.

   A follow-up lives on the meeting it came from (follow_up_date / follow_up_notes).
   It counts as handled once a LATER meeting with the same person exists — "booked" while that
   meeting is still ahead, "done" once it has happened — or when someone ticks it Done on the
   board (follow_up_done). A follow-up date set after that tick opens it again.
   Pure functions — no network. */

import { meetingStart, personKey } from './revisit';

export type FollowUpState = 'overdue' | 'today' | 'week' | 'later' | 'nodate' | 'booked' | 'done' | 'none';

export interface FollowUpItem {
  meeting: any;
  heldAt: Date | null;       // when the meeting it came from took place
  date: string;              // planned follow-up date, YYYY-MM-DD ('' = none set)
  notes: string;
  state: FollowUpState;
  next: any | null;          // the later meeting with the same person (booked / done)
  daysFromToday: number | null; // follow-up date vs today (negative = overdue)
}

/** Open = still needs someone to act on it. */
export const OPEN_STATES: FollowUpState[] = ['overdue', 'today', 'week', 'later', 'nodate'];

const statusOf = (m: any) => String(m?.status_flag || m?.status || 'scheduled').toLowerCase();
export const isCancelled = (m: any) => /cancel|reject/.test(statusOf(m));
export const isCompleted = (m: any) => /complete|done/.test(statusOf(m));
export const followUpNotes = (m: any) => String(m?.follow_up_notes || m?.followup_notes || m?.follow_up_note || '').trim();
export const followUpDate = (m: any) => {
  const d = String(m?.follow_up_date || m?.followup_date || '').slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(d) ? d : '';
};

/** When the follow-up was ticked Done ('' = not ticked, or re-opened by a later follow-up date). */
export const followUpDoneAt = (m: any) => {
  const at = String(m?.follow_up_done || '').trim();
  if (!at) return '';
  const date = followUpDate(m);
  return date && date > at.slice(0, 10) ? '' : at;
};

const isoOf = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const dayNum = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number);
  return Date.UTC(y, m - 1, d) / 86_400_000;
};

export function buildFollowUps(meetings: any[], now = new Date()): FollowUpItem[] {
  const live = meetings.filter((m) => m && !m.deleted && !isCancelled(m));
  const today = isoOf(now);

  /* every meeting per person, in time order — to find "the next meeting after this one" */
  const byPerson = new Map<string, any[]>();
  for (const m of live) {
    const k = personKey(m);
    if (k) (byPerson.get(k) || byPerson.set(k, []).get(k)!).push(m);
  }
  const t = (m: any) => meetingStart(m)?.getTime() ?? 0;
  for (const list of byPerson.values()) list.sort((a, b) => t(a) - t(b));

  const items: FollowUpItem[] = [];
  for (const m of live) {
    const date = followUpDate(m);
    const notes = followUpNotes(m);
    const hasFollowUp = !!(date || notes);
    // meetings without a follow-up only matter once they've been held (the "none planned" list)
    if (!hasFollowUp && !isCompleted(m)) continue;

    const at = t(m);
    const next = (byPerson.get(personKey(m)) || []).find((x) => x.id !== m.id && t(x) > at) || null;
    const days = date ? dayNum(date) - dayNum(today) : null;

    let state: FollowUpState;
    if (next) state = t(next) > now.getTime() ? 'booked' : 'done';
    else if (hasFollowUp && followUpDoneAt(m)) state = 'done';
    else if (!hasFollowUp) state = 'none';
    else if (days === null) state = 'nodate';
    else if (days < 0) state = 'overdue';
    else if (days === 0) state = 'today';
    else if (days <= 7) state = 'week';
    else state = 'later';

    // a held meeting with nothing planned, but already met again → nothing to show
    if (state !== 'none' && !hasFollowUp) continue;

    items.push({ meeting: m, heldAt: meetingStart(m), date, notes, state, next, daysFromToday: days });
  }

  /* open ones by follow-up date (no date last), the rest newest meeting first */
  const rank = (i: FollowUpItem) => (OPEN_STATES.includes(i.state) ? 0 : 1);
  return items.sort((a, b) => {
    if (rank(a) !== rank(b)) return rank(a) - rank(b);
    if (rank(a) === 0) {
      if (!a.date !== !b.date) return a.date ? -1 : 1;
      if (a.date !== b.date) return a.date < b.date ? -1 : 1;
    }
    return (b.heldAt?.getTime() ?? 0) - (a.heldAt?.getTime() ?? 0);
  });
}
