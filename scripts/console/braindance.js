/**
 * La libreria degli shard braindance.
 *
 * Metodi della classe `AgentMaster`: si montano sulla classe in
 * `master.js` con `mescola()`, quindi `this` e' la finestra come se
 * fossero scritti dentro. `azioni` sono i metodi statici (i gestori di
 * `data-action`), `metodi` quelli dell'istanza.
 */
import {
  adesso
} from "../common.js";
import {
  attorePerNumero, elencoGiocatori, numeroDi
} from "../network.js";
import {
  oraMondo
} from "../clock.js";
import {
  identita
} from "../character.js";
import {
  BD_GENERI, bdArchivio, genereBd, scriviBdArchivio, vdBd
} from "../braindance.js";

export const metodi = {

  /**
   * La libreria degli shard braindance. Quarto archivio condiviso, e vale la
   * stessa regola degli altri tre: cosa c'e' dentro una registrazione lo
   * scrive il master, e nell'App non c'e' un tasto per aggiungerne.
   *
   * Uno shard puo' girare per la citta' (`a: "*"`) oppure essere arrivato a
   * un numero solo — la stessa forma dell'archivio aziendale, dove una voce
   * con `corp: "*"` vale per chiunque abbia un badge.
   *
   * Il VD e' facoltativo: lasciato a zero vale quello del genere, e un BD
   * nero aggiunto di fretta chiede comunque la prova.
   */
  _contestoBraindance() {
    const voci = bdArchivio();
    const aperta = this.stato.fascicolo
      ? (this.stato.fascicolo === "nuovo" ? {} : voci.find(v => v.id === this.stato.fascicolo) ?? {})
      : null;

    // I numeri del tavolo, piu' «a chiunque» in cima: uno shard che gira per
    // la citta' e' il caso normale, non l'eccezione.
    const destinatari = [
      { chiave: "*", nome: game.i18n.localize("CPRX.BdChiunque"), scelta: (aperta?.a ?? "*") === "*" }
    ];
    for (const attore of elencoGiocatori()) {
      const numero = numeroDi(attore);
      if (!numero) continue;
      destinatari.push({
        chiave: numero,
        nome: `${identita(attore).handle} · ${numero}`,
        scelta: aperta?.a === numero
      });
    }

    const nomeA = (a) => a && a !== "*"
      ? (identita(attorePerNumero(a)).handle || a)
      : game.i18n.localize("CPRX.BdChiunque");

    return {
      vistaMasterBd: true,
      vuoto: voci.length === 0,
      voci: voci.map(v => ({
        id: v.id,
        titolo: v.titolo || "—",
        // «VD 0» su una registrazione legale non e' un dato, e' rumore: la
        // soglia si scrive solo quando c'e'.
        riga: [game.i18n.localize(BD_GENERI[genereBd(v)].etichetta),
               `${Math.max(1, Math.floor(Number(v.durata) || 1))}′`,
               vdBd(v) ? `VD ${vdBd(v)}` : null,
               nomeA(v.a), v.autore].filter(Boolean).join(" · ")
      })),
      scheda: aperta ? {
        nuova: this.stato.fascicolo === "nuovo",
        id: aperta.id ?? "",
        titolo: aperta.titolo ?? "",
        autore: aperta.autore ?? "",
        meta: aperta.meta ?? "",
        testo: aperta.testo ?? "",
        durata: Math.max(1, Math.floor(Number(aperta.durata) || 5)),
        vd: Number(aperta.vd) || 0,
        generi: Object.entries(BD_GENERI).map(([chiave, def]) => ({
          chiave,
          etichetta: game.i18n.localize(def.etichetta),
          scelto: chiave === genereBd(aperta)
        })),
        destinatari
      } : null
    };
  },
};

export const azioni = {

  /* --- Braindance: la libreria degli shard --- */

  async _onBdSalva() {
    const leggi = (nome) => (this.element.querySelector(`[name="${nome}"]`)?.value ?? "").trim();
    const titolo = leggi("bdTitolo");
    if (!titolo) {
      ui.notifications.warn(game.i18n.localize("CPRX.CampoObbligatorio"));
      return;
    }

    const dati = {
      titolo,
      autore: leggi("bdAutore"),
      meta: leggi("bdMeta"),
      testo: leggi("bdTesto"),
      genere: BD_GENERI[leggi("bdGenere")] ? leggi("bdGenere") : "legale",
      durata: Math.max(1, Math.floor(Number(leggi("bdDurata")) || 5)),
      // Zero vuol dire «quello del genere»: `vdBd()` ci pensa, e un BD nero
      // aggiunto senza toccare il campo chiede comunque la prova.
      vd: Math.max(0, Math.floor(Number(leggi("bdVd")) || 0)),
      a: leggi("bdDestinatario") || "*"
    };

    const voci = bdArchivio();
    if (this.stato.fascicolo === "nuovo") {
      voci.push({ id: foundry.utils.randomID(), quando: adesso(), mondo: oraMondo(), ...dati });
    } else {
      const indice = voci.findIndex(v => v.id === this.stato.fascicolo);
      if (indice >= 0) voci[indice] = { ...voci[indice], ...dati };
    }

    await scriviBdArchivio(voci);
    this.stato.fascicolo = null;
    this.render();
  },

  async _onBdElimina(event, target) {
    const id = target.dataset.id;
    await scriviBdArchivio(bdArchivio().filter(v => v.id !== id));
    if (this.stato.fascicolo === id) this.stato.fascicolo = null;
    this.render();
  },
};
