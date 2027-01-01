# The phone: shell, home, look

`Agent` (`scripts/phone.js`, views in `scripts/phone/`, template
`templates/phone.hbs` with one partial per view in `templates/phone/`).

## Architecture

The window is an `ApplicationV2` with `HandlebarsApplicationMixin`, in five
parts since Phase 2 (below, "Parts").
Navigation lives in `this.status`, which is `{ app, edit }` at base: each App
adds its own keys (`phoneSheet`, `conversation`, `zpostWrite`, `gardenFeed`,
`bankForm`, `target`…), and `_go()` clears them all when the App changes.
What must survive a change of App lives on the instance with a leading
underscore (`_page`, `_unlocked`, `_setupStep`, `_callBackground`,
`_composer`).

`_prepareContext` dispatches on `this.status.app`, and each view has its
`_contextSomething()` method. The template turns on one block at a time.

**One view, three files.** A view's methods live in
`scripts/phone/<view>.js` (for the console, `scripts/console/<tab>.js`),
which exports two objects: `methods` (instance: the `_context…()` and their
helpers) and `actions` (static: the `data-action` handlers). The class mounts
them with `mix()` in a `static` block placed **before** `DEFAULT_OPTIONS`, so
`actions: { x: Agent._onX }` finds them already mounted. `mix()` refuses a
name that already exists, in the class or inherited from Foundry: whoever
replaces an ApplicationV2 method writes it in the class. The
`{{#if viewX}}` block lives in `templates/phone/<view>.hbs` (trap 60). Until
0.20 they were private members (`#name`) of two classes of eight and three
thousand lines: the underscore instead of the hash is the price of the split,
and the privacy protected a file nobody could read.

Four views override everything, in this order, before looking at
`this.status.app`:

1. **Agent destroyed**: a lost duel burns the device and nothing is left to
   use.
2. **Call in progress**: a ringing phone takes precedence over whatever you
   were doing. A call already answered and sent to the background does not
   override: the strip at the top remains.
3. **First boot**: only for whoever owns the sheet (see `setup-backup.md`).
4. **Lock glass**: while `_unlocked` is false.

Actions are declared in `DEFAULT_OPTIONS.actions` and hooked in the template
with `data-action`. Form values are read straight from the DOM with
`querySelector('[name="..."]')`: ApplicationV2's form handling is not used,
on purpose, to have one less thing that breaks on updates.

## Parts

Until 0.21 the window was one PART: every `render()` rebuilt the whole
phone, clock, call timer and banner included. Since 0.22 it has five:

| part | template | redrawn when |
|---|---|---|
| `frame` | `templates/phone.hbs` | the name, the wallpaper or the scan lines change |
| `status` | `templates/parts/status.hbs` | the gps icon or the background call changes (not its timer) |
| `banner` | `templates/parts/banner.hbs` | the notice changes |
| `screen` | `templates/parts/screen.hbs` | every render: it holds the current view |
| `dock` | `templates/parts/dock.hbs` | a tile or its counter changes |

- **The frame holds empty places.** `<div data-application-part="status">`
  and the like, in the markup's old order. Foundry's own part replacement
  finds the element with that attribute and puts the part there;
  `_replaceHTML()` adds a guard that moves a part left outside its place,
  in case a Foundry version only looks among the window's direct children.
  A frame redraw empties every place, so it takes every part with it.
- **The window decides, not the call sites.** `_renderHTML()` computes each
  part's signature (`partSignatures()` in `motion.js`) and redraws the screen
  plus whatever changed (`partsToRender()`). The 171 `render()` calls carry no
  label. A first render, a window opened again included, draws everything.
- **What the view decides on the shell is synced in place.** The App's class
  (`app-<key>`), `--app-brand` and the wallpaper's `hidden` are written by
  `_syncShell()` at every render: the frame is not redrawn when the App
  changes. The frame's template writes the same on its own render.
- **A part is a wrapper, not a box.** `.agent-part` is `display: contents`:
  the shell's flex column lays out what is inside as before. The bench's
  screenshots stayed pixel-identical through the split.
