# Phase 2: Rendering and Motion Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** split the Agent window into parts so that navigating redraws only the screen, then add the closed motion catalogue behind a full / reduced / off setting. Release `0.22.0`.

**Architecture:**
- **The decisions are pure code** in a new domain file, `scripts/motion.js`:
  - which parts to redraw;
  - which transition a pair of views gets;
  - which keyframes each motion mode plays.
  - It is tested in Node like the other domains.
- **The window's glue** goes in `scripts/phone/transitions.js`, mounted with `mix()`. It applies those decisions with the Web Animations API (`element.animate`). That needs no library and no class juggling, and a new render can cancel a running animation.
- **A frame part carries the parts.** `templates/phone.hbs` becomes the frame. It holds empty placeholder elements, one per part, that Foundry's own part replacement fills.

**Tech Stack:**
- Foundry VTT v12: ApplicationV2 + HandlebarsApplicationMixin `PARTS`.
- Web Animations API, CSS.
- Node 22 checks (`check-source.cjs` + `vm`), Handlebars 4.7.8, the Playwright bench.

**Spec:** `docs/plan.md`, section "Phase 2 — Rendering and motion", plus item 13 of the manual round (section 10). Read `CLAUDE.md` first: its traps bind every task.

## Where this plan departs from the letter of the spec

- **Five parts, not four.** The spec's four parts (`status`, `screen`, `dock`, `banner`) are the four that redraw. They sit inside the shell's markup, so a fifth, static `frame` part carries them. It redraws only when the character's name, the wallpaper or the scan lines change. If this is wrong, the cost is one template.
- **The 252 `render()` calls are not annotated one by one.** Whether a render "changes view" is derived from the pair of views (`pickTransition`): the same view means an in-place update. The spec's intent holds, and no call site can be mislabelled. If this is wrong, a navigation that keeps the same view identity does not animate. That is the safe side.
- **Tabs slide for 180 ms, as the spec says.** The motion skill's general rule would change tab content instantly, or with a fade of 150 ms or less. The spec is the user's decision, so it wins.
- **Reduced is not off.** The spec says "reduced and off remove them". Here "reduced" removes movement and loops but keeps a 150 ms opacity cross-fade, the usual reduced-motion pattern. "Off" removes everything. If the user meant the two to be identical, the cost is one line in `keyframesFor`.

## Global Constraints

- Only `transform` and `opacity` animate. Colour transitions (`color`, `background`, `border-color`, `box-shadow`) may stay, because the spec only rules out "hover effects beyond a colour change".
- Transitions take **300 ms or less**. The exceptions are the ambient loops (status light, sweep, watch flash, console ring, incoming-call pulse) and the boot splash, and they obey the motion setting.
- The catalogue is closed:
  - open App: 220 ms;
  - back home: 180 ms;
  - tab slide: 180 ms;
  - new bubble: 160 ms;
  - incoming-call pulse (loop);
  - unlock flash under 300 ms;
  - banner (already exists);
  - tile press-down.
  - Nothing else animates. In particular: no list cascades, no counting figures, no hover lifts.
- Every catalogue entry uses the same easing: `cubic-bezier(0.2, 0, 0, 1)` (ease-out). The press-down uses `scale(0.96)` over 150 ms `ease-out`, on `:not(:disabled):active`.
- The new client setting is `animations`, with choices `full` / `reduced` / `off`, default `full`. When the OS asks for reduced motion (`prefers-reduced-motion: reduce`), `full` acts as `reduced`. `off` always wins.
- **Reduced** means: no movement and no loops. The catalogue's moving entries become a 150 ms opacity cross-fade. **Off** means: no animation and no transition at all inside `.cprx-agent`.
- No DOM-diffing library and no new runtime dependency.
- Foundry v12 compatibility. Hooks that change in v13 still go through `scripts/compat.js` (trap 6).
- The data model is frozen: no flag or setting key changes, apart from adding the `animations` setting.
- `npm test` stays green after every task. A deliberate template change re-takes its snapshots in the same commit (`node check.cjs --snapshot`, `node test/bench/bench.mjs --snapshot --only-html`, `node test/bench/tour.mjs --snapshot`).
- Partials are called at column zero (trap 60). The cascade order of the CSS files is fixed (trap 61).
- Every new file in `scripts/` goes in `check-source.cjs`'s `PIECES`, and every new check file goes in `test/all.mjs`.
- Commit messages are in English and end with the two attribution lines this session uses. Push only to `claude/nice-babbage-t1j88q`.

