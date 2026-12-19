/**
 * House and the Headquarters.
 *
 * Methods of the `Agent` class: they are mounted on the class in
 * `phone.js` with `mix()`, so `this` is the window as if they
 * were written inside it. `actions` are the static methods (the
 * `data-action` handlers), `methods` the instance ones.
 */
import {
  APP, MODULE, credit, now, findEddies
} from "../common.js";
import {
  movements, markMovement
} from "../bank.js";
import {
  labelWhen, dayOf, moment, timeWorld
} from "../clock.js";
import {
  lodgings, isCorporate, labelHousing, statusHousing, foods
} from "../housing.js";
import {
  HQ_COST, HQ_UPGRADES, HQ_PROPOSALS_MAX, bonusMorale, opHq,
  boostsMax, proposalsHq, statusHq, textLogHq
} from "../hq.js";

export const methods = {

  /**
   * House: where you live, what it costs you to stay there, and how the
   * Headquarters is doing.
   *
   * The fee is triggered by the calendar (`monthsAuto`), the GM collects it
   * from the console, and from here it can be paid by hand: with the automation off
   * it is the only way, and with it on it serves to settle arrears.
   *
   * The payment history **is not archived here**: it is the bank rows with
   * the fee's reason. A second log would be a second truth, and it is the
   * same reason the Bank does not keep a balance of its own.
   */
  /**
   * The team's Headquarters. The HQ IP account and the upgrades live in a
   * world setting and only the GM writes them: from here a player
   * **proposes** — spending is a team decision — and says whether they
   * live there, which is the only thing that is theirs.
   */
  _contextHq() {
    const hq = statusHq();
    const proposals = proposalsHq();
    const mie = proposals.filter(p => p.actorId === this.actor.id);
    const proposal = (key, type) => proposals.find(p => p.key === key && p.type === type);

    const entries = Object.keys(HQ_UPGRADES).map(key => {
      const built = key in hq.upgrades;
      const level = hq.upgrades[key] ?? 0;
      const max = boostsMax(hq, key);
      const type = built ? "upgrade" : "buy";
      const open = built && level >= max ? null : proposal(key, type);
      return {
        key,
        name: game.i18n.localize(`CPRX.Hq_${key}`),
        note: game.i18n.localize(`CPRX.Hq_${key}_Note`),
        boost: game.i18n.localize(`CPRX.Hq_${key}_Upgrade`),
        built,
        level,
        max,
        multiple: max > 1,
        complete: built && level >= max,
        type,
        // The button says what you do: propose building, enhancing, or
        // that the proposal is already there (whose).
        proposalOf: open?.who ?? "",
        proposalMy: open?.actorId === this.actor.id ? open.id : "",
        affordable: hq.hqPoints >= HQ_COST,
        morale: key === "morale" && built
          ? bonusMorale(level).map(n => ({ n, text: game.i18n.localize(`CPRX.HqMorale_${n}`) }))
          : []
      };
    });

    const log = hq.log.slice(-6).reverse().map(r => ({
      text: textLogHq(r),
      when: labelWhen(r)
    }));

    return {
      viewHq: true,
      labelApp: game.i18n.localize("CPRX.AppHq"),
      iconApp: APP.hq.icon,
      hqEnabled: hq.enabled,
      hqAccess: hq.access,
      hqName: hq.name || game.i18n.localize("CPRX.HqWithoutName"),
      hqPlace: hq.place,
      hqDescription: hq.description,
      hqNotes: hq.notes,
      hqPoints: hq.hqPoints,
      howManyBuilt: entries.filter(v => v.built).length,
      built: entries.filter(v => v.built),
      available: entries.filter(v => !v.built),
      cost: HQ_COST,
      workstationMissed: hq.workstationMissed,
      inHq: statusHousing(this.actor).inHq,
      hasReduction: "reduction" in hq.upgrades,
      proposals: proposals.map(p => ({
        id: p.id, who: p.who, mine: p.actorId === this.actor.id,
        what: game.i18n.format(p.type === "upgrade" ? "CPRX.HqProposalUpgrade" : "CPRX.HqProposalBuy",
          { name: game.i18n.localize(`CPRX.Hq_${p.key}`) })
      })),
      hasProposals: proposals.length > 0,
      tooManyProposals: mie.length >= HQ_PROPOSALS_MAX,
      log,
      hasLog: log.length > 0
    };
  },

  _contextHousing() {
    const status = statusHousing(this.actor);
    const eddies = findEddies(this.actor);

    // The history is not a second log: it is the bank rows that
    // carry the fee's reason. Keeping a copy here would give two
    // truths bound to diverge — the same reason the Bank does not
    // keep a balance of its own.
    const reason = game.i18n.localize("CPRX.HomeReason");
    const history = movements(this.actor)
      .filter(m => m.reason === reason)
      .slice()
      .sort((a, b) => (b.when ?? 0) - (a.when ?? 0))
      .slice(0, 6)
      .map(m => ({
        when: labelWhen(m),
        amount: m.amount,
        counterpart: m.counterpart ?? ""
      }));

    return {
      viewHousing: true,
      labelApp: game.i18n.localize("CPRX.AppHome"),
      iconApp: APP.housing.icon,
      ...status,

      hasDiscount: status.discount > 0,

      /* --- the history, which comes from the bank --- */
      history,
      hasHistory: history.length > 0,

      // The month can also be paid by hand: with the automation off it is the only
      // way, and with the automation on it serves to settle arrears.
      canPay: this.canWrite && !status.corporate && status.total > 0
        && (eddies.value ?? 0) >= status.total,
      // The fee may not be triggered by itself: if the table has turned off
      // the automation it must be said here, otherwise someone looks at the total and
      // expects to see it vanish from the account on the first of the month.
      monthsAuto: game.settings.get(MODULE, "monthsAuto") !== false,
      labelLodging: labelHousing(lodgings()[status.lodging]),
      labelFood: labelHousing(foods()[status.food]),
      lodgings: Object.entries(lodgings()).map(([key, def]) => ({
        key,
        label: labelHousing(def),
        fee: def.fee,
        chosen: key === status.lodging
      })),
      foods: Object.entries(foods()).map(([key, def]) => ({
        key,
        label: labelHousing(def),
        cost: def.cost,
        chosen: key === status.food
      })),
      eddies: eddies.value,
      eddiesKnown: eddies.value !== null,
      uncovered: eddies.value !== null && status.total > eddies.value,
      hasArrears: status.arrears > 0,
      lastText: status.lastPayment
        ? dayOf(moment({ world: status.lastPaymentWorld }),
            { day: "2-digit", month: "2-digit", year: "numeric" })
        : game.i18n.localize("CPRX.HomeNeverPaid")
    };
  },
};

