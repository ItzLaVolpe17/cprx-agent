# Time: calendar, game dates, downtime

`worldTime` is a counter of seconds with no date: Foundry v12 has no
calendar. The module makes the date (`instant()`), by putting that zero on a
real day: the **`dateZero`** setting, `2045-01-01` by default.

Sums are done **in UTC**, and it is not pedantry: with local time a world
played across a daylight-saving change moves midnight by sixty minutes and
the days start to slide. `Date.UTC` plus the `getUTC*` methods keep days
exactly 86400 seconds wide. How many days February has, leap years, what day
of the week it was: `Date` already knows. **There is no hand-written
calendar arithmetic**, on purpose: it is the kind of code that looks right
for years and then gets one year in four wrong.

**If `worldTime` does not start at zero, `dateZero` must move.** It only
takes a calendar module passing through once, and `worldTime` is in the
billions: with the zero in 2045 the date read lands in 2150. In the test
world `worldTime` was a Unix timestamp, and `dateZero: "1970-01-01"` puts
the date back in 2075.

That said, **`dateZero` is not the way to choose the setting's year**: for
that there is "set the date" in the console, which writes where you want to
be and goes there. `dateZero` is only the anchor between Foundry's counter
and the calendar, touched once or never.

## Setting the date by hand

`timeFromDate()` is the inverse of `instant()`: from a written date and time
it returns the matching `worldTime`. If the date does not stand up it
returns `null` instead of falling back: a silent fallback here would move
the campaign to a year nobody asked for.

**The jump triggers nothing**, and without that it would not work: moving
the campaign from 2075 to 2045 is thirty years, and the hook would count
three hundred and sixty firsts of the month, charging twelve rents to people
who have not played a turn yet. Setting the date is configuration, not time
passing.

The way is the `JUMP_MANUAL` constant, passed in the options of
`game.time.advance(seconds, options)`. Foundry carries them to the hook on
**every** client: `ClientSettings#setWorld` passes them to
`Setting#update`, and `Setting._onUpdate` calls `onChange(value, options,
userId)`, which for `core.time` is `GameTime#onUpdateWorldTime`, which in
turn passes them as the third argument of `updateWorldTime`. Checked by
reading the sources, not assumed.

Going back is allowed, with a confirmation: what has happened stays
happened, and moving forward again the month triggers again.

**There are two week numbers, for the same reason.**
`weekOfGame()` counts weeks from the clock's zero and is the **key** a
downtime declaration hooks to its week by: stable, never shown.
`weekOfYear()` is the ISO week of the year, always between 1 and 53, and
**is the one shown**: in a world with the clock already far along the key is
worth five thousand, and "week 5492" says nothing to anyone. `labelWeek()`
turns a stored key into the number to show. Whoever sorts a list of weeks
sorts by key, never by label: two weeks of different years have the same
number.

## Who triggers the consequences

The hook is **`updateWorldTime`**, not the console's buttons: so the
consequences trigger even when something else moves the clock (Foundry's
bar, a macro, another module). `timeAdvanced()` lets **one GM only**
through, the same elected one that acts as postman (`amThePostman()`): with
three GMs connected the rent would be paid three times.

**Forward only.** If the master turns the clock back nothing happens, and
moving forward again the month **triggers again**. Turning time back is a
correction, and correcting must not empty wallets.

How many fees: `monthsCrossed()` counts the firsts of the month crossed,
capped at twelve (`MONTHS_MAX_IN_A_HIT`). The "next month" button does not
jump thirty fixed days but works out the seconds actually missing
(`secondsToMonthNext()`): thirty fixed days slide the date by a few days a
year, and after a while the first of the month no longer falls on the
first.

## Dates are read in game

**Every date and time the Agent shows is the game calendar's**, not the
player's computer's: message bubbles, notifications, the phone's recent
calls, the bank log, App rows, the status bar clocks. A message written at
11 p.m. on Tuesday at the table arrived when the campaign says.

So every new entry carries **two** instants:

| key | what it is | used for |
|---|---|---|
| `when` | `now()`, real milliseconds, the same on every client (the server's clock on the GM's anchor) | deadlines (rings, invitations, calls), ordering, deduplication |
| `world` | `timeWorld()`, seconds of `worldTime` | everything that is **shown** |

`when` stays because deadlines must be measured in real time: a ring lasts 45
seconds even if the master does not touch the clock for three hours.

The functions are `moment(entry)` (the calendar's milliseconds, or `null`),
`timeOf()`, `dayOf()`, `momentText()`, `todayGame()` and `labelWhen()`. All
in UTC, like the rest of the calendar. **An old entry without `world` shows
`—`**: guessing its game date from real time would mean inventing it.

And a consequence to know: **if the master does not move time forward, the
Agent's clock is stopped**, and a whole day of messages carries the same
time. It is right (in game zero has passed) but it should be said at the
table.

## Time notices

The "new week" and "new month" notices do not go through the archive (they
are not correspondence, have no sender and cannot be answered), so they live
in the actor's `calendar` flag (`{ notices }`, written by `markNotice()`),
which is the **fourth source** of `_contextNotifications()`. The kind is
always `master`: the rent charge already has its line from the bank log, and
repeating it would double it.

`calendar` and `housing` are in `updateActor`'s list of quiet keys: when time
moves forward the module writes on every sheet of the table at once, and
without that a month ticking over buries the table in small windows.

Notices in the `calendar` flag also carry `app` and `icon`, so other Apps use
them (Garden, gigs, HQ), and one with `ring` makes the phone ring:
`playNotices()`, from the `updateActor` hook, rings once per notice and never
for those older than the client's start.

## Downtime

The activities (`ACTIVITY`) are **labels, not mechanics**. The player
declares what they do with the week, the master reads, decides, writes the
outcome and closes. The module rolls nothing and touches no sheet.

It is deliberate. Automating healing, IP or pay meant guessing where they
live on the sheet: the trap already paid for with effects, where a renamed
field breaks everything without a word. Here nothing can break silently,
because nothing is automatic.

One declaration per week, in the actor's `downtime` flag. Until the master
closes it the player can still edit it; closed, it is not touched again. The
console's queue runs over **all** actors, not the contacts: whoever declared
has a right to an answer even if they were taken off the table.

## The shared calendar

The table's calendar (`calendar`, world setting) is filled in by the master
from the console: title, day, text. It is the only part of the calendar not
in flags, like the NCPD and Ziggurat.

**An event is born private.** Often it is a master's note (the raid coming
Thursday, the fixer who will betray) and a note that lands on everyone's
phone by mistake cannot be withdrawn. The "Who sees it" drop-down has two
entries: "only me" (`private: true`, the default) and "the table". The
Calendar App reads only `calendarPublic()`; the console shows them all, with
the padlock on private ones. When an event becomes public (new, or a private
one moved to the table) every player gets a notice with sound
(`markNotice()` with `ring: true`); editing one already public does not ring
again.

The console's **Time** tab has the same month grid as the Calendar App
(`gridMonth()`, `calMonth`, `calDay`): touch a day, its events appear below,
and "new event" is born on that day. The date by hand stays in the form for
moving an event, but it is no longer typed to create one. "Set the date" is
folded: it is done at the start of a campaign.
