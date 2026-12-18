/**
 * Il casellario NCPD: l'unico posto da cui si scheda qualcuno.
 *
 * Metodi della classe `AgentMaster`: si montano sulla classe in
 * `master.js` con `mescola()`, quindi `this` e' la finestra come se
 * fossero scritti dentro. `azioni` sono i metodi statici (i gestori di
 * `data-action`), `metodi` quelli dell'istanza.
 */
import {
  schedario, scriviSchedario
} from "../ncpd.js";
import {
  AgentMaster
} from "../console.js";

export const metodi = {

  /**
   * Il casellario si compila qui e solo qui. Dall'Agent di un personaggio si
   * legge e basta: un telefono non mette gente nel casellario della polizia.
   */
  _contestoNcpd() {
    const voci = schedario();
    const aperta = this.stato.fascicolo
      ? (this.stato.fascicolo === "nuovo" ? {} : voci.find(v => v.id === this.stato.fascicolo) ?? {})
      : null;

    return {
      vistaMasterNcpd: true,
      vuoto: voci.length === 0,
      voci: voci.map(v => ({
        id: v.id,
        nome: v.nome || "—",
        riga: [v.alias, v.taglia ? `${v.taglia} eb` : ""].filter(Boolean).join(" · ")
      })),
      scheda: aperta ? {
        nuova: this.stato.fascicolo === "nuovo",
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

  /* --- casellario NCPD --------------------------------------------- */

  _onFascicoloNuovo() {
    this.stato.fascicolo = "nuovo";
    this.render();
  },

  _onFascicoloApri(event, target) {
    this.stato.fascicolo = target.dataset.id;
    this.render();
  },

  _onFascicoloAnnulla() {
    this.stato.fascicolo = null;
    this.render();
  },

  async _onFascicoloSalva() {
    const leggi = (nome) => (this.element.querySelector(`[name="${nome}"]`)?.value ?? "").trim();
    const nome = leggi("schedaNome");
    if (!nome) {
      ui.notifications.warn(game.i18n.localize("CPRX.CampoObbligatorio"));
      return;
    }

    const dati = {
      nome,
      alias: leggi("schedaAlias"),
      taglia: leggi("schedaTaglia"),
      mandati: leggi("schedaMandati"),
      precedenti: leggi("schedaPrecedenti")
    };

    const voci = schedario();
    if (this.stato.fascicolo === "nuovo") {
      voci.push({ id: foundry.utils.randomID(), ...dati });
    } else {
      const indice = voci.findIndex(v => v.id === this.stato.fascicolo);
      if (indice >= 0) voci[indice] = { ...voci[indice], ...dati };
    }

    await scriviSchedario(voci);
    this.stato.fascicolo = null;
    this.render();
  },

  async _onFascicoloElimina(event, target) {
    const conferma = await AgentMaster._chiediConferma(
      game.i18n.localize("CPRX.ConfermaEliminaTitolo"),
      game.i18n.localize("CPRX.ConfermaEliminaTesto")
    );
    if (!conferma) return;

    await scriviSchedario(schedario().filter(v => v.id !== target.dataset.id));
    this.stato.fascicolo = null;
    this.render();
  },
};
