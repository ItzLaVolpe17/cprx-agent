/**
 * NCPD, il terminale di sola consultazione.
 *
 * Metodi della classe `Agent`: si montano sulla classe in
 * `finestra.js` con `mescola()`, quindi `this` e' la finestra come se
 * fossero scritti dentro. `azioni` sono i metodi statici (i gestori di
 * `data-action`), `metodi` quelli dell'istanza.
 */
import {
  schedario
} from "../ncpd.js";

export const metodi = {

  /**
   * NCPD: l'elenco degli schedati e nient'altro. Lo compila il master dalla
   * sua console, lo consulta chi ha l'App. Niente ricerche, niente foto: se
   * una faccia non e' in elenco, non e' schedata.
   *
   * Qui dentro non si scrive, e non c'e' un ramo per il GM: un Agent e' il
   * telefono di un personaggio, e da un telefono non si mette gente nel
   * casellario della polizia.
   */
  _contestoNcpd() {
    const voci = schedario();
    const aperta = this.stato.scheda
      ? voci.find(v => v.id === this.stato.scheda) ?? null
      : null;

    return {
      vistaNcpd: true,
      vuoto: voci.length === 0,
      voci: voci.map(v => ({
        id: v.id,
        nome: v.nome,
        riga: [v.alias, v.taglia ? `${v.taglia} eb` : ""].filter(Boolean).join(" · ")
      })),
      scheda: aperta ? {
        id: aperta.id ?? "",
        nome: aperta.nome ?? "",
        alias: aperta.alias ?? "",
        taglia: aperta.taglia ?? "",
        mandati: aperta.mandati ?? "",
        precedenti: aperta.precedenti ?? ""
      } : null
    };
  },
};

export const azioni = {

  /* ---------------------------------------------------------------- */
  /* NCPD                                                              */
  /* ---------------------------------------------------------------- */

  /* --- NCPD: il casellario ------------------------------------------ */

  /**
   * L'App NCPD e' un terminale di consultazione: apre un fascicolo e lo
   * chiude, niente altro. Chi scheda qualcuno lo fa dalla console del
   * master — anche quando a tenere in mano l'Agent e' il master stesso.
   */
  _onSchedaApri(event, target) {
    this.stato.scheda = target.dataset.id;
    this._scorrimento = 0;
    this.render();
  },

  _onSchedaAnnulla() {
    this.stato.scheda = null;
    this.render();
  },
};
