# What the Apps do

The Black Chrome Apps and those of the DLC **"All About Agents"** each have
their own screen. The rules are the book's; the automation also applies the
consequences.

**Empty Apps stay faithful to the book.** HusTool *is* a button that gives
ten eurodollars, Big IAAA *is* a passive +1. What fills them is data the
module already has and flavour text from closed lists, never a new rule: no
caps on side jobs, no modifiers, no "biometric data" the book does not state.
It is the lesson of the first Elflines and the first HQ, thrown away because
they were invented.

## Black Chrome

| App | what it does |
|---|---|
| Digital Gladiator | You link **your gladiator's sheet** (a real actor in the world, the book's Rank 4 Solo) and challenge a number. Two modes: **friendly**, which burns nothing, and **ranked**, to the death. The duel runs in rounds: initiative, hits, armour absorbing, until one is at zero. Whoever loses a ranked duel has their Agent destroyed, and if it is internal a concussion too. Every duel leaves a line in the record. See "The arena" |
| 4Tify | Scan a cover, five minutes. If a GM is acting the world clock really moves forward. The mark stays on the sheet until you spend the extra damage die, which the App rolls and puts in chat. Under the field are the **core book's covers with their HP** (`COVERS`): touching one writes the name, and the mark carries the HP. Past marks live in the history (`fortifyHistory`), with the die spent |
| NCPD | Read-only terminal. You browse the list and open the file; **putting someone on file is done from the master's console**, not from here. No searches, no photos, no requests: if a face is not on the list, it is not on file |
| MedScan | A Trauma Team specialist on the line. 100 E$ for an hour: **+1 to First Aid and Paramedic** to Stabilize or do a Quick Fix. 500 E$ for four hours: **+1 to Surgery or Medical Tech**. A **Trauma Team Executive** subscriber does not pay (the `traumaExec` flag forces it without the item). The App says what the consultation is for, not only how long it lasts, and it can be turned on for someone else's Agent |
| Ziggurat | The **City Database**: the city's one-stop desk, from venues to concerts to services. The master fills it in from the console, whoever has the App browses by category and searches it. The consultation button stays: it rolls the local-knowledge check plus the guide's bonus |
| StreetWire | Your name on the street: the sheet's REP, the book's level, how far the name reaches, and the log of how you got there, which is the system's, not a copy. The master moves it from the console, with a written reason. See `money.md` |
| Braindance Player | The library of shards that reached you, the five sensory filters and the player. Playing moves the world clock forward by the recording's length (if a GM presses) and, if the shard has a threshold, rolls **Resist Torture/Drugs** and puts the total next to the DV. The master writes the shards from the console: a phone does not decide what is inside a BD |

## The DLC "All About Agents"

Ten Apps, price and availability from the book's table. They are all in
`APP_PURCHASABLE` like the others: bought from the App Store, nothing
different in the purchase round.

