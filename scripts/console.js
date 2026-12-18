/**
 * La console del master: la classe `AgentMaster`.
 *
 * Uno dei pezzi di `agent.js`: vedi «Struttura» in CLAUDE.md.
 */

import {
  APP, APP_ACQUISTABILI, ApplicationV2, HandlebarsApplicationMixin, MODULO,
  caricaParziali, davanti, mescola, proteggiAzioni, ridisegnoRaccolto
} from "./common.js";
import {
  applicaTemaA, elencoGiocatori
} from "./network.js";
import {
  identitaMasterTutte
} from "./npcs.js";
import {
  richiesteAlMaster
} from "./bank.js";
import {
  chiamataMaster, durataDa, nuoviMaster
} from "./calls.js";
import {
  alloggi, vitti
} from "./housing.js";
import {
  proposteQg
} from "./hq.js";
import {
  CAMPI_NON_CONSERVATI
} from "./phone.js";
import * as vistaBanca from "./console/bank.js";
import * as vistaNcpd from "./console/ncpd.js";
import * as vistaPosta from "./console/mail.js";
import * as vistaTavolo from "./console/table.js";
import * as vistaZiggurat from "./console/ziggurat.js";
import * as vistaArena from "./console/arena.js";
import * as vistaTempo from "./console/time.js";
import * as vistaStati from "./console/effects.js";
import * as vistaCorp from "./console/corp.js";
import * as vistaBraindance from "./console/braindance.js";
import * as vistaGarden from "./console/garden.js";
import * as vistaIncarichi from "./console/gigs.js";
import * as vistaQg from "./console/hq.js";
import * as vistaSessione from "./console/session.js";

/** Le viste, nell'ordine in cui stavano nella classe. */
const VISTE = [
  vistaBanca, vistaNcpd, vistaPosta, vistaTavolo, vistaZiggurat, vistaArena,
  vistaTempo, vistaStati, vistaCorp, vistaBraindance, vistaGarden,
  vistaIncarichi, vistaQg, vistaSessione
];


/* ------------------------------------------------------------------ */
/* La console del master                                                */
/*                                                                      */
/* Si apre quando un GM chiede l'Agent senza avere un token selezionato: */
/* non e' il telefono di nessuno, e' il banco da cui il master gestisce  */
/* il tavolo. Tre cose: la banca, il casellario NCPD e la posta.         */
/*                                                                      */
/* Per scrivere, il master ha due strade — impersonare un attore del     */
/* mondo (e allora e' il suo Agent, con il suo numero, senza niente di   */
/* nuovo sotto) oppure il numero libero, che non ha una scheda dietro e  */
/* il cui archivio e' un'impostazione di mondo.                          */
/* ------------------------------------------------------------------ */

/** «2 h 15 min»: quanto dura la serata finora. */
export function durataSessione(ms) {
  const minuti = Math.max(0, Math.floor(ms / 60000));
  const ore = Math.floor(minuti / 60);
  return ore ? `${ore} h ${String(minuti % 60).padStart(2, "0")} min` : `${minuti} min`;
}

/**
 * Il riepilogo in testo semplice, da incollare negli appunti della
 * campagna. Gli stessi dati della scheda, senza icone: un elenco che si
 * legge anche fuori da Foundry.
 */
export function testoSessione(contesto, persone) {
  const t = (chiave, dati) => (dati ? game.i18n.format(chiave, dati) : game.i18n.localize(chiave));
  const righe = [
    `${t("CPRX.SessioneTitolo")} — ${contesto.inizio} (${contesto.durata})`,
    `${t("CPRX.SessioneInGioco")}: ${contesto.giocoDa} → ${contesto.giocoA} (${contesto.tempoPassato})`,
    ""
  ];
  for (const p of persone) {
    righe.push(`# ${p.nome}`);
    if (!p.attivo) { righe.push(`  ${t("CPRX.SessioneNiente")}`); continue; }
    if (p.deltaEddies !== null) righe.push(`  ${t("CPRX.SessioneSoldi")}: ${p.deltaEddies} eb`);
    if (p.deltaRep) righe.push(`  REP: ${p.deltaRep}`);
    for (const m of p._riassunto.movimenti) righe.push(`  ${m.importo > 0 ? "+" : ""}${m.importo} eb · ${m.causale || m.controparte || "—"}`);
    righe.push(`  ${t("CPRX.SessioneCorrispondenza", {
      sms: p.sms.inviati + p.sms.ricevuti, mail: p.mail.inviate + p.mail.ricevute, chiamate: p.chiamate
    })}`);
  }
  if (contesto.png.length) {
    righe.push("", `# ${t("CPRX.SessionePng")}`);
    for (const p of contesto.png) {
      righe.push(`  ${p.nome}: ${t("CPRX.SessioneCorrispondenza", { sms: p.messaggi, mail: p.mail, chiamate: p.chiamate })}`);
    }
  }
  if (contesto.daFare.length) {
    righe.push("", `# ${t("CPRX.SessioneDaFare")}`);
    for (const v of contesto.daFare) righe.push(`  - ${v.testo}`);
  }
  return righe.join("\n");
}