- **Listeners on a part that survives renders go through `bindOnce()`**
  (`common.js`), or they pile up. Everything `_onRender` hooks today sits in
  the screen, which is new at every render; the drag detaches before it
  reattaches.

## Motion

A closed catalogue (`docs/plan.md`, "Phase 2"), only `transform` and
`opacity`, nothing over 300 ms:

| moment | where | how |
|---|---|---|
| open an App | `transitions.js` | the screen grows from the tile pressed, 220 ms; without a visible tile, from `scale(0.98)` |
| back to home | `transitions.js` | the old screen comes back as a ghost over the home and goes into its tile, 180 ms |
| switch tab (Phone, Corp Link, Patch Pro) | `transitions.js` | the panel slides 16 px in from the tab's side, 180 ms |
| new bubble | `transitions.js` | only bubbles that were not there before rise 8 px, 160 ms |
| incoming call | `02-network.css` | the initials circle pulses (`agent-call-pulse`) |
| unlock | `04-home.css` | the accent flash, 240 ms |
| tile press | `01-base.css`, `05-device.css` | the plate or the dock icon sinks to `scale(0.96)` |

- **Which transition** comes from the pair of views (`pickTransition()`): the
  view is read from the context, not from `status` (`viewOf()`). The same view
  redrawn is an in-place update and moves nothing, except the new bubbles.
- **The old screen** is photographed in `_preSyncPartState()` before Foundry
  replaces it (`_snapshotScreen()`): element, box, lit tab, bubble ids.
- **A render mid-animation** cancels what is running and removes the ghost
  (`_stopTransitions()`), first thing in `_playTransition()`.
- **The tab panel** is not an element: the tab blocks are flex children of the
  screen. With blocks after the bar they slide; with the bar at the bottom,
  what stands above it, minus the header (`tabPanel()`).

**The motion setting.** The client setting `animations` (system / full /
reduced / off) and the OS preference become one class on the root of both
windows (`applyMotionTo()`). "System", the default, follows the OS; the other
three are a choice made for this table and win over it (`motionMode()`):
Windows' "Animation effects" off turned every PC at the table to reduced
without anyone asking the Agent (0.22.1). The classes are `motion-full`,
`motion-reduced`, `motion-off`. In `10-accessibility.css` reduced stops every
CSS animation and every transition but colour and opacity; off stops
everything, with the module's only `!important`. The transitions ask `keyframesFor()`, which gives a 150 ms fade
in reduced and nothing in off. The outside button keeps the OS media query: no
window class reaches it.

## Who opens what

**Without the Agent in the inventory the button does not appear.** The Agent
is an item: `hasItemAgent()` looks among the actor's items for one whose name
contains `agent`, and `canHaveAgent()` decides who passes. All four entries
are filtered (floating button, token bar, sheet header, contacts context
menu) plus a guard in `Agent.open()`, because a macro gets there anyway.

The master is never bound: they need to look inside anyone's phone, even an
NPC's they never put the item in. The world setting `requireItem` is **on by
default**; off, it removes the requirement for tables that take the Agent for
granted.

The name match is **deliberately wide** (`/agent/i`, not `\bagent\b`). The
system translates compendiums with babele, and in its tables the item is
called `Agent`, `Agente`, `Agent Interno`, `Agente interno`,
`Internal Agent`, `Interner Agent`, `Agent wewnętrzny`: a word boundary
would have made the button vanish at every table playing in Italian.
`hasAgentInternal()` uses the same constant plus `intern|impiant|wewn`.

**The default button is a draggable bubble** (`positionButton: "floating"`):
round, 48 pixels, moved where it bothers least and left there. The position
lives in the client setting `buttonSpot` in **fractions of the screen**, not
pixels (whoever moves from laptop to big monitor finds it in the same
corner), and `placeButton()` keeps it inside the edges even when the window
shrinks. Pressing and dragging are the same gesture until the pointer moves
five pixels (`hookBubble()`): below, it is a click and opens the Agent;
above, it is a move and opens nothing. The spot is saved on release.
Whoever loses it puts it back with `api.restoreButton()`. The old tag next to
the scenes stays as a choice (`navigation`).