| App | cost | what it does |
|---|---|---|
| Ask Alex Anything | 0 (free) | "Search and examine information on the local CitiNet." The local CitiNet is **three public archives the module already has**: Ziggurat's City Database, Garden's posts and the calendar's public events (`searchCitinet()`). No NCPD file, no mail, no master's notes. Before searching it shows the Database categories with their entries and the recent searches. The summary is the count of entries and sources, not generated text. The button rolls a real **Library Search** check: STAT + skill + the Agent's bonus, and the last roll stays written next to the **core book's DV scale** (`DV_LEVELS`): the master picks the DV, the App says where the number reaches |
| ZPost | 0 | Mail. Correspondence like SMS (same archive, same post office) but with a **subject** and long text, so `TYPE.EMAIL` keeps it apart: it does not show in Messages, nor the other way round. Write, answer, forward and delete; it arrives with sound, notification and banner. See "ZPost" |
| Garden | 0 | The local Data Pool: the table's board. It is the **only shared archive the players write on too**, so posts travel as envelopes and the postman files them. The heart is per number, not a counter: it lives in the list of whoever gave it. Under every post are the comments, and each person deletes their own posts and comments. The master moderates from the console. See "Garden" |
| BangMe! | 10 E$ | "Transfer money between two Agents with the App installed." The money is the sheet's and the path is the Bank's (direct charge, credit on the envelope, the same function). The gesture changes: three steps, to whom (from contacts), how much (ready amounts), confirm |
| HusTool | 20 E$ | "I want cash": half an hour, ten eurodollars, a 1d10. On **1** it goes wrong and you get nothing; on **10** it works out but there is trouble and the master rolls on the encounter table. Money is really credited, time moves forward if a GM presses. The **three offers** come from a closed list (`HUSTOOL_JOBS`) and are **titles only**: each lasts, pays and rolls the same. They change when you take one (`offersHustool()` with the round from `roundHustool()`: the id of the last side job, because the history stops at `HUSTOOL_HISTORY` and counting it used to freeze the offers at the sixtieth), not at every render. The history drops the oldest but **not open trouble** (`addHustool()`): it stays until the master marks it "Done". The last outcome reads in the App, and trouble reaches the master (see `console.md`) |
| Roach Race | 20 E$ | A cockroach race the table bets on. Whoever opens the race gives everyone a minute to pick, then the six run. Each roach has at least four bets from the network, and only the counts show, not the names. See "Roach Race" |
| WatchBox | 50 E$ | Five minutes to map the room, then the Agent stays there and rings. Two real limits: **it does not work with an internal Agent** (it must be left in the middle of the room) and it is evaded with **Stealth DV 13**. The master triggers it from the console: the alarm goes into the room's log and the phone rings. The grid map is decoration (`aria-hidden`): the last alarm lights a cell chosen from its id, it does not say where someone came in |
| Brainwasher | 50 E$/month | The fee is really paid: `monthly: true` in `APP_PURCHASABLE`, and `renewSubscriptions()` collects it with the rent while the App is **installed**. Without money the subscription lapses and the App is uninstalled; reinstalling pays the month. One hour a day for a week, then 1d10: **even**, the therapy lasts a day less; **odd**, a day more. It counts **world days**: two sessions in the same day do not count twice, otherwise the week's cycle closes in three seconds |
| Elflines Elftracker | 50 E$ | The Elflines Online elf made with R. Talsorian's rules: nine STATs, twenty-two skills, Rank 0 to 10, title, hit points, gold, armoury, subscription and the enchanted Stone of "Magic Returns". The module rolls nothing on it: it is the sheet, not a second character. See "Elflines Online" |
| Big IAAA | 100 E$ | Raises the Library Search bonus from +2 to +3, with a real ActiveEffect. And it sends data to the Ziggurat: it is in the book, it is on the screen, **and it cannot be turned off**. The "data sent" log (`telemetryIaaa()`) is made only of things the Agent really has (Alex's searches, how many contacts, how many outgoing mails, how many Garden posts, the GPS) and invents no traffic |

**BabelChat is not here**, on purpose: it is the Messages App, which the
Agent already has built in. Adding it would be a second icon for the same
thing, the same mistake Contacts and Phone used to make.

Three things to know before touching them:

- **Big IAAA's `+1` is a difference, not a total.** The built-in +2 is
  already there for anyone with an Agent in hand, and this module does not set
  it: adding 3 on the effect would mean +5 at the table. The key is
  `bonuses.librarySearch`, checked against the system's sources like the
  others (see `effects.md`).
- **`traffic()` returns raw entries**, without `outgoing`: whoever uses them
  computes it. `conversations()` does it for SMS, `_contextZpost()` for mail.
  Whoever forgets finds the "sent" box always empty.
- **A Garden post is signed with the handle**, not the sheet's name: on a
  public board goes the street name. And it is signed, full stop: whoever
  wants to stay hidden does not post.

WatchBox and Brainwasher leave a state on the sheet and so live in the
console's `_contextStates()`, with the button to turn them off. Big IAAA is
there too but **without a button**: it is the App bought, like Ziggurat.

## Elflines Online

The first version was **invented**: races, classes, six attributes, level 1
to 60. Only the price was real. Now it follows the books, which are free on
R. Talsorian's site (downloads page, Elflines section):

| book | what comes from it |
|---|---|
| Elflines Online (core) | creation, skills, Ranks, titles, armoury, death, subscription |
| Expansion Pack 1 | the ready-made characters, on which the sums are tested |
| Daeric Sylar's Guide | the world's 26 places, from Elfhold to Heart of Miasma: the "last camp" is picked from there |
| Magic Returns | the enchanted Stone and the forty spells |
| World Map, The TCG | nothing: the map is an image, the card game is another game |

**The PDFs and their extracted text are not in the repository**, and must
not end up there: they carry the name of whoever downloaded them.

The rules, and where they live in code (`ELO_*` in `elflines.js`):

- **Creation** like a Cyberpunk RED character without a Role: 50 points on
  nine STATs (no LUCK), each between 3 and 8, and **they must all be spent**;
  60 skill points, none above 6, ×2 skills cost double, Elvish starts at 4
  for free. Skill points may be left over: Expansion Pack 1's Wayfarer spends
  58. 200 gp for the armoury, and what is left stays. `eloValidCreation()` is
  the only place these rules live: the live counter and saving both use it.
- **Magic** (INT, ×1) is taken at creation only by buying a Stone, 10 E$
  from the real wallet. After that it rises with Rank only if the elf is
  attuned.
- **Rank** from 0 to 10, and it is not written: it is the number of
  `progress`. At Ranks 1–3 one STAT goes up by one; from 4 to 10 either a ×2
  skill by two, or two different normal skills by two each. Nothing goes past
  10. `eloRankUp()` refuses everything else, and going back removes the last
  step, which is why creation STATs and skills and progress live apart.
- **Title** at Rank 3: the STAT raised most in the first three Ranks. Three
  different STATs make a Wayfarer. Before 3 there is only "aims for". Title
  names are English and not translated.
- **Hit points** as in Cyberpunk RED: 10 + 5 × (BODY+WILL)/2 rounded up;
  seriously wounded at half, Death Save = BODY.
- **Death**: you respawn at the last camp and pay a 2000 gp tax. Whoever
  lacks it stays sick (MOVE 1) until they pay.
- **Gold**: 1 E$ = 100 gp, bought with real money from the Bank. A Rank 10
  account is worth 500 E$: the sheet says so, the table makes the sale.
- **Subscription**: 20 E$ a month, **included from Generic food up**
  (`eloSubscriptionIncluded()`, which compares with the generic food's cost,
  so it holds for homebrew entries too). Otherwise `renewSubscriptions()`
  collects it with the rent; without money it is suspended and a notice
  arrives.
- **The Stone**: attuning uses a stone and gives three random spells (coin
  plus d20 over the forty). Empowering and evolving use one each. The Breach
  gives one per game week (`weekOfGame()`). The stone's name is the syllables
  in Old Elvish, in **reverse alphabetical order of the English name**: the
  book's example, Zazzowavifizz, sits in `check-elflines.cjs`. Spell names
  are translated; the order stays the English one, otherwise the same stone
  would have two names.

Spells **are not cast from the App**: the roll is INT + Magic + 1d10 against
the range's DV, with the HP cost, and the table does it. It is the same choice
as downtime.

**A first-version account is not converted.** There is no honest way to
derive nine STATs from six attributes the game does not have:
`statusElflines()` recognises it (`version !== 2`), the sheet says "account
to redo", and creation restarts with name and guild already written.

The Italian skill names are the module's translation, not babele's: these
grouped skills are not in the system's tables.

## ZPost

Mail had the archive and the form, and nothing else: a mail arrived with no
sound, no notification, no banner and no dot, and whoever did not open ZPost
on their own never saw it. Now it arrives like a message
(`notifyRecipient()` has its own `case`, dashboard and banner show it with
the subject, the icon carries the count of new ones) and touching it opens
**that mail**, not the inbox (`data-email`, read by `_onOpenApp()` and
`_onBannerOpen()`).

**Unread is per mail, not per thread.** Mail has no threads, and opening the
inbox does not mean having read everything: the mark lives in `zpostRead`, a
list of `idEntry`, not in the messages' `readMarks` map.

**Writing has its own screen** (`status.zpostWrite`): at the bottom of the
list there used to be an always-open form, the same mistake Messages had
already removed. The recipient is picked from contacts (a drop-down that
fills the number field without re-rendering, listened to in `_onRender`
because ApplicationV2's actions are clicks) or typed.

**Answering writes the number nowhere.** The button used to put the sender's
number into the form field, and with a hidden sender it was the only spot in
the Agent where hiding broke. The number now lives in `status.zpostTo`, which
is not rendered: on screen there is "To: ???". The subject takes "Re: " once
only (`subjectAnswer()`), and "Forward" carries the text with a header saying
who it came from, `???` if hidden.

"Delete" removes the mail from your own sheet (`deleteMail()`), like a chat:
the other side's copy stays.

## Garden

**It has the shape of a real social network**, and that is not a detail: a
board of panels with an always-open form above does not read as a feed. The
feed is an edge-to-edge column (avatar on the left, bold name and faint
`@handle` on the same line, the text, the action bar with the counts next to
the icons) with two tabs on top, "For you" and "Your posts"
(`status.gardenFeed`). You write from the round floating button at the bottom
right, on its own screen (`status.gardenWrite`) with the 280-character
counter (`GARDEN_CHARS`). The post opens by touching its text
(`status.gardenPost`): the big post above with date and counts, the replies
"in reply to @…" below, the field to reply at the bottom.

The `@handle` is the street name written as a handle (`handleSocial()`),
**not the number**: on Garden the number appears nowhere. The avatar's colour
comes from the name (`tintAvatar()`), so the same author always has the same
round.

The counter updates by writing to the DOM, not re-rendering: a field with
`data-count-chars="<key>"`, its ring `data-counter`, and the
`data-needs-text` buttons that stay off while the field is empty. Patch Pro
uses the same hook.

Every change to the board (publish, comment, delete, the heart) is **an
order** (`{ action, id, … }`) and goes through one pure function,
`opGarden(entries, order)`, which returns the new entries or `null` if nothing
changes. Only two hands call it, because `gardenPatch` is a world setting:
the postman, inside `deliver()`, for players' envelopes (`sendGarden()` →
service envelope with `garden: order`), and the master directly from the
console (`runGarden()`).

**Permissions live in `opGarden()`, not in the buttons**, because the
envelope can be reached by macro too. A player deletes only what carries
their number, post or comment. The master (`master: true`) deletes
everything, and `deliver()` grants that only to an envelope written by a GM:
an order's number is always the envelope sender's (`f.from`), not the one
written inside. Deleting a post takes its comments with it.

**Every order is idempotent.** A pending envelope can go through twice (from
the hook and from `deliverArrears()`) so the heart carries the wanted state
(`on: true|false`), not "toggle", and a comment or a post with an id already
present is not doubled. The heart used to be a "toggle" run in the hook: a
pending envelope never applied it, and one applied twice removed it. Old
envelopes with `gardenHeart` are translated by `deliver()`.

A comment has the same shape as a post, without hearts: `{ id, author,
number, text, when, world, master }`, at most `GARDEN_COMMENTS_MAX` (40) per
post, then the oldest drop. The comment field opens one post at a time
(`status.gardenCommenting`).

The master posts and comments **with the signature they choose** (by default
the chosen NPC's name, otherwise "Garden Desk") because on a public board an
NPC speaks, not "the master". The entry carries `master: true`: in the
console the "yours" tag shows, in the Agent nothing, so no player knows which
NPC is the master.

**A comment notifies the post's author**, with sound and a line on the
dashboard (`notifyAuthorGarden()`, called after a successful `comment`). It
does not ring for whoever comments on their own post, and there is no notice
on the master's posts: an NPC has no phone to ring.

## Roach Race

It used to be a dice roll with a chat card per game, and the table drowned in
them. Now it is a **horse race with cockroaches**, and nothing goes to chat.

Anyone with the App opens a race (`roachOpen`): a minute starts
(`ROACH_WAITING`) in which whoever has the App picks who to bet on, and can
change their mind until the start. Players get a notification with sound;
the GM does not, the GM does not bet. At the start six roaches chosen from
twelve run (`ROACH_STABLE`, proper names, not translated), and whoever
arrives first makes their backers win. No money is bet: races and wins are
counted.

**The network fills the race.** Each roach has from four to twelve bets that
do not come from the table (`ROACH_NETWORK_MIN`, `ROACH_NETWORK_MAX`): the
first four are there from the opening, the others arrive **during the
waiting minute**, each at its own moment (`enters`, a fraction of the wait).
A race that fills while you watch looks alive; one that starts full looks
like a written number.

**Only the counts are on screen**, never the names: "7 people bet on this
one", and a mark on the roach you picked. The names next to the lanes were
noise, and between players and network they made it obvious who was real.
`countBetsRoach(race, bets, now)` adds the network already in and the table's
bets; the timer calls it five times a second and writes the numbers to the DOM
(`data-roach-how-many`, `data-roach-tot`). At the start the network stops
growing: `elapsed` is cut at 1.

**The race is decided entirely by the seed.** `trackRoach(seed)` derives the
stable, the network, the race step by step and the arrival order, and every
client recomputes it on its own: nobody broadcasts the race, and there is no
referee client that, closing the browser half-way, would leave the race
hanging. The price is that whoever opens the console can compute the winner
before the start: the same table privacy as hiding.

| what | where |
|---|---|
| open races and bets | world setting `roachRaces`, the last six |
| how they get there | envelope `TYPE.ROACH`, whispered to **everyone**, filed by the postman (`depositRoach()`) |
| without a GM | `racesRoach()` reads the archive plus the envelopes around, like `traffic()` |
| stats | flag `roachrace`, written by the player's client the first time it sees the race finished |

A bet counts if it left before the start, with `ROACH_TOLERANCE` (three
seconds) for clients' clocks that are not aligned. If two open a race in the
same instant, the **first** opened shows: bets do not split across two
tracks.

The countdown and the lanes move by writing to the DOM (`_startRoach()`, five
times a second), not re-rendering; there is a re-render only when the phase
changes, at the start and at the finish. It is the clocks' pattern, and the
interval must be stopped on close.

## Apps the book does not have

They come from the prototype, not the DLC. They were not invented from
nothing: for one the rules already exist, for the others there was something
to lean on.

### Netwatch Sentinel

500 E$. It is the DLC's hacking round seen from the side of whoever suffers
it. The book says it all: an Agent is hacked with a **Breacher** within 20
metres and line of sight, an Electronics/Security check against DV
**17 / 21 / 24** by the device's quality (**15 / 17 / 21** if the Agent is in
hand) and whoever suspects rolls, against the hacker's result. Sentinel shows
those two DVs, rolls the counter-scan (real Electronics/Security, STAT +
skill) and puts the total in chat: the module cannot compare that number on
its own, because the master knows the hacker's roll.

The **nodes** are not an invented list: they are the Agent's things that
really talk outwards, and each is there for a written reason. The Agent
itself is exposed as much as its DV says, but **if it is internal it is not
exposed at all**: the Breacher does not reach it, the book says so. GPS on
sends out the position. Big IAAA transmits continuously and cannot be turned
off. WatchBox keeps sensors on in a room. Whoever adds an App that talks
outwards adds it there.

The **reboot** is the book's five minutes: the Breacher detaches, every
installed command vanishes, and you do not find out who it was. It does not
touch the sheet: what it cleans lives in the fiction.

### Ziggurat Patch Pro

100 E$. It is the studio behind Garden, and keeps no archive of its own: the
drafts live in a flag, everything else is read from the board filtered on
your own number. Publishing a draft is publishing on Garden, same envelope,
same postman. The prototype's subscribers are not here: in their place are
**four real numbers** (posts, hearts, replies received, engagement per post)
and a week chart with two stacked series, your posts and the replies arrived,
with the highest column as the scale (at 85%, because its figure sits above
it). The replies that count are others': replying to yourself is not public.

Four tabs, with Garden's shapes:

| tab | what is there |
|---|---|
| drafts | the editor with the counter (save as draft or publish now) and the drafts, which go back into the editor (`status.patchDraft`), are deleted or published |
| published | your posts with hearts and replies |
| best | the ranking by hearts plus replies, with the bar relative to the first |
| replies | the replies received, newest first, with the post they answer |

Everything that is a post opens **in Garden** (`patchOpenGarden`, which
enters Garden with `gardenPost` already set): the conversation lives there,
and a second screen of the post here would be a second copy.

### Braindance Player

100 E$, Zetatech. The book gives it no sheet, but it has a rule on BDs, the
only one needed: whoever puts a raw recording in their head rolls **Resist
Torture/Drugs**. Everything else follows.

A shard **is not phone data**: it is a world setting, `bdArchive`, and only
the master writes it, from the console. The reason is the NCPD file's: what
is inside a recording is not decided by whoever watches it. An entry goes "to
anyone" (`to: "*"`, the same shape as `corp: "*"`) or to one number, and the
App's library is the archive filtered on that.

The genre (legal, raw, illegal) does three things: the row's tint, the
warning under the player and the **default threshold of the check**. The DV
field on the entry wins if the master wrote it, and at zero the genre's holds:
a black BD added in a hurry still asks for the roll. `dvBd()` is the one place
this rule lives.

Playing does three things in a row: the world clock moves forward by the
length **if a GM presses** (4Tify's and HusTool's usual rule), it rolls if
there is a threshold, and the chat card says what you saw. The roll decides
nothing on its own: it puts the total next to the DV, like Sentinel's
counter-scan.

**The five sensory filters are labels, not mechanics.** It is downtime's
choice, for the same reason: how much feeling the recorder's pain weighs is
something the book does not quantify, and inventing a modifier meant writing
it in the master's place. The filters live in the flag, end up in the chat
card, and from there the table decides. The App has **no** writing button,
and the prototype's three buttons change shard: inside a recording there is
nothing to fast-forward.

The player's wave comes from the shard's id (`waveBd()`): the same recording
always has the same shape. A random wave that changes at every render is
noticed, the same reason the serial comes from the actor's id.

## Corp Link

The employee portal, another App the book does not have: it comes from the
prototype. It is in `APP_PURCHASABLE` like all the others, because the table's
rule is that eleven Apps come built in and the rest is downloaded, but it is
the only one with `onlyMaster: true`.

**Corp Link is run entirely from the console, and the App has not a single
writing button.** It is the NCPD file's rule, for the same reason: you do not
give yourself an Arasaka badge from a phone, as you do not put yourself on the
police list. Three things the player does not do:

| what | who |
|---|---|
| download the App | the master (`onlyMaster`: no button in the Store, and `_onBuyApp` refuses anyway) |
| pick the Corporation and the level | the master, from the console's badge tab |
| write notices, accesses, assignments | the master, in the company archive |

Without a badge the App is not empty: it says you are nobody's employee, and
tells the master where it is assigned.

**The App is named after the Corporation.** On an Arasaka employee's phone the
icon says "Arasaka" and so does the header: `nameAppFor()` is the one place
this rule lives, and the grid and the header both go through it. In the shop
it stays "Corp Link": there you are looking at what you download, not at what
you have.

The book's ten Corporations live in `CORPORATIONS`, and the master can write
their own with name and colour. `statusCorp()` resolves both cases and no
caller has to know which it holds, the same rule as lodgings and food. Proper
names and figures are plain in the table because they are not translated;
what is a sentence (sector, offices, notes, headquarters) goes through a lang
key, otherwise an English table gets "SICUREZZA CORPORATIVA" on screen.

The four tabs:

| tab | where it comes from |
|---|---|
| board | the company archive's `notice` entries |
| access | the `access` entries, each with its threshold; open if the badge reaches it |
| assignments | the `assignment` entries, with their pay |
| benefits | **not archived**: corporate housing, Trauma Team subscription, badge level |

Benefits stay derived on purpose: those three facts already live somewhere,
and a hand-written list would be a second truth.

Accesses have a fallback: **until the master writes one, the five built-in
areas hold** (`AREAS_CORP`). An App that opens empty does not say what it is,
and a master who has to write five rows before showing anything does not use
it.

The archive is the **third shared archive** after the NCPD file and the City
Database, and it is one for all three kinds (`corpArchive`, field `type`):
three separate settings meant the same code three times. `level` is read only
by an access and `amount` only by an assignment: an extra key on an entry that
does not use it costs less than three archives to keep in step. An entry with
`corp: "*"` holds for every Corporation.

A **suspended badge** opens nothing: that is the point of suspending it, and
the company does it, which at the table is the master.

The App is the only one that takes its header tint from **data** and not from
the stylesheet: `--corp-tint` carries the Corporation's colour, and falls back
to the App's tint by default. A badge without colour would be a grey badge,
which is not a badge.

## The arena

The gladiator is a **world actor**, not fields in the Agent: the `gladiator`
flag keeps its id and that is all. The Complete Package's sums (62 STAT
points, 86 Skill, 2,550 E$) are done by the system's sheet, which already can;
the App does not validate them and must not.

