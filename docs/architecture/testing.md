# Testing

`npm test` (`test/all.mjs`) runs the whole round in order and stops at the
first failure, except the bench screenshots (`--only-html`), which depend on
Playwright and on the machine. It is in Node and not bash because it must run
on Windows too. The list of commands it runs is in `CLAUDE.md`; whoever adds a
test file adds it to the list in `test/all.mjs`, otherwise the workflow does
not run it.

The release workflow runs the same `npm test` before publishing, with `npm ci`
and **the bench's Node** (`22.23.5`, pinned in the workflow): times go through
`toLocale*`, and a Node with other ICU data would change the snapshots. A
version that does not pass does not ship. The workflow starts **only from
`main`**, when `version` changes in `module.json`. Up to 0.19.3 it also started
from `claude/**` branches, and thirty-one versions shipped from a branch `main`
never received: whoever worked on `main` worked on four-month-old code without
knowing.

## The screens: `check.cjs`

It compiles **both** templates (the phone and the console with their
partials) and renders them once per case. Since 0.22 the phone is five parts:
`assembleAgent()` in `test/partials.cjs` renders the frame and puts each part
in its place with `data-application-part`, as Foundry does, and check.cjs, the
bench and the tour all render through it. Rendering them once per case matters because unclosed blocks (`{{#unless}}`
closed with `{{/if}}`) otherwise do not show until runtime. Its `localize`
helper also flags forgotten lang keys. Handlebars comes from `npm install`;
`HANDLEBARS=<path>` points at another copy, for example the one inside
Foundry.

**Every case is compared with its snapshot** in `test/snapshots/`, and one
different line fails the test. A correct move does not change the render; a
deliberate template change goes with `node check.cjs --snapshot` (or `npm run
snapshot`) in the same commit, and the difference reads in the diff.

At the end it also checks the stylesheet: **no text under 0.625rem** (trap
56), and **no `agent-` class that does not appear in a template or a
script**. In 0.19.1 thirty-eight were removed, with their fifty-nine rules,
left over from redone screens. Classes born from a name (`app-{{key}}`,
`theme-`, `genre-`) cannot be searched that way and stay out of the check. It
also checks that `module.json` lists every stylesheet in order (trap 61) and
that `PARTIALS` matches the partial files (trap 60).

Since 0.22 it also guards the motion rules, across every stylesheet: a
transition moves only `transform` and `opacity` or eases a colour; nothing
lasts past 300 ms outside the ambient loops (`AMBIENT`); a keyframe outside
those animates only `transform` and `opacity`; no `:hover` rule moves
anything; the motion classes stop animations in `10-accessibility.css`. And
the parts: one empty place per part in the frame, one root per part, every
view called once from `parts/screen.hbs`, a `data-entry` on every bubble, one
`data-motion-tabs` per App with tabs.

There are two hundred and four cases: every view, plus the variants that turn
on different blocks. **When adding a view, add its entry there.** By area:

- **the shell**: the three home pages, the home without wallpaper, the lock
  glass with and without notices, the five first-boot steps (with the
  Corporate variant, which does not pick where they live), the settings in the
  section list and in each of the seven (profile with fields, appearance with
  the wallpaper picker, sounds, privacy full and with empty contacts, Apps
  without "Uninstall" on Corp Link, device, backup with the export and import
  buttons and no `type="file"` in the template), the notification banner
  uncovered and hidden. Banner and dock render **outside** the views: their
  case turns on any view and looks only at them;
- **Phone and Messages**: the four tabs, a contact card (in contacts and
  hidden), favourites full and empty, the call incoming and on the line,
  messages with and without the new-number field, a hidden conversation and an
  uncovered one, the group thread, the new group with and without contacts;
- **money**: the Bank full and empty, the Requests and Due dates buttons (and
  no Card or Dial), received requests (one hidden, where the number must not
  appear) and empty, due dates with arrears, with money short and off the
  table, a request bubble open and closed; the step forms: BangMe at the first
  step (no send button, the hidden number only in `data-number`) and at the
  last, the Bank sending and requesting, MedScan for another Agent, the
  Gladiator with the gladiator linked and nobody to challenge;
- **housing and HQ**: House with and without the HQ discount and with nothing
  of the HQ inside; the HQ App with others' proposals and mine, Morale at
  three, without access, with the Workstation lost, and off;
- **notes**: the list with the markless preview and the checkbox count, the
  open note with checkboxes to tick, the master's read-only one, the empty
  note, the form with the help line;
- **the Shop** while the catalogue builds, with the bar;
- **the Apps**: NCPD in the list, with the file open and empty; StreetWire
  with and without a readable reputation; the calendar in its three faces; the
  master's gigs on the phone, with the tag and without edit buttons; Corp Link
  without a badge and in the four tabs; the Braindance Player full, on a black
  BD (with the check's DV) and empty; Elflines in drop-down creation, in the
  four tabs, in Rank-up at both phases, sick after death, attuned and not, in
  the edit form, empty and first-version;
- **the DLC Apps**: Alex with results from the three sources, at opening with
  categories, recents and the DV scale, and without a database; 4Tify with the
  mark and its HP and with the list of covers; ZPost in the list with the dot,
  in the writing screen, answering a hidden sender (where the number must not
  appear, not even in a field) and with a mail open; Garden in the feed, with
  someone else's post, with the post open and replies, in the composer and
  empty; Patch Pro in the four tabs, with a draft resumed and empty; HusTool
  with the offers and the last outcome, in trouble and without history; Roach
  Race open, closed, racing, finished and with no races; WatchBox off, on with
  an alarm in the log, on and quiet, and on an internal Agent; Big IAAA with
  the data-sent log; Brainwasher mid-cycle and complete; Sentinel with and
  without exposed nodes;
- **the console**: sober (no status bar, header or brand); with an empty
  table and the notice that leads to the table; the bank row open with housing
  and food and the Corporate variant, requests to NPCs at the top of the Bank
  and in the thread; mail in the three screens (list, new message with the
  three steps, open thread, group too) and without NPCs, where there is only
  the form; several NPCs, with the dot and the handset, the form of an existing
  NPC and of the first; the Mail tab with the form, with a mail open and empty;
  the call strip incoming and on the line, with "for Sgt. Ortega"; the calendar
  with a full day, an empty one, a private event and the form born on the
  touched day; gigs in the list, empty, new and in edit; the NCPD file in the
  list, in edit and in creation; Garden's board full and empty; the shard
  library in the list, in edit and empty; Corp Link with the archive in the
  list and in edit and the badges; the HQ tab with a proposal that passes and
  one that does not, and off; active effects with WatchBox to trigger and a
  HusTool trouble to mark done; the session summary full and without a
  session started.

Three extra keys on an entry, and they do not reach the context: `_with` are
pieces of markup that **must** be there (each App's brand class lives there:
if someone removes `app-{{appCurrent}}` from the shell, eight cases fail at
once), `_forbidden` is the list of strings that must not appear in the render
once the `data-number` attributes are stripped (that is how a hidden number
leaked into text is caught) and `_without` are pieces of markup that must not
be there (the save-contact button in a hidden thread, the edit button on a
hidden contact).

## The visual bench

`check.cjs` tests the templates with hand-written contexts: **it does not see
the JavaScript** that builds the contexts. Tested: moving the notifications'
time by a minute inside `_contextHome()` passes it.

`test/bench/bench.mjs` closes that hole. It runs the **real** `agent.js` inside
a fake Foundry (`test/bench/fake-foundry.mjs`), with a table of realistic data
(`test/bench/scenes.mjs`: contacts with eight entries, an archive with missed
and declined calls, a bank log, bought Apps), asks the window for the context
of each main screen and renders it. Then:

- it compares the HTML with `test/visual/<scene>.html`: it covers the
  JavaScript, and does not depend on the machine;
- it takes a 400×720 screenshot and compares it pixel by pixel with
  `test/visual/<scene>-<theme>.png`: it covers the CSS. Every scene in
  `night`, three (`SCENE_IN_EACH_THEME`) in the other five themes too.

No network: the fonts ship with the module (`assets/fonts/`), Font Awesome
comes from its package, and every request is blocked. The clock is frozen (`NOW` in
`fake-foundry.mjs`), animations are off. `npm run bench` runs it;
`--snapshot` rewrites the references. Current renders and diffs land in
`test/bench/output/`, which is not versioned.

**`package.json` says `"type": "module"`, and it must not be removed.**
Foundry loads `agent.js` as an ES module, so in strict mode; without that line
Node reads it as non-strict CommonJS, and an assignment to a never-declared
variable (the kind of thing a move drops along the way) would pass the bench
and break Foundry on load. Inside classes nothing changes (a class body is
always strict), outside it does.

Limits to know:

- **Foundry's stylesheet is not there**, nor its base page rules (font,
  line height, `box-sizing`). Specificity wars (traps 4, 32, 36) only show
  inside Foundry.
