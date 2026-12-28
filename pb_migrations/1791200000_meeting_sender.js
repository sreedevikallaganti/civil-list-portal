/// <reference path="../pb_data/types.d.ts" />

// Brihaspathi Meetings — which Google account organises a meeting's calendar event (PocketBase v0.23+)
//
// Adds `sender` (text) to meetings: the sender account id (lib/senders — "main", "s2", …) whose
// calendar holds the meeting's Google event. Saved when the event is created; reschedule, cancel
// and delete then go straight to that account instead of searching every connected calendar.
// Empty = not known (older meetings) — the server still finds the event by searching.
// Safe to run twice.

migrate((app) => {
  const col = app.findCollectionByNameOrId("meetings");
  if (!col.fields.getByName("sender")) {
    col.fields.add(new TextField({ name: "sender", max: 40 }));
    app.save(col);
  }
}, (app) => {
  const col = app.findCollectionByNameOrId("meetings");
  if (col.fields.getByName("sender")) {
    col.fields.removeByName("sender");
    app.save(col);
  }
});
