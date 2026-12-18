/**
 * Il vetro di blocco.
 *
 * Metodi della classe `Agent`: si montano sulla classe in
 * `finestra.js` con `mescola()`, quindi `this` e' la finestra come se
 * fossero scritti dentro. `azioni` sono i metodi statici (i gestori di
 * `data-action`), `metodi` quelli dell'istanza.
 */
import {
  percorsoSfondo, sfondoDi
} from "../comune.js";
import {
  numeroDi
} from "../rete.js";
import {
  messaggiNonLetti
} from "../traffico.js";
import {
  identita, salutoCon
} from "../personaggio.js";
import {
  formattaData, istante
} from "../tempo.js";

export const metodi = {

  /**
   * La schermata di blocco: ora, data, chi sei, e l'impronta in basso.
   * Non e' una password — l'Agent e' gia' protetto dai permessi di Foundry.
   * E' il gesto: apri la finestra e il telefono e' spento come lo avevi
   * lasciato.
   */
  _contestoBlocco() {
    const chi = identita(this.attore);
    return {
      vistaBlocco: true,
      appCorrente: "blocco",
      // Il vetro di blocco copre tutto: dock compreso.
      dock: null,
      // Lo sfondo e' la prima cosa che si vede aprendo il telefono.
      sfondoVisibile: !!percorsoSfondo(sfondoDi(this.attore)),
      dataLunga: formattaData(istante(),
        { weekday: "long", day: "2-digit", month: "long" }),
      nomeBlocco: salutoCon(this.attore) === "nome" ? chi.nome : chi.handle,
      nonLetti: messaggiNonLetti(this.attore),
      numeroMio: numeroDi(this.attore)
    };
  },
};

export const azioni = {

  /** L'impronta. Il blocco torna da solo alla chiusura della finestra. */
  _onSblocca() {
    this._sbloccato = true;
    this.element?.classList.add("in-sblocco");
    window.setTimeout(() => this.element?.classList.remove("in-sblocco"), 420);
    this.render();
  },

  /**
   * Rimettere il telefono in tasca senza chiudere la finestra. Riporta
   * anche alla prima pagina: riaprendolo si riparte dal quadro, come su un
   * telefono vero.
   */
  _onBlocca() {
    this._sbloccato = false;
    this._pagina = 0;
    this.stato = { ...this.stato, app: null };
    this.render();
  },
};
