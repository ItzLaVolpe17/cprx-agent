/**
 * House e il Quartier Generale.
 *
 * Metodi della classe `Agent`: si montano sulla classe in
 * `finestra.js` con `mescola()`, quindi `this` e' la finestra come se
 * fossero scritti dentro. `azioni` sono i metodi statici (i gestori di
 * `data-action`), `metodi` quelli dell'istanza.
 */
import {
  APP, MODULO, accredita, adesso, trovaEddies
} from "../common.js";
import {
  movimenti, segnaMovimento
} from "../bank.js";
import {
  etichettaQuando, giornoDi, momento, oraMondo
} from "../clock.js";
import {
  alloggi, eCorporativo, etichettaCasa, statoCasa, vitti
} from "../housing.js";
import {
  QG_COSTO, QG_MIGLIORIE, QG_PROPOSTE_MASSIME, bonusSostegno, opQg,
  potenziamentiMassimi, proposteQg, statoQg, testoRegistroQg
} from "../hq.js";

export const metodi = {

  /**
   * House: dove vivi, quanto ti costa starci, e com'e' messo il Quartier
   * Generale.
   *
   * Il canone scatta col calendario (`mesiAuto`), lo riscuote il master dalla
   * console, e da qui lo si puo' pagare a mano: con l'automatismo spento e'
   * l'unico modo, e con l'automatismo acceso serve a saldare un arretrato.
   *
   * Lo storico dei pagamenti **non e' archiviato qui**: sono le righe della
   * banca con la causale del canone. Un secondo registro sarebbe una seconda
   * verita', ed e' la stessa ragione per cui la Banca non tiene un saldo suo.
   */
  /**
   * Il Quartier Generale della squadra. Il conto dei PMQG e le migliorie
   * stanno in un'impostazione di mondo e li scrive solo il master: da qui un
   * giocatore **propone** — la spesa e' una decisione della squadra — e
   * dice se ci vive, che e' l'unica cosa sua.
   */
  _contestoQg() {
    const qg = statoQg();
    const proposte = proposteQg();
    const mie = proposte.filter(p => p.attoreId === this.attore.id);
    const proposta = (chiave, tipo) => proposte.find(p => p.chiave === chiave && p.tipo === tipo);

    const voci = Object.keys(QG_MIGLIORIE).map(chiave => {
      const costruita = chiave in qg.migliorie;
      const livello = qg.migliorie[chiave] ?? 0;
      const massimo = potenziamentiMassimi(qg, chiave);
      const tipo = costruita ? "potenzia" : "compra";
      const aperta = costruita && livello >= massimo ? null : proposta(chiave, tipo);
      return {
        chiave,
        nome: game.i18n.localize(`CPRX.Qg_${chiave}`),
        nota: game.i18n.localize(`CPRX.Qg_${chiave}_Nota`),
        pot: game.i18n.localize(`CPRX.Qg_${chiave}_Pot`),
        costruita,
        livello,
        massimo,
        multiplo: massimo > 1,
        completa: costruita && livello >= massimo,
        tipo,
        // Il tasto dice cosa fai: proporre di costruire, di potenziare, o
        // che la proposta c'e' gia' (di chi).
        propostaDi: aperta?.chi ?? "",
        propostaMia: aperta?.attoreId === this.attore.id ? aperta.id : "",
        abbordabile: qg.pmqg >= QG_COSTO,
        sostegno: chiave === "sostegno" && costruita
          ? bonusSostegno(livello).map(n => ({ n, testo: game.i18n.localize(`CPRX.QgSostegno_${n}`) }))
          : []
      };
    });

    const registro = qg.registro.slice(-6).reverse().map(r => ({
      testo: testoRegistroQg(r),
      quando: etichettaQuando(r)
    }));

    return {
      vistaQg: true,
      etichettaApp: game.i18n.localize("CPRX.AppQg"),
      iconaApp: APP.qg.icona,
      qgAttivo: qg.attivo,
      qgAccesso: qg.accesso,
      qgNome: qg.nome || game.i18n.localize("CPRX.QgSenzaNome"),
      qgLuogo: qg.luogo,
      qgDescrizione: qg.descrizione,
      qgNote: qg.note,
      pmqg: qg.pmqg,
      quanteCostruite: voci.filter(v => v.costruita).length,
      costruite: voci.filter(v => v.costruita),
      disponibili: voci.filter(v => !v.costruita),
      costo: QG_COSTO,
      postazionePersa: qg.postazionePersa,
      nelQg: statoCasa(this.attore).nelQg,
      haRiduzione: "riduzione" in qg.migliorie,
      proposte: proposte.map(p => ({
        id: p.id, chi: p.chi, mia: p.attoreId === this.attore.id,
        cosa: game.i18n.format(p.tipo === "potenzia" ? "CPRX.QgPropostaPotenzia" : "CPRX.QgPropostaCompra",
          { nome: game.i18n.localize(`CPRX.Qg_${p.chiave}`) })
      })),
      haProposte: proposte.length > 0,
      troppeProposte: mie.length >= QG_PROPOSTE_MASSIME,
      registro,
      haRegistro: registro.length > 0
    };
  },

  _contestoCasa() {
    const stato = statoCasa(this.attore);
    const eddies = trovaEddies(this.attore);

    // Lo storico non e' un secondo registro: sono le righe della banca che
    // portano la causale del canone. Tenerne una copia qui darebbe due
    // verita' destinate a divergere — la stessa ragione per cui la Banca non
    // tiene un saldo suo.
    const causale = game.i18n.localize("CPRX.CasaCausale");
    const storico = movimenti(this.attore)
      .filter(m => m.causale === causale)
      .slice()
      .sort((a, b) => (b.quando ?? 0) - (a.quando ?? 0))
      .slice(0, 6)
      .map(m => ({
        quando: etichettaQuando(m),
        importo: m.importo,
        controparte: m.controparte ?? ""
      }));

    return {
      vistaCasa: true,
      etichettaApp: game.i18n.localize("CPRX.AppCasa"),
      iconaApp: APP.casa.icona,
      ...stato,

      haSconto: stato.sconto > 0,

      /* --- lo storico, che viene dalla banca --- */
      storico,
      haStorico: storico.length > 0,

      // Il mese si paga anche a mano: con l'automatismo spento e' l'unico
      // modo, e con l'automatismo acceso serve a saldare un arretrato.
      puoPagare: this.puoScrivere && !stato.corporativo && stato.totale > 0
        && (eddies.valore ?? 0) >= stato.totale,
      // Il canone puo' non scattare da solo: se il tavolo ha spento
      // l'automatismo va detto qui, altrimenti uno guarda il totale e si
      // aspetta di vederselo sparire dal conto il primo del mese.
      mesiAuto: game.settings.get(MODULO, "mesiAuto") !== false,
      etichettaAlloggio: etichettaCasa(alloggi()[stato.alloggio]),
      etichettaVitto: etichettaCasa(vitti()[stato.vitto]),
      alloggi: Object.entries(alloggi()).map(([chiave, def]) => ({
        chiave,
        etichetta: etichettaCasa(def),
        canone: def.canone,
        scelto: chiave === stato.alloggio
      })),
      vitti: Object.entries(vitti()).map(([chiave, def]) => ({
        chiave,
        etichetta: etichettaCasa(def),
        costo: def.costo,
        scelto: chiave === stato.vitto
      })),
      eddies: eddies.valore,
      eddiesNoti: eddies.valore !== null,
      scoperto: eddies.valore !== null && stato.totale > eddies.valore,
      haArretrati: stato.arretrati > 0,
      ultimoTesto: stato.ultimoPagamento
        ? giornoDi(momento({ mondo: stato.ultimoPagamentoMondo }),
            { day: "2-digit", month: "2-digit", year: "numeric" })
        : game.i18n.localize("CPRX.CasaMaiPagato")
    };
  },
};

