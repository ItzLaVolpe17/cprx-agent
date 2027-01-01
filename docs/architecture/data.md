# Where the data lives

Everything that belongs to a character lives in the actor's flags, under
`flags["cprx-agent"]`. Everything that belongs to the table lives in world
settings. The flag namespace stays `cprx-agent`.

**From the end of Phase 1b the data model is frozen** (see `docs/plan.md`):
no flag key, setting key or entry shape changes without migration code.

## Actor flags

| key | content |
|---|---|
| `contacts`, `jobs`, `notes` | arrays of entries, each with `id` and `created`. The key is the App's key in `APP` |
| `handle`, `nameReal` | the two identities; `greeting` chooses which one the Agent uses |
| `bank` | the log of movements, **not** the balance, which lives on the sheet |
| `gps` | tracking on, the light in the status bar |
| `number` | network number, `555-0142` |
| `mail` | the archive: messages, calls, challenges and services of this Agent, **one entry per key** (`{ idEntry: entry }`). Before 0.19.3 it was `thread`, a list: reading still understands that shape, and `migrateThread()` converts it. Always read with `thread(actor)` |
| `readMarks` | `{ keyThread: when }`, a number or `g:<id>` for a group; only feeds the unread dots |
| `zpostRead` | `[idEntry]`, the ZPost mails already opened; pruned to the mails the archive still has |
| `requestsClosed` | `[idEntry]`, money requests paid or ignored; pruned like `zpostRead` |
| `callsSeen` | when the recents were last opened: turns off the missed-calls dot |
| `bannerSeen` | the time of the last banner already shown: it does not come down again on reopening |
| `appOwned` | `[key]`, Apps bought, forever |
| `appInstalled` | `[key]`, Apps currently on the screen |
| `agentDestroyed` | `true` after a lost duel |
| `agentInternal` | the Agent is implanted, not pocket |
| `fortify`, `medscan`, `ziggurat` | state of those Apps; `fortify` also carries the cover's `id` and `hp` when picked from the list |
| `fortifyHistory` | `[{ id, target, hp, when, world, outcome, die }]`, the last twenty 4Tify marks |
| `alex` | `{ recent: [{ text, world }], last: { … } }`, Alex's searches and the last roll |
| `watchbox`, `brainwasher`, `bigiaaa` | DLC App state; `watchbox.alarms` is the room log, written by the master |
| `hustool` | gig history (`{ id, outcome, pay, work, handled }`; `work` is a `HUSTOOL_JOBS` key, `handled` is set by the master on trouble) |
| `elflines` | the elf account (`version: 2`); see `apps.md` |
| `roachrace` | `{ races, won, counted }`, the races you bet on |
| `downtime` | the declared weeks, with the outcome written by the master |
| `housing` | lodging, food, arrears, and `inHq` if they live in the Headquarters |
| `hqProposals` | HQ purchases proposed by this character, until the master approves or refuses |
| `sentinel`, `patchpro` | device quality and counter-scans; Patch drafts |
| `wallpaper` | the character's own image, a JPEG as `data:` text, or empty; any other value reads as empty (`phone.md`) |
| `calendar` | `{ notices }`, weeks and months passed, for the notifications |
| `setup` | `{ done, when, world }` once first boot is done; `{ done: false, started }` while it is under way |
| `corp` | employer: Corporation, badge level, suspension |
| `braindance` | chosen shard, sensory filters, what was already watched |
| `gladiator`, `arena` | the linked gladiator actor's id; the duel record |
| `corporate`, `traumaExec` | written by hand by the master, no screen: the first treats the character as a Corporate even without the role and with `corpFree` off; the second makes them a Trauma Team Executive subscriber (free MedScan) without the item |

A contact entry also carries `concealed`: towards that person, and only that
person, your own number goes out hidden.

ActiveEffects the module creates carry the flag `origin` (`medscan`,
`ziggurat`, `bigiaaa`…): that is how `turnOffEffect()` finds its own and
never touches effects written by hand.

**Why flags.** They give permissions for free (a player owns their character,
the GM owns everything) and propagation to every client, without sockets. The
price is that an array in a flag is rewritten whole on every change:
irrelevant under a few hundred entries, except for the mail archive, which
changes on every message and is therefore an object with one key per entry
(see below). The archive is capped by the setting `limitThread`, 300 entries
by default.

## World settings: the shared archives