export class AgentMaster extends HandlebarsApplicationMixin(ApplicationV2) {

  constructor(opzioni = {}) {
    super(opzioni);
    // `scheda` e' la linguetta aperta, `fascicolo` la scheda NCPD in
    // lavorazione: due cose diverse, due chiavi diverse.
    // La linguetta di partenza si sceglie alla prima resa: con il tavolo
    // vuoto si apre «Tavolo», perche' quasi tutto il resto lavora sui
    // personaggi che ci sono dentro.
    this.stato = {
      scheda: null, bersaglio: "", conversazione: null, fascicolo: null,
      gruppoNome: ""
    };
  }

  // I metodi delle viste stanno in master/, uno per file. Si
  // montano qui, prima di DEFAULT_OPTIONS, che nomina le azioni.
  static {
    for (const vista of VISTE) {
      mescola(this, vista.azioni);
      mescola(this.prototype, vista.metodi);
    }
  }

  static DEFAULT_OPTIONS = {
    id: "cprx-agent-master",
    classes: ["cprx", "cprx-agent", "cprx-agent-master"],
    tag: "div",
    window: {
      title: "CPRX.ConsoleMaster",
      icon: "fa-solid fa-tower-broadcast",
      resizable: true,
      minimizable: true
    },
    // Larga quanto serve a due colonne: le voci scritte a sinistra, e a
    // destra righe con tre campi e due tasti.
    position: { width: 720, height: 720 },
    actions: {
      scheda: AgentMaster._onScheda,
      fascicoloNuovo: AgentMaster._onFascicoloNuovo,
      fascicoloApri: AgentMaster._onFascicoloApri,
      fascicoloSalva: AgentMaster._onFascicoloSalva,
      fascicoloElimina: AgentMaster._onFascicoloElimina,
      fascicoloAnnulla: AgentMaster._onFascicoloAnnulla,
      zigSalva: AgentMaster._onZigSalva,
      zigElimina: AgentMaster._onZigElimina,
      // Corp Link
      corpAvvisoSalva: AgentMaster._onCorpAvvisoSalva,
      corpAvvisoElimina: AgentMaster._onCorpAvvisoElimina,
      corpAssegna: AgentMaster._onCorpAssegna,
      corpSospendi: AgentMaster._onCorpSospendi,
      corpApp: AgentMaster._onCorpApp,
      // Braindance: la libreria degli shard
      bdSalva: AgentMaster._onBdSalva,
      bdElimina: AgentMaster._onBdElimina,
      // Garden: la bacheca, con il cestino del moderatore
      gardenMPubblica: AgentMaster._onGardenMPubblica,
      gardenMCommentaApri: AgentMaster._onGardenMCommentaApri,
      gardenMCommenta: AgentMaster._onGardenMCommenta,
      gardenMCancella: AgentMaster._onGardenMCancella,
      gardenMCancellaCommento: AgentMaster._onGardenMCancellaCommento,
      // Tempo, calendario e downtime
      tempoAvanza: AgentMaster._onTempoAvanza,
      tempoMese: AgentMaster._onTempoMese,
      tempoImposta: AgentMaster._onTempoImposta,
      tempoAuto: AgentMaster._onTempoAuto,
      gigSalva: AgentMaster._onGigSalva,
      gigElimina: AgentMaster._onGigElimina,
      gigFiltro: AgentMaster._onGigFiltro,
      calSalva: AgentMaster._onCalSalva,
      calElimina: AgentMaster._onCalElimina,
      calMese: AgentMaster._onCalMese,
      calGiorno: AgentMaster._onCalGiorno,
      dtChiudi: AgentMaster._onDtChiudi,
      riparaDaConsole: AgentMaster._onRiparaDaConsole,
      revocaStato: AgentMaster._onRevocaStato,
      watchScatta: AgentMaster._onWatchScatta,
      husGestito: AgentMaster._onHusGestito,
      riscuotiMese: AgentMaster._onRiscuotiMese,
      condona: AgentMaster._onCondona,
      casaSalvaVoce: AgentMaster._onCasaSalvaVoce,
      casaEliminaVoce: AgentMaster._onCasaEliminaVoce,
      casaAggiungi: AgentMaster._onCasaAggiungi,
      mandaImmagine: AgentMaster._onMandaImmagine,
      togliImmagine: AgentMaster._onTogliImmagine,
      paga: AgentMaster._onPaga,
      qgAttiva: AgentMaster._onQgAttiva,
      qgAccesso: AgentMaster._onQgAccesso,
      qgPunti: AgentMaster._onQgPunti,
      qgApprova: AgentMaster._onQgApprova,
      qgRifiuta: AgentMaster._onQgRifiuta,
      qgCompra: AgentMaster._onQgCompra,
      qgTogli: AgentMaster._onQgTogli,
      qgDepotenzia: AgentMaster._onQgDepotenzia,
      qgLascia: AgentMaster._onQgLascia,
      qgSalvaDati: AgentMaster._onQgSalvaDati,
      qgNelQgMaster: AgentMaster._onQgNelQgMaster,
      repMuovi: AgentMaster._onRepMuovi,
      aggiungiGiocatore: AgentMaster._onAggiungiGiocatore,
      togliGiocatore: AgentMaster._onTogliGiocatore,
      salvaIdentita: AgentMaster._onSalvaIdentita,
      rigeneraIdentita: AgentMaster._onRigeneraIdentita,
      impersona: AgentMaster._onImpersona,
      postaInvia: AgentMaster._onPostaInvia,
      richiestaPaga: AgentMaster._onRichiestaPaga,
      richiestaRifiuta: AgentMaster._onRichiestaRifiuta,
      postaNuovo: AgentMaster._onPostaNuovo,
      postaNuovoInvia: AgentMaster._onPostaNuovoInvia,
      postaElenco: AgentMaster._onPostaElenco,
      identitaApri: AgentMaster._onIdentitaApri,
      identitaNuova: AgentMaster._onIdentitaNuova,
      identitaScegli: AgentMaster._onIdentitaScegli,
      identitaElimina: AgentMaster._onIdentitaElimina,
      postaCancella: AgentMaster._onPostaCancella,
      apriFilo: AgentMaster._onApriFilo,
      // Le chiamate del numero libero
      masterRispondi: AgentMaster._onMasterRispondi,
      masterRiaggancia: AgentMaster._onMasterRiaggancia,
      masterChiama: AgentMaster._onMasterChiama,
      // La posta di ZPost dal numero libero
      postaModo: AgentMaster._onPostaModo,
      mailApri: AgentMaster._onMailApri,
      mailChiudi: AgentMaster._onMailChiudi,
      mailNuova: AgentMaster._onMailNuova,
      mailRispondi: AgentMaster._onMailRispondi,
      mailInvia: AgentMaster._onMailInvia,
      mailCancella: AgentMaster._onMailCancella,
      // Il riepilogo della sessione
      sessioneNuova: AgentMaster._onSessioneNuova,
      sessioneCopia: AgentMaster._onSessioneCopia
    }
  };

