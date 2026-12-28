import { describe, expect, it } from 'vitest';
import { buildFollowUps } from '../followUps';

const now = new Date(2026, 10, 25, 12, 0); // 25 Nov 2026, 12:00
const m = (o: Record<string, unknown>) => ({ status: 'Completed', meeting_time: '10:00', ...o });
const stateOf = (list: ReturnType<typeof buildFollowUps>, id: string) => list.find((i) => i.meeting.id === id)?.state;

describe('buildFollowUps', () => {
  it('sorts open follow-ups by date into overdue / today / this week / later / no date', () => {
    const list = buildFollowUps([
      m({ id: 'a', officer_id: 'p1', meeting_date: '2026-10-01', follow_up_date: '2026-11-20' }),
      m({ id: 'b', officer_id: 'p2', meeting_date: '2026-10-02', follow_up_date: '2026-11-25' }),
      m({ id: 'c', officer_id: 'p3', meeting_date: '2026-10-03', follow_up_date: '2026-11-30' }),
      m({ id: 'd', officer_id: 'p4', meeting_date: '2026-10-04', follow_up_date: '2027-01-10' }),
      m({ id: 'e', officer_id: 'p5', meeting_date: '2026-10-05', follow_up_notes: 'Call back' }),
    ], now);
    expect(list.map((i) => [i.meeting.id, i.state])).toEqual([
      ['a', 'overdue'], ['b', 'today'], ['c', 'week'], ['d', 'later'], ['e', 'nodate'],
    ]);
    expect(list[0].daysFromToday).toBe(-5);
  });

  it('a later meeting with the same person settles the follow-up: booked if ahead, done if held', () => {
    const list = buildFollowUps([
      m({ id: 'a', officer_id: 'p1', meeting_date: '2026-09-01', follow_up_date: '2026-10-01' }),
      m({ id: 'a2', officer_id: 'p1', meeting_date: '2026-10-02' }),
      m({ id: 'b', officer_id: 'p2', meeting_date: '2026-11-01', follow_up_date: '2026-12-01' }),
      m({ id: 'b2', officer_id: 'p2', meeting_date: '2026-12-01', status: 'Scheduled' }),
    ], now);
    expect(stateOf(list, 'a')).toBe('done');
    expect(list.find((i) => i.meeting.id === 'a')?.next.id).toBe('a2');
    expect(stateOf(list, 'b')).toBe('booked');
  });

  it('lists completed meetings with nothing planned, and ignores cancelled meetings', () => {
    const list = buildFollowUps([
      m({ id: 'n', officer_id: 'p1', meeting_date: '2026-11-01' }),
      m({ id: 'x', officer_id: 'p2', meeting_date: '2026-11-02', status: 'Cancelled', follow_up_date: '2026-11-10' }),
      m({ id: 's', officer_id: 'p3', meeting_date: '2026-12-01', status: 'Scheduled' }), // not held, no follow-up
    ], now);
    expect(list.map((i) => [i.meeting.id, i.state])).toEqual([['n', 'none']]);
  });

  it('a follow-up ticked Done on the board is done; a newer follow-up date opens it again', () => {
    const list = buildFollowUps([
      m({ id: 'd', officer_id: 'p1', meeting_date: '2026-10-01', follow_up_date: '2026-11-20', follow_up_done: '2026-11-24T09:00:00.000Z' }),
      m({ id: 'r', officer_id: 'p2', meeting_date: '2026-10-01', follow_up_date: '2026-11-30', follow_up_done: '2026-11-24T09:00:00.000Z' }),
      m({ id: 'o', officer_id: 'p3', meeting_date: '2026-10-01', follow_up_date: '2026-11-20', follow_up_done: '' }),
    ], now);
    expect(stateOf(list, 'd')).toBe('done');
    expect(stateOf(list, 'r')).toBe('week');
    expect(stateOf(list, 'o')).toBe('overdue');
  });
});