Archives that belong to no character: the NCPD records (`ncpdRecords`), the
City Database (`zigguratDb`), the Corp Link archive (`corpArchive`), the
braindance library (`bdArchive`), the table's calendar (`calendar`), the
master's gigs (`gigs`), the Garden board (`gardenPatch`), the Roach Race races
(`roachRaces`) and the crew's Headquarters (`hq`).

With them, four pieces of table configuration: the master's NPCs
(`identityMaster`), the table itself (`listPlayers`), homebrew lodgings and
food (`housingExtra`) and the session start with its snapshot (`session`).

Almost all are written only by the GM. Garden and Roach Race are written by
anyone with the App, but not directly: the post or bet travels in an envelope
and the postman, who is a GM, deposits it.

## Settings shown in Foundry

The others (the archives, the HQ, the NPCs, the table, the session, the
bubble position `buttonSpot`) have no row there: they are written from the
console or by a gesture.

| key | scope | default | what it does |
|---|---|---|---|
| `theme`, `accent` | client | `night`, empty | the Agent's theme and personal accent colour |
| `scanlines` | client | yes | scan lines on the screen |
| `animations` | client | `system` | how much the Agent moves: `system` follows the OS reduced-motion preference, `full`, `reduced`, `off` win over it (since 0.22; `system` since 0.22.1) |
| `positionButton` | client | `floating` | the draggable bubble or the tag next to the scenes |
| `buttonBar` | client | no | the button in the toolbar as well |
| `preloadShop` | client | yes | the Shop catalogue builds in the background soon after start |
| `sounds` | client | yes | message, call and notice sounds |
| `openOnCall` | client | yes | the Agent opens by itself when it rings |
| `notifyChanges` | client | yes | the «Agent updated» popup (the quiet keys stay quiet) |
| `requireItem` | world | yes | the Agent item must be in the inventory to open it |
| `prefixNumbers` | world | `555` | the prefix of assigned numbers |
| `clockBase` | world, hidden | 0 | the date the server's clock counts from, written by the GM at every server run (`anchorClock()`, since 0.22.1) |
| `priceAgent` | world | 100 | what a new Agent costs after a burnt one |
| `pathEddies` | world | empty | forces the eurodollar path on the sheet (`findEddies()`) |
| `compendiumsShop` | world | empty | which compendiums the Shop indexes; when written, it always wins |
| `advanceTime` | world | yes | Apps that take time move the world clock, if a GM presses |
| `gmSeesHidden` | world | no | the GM sees hidden numbers in the Agent |
| `limitThread` | world | 300 | how many entries an Agent's archive keeps |
| `repPublic` | world | 5 | the REP above which the name travels by itself |
| `dateZero` | world | `2045-01-01` | the day `worldTime` zero corresponds to |
| `monthsAuto` | world | yes | the rent fires by itself on the first of the month |
| `corpFree` | world | yes | a Corporate, recognised by role, pays no housing or food |
| `damageArena` | world | `2d6` | the damage of a hit in the gladiators' duel |

## The mail archive travels one entry at a time

Until 0.19.2 the archive was a list in a flag (`thread`), and Foundry sends a
changed list whole: with 300 entries about 90 KB per sheet, two sheets per
message, to every connected client. Now it is an object (`mail`) with one key
per entry, and a new message is a 300-byte update plus, when the archive is
full, one `-=` line for the entry that drops.

The rules, all in `archive.js`:

- **read only with `thread(actor)`**, which returns the list in time order and
  understands both shapes (`entriesThread()`). Never `getFlag("mail")` to show
  something: key order is not time order;
- **write only with `archive()` and `removeFromThread()`**, which go through
  the queue `thread:<id>`. A `setFlag(MODULE, "mail", …)` with a whole object
  **does not remove** old keys (Foundry merges objects), so it is not used;
- the key is the `idEntry` stripped of everything but letters, digits, `-` and
  `_` (`keyEntry()`): a dot would be read as a path;
- **the old shape converts by itself**: the postman does it at start on every
  sheet (`migrateThread()`), and whoever writes an unconverted sheet converts
  it first, in one update that removes `thread` and writes `mail`;
- **in the backup file the archive stays the list `thread`**: `dataBackup()`
  derives it from whatever shape is there, and `importAgent()` puts it back as
  `mail`. A file exported before imports after, and the other way round.

`changesForArchive()` is pure: what to send to add an entry and drop the
oldest, or `null` if the entry is already there or is itself the one too
many. `check-backup.cjs` and `check-queues.cjs` (with a fake sheet that
updates like Foundry) test it.
