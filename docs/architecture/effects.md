# Effects on the sheet

MedScan, Ziggurat and Big IAAA create a real **ActiveEffect**, with icon and
duration: it shows on the token and in the effects list, not only inside the
App.

**The `+1` really adds up**, and the paths are not guessed:
`cyberpunk-red-core` exposes skills to ActiveEffects as
`bonuses.<skill>`, with `mode: 2` (ADD). The keys used here come from the
system's sources (`grep -roh 'bonuses\.[a-zA-Z]*'`), and the shape is the
same as the hand-written effects already running in the test world:

```json
{"key": "bonuses.paramedic", "value": "1", "mode": 2, "priority": null}
```

| effect | keys |
|---|---|
| MedScan 100 E$ | `bonuses.firstAid`, `bonuses.paramedic` |
| MedScan 500 E$ | `bonuses.surgery`, `bonuses.medicalTechSkill` |
| Ziggurat | `bonuses.localExpert` (+1, Black Chrome p. 14) |
| Big IAAA | `bonuses.librarySearch` (+1: the difference between the built-in +2 and the App's +3) |

## A change without the system's flag makes the effect vanish

`CPRMod` (in `rolls/cpr-modifiers.js`) reads:

```js
this.category = effect.flags[game.system.id].changes.cats?.[index];
```

The optional chaining is on `.cats?.`, **not** on `flags[...]?.changes`: an
effect with `changes` but without `flags["cyberpunk-red-core"].changes`
throws a `TypeError` inside `getAllModifiers()`, and that takes down the
sheet's whole effects list. It does not "look wrong": everything vanishes,
and it looks as if the effect is no longer created. `situational` must be
filled for **every** index, because there the chaining stops before
`.isSituational`.

`flagChangesCpr()` builds the flag in the shape the system's hand-written
effects use:

```json
{"cats": {"0": "skill"},
 "situational": {"0": {"isSituational": false, "onByDefault": false}}}
```

A side note: an effect with `changes: []` still lands among the Permanent
ones (the sheet has a branch for it), which is why, back when the effects had
no modifiers, they showed anyway.

## The effect is always built in code

There is no template Item to copy from and no compendium: `turnOnEffect()`
puts together icon, name, duration and `changes` and writes them on the
sheet. Whoever must change a bonus changes `MEDSCAN_LEVELS`
(`blackchrome.js`) or `EFFECTS[key].changes()` (`effects.js`), and that is
all.

There was a template path (one world Item per effect, `changes` written by
the master, a button in the console) born when the module did not know where
the bonus lived on the sheet. Now it knows: the `bonuses.*` keys are checked
against the system's sources and work. The template was a second place to
keep in step for a problem that no longer exists, so it was removed (code,
setting, template and lang keys). Whoever still has the template Items in the
world can delete them by hand: nobody reads them any more.

**The rename risk remains.** If a system update changed one of those keys,
the effect would stop adding up **without a word**: the worst way for a thing
to break. The signal is the sheet: if an effect shows among the Permanent
ones but the `+1` is not in the roll, the key is dead. It gets rewritten
here.

| effect | duration | can the console turn it off? |
|---|---|---|
| MedScan | 1 or 4 world hours | yes |
| Ziggurat | none | **no**: it is the App bought, not a buff |
| Big IAAA | none | **no**: like Ziggurat |

`EFFECTS[key].revocable` is the one place this rule lives, and
`turnOffEffect()` respects it without the caller having to know it.

A module flag also sits on the ActiveEffects it creates: `origin` says which
App the effect comes from (`medscan`, `ziggurat`, `bigiaaa`), and that is how
`turnOffEffect()` finds its own and leaves the hand-written ones alone.

## None of the App effects turns itself off reliably

That is why the console's "active effects" tab exists (see `console.md`).
The MedScan consultation dies when `game.time.worldTime` passes its hour: if
the table does not move the world clock forward (and with `advanceTime` off
it never moves) that `+1` stays on forever. The 4Tify mark waits for the die
to be spent, and Ziggurat's city never expires. Whoever adds an App with a
persistent state adds it to `_contextStates()` and to the allow-list of
`_onRevokeStatus()`.

An effect on someone else's sheet goes through `apply` on the envelope and
`remoteAllowed()`, which rebuilds value and effect from the level instead of
trusting the envelope (see "An envelope is not proof" in `network.md`).
