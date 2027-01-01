/**
 * 4Tify.
 *
 * Methods of the `Agent` class: they are mounted on the class in
 * `phone.js` with `mix()`, so `this` is the window as if they
 * were written inside it. `actions` are the static methods (the
 * `data-action` handlers), `methods` the instance ones.
 */
import {
  APP_PURCHASABLE, MODULE, now
} from "../common.js";
import {
  moment, momentText, timeOf, timeWorld
} from "../clock.js";
import {
  announce
} from "../traffic.js";
import {
  advanceTime
} from "../time.js";
import {
  FORTIFY_SCAN, statusFortify
} from "../blackchrome.js";
import {
  COVERS, FORTIFY_HISTORY_MAX
} from "../dlc.js";
import {
  readEntries, writeEntries
} from "../data.js";

export const methods = {

  /**
   * 4Tify: five minutes on a cover within one meter, one extra die on the
   * first attack against it. The covers to tap are the Core Rulebook's
   * examples with their HP — information the table uses anyway, and the
   * one a security scan would tell you.
   */
  _contextFortify() {
    const status = statusFortify(this.actor);
    const choice = this.status.fortifyCover ?? "";
    const history = readEntries(this.actor, "fortifyHistory");
    return {
      viewFortify: true,
      target: this.status.target ?? "",
      marking: status ? {
        target: status.target,
        hp: status.hp ?? null,
        when: timeOf(moment(status))
      } : null,
      covers: COVERS.map(c => ({
        key: c.key,
        name: game.i18n.localize(`CPRX.Cover_${c.key}`),
        hp: c.hp,
        choice: c.key === choice
      })),
      fortifyHistory: [...history].reverse().slice(0, 8).map(v => ({
        target: v.target,
        hp: v.hp ?? null,
        when: momentText(moment(v)),
        outcome: v.id && v.id === status?.id
          ? game.i18n.localize("CPRX.FortifyInProgress")
          : (v.outcome === "used"
            ? game.i18n.format("CPRX.FortifyUsed", { value: v.die ?? "—" })
            : game.i18n.localize("CPRX.FortifyOff"))
      }))
    };
  },

  /** Closes the marking in the history, with the die if it was spent. */
  async _closeMarking(id, outcome, die = null) {
    if (!id) return;
    const entries = readEntries(this.actor, "fortifyHistory")
      .map(v => (v.id === id ? { ...v, outcome, die } : v));
    await writeEntries(this.actor, "fortifyHistory", entries);
  },
};

export const actions = {

  /* ---------------------------------------------------------------- */
  /* 4Tify                                                             */
  /* ---------------------------------------------------------------- */

  async _onFortifyScan() {
    if (!this.canWrite) return;

    const target = (this.element.querySelector('[name="target"]')?.value ?? "").trim();
    if (!target) {
      ui.notifications.warn(game.i18n.localize("CPRX.FieldRequired"));
      return;
    }

    // The HP are written only if the cover is the one tapped in the list:
    // a hand-typed name has no rulebook number behind it.
    const cover = COVERS.find(c => c.key === this.status.fortifyCover);
    const hp = cover && game.i18n.localize(`CPRX.Cover_${cover.key}`) === target ? cover.hp : null;
    const id = foundry.utils.randomID();
    const entry = { id, target, hp: hp, when: now(), world: timeWorld() };

    await this.actor.setFlag(MODULE, "fortify", entry);
    await writeEntries(this.actor, "fortifyHistory",
      [...readEntries(this.actor, "fortifyHistory"), entry].slice(-FORTIFY_HISTORY_MAX));
    const advanced = await advanceTime(FORTIFY_SCAN);

    await announce(this.actor, "fa-solid fa-shield-halved", APP_PURCHASABLE.fortify.name,
      game.i18n.format(advanced ? "CPRX.FortifyScanTime" : "CPRX.FortifyScanning",
        { target, minutes: FORTIFY_SCAN / 60 }));

    this.status.target = "";
    this.status.fortifyCover = "";
    this.render();
  },

  /** Taps a cover in the list: the name goes in the field. */
  _onFortifyCover(event, target) {
    const cover = COVERS.find(c => c.key === target.dataset.cover);
    if (!cover) return;
    this.status.fortifyCover = cover.key;
    this.status.target = game.i18n.localize(`CPRX.Cover_${cover.key}`);
    this.render();
  },

  async _onFortifyUse() {
    const status = statusFortify(this.actor);
    if (!status || !this.canWrite) return;

    const roll = await new Roll("1d6").evaluate();
    await this.actor.unsetFlag(MODULE, "fortify");
    await this._closeMarking(status.id, "used", roll.total);

    await announce(this.actor, "fa-solid fa-shield-halved", APP_PURCHASABLE.fortify.name,
      game.i18n.format("CPRX.FortifyDie", { target: status.target, value: roll.total }),
      [roll]);

    this.render();
  },

  async _onFortifyDiscard() {
    if (!this.canWrite) return;
    const status = statusFortify(this.actor);
    await this.actor.unsetFlag(MODULE, "fortify");
    await this._closeMarking(status?.id, "discarded");
    this.render();
  },
};