The floating button depends on who is selected and what they carry, so it is
rebuilt on `controlToken` and on `createItem`/`deleteItem` of an Agent item:
without those hooks it would stay stuck in the state it appeared in.

## The lock screen

The Agent opens locked: time, date, who you are, and the fingerprint at the
bottom. It is not a password (Foundry's permissions already decide who opens
what). It is the gesture. `this._unlocked` lives on the instance and returns
to `false` on close: putting the phone away locks it.

**A ringing call skips the lock.** It comes earlier in `_prepareContext`,
because a ringing phone is answered without unlocking.

## The home screen

It came from the Claude Design project **"Agent Phone Cyberpunk"**. Three
pages side by side inside a track that slides horizontally, inside
`viewHome`:

| page | content |
|---|---|
| 0 · dashboard | date, big clock, identity block, three figures (contacts, open gigs, street cred), **notifications**. **It does not scroll**: what does not fit is cut |
| 1 · apps | the grid, built-in Apps and bought Apps |
| 2 · network and system | number, archive fill, device status, traffic log |

Pages change in two ways: the dashes under the track (`data-action="page"`)
and dragging. **Not the arrow keys**: in Foundry they move the selected token
(which is exactly the one whose phone you opened) and Foundry takes them
before the Agent, like Tab (trap 54). Until 0.19.0 an arrow changed page
*and* moved the character a step. Dragging writes the transform **straight on
the node** and redraws once on release: a render per finger movement would
reread the whole archive and lose the gesture halfway.

The page lives in `this._page`, on the instance and not in `this.status`:
entering an App and coming back must bring you back where you were, and
`_go()` clears `status`.

### Notifications

`_contextNotifications()` merges four sources and sorts by date: the archive
(messages, rings, challenges, mails; **incoming only**), the bank log, the
notices in the `calendar` flag (see `time.md`) and the `fromMaster` entries
of contacts, gigs and notes. Eight remain.

Each row says *what happened*, not what is written: `Missed call`,
`Credited 2400 E$`. A call is missed if `answer` never appears in its chain.
The left border codes the kind: yellow for correspondence, cyan for incoming
money and the master, red for what went wrong; `new` marks unread with an
accent dot.

Touching a notification goes **where it happened**: with a number it opens
that thread (`openConversation`), without one it opens the App (`openApp`).
The action lives in the context, not the template.

**Hiding applies here too:** the sender goes through `_hidden()` as in every
other view, and a hidden number stays `???` in a notification.

**The dashboard does not scroll.** It is a screen, not a list:
`.agent-page.dashboard` is `overflow: hidden`, and the notification list
takes the leftover space (`flex: 1 1 auto; min-height: 0`), hiding what
overflows, with a fade on the last row because a row cut in half is worse
than one row fewer. `min-height: 0` is not decoration: without it a flex child
does not shrink below its content and the page grows anyway.

### The banner

Dashboard notifications left a hole: inside an App there was **nothing**
saying someone wrote to you, and you saw the dashboard only on the way back.
The banner (`.agent-banner`, `_contextBanner()`) closes it: it drops from the
top, sits above the screen, and shows in any App.

It shows **one row**, the most recent unread. It is not a second list: a phone
stacking five banners makes nothing readable, and the others are already in
the dashboard notifications.

It is not in `base`, and that is not an oversight: it is set after the lock
glass, when the four full-screen views (fault, call, setup, lock) have
already left. The dock really is in `base`, and to turn it off on those views
they pass `dock: null`.

Two inherited rules: **a hidden number stays `???`** (it goes through
`_hidden()`), and on the thread you are already reading the banner does not
appear.

**The banner shows once.** Dismissal used to live only on the instance and
reset when the window closed: at every reopening the same banner dropped
again, and messages seemed to arrive two or three times. Now what was seen
lives in the flag `bannerSeen` (the time of the latest row already shown) and
`_contextBanner()` takes the maximum of that flag and `this._bannerClosed`.