  // Un doppio clic non fa partire due volte la stessa azione: vedi
  // `proteggiAzioni()`.
  static {
    proteggiAzioni(this.DEFAULT_OPTIONS.actions, { libere: ["mandaImmagine"] });
  }

  static PARTS = { schermo: { template: `modules/${MODULO}/templates/console.hbs` } };

  static istanza = null;

  static apri() {
    if (!game.user.isGM) {
      ui.notifications.warn(game.i18n.localize("CPRX.SoloMaster"));
      return null;
    }
    AgentMaster.istanza ??= new AgentMaster();
    davanti(AgentMaster.istanza.render(true), AgentMaster.istanza);
    return AgentMaster.istanza;
  }

  // Il titolo dice cos'e' e basta: non e' un Agent, e «Agent — Console GM»
  // accanto ad «Agent — Zero» faceva pensare al telefono di qualcuno.
  get title() {
    return game.i18n.localize("CPRX.ConsoleMaster");
  }

  _onRender(context, options) {
    super._onRender?.(context, options);
    applicaTemaA(this.element);

    // Lo scorrimento si conserva: chiudere un fascicolo o pagare qualcuno
    // non deve riportare la lista in cima.
    const schermo = this.element.querySelector(".agent-schermo");
    if (schermo) {
      schermo.scrollTop = this._scorrimento ?? 0;
      schermo.addEventListener("scroll", () => { this._scorrimento = schermo.scrollTop; });
    }

    // Le righe della banca aperte restano aperte dopo un pagamento: il
    // ridisegno rifa' il DOM, e una riga che si richiude da sola a ogni
    // tasto costringe a riaprirla ogni volta.
    this.stato.contiAperti ??= new Set();
    for (const piega of this.element.querySelectorAll("details[data-riga-id]")) {
      piega.addEventListener("toggle", () => {
        if (piega.open) this.stato.contiAperti.add(piega.dataset.rigaId);
        else this.stato.contiAperti.delete(piega.dataset.rigaId);
      });
    }

    // Alloggio e vitto si scrivono appena cambiano: sono due tendine, e un
    // tasto «salva» accanto a ognuna sarebbe un passo che si dimentica.
    for (const tendina of this.element.querySelectorAll("select[data-casa]")) {
      tendina.addEventListener("change", () => AgentMaster._casaCambia.call(this, tendina));
    }
    // Lo stato di un incarico, dalla riga: stessa idea di casa e vitto.
    for (const tendina of this.element.querySelectorAll("select[data-gig-stato]")) {
      tendina.addEventListener("change", () => AgentMaster._gigStato.call(this, tendina));
    }

    // Una conversazione appena aperta parte dal fondo: l'ultima riga e'
    // quella a cui si risponde.
    const filoAperto = this.element.querySelector("[data-filo-aperto]")?.dataset.filoAperto ?? null;
    if (schermo && filoAperto && filoAperto !== this._filoScorso) {
      schermo.scrollTop = schermo.scrollHeight;
      this._scorrimento = schermo.scrollTop;
    }
    this._filoScorso = filoAperto;

    this._chiaveVista = JSON.stringify([this.stato.scheda, this.stato.conversazione,
      this.stato.postaVista, this.stato.postaModo, this.stato.mailAperta, this.stato.fascicolo]);
    this._rimettiCampi();
    this._avviaSquillo(context.chiamata);
  }

