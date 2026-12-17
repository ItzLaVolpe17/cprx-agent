/**
 * La console del master: la classe `AgentMaster`.
 *
 * Uno dei pezzi di `agent.js`: vedi «Struttura» in CLAUDE.md.
 */

import {
  APP, APP_ACQUISTABILI, ApplicationV2, HandlebarsApplicationMixin, MODULO,
  TIPO, accredita, davanti, trovaEddies, adesso, proteggiAzioni
} from "./comune.js";
import {
  aggiungiIdentitaMaster, applicaTemaA, attivaIdentitaMaster,
  attorePerNumero, chiamataMaster, chiaveGruppo, chiudiRichiestaMaster,
  durataDa, eChiaveGruppo, eRichiesta, elencoGiocatori,
  eliminaIdentitaMaster, etichettaQuando, filo, idGruppoDa, identitaMaster,
  identitaMasterTutte, iniziali, invia, membriDi, momento, momentoTesto,
  movimenti, nomeGruppoPredefinito, normalizzaNumero, numeriMaster, numeroDi,
  numeroMasterLibero, numeroMasterProposto, nuoviMaster, oggettoRisposta,
  richiesteAlMaster, schedario, scriviElencoGiocatori, scriviIdentitaMaster,
  scriviSchedario, segnaMovimento, spedisciAlGruppo, spedisciChiamata,
  trafficoMaster
} from "./rete.js";
import {
  ATTIVITA, COLORI_CORP, CORPORAZIONI, CORP_TIPI, GIORNI_INIZIALI, GIORNO,
  INCARICO_STATI, LIVELLO_CORP_MASSIMO, ORA, QG_COSTO, QG_MIGLIORIE,
  SALTO_MANUALE, SETTIMANA, agentDistrutto, alloggi, calendarioVoci,
  casaExtra, chiaveGiorno, corpArchivio, daChiaveGiorno, destinatariIncarico,
  downtimeDi, etichettaCasa, etichettaSettimana, etichettaStatoIncarico,
  formattaData, grigliaMese, identita, incarichiVoci, istante, livelloRep,
  muoviReputazione, nuovaSessione, opQg, potenziamentiMassimi, proposteQg,
  riassuntoSessione, riscuotiMese, scriviCalendario, scriviCasaExtra,
  scriviCorpArchivio, scriviDowntime, scriviIncarichi, scriviQg,
  secondiAlMeseProssimo, segnaAvviso, sessioneCorrente, settimanaDellAnno,
  statoCasa, statoCorp, statoQg, tempoDaData, testoRegistroQg,
  trovaReputazione, vitti
} from "./personaggio.js";
import {
  BD_GENERI, BRAINWASHER_GIORNI, IAAA_BONUS_GRANDE, MEDSCAN_LIVELLI,
  WATCHBOX_VD_FURTIVITA, ZIGGURAT_CATEGORIE, appInstallate, appPossedute,
  arenaBilancio, bdArchivio, eseguiGarden, gardenPatch, genereBd,
  gladiatoreDi, guaiHustool, leggiVoci, oraMondo, scattaWatchbox,
  scriviBdArchivio, scriviVoci, scriviZigguratDb, spegniEffetto,
  statoBigIaaa, statoBrainwasher, statoFortify, statoMedscan, statoWatchbox,
  statoZiggurat, vdBd, zigguratDb
} from "./meccaniche.js";
import {
  Agent, CAMPI_NON_CONSERVATI
} from "./finestra.js";
import {
  ridisegnaTutte
} from "./agent.js";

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
function durataSessione(ms) {
  const minuti = Math.max(0, Math.floor(ms / 60000));
  const ore = Math.floor(minuti / 60);
  return ore ? `${ore} h ${String(minuti % 60).padStart(2, "0")} min` : `${minuti} min`;
}

/**
 * Il riepilogo in testo semplice, da incollare negli appunti della
 * campagna. Gli stessi dati della scheda, senza icone: un elenco che si
 * legge anche fuori da Foundry.
 */