The banner closes by itself after `BANNER_DURATION` (six seconds), with the ×,
or by touching it; all three go through `_markBannerSeen()`. The flag is
written only by whoever owns the sheet, and **never by the GM looking inside
a player's Agent**: it would mark it seen for them. Then the instance value
remains. The rule lives in `markForAccount()` and applies to **every** «already
seen» mark: message read marks, opened ZPost mails, missed calls looked at.
Until 0.19.0 it applied only here, and a master peeking into a thread turned
off the player's dot. The entry animation runs once per row
(`_bannerAnimated`): an ordinary redraw does not drop it again.

None of these marks anything as read: the dot in the list stays, and the
dashboard keeps the row.

### What was not brought over

From the mockup **not** brought: the phone's outer case, the notch and side
buttons as a second frame (the window is the phone), signal, battery and the
three switches of the system page, which in the mockup were made-up numbers.
In their place are the only things the Agent really knows about itself:
number, archive, implanted device, and the log is the real archive. The
signal bars in the status bar stayed, `aria-hidden`: declared decoration, not
a measurement. So are the bars, the `5G` and the battery outline. **Not**
brought: the **charge percentage**: `68` next to the battery is a number, and
a fake number next to the real time makes you doubt the time too. The network
says `CITINET`, its in-game name, not a measurement.

## The dashboard figures

Under the identity there are **three figures** (contacts, open gigs, street
cred) and no longer the device card. Model and serial never change and are
on the system page anyway: on the dashboard they stole rows from the
notifications. Reputation is not a copy: `findReputation()` reads the
system's ledger, like StreetWire.

The system page has two shortcuts every phone has (the full settings and the
lock, `data-action="lock"`, which sets `_unlocked` back to `false` and returns
to the first page) and the device card from the dashboard. The lock is
**also** at the bottom of the settings: the same `data-action`, not a second
mechanism.

## The wallpaper

It shows in two places, home and the **lock glass**, and nowhere else: inside
an App there is a full-screen application, and a photo under a bank
statement is noise. The check lives in the context (`wallpaperVisible`, set by
`_contextHome()` and `_contextLock()`) and **not** in the CSS: several Apps
repaint the screen background themselves, and each would win over a generic
rule.

Above the image sits a veil closing towards the bottom. Not decoration: the
photos are real images, and without the veil white text on a light sky does
not read.

**The image is the player's own**, and the module ships none (up to 0.22.3 it
shipped a closed list). Two tiles, "none" and the character's image; the
second opens the browser's file picker, never Foundry's `FilePicker`.

`imageWallpaper()` (`wallpaper.js`) cuts the picture to the phone's
proportions, shrinks it to 720×1280 at most and writes it **in the actor's
flag `wallpaper`** as a JPEG in text. Not in the server's folders: by default
a player has no upload permission there, and this way whoever owns the sheet
can do it with nothing for the master to switch on. The price is weight,
because a flag reaches every client with its actor: `WALLPAPER_MAX` caps it
at about 190 kB, and a picture too rich loses quality first, then size.

`wallpaperValid()` accepts **only** that shape. The flag ends up in a CSS
`url()` on other people's screens, and a macro or a backup file can write
anything in it: an outside address would make every viewer call it. The old
names (`nightcity`, `combatzone`…) fail the same test and read as no
wallpaper: no migration.

It is a flag and not a client setting like the theme: the theme is the taste
of whoever sits at the monitor, the wallpaper is a character's phone, and two
characters of the same player have two.

## The App grid

Four columns. The tile is a **rounded square** with the icon, and the name
sits **outside**, underneath: over a wallpaper the name inside the box would
not read, and it carries its own shadow.

**The corner is cut, not rounded.** Top right and bottom left, with
`clip-path: polygon(...)` in percentages: the tile shrinks with the column,
and a cut in pixels on a smaller box becomes a half-side bevel. `clip-path`
also clips shadows: the inner one follows the outline, which is wanted; the
outer one vanishes, so the hover glow uses `filter: drop-shadow()` and not
`box-shadow`.

