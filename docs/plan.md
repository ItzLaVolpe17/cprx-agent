# cprx-agent — plan

Status: Phases 0, 1a, 1b and 1c done and released (`0.21.1`, manual round passed); Phase 2 done (`0.22.0` released; `0.22.1` fixes the clock and the motion default, `0.22.2` makes the module publishable, `0.22.3` aligns the HQ to the DLC; manual round pending). Written 2026-12-18 at the end of a design interview
(50 questions, answers recorded in the decision log at the bottom).

**Correction, same day.** The interview and the first Phase 0 were done on
`main` at `0.9.3`, which turned out to be four months behind: every release
from `0.9.3` to `0.19.3` had shipped from the branch
`claude/wizardly-galileo-6ujan8`, never merged back. That branch is now merged
into `main`, Phase 0 has been redone on top of it, and section 1 describes
`0.19.3`. The decisions in the log still stand; where a fact behind one
changed, the section says so.

This plan is in English because the project is moving to English (see Phase 1b).
`CLAUDE.md` is still in Italian until Phase 1b translates it.

---

## 1. Where we start from

Facts checked on the repository at version `0.19.3`, not estimates:

| | |
|---|---|
| `scripts/` | already split by domain at `0.17.0`: `agent.js` (entry, 890 lines), `comune.js` (835), `personaggio.js` (1,746), `rete.js` (1,857), `meccaniche.js` (2,040), `master.js` (3,359), `finestra.js` (**8,087**) |
| class `Agent` | the whole of `finestra.js` |
| class `AgentMaster` | the whole of `master.js` |
| `templates/phone.hbs` | 4,953 lines, one `{{#if}}` block per view |
| `templates/console.hbs` | 1,916 lines |
| `styles/agent.css` | 7,950 lines |
| `render()` calls | **252** (168 in the Agent, 83 in the console, 1 in `comune.js`). Both windows still have **one PART**; `ridisegnoRaccolto()` already folds bursts of redraws into one |
| `verifica.cjs` | **204** cases, each compared with its HTML snapshot |
| pure-logic tests | twelve `verifica-*.cjs` files that extract the real functions with `vm`, plus `verifica-moduli.mjs` (loads the module) and `verifica-import.cjs` (ESLint `no-undef`) |
| release | `.github/workflows/release.yml`: raising `version` in `module.json` publishes, after `npm test` passes |
| Foundry API | already `ApplicationV2`, `DialogV2`, `foundry.utils.*`: the expensive part of a v13 migration is done |

The note in the original request said "`finestra.js` has more than 8000
lines". On `0.19.3` that is exactly right. The first version of this plan said
the file did not exist, because it was read on the stale `main`.

