/**
 * Il Quartier Generale della squadra.
 *
 * Metodi della classe `AgentMaster`: si montano sulla classe in
 * `master.js` con `mescola()`, quindi `this` e' la finestra come se
 * fossero scritti dentro. `azioni` sono i metodi statici (i gestori di
 * `data-action`), `metodi` quelli dell'istanza.
 */
import {
  APP, MODULO, adesso
} from "../common.js";
import {
  elencoGiocatori
} from "../network.js";
import {
  etichettaQuando, oraMondo
} from "../clock.js";
import {
  identita
} from "../character.js";
import {
  statoCasa
} from "../housing.js";
import {
  QG_COSTO, QG_MIGLIORIE, opQg, potenziamentiMassimi, proposteQg, scriviQg,
  statoQg, testoRegistroQg
} from "../hq.js";
import {
  segnaAvviso
} from "../time.js";
import {
  Agent
} from "../phone.js";
import {
  AgentMaster
} from "../console.js";

export const metodi = {

  /**
   * Il Quartier Generale dal banco. Qui si fa tutto quello che il telefono
   * di un giocatore non fa: dare i PMQG alla squadra, approvare le proposte,
   * comprare e togliere migliorie, dire chi ci vive, scrivere com'e' fatto.
   * Spento, la scheda ha solo l'interruttore: un tavolo che non usa il QG
   * non deve vedersi dodici migliorie davanti.
   */
  _contestoQg() {
    const qg = statoQg();
    const proposte = proposteQg().map(p => {
      const prova = opQg(qg, { azione: p.tipo, chiave: p.chiave });
      return {
        id: p.id, attore: p.attoreId, chi: p.chi,
        cosa: game.i18n.format(p.tipo === "potenzia" ? "CPRX.QgPropostaPotenzia" : "CPRX.QgPropostaCompra",
          { nome: game.i18n.localize(`CPRX.Qg_${p.chiave}`) }),
        // Una proposta che adesso non passa resta in elenco, col perche':
        // i punti possono arrivare dopo.
        blocco: prova.errore ? game.i18n.localize(`CPRX.QgErrore_${prova.errore}`) : ""
      };
    });

    const migliorie = Object.keys(QG_MIGLIORIE).map(chiave => {
      const costruita = chiave in qg.migliorie;
      const livello = qg.migliorie[chiave] ?? 0;
      const massimo = potenziamentiMassimi(qg, chiave);
      return {
        chiave,
        nome: game.i18n.localize(`CPRX.Qg_${chiave}`),
        nota: game.i18n.localize(`CPRX.Qg_${chiave}_Nota`),
        costruita, livello, massimo,
        potenziabile: costruita && livello < massimo,
        haPotenziamenti: livello > 0,
        abbordabile: qg.pmqg >= QG_COSTO
      };
    });

    const giocatori = elencoGiocatori().map(a => {
      const casa = statoCasa(a);
      return { id: a.id, nome: identita(a).handle, nelQg: casa.nelQg, sconto: casa.sconto };
    });

    return {
      vistaMasterQg: true,
      qgAttivo: qg.attivo,
      qgAccesso: qg.accesso,
      pmqg: qg.pmqg,
      costo: QG_COSTO,
      qgNome: qg.nome, qgLuogo: qg.luogo, qgDescrizione: qg.descrizione,
      qgNote: qg.note, qgLetti: qg.letti,
      postazionePersa: qg.postazionePersa,
      proposte, haProposte: proposte.length > 0,
      costruite: migliorie.filter(m => m.costruita),
      disponibili: migliorie.filter(m => !m.costruita),
      giocatori, tavoloVuoto: giocatori.length === 0,
      registro: qg.registro.slice(-10).reverse().map(r => ({
        testo: testoRegistroQg(r), quando: etichettaQuando(r)
      }))
    };
  },

  /**
   * Esegue un ordine sul QG, lo scrive e avvisa il tavolo quando c'e' da
   * avvisare: punti arrivati, una miglioria nuova. Torna il risultato di
   * `opQg()`, cosi' chi chiama sa se e' andata.
   */
  async _eseguiQg(ordine, { chi = "" } = {}) {
    const esito = opQg(statoQg(), { ...ordine, chi, ora: { quando: adesso(), mondo: oraMondo() } });
    if (esito.errore) {
      if (esito.errore !== "niente") ui.notifications.warn(game.i18n.localize(`CPRX.QgErrore_${esito.errore}`));
      return esito;
    }
    await scriviQg(esito.qg);
    if (esito.avviso === "postazione") ui.notifications.warn(game.i18n.localize("CPRX.QgRegPostazioneVia"));

    let titolo = null;
    if (ordine.azione === "punti" && ordine.delta > 0) {
      titolo = game.i18n.format("CPRX.QgAvvisoPunti", { n: ordine.delta });
    } else if (ordine.azione === "compra" || ordine.azione === "potenzia") {
      const nome = game.i18n.localize(`CPRX.Qg_${ordine.chiave}`);
      titolo = game.i18n.format(ordine.azione === "compra" ? "CPRX.QgAvvisoCompra" : "CPRX.QgAvvisoPotenzia", { nome });
    }
    if (titolo) {
      const testo = game.i18n.format("CPRX.QgAvvisoTesto", { n: esito.qg.pmqg });
      for (const attore of elencoGiocatori()) {
        await segnaAvviso(attore, { app: "qg", icona: APP.qg.icona, squilla: true, titolo, testo });
      }
    }
    return esito;
  },
};