  /**
   * Un ridisegno che non nasce da un gesto del master — un messaggio in
   * arrivo, il postino che archivia, il tempo che passa — non deve buttare
   * via quello che sta scrivendo. E' la trappola 41 dell'Agent, e la console
   * ci cadeva uguale: adesso che ci arrivano chiamate e risposte, ci cadeva
   * di continuo.
   */
  aggiorna() {
    return ridisegnoRaccolto(this);
  }

  async _preRender(context, options) {
    await super._preRender?.(context, options);
    await caricaParziali();
    this._campiSalvati = null;
    if (!this._conservaCampi) return;
    this._conservaCampi = false;
    if (!this.element) return;

    const valori = {};
    const spunte = {};
    for (const campo of this.element.querySelectorAll("input[name], textarea[name], select[name]")) {
      if (campo.type === "checkbox") { spunte[campo.name] = campo.checked; continue; }
      if (CAMPI_NON_CONSERVATI.has(campo.type)) continue;
      if (!(campo.name in valori)) valori[campo.name] = campo.value;
    }
    const attivo = document.activeElement;
    const fuoco = attivo?.name && this.element.contains(attivo)
      ? { nome: attivo.name, inizio: attivo.selectionStart, fine: attivo.selectionEnd }
      : null;
    this._campiSalvati = { chiave: this._chiaveVista, valori, spunte, fuoco };
  }

