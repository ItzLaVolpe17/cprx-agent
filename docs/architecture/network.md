# The network: messages, calls, the post office

Every Agent has a **number**. Messages, calls and the Apps that need two
people go through it: you write another character's number and the two
Agents talk. Correspondence lives **only inside the Agent**: nothing appears
in chat and nothing stays there.

## Messages

The list is the prototype's: round initials, name and time on the first
line, preview and unread dot on the second. The time is `labelWhen()`: the
time of day if it is today, the short date if it is earlier, and "today" is
the **game calendar's** (see `time.md`). A bare time on a three-week-old row
says nothing, and a full date on this morning's row steals the name's room.

**The new-number field is not always open.** The pill at the bottom opens it
(`data-action="composer"`), and its state lives in `this._composer` on the
instance, like `_page`: walking into a thread and back must not leave it
open, and `_go()` clears it. It used to be a form row in the middle of a
list of conversations, and what you do when you open Messages is read the
ones that are there.

A thread's writing bar has the pill field and the send button in a full
round with the App's tint: it was the last square corner left under a thread
of round bubbles.

## Phone

**One App.** Contacts has no icon of its own: `APP.contacts` carries
`inside: "phone"`, which takes it off the home grid and says where to go
back after saving an entry (`_backInside()`). On a phone the address book is
not a separate application.

Inside, four tabs at the bottom, `status.phoneSheet`, `keypad` by default:

| tab | what is there |
|---|---|
| `favorites` | the same address book filtered on `favorite` |
| `recent` | the call history, with the outcome |
| `contacts` | the address book, with search, call and the add button |
| `keypad` | display, twelve round keys with letters under the digits, green key |

Favourites **are not a second list**: they are the `favorite` field on a
contact entry, and `_contextContacts(onlyFavorites)` is the same function.
A separate list of numbers would be a second truth to keep in step.

### The contact card

Above the four tabs there is a fifth that is not a tab:
`status.contactNumber`. It takes the whole screen, the tab bar stays, and
touching a tab closes the card.

**It opens from a number, not from an address-book id.** So it works for
whoever is not in the book too: if the entry exists, role, handle and notes
come from it; otherwise the number stays, with the "save to contacts" button.

Hiding applies here as everywhere: for a hidden number the digits are not
written, saving is not offered and the star does not appear. Calling and
writing work anyway, because the link goes through `data-number`, which is
not shown.

**Searches never look at the number**, in contacts, messages or generic
lists. Searching by number would reveal a hidden number by which row stays
in the list: the hiding would leak without the digits ever showing.

The contacts form is the generic one: `new` and `edit` accept a `data-app`,
and from there open the form of another App without a list to start from.

**The call history lives here, not in Messages.** `callsRecent()` groups by
`idCall` and works out the outcome from the chain: missed if there never was
an answer. The dot on the icon counts the missed calls not yet looked at
(`callsMissed()`, flag `callsSeen`).

**`conversations()` still reads calls too**, and it is not an oversight:
that is where hiding is counted, and an anonymous ring is an introduction
(`entryPresents()`). Taking them out of that function would uncover a hidden
thread. The filtering happens where things are shown, in
`conversationsSms()`.

### Group calls

A group call is the same `TYPE.CALL` entry with `members` and `toActors`
inside, the same two keys as group messages, already handled by `deliver()`
and `pending()`. No new register: the participants are the `members` of the
last entry that carries them, and whoever joins mid-call sends an entry with
the wider list.

Each person's state is read from their entries: who answered, who declined,
who hung up. Whoever does not appear is still ringing, and whoever opened the
call is on the line from the first ring. **`connected` is not `myStatus`**:
the caller is "on the line" by definition, but until someone answers their
screen must say *calling*, and `connected` also decides whether the call can
go to the background.

`missed` holds for the whole call, not for one party: whoever cancels a ring
nobody answered writes it, and from there the call is over for everyone.
Without that check, a cancelled call from yesterday rang again when the
Agent opened.

Whoever hangs up in a group leaves alone: the others stay, and the call ends
when nobody is left. Whoever left disappears from the participants, and the
name "Group · N" counts who is there now.

### The call in the background

`this._callBackground` lives on the instance, not in `status`, like `_page`:
`_go()` clears `status`, and moving between Apps must not bring back the
full-screen view. **Only an answered call** goes there: an incoming ring
always takes the screen. The action is `callToBackground`.

What is left of it is the strip at the top, which lives in `base` because it
renders outside the views. `_startStopwatch()` writes with
`querySelectorAll("[data-duration]")`: the same trap as the clocks.

## The post office

The archive is a flag on the actor, but a player cannot write on another
player's sheet: the message needs a way across the table. That way is a
hidden `ChatMessage`, an **envelope**, that lives as long as it takes to be
delivered:

