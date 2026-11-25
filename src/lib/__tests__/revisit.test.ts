import { describe, expect, it } from 'vitest';
import { findPeopleToRevisit, personHistory } from '../revisit';

const now = new Date(2026, 10, 25, 12, 0); // 25 Nov 2026, 12:00

const m = (o: Record<string, unknown>) => ({ status: 'Completed', meeting_time: '10:00', ...o });

describe('personHistory', () => {
  const meetings = [
    m({ id: 'a', officer_id: 'o1', officer_name: 'Asha Rao', meeting_date: '2026-03-01', agenda: 'Intro', city: 'Delhi' }),
    m({ id: 'b', officer_id: 'o1', officer_name: 'Asha Rao', meeting_date: '2026-10-10', agenda: 'Review', follow_up_date: '2026-11-01', follow_up_notes: 'Send report' }),
    m({ id: 'c', officer_id: 'o1', officer_name: 'Asha Rao', meeting_date: '2026-12-05', status: 'Scheduled' }),
    m({ id: 'd', officer_id: 'o1', officer_name: 'Asha Rao', meeting_date: '2026-09-01', status: 'Cancelled' }),
    m({ id: 'e', officer_id: 'o2', officer_name: 'Asha Rao', meeting_date: '2026-08-01' }), // same name, different person
  ];

  it('splits past and upcoming, newest past first, and skips cancelled and other people', () => {
    const h = personHistory(meetings, { officer_id: 'o1', officer_name: 'Asha Rao' }, { now });
    expect(h.past.map((x) => x.id)).toEqual(['b', 'a']);
    expect(h.upcoming.map((x) => x.id)).toEqual(['c']);
    expect(h.total).toBe(2);
    expect(h.lastMetAt?.getDate()).toBe(10);
  });

  it('reports the latest follow-up, overdue when its date has passed', () => {
    const h = personHistory(meetings, { officer_id: 'o1' }, { now });
    expect(h.openFollowUp).toEqual({ date: '2026-11-01', notes: 'Send report', overdue: true });
  });

  it('leaves out the meeting being edited', () => {
    const h = personHistory(meetings, { officer_id: 'o1' }, { now, excludeId: 'b' });
    expect(h.past.map((x) => x.id)).toEqual(['a']);
  });

  it('matches by name when there is no officer id', () => {
    const list = [m({ id: 'x', officer_name: 'Ravi  Kumar', meeting_date: '2026-05-01' })];
    expect(personHistory(list, { officer_name: 'ravi kumar' }, { now }).total).toBe(1);
  });
});

describe('findPeopleToRevisit includeHome', () => {
  const list = [m({ id: 'h', officer_id: 'o9', officer_name: 'Neha', meeting_date: '2026-06-01', city: 'Hyderabad' })];
  it('skips the home city by default and includes it when asked', () => {
    expect(findPeopleToRevisit(list, { city: 'hyderabad', date: '2026-12-01', now })).toEqual([]);
    expect(findPeopleToRevisit(list, { city: 'hyderabad', date: '2026-12-01', now, includeHome: true }).map((p) => p.name)).toEqual(['Neha']);
  });
});
