// lib/meetingDefaults.ts — the values a new meeting starts with, so it can be saved with just an
// agenda and a participant (CreateMeetingPanel). The first free time slot is filled in by the form
// itself, once that day's meetings are loaded (lib/busySlots → suggest()).

import { WORK_END } from './busySlots';

export const DEFAULT_DURATION_MIN = 30;
export const DEFAULT_PRIORITY = 'Medium';
const TYPE_KEY = 'civillist:last-meeting-type';
const TYPES = ['Internal', 'External'];

const pad = (n: number) => String(n).padStart(2, '0');
const isoOf = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

/** Internal / External — whichever was used last in this browser (External the first time). */
export function lastMeetingType(): string {
  try {
    const v = typeof window !== 'undefined' ? localStorage.getItem(TYPE_KEY) : null;
    return v && TYPES.includes(v) ? v : 'External';
  } catch {
    return 'External';
  }
}

export function rememberMeetingType(type: string) {
  if (!TYPES.includes(type)) return;
  try { localStorage.setItem(TYPE_KEY, type); } catch { /* storage blocked — just not remembered */ }
}

/** The day a new meeting defaults to: the one asked for, else today — or tomorrow once the
    working day is (almost) over, when no meeting fits any more. */
export function defaultMeetingDate(asked = '', now = new Date()): string {
  if (/^\d{4}-\d{2}-\d{2}$/.test(asked)) return asked;
  const minutes = now.getHours() * 60 + now.getMinutes();
  if (minutes + DEFAULT_DURATION_MIN > WORK_END) {
    const t = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
    return isoOf(t);
  }
  return isoOf(now);
}

export function newMeetingDefaults(askedDate = '', now = new Date()) {
  return {
    meeting_date: defaultMeetingDate(askedDate, now),
    duration: String(DEFAULT_DURATION_MIN),
    priority: DEFAULT_PRIORITY,
    meeting_type: lastMeetingType(),
  };
}

/** Where to look for the first free slot: from the next quarter hour today, from 10:00 on other days. */
export function suggestFrom(date: string, now = new Date()): string {
  if (date !== isoOf(now)) return '10:00';
  const m = Math.ceil((now.getHours() * 60 + now.getMinutes() + 1) / 15) * 15;
  return m >= 24 * 60 ? '23:45' : `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;
}

/** "10:30", or "00:15 (+1 day)" when the meeting runs past midnight; '' when it can't be worked out. */
export function endTimeLabel(time: string, duration: number | string): string {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(time || ''));
  const d = Number(duration);
  if (!m || !(d > 0)) return '';
  const end = Number(m[1]) * 60 + Number(m[2]) + d;
  const label = `${pad(Math.floor(end / 60) % 24)}:${pad(end % 60)}`;
  const days = Math.floor(end / (24 * 60));
  return days ? `${label} (+${days} day${days > 1 ? 's' : ''})` : label;
}

/** One line for the form's footer: "Thu, 26 Dec · 10:00–10:30" (only the parts that are set). */
export function meetingSummary(date: string, time: string, duration: number | string): string {
  const parts: string[] = [];
  if (/^\d{4}-\d{2}-\d{2}$/.test(date || '')) {
    parts.push(new Date(`${date}T00:00:00`).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' }));
  }
  if (/^\d{1,2}:\d{2}$/.test(time || '')) {
    const end = endTimeLabel(time, duration);
    parts.push(end ? `${time}–${end}` : time);
  }
  return parts.join(' · ');
}