export const azioni = {

  async _onQgAttiva() {
    await this._eseguiQg({ azione: "attivo", valore: !statoQg().attivo });
    this.render();
  },

  async _onQgAccesso() {
    await this._eseguiQg({ azione: "accesso", valore: !statoQg().accesso });
    this.render();
  },

  /** Dare o togliere PMQG: l'importo dal campo, o quello scritto sul tasto. */
  async _onQgPunti(event, target) {
    const campo = this.element.querySelector('[name="qgImporto"]');
    const importo = Math.abs(Math.floor(Number(target.dataset.importo ?? campo?.value) || 0));
    if (!importo) {
      ui.notifications.warn(game.i18n.localize("CPRX.QgImportoMancante"));
      return;
    }
    const motivo = this.element.querySelector('[name="qgMotivo"]')?.value?.trim() ?? "";
    const esito = await this._eseguiQg({
      azione: "punti", delta: target.dataset.segno === "meno" ? -importo : importo, motivo
    });
    if (!esito.errore && campo) campo.value = "";
    this.render();
  },

  /** Approvare una proposta e' comprarla a nome di chi l'ha fatta, e chiuderla. */
  async _onQgApprova(event, target) {
    const attore = game.actors.get(target.dataset.attore);
    const elenco = attore?.getFlag(MODULO, "qgProposte") ?? [];
    const proposta = elenco.find(p => p.id === target.dataset.id);
    if (!proposta) return;
    const esito = await this._eseguiQg({ azione: proposta.tipo, chiave: proposta.chiave },
      { chi: identita(attore).handle });
    if (esito.errore) return;
    await attore.setFlag(MODULO, "qgProposte", elenco.filter(p => p.id !== proposta.id));
    this.render();
  },

  async _onQgRifiuta(event, target) {
    const attore = game.actors.get(target.dataset.attore);
    const elenco = attore?.getFlag(MODULO, "qgProposte") ?? [];
    const proposta = elenco.find(p => p.id === target.dataset.id);
    if (!proposta) return;
    await attore.setFlag(MODULO, "qgProposte", elenco.filter(p => p.id !== proposta.id));
    await segnaAvviso(attore, {
      app: "qg", icona: APP.qg.icona,
      titolo: game.i18n.format("CPRX.QgAvvisoRifiutata", { nome: game.i18n.localize(`CPRX.Qg_${proposta.chiave}`) }),
      testo: ""
    });
    this.render();
  },

  /** Il master compra o potenzia da se': la squadra ha deciso al tavolo. */
  async _onQgCompra(event, target) {
    const tipo = target.dataset.tipo === "potenzia" ? "potenzia" : "compra";
    await this._eseguiQg({ azione: tipo, chiave: target.dataset.chiave });
    this.render();
  },

  /**
   * Togliere una miglioria e' perderla: distrutta, sgomberata, rubata. I
   * punti non tornano, ed e' il manuale — per questo chiede conferma.
   */
  async _onQgTogli(event, target) {
    const nome = game.i18n.localize(`CPRX.Qg_${target.dataset.chiave}`);
    const si = await AgentMaster._chiediConferma(
      game.i18n.format("CPRX.QgTogliTitolo", { nome }), game.i18n.localize("CPRX.QgTogliTesto"));
    if (!si) return;
    await this._eseguiQg({ azione: "togli", chiave: target.dataset.chiave });
    this.render();
  },

  async _onQgDepotenzia(event, target) {
    await this._eseguiQg({ azione: "depotenzia", chiave: target.dataset.chiave });
    this.render();
  },

  async _onQgLascia() {
    await this._eseguiQg({ azione: "lascia" });
    this.render();
  },

  async _onQgSalvaDati() {
    const leggi = (nome) => this.element.querySelector(`[name="${nome}"]`)?.value ?? "";
    await this._eseguiQg({
      azione: "dati", nome: leggi("qgNome").trim(), luogo: leggi("qgLuogo").trim(),
      descrizione: leggi("qgDescrizione"), note: leggi("qgNote"), letti: leggi("qgLetti")
    });
    this.render();
  },

  /** Chi vive nel QG: lo dice il giocatore dall'App, o il master da qui. */
  async _onQgNelQgMaster(event, target) {
    const attore = game.actors.get(target.dataset.id);
    if (!attore) return;
    const attuale = attore.getFlag(MODULO, "casa") ?? {};
    await attore.setFlag(MODULO, "casa", { ...attuale, nelQg: !attuale.nelQg });
    Agent.istanze.get(attore.id)?.aggiorna();
    this.render();
  },
};
