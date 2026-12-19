/**
 * Trauma Team MedScan.
 *
 * Methods of the `Agent` class: they are mounted on the class in
 * `phone.js` with `mix()`, so `this` is the window as if they
 * were written inside it. `actions` are the static methods (the
 * `data-action` handlers), `methods` the instance ones.
 */
import {
  APP_PURCHASABLE, TYPE, now, pay, findEddies
} from "../common.js";
import {
  actorForNumber, normalizeNumber, numberOf
} from "../network.js";
import {
  markMovement
} from "../bank.js";
import {
  timeWorld
} from "../clock.js";
import {
  send
} from "../traffic.js";
import {
  MEDSCAN_LEVELS, subscriberTrauma, statusMedscan
} from "../blackchrome.js";
import {
  Agent
} from "../phone.js";

export const methods = {

  _contextMedscan() {
    const status = statusMedscan(this.actor);
    const eddies = findEddies(this.actor);
    const subscriber = subscriberTrauma(this.actor);
    const def = status ? MEDSCAN_LEVELS[status.level] : null;

    // Two steps: what you need, for whom. The second appears only after the
    // first, and the button at the bottom says the whole sentence. There used to be a field
    // «for which Agent» above the price list, and a «Connect» button on every
    // entry: it was not clear that the field had to be filled in first.
    const choice = MEDSCAN_LEVELS[this.status.medLevel] ? this.status.medLevel : "";
    const forOther = this.status.medFor === "other";
    const transfer = forOther ? this._contextTransfer("send") : null;
    const defChoice = choice ? MEDSCAN_LEVELS[choice] : null;
    const priceChoice = defChoice ? (subscriber ? 0 : defChoice.price) : 0;
    const forWho = forOther ? (transfer?.chosen?.name ?? "") : "";

    return {
      viewMedscan: true,
      composto: this.status.composto ?? "",
      eddies: eddies.value,
      eddiesKnown: eddies.value !== null,
      subscriber,
      levels: Object.entries(MEDSCAN_LEVELS).map(([key, l]) => ({
        key,
        label: game.i18n.localize(l.label),
        uses: game.i18n.localize(l.uses),
        price: subscriber ? 0 : l.price,
        bonus: l.bonus,
        hours: l.hours,
        chosen: key === choice,
        // The subscriber does not pay: the price cannot stop them.
        tooMuchExpensive: !subscriber && eddies.value !== null && l.price > eddies.value
      })),
      medChoice: choice,
      medForOther: forOther,
      transfer,
      // Ready: a level, and — if it is for someone else — whom.
      medReady: !!choice && (!forOther || !!transfer?.chosen),
      medLabel: !choice ? "" : game.i18n.format(
        forOther ? "CPRX.MedscanLinkFor" : "CPRX.MedscanLinkMe", {
          what: game.i18n.localize(defChoice.label),
          who: forWho || "…",
          price: priceChoice ? `${priceChoice} eb` : game.i18n.localize("CPRX.MedscanFree")
        }),
      consult: status && !status.expired ? {
        label: game.i18n.localize(def?.label ?? "CPRX.MedscanReady"),
        uses: game.i18n.localize(def?.uses ?? "CPRX.MedscanUsesReady"),
        bonus: def?.bonus ?? 1,
        for: status.for ?? "",
        left: Math.max(0, Math.round((status.until - (game.time?.worldTime ?? 0)) / 60))
      } : null
    };
  },
};

export const actions = {


  /* ---------------------------------------------------------------- */
  /* MedScan                                                          */
  /* ---------------------------------------------------------------- */

  async _onMedscanRequest(event, target) {
    if (!this.canWrite) return;

    const level = target.dataset.level || this.status.medLevel;
    const def = MEDSCAN_LEVELS[level];
    if (!def) return;

    // The consult can be paid for oneself or for another Agent.
    const raw = this.status.medFor === "other" ? (this.status.target ?? "").trim() : "";
    if (this.status.medFor === "other" && !raw) {
      ui.notifications.warn(game.i18n.localize("CPRX.MedscanChooseWho"));
      return;
    }
    let beneficiary = this.actor;
    if (raw) {
      beneficiary = actorForNumber(raw);
      if (!beneficiary) {
        ui.notifications.warn(game.i18n.format("CPRX.NumberNonexistent",
          { number: normalizeNumber(raw) }));
        return;
      }
    }

    // A Trauma Team Executive subscriber does not pay: no bill, no
    // spending confirmation, they just connect.
    const subscriber = subscriberTrauma(this.actor);
    const eddies = findEddies(this.actor);

    if (!subscriber) {
      if (eddies.value === null || eddies.value < def.price) {
        ui.notifications.warn(game.i18n.localize("CPRX.MoneyInsufficient"));
        return;
      }

      const confirm = await Agent._askConfirm(
        game.i18n.localize("CPRX.ConfirmPurchaseTitle"),
        game.i18n.format("CPRX.ConfirmPurchaseText", {
          subject: game.i18n.localize(def.label),
          price: def.price,
          leftover: eddies.value - def.price
        })
      );
      if (!confirm) return;

      if (!(await pay(this.actor, def.price, game.i18n.localize(def.label)))) {
        ui.notifications.error(game.i18n.localize("CPRX.EddiesNotWritable"));
        return;
      }

      await markMovement(this.actor, {
        id: foundry.utils.randomID(),
        when: now(), world: timeWorld(),
        amount: -def.price,
        reason: game.i18n.localize(def.label),
        counterpart: APP_PURCHASABLE.medscan.maker
      });
    }

    const value = {
      level,
      until: (game.time?.worldTime ?? 0) + def.hours * 3600,
      for: this.actor.name,
      free: subscriber
    };

    await send({
      type: TYPE.SERVICE,
      app: "medscan",
      title: APP_PURCHASABLE.medscan.name,
      from: numberOf(this.actor),
      to: numberOf(beneficiary) || null,
      fromActor: this.actor,
      toActor: beneficiary === this.actor ? null : beneficiary,
      text: game.i18n.format("CPRX.MedscanActive", {
        level: game.i18n.localize(def.label),
        hours: def.hours,
        name: beneficiary.name
      }),
      // If the beneficiary is not mine, one of their owners writes it —
      // flag and ActiveEffect together, from the same client.
      apply: {
        target: beneficiary.id,
        flag: "medscan",
        value,
        effect: {
          description: game.i18n.localize(def.label),
          seconds: def.hours * 3600,
          // The +1 goes to this level's skills, not to the other one's.
          changes: def.changes
        }
      }
    });

    this.status = { ...this.status, medLevel: "", medFor: "", target: "" };
    this.render();
  },

  /** MedScan, «what you need» step. Tapped twice it is removed. */
  _onMedscanLevel(event, target) {
    const level = target.dataset.level;
    this.status = { ...this.status, medLevel: this.status.medLevel === level ? "" : level };
    this.render();
  },

  /** MedScan, «for whom» step: me, or another Agent. */
  _onMedscanFor(event, target) {
    this.status = { ...this.status, medFor: target.dataset.for === "other" ? "other" : "", target: "" };
    this.render();
  },
};
