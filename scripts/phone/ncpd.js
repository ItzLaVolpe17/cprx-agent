/**
 * NCPD, il terminale di sola consultazione.
 *
 * Metodi della classe `Agent`: si montano sulla classe in
 * `finestra.js` con `mescola()`, quindi `this` e' la finestra come se
 * fossero scritti dentro. `azioni` sono i metodi statici (i gestori di
 * `data-action`), `metodi` quelli dell'istanza.
 */
import {
  records
} from "../ncpd.js";

export const methods = {

  /**
   * NCPD: l'elenco degli schedati e nient'altro. Lo compila il master dalla
   * sua console, lo consulta chi ha l'App. Niente ricerche, niente foto: se
   * una faccia non e' in elenco, non e' schedata.
   *
   * Qui dentro non si scrive, e non c'e' un ramo per il GM: un Agent e' il
   * telefono di un personaggio, e da un telefono non si mette gente nel
   * casellario della polizia.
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

  /* --- NCPD: il casellario ------------------------------------------ */

  /**
   * L'App NCPD e' un terminale di consultazione: apre un fascicolo e lo
   * chiude, niente altro. Chi scheda qualcuno lo fa dalla console del
   * master — anche quando a tenere in mano l'Agent e' il master stesso.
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
