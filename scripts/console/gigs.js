/**
 * Gli incarichi del tavolo.
 *
 * Metodi della classe `AgentMaster`: si montano sulla classe in
 * `master.js` con `mescola()`, quindi `this` e' la finestra come se
 * fossero scritti dentro. `azioni` sono i metodi statici (i gestori di
 * `data-action`), `metodi` quelli dell'istanza.
 */
import {
  APP, adesso
} from "../common.js";
import {
  elencoGiocatori
} from "../network.js";
import {
  oraMondo
} from "../clock.js";
import {
  segnaAvviso
} from "../time.js";
import {
  INCARICO_STATI, destinatariIncarico, etichettaStatoIncarico, incarichiVoci,
  scriviIncarichi
} from "../gigs.js";
import {
  AgentMaster
} from "../console.js";

export const metodi = {

  /**
   * Gli incarichi del tavolo. Elenco (aperti o chiusi), e il modulo a tre
   * passi: per chi, cosa, paga e stato. Lo stato si cambia anche dalla riga,
   * con una tendina che scrive appena cambia — e' la cosa che il master
   * tocca a ogni sessione, e aprire il modulo per quello era un giro.
   */
  _contestoIncarichi() {
    const chiusi = this.stato.gigFiltro === "chiusi";
    const nomePer = (per) => per === "*"
      ? game.i18n.localize("CPRX.GigPerTutti")
      : (game.actors.get(per)?.name ?? game.i18n.localize("CPRX.GigPerNessuno"));
    const opzioniStato = (stato) => INCARICO_STATI.map(s => ({
      valore: s, etichetta: etichettaStatoIncarico(s), scelto: s === (stato ?? "proposto")
    }));

    const righe = incarichiVoci()
      .filter(v => {
        const finito = v.stato === "concluso" || v.stato === "fallito";
        return chiusi ? finito : !finito;
      })
      .sort((a, b) => (b.creato ?? 0) - (a.creato ?? 0))
      .map(v => ({
        id: v.id,
        titolo: v.titolo || "—",
        committente: v.committente ?? "",
        ricompensa: v.ricompensa ? `${v.ricompensa} eb` : "",
        dettagli: v.dettagli ?? "",
        stato: v.stato ?? "proposto",
        perTutti: v.per === "*",
        perNome: nomePer(v.per),
        stati: opzioniStato(v.stato)
      }));

    let scheda = null;
    if (this.stato.fascicolo) {
      const nuova = this.stato.fascicolo === "nuovo";
      const voce = nuova ? {} : incarichiVoci().find(v => v.id === this.stato.fascicolo) ?? {};
      const per = voce.per ?? "*";
      // Per chi: tutto il tavolo, o uno dei personaggi del tavolo. Se
      // l'incarico e' di qualcuno che dal tavolo e' stato tolto, la sua
      // voce resta nella tendina: aprire il modulo non deve riassegnarlo.
      const persone = elencoGiocatori().map(a => ({ valore: a.id, nome: a.name }));
      if (per !== "*" && !persone.some(p => p.valore === per) && game.actors.get(per)) {
        persone.push({ valore: per, nome: game.actors.get(per).name });
      }
      scheda = {
        nuova,
        id: voce.id ?? "",
        titolo: voce.titolo ?? "",
        committente: voce.committente ?? "",
        ricompensa: voce.ricompensa || "",
        dettagli: voce.dettagli ?? "",
        perTutti: per === "*",
        persone: persone.map(p => ({ ...p, scelto: p.valore === per })),
        stati: opzioniStato(voce.stato)
      };
    }

    return {
      vistaMasterIncarichi: true,
      scheda,
      gigFiltri: [
        { chiave: "aperti", etichetta: game.i18n.localize("CPRX.GigAttivi"), attiva: !chiusi },
        { chiave: "chiusi", etichetta: game.i18n.localize("CPRX.GigCompletati"), attiva: chiusi }
      ],
      incarichi: righe,
      haIncarichi: righe.length > 0,
      tavoloVuoto: elencoGiocatori().length === 0
    };
  },
};

