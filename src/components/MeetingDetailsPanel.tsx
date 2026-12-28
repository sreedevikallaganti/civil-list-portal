'use client';

/* ================================================================
   MeetingDetailsPanel — THE meeting-details off-canvas.
   Used everywhere a meeting is clicked (Meetings page, Dashboard, Calendar, …),
   so the view is always the same: status/type badges, Sync to Google,
   Edit / Update / Follow-up / Duplicate / Delete, follow-up notes (inline edit),
   info tiles (+ city, officer history, WhatsApp reminder), Minutes of Meeting,
   activity trail, and the archive-then-delete flow.

   Usage:
     {selectedMeeting && (
       <MeetingDetailsPanel
         meeting={selectedMeeting}
         onClose={() => setSelectedMeeting(null)}
         onEdit={(m) => openEdit(m)}        // parent re-fetches + opens CreateMeetingPanel
         onUpdate={(m) => openUpdate(m)}    // parent re-fetches + opens UpdateMeetingPanel
         onDeleted={() => { setSelectedMeeting(null); reload(); }}
         onMeetingChange={(m) => ...}       // optional: notes / minutes / Google links saved
         // optional — without them these open the Meetings page:
         onFollowUp={(m) => …} onDuplicate={(m) => …} onViewHistory={(person) => …}
         onDelete={(m) => …}                // the page shows its own delete confirmation
       />
     )}
================================================================ */

import { useEffect, useState, type ReactNode } from 'react';
import Link from 'next/link';
import {
  CalendarDays, CalendarPlus, Clock, MapPin, AlignLeft,
  Phone, Mail, History, RefreshCw, X, Edit2, RotateCcw, Trash2, StickyNote,
  ChevronDown, Loader2, Check, Building2, Globe, Copy, AlertTriangle, MessageCircle,
} from 'lucide-react';
import pb from '@/lib/pocketbase';
import { apiJSON, deleteMeeting } from '@/lib/apiClient';
import { videoPlatform } from '@/lib/videoCall';
import { showToast } from '@/components/Toaster';
import { STATUS_STYLES, parseHistory, saveFollowUpNote } from '@/components/UpdateMeetingPanel';
import { MinutesOfMeetingCard, whatsappLink } from '@/components/meetings/meetingsPageParts';
import MeetingShareCard from '@/components/meetings/MeetingShareCard';
import ParticipantsCard from '@/components/meetings/ParticipantsCard';
import BatchmatesCard from '@/components/meetings/BatchmatesCard';
import { meetingParticipants, type Participant } from '@/lib/participants';

/* ----------------------------- Scoped CSS ----------------------------- */

const PANEL_CSS = `
@keyframes mdpFadeIn  { from { opacity: 0; } to { opacity: 1; } }
@keyframes mdpScaleIn { from { opacity: 0; transform: scale(0.94) translateY(10px); } to { opacity: 1; transform: scale(1) translateY(0); } }
@keyframes mdpPanelIn { from { opacity: 0; transform: translateX(64px); } to { opacity: 1; transform: translateX(0); } }
.mdp-fade-in  { animation: mdpFadeIn 0.4s ease both; }
.mdp-overlay  { animation: mdpFadeIn 0.25s ease both; }
.mdp-scale-in { animation: mdpScaleIn 0.3s cubic-bezier(0.22, 1, 0.36, 1) both; }
.mdp-panel    { animation: mdpPanelIn 0.38s cubic-bezier(0.22, 1, 0.36, 1) both; }
.mdp-scroll::-webkit-scrollbar { width: 8px; }
.mdp-scroll::-webkit-scrollbar-track { background: transparent; }
.mdp-scroll::-webkit-scrollbar-thumb { background: #e2e8f0; border-radius: 999px; }
.mdp-scroll::-webkit-scrollbar-thumb:hover { background: #cbd5e1; }
/* used by MinutesOfMeetingCard (defined on the Meetings page too) */
@keyframes mdpScaleIn2 { from { opacity: 0; transform: scale(0.96); } to { opacity: 1; transform: scale(1); } }
.anim-scale-in { animation: mdpScaleIn2 0.25s cubic-bezier(0.22, 1, 0.36, 1) both; }
.nice-scroll::-webkit-scrollbar { width: 6px; }
.nice-scroll::-webkit-scrollbar-thumb { background: #e2e8f0; border-radius: 999px; }
`;

