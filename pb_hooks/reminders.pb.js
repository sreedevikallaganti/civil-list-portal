/// <reference path="../pb_data/types.d.ts" />

// Automatic meeting reminders from PocketBase — OFF by default.
//
// The Next.js app already sends the reminders (src/lib/participantMailRunner.ts: 24 hours and
// 1 hour before, one email per person, only when the meeting's "send invite" is on, with the
// app's own email design). Running this as well sent everybody every reminder twice.
//
// Use this only if the Next.js server's reminders are switched off (PARTICIPANT_EMAILS=off):
// set PB_REMINDERS=on in PocketBase's environment and restart it.
// Emails then go out through PocketBase's own mailer: Dashboard → Settings → Mail settings.

if (/^(on|true|1|yes)$/i.test($os.getenv("PB_REMINDERS") || "")) {
  cronAdd("meeting_reminders", "*/5 * * * *", () => {
    require(`${__hooks}/reminders_lib.js`).runReminders($app);
  });
}
