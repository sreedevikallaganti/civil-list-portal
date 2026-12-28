import { describe, expect, it } from 'vitest';
import { mentionedNames, nameQuery, nameSpan, stripMentions, suggestPeople } from '../quickAdd';

const PEOPLE = [
  { id: '1', name: 'Arjun Sharma', designation: 'District Collector', state: 'Telangana', department: 'Revenue' },
  { id: '2', name: 'Arun Kumar', designation: 'Commissioner', department: 'Municipal Administration' },
  { id: '3', name: 'Dr. Anil Kumar Pandey', designation: 'Principal Secretary', department: 'Health' },
  { id: '4', name: 'Kavitha Rao', designation: 'Collector', state: 'Warangal' },
];

describe('nameQuery', () => {
  it('reads the words after an @ up to the cursor', () => {
    const t = 'Meet @arj';
    expect(nameQuery(t, t.length)).toEqual({ query: 'arj', start: 5, end: 9, mention: true });
  });

  it('allows a space inside a mention, but stops at numbers', () => {
    expect(nameQuery('@arjun sh', 9)?.query).toBe('arjun sh');
    expect(nameQuery('@arjun 11:30', 12)).toBeNull();
  });

  it('opens with just "@" so the list can show straight away', () => {
    expect(nameQuery('call @', 6)).toEqual({ query: '', start: 5, end: 6, mention: true });
  });

  it('closes once the mention is a picked name', () => {
    const t = '@Arjun Sharma tomorrow';
    expect(nameQuery(t, t.length, ['Arjun Sharma'])).toBeNull();
  });

  it('ignores an @ inside an email address', () => {
    expect(nameQuery('mail a@b', 8)).not.toMatchObject({ mention: true });
  });

  it('without @, follows the name being typed at the cursor', () => {
    expect(nameQuery('Meet arj', 8)).toEqual({ query: 'arj', start: 5, end: 8, mention: false });
    expect(nameQuery('Arjun sh', 8)?.query).toBe('arjun sh');
  });

  it('without @, stays quiet once the cursor has moved past the name', () => {
    const t = 'Arjun tomorrow 11:30 about smart city';
    expect(nameQuery(t, t.length)).toBeNull();
    expect(nameQuery('Arjun ', 6)).toBeNull();
  });
});

describe('nameSpan', () => {
  it('finds the typed words in the line, whatever the case', () => {
    expect(nameSpan('meet ARJUN Sh', ['arjun', 'sh'])).toEqual({ start: 5, end: 13 });
    expect(nameSpan('meet someone', ['arjun'])).toBeNull();
  });
});

describe('suggestPeople', () => {
  it('matches the start of any part of the name', () => {
    expect(suggestPeople('kum', PEOPLE).map((p) => p.id)).toEqual(['2', '3']);
    expect(suggestPeople('pandey', PEOPLE).map((p) => p.id)).toEqual(['3']);
  });

  it('finds people by post, department or place when the name is forgotten', () => {
    expect(suggestPeople('collector warangal', PEOPLE).map((p) => p.id)).toEqual(['4']);
    expect(suggestPeople('health', PEOPLE).map((p) => p.id)).toEqual(['3']);
  });

  it('puts name matches before post matches, and people met before first on a tie', () => {
    const list = [...PEOPLE, { id: '5', name: 'Collin Dsouza', designation: 'Advisor' }];
    expect(suggestPeople('col', list)[0].id).toBe('5');
    expect(suggestPeople('ar', PEOPLE, new Set(['2']))[0].id).toBe('2');
  });

  it('drops duplicates and keeps to the limit', () => {
    expect(suggestPeople('a', [...PEOPLE, PEOPLE[0]], new Set(), 2)).toHaveLength(2);
    expect(suggestPeople('arjun', [...PEOPLE, PEOPLE[0]])).toHaveLength(1);
  });

  it('ignores titles such as Dr', () => {
    expect(suggestPeople('dr anil', PEOPLE).map((p) => p.id)).toEqual(['3']);
  });
});

describe('mentions', () => {
  const names = ['Arjun Sharma', 'Kavitha Rao'];
  it('lists the mentioned names in the order they appear', () => {
    expect(mentionedNames('@Kavitha Rao and @arjun sharma tomorrow', names)).toEqual(['Kavitha Rao', 'Arjun Sharma']);
    expect(mentionedNames('Kavitha tomorrow', names)).toEqual([]);
  });

  it('removes them so the rest of the line can be read', () => {
    expect(stripMentions('@Arjun Sharma tomorrow 11:30 about roads', names)).toBe('tomorrow 11:30 about roads');
  });
});
