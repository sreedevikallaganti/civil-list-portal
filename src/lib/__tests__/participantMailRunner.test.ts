import fs from 'fs';
import os from 'os';
import path from 'path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

// a run that fails half-way must not send the same emails again on the next run
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pmails-'));
const SENT = path.join(dir, '.participant-mails-sent.json');

const sendMeetingEmails = vi.fn(async (_m: unknown, _k: string, _meeting: unknown, o: { recipients: { email: string }[] }) =>
  ({ sent: o.recipients.map((r) => r.email), failed: [] as string[] }));

vi.mock('../mailer', () => ({ mailerFor: () => ({ from: 'office@x.in', transporter: {}, sendAs: {} }) }));
vi.mock('../googleGuests', () => ({ eventGuests: async () => { throw new Error('Google unreachable'); } }));
vi.mock('../meetingMail', async (orig) => ({ ...(await orig<typeof import('../meetingMail')>()), sendMeetingEmails }));

const meeting = {
  id: 'm1', agenda: 'Review', meeting_date: '2026-10-04 00:00:00.000Z', meeting_time: '12:25', duration: 30,
  status: 'Scheduled', send_invite: true, email: 'officer@x.in', officer_name: 'A Officer', gcal_event_id: 'evt1',
};
const NOW = Date.parse('2026-10-04T06:00:00Z'); // 11:30 in Asia/Kolkata → the meeting starts in 55 minutes

beforeAll(() => {
  vi.spyOn(process, 'cwd').mockReturnValue(dir);
  fs.writeFileSync(SENT, '{}'); // not the very first run
  process.env.POCKETBASE_URL = 'http://pb.test';
  process.env.PB_ADMIN_EMAIL = 'bot@x.in';
  process.env.PB_ADMIN_PASSWORD = 'test-only';
  process.env.APP_TIMEZONE = 'Asia/Kolkata';
  vi.stubGlobal('fetch', vi.fn(async (url: string) => {
    if (url.includes('auth-with-password')) return new Response(JSON.stringify({ token: 't' }));
    return new Response(JSON.stringify({ items: [meeting] }));
  }));
});
afterAll(() => {
  vi.unstubAllGlobals();
  fs.rmSync(dir, { recursive: true, force: true });
});

describe('participant mail runner', () => {
  it('remembers sent reminders even when the run fails afterwards', async () => {
    const { runParticipantMails } = await import('../participantMailRunner');

    // reminder goes out, then the Google step (confirmations) throws
    await expect(runParticipantMails({ now: NOW })).rejects.toThrow('Google unreachable');
    expect(sendMeetingEmails).toHaveBeenCalledTimes(1);
    const saved = JSON.parse(fs.readFileSync(SENT, 'utf8'));
    expect(Object.keys(saved).some((k) => k.startsWith('rem-hour:m1:'))).toBe(true);

    // next run: the reminder is not sent again
    await expect(runParticipantMails({ now: NOW + 5 * 60_000 })).rejects.toThrow('Google unreachable');
    expect(sendMeetingEmails).toHaveBeenCalledTimes(1);
  });
});
