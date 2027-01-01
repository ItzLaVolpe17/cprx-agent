# Money: bank, housing, HQ, reputation

The rule that runs through all of this file: **what the system already keeps,
the Agent reads, it does not copy** (trap 28). Money and reputation are
ledgers on the sheet; the Agent keeps logs, not balances.

## The bank

The money stays where it always was: `system.wealth.value` on the sheet,
through `findEddies()`. The Bank **keeps no second balance**: it would be a
second truth bound to drift. It keeps the log, in the `bank` flag.

`credit(actor, amount, reason)` moves money: positive credits, negative
charges, and never goes below zero. On the system's path
(`system.wealth.value`) it goes through `deltaLedgerProperty("wealth", …)`,
like reputation: so every Agent movement also shows in the sheet's
eurodollar history, with the reason. Off that path (a path forced by hand, a
system without the API) it writes the value and that is all.

`pay()` is a special case of it and **sets the sign itself**
(`-Math.abs`): `pay(actor, -price)` still charges. A refund is
`credit()` with a plus sign. The Shop used to refund with `pay(-price)` and
charged the price a second time (trap 39).

**Every movement leaves a line in the log** (`markMovement()`), Shop, App
Store and new Agent included: those three used to take money without a trace
in the Bank.

Two paths, for the usual reason: you cannot write on someone else's sheet.

- **Master → player:** the master owns every sheet, so writes directly. No
  envelope.
- **Player → player:** the sender charges themselves; the credit travels as
  `credit: { target, amount, reason, counterpart }` on the envelope, and the
  client elected by `fallsToMe()` applies it. Same path as MedScan.

The elected client is chosen **when the envelope is born**. If nobody is
there at that moment (no GM and no owner of the beneficiary connected) the
envelope stays pending with the credit on it, and the sender has already
paid. That is why `deliverArrears()` applies credits and effects
(`applyCredit()`, `applyRemote()`) **before** delivering: `deliver()` strips
them from the archived copy, and money used to vanish there. Both functions
check whether the thing is already done (the log line carries the envelope's
id), so calling them twice does not pay twice.

The charge comes first: if it fails nothing leaves. The known hole of
purchases remains (money taken and message never sent), and without
transactions it cannot be closed.

### The four buttons under the card

**Send, Request, Requests, Due dates.** The third used to be "Card", which
opened a panel with holder, Agent number and serial (three things already
written elsewhere), and the fourth "Dial", which opened the phone keypad.
In a bank neither meant anything. The holder is now printed on the card,
under the number, as on a real card.

**Requests travel as SMS**, but the SMS also carries `request: { amount,
reason }`. The receiver finds it in two places: in the message bubble, with
the "Pay N E$" button, and in the Bank's Requests panel, with "Pay" and
"Ignore". Paying opens the transfer **already filled in** (to whom, how
much, why) and it still needs confirming: that is why a fake request created
by macro takes nothing from anyone. The transfer closes the request only if
it goes to whoever made it (`status.requestFrom`): with another recipient it
stays open. Closed ones live in `requestsClosed`, a list of `idEntry` pruned
like `zpostRead`. The count of open ones sits on the button, on the Bank
icon and on the dock tile (`requestsOpen()`).

**Requests to NPCs are paid by the master from the console.** An NPC has no
sheet and so no wallet: "Pay", in the thread bubble and at the top of the
Bank tab, credits whoever asked directly, like every master payment, writes
the line in their log and answers in the thread **from the NPC they asked**
("Sent you 300 E$"), even if the master is speaking as someone else at that
moment. "Refuse" just closes. The Bank shows the requests of **all** NPCs,
with who they are for ("for Sgt. Ortega") when there is more than one NPC:
`requestsToMaster()` with no argument takes them all, and each entry carries
`_identity`. Closed ones live in the NPC's `requestsClosed`; the count of
open ones sits next to the console's Bank entry.

**Due dates are the bill of the first of the month, read before it
arrives**: housing and food, installed subscription Apps, the Elflines
subscription (zero if the food plan includes it). `dueDatesOfMonth()` redoes
the same sums as `collectMonth()` and `renewSubscriptions()` without writing
anything. Whoever changes one of those two changes this too, and
`check-money.cjs` checks that the announced figure is the charged one. The
panel says whether the money is short, whether there are arrears (with the
button for House), whether the master collects by hand (`monthsAuto` off) or
whether the character is not at the table, in which case nobody touches it.
Each row opens its App.

### Step forms for money