/* ---------------- Meeting-type colours (same as Meetings page) ---------------- */

const TYPE_CONFIG: Record<string, {
  label: string; badge: string; strip: string; band: string; headerBg: string;
  highlightCard: string; legendDot: string; icon: any;
}> = {
  internal: {
    label: 'Internal',
    badge:         'bg-violet-100 text-violet-800 ring-1 ring-inset ring-violet-500/30',
    strip:         'bg-gradient-to-b from-violet-500 to-purple-500',
    band:          'bg-gradient-to-r from-violet-500 to-purple-500',
    headerBg:      'border-stone-line bg-violet-50/60',
    highlightCard: 'border-violet-200 bg-violet-50',
    legendDot:     'bg-violet-500',
    icon:          Building2,
  },
  external: {
    label: 'External',
    badge:         'bg-sky-100 text-sky-800 ring-1 ring-inset ring-sky-500/30',
    strip:         'bg-gradient-to-b from-sky-500 to-cyan-500',
    band:          'bg-gradient-to-r from-sky-500 to-cyan-500',
    headerBg:      'border-sky-100 bg-sky-50/60',
    highlightCard: 'border-sky-200 bg-sky-50',
    legendDot:     'bg-sky-500',
    icon:          Globe,
  },
};

const getTypeConfig = (t: any) => TYPE_CONFIG[String(t || '').toLowerCase()] || null;

const PRIORITY_BADGE: Record<string, { badge: string; dot: string }> = {
  high:   { badge: 'bg-rose-50 text-rose-700 ring-1 ring-inset ring-rose-600/20',          dot: 'bg-rose-300' },
  medium: { badge: 'bg-amber-50 text-amber-700 ring-1 ring-inset ring-amber-600/20',       dot: 'bg-amber-300' },
  low:    { badge: 'bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-600/20', dot: 'bg-emerald-300' },
};

/* ------------------------------- Helpers ------------------------------- */

const dateToTime = (value: any): number => {
  if (!value) return 0;
  const normalized = String(value).trim().replace(' ', 'T');
  const time = new Date(normalized).getTime();
  return Number.isNaN(time) ? 0 : time;
};

const formatDateTime = (value: any): string => {
  const ts = dateToTime(value);
  if (!ts) return '—';
  const date = new Date(ts);
  return `${date.toLocaleDateString('en-US', { day: 'numeric', month: 'short', year: 'numeric' })} · ${date.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })}`;
};

const formatTimeDisplay = (timeString: string): string => {
  if (!timeString) return '—';
  const match = timeString.trim().match(/(\d{1,2}):(\d{2})(?:\s*(AM|PM))?/i);
  if (!match) return timeString.includes(':') ? timeString : '—';
  /* 24-hour HH:mm — same as the Meetings page and the dashboard list */
  const hour = parseInt(match[1], 10);
  const minutes = match[2];
  const meridiem = match[3]?.toUpperCase();
  const h24 = meridiem ? (hour % 12) + (meridiem === 'PM' ? 12 : 0) : hour;
  return `${String(h24).padStart(2, '0')}:${minutes}`;
};

