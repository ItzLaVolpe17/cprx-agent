/**
 * NCPD, the read-only terminal.
 *
 * Methods of the `Agent` class: they are mounted on the class in
 * `phone.js` with `mix()`, so `this` is the window as if they
 * were written inside it. `actions` are the static methods (the
 * `data-action` handlers), `methods` the instance ones.
 */
import {
  records
} from "../ncpd.js";

export const methods = {

  /**
   * NCPD: the list of people on file and nothing else. The GM fills it in
   * from the console, whoever has the App consults it. No searches, no
   * photos: if a face is not on the list, it is not on file.
   *
   * Nothing is written in here, and there is no branch for the GM: an Agent
   * is a character's phone, and from a phone you do not put people in the
   * police records.
   */
  _contextNcpd() {
    const entries = records();
    const open = this.status.sheet
      ? entries.find(v => v.id === this.status.sheet) ?? null
      : null;

    return {
      viewNcpd: true,
      empty: entries.length === 0,
      entries: entries.map(v => ({
        id: v.id,
        name: v.name,
        row: [v.alias, v.cut ? `${v.cut} eb` : ""].filter(Boolean).join(" · ")
      })),
      sheet: open ? {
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

  /* ---------------------------------------------------------------- */
  /* NCPD                                                              */
  /* ---------------------------------------------------------------- */

  /* --- NCPD: the records -------------------------------------------- */

  /**
   * The NCPD App is a consultation terminal: it opens a file and
   * closes it, nothing else. Putting someone on file happens from the GM's
   * console — even when the one holding the Agent is the GM.
   */
  _onSheetOpen(event, target) {
    this.status.sheet = target.dataset.id;
    this._scroll = 0;
    this.render();
  },

  _onSheetCancel() {
    this.status.sheet = null;
    this.render();
  },
};
