// lib/apiClient.ts — browser-side calls to our own /api routes, signed with the PocketBase session.
import pb from '@/lib/pocketbase';
import { orgIdOf } from '@/lib/tenancy';
import { videoPlatform } from '@/lib/videoCall';
// (lib/activity imports orgHeader from here too — fine: both only call each other at run time)
import { logActivity, meetingLabel } from '@/lib/activity';

/** the org being worked in — the server uses it for platform-owner (superuser) requests */
export const orgHeader = (): Record<string, string> => {
  const id = orgIdOf(pb.authStore.record as any);
  return id ? { 'X-Org': id } : {};
};

/** fetch JSON with the login token and a hard timeout; throws Error (+ response fields) on failure */
export async function apiJSON<T = any>(url: string, body: any, { method = 'POST', timeoutMs = 20_000 } = {}): Promise<T> {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      method,
      headers: { 'Content-Type': 'application/json', Authorization: pb.authStore.token || '', ...orgHeader() },
      body: JSON.stringify(body ?? {}),
      signal: ctrl.signal,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      if (!data.error) console.warn(`[api] ${method} ${url} failed with ${res.status}`, data);
      throw Object.assign(new Error(data.error || 'Something went wrong — please try again.'), data);
    }
    return data as T;
  } finally {
    clearTimeout(t);
  }
}

/** Sends the admin to Google's consent screen; the new token is stored server-side. */
export async function reconnectGoogle() {
  const { url } = await apiJSON<{ url: string }>('/api/google/connect', {});
  const w = window.open(url, '_blank');
  if (!w) window.location.assign(url); // pop-up blocked → same tab (the callback page links back)
}

/** Removes a meeting's Google Calendar event (on cancel / delete) and clears the saved link.
    The server looks the event up from the meeting record itself, so call this BEFORE the
    meeting is deleted. */
export async function removeGoogleEvent(meeting: any, { notify = true, clearRecord = true } = {}) {
  const eventId = meeting?.gcal_event_id;
  if (!eventId) return;
  try {
    await apiJSON('/api/google', { meetingId: meeting.id, gcalEventId: eventId, notify, sender: meeting?.sender }, { method: 'DELETE' });
    if (clearRecord) {
      await pb.collection('meetings').update(meeting.id, { gcal_event_id: '', gcal_link: '' }).catch(() => {});
    }
  } catch (e) {
    console.warn('[google] could not remove calendar event:', e);
  }
}

/** Removes a meeting's Zoom meeting (on cancel / delete) and clears the saved link.
    Like removeGoogleEvent: call it BEFORE the meeting record is deleted. */
export async function removeZoomMeeting(meeting: any, { clearRecord = true } = {}) {
  if (videoPlatform(meeting?.meet_link) !== 'zoom') return;
  try {
    await apiJSON('/api/zoom', { meetingId: meeting.id, link: meeting.meet_link }, { method: 'DELETE' });
    if (clearRecord) await pb.collection('meetings').update(meeting.id, { meet_link: '' }).catch(() => {});
  } catch (e) {
    console.warn('[zoom] could not remove the Zoom meeting:', e);
  }
}

/** Cancel / delete: drop the Google Calendar event and the Zoom meeting, whichever the meeting has. */
export async function removeCalendarAndVideo(meeting: any, opts: { notify?: boolean; clearRecord?: boolean } = {}) {
  await Promise.all([removeGoogleEvent(meeting, opts), removeZoomMeeting(meeting, opts)]);
}

/** After removeCalendarAndVideo(…, { clearRecord: false }): clear the meeting's saved Google / Zoom links. */
export async function clearCalendarAndVideoFields(meeting: any) {
  if (!meeting?.id) return;
  const fields: Record<string, string> = {};
  if (meeting.gcal_event_id) { fields.gcal_event_id = ''; fields.gcal_link = ''; }
  if (videoPlatform(meeting.meet_link) === 'zoom') fields.meet_link = '';
  if (Object.keys(fields).length) await pb.collection('meetings').update(meeting.id, fields).catch(() => {});
}

