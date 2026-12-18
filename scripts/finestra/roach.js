/**
 * Roach Race.
 *
 * Metodi della classe `Agent`: si montano sulla classe in
 * `finestra.js` con `mescola()`, quindi `this` e' la finestra come se
 * fossero scritti dentro. `azioni` sono i metodi statici (i gestori di
 * `data-action`), `metodi` quelli dell'istanza.
 */
import {
  MODULO, adesso
} from "../comune.js";
import {
  identita
} from "../personaggio.js";
import {
  ROACH_ATTESA, ROACH_TRAGUARDO, contaPuntateRoach, corsaRoachAttiva,
  corseRoach, faseCorsaRoach, inviaRoach, pistaRoach, posizioniRoach,
  puntateRoach, statoRoach, ultimaCorsaRoach
} from "../roach.js";
import {
  appInstallate
} from "../dati.js";

export const metodi = {

  /**
   * Roach Race: la corsa del tavolo. Quattro facce — nessuna corsa, corsa
   * aperta, gara in corso, ultima corsa arrivata — e tutte si ricavano
   * dall'archivio e dall'ora: non c'e' uno stato da tenere allineato.
   */
  _contestoRoach() {
    const ora = adesso();
    const corse = corseRoach();
    const attiva = corsaRoachAttiva(corse, ora);
    const corsa = attiva ?? ultimaCorsaRoach(corse, ora);
    const fase = corsa ? faseCorsaRoach(corsa, ora) : "nessuna";

    // Il timer della finestra legge da qui: conto alla rovescia e corsie.
    this._roach = attiva ? {
      id: attiva.id, seme: attiva.seme, creata: attiva.creata, partenza: attiva.partenza,
      puntate: puntateRoach(attiva, attiva.puntate)
    } : null;
    this._contaCorseRoach(corse, ora);

    const contesto = {
      vistaRoach: true,
      roachNessuna: fase === "nessuna",
      roachAttesa: fase === "attesa",
      roachGara: fase === "gara",
      roachFinita: fase === "finita",
      roachPuoPuntare: fase === "attesa" && this.puoScrivere
    };

    if (corsa) {
      const pista = pistaRoach(corsa.seme);
      const puntate = puntateRoach(corsa, corsa.puntate);
      const mia = puntate.find(p => p.attoreId === this.attore.id) ?? null;
      const posizioni = fase === "gara" ? posizioniRoach(corsa, ora) : null;
      const posto = new Map(pista.arrivi.map((indice, k) => [indice, k + 1]));

      const conti = contaPuntateRoach(corsa, puntate, ora);

      const righe = pista.scarafaggi.map((s, i) => ({
        indice: i,
        nome: s.nome,
        colore: s.colore,
        quanti: conti[i],
        mio: mia?.roach === i,
        posto: posto.get(i),
        // Una frazione e non una percentuale: il CSS la moltiplica per la
        // pista meno l'insetto, cosi' al traguardo non sborda.
        pos: posizioni ? (posizioni[i] / ROACH_TRAGUARDO).toFixed(3) : (fase === "finita" ? 1 : 0)
      }));

      const primo = righe[pista.arrivi[0]];
      Object.assign(contesto, {
        roachSecondi: Math.max(0, Math.ceil((corsa.partenza - ora) / 1000)),
        roachApertoDa: corsa.apertoDa?.nome || "—",
        roachRighe: righe,
        roachPodio: pista.arrivi.slice(0, 3).map(i => righe[i]),
        roachArrivi: pista.arrivi.map(i => righe[i]),
        roachTot: conti.reduce((somma, n) => somma + n, 0),
        roachGiocatori: puntate.length,
        roachHoPuntato: !!mia,
        roachMia: mia ? righe[mia.roach]?.nome ?? "" : "",
        roachMioPosto: mia ? posto.get(mia.roach) : null,
        roachHoVinto: !!mia && mia.roach === pista.arrivi[0],
        roachPrimo: primo?.nome ?? ""
      });
    }

    // Le statistiche e la classifica del tavolo: chi ha l'App e ha corso.
    const stato = statoRoach(this.attore);
    const classifica = game.actors
      .filter(a => appInstallate(a).includes("roachrace"))
      .map(a => ({ nome: identita(a).handle || a.name, ...statoRoach(a), io: a.id === this.attore.id }))
      .filter(r => r.corse > 0)
      .sort((x, y) => (y.vinte - x.vinte) || (x.corse - y.corse))
      .slice(0, 8);

    return Object.assign(contesto, {
      roachCorse: stato.corse,
      roachVinte: stato.vinte,
      roachClassifica: classifica,
      roachHaClassifica: classifica.length > 0
    });
  },

  /**
   * Conta le corse finite su cui questo Agent aveva puntato. Le scrive il
   * client di chi gioca, una volta sola per corsa (`contate`), e mai il GM
   * che guarda dentro il telefono di un giocatore: lo conterebbe lui al
   * posto suo, e poi il giocatore non avrebbe piu' niente da contare.
   */
  async _contaCorseRoach(corse, ora) {
    if (this._roachContando || !this.attore.isOwner) return;
    if (game.user.isGM && this.attore.hasPlayerOwner) return;

    const stato = statoRoach(this.attore);
    let { corse: totale, vinte, contate } = stato;
    let cambiato = false;
    for (const corsa of corse) {
      if (contate.includes(corsa.id) || faseCorsaRoach(corsa, ora) !== "finita") continue;
      const mia = puntateRoach(corsa, corsa.puntate).find(p => p.attoreId === this.attore.id);
      if (!mia) continue;
      totale += 1;
      if (pistaRoach(corsa.seme).arrivi[0] === mia.roach) vinte += 1;
      contate = [...contate, corsa.id].slice(-30);
      cambiato = true;
    }
    if (!cambiato) return;

    // Un ridisegno arrivato mentre la scrittura e' in volo conterebbe la
    // stessa corsa una seconda volta.
    this._roachContando = true;
    try {
      await this.attore.setFlag(MODULO, "roachrace", { corse: totale, vinte, contate });
    } finally {
      this._roachContando = false;
    }
  },

  /**
   * Il conto alla rovescia e le corsie si muovono scrivendo sul DOM, non
   * ridisegnando: cinque render al secondo rileggerebbero tutto il filo. Si
   * ridisegna una volta sola quando la fase cambia — al via e all'arrivo.
   */
  _avviaRoach() {
    this._fermaRoach();
    const corsa = this._roach;
    if (!corsa || this.stato.app !== "roachrace") return;

    const fasePartenza = faseCorsaRoach(corsa, adesso());
    const batti = () => {
      if (!this.rendered || !this.element) return this._fermaRoach();
      const ora = adesso();
      if (faseCorsaRoach(corsa, ora) !== fasePartenza) {
        this._fermaRoach();
        this.aggiorna();
        return;
      }
      if (fasePartenza === "attesa") {
        const secondi = String(Math.max(0, Math.ceil((corsa.partenza - ora) / 1000)));
        for (const nodo of this.element.querySelectorAll("[data-roach-conto]")) nodo.textContent = secondi;
        // Intanto la rete punta: i numeri salgono senza ridisegnare.
        const conti = contaPuntateRoach(corsa, corsa.puntate, ora);
        for (const nodo of this.element.querySelectorAll("[data-roach-quanti]")) {
          nodo.textContent = String(conti[Number(nodo.dataset.roachQuanti)] ?? 0);
        }
        for (const nodo of this.element.querySelectorAll("[data-roach-tot]")) {
          nodo.textContent = String(conti.reduce((somma, n) => somma + n, 0));
        }
        return;
      }
      const posizioni = posizioniRoach(corsa, ora);
      for (const nodo of this.element.querySelectorAll("[data-corsia]")) {
        const k = Number(nodo.dataset.corsia);
        nodo.style.setProperty("--roach-pos", ((posizioni[k] ?? 0) / ROACH_TRAGUARDO).toFixed(3));
      }
    };
    batti();
    this._timerRoach = window.setInterval(batti, 200);
  },

  _fermaRoach() {
    window.clearInterval(this._timerRoach);
    this._timerRoach = null;
  },
};