## Review Focus

1. **Persistent parts get duplicate listeners.** The frame, status, dock and banner are no longer recreated on every render. Any listener `_onRender` attaches to them piles up, so one click fires N times. Expected: every listener on a persistent part goes through `bindOnce()`, and its test proves it binds once (Task 1 tests it, Task 4 applies it).
2. **A frame redraw takes every part with it.** When the frame redraws, its placeholders are empty. A part not redrawn in the same pass disappears. Expected: when the frame is in the set, `partsToRender` returns all five (Task 1).
3. **A render lands mid-animation.** Example: the postman delivers a message 100 ms after "open App", or the player clicks twice fast. Expected: running animations are cancelled and the ghost is removed before the next one starts. Nothing is left stuck or doubled (Task 5 glue rule, plus a manual-round line).
4. **Layout changes when parts wrap the views.** A `display: contents` wrapper or the wallpaper moving in the DOM could change stacking or sizing. Expected: the bench's pixel references are unchanged after the split (Task 4: `npm run bench`, zero different screenshots).
5. **The OS setting changes while the window is open, or "off" is picked mid-session.** Expected: the mode class on the root updates without reopening (`matchMedia` change listener plus the setting's `onChange`), and `motionMode` covers every combination (Tasks 1 and 2).

---

### Task 1: `scripts/motion.js`, the pure decisions

**Files:**
- Create: `scripts/motion.js`
- Create: `check-motion.cjs`
- Modify: `check-source.cjs` (add `"motion.js"` to `PIECES`, after `common.js`; it imports only from `common.js`)
- Modify: `test/all.mjs` (add `check-motion.cjs` after `check-calls.cjs`)
- Modify: `scripts/common.js` (`bindOnce`)

**Interfaces:**
- Produces, in `motion.js`:
  - `MOTION`: a frozen object `{ open: 220, close: 180, tab: 180, bubble: 160, fade: 150, press: 150, ease: "cubic-bezier(0.2, 0, 0, 1)", tabShift: 16, bubbleRise: 8, minScale: 0.2 }`.
  - `motionMode(setting: string, osReduced: boolean) → "full"|"reduced"|"off"`.
  - `viewOf(context) → { view: string, app: string, tab: string|null, thread: string|null }`:
    - `view` is the first key of `context` that starts with `view` and is `true`, or `"none"`;
    - `app` is `context.appCurrent ?? "home"`;
    - `tab` is `context.phoneSheet ?? context.corpSheet ?? context.patchSheet ?? null`;
    - `thread` is `context.keyThread ?? null`.
  - `pickTransition(prev, next) → "open"|"close"|"tab"|"none"`.
  - `partSignatures(context) → { frame, status, banner, dock }`, each a string. `screen` has none: it always redraws.
  - `partsToRender(prev: object|null, next: object, requested: string[]) → string[]`. It keeps the order of `PARTS_ORDER = ["frame","status","banner","screen","dock"]`.
  - `newEntries(prevIds: string[]|null, nextIds: string[]) → string[]`.
  - `boxTransform(from: {left,top,width,height}, to: {left,top,width,height}) → string`. It returns a CSS `transform` that maps box `to` onto box `from` (`translate(...) scale(...)`), with the scale clamped to at least `MOTION.minScale`.
  - `keyframesFor(kind: "open"|"close"|"tab"|"bubble", mode, geometry) → { keyframes: object[], options: { duration, easing, fill } } | null`. `geometry` is `{ transform?: string, direction?: 1|-1 }`.
- Produces, in `common.js`: `bindOnce(element, key: string, type: string, handler, options?) → boolean`. It returns `true` when it bound and `false` when that element already carries `key`. The mark lives in a module-level `WeakMap<Element, Set<string>>`, so it never touches the DOM.

- [ ] **Step 1: Write the failing tests in `check-motion.cjs`.** Copy the style of `check-calls.cjs`: extract with `check-source.cjs`, run in `vm`, count `BROKEN` lines, exit 1 on any. The assertions:
  - `motionMode`:
    - `("full", false) → "full"`; `("full", true) → "reduced"`;
    - `("reduced", false) → "reduced"`;
    - `("off", true) → "off"`; `("off", false) → "off"`;
    - an unknown value, `("", false)`, gives `"full"`.
  - `pickTransition`, where `home = viewOf({viewHome:true, appCurrent:"home"})`:
    - `home → {viewBank, app:"bank"}` gives `"open"`, and the reverse gives `"close"`;
    - `null → anything` gives `"none"`;
    - home → `viewLock` or `viewSetup` gives `"none"`;
    - home → `viewCall` gives `"none"`;
    - `viewLock → viewHome` gives `"none"` (unlock has its own flash);
    - `{viewPhone, tab:"keypad"} → {viewPhone, tab:"recent"}` gives `"tab"`;
    - the same view and tab with different data gives `"none"`;
    - `viewBank → viewList (app "contacts")`, an App-to-App dock jump, gives `"none"`;
    - `viewConversation` thread A → thread B gives `"none"`.
  - `partsToRender`:
    - `prev = null` gives all five;
    - only `status` changed, with `requested` = all five, gives `["status","screen"]`;
    - `frame` changed gives all five, even when `requested` lacks some;
    - nothing changed gives `["screen"]`;
    - `requested = ["screen"]` with `dock` changed gives `["screen"]` (an explicit request narrows).
  - `partSignatures`:
    - two contexts that differ only in `callBar.durationText` give the same `status`;
    - a different `callBar.name` gives a different one;
    - `frame` changes with `nameActor`, `wallpaper` or `scanlines` and with nothing else: not `appCurrent`, not `wallpaperVisible`;
    - `dock` changes when one tile's `count` changes.
  - `newEntries`:
    - `(null, ["a","b"]) → []`, because the first draw of a thread animates nothing;
    - `(["a"], ["a","b"]) → ["b"]`;
    - `(["a","b"], ["a","b"]) → []`.
  - `boxTransform({left:10,top:20,width:40,height:40}, {left:0,top:0,width:400,height:600})` contains `scale(0.2)` because of the clamp, and starts with `translate(`.
  - `keyframesFor`:
    - `("open","off",{}) === null`;
    - `("open","full",{transform:"T"}).keyframes[0].transform === "T"`;
    - every keyframe for `full` and `reduced` has only the keys `transform`, `opacity` and `offset`;
    - `("open","reduced",…)` has no `transform` key, and its duration is `MOTION.fade`;
    - the durations under `full` are 220 / 180 / 180 / 160;
    - every duration is 300 or less;
    - `("tab","full",{direction:-1}).keyframes[0].transform === "translateX(-16px)"`.
  - `bindOnce`, on a fake element `{ addEventListener(){ this.n = (this.n ?? 0) + 1 } }`:
    - two calls with the same key bind once;
    - a different key binds again;
    - a second fake element binds on its own.
- [ ] **Step 2: Run** `node check-motion.cjs`. Expected: it fails with a `ReferenceError` or a "not defined" on `motionMode`.
- [ ] **Step 3: Implement** the functions above in `scripts/motion.js`, and `bindOnce` in `scripts/common.js`. Export each one. Give every function a short why-comment in the house style.
- [ ] **Step 4: Run** `node check-motion.cjs`, then `npm test`. Expected: every line passes, and `npm test` ends green, including `check-modules`, `check-imports` and `check-lint`.
- [ ] **Step 5: Commit** "Phase 2: the motion decisions as pure functions".

### Task 2: The `animations` setting and the mode class

**Files:**
- Modify: `scripts/agent.js`: register the setting next to `scanlines`, with `scope: "client"`, `config: true`, `type: String`, `choices` `{full, reduced, off}`, `default: "full"`, `onChange: () => applyMotionAll()`.
- Modify: `scripts/network.js`: add `applyMotionTo(element)` next to `applyThemeTo`. It removes `motion-full`/`motion-reduced`/`motion-off`, then adds `motion-<motionMode(setting, matchMedia("(prefers-reduced-motion: reduce)").matches)>`. Add `applyMotionAll()`, which runs it on every open Agent and console window. Add one module-level `matchMedia(...).addEventListener("change", applyMotionAll)`, registered in the `ready` hook.
- Modify: `scripts/phone.js` and `scripts/console.js`: call `applyMotionTo(this.element)` in `_onRender`, right after `applyThemeTo`.
- Modify: `lang/it.json` and `lang/en.json`: add `CPRX.SettingAnimations`, `CPRX.SettingAnimationsNote`, `CPRX.AnimationsFull`, `CPRX.AnimationsReduced` and `CPRX.AnimationsOff`. The note says that the OS reduced-motion preference turns "full" into "reduced".
- Modify: `styles/10-accessibility.css`. Replace the `@media (prefers-reduced-motion)` block for `.cprx-agent` with class rules:
  - `.cprx-agent.motion-off, .cprx-agent.motion-off *, .cprx-agent.motion-off *::before, .cprx-agent.motion-off *::after { animation: none !important; transition: none !important; }`
  - `.cprx-agent.motion-reduced *` (with `::before`/`::after`): `animation: none !important;` and `transition-property: opacity, color, background-color, border-color, box-shadow !important;`
  - `.cprx-agent:is(.motion-reduced, .motion-off).in-boot .agent-boot { display: none; }`
  - `.cprx-agent:is(.motion-reduced, .motion-off) .agent-sweep { display: none; }`
  - The rules for `#cprx-agent-button` keep the media query: that button lives outside the window.
  - Write a comment explaining why the `!important` is there: one rule has to beat every animation in eighteen sheets, and this is the module's only use of it.
- Modify: `check.cjs`, which grows the assertions below.

**Interfaces:**
- Consumes: `motionMode` (Task 1).
- Produces: one of `motion-full`/`motion-reduced`/`motion-off` on the root of both windows, which Tasks 3 and 5 read. Also `applyMotionTo(element)` and `applyMotionAll()`, exported from `network.js`.

- [ ] **Step 1: Write the failing assertions in `check.cjs`:**
  - both lang files carry the five keys;
  - `styles/10-accessibility.css` contains `.cprx-agent.motion-off` with `animation: none !important` and `transition: none !important`;
  - it contains no `@media (prefers-reduced-motion` rule whose selectors start with `.cprx-agent`;
  - `scripts/agent.js` registers `"animations"` with `default: "full"`.
- [ ] **Step 2: Run** `node check.cjs`. Expected: the new lines print `BROKEN` and the exit code is 1.
- [ ] **Step 3: Implement** the files above.
- [ ] **Step 4: Run** `npm test`. Expected: green.
- [ ] **Step 5: Commit** "Phase 2: the animations setting, full / reduced / off".

### Task 3: Stylesheet audit, catalogue CSS and the stylesheet guard

**Files:**
- Modify: `check.cjs`: a stylesheet scanner over `styles/*.css`.
- Modify: `styles/01-base.css`:
  - `.agent-progress > i`: `width` becomes `transform: scaleX(var(--progress))` with `transform-origin: left`. The template keeps writing the same value, as a factor.
  - Remove the hover lift `button.agent-icon:hover { transform: translateY(-2px) }` and its `transform` transition.
  - Add the press-down: `.cprx-agent .agent-shell button.agent-icon:not(:disabled):active .agent-icon-plate, .cprx-agent .agent-shell button.agent-dock-tile:not(:disabled):active > i { transform: scale(0.96); }`, with `transition: transform 150ms ease-out` on the same elements.
- Modify: `styles/04-home.css`:
  - `.agent-track`: `0.38s` becomes `280ms`, keeping its curve.
  - `agent-unlock`: `0.4s` becomes `240ms`.
  - `.agent-dot-page span` and `.agent-setup-dot`: drop `width` from the transition and keep the colour.
- Modify: `styles/17-shop.css`: `.agent-shop-bar > span` moves to `transform: scaleX(...)`, like the progress bar.
- Modify: `styles/11-roach.css`: `.agent-roach-bug` stops moving on `left`. It moves with `translate` on a full-width wrapper, keeping today's `--roach-pos` arithmetic: `(100% - 1.2rem) * pos`. The `rotate` stays in `transform`. Add the wrapper in `templates/phone/roach.hbs` only if the arithmetic needs it.
- Modify: `styles/02-network.css`: the incoming-call pulse, `.cprx-agent .agent-call.incoming .agent-call-round { animation: agent-call-pulse 1.2s ease-in-out infinite; }`, a keyframe going `scale(1)` → `scale(1.06)` → `scale(1)`.
- Modify: `templates/phone/call.hbs`: add the `incoming` class to `.agent-call` when `call.fromReply` is set and `call.inProgress` is not.
- Snapshots: re-take them for the call view and for any template touched.

**Interfaces:**
- Consumes: the mode classes from Task 2. The CSS needs no per-rule gating, because the class rules cover everything.
- Produces: `AMBIENT = ["agent-pulse","agent-sweep","agent-leave","agent-charge","cprx-watch-flash","cprx-ring-console","agent-call-pulse"]` in `check.cjs`, the only keyframes allowed past 300 ms.

- [ ] **Step 1: Write the failing scanner in `check.cjs`.** For every declaration in `styles/*.css`:
  - (a) a `transition` or `transition-property` names only `transform`, `opacity`, `color`, `background`, `background-color`, `border-color`, `box-shadow`, `filter` or `none`;
  - (b) every duration in a `transition` is 300 ms or less;
  - (c) every `animation` either names a keyframe in `AMBIENT` or has a duration of 300 ms or less;
  - (d) every `@keyframes` block outside `AMBIENT` animates only `transform` and `opacity`;
  - (e) no `:hover` rule sets `transform`;
  - (f) `.agent-call.incoming .agent-call-round` exists.
  - Each failure prints `BROKEN <file>:<line> <declaration>`.
- [ ] **Step 2: Run** `node check.cjs`. Expected: `BROKEN` lines for exactly these:
  - the `width` transitions in `01-base.css`, `04-home.css` (×2) and `17-shop.css`;
  - `left` in `11-roach.css`;
  - `0.38s` and `0.4s` in `04-home.css`;
  - the `:hover` transform in `01-base.css`;
  - the missing pulse.
  - The floating button's `:hover { transform: scale(1.06) }` in `03-outside.css` also shows up. Remove that one too, keeping the colour change. Ledger it as a ruling: it is outside the window, but it is a hover beyond a colour change.
- [ ] **Step 3: Fix** each finding as listed under Files.
- [ ] **Step 4: Run** `node check.cjs --snapshot`, then `npm test`. Then run `npm run bench` and look at each screenshot it flags. Expected: `npm test` is green. The bench flags only the call view (the new class does not change pixels at rest) and the progress or shop bar, and only if the factor changed how it renders; it should look identical at rest. Anything else is a regression.
- [ ] **Step 5: Commit** "Phase 2: transform/opacity only, ≤300 ms, press-down and call pulse".

### Task 4: Split the window into parts

**Files:**
- Create: `templates/parts/status.hbs`, `templates/parts/banner.hbs`, `templates/parts/screen.hbs`, `templates/parts/dock.hbs`. Each has a single root, `<div class="agent-part agent-part-<id>">`, holding the markup cut from `phone.hbs`:
  - status: `.agent-status` and the call-bar button;
  - banner: the banner button;
  - screen: every view partial, at column zero, in today's order;
  - dock: the `nav`.
- Modify: `templates/phone.hbs` becomes the frame. Plate, body, shell, notch, wallpaper and veil, glass, sweep, boot and handle bar stay. The parts' places become empty placeholders, `<div data-application-part="status"></div>` and so on, in today's DOM order: status, banner, boot (stays in the frame), screen, dock.
  - The wallpaper divs render when `wallpaper` is set and carry `hidden` unless `wallpaperVisible` is set.
  - The shell keeps `app-{{appCurrent}}` and the `--app-brand` style, so the first draw and the tests are right.
- Modify: `styles/01-base.css`: `.cprx-agent .agent-part { display: contents; }`, with a comment explaining that a part must not be a box, because the shell's flex column lays out what is inside it.
- Modify: `scripts/phone.js`:
  - `static PARTS` becomes `{ frame, status, banner, screen, dock }`, in that order, each with its template.
  - Override `_renderHTML(context, options)`:

    ```js
    const next = partSignatures(context);
    options.parts = partsToRender(this._signatures ?? null, next, options.parts);
    this._signatures = next;
    return super._renderHTML(context, options);
    ```

  - Override `_configureRenderOptions(options)`: on `options.isFirstRender`, force `options.parts` to all five.
  - Add `_syncShell(context)`, called in `_onRender` before anything else. It sets the shell's `className` to `agent-shell app-<appCurrent>`, sets or removes `--app-brand`, and toggles `hidden` on `.agent-wallpaper` and `.agent-wallpaper-veil` from `wallpaperVisible`.
  - Every listener `_onRender` attaches to an element of frame, status, banner or dock goes through `bindOnce`. Listeners on screen elements stay as they are, because the screen is new on every render. `_hookDrag` already detaches first: leave it.
- Modify: `scripts/common.js`: add the four part files to whatever list `loadPartials`/`PARTIALS` uses, if Foundry must preload them. ApplicationV2 loads `PARTS` templates itself, so they do **not** go in `PARTIALS`. The views stay in `PARTIALS`, because `screen.hbs` calls them.
- Modify: `test/partials.cjs`: add `assembleAgent(Handlebars, root) → (context) => string`. It compiles the frame and the four parts, then replaces each placeholder `<div data-application-part="X"></div>` with that part's HTML, after adding `data-application-part="X"` to the part's root, the way Foundry does.
- Modify: `check.cjs`, `test/bench/bench.mjs` and `test/bench/tour.mjs`: render the Agent through `assembleAgent` instead of `Handlebars.compile(phone.hbs)`.
- Modify: `test/bench/fake-foundry` (wherever `ApplicationV2` is faked), only if the bench calls `_renderHTML` or `PARTS`.
- Snapshots: re-take all three sets.

**Interfaces:**
- Consumes: `partSignatures`, `partsToRender` and `bindOnce` (Task 1).
- Produces:
  - `this._signatures`;
  - the placeholders' contract: `[data-application-part="<id>"]` inside the frame;
  - `this.element.querySelector('[data-application-part="screen"]')` as the screen part's root, whose `firstElementChild`s are the view roots that Task 5 animates;
  - `_syncShell(context)`.

- [ ] **Step 1: Write the failing assertions in `check.cjs`:**
  - `templates/phone.hbs` contains exactly one placeholder each for `status`, `banner`, `screen` and `dock`, and no `{{> ".../phone/` call;
  - each `templates/parts/*.hbs` renders a single root element, for an empty context and for the base context;
  - `templates/parts/screen.hbs` calls every view partial listed in `PARTIALS` exactly once;
  - for the base context, the assembled HTML with every whitespace run collapsed equals the old single-template HTML with the same collapsing, apart from the `agent-part` wrappers and the `data-application-part` attributes. Keep the old `phone.hbs` as a fixture string in the test only for this step, then delete that comparison in Step 4: from then on the snapshots carry it.
- [ ] **Step 2: Run** `node check.cjs`. Expected: `BROKEN` on the placeholders.
- [ ] **Step 3: Implement** the files above.
- [ ] **Step 4: Run**, in this order:
  - `node check.cjs` (the equivalence passes);
  - drop the fixture comparison;
  - `node check.cjs --snapshot`, `node test/bench/bench.mjs --snapshot --only-html` and `node test/bench/tour.mjs --snapshot`;
  - `npm test`;
  - `npm run bench`.
  - Expected:
    - green;
    - the snapshot diff is only wrappers and attributes (read it, don't skim it);
    - `npm run bench` reports **zero** changed screenshots. A changed one is a layout regression: fix the CSS, not the reference (Review Focus 4).
- [ ] **Step 5: Commit** "Phase 2: the Agent window in parts, navigation redraws only the screen".

### Task 5: The transitions

**Files:**
- Create: `scripts/phone/transitions.js`, mounted with `mix()` in `phone.js` like the other view files. It holds `methods` and no `actions`.
- Modify: `scripts/phone.js`:
  - in `_onRender`, after `_syncShell` and the scroll restore, call `this._playTransition(context)`;
  - in `_onFirstRender` (or the first `_onRender`), bind the origin capture once on `this.element`: `bindOnce(this.element, "motion-origin", "pointerdown", …, { capture: true })`;
  - override `_preSyncPartState(partId, newEl, priorEl, state)` and call super. For `screen`, keep on `this._swap`:
    - `prior` (the detached element);
    - `priorRect` (the view root's rect relative to the shell);
    - `priorTab` (the index of the `.active` button inside `[data-motion-tabs]`);
    - `priorEntries` (the ids from `[data-entry]`).
- Modify the templates:
  - `templates/phone/conversation.hbs`: `data-entry="{{this.id}}"` on each bubble `li`;
  - `scripts/phone/messages.js`: `id: v.idEntry` in the entry map (and the same in ZPost's thread, only if that view renders bubbles too);
  - the tab bars of Phone, Corp Link and Patch Pro get `data-motion-tabs`;
  - the element under each tab bar that holds the content changing between tabs gets `data-motion-panel`. Exclude the header and the tab bar.
- Modify: `check-motion.cjs` (the glue's pure parts) and `check.cjs` (the attributes).

**Interfaces:**
- Consumes:
  - `viewOf`, `pickTransition`, `newEntries`, `boxTransform`, `keyframesFor` and `MOTION` (Task 1);
  - the mode class (Task 2);
  - the screen part and `this._swap` (Task 4).
- Produces:
  - `_playTransition(context)`;
  - `this._view`, the last view from `viewOf`;
  - `this._origin`, the rect of the last pressed `[data-action="openApp"]` or `.agent-icon`, with its `data-app`, or `null`;
  - `this._running`, the live `Animation`s and the ghost element.

`_playTransition` behaves like this:

1. **Read the mode and cancel.** The mode comes from the root's class. Cancel every `this._running` animation and remove any ghost, which covers Review Focus 3.
2. **Pick the transition.** `kind = pickTransition(this._view, viewOf(context))`. Then set `this._view` to the new view.
3. **`open`.** The target is the screen part's first view root. Geometry: `boxTransform(originRect, targetRect)` when `this._origin` exists, otherwise `scale(0.98)`. Play `keyframesFor("open", mode, geometry)`.
4. **`close`.**
   - Re-insert `this._swap.prior` into the shell as a ghost: `position: absolute`, at `priorRect`, `pointer-events: none`, `z-index: 10` (under the status bar's 11, trap 18), `aria-hidden="true"`.
   - Animate it with `keyframesFor("close", …)`, its geometry pointing at the home tile `[data-action="openApp"][data-app="<prev app>"]`. When that tile isn't there, use `scale(0.98)`.
   - Remove the ghost on `finished`, and on cancel.
5. **`tab`.** Animate the new screen's `[data-motion-panel]`, with `direction = sign(newIndex − priorTab)`.
6. **Bubbles, outside `kind`.** When the view is `viewConversation` and the thread is the same as before, animate each `[data-entry]` whose id comes back from `newEntries(priorEntries, nextIds)` with `keyframesFor("bubble", …)`.
7. **Clear the origin.** Set `this._origin = null` after an `open` or a `close`.
8. **Off mode plays nothing.** In `off`, `keyframesFor` returns `null` and nothing plays.

- [ ] **Step 1: Write the failing tests.**
  - In `check.cjs`:
    - the rendered conversation carries `data-entry` with the entry ids;
    - each of the three tabbed views carries exactly one `[data-motion-tabs]` and one `[data-motion-panel]`;
    - `scripts/phone/transitions.js` is in `PIECES`.
  - In `check-motion.cjs`, add the pure piece the glue uses for the tab direction: `tabDirection(priorIndex, nextIndex) → 1|-1|0`, with `(0,2) → 1`, `(2,0) → -1`, `(1,1) → 0` and `(-1,2) → 0` (no prior tab means no slide). Add `tabDirection` to `motion.js`'s exports.
- [ ] **Step 2: Run** `node check.cjs` and `node check-motion.cjs`. Expected: both fail on the new lines.
- [ ] **Step 3: Implement** `tabDirection`, the attributes, `transitions.js` and the `phone.js` wiring.
- [ ] **Step 4: Run** the snapshots for the touched views, then `npm test`, then `npm run bench`. Expected: green, and zero changed screenshots, because the bench draws at rest.
- [ ] **Step 5: Check in a browser.** Run the bench page with Playwright, slowed to a tenth: `document.getAnimations().forEach(a => a.playbackRate = 0.1)`, or the glue's options. Walk through open, close, tab and bubble once each in `full`, `reduced` and `off`. Ledger whatever couldn't be checked outside Foundry as `Not verified`. The manual round covers it.
- [ ] **Step 6: Commit** "Phase 2: open, back home, tab and bubble transitions".

### Task 6: Docs and release `0.22.0`

**Files:**
- Modify: `CLAUDE.md`:
  - structure: `scripts/motion.js` in the domain list (thirty-seven files), `scripts/phone/transitions.js`, and a `templates/parts/` line;
  - checks list: `check-motion.cjs`;
  - "How to extend": "a new animation", meaning a `keyframesFor` kind plus the catalogue in `docs/plan.md`; nothing outside the catalogue;
  - new traps:
    - **62.** A part is redrawn only when its signature changes. What a part shows goes in `partSignatures`, or it goes stale.
    - **63.** Listeners on frame, status, banner or dock go through `bindOnce`.
    - **64.** The frame's placeholders are filled by Foundry's own part replacement. A frame redraw takes every part with it.
    - **65.** Animations go through `keyframesFor` or obey the mode classes; `!important` lives only in `10-accessibility.css`.
- Modify: `docs/architecture/phone.md` (parts, the shell sync, transitions), `docs/architecture/testing.md` (`check-motion`, `assembleAgent`, the stylesheet scanner) and `docs/architecture/data.md` (the `animations` client setting).
- Modify: `docs/plan.md`: the status line and the versions table.
- Modify: `module.json`: `version` becomes `0.22.0`, and the `download` URL is updated the way `a567df7` did it.

- [ ] **Step 1: Write** the docs. Run `node check.cjs`, which checks the manifest and the partials list. Expected: green.
- [ ] **Step 2: Run** `npm test`. Expected: green, the JSON parses included.
- [ ] **Step 3: Commit** "Release 0.22.0" and push to `claude/nice-babbage-t1j88q`. The release itself happens when the user merges to `main`.

## Closing checks

- `npm test`: green.
- `npm run bench`: zero changed screenshots compared with the references taken at the start of Task 4, apart from any Task 3 change that was ledgered.
- `grep -rn "!important" styles/`: only in `10-accessibility.css`.
- `grep -n "transition: all" styles/*.css`: nothing.
- Hand the user manual-round item 13. Add one line: open an App and, within a quarter of a second, have a message arrive, and check that the screen does not stay doubled.