  _rimettiCampi() {
    const salvati = this._campiSalvati;
    this._campiSalvati = null;
    if (!salvati || salvati.chiave !== this._chiaveVista) return;
    const trova = (nome) => this.element.querySelector(`[name="${CSS.escape(nome)}"]`);
    for (const [nome, valore] of Object.entries(salvati.valori)) {
      const campo = trova(nome);
      if (campo && !CAMPI_NON_CONSERVATI.has(campo.type)) campo.value = valore;
    }
    for (const [nome, acceso] of Object.entries(salvati.spunte)) {
      const campo = trova(nome);
      if (campo?.type === "checkbox") campo.checked = acceso;
    }
    if (salvati.fuoco) {
      const campo = trova(salvati.fuoco.nome);
      if (campo) {
        campo.focus({ preventScroll: true });
        try { campo.setSelectionRange(salvati.fuoco.inizio, salvati.fuoco.fine); } catch { /* non e' testo */ }
      }
    }
  }

  /**
   * La chiamata del numero libero vive nel tempo: uno squillo scade dopo
   * 45 secondi, una telefonata conta i suoi minuti. Un intervallo solo, che
   * scrive il cronometro sul DOM e ridisegna soltanto quando la chiamata
   * cambia faccia — arriva, risponde qualcuno, finisce.
   */
  _avviaSquillo(chiamata) {
    this._facciaChiamata = AgentMaster._facciaChiamata(chiamata);
    if (!chiamata) {
      window.clearInterval(this._intervalloSquillo);
      this._intervalloSquillo = null;
      return;
    }
    if (this._intervalloSquillo) return;
    this._intervalloSquillo = window.setInterval(() => {
      if (!this.rendered) return;
      const adesso = chiamataMaster();
      if (AgentMaster._facciaChiamata(adesso) !== this._facciaChiamata) {
        this.aggiorna();
        return;
      }
      for (const nodo of this.element.querySelectorAll("[data-durata-master]")) {
        nodo.textContent = durataDa(adesso?.rispostaQuando);
      }
    }, 1000);
  }

  static _facciaChiamata(c) {
    return c ? `${c.idChiamata}|${c.stato}|${c.connesso}|${c.inArrivo}|${c.partecipanti.length}` : "";
  }

  _onClose(options) {
    window.clearInterval(this._intervalloSquillo);
    this._intervalloSquillo = null;
    super._onClose?.(options);
  }

  /** La striscia della chiamata: sopra a tutte le schede, perche' squilla adesso. */
  _contestoChiamata() {
    const c = chiamataMaster();
    if (!c) return null;
    return {
      inArrivo: c.inArrivo,
      inLinea: c.connesso,
      chiamo: c.uscente && !c.connesso,
      nome: c.nome,
      // Con piu' PNG la striscia dice chi stanno chiamando: il master deve
      // sapere con che voce rispondere prima di premere.
      png: identitaMasterTutte().length > 1 ? c.identitaNome : "",
      durata: durataDa(c.rispostaQuando)
    };
  }

  /**
   * Il master trasloca un personaggio o gli cambia il vitto. Scrive diretto:
   * possiede ogni scheda. Vale anche per un Corporativo — e' il master a
   * decidere dove l'azienda lo mette — e il canone resta zero finche' resta
   * Corporativo.
   */
  static async _casaCambia(tendina) {
    const attore = game.actors.get(tendina.dataset.id);
    const campo = tendina.dataset.casa;
    const tabella = campo === "alloggio" ? alloggi() : vitti();
    if (!attore || !["alloggio", "vitto"].includes(campo) || !tabella[tendina.value]) return;

    const attuale = attore.getFlag(MODULO, "casa") ?? {};
    await attore.setFlag(MODULO, "casa", { ...attuale, [campo]: tendina.value });
    this.render();
  }

  /**
   * Le linguette che lavorano sui personaggi del tavolo: con il tavolo
   * vuoto, in cima a queste compare l'avviso con il tasto per riempirlo.
   */
  static SERVE_TAVOLO = new Set(["banca", "posta", "arena", "stati", "corp", "sessione"]);

