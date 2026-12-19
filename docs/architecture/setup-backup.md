# First boot, reset, export and import

## First boot

An Agent fresh out of the box is nobody's phone, and before letting you in it
does what a real phone does: it asks. Five steps (`SETUP_STEPS`): who you
are, what you look like, where you live, what the device looks like. At the
end it opens already unlocked: you have just finished holding it.

**It asks nothing new.** Every step is a piece of a screen that already exists
(Settings and House) asked once instead of left to be found. The theme and
wallpaper buttons are the real ones (`chooseTheme`, `wallpaper`): they write
at once, and the setup only shows them.

The one addition is the **six street names** under the handle field
(`HANDLE_SUGGESTED`, `handleSuggested()`), for whoever is left staring at an
empty field at the identity step. They are a closed list shipped with the
module, like the wallpapers, and are not translated: a street name is a proper
name. They are always the same for that character (they come from its id, like
the serial) because six names that change at every render would be a slot
machine, not a suggestion. The pill fills the field (`setupHandle`) and **does
not re-render**: a `render()` there would throw away the value just set, and
the step takes care of saving.

The two halves live in two different places, and it is not a detail: the step
you are on is `this._setupStep`, on the instance like `_page`, and dies with
the window; **the answers go on the sheet at every step**, so whoever closes
half-way finds the setup where they left it instead of starting over.

The sign that it was done is the `setup` flag (`{ done, when, world }`), one
key and not a count of steps: half a setup does not exist. **An Agent already
in use does not see it again**: the setup came later, and without a check on
this the first update would have put the welcome screen in front of whoever
has been playing with that phone for months. One sign of life is enough: a
handle, a contact, a message in the archive.

That check, however, holds **only while the flag is missing**: once the setup
starts (`{ done: false, started }`), the flag decides. Without that branch the
first step sabotaged itself: you write the handle, the heuristic sees a phone
"already used" and throws you out half-way. It sits **after** the incoming
call and before the lock glass: a ringing phone is answered anyway, but a new
phone has no glass to lift until it knows whose it is. Whoever does not own
the sheet does not see it: they would have no way to answer.

## The reset

At the bottom of the settings, and it brings the Agent back to first boot. It
erases what lives **on the device** (identity, preferences, contacts, notes,
jobs, archive, bank log, App states): the list is `KEYS_RESET`.

It does not touch two things, for two different reasons: eurodollars and
reputation live on the **sheet**, not on the phone, and bought Apps are
**paid**: a reset does not present the bill again. They download again on
their own, as after a burned Agent. The number does not go either: it is the
SIM card, not the data.

The confirmation is not ceremony: contacts, notes and archive do not come
back, unless they were exported first.

## Export and import

Above the reset, in the settings: the Agent goes into a JSON file and comes
back from a JSON file. It serves a character changing world, a backup before
the session that will end badly, an NPC's phone to reuse.

The file **is downloaded by the browser** (a `Blob` and a link created on the
fly) and **is read from the player's disk** (an `input[type=file]` created on
the fly, never in the template). Neither goes through the server: it is not a
`FilePicker` and uploads nothing into the world, so trap 1 still stands.

The file is text, and anyone can write it by hand: that is why **whoever
imports does not decide everything**. The keys live in three lists in
`backup.js`.

**It is a guard against mistakes, not against cheaters.** A player owns their
own sheet, and with one macro line
(`actor.setFlag("cprx-agent", "appOwned", …)`) writes themselves the keys
denied here (bought Apps, badge, Elflines gold) without going through the
import. The same goes for money and reputation, which live on the sheet. What
the lists prevent is an old file, or one from another world, imported in good
faith, rewriting the master's decisions. Closing it for real would mean moving
all those keys into world settings, which only the GM writes: a big job for a
problem a trusted table does not have.

| list | who imports it | what is in it |
|---|---|---|
| `KEYS_BACKUP_PERSONAL` | the sheet's owner | identity, preferences, contacts, notes, jobs, archive, bank log, Roach Race stats, HusTool, Patch Pro drafts, Braindance, Alex's searches, 4Tify history |
| `KEYS_BACKUP_MASTER` | a GM only | bought and installed Apps, Corp badge, housing and arrears, downtime, WatchBox, Brainwasher, Elflines, Sentinel, arena, burned Agent, `corporate`, `traumaExec`, the gladiator (if the actor exists in this world) |
| none | — | the number (it is this world's SIM), HQ proposals, and the states tied to an effect on the sheet: MedScan, Ziggurat, Big IAAA, 4Tify |

The personal keys are the same ones the reset erases: writing them by hand
gives nothing the player cannot already write. The master's are worth money
(paid Apps, Elflines gold bought with real E$) or table decisions (the badge,
the arrears, the downtime outcome). The states with an effect stay out because
the effect lives among the ActiveEffects and not in the file: the flag without
the effect would say something the sheet does not do. Money and reputation
live on the sheet, as for the reset.

The shape check (`SHAPE_BACKUP`) must know the lists: a key that is in no list
expects an object. `hustool` is a list and was not there up to 0.18, so the
side-job history was discarded at every import without anyone noticing.

Importing **replaces**: the keys the importer may touch and the file lacks are
removed. A player does not touch the master's keys, not even to remove them. A
key with the wrong shape (a list that is not a list) is skipped and stays as it
was, and the confirmation lists everything skipped. The name in the file is
escaped before it reaches the confirmation, which is HTML.

`prepareBackup()` is pure and decides everything; `importAgent()` writes in two
updates (first removes, then writes) because in one Foundry merges objects,
and an imported `housing` would have mixed with the previous one. The file
carries `format` and `version`: a file from a newer version of the module is
refused instead of guessed. **In the file the mail archive stays the `thread`
list**: `dataBackup()` derives it from whatever shape is there, and
`importAgent()` puts it back as `mail`. A file exported before imports after,
and the other way round. `check-backup.cjs` tests all these cases.
