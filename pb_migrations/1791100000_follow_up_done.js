/// <reference path="../pb_data/types.d.ts" />

// Brihaspathi Meetings — "Done" on the Follow-ups board (PocketBase v0.23+)
//
// Adds `follow_up_done` (text, ISO date-time) to meetings: when someone ticked the meeting's
// follow-up as done. Empty = still open. See src/lib/followUps.ts.
// Safe to run twice.

migrate((app) => {
  const col = app.findCollectionByNameOrId("meetings");
  if (!col.fields.getByName("follow_up_done")) {
    col.fields.add(new TextField({ name: "follow_up_done", max: 40 }));
    app.save(col);
  }
}, (app) => {
  const col = app.findCollectionByNameOrId("meetings");
  if (col.fields.getByName("follow_up_done")) {
    col.fields.removeByName("follow_up_done");
    app.save(col);
  }
});
