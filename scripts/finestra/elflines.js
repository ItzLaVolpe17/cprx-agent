/**
 * Elflines Elftracker.
 *
 * Metodi della classe `Agent`: si montano sulla classe in
 * `finestra.js` con `mescola()`, quindi `this` e' la finestra come se
 * fossero scritti dentro. `azioni` sono i metodi statici (i gestori di
 * `data-action`), `metodi` quelli dell'istanza.
 */
import {
  MODULO, adesso, paga
} from "../comune.js";
import {
  segnaMovimento
} from "../banca.js";
import {
  iniziali
} from "../copertura.js";
import {
  oraMondo
} from "../ora.js";
import {
  settimanaDiGioco
} from "../tempo.js";
import {
  ELO_ABBONAMENTO, ELO_ABILITA, ELO_ARMERIA, ELO_CREAZIONE, ELO_GP_PER_EB,
  ELO_INCANTESIMI, ELO_INCANTESIMI_NOTI, ELO_LUOGHI, ELO_PACCHI_GP,
  ELO_PIETRA_PREZZO, ELO_PIETRE_PACCO, ELO_RANGHI_STAT, ELO_RANGO_MAX,
  ELO_SERVER, ELO_STAT, ELO_TASSA_MORTE, ELO_TITOLI, ELO_VALORE_RANGO_10,
  eloAbbonamentoIncluso, eloAbilitaAttuali, eloEvolvi, eloHaMagia,
  eloNomePietra, eloPf, eloRango, eloSali, eloScelteSalita, eloStatAttuali,
  eloTiraIncantesimi, eloTitolo, eloValidaCreazione, interoFra, statoElflines
} from "../elflines.js";
import {
  Agent
} from "../finestra.js";

