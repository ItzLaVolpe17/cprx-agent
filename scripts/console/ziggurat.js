/**
 * Il Database Urbano di Ziggurat.
 *
 * Metodi della classe `AgentMaster`: si montano sulla classe in
 * `master.js` con `mescola()`, quindi `this` e' la finestra come se
 * fossero scritti dentro. `azioni` sono i metodi statici (i gestori di
 * `data-action`), `metodi` quelli dell'istanza.
 */
import {
  ZIGGURAT_CATEGORIE, scriviZigguratDb, zigguratDb
} from "../blackchrome.js";
import {
  AgentMaster
} from "../console.js";

export const metodi = {

  /** Il Database Urbano: lo sportello unico che consultano i giocatori. */
  _contestoZiggurat() {
    const voci = zigguratDb();
    const aperta = this.stato.fascicolo
      ? (this.stato.fascicolo === "nuovo" ? {} : voci.find(v => v.id === this.stato.fascicolo) ?? {})
      : null;

    return {
      vistaMasterZiggurat: true,
      vuoto: voci.length === 0,
      voci: voci.map(v => ({
        id: v.id,
        nome: v.nome || "—",
        riga: [game.i18n.localize(ZIGGURAT_CATEGORIE[v.categoria] ?? "CPRX.ZigCatServizi"),
               v.citta, v.zona].filter(Boolean).join(" · ")
      })),
      scheda: aperta ? {
        nuova: this.stato.fascicolo === "nuovo",
        id: aperta.id ?? "",
        nome: aperta.nome ?? "",
        citta: aperta.citta ?? "",
        zona: aperta.zona ?? "",
        testo: aperta.testo ?? "",
        categorie: Object.entries(ZIGGURAT_CATEGORIE).map(([chiave, etichetta]) => ({
          chiave,
          etichetta: game.i18n.localize(etichetta),
          scelta: chiave === (aperta.categoria ?? "locali")
        }))
      } : null
    };
  },
};

export const azioni = {

  /* --- Database Urbano e arena ------------------------------------- */

  async _onZigSalva() {
    const leggi = (nome) => (this.element.querySelector(`[name="${nome}"]`)?.value ?? "").trim();
    const nome = leggi("zigNome");
    if (!nome) {
      ui.notifications.warn(game.i18n.localize("CPRX.CampoObbligatorio"));
      return;
    }

    const dati = {
      nome,
      citta: leggi("zigCitta"),
      zona: leggi("zigZona"),
      categoria: leggi("zigCategoria") || "locali",
      testo: leggi("zigTesto")
    };

    const voci = zigguratDb();
    if (this.stato.fascicolo === "nuovo") {
      voci.push({ id: foundry.utils.randomID(), ...dati });
    } else {
      const indice = voci.findIndex(v => v.id === this.stato.fascicolo);
      if (indice >= 0) voci[indice] = { ...voci[indice], ...dati };
    }

    await scriviZigguratDb(voci);
    this.stato.fascicolo = null;
    this.render();
  },

  async _onZigElimina(event, target) {
    const conferma = await AgentMaster._chiediConferma(
      game.i18n.localize("CPRX.ConfermaEliminaTitolo"),
      game.i18n.localize("CPRX.ConfermaEliminaTesto")
    );
    if (!conferma) return;

    await scriviZigguratDb(zigguratDb().filter(v => v.id !== target.dataset.id));
    this.stato.fascicolo = null;
    this.render();
  },
};