export const azioni = {

  /* --- Incarichi ---------------------------------------------------- */

  /**
   * Avvisa chi ha l'incarico: tutto il tavolo o la scheda a cui e' dato.
   * Un incarico nuovo squilla; un cambio di stato lascia solo la riga nel
   * quadro — chi gioca lo deve sapere, ma non serve suonargli il telefono.
   */
  async _avvisaIncarico(voce, chiave, { squilla = false, persone = null } = {}) {
    const titolo = game.i18n.format(chiave, {
      titolo: voce.titolo, stato: etichettaStatoIncarico(voce.stato)
    });
    for (const attore of persone ?? destinatariIncarico(voce)) {
      await segnaAvviso(attore, {
        app: "lavori", icona: APP.lavori.icona, squilla,
        titolo, testo: voce.committente ?? ""
      });
    }
  },

  async _onGigSalva() {
    const leggi = (nome) => (this.element.querySelector(`[name="${nome}"]`)?.value ?? "").trim();
    const titolo = leggi("gigTitolo");
    if (!titolo) {
      ui.notifications.warn(game.i18n.localize("CPRX.CampoObbligatorio"));
      return;
    }
    const per = leggi("gigPer") || "*";
    const stato = INCARICO_STATI.includes(leggi("gigStato")) ? leggi("gigStato") : "proposto";
    const dati = {
      titolo, per, stato,
      committente: leggi("gigCommittente"),
      ricompensa: Math.max(0, Number(leggi("gigRicompensa")) || 0),
      dettagli: leggi("gigDettagli")
    };

    const voci = incarichiVoci();
    if (this.stato.fascicolo === "nuovo") {
      const voce = { id: foundry.utils.randomID(), creato: adesso(), mondo: oraMondo(), ...dati };
      voci.push(voce);
      await scriviIncarichi(voci);
      await AgentMaster._avvisaIncarico(voce, "CPRX.GigAvvisoNuovo", { squilla: true });
    } else {
      const indice = voci.findIndex(v => v.id === this.stato.fascicolo);
      if (indice < 0) return;
      const prima = voci[indice];
      const voce = { ...prima, ...dati };
      voci[indice] = voce;
      await scriviIncarichi(voci);

      // Chi lo riceve adesso e prima non l'aveva lo sente come nuovo; chi
      // l'aveva gia' sente solo il cambio di stato, se c'e' stato.
      const primaIds = new Set(destinatariIncarico(prima).map(a => a.id));
      const nuovi = destinatariIncarico(voce).filter(a => !primaIds.has(a.id));
      if (nuovi.length) {
        await AgentMaster._avvisaIncarico(voce, "CPRX.GigAvvisoNuovo", { squilla: true, persone: nuovi });
      }
      if ((prima.stato ?? "proposto") !== stato) {
        const vecchi = destinatariIncarico(voce).filter(a => primaIds.has(a.id));
        await AgentMaster._avvisaIncarico(voce, "CPRX.GigAvvisoStato", { persone: vecchi });
      }
    }
    this.stato.fascicolo = null;
    this.render();
  },

  /** La tendina dello stato su una riga: scrive appena cambia. */
  async _gigStato(tendina) {
    const stato = tendina.value;
    if (!INCARICO_STATI.includes(stato)) return;
    const voci = incarichiVoci();
    const indice = voci.findIndex(v => v.id === tendina.dataset.gigStato);
    if (indice < 0 || (voci[indice].stato ?? "proposto") === stato) return;
    voci[indice] = { ...voci[indice], stato };
    await scriviIncarichi(voci);
    await AgentMaster._avvisaIncarico(voci[indice], "CPRX.GigAvvisoStato");
    this.render();
  },

  async _onGigElimina(event, target) {
    const conferma = await AgentMaster._chiediConferma(
      game.i18n.localize("CPRX.Elimina"),
      game.i18n.localize("CPRX.ConfermaEliminaTesto")
    );
    if (!conferma) return;
    await scriviIncarichi(incarichiVoci().filter(v => v.id !== target.dataset.id));
    this.stato.fascicolo = null;
    this.render();
  },

  _onGigFiltro(event, target) {
    this.stato.gigFiltro = target.dataset.filtro;
    this.stato.fascicolo = null;
    this.render();
  },
};