function testoSessione(contesto, persone) {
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
      scheda: AgentMaster.#onScheda,
      fascicoloNuovo: AgentMaster.#onFascicoloNuovo,
      fascicoloApri: AgentMaster.#onFascicoloApri,
      fascicoloSalva: AgentMaster.#onFascicoloSalva,
      fascicoloElimina: AgentMaster.#onFascicoloElimina,
      fascicoloAnnulla: AgentMaster.#onFascicoloAnnulla,
      zigSalva: AgentMaster.#onZigSalva,
      zigElimina: AgentMaster.#onZigElimina,
      // Corp Link
      corpAvvisoSalva: AgentMaster.#onCorpAvvisoSalva,
      corpAvvisoElimina: AgentMaster.#onCorpAvvisoElimina,
      corpAssegna: AgentMaster.#onCorpAssegna,
      corpSospendi: AgentMaster.#onCorpSospendi,
      corpApp: AgentMaster.#onCorpApp,
      // Braindance: la libreria degli shard
      bdSalva: AgentMaster.#onBdSalva,
      bdElimina: AgentMaster.#onBdElimina,
      // Garden: la bacheca, con il cestino del moderatore
      gardenMPubblica: AgentMaster.#onGardenMPubblica,
      gardenMCommentaApri: AgentMaster.#onGardenMCommentaApri,
      gardenMCommenta: AgentMaster.#onGardenMCommenta,
      gardenMCancella: AgentMaster.#onGardenMCancella,
      gardenMCancellaCommento: AgentMaster.#onGardenMCancellaCommento,
      // Tempo, calendario e downtime
      tempoAvanza: AgentMaster.#onTempoAvanza,
      tempoMese: AgentMaster.#onTempoMese,
      tempoImposta: AgentMaster.#onTempoImposta,
      tempoAuto: AgentMaster.#onTempoAuto,
      gigSalva: AgentMaster.#onGigSalva,
      gigElimina: AgentMaster.#onGigElimina,
      gigFiltro: AgentMaster.#onGigFiltro,
      calSalva: AgentMaster.#onCalSalva,
      calElimina: AgentMaster.#onCalElimina,
      calMese: AgentMaster.#onCalMese,
      calGiorno: AgentMaster.#onCalGiorno,
      dtChiudi: AgentMaster.#onDtChiudi,
      riparaDaConsole: AgentMaster.#onRiparaDaConsole,
      revocaStato: AgentMaster.#onRevocaStato,
      watchScatta: AgentMaster.#onWatchScatta,
      husGestito: AgentMaster.#onHusGestito,
      riscuotiMese: AgentMaster.#onRiscuotiMese,
      condona: AgentMaster.#onCondona,
      casaSalvaVoce: AgentMaster.#onCasaSalvaVoce,
      casaEliminaVoce: AgentMaster.#onCasaEliminaVoce,
      casaAggiungi: AgentMaster.#onCasaAggiungi,
      mandaImmagine: AgentMaster.#onMandaImmagine,
      togliImmagine: AgentMaster.#onTogliImmagine,
      paga: AgentMaster.#onPaga,
      qgAttiva: AgentMaster.#onQgAttiva,
      qgAccesso: AgentMaster.#onQgAccesso,
      qgPunti: AgentMaster.#onQgPunti,
      qgApprova: AgentMaster.#onQgApprova,
      qgRifiuta: AgentMaster.#onQgRifiuta,
      qgCompra: AgentMaster.#onQgCompra,
      qgTogli: AgentMaster.#onQgTogli,
      qgDepotenzia: AgentMaster.#onQgDepotenzia,
      qgLascia: AgentMaster.#onQgLascia,
      qgSalvaDati: AgentMaster.#onQgSalvaDati,
      qgNelQgMaster: AgentMaster.#onQgNelQgMaster,
      repMuovi: AgentMaster.#onRepMuovi,
      aggiungiGiocatore: AgentMaster.#onAggiungiGiocatore,
      togliGiocatore: AgentMaster.#onTogliGiocatore,
      salvaIdentita: AgentMaster.#onSalvaIdentita,
      rigeneraIdentita: AgentMaster.#onRigeneraIdentita,
      impersona: AgentMaster.#onImpersona,
      postaInvia: AgentMaster.#onPostaInvia,
      richiestaPaga: AgentMaster.#onRichiestaPaga,
      richiestaRifiuta: AgentMaster.#onRichiestaRifiuta,
      postaNuovo: AgentMaster.#onPostaNuovo,
      postaNuovoInvia: AgentMaster.#onPostaNuovoInvia,
      postaElenco: AgentMaster.#onPostaElenco,
      identitaApri: AgentMaster.#onIdentitaApri,
      identitaNuova: AgentMaster.#onIdentitaNuova,
      identitaScegli: AgentMaster.#onIdentitaScegli,
      identitaElimina: AgentMaster.#onIdentitaElimina,
      postaCancella: AgentMaster.#onPostaCancella,
      apriFilo: AgentMaster.#onApriFilo,
      // Le chiamate del numero libero
      masterRispondi: AgentMaster.#onMasterRispondi,
      masterRiaggancia: AgentMaster.#onMasterRiaggancia,
      masterChiama: AgentMaster.#onMasterChiama,
      // La posta di ZPost dal numero libero
      postaModo: AgentMaster.#onPostaModo,
      mailApri: AgentMaster.#onMailApri,
      mailChiudi: AgentMaster.#onMailChiudi,
      mailNuova: AgentMaster.#onMailNuova,
      mailRispondi: AgentMaster.#onMailRispondi,
      mailInvia: AgentMaster.#onMailInvia,
      mailCancella: AgentMaster.#onMailCancella,
      // Il riepilogo della sessione
      sessioneNuova: AgentMaster.#onSessioneNuova,
      sessioneCopia: AgentMaster.#onSessioneCopia
    }
  };

  // Un doppio clic non fa partire due volte la stessa azione: vedi
  // `proteggiAzioni()`.
  static {
    proteggiAzioni(this.DEFAULT_OPTIONS.actions, { libere: ["mandaImmagine"] });
  }

  static PARTS = { schermo: { template: `modules/${MODULO}/templates/master.hbs` } };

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
      tendina.addEventListener("change", () => AgentMaster.#casaCambia.call(this, tendina));
    }
    // Lo stato di un incarico, dalla riga: stessa idea di casa e vitto.
    for (const tendina of this.element.querySelectorAll("select[data-gig-stato]")) {
      tendina.addEventListener("change", () => AgentMaster.#gigStato.call(this, tendina));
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
    this.#rimettiCampi();
    this.#avviaSquillo(context.chiamata);
  }

  /**
   * Un ridisegno che non nasce da un gesto del master — un messaggio in
   * arrivo, il postino che archivia, il tempo che passa — non deve buttare
   * via quello che sta scrivendo. E' la trappola 41 dell'Agent, e la console
   * ci cadeva uguale: adesso che ci arrivano chiamate e risposte, ci cadeva
   * di continuo.
   */
  aggiorna() {
    if (!this.rendered) return;
    this._conservaCampi = true;
    return this.render();
  }

  async _preRender(context, options) {
    await super._preRender?.(context, options);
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

  #rimettiCampi() {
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
  #avviaSquillo(chiamata) {
    this._facciaChiamata = AgentMaster.#facciaChiamata(chiamata);
    if (!chiamata) {
      window.clearInterval(this._intervalloSquillo);
      this._intervalloSquillo = null;
      return;
    }
    if (this._intervalloSquillo) return;
    this._intervalloSquillo = window.setInterval(() => {
      if (!this.rendered) return;
      const adesso = chiamataMaster();
      if (AgentMaster.#facciaChiamata(adesso) !== this._facciaChiamata) {
        this.aggiorna();
        return;
      }
      for (const nodo of this.element.querySelectorAll("[data-durata-master]")) {
        nodo.textContent = durataDa(adesso?.rispostaQuando);
      }
    }, 1000);
  }

  static #facciaChiamata(c) {
    return c ? `${c.idChiamata}|${c.stato}|${c.connesso}|${c.inArrivo}|${c.partecipanti.length}` : "";
  }

  _onClose(options) {
    window.clearInterval(this._intervalloSquillo);
    this._intervalloSquillo = null;
    super._onClose?.(options);
  }

  /** La striscia della chiamata: sopra a tutte le schede, perche' squilla adesso. */
  #contestoChiamata() {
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
  static async #casaCambia(tendina) {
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
      chiamata: this.#contestoChiamata(),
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
      case "ncpd": return { ...base, ...this.#contestoNcpd() };
      case "posta": return { ...base, ...this.#contestoPosta() };
      case "tavolo": return { ...base, ...this.#contestoTavolo() };
      case "ziggurat": return { ...base, ...this.#contestoZiggurat() };
      case "arena": return { ...base, ...this.#contestoArena() };
      case "tempo": return { ...base, ...this.#contestoTempo() };
      case "stati": return { ...base, ...this.#contestoStati() };
      case "corp": return { ...base, ...this.#contestoCorp() };
      case "braindance": return { ...base, ...this.#contestoBraindance() };
      case "garden": return { ...base, ...this.#contestoGarden() };
      case "incarichi": return { ...base, ...this.#contestoIncarichi() };
      case "qg": return { ...base, ...this.#contestoQg() };
      case "sessione": return { ...base, ...this.#contestoSessione() };
      default: return { ...base, ...this.#contestoBanca() };
    }
  }

  /**
   * Gli incarichi del tavolo. Elenco (aperti o chiusi), e il modulo a tre
   * passi: per chi, cosa, paga e stato. Lo stato si cambia anche dalla riga,
   * con una tendina che scrive appena cambia — e' la cosa che il master
   * tocca a ogni sessione, e aprire il modulo per quello era un giro.
   */
  #contestoIncarichi() {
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
  }

  /**
   * Il banco del tempo: che giorno e' nel mondo, i tasti per farlo passare,
   * il calendario da riempire e la coda del downtime da smaltire.
   *
   * L'orologio si muove **solo in avanti**, e i tasti lo dicono. Riportare
   * indietro `worldTime` e' un'operazione legittima di Foundry ma qui non
   * c'e': le conseguenze del tempo che passa — il canone — sono gia' state
   * pagate, e riavanzando si ripagherebbero.
   */
  #contestoTempo() {
    const ora = istante();
    const voci = calendarioVoci()
      .slice()
      .sort((a, b) => String(a.giorno).localeCompare(String(b.giorno)));

    // La griglia del mese, la stessa dell'App Calendario: `grigliaMese()` e'
    // una funzione pura e non sa niente di chi la mostra.
    const chiaveOggi = chiaveGiorno(ora);
    const scarto = Number(this.stato.mese) || 0;
    const scelto = this.stato.giorno ?? chiaveOggi;
    const conEventi = new Set(voci.map(v => v.giorno));
    const { primo, celle } = grigliaMese(scarto, ora);
    for (const c of celle) {
      if (c.fuori) continue;
      c.oggi = c.chiave === chiaveOggi;
      c.scelto = c.chiave === scelto;
      c.punto = conEventi.has(c.chiave);
    }
    const eventiGiorno = voci
      .filter(v => v.giorno === scelto)
      .map(v => ({ id: v.id, titolo: v.titolo || "—", testo: v.testo ?? "", privato: !!v.privato }));

    const aperta = this.stato.fascicolo
      ? (this.stato.fascicolo === "nuovo" ? {} : voci.find(v => v.id === this.stato.fascicolo) ?? {})
      : null;

    // La coda: ogni dichiarazione ancora aperta, di chiunque. Non solo la
    // rubrica — chi ha dichiarato ha diritto a una risposta anche se dal
    // tavolo l'hanno tolto.
    const coda = [];
    for (const attore of game.actors) {
      for (const v of downtimeDi(attore)) {
        if (v.stato === "chiuso") continue;
        coda.push({
          attore: attore.id,
          id: v.id,
          nome: identita(attore).handle,
          // La chiave ordina, il numero dell'anno si mostra: due settimane
          // di anni diversi hanno lo stesso numero mostrato.
          chiave: v.settimana,
          settimana: etichettaSettimana(v.settimana),
          etichetta: game.i18n.localize(ATTIVITA[v.attivita]?.etichetta ?? "CPRX.DtAffari"),
          icona: ATTIVITA[v.attivita]?.icona ?? ATTIVITA.affari.icona,
          nota: v.nota ?? ""
        });
      }
    }
    coda.sort((a, b) => a.chiave - b.chiave || a.nome.localeCompare(b.nome));

    return {
      vistaMasterTempo: true,
      dataLunga: formattaData(ora),
      oraDelMondo: ora.toLocaleTimeString(game.i18n.lang,
        { hour: "2-digit", minute: "2-digit", timeZone: "UTC" }),
      settimanaNumero: settimanaDellAnno(),
      mesiAuto: game.settings.get(MODULO, "mesiAuto") !== false,
      // Senza nessuno in rubrica il canone non tocca nessuno e gli avvisi
      // non arrivano da nessuna parte: meglio dirlo che lasciarlo scoprire.
      rubricaVuota: elencoGiocatori().length === 0,

      // I campi partono da dove si e' adesso: chi vuole spostare solo
      // l'anno cambia quattro cifre invece di riscrivere tutto.
      giornoOra: chiaveGiorno(ora),
      orarioOra: `${String(ora.getUTCHours()).padStart(2, "0")}:${
        String(ora.getUTCMinutes()).padStart(2, "0")}`,

      salti: [
        { chiave: "ora", secondi: ORA, etichetta: game.i18n.localize("CPRX.TempoUnOra") },
        { chiave: "giorno", secondi: GIORNO, etichetta: game.i18n.localize("CPRX.TempoUnGiorno") },
        { chiave: "settimana", secondi: SETTIMANA, etichetta: game.i18n.localize("CPRX.TempoUnaSettimana") }
      ],

      intestazioneMese: formattaData(primo, { month: "long", year: "numeric" }).toUpperCase(),
      iniziali: GIORNI_INIZIALI.map(k => game.i18n.localize(k)),
      celle,
      seguente: scarto + 1,
      precedente: scarto - 1,
      tornaOggi: scarto !== 0,
      giornoLungo: formattaData(daChiaveGiorno(scelto) ?? ora,
        { weekday: "long", day: "numeric", month: "long" }),
      eventiGiorno,
      haEventiGiorno: eventiGiorno.length > 0,

      // Un evento nuovo nasce sul giorno toccato nella griglia.
      scheda: aperta ? {
        nuova: this.stato.fascicolo === "nuovo",
        id: aperta.id ?? "",
        titolo: aperta.titolo ?? "",
        giorno: aperta.giorno ?? scelto,
        testo: aperta.testo ?? "",
        // Nuovo: privato. Uno scritto prima che la scelta esistesse: pubblico,
        // perche' i giocatori lo vedevano gia'.
        privato: this.stato.fascicolo === "nuovo" ? true : !!aperta.privato
      } : null,

      coda,
      codaVuota: coda.length === 0
    };
  }

  /** Il Database Urbano: lo sportello unico che consultano i giocatori. */
  #contestoZiggurat() {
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
  }

  /**
   * L'archivio aziendale e i badge del tavolo. **Corp Link si governa tutta
   * da qui**: nell'App non c'e' un solo tasto di scrittura.
   *
   * Terzo archivio condiviso dopo il casellario NCPD e il Database Urbano, e
   * per la stessa ragione: un avviso di Arasaka non e' di nessun
   * personaggio. Ci scrive solo il master — un giocatore che chiamasse
   * `scriviCorpArchivio()` fallirebbe in silenzio.
   *
   * Tre generi in un archivio solo: avvisi in bacheca, aree con la loro
   * soglia di livello, incarichi con la loro paga. Tenerli in tre
   * impostazioni voleva dire tre volte lo stesso codice.
   *
   * Sotto, chi ha un badge — e li' si assegna: Corporazione, livello,
   * sospensione. Un giocatore non si assume in Arasaka da solo.
   */
  #contestoCorp() {
    const voci = corpArchivio();
    const aperta = this.stato.fascicolo
      ? (this.stato.fascicolo === "nuovo" ? {} : voci.find(v => v.id === this.stato.fascicolo) ?? {})
      : null;

    const nomeCorp = (chiave) =>
      chiave === "*" ? game.i18n.localize("CPRX.CorpTutte")
        : (CORPORAZIONI[chiave]?.nome ?? chiave);

    // L'elenco delle Corporazioni serve due volte — nel modulo dell'archivio
    // e su ogni riga di badge — e in tutte e due i casi con la voce vuota in
    // cima: li' vuol dire «nessuna», qui «a tutte».
    const elencoCorp = (scelta, primo) => [
      primo,
      ...Object.entries(CORPORAZIONI).map(([chiave, def]) => ({
        chiave, nome: def.nome, scelta: chiave === scelta
      }))
    ];

    const badge = [];
    for (const attore of elencoGiocatori()) {
      const corp = statoCorp(attore);
      badge.push({
        attore: attore.id,
        nome: identita(attore).handle,
        corp: corp.scelta ? corp.nome : "",
        haCorp: corp.scelta,
        numero: corp.badge,
        attivo: corp.attivo,
        // Chi ha l'App installata: senza, il badge non lo vede nessuno.
        haApp: appInstallate(attore).includes("corp"),
        corporazioni: elencoCorp(corp.chiave, {
          chiave: "",
          nome: game.i18n.localize("CPRX.CorpNessuna"),
          scelta: !corp.scelta || corp.homebrew
        }),
        nomeLibero: corp.homebrew ? corp.nome : "",
        livelli: Array.from({ length: LIVELLO_CORP_MASSIMO }, (_, i) => ({
          valore: i + 1,
          scelto: corp.scelta && i + 1 === corp.livello
        }))
      });
    }

    return {
      vistaMasterCorp: true,
      vuoto: voci.length === 0,
      voci: voci.map(v => ({
        id: v.id,
        titolo: v.titolo || "—",
        riga: [game.i18n.localize(CORP_TIPI[v.tipo ?? "avviso"]?.etichetta ?? "CPRX.CorpBacheca"),
               nomeCorp(v.corp), v.tag, etichettaQuando(v)].filter(Boolean).join(" · ")
      })),
      badge,
      haBadge: badge.length > 0,
      scheda: aperta ? {
        nuova: this.stato.fascicolo === "nuovo",
        id: aperta.id ?? "",
        titolo: aperta.titolo ?? "",
        testo: aperta.testo ?? "",
        tag: aperta.tag ?? "",
        livello: Number(aperta.livello) || 1,
        importo: Number(aperta.importo) || 0,
        tipi: Object.entries(CORP_TIPI).map(([chiave, def]) => ({
          chiave,
          etichetta: game.i18n.localize(def.etichetta),
          scelto: chiave === (aperta.tipo ?? "avviso")
        })),
        // «Tutte» in cima: un avviso che riguarda chiunque abbia un badge e'
        // il caso piu' frequente, non un'eccezione.
        corporazioni: elencoCorp(aperta.corp, {
          chiave: "*",
          nome: game.i18n.localize("CPRX.CorpTutte"),
          scelta: (aperta.corp ?? "*") === "*"
        })
      } : null
    };
  }

  /**
   * Garden visto dal banco: la bacheca intera, con il cestino su ogni post
   * e su ogni commento. Il master ci scrive diretto — l'impostazione e' di
   * mondo — e firma col nome che sceglie: su una bacheca pubblica parla un
   * PNG, non «il master».
   */
  #contestoGarden() {
    const quando = (voce) => momentoTesto(momento(voce));
    const aperto = this.stato.gardenCommenta ?? null;
    const voci = [...gardenPatch()].reverse().map(v => {
      const commenti = (Array.isArray(v.commenti) ? v.commenti : []).map(c => ({
        id: c.id, autore: c.autore || "—", testo: c.testo ?? "",
        quando: quando(c), master: !!c.master
      }));
      return {
        id: v.id,
        autore: v.autore || "—",
        testo: v.testo ?? "",
        quando: quando(v),
        master: !!v.master,
        cuori: Array.isArray(v.cuori) ? v.cuori.length : 0,
        commenti,
        haCommenti: commenti.length > 0,
        commentaAperto: aperto === v.id
      };
    });
    return {
      vistaMasterGarden: true,
      gardenVuoto: voci.length === 0,
      gardenVoci: voci,
      gardenFirma: this.#firmaGarden()
    };
  }

  /** La firma del master su Garden: quella usata l'ultima volta, o il numero libero. */
  #firmaGarden() {
    return this.stato.gardenFirma
      || identitaMaster().nome
      || game.i18n.localize("CPRX.GardenRedazione");
  }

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
  #contestoBraindance() {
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
  }

  /**
   * Gli effetti accesi sui personaggi del tavolo, e il tasto per spegnerli.
   *
   * Serve perche' nessuno di questi scade da solo in modo affidabile: il
   * consulto MedScan muore quando l'orologio del mondo passa la sua ora, e
   * se il tavolo non fa avanzare il tempo non ci arriva mai; la marcatura
   * 4Tify resta finche' non si spende il dado; la citta' di Ziggurat non
   * scade affatto. Senza questa scheda l'unico modo era la console.
   *
   * Gira su **tutti** gli attori, non sulla rubrica del tavolo: un effetto
   * si accende dall'App e non chiede il permesso a nessun elenco, quindi
   * puo' benissimo stare su un attore che in rubrica non c'e' — un NPC, un
   * personaggio appena creato, uno tolto dall'elenco dopo. Legarlo alla
   * rubrica voleva dire non poterlo piu' spegnere, che e' esattamente cio'
   * che questa scheda esiste per evitare. La rubrica decide solo l'ordine,
   * cosi' i personaggi del tavolo restano in cima.
   */
  /**
   * Il riepilogo della sessione: cosa e' successo al tavolo da quando e'
   * cominciata. Le cifre vengono da `riassuntoSessione()`, che legge i
   * registri che ci sono gia'; qui si mettono insieme le righe, i PNG e le
   * cose rimaste da sistemare — ognuna col tasto che porta alla sua scheda.
   */
  #contestoSessione() {
    const sessione = sessioneCorrente();
    if (!sessione) return { vistaMasterSessione: true, senzaSessione: true };

    const inizio = sessione.inizio;
    const segno = (n) => (n > 0 ? `+${n}` : String(n));
    const persone = elencoGiocatori().map(attore => {
      const r = riassuntoSessione({
        id: attore.id,
        banca: movimenti(attore),
        filo: filo(attore),
        eddies: { inizio: sessione.eddies?.[attore.id], ora: trovaEddies(attore).valore },
        rep: { inizio: sessione.rep?.[attore.id], ora: trovaReputazione(attore).valore }
      }, inizio);
      return {
        id: attore.id,
        nome: identita(attore).handle,
        iniziale: iniziali(identita(attore).handle),
        aperta: this.stato.contiAperti?.has(`s-${attore.id}`) ?? false,
        attivo: r.attivo,
        // Zero non si scrive: «0 eb» accanto a chi ha solo mandato messaggi
        // sembra un conto, ed e' rumore.
        deltaEddies: r.deltaEddies ? segno(r.deltaEddies) : null,
        eddiesSu: r.deltaEddies > 0,
        eddiesGiu: r.deltaEddies < 0,
        deltaRep: r.deltaRep ? segno(r.deltaRep) : null,
        entrate: r.entrate,
        uscite: r.uscite,
        movimenti: r.movimenti.slice(-8).map(m => ({
          importo: segno(m.importo), entrata: m.importo > 0,
          causale: m.causale || m.controparte || "—"
        })),
        altriMovimenti: Math.max(0, r.movimenti.length - 8),
        sms: r.sms, mail: r.mail, chiamate: r.chiamate,
        _riassunto: r
      };
    });

    // La posta arrivata ai PNG: e' la corrispondenza a cui il master deve
    // ancora pensare, e senza questa riga starebbe solo nella scheda Posta.
    const png = identitaMasterTutte().map(i => {
      const arrivate = (Array.isArray(i.filo) ? i.filo : []).filter(v =>
        Number.isFinite(v.quando) && v.quando >= inizio
        && normalizzaNumero(v.da) !== normalizzaNumero(i.numero)
        && (v.tipo === TIPO.SMS || v.tipo === TIPO.EMAIL || v.tipo === TIPO.CHIAMATA));
      return {
        nome: i.nome || i.numero,
        messaggi: arrivate.filter(v => v.tipo === TIPO.SMS).length,
        mail: arrivate.filter(v => v.tipo === TIPO.EMAIL).length,
        chiamate: new Set(arrivate.filter(v => v.tipo === TIPO.CHIAMATA).map(v => v.idChiamata)).size
      };
    }).filter(p => p.messaggi + p.mail + p.chiamate > 0);

    // Quello che resta aperto, di qualunque sessione: e' la lista di cosa
    // fare prima di chiudere la serata.
    let dichiarazioni = 0;
    for (const attore of game.actors) {
      dichiarazioni += downtimeDi(attore).filter(v => v.stato !== "chiuso").length;
    }
    // I guai di HusTool si contano a parte: non sono effetti scaduti, sono
    // una tabella degli incontri da tirare.
    const statiAperti = this.#contestoStati().righe.flatMap(r => r.stati);
    const scaduti = statiAperti.filter(s => s.scaduto && s.flag !== "hustool").length;
    const guai = statiAperti.filter(s => s.flag === "hustool").length;
    const daFare = [
      { scheda: "banca", icona: APP.banca.icona, conto: richiesteAlMaster().length, chiave: "CPRX.SessioneRichieste" },
      { scheda: "qg", icona: APP.qg.icona, conto: proposteQg().length, chiave: "CPRX.SessioneProposte" },
      { scheda: "tempo", icona: APP.calendario.icona, conto: dichiarazioni, chiave: "CPRX.SessioneDowntime" },
      { scheda: "stati", icona: "fa-solid fa-wand-magic-sparkles", conto: scaduti, chiave: "CPRX.SessioneScaduti" },
      { scheda: "stati", icona: APP_ACQUISTABILI.hustool.icona, conto: guai, chiave: "CPRX.SessioneGuai" }
    ].filter(v => v.conto > 0)
      .map(v => ({ ...v, testo: game.i18n.format(v.chiave, { n: v.conto }) }));

    const secondi = Math.max(0, oraMondo() - (Number(sessione.mondo) || 0));
    const giorni = Math.floor(secondi / GIORNO);
    const nuoviIncarichi = incarichiVoci().filter(v => (v.creato ?? 0) >= inizio).length;
    const post = gardenPatch().filter(v => (v.quando ?? 0) >= inizio).length;

    const contesto = {
      vistaMasterSessione: true,
      inizio: new Date(inizio).toLocaleString(game.i18n.lang,
        { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }),
      durata: durataSessione(adesso() - inizio),
      giocoDa: formattaData(istante(Number(sessione.mondo) || 0), { day: "numeric", month: "short", year: "numeric" }),
      giocoA: formattaData(istante(), { day: "numeric", month: "short", year: "numeric" }),
      tempoPassato: giorni > 0
        ? game.i18n.format("CPRX.SessioneGiorni", { n: giorni })
        : game.i18n.format("CPRX.SessioneOre", { n: Math.floor(secondi / ORA) }),
      persone: persone.map(({ _riassunto, ...resto }) => resto),
      attivi: persone.filter(p => p.attivo).length,
      png, haPng: png.length > 0,
      daFare, haDaFare: daFare.length > 0,
      nuoviIncarichi, post
    };
    this._testoSessione = testoSessione(contesto, persone);
    return contesto;
  }

  /** Comincia una sessione nuova adesso, dopo una conferma. */
  static async #onSessioneNuova() {
    const ok = await AgentMaster.#chiediConferma(
      game.i18n.localize("CPRX.SessioneNuova"), game.i18n.localize("CPRX.SessioneNuovaConferma"));
    if (!ok) return;
    await nuovaSessione();
    this.render();
  }

  /** Il riepilogo in testo semplice, per gli appunti del master. */
  static async #onSessioneCopia() {
    const testo = this._testoSessione ?? "";
    if (!testo) return;
    try {
      if (game.clipboard?.copyPlainText) await game.clipboard.copyPlainText(testo);
      else await navigator.clipboard.writeText(testo);
      ui.notifications.info(game.i18n.localize("CPRX.SessioneCopiato"));
    } catch (errore) {
      console.warn("cprx-agent | appunti non raggiungibili:", errore);
      ui.notifications.warn(game.i18n.localize("CPRX.SessioneNonCopiato"));
    }
  }

  #contestoStati() {
    const righe = [];
    const inRubrica = elencoGiocatori();
    const primi = new Set(inRubrica.map(a => a.id));
    const tutti = [...inRubrica, ...game.actors.filter(a => !primi.has(a.id))];

    for (const attore of tutti) {
      const medscan = statoMedscan(attore);
      const fortify = statoFortify(attore);
      const ziggurat = statoZiggurat(attore);
      const stati = [];

      if (medscan) {
        const def = MEDSCAN_LIVELLI[medscan.livello];
        stati.push({
          flag: "medscan",
          nome: APP_ACQUISTABILI.medscan.nome,
          testo: game.i18n.localize(def?.etichetta ?? "CPRX.MedscanPronto"),
          // Un consulto gia' scaduto resta scritto sulla scheda finche'
          // qualcuno non lo toglie: qui si vede, e si toglie.
          scaduto: medscan.scaduto,
          nota: medscan.scaduto
            ? game.i18n.localize("CPRX.StatiScaduto")
            : game.i18n.format("CPRX.StatiRestano", {
                minuti: Math.max(0, Math.round((medscan.fino - (game.time?.worldTime ?? 0)) / 60))
              })
        });
      }

      if (fortify) {
        stati.push({
          flag: "fortify",
          nome: APP_ACQUISTABILI.fortify.nome,
          testo: fortify.bersaglio,
          nota: game.i18n.localize("CPRX.StatiDadoInPiu")
        });
      }

      if (ziggurat) {
        stati.push({
          flag: "ziggurat",
          nome: APP_ACQUISTABILI.ziggurat.nome,
          testo: ziggurat.citta,
          nota: game.i18n.localize("CPRX.StatiNonScade"),
          // Si vede, ma non si spegne: e' l'App comprata, non un buff.
          fisso: true
        });
      }

      // Le App del DLC che lasciano uno stato scritto sulla scheda. Due si
      // spengono da qui, una no: Big IAAA e' l'App comprata, come Ziggurat.
      if (statoWatchbox(attore)) {
        stati.push({
          flag: "watchbox",
          nome: APP_ACQUISTABILI.watchbox.nome,
          testo: statoWatchbox(attore).stanza,
          nota: game.i18n.format("CPRX.StatiWatch", { vd: WATCHBOX_VD_FURTIVITA }),
          // Il master sa se qualcuno e' entrato nella stanza: da qui suona.
          scatta: true
        });
      }

      // I guai di HusTool: con un 10 il manuale manda il master alla
      // tabella degli incontri. Restano qui finche' non li segna fatti.
      for (const voce of guaiHustool(attore)) {
        stati.push({
          flag: "hustool",
          voce: voce.id,
          nome: APP_ACQUISTABILI.hustool.nome,
          testo: voce.lavoro
            ? game.i18n.localize(`CPRX.HusLav_${voce.lavoro}`)
            : game.i18n.localize("CPRX.HusConGuai"),
          nota: game.i18n.localize("CPRX.StatiHusGuai"),
          gestisci: true,
          scaduto: true
        });
      }

      const bw = statoBrainwasher(attore);
      if (bw.sessioni > 0) {
        stati.push({
          flag: "brainwasher",
          nome: APP_ACQUISTABILI.brainwasher.nome,
          testo: game.i18n.format("CPRX.BwSessione",
            { fatte: bw.sessioni, totale: BRAINWASHER_GIORNI }),
          nota: game.i18n.localize("CPRX.StatiNonScade")
        });
      }

      if (statoBigIaaa(attore)) {
        stati.push({
          flag: "bigiaaa",
          nome: APP_ACQUISTABILI.bigiaaa.nome,
          testo: `+${IAAA_BONUS_GRANDE}`,
          nota: game.i18n.localize("CPRX.StatiNonScade"),
          fisso: true
        });
      }

      if (stati.length) righe.push({ id: attore.id, nome: identita(attore).handle, stati });
    }

    return {
      vistaMasterStati: true,
      vuoto: righe.length === 0,
      righe
    };
  }

  /**
   * L'arena vista dal banco: chi ha un gladiatore, come sta andando, e la
   * possibilita' di staccare la spina a un Agent bruciato per sbaglio.
   */
  #contestoArena() {
    const righe = elencoGiocatori().map(a => {
      const glad = gladiatoreDi(a);
      const bilancio = arenaBilancio(a);
      return {
        id: a.id,
        nome: identita(a).handle,
        gladiatore: glad?.name ?? "",
        haGladiatore: !!glad,
        distrutto: agentDistrutto(a),
        ...bilancio
      };
    });

    return {
      vistaMasterArena: true,
      vuoto: righe.length === 0,
      righe,
      danno: game.settings.get(MODULO, "dannoArena") || "2d6"
    };
  }

  /** La banca del master: paga o addebita chiunque sia in rubrica. */
  #contestoBanca() {
    const giocatori = elencoGiocatori();
    const spese = giocatori.map(a => statoCasa(a));
    const tabAlloggi = alloggi();
    const tabVitti = vitti();

    return {
      vistaMasterBanca: true,
      richieste: richiesteAlMaster().map(v => {
        const chi = game.actors.get(v.daAttore) ?? attorePerNumero(v.da);
        return {
          id: v.idVoce,
          nome: chi ? identita(chi).handle : (v.daNome || v.da),
          // A quale PNG l'hanno chiesta: con un PNG solo non serve dirlo.
          png: identitaMasterTutte().length > 1
            ? (identitaMaster(v._identita).nome || identitaMaster(v._identita).numero)
            : "",
          importo: Math.floor(Number(v.richiesta.importo)),
          causale: v.richiesta.causale || game.i18n.localize("CPRX.BancaSenzaCausale"),
          quando: etichettaQuando(v),
          pagabile: !!chi
        };
      }),
      giocatori: giocatori.map((a, i) => {
        const eddies = trovaEddies(a);
        return {
          id: a.id,
          nome: identita(a).handle,
          numero: numeroDi(a) || "—",
          eddies: eddies.valore === null ? "—" : eddies.valore,
          eddiesNoti: eddies.valore !== null,
          mensile: spese[i].totale,
          // Dove vive e quanto costa, in una riga che si legge a riga chiusa.
          casaRiga: spese[i].corporativo
            ? `${etichettaCasa(tabAlloggi[spese[i].alloggio])} · ${game.i18n.localize("CPRX.ConsoleCasaPagata")}`
            : `${etichettaCasa(tabAlloggi[spese[i].alloggio])} · ${spese[i].totale} eb/${game.i18n.localize("CPRX.ConsoleMese")}`,
          corporativo: spese[i].corporativo,
          alloggi: Object.entries(tabAlloggi).map(([chiave, def]) => ({
            chiave, nome: etichettaCasa(def), costo: def.canone,
            scelto: chiave === spese[i].alloggio
          })),
          vitti: Object.entries(tabVitti).map(([chiave, def]) => ({
            chiave, nome: etichettaCasa(def), costo: def.costo,
            scelto: chiave === spese[i].vitto
          })),
          aperta: this.stato.contiAperti?.has(a.id) ?? false,
          arretrati: spese[i].arretrati
        };
      }),
      // Il canone di tutti insieme: e' il numero che serve per decidere se
      // far scattare il mese.
      canoneTavolo: spese.reduce((t, s) => t + s.totale, 0),
      vuoto: giocatori.length === 0,
      mesiAuto: game.settings.get(MODULO, "mesiAuto") !== false,
      ...this.#contestoTabelleCasa()
    };
  }

  /**
   * Alloggi e vitto: le righe del manuale col canone modificabile, piu' le
   * voci homebrew. Sta nella Banca perche' e' li' che si riscuote il mese.
   *
   * Il canone di serie resta scritto accanto a quello in vigore: chi cambia
   * un prezzo deve poter vedere da cosa e' partito, e rimetterlo a posto.
   */
  #contestoTabelleCasa() {
    const riga = (chiave, def, costo) => {
      const cambiato = def.base !== undefined && def.base !== costo;
      return {
        chiave,
        nome: etichettaCasa(def),
        costo,
        base: def.base ?? null,
        cambiato,
        homebrew: !!def.homebrew,
        // Il tasto toglie una voce homebrew o rimette il prezzo di serie:
        // su una riga del manuale mai toccata non c'e' niente da fare.
        rimovibile: !!def.homebrew || cambiato
      };
    };

    return {
      casaGruppi: [
        {
          chiave: "alloggi",
          titolo: game.i18n.localize("CPRX.CasaAlloggio"),
          segnaposto: game.i18n.localize("CPRX.CasaNuovoAlloggio"),
          voci: Object.entries(alloggi()).map(([c, d]) => riga(c, d, d.canone))
        },
        {
          chiave: "vitti",
          titolo: game.i18n.localize("CPRX.CasaVitto"),
          segnaposto: game.i18n.localize("CPRX.CasaNuovoVitto"),
          voci: Object.entries(vitti()).map(([c, d]) => riga(c, d, d.costo))
        }
      ]
    };
  }

  /**
   * Il casellario si compila qui e solo qui. Dall'Agent di un personaggio si
   * legge e basta: un telefono non mette gente nel casellario della polizia.
   */
  #contestoNcpd() {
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
  }

  /**
   * La posta del numero libero, rifatta perche' non si capiva. Prima era
   * una colonna sola con dentro tutto insieme — identita', elenco, filo,
   * spunte, campo, tre modi di mandare — e quale di quelle cose fosse
   * attiva dipendeva da uno stato che sullo schermo non si vedeva.
   *
   * Adesso le schermate sono tre, una alla volta, come su un telefono:
   *
   * | `postaVista` | cosa c'e' |
   * |---|---|
   * | `elenco` (di serie) | le conversazioni, e il tasto «Nuovo messaggio» |
   * | un filo aperto (`conversazione`) | le bolle e la risposta, nient'altro |
   * | `nuovo` | a chi, come lo ricevono, cosa |
   *
   * «Come lo ricevono» e' una tendina che dice per esteso le due cose —
   * ognuno in privato, oppure tutti in una chat di gruppo — e compare solo
   * quando i destinatari sono piu' di uno: prima erano due tasti uno
   * accanto all'altro, e nessuno sapeva quale premere.
   */
  #contestoPosta() {
    const master = identitaMaster();
    const mioNumero = normalizzaNumero(master.numero);
    const fili = new Map();

    for (const voce of trafficoMaster()) {
      if (voce.tipo !== TIPO.SMS && voce.tipo !== TIPO.CHIAMATA) continue;
      const uscente = normalizzaNumero(voce.da) === mioNumero;
      const diGruppo = !!voce.idGruppo;
      const numero = diGruppo ? null : (uscente ? voce.a : voce.da);
      if (!diGruppo && !numero) continue;

      const chiave = diGruppo ? chiaveGruppo(voce.idGruppo) : numero;
      const filo = fili.get(chiave)
        ?? { chiave, numero, gruppo: diGruppo, membri: [], nomeGruppo: "", voci: [], ultimo: 0, nonLetti: 0 };

      if (diGruppo) {
        const membri = membriDi(voce);
        if (membri.length) filo.membri = membri;
        if (voce.nomeGruppo) filo.nomeGruppo = voce.nomeGruppo;
      }

      // Di una telefonata resta una riga sola: lo squillo. Le altre voci
      // della catena — risposta, chiusura — sono contabilita'.
      if (voce.tipo === TIPO.CHIAMATA && voce.stato !== "squilla") continue;

      filo.voci.push({ ...voce, uscente });
      filo.ultimo = Math.max(filo.ultimo, voce.quando);
      if (!uscente && voce.tipo === TIPO.SMS && voce.quando > (master.letti[chiave] ?? 0)) filo.nonLetti += 1;
      fili.set(chiave, filo);
    }

    const nomeFilo = (f) => f.gruppo
      ? (f.nomeGruppo || nomeGruppoPredefinito(f.membri))
      : (attorePerNumero(f.numero)?.name || f.numero);

    const testoVoce = (v) => {
      if (v.tipo === TIPO.CHIAMATA) {
        return game.i18n.localize(v.uscente ? "CPRX.MasterChiamataFatta" : "CPRX.MasterChiamataRicevuta");
      }
      return v.testo || (v.immagine ? game.i18n.localize("CPRX.ImmagineAnteprima") : "");
    };

    const elenco = [...fili.values()]
      .filter(f => f.voci.length)
      .sort((a, b) => b.ultimo - a.ultimo)
      .map(f => {
        const ultima = f.voci[f.voci.length - 1];
        const nome = nomeFilo(f);
        return {
          chiave: f.chiave,
          gruppo: f.gruppo,
          nome,
          iniziale: iniziali(nome),
          anteprima: (ultima.uscente ? `${game.i18n.localize("CPRX.MasterTu")}: ` : "")
            + testoVoce(ultima).slice(0, 70),
          quando: etichettaQuando(ultima),
          nuovo: f.nonLetti > 0
        };
      });

    const destinatari = elencoGiocatori()
      .filter(a => numeroDi(a))
      .map(a => ({ numero: numeroDi(a), nome: identita(a).handle }));

    const chiave = this.stato.conversazione;
    const aperto = chiave ? fili.get(chiave) : null;
    const vista = chiave ? "filo" : (this.stato.postaVista === "nuovo" ? "nuovo" : "elenco");

    const filoNome = aperto ? nomeFilo(aperto)
      : (eChiaveGruppo(chiave) ? "" : (attorePerNumero(chiave)?.name || chiave || ""));

    return {
      vistaMasterPosta: true,
      ...this.#contestoMail(master, mioNumero),
      nome: master.nome,
      numero: master.numero,
      configurata: !!master.numero,
      ...this.#contestoPng(master),
      immagine: this.stato.immagine ?? "",
      destinatari,
      haDestinatari: destinatari.length > 0,
      smsNuovi: elenco.filter(f => f.nuovo).length,

      postaElenco: vista === "elenco",
      postaNuovo: vista === "nuovo",
      postaFilo: vista === "filo",

      fili: elenco,
      haFili: elenco.length > 0,

      // Il filo aperto, anche quando non ha ancora righe archiviate: subito
      // dopo il primo messaggio la copia arriva quando la deposita il
      // postino, e nel frattempo la schermata deve gia' essere quella della
      // conversazione, non tornare al modulo vuoto.
      conversazione: vista === "filo" ? {
        chiave,
        gruppo: eChiaveGruppo(chiave),
        nome: filoNome || chiave,
        numero: eChiaveGruppo(chiave) ? "" : chiave,
        // Si chiama una persona, non sei: in un gruppo il tasto non c'e'.
        chiamabile: !eChiaveGruppo(chiave) && !!attorePerNumero(chiave),
        membriTesto: aperto?.gruppo
          ? aperto.membri
              .map(n => (n === mioNumero
                ? master.nome || game.i18n.localize("CPRX.GruppoIo")
                : (attorePerNumero(n)?.name || n)))
              .join(", ")
          : "",
        voci: (aperto?.voci ?? []).map(v => ({
          uscente: v.uscente,
          chiamata: v.tipo === TIPO.CHIAMATA,
          mittente: aperto.gruppo && !v.uscente
            ? (attorePerNumero(v.da)?.name || v.daNome || v.da)
            : "",
          testo: testoVoce(v),
          immagine: v.tipo === TIPO.SMS ? (v.immagine ?? "") : "",
          ora: etichettaQuando(v),
          // Una richiesta di soldi al numero libero: Paga e Rifiuta finche'
          // e' aperta, poi una riga che lo dice.
          richiesta: !v.uscente && eRichiesta(v)
            ? { id: v.idVoce, importo: Math.floor(Number(v.richiesta.importo)),
                aperta: !master.richiesteChiuse.includes(v.idVoce) }
            : null
        })),
        vuoto: !aperto?.voci.length
      } : null
    };
  }

  /**
   * I PNG del master: chi parla dalla console. Una fila di pillole — una
   * per PNG, col pallino se gli e' arrivato qualcosa — e il modulo per
   * crearne uno o cambiarne nome e numero. Senza PNG il modulo e' l'unica
   * cosa sulla scheda: non c'e' niente da cui scrivere.
   */
  #contestoPng(master) {
    const tutte = identitaMasterTutte();
    const modo = !tutte.length ? "nuova" : (this.stato.identitaModulo ?? null);
    const squilla = chiamataMaster();
    return {
      pngs: tutte.map(i => ({
        id: i.id,
        nome: i.nome || i.numero || "—",
        iniziale: iniziali(i.nome || i.numero || "?"),
        numero: i.numero,
        attiva: i.id === master.id,
        nuovi: nuoviMaster(i.id).totale,
        squilla: squilla?.identita === i.id && squilla.inArrivo
      })),
      haPng: tutte.length > 0,
      piuPng: tutte.length > 1,
      identitaModulo: modo ? {
        nuova: modo === "nuova",
        nome: modo === "nuova" ? "" : master.nome,
        numero: modo === "nuova" ? (this.stato.identitaProposto ?? "") : master.numero,
        annullabile: tutte.length > 0
      } : null
    };
  }

  /**
   * La posta di ZPost dal numero libero. Le mail stanno nello stesso
   * archivio dei messaggi (`identitaMaster().filo`) ma non si mescolano:
   * sul telefono di chi riceve finiscono in ZPost e non in Messaggi, e qui
   * hanno la loro linguetta. Prima la console le scartava del tutto — una
   * mail di un giocatore al numero libero veniva archiviata e non la
   * vedeva nessuno.
   */
  #contestoMail(master, mioNumero) {
    const lette = new Set(master.mailLette);
    const nomeDi = (numero, ripiego = "") =>
      attorePerNumero(numero)?.name || ripiego || numero || "—";
    const senzaOggetto = game.i18n.localize("CPRX.ZpostSenzaOggetto");

    const mail = trafficoMaster()
      .filter(v => v.tipo === TIPO.EMAIL)
      .map(v => ({ ...v, uscente: normalizzaNumero(v.da) === mioNumero }));
    const nuove = mail.filter(v => !v.uscente && !lette.has(v.idVoce)).length;

    const modoMail = this.stato.postaModo === "mail";
    if (!modoMail) return { modoMail: false, mailNuove: nuove };

    const aperta = mail.find(v => v.idVoce === this.stato.mailAperta) ?? null;
    const risposta = this.stato.mailA ?? null;

    return {
      modoMail: true,
      mailNuove: nuove,
      mailAperta: aperta ? {
        idVoce: aperta.idVoce,
        uscente: aperta.uscente,
        oggetto: aperta.oggetto || senzaOggetto,
        da: aperta.uscente ? (aperta.daNome || master.nome) : nomeDi(aperta.da, aperta.daNome),
        a: aperta.uscente ? nomeDi(aperta.a, aperta.aNome) : master.nome,
        testo: aperta.testo ?? "",
        quando: momentoTesto(momento(aperta))
      } : null,
      mailScrivi: !aperta && !!this.stato.mailScrivi,
      mailRisposta: risposta ? { nome: risposta.nome } : null,
      mailOggetto: this.stato.mailOggetto ?? "",
      mailFirma: this.stato.mailFirma ?? master.nome,
      mailElenco: mail.slice().reverse().map(v => ({
        idVoce: v.idVoce,
        uscente: v.uscente,
        chi: v.uscente ? nomeDi(v.a, v.aNome) : nomeDi(v.da, v.daNome),
        oggetto: v.oggetto || senzaOggetto,
        quando: momentoTesto(momento(v)),
        nuova: !v.uscente && !lette.has(v.idVoce),
        aperta: aperta?.idVoce === v.idVoce
      })),
      haMail: mail.length > 0
    };
  }

  /**
   * Chi sono i giocatori, con quale scheda il master vuole parlare, e la
   * loro reputazione.
   *
   * La REP sta qui e non in una scheda sua perche' e' una riga per persona,
   * come il numero: una linguetta intera per un `+1` con un motivo sarebbe
   * stata una linguetta per niente.
   */
  #contestoTavolo() {
    const dentro = new Set(elencoGiocatori().map(a => a.id));
    return {
      vistaMasterTavolo: true,
      giocatori: elencoGiocatori().map(a => {
        const { valore } = trovaReputazione(a);
        return {
          id: a.id, nome: a.name, numero: numeroDi(a) || "—",
          repNota: valore !== null,
          rep: valore,
          repLivello: valore === null ? "" : game.i18n.localize(livelloRep(valore).etichetta)
        };
      }),
      vuoto: dentro.size === 0,
      // Candidati: ogni attore con un numero che non e' gia' in rubrica.
      candidati: game.actors
        .filter(a => !dentro.has(a.id))
        .map(a => ({ id: a.id, nome: a.name, numero: numeroDi(a) || "—" }))
        .sort((a, b) => a.nome.localeCompare(b.nome))
    };
  }

  /**
   * Muove la reputazione di uno. Il motivo si scrive, e non e' un
   * optional: nel registro del sistema la colonna c'e', e una riga senza
   * motivo fra sei mesi non dice niente a nessuno.
   *
   * Il master possiede ogni scheda, quindi scrive diretto — e passa da
   * `deltaLedgerProperty()`, che aggiorna valore e registro insieme.
   */
  static async #onRepMuovi(event, target) {
    const attore = game.actors.get(target.dataset.id);
    if (!attore) return;

    const quanto = Number(target.dataset.quanto);
    const motivo = (this.element.querySelector(
      `[name="repMotivo-${target.dataset.id}"]`)?.value ?? "").trim();

    if (!(await muoviReputazione(attore, quanto, motivo))) {
      ui.notifications.warn(game.i18n.localize("CPRX.RepNonScrivibile"));
      return;
    }

    const campo = this.element.querySelector(`[name="repMotivo-${target.dataset.id}"]`);
    if (campo) campo.value = "";

    Agent.istanze.get(attore.id)?.aggiorna();
    this.render();
  }

  static #onScheda(event, target) {
    this.stato.scheda = target.dataset.scheda;
    this.stato.conversazione = null;
    this.stato.fascicolo = null;
    this.render();
  }

  /* --- casellario NCPD --------------------------------------------- */

  static #onFascicoloNuovo() {
    this.stato.fascicolo = "nuovo";
    this.render();
  }

  static #onFascicoloApri(event, target) {
    this.stato.fascicolo = target.dataset.id;
    this.render();
  }

  static #onFascicoloAnnulla() {
    this.stato.fascicolo = null;
    this.render();
  }

  /* --- Database Urbano e arena ------------------------------------- */

  static async #onZigSalva() {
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
  }

  /**
   * Il Quartier Generale dal banco. Qui si fa tutto quello che il telefono
   * di un giocatore non fa: dare i PMQG alla squadra, approvare le proposte,
   * comprare e togliere migliorie, dire chi ci vive, scrivere com'e' fatto.
   * Spento, la scheda ha solo l'interruttore: un tavolo che non usa il QG
   * non deve vedersi dodici migliorie davanti.
   */
  #contestoQg() {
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
  }

  /**
   * Esegue un ordine sul QG, lo scrive e avvisa il tavolo quando c'e' da
   * avvisare: punti arrivati, una miglioria nuova. Torna il risultato di
   * `opQg()`, cosi' chi chiama sa se e' andata.
   */
  async #eseguiQg(ordine, { chi = "" } = {}) {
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
  }

  static async #onQgAttiva() {
    await this.#eseguiQg({ azione: "attivo", valore: !statoQg().attivo });
    this.render();
  }

  static async #onQgAccesso() {
    await this.#eseguiQg({ azione: "accesso", valore: !statoQg().accesso });
    this.render();
  }

  /** Dare o togliere PMQG: l'importo dal campo, o quello scritto sul tasto. */
  static async #onQgPunti(event, target) {
    const campo = this.element.querySelector('[name="qgImporto"]');
    const importo = Math.abs(Math.floor(Number(target.dataset.importo ?? campo?.value) || 0));
    if (!importo) {
      ui.notifications.warn(game.i18n.localize("CPRX.QgImportoMancante"));
      return;
    }
    const motivo = this.element.querySelector('[name="qgMotivo"]')?.value?.trim() ?? "";
    const esito = await this.#eseguiQg({
      azione: "punti", delta: target.dataset.segno === "meno" ? -importo : importo, motivo
    });
    if (!esito.errore && campo) campo.value = "";
    this.render();
  }

  /** Approvare una proposta e' comprarla a nome di chi l'ha fatta, e chiuderla. */
  static async #onQgApprova(event, target) {
    const attore = game.actors.get(target.dataset.attore);
    const elenco = attore?.getFlag(MODULO, "qgProposte") ?? [];
    const proposta = elenco.find(p => p.id === target.dataset.id);
    if (!proposta) return;
    const esito = await this.#eseguiQg({ azione: proposta.tipo, chiave: proposta.chiave },
      { chi: identita(attore).handle });
    if (esito.errore) return;
    await attore.setFlag(MODULO, "qgProposte", elenco.filter(p => p.id !== proposta.id));
    this.render();
  }

  static async #onQgRifiuta(event, target) {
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
  }

  /** Il master compra o potenzia da se': la squadra ha deciso al tavolo. */
  static async #onQgCompra(event, target) {
    const tipo = target.dataset.tipo === "potenzia" ? "potenzia" : "compra";
    await this.#eseguiQg({ azione: tipo, chiave: target.dataset.chiave });
    this.render();
  }

  /**
   * Togliere una miglioria e' perderla: distrutta, sgomberata, rubata. I
   * punti non tornano, ed e' il manuale — per questo chiede conferma.
   */
  static async #onQgTogli(event, target) {
    const nome = game.i18n.localize(`CPRX.Qg_${target.dataset.chiave}`);
    const si = await AgentMaster.#chiediConferma(
      game.i18n.format("CPRX.QgTogliTitolo", { nome }), game.i18n.localize("CPRX.QgTogliTesto"));
    if (!si) return;
    await this.#eseguiQg({ azione: "togli", chiave: target.dataset.chiave });
    this.render();
  }

  static async #onQgDepotenzia(event, target) {
    await this.#eseguiQg({ azione: "depotenzia", chiave: target.dataset.chiave });
    this.render();
  }

  static async #onQgLascia() {
    await this.#eseguiQg({ azione: "lascia" });
    this.render();
  }

  static async #onQgSalvaDati() {
    const leggi = (nome) => this.element.querySelector(`[name="${nome}"]`)?.value ?? "";
    await this.#eseguiQg({
      azione: "dati", nome: leggi("qgNome").trim(), luogo: leggi("qgLuogo").trim(),
      descrizione: leggi("qgDescrizione"), note: leggi("qgNote"), letti: leggi("qgLetti")
    });
    this.render();
  }

  /** Chi vive nel QG: lo dice il giocatore dall'App, o il master da qui. */
  static async #onQgNelQgMaster(event, target) {
    const attore = game.actors.get(target.dataset.id);
    if (!attore) return;
    const attuale = attore.getFlag(MODULO, "casa") ?? {};
    await attore.setFlag(MODULO, "casa", { ...attuale, nelQg: !attuale.nelQg });
    Agent.istanze.get(attore.id)?.aggiorna();
    this.render();
  }

  /* --- Corp Link: archivio aziendale e badge --- */

  static async #onCorpAvvisoSalva() {
    const leggi = (nome) => (this.element.querySelector(`[name="${nome}"]`)?.value ?? "").trim();
    const titolo = leggi("corpTitolo");
    if (!titolo) {
      ui.notifications.warn(game.i18n.localize("CPRX.CampoObbligatorio"));
      return;
    }

    const tipo = CORP_TIPI[leggi("corpTipo")] ? leggi("corpTipo") : "avviso";
    const dati = {
      tipo,
      titolo,
      testo: leggi("corpTesto"),
      tag: leggi("corpTag"),
      corp: leggi("corpDestinataria") || "*",
      // Un accesso porta la soglia, un incarico la paga: le due chiavi
      // restano sulla voce anche quando non le legge nessuno, e costano
      // meno di tre archivi da tenere allineati.
      livello: Math.max(1, Math.min(LIVELLO_CORP_MASSIMO, Number(leggi("corpLivelloArea")) || 1)),
      importo: Math.max(0, Math.floor(Number(leggi("corpImporto")) || 0))
    };

    const voci = corpArchivio();
    if (this.stato.fascicolo === "nuovo") {
      voci.push({ id: foundry.utils.randomID(), quando: adesso(), mondo: oraMondo(), ...dati });
    } else {
      const indice = voci.findIndex(v => v.id === this.stato.fascicolo);
      if (indice >= 0) voci[indice] = { ...voci[indice], ...dati };
    }

    await scriviCorpArchivio(voci);
    this.stato.fascicolo = null;
    this.render();
  }

  static async #onCorpAvvisoElimina(event, target) {
    const id = target.dataset.id;
    await scriviCorpArchivio(corpArchivio().filter(v => v.id !== id));
    if (this.stato.fascicolo === id) this.stato.fascicolo = null;
    this.render();
  }

  /* --- Braindance: la libreria degli shard --- */

  static async #onBdSalva() {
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
  }

  static async #onBdElimina(event, target) {
    const id = target.dataset.id;
    await scriviBdArchivio(bdArchivio().filter(v => v.id !== id));
    if (this.stato.fascicolo === id) this.stato.fascicolo = null;
    this.render();
  }

  /* --- Garden ------------------------------------------------------- */

  /** La firma si rilegge dal campo a ogni gesto, e resta per il prossimo. */
  #leggiFirma() {
    const campo = this.element.querySelector('[name="gardenFirma"]');
    const firma = (campo?.value ?? "").trim();
    if (firma) this.stato.gardenFirma = firma;
    return this.#firmaGarden();
  }

  static async #onGardenMPubblica() {
    const campo = this.element.querySelector('[name="gardenTesto"]');
    const testo = (campo?.value ?? "").trim();
    if (!testo) return;
    await eseguiGarden({
      azione: "pubblica",
      id: foundry.utils.randomID(),
      autore: this.#leggiFirma(),
      numero: identitaMaster().numero,
      testo,
      quando: adesso(),
      mondo: oraMondo(),
      master: true
    });
    this.render();
  }

  static #onGardenMCommentaApri(event, target) {
    this.#leggiFirma();
    const id = target.dataset.id;
    this.stato.gardenCommenta = this.stato.gardenCommenta === id ? null : id;
    this.render();
  }

  static async #onGardenMCommenta(event, target) {
    const campo = this.element.querySelector('[name="gardenCommento"]');
    const testo = (campo?.value ?? "").trim();
    if (!testo) return;
    await eseguiGarden({
      azione: "commenta",
      id: target.dataset.id,
      idCommento: foundry.utils.randomID(),
      autore: this.#leggiFirma(),
      numero: identitaMaster().numero,
      testo,
      quando: adesso(),
      mondo: oraMondo(),
      master: true
    });
    this.stato.gardenCommenta = null;
    this.render();
  }

  static async #onGardenMCancella(event, target) {
    const conferma = await AgentMaster.#chiediConferma(
      game.i18n.localize("CPRX.GardenCancella"),
      game.i18n.localize("CPRX.GardenCancellaTesto"));
    if (!conferma) return;
    await eseguiGarden({ azione: "cancella", id: target.dataset.id, master: true });
    this.render();
  }

  static async #onGardenMCancellaCommento(event, target) {
    await eseguiGarden({
      azione: "cancellaCommento", id: target.dataset.id,
      idCommento: target.dataset.commento, master: true
    });
    this.render();
  }


  /**
   * Assegna il badge: Corporazione e livello. Il master possiede ogni
   * scheda, quindi scrive diretto — nessuna busta, come per l'accredito
   * della banca.
   *
   * Il nome scritto a mano vince sull'elenco: se hai preso la penna, e'
   * quello che volevi. Con l'elenco su «nessuna» e il campo vuoto il badge
   * si toglie del tutto.
   */
  static async #onCorpAssegna(event, target) {
    const attore = game.actors.get(target.dataset.attore);
    if (!attore) return;

    const riga = target.closest("[data-riga]") ?? this.element;
    const leggi = (nome) => (riga.querySelector(`[name="${nome}"]`)?.value ?? "").trim();

    const chiave = CORPORAZIONI[leggi("corpQuale")] ? leggi("corpQuale") : "";
    const nome = leggi("corpNomeLibero");
    const attuale = attore.getFlag(MODULO, "corp") ?? {};

    await attore.setFlag(MODULO, "corp", {
      ...attuale,
      chiave: nome ? "" : chiave,
      nome: nome || "",
      colore: nome ? (attuale.colore || COLORI_CORP[0]) : "",
      livello: Math.max(1, Math.min(LIVELLO_CORP_MASSIMO, Number(leggi("corpLivelloBadge")) || 2))
    });

    Agent.istanze.get(attore.id)?.aggiorna();
    this.render();
  }

  /**
   * Sospende o riattiva un badge. Un badge sospeso non apre piu' niente: e'
   * il senso di sospenderlo, e lo fa l'azienda — che al tavolo e' il master.
   */
  static async #onCorpSospendi(event, target) {
    const attore = game.actors.get(target.dataset.attore);
    if (!attore) return;

    const attuale = attore.getFlag(MODULO, "corp") ?? {};
    await attore.setFlag(MODULO, "corp", { ...attuale, attivo: attuale.attivo === false });
    Agent.istanze.get(attore.id)?.aggiorna();
    this.render();
  }

  /**
   * Installa o toglie Corp Link sull'Agent di qualcuno. E' l'App che mette
   * il datore di lavoro, quindi il tasto sta qui e non nello Store del
   * giocatore. Resta comprata per sempre, come tutte: toglierla e' toglierla
   * dalla schermata.
   */
  static async #onCorpApp(event, target) {
    const attore = game.actors.get(target.dataset.attore);
    if (!attore) return;

    const installate = appInstallate(attore);
    const ce = installate.includes("corp");

    if (ce) {
      await attore.setFlag(MODULO, "appInstallate", installate.filter(c => c !== "corp"));
    } else {
      await attore.setFlag(MODULO, "appPossedute",
        [...new Set([...appPossedute(attore), "corp"])]);
      await attore.setFlag(MODULO, "appInstallate", [...installate, "corp"]);
    }

    Agent.istanze.get(attore.id)?.aggiorna();
    this.render();
  }

  /* --- tempo, calendario, downtime --- */

  /**
   * Fa passare il tempo del mondo. Chiama `game.time.advance` e basta: le
   * conseguenze — canone, avvisi — non stanno qui ma nell'hook
   * `updateWorldTime`, cosi' scattano anche quando l'orologio lo muove
   * qualcun altro (un modulo di calendario, una macro, la barra di Foundry).
   */
  static async #onTempoAvanza(event, target) {
    const secondi = Number(target.dataset.secondi);
    if (!Number.isFinite(secondi) || secondi <= 0) return;

    try {
      await game.time.advance(secondi);
    } catch (errore) {
      console.warn("cprx-agent | tempo non avanzabile:", errore);
      return;
    }
    this.render();
  }

  /** Salta al primo del mese prossimo. Il conto sta in `secondiAlMeseProssimo()`. */
  static async #onTempoMese() {
    const secondi = secondiAlMeseProssimo();
    if (secondi <= 0) return;

    try {
      await game.time.advance(secondi);
    } catch (errore) {
      console.warn("cprx-agent | tempo non avanzabile:", errore);
      return;
    }
    this.render();
  }

  /**
   * Mette la data a mano. Chi ambienta nel 2045 e chi nel 2074 non deve
   * arrivarci a colpi di «+1 mese»: si scrive dove si vuole stare e ci si
   * va, avanti o indietro che sia.
   *
   * Il salto e' marcato con `SALTO_MANUALE`, quindi **non fa scattare
   * niente**: nessun canone, nessun avviso. Spostare l'ambientazione di
   * trent'anni non e' trent'anni di affitto non pagato.
   */
  static async #onTempoImposta() {
    const leggi = (nome) => (this.element.querySelector(`[name="${nome}"]`)?.value ?? "").trim();
    const quando = tempoDaData(leggi("tempoGiorno"), leggi("tempoOrario") || "00:00");

    if (quando === null) {
      ui.notifications.warn(game.i18n.localize("CPRX.TempoDataStorta"));
      return;
    }

    const delta = quando - (game.time?.worldTime ?? 0);
    if (delta === 0) return;

    // Indietro si torna, ma vale la pena dirlo: quello che e' gia' successo
    // resta successo, e riavanzando il mese riscatta.
    if (delta < 0) {
      const conferma = await AgentMaster.#chiediConferma(
        game.i18n.localize("CPRX.TempoImposta"),
        game.i18n.localize("CPRX.TempoIndietroTesto")
      );
      if (!conferma) return;
    }

    try {
      await game.time.advance(delta, { [SALTO_MANUALE]: true });
    } catch (errore) {
      console.warn("cprx-agent | data non impostabile:", errore);
      return;
    }

    ui.notifications.info(game.i18n.format("CPRX.TempoImpostata", {
      data: formattaData(istante())
    }));
    this.render();
  }

  /** L'interruttore del canone automatico, dalla console invece che dalle impostazioni. */
  static async #onTempoAuto() {
    await game.settings.set(MODULO, "mesiAuto",
      !(game.settings.get(MODULO, "mesiAuto") !== false));
    this.render();
  }

  /** Sfoglia i mesi: `data-mese` e' lo scarto da adesso, come nell'App. */
  static #onCalMese(event, target) {
    this.stato.mese = Number(target.dataset.mese) || 0;
    if (this.stato.mese === 0) this.stato.giorno = null;
    this.stato.fascicolo = null;
    this.render();
  }

  /** Tocca un giorno: sotto la griglia compaiono i suoi eventi. */
  static #onCalGiorno(event, target) {
    this.stato.giorno = target.dataset.giorno;
    this.stato.fascicolo = null;
    this.render();
  }

  static async #onCalSalva() {
    const leggi = (nome) => (this.element.querySelector(`[name="${nome}"]`)?.value ?? "").trim();
    const titolo = leggi("calTitolo");
    if (!titolo) {
      ui.notifications.warn(game.i18n.localize("CPRX.CampoObbligatorio"));
      return;
    }

    // Il campo e' un `input type="date"`, che parla gia' in `YYYY-MM-DD`:
    // e' la stessa chiave con cui gli eventi si agganciano ai giorni.
    const giorno = leggi("calGiorno");
    if (!daChiaveGiorno(giorno)) {
      ui.notifications.warn(game.i18n.localize("CPRX.TempoDataStorta"));
      return;
    }

    // Chi lo vede: la tendina dice le due cose per esteso. Un evento nuovo
    // nasce privato — un appunto che finisce per sbaglio sul telefono di
    // tutti e' peggio di un evento che il master deve ancora pubblicare.
    const privato = leggi("calVisibilita") !== "tavolo";
    const dati = { titolo, giorno, testo: leggi("calTesto"), privato };
    const voci = calendarioVoci();
    let eraPrivato = true;

    if (this.stato.fascicolo === "nuovo") {
      voci.push({ id: foundry.utils.randomID(), ...dati });
    } else {
      const indice = voci.findIndex(v => v.id === this.stato.fascicolo);
      if (indice >= 0) {
        eraPrivato = !!voci[indice].privato;
        voci[indice] = { ...voci[indice], ...dati };
      }
    }

    await scriviCalendario(voci);

    // Il tavolo lo sa quando un evento diventa suo: appena creato pubblico,
    // o quando un appunto viene reso pubblico. Una correzione a un evento
    // gia' pubblico non squilla di nuovo.
    if (!privato && eraPrivato) {
      const quando = formattaData(daChiaveGiorno(giorno) ?? istante(),
        { weekday: "short", day: "numeric", month: "short" });
      for (const attore of elencoGiocatori()) {
        await segnaAvviso(attore, {
          app: "calendario", icona: APP.calendario.icona, squilla: true,
          titolo: game.i18n.format("CPRX.CalAvvisoNuovo", { titolo }),
          testo: quando
        });
      }
    }
    this.stato.fascicolo = null;
    // La griglia va dove sta l'evento appena salvato: chi lo ha spostato a
    // un altro mese lo deve vedere li', non cercarlo.
    const data = daChiaveGiorno(giorno);
    const ora = istante();
    this.stato.giorno = giorno;
    this.stato.mese = (data.getUTCFullYear() - ora.getUTCFullYear()) * 12
      + (data.getUTCMonth() - ora.getUTCMonth());
    this.render();
  }

  /* --- Incarichi ---------------------------------------------------- */

  /**
   * Avvisa chi ha l'incarico: tutto il tavolo o la scheda a cui e' dato.
   * Un incarico nuovo squilla; un cambio di stato lascia solo la riga nel
   * quadro — chi gioca lo deve sapere, ma non serve suonargli il telefono.
   */
  static async #avvisaIncarico(voce, chiave, { squilla = false, persone = null } = {}) {
    const titolo = game.i18n.format(chiave, {
      titolo: voce.titolo, stato: etichettaStatoIncarico(voce.stato)
    });
    for (const attore of persone ?? destinatariIncarico(voce)) {
      await segnaAvviso(attore, {
        app: "lavori", icona: APP.lavori.icona, squilla,
        titolo, testo: voce.committente ?? ""
      });
    }
  }

  static async #onGigSalva() {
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
      await AgentMaster.#avvisaIncarico(voce, "CPRX.GigAvvisoNuovo", { squilla: true });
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
        await AgentMaster.#avvisaIncarico(voce, "CPRX.GigAvvisoNuovo", { squilla: true, persone: nuovi });
      }
      if ((prima.stato ?? "proposto") !== stato) {
        const vecchi = destinatariIncarico(voce).filter(a => primaIds.has(a.id));
        await AgentMaster.#avvisaIncarico(voce, "CPRX.GigAvvisoStato", { persone: vecchi });
      }
    }
    this.stato.fascicolo = null;
    this.render();
  }

  /** La tendina dello stato su una riga: scrive appena cambia. */
  static async #gigStato(tendina) {
    const stato = tendina.value;
    if (!INCARICO_STATI.includes(stato)) return;
    const voci = incarichiVoci();
    const indice = voci.findIndex(v => v.id === tendina.dataset.gigStato);
    if (indice < 0 || (voci[indice].stato ?? "proposto") === stato) return;
    voci[indice] = { ...voci[indice], stato };
    await scriviIncarichi(voci);
    await AgentMaster.#avvisaIncarico(voci[indice], "CPRX.GigAvvisoStato");
    this.render();
  }

  static async #onGigElimina(event, target) {
    const conferma = await AgentMaster.#chiediConferma(
      game.i18n.localize("CPRX.Elimina"),
      game.i18n.localize("CPRX.ConfermaEliminaTesto")
    );
    if (!conferma) return;
    await scriviIncarichi(incarichiVoci().filter(v => v.id !== target.dataset.id));
    this.stato.fascicolo = null;
    this.render();
  }

  static #onGigFiltro(event, target) {
    this.stato.gigFiltro = target.dataset.filtro;
    this.stato.fascicolo = null;
    this.render();
  }

  static async #onCalElimina(event, target) {
    const conferma = await AgentMaster.#chiediConferma(
      game.i18n.localize("CPRX.Elimina"),
      game.i18n.localize("CPRX.ConfermaEliminaTesto")
    );
    if (!conferma) return;

    await scriviCalendario(calendarioVoci().filter(v => v.id !== target.dataset.id));
    this.stato.fascicolo = null;
    this.render();
  }

  /**
   * Chiude una settimana di downtime: il master scrive l'esito e la voce
   * smette di essere modificabile dal giocatore. Scrive diretto sulla sua
   * scheda — il master la possiede — senza buste ne' client eletti.
   */
  static async #onDtChiudi(event, target) {
    const attore = game.actors.get(target.dataset.attore);
    if (!attore) return;

    const esito = (this.element.querySelector(
      `[name="dtEsito-${target.dataset.id}"]`)?.value ?? "").trim();

    const voci = downtimeDi(attore).map(v => v.id === target.dataset.id
      ? { ...v, stato: "chiuso", esito, chiuso: adesso() }
      : v);

    await scriviDowntime(attore, voci);
    await segnaAvviso(attore, {
      genere: "downtime",
      titolo: game.i18n.localize("CPRX.AvvisoDowntime"),
      testo: esito || game.i18n.localize("CPRX.DtChiusaSenzaEsito")
    });

    Agent.istanze.get(attore.id)?.aggiorna();
    this.render();
  }

  static async #onZigElimina(event, target) {
    const conferma = await AgentMaster.#chiediConferma(
      game.i18n.localize("CPRX.ConfermaEliminaTitolo"),
      game.i18n.localize("CPRX.ConfermaEliminaTesto")
    );
    if (!conferma) return;

    await scriviZigguratDb(zigguratDb().filter(v => v.id !== target.dataset.id));
    this.stato.fascicolo = null;
    this.render();
  }

  /**
   * Spegne un effetto. Il master possiede ogni scheda, quindi scrive
   * diretto — nessuna busta, nessun client eletto.
   */
  static async #onRevocaStato(event, target) {
    const attore = game.actors.get(target.dataset.id);
    const flag = target.dataset.flag;

    // Ziggurat e Big IAAA non sono in elenco di proposito: sono le App
    // comprate, non buff che qualcuno ti stacca.
    if (!attore || !["medscan", "fortify", "watchbox", "brainwasher"].includes(flag)) return;

    try {
      await attore.unsetFlag(MODULO, flag);
      await spegniEffetto(attore, flag);
    } catch (errore) {
      console.error("cprx-agent | stato non revocabile:", errore);
      return;
    }

    ui.notifications.info(game.i18n.format("CPRX.StatiRevocato", { nome: attore.name }));
    Agent.istanze.get(attore.id)?.aggiorna();
    this.render();
  }

  /**
   * Fa scattare WatchBox: il telefono del proprietario squilla e la stanza
   * prende una riga nel registro. La nota, se c'e', e' quello che il
   * proprietario legge — «passi nel corridoio», «la porta si e' aperta».
   */
  static async #onWatchScatta(event, target) {
    const attore = game.actors.get(target.dataset.id);
    if (!attore) return;
    const nota = this.element.querySelector(`[name="watchNota-${attore.id}"]`)?.value ?? "";
    if (!(await scattaWatchbox(attore, nota))) return;
    ui.notifications.info(game.i18n.format("CPRX.WatchScattato", { nome: identita(attore).handle }));
    this.render();
  }

  /** Un guaio di HusTool e' stato sistemato al tavolo. */
  static async #onHusGestito(event, target) {
    const attore = game.actors.get(target.dataset.id);
    const id = target.dataset.voce;
    if (!attore || !id) return;
    const voci = leggiVoci(attore, "hustool").map(v => (v.id === id ? { ...v, gestito: true } : v));
    await scriviVoci(attore, "hustool", voci);
    this.render();
  }

  /**
   * Fa scattare il mese a mano. Il conto sta in `riscuotiMese()`, che ha
   * due chiamanti: questo tasto e il calendario. Il tasto resta anche col
   * canone automatico acceso — un mese si puo' sempre voler far pagare
   * fuori tempo.
   */
  static async #onRiscuotiMese() {
    const conferma = await AgentMaster.#chiediConferma(
      game.i18n.localize("CPRX.CasaRiscuoti"),
      game.i18n.localize("CPRX.CasaRiscuotiTesto")
    );
    if (!conferma) return;

    const esito = await riscuotiMese();
    ui.notifications.info(game.i18n.format("CPRX.CasaRiscosso", esito));
    this.render();
  }

  /** Azzera gli arretrati di uno: ha saldato, o il master ha condonato. */
  static async #onCondona(event, target) {
    const attore = game.actors.get(target.dataset.id);
    if (!attore) return;

    const attuale = attore.getFlag(MODULO, "casa") ?? {};
    await attore.setFlag(MODULO, "casa", { ...attuale, arretrati: 0 });
    Agent.istanze.get(attore.id)?.aggiorna();
    this.render();
  }

  /* --- alloggi e vitto: manuale e homebrew --- */

  /**
   * Cambia il prezzo di una riga. Per una voce del manuale scrive uno
   * scostamento in `canoni` — la tabella in codice non si tocca, cosi'
   * rimettere il prezzo di serie e' togliere una chiave; per una homebrew
   * riscrive nome e costo.
   */
  static async #onCasaSalvaVoce(event, target) {
    const chiave = target.dataset.chiave;
    const elenco = target.dataset.elenco === "vitti" ? "vitti" : "alloggi";
    const riga = target.closest("[data-riga]");
    if (!chiave || !riga) return;

    const costo = Math.max(0, Math.floor(Number(riga.querySelector('[name="costo"]')?.value)));
    if (!Number.isFinite(costo)) {
      ui.notifications.warn(game.i18n.localize("CPRX.BancaImportoNonValido"));
      return;
    }

    const dati = casaExtra();
    const homebrew = dati[elenco].find(v => v.chiave === chiave);

    if (homebrew) {
      const nome = (riga.querySelector('[name="nome"]')?.value ?? "").trim();
      homebrew.nome = nome || homebrew.nome;
      homebrew[elenco === "vitti" ? "costo" : "canone"] = costo;
      await scriviCasaExtra({ [elenco]: dati[elenco] });
    } else {
      await scriviCasaExtra({ canoni: { ...dati.canoni, [chiave]: costo } });
    }

    ridisegnaTutte();
  }

  static async #onCasaEliminaVoce(event, target) {
    const chiave = target.dataset.chiave;
    const elenco = target.dataset.elenco === "vitti" ? "vitti" : "alloggi";
    const dati = casaExtra();

    // Una voce del manuale non si cancella: si rimette il prezzo di serie.
    if (dati[elenco].some(v => v.chiave === chiave)) {
      await scriviCasaExtra({ [elenco]: dati[elenco].filter(v => v.chiave !== chiave) });
    } else {
      const canoni = { ...dati.canoni };
      delete canoni[chiave];
      await scriviCasaExtra({ canoni });
    }

    ridisegnaTutte();
  }

  static async #onCasaAggiungi(event, target) {
    const elenco = target.dataset.elenco === "vitti" ? "vitti" : "alloggi";
    const riga = target.closest("[data-riga]");
    const nome = (riga?.querySelector('[name="nomeNuovo"]')?.value ?? "").trim();
    const costo = Math.max(0, Math.floor(Number(riga?.querySelector('[name="costoNuovo"]')?.value) || 0));

    if (!nome) {
      ui.notifications.warn(game.i18n.localize("CPRX.CasaSenzaNome"));
      return;
    }

    const dati = casaExtra();
    await scriviCasaExtra({
      [elenco]: [...dati[elenco], {
        chiave: `x-${foundry.utils.randomID(8)}`,
        nome,
        [elenco === "vitti" ? "costo" : "canone"]: costo
      }]
    });

    ridisegnaTutte();
  }

  /** Rimette in piedi un Agent bruciato: il master non paga il prezzo. */
  static async #onRiparaDaConsole(event, target) {
    const attore = game.actors.get(target.dataset.id);
    if (!attore) return;

    await attore.unsetFlag(MODULO, "agentDistrutto");
    await attore.setFlag(MODULO, "appInstallate", appPossedute(attore));
    Agent.istanze.get(attore.id)?.aggiorna();
    this.render();
  }

  static async #onFascicoloSalva() {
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
  }

  static async #onFascicoloElimina(event, target) {
    const conferma = await AgentMaster.#chiediConferma(
      game.i18n.localize("CPRX.ConfermaEliminaTitolo"),
      game.i18n.localize("CPRX.ConfermaEliminaTesto")
    );
    if (!conferma) return;

    await scriviSchedario(schedario().filter(v => v.id !== target.dataset.id));
    this.stato.fascicolo = null;
    this.render();
  }

  static async #chiediConferma(titolo, contenuto) {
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

  /**
   * Il master accredita o addebita direttamente: possiede ogni scheda,
   * quindi non serve nessuna busta — scrive e basta, e segna il registro.
   */
  static async #onPaga(event, target) {
    const attore = game.actors.get(target.dataset.id);
    if (!attore) return;

    const riga = target.closest("[data-riga]");
    const importo = Math.floor(Number(riga?.querySelector('[name="importo"]')?.value ?? 0));
    const causale = (riga?.querySelector('[name="causale"]')?.value ?? "").trim();
    const segno = target.dataset.segno === "meno" ? -1 : 1;

    if (!Number.isFinite(importo) || importo <= 0) {
      ui.notifications.warn(game.i18n.localize("CPRX.BancaImportoNonValido"));
      return;
    }

    if (!(await accredita(attore, segno * importo, causale))) {
      ui.notifications.warn(game.i18n.localize("CPRX.BancaNonApplicabile"));
      return;
    }

    await segnaMovimento(attore, {
      id: foundry.utils.randomID(),
      quando: adesso(), mondo: oraMondo(),
      importo: segno * importo,
      causale,
      controparte: game.i18n.localize("CPRX.BancaFixer")
    });

    ui.notifications.info(game.i18n.format("CPRX.BancaFatto", {
      quanto: segno * importo, nome: attore.name
    }));

    Agent.istanze.get(attore.id)?.aggiorna();
    this.render();
  }

  /**
   * «Paga» su una richiesta arrivata al numero libero. Il numero libero
   * non ha soldi suoi: il master accredita chi ha chiesto, scrive la riga
   * nel suo registro e gli risponde nel filo, cosi' il giocatore sa che e'
   * arrivato e da chi.
   */
  static async #onRichiestaPaga(event, target) {
    const voce = richiesteAlMaster().find(v => v.idVoce === target.dataset.richiesta);
    if (!voce) return;
    const attore = game.actors.get(voce.daAttore) ?? attorePerNumero(voce.da);
    const quanto = Math.floor(Number(voce.richiesta.importo));
    if (!attore || !(quanto > 0)) return;

    // Paga e risponde il PNG a cui l'hanno chiesta, non quello attivo.
    const master = identitaMaster(voce._identita);
    const causale = voce.richiesta.causale || game.i18n.localize("CPRX.BancaSenzaCausale");
    if (!(await accredita(attore, quanto, causale))) {
      ui.notifications.warn(game.i18n.localize("CPRX.BancaNonApplicabile"));
      return;
    }
    await segnaMovimento(attore, {
      id: foundry.utils.randomID(),
      quando: adesso(), mondo: oraMondo(),
      importo: quanto,
      causale,
      controparte: master.nome || game.i18n.localize("CPRX.BancaFixer")
    });
    await chiudiRichiestaMaster(voce.idVoce, master.id);

    if (master.numero) {
      await invia({
        tipo: TIPO.SMS,
        testo: game.i18n.format("CPRX.RichiestaPagataTesto", { quanto, causale }),
        da: master.numero,
        a: normalizzaNumero(voce.da),
        daNome: master.nome,
        daAttore: null,
        aAttore: attore,
        daMaster: true,
        anonimo: false
      });
    }

    ui.notifications.info(game.i18n.format("CPRX.BancaFatto", { quanto, nome: attore.name }));
    Agent.istanze.get(attore.id)?.aggiorna();
    this.render();
  }

  /** «Rifiuta»: la richiesta si chiude e non si muove niente. */
  static async #onRichiestaRifiuta(event, target) {
    const voce = richiesteAlMaster().find(v => v.idVoce === target.dataset.richiesta);
    if (voce) await chiudiRichiestaMaster(voce.idVoce, voce._identita);
    this.render();
  }

  static async #onAggiungiGiocatore(event, target) {
    const scelto = this.element.querySelector('[name="candidato"]')?.value || target.dataset.id;
    if (!scelto) return;
    const ids = [...new Set([...elencoGiocatori().map(a => a.id), scelto])];
    await scriviElencoGiocatori(ids);
    this.render();
  }

  static async #onTogliGiocatore(event, target) {
    await scriviElencoGiocatori(elencoGiocatori().map(a => a.id).filter(id => id !== target.dataset.id));
    this.render();
  }

  /**
   * Salva il modulo del PNG: uno nuovo, o nome e numero di quello attivo.
   * Il numero non puo' essere di un personaggio ne' di un altro PNG: due
   * capi con lo stesso numero vorrebbero dire posta consegnata a caso.
   */
  static async #onSalvaIdentita() {
    const nome = (this.element.querySelector('[name="nomeLibero"]')?.value ?? "").trim();
    const numero = normalizzaNumero(this.element.querySelector('[name="numeroLibero"]')?.value ?? "");
    const nuova = !identitaMasterTutte().length || this.stato.identitaModulo === "nuova";
    const attiva = identitaMaster();

    if (!numero) {
      ui.notifications.warn(game.i18n.localize("CPRX.NumeroNonValido"));
      return;
    }
    if (!numeroMasterLibero(numero, nuova ? null : attiva.id)) {
      ui.notifications.warn(game.i18n.localize("CPRX.NumeroGiaPreso"));
      return;
    }

    if (nuova) await aggiungiIdentitaMaster({ nome, numero });
    else await scriviIdentitaMaster({ nome, numero }, attiva.id);

    this.stato.identitaModulo = null;
    AgentMaster.#azzeraPosta(this);
    this.render();
  }

  /**
   * Un numero pescato a caso, che non sia gia' di qualcuno. Riempie il
   * campo e basta: salvare e' il tasto accanto, e un numero cambiato per
   * sbaglio su un PNG in uso vorrebbe dire che i giocatori non lo trovano
   * piu'.
   */
  static #onRigeneraIdentita() {
    const candidato = numeroMasterProposto();
    if (!candidato) {
      ui.notifications.error(game.i18n.localize("CPRX.NumeriEsauriti"));
      return;
    }
    const campo = this.element.querySelector('[name="numeroLibero"]');
    if (campo) campo.value = candidato;
  }

  /** «Nuovo PNG»: il modulo vuoto, con un numero gia' pescato. */
  static #onIdentitaNuova() {
    const apri = this.stato.identitaModulo !== "nuova";
    this.stato.identitaModulo = apri ? "nuova" : null;
    this.stato.identitaProposto = apri ? numeroMasterProposto() : "";
    this.render();
  }

  /** Cambiare PNG chiude tutto quello che era aperto: era la posta di un altro. */
  static async #onIdentitaScegli(event, target) {
    const id = target.dataset.id;
    if (!id) return;
    this.stato.identitaModulo = null;
    AgentMaster.#azzeraPosta(this);
    await attivaIdentitaMaster(id);
    this.render();
  }

  /**
   * Toglie il PNG attivo, con il suo archivio. Le conversazioni sulle
   * schede dei giocatori restano, ma da quel momento il numero non
   * risponde piu'.
   */
  static async #onIdentitaElimina() {
    const master = identitaMaster();
    if (!master.id) return;
    const conferma = await AgentMaster.#chiediConferma(
      game.i18n.localize("CPRX.PngElimina"),
      game.i18n.format("CPRX.PngEliminaTesto", { nome: master.nome || master.numero }));
    if (!conferma) return;
    await eliminaIdentitaMaster(master.id);
    this.stato.identitaModulo = null;
    AgentMaster.#azzeraPosta(this);
    this.render();
  }

  /** La posta aperta appartiene a un PNG: cambiandolo, si torna all'elenco. */
  static #azzeraPosta(finestra) {
    Object.assign(finestra.stato, {
      conversazione: null, postaVista: null, immagine: "",
      mailAperta: null, mailScrivi: false, mailA: null, mailOggetto: "", mailFirma: null
    });
    finestra._scorrimento = 0;
  }

  /** Apre l'Agent vero di un attore: da li' il master scrive come lui. */
  static #onImpersona(event, target) {
    const attore = game.actors.get(target.dataset.id);
    if (attore) Agent.apri(attore);
  }

  /**
   * Il tasto «Invia» della posta, che fa la cosa ovvia. Con un filo aperto
   * risponde li' dentro. Senza, manda a chi e' spuntato (piu' i numeri
   * scritti a mano): a uno solo apre il filo con lui, a piu' persone manda
   * la stessa riga a ognuno in fili separati. Il gruppo, dove si vedono
   * tutti, e' l'altro tasto — e' una scelta, non il comportamento di serie.
   */
  /** Rispondere dentro il filo aperto: e' l'unica cosa che fa questo tasto. */
  static async #onPostaInvia() {
    if (!this.stato.conversazione) return;
    await AgentMaster.#onScriviLibero.call(this);
    await AgentMaster.#segnaFiloLetto(this.stato.conversazione);
  }

  /**
   * Il messaggio nuovo. Uno spuntato: diventa il filo aperto. Piu' d'uno:
   * decide la tendina «come lo ricevono» — ognuno in privato (fili
   * separati, nessuno sa degli altri) o tutti in una chat di gruppo.
   */
  static async #onPostaNuovoInvia() {
    const numeri = this.#destinatariSpuntati();
    if (!numeri.length) {
      ui.notifications.warn(game.i18n.localize("CPRX.PostaNessunSpuntato"));
      return;
    }
    const testo = (this.element.querySelector('[name="testoLibero"]')?.value ?? "").trim();
    if (!testo && !this.stato.immagine) {
      ui.notifications.warn(game.i18n.localize("CPRX.CampoObbligatorio"));
      return;
    }

    if (numeri.length === 1) {
      if (!attorePerNumero(numeri[0])) {
        ui.notifications.warn(game.i18n.format("CPRX.NumeroInesistente", { numero: numeri[0] }));
        return;
      }
      this.stato.conversazione = numeri[0];
      this.stato.postaVista = null;
      return AgentMaster.#onScriviLibero.call(this);
    }

    const modo = this.element.querySelector('[name="postaComeInvio"]')?.value;
    if (modo === "gruppo") return AgentMaster.#onScriviGruppo.call(this);

    await AgentMaster.#onScriviTutti.call(this);
    this.stato.postaVista = null;
    this.render();
  }

  static #onPostaElenco() {
    this.stato.conversazione = null;
    this.stato.postaVista = null;
    this.stato.immagine = "";
    this._scorrimento = 0;
    this.render();
  }

  /** «Modifica»: nome e numero del PNG attivo. */
  static #onIdentitaApri() {
    this.stato.identitaModulo = this.stato.identitaModulo === "modifica" ? null : "modifica";
    this.render();
  }

  /** I messaggi di un filo letti dalla console: spegne il pallino nell'elenco. */
  static async #segnaFiloLetto(chiave) {
    if (!chiave) return;
    const master = identitaMaster();
    await scriviIdentitaMaster({ letti: { ...master.letti, [chiave]: adesso() } });
  }

  /* --- le chiamate del numero libero --- */

  static async #onMasterRispondi() {
    const c = chiamataMaster();
    if (!c?.inArrivo) return;
    // Risponde il PNG che stanno chiamando, anche se non e' quello attivo.
    const master = identitaMaster(c.identita);
    await spedisciChiamata({
      idChiamata: c.idChiamata, stato: "risposta", membri: c.membri,
      da: master.numero, daMaster: true, daNome: master.nome,
      idGruppo: c.idGruppo, nomeGruppo: c.nomeGruppo
    });
    this.aggiorna();
  }

  /** Rifiuta, annulla o riaggancia: dipende da dove sta la chiamata. */
  static async #onMasterRiaggancia() {
    const c = chiamataMaster();
    if (!c) return;
    const master = identitaMaster(c.identita);
    await spedisciChiamata({
      idChiamata: c.idChiamata,
      stato: c.mioStato === "squilla"
        ? (c.inArrivo ? "rifiuto" : "persa")
        : (c.uscente && !c.connesso ? "persa" : "chiusa"),
      membri: c.membri,
      da: master.numero, daMaster: true, daNome: master.nome,
      idGruppo: c.idGruppo, nomeGruppo: c.nomeGruppo,
      durata: durataDa(c.rispostaQuando)
    });
    this.aggiorna();
  }

  /** Il master chiama un giocatore dal numero libero. */
  static async #onMasterChiama(event, target) {
    const master = identitaMaster();
    const numero = normalizzaNumero(target.dataset.numero ?? "");
    if (!master.numero || !numero) return;
    if (chiamataMaster()) {
      ui.notifications.warn(game.i18n.localize("CPRX.MasterGiaInLinea"));
      return;
    }
    if (!attorePerNumero(numero)) {
      ui.notifications.warn(game.i18n.format("CPRX.NumeroInesistente", { numero }));
      return;
    }
    await spedisciChiamata({
      idChiamata: foundry.utils.randomID(), stato: "squilla",
      membri: [master.numero, numero],
      da: master.numero, daMaster: true, daNome: master.nome
    });
    this.aggiorna();
  }

  /* --- la posta di ZPost dal numero libero --- */

  static #onPostaModo(event, target) {
    this.stato.postaModo = target.dataset.modo === "mail" ? "mail" : "sms";
    this._scorrimento = 0;
    this.render();
  }

  static async #onMailApri(event, target) {
    const id = target.dataset.id;
    this.stato.mailAperta = id;
    this.stato.mailScrivi = false;
    this.stato.mailA = null;
    const master = identitaMaster();
    if (id && !master.mailLette.includes(id)) {
      const vive = new Set(master.filo.filter(v => v.tipo === TIPO.EMAIL).map(v => v.idVoce));
      await scriviIdentitaMaster({ mailLette: [...master.mailLette.filter(x => vive.has(x)), id] });
    }
    this.render();
  }

  static #onMailChiudi() {
    Object.assign(this.stato, { mailAperta: null, mailScrivi: false, mailA: null, mailOggetto: "" });
    this.render();
  }

  static #onMailNuova() {
    Object.assign(this.stato, { mailAperta: null, mailScrivi: true, mailA: null, mailOggetto: "" });
    this.render();
  }

  static #onMailRispondi() {
    const mail = identitaMaster().filo
      .find(v => v.tipo === TIPO.EMAIL && v.idVoce === this.stato.mailAperta);
    if (!mail) return;
    Object.assign(this.stato, {
      mailAperta: null, mailScrivi: true,
      mailA: { numero: mail.da, nome: attorePerNumero(mail.da)?.name || mail.daNome || mail.da },
      mailOggetto: oggettoRisposta(mail.oggetto)
    });
    this.render();
  }

  /**
   * Una mail a ognuno degli spuntati, come «Invia» dei messaggi: copie
   * separate, nessuno sa degli altri. La firma e' quella scritta nel campo
   * — «Arasaka · Risorse Umane», «Night City Trust» — ed e' quella che il
   * giocatore legge come mittente; rispondendo, la risposta torna comunque
   * al numero libero.
   */
  static async #onMailInvia() {
    const master = identitaMaster();
    if (!master.numero) {
      ui.notifications.warn(game.i18n.localize("CPRX.IdentitaMancante"));
      return;
    }

    const leggi = (nome) => (this.element.querySelector(`[name="${nome}"]`)?.value ?? "").trim();
    const testo = leggi("mailTesto");
    const oggetto = leggi("mailOggetto");
    const firma = leggi("mailFirma") || master.nome;
    if (!testo) {
      ui.notifications.warn(game.i18n.localize("CPRX.CampoObbligatorio"));
      return;
    }
    this.stato.mailFirma = firma;

    const numeri = this.stato.mailA?.numero
      ? [normalizzaNumero(this.stato.mailA.numero)]
      : this.#destinatariSpuntati();
    if (!numeri.length) {
      ui.notifications.warn(game.i18n.localize("CPRX.PostaNessunSpuntato"));
      return;
    }

    let mandate = 0;
    const spenti = [];
    for (const numero of numeri) {
      const destinatario = attorePerNumero(numero);
      if (!destinatario) { spenti.push(numero); continue; }
      await invia({
        tipo: TIPO.EMAIL,
        da: master.numero,
        a: numero,
        daNome: firma,
        daAttore: null,
        aAttore: destinatario,
        daMaster: true,
        anonimo: false,
        oggetto,
        testo
      });
      mandate += 1;
    }

    if (spenti.length) {
      ui.notifications.warn(game.i18n.format("CPRX.GruppoNumeriSpenti", { numeri: spenti.join(", ") }));
    }
    if (!mandate) return;
    ui.notifications.info(game.i18n.format("CPRX.MailMandate", { quante: mandate }));
    Object.assign(this.stato, { mailScrivi: false, mailA: null, mailOggetto: "" });
    this.render();
  }

  /** Come sul telefono: sparisce dalla console, la copia di chi la riceve resta. */
  static async #onMailCancella(event, target) {
    const id = target.dataset.id;
    if (!id) return;
    const conferma = await AgentMaster.#chiediConferma(
      game.i18n.localize("CPRX.ZpostCancella"),
      game.i18n.localize("CPRX.ZpostCancellaTesto"));
    if (!conferma) return;
    const master = identitaMaster();
    await scriviIdentitaMaster({
      filo: master.filo.filter(v => v.idVoce !== id),
      mailLette: master.mailLette.filter(x => x !== id)
    });
    if (this.stato.mailAperta === id) this.stato.mailAperta = null;
    this.render();
  }

  /** Chiude il filo aperto e torna al modulo per un messaggio nuovo. */
  /**
   * Cancella una conversazione del numero libero. Come sul telefono, sparisce
   * solo da qui: la copia sulla scheda dell'altro resta dov'e'. La chiave e'
   * un numero o `g:<id>` per un gruppo, la stessa forma di `stato.conversazione`.
   */
  static async #onPostaCancella(event, target) {
    const chiave = target.dataset.chiave;
    if (!chiave) return;

    const conferma = await AgentMaster.#chiediConferma(
      game.i18n.localize("CPRX.PostaCancella"),
      game.i18n.localize("CPRX.PostaCancellaTesto")
    );
    if (!conferma) return;

    const master = identitaMaster();
    const mio = normalizzaNumero(master.numero);
    const gruppo = eChiaveGruppo(chiave) ? idGruppoDa(chiave) : null;
    const numero = gruppo ? null : normalizzaNumero(chiave);

    const resta = master.filo.filter(voce => {
      // Cancellare una chat non si porta via la posta con quel numero: le
      // mail stanno nella scheda Mail, e si cancellano da li'.
      if (voce.tipo !== TIPO.SMS && voce.tipo !== TIPO.CHIAMATA) return true;
      if (gruppo) return voce.idGruppo !== gruppo;
      if (voce.idGruppo) return true;
      const altro = normalizzaNumero(voce.da) === mio ? voce.a : voce.da;
      return normalizzaNumero(altro) !== numero;
    });

    await scriviIdentitaMaster({ filo: resta });
    if (this.stato.conversazione === chiave) this.stato.conversazione = null;
    this.render();
  }

  static #onPostaNuovo() {
    this.stato.conversazione = null;
    this.stato.postaVista = "nuovo";
    this.stato.immagine = "";
    this._scorrimento = 0;
    this.render();
  }

  static async #onApriFilo(event, target) {
    // La chiave e' un numero, oppure `g:<id>` se il filo e' un gruppo.
    this.stato.conversazione = target.dataset.chiave ?? target.dataset.numero;
    this.stato.postaVista = null;
    this.stato.immagine = "";
    this.render();
    await AgentMaster.#segnaFiloLetto(this.stato.conversazione);
  }

  /**
   * Manda un'immagine nel filo. Il selettore di file c'e' **solo qui**: il
   * master puo' gia' caricare file ovunque in Foundry, quindi non gli si
   * sta dando niente di nuovo. Dall'Agent di un giocatore non si carica
   * niente, e la regola del progetto resta in piedi dove conta.
   *
   * `FilePicker` e' dichiarata con `class` e vive nell'ambiente lessicale
   * globale: va referenziata nuda e protetta da `typeof`, perche'
   * `globalThis.FilePicker` restituisce `undefined`.
   */
  static async #onMandaImmagine() {
    if (typeof FilePicker === "undefined") {
      ui.notifications.warn(game.i18n.localize("CPRX.ImmagineNonDisponibile"));
      return;
    }

    const scelta = await new Promise((risolvi) => {
      const selettore = new FilePicker({
        type: "image",
        callback: (percorso) => risolvi(percorso),
        close: () => risolvi(null)
      });
      selettore.render(true);
    });
    if (!scelta) return;

    this.stato.immagine = scelta;
    this.render();
  }

  static #onTogliImmagine() {
    this.stato.immagine = "";
    this.render();
  }

  /**
   * Scrive dal numero libero. Non c'e' nessuna scheda dalla parte del
   * mittente: la busta parte con `daMaster`, e il postino ne archivia una
   * copia nell'impostazione di mondo oltre che sulla scheda di chi riceve.
   */
  static async #onScriviLibero() {
    const master = identitaMaster();
    if (!master.numero) {
      ui.notifications.warn(game.i18n.localize("CPRX.IdentitaMancante"));
      return;
    }

    const testo = (this.element.querySelector('[name="testoLibero"]')?.value ?? "").trim();
    const immagine = this.stato.immagine ?? "";
    if (!testo && !immagine) return;

    // Se il filo aperto e' un gruppo, il tasto d'invio scrive li' dentro:
    // e' quello che ci si aspetta da una finestra di conversazione aperta.
    const aperto = this.stato.conversazione;
    if (eChiaveGruppo(aperto)) {
      if (!(await this.#scriviAlGruppoAperto(aperto, testo, immagine))) return;
      this.stato.immagine = "";
      this.render();
      return;
    }

    // L'elenco del tavolo ha la precedenza; il campo libero serve a chi nel
    // tavolo non c'e'; il filo aperto e' l'ultimo ripiego.
    const numero = normalizzaNumero(
      this.element.querySelector('[name="destinatario"]')?.value
      || this.element.querySelector('[name="bersaglio"]')?.value
      || aperto
      || "");
    const destinatario = attorePerNumero(numero);
    if (!destinatario) {
      ui.notifications.warn(game.i18n.format("CPRX.NumeroInesistente", { numero: numero || "—" }));
      return;
    }

    await invia({
      tipo: TIPO.SMS,
      testo,
      immagine,
      da: master.numero,
      a: numero,
      daNome: master.nome,
      daAttore: null,
      aAttore: destinatario,
      daMaster: true,
      // Un numero senza scheda non ha una rubrica dove nascondersi.
      anonimo: false
    });

    this.stato.conversazione = numero;
    this.stato.immagine = "";
    this.render();
  }

  /** I numeri spuntati nell'elenco del tavolo, piu' quelli scritti a mano. */
  #destinatariSpuntati() {
    // Nessun PNG scrive a un altro PNG: sarebbe il master che parla da solo.
    const delMaster = numeriMaster();

    const spuntati = [...this.element.querySelectorAll('[name^="mdest-"]')]
      .filter(c => c.checked)
      .map(c => normalizzaNumero(c.name.slice("mdest-".length)));

    const sciolti = (this.element.querySelector('[name="bersaglio"]')?.value ?? "")
      .split(/[,;\s]+/)
      .map(n => normalizzaNumero(n))
      .filter(Boolean);

    return [...new Set([...spuntati, ...sciolti])].filter(n => n && !delMaster.has(n));
  }

  /**
   * La stessa riga a ognuno, in fili separati: nessuno dei destinatari sa
   * degli altri. E' l'opposto del gruppo, ed e' il motivo per cui sono due
   * tasti e non un'opzione dentro allo stesso.
   */
  static async #onScriviTutti() {
    const master = identitaMaster();
    if (!master.numero) {
      ui.notifications.warn(game.i18n.localize("CPRX.IdentitaMancante"));
      return;
    }

    const testo = (this.element.querySelector('[name="testoLibero"]')?.value ?? "").trim();
    const immagine = this.stato.immagine ?? "";
    if (!testo && !immagine) return;

    const numeri = this.#destinatariSpuntati();
    if (!numeri.length) {
      ui.notifications.warn(game.i18n.localize("CPRX.PostaNessunSpuntato"));
      return;
    }

    let mandati = 0;
    const spenti = [];

    for (const numero of numeri) {
      const destinatario = attorePerNumero(numero);
      if (!destinatario) { spenti.push(numero); continue; }

      await invia({
        tipo: TIPO.SMS,
        testo,
        immagine,
        da: master.numero,
        a: numero,
        daNome: master.nome,
        daAttore: null,
        aAttore: destinatario,
        daMaster: true,
        anonimo: false
      });
      mandati += 1;
    }

    if (spenti.length) {
      ui.notifications.warn(game.i18n.format("CPRX.GruppoNumeriSpenti",
        { numeri: spenti.join(", ") }));
    }
    if (mandati) {
      ui.notifications.info(game.i18n.format("CPRX.PostaMandatiSeparati", { quanti: mandati }));
    }

    this.stato.immagine = "";
    this.render();
  }

  /**
   * Un filo solo con dentro tutti, il master compreso: si vedono fra loro e
   * rispondono a tutti. Il gruppo nasce con la prima riga — non c'e' nessun
   * registro dei gruppi da creare prima.
   */
  static async #onScriviGruppo() {
    const master = identitaMaster();
    if (!master.numero) {
      ui.notifications.warn(game.i18n.localize("CPRX.IdentitaMancante"));
      return;
    }

    const testo = (this.element.querySelector('[name="testoLibero"]')?.value ?? "").trim();
    const immagine = this.stato.immagine ?? "";
    if (!testo && !immagine) return;

    const numeri = this.#destinatariSpuntati();
    if (numeri.length < 2) {
      ui.notifications.warn(game.i18n.localize("CPRX.GruppoPochiMembri"));
      return;
    }

    const nome = (this.element.querySelector('[name="gruppoNomeMaster"]')?.value ?? "").trim();
    const idGruppo = foundry.utils.randomID();
    const mio = normalizzaNumero(master.numero);

    const fatto = await spedisciAlGruppo({
      idGruppo,
      nomeGruppo: nome,
      membri: [mio, ...numeri],
      testo,
      immagine,
      da: mio,
      daNome: master.nome,
      daMaster: true
    });
    if (!fatto) return;

    this.stato.conversazione = chiaveGruppo(idGruppo);
    this.stato.postaVista = null;
    this.stato.gruppoNome = "";
    this.stato.immagine = "";
    this.render();
  }

  /** Scrive dentro un gruppo gia' aperto nella colonna dei fili. */
  async #scriviAlGruppoAperto(chiave, testo, immagine) {
    const master = identitaMaster();
    const idGruppo = idGruppoDa(chiave);

    // I membri sono quelli dell'ultima voce del gruppo nell'archivio del
    // numero libero: e' li' che il postino tiene la copia del master.
    const voci = master.filo.filter(v => v.idGruppo === idGruppo);
    const ultima = voci[voci.length - 1];
    if (!ultima) return false;

    return spedisciAlGruppo({
      idGruppo,
      nomeGruppo: ultima.nomeGruppo ?? "",
      membri: membriDi(ultima),
      testo,
      immagine,
      da: normalizzaNumero(master.numero),
      daNome: master.nome,
      daMaster: true
    });
  }
}