export const azioni = {


  /**
   * Alloggio e vitto si premono, non si salvano: sono pillole, e una pillola
   * che chiede conferma non e' una pillola. La stessa strada dei temi.
   */
  async _onCasaScegli(event, target) {
    if (!this.puoScrivere || eCorporativo(this.attore)) return;

    const campo = target.dataset.campo;
    const valore = target.dataset.valore;
    const tabella = campo === "alloggio" ? alloggi() : vitti();
    if (!["alloggio", "vitto"].includes(campo) || !tabella[valore]) return;

    const attuale = this.attore.getFlag(MODULO, "casa") ?? {};
    await this.attore.setFlag(MODULO, "casa", { ...attuale, [campo]: valore });
    this.render();
  },

  /**
   * Paga il mese di tasca propria. La strada e' quella della Banca —
   * `accredita()` col segno meno piu' la riga nel registro — perche' i soldi
   * sono quelli della scheda e il registro e' uno solo.
   *
   * Se c'e' un arretrato, si salda quello: chi deve un mese non sta pagando
   * in anticipo il prossimo.
   */
  /**
   * Propone di costruire o potenziare una miglioria. La proposta sta sulla
   * scheda di chi la fa — e' l'unica cosa che un giocatore puo' scrivere —
   * e la vede tutto il tavolo; il master la approva dalla console.
   */
  async _onQgProponi(event, target) {
    if (!this.puoScrivere) return;
    const chiave = target.dataset.chiave;
    const tipo = target.dataset.tipo === "potenzia" ? "potenzia" : "compra";
    const qg = statoQg();
    if (!qg.attivo) return;

    // La prova a secco: una proposta che il master non potrebbe approvare
    // non parte, e il giocatore sa subito perche'.
    const prova = opQg(qg, { azione: tipo, chiave });
    if (prova.errore) {
      ui.notifications.warn(game.i18n.localize(`CPRX.QgErrore_${prova.errore}`));
      return;
    }
    if (proposteQg().some(p => p.chiave === chiave && p.tipo === tipo)) return;

    const attuali = this.attore.getFlag(MODULO, "qgProposte") ?? [];
    if (attuali.length >= QG_PROPOSTE_MASSIME) {
      ui.notifications.warn(game.i18n.localize("CPRX.QgTroppeProposte"));
      return;
    }
    await this.attore.setFlag(MODULO, "qgProposte", [...attuali, {
      id: foundry.utils.randomID(), chiave, tipo, quando: adesso(), mondo: oraMondo()
    }]);
    ui.notifications.info(game.i18n.localize("CPRX.QgPropostaInviata"));
    this.render();
  },

  async _onQgRitira(event, target) {
    if (!this.puoScrivere) return;
    const attuali = this.attore.getFlag(MODULO, "qgProposte") ?? [];
    await this.attore.setFlag(MODULO, "qgProposte", attuali.filter(p => p.id !== target.dataset.id));
    this.render();
  },

  /** Vivere nel QG: e' cio' che fa valere la Riduzione dell'Affitto. */
  async _onQgNelQg() {
    if (!this.puoScrivere) return;
    const attuale = this.attore.getFlag(MODULO, "casa") ?? {};
    await this.attore.setFlag(MODULO, "casa", { ...attuale, nelQg: !attuale.nelQg });
    this.render();
  },

  async _onCasaPaga() {
    if (!this.puoScrivere) return;

    const stato = statoCasa(this.attore);
    if (stato.corporativo || stato.totale <= 0) return;

    const eddies = trovaEddies(this.attore);
    if ((eddies.valore ?? 0) < stato.totale) {
      ui.notifications.warn(game.i18n.localize("CPRX.SoldiInsufficienti"));
      return;
    }

    if (!await accredita(this.attore, -stato.totale, game.i18n.localize("CPRX.CasaCausale"))) return;

    await segnaMovimento(this.attore, {
      id: foundry.utils.randomID(),
      quando: adesso(), mondo: oraMondo(),
      importo: -stato.totale,
      causale: game.i18n.localize("CPRX.CasaCausale"),
      controparte: game.i18n.localize("CPRX.CasaPadrone")
    });

    const attuale = this.attore.getFlag(MODULO, "casa") ?? {};
    await this.attore.setFlag(MODULO, "casa", {
      ...attuale,
      arretrati: Math.max(0, (Number(attuale.arretrati) || 0) - 1),
      ultimoPagamento: adesso(),
      ultimoPagamentoMondo: oraMondo()
    });

    ui.notifications.info(game.i18n.localize("CPRX.CasaPagato"));
    this.render();
  },
};