const formatDate = (dateString: any) => {
  if (!dateString) return null;
  try {
    const raw = String(dateString).trim();
    const isoDateOnly = raw.match(/^(\d{4})-(\d{2})-(\d{2})/);
    const normalized = raw.includes(' ') ? raw.replace(' ', 'T') : raw;
    const date = isoDateOnly
      ? new Date(Number(isoDateOnly[1]), Number(isoDateOnly[2]) - 1, Number(isoDateOnly[3]))
      : new Date(normalized);
    if (Number.isNaN(date.getTime())) return null;
    return {
      weekday: date.toLocaleDateString('en-US', { weekday: 'long' }),
      full: date.toLocaleDateString('en-US', { day: 'numeric', month: 'short', year: 'numeric' }),
    };
  } catch { return null; }
};

const getMeetingTitle = (meeting: any) => meeting.agenda || meeting.title || 'General Discussion';

const getStatusKey = (meeting: any) => (meeting.status || 'Scheduled').toLowerCase();
const getStatusStyle = (key: string) =>
  STATUS_STYLES[key] || {
    label: key.replace(/\b\w/g, (c) => c.toUpperCase()),
    dot: 'bg-gray-400',
    badge: 'bg-gray-100 text-gray-600 ring-1 ring-inset ring-gray-500/20',
  };

/* ------------------------------ Detail row ----------------------------- */

function DetailRow({ icon: Icon, label, children }: { icon: any; label: string; children: ReactNode }) {
  return (
    <div className="flex gap-3 py-3">
      <Icon className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
      <dt className="w-16 shrink-0 text-xs font-semibold text-slate-500">{label}</dt>
      <dd className="min-w-0 flex-1 text-sm font-semibold text-slate-900">{children}</dd>
    </div>
  );
}

/* =================================================================================
   MeetingDetailsPanel
================================================================================= */

