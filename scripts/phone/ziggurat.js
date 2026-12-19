/**
 * Ziggurat, il Database Urbano.
 *
 * Metodi della classe `Agent`: si montano sulla classe in
 * `finestra.js` con `mescola()`, quindi `this` e' la finestra come se
 * fossero scritti dentro. `azioni` sono i metodi statici (i gestori di
 * `data-action`), `metodi` quelli dell'istanza.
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
    const search = (this.status.ricerca ?? "").trim().toLowerCase();

    // Lo sportello mostra la citta' impostata; se non ne hai impostata
    // nessuna, mostra tutto — meglio troppo che niente.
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
      ricerca: this.status.ricerca ?? "",
      categories: Object.entries(ZIGGURAT_CATEGORIES).map(([key, label]) => ({
        key,
        label: game.i18n.localize(label),
        active: key === filter,
        conteggio: all.filter(v => v.category === key).length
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
    this.status.ricerca = this.element.querySelector('[name="ricerca"]')?.value ?? "";
    this._scroll = 0;
    this.render();
  },

  async _onZigguratSave() {
    if (!this.canWrite) return;

    const city = (this.element.querySelector('[name="city"]')?.value ?? "").trim();
    if (city) {
      await this.actor.setFlag(MODULE, "ziggurat", { city });
      // La guida della citta' non scade: effetto senza durata, e nessuno
      // te la toglie dalla console.
      await turnOnEffect(this.actor, "ziggurat", { description: city });
    } else {
      await this.actor.unsetFlag(MODULE, "ziggurat");
      await turnOffEffect(this.actor, "ziggurat", { forza: true });
    }
    this.render();
  },

  async _onZigguratConsult() {
    const status = statusZiggurat(this.actor);
    if (!status) return;

    // Se sulla scheda c'e' un'abilita' di conoscenza locale la si usa,
    // altrimenti resta il solo bonus della guida.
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