The Claude Design prototype "Agent Phone Cyberpunk"
(https://claude.ai/artifact/NN27MSikMVKQKa9DMvWcip#artboard-5136188d4f45) is
**no longer the visual reference**: the module has moved too far from it. It is
kept here as history only.

---

## 2. Goals

1. **Readable code.** No single file anyone has to scroll for minutes. Each
   domain and each App lives in its own file, with its template and its CSS
   next to it.
2. **English everywhere.** Identifiers, files, CSS classes, actions, language
   keys, stored keys, API, documentation, commit messages. The audience is
   global, and the only world using the module today is an almost empty test
   campaign — this is the last moment the rename costs nothing.
3. **Motion that says where you went.** A closed catalogue of transitions,
   not decoration.
4. **Nicer to use** on the six main screens, judged against the visual
   language already written in `CLAUDE.md` ("La forma delle App"), not against
   a new taste.
5. **Ready for Foundry v13**, without migrating to it yet.

## 3. Non-goals

- Migrating to Foundry v13. `compatibility.maximum` stays at 12. (Done after 0.22.3: the module runs on v12 and v13.)
- Sounds and vibration. "Nicer to use" means sight and motion only.
- Hand-tuning the five non-default themes. They must not break; only `notte`
  is polished.
- Beautifying the GM console. It is split and translated like the rest, and
  left as it looks.
- New features during Phases 0–1. The three new things in Phase 3 are listed
  there and nowhere else.
- A bundler or build step. Foundry v12 loads native ES modules.
- Prettier or any whole-file reformatting: it would destroy `git blame`, and
  the history of *why* is what this project documents best.

---

## 4. What must not be touched

These hold in every phase unless the phase says otherwise.

**Data and API**
- Until Phase 1b: no flag key, setting key, shape of a `filo` entry, or public
  API name changes.
- In Phase 1b, and only there, all of them are translated (see Phase 1b).
- **From the end of Phase 1b onwards they are frozen for real.** After `1.0.0`
  a rename means writing a migration.
- The module id `cprx-agent` and the flag namespace never change.

**Design rules from `CLAUDE.md` that the refactor must preserve**
- The Bank keeps no second balance; reputation is read from the system's
  ledger. Anything the system already models is read, never copied.
- No `FilePicker` inside the Agent. The wallpaper is the player's own file, kept on the sheet (from after 0.22.3; before, a closed list).
- The postal system: hidden `ChatMessage` envelopes, one elected postman GM,
  envelopes deleted after delivery, held mail read together with the archive.
- One elected client applies effects on another sheet (`applicanteDi` /
  `toccaAMe`).
- Number hiding: a hidden number never appears in anything the user reads.
  Searches never look at numbers.
- Time consequences run in the `updateWorldTime` hook, through one GM only, and
  manual date jumps pass the manual-jump option.
- Every one of the "Trappole già pagate" stays valid. The CSS weight hacks for
  v12 are **marked, not removed** (see Phase 1a).

**Process**
- Each phase ends with the manual test round in section 10 before it is merged.
- Bugs found during Phases 1–2 are **not fixed on the spot** (section 9).

---

## 5. Phases

The order is fixed. A phase starts only when the previous one is merged.

### Phase 0 — Safety net *(done)*

Nothing in the module changes. Everything here is test tooling.

What was built, and where it differs from the list below: snapshots are in
`test/istantanee/` (204 cases), the bench is `test/banco/` with references in
`test/visivo/` (14 scenes, every scene in `notte`, three scenes in all six
themes), and `npm test` (`test/tutto.mjs`) runs every check in a row. The
release workflow runs the same `npm test` on the same Node (`22.23.5`), so a
version that breaks a snapshot cannot ship. The bench imports the real
`agent.js`: a JavaScript change that `verifica.cjs` cannot see makes it fail,
and so does one line of CSS.

1. **Handlebars without Foundry.** A `package.json` with `handlebars@4.7.8` as a
   devDependency (the version that renders all 127 cases today).
   `verifica.cjs` requires `handlebars` normally; an environment variable can
   still point to Foundry's copy. The Windows path stays only as a last
   fallback.
2. **HTML snapshots.** `verifica.cjs` writes the rendered HTML of every case to
   `test/snapshots/`, and a compare mode fails on any difference. These are the
   reference for Phase 1.
3. **Visual bench.** `verifica.cjs`'s mock data only lights the blocks up — the
   renders come out almost empty and are useless as visual reference. The bench
   needs **realistic fixtures** for the six main screens: an 8-entry contact
   list, a 20-message thread with own and other bubbles, notifications of every
   kind, a bank log, an App Store with 10 apps, an incoming and an active call.
   - Rendered at **400×720** (the window's real size) with the real
     `agent.css`, Font Awesome from a local devDependency, in **all six
     themes**.
   - Screenshots with Playwright into `test/visual/`.
   - Limit to know: the bench has no Foundry core CSS, so it cannot see the
     specificity wars of traps 4, 32 and 36. Foundry itself remains the
     final check (section 10).

**Done when:** `node verifica.cjs` runs on any machine, snapshots and
screenshots are committed, and `node --check`, the JSON check and
`verifica-tempo.cjs` still pass.

### Phase 1a — Move (Italian names, identical behaviour)

Mechanical moves only. Code stays the same line for line apart from imports
and exports.

**JavaScript**
- `module.json` keeps one entry, `scripts/agent.js`, which imports the rest
  as native ES modules. **Already true on `0.19.3`**, and so is the split by
  domain: what is left are the two window classes, `finestra.js` (8,087 lines)
  and `master.js` (3,359), and the pieces that are still over ~1,000 lines.
- Split by **domain**, plus **one file per App**. Target (the domain files
  exist under other names; renaming them is Phase 1b, not 1a):

  ```
  scripts/
    agent.js            entry: imports, hooks, api
    compat.js           every v12/v13 difference, see below
    nucleo.js           MODULO, esc, suona, settings registration
    rete/               numbers, envelopes and postman, thread, conversations,
                        calls, groups, number hiding
    banca.js  tempo.js  casa.js  corp.js  reputazione.js  effetti.js
    arena.js  catalogo.js  setup.js  app.js (APP, APP_ACQUISTABILI, owned/installed)
    finestra/agent.js   the Agent window: a shell that dispatches
    finestra/viste/     one file per view: its context and its actions
    master/console.js   the GM console shell
    master/schede/      one file per console tab
  ```

- The private methods `#contestoX()` / `#onX()` cannot leave the class as they
  are: they become functions that receive the window as an argument. The `#`
  privacy is lost on purpose — today it protects a file nobody can read.

**Templates.** `agent.hbs` becomes a shell plus one partial per view
(`templates/viste/<view>.hbs`); `master.hbs` becomes a shell plus one partial
per tab. Partials load through
`foundry.applications.handlebars?.loadTemplates ?? loadTemplates`.

**CSS.** `agent.css` becomes several files listed in `module.json`, **in the
same cascade order as today**: base and variables, themes, recurring pieces,
home, one file per App, GM console. The order is part of the behaviour: half
the traps are specificity fights.

**Preparing for v13** (no migration, just isolation):
- The four v13-sensitive hooks move into `scripts/compat.js`, each behind a
  function that normalises its argument:
  - `getSceneControlButtons` — array in v12, object (with `tools` as an object)
    in v13;
  - `renderChatMessage` — replaced by `renderChatMessageHTML` in v13;
  - `getActorDirectoryEntryContext` — uses jQuery (`li.data(...)`), becomes
    `getActorContextOptions` with an `HTMLElement` in v13;
  - `getActorSheetHeaderButtons` — only works while the system's sheet is
    AppV1; depends on what `cyberpunk-red-core` does in v13.
- No new use of any API deprecated in v13.
- Every CSS rule that exists only to beat Foundry's specificity gets the
  marker comment `/* v12-weight */` (`/* v12-peso */` before Phase 1b). In v13
  Foundry's CSS moves into `@layer`, unlayered module CSS wins regardless of
  specificity, and those rules can go — found with one `grep`. **Do not** move
  the module's CSS into a layer now: in v12 it would lose to Foundry.

**Rules**
- One commit per domain or App moved; every commit has **zero snapshot
  differences** and an unchanged visual bench.
- Feature freeze from the start of Phase 0 to the end of Phase 1.
- Guideline, not a gate: aim for files under ~600 lines; a file above ~1000
  is a sign it should be split again.

**Done when:** `agent.js` is an entry point, every view has its own JS,
template and CSS file, snapshots are identical to Phase 0, and the manual
round passes.

**Where 1a ended up** (branch `claude/nice-babbage-t1j88q`):
- every view has its own JS file (`scripts/finestra/`, `scripts/master/`) and
  its own template partial (`templates/agent/`, `templates/master/`); the
  three domain pieces became 36 flat files, one per domain, with Italian
  names (1b renames them, and may group them into folders);
- the private `#name` members became `_name` (needed to mount them from other
  files with `mescola()`);
- **CSS is split in 18 contiguous files in cascade order, not one per view.**
  A view's rules are spread over several sections, and gathering them would
  reorder the cascade — a behaviour change the bench can't fully prove, since
  it screenshots 14 scenes, not every view. Left for a phase that is allowed
  to change rendering, with screenshots of every view first;
- `compat.js` holds the four v13-sensitive hooks; `/* v12-peso */` marks the
  11 rules whose selector weighs only to beat Foundry;
- snapshots (204), bench HTML (14 scenes), screenshots (29) and the new giro
  of every view (64) are identical; the manual round in Foundry is still to
  do, and it is the only check of partials loading through Foundry's
  `loadTemplates`.

### Phase 1b — Translate to English

Everything, now that the files are small:

- **Translated:** JS identifiers, file and folder names, CSS classes,
  `data-action` names, language keys, comments, **flag keys**, **setting
  keys**, **public API names**, `CLAUDE.md` and the architecture docs (and this
  plan's remaining Italian references).
- **Not translated:** the module id and flag namespace `cprx-agent`; the regexes
  that match item names coming from babele (`/agent/i`, `intern|impiant|wewn`,
  and similar) because they match what the table sees, not our code.
- **No migration code.** There are no worlds to protect. On the test world:
  reset the test Agents, reassign numbers with the translated
  `assegnaNumeri()`, accept that the shared archives (NCPD, Ziggurat, Corp
  archive, braindance library, Garden, calendar) restart empty, and update any
  personal macro that calls the API. No aliases for the old API names.
- **How it is checked:** a **rename dictionary** (Italian → English, one file)
  is applied step by step, and the Phase 0 reference snapshots are passed
  through the same dictionary before comparing. "Zero differences" stays a
  real check.
- Brand marks (`--app-marchio`) and App names move to the language files: today
  they are hard-coded in CSS and show Italian inside the English UI.
- From this phase on, commit messages are in English. Past history stays as it
  is.
- `CLAUDE.md` is restructured at the same time: it stays the index (principles,
  invariants, traps, checks, who touches what — about 400 lines), and the
  *why* of each domain moves to `docs/architecture/<domain>.md`, next to the
  code it describes. **All the traps stay in `CLAUDE.md`.**

**Execution order** (one commit per step; each step renames code and the
reference files through the same dictionary, so "zero differences" stays a
real check; the dictionary is `tools/dictionary.json`, one section per step):

1. file and folder names — `scripts/`, `templates/`, `styles/`
   (`finestra` → `phone`, `master` → `console`, domain files in English);
2. language keys (`CPRX.*`), in both language files and every reference;
3. CSS classes (`agent-*` and the other module prefixes);
4. `data-action` names;
5. flag keys, setting keys, JS identifiers, object keys, template context
   keys, App keys and every other data key — one step, because they are
   the same strings (an App key is also the flag that holds its entries,
   and a lang key or CSS class carries it); done by one name dictionary
   applied to every token in every role, with Foundry and system API names
   excluded;
6. (merged into 5);
7. test files and folders (`verifica*` → `check*`, `test/banco` → `test/bench`…);
8. comments, in JS, templates and CSS (by hand: no test sees them);
9. `CLAUDE.md` restructured, `docs/architecture/`, brand marks to the
   language files.

Steps 1–7 are mechanical and tool-checked; 8–9 are translation and are
reviewed by reading. Between steps the code mixes languages: that is expected
and lasts only until the phase ends.

**Done when:** no Italian identifier, key or comment is left outside the
language file `it.json` and the babele regexes, snapshots match through the
dictionary, the test world works after the reset, and the manual round passes.
**From here the data model is frozen.**

**Where 1b stands** (branch `claude/nice-babbage-t1j88q`): steps 1–9 are
done in code. Files, lang keys, CSS classes, actions, names and stored keys,
test files and comments are English; the App brand lines and the App names
moved into the lang files (`CPRX.Brand_<key>`, `CPRX.AppName_<key>`);
`CLAUDE.md` is an English index and the per-domain reasoning lives in
`docs/architecture/`. Stored keys changed (settings such as `requireItem`,
`repPublic`, `buttonSpot`; flags such as `callsSeen`; fields such as the HQ's `hqPoints`), so **the
test world must be reset** before the manual round. Still to do: the
fresh-eyes review of the whole phase, the reset, and the manual round in
Foundry with a dedicated test user. *Update:* all done; released as
`0.21.0`, manual round passed.

### Phase 1c — Clean up

Behaviour-neutral, separate from moving and translating so that a changed
snapshot always has one cause.

- Dead code, duplicated logic, leftover helpers.
- ESLint beyond what `check-imports.cjs` already does (`no-undef`):
  `no-unused-vars` and few others.
- **Tests for the riskiest pure logic**, in the style of `check-time.cjs` —
  the real functions imported, never a copy, with a minimal fake `game`:
  - conversations and number hiding (trap 15 is where it broke before);
  - current call state and the 30-minute ceiling;
  - recent calls and missed calls;
  - group members and leaving a group;
  - months crossed by a time jump.

**Done when:** ESLint is clean, the new tests pass, snapshots are unchanged,
and the manual round passes. Release `0.21.1` — no visible change.

**Where 1c stands** (branch `claude/nice-babbage-t1j88q`): done in code.
The Italian left over from 1b is gone (CSS classes, lang keys, identifiers,
console and test messages, form field names). `check-lint.cjs` runs a dozen
ESLint rules on every JavaScript file and is clean; the dead code it found
is removed, and so are the one-shot 1b rename tools (`tools/dictionary.json`
stays). New tests: `check-calls.cjs` (threads, hiding, groups, the current
call, recents and missed calls) and `timeAdvanced()` in `check-time.cjs`.
Snapshots changed only by renamed names. **Two deviations from "no visible
change"**, both bugs found by the new checks and listed in section 9: the
`ready` hook stopping at `sessionAutomatic()` (a 1b regression, in `0.21.0`)
and an unanswered ring that never expired on the receiver's phone (older).
The manual round must include a call left unanswered until it expires, and a
GM login with mail held while no GM was connected. *Update:* released as
`0.21.1`; manual round passed, those checks and the group ring included.

### Phase 2 — Rendering and motion

**Rendering.** The Agent window goes from one PART to four:

| part | contains |
|---|---|
| `status` | status bar, clock |
| `screen` | the current view |
| `dock` | the dock |
| `banner` | the notification strip |

- Navigating redraws only `screen`. The clock, call timer and strip are no
  longer recreated on every click (trap 16 becomes less fragile).
- The 252 `render()` calls are sorted into two kinds: **changes view**
  (animates) and **updates in place** (does not animate). The window knows the
  previous view and the next one, and picks the transition from the pair.
- No DOM-diffing library (morphdom or similar): it would be the module's first
  external runtime dependency.

**The motion catalogue — closed.** Only `transform` and `opacity` animate.
Transitions stay **at or under 300 ms**.

| moment | motion |
|---|---|
| open an App | grows from its tile, ~220 ms, ease-out |
| back to home | the reverse, ~180 ms |
| switch tab inside an App (Phone, Corp Link, Patch Pro) | slides sideways, ~180 ms |
| new bubble in a thread | only the new one rises and fades in, ~160 ms |
| incoming call | the initials circle pulses (the one loop allowed here) |
| unlock | already exists; brought under 300 ms |
| notification strip | already exists |
| app tile press | short press-down before opening |

**Not animated:** lists cascading in on every redraw, bank figures counting up,
hover effects beyond a colour change, anything over 300 ms.

The ambient loops that exist today (status light pulse, scan sweep, boot bar)
are reviewed in this phase: they stay only if they obey the motion setting
below.

**Reduced motion.**
- `prefers-reduced-motion` from the OS is respected for **every** animation
  (today it covers only some).
- A new client setting `animations`: full / reduced / off, default full. It
  also helps players on slow machines.
- *Update 0.22.1:* the default became "system", which follows the OS; an
  explicit full / reduced / off wins over it. A PC with Windows' "Animation
  effects" off had no way to see the catalogue.

**Done when:** every catalogue entry works in Foundry, reduced and off modes
remove them, nothing animates on an in-place update, and the manual round
passes. Release `0.22.0`.

*Update (2026-12-20):* done. Five parts, not four: a static `frame` carries the
four the spec names, because they sit inside the shell's markup. The 252
`render()` calls are not labelled: the pair of views decides
(`pickTransition()`), and the same view redrawn is an in-place update.
"Reduced" keeps a 150 ms opacity fade, "off" removes everything. The tab
panel is found by its position next to the tab bar, because the tab blocks
are flex children of the screen. The rest of the catalogue as written; the
transitions are also played in Chromium by `test/bench/motion.mjs`. Plan:
`docs/superpowers/plans/2026-12-19-phase-2-rendering-motion.md`.

### Phase 3 — Nicer to use

The canon is the visual language already in `CLAUDE.md`: panel with accent bar
and hairline, dashed separators in the App's tint, the cut corner, **one
`.agent-cta` per view**, tinted (not filled) pills, a dot (not a counter) for
unread. "Nicer" means, in this order:

1. **Coherence** — every main screen follows the canon where it does not today.
2. **Hierarchy and density** — the main thing on a screen is obvious; no
   overlapping text, no meaningless empty blocks.
3. **States** — empty, first use and error are designed, not left blank.
4. **Motion** — Phase 2.

No new visual language. The per-screen criteria are in section 7. Every change
is shown as a before/after pair from the visual bench, on the `notte` theme;
the other five themes are checked for breakage only.

**Done when:** every criterion in section 7 is met or explicitly dropped with a
reason, the "found on the way" list is closed, and the manual round passes.
Release `1.0.0`.

---

## 6. Cross-cutting decisions

- **Dock:** hidden in Apps that have their own bottom tab bar (Phone, Corp
  Link, Patch Pro — the final list is every view with a bottom tab bar). It
  stays everywhere else, because jumping between Apps in one click is useful at
  the table. It stays hidden, as today, on lock, call, destroyed Agent and
  setup.
- **Currency:** **E$** in every language, taken from the language files,
  always with a thousands separator, never `€$`, never `-0`. Note: the English
  Cyberpunk RED rulebook writes "eb"; E$ is a deliberate consistency choice of
  this module.
- **Scrollbars:** thin, in the App's tint, set with `scrollbar-color` and
  `scrollbar-width` as well as `::-webkit-scrollbar` (Foundry sets
  `scrollbar-color`, which wins in Chrome 121+, and that is why they show up
  red today). The GM console keeps its own.
- **Code language:** English from Phase 1b. Comments explain *why*, not *what*,
  as they do today.

---

## 7. What "nicer" means, screen by screen

Based on real screenshots from Foundry (English UI, `notte` theme). Items
marked *(verify)* were written from the canon because no screenshot was
available, and must be checked against one before the work starts.

### Lock screen
- The wallpaper veil concentrates at the top and bottom, where the text is, and
  leaves the centre readable. Today the wallpaper is almost black.
- The status-bar clock is hidden here: the big clock is already on screen.
- The fingerprint reacts to the press; unlocking hands over to the home with
  the Phase 2 transition.

### Home — overview page
- Consecutive identical notifications are grouped: "100 E$ debited ×3 · First
  aid" instead of three identical rows.
- The identity block does not repeat the name (today: "Zero", and under it
  "ZERO (MARA KESSLER)").
- The three figures (contacts, open gigs, street cred) are visually lighter
  when they are zero.
- The empty space under the notifications stays: that is where the wallpaper
  shows.

### Home — App grid
The best screen today; touched lightly.
- Long labels go to two lines at most, all aligned at the top.
- Tiles respond to the press (the Phase 2 press-down).

### Home — system page
- Toggles that are off must be distinguishable from toggles that are on at a
  glance. Today an off toggle is a grey square with no clear state.

### Messages — list
- Designed empty state: icon, one line, and "+ new message" as the only action.
  Today it is a grey line of text above a button bigger than it.
- Filters (All / Unread) become real pills, as the canon says; today they are
  rectangles.
- A **pencil in the header** opens New message. It replaces the own number on
  the right of the Messages header. The long "+ new message" button at the
  bottom of the list goes away (it stays only as the empty-state action).

### Messages — New message *(new screen)*
Replaces the current inline composer (field, two 24 px icons and a full-width
Cancel), which looks like a form and has its hierarchy upside down.
- It is an empty conversation: a **"To:" field** at the top, the normal compose
  bar at the bottom.
- "To:" suggests contacts **by name only** while typing — searches never look at
  numbers. A full number typed by hand is accepted.
- Each recipient becomes a pill. **Two or more pills make it a group**, and an
  optional "Group name" field appears. The separate "new group" screen and its
  button go away.
- Group rules stay: a contact you hide your number from cannot be added (the
  pill is refused, with the reason), and numbers are never hidden in a group.
- The first send creates the conversation and enters it.

### Messages — thread
- Header on one line, name truncated with an ellipsis. Today a long name wraps
  to two lines between three square buttons.
- Call and save-contact stay in the header. **Delete chat moves out** — into the
  contact sheet or a "⋯" menu — away from the thumb; today it looks the same as
  Call.
- Consecutive bubbles from the same sender are grouped: tighter spacing, tail
  only on the last, **time once per group** instead of on every bubble.
- A date separator when the day changes.
- Call events become a short centred line with an icon ("Call declined ·
  02:14") instead of a full sentence with both names.
- **"Delivering" marker** *(new)*: a message still held (no GM online, envelope
  not archived yet) shows a small clock next to its time until the postman
  delivers it. `traffico()` already reads the archive and held mail together;
  only the origin of each entry has to be marked. It makes visible a limit
  `CLAUDE.md` documents and players cannot see today.

### Phone — keypad and recents
- With the dock hidden here, the keypad fits in 720 px without scrolling. Today
  two navigation bars (eight buttons) stack at the bottom and the keypad
  overflows.
- Recents: the missing time ("— · — · 555-1006") is fixed (see section 9).

### Phone — incoming call
- No timer while it rings: today "00:00" shows before anyone answers.
- The initials circle pulses (Phase 2).
- A label under the two round buttons: "Answer" / "Decline".

### Phone — active call *(verify)*
- Timer, caller, the canon's single primary action (hang up), background call
  strip consistent with the thread header.

### Bank
- Thousands separator on the balance and on every figure (today "997040").
- The empty "7-day flow" chart does not take half the screen: with no
  movements it becomes one line ("no movements this week").
- "Request" and "Requests" get names that cannot be confused (e.g. "Ask" and
  "Pending").
- Never "-0".
- Transactions list below the fold *(verify)*.

### App Store
- An installed App shows **"Open"** in the App's tint. **Uninstall leaves the
  row** and moves to the App's detail sheet: today the destructive action looks
  exactly like a purchase, two rows above a price.
- The price is a tinted button, not a dull rectangle.
- App names come from the language files (today "NCPD Database Criminale" and
  "Ziggurat Database Urbano" show in Italian in the English UI).
- App detail sheet *(verify)*.

---

## 8. Releases and delivery

| release | after | visible change |
|---|---|---|
| `0.20.0` | Phase 0 | none: `main` catches up with `0.19.3`, plus the test tooling |
| `0.21.0` | Phase 1a + 1b | none, apart from the English rename and the reset; released before 1c so the manual round can run on an installed module |
| `0.21.1` | Phase 1c | none, apart from two bug fixes: the `ready` hook stopping in `0.21.0`, and rings that never expired for the receiver; released so the manual round runs on an installed module |
| `0.22.0` | Phase 2 | the window in parts, the motion catalogue, the `animations` setting (full / reduced / off) |
| `0.22.1` | fix | the real-time clock anchored by the GM (calls died after a server restart); `animations` defaults to "system", an explicit choice wins over the OS |
| `0.22.2` | publishing | RTG's disclaimer, the title as a descriptive subtitle, the MIT LICENSE, the fonts shipped instead of fetched, nine wallpapers with real-world logos removed (a character who had chosen one falls back to Night City) |
| `0.22.3` | fix | the HQ against the DLC: page numbers from each language's edition, the official English names, the DLC named on screen; only an upgraded Workstation must be rebuilt when lost |
| `0.23.0` | feature | Foundry v13 next to v12; the shipped wallpapers are gone and each player uploads their own; the corporations' notes rewritten in our own words |
| `0.23.1` | fix | rows of settings and House no longer hidden; a duel closes when accepted and lands in both records; three texts that showed "undefined" |
| `1.0.0` | Phase 3 | the screens in section 7 |

- Small commits: one per domain or App moved (1a), per rename batch (1b), per
  cleanup (1c), per screen (3). Every commit passes the checks.
- One pull request per phase.
- Checks before every commit: `npm test`, plus `npm run bench` for the
  screenshots. Releases ship from `main` after the phase's pull request is
  merged, not from a working branch.

---

## 9. Found on the way

Bugs seen during the interview. **Policy:** during Phases 1–2 a bug is written
here, not fixed inside a move commit — a fix would change a snapshot, and a
changed snapshot is exactly the signal that a move broke something. It is fixed
in Phase 3, or earlier in a separate commit that updates the snapshot on
purpose.

| bug | where | confidence |
|---|---|---|
| Time shows as "–" | some notifications, call recents, device log. Cause found on `0.19.3`: the phone shows game time (`world`), and entries written before `world` existed show a dash on purpose. Old data, not a bug in the code; it goes away with the Phase 1b reset | certain |
| Italian brand marks in the English UI | "CANALE CIFRATO", "LINEA VOCALE": they live in `--app-brand` in CSS, out of reach of the language files | certain |
| Italian App names in the English UI | "NCPD Database Criminale", "Ziggurat Database Urbano" | certain |
| Currency written three ways | "€$" on the bank card, "eb" in notifications, "EB" in the Store | certain |
| No thousands separator, "-0" | bank balance "997040", "OUT, 30D -0" | certain |
| Red Foundry scrollbar inside the phone | Phone, Bank, App Store. Foundry's `scrollbar-color` beats the module's `::-webkit-scrollbar` rules | likely |
| "00:00" while ringing | incoming call screen | certain |
| Name repeated in the identity block | home overview | certain |
| Downtime entries have no outer border | `07-calendar.css` reads `var(--agent-border)`, which no theme defines, so the `border` declaration is dropped; `--agent-line` was probably meant. Visible, so left for Phase 3 | certain |
| `ready` hook stopped at `sessionAutomatic()` (0.21.0) | its default argument `now = now()` shadowed the imported `now()` after the 1b rename and threw at every start-up: held mail was not delivered on the GM's login and the Shop was not preloaded. **Fixed in 1c**, with a test in `check-session.cjs`; the 1c lint adds `no-shadow` so a rename cannot do it again | certain |
| An unanswered ring never expired on the receiver's phone | the caller counts as on the line from the first ring, so `statusCall()`'s 45-second expiry never applied to the receiver: if the caller let it time out instead of cancelling, the receiver's Agent rang for ever, and answering later connected a caller who had given up. The same in a group when the only one who had answered left. Older than 1b. **Fixed in 1c** (found by `check-calls.cjs` and the final review): a call rings until somebody other than the caller is on the line *now* | certain |
| Compose bar floats over a long thread, bubbles continue underneath | thread longer than one screen (bench, `conversazione`). May be only the bench not running `_onRender` (no scroll to bottom): verify in Foundry | to verify |
| Two-digit counter badge covers the dock icon | dock, Messages with 13 unread (bench). With one digit it does not | to verify |

---

## 10. Manual test round

Run at the end of **every** phase, before merging. Nothing in it can run
outside Foundry. Run it by hand, or from a Claude Code session on the machine
that hosts Foundry with Claude in Chrome pointed at `localhost:30000`. A cloud
session cannot reach a LAN address such as `192.168.x.x`. If a public tunnel
(Cloudflare, ngrok) is set up later, tests may run through it **with a test
user created for the purpose, never the GM account**.

Setup: one GM user, one player user with a character that owns an Agent item,
a second character for the other end. Two browser windows (or profiles), one
per user.

1. **Button visibility (player client).** On a character without an Agent
   item, the button is in none of the four places (floating button, token
   controls, sheet header, directory context menu). Add the item: it appears
   at once, without reloading. Remove it: it disappears.
2. **First power-on.** A fresh Agent shows setup; closing halfway and reopening
   resumes at the same step; an Agent already in use does not show it.
3. **Lock screen.** Opens locked; closing the window locks it again.
4. **Messages, GM online.** Player A writes to B; it shows in both threads,
   nothing appears in chat, the envelope is deleted.
5. **Held mail, GM offline.** GM disconnects; A writes to B; the message is
   visible on both sides (and, after Phase 3, marked "delivering"); GM
   reconnects; it is archived and the envelope deleted.
6. **Number hiding, full loop.** A hides the number from B, writes to B, then
   **calls** B and B answers. On B's side: no number in the thread, in the call
   display or in contacts, no save-contact button, and the thread stays hidden
   after B answers and calls back.
7. **Groups.** Create a group (after Phase 3: two pills in "To:"), everyone
   sees it, a hidden-number contact is refused, leaving shortens the member
   list.
8. **Calls.** Ring, answer, hang up; ring unanswered expires after 45 s; a
   cancelled call does not ring again on reopening; background call strip.
9. **Bank.** Player-to-player transfer: debit on the sender, credit applied by
   the elected client on the receiver. GM-to-player transfer.
10. **Remote effect.** MedScan activated on another character's Agent; the
    ActiveEffect appears on that sheet and the bonus shows in a roll.
11. **Time.** With two GMs connected, advancing past the first of the month
    charges rent once. Manual date jump charges nothing.
12. **GM console.** Every tab opens; impersonating opens the real Agent; the
    free number sends and receives.
13. **Motion (from Phase 2).** Each catalogue entry plays once on navigation
    and not on in-place updates; "reduced" and "off" and OS reduced-motion
    remove them.

---

## 11. Decision log

| # | decision |
|---|---|
| Q1 | Order: safety net → move → motion → beauty. Not beauty first |
| Q2 | Handlebars as devDependency; HTML snapshots of all cases are the gate for moves |
| Q3 | No build step; one ES module entry importing the rest |
| Q4 | Split by domain plus one file per App; private `#` methods become functions taking the window |
| Q5 | Templates as partials per view; CSS split in the same cascade order; screenshots check the CSS |
| Q6 | No data changes during moves (superseded in Phase 1b by Q33) |
| Q7 | v13 not migrated, but made easy to migrate |
| Q8 | Feature freeze from Phase 0 to end of Phase 1 |
| Q9 | Main screens: lock, home (3 pages), Messages, Phone, Bank, App Store. DLC Apps and GM console excluded from beauty work |
| Q10 | `compat.js` for the four hooks; no new v13-deprecated API; `v12-weight` markers on CSS weight hacks; no `@layer` now |
| Q11 | Four PARTS; render calls sorted into view-change and in-place; no morphdom |
| Q12 | Closed motion catalogue, ≤300 ms, transform/opacity only |
| Q13 | OS reduced motion respected, plus client setting full/reduced/off |
| Q14 | The prototype is no longer the reference |
| Q15 | `CLAUDE.md` becomes the index (~400 lines); domain *whys* go to `docs/architecture/`; all traps stay |
| Q16 | GM console split like the Agent, no beauty work |
| Q17, Q19, Q27 | Manual tests by hand or with Claude in Chrome on the host machine; a public tunnel only with a test user |
| Q18 | Small commits, one PR per phase, `0.10.0` / `0.11.0` / `1.0.0` — renumbered `0.21.0` / `0.22.0` / `1.0.0`, because `0.10.0`–`0.19.3` were already released from the other branch |
| Q20 | Visual bench with realistic fixtures at 400×720, six themes |
| Q21 | "Nicer" = coherence, hierarchy, states, motion, against the current canon |
| Q22 | Real screenshots provided; the four missing screens marked *(verify)* |
| Q23 | Polish on `notte` only; other themes checked for breakage |
| Q24 | Sounds and vibration out of scope |
| Q25 | Move (1a), translate (1b), clean (1c) kept separate; no Prettier |
| Q26 | Tests for conversations, hiding, calls, groups, months |
| Q28 | Public API stable during moves (translated in 1b, per Q33) |
| Q29 | Bugs found on the way are listed, not fixed inside moves |
| Q30, Q31 | Everything moves to English, in Phase 1b, after the split |
| Q32, Q34 | This plan in English, in `docs/plan.md` |
| Q33 | Flags, settings and API translated too; no migration; test world reset; frozen from then on |
| Q35–Q42 | Per-screen criteria, section 7 |
| Q43 | E$ in every language |
| Q44 | Tinted thin scrollbars via `scrollbar-color` |
| Q45 | Missing screens written from the canon, marked *(verify)* |
| Q46 | New message as a real screen with a "To:" field |
| Q47 | Two or more recipients make a group; no separate new-group screen |
| Q48 | Thread: one-line header, delete moved away, grouped bubbles, date separators, short call events |
| Q49 | "Delivering" marker on held messages |
| Q50 | Dock hidden only in Apps with their own tab bar (option a) |