1. the writer creates the envelope (`send()`), whispered to the parties and
   to the GMs;
2. the **postman**, one GM only, the first connected by id
   (`amThePostman()`), picks it up, writes a copy into the archive of both
   Agents (the GM owns every sheet) and then **deletes it**;
3. the window refreshes on its own, because `updateActor` spreads the flag.

Nothing ever appears in chat: the envelope is hidden by the stylesheet and by
the `renderChatMessage` hook, and a moment later it does not exist.

If no GM is connected the envelope stays **pending**, invisible, until one
arrives: `deliverArrears()` runs on `ready` and on `userConnected`.
Meanwhile `traffic()` reads the archive and the pending envelopes together,
without duplicates (`idEntry`), so everything works the same; the mail just
is not archived yet.

**An envelope deleted by someone else is delivered anyway.** The master's
"Clear chat", a module that prunes chat, a macro: they know nothing about
envelopes and used to take them away before delivery. A message vanished, a
transfer already charged to the sender never arrived. The
`deleteChatMessage` hook still carries the document with its flags, and
`saveEnvelopeDeleted()` delivers it. The envelopes the postman deletes
itself are in `DELIVERED` and are not saved twice; and if an envelope had
already gone through nothing changes, because credit, effect, archive, Garden
and Roach Race all check whether the thing is already done.

**The postman delivers one envelope at a time** (`inQueue("postman", …)` in
the hook; `deliverArrears()` uses the same queue). Delivery reads, changes
and rewrites archives (Roach Race's races, Garden's board, the NPCs'
archive), and two overlapping deliveries both read the old version: the
last to write erased the other. See trap 57.

An envelope has two ends, or more: `fromActor` and `toActor` for two-party
mail, `toActors` for a group. The postman writes a copy on each of those
sheets. See "Groups".

Only correspondence goes into the archive: `sms`, `call`, `challenge`,
`email` (`TYPES_TO_ARCHIVE`). `outcome` and `service` are service orders:
they carry a consequence, are consumed and disappear. A MedScan consultation
leaves its mark in the `medscan` flag; it does not also need a receipt in
the archive.

States are written nowhere: they are worked out by reading the chain of
entries with the same `idCall` or `idChallenge`. An unanswered ring expires
on its own after 45 seconds, a duel invitation after ten minutes, an open
call after half an hour, with no timer to stop when the window closes.

## Groups

A group **has no register**. There is no groups setting and no `groups`
flag: it exists in the entries. Every group SMS carries `idGroup`,
`nameGroup` and `members` (the numbers), and the thread is worked out by
reading them, the same way a call works out its state from its chain.

In the archive a group is addressed by a **key** `g:<id>` instead of a
number. `status.conversation` and the `readMarks` map accept both shapes,
because to them they are just strings; `keyGroup()`, `isKeyGroup()` and
`idGroupFrom()` are the only place that shape is written.

**One envelope, N copies.** `sendToGroup()` sends a `ChatMessage` with
`toActors: [id…]`, and the postman writes a copy on each sheet. `deliver()`
loops over `[fromActor, toActor, ...toActors]` and `pending()` looks in
there too, so a group works even while no GM is connected.

The member list is the **last entry's**. Everything follows from that:
leaving a group is sending a line with the shorter list (`_onGroupLeave`),
and from then on new entries do not name you and do not reach you. The old
ones stay on your sheet, as on a real phone.

**In a group the number is not hidden**, and it is a rule: `send()` forces
`anonymous: false` when there is an `idGroup`. A `???` among six people
would not be hiding, it would be a hole in the member list. The other half
follows: whoever hides their number from someone **cannot put them in the
group**. Hidden candidates do not appear in the list, and `_onGroupCreate()`
refuses even if the number is typed by hand.

A group thread has no call button and no save-contact: you call a person,
not six, and the address book holds a number, not a list. Every bubble
carries the speaker's name (`agent-bubble-sender`); without it a six-voice
thread is unreadable.

## Hidden number

Hiding is **per contact**, not wholesale: the mark lives on the address-book
entry (`concealed`) and holds only towards that person. `hideWith()` reads it
at send time and marks `anonymous: true` on the envelope. Whoever is not in
the book gets the number in clear.

The receiver sees nothing: a `???` instead of the name, no details, and
**the number appears nowhere**, not in the thread, not on the call screen,
not when calling back. The link stays, and goes through the number:
answering and calling back work anyway.

**It does not go into the address book.** A hidden number cannot be saved:
the button does not appear and `_onSaveContact` refuses anyway, because a
contact entry carries the number in full, which is exactly what hiding must
prevent. Contacts saved earlier show as `???` and cannot be opened for edit.

