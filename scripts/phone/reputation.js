/**
 * StreetWire, the reputation.
 *
 * Methods of the `Agent` class: they are mounted on the class in
 * `phone.js` with `mix()`, so `this` is the window as if they
 * were written inside it. `actions` are the static methods (the
 * `data-action` handlers), `methods` the instance ones.
 */
import {
  LEVELS_REP, levelRep, repPublish, findReputation
} from "../reputation.js";

export const methods = {

  /**
   * StreetWire: your name on the street. Number, level, and the log of
   * how you got there.
   *
   * **It keeps nothing.** The value is `system.reputation.value` and the
   * log is `system.reputation.transactions`: both the system's,
   * both visible on the sheet as well. The App is a lens, not an
   * archive — if the GM changes the REP from the sheet, it shows here
   * straight away, and vice versa.
   *
   * The log is read **from the bottom**: the last thing said about you is
   * the one that counts.
   */
  _contextReputation() {
    const { value, log } = findReputation(this.actor);
    const known = value === null ? null : levelRep(value);

    return {
      viewReputation: true,
      repNote: value !== null,
      repValue: value,
      repLevel: known ? game.i18n.localize(known.label) : "",
      // How far the name reaches: above the threshold it travels by itself.
      repPublish: repPublish(value),
      repRange: game.i18n.localize(
        repPublish(value) ? "CPRX.RepRangeOpen" : "CPRX.RepRangeClosed"),

      // The whole scale, to show where you are and how far the next step
      // is. It reads from the bottom, like a signal meter.
      repScale: [...LEVELS_REP].reverse().map(l => ({
        label: game.i18n.localize(l.label),
        from: l.from > -99 ? l.from : 0,
        qui: known === l
      })),

      // Every system transaction is `[phrase, reason]`. The phrase is already
      // translated by the system: it is not touched, it is shown.
      repLog: [...log].reverse().slice(0, 20).map(v => ({
        text: Array.isArray(v) ? (v[0] ?? "") : String(v ?? ""),
        reason: Array.isArray(v) ? (v[1] ?? "") : ""
      })),
      repHaLog: log.length > 0
    };
  },
};

export const actions = {

};