export const metodi = {

  /**
   * Elflines Online Elftracker. Tre facce: la creazione dell'elfo secondo il
   * manuale (quando non c'e' un account, o quello che c'e' e' della versione
   * inventata), il modulo per cambiare nome, Elfline e campo, e la scheda —
   * quattro linguette: elfo, abilita', zaino e magia.
   */
  _contestoElflines() {
    const stato = statoElflines(this.attore);
    const t = (chiave) => game.i18n.localize(chiave);
    const sigla = (k) => t(`CPRX.EloStat_${k}`);
    const nomeAbilita = (k) => t(`CPRX.EloAbil_${k}`);
    const nomeTitolo = (k) => (k ? ELO_TITOLI[k] : "");
    const valido = stato && !stato.vecchio;

    const base = {
      vistaElflines: true,
      eloCollegato: !!valido,
      eloVecchio: !!stato?.vecchio,
      eloRequisiti: t("CPRX.EloRequisiti")
    };

    // ---- creazione -------------------------------------------------------
    if (!valido) {
      if (!this.stato.eloCrea) return base;
      // Di serie le STAT sono gia' spese tutte (6 6 6 6 6 5 5 5 5 = 50): chi
      // crea sposta punti, non riempie nove caselle vuote.
      const statSerie = { int: 6, ref: 6, dex: 6, tech: 6, cool: 6, will: 5, move: 5, body: 5, emp: 5 };
      const opzioni = (da, a, attuale) => Array.from({ length: a - da + 1 }, (_, i) => ({
        valore: da + i, scelto: da + i === attuale
      }));
      return {
        ...base,
        eloCrea: true,
        eloNome: stato?.nome ?? "",
        eloElfline: stato?.elfline ?? "",
        eloTitoli: [{ valore: "", etichetta: t("CPRX.EloNessunTitolo"), scelto: true },
          ...Object.keys(ELO_TITOLI).map(k => ({ valore: k, etichetta: ELO_TITOLI[k], scelto: false }))],
        eloRegole: game.i18n.format("CPRX.EloRegoleCreazione", {
          stat: ELO_CREAZIONE.puntiStat, min: ELO_CREAZIONE.statMin, max: ELO_CREAZIONE.statMax,
          abilita: ELO_CREAZIONE.puntiAbilita, tetto: ELO_CREAZIONE.abilitaMax
        }),
        eloPuntiStat: ELO_CREAZIONE.puntiStat,
        eloPuntiAbilita: ELO_CREAZIONE.puntiAbilita,
        eloStatModulo: ELO_STAT.map(k => ({
          chiave: k, sigla: sigla(k),
          opzioni: opzioni(ELO_CREAZIONE.statMin, ELO_CREAZIONE.statMax, statSerie[k])
        })),
        eloAbilitaModulo: ELO_ABILITA.map(a => {
          const min = a.lingua ? ELO_CREAZIONE.lingua : 0;
          return {
            chiave: a.chiave, nome: nomeAbilita(a.chiave), stat: sigla(a.stat),
            x2: !!a.x2, lingua: !!a.lingua, magia: !!a.magia,
            costo: a.x2 ? 2 : 1, gratis: min,
            opzioni: opzioni(min, ELO_CREAZIONE.abilitaMax, min)
          };
        }),
        eloPietraPrezzo: ELO_PIETRA_PREZZO
      };
    }

    // ---- modulo dell'identita' ------------------------------------------
    if (this.stato.modifica === "elflines") {
      return {
        ...base,
        eloModulo: true,
        eloNome: stato.nome,
        eloElfline: stato.elfline,
        eloCampi: ELO_LUOGHI.map(v => ({ valore: v, etichetta: v, scelto: v === stato.campo })),
        eloTitoli: [{ valore: "", etichetta: t("CPRX.EloNessunTitolo"), scelto: !stato.aspira },
          ...Object.keys(ELO_TITOLI).map(k => ({ valore: k, etichetta: ELO_TITOLI[k], scelto: k === stato.aspira }))],
        eloHaTitolo: !!eloTitolo(stato)
      };
    }

    // ---- la scheda ------------------------------------------------------
    const rango = eloRango(stato);
    const statOra = eloStatAttuali(stato);
    const abilitaOra = eloAbilitaAttuali(stato);
    const titolo = eloTitolo(stato);
    const pf = eloPf(statOra);
    const pfAttuali = stato.pf === null ? pf.max : Math.min(stato.pf, pf.max);
    const scheda = ["elfo", "abilita", "zaino", "magia"].includes(this.stato.eloScheda) ? this.stato.eloScheda : "elfo";
    const numero = (n) => Number(n).toLocaleString(game.i18n.lang);

    const contesto = {
      ...base,
      eloSchede: ["elfo", "abilita", "zaino", "magia"].map(k => ({
        chiave: k, etichetta: t(`CPRX.EloScheda_${k}`), attiva: k === scheda
      })),
      eloInElfo: scheda === "elfo",
      eloInAbilita: scheda === "abilita",
      eloInZaino: scheda === "zaino",
      eloInMagia: scheda === "magia",
      elo: {
        nome: stato.nome,
        iniziale: iniziali(stato.nome),
        elfline: stato.elfline,
        server: ELO_SERVER,
        campo: stato.campo,
        rango,
        rangoMax: ELO_RANGO_MAX,
        rangoPct: Math.round(rango / ELO_RANGO_MAX * 100),
        titolo: nomeTitolo(titolo),
        aspira: !titolo && stato.aspira ? ELO_TITOLI[stato.aspira] : "",
        oro: numero(stato.oro),
        malattia: stato.malattia,
        valoreAccount: rango >= ELO_RANGO_MAX ? ELO_VALORE_RANGO_10 : 0
      }
    };

    if (scheda === "elfo") {
      const malato = stato.malattia;
      contesto.eloPf = {
        attuali: pfAttuali, max: pf.max, grave: pf.grave, morte: pf.morte,
        pct: pf.max ? Math.round(pfAttuali / pf.max * 100) : 0,
        ferito: pfAttuali > 0 && pfAttuali <= pf.grave,
        zero: pfAttuali <= 0
      };
      contesto.eloStat = ELO_STAT.map(k => ({
        chiave: k, sigla: sigla(k),
        valore: k === "move" && malato ? 1 : statOra[k],
        cresciuta: statOra[k] > stato.stat[k],
        malata: k === "move" && malato
      }));
      const incluso = eloAbbonamentoIncluso(this.attore);
      contesto.eloAbbonamento = {
        incluso, attivo: stato.abbonamento, prezzo: ELO_ABBONAMENTO,
        testo: incluso ? t("CPRX.EloAbbonamentoIncluso")
          : game.i18n.format(stato.abbonamento ? "CPRX.EloAbbonamentoAttivo" : "CPRX.EloAbbonamentoSospeso",
            { prezzo: ELO_ABBONAMENTO })
      };
      contesto.eloTassa = numero(ELO_TASSA_MORTE);

      const scelte = eloScelteSalita(stato);
      contesto.eloPuoSalire = !!scelte;
      contesto.eloPuoScendere = stato.progressi.length > 0;
      if (scelte && this.stato.eloSali) {
        contesto.eloSali = {
          prossimo: scelte.prossimo,
          stat: scelte.tipo === "stat",
          nota: game.i18n.format(scelte.tipo === "stat" ? "CPRX.EloSaliStatNota" : "CPRX.EloSaliAbilitaNota",
            { rango: scelte.prossimo }),
          titoloInArrivo: scelte.prossimo === ELO_RANGHI_STAT,
          voci: scelte.tipo === "stat"
            ? ELO_STAT.map(k => ({
              chiave: k, sigla: sigla(k), valore: statOra[k], possibile: scelte.stat.includes(k)
            }))
            : [],
          doppie: (scelte.doppie ?? []).map(k => ({ chiave: k, nome: nomeAbilita(k), livello: abilitaOra[k], dopo: abilitaOra[k] + 2 })),
          singole: (scelte.singole ?? []).map(k => ({ chiave: k, nome: nomeAbilita(k), livello: abilitaOra[k], dopo: abilitaOra[k] + 2 }))
        };
      }
    }

    if (scheda === "abilita") {
      const righe = ELO_ABILITA
        .filter(a => !a.magia || eloHaMagia(stato))
        .map(a => ({
          chiave: a.chiave, nome: nomeAbilita(a.chiave), stat: sigla(a.stat),
          livello: abilitaOra[a.chiave],
          base: statOra[a.stat] + abilitaOra[a.chiave],
          x2: !!a.x2, cresciuta: abilitaOra[a.chiave] > stato.abilita[a.chiave]
        }));
      contesto.eloAbilitaUsate = righe.filter(r => r.livello > 0);
      contesto.eloAbilitaVuote = righe.filter(r => r.livello === 0);
    }

    if (scheda === "zaino") {
      contesto.eloArmeria = ELO_ARMERIA.map(v => {
        const lotto = v.lotto ?? 1;
        return {
          chiave: v.chiave,
          nome: t(`CPRX.EloArm_${v.chiave}`),
          cpr: t(`CPRX.EloArmCpr_${v.chiave}`),
          prezzo: numero(v.prezzo * lotto),
          lotto: lotto > 1 ? lotto : 0,
          quanti: stato.zaino[v.chiave],
          puoComprare: stato.oro >= v.prezzo * lotto
        };
      });
      contesto.eloPacchi = ELO_PACCHI_GP.map(eb => ({ eb, gp: numero(eb * ELO_GP_PER_EB) }));
      contesto.eloInZainoQualcosa = ELO_ARMERIA.some(v => stato.zaino[v.chiave] > 0);
    }

    if (scheda === "magia") {
      const magia = stato.magia;
      const sintonia = magia.sintonia;
      const settimana = settimanaDiGioco();
      contesto.eloMagia = {
        pietre: magia.pietre,
        sintonia: !!sintonia,
        nomePietra: sintonia ? eloNomePietra(sintonia.incantesimi, sintonia.potenziato) : "",
        corrotta: magia.corrotta,
        livello: abilitaOra.magia,
        base: statOra.int + abilitaOra.magia,
        incantesimi: (sintonia?.incantesimi ?? []).map(k => {
          const voce = ELO_INCANTESIMI.find(i => i[0] === k);
          const potenziato = sintonia.potenziato === k;
          return {
            chiave: k,
            nome: t(`CPRX.EloInc_${k}`),
            sillaba: potenziato ? voce[3] : voce[2],
            potenziato
          };
        }),
        modo: sintonia && magia.pietre > 0 ? (this.stato.eloMagiaModo ?? null) : null,
        puoSintonizzare: !sintonia && magia.pietre > 0,
        puoCambiare: !!sintonia && magia.pietre > 0,
        brecciaPresa: magia.breccia === settimana,
        prezzo: ELO_PIETRA_PREZZO,
        pacco: ELO_PIETRE_PACCO
      };
      contesto.eloMagiaPotenzia = contesto.eloMagia.modo === "potenzia";
      contesto.eloMagiaEvolvi = contesto.eloMagia.modo === "evolvi";
    }

    return contesto;
  },

  /* --- Elftracker --------------------------------------------------- */

  /** Scrive l'account per intero, nella forma nuova. */
  async _scriviElflines(dati) {
    await this.attore.unsetFlag(MODULO, "elflines");
    await this.attore.setFlag(MODULO, "elflines", { ...dati, versione: 2 });
  },

  /**
   * Gli eurodollari veri che entrano nel gioco: gp, pietre, l'abbonamento.
   * Passano dalla Banca come tutto il resto, con la riga nel registro.
   */
  async _spendiEb(importo, causale) {
    if (!(await paga(this.attore, importo, causale))) {
      ui.notifications.warn(game.i18n.localize("CPRX.SoldiInsufficienti"));
      return false;
    }
    await segnaMovimento(this.attore, {
      id: foundry.utils.randomID(),
      quando: adesso(), mondo: oraMondo(),
      importo: -Math.abs(importo),
      causale,
      controparte: "Segotari"
    });
    return true;
  },
};