/** Reschedule: move the meeting's Zoom meeting to the new time (no-op for other links).
    Resolves to the link to use from now on (a new one when Zoom had to recreate the meeting). */
export async function moveZoomMeeting(meeting: any, when: { date: string; time: string; duration: number }): Promise<string | undefined> {
  if (videoPlatform(meeting?.meet_link) !== 'zoom') return undefined;
  const r = await apiJSON<{ joinUrl: string }>('/api/zoom', {
    meetingId: meeting.id, agenda: meeting.agenda, ...when, existingLink: meeting.meet_link,
  }, { timeoutMs: 30_000 });
  // the old one was deleted in Zoom → a new link was made
  if (r.joinUrl && r.joinUrl !== meeting.meet_link) {
    await pb.collection('meetings').update(meeting.id, { meet_link: r.joinUrl }).catch(() => {});
  }
  return r.joinUrl || meeting.meet_link;
}

/* ── deleting a meeting ─────────────────────────────────────────────────────────────── */

const ARCHIVE = 'deleted_records';
const FILE_FIELDS = ['photos', 'documents'];
const filesOf = (m: any): string[] =>
  FILE_FIELDS.flatMap((f) => (Array.isArray(m?.[f]) ? m[f] : m?.[f] ? [m[f]] : [])).map(String).filter(Boolean);

/**
 * The one way to delete a meeting (Meetings page, details panel, dashboard, calendar, follow-ups):
 *   1. remove its Google Calendar event and Zoom meeting — while the record still exists, because
 *      the server only acts on what the record points to
 *   2. archive a copy into `deleted_records` (shown in Reports → Deleted records)
 *   3. delete the record — if that fails, the archive copy is removed again, so a meeting is never
 *      both live and archived
 * Photos and documents are deleted with the record; the archive lists their names (`_files_removed`).
 */
export async function deleteMeeting(record: any, deletedAt = new Date().toISOString()) {
  const { id: originalId, ...recordData } = record || {};
  if (!originalId) throw new Error('No meeting to delete');
  await removeCalendarAndVideo(record, { clearRecord: false }); // never throws — logs and carries on
  const files = filesOf(record);
  const archived: any = await pb.collection(ARCHIVE).create({
    original_collection: 'meetings',
    original_id: originalId,
    record_type: 'Meeting',
    record_data: files.length ? { ...recordData, _files_removed: files } : recordData,
    deleted_at: deletedAt,
  });
  try {
    await pb.collection('meetings').delete(originalId);
  } catch (e: any) {
    if (e?.status === 404) return; // already gone (e.g. deleted from another tab) — the archive stays
    await pb.collection(ARCHIVE).delete(archived.id).catch(() => {});
    throw e;
  }
  logActivity('deleted', 'meeting', meetingLabel(record), originalId);
}

/* Deletes that were waiting for their Undo window when the tab was closed. A closing tab can't be
   relied on to finish network calls, so they are written down instead and finished on the next visit. */
const PENDING_KEY = 'civillist:pending-meeting-deletes';

export function rememberPendingDeletes(records: any[]) {
  try {
    const now = readPendingDeletes();
    const ids = new Set(now.map((r) => r.id));
    localStorage.setItem(PENDING_KEY, JSON.stringify([...now, ...records.filter((r) => r?.id && !ids.has(r.id))]));
  } catch { /* storage full / blocked — nothing else we can do in a closing tab */ }
}

function readPendingDeletes(): any[] {
  try {
    const v = JSON.parse(localStorage.getItem(PENDING_KEY) || '[]');
    return Array.isArray(v) ? v : [];
  } catch { return []; }
}

/** Finishes deletes left over from a closed tab. Resolves to the ids it handled. */
export async function finishPendingDeletes(): Promise<string[]> {
  const list = readPendingDeletes();
  if (!list.length) return [];
  localStorage.removeItem(PENDING_KEY);
  const done: string[] = [];
  for (const r of list) {
    try { await deleteMeeting(r); done.push(r.id); }
    catch (e) { console.warn('[delete] finishing an earlier delete failed — the meeting is kept:', e); }
  }
  return done;
}