export const actions = {


  /**
   * Lodging and food are pressed, not saved: they are pills, and a pill
   * that asks for confirmation is not a pill. The same road as themes.
   */
  async _onHomeChoose(event, target) {
    if (!this.canWrite || isCorporate(this.actor)) return;

    const field = target.dataset.field;
    const value = target.dataset.value;
    const table = field === "lodging" ? lodgings() : foods();
    if (!["lodging", "food"].includes(field) || !table[value]) return;

    const current = this.actor.getFlag(MODULE, "housing") ?? {};
    await this.actor.setFlag(MODULE, "housing", { ...current, [field]: value });
    this.render();
  },

  /**
   * Pays the month out of one's own pocket. The road is the Bank's —
   * `credit()` with a minus sign plus the row in the log — because the money
   * is the sheet's and there is only one log.
   *
   * If there are arrears, those are settled: whoever owes a month is not
   * paying the next one in advance.
   */
  /**
   * Proposes building or enhancing an upgrade. The proposal lives on the
   * sheet of whoever makes it — the only thing a player can write — and
   * the whole table sees it; the GM approves it from the console.
   */
  async _onHqPropose(event, target) {
    if (!this.canWrite) return;
    const key = target.dataset.key;
    const type = target.dataset.type === "upgrade" ? "upgrade" : "buy";
    const hq = statusHq();
    if (!hq.enabled) return;

    // The dry run: a proposal the GM could not approve
    // is not sent, and the player knows why straight away.
    const test = opHq(hq, { action: type, key });
    if (test.error) {
      ui.notifications.warn(game.i18n.localize(`CPRX.HqError_${test.error}`));
      return;
    }
    if (proposalsHq().some(p => p.key === key && p.type === type)) return;

    const current = this.actor.getFlag(MODULE, "hqProposals") ?? [];
    if (current.length >= HQ_PROPOSALS_MAX) {
      ui.notifications.warn(game.i18n.localize("CPRX.HqTooManyProposals"));
      return;
    }
    await this.actor.setFlag(MODULE, "hqProposals", [...current, {
      id: foundry.utils.randomID(), key, type, when: now(), world: timeWorld()
    }]);
    ui.notifications.info(game.i18n.localize("CPRX.HqProposalSent"));
    this.render();
  },

  async _onHqWithdraw(event, target) {
    if (!this.canWrite) return;
    const current = this.actor.getFlag(MODULE, "hqProposals") ?? [];
    await this.actor.setFlag(MODULE, "hqProposals", current.filter(p => p.id !== target.dataset.id));
    this.render();
  },

  /** Living in the HQ: it is what makes Rent Reduction apply. */
  async _onHqLiveIn() {
    if (!this.canWrite) return;
    const current = this.actor.getFlag(MODULE, "housing") ?? {};
    await this.actor.setFlag(MODULE, "housing", { ...current, inHq: !current.inHq });
    this.render();
  },

  async _onHomePay() {
    if (!this.canWrite) return;

    const status = statusHousing(this.actor);
    if (status.corporate || status.total <= 0) return;

    const eddies = findEddies(this.actor);
    if ((eddies.value ?? 0) < status.total) {
      ui.notifications.warn(game.i18n.localize("CPRX.MoneyInsufficient"));
      return;
    }

    if (!await credit(this.actor, -status.total, game.i18n.localize("CPRX.HomeReason"))) return;

    await markMovement(this.actor, {
      id: foundry.utils.randomID(),
      when: now(), world: timeWorld(),
      amount: -status.total,
      reason: game.i18n.localize("CPRX.HomeReason"),
      counterpart: game.i18n.localize("CPRX.HomeLandlord")
    });

    const current = this.actor.getFlag(MODULE, "housing") ?? {};
    await this.actor.setFlag(MODULE, "housing", {
      ...current,
      arrears: Math.max(0, (Number(current.arrears) || 0) - 1),
      lastPayment: now(),
      lastPaymentWorld: timeWorld()
    });

    ui.notifications.info(game.i18n.localize("CPRX.HomePaid"));
    this.render();
  },
};