`resolveDuel()` runs in rounds: initiative on REF, then each rolls REF against
the other's REF, and whoever passes deals damage minus armour. It stops when
one reaches zero, or after `ARENA_ROUND_MAX` (20): two armoured, unlucky
gladiators would go round forever.

**It is not Cyberpunk RED combat, on purpose.** Real weapons and skills live on
the sheet in places the system decides in code, and reading them by trial would
be an elaborate way of getting it wrong. `findNumber()` tries a few paths for
wounds and SP and then falls back on 40 and 11. Damage is the `damageArena`
setting (`2d6` by default): it is the fight's calibration, not the gladiator's
weapon. Whoever wants real combat has the two fight at the table and uses the
console.

**The friendly duel burns nothing.** The stake is an agreement written in the
challenge: the App announces it in chat and the master applies it. It moves
neither money nor items, for the same reason there is no `FilePicker`.

**Accepting closes the challenge.** Whoever accepts rolls the duel, writes
their own line in the record and sends a `challenge` with status `accepted`:
that closes the invitation on both sheets. It carries the result in `duel`,
and the client elected for the challenger's sheet writes the other line
(`markDuel()`), only if the challenger really sent that challenge.

A destroyed Agent does nothing any more. The GM puts it back in working order
for free; the player buys a new one at the setting's price (`priceAgent`):
bought Apps download again on their own.