export const azioni = {

  /* --- Roach Race --------------------------------------------------- */

  /**
   * Apre una corsa. Se ce n'e' gia' una aperta non se ne apre una seconda:
   * le puntate si dividerebbero su due piste e nessuna delle due avrebbe
   * senso.
   */
  async _onRoachApri() {
    if (!this.puoScrivere) return;
    const ora = adesso();
    if (corsaRoachAttiva(corseRoach(), ora)) return this.aggiorna();

    await inviaRoach({
      daAttore: this.attore.id,
      daNome: identita(this.attore).handle,
      corsa: {
        id: foundry.utils.randomID(),
        seme: foundry.utils.randomID(),
        creata: ora,
        partenza: ora + ROACH_ATTESA,
        apertoDa: { nome: identita(this.attore).handle, attoreId: this.attore.id }
      }
    });
  },

  /** Punta su uno scarafaggio. Si puo' cambiare idea fino al via. */
  async _onRoachPunta(event, target) {
    if (!this.puoScrivere) return;
    const ora = adesso();
    const corsa = corsaRoachAttiva(corseRoach(), ora);
    if (!corsa || faseCorsaRoach(corsa, ora) !== "attesa") {
      ui.notifications.warn(game.i18n.localize("CPRX.RoachChiusa"));
      return this.aggiorna();
    }

    const indice = Number(target.dataset.indice);
    if (!Number.isInteger(indice) || !pistaRoach(corsa.seme).scarafaggi[indice]) return;

    await inviaRoach({
      daAttore: this.attore.id,
      daNome: identita(this.attore).handle,
      puntata: {
        idCorsa: corsa.id,
        attoreId: this.attore.id,
        nome: identita(this.attore).handle,
        roach: indice,
        quando: ora
      }
    });
  },
};
