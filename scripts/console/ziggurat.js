/**
 * Ziggurat's City Database.
 *
 * Methods of the `AgentMaster` class: they are mounted on the class in
 * `console.js` with `mix()`, so `this` is the window as if they were
 * written inside it. `actions` are the static methods (the `data-action`
 * handlers), `methods` the instance ones.
 */
import {
  ZIGGURAT_CATEGORIES, writeZigguratDb, zigguratDb
} from "../blackchrome.js";
import {
  AgentMaster
} from "../console.js";

export const methods = {

  /** The City Database: the one-stop shop the players consult. */
  _contextZiggurat() {
    const entries = zigguratDb();
    const open = this.status.file
      ? (this.status.file === "new" ? {} : entries.find(v => v.id === this.status.file) ?? {})
      : null;

    return {
      viewMasterZiggurat: true,
      empty: entries.length === 0,
      entries: entries.map(v => ({
        id: v.id,
        name: v.name || "—",
        row: [game.i18n.localize(ZIGGURAT_CATEGORIES[v.category] ?? "CPRX.ZigCatServices"),
               v.city, v.zone].filter(Boolean).join(" · ")
      })),
      sheet: open ? {
        new: this.status.file === "new",
        id: open.id ?? "",
        name: open.name ?? "",
        city: open.city ?? "",
        zone: open.zone ?? "",
        text: open.text ?? "",
        categories: Object.entries(ZIGGURAT_CATEGORIES).map(([key, label]) => ({
          key,
          label: game.i18n.localize(label),
          choice: key === (open.category ?? "venues")
        }))
      } : null
    };
  },
};

export const actions = {

  /* --- Database Urbano e arena ------------------------------------- */

  async _onZigSave() {
    const read = (name) => (this.element.querySelector(`[name="${name}"]`)?.value ?? "").trim();
    const name = read("zigName");
    if (!name) {
      ui.notifications.warn(game.i18n.localize("CPRX.FieldRequired"));
      return;
    }

    const data = {
      name,
      city: read("zigCity"),
      zone: read("zigZone"),
      category: read("zigCategory") || "venues",
      text: read("zigText")
    };

    const entries = zigguratDb();
    if (this.status.file === "new") {
      entries.push({ id: foundry.utils.randomID(), ...data });
    } else {
      const index = entries.findIndex(v => v.id === this.status.file);
      if (index >= 0) entries[index] = { ...entries[index], ...data };
    }

    await writeZigguratDb(entries);
    this.status.file = null;
    this.render();
  },

  async _onZigRemove(event, target) {
    const confirm = await AgentMaster._askConfirm(
      game.i18n.localize("CPRX.ConfirmRemoveTitle"),
      game.i18n.localize("CPRX.ConfirmRemoveText")
    );
    if (!confirm) return;

    await writeZigguratDb(zigguratDb().filter(v => v.id !== target.dataset.id));
    this.status.file = null;
    this.render();
  },
};
