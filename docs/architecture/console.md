# The master console

`AgentMaster` (`scripts/console.js`, tabs in `scripts/console/`, template
`templates/console.hbs` with one partial per tab in `templates/console/`).

## Who gets the console

`openProperAgent()` decides what the button opens. With a token selected (or
a character assigned to the user) it opens that actor's Agent. Without one, a
GM gets the console; a player gets the usual notice, because there is nothing
for them to open.

## The console is not an Agent

It used to be «an Agent too»: the same round shell, a status bar with the
time, `GM` and a number, a brand header, and a brand that changed with the
tab (green bank, blue NCPD, orange arena). The idea was that the master would
never wonder which window they had in hand. In practice the console looked
like somebody's phone, and ten screens in ten colours were the main reason it
felt confusing.

Now it is **a work panel**, on purpose:

- **no status bar**: no time, no `GM`, no number. Game time is in the Time
  tab, the master's NPCs in the Mail tab;
- **no phone shell**: sharp corners, no red line, no glass, sweep, notch or
  battery;
- **no brand header**: above the content a plain title (`titleSheet`) and the
  guide line, as in any work window;
- **entries in a column on the left, written out**: icon and word, in two
  groups, «At the table» and «Archives» (`groups` in the context,
  `.agent-console-side`). They used to be ten icons in two rows with an
  abbreviation underneath, and finding a tab meant recognising a drawing.
  Each entry is a **grid with two fixed columns** (icon, label) anchored left:
  see trap 43;
- **Foundry's font**, not the Agent's: the shell redefines `--agent-mono` and
  `--agent-titles` to `var(--font-primary)`, and labels lose capitals and
  spacing. Monospace capitals are the phone's voice, and here they made the
  desk look like another App;
- **one colour**, a barely warm white, for every entry. The shell always
  carries `app-console`, and `.agent-shell.agent-console.app-console`
  redefines the tint;
- **section titles without square brackets**: they are the Agent's title
  shape and are not needed here;
- **the window title is «Master console»**, not «Agent — …».

The `agent-shell` class stays on the root only because the button and field
rules go through it (trap 4): removing it meant rewriting them all. What makes
it look like a phone is cancelled by `.agent-shell.agent-console`.

The window title, Foundry's frame (the Agent has none), the entry column and
the font are enough to tell it from a player's Agent. The window is 720 wide:
two columns did not fit in the old 460.

Fourteen entries, **in the order they are needed**: table, mail, gigs, bank,
HQ, time, active effects, arena, session, then the archives: NCPD, City
Database, Corp Link, braindance library and Garden. Everyday tools first,
then what is filled in while the table is idle. The table comes first
because almost everything else depends on it: bank, mail, arena, effects,
badges and the summary run on the table's characters
(`AgentMaster.NEEDS_TABLE`). While the table is empty the console **opens
there**, and those six tabs show a notice with a button that leads there,
instead of six empty screens with no explanation.

Under the title there is **one line saying what the open tab is for**
(`CPRX.Guide.<tab>`, one key per tab). It is not a manual: it is the sentence
a first-time master does not know and no icon tells them.

**Bank** rows are one per character, closed (`<details>` inside
`.agent-account-row`): name, money, where they live and what they pay read
without opening anything. Open, the row has money and **housing and food**
(the HQ has a tab of its own). Housing and food are two dropdowns that write
on change (`select[data-housing]`, listened to in `_onRender`,
`_housingChange`): the master moves a character when the story moves them,
without asking the player to open House. Open rows stay open after a redraw
(`status.accountsOpen`), otherwise every payment would close them.

The **Time** tab has the same month grid as the Calendar App (`gridMonth()`,
`calMonth`, `calDay`): you touch a day, its events appear below, and «new
event» is born on that day. The date field stays in the form for moving an
event, but is no longer typed to create one. «Set the date» is folded: it is
done at the start of a campaign.