## The Shop

The rows are the prototype's: image box on the left, name and origin in the
middle, price and availability in columns on the right. The box is **always
square and always the same size**, even when the item has no image: a list
where rows with an icon indent and the others do not looks crooked. Whoever has
none shows the dashed outline and the `IMG` label, as in the mockup.

The two-screen structure stays (the category counter, then the goods with the
breadcrumb to go back), which the prototype does not have. There the
categories are a row of pills, and with sixty indexed compendiums that row
would have been six rows of pills before the first item.

"Only affordable" became two pills instead of an icon toggle:
`_onAffordable()` reads `data-all` to know which one was pressed.

**The catalogue is not awaited inside the render.** `_contextShop()` used to
`await catalog()`, and the window stayed frozen for the seconds of indexing
without saying anything. Now it reads `catalogReady()`: if the catalogue is not
there yet, the Shop shows a bar with the compendiums read
(`progressCatalog()`, written to the DOM by a timer like the clocks) and
re-renders with `refresh()` when done. The timer stops on close, like Roach
Race's.

**Preloading** does the work before it is needed: five seconds after `ready`,
`preloadCatalog()` builds the catalogue in the background, only for a GM or for
whoever owns a character that can have the Agent, and only with the client
setting `preloadShop` on (on by default). Preload and an open Shop at the same
moment get the same promise: nothing is indexed twice. If the build fails
entirely, the catalogue goes back to nothing and the next request retries: a
rejected promise kept in memory would have closed the Shop for the session.

The catalogue indexes every item compendium and stays in memory for the
session (`CATALOG`). Sixty compendiums take a few seconds.
`api.emptyCatalog()` rebuilds it.

**With the Compendi Extra active** (`cprx-compendi`) the system's compendiums
(and those of `cyberpunk-red-dlc`, where the system moved Black Chrome and the
DLCs from 0.93) stay out: that module redoes every item in Italian (the core book in the
`cprx-base-*` packs, the DLCs by category) and keeping both meant every pistol
two or three times in the shop. The rule lives in `redoneByCompendiExtra()`,
and the `compendiumsShop` setting, if written, always wins.

Subcategories are chosen by coverage, not by number of groups (trap 22):
`axisForCategory()` looks at `FIELDS_FAVORITES` first, then picks the field
that **covers the most items**, and discards whoever covers less than half.