A conversation is hidden as long as **every entry that opens a contact** is
anonymous. Only SMS and a call's ring open a contact (`entryPresents()`):
answer, close and decline are bookkeeping, they come from me too and uncover
nothing. The count is done on the raw entries in `conversations()`,
**before** a call's chain is folded into one row. If the other side
introduces themselves once in clear, the thread is uncovered and stays so.
`numbersHidden()` carries the hiding into the contact list and into outgoing
calls: calling back a hidden thread does not write the number on the
display.

The GM is hidden from like everyone else: the postman sorts the mail anyway,
because that is code, not interface. The world setting `gmSeesHidden`,
**off by default**, opens it for tables that want the GM to see everything.
The check lives in one place, `seeInClear()`, and on the window side
everything goes through `_hidden()`.

**It is a table convention, not a lock.** The real number stays in the
entry, and the entry sits on the receiver's sheet: whoever opens the console
finds it. It exists to play "unknown number", not to hold against a player
who wants to cheat.

That said, the rule is: **a hidden number never ends up in anything the user
reads.** In `data-number` yes, it is needed for routing, but never in
rendered text and never inside a form field. That is why the phone's recent
calls open the thread instead of filling the display. `check.cjs` checks
exactly this: it strips the `data-number` attributes from the render and
looks for the number in what is left (`_forbidden`).

It applies to the envelope too, short-lived as it is: with `anonymous` the
`ChatMessage` alias is just `AGENT`, and `cardChat()` puts `???` in place of
the sender. The envelope's content still reaches every client.

## Deleting a chat

`deleteChat` removes from the archive (`removeFromThread()`, one `-=` line
per entry) the entries with that number at the other end, or, if the key is
`g:<id>`, those of that group and only those. It disappears from your own
sheet only: the other side's copy stays, as on a real phone. If an envelope
was still pending, those lines come back when the postman delivers it. It is
an edge case: it only happens when deleting while no GM is connected.

## Who applies the consequences

The Apps apply their effects on their own, but the effect must be written on
the sheet of whoever suffers it, and only an owner of that sheet can write
it. The message reaches every client, so `applicantOf()` elects one, the
first connected player, otherwise the first GM, and `fallsToMe()` lets only
that one through. Every other client ignores it.

Three paths, all inside the `createChatMessage` hook:

- `loser` on an outcome message → the client elected for that sheet calls
  `burnAgent()`, **if `outcomeAuthentic()` says yes**.
- `credit: { target, amount, reason, counterpart }` → money on the receiver's sheet, **only with a
  positive amount** (`applyCredit()`).
- `apply: { target, flag, value }` → the elected client writes that flag, **if
  `remoteAllowed()` knows it** (`applyRemote()`). Today only MedScan uses
  it, for a consultation paid on someone else's Agent.

### An envelope is not proof

The elected client writes on a sheet the envelope's sender does not own, and
anyone can create an envelope with one macro line: `ChatMessage.create()`
with the module's flags. Up to 0.14.0 the elected client did whatever it
found written, and from there a player could:

- **empty someone else's account** with a negative credit, which `credit()`
  treats as a charge;
- **burn their Agent** (and give them a concussion, if it is internal) with
  the outcome of a duel never fought;
- **overwrite any of their flags** (archive, contacts, bought Apps) or turn
  on an effect with the `changes` they wanted.

Now each path checks itself:

| path | the check |
|---|---|
| `credit` | `amount > 0`: the payer charges themselves before sending. A fake positive credit takes nothing from anyone: the sender can already write money on their own sheet |
| `apply` | the flag is in a closed list (`remoteAllowed()`), and value and effect **are rebuilt from the level** in `MEDSCAN_LEVELS`. From the envelope only the level and the end time are read, and the end does not go past the level's duration |
| `duel` | the answer was written by an owner of the challenged party, and the challenger has that invitation, written by one of their owners; the mode is read from the invitation |
| `loser` | the outcome was written by an owner of the challenged party; if the challenger lost, there is a **ranked** challenge of theirs written by one of their owners, still around as an envelope or archived with the `authentic` mark |

The `authentic` mark is set by the **postman**, in `deliver()`, by looking
at the message's author (`writtenBy()`); any mark written in the envelope is
cleared first. A challenge archived before this version does not have it, so
it does not burn: challenges expire in ten minutes, the hole is only during
the update.

The GM owns every sheet, so for these checks the GM can do everything. That
is right: the master at the table is trusted.

Everything that is **read** stays table privacy (see "Known limits" in
`CLAUDE.md`). This section is about what is **written** on someone else's
sheet, which is a different thing.

**Eurodollars:** `system.wealth.value` in the reference install.
`findEddies()` tries six known paths, then falls back on cash-type items.
A world setting forces the path by hand (`pathEddies`).