The tint comes from `app-<key>`, which the template puts on the tile **and**
the shell carries when the App opens: both selectors sit in the same block,
so an App's colour is written once.

### What is built in and what is downloaded

A new Agent has eleven Apps: **Phone, Messages, ZPost, Ask Alex Anything,
Garden, Notes, Gigs, Bank, Shop, Settings and App Store**. Everything else is
bought from the store, including free DLC Apps not in this list.

The three Ziggurat ones (Alex, ZPost, Garden) are free in the rulebook and sit
**in `APP_PURCHASABLE` like all the others**, with `builtIn: true`. They are
not a second list: an App defined in two places sooner or later diverges. The
rule lives in one place, `appOwned()` and `appInstalled()`, which always
return them, so grid, dock and store see them without knowing any of this. In
the catalogue they show «built-in» and no button, and `_onUninstallApp()`
refuses anyway, because a macro gets there.

House, HQ and Calendar are not in that list and stay on the grid anyway: they
are not Black Chrome Apps but module mechanics (rent, the crew's base,
downtime) and have no price for the shop window. The HQ is the only one that
turns off: with the setting `hq` off from the console,
`appBuiltInVisible()` removes it from the grid.

## The shell and the dock

The Agent window **has no frame** (`window.frame: false`): the phone is drawn
inside (case, notch, side buttons, home bar) and two frames one inside the
other were the reason the phone body had never been brought from the mockup.

The price is that dragging and closing are no longer Foundry's:

- the **grip** is the tag above the phone (`data-grip`, `_hookDrag()`),
  which writes with `setPosition()` (that works without a frame);
- **closing** is its button, with ApplicationV2's `close` action;
- drag listeners live on `window` and are detached on close;
- no `resizable`: the handle lives on the frame, and a phone has its size.

The **dock** is four fixed tiles under the screen: Phone, Messages, Bank,
Gigs. It lives in `base`, like the status bar. Contacts are not there: they
are inside Phone, one touch away. **On the lock glass, first boot, inside a
call and on a burnt Agent there is no dock**: those views cover the whole
screen, and passing `dock: null` is the only way to turn off something in
`base`.

The status bar has no background or rule underneath (on a phone it sits *on*
the screen), and the accent line at the top of the shell is gone: it was a
frame inside another. The console **keeps its frame**: it is a desk, not a
phone in a pocket.

## Settings inside the Agent

The Settings App is **a list of sections**, like a real phone
(`status.settingsSection`): the profile card at the top, then three groups
(Personalise: look, sounds and notifications; Network: number and privacy,
installed Apps; Device: info, backup and reset) and the lock at the bottom.

- **Sounds and notifications** are the module's client settings (`sounds`,
  `openOnCall`, `notifyChanges`; `scanlines` lives in Look). They used to be
  only in Foundry's menu. They are per computer, not per character, and the
  section says so. Anyone can change them, even without owning the sheet.
- **Number and privacy** gathers, with a switch each, the contacts towards
  whom the number goes out hidden. The mark stays on the contact entry
  (`concealed`): not a new list.
- **Installed Apps** are the bought ones, with «Uninstall»; built-in ones are
  not there, and an employee cannot remove Corp Link.
- **Device info** says only true things: model, serial, number, archive
  against `limitThread`, how many Apps, module version.

**No fake switches**: Bluetooth, battery, system updates. A made-up value next
to real ones makes you doubt those too.

`_onSavePreferences()` **writes only the fields that are present**. With
sections, an absent field used to count as «empty» or «off»: saving the
accent turned off the internal Agent.

## The shape of the Apps

The design project speaks **one language**: sharp corners everywhere, outside
and inside the Apps.

The **panel** is a glass slightly darker than the screen (`--agent-glass`),
an **accent bar on the left edge** and a white hairline all round
(`--agent-rim-panel`). The glass alone would not show: those two marks make
it read. Rows inside are separated by a **dashed line** in the App's tint
(`--agent-separator`): a solid line drew a grid, and in a frameless panel the
dash says «continues» rather than «ends here».

