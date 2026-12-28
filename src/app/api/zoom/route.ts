// app/api/zoom/route.ts — Zoom meeting links (lib/zoom).
//   POST { meetingId, agenda, date, time, duration, notes?, existingLink? }
//                                         → { joinUrl } — moves the existing Zoom meeting, or creates one
//   DELETE { meetingId, link }            → removes that Zoom meeting (cancelled / deleted / switched to Meet)
// An existing Zoom meeting is only ever moved or removed through the caller's own meeting record,
// whose saved link must be that Zoom meeting — never just a link sent by the browser.
import { NextRequest, NextResponse } from 'next/server';
import { loadMeetingFor, requireUser } from '@/lib/serverAuth';
import { zoomMeetingId } from '@/lib/videoCall';
import { createZoomMeeting, deleteZoomMeeting, updateZoomMeeting, zoomConfigured, ZoomError } from '@/lib/zoom';

export const runtime = 'nodejs';

const failed = (err: any) => {
  console.error('[api/zoom]', err); // the technical reason (missing ZOOM_* keys, Zoom's answer) is here
  const status = err instanceof ZoomError ? err.status : 500;
  const error = status === 501
    ? 'Zoom isn’t set up yet — please ask your administrator.'
    : 'Couldn’t set up the Zoom meeting — please try again.';
  return NextResponse.json({ error }, { status });
};

export async function POST(req: NextRequest) {
  const user = await requireUser(req, 'editor');
  if (user instanceof NextResponse) return user;
  try {
    const { meetingId, agenda, date, time, duration = 30, notes = '', existingLink: askedLink = '' } = await req.json();
    // moving an existing Zoom meeting: only the one saved on the caller's own meeting
    let existingLink = '';
    if (zoomMeetingId(askedLink)) {
      const meeting = await loadMeetingFor(req, user, meetingId);
      if (meeting && zoomMeetingId(meeting.meet_link) === zoomMeetingId(askedLink)) existingLink = String(meeting.meet_link);
      else console.warn('[api/zoom] ignored a Zoom link that isn’t this meeting’s');
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(date || '').slice(0, 10))) {
      return NextResponse.json({ error: 'Meeting date is required' }, { status: 400 });
    }
    const input = { agenda, date: String(date).slice(0, 10), time, duration: Number(duration) || 30, notes };
    const id = zoomMeetingId(existingLink);
    // Zoom switched off (ZOOM_ENABLED=false): an existing Zoom link stays as it is — it still works
    if (!zoomConfigured() && id) return NextResponse.json({ joinUrl: existingLink, skipped: true });
    if (id && await updateZoomMeeting(id, input)) return NextResponse.json({ joinUrl: existingLink, updated: true });
    const { joinUrl } = await createZoomMeeting(input); // new, or the old one was deleted in Zoom
    return NextResponse.json({ joinUrl, created: true });
  } catch (err) {
    return failed(err);
  }
}

export async function DELETE(req: NextRequest) {
  const user = await requireUser(req, 'editor');
  if (user instanceof NextResponse) return user;
  try {
    const { meetingId, link } = await req.json();
    if (!zoomMeetingId(link)) return NextResponse.json({ ok: true, skipped: true }); // not a Zoom link
    const meeting = await loadMeetingFor(req, user, meetingId);
    if (!meeting) return NextResponse.json({ error: 'That meeting wasn’t found.' }, { status: 404 });
    const id = zoomMeetingId(meeting.meet_link);
    if (!id || id !== zoomMeetingId(link)) {
      return NextResponse.json({ error: 'That Zoom meeting doesn’t belong to this meeting.' }, { status: 403 });
    }
    if (!zoomConfigured()) return NextResponse.json({ ok: true, skipped: true }); // Zoom switched off — nothing to remove
    await deleteZoomMeeting(id);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return failed(err);
  }
}
