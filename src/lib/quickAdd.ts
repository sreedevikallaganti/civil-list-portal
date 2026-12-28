/* Quick add — turns one typed line into meeting fields, e.g.
     "Arjun Sharma tomorrow 11:30 at Delhi office about smart city review"
     → { person: "arjun sharma", date: tomorrow, time: "11:30", city: "New Delhi", place: "Office",
         agenda: "smart city review" }
   Runs in the browser, no AI call: dates, times, lengths, place, city, priority and "online" are
   read with simple rules; what is left over is the person's name, matched against the directory
   by matchPerson(). Used by the New meeting form (components/CreateMeetingPanel). */

import { CITIES } from '@/lib/cities';

export interface QuickAddResult {
  /** the words left for the person's name (lower case), '' if none */
  person: string;
  date?: string;      // YYYY-MM-DD
  time?: string;      // HH:MM, 24-hour
  duration?: number;  // minutes
  place?: 'Office' | 'Outside';
  city?: string;      // label from lib/cities, or the typed word in Title Case
  priority?: 'Low' | 'Medium' | 'High';
  online?: boolean;   // Google Meet
  internal?: boolean; // "internal" / "team meeting"
  agenda?: string;
}

const pad = (n: number) => String(n).padStart(2, '0');
const iso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const addDays = (d: Date, n: number) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };

const WEEKDAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
const WD_RE = '(sun|mon|tue|tues|wed|thu|thur|thurs|fri|sat)(?:day|nesday|rsday|urday|sday)?';
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const MON_RE = '(jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*';

/** words that are never part of a name */
const FILLER = new Set([
  // "a" is kept: it can be an initial ("A Arun"); matchPerson drops single letters if nothing matches
  'meet', 'meeting', 'with', 'call', 'schedule', 'book', 'set', 'up', 'setup', 'an', 'the', 'at', 'on', 'in',
  'and', 'to', 'my', 'our', 'for', 'by', 'of', 'please', 'arrange', 'fix', 'visit', 'see', 'catch', 'next', 'this',
  'coming', 'priority', 'mins', 'min', 'minutes', 'hr', 'hrs', 'hour', 'hours', 'am', 'pm', 'appointment',
]);

const cap = (s: string) => s.replace(/\b\w/g, (c) => c.toUpperCase());