  async _prepareContext() {
    const tavoloVuoto = elencoGiocatori().length === 0;
    this.stato.scheda ??= tavoloVuoto ? "tavolo" : "banca";
    const scheda = this.stato.scheda;

    // L'ordine e' quello dell'uso: prima chi c'e' al tavolo e le cose che
    // si fanno a ogni sessione (scrivere, pagare, far passare il tempo),
    // poi quello che si controlla, poi gli archivi che si compilano una
    // volta e si toccano di rado.
    const voce = (chiave, etichetta, icona, conta = 0) => ({
      chiave, etichetta, icona, conta, attiva: scheda === chiave
    });
    const gruppi = [
      { titolo: game.i18n.localize("CPRX.ConsoleGruppoSessione"), schede: [
        voce("tavolo", game.i18n.localize("CPRX.Tavolo"), "fa-solid fa-users"),
        voce("posta", game.i18n.localize("CPRX.AppMessaggi"), APP.messaggi.icona,
          identitaMasterTutte().reduce((somma, i) => somma + nuoviMaster(i.id).totale, 0)),
        voce("incarichi", game.i18n.localize("CPRX.AppLavori"), APP.lavori.icona),
        voce("banca", game.i18n.localize("CPRX.AppBanca"), APP.banca.icona, richiesteAlMaster().length),
        voce("qg", game.i18n.localize("CPRX.AppQg"), APP.qg.icona, proposteQg().length),
        voce("tempo", game.i18n.localize("CPRX.TempoTitolo"), APP.calendario.icona),
        voce("stati", game.i18n.localize("CPRX.StatiTitolo"), "fa-solid fa-wand-magic-sparkles"),
        voce("arena", game.i18n.localize("CPRX.ArenaTitolo"), APP_ACQUISTABILI.gladiator.icona),
        voce("sessione", game.i18n.localize("CPRX.SessioneTitolo"), "fa-solid fa-clipboard-list")
      ] },
      { titolo: game.i18n.localize("CPRX.ConsoleGruppoArchivi"), schede: [
        voce("ncpd", "NCPD", APP_ACQUISTABILI.ncpd.icona),
        voce("ziggurat", game.i18n.localize("CPRX.ConsoleZiggurat"), APP_ACQUISTABILI.ziggurat.icona),
        voce("corp", APP_ACQUISTABILI.corp.nome, APP_ACQUISTABILI.corp.icona),
        voce("braindance", game.i18n.localize("CPRX.BdShard"), APP_ACQUISTABILI.braindance.icona),
        voce("garden", APP_ACQUISTABILI.garden.nome, APP_ACQUISTABILI.garden.icona)
      ] }
    ];
    const aperta = gruppi.flatMap(g => g.schede).find(v => v.attiva);

    const base = {
      gruppi,
      chiamata: this._contestoChiamata(),
      titoloScheda: aperta?.etichetta ?? "",
      // Una riga sotto le linguette che dice a cosa serve quella aperta:
      // dieci linguette con un'icona e una parola non bastano a capirlo.
      guidaScheda: game.i18n.localize(`CPRX.Guida.${scheda}`),
      avvisoTavolo: tavoloVuoto && AgentMaster.SERVE_TAVOLO.has(scheda)
    };

    // Un colore solo per tutte le linguette: la banca verde, l'NCPD blu e
    // l'arena arancione facevano dieci schermate di dieci colori.
    base.appCorrente = "console";

    switch (scheda) {
      case "ncpd": return { ...base, ...this._contestoNcpd() };
      case "posta": return { ...base, ...this._contestoPosta() };
      case "tavolo": return { ...base, ...this._contestoTavolo() };
      case "ziggurat": return { ...base, ...this._contestoZiggurat() };
      case "arena": return { ...base, ...this._contestoArena() };
      case "tempo": return { ...base, ...this._contestoTempo() };
      case "stati": return { ...base, ...this._contestoStati() };
      case "corp": return { ...base, ...this._contestoCorp() };
      case "braindance": return { ...base, ...this._contestoBraindance() };
      case "garden": return { ...base, ...this._contestoGarden() };
      case "incarichi": return { ...base, ...this._contestoIncarichi() };
      case "qg": return { ...base, ...this._contestoQg() };
      case "sessione": return { ...base, ...this._contestoSessione() };
      default: return { ...base, ...this._contestoBanca() };
    }
  }

  static _onScheda(event, target) {
    this.stato.scheda = target.dataset.scheda;
    this.stato.conversazione = null;
    this.stato.fascicolo = null;
    this.render();
  }

  static async _chiediConferma(titolo, contenuto) {
    try {
      return await foundry.applications.api.DialogV2.confirm({
        window: { title: titolo },
        content: `<p>${contenuto}</p>`,
        rejectClose: false,
        modal: true
      });
    } catch (errore) {
      return window.confirm(`${titolo}\n\n${contenuto}`);
    }
  }
}