export const azioni = {

  _onEloScheda(event, target) {
    this.stato = { ...this.stato, eloScheda: target.dataset.scheda, eloSali: false, eloMagiaModo: null };
    this.render();
  },

  _onEloNuovo() {
    this.stato = { ...this.stato, eloCrea: true };
    this.render();
  },

  _onEloModifica() {
    this.stato = { ...this.stato, modifica: "elflines" };
    this.render();
  },

  _onEloAnnulla() {
    this.stato = { ...this.stato, modifica: null, eloCrea: false };
    this.render();
  },

  /**
   * La creazione. Il modulo tiene il conto mentre scegli, ma la regola la
   * controlla qui `eloValidaCreazione()`: a un tasto acceso si arriva anche
   * togliendo `disabled` dal DOM.
   */
  async _onEloCrea() {
    if (!this.puoScrivere) return;
    const radice = this.element;
    const leggi = (nome) => (radice.querySelector(`[name="${nome}"]`)?.value ?? "").trim();
    const nome = leggi("eloNome");
    if (!nome) {
      ui.notifications.warn(game.i18n.localize("CPRX.CampoObbligatorio"));
      return;
    }
    const stat = Object.fromEntries(ELO_STAT.map(k => [k, Number.parseInt(leggi(`eloStat-${k}`), 10)]));
    const abilita = Object.fromEntries(ELO_ABILITA.map(a => [a.chiave, Number.parseInt(leggi(`eloAbil-${a.chiave}`), 10) || 0]));
    const pietra = !!radice.querySelector('[name="eloPietra"]')?.checked;
    if (!pietra) abilita.magia = 0;

    const esito = eloValidaCreazione({ stat, abilita, pietra });
    if (!esito.ok) {
      ui.notifications.warn(game.i18n.format("CPRX.EloCreaNonValida", {
        stat: esito.puntiStat, maxStat: ELO_CREAZIONE.puntiStat,
        abilita: esito.puntiAbilita, maxAbilita: ELO_CREAZIONE.puntiAbilita
      }));
      return;
    }
    if (pietra && !(await this._spendiEb(ELO_PIETRA_PREZZO, game.i18n.localize("CPRX.EloCausalePietre")))) return;

    const aspira = leggi("eloAspira");
    await this._scriviElflines({
      nome,
      elfline: leggi("eloElfline"),
      aspira: ELO_TITOLI[aspira] ? aspira : "",
      campo: ELO_LUOGHI[0],
      stat, abilita,
      progressi: [],
      oro: ELO_CREAZIONE.oro,
      pf: null,
      malattia: false,
      zaino: {},
      abbonamento: true,
      magia: { pietre: pietra ? 1 : 0, sintonia: null, corrotta: false, breccia: null },
      creato: adesso()
    });
    this.stato = { ...this.stato, eloCrea: false, eloScheda: "zaino" };
    this.render();
  },

  /** Nome, Elfline, campo e titolo a cui aspira: il resto non si scrive a mano. */
  async _onEloSalva() {
    if (!this.puoScrivere) return;
    const stato = statoElflines(this.attore);
    if (!stato || stato.vecchio) return;
    const leggi = (nome) => (this.element.querySelector(`[name="${nome}"]`)?.value ?? "").trim();
    const nome = leggi("eloNome");
    if (!nome) {
      ui.notifications.warn(game.i18n.localize("CPRX.CampoObbligatorio"));
      return;
    }
    const aspira = leggi("eloAspira");
    const campo = leggi("eloCampo");
    await this.attore.setFlag(MODULO, "elflines", {
      nome,
      elfline: leggi("eloElfline"),
      aspira: ELO_TITOLI[aspira] ? aspira : "",
      campo: ELO_LUOGHI.includes(campo) ? campo : stato.campo
    });
    this.stato = { ...this.stato, modifica: null };
    this.render();
  },

  /** Cancella l'account. Le pietre e i gp comprati con eurodollari veri non tornano. */
  async _onEloElimina() {
    if (!this.puoScrivere) return;
    const ok = await Agent._chiediConferma(
      game.i18n.localize("CPRX.EloElimina"),
      game.i18n.localize("CPRX.EloEliminaConferma"));
    if (!ok) return;
    await this.attore.unsetFlag(MODULO, "elflines");
    this.stato = { ...this.stato, modifica: null, eloCrea: false, eloScheda: "elfo" };
    this.render();
  },

  _onEloSaliApri() {
    this.stato = { ...this.stato, eloSali: !this.stato.eloSali };
    this.render();
  },

  /**
   * Sale di un Rango. La scelta arriva da tre posti: una STAT
   * (`data-stat`), un'abilita' (x2) (`data-abilita`), o le due abilita'
   * spuntate. Se `eloSali()` dice no, non si scrive niente.
   */
  async _onEloSali(event, target) {
    if (!this.puoScrivere) return;
    const stato = statoElflines(this.attore);
    if (!stato || stato.vecchio) return;

    let scelta;
    if (target.dataset.stat) scelta = { stat: target.dataset.stat };
    else if (target.dataset.abilita) scelta = { abilita: [target.dataset.abilita] };
    else {
      const spuntate = [...this.element.querySelectorAll('[name="eloDue"]:checked')].map(c => c.value);
      scelta = { abilita: spuntate };
    }
    const progressi = eloSali(stato, scelta);
    if (!progressi) {
      ui.notifications.warn(game.i18n.localize("CPRX.EloSaliNonValida"));
      return;
    }
    await this.attore.setFlag(MODULO, "elflines", { progressi });
    this.stato = { ...this.stato, eloSali: false };
    this.render();
  },

  /** Toglie l'ultimo Rango: serve a correggere un tasto premuto per sbaglio. */
  async _onEloScendi() {
    if (!this.puoScrivere) return;
    const stato = statoElflines(this.attore);
    if (!stato || stato.vecchio || !stato.progressi.length) return;
    const ok = await Agent._chiediConferma(
      game.i18n.localize("CPRX.EloScendi"),
      game.i18n.format("CPRX.EloScendiConferma", { rango: stato.progressi.length }));
    if (!ok) return;
    await this.attore.setFlag(MODULO, "elflines", { progressi: stato.progressi.slice(0, -1) });
    this.render();
  },

  /**
   * I punti ferita. Fuori dal Miasma e fuori combattimento un elfo
   * stabilizzato torna al massimo in un minuto: «pieno» e' quel minuto.
   */
  async _onEloPf(event, target) {
    if (!this.puoScrivere) return;
    const stato = statoElflines(this.attore);
    if (!stato || stato.vecchio) return;
    const max = eloPf(eloStatAttuali(stato)).max;
    const ora = stato.pf === null ? max : Math.min(stato.pf, max);
    const nuovo = target.dataset.pieno ? max
      : interoFra(ora + (Number.parseInt(target.dataset.delta, 10) || 0), 0, max, ora);
    if (nuovo === ora) return;
    await this.attore.setFlag(MODULO, "elflines", { pf: nuovo >= max ? null : nuovo });
    this.render();
  },

  /**
   * La morte di ELO: si torna all'ultimo campo e si paga la tassa di 2000 gp.
   * Chi non li ha si prende la Revive Sickness — MOVE a 1 — finche' non li
   * paga. I punti ferita tornano pieni: si rinasce.
   */
  async _onEloMorte() {
    if (!this.puoScrivere) return;
    const stato = statoElflines(this.attore);
    if (!stato || stato.vecchio) return;
    const ok = await Agent._chiediConferma(
      game.i18n.localize("CPRX.EloMorte"),
      game.i18n.format("CPRX.EloMorteConferma", { tassa: ELO_TASSA_MORTE, campo: stato.campo }));
    if (!ok) return;
    const paga = stato.oro >= ELO_TASSA_MORTE;
    await this.attore.setFlag(MODULO, "elflines", {
      pf: null,
      oro: paga ? stato.oro - ELO_TASSA_MORTE : stato.oro,
      malattia: paga ? stato.malattia : true
    });
    ui.notifications.info(game.i18n.format(paga ? "CPRX.EloMortePagata" : "CPRX.EloMorteMalattia",
      { tassa: ELO_TASSA_MORTE }));
    this.render();
  },

  async _onEloGuarisci() {
    if (!this.puoScrivere) return;
    const stato = statoElflines(this.attore);
    if (!stato || stato.vecchio || !stato.malattia) return;
    if (stato.oro < ELO_TASSA_MORTE) {
      ui.notifications.warn(game.i18n.format("CPRX.EloOroNonBasta", { gp: ELO_TASSA_MORTE }));
      return;
    }
    await this.attore.setFlag(MODULO, "elflines", { oro: stato.oro - ELO_TASSA_MORTE, malattia: false });
    this.render();
  },

  /** I gp che entrano ed escono a mano: il bottino, la ricompensa, la parte di un PK. */
  async _onEloOro(event, target) {
    if (!this.puoScrivere) return;
    const stato = statoElflines(this.attore);
    if (!stato || stato.vecchio) return;
    const campo = this.element.querySelector('[name="eloOroImporto"]');
    const importo = interoFra(campo?.value, 0, 999999999, 0);
    if (!importo) return;
    const segno = target.dataset.segno === "-" ? -1 : 1;
    if (segno < 0 && importo > stato.oro) {
      ui.notifications.warn(game.i18n.format("CPRX.EloOroNonBasta", { gp: importo }));
      return;
    }
    await this.attore.setFlag(MODULO, "elflines", { oro: stato.oro + segno * importo });
    this.render();
  },

  /** «Paying to Win»: un eurodollaro, cento gp, quando vuoi. */
  async _onEloCompraGp(event, target) {
    if (!this.puoScrivere) return;
    const stato = statoElflines(this.attore);
    const eb = Number.parseInt(target.dataset.eb, 10);
    if (!stato || stato.vecchio || !ELO_PACCHI_GP.includes(eb)) return;
    const causale = game.i18n.format("CPRX.EloCausaleGp", { gp: eb * ELO_GP_PER_EB });
    if (!(await this._spendiEb(eb, causale))) return;
    const dopo = statoElflines(this.attore);
    await this.attore.setFlag(MODULO, "elflines", { oro: dopo.oro + eb * ELO_GP_PER_EB });
    this.render();
  },

  /** L'armeria: si compra coi gp del gioco, non con gli eurodollari. */
  async _onEloCompra(event, target) {
    if (!this.puoScrivere) return;
    const stato = statoElflines(this.attore);
    const voce = ELO_ARMERIA.find(v => v.chiave === target.dataset.chiave);
    if (!stato || stato.vecchio || !voce) return;
    const lotto = voce.lotto ?? 1;
    const costo = voce.prezzo * lotto;
    if (stato.oro < costo) {
      ui.notifications.warn(game.i18n.format("CPRX.EloOroNonBasta", { gp: costo }));
      return;
    }
    await this.attore.setFlag(MODULO, "elflines", {
      oro: stato.oro - costo,
      zaino: { ...stato.zaino, [voce.chiave]: stato.zaino[voce.chiave] + lotto }
    });
    this.render();
  },

  /** Togliere dallo zaino: una freccia tirata, un'erba mangiata, un'arma persa. Non rende gp. */
  async _onEloTogli(event, target) {
    if (!this.puoScrivere) return;
    const stato = statoElflines(this.attore);
    const voce = ELO_ARMERIA.find(v => v.chiave === target.dataset.chiave);
    if (!stato || stato.vecchio || !voce || stato.zaino[voce.chiave] <= 0) return;
    await this.attore.setFlag(MODULO, "elflines", {
      zaino: { ...stato.zaino, [voce.chiave]: stato.zaino[voce.chiave] - 1 }
    });
    this.render();
  },

  /**
   * Attivare o sospendere l'abbonamento. Riattivarlo, se il vitto non lo
   * comprende, paga il mese subito: e' cosi' che si torna a giocare.
   */
  async _onEloAbbonamento() {
    if (!this.puoScrivere) return;
    const stato = statoElflines(this.attore);
    if (!stato || stato.vecchio) return;
    if (!stato.abbonamento && !eloAbbonamentoIncluso(this.attore)) {
      if (!(await this._spendiEb(ELO_ABBONAMENTO, game.i18n.localize("CPRX.EloAbbonamentoCausale")))) return;
    }
    await this.attore.setFlag(MODULO, "elflines", { abbonamento: !stato.abbonamento });
    this.render();
  },

  /** Le Pietre incantate dal negozio del gioco: 10 eb l'una, 80 le dieci. */
  async _onEloPietre(event, target) {
    if (!this.puoScrivere) return;
    const stato = statoElflines(this.attore);
    if (!stato || stato.vecchio) return;
    const pacco = target.dataset.pacco === "10";
    const quante = pacco ? ELO_PIETRE_PACCO.quante : 1;
    const prezzo = pacco ? ELO_PIETRE_PACCO.prezzo : ELO_PIETRA_PREZZO;
    if (!(await this._spendiEb(prezzo, game.i18n.localize("CPRX.EloCausalePietre")))) return;
    const dopo = statoElflines(this.attore);
    await this.attore.setFlag(MODULO, "elflines", { magia: { ...dopo.magia, pietre: dopo.magia.pietre + quante } });
    this.render();
  },

  /**
   * La pietra della Breccia: chi danneggia il Nucleo di una Breccia ne
   * riceve una, **una a settimana**. La settimana e' quella del calendario
   * di gioco.
   */
  async _onEloBreccia() {
    if (!this.puoScrivere) return;
    const stato = statoElflines(this.attore);
    if (!stato || stato.vecchio) return;
    const settimana = settimanaDiGioco();
    if (stato.magia.breccia === settimana) return;
    await this.attore.setFlag(MODULO, "elflines", {
      magia: { ...stato.magia, pietre: stato.magia.pietre + 1, breccia: settimana }
    });
    this.render();
  },

  /** La prima pietra: tre incantesimi a caso, e l'abilita' Magia. */
  async _onEloSintonizza() {
    if (!this.puoScrivere) return;
    const stato = statoElflines(this.attore);
    if (!stato || stato.vecchio || stato.magia.sintonia || stato.magia.pietre < 1) return;
    const incantesimi = eloTiraIncantesimi(ELO_INCANTESIMI_NOTI);
    await this.attore.setFlag(MODULO, "elflines", {
      magia: { ...stato.magia, pietre: stato.magia.pietre - 1, sintonia: { incantesimi, potenziato: null } }
    });
    this.render();
  },

  _onEloMagiaModo(event, target) {
    const modo = target.dataset.modo;
    this.stato = { ...this.stato, eloMagiaModo: this.stato.eloMagiaModo === modo ? null : modo };
    this.render();
  },

  /**
   * Potenziare costa una pietra e vale per un incantesimo solo: potenziarne
   * un altro toglie il potenziamento al primo. Toccare quello gia'
   * potenziato lo riporta normale — anche quello costa una pietra.
   */
  async _onEloPotenzia(event, target) {
    if (!this.puoScrivere) return;
    const stato = statoElflines(this.attore);
    const sintonia = stato?.magia?.sintonia;
    const chiave = target.dataset.chiave;
    if (!sintonia || stato.magia.pietre < 1 || !sintonia.incantesimi.includes(chiave)) return;
    await this.attore.setFlag(MODULO, "elflines", {
      magia: {
        ...stato.magia,
        pietre: stato.magia.pietre - 1,
        sintonia: { ...sintonia, potenziato: sintonia.potenziato === chiave ? null : chiave }
      }
    });
    this.stato = { ...this.stato, eloMagiaModo: null };
    this.render();
  },

  async _onEloEvolvi(event, target) {
    if (!this.puoScrivere) return;
    const stato = statoElflines(this.attore);
    const sintonia = stato?.magia?.sintonia;
    if (!sintonia || stato.magia.pietre < 1) return;
    const nuova = eloEvolvi(sintonia, target.dataset.chiave);
    if (!nuova) return;
    await this.attore.setFlag(MODULO, "elflines", {
      magia: { ...stato.magia, pietre: stato.magia.pietre - 1, sintonia: nuova }
    });
    this.stato = { ...this.stato, eloMagiaModo: null };
    this.render();
  },

  /** La corruzione si prende in combattimento e si purifica in una zona sicura: lo dice il tavolo. */
  async _onEloCorrotta() {
    if (!this.puoScrivere) return;
    const stato = statoElflines(this.attore);
    if (!stato?.magia?.sintonia) return;
    await this.attore.setFlag(MODULO, "elflines", { magia: { ...stato.magia, corrotta: !stato.magia.corrotta } });
    this.render();
  },
};
