/**
 * HusTool.
 *
 * Methods of the `Agent` class: they are mounted on the class in
 * `phone.js` with `mix()`, so `this` is the window as if they
 * were written inside it. `actions` are the static methods (the
 * `data-action` handlers), `methods` the instance ones.
 */
import {
  APP_PURCHASABLE, credit, now
} from "../common.js";
import {
  markMovement
} from "../bank.js";
import {
  moment, momentText, timeWorld
} from "../clock.js";
import {
  announce
} from "../traffic.js";
import {
  advanceTime
} from "../time.js";
import {
  HUSTOOL_DURATION, HUSTOOL_PAY, addHustool, roundHustool, offersHustool
} from "../dlc.js";
import {
  readEntries, writeEntries
} from "../data.js";

export const methods = {

  /**
   * HusTool: «hit I WANT THE CASH and find something». Half an hour, ten
   * eurodollars, and a 1d10 that decides whether it went wrong (1), well
   * (2-9) or well but with trouble (10).
   *
   * The history lives in the flag: without it, the button would be just a credit
   * and there would be no trace of how many hours you spent moving sofas.
   */
  _contextHustool() {
    const entries = readEntries(this.actor, "hustool");
    const when = (entry) => momentText(moment(entry));

    const outcomeText = (v) => game.i18n.localize(v.outcome === "bad"
      ? "CPRX.HusWentBad"
      : (v.outcome === "trouble" ? "CPRX.HusWithTrouble" : "CPRX.HusWentGood"));
    const nameWork = (key) => key
      ? game.i18n.localize(`CPRX.HusJob_${key}`)
      : game.i18n.localize("CPRX.HusJob");
    const last = entries.at(-1);

    return {
      viewHustool: true,
      husPay: HUSTOOL_PAY,
      husMinutes: HUSTOOL_DURATION / 60,
      // The offers change when you take one, not at every redraw.
      husOffers: offersHustool(this.actor.id, roundHustool(entries)).map(key => ({
        key, name: nameWork(key)
      })),
      // The outcome of the last odd job is read here, not only on the chat
      // card: it is what whoever pressed wants to know.
      husLast: last ? {
        name: nameWork(last.work),
        outcome: outcomeText(last),
        phrase: game.i18n.localize(`CPRX.HusPhrase_${last.outcome}`),
        payText: last.pay > 0 ? `+${last.pay} eb` : "0 eb",
        bad: last.outcome === "bad",
        trouble: last.outcome === "trouble",
        when: when(last)
      } : null,
      husDone: entries.length,
      husEmpty: entries.length === 0,
      husHistory: [...entries].reverse().slice(0, 12).map(v => ({
        title: v.work ? nameWork(v.work) : outcomeText(v),
        under: v.work ? outcomeText(v) : "",
        when: when(v),
        // An odd job gone wrong does not pay «+0»: it pays zero.
        payText: v.pay > 0 ? `+${v.pay}` : "0",
        bad: v.outcome === "bad",
        trouble: v.outcome === "trouble"
      })),
      husTotal: entries.reduce((sum, v) => sum + (Number(v.pay) || 0), 0)
    };
  },
};

export const actions = {


  /* --- HusTool ------------------------------------------------------ */

  /**
   * «I WANT THE CASH»: half an hour, ten eurodollars, and a 1d10. On a 1 the
   * odd job goes wrong and you get nothing; on a 10 you finish it but there
   * is trouble, and the GM rolls on the encounter table. The money is really
   * credited, and time advances if a GM is the one pressing.
   */
  async _onHustoolJob(event, target) {
    if (!this.canWrite) return;
    // The chosen odd job is only a title: it is accepted if it is among the
    // current offers, otherwise the odd job stays nameless.
    const offers = offersHustool(this.actor.id, roundHustool(readEntries(this.actor, "hustool")));
    const work = offers.includes(target?.dataset?.work) ? target.dataset.work : null;

    const die = await new Roll("1d10").evaluate();
    const result = die.total;
    const outcome = result === 1 ? "bad" : (result === 10 ? "trouble" : "good");
    const pay = outcome === "bad" ? 0 : HUSTOOL_PAY;

    if (pay > 0) {
      if (!(await credit(this.actor, pay, game.i18n.localize("CPRX.HusReason")))) {
        ui.notifications.error(game.i18n.localize("CPRX.EddiesNotWritable"));
        return;
      }
      await markMovement(this.actor, {
        id: foundry.utils.randomID(),
        when: now(), world: timeWorld(),
        amount: pay,
        reason: game.i18n.localize("CPRX.HusReason"),
        counterpart: APP_PURCHASABLE.hustool.maker
      });
    }

    const entries = readEntries(this.actor, "hustool");
    await writeEntries(this.actor, "hustool",
      addHustool(entries, { id: foundry.utils.randomID(), when: now(), world: timeWorld(), outcome, pay, work }));

    const advanced = await advanceTime(HUSTOOL_DURATION);

    await announce(this.actor, "fa-solid fa-hand-holding-dollar",
      APP_PURCHASABLE.hustool.name,
      (work ? `${game.i18n.localize(`CPRX.HusJob_${work}`)} — ` : "")
      + game.i18n.format(`CPRX.HusOutcome${outcome.charAt(0).toUpperCase()}${outcome.slice(1)}`, {
        pay, minutes: HUSTOOL_DURATION / 60
      }) + (advanced ? ` ${game.i18n.localize("CPRX.TimeAdvanced")}` : ""),
      [die]);

    this.render();
  },
};
