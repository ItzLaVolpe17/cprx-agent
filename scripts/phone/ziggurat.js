/**
 * Ziggurat, the Urban Database.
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
  announce
} from "../traffic.js";
import {
  stat, rollCpr
} from "../character.js";
import {
  turnOnEffect, turnOffEffect
} from "../effects.js";
import {
  NAMES_EXPERT_LOCALE, ZIGGURAT_BONUS, ZIGGURAT_CATEGORIES, statusZiggurat,
  zigguratDb
} from "../blackchrome.js";

export const methods = {

  _contextZiggurat() {
    const status = statusZiggurat(this.actor);
    const city = status?.city ?? "";
    const filter = (this.status.category ?? "").trim();
    const search = (this.status.search ?? "").trim().toLowerCase();

    // The desk shows the city that is set; if you have not set
    // any, it shows everything — better too much than nothing.
    const all = zigguratDb().filter(v => !city || !v.city || v.city === city);

    const entries = all
      .filter(v => !filter || v.category === filter)
      .filter(v => !search || `${v.name} ${v.zone} ${v.text}`.toLowerCase().includes(search))
      .map(v => ({
        id: v.id,
        name: v.name || "—",
        category: game.i18n.localize(ZIGGURAT_CATEGORIES[v.category] ?? "CPRX.ZigCatServices"),
        zone: v.zone ?? "",
        text: v.text ?? "",
        open: v.id === this.status.sheet
      }));

    return {
      viewZiggurat: true,
      city,
      bonus: ZIGGURAT_BONUS,
      active: !!status,
      search: this.status.search ?? "",
      categories: Object.entries(ZIGGURAT_CATEGORIES).map(([key, label]) => ({
        key,
        label: game.i18n.localize(label),
        active: key === filter,
        count: all.filter(v => v.category === key).length
      })),
      filterEnabled: !!filter,
      entries,
      empty: entries.length === 0,
      dbEmpty: all.length === 0
    };
  },
};

export const actions = {

  /* ---------------------------------------------------------------- */
  /* Ziggurat                                                          */
  /* ---------------------------------------------------------------- */

  _onZigguratCategory(event, target) {
    this.status.category = target.dataset.category ?? "";
    this._scroll = 0;
    this.render();
  },

  _onZigguratSearch() {
    this.status.search = this.element.querySelector('[name="search"]')?.value ?? "";
    this._scroll = 0;
    this.render();
  },

  async _onZigguratSave() {
    if (!this.canWrite) return;

    const city = (this.element.querySelector('[name="city"]')?.value ?? "").trim();
    if (city) {
      await this.actor.setFlag(MODULE, "ziggurat", { city });
      // The city guide does not expire: an effect with no duration, and nobody
      // takes it away from you from the console.
      await turnOnEffect(this.actor, "ziggurat", { description: city });
    } else {
      await this.actor.unsetFlag(MODULE, "ziggurat");
      await turnOffEffect(this.actor, "ziggurat", { strength: true });
    }
    this.render();
  },

  async _onZigguratConsult() {
    const status = statusZiggurat(this.actor);
    if (!status) return;

    // If the sheet has a local knowledge skill it is used,
    // otherwise only the guide's bonus remains.
    const skill = (this.actor.items ?? []).find(i =>
      /skill/i.test(i.type ?? "") && NAMES_EXPERT_LOCALE.test(i.name ?? ""));
    const level = Number(skill?.system?.level ?? 0) || 0;
    const base = stat(this.actor, skill?.system?.stat ?? "int");

    const roll = await rollCpr(base + level + ZIGGURAT_BONUS);

    await announce(this.actor, "fa-solid fa-city", APP_PURCHASABLE.ziggurat.name,
      game.i18n.format("CPRX.ZigguratRoll", {
        city: status.city,
        total: roll.total,
        die: roll.die,
        modifier: roll.modifier,
        bonus: ZIGGURAT_BONUS
      }));

    this.render();
  },
};
