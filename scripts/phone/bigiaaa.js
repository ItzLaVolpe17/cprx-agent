/**
 * Big IAAA.
 *
 * Methods of the `Agent` class: they are mounted on the class in
 * `phone.js` with `mix()`, so `this` is the window as if they
 * were written inside it. `actions` are the static methods (the
 * `data-action` handlers), `methods` the instance ones.
 */
import {
  APP_PURCHASABLE, MODULE, TYPE
} from "../common.js";
import {
  normalizeNumber, numberOf
} from "../network.js";
import {
  moment, momentText
} from "../clock.js";
import {
  thread
} from "../archive.js";
import {
  turnOnEffect, turnOffEffect
} from "../effects.js";
import {
  IAAA_BONUS_BASE, IAAA_BONUS_BIG, statusBigIaaa, telemetryIaaa
} from "../dlc.js";
import {
  gardenPatch
} from "../garden.js";
import {
  readEntries
} from "../data.js";

export const methods = {

  /**
   * Big IAAA: from +2 to +3 on Library Search checks, and the usage data
   * to the Ziggurat. The second half is not a joke: it is written in the
   * rulebook, it is on the screen, and it cannot be switched off.
   */
  _contextBigIaaa() {
    const on = statusBigIaaa(this.actor);
    const myNumber = normalizeNumber(numberOf(this.actor));
    const data = this.actor.getFlag(MODULE, "alex") ?? {};

    // What goes out to the Ziggurat. Every row is data the Agent really
    // has: no invented traffic, no random numbers.
    const rows = telemetryIaaa({
      searches: Array.isArray(data.recent) ? data.recent : [],
      contacts: readEntries(this.actor, "contacts").length,
      mail: thread(this.actor).filter(v => v.type === TYPE.EMAIL && normalizeNumber(v.from) === myNumber).length,
      post: myNumber ? gardenPatch().filter(v => normalizeNumber(v.number) === myNumber).length : 0,
      gps: !!this.actor.getFlag(MODULE, "gps")
    }).map(r => ({
      icon: {
        search: "fa-solid fa-magnifying-glass", contacts: "fa-solid fa-address-book",
        mail: "fa-solid fa-envelope", garden: APP_PURCHASABLE.garden.icon,
        gps: "fa-solid fa-location-dot", gpsOff: "fa-solid fa-location-dot"
      }[r.type],
      text: game.i18n.format(`CPRX.IaaaTelemetry_${r.type}`, { text: r.text ?? "", n: r.n ?? 0 }),
      when: r.world !== undefined && r.world !== null ? momentText(moment({ world: r.world })) : "",
      off: r.type === "gpsOff"
    }));

    return {
      viewBigIaaa: true,
      iaaaOn: on,
      iaaaBonus: on ? IAAA_BONUS_BIG : IAAA_BONUS_BASE,
      iaaaBase: IAAA_BONUS_BASE,
      iaaaBig: IAAA_BONUS_BIG,
      iaaaTelemetry: rows
    };
  },
};

export const actions = {

  /* --- Big IAAA ----------------------------------------------------- */

  /**
   * The App's only toggle, and it switches on a real ActiveEffect: the
   * Library Search bonus adds up on the sheet, not just in here.
   */
  async _onIaaaToggle() {
    if (!this.canWrite) return;

    const on = !statusBigIaaa(this.actor);
    await this.actor.setFlag(MODULE, "bigiaaa", { on });

    if (on) await turnOnEffect(this.actor, "bigiaaa");
    else await turnOffEffect(this.actor, "bigiaaa", { strength: true });

    this.render();
  },
};