export function parseQuickAdd(input: string, nowMs: number = Date.now()): QuickAddResult {
  const now = new Date(nowMs);
  now.setSeconds(0, 0);
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  let s = ` ${input.replace(/\s+/g, ' ').trim()} `;
  const out: QuickAddResult = { person: '' };
  const take = (re: RegExp, fn: (m: RegExpMatchArray) => void) => {
    const m = s.match(re);
    if (!m) return false;
    fn(m);
    s = s.replace(m[0], ' ');
    return true;
  };
  /** try each rule in turn, stop at the first that matches */
  const firstOf = (...tries: (() => boolean)[]) => tries.some((t) => t());

  /* agenda — everything after "about / regarding / to discuss / re:" */
  take(/\s(?:about|regarding|re:|re|to discuss|agenda:?|topic:?)\s+(.+)$/i, (m) => { out.agenda = m[1].trim().replace(/[.\s]+$/, ''); });

  /* length — "for 45 min", "1 hr", "1.5 hours", "half an hour" */
  firstOf(
    () => take(/\s(?:for\s+)?half an hour\b/i, () => { out.duration = 30; }),
    () => take(/\s(?:for\s+)?(\d+(?:\.\d+)?)\s*(hours?|hrs?|h)\b/i, (m) => { out.duration = Math.round(parseFloat(m[1]) * 60); }),
    () => take(/\s(?:for\s+)?(\d{1,3})\s*(minutes?|mins?|m)\b/i, (m) => { out.duration = Number(m[1]); }),
  );

  /* priority */
  firstOf(
    () => take(/\s(?:high(?:\s+priority)?|urgent|important|top priority)\b/i, () => { out.priority = 'High'; }),
    () => take(/\slow(?:\s+priority)\b/i, () => { out.priority = 'Low'; }),
    () => take(/\smedium(?:\s+priority)?\b/i, () => { out.priority = 'Medium'; }),
  );

  /* online */
  take(/\s(?:on\s+|via\s+|over\s+)?(?:google\s+meet|gmeet|meet link|video call|online|virtual(?:ly)?)\b/i, () => { out.online = true; });

  /* internal */
  take(/\s(?:internal|team meeting|staff meeting)\b/i, () => { out.internal = true; });

  /* place */
  firstOf(
    () => take(/\s(?:at|in)?\s*(?:the\s+|my\s+|our\s+)?office\b/i, () => { out.place = 'Office'; }),
    () => take(/\s(?:outside|out of office|external venue)\b/i, () => { out.place = 'Outside'; }),
  );

  /* city — any known city name or alias (longest first so "new delhi" wins over "delhi") */
  const aliases = CITIES.flatMap((c) => [c.label, ...c.aliases].map((a) => ({ a: a.toLowerCase(), label: c.label })))
    .sort((x, y) => y.a.length - x.a.length);
  for (const { a, label } of aliases) {
    const re = new RegExp(`\\s(?:at|in|to)?\\s*${a.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i');
    if (take(re, () => { out.city = label; })) break;
  }

  /* date */
  firstOf(
    () => take(/\sday after tomorrow\b/i, () => { out.date = iso(addDays(today, 2)); }),
    () => take(/\s(?:tomorrow|tmrw|tmr)\b/i, () => { out.date = iso(addDays(today, 1)); }),
    () => take(/\s(?:today|tonight)\b/i, () => { out.date = iso(today); }),
    () => take(new RegExp(`\\s(next\\s+|this\\s+|coming\\s+)?${WD_RE}\\b`, 'i'), (m) => {
      const want = WEEKDAYS.findIndex((w) => w.startsWith(m[2].toLowerCase().slice(0, 3)));
      let diff = (want - today.getDay() + 7) % 7;
      if (/next/i.test(m[1] || '') && diff === 0) diff = 7;
      out.date = iso(addDays(today, diff));
    }),
    () => take(new RegExp(`\\s(\\d{1,2})(?:st|nd|rd|th)?\\s+${MON_RE}(?:\\s+(\\d{4}))?\\b`, 'i'), (m) => {
      out.date = futureDate(today, Number(m[1]), MONTHS.indexOf(m[2].toLowerCase().slice(0, 3)), m[3]);
    }),
    () => take(new RegExp(`\\s${MON_RE}\\s+(\\d{1,2})(?:st|nd|rd|th)?(?:,?\\s+(\\d{4}))?\\b`, 'i'), (m) => {
      out.date = futureDate(today, Number(m[2]), MONTHS.indexOf(m[1].toLowerCase().slice(0, 3)), m[3]);
    }),
    () => take(/\s(\d{1,2})[/-](\d{1,2})(?:[/-](\d{2,4}))?\b/, (m) => {
      const y = m[3] ? (m[3].length === 2 ? `20${m[3]}` : m[3]) : undefined;
      out.date = futureDate(today, Number(m[1]), Number(m[2]) - 1, y); // day/month, as written in India
    }),
  );

  /* time — "11:30", "4pm", "4.30 pm", "at 3", "morning" */
  firstOf(
    () => take(/\s(?:at\s+)?(\d{1,2})[:.](\d{2})\s*(am|pm)?\b/i, (m) => { out.time = to24(Number(m[1]), Number(m[2]), m[3]); }),
    () => take(/\s(?:at\s+)?(\d{1,2})\s*(am|pm)\b/i, (m) => { out.time = to24(Number(m[1]), 0, m[2]); }),
    () => take(/\sat\s+(\d{1,2})\b(?!\s*(?:min|hr|hour))/i, (m) => { out.time = to24(Number(m[1]), 0); }),
    () => take(/\s(?:in the\s+)?morning\b/i, () => { out.time = '10:00'; }),
    () => take(/\s(?:at\s+)?noon\b/i, () => { out.time = '12:00'; }),
    () => take(/\s(?:in the\s+)?afternoon\b/i, () => { out.time = '15:00'; }),
    () => take(/\s(?:in the\s+)?evening\b/i, () => { out.time = '17:00'; }),
  );

  /* a time with no day → today, or tomorrow if that time has already passed */
  if (out.time && !out.date) {
    const [h, mi] = out.time.split(':').map(Number);
    out.date = iso(h * 60 + mi > now.getHours() * 60 + now.getMinutes() ? today : addDays(today, 1));
  }

  /* what is left is the person */
  out.person = s.toLowerCase().replace(/[^a-z.\s'-]/g, ' ').split(/\s+/)
    .filter((w) => w && !FILLER.has(w)).join(' ').trim();
  if (out.city && !CITIES.some((c) => c.label === out.city)) out.city = cap(out.city);
  return out;
}

/** "4" with no am/pm → 4 pm in office hours (1–7 are afternoon, 8–12 morning) */
function to24(h: number, m: number, ap?: string): string | undefined {
  if (h > 23 || m > 59) return undefined;
  const a = ap?.toLowerCase();
  if (a === 'pm' && h < 12) h += 12;
  else if (a === 'am' && h === 12) h = 0;
  else if (!a && h >= 1 && h <= 7) h += 12;
  return `${pad(h)}:${pad(m)}`;
}

/** a day + month (and maybe year) → the next such date from today */
function futureDate(today: Date, day: number, month: number, year?: string): string | undefined {
  if (month < 0 || month > 11 || day < 1 || day > 31) return undefined;
  let d = new Date(year ? Number(year) : today.getFullYear(), month, day);
  if (d.getMonth() !== month) return undefined; // 31 Feb
  if (!year && d < today) d = new Date(today.getFullYear() + 1, month, day);
  return iso(d);
}

/* ── matching the name against the directory ── */

const TITLES = /^(shri|sri|smt|kumari|km|dr|mr|mrs|ms|miss|prof|sir|ias|ips|ifs|irs)\.?$/;
const nameWords = (name: string) =>
  name.toLowerCase().replace(/[^a-z\s]/g, ' ').split(/\s+/).filter((w) => w && !TITLES.test(w));

/** People whose name contains every typed word (a word may be the start of a name part).
    Best first: exact full name, then fewest extra words; met-before people go first on a tie. */
export function matchPerson<T extends { id?: string; name?: string }>(
  typed: string, people: T[], metBefore: Set<string> = new Set(),
): T[] {
  const all = nameWords(typed);
  const hit = rank(all, people, metBefore);
  if (hit.length || !all.some((w) => w.length === 1)) return hit;
  // "schedule a meeting with Arun" → "a arun": try again without the stray single letters
  return rank(all.filter((w) => w.length > 1), people, metBefore);
}

function rank<T extends { id?: string; name?: string }>(words: string[], people: T[], metBefore: Set<string>): T[] {
  if (!words.length) return [];
  const scored: { p: T; score: number }[] = [];
  for (const p of people) {
    const parts = nameWords(p.name || '');
    if (!parts.length) continue;
    if (!words.every((w) => parts.some((part) => part.startsWith(w)))) continue;
    const exact = words.length === parts.length && words.every((w) => parts.includes(w));
    const score = (exact ? 100 : 0) - (parts.length - words.length) + (metBefore.has(p.id || '') ? 10 : 0);
    scored.push({ p, score });
  }
  return scored.sort((a, b) => b.score - a.score).map((x) => x.p);
}

/* ── suggestions while typing: "@" mentions and the name dropdown ── */

/** What the person is typing right now that the name dropdown should search for:
    the words after an "@" just before the cursor (mention), or — when the line has no "@" —
    the name words of the line so far. `start`/`end` is the stretch of text a pick replaces.
    null when there is nothing to search for (fewer than 2 letters, or the "@" is already a picked name). */
export function nameQuery(text: string, caret: number, picked: string[] = []): { query: string; start: number; end: number; mention: boolean } | null {
  const before = text.slice(0, caret);
  const at = before.lastIndexOf('@');
  if (at >= 0 && (at === 0 || /\s/.test(before[at - 1]))) {
    const tail = before.slice(at + 1);
    const lower = tail.toLowerCase();
    if (picked.some((n) => lower === n.toLowerCase() || lower.startsWith(`${n.toLowerCase()} `))) return null;
    if (/\d/.test(tail) || tail.split(/\s+/).filter(Boolean).length > 4 || /^\s/.test(tail)) return null;
    return { query: tail.trim(), start: at, end: caret, mention: true };
  }
  if (text.includes('@')) return null; // names are being mentioned with "@" — don't guess from the rest
  // only while the cursor is at the end of the name being typed (not later, while typing the agenda)
  const words = parseQuickAdd(before).person.replace(/[.'-]/g, ' ').split(/\s+/).filter(Boolean).slice(-3);
  const query = words.join(' ');
  if (query.replace(/\s/g, '').length < 2) return null;
  const span = nameSpan(before, words);
  return span && span.end === before.length ? { query, ...span, mention: false } : null;
}

/** Where the typed name words sit in the line (case-insensitive), so a pick can replace them. */
export function nameSpan(text: string, words: string[]): { start: number; end: number } | null {
  if (!words.length) return null;
  const esc = (w: string) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp(`(?<![a-z])${words.map(esc).join("[^a-z]+")}[a-z]*`, 'i');
  const m = re.exec(text);
  return m ? { start: m.index, end: m.index + m[0].length } : null;
}

export interface Suggestable { id?: string; name?: string; designation?: string; department?: string; cadre?: string; state?: string; current_position?: string }

/** People for the dropdown. Every typed word must match: the start of a part of the name, or
    anywhere in the post, department, cadre or state — so "collector warangal" finds someone
    whose name you don't remember. Name matches first, then met-before people. */
export function suggestPeople<T extends Suggestable>(query: string, people: T[], metBefore: Set<string> = new Set(), limit = 8): T[] {
  const words = query.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter((w) => w && !TITLES.test(w));
  if (!words.length) return [];
  const scored: { p: T; score: number }[] = [];
  const seen = new Set<string>();
  for (const p of people) {
    const key = p.id || p.name || '';
    if (!key || seen.has(key)) continue;
    const parts = nameWords(p.name || '');
    const other = [p.designation, p.current_position, p.department, p.cadre, p.state].filter(Boolean).join(' ').toLowerCase();
    let byName = 0;
    let ok = true;
    for (const w of words) {
      if (parts.some((part) => part.startsWith(w))) byName++;
      else if (!other.includes(w)) { ok = false; break; }
    }
    if (!ok) continue;
    seen.add(key);
    const starts = parts[0]?.startsWith(words[0]) ? 5 : 0;
    scored.push({ p, score: byName * 20 + starts + (metBefore.has(p.id || '') ? 10 : 0) - parts.length * 0.1 });
  }
  return scored.sort((a, b) => b.score - a.score).slice(0, limit).map((x) => x.p);
}

/** The picked names "@"-mentioned in the line, in the order they appear. */
export function mentionedNames(text: string, names: string[]): string[] {
  const lower = text.toLowerCase();
  return names
    .map((n) => ({ n, i: lower.indexOf(`@${n.toLowerCase()}`) }))
    .filter((x) => x.i >= 0)
    .sort((a, b) => a.i - b.i)
    .map((x) => x.n);
}

/** The line without its "@Name" mentions, for reading the date, time and the rest. */
export function stripMentions(text: string, names: string[]): string {
  let s = text;
  for (const n of [...names].sort((a, b) => b.length - a.length)) {
    s = s.replace(new RegExp(`@${n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`, 'gi'), ' ');
  }
  return s.replace(/\s+/g, ' ').trim();
}