Sending money is one function, `_runTransfer(app)`, for BangMe and for the
Bank: they used to be two copies of the same round. `_contextTransfer()`
gives the contacts, the chosen one, the amounts and the button's sentence;
the actions are `transferTo` (touch a row, or "Change" with an empty
number), `transferNumber` (the number typed by hand) and `transferAmount`.
MedScan and the Gladiator use the same pieces to pick a recipient: the number
sits in `status.target`, and `_go()` clears it when changing App.

The amount field updates the button's sentence and the remaining balance by
writing to the DOM (`_writeAmount()`), not by re-rendering: a `render()` at
every digit would take focus off the field. No money goes to a master's NPC:
there is no sheet to credit (a player's request to an NPC is paid by the
master from the console, above), and the Bank used to try and break
half-way.

## Housing and food

The **House** App keeps where you live and what it costs you: lodging
(cubicle, conapt, corporate conapt, villa, street) and food (kibble, generic,
good). The total is the monthly fee.

The **Corporate** does not pay: the company gives housing and food. It is
recognised from the role on the sheet (`type === "role"` with a name
containing `corporate|corporativo|corpo`, `isCorporate()`), and the
`corpFree` setting turns off the automatism for tables that prefer to assign
by hand. A Corporate cannot change lodging from the App either: it is not
their home. The actor flag `corporate`, written by hand by the master, makes
a character count as Corporate even without the role.

**The fee runs on the calendar, and it took the calendar to do it.** Before,
only the master's button triggered it, on purpose: hanging it on the world
clock was the same mechanism that kept a MedScan consultation on forever: if
time does not move, nothing happens. Now the console moves time, so the
automatism has something to lean on. `collectMonth()` lives outside the
console because it has two callers: the button and the time hook. Whoever
cannot pay **does not go below zero**: they get a month of arrears, and what
happens to someone who does not pay rent in Night City is the master's call.
The `monthsAuto` setting, on by default, turns off the automatism; the button
stays in both cases, and with the automatism off both sides say so (a line
under the toggle in the console and a note inside House), because a toggle
alone does not say what state you are in.

### Homebrew lodgings and food

`LODGINGS` and `FOOD` remain the book's tables, but they are no longer the
only truth: the world setting `housingExtra` keeps the master's added entries
and the changes to built-in fees.

```js
{ lodgings: [{ key, name, fee }], foods: [...], fees: { conapt: 1200 } }
```

**Nobody reads `LODGINGS` and `FOOD` directly any more.** Go through
`lodgings()` and `foods()`, otherwise a fee changed by the master holds on one
screen and not on the other. A book entry carries `label` (a lang key), a
homebrew one carries `name` (text written by the master): `labelHousing()`
resolves both and no caller has to know which one it holds.

It is written from the console's **Bank** tab: book rows have an editable fee
with the built-in price next to it, homebrew rows are added at the bottom.
The reset button removes a homebrew entry or restores the built-in price; on
an untouched row it does not appear.

### Paying the month yourself

The `homePay` button takes the total and writes the log line, by the Bank's
path: `credit()` with a minus sign plus `markMovement()`. It serves two
cases: with `monthsAuto` off it is the only way, and with the automatism on
it settles arrears. If there are arrears it pays those: whoever owes a month
is not paying the next one in advance.

**The payment history is not archived.** It is the bank lines carrying the
fee reason, filtered. A second log would be a second truth.

Lodging and food are **pills** (`homeChoose`), not two drop-downs: four
entries each, and a drop-down for four entries hides the choice behind an
extra click. They write on press, like themes; there is no "save" button.

## The Headquarters

It has its own App, **HQ** (`APP.hq`, ochre tint `#e8a33d`), and its own
console tab. House knows nothing about it except the discount, which shows in
the month's bill.

**The first version was invented**, and was thrown away: points per
character, four upgrades of which one, the hydroponic garden, the book does
not have, a rent discount "of a third" the book does not state, and
dismantling refunded. Now it follows the DLC "No Place Like Home" (the PDF is
not in the repository, like the Elflines books). Each language cites its own
edition, "Non c'è Posto Come Casa" (Need Games) and "No Place Like Home" (R.
Talsorian Games): the order differs, so the pages do too, and so does one
rule, Morale Support's second level (BODY +2 in Italian, +1 in English). The
table applies it, so each text says what its edition says:

- **HQ points belong to the crew**: the master gives them together with the
  IP of the Crew column, in the same amount. They live in the world setting
  `hq`, not on sheets;