Three things stay round, each because it is a real circle or nearly: the
initials disc, the lit tile of Phone's bottom tabs (12px, to set it apart from
the square bar holding it), and **message bubbles** (14px with the speaker's
corner square, which makes the tail). A thread of sharp-cornered messages no
longer looks like a conversation.

The recurring motif is the **cut corner** (`--agent-cut`), top right and
bottom left: the grid tile and each App's opening block have it. It is done
with `clip-path`, in percentages.

**A CSS trap:** a variable that contains another is resolved **where it is
declared**, not where it is used. `--agent-separator` and `--agent-rim-panel`
contain `var(--agent-accent)`: declared only on the root they froze on the
theme's accent, and inside Messages the panel line stayed acid yellow instead
of turning cyan. They are redeclared **on the shell**, the same element that
carries `app-<key>` and therefore the App's tint.

Two fonts, as in the project: **Rajdhani** for text you read, monospace for
labels, abbreviations and figures. The rule lives on `.agent-shell`, but must
be restated by hand inside a `<button>`: a list row often is one, and the
generic button rule turns them all monospace.

**No text under 10 pixels** (`0.625rem`). Monospace capital labels used to go
down to 6: on a 1080p monitor they did not read, and on a Mac they looked
fine (trap 56). `check.cjs` enforces it.

Eight pieces recur and live in one place, under «the pieces that recur in
every App»:

| class | what it is |
|---|---|
| `.agent-pill` (and `.agent-tab`) | the round filter. Lit, it is **tinted**, not filled |
| `.agent-search` | the pill search bar; the field inside loses border and background |
| `.agent-hero` / `.agent-challenge` | the opening card, with the App's tint as a gradient |
| `.agent-round-initials` | the initials disc: contacts have no portraits |
| `.agent-cta` | the full button at the bottom. **One per view** |
| `.agent-button-long` | the light pill closing a list: «+ new message», «+ new note» |
| `.agent-dot` | the unread dot |
| `.agent-section-row` | the section title: label, rule, sometimes a figure on the right |

The section title carries the prototype's **square brackets**, from the CSS
(`::before`/`::after` on the label opening the row), not from the text: they
are the title's shape, not a word, and in the language files they would have
ended up inside two hundred keys. Only the label with the rule beside it gets
them.

Full fill is reserved for `.agent-cta`, which is why filters stay tinted: if
they took it too, the screen's command would no longer stand out.
`.agent-button-long` does not compete because it is not a command.

**Unread is a dot, not a counter.** How many rows you have not read changes
nothing; that there are some does. `.agent-count` stays for the dock and the
icon, where the number matters.

`.agent-list` **is** the panel: no `gap`, no stacked boxes. Whoever wants a
coloured line on the left (a job's status, an NCPD row) uses
`box-shadow: inset 3px 0 0`, not `border-left`: a real border indents only the
rows that have it, and the list looks crooked.

The header carries the tint as a diagonal gradient, the brand under the title
and a **brand light bottom right**. The line along the whole top edge was
removed: under the notch it was a second horizontal line two millimetres from
the status bar.

### Step forms

A form asking more than one thing is written **in numbered steps**, like the
master's mail: a numbered disc and a word («To whom», «How much», «Why»),
and the next step appears only once the previous one is done. Done, a step
folds into one line (whom you chose, and «Change»); what is not yet due stays
written but dimmed. The button at the bottom says the whole sentence: «Send
200 E$ to Rogue».

| class | what it is |
|---|---|
| `.agent-step` | the step title; `.done` fills the disc, `.off` dims it |
| `.agent-step-choice` | the done step, folded into a line with «Change» |
| `.agent-step-row` | a contact row to touch |
| `.agent-step-head` | «← Account» plus the title, when the steps have a screen of their own |

Where: BangMe and the Bank's two panels (send and request), MedScan, the
Gladiator, a new Messages group and the ZPost mail.

**Choosing the recipient is one piece.** `_contextTransfer()` gives the
contacts, who is chosen, the amounts and the button's sentence; the actions
are `transferTo` (touch a row, or «Change» with an empty number),
`transferNumber` (the number typed by hand) and `transferAmount`. MedScan and
the Gladiator use it too: the number lives in `status.target`, and `_go()`
clears it when changing App. A hidden number stays `???` and the number goes
only in `data-number`.

Sending money is one function, `_runTransfer(app)`, for BangMe and the Bank.
The amount field updates the button's sentence and the remaining balance by
writing to the DOM (`_writeAmount()`), not by redrawing: a `render()` per digit
would steal focus. Money cannot be sent to a master's NPC: it has no sheet to
credit (a player's request to an NPC is paid by the master from the console,
see `money.md`).

## App identity

Every App has its colour, from the Claude Design project, **system Apps
included**. On a real phone green is the handset and blue the messages, and
that colour is the App's, not the taste of whoever sits at the monitor. The
theme accent stays for what is not an App: home, lock glass, call.

The open App's key ends up **on the shell** (`app-<key>`, from `appCurrent`
in `base`): everything below inherits, so variables are enough.

