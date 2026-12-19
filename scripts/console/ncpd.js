/**
 * The NCPD records: the only place from which someone is filed.
 *
 * Methods of the `AgentMaster` class: they are mounted on the class in
 * `console.js` with `mix()`, so `this` is the window as if they were
 * written inside it. `actions` are the static methods (the `data-action`
 * handlers), `methods` the instance ones.
 */
import {
  records, writeRecords
} from "../ncpd.js";
import {
  AgentMaster
} from "../console.js";

export const methods = {

  /**
   * The records are filled in here and only here. From a character's Agent
   * they are only read: a phone does not put people in the police records.
   */
  _contextNcpd() {
    const entries = records();
    const open = this.status.file
      ? (this.status.file === "new" ? {} : entries.find(v => v.id === this.status.file) ?? {})
      : null;

    return {
      viewMasterNcpd: true,
      empty: entries.length === 0,
      entries: entries.map(v => ({
        id: v.id,
        name: v.name || "—",
        row: [v.alias, v.cut ? `${v.cut} eb` : ""].filter(Boolean).join(" · ")
      })),
      sheet: open ? {
        new: this.status.file === "new",
        id: open.id ?? "",
        name: open.name ?? "",
        alias: open.alias ?? "",
        cut: open.cut ?? "",
        sent: open.sent ?? "",
        previous: open.previous ?? ""
      } : null
    };
  },
};

export const actions = {

  /* --- casellario NCPD --------------------------------------------- */

  _onFileNew() {
    this.status.file = "new";
    this.render();
  },

  _onFileOpen(event, target) {
    this.status.file = target.dataset.id;
    this.render();
  },

  _onFileCancel() {
    this.status.file = null;
    this.render();
  },

  async _onFileSave() {
    const read = (name) => (this.element.querySelector(`[name="${name}"]`)?.value ?? "").trim();
    const name = read("sheetName");
    if (!name) {
      ui.notifications.warn(game.i18n.localize("CPRX.FieldRequired"));
      return;
    }

    const data = {
      name,
      alias: read("sheetAlias"),
      cut: read("sheetBounty"),
      sent: read("sheetWarrants"),
      previous: read("sheetPrevious")
    };

    const entries = records();
    if (this.status.file === "new") {
      entries.push({ id: foundry.utils.randomID(), ...data });
    } else {
      const index = entries.findIndex(v => v.id === this.status.file);
      if (index >= 0) entries[index] = { ...entries[index], ...data };
    }

    await writeRecords(entries);
    this.status.file = null;
    this.render();
  },

  async _onFileRemove(event, target) {
    const confirm = await AgentMaster._askConfirm(
      game.i18n.localize("CPRX.ConfirmRemoveTitle"),
      game.i18n.localize("CPRX.ConfirmRemoveText")
    );
    if (!confirm) return;

    await writeRecords(records().filter(v => v.id !== target.dataset.id));
    this.status.file = null;
    this.render();
  },
};