Console buttons **carry their label**, not only an icon: Credit, Debit,
Repair, Turn off, Save badge. An icon alone is fine on the phone, where the
gestures are every phone's; on a desk of fourteen tabs each row has its own,
and guessing what a disc next to a dropdown does is how you get the wrong
tab. Tables touched once (lodgings and food, an NPC's form, the group chat)
sit folded in a `<details>` (`.agent-console-fold`): they are there, but not
between the master and what they do every session.

NCPD, Ziggurat, the company archive and the shard library are the four shared
archives: world settings written only from here, read by anyone with the App.
The Corp Link tab runs **the whole** App: archive, the table's badges and
installation, because a player's phone has none of this. The arena shows who
has a gladiator linked, how it is going, and repairs a burnt Agent for free.

## Active effects

**None of the Apps' effects reliably turns itself off**, and that is why this
tab exists. A MedScan consultation dies when `game.time.worldTime` passes its
time: if the table does not advance the world clock (and with `advanceTime`
off it never does) that `+1` stays on for ever. A 4Tify mark waits for the die
to be spent, and Ziggurat's city never expires. From here the master sees them
all, knows which have expired but are still on the sheet, and turns them off
with a button: they own every sheet, so they write directly, without
envelopes or elected clients. Whoever adds an App with a persistent state adds
it to `_contextStates()` and to the allow-list of `_onRevokeStatus()`.

The same tab has two buttons that turn nothing off. **WatchBox is triggered
from here** («Trigger», with an optional note, «steps in the corridor»): the
master knows whether someone entered the room and beat the Stealth check, and
without this button the alarm never went off. `triggerWatchbox()` writes the
alarm in the room log and sends the owner a ringing notice. And **HusTool
troubles** stay here until the master marks them «Done»: on a 10 the rulebook
sends them to the encounter table, and the chat card alone got lost. The
postman also gets a popup the moment it happens (`TROUBLE_SEEN` in
`agent.js`, like `PROPOSALS_SEEN`), and the session summary counts them among
the things to sort out.

## Writing as someone

The console is nobody's phone. To write *as* someone the master has two
roads: **impersonate** an actor (it opens their real Agent, with their
number, no new machinery) or one of their **NPCs**, who have no sheet. The
recipient is picked from the table's list (the master does not have to
remember the players' numbers), and the free field stays for whoever is not
at the table. NPCs live in the world setting `identityMaster`, each with its
own archive: `_route()` recognises them and returns `actorOther: null,
toMaster: true`, and the postman writes a copy in the touched NPC's archive as
well as on the recipient's sheet. They are the only correspondence with no
actor behind it, and the only one written to a setting instead of a flag.

«Free number», in older comments and names (`numberFree`, `textFree`), is
the old name of a master's NPC.

## The session summary

The **Session** tab says what happened at the table since the session began:
for each character the money and REP gained or lost, the bank movements, how
many messages, mails and calls; the mail that reached the NPCs; how much game
time passed; and **what is left to sort out** (money requests to NPCs, HQ
proposals, open downtime declarations, expired effects still on a sheet), each
with the button that leads to its tab. «Copy the summary» puts it on the
clipboard as plain text, for the campaign diary.

**It keeps no log of its own.** It reads the ones that exist (the bank log,
the archive, the system's ledgers) and cuts them at the start time. The only
thing written is the world setting `session`:

```js
{ start, world, eddies: { idActor: n }, rep: { idActor: n } }
```

`start` is real time (`now()`, the server's time), and everything is cut on
it: a session is an evening at the table, and in one evening the master can
pass a month of game time or not a minute. `world` only says how much game
time passed. The two snapshots exist because **the reputation ledger has no
dates**: without knowing how much REP there was at the start of the evening,
«+1 tonight» could not be said. Whoever joins the table mid-session has no
snapshot, and their difference stays empty instead of being invented.

**A new session starts by itself** on the postman's first start if the last
one began more than twelve hours ago (`SESSION_EXPIRES`): a master who forgets
to press must not find three evenings in one summary. The «New session»
button is there anyway.

The sums are done by `summarySession()`, pure, which `check-session.cjs`
tests: a call counts once even if the archive holds a chain of ring, answer
and hang-up, and an entry that passed through the post office twice counts
once (`idEntry`).

## The master's mail: three screens

The first version put everything on one screen (recipient list, free field,
open thread, three send buttons, the group chat folded below) and a master at
the table did not know where to start. Now the Mail tab shows **one thing at a
time**, like the phone (`status.mailView`):

| screen | content | reached by |
|---|---|---|
| **list** | «New message» and the conversations: round initials, name, preview («You: » if the last one is yours), time, unread dot, bin | default, and «All conversations» from a thread |
| **new** (`mailComposeView`) | three numbered steps: **To whom** (table checkboxes `mdest-<number>` plus the free field), **How they receive it**, **What you write** | the button at the top of the list |
| **thread** (`openThread`) | bar with «All conversations», name, Call and Delete; the bubbles; the reply below | touching a row, or sending to one person |

«How they receive it» is a dropdown (`mailHowSend`), not two buttons: **each
privately** (the same line in separate threads, nobody knows about the
others) or **a group chat** (one thread with the master in it). For a single
person the choice does not matter, and the note below says so.
`mailNewSend` reads the dropdown; `consoleMailSend` replies **only** in the
open thread.

Above the two tabs is **who you are making speak**: the NPCs, one card each,
and «Edit» below for the chosen one's name and number. Without NPCs, the form
to create one is the only thing in the tab.

The master's unread marks live in each NPC's `readMarks`, the same shape as an
actor's: opening a thread marks it read (`_markThreadRead()`). The open
thread scrolls to the bottom by itself (`data-thread-open`), once per thread.

## Calls to NPCs

They used to ring into the void: the player called the free number, the
console had no call screen, and after 45 seconds it was «missed». Now under
the console title, **on any tab**, a strip appears (`.agent-console-call`)
with Answer and Refuse, or Hang up and the duration once on the line. On
arrival the console opens by itself, rings and sends a notice
(`notifyMaster()`); for SMS and mail there is the notice, not the window.

There is no second call machine. The body of `callCurrent()` became
`statusCall(entries, myNumber, options)`, and the console calls it on an NPC's
entries (`trafficMaster(id)`: their archive plus the envelopes still around
that touch them, like `traffic()` for an actor) with `covers: false`: the
master sees numbers, hiding only applies inside an Agent. From a player's
thread «Call» (`masterCall`) starts a call from the chosen NPC.

`callMaster()` with no arguments looks at **every** NPC, the chosen one first:
the fixer rings while the master is writing as the cop. The call carries
`identity`, and Answer and Hang up speak with the called NPC's voice, not the
chosen one's. With several NPCs the strip says whom it is for («for Sgt.
Ortega»), and the called NPC's card carries the handset.

A one-second interval (`_startRing()`) updates the duration by writing to the
DOM and redraws only when the call's face changes (ringing, on the line,
over), like the Agent's clocks. It is stopped on close.

The console redraws from outside with **`refresh()`**, like the Agent (trap
41): every incoming message used to redraw it and take the half-written reply
with it.

## The master's mail: messages and mail

At the top of the Mail tab there are two tabs, **Messages** and **Mail**
(`status.mailMode`). Mails live in the same archive as messages
(`identityMaster().thread`) but do not mix: on the recipient's phone they end
up in ZPost and not in Messages, and here they have their own tab, with the
new ones counted next to the name.

The console used to **discard** them: `_contextInbox()` read only SMS and
calls, and a player's mail to the free number was archived and seen by
nobody. And deleting a chat took the mails with that number along:
`_onConsoleMailDelete` now leaves alone everything that is not an SMS or a
call.

A new mail goes to the checked recipients plus the numbers typed by hand,
**one each** (`mailSend`): nobody sees the other recipients, like «Send» for
messages. It has a **signature** (`mailSignature`, by default the chosen
NPC's name): it is the sender the player reads («Arasaka · Human Resources»,
«Night City Trust»), and it wins even over the name the player gave that NPC
in their contacts (`_senderMail()`), because on a mail the sender is what is
written. Replies still go back to the NPC's number.

Mails opened from the console live in the NPC's `mailRead`, which
`cleanIdentity()` must return: `writeIdentityMaster()` rewrites the whole NPC
starting from there, and a field it does not return is lost on the first
write.

## The master's NPCs

The master plays many NPCs, and many have no sheet: the fixer, the Arasaka
switchboard, the fence. There used to be **one** free number, and all mail
ended in one archive: a player writing to the fence saw him answer with the
fixer's name. Now NPCs are a list, and each has **its own archive**:
messages, calls, mails, read marks and closed requests. Two NPCs do not read
each other's mail, like two phones.

```js
// world setting `identityMaster`
{ identity: [{ id, name, number, thread, readMarks, mailRead, requestsClosed }], active: id }
```

**The old shape is still read**: a single object with `name`, `number` and
`thread` becomes a list of one NPC with the fixed id `free` (`dataMaster()`),
and the first write saves the new shape.

Two ways of asking, and the difference matters:

| who | what it uses | why |
|---|---|---|
| the console writing, marking read, deleting | `identityMaster()`, the **chosen** NPC | it is the one the master is talking as |
| whoever routes: postman, `_route()`, `send()`, notices, the name on an Agent's display | `identityForNumber()`, `numbersMaster()`, `entryOfIdentity()`, **all of them** | a player writes to the fixer even while the master speaks as the cop |

The postman writes the copy into the archive of **every** NPC the entry
touches (from them, to them, or them among a group's members) and only those.

Every write to the NPC archives goes through `editDataMaster()`, which reads,
changes and writes inside the queue `"npc"` (trap 57): the postman archiving
and the master marking read no longer erase each other.

`identityMaster()` without NPCs returns a shell with `id: null` and
`number: ""`: whoever reads it does not need to check for `null`.
`writeIdentityMaster()` on an NPC that does not exist creates one **only if
the write carries a number**: marking a thread read without NPCs used to leave
a nameless NPC in the list.

**A number belongs to one only.** `numberMasterAvailable()` refuses an
actor's number and another NPC's, and `assignNumber()` never gives an actor an
NPC's number: two ends with the same number would mean mail delivered at
random. «Random number» fills the field and does not save: changing an NPC's
number in use by mistake means the players cannot find it any more.

In the console NPCs are **identity cards**, not pills: round initials, name,
number. Messages and Mail, just below, are pills and choose *what you look
at*; NPCs choose *who you are*, and with the same face they looked like two
rows of the same filter. The dot says something arrived for that NPC
(`unreadMaster(id)`), and the total sits next to the console's Messages entry.
Changing NPC closes the open thread and mail (`_clearMail()`): they were
someone else's mail.

Deleting an NPC takes its archive; the conversations on players' phones
stay, but from then on the number does not answer («number does not exist»).

Notices say which NPC received something («Sgt. Ortega · message from
Kiwi»), and an NPC writing to another NPC is not incoming mail:
`_recipientsChecked()` removes them from the recipients, and `notifyMaster()`
does not ring.