| App | Tint |
|---|---|
| Phone | green `#5ef2a0` |
| Messages | cyan `#35d0e0` |
| Gigs | amber `#ffc93a` |
| Notes | ice `#e0e6f0` |
| Settings | grey `#c9d1de` |
| Bank | acid `#d9f43a` |
| NCPD | blue `#2e8bff` |
| MedScan | pink `#ff2e6e` |
| Digital Gladiator | orange `#ff7a1a` |
| 4Tify | teal `#4ad9b5` |
| Ziggurat | slate `#8fa8c8` |
| StreetWire | magenta `#ff4f9a` |
| Shop | fuchsia `#e04ba0` |
| House | light blue `#8ec5ff` |
| HQ | ochre `#e8a33d` |
| Calendar | coral `#ff6b6b` |
| Corp Link | corp red `#e03b3b` |
| App Store, Netwatch Sentinel | violet `#9b6cff` |
| Patch Pro | green `#6ee7a8` |
| Braindance Player | violet `#b06cff` |

The DLC Apps have the prototype's: Alex `#5ad1ff`, ZPost `#c98cff`, Garden
`#6ee7a8`, BangMe! `#ffb02e`, HusTool `#ff8a3d`, Roach Race `#ff5f9e`,
WatchBox `#4ad9b5`, Brainwasher `#a0b6ff`, Elftracker `#8ef0d0`, Big IAAA
`#ffe45e`. App Store and Sentinel share a violet: never on the same screen.

A branded App redefines `--agent-accent` for its whole screen, so buttons,
icons, borders and figures follow with no other rule.

**The brand line** under the title is text from the language files
(`CPRX.Brand_<key>`, listed in `APP_BRANDS`): `brandCss()` turns it into a CSS
string, the shell carries it as `--app-brand`, and `::after` on the header
shows it with `content: var(--app-brand)`. An App without a brand renders
nothing. Until 0.21 the brands were CSS strings, Italian in the English UI.
The purchasable Apps' names are `CPRX.AppName_<key>`, read through a getter on
each `APP_PURCHASABLE` entry.

**The header reaches the edges** with negative margins cancelling the padding
of `.agent-screen` (`1.15rem` top, `0.75rem` sides). If that padding changes,
those change too, and with them the header's `top`, the same number negated.

**And the header does not scroll.** It is `position: sticky` at the top of the
screen, with a solid background (`var(--agent-bg)`) under the tint gradient.
It used to scroll away with the content, and the back button with it: the
dock has no home, so whoever went down a long list had no way out. The solid
background is needed because under a transparent header the scrolling text
reads through the title. An App that repaints the header (MedScan) restores
`var(--agent-bg)` as the last layer. See trap 53.

Beyond the tint, some Apps have a shape of their own: the Bank is a statement
(tabular figures, no frame), the NCPD a police terminal (all monospace, a
file with diagonal stripes), the Gladiator the arena glow, 4Tify a tactical
grid background. The list Apps lose their frames and become rows with
separators, and a job shows its status in the coloured line on the left.
