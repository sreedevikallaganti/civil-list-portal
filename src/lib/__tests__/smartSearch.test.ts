import { describe, expect, it } from 'vitest';
import { matchesSmart, parseSmartSearch } from '@/lib/smartSearch';

const NOW = new Date(2026, 11, 23, 10, 0); // Wed 23 Dec 2026

describe('parseSmartSearch', () => {
  it('plain text stays as words', () => {
    const q = parseSmartSearch('Budget  Review', NOW);
    expect(q.words).toEqual(['budget', 'review']);
    expect(q.chips).toEqual([]);
  });

  it('understands dates, priority, type and status words', () => {
    const q = parseSmartSearch('high internal this week rajasthan', NOW);
    expect(q.from).toBe('2026-12-21');
    expect(q.to).toBe('2026-12-27');
    expect(q.priority).toBe('high');
    expect(q.type).toBe('internal');
    expect(q.words).toEqual(['rajasthan']);
    expect(q.chips).toEqual(['This week', 'High priority', 'Internal']);
  });

  it('last week, tomorrow, held and a typed date', () => {
    expect(parseSmartSearch('last week', NOW)).toMatchObject({ from: '2026-12-14', to: '2026-12-20' });
    expect(parseSmartSearch('tomorrow', NOW)).toMatchObject({ from: '2026-12-24', to: '2026-12-24' });
    expect(parseSmartSearch('held', NOW).status).toBe('completed');
    expect(parseSmartSearch('meetings on 5 jan', NOW)).toMatchObject({ from: '2026-01-05', words: [] });
    expect(parseSmartSearch('2026-12-30', NOW)).toMatchObject({ from: '2026-12-30', to: '2026-12-30' });
  });

  it('keywords only count as whole words', () => {
    const q = parseSmartSearch('highway lowell', NOW);
    expect(q.priority).toBeUndefined();
    expect(q.words).toEqual(['highway', 'lowell']);
  });
});

describe('matchesSmart', () => {
  const m = { meeting_date: '2026-12-24', priority: 'High', meeting_type: 'External', status: 'Scheduled' };
  it('applies every part', () => {
    expect(matchesSmart(m, parseSmartSearch('tomorrow high arjun', NOW), 'Budget review Arjun Rathore')).toBe(true);
    expect(matchesSmart(m, parseSmartSearch('today', NOW), 'x')).toBe(false);
    expect(matchesSmart(m, parseSmartSearch('internal', NOW), 'x')).toBe(false);
    expect(matchesSmart(m, parseSmartSearch('scheduled meera', NOW), 'Budget review Arjun')).toBe(false);
  });
});