export default function MeetingDetailsPanel({
  meeting,
  onClose,
  onEdit,
  onUpdate,
  onDeleted,
  onMeetingChange,
  onFollowUp,
  onDuplicate,
  onDelete,
  onViewHistory,
  escToClose = true,
  openFollowUp = false,
}: {
  meeting: any;
  onClose: () => void;
  onEdit: (meeting: any) => void;
  onUpdate: (meeting: any) => void;
  onDeleted?: () => void;
  onMeetingChange?: (meeting: any) => void;
  /* without these the buttons open the Meetings page, which does the job */
  onFollowUp?: (meeting: any) => void;
  onDuplicate?: (meeting: any) => void;
  /* the parent's own delete flow (e.g. with Undo) instead of the built-in confirmation */
  onDelete?: (meeting: any) => void;
  onViewHistory?: (person: Participant) => void;
  /* false when the parent handles Escape itself */
  escToClose?: boolean;
  /* open with the follow-up notes expanded */
  openFollowUp?: boolean;
}) {
  /* local copy so an inline follow-up save shows immediately */
  const [d, setD] = useState<any>(meeting);
  useEffect(() => { setD(meeting); }, [meeting]);

  /* Follow-up notes expand / inline edit state */
  const [followUpOpen, setFollowUpOpen] = useState(false);
  const [followUpEditing, setFollowUpEditing] = useState(false);
  const [followUpDraft, setFollowUpDraft] = useState('');
  const [followUpSaving, setFollowUpSaving] = useState(false);

  /* Delete confirmation */
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deleting, setDeleting] = useState(false);

  /* Reset follow-up state whenever a different meeting is opened */
  useEffect(() => {
    setFollowUpOpen(openFollowUp);
    setFollowUpEditing(false);
    setFollowUpDraft('');
  }, [meeting?.id, openFollowUp]);

  /* ESC closes the delete modal first, then the panel */
  useEffect(() => {
    if (!escToClose) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (showDeleteConfirm) { if (!deleting) setShowDeleteConfirm(false); }
      else onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [showDeleteConfirm, deleting, onClose, escToClose]);

  /* a field changed here (notes, minutes, Google links) → show it + tell the parent */
  const patch = (fields: Record<string, any>) => {
    const next = { ...d, ...fields };
    setD(next);
    onMeetingChange?.(next);
  };

  /* "Sync to Google" — for meetings whose Calendar / Meet step failed when they were saved.
     Creates the event (+ Meet link) only; no emails, so nobody is invited twice. */
  const [syncing, setSyncing] = useState(false);
  async function syncToGoogle() {
    if (syncing) return;
    const zoom = videoPlatform(d.meet_link) === 'zoom';
    setSyncing(true);
    try {
      const r = await apiJSON('/api/google', {
        meetingId: d.id, agenda: d.agenda, date: String(d.meeting_date || '').slice(0, 10),
        time: d.meeting_time, duration: Number(d.duration) || 30, location: d.location,
        officerName: d.officer_name, officerEmail: d.email || '',
        includeMeet: !!d.add_meet && !zoom, syncCalendar: d.sync_gcal !== false, sendInvite: false,
        gcalEventId: d.gcal_event_id || '', existingMeetLink: zoom ? '' : d.meet_link || '',
        videoLink: zoom ? d.meet_link : '', // a Zoom meeting keeps its Zoom link
      }, { timeoutMs: 120_000 });
      const update: Record<string, string> = {};
      if (r.eventId) update.gcal_event_id = r.eventId;
      if (r.eventId && r.sender && r.sender !== d.sender) update.sender = r.sender; // the account holding the event
      if (r.htmlLink) update.gcal_link = r.htmlLink;
      if (r.meetLink && !zoom) update.meet_link = r.meetLink;
      if (Object.keys(update).length) {
        await pb.collection('meetings').update(d.id, update);
        patch(update);
      }
      showToast(r.meetLink && !zoom ? 'Added to Google Calendar with a Meet link' : 'Added to Google Calendar', 'success');
    } catch (e: any) {
      showToast(e?.needsReconnect
        ? 'Google connection expired — reconnect it in Settings → Google accounts'
        : `Google sync failed: ${e?.name === 'AbortError' ? 'timed out' : e?.message}`, 'error');
    } finally {
      setSyncing(false);
    }
  }

  function startFollowUpEdit(currentText: string) {
    setFollowUpDraft(currentText);
    setFollowUpEditing(true);
    setFollowUpOpen(true);
  }

  async function saveFollowUpEdit() {
    if (!d?.id || followUpSaving) return;
    const trimmed = followUpDraft.trim();
    setFollowUpSaving(true);
    try {
      const savedField = await saveFollowUpNote(d.id, trimmed);
      if (!savedField) {
        showToast(
          'Couldn’t save the note. Please ask your administrator.',
          'error'
        );
        return;
      }
      patch({ [savedField]: trimmed });
      setFollowUpEditing(false);
      showToast('Follow-up note saved', 'success');
    } catch {
      showToast('Failed to save the note. Please try again.', 'error');
    } finally {
      setFollowUpSaving(false);
    }
  }

  /* Delete — lib/apiClient deleteMeeting (same as the Meetings page): removes the Google Calendar
     event and Zoom meeting, archives a snapshot into `deleted_records`, then deletes the record. */
  const confirmDelete = async () => {
    if (!d || deleting) return;
    setDeleting(true);
    try {
      await deleteMeeting(d);
      showToast('Meeting deleted', 'success');
      setShowDeleteConfirm(false);
      onDeleted?.();
    } catch {
      showToast('This meeting couldn’t be deleted. Please try again.', 'error');
    } finally {
      setDeleting(false);
    }
  };

  if (!d) return null;

  const sk = getStatusKey(d);
  const st = getStatusStyle(sk);
  const di = formatDate(d.meeting_date || d.created_date);
  const tc = getTypeConfig(d.meeting_type);
  const PanelTypeIcon = tc?.icon;
  const pr = PRIORITY_BADGE[String(d.priority || '').toLowerCase()];

  const notesText = d.agenda_notes || d.notes || d.description || d.details || '';
  const phoneVal = d.contact_phone || d.phone || '';
  const emailVal = d.contact_email || d.email || '';
  const followUpText = d.follow_up_notes || d.followup_notes || d.follow_up || d.followup || '';
  const history = parseHistory(d.status_history);
  const durMin = Number(d.duration) || 0;
  const startLabel = formatTimeDisplay(d.meeting_time || '');
  const endLabel = (() => {
    const m = String(d.meeting_time || '').match(/^(\d{1,2}):(\d{2})/);
    if (!m || !durMin || startLabel === '—') return '';
    const end = (parseInt(startLabel.slice(0, 2), 10) * 60 + parseInt(startLabel.slice(3, 5), 10) + durMin) % (24 * 60);
    return `${String(Math.floor(end / 60)).padStart(2, '0')}:${String(end % 60).padStart(2, '0')}`;
  })();
  const timeRange = startLabel === '—' ? 'No time set' : endLabel ? `${startLabel} – ${endLabel}` : startLabel;
  const durationLabel = durMin ? (durMin < 60 ? `${durMin} min` : `${Math.floor(durMin / 60)} hr${durMin % 60 ? ` ${durMin % 60} min` : ''}`) : '';

  return (
    <>
      <style dangerouslySetInnerHTML={{ __html: PANEL_CSS }} />

      <div className="fixed inset-0 z-50">
        <div
          className="mdp-overlay absolute inset-0 bg-slate-900/40 backdrop-blur-sm"
          onClick={onClose}
        />

        <aside className="mdp-panel mdp-scroll absolute right-0 top-0 flex h-full w-full flex-col overflow-y-auto bg-ivory shadow-2xl sm:max-w-xl lg:max-w-2xl">
          {/* ============ Header — what, when, where, and what you can do ============ */}
          <div className="bg-peri-500 px-5 pb-5 pt-4 text-white sm:px-6">
            <div className="flex items-start justify-between gap-3">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold ${st.badge}`}>
                  <span className={`h-1.5 w-1.5 rounded-full ${st.dot} ${sk === 'scheduled' ? 'animate-pulse' : ''}`} />
                  {st.label}
                </span>
                {d.meeting_type && (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-2.5 py-1 text-[11px] font-semibold capitalize text-white ring-1 ring-inset ring-white/15">
                    {PanelTypeIcon && <PanelTypeIcon className="h-3 w-3" />}
                    {tc?.label || d.meeting_type}
                  </span>
                )}
                {d.priority && (
                  <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold capitalize ${pr?.badge || 'bg-white/10 text-white'}`}>
                    <span className={`h-1.5 w-1.5 rounded-full ${pr?.dot || 'bg-white/60'}`} />
                    {d.priority} priority
                  </span>
                )}
              </div>
              <button
                onClick={onClose}
                className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-full bg-white/10 text-white/80 transition-all hover:bg-white/20 hover:text-white active:scale-90"
                aria-label="Close panel"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <h2 className="font-display mt-3 text-2xl font-medium leading-snug text-white">{getMeetingTitle(d)}</h2>

            <div className="mt-3 space-y-1.5 text-[13px] text-peri-50">
              <p className="flex items-center gap-2">
                <CalendarDays className="h-4 w-4 shrink-0 text-gold-100" />
                <span className="font-semibold text-white">{di ? `${di.weekday}, ${di.full}` : 'No date'}</span>
              </p>
              <p className="flex items-center gap-2">
                <Clock className="h-4 w-4 shrink-0 text-gold-100" />
                <span>
                  <span className="font-semibold text-white">{timeRange}</span>
                  {durationLabel && <span className="text-peri-100"> · {durationLabel}</span>}
                </span>
              </p>
              {(d.location || d.city || d.meeting_place) && (
                <p className="flex items-center gap-2">
                  <MapPin className="h-4 w-4 shrink-0 text-gold-100" />
                  <span className="break-words">{[d.location || d.meeting_place, d.city].filter(Boolean).join(', ')}</span>
                </p>
              )}
            </div>

            {/* actions */}
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <button
                onClick={() => onEdit(d)}
                className="inline-flex items-center justify-center gap-1.5 rounded-full bg-white px-4 py-2 text-xs font-bold text-royal-800 shadow-sm transition-all hover:bg-royal-50 active:scale-[0.98]"
              >
                <Edit2 className="h-3.5 w-3.5" /> Edit
              </button>
              <button
                onClick={() => onUpdate(d)}
                className="inline-flex items-center justify-center gap-1.5 rounded-full bg-white/10 px-4 py-2 text-xs font-semibold text-white ring-1 ring-inset ring-white/15 transition-all hover:bg-white/20 active:scale-[0.98]"
              >
                <RotateCcw className="h-3.5 w-3.5" /> Update status
              </button>
              {!/cancel|reject/i.test(String(d.status || '')) && (() => {
                const cls = 'inline-flex items-center justify-center gap-1.5 rounded-full bg-white/10 px-4 py-2 text-xs font-semibold text-white ring-1 ring-inset ring-white/15 transition-all hover:bg-white/20 active:scale-[0.98]';
                const tip = d.follow_up_date ? 'Change the follow-up date and notes' : 'Add a follow-up date and notes';
                const inner = <><CalendarPlus className="h-3.5 w-3.5" /> Follow-up</>;
                return onFollowUp
                  ? <button onClick={() => onFollowUp(d)} data-tooltip={tip} className={cls}>{inner}</button>
                  : <Link href={`/meetings?edit=${d.id}&section=followup`} data-tooltip={tip} className={cls}>{inner}</Link>;
              })()}
              <div className="ml-auto flex items-center gap-1.5">
                {(() => {
                  const cls = 'flex h-9 w-9 items-center justify-center rounded-full bg-white/10 text-white/80 ring-1 ring-inset ring-white/15 transition-all hover:bg-white/20 hover:text-white active:scale-95';
                  const title = 'Duplicate — create a new meeting with the same details';
                  return onDuplicate
                    ? <button onClick={() => onDuplicate(d)} title={title} aria-label="Duplicate meeting" className={cls}><Copy className="h-4 w-4" /></button>
                    : <Link href={`/meetings?duplicate=${d.id}`} title={title} aria-label="Duplicate meeting" className={cls}><Copy className="h-4 w-4" /></Link>;
                })()}
                <button
                  onClick={() => (onDelete ? onDelete(d) : setShowDeleteConfirm(true))}
                  title="Delete meeting"
                  aria-label="Delete meeting"
                  className="flex h-9 w-9 items-center justify-center rounded-full bg-white/10 text-white/80 ring-1 ring-inset ring-white/15 transition-all hover:bg-rose-500 hover:text-white active:scale-95"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
          </div>

          {/* ============ Body ============ */}
          <div className="flex-1 space-y-4 px-4 py-5 sm:px-5">
            {(d.sync_gcal || d.add_meet) && !d.gcal_event_id && !/cancel|reject/i.test(d.status || '') && (
              <div className="flex flex-wrap items-center gap-2 rounded-2xl bg-amber-50 px-3.5 py-2.5 ring-1 ring-inset ring-amber-200">
                <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />
                <p className="min-w-0 flex-1 text-xs font-medium text-amber-800">
                  Not in Google Calendar yet{d.add_meet ? ' — no Meet link' : ''}.
                </p>
                <button
                  onClick={syncToGoogle}
                  disabled={syncing}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-700 disabled:opacity-60"
                >
                  {syncing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
                  {syncing ? 'Syncing…' : 'Sync to Google'}
                </button>
              </div>
            )}

            {/* Meet / Zoom link — copy it or WhatsApp it to anyone the email didn't reach */}
            {d.meet_link && <MeetingShareCard meeting={d} />}

            {/* who — everyone in the meeting (names open their history), then same-batch officers */}
            <div className="grid grid-cols-2 gap-3 [&>*]:col-span-2">
              <ParticipantsCard meeting={d} onPatched={patch} onViewHistory={onViewHistory} />
              <BatchmatesCard
                officer={{ id: d.officer_id, name: d.officer_name, type: d.officer_type, batch_year: d.batch_year }}
                place={{ city: d.city, location: d.location, address: d.address }}
                exclude={meetingParticipants(d)}
              />
            </div>

            {/* follow-up — the note lives here; add one in a tap */}
            <div className="overflow-hidden rounded-2xl border border-amber-200 bg-amber-50/60">
              <button
                onClick={() => (followUpText ? setFollowUpOpen((v) => !v) : startFollowUpEdit(''))}
                className="flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-amber-100/50"
              >
                <span className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-xl bg-amber-400 text-white">
                  <StickyNote className="h-4 w-4" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[13px] font-bold text-amber-900">Follow-up</span>
                  <span className="block truncate text-xs text-amber-800/80">
                    {followUpText ? String(followUpText).split('\n')[0] : 'No follow-up note yet — tap to add one'}
                  </span>
                </span>
                {followUpText
                  ? <ChevronDown className={`h-4 w-4 flex-shrink-0 text-amber-600 transition-transform duration-300 ${followUpOpen ? 'rotate-180' : ''}`} />
                  : <Edit2 className="h-4 w-4 flex-shrink-0 text-amber-600" />}
              </button>
              {followUpOpen && (
                <div className="mdp-fade-in border-t border-amber-200 bg-white px-4 py-3">
                  {followUpEditing ? (
                    <div className="space-y-2">
                      <textarea
                        value={followUpDraft}
                        onChange={(e) => setFollowUpDraft(e.target.value)}
                        rows={4}
                        disabled={followUpSaving}
                        autoFocus
                        placeholder="Add a follow-up note..."
                        className="w-full resize-none rounded-xl border border-amber-200 bg-white px-3 py-2.5 text-sm text-slate-900 placeholder-slate-400 focus:border-amber-400 focus:outline-none focus:ring-4 focus:ring-amber-500/10"
                      />
                      <div className="flex items-center justify-end gap-2">
                        <button
                          onClick={() => setFollowUpEditing(false)}
                          disabled={followUpSaving}
                          className="rounded-full border border-slate-200 px-3.5 py-1.5 text-xs font-semibold text-slate-600 transition-colors hover:bg-slate-50 disabled:opacity-50"
                        >
                          Cancel
                        </button>
                        <button
                          onClick={saveFollowUpEdit}
                          disabled={followUpSaving}
                          className="inline-flex items-center gap-1.5 rounded-full bg-amber-500 px-3.5 py-1.5 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-amber-600 disabled:opacity-60"
                        >
                          {followUpSaving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
                          {followUpSaving ? 'Saving...' : 'Save'}
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-slate-700">
                        {followUpText || 'No follow-up note yet.'}
                      </p>
                      <button
                        onClick={() => startFollowUpEdit(String(followUpText || ''))}
                        className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-white px-3 py-1.5 text-xs font-semibold text-amber-700 transition-colors hover:bg-amber-50"
                      >
                        <Edit2 className="h-3 w-3" /> {followUpText ? 'Edit note' : 'Add note'}
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* minutes of meeting — written and saved right here */}
            <MinutesOfMeetingCard meeting={d} onPatched={patch} />

            {/* the remaining details, as one short list */}
            {(notesText || phoneVal || emailVal) && (
              <section className="rounded-2xl border border-stone-line bg-white">
                <h3 className="px-4 pt-3.5 text-[11px] font-bold uppercase tracking-wider text-slate-400">Contact &amp; notes</h3>
                <dl className="divide-y divide-slate-100 px-4 pb-1">
                  {phoneVal && (
                    <DetailRow icon={Phone} label="Phone">
                      <span className="flex flex-wrap items-center gap-2">
                        {phoneVal}
                        {whatsappLink(phoneVal, d) && (
                          <a
                            href={whatsappLink(phoneVal, d)!}
                            target="_blank"
                            rel="noreferrer"
                            title="Opens WhatsApp with a reminder message ready to send"
                            className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 ring-1 ring-inset ring-emerald-500/20 hover:bg-emerald-100"
                          >
                            <MessageCircle className="h-3.5 w-3.5" /> WhatsApp reminder
                          </a>
                        )}
                      </span>
                    </DetailRow>
                  )}
                  {emailVal && (
                    <DetailRow icon={Mail} label="Email">
                      <a href={`mailto:${emailVal}`} className="break-all text-royal-700 hover:underline">{emailVal}</a>
                    </DetailRow>
                  )}
                  {notesText && (
                    <DetailRow icon={AlignLeft} label="Notes">
                      <span className="whitespace-pre-wrap break-words font-normal leading-relaxed text-slate-700">{notesText}</span>
                    </DetailRow>
                  )}
                </dl>
              </section>
            )}

            {history.length > 0 && (
              <div className="rounded-2xl border border-stone-line bg-white p-4">
                <div className="mb-2.5 flex items-center gap-2">
                  <History className="h-4 w-4 text-slate-400" />
                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Activity</p>
                </div>
                <ul className="space-y-2">
                  {history.slice().reverse().map((h, idx) => {
                    const hs = STATUS_STYLES[String(h.status || '').toLowerCase()];
                    const when = (() => {
                      const t = new Date(h.date).getTime();
                      return Number.isNaN(t) ? '' : new Date(t).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
                    })();
                    return (
                      <li key={idx} className="flex items-center gap-2 text-xs">
                        <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${hs?.dot || 'bg-slate-300'}`} />
                        <span className="font-semibold text-slate-700">{h.status}</span>
                        <span className="ml-auto text-slate-400">{when}</span>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}

            {/* small print */}
            <p className="px-1 pb-2 text-center text-[11px] text-slate-400">
              Created {formatDateTime(d.created_date)}
              {d.updated_date && <> · Last updated {formatDateTime(d.updated_date)}</>}
            </p>
          </div>
        </aside>
      </div>

      {/* Delete confirmation — same as Meetings page */}
      {showDeleteConfirm && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4">
          <div
            className="mdp-overlay absolute inset-0 bg-slate-900/50 backdrop-blur-sm"
            onClick={() => !deleting && setShowDeleteConfirm(false)}
          />
          <div className="mdp-scale-in relative w-full max-w-sm rounded-2xl bg-white p-6 shadow-2xl">
            <div className="flex items-start gap-4">
              <span className="flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-2xl bg-rose-50 text-rose-500">
                <Trash2 className="h-5 w-5" />
              </span>
              <div className="min-w-0">
                <h3 className="text-base font-bold text-slate-900">Delete meeting?</h3>
                <p className="mt-1 text-sm text-slate-500">
                  <span className="font-semibold text-slate-700">&ldquo;{getMeetingTitle(d)}&rdquo;</span> will be removed from the list and its details archived (Reports → Deleted records). Its calendar event and Zoom meeting are removed too; attached photos and documents are deleted permanently.
                </p>
              </div>
            </div>
            <div className="mt-5 flex items-center justify-end gap-2">
              <button
                onClick={() => setShowDeleteConfirm(false)}
                disabled={deleting}
                className="rounded-full border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600 transition-colors hover:bg-slate-50 disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                onClick={confirmDelete}
                disabled={deleting}
                className="inline-flex items-center gap-1.5 rounded-full bg-rose-500 px-4 py-2 text-xs font-semibold text-white shadow-md shadow-rose-500/20 transition-all hover:bg-rose-600 active:scale-95 disabled:opacity-60"
              >
                {deleting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Trash2 className="h-3.5 w-3.5" />}
                {deleting ? 'Deleting...' : 'Delete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}