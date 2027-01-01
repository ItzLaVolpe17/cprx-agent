# cprx-agent: notes for whoever works on this module

A Foundry VTT module that adds a playable Agent to the Cyberpunk RED system:
contacts, jobs, notes, a shop to buy items from the compendiums and an App
Store for Black Chrome's Apps.

Every Agent has a **number**. Messages, calls and the Apps that need two
people go through it: you write another character's number and the two
Agents talk. Bought Apps are not sheets to read any more: each has its own
screen that does something.

Correspondence lives **only inside the Agent**: nothing appears in chat and
nothing stays there. How it gets there, when a player cannot write on another
player's sheet, is explained in `docs/architecture/network.md`.

This file is the index: principles, invariants, traps, checks, who touches
what. The *why* of each domain lives in `docs/architecture/`. The plan of the
refactor, translation and restyling lives in `docs/plan.md`.

## Verified environment

- Foundry VTT **v12**, played on, and tried whole in 12.343 with system 0.92.4,
  a GM and a player, Apps for two included. **v13** tried in build 351 with system
  0.93.3, a GM and a player: the entry points, messages, a call, a purchase,
  the wallpaper, the built-in Apps and the console's tabs. The Apps that need two people
  (arena, Roach Race, Braindance) have not been tried there.
- System `cyberpunk-red-core`: 0.92.4 is the last for v12, 0.93.x is for v13
  only. The one after (0.94) asks for v14, which the module does not support.
- 63 compendiums in the v12 reference install, all under
  `cyberpunk-red-core.*`. From 0.93 only the Core Rulebook is there: the rest
  is in the module `cyberpunk-red-dlc`.
- The UI speaks Italian and English (`lang/it.json`, `lang/en.json`); the
  code, comments, keys and docs are English. Money is written `E$` in both.

## Structure

```
module.json            manifest
scripts/agent.js       the entry point: settings, hooks, the button, the API
scripts/common.js      constants and catalogues: Apps, themes, wallpapers,
                       sounds, the shared helpers (esc, inQueue, now, mix…)
scripts/<domain>.js    one file per domain, thirty-eight: the network (network,
                       npcs, bank, hiding, clock, groups, archive, postman,
                       traffic, zpost, calls, ncpd, cards), the character
                       (character, wallpaper, setup, backup, item, housing, hq, month,
                       corp, reputation, time, gigs, session), the
                       mechanics (effects, arena, blackchrome, dlc, roach,
                       elflines, garden, sentinel, braindance, catalog,
                       data) and motion (the parts and transitions'
                       decisions, pure). The order is in check-source.cjs
scripts/phone.js       the Agent class: life cycle, routing to the views
scripts/phone/         the Agent's methods, one file per view, mounted on
                       the class with mix(); transitions.js plays the
                       motion catalogue
scripts/console.js     the AgentMaster class: life cycle, tabs
scripts/console/       the console's methods, one file per tab
scripts/compat.js      what differs between v12 and v13, behind a function
templates/phone.hbs    the frame part: the phone's body, with an empty place
                       per part
templates/parts/       the Agent's other four parts: status, banner,
                       screen (calls every view), dock
templates/phone/       one partial per view, its whole {{#if}} block
templates/console.hbs  the master's console, fourteen tabs
templates/console/     one partial per console tab
styles/NN-*.css        themes and presentation, eighteen sheets: the number
                       in front is the order of the cascade
lang/it.json           Italian texts
lang/en.json           English texts
check*.cjs, check*.mjs the checks, run outside Foundry (see "Checks")
test/all.mjs           every check in a row: `npm test`
test/partials.cjs      registers the partials for check.cjs, bench and tour
test/snapshots/        snapshots of check.cjs's HTML
test/bench/            the visual bench: fake Foundry, scenes, tour
test/visual/           the bench's references: HTML and screenshots
tools/dictionary.json  the Italian → English map of every name, from 1b
                       (the tools that applied it are in git history)
docs/plan.md           the plan
docs/architecture/     the why of each domain
assets/fonts/          Rajdhani and Share Tech Mono, with their OFL texts
LICENSE                MIT for the code; RTG's setting is not covered
package.json           test tools only: Foundry does not read it
```

`docs/architecture/`:

| file | what it covers |
|---|---|
| `data.md` | every actor flag, every world setting, the mail archive's rules |
| `phone.md` | the Agent window: architecture, parts, motion, who opens what, lock, home, banner, shell and dock, settings, shape of the Apps, App identity |
| `console.md` | the master's console: why it is not an Agent, active effects, the session summary, the master's mail and NPCs |
| `network.md` | messages, Phone, calls, the post office, groups, hidden numbers, who applies consequences, why an envelope is not proof |
| `money.md` | bank, requests, due dates, housing and food, the HQ, reputation |
| `time.md` | calendar, setting the date, game dates, time notices, downtime |
| `notes-gigs.md` | note formatting and the master's gigs |
| `effects.md` | ActiveEffects, the `bonuses.*` keys, the system's flag |
| `apps.md` | what each App does, the DLC, Elflines, ZPost, Garden, Roach Race, Sentinel, Patch Pro, Braindance, Corp Link, the arena, the Shop |
| `setup-backup.md` | first boot, reset, export and import |
| `testing.md` | check.cjs, the bench, the tour, the pure checks, the manual round |

### The pieces of `agent.js`

Up to 0.17.0 the code was one file of almost seventeen thousand lines. In 0.17
it became seven **ES modules**; in Phase 1a the three domain pieces became
thirty-six files, one per domain, and both windows were split per view. Both
times it was a mechanical split: every top-level statement stayed identical,
only the `import`s at the top and the `export`s changed. Phase 1b then
translated every name to English through `tools/dictionary.json`.

The rules:

- **only `agent.js` is in the manifest**: it loads the others with `import`.
  A new piece does not go in `esmodules`, it is imported, and it is added to
  the list in `check-source.cjs`, which refuses to start if `scripts/` holds a
  file it does not know. The order of that list matters for the checks: they
  run the pieces in a row, and a constant must come before whoever uses it at
  top level;
- **imports between pieces are circular**, and that is normal: `postman.js`
  calls functions in `effects.js` and the other way round. It works because
  functions are ready before any piece runs. **Constants are not**: a
  top-level constant computed by calling another piece (`const X =
  fnOfElsewhere()`) can find that piece not loaded yet. Compute it inside a
  function, or put it in the piece that uses it. `check-modules.mjs` catches
  it;
- **an import is read-only**: a top-level `let` is reassigned only in its own
  file (`CATALOG` in `catalog.js`). From outside, go through a function, like
  `api.emptyCatalog()`;
- **one file per domain, not per type**: a new function goes in the file of
  the domain it touches (the bank in `bank.js`, the HQ in `hq.js`), not in a
  helpers file. A domain past a thousand lines is split again.

## Principles and invariants

Each line points to where the reasoning lives.

- **What the system keeps, the Agent reads, it does not copy.** Money is
  `system.wealth`, reputation is `system.reputation`, both ledgers moved with
  `deltaLedgerProperty`. The Bank keeps a log, never a balance (trap 28,
  `money.md`).
- **Flags give permissions and propagation for free.** A player owns their
  character, the GM owns everything, `updateActor` reaches every client. The
  price is that a flag array is rewritten whole, except the mail archive, which
  is an object with one key per entry (`data.md`).
- **A player cannot write on another's sheet.** Everything that crosses the
  table travels as an envelope, delivered by one GM, the postman; consequences
  are applied by one elected client, and that client trusts nothing the
  envelope says (traps 50, 57, `network.md`).
- **Every date shown is the game calendar's.** Entries carry `when` (server
  time, for deadlines) and `world` (`worldTime`, for display) (traps 26, 38,
  42, 59, `time.md`).
- **A hidden number never reaches anything the user reads.** Only
  `data-number` carries it (`network.md`; `check.cjs` enforces it with
  `_forbidden`).
- **Mechanics the book does not quantify stay labels.** Downtime activities,
  sensory filters, most HQ bonuses: the table applies them, the module rolls
  nothing it would have to guess (`time.md`, `apps.md`).
- **Nothing invented.** Apps that do little in the book do little here; flavour
  comes from closed lists and data the module already has. The first Elflines
  and the first HQ were thrown away for this (`apps.md`, `money.md`).
- **Nothing enters the server's folders from the Agent.** No `FilePicker`; the
  only image a player brings is their wallpaper, shrunk in the browser and
  kept on the sheet, in the one shape `wallpaperValid()` accepts (trap 1,
  `phone.md`). Street names are a closed list.
- **The console is not a phone.** It writes the shared archives; the Agent of
  a player reads them and has no writing buttons for them (trap 14,
  `console.md`).
- **Nothing official that is not ours.** No logo, art, trade dress or book
  text of R. Talsorian Games or CD Projekt: names are referenced, rules are
  summarised, the Shop reads the installed system's compendiums and ships
  none of them. The title names the game only in a descriptive subtitle, and
  RTG's disclaimer sits in the manifest and the README; the module is free
  and stays free. The fonts are shipped, nothing is fetched (`check.cjs`
  enforces the disclaimer, the title, the LICENSE and the fetching; README,
  "Legal").
- **The data model is frozen from the end of Phase 1b.** No flag key, setting
  key or entry shape changes without migration code (`data.md`,
  `docs/plan.md`).

## Who opens what

**Without the Agent in the inventory the button does not appear.**
`hasItemAgent()` looks among the actor's items for one whose name contains
`agent`, and `canHaveAgent()` decides who passes. All four entry points are
filtered (floating button, token bar, sheet header, the directory's context
menu) plus a guard in `Agent.open()`, because a macro gets there anyway. The
master is never bound; the world setting `requireItem` (on by default) turns
the whole rule off. The name match is **deliberately wide** (`/agent/i`): the
system translates compendiums with babele, and the item is called `Agent`,
`Agente`, `Agent Interno`, `Internal Agent`, `Interner Agent`… (traps 21, 40).

`openProperAgent()` decides: with a selected token (or a character assigned to
the user) it opens that actor's Agent; without, a GM gets the console
(`AgentMaster`). Details: `phone.md`.

## Known limits

- **The backup's protections do not stop a cheater.** A player writes their
  own sheet's flags with a macro, import or no import (`setup-backup.md`).
- **Buying is not atomic.** Taking money and creating the item are two
  operations: if the second fails the money comes back, but a crash exactly in
  between loses it. Foundry has no transactions.
- Notes have mark-based formatting, not an editor: no images, links or tables.
- Apps are defined in code (`APP_PURCHASABLE`), not in a compendium. Adding one
  is an entry in the object plus its lang keys.
- **Envelopes, while they exist, reach every client.** Foundry filters only
  the rendering, not the transmission. They live an instant, but in that
  instant whoever has the console open sees them. The same holds for hidden
  numbers and the archived mail: it is table privacy, not network privacy.
- **Without a connected GM the mail is not archived.** It works anyway (the
  pending envelopes are read with the archive) but until a GM comes in the
  envelopes stay in the world, invisible.
- **You can write only to numbers that exist**: an actor with a number or one
  of the master's NPCs. Elsewhere: "number does not exist".
- **Old entries drop.** Past `limitThread` (300 by default) the archive cuts
  the oldest: it is not a perpetual log.
- **Two clients writing the same thing together** remain a limit: the queues
  (`inQueue()`) hold for one client only (trap 57).
- **Chat cards paint themselves.** `.cprx-card` does not inherit background
  and text colour: outside the Agent's window Foundry's theme decides them.
- **R. Talsorian can ask for removal at any time.** Its Homebrew Content
  Policy says so for any homebrew, whatever it follows. The module stays
  within it (README, "Legal"), but that is permission, not a licence.
- **Hiding is on the interface, not on the data.** The real number stays in
  the archived entry on the receiver's sheet. `gmSeesHidden` only changes what
  the Agent shows.

## Traps already paid for: do not repeat them

1. **There is no `FilePicker`.** The Agent is not a way to put images into the
   world's folders: the NCPD has no photos for this, and the wallpaper is a file
   read in the browser (`pickFile()`) and written on the sheet, never a path
   you type. Whoever needs Foundry's picker goes through `filePicker()`
   (`compat.js`): in v12 it is declared with `class` and lives in the global
   lexical scope, so `globalThis.FilePicker` is `undefined`; in v13 it moved.
2. **`.agent-screen` is a flex column.** A button with `flex: 1` does not
   widen: it stretches vertically to fill the screen.
3. **`:has(> i:only-child)` does not do what it seems.** Text nodes do not
   count as children, so it matches icon-and-label buttons too. Square buttons
   are marked by hand with `.agent-only-icon`.
4. **Foundry's selectors weigh as much as yours.** At equal specificity its
   stylesheet wins. Button rules go through `.cprx-agent .agent-shell button`
   to gain weight; the outside button's rules use `#cprx-agent-button`. Rules
   whose selector weighs **only** to beat Foundry carry the `/* v12-weight */`
   mark: in v13 Foundry's CSS moves into an `@layer`, unlayered module CSS
   wins at any weight, and those selectors can be lightened the day v12 is dropped (they are found
   with a `grep`). The mark does not go on rules that also weigh to beat
   another module rule (traps 32, 36, 54), nor on declarations restoring a
   Foundry value (`width: auto`). And the module's CSS must **not** go into a
   layer now: in v12 it would lose.
5. **Theme classes work on the root element.** Applying them to a child does
   nothing: the swatches in settings have their own rules (`.swatch-night`
   and the like). Both windows go through `applyThemeTo()`: a new window that
   does not call it stays on the default theme.
6. **`getSceneControlButtons` gets an array in v12** and an object from v13.
   It and the other three hooks that change shape in v13
   (`renderChatMessage`, `getActorDirectoryEntryContext`,
   `getActorSheetHeaderButtons`) live in `scripts/compat.js`, each behind a
   function that hands its user a bare actor or element and attaches the
   right name for the version. Whoever hooks one of these goes through there,
   not `Hooks.on`.
7. **`getIndex({fields})` accepts nested paths.** Subcategories are derived by
   indexing seven candidate fields and picking, per open category, the one that
   produces the most groups. There is no fixed field: the system does not
   document one.
8. **Never attach `rolls` to an envelope.** `ChatMessage`'s `visible` getter
   lets rolls through even with a `whisper`: a pending envelope would end up
   in front of the whole table. Public rolls go through `announce()`, whose
   cards are public on purpose.
9. **Chat cards live outside `.cprx-agent`.** They do not see the theme
   variables, which sit on the window's root: `.cprx-card` carries its own.
10. **A call is closed with a message, and that message may never arrive.**
    Whoever closes the browser mid-call would leave the call screen stuck: the
    half-hour cap in `callCurrent()` cleans up on its own. It holds for every
    state derived from a chain of messages.
11. **The keypad always rereads the field before adding a digit.** Otherwise a
    number typed by hand is wiped by the first key, because `status.dialled`
    does not know it.
12. **The postman delivers last.** In the `createChatMessage` hook the
    envelope's deletion comes after the consequences and after the recipient's
    notice: event order is guaranteed per client, but reading data from `f` (a
    copy of the flags, not the document) is what makes it race-proof.
13. **`updateActor` fires at every message.** The postman rewrites two sheets'
    archives per message, so the "Agent updated" notice is silenced when the
    changes touch only quiet keys (`mail`, `thread`, `readMarks`, `calendar`,
    `housing`, …), otherwise the table drowns in duplicate notices.
14. **The NCPD file is a world setting, not a flag.** Only the GM writes it:
    `writeRecords()` called from a player's client fails silently. So the
    writing buttons live **only** in the console, and the NCPD App inside an
    Agent has none, not even in a GM's hands. In `AgentMaster` the open tab is
    `status.sheet` and the NCPD record being edited is `status.file`: two
    things, two keys, and mixing them opens the form at every tab change.
15. **A call's folded row does not say who called.** `conversations()` keeps
    one row per `idCall`, the one with the most recent state, and the most
    recent event is often mine (answer, close). So that row's `fromName`,
    `from` and `anonymous` are mine. Reading them there uncovered the thread at
    every call: hiding is counted on raw entries, and the bubble's text derives
    the ends from the thread's number (`_textCall()`).
16. **There are two clocks.** The status bar's and the dashboard's big one both
    carry `data-clock`: `_startClock()` writes with `querySelectorAll`. It holds
    for anything updated in the DOM without re-rendering.
17. **The home has no `.agent-screen`.** It has `.agent-glass-pane` (never
    scrolls) and three `.agent-page` (scroll on their own). Whoever looks for
    the scroll container takes `.agent-page.active` and falls back on
    `.agent-screen`.
18. **What the status bar needs goes in `base`.** The bar sits outside every
    `{{#if view…}}` block, so it reads only the common context. And **the bar
    must also sit on top**: the shell has four positioned children covering it
    (wallpaper, veil, glass reflection, sweep), and a static element ends up
    under them even at `z-index: 0`. `.agent-status` carries `position:
    relative; z-index: 11`.
19. **Arrow keys are not the Agent's.** Foundry takes them first (they move the
    selected token) and the Agent stays `ui.activeWindow` after a click on the
    map: an arrow did both things. Every key Foundry uses (arrows, Tab, WASD,
    space) is already taken.
20. **The generic input rule hits checkboxes too.** `.cprx-agent input` gave
    border, background and padding to *any* input. Checkboxes are
    `appearance: none` and become `.agent-toggle`. Whoever adds a new input
    type (`range`, `color`, `file`) meets the same trap.
21. **Compendium names go through babele.** Any comparison on an item's name
    must be tested against `systems/cyberpunk-red-core/babele/`'s tables, not
    the pack: `\bagent\b` looked right and missed "Agente".
22. **The Shop's subcategories are chosen by coverage, not by number of
    groups.** A few cyberware pieces are weapons too and carry
    `system.weaponType`: that field covers ten of eighty, but with ten values
    it won over `system.type`. `axisForCategory()` looks at
    `FIELDS_FAVORITES` first, then picks the field that **covers the most
    items**, discarding whoever covers less than half.
23. **The file picker exists only in the master's console.** The master can
    already upload anywhere in Foundry; from a player's Agent nothing is
    uploaded to the server.
24. **An ActiveEffect with `changes` needs `cyberpunk-red-core`'s flag.**
    Without it `CPRMod` throws and the sheet stops showing **every** effect.
    Go through `flagChangesCpr()` (`effects.md`).
25. **The greeting lives in the boot, not the status bar.** There it was cut
    after three words. `.agent-boot` appears only at the window's first open
    (`_started`), not at every render.
26. **`worldTime` does not start at zero.** In a world where someone touched
    the clock it is in the billions: a week number counted from there is
    5492. Any number derived from `worldTime` and shown is anchored to the
    **calendar** (`time.md`).
27. **Time consequences live in the hook, not the buttons.** `updateWorldTime`
    fires even when a module or a macro moves the clock; and they must pass
    through one GM. Whoever adds a way to move the clock that must **not**
    have consequences passes `JUMP_MANUAL` in the options. When testing by
    hand: `game.time.advance()` is relative and async; two overlapping calls
    both compute from the starting `worldTime`, and the result is not the
    sum.
28. **What the system already keeps, the Agent reads, it does not copy.** A
    copy in the flags gives two truths bound to drift. It holds for anything
    the system already models.
29. **Without a frame nothing is free.** With `window.frame: false` Foundry
    gives no dragging, closing, `bringToFront()` on click or `position:
    absolute`: all four are redone by hand (`_hookDrag()`, the `close` action,
    the `.cprx-agent.cprx-agent-phone` rule). `setPosition()` still works. In
    v13 `bringToFront()` itself returns at once without a frame, and the Agent
    opened under the sheet: `raiseFrameless()` (`compat.js`).
30. **The generic rule hides every checkbox** (`opacity: 0`, `position:
    absolute`, zero width), because checkboxes become toggles. A list to tick
    (group members, the master's recipients) is not a row of switches:
    `.agent-choice input[type="checkbox"]` shows it again, restoring
    `position` and `opacity` too, not only the size.
31. **A calendar cell is a button, and buttons already have rules.**
    `.agent-cal-cell` resets padding and border and starts again. It holds for
    anything drawn with buttons instead of `div`s.
32. **Foundry makes buttons full width, and in a flex container that width
    becomes the basis.** `flex: 0 0 auto` is not enough: write `width: auto`
    too, with a rule weighing at least `.cprx-agent .agent-shell
    button.<class>`.
33. **`overflow-y: auto` turns on the other axis too.** `overflow-x` becomes
    `auto` as well: `.agent-screen` carries `overflow-x: hidden`.
34. **In a flex column a child shrinks below its content.** The bank card
    squashed and cut the figure in half. Cards that must keep their height
    carry `flex: 0 0 auto`; the list under "the pieces that recur in every
    App" in `06-apps.css` is where to add a new one.
35. **The bottom bar's negative margins are not the header's.**
    `.agent-screen` has `1.15rem` of padding at the top and `0.85rem` at the
    bottom; `.agent-tabs-bottom` with `-1.15rem` overflowed by five pixels.
36. **`button.active` is taken.** The generic rule fills any button with that
    class with the accent. On a full-width list row it becomes an unreadable
    band: the HQ upgrade uses `built`. Pick your own word and tint it.
37. **A setup step can be taller than the screen.** `.agent-setup-bottom` is
    `sticky`, otherwise "next" ends up below the fold. Its negative `bottom`
    is trap 35's number.
38. **World time is not a timestamp.** `new Date(worldTime * 1000)` lands in
    1970: the date is the counter **plus** `dateZero`, through `instant()`.
39. **`pay()` does not refund.** It sets the sign itself, so `pay(actor,
    -price)` is a second charge. Use `credit()` with a plus sign.
40. **The wide name rule catches games too.** Compendi Extra has a "Gioco
    Segotari Agent": `isItemAgent()` discards `gioco`/`game`; another false
    positive goes in `NAMES_NOT_AGENT`.
41. **A redraw from outside must not erase what you are typing.** Redraws that
    do not come from a gesture in the window (hooks, settings, timers) go
    through **`refresh()`**, which snapshots text fields, focus and caret in
    `_preRender` and puts them back (`_restoreFields()`) if the screen stayed
    the same (`_keyView`). Gestures inside the window still use `render()`.
    The console has its own `refresh()`, which also keeps the recipients'
    ticks. And `refresh()` waits `DELAY_REFRESH` (60 ms) and batches the
    requests arriving meanwhile (`redrawBatched()`): one envelope fired four
    hooks in a row.
42. **`when` is not shown.** It is real time; the Agent shows game time from
    `world`, through `moment()`. A new entry carries both.
43. **Foundry centres every button's content.** In a column of entries of
    different lengths every icon started elsewhere. The console's entries are
    a grid (`grid-template-columns: 1.25rem 1fr`, `justify-items: start`).
    Screenshots outside Foundry do not show it unless Foundry's button rule is
    added by hand.
44. **Letter spacing moves an icon too.** `letter-spacing` is added *after*
    each character, the icon's glyph included. Measuring boxes does not see
    it: measure the lit pixels. On the bubble the icon is centred with a grid,
    at zero spacing.
45. **An empty `<span>` inside text has no size.** `.agent-dot` carries
    `display: inline-block`.
46. **`margin: 0 auto` in a flex column shrinks the element to its content.**
    The keypad shrank to 99 pixels. Write `width: 100%` too, and give the
    keys their own width instead of Foundry's.
47. **`[name="x"]` on a radio group returns the first, chosen or not.** Read
    `[name="x"]:checked`. A radio also falls under trap 20.
48. **A fixed-size spacer centres nothing.** The call row is the keypad's
    same three-column grid (`.agent-call-row`). Measure the green key's centre
    against the "2"'s centre, not by eye.
49. **Two full buttons side by side in `.agent-form-actions` leave the
    screen.** With a command and "Cancel", stack them (`.agent-elo-actions`),
    command on top.
50. **The elected client must not trust the envelope.** It writes on a sheet
    the sender does not own, so everything read from the envelope (amounts,
    flag names, an effect's `changes`, who lost) is checked against the App's
    rules, not run (`network.md`).
51. **`node --check` does not check an ES module.** On a `.js` with `import`
    and `export` it exits 0 even with a syntax error (Node 22). Check from
    stdin as a module: `node --input-type=module --check < file`.
52. **Triple braces only on HTML the module built.** `{{{ }}}` escapes
    nothing. Today only the open note uses it (`{{{note.html}}}`), and that
    HTML comes from `formatNote()`, which passes every line through `esc()`
    **before** adding its tags. Escape, then format, never the other way.
53. **`sticky` stops inside the container's padding.** The header with `top:
    0` sat eighteen pixels below the screen's edge: `top` is negative as much
    as the padding (`-1.15rem`).
54. **Focus is drawn inside the button.** With a positive `outline-offset`
    the outline is clipped by any `overflow` container. The rule is
    `.cprx-agent.cprx-agent :is(button, summary, a,
    [tabindex]):focus-visible`, with `outline-offset: -2px` and double weight.
    **Tab navigation is not a goal**: in Foundry v12 Tab is its own shortcut
    and it takes it before the browser. Stealing it would be worse.
55. **`render(true)` does not bring the window to the front.** Opened from the
    character sheet, the Agent ended up under it. Both windows open with
    `front(window.render(true), window)` (`common.js`), which waits for the
    draw, restores it if minimised and calls `bringToFront()`.
56. **On Retina tiny text looks readable.** The minimum is **0.625rem (10
    pixels)**, and `check.cjs` enforces it on the stylesheet. The only
    exception is the letters under the keypad's digits, which are decoration.
57. **Reading, changing and rewriting are three steps.** Two overlapping
    rounds both read the old version, and the last to write erases the other.
    Every such round goes through `inQueue(key, job)` (`common.js`):
    `"postman"` for deliveries, `"npc"` for `editDataMaster()`, `"garden"`,
    `"roach"`, `notices:<id>`, `credit:<id>`, `thread:<id>`. **The read goes
    inside the queued job**, not before. And a queued job never waits for
    another job with the same key (they would wait forever): that is why
    `deliver()` writes NPCs with `editDataMaster()` and not
    `writeIdentityMaster()`. The queue holds for one client only.
58. **A double click does twice what the first did.** ApplicationV2 does not
    disable the button while the action awaits the server. Every action of
    both windows goes through `protectActions()`: while an awaiting action has
    not finished, clicks on the same window drop. Actions waiting on a system
    window that can close silently (the browser's file picker, the
    FilePicker) stay out (`free`). Whoever calls a handler from outside (Enter
    in the thread) goes through `this.options.actions.<name>`.
59. **One client's time is not another's, and the server's is not a date.**
    Every real time goes through `now()`. `game.time.serverTime` is shared,
    but in v12 it counts the milliseconds since the server started and
    restarts from zero: used raw (0.19.1–0.22.0) it put new calls before old
    ones after every restart, and the call died at once. `now()` reads it on
    top of `clockBase`, the date the GM writes once per server run
    (`anchorClock()`); without an anchor, or one off by more than five
    minutes, the computer's time. Entries from 0.19.1–0.22.0 carry those
    small numbers in `when`: they sort before everything new, and the
    display reads `world`.
60. **A new view is a partial, and Foundry does not find it alone.** Views
    live in `templates/phone/` and `templates/console/`, and the shell calls
    them with `{{> "modules/cprx-agent/templates/..."}}` at **column zero**: a
    partial called with leading spaces is indented line by line, and the
    render changes. Foundry cannot read a folder, so the file also goes in
    `PARTIALS` (`common.js`); `check.cjs` checks the list and the files match.
    The windows await `loadPartials()` in `_preRender`.
61. **The stylesheet is split, and the order of the files is the cascade.**
    Foundry loads them in the order of `styles` in `module.json`, and at equal
    weight the later rule wins: moving a block to an earlier or later file can
    change who wins (traps 4, 32, 36). The number in front of the name is the
    order, and `check.cjs` checks the manifest lists them all, in order. The
    fonts' `@font-face` blocks stay at the top of `01-base.css`.
62. **A part is redrawn only when its signature changes.** The Agent's
    status bar, banner and dock are redrawn when `partSignatures()`
    (`motion.js`) sees a change. Something new they show goes in their
    signature, or it goes stale on screen. The screen is redrawn every time.
63. **A part that survives renders keeps its listeners.** Frame, status,
    banner and dock are not rebuilt at every render: a listener added on
    them in `_onRender` piles up, and one click fires N times. Go through
    `bindOnce()` (`common.js`).
64. **A frame redraw takes every part with it.** The frame holds the empty
    places the parts go into; redrawing it empties them. `partsToRender()`
    redraws all five when the frame changes, and a first render — a window
    opened again included — draws everything. What the view decides on the
    shell (App class, brand, wallpaper) is written by `_syncShell()`, not by
    redrawing the frame.
65. **Motion goes through the catalogue and the mode.** Only `transform` and
    `opacity` animate, nothing over 300 ms but the ambient loops, no hover
    moves (`check.cjs` scans every sheet). The transitions ask
    `keyframesFor()`, which knows reduced and off; CSS animations are
    stopped by the mode classes in `10-accessibility.css`, the module's only
    `!important`. A new animation is a catalogue entry in `docs/plan.md`
    first.
66. **v13 gives buttons a size of its own.** `height` and `min-height` are
    fixed, the content is centred with flex and nothing is full width any
    more: list rows were cut in half and the wallpaper tiles shrank to the
    icon. The zero-weight `:where()` block at the top of `01-base.css` puts
    v12's conditions back. In v12 it loses to Foundry and changes nothing. A
    button outside both windows needs its own `min-height: 0`.

## How to extend

- **A new list App** (like contacts or notes): an entry in `APP`
  (`common.js`) with its `fields`. List, form, saving and deleting are
  generic. Field types are `text`, `number`, `textarea`, `select` and `check`;
  a field with `number: true` is normalised on save; with `contactable` the
  entry gets the call and write buttons in the list.
- **A new App's identity:** a `.cprx-agent .agent-shell.app-<key>` block in
  `styles/06-apps.css` with `--app-tint` and `--app-on-tint`, the key in the
  list of brand Apps that redefine `--agent-accent`, and its brand line:
  the key in `APP_BRANDS` (`common.js`) and `CPRX.Brand_<key>` in both lang
  files. Without that block the App follows the theme.
- **A new purchasable App:** an entry in `APP_PURCHASABLE` (`common.js`) with
  maker, price, availability, icon and description key, plus
  `CPRX.AppName_<key>` in both lang files. If you also give it
  `view: "name"`, four more things: a file `scripts/phone/name.js` with
  `_contextName()` in `methods` and the handlers in `actions`, its row in
  `VIEWS` (`phone.js`), the matching row in `_prepareContext`'s `switch`, and
  a partial `templates/phone/name.hbs` with the `{{#if viewName}}` block,
  called from the shell and listed in `PARTIALS`. And an entry in the tour
  (`test/bench/tour.mjs`) and in `check.cjs`.
- **A new traffic type:** an entry in `TYPE` (`common.js`), and the decision
  whether it goes in `TYPES_TO_ARCHIVE` (stays in the archive) or is a service
  order that is consumed. Then a `case` in `cardChat()` (`cards.js`) and the
  reading in whoever consumes it. If it must touch someone else's sheet, it
  goes through `apply: { target, flag, value }`, and the flag is added to
  `remoteAllowed()`, which rebuilds value and effect from the App's rules
  instead of trusting the envelope.
- **A new animation:** first a line in the catalogue (`docs/plan.md`,
  "Phase 2"), then a kind in `keyframesFor()` (`motion.js`) with its reduced
  and off answers and a test in `check-motion.cjs`, played from
  `transitions.js`; or, for a CSS loop, its keyframe name in `AMBIENT`
  (`check.cjs`). Nothing outside the catalogue moves.
- **A new theme:** a variables block in `styles/01-base.css` under
  `.theme-<name>`, an entry in `THEMES` (`common.js`), a `.swatch-<name>` rule
  for the colour in settings. `--agent-second` and `--agent-critical` sit in
  the base block; a theme redefines them only with reason. `acid` is the only
  one that carries its own typography.
- **A new App state on the sheet:** add it to the console's
  `_contextStates()` and to the allow-list of `_onRevokeStatus()`.
- **A function used by another piece:** `export` in front, and the `import`
  in the piece that uses it. A forgotten export is caught by
  `check-modules.mjs`, a forgotten import by `check-imports.cjs`.
- **A new global** (Foundry or browser): add it to `GLOBALS` in
  `check-imports.cjs`.

## Checks before handing in a change

```bash
npm install
```

```bash
npm test
```

`npm test` (`test/all.mjs`) runs, in order, and stops at the first failure:

```bash
for f in scripts/*.js scripts/*/*.js; do node --input-type=module --check < "$f"; done
node check-modules.mjs
node check-imports.cjs
node check-lint.cjs
node check.cjs
node check-time.cjs
node check-money.cjs
node check-roach.cjs
node check-garden.cjs
node check-elflines.cjs
node check-npc.cjs
node check-hq.cjs
node check-notes.cjs
node check-backup.cjs
node check-session.cjs
node check-dlc.cjs
node check-queues.cjs
node check-calls.cjs
node check-motion.cjs
node check-compat.mjs
node check-wallpaper.cjs
node test/bench/bench.mjs --only-html
node test/bench/tour.mjs
```

plus the JSON parse of `module.json` and both lang files. The bench's
screenshots (`npm run bench`), the transitions played in Chromium (`npm run
bench:motion`) and the wallpaper made from real files (`npm run
bench:wallpaper`) need Playwright and run separately.

- A deliberate template change goes with `node check.cjs --snapshot` (or `npm
  run snapshot`) in the same commit; the bench and the tour take
  `--snapshot` too. The difference reads in the diff.
- Whoever adds a check file adds it to `test/all.mjs`, otherwise the release
  workflow does not run it.
- The release workflow starts only from `main`, when `version` changes in
  `module.json`, and runs `npm test` with Node `22.23.5`.

What each check covers, the bench's limits and the manual round with two
browsers: `docs/architecture/testing.md`.

Diagnostics in Foundry's console:

```js
game.modules.get("cprx-agent").api.diagnostics()
```
