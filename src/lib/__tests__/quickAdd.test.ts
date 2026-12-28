import { describe, expect, it } from 'vitest';
import { matchPerson, parseQuickAdd } from '../quickAdd';

// Tuesday 22 Dec 2026, 10:00 local time
const NOW = new Date(2026, 11, 22, 10, 0).getTime();

describe('parseQuickAdd', () => {
  it('reads the full example sentence', () => {
    const r = parseQuickAdd('Arjun Sharma tomorrow 11:30 at Delhi office about smart city review', NOW);
    expect(r).toMatchObject({
      person: 'arjun sharma', date: '2026-12-23', time: '11:30', city: 'New Delhi', place: 'Office',
      agenda: 'smart city review',
    });
  });

  it('weekday, pm time and Google Meet', () => {
    const r = parseQuickAdd('Call with A Arun Friday 4pm on Google Meet', NOW);
    expect(r).toMatchObject({ person: 'a arun', date: '2026-12-25', time: '16:00', online: true });
  });

  it('next Monday morning, high priority', () => {
    const r = parseQuickAdd('Meet Jagannath Rao next Monday morning, high priority', NOW);
    expect(r).toMatchObject({ person: 'jagannath rao', date: '2026-12-28', time: '10:00', priority: 'High' });
  });

  it('day + month, "at 3" means 3 pm, and a length', () => {
    const r = parseQuickAdd('Neeraj Mittal on 2 Jan at 3 for 45 min', NOW);
    expect(r).toMatchObject({ person: 'neeraj mittal', date: '2027-01-02', time: '15:00', duration: 45 });
  });

  it('a time with no day: today if still ahead, else tomorrow', () => {
    expect(parseQuickAdd('Arun 4pm', NOW).date).toBe('2026-12-22');
    expect(parseQuickAdd('Arun 9am', NOW).date).toBe('2026-12-23');
  });

  it('hours and dd/mm dates', () => {
    const r = parseQuickAdd('Srinivas 5/1 11:00 for 1.5 hours', NOW);
    expect(r).toMatchObject({ person: 'srinivas', date: '2027-01-05', time: '11:00', duration: 90 });
  });

  it('a name alone leaves everything else empty', () => {
    const r = parseQuickAdd('Dr. Anil Kumar Pandey', NOW);
    expect(r.person).toBe('dr. anil kumar pandey');
    expect(r.date).toBeUndefined();
    expect(r.time).toBeUndefined();
  });
});

describe('matchPerson', () => {
  const people = [
    { id: '1', name: 'Shri Arjun Sharma' },
    { id: '2', name: 'Arjun Kumar Sharma' },
    { id: '3', name: 'A Arun' },
    { id: '4', name: 'Dr. Neeraj Mittal' },
  ];
  it('ignores titles and prefers the exact name', () => {
    expect(matchPerson('arjun sharma', people)[0].id).toBe('1');
  });
  it('a met-before person wins a near tie', () => {
    expect(matchPerson('arjun', people, new Set(['2']))[0].id).toBe('2');
  });
  it('a stray "a" does not block the match', () => {
    expect(matchPerson('a neeraj mittal', people)[0].id).toBe('4');
    expect(matchPerson('a arun', people)[0].id).toBe('3');
  });
  it('matches the start of name parts', () => {
    expect(matchPerson('neer mit', people)[0].id).toBe('4');
    expect(matchPerson('nobody here', people)).toEqual([]);
  });
});
