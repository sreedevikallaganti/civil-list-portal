/// <reference path="../pb_data/types.d.ts" />

// Server-side guard: rejects meetings that overlap an existing (non-cancelled) one.
// Catches double-clicks, two people booking at the same moment, and anything
// that bypasses the UI checks.
//
// Checked twice:
//   • on the API request — the usual case, with the friendly "overlaps another meeting" message
//   • again right before the INSERT / UPDATE. PocketBase doesn't put an API save in a transaction,
//     so the request hooks wrap it in one (e.app = the transaction) and the check takes the write
//     lock before reading — bookings are then checked and saved one at a time, and two sent at the
//     same moment can't both pass and both be saved.
// (each handler runs on its own — shared code lives in meeting_conflicts.js)

onRecordCreateRequest((e) => {
  require(`${__hooks}/meeting_conflicts.js`).assertNoConflict(e.app, e.record, false);
  require(`${__hooks}/meeting_conflicts.js`).saveInTransaction(e);
}, "meetings");

onRecordUpdateRequest((e) => {
  require(`${__hooks}/meeting_conflicts.js`).assertNoConflict(e.app, e.record, true);
  require(`${__hooks}/meeting_conflicts.js`).saveInTransaction(e);
}, "meetings");

onRecordCreateExecute((e) => {
  require(`${__hooks}/meeting_conflicts.js`).assertNoConflict(e.app, e.record, false, true);
  e.next();
}, "meetings");

onRecordUpdateExecute((e) => {
  require(`${__hooks}/meeting_conflicts.js`).assertNoConflict(e.app, e.record, true, true);
  e.next();
}, "meetings");
