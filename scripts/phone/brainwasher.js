/**
 * Brainwasher.
 *
 * Methods of the `Agent` class: they are mounted on the class in
 * `phone.js` with `mix()`, so `this` is the window as if they
 * were written inside it. `actions` are the static methods (the
 * `data-action` handlers), `methods` the instance ones.
 */
import {
  APP_PURCHASABLE, MODULE
} from "../common.js";
import {
  timeWorld
} from "../clock.js";
import {
  announce
} from "../traffic.js";
import {
  BRAINWASHER_DAYS, brainwasherTodayDone, statusBrainwasher
} from "../dlc.js";

export const methods = {

  /**
   * Brainwasher: one hour a day for a week before starting therapy, then
   * 1d10 — even, therapy lasts one day less; odd, one day more. The count
   * is in **world** days: two sessions on the same day do not count twice.
   */
  _contextBrainwasher() {
    const status = statusBrainwasher(this.actor);
    const done = Math.min(BRAINWASHER_DAYS, status.sessions);
    const todayDone = brainwasherTodayDone(this.actor);

    return {
      viewBrainwasher: true,
      bwDays: BRAINWASHER_DAYS,
      bwDone: done,
      bwPercent: Math.round((done / BRAINWASHER_DAYS) * 100),
      bwComplete: done >= BRAINWASHER_DAYS,
      bwTodayDone: todayDone,
      bwOutcome: status.outcome,
      bwFirst: status.outcome === "first",
      bwSessions: Array.from({ length: BRAINWASHER_DAYS }, (_, i) => ({
        number: i + 1,
        done: i < done,
        today: i === done && !todayDone
      }))
    };
  },
};

export const actions = {

  /* --- Brainwasher -------------------------------------------------- */

  /**
   * One session a day, and the day is the world's: without that check you
   * press seven times in a row and a week-long cycle closes in three
   * seconds.
   */
  async _onBrainwasherSession() {
    if (!this.canWrite) return;

    if (brainwasherTodayDone(this.actor)) {
      ui.notifications.warn(game.i18n.localize("CPRX.BwAlreadyToday"));
      return;
    }

    const status = statusBrainwasher(this.actor);
    const sessions = Math.min(BRAINWASHER_DAYS, status.sessions + 1);

    await this.actor.setFlag(MODULE, "brainwasher",
      { sessions, last: timeWorld(), outcome: status.outcome });

    await announce(this.actor, "fa-solid fa-head-side-virus",
      APP_PURCHASABLE.brainwasher.name,
      game.i18n.format("CPRX.BwSession", { done: sessions, total: BRAINWASHER_DAYS }));

    this.render();
  },

  /**
   * The complete cycle: 1d10. Even, therapy lasts one day less; odd, one
   * day more because of the «blocks» the app produces. That is all the
   * rulebook says, and the module does not touch the therapy — the GM
   * handles it, like everything else in downtime.
   */
  async _onBrainwasherClose() {
    if (!this.canWrite) return;

    const status = statusBrainwasher(this.actor);
    if (status.sessions < BRAINWASHER_DAYS) return;

    const die = await new Roll("1d10").evaluate();
    const even = die.total % 2 === 0;
    const outcome = even ? "first" : "after";

    await this.actor.setFlag(MODULE, "brainwasher",
      { sessions: 0, last: null, outcome });

    await announce(this.actor, "fa-solid fa-head-side-virus",
      APP_PURCHASABLE.brainwasher.name,
      game.i18n.format(even ? "CPRX.BwOutcomeFirst" : "CPRX.BwOutcomeAfter", { die: die.total }),
      [die]);

    this.render();
  },
};
