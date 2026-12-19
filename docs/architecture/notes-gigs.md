# Notes and gigs

## Notes

A note stays **plain text on the sheet**, and is written with a handful of
marks that read fine raw too: `**bold**`, `*italic*`, `~~strike~~`,
`` `code` ``, `# heading`, `- list`, `1. numbered`, `---` for a rule, and
`- [ ] to do` / `- [x] done` for checkboxes. A real editor (ProseMirror)
tripled the code, and a note written with it would be unreadable HTML outside
the Agent. Under the field there is the line that reminds the marks (`help`
on the field, `CPRX.NoteHelp`).

The list shows the preview **without marks** (`textNote()`): three lines cut
in the middle of a `**` read worse than the text. It also shows the checkbox
count (`checksNote()`). Touching a card opens the note (`status.noteOpen`,
action `notesOpen`), formatted by `formatNote()`; the pencil leads to the
form, and saving goes back to the open note. Checkboxes are ticked by
touching them (`notesCheck`): they carry their line number (`data-row`), and
`checkNote()` changes only that line and only if it is still a checkbox: a
note changed in the meantime does not get an `[x]` in the wrong place.

**The rule that is not touched: escape first, format after.**
`formatNote()` passes every line through `esc()` and only then adds its tags,
so no mark written by the player reaches the DOM as markup. It is the only
place where the template uses the triple brace on a player's text (trap 52).
The rules live in `common.js` next to `esc()`, and `check-notes.cjs` tests
hand-written tags too.

`format: true` on the `APP` entry turns all this on: another list App that
wanted it adds it there.

## Gigs

The Gigs App (`jobs`) has two sources, and they do not mix:

| what | where | who writes it |
|---|---|---|
| a player's own notes | the `jobs` flag of their sheet | the player, from the App |
| the master's gigs | the world setting `gigs` | the master, from the console |

A master's gig carries `for`: `"*"` is **the whole table**, an id is **one
character only**. The console form asks this first, in a drop-down ("The
whole table: everyone sees it" or "Only for Kiwi"), because it is the
question that decides everything else: a personal gig does not appear at all
on the others' phones.

**It is not copied onto the sheets.** A gig "for everyone" is one: the master
closes it and it closes for everyone, and whoever joins the table later finds
it. Six copies would be six gigs to keep in step, the same reason the
calendar lives in a setting. `gigsFor(actor)` filters, and both the App and
the open-jobs count on the dashboard use it.

On the phone the master's gigs sit on top, with a tag saying who they are for
("For the whole crew" tinted, "Only for you" faint) and **without** edit
buttons: the master changes the state. In the console each row has the state
drop-down, which writes on change (`data-gig-status`, listened to in
`_onRender` like housing and food).

Notices go through `markNotice()` with `app: "jobs"`: a new gig **rings**, a
state change only leaves the line on the dashboard. Reassigning a gig to
someone who did not have it notifies them as new; the others only hear the
state change, if there was one. A gig "for everyone" notifies the table
(`listPlayers()`): with an empty table it reaches nobody, and the console
says so.