- **twelve upgrades** (`HQ_UPGRADES`), 40 HQ points each (`HQ_COST`), and
  each is bought once and takes **one enhancement** of 40. Rent Reduction
  takes one per bed up to doubling the HQ's `beds`; Morale Support up to ten,
  with the level table where 4 replaces 1, 9 replaces 4 and 8 replaces 6
  (`bonusMorale()`);
- **points do not come back**. Removing an upgrade from the console is losing
  it, and asks for confirmation;
- **spending is a crew decision**: from the phone you **propose** (flag
  `hqProposals` on your own sheet, the only thing a player can write), the
  table sees all proposals, and the master **approves** or refuses. The
  master can also buy directly;
- a lost **upgraded Workstation** must be rebuilt before spending on
  anything else, or the crew member leaves; a plain one asks for nothing.
  The module does not block (the book gives the
  choice) but `opHq()` returns `notice: "workstation"` and the log writes
  it;
- without **access** to the HQ (a console button) the benefits do not hold
  (`hqInForce()`).

**The module only does the sums of two upgrades**, because they are the two
that touch money the module already keeps:

| upgrade | sum | for whom |
|---|---|---|
| Rent Reduction | the rent of the next lower category (`feeReduced()`): the highest fee among those below yours, skipping Corp lodgings; from the cheapest it drops to 100 E$ | whoever has `housing.inHq`, turned on from the App or the console |
| Morale Support | 50 E$ less for food (`HQ_DISCOUNT_MORALE`) | everyone |

The rest (bonuses to checks, healing, projects, Humanity at the start of the
month, LUCK) is written in the App and the table applies it. It is the
downtime choice: the paths on the sheet are the system's to decide, and
guessing them meant breaking silently.

With the module's lodging table the lower category is a big jump (the 1000
conapt drops to the 200 cubicle): the book reasons on its property table,
which has more rows. Whoever wants shorter steps adds homebrew lodgings, and
`feeReduced()` uses them.

Every change is an order and goes through one pure function, `opHq(hq,
order)`, which returns `{ hq }` or `{ error }`, like `opGarden()`. The console
uses it (`_runHq()`, which writes and notifies the table), and so does the
App, dry, so a proposal that would not pass is not sent. `check-hq.cjs`
tests it.

Notices go through `markNotice()` with `app: "hq"`: points arrived and new
upgrades ring the whole table, a refused proposal tells only whoever made it,
and the master gets a small window when someone's proposals grow
(`PROPOSALS_SEEN`).

**The first version's HQ converts itself.** On first opening a GM (the
postman) gathers the points of all sheets into the crew's account
(`migrateHqOld()`); reduction, infirmary and lounge stay built, duplicates
and the garden turn back into points, and whoever had the reduction turns out
to live in the HQ. It does it once: the mark is `version` on the HQ.

## Reputation

`cyberpunk-red-core` already has it, and well made: `system.reputation` is a
**ledger**, same shape as `wealth`: `value` plus `transactions`, pairs
`[phrase, reason]`. And there is the API to move it:
`actor.deltaLedgerProperty("reputation", ±n, reason)` updates the value
**and** writes the line, with the phrase already translated into the table's
language.

So the Agent **keeps nothing**. No second number, no second log: they would
be two truths bound to drift. The App is a lens: if the master changes REP
from the sheet, StreetWire shows it at once, and the other way round.
Tested: the console button writes, and the character sheet says the same
number.

The path is not guessed: it lives in
`modules/datamodels/actor/mixins/common-schema.js` and
`_createFacedownRoll()` uses it to roll COOL + REP.

**Whoever lacks it breaks nothing.** `findReputation()` returns
`{value: null}` on an actor without that field (a `blackIce`, say) and the
App shows a notice instead of the screen. In the console that row loses its
buttons.

`LEVELS_REP` is the book's table and lives in code: tables with different
numbers change those lines. The threshold past which "the name travels on its
own" is instead the `repPublic` setting (5 by default), because there the
table decides how much fame weighs.

**The reason is not optional.** In the system's log the column exists, and a
line without a reason says nothing to anyone six months later. The field sits
next to the buttons in the console's "Table" tab, one row per person.

What StreetWire does **not** do is look up other people's reputation: the
choice was to keep the App on your own, and the threshold says how far your
name reaches, not filter a search that does not exist. If a search is added
one day, the rule is already written: above the threshold anyone finds you,
below only whoever has you in their contacts.