- **`_onRender` does not run.** Screenshots show the render before the
  window's JS touches it: the thread is not scrolled to the bottom, the
  stopwatch is stopped, the theme class is set by the bench. To catch a
  regression it is fine; as a photo of how the phone looks, no.
- **Reference screenshots are made on Linux** with the container's Chromium.
  On Windows fonts draw differently: there the PNG comparison must be read,
  not believed. The HTML comparison holds across systems, but times and dates
  go through `toLocale*`, which depends on Node's ICU data: a different Node
  version can change their spacing.
- **Playwright is not a project dependency.** For screenshots:
  `npm install --no-save playwright` and `npx playwright install chromium` (a
  global install is not enough: `require` does not find it). Without it, the
  bench says so and `--only-html` does the HTML check.

**Every scene entry carries `world`.** It is game time, and it is what the
phone shows: an entry without it comes out with a dash in place of the time.
The bench sets `dateZero` to 1970 and `worldTime` to the bench's time, so the
two times match and `withTimeOfWorld()` in `scenes.mjs` derives `world` from
`when`. Whoever adds a source with another name for time adds it there.

**The tour of all views** (`test/bench/tour.mjs`) uses the same fake Foundry
but takes no screenshots: it asks for the context of **every** screen (every
App, the list Apps' forms, Phone's tabs, broken Agent, setup and lock, and each
of the console's fourteen tabs) and compares the HTML with `test/visual/tour/`.
The bench photographs fourteen; the tour is what catches a method moved badly
in a view the bench does not look at. A view that breaks lands in the
reference as `ERRORE ...`: it does not hide, and a move must break it the same
way. Whoever adds an App or a tab adds it to the list in there.

**The transitions** (`test/bench/motion.mjs`, `npm run bench:motion`) are
played for real in Chromium on the bench's pages: `transitions.js` and
`motion.js` run on a stand-in window, and each test swaps the screen part the
way Foundry does. Fifteen checks: the App grows from the tile pressed, the
ghost of "back home" appears and goes away (also when interrupted), a tab
slides only its panel, only a new bubble rises, reduced fades, off and an
in-place update play nothing. Like the screenshots it needs Playwright, so it
is not in `npm test`. It does not judge the feel: that is the manual round.

The fake Foundry answers only the questions `agent.js` asks. If a new function
touches a piece of `game` that is not there, the bench stops with an error
naming it: add it to the fake, do not work around it.

## The pure-function checks

Fourteen files, and none keeps a copy of the code: **they extract the functions
from the module with `vm` and run those**. The text comes from
`check-source.cjs`, which lines up the pieces without imports and exports. A
copy would have drifted from the real code at the first touch, and a test that
passes while the module is broken is worse than no test. The price is that
renaming a function fails the extraction with an explicit error, which is the
right behaviour.

| file | what it tests |
|---|---|
| `check-time.cjs` | the calendar: leap years, months across the year, grids of twenty-five months in a row, the jump to next month repeated twelve times, the two week numbers, entries' game dates. Eighty-two cases, run under `TZ=Pacific/Kiritimati` too; and `timeAdvanced()`, the hook that debits the months: one per first of the month crossed, across the year too, never more than twelve in one jump, nothing for a manual date change, a jump backwards or a GM who is not the postman, the week notice when automatic months are off |
| `check-money.cjs` | the money round in a fake world with an actor and `deltaLedgerProperty()`: charges, refunds, credits on the envelope, subscriptions, that the due dates announced by the Bank are those the month charges, and the fake envelopes: a negative credit, an `apply` on a flag that is not MedScan or with hand-written `changes`, a duel outcome without a challenge, with a challenge written by others or friendly. The postman and the applicant are tested with `isGM` |
| `check-roach.cjs` | Roach Race's engine, deterministic from the seed: four hundred seeds in a row, and for each the race must end, the arrival order be complete and consistent with the times, the network stay within limits (at least four per roach at opening, never more than twelve, still after the start) |
| `check-garden.cjs` | `opGarden()`: who can delete what (your own yes, someone else's no, the master everything), comments under the right post, the comment cap, and that every order done twice returns `null` |
| `check-elflines.cjs` | Elflines' rules against Expansion Pack 1's ready characters: the Sage's and the Warmheart's creation with 50 and 60 points, hit points (40, 30, 50), Rank-up refusing everything the book does not allow, titles, the example stone's name, and that evolving the stone never withdraws a spell already there |
| `check-npc.cjs` | the master's NPCs: the old shape read and rewritten without losing mail, the new NPC born chosen, numbers already taken, that an entry goes only to the NPC it touches (envelope around included), unread and requests per NPC, and that without NPCs a write without a number does not create an empty one |
| `check-hq.cjs` | the Headquarters against the DLC: twelve upgrades at 40, once only, one enhancement (Reduction per bed, Morale up to ten), points not coming back on removal, the lost Workstation (upgraded or not), rent one category down skipping Corp lodgings, Morale levels replacing each other |
| `check-notes.cjs` | note formatting: every mark, hand-written tags coming out escaped, the markless preview, the checkbox count, and that ticking touches only the right line and only if it is still a checkbox |
| `check-backup.cjs` | export: what goes in the file and what does not, who imports what (a player does not touch the master's keys even to remove them, a GM does), keys with the wrong shape skipped, a file from another module or a newer version refused, the gladiator who is not in the world, and the mail archive: both shapes read together without duplicates, conversion keeping the newest, adding that sends only the new entry and removes the oldest, the file staying a list |
| `check-session.cjs` | `summarySession()`: the cut on the start time, incoming and outgoing, the eddies and REP difference only with the snapshot, a call counted once, a double entry counted once; `sessionAutomatic()`, which runs in every client's `ready` hook, for a player, the postman with an old session, the same evening's and none |
| `check-dlc.cjs` | HusTool's offers (three, different, stable, rotating and covering the whole list, past the sixtieth side job too), the history stopping at sixty keeping open trouble, Alex's CitiNet over the three sources and the category filter, recent searches, Big IAAA's log, the HP of the twenty-two covers against the book's table, the DV scale, and the texts in both languages |
| `check-queues.cjs` | queues (`inQueue()`: without, two overlapping writes eat one; with, they run in order, one that fails does not stop the others, different keys run in parallel), the double-click guard (`protectActions()`: one action per window, synchronous ones and `free` ones do not block, an error frees the window), `now()` with and without the server time, batched redraws (`redrawBatched()`: four requests make one redraw, a window closed meanwhile is not redrawn), and who writes the mail archive, on a fake sheet that updates like Foundry (`-=`, one round late): an update with only the new entry, the cut past the limit, two entries together, converting the old shape in one go, `removeFromThread()` |
| `check-motion.cjs` | the decisions behind the parts and the motion: the mode from the setting and the OS, a view read from the context, which transition each pair of views gets (open, close, tab, and every in-place update and dock jump that does not move), which parts a render redraws (a frame redraw takes all), the status bar ignoring the call timer, only new bubbles, the tile transform and its clamp, the keyframes per mode (off nothing, reduced only opacity, full durations, only `transform`/`opacity`, never over 300 ms), the tab direction and panel, `bindOnce()` |
| `check-calls.cjs` | threads and calls, in a fake world with four numbers: a thread named after the contact, an anonymous one hidden everywhere (`numbersHidden()` too), trap 15 (my answer and hang-up do not uncover an anonymous caller), a line in clear from the other end uncovers it, the GM's setting, read marks and a call counted once, a pending envelope read once; groups never hidden, the last member list winning when someone leaves; the current call (an incoming and an outgoing ring expiring on their own, the half-hour ceiling, hang-up, refusal, missed, the last call only, anonymous rings and calling back a hidden thread without the number showing, a group call with people answering and leaving, a group ring expiring for every callee when nobody answers or when the only one who answered leaves); the recents (made, received, missed, one row per call) and the missed-call dot after `callsSeen` |

`check-modules.mjs` does the opposite: it extracts nothing, it **loads the real
module** with fake globals that answer everything. It catches what extractions
do not see: an import of a name a piece does not export, a constant used
before its piece is loaded, a hook that no longer attaches. The syntax check is
done from stdin and as a module: see trap 51.

What `check-modules.mjs` cannot see is a **forgotten import**: the module
loads anyway, and the name is missing only when the function using it runs.
`check-imports.cjs` catches it, passing every piece through ESLint with only the
`no-undef` rule: a name neither declared nor imported, and outside the list of
Foundry and browser globals the module really uses, is a missing import.
ESLint, like Handlebars, comes from `npm install`. Whoever uses a new global
adds it to `GLOBALS` in there.

`check-lint.cjs` runs a dozen more ESLint rules on every JavaScript file of the
repository (`scripts/`, the checks, `test/`): dead code (`no-unused-vars`,
unreachable code), duplicates where the second silently wins (`no-dupe-keys`,
`no-redeclare`) and what a rename does when two names become one
(`no-shadow`, `no-use-before-define` for variables). `no-shadow` is there for a
real bug: the 1b rename turned a default argument into `now = now()`, which
reads the parameter itself, and every client's `ready` hook threw. A caught
error that is not read is written `catch {`.

`check-compat.mjs` tests the functions of `compat.js` with Foundry's v12 and
v13 shapes. The shapes come from Foundry's published documentation: the check
proves the module answers them, not that a real v13 sends them.

`check-wallpaper.cjs` tests what counts as a wallpaper and how an image is
cut. Turning a file into one needs a browser: `npm run bench:wallpaper`.

That is where anything testable without Foundry goes. Pure functions live
outside the windows on purpose: `gridMonth()` was born inside
`_contextCalendar()` and was pulled out of it precisely to be tested.

## Manual tests

They stay outside any automatic check, and are done with **two browsers open on
two different users**, a GM and a player (a dedicated test user, never the GM
account through a public tunnel):

1. **the button**: on a character without an Agent in the inventory it is in
   none of the four places, and appears the instant the item enters the
   inventory, without reloading;
2. **mail**: a message, a call, a mail between two players, and that nothing
   stays in chat;
3. **pending**: the same thing **with the GM disconnected**, then the GM
   comes in and the mail is archived; a transfer made meanwhile arrives once
   only;
4. **election**: with two GMs connected the month's rent is paid once;
5. **hiding**: A hides their number from B, writes to B, then **calls** B and B
   answers (the call is where it used to break). On B's side: no number in the
   thread, on the call display or in contacts, no button to save the contact,
   and the thread stays hidden even after B answered and called back;
6. **motion**: each catalogue entry plays once on navigation and not on
   in-place updates (open an App from its tile, back home, a tab in Phone,
   a message arriving in an open thread, an incoming call, unlock, a tile
   press); "reduced", "off" and the OS reduced-motion preference remove them;
   an App opened and a message arriving within a quarter of a second leaves
   no doubled screen.

Diagnostics in the console inside Foundry:

```js
game.modules.get("cprx-agent").api.diagnostics()
```

It also prints number, elected applicant, messages in transit and the Agent's
state. To give every actor a number in one go:

```js
game.modules.get("cprx-agent").api.assignNumbers()
```
