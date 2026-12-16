/**
 * La finestra dell'Agent: la classe `Agent`, una vista per App.
 *
 * Uno dei pezzi di `agent.js`: vedi «Struttura» in CLAUDE.md.
 */

import {
  APP, APP_ACQUISTABILI, ApplicationV2, HandlebarsApplicationMixin, MODULO,
  PAGINE_HOME, SFONDI, TEMI, TIPO, accredita, davanti, esc, formattaNota, paga,
  percorsoSfondo, sfondoDi, spuntaNota, spunteNota, testoNota, trovaEddies
} from "./comune.js";
import {
  ESITO_CHIAMATA, annuncia, applicaTemaA, assegnaNumero, attorePerNumero,
  cancellaMail, chiamataCorrente, chiamatePerse, chiamateRecenti,
  chiaveGruppo, chiudiRichiesta, conversazioni, conversazioniSms,
  eChiaveGruppo, eRichiesta, elencoGiocatori, etichettaCoperta,
  etichettaQuando, filo, giornoDi, idGruppoDa, identitaPerNumero, iniziali,
  invia, limiteFilo, membriDi, messaggiNonLetti, momento, momentoTesto,
  movimenti, nascondoCon, nomeGruppoPredefinito, nomePerNumero,
  normalizzaNumero, numeriCoperti, numeroDi, oggettoRisposta, oggiGioco,
  oraDi, postaLette, postaNonLetta, richiesteAperte, richiesteChiuse,
  scadenzeDelMese, schedario, segnaLetta, segnaMovimento, segnaPostaLetta,
  sfidaAperta, spedisciAlGruppo, spedisciChiamata, traffico, vedoInChiaro
} from "./rete.js";
import {
  AREE_CORP, ATTIVITA, GIORNI_INIZIALI, LIVELLI_REP, LIVELLO_CORP_MASSIMO,
  QG_COSTO, QG_MIGLIORIE, QG_PROPOSTE_MASSIME, SETUP_PASSI, agentDistrutto,
  alloggi, appDiSerieVisibile, avvisiDi, bonusSostegno, calendarioPubblico,
  chiaveGiorno, corpArchivio, daChiaveGiorno, datiBackup, downtimeDi,
  eCorporativo, etichettaCasa, etichettaSettimana, etichettaStatoIncarico,
  formattaData, grigliaMese, haAgentInterno, handleSuggeriti, identita,
  importaAgent, incarichiPer, istante, livelloRep, nomeAppPer, numeroCarta,
  opQg, potenziamentiMassimi, preparaBackup, proposteQg, puoAvereAgent,
  repPubblica, ripristinaAgent, salutoCon, scadenzaCarta, scriviDowntime,
  secondiAlMeseProssimo, serialeDi, settimanaDellAnno, settimanaDiGioco,
  setupFatto, statistica, statoCasa, statoCorp, statoQg, testoRegistroQg,
  tiroCpr, trovaReputazione, vitti
} from "./personaggio.js";
import {
  APP_DI_SERIE, BD_FILTRI, BD_GENERI, BRAINWASHER_GIORNI, ELO_ABBONAMENTO,
  ELO_ABILITA, ELO_ARMERIA, ELO_CREAZIONE, ELO_GP_PER_EB, ELO_INCANTESIMI,
  ELO_INCANTESIMI_NOTI, ELO_LUOGHI, ELO_PACCHI_GP, ELO_PIETRA_PREZZO,
  ELO_PIETRE_PACCO, ELO_RANGHI_STAT, ELO_RANGO_MAX, ELO_SERVER, ELO_STAT,
  COPERTURE, ELO_TASSA_MORTE, ELO_TITOLI, ELO_VALORE_RANGO_10, FORTIFY_SCANSIONE, FORTIFY_STORICO_MASSIMO,
  GARDEN_CARATTERI, HUSTOOL_DURATA, HUSTOOL_PAGA, IAAA_BONUS_BASE, offerteHustool,
  IAAA_BONUS_GRANDE, MEDSCAN_LIVELLI, NOMI_ARCHIVISTICA, NOMI_ELETTRONICA,
  NOMI_ESPERTO_LOCALE, NOMI_RESISTERE, ORDINE_TIPI, PATCHPRO_SCHEDE,
  QUALITA_AGENT, ROACH_ATTESA, ROACH_TRAGUARDO, SENTINEL_RIAVVIO,
  WATCHBOX_LATO, WATCHBOX_MAPPATURA, WATCHBOX_VD_FURTIVITA, ZIGGURAT_BONUS,
  ZIGGURAT_CATEGORIE, abbonatoTrauma, accendiEffetto, appInstallate,
  appPossedute, arenaBilancio, arenaStorico, assePerCategoria, avanzaTempo,
  avanzamentoCatalogo, bdArchivio, bonusArchivistica, bozzePatch,
  brainwasherOggiFatta, catalogo, catalogoPronto, contaPuntateRoach,
  corsaRoachAttiva, corseRoach, eloAbbonamentoIncluso, eloAbilitaAttuali,
  eloEvolvi, eloHaMagia, eloNomePietra, eloPf, eloRango, eloSali,
  eloScelteSalita, eloStatAttuali, eloTiraIncantesimi, eloTitolo,
  aggiungiRecente, cercaCitinet, VD_LIVELLI, telemetriaIaaa,
  eloValidaCreazione, etichettaTipo, faseCorsaRoach, gardenPatch, genereBd,
  gladiatoreDi, handleSocial, interoFra, inviaRoach, leggiVoci, leggibile,
  mandaGarden, ondaBd, oraMondo, pistaRoach, posizioniRoach, prezzoDi,
  puntateRoach, risolviDuello, schedaArena, scriviVoci, spegniEffetto,
  statoBigIaaa, statoBraindance, statoBrainwasher, statoElflines,
  statoFortify, statoMedscan, statoRoach, statoSentinel, statoWatchbox,
  statoZiggurat, tintaAvatar, ultimaCorsaRoach, vdBd, zigguratDb
} from "./meccaniche.js";
/* ------------------------------------------------------------------ */
/* La finestra                                                          */
/* ------------------------------------------------------------------ */

/** I campi che un ridisegno da fuori non deve toccare: non contengono testo. */
export const CAMPI_NON_CONSERVATI = new Set(["checkbox", "radio", "hidden", "file", "button", "submit", "range", "color"]);

/** Quanto resta giu' la striscia prima di ritirarsi da sola. */
const STRISCIA_DURATA = 6000;

export class Agent extends HandlebarsApplicationMixin(ApplicationV2) {

  constructor(attore, opzioni = {}) {
    super(opzioni);
    this.attore = attore;
    this.stato = { app: null, modifica: null };
    this._scorrimento = 0;
    // La pagina della home sta sull'istanza, non in `stato`: entrare in
    // un'App e tornare indietro deve riportarti dov'eri.
    this._pagina = 0;
    // A che punto sei della prima accensione. Anche questo e' dove sei
    // adesso, non un dato del personaggio: quello che scegli si salva subito.
    this._setupPasso = 0;
  }

  /**
   * **La finestra non ha cornice.** Il telefono e' disegnato dentro — scocca,
   * tacca, tasti laterali — e due cornici una dentro l'altra erano il motivo
   * per cui il corpo del telefono non era mai stato portato dal mockup.
   *
   * Il prezzo e' che trascinamento e chiusura non ce li da' piu' Foundry: il
   * manico e' la targhetta (`data-manico`, `#agganciaTrascinamento()`) e la
   * chiusura e' il suo tasto, che usa l'azione `close` di ApplicationV2 —
   * quella funziona anche senza cornice.
   *
   * Niente `resizable`: la maniglia sta sulla cornice, e comunque un telefono
   * ha la sua misura.
   */
  static DEFAULT_OPTIONS = {
    classes: ["cprx", "cprx-agent", "cprx-agent-telefono"],
    tag: "div",
    window: {
      frame: false,
      positioned: true,
      title: "CPRX.TitoloAgent",
      icon: "fa-solid fa-mobile-screen-button"
    },
    position: { width: 400, height: 720 },
    actions: {
      apriApp: Agent.#onApriApp,
      home: Agent.#onHome,
      pagina: Agent.#onPagina,
      nuovo: Agent.#onNuovo,
      modifica: Agent.#onModifica,
      elimina: Agent.#onElimina,
      salva: Agent.#onSalva,
      annulla: Agent.#onAnnulla,
      // Le note: si aprono per leggerle, e le caselle si spuntano da li'
      notaApri: Agent.#onNotaApri,
      notaChiudi: Agent.#onNotaChiudi,
      notaSpunta: Agent.#onNotaSpunta,
      scegliTema: Agent.#onScegliTema,
      salvaPreferenze: Agent.#onSalvaPreferenze,
      impSezione: Agent.#onImpSezione,
      impLeva: Agent.#onImpLeva,
      impNascondi: Agent.#onImpNascondi,
      // Prima accensione
      setupAvanti: Agent.#onSetupAvanti,
      setupHandle: Agent.#onSetupHandle,
      setupIndietro: Agent.#onSetupIndietro,
      ripristina: Agent.#onRipristina,
      agentEsporta: Agent.#onAgentEsporta,
      agentImporta: Agent.#onAgentImporta,
      // Corp Link
      corpScheda: Agent.#onCorpScheda,
      commuta: Agent.#onCommuta,
      sblocca: Agent.#onSblocca,
      blocca: Agent.#onBlocca,
      bancaInvia: Agent.#onBancaInvia,
      casaScegli: Agent.#onCasaScegli,
      casaPaga: Agent.#onCasaPaga,
      qgProponi: Agent.#onQgProponi,
      qgRitira: Agent.#onQgRitira,
      qgNelQg: Agent.#onQgNelQg,
      // Calendario e downtime
      calMese: Agent.#onCalMese,
      calGiorno: Agent.#onCalGiorno,
      dtApri: Agent.#onDtApri,
      dtSalva: Agent.#onDtSalva,
      dtAnnulla: Agent.#onDtAnnulla,
      dtRitira: Agent.#onDtRitira,
      // Vetrina
      scegliCategoria: Agent.#onScegliCategoria,
      scegliSotto: Agent.#onScegliSotto,
      cerca: Agent.#onCerca,
      abbordabili: Agent.#onAbbordabili,
      compra: Agent.#onCompra,
      // App Store
      compraApp: Agent.#onCompraApp,
      installaApp: Agent.#onInstallaApp,
      disinstallaApp: Agent.#onDisinstallaApp,
      // Rete
      apriConversazione: Agent.#onApriConversazione,
      inviaSms: Agent.#onInviaSms,
      cifra: Agent.#onCifra,
      cancellaCifra: Agent.#onCancellaCifra,
      chiama: Agent.#onChiama,
      gruppoChiama: Agent.#onGruppoChiama,
      rispondiChiamata: Agent.#onRispondiChiamata,
      chiudiChiamata: Agent.#onChiudiChiamata,
      chiamataAggiungi: Agent.#onChiamataAggiungi,
      chiamataInvita: Agent.#onChiamataInvita,
      chiamataSfondo: Agent.#onChiamataSfondo,
      chiamataApri: Agent.#onChiamataApri,
      salvaContatto: Agent.#onSalvaContatto,
      cancellaChat: Agent.#onCancellaChat,
      rigeneraNumero: Agent.#onRigeneraNumero,
      // Phone
      telefonoScheda: Agent.#onTelefonoScheda,
      filtroMsg: Agent.#onFiltroMsg,
      compositore: Agent.#onCompositore,
      filtroGig: Agent.#onFiltroGig,
      filtroBanca: Agent.#onFiltroBanca,
      fasciaStore: Agent.#onFasciaStore,
      bancaPannello: Agent.#onBancaPannello,
      bancaPagaRichiesta: Agent.#onBancaPagaRichiesta,
      bancaIgnoraRichiesta: Agent.#onBancaIgnoraRichiesta,
      bancaRichiedi: Agent.#onBancaRichiedi,
      sfondo: Agent.#onSfondo,
      apriContatto: Agent.#onApriContatto,
      chiudiContatto: Agent.#onChiudiContatto,
      contattoPreferito: Agent.#onPreferito,
      // Gruppi
      gruppoNuovo: Agent.#onGruppoNuovo,
      gruppoCrea: Agent.#onGruppoCrea,
      gruppoAnnulla: Agent.#onGruppoAnnulla,
      gruppoEsci: Agent.#onGruppoEsci,
      // Agent distrutto
      riparaAgent: Agent.#onRiparaAgent,
      // Digital Gladiator
      sfida: Agent.#onSfida,
      accettaSfida: Agent.#onAccettaSfida,
      rifiutaSfida: Agent.#onRifiutaSfida,
      gladiatoreScegli: Agent.#onGladiatoreScegli,
      gladiatoreApri: Agent.#onGladiatoreApri,
      // 4Tify
      fortifyScandisci: Agent.#onFortifyScandisci,
      fortifyUsa: Agent.#onFortifyUsa,
      fortifyCopertura: Agent.#onFortifyCopertura,
      alexScorciatoia: Agent.#onAlexScorciatoia,
      alexAzzera: Agent.#onAlexAzzera,
      fortifyScarta: Agent.#onFortifyScarta,
      // NCPD
      schedaApri: Agent.#onSchedaApri,
      schedaAnnulla: Agent.#onSchedaAnnulla,
      // MedScan
      medscanRichiedi: Agent.#onMedscanRichiedi,
      // Ziggurat
      zigguratSalva: Agent.#onZigguratSalva,
      zigguratConsulta: Agent.#onZigguratConsulta,
      zigguratCategoria: Agent.#onZigguratCategoria,
      zigguratCerca: Agent.#onZigguratCerca,
      // Le App del DLC «Tutto sugli Agent»
      alexCerca: Agent.#onAlexCerca,
      alexTira: Agent.#onAlexTira,
      zpostLinguetta: Agent.#onZpostLinguetta,
      zpostApri: Agent.#onZpostApri,
      zpostChiudi: Agent.#onZpostChiudi,
      zpostRispondi: Agent.#onZpostRispondi,
      zpostInvia: Agent.#onZpostInvia,
      zpostNuova: Agent.#onZpostNuova,
      zpostInoltra: Agent.#onZpostInoltra,
      zpostCancella: Agent.#onZpostCancella,
      gardenPubblica: Agent.#onGardenPubblica,
      gardenCuore: Agent.#onGardenCuore,
      gardenFeed: Agent.#onGardenFeed,
      gardenApri: Agent.#onGardenApri,
      gardenScrivi: Agent.#onGardenScrivi,
      gardenCommenta: Agent.#onGardenCommenta,
      gardenCancella: Agent.#onGardenCancella,
      gardenCancellaCommento: Agent.#onGardenCancellaCommento,
      trasfA: Agent.#onTrasfA,
      medscanLivello: Agent.#onMedscanLivello,
      gladiatoreCambia: Agent.#onGladiatoreCambia,
      medscanPer: Agent.#onMedscanPer,
      trasfNumero: Agent.#onTrasfNumero,
      trasfImporto: Agent.#onTrasfImporto,
      bangInvia: Agent.#onBangInvia,
      husLavoretto: Agent.#onHustoolLavoretto,
      roachApri: Agent.#onRoachApri,
      roachPunta: Agent.#onRoachPunta,
      watchAvvia: Agent.#onWatchboxAvvia,
      watchSpegni: Agent.#onWatchboxSpegni,
      bwSessione: Agent.#onBrainwasherSessione,
      bwChiudi: Agent.#onBrainwasherChiudi,
      eloScheda: Agent.#onEloScheda,
      eloNuovo: Agent.#onEloNuovo,
      eloModifica: Agent.#onEloModifica,
      eloAnnulla: Agent.#onEloAnnulla,
      eloCrea: Agent.#onEloCrea,
      eloSalva: Agent.#onEloSalva,
      eloElimina: Agent.#onEloElimina,
      eloSaliApri: Agent.#onEloSaliApri,
      eloSali: Agent.#onEloSali,
      eloScendi: Agent.#onEloScendi,
      eloPf: Agent.#onEloPf,
      eloMorte: Agent.#onEloMorte,
      eloGuarisci: Agent.#onEloGuarisci,
      eloOro: Agent.#onEloOro,
      eloCompraGp: Agent.#onEloCompraGp,
      eloCompra: Agent.#onEloCompra,
      eloTogli: Agent.#onEloTogli,
      eloAbbonamento: Agent.#onEloAbbonamento,
      eloPietre: Agent.#onEloPietre,
      eloBreccia: Agent.#onEloBreccia,
      eloSintonizza: Agent.#onEloSintonizza,
      eloMagiaModo: Agent.#onEloMagiaModo,
      eloPotenzia: Agent.#onEloPotenzia,
      eloEvolvi: Agent.#onEloEvolvi,
      eloCorrotta: Agent.#onEloCorrotta,
      iaaaCommuta: Agent.#onIaaaCommuta,
      sentQualita: Agent.#onSentQualita,
      sentScansiona: Agent.#onSentScansiona,
      sentRiavvia: Agent.#onSentRiavvia,
      patchScheda: Agent.#onPatchScheda,
      patchBozza: Agent.#onPatchBozza,
      patchElimina: Agent.#onPatchElimina,
      patchPubblica: Agent.#onPatchPubblica,
      patchModifica: Agent.#onPatchModifica,
      patchApriGarden: Agent.#onPatchApriGarden,
      bdScegli: Agent.#onBdScegli,
      bdSalta: Agent.#onBdSalta,
      bdFiltro: Agent.#onBdFiltro,
      bdRiproduci: Agent.#onBdRiproduci,
      bannerApri: Agent.#onBannerApri,
      bannerChiudi: Agent.#onBannerChiudi
    }
  };

  static PARTS = { schermo: { template: `modules/${MODULO}/templates/agent.hbs` } };

  static istanze = new Map();

  static apri(attore) {
    if (!attore) {
      ui.notifications.warn(game.i18n.localize("CPRX.NessunAttore"));
      return null;
    }

    // Ultima guardia: i tasti spariscono da soli, ma da macro o dal menu
    // contestuale si arriva comunque qui.
    if (!puoAvereAgent(attore)) {
      ui.notifications.warn(game.i18n.format("CPRX.SenzaAgent", { nome: attore.name }));
      return null;
    }
    let finestra = Agent.istanze.get(attore.id);
    if (!finestra) {
      finestra = new Agent(attore, { id: `cprx-agent-${attore.id}` });
      Agent.istanze.set(attore.id, finestra);
    }
    // Davanti a tutto, anche se era gia' aperto: aperto dalla scheda del
    // personaggio finiva sotto la scheda stessa, e sembrava non aperto.
    davanti(finestra.render(true), finestra);

    // Un Agent senza numero non e' raggiungibile: glielo si da' qui, alla
    // prima apertura, invece di scrivere su tutte le schede del mondo.
    if (attore.isOwner && !numeroDi(attore)) {
      assegnaNumero(attore).then(() => finestra.render());
    }
    return finestra;
  }

  get title() {
    return `${game.i18n.localize("CPRX.TitoloAgent")} — ${this.attore?.name ?? ""}`;
  }

  get puoScrivere() {
    return this.attore?.isOwner === true;
  }

  /** Come l'Agent chiama il proprietario nel messaggio di bentornato. */
  get appellativo() {
    const chi = identita(this.attore);
    return salutoCon(this.attore) === "nome" ? chi.nome : chi.handle;
  }

  /* ---------------------------------------------------------------- */
  /* Contesto                                                          */
  /* ---------------------------------------------------------------- */

  async _prepareContext(options) {
    const base = {
      nomeAttore: this.attore?.name ?? "",
      immagine: this.attore?.img ?? "",
      puoScrivere: this.puoScrivere,
      numeroMio: numeroDi(this.attore),
      eGm: game.user.isGM,
      scanlines: game.settings.get(MODULO, "scanlines") !== false,
      // Serve alla spia nella barra di stato, che sta fuori da ogni vista:
      // va in `base`, altrimenti l'interruttore risulta sempre spento.
      gps: !!this.attore?.getFlag(MODULO, "gps"),
      // Marca la scocca con l'App aperta: e' l'aggancio da cui ognuna
      // prende la propria tinta.
      appCorrente: this.stato.app ?? "home",
      bentornato: game.i18n.format("CPRX.Bentornato", { nome: this.appellativo }),
      // Sulla targhetta, dove la cornice di Foundry avrebbe messo il titolo.
      nomeAttore: this.attore?.name ?? "",
      // Lo sfondo si vede sulla home **e** sul vetro di blocco, che sono due
      // viste diverse: come la barra di stato, sta nel contesto comune.
      sfondo: percorsoSfondo(sfondoDi(this.attore)),
      ...this.#contestoDock()
    };

    // Un Agent bruciato non fa altro: la schermata di guasto copre tutto.
    if (agentDistrutto(this.attore)) return { ...base, ...this.#contestoDistrutto() };

    // Un telefono che squilla ha la precedenza su qualunque cosa tu stia
    // facendo, vetro di blocco compreso: si risponde senza sbloccare.
    //
    // A meno che la chiamata non sia stata mandata in secondo piano: allora
    // resta aperta, ma il telefono torna usabile e di lei resta la striscia
    // in cima. Il permesso vale **solo** per una chiamata gia' risposta —
    // uno squillo in arrivo prende sempre lo schermo.
    const chiamata = chiamataCorrente(this.attore);
    const inSfondo = !!chiamata
      && this._chiamataSfondo === chiamata.idChiamata
      && chiamata.connesso;

    if (chiamata && !inSfondo) return { ...base, ...this.#contestoChiamata(chiamata) };
    if (inSfondo) Object.assign(base, this.#contestoBarraChiamata(chiamata));
    // La chiamata e' finita: la striscia non deve sopravviverle.
    if (!chiamata && this._chiamataSfondo) this._chiamataSfondo = null;

    // Un Agent mai configurato non ha niente da mostrare: prima si accende.
    // Sta **dopo** la chiamata e prima del vetro di blocco — un telefono che
    // squilla si risponde comunque, ma un telefono nuovo non ha un vetro di
    // blocco da alzare finche' non sa di chi e'.
    //
    // Il vincolo e' `puoScrivere`: chi non possiede la scheda non puo'
    // rispondere alle domande, e gli si mostra il telefono com'e'.
    if (!setupFatto(this.attore) && this.puoScrivere) {
      return { ...base, ...this.#contestoSetup() };
    }

    // Il vetro di blocco copre tutto il resto finche' non arriva l'impronta.
    if (!this._sbloccato) return { ...base, ...this.#contestoBlocco() };

    // La striscia di notifica. Sta qui e non in `base` di proposito: le
    // quattro viste che coprono tutto lo schermo — guasto, chiamata, setup,
    // vetro di blocco — sono gia' uscite, e cosi' non serve spegnerla in
    // ognuna passando `banner: null`, che e' il trucco che il dock deve
    // usare perche' lui in `base` ci sta davvero.
    Object.assign(base, this.#contestoBanner());

    switch (this.stato.app) {
      case null:
      case undefined:
        return { ...base, ...this.#contestoHome() };
      case "impostazioni":
        return { ...base, ...this.#contestoImpostazioni() };
      case "negozio":
        return { ...base, ...(await this.#contestoNegozio()) };
      case "appstore":
        return { ...base, ...this.#contestoAppStore() };
      case "messaggi":
        if (this.stato.nuovoGruppo) return { ...base, ...this.#contestoNuovoGruppo() };
        return this.stato.conversazione
          ? { ...base, ...this.#contestoConversazione(this.stato.conversazione) }
          : { ...base, ...this.#contestoMessaggi() };
      case "telefono":
        return { ...base, ...this.#contestoTelefono() };
      case "banca":
        return { ...base, ...this.#contestoBanca() };
      case "casa":
        return { ...base, ...this.#contestoCasa() };
      case "qg":
        return { ...base, ...this.#contestoQg() };
      case "calendario":
        return { ...base, ...this.#contestoCalendario() };
    }

    // App acquistata e installata.
    if (APP_ACQUISTABILI[this.stato.app]) {
      const vista = APP_ACQUISTABILI[this.stato.app].vista;
      const costruttori = {
        gladiator: () => this.#contestoGladiator(),
        fortify: () => this.#contestoFortify(),
        ncpd: () => this.#contestoNcpd(),
        medscan: () => this.#contestoMedscan(),
        ziggurat: () => this.#contestoZiggurat(),
        reputazione: () => this.#contestoReputazione(),
        alex: () => this.#contestoAlex(),
        zpost: () => this.#contestoZpost(),
        garden: () => this.#contestoGarden(),
        bangme: () => this.#contestoBangme(),
        hustool: () => this.#contestoHustool(),
        roachrace: () => this.#contestoRoach(),
        watchbox: () => this.#contestoWatchbox(),
        brainwasher: () => this.#contestoBrainwasher(),
        elflines: () => this.#contestoElflines(),
        bigiaaa: () => this.#contestoBigIaaa(),
        sentinel: () => this.#contestoSentinel(),
        patchpro: () => this.#contestoPatchpro(),
        braindance: () => this.#contestoBraindance(),
        corp: () => this.#contestoCorp()
      };
      if (costruttori[vista]) {
        return { ...base, ...this.#intestazioneApp(this.stato.app), ...costruttori[vista]() };
      }
      return { ...base, ...this.#contestoAppInstallata(this.stato.app) };
    }

    const def = APP[this.stato.app];
    if (!def) return { ...base, ...this.#contestoHome() };

    const voci = leggiVoci(this.attore, this.stato.app);
    if (this.stato.modifica) return { ...base, ...this.#contestoModulo(def, voci) };
    // Una nota aperta si legge formattata; se nel frattempo e' sparita
    // (cancellata da un'altra finestra) si torna all'elenco.
    if (def.formatta && this.stato.notaAperta) {
      const nota = voci.find(v => v.id === this.stato.notaAperta);
      if (nota) return { ...base, ...this.#contestoNota(def, nota) };
      this.stato.notaAperta = null;
    }
    // I lavori hanno una schermata loro: committente, avanzamento e paga
    // sono tre cose che l'elenco generico appiattirebbe in una riga sola.
    if (this.stato.app === "lavori") return { ...base, ...this.#contestoLavori(def, voci) };
    return { ...base, ...this.#contestoElenco(def, voci) };
  }

  /**
   * Il dock: quattro tessere fisse sotto lo schermo. E' l'ultimo pezzo del
   * mockup che mancava, e su un telefono e' la cosa che si usa di piu'.
   *
   * Sta nel contesto comune perche' si rende fuori da ogni vista: la stessa
   * regola della barra di stato.
   */
  #contestoDock() {
    const app = this.stato.app;
    const scheda = this.stato.telefonoScheda;

    return {
      // Il dock e' la scrivania del telefono: sul vetro di blocco e dentro
      // una chiamata non c'e', perche' li' non c'e' niente da aprire.
      dock: [
        {
          app: "telefono", icona: APP.telefono.icona,
          etichetta: game.i18n.localize("CPRX.AppTelefono"),
          attiva: app === "telefono" && scheda !== "contatti",
          conteggio: chiamatePerse(this.attore)
        },
        {
          app: "messaggi", icona: APP.messaggi.icona,
          etichetta: game.i18n.localize("CPRX.AppMessaggi"),
          attiva: app === "messaggi",
          conteggio: messaggiNonLetti(this.attore)
        },
        {
          // La rubrica nel dock non ci sta: sta dentro Phone, a un tocco di
          // distanza. Qui ci va la Banca, che invece si apre di continuo.
          app: "banca", icona: APP.banca.icona,
          etichetta: game.i18n.localize("CPRX.AppBanca"),
          attiva: app === "banca",
          conteggio: richiesteAperte(this.attore).length
        },
        {
          app: "lavori", icona: APP.lavori.icona,
          etichetta: game.i18n.localize("CPRX.AppLavori"),
          attiva: app === "lavori"
        }
      ]
    };
  }

  #contestoHome() {
    // I lavori aperti sono i propri piu' quelli che il master ha dato a te
    // o a tutto il tavolo: per chi gioca sono tutti e due «cose da fare».
    const lavori = [...leggiVoci(this.attore, "lavori"), ...incarichiPer(this.attore)];
    const attivi = lavori.filter(l => (l.stato ?? "proposto") === "proposto" || l.stato === "corso");

    const installate = appInstallate(this.attore)
      .filter(chiave => APP_ACQUISTABILI[chiave])
      .map(chiave => ({
        chiave,
        icona: APP_ACQUISTABILI[chiave].icona,
        // Corp Link porta il nome della Corporazione: sulla griglia di un
        // dipendente Arasaka l'icona dice «Arasaka». Il nome del prodotto
        // resta in vetrina, che e' l'unico posto dove lo compri.
        etichetta: nomeAppPer(this.attore, chiave),
        // Le App comprate non contavano niente: una mail nuova non lasciava
        // traccia sull'icona di ZPost.
        conteggio: chiave === "zpost" ? postaNonLetta(this.attore).length : 0
      }));

    const pagina = Math.min(PAGINE_HOME - 1, Math.max(0, this._pagina ?? 0));
    const ora = (voce) => oraDi(momento(voce));

    return {
      vistaHome: true,
      // Lo sfondo si vede qui e sul vetro di blocco, e in nessun altro posto.
      sfondoVisibile: !!percorsoSfondo(sfondoDi(this.attore)),

      /* --- scorrimento delle tre pagine --- */
      pagina,
      paginaQuadro: pagina === 0,
      paginaApp: pagina === 1,
      paginaSistema: pagina === 2,
      pista: `translateX(-${pagina * (100 / PAGINE_HOME)}%)`,
      pagine: Array.from({ length: PAGINE_HOME }, (_, i) => ({ indice: i, attiva: i === pagina })),

      /* --- pagina 0: quadro e scheda del dispositivo --- */
      dataLunga: formattaData(istante(),
        { weekday: "short", day: "2-digit", month: "short" }).toUpperCase(),
      handle: this.appellativo,
      nomeSotto: salutoCon(this.attore) === "nome"
        ? identita(this.attore).handle
        : identita(this.attore).nome,
      ...this.#contestoDispositivo(attivi.length),
      ...this.#contestoNotifiche(ora),
      nonLetti: messaggiNonLetti(this.attore),

      /* --- pagina 1: applicazioni --- */
      // Un'App con `dentro` non ha una casella sua: ci si arriva da un'altra.
      app: Object.entries(APP).filter(([chiave, def]) => appDiSerieVisibile(chiave, def)).map(([chiave, def]) => ({
        chiave,
        icona: def.icona,
        etichetta: game.i18n.localize(def.etichetta),
        conteggio: chiave === "messaggi"
          ? messaggiNonLetti(this.attore)
          : (chiave === "telefono"
              ? chiamatePerse(this.attore)
              : (chiave === "banca"
                  ? richiesteAperte(this.attore).length
                  : (chiave === "qg"
                      ? proposteQg().length
                      : (def.speciale ? 0 : leggiVoci(this.attore, chiave).length))))
      })),
      installate,
      quanteApp: Object.keys(APP).filter(c => appDiSerieVisibile(c, APP[c])).length + installate.length,

      /* --- pagina 2: rete e sistema --- */
      ...this.#contestoSistema(ora)
    };
  }

  /**
   * Le tre cifre sotto l'identita', nel quadro della home: quante persone
   * hai in rubrica, quanti lavori hai aperti, quanto vale il tuo nome.
   *
   * Prima qui c'era la scheda del dispositivo — modello, numero, seriale.
   * Sono dati che non cambiano mai e che si leggono comunque nella pagina
   * di sistema: nel quadro rubavano righe alle notifiche, che sono la cosa
   * che si guarda davvero. La reputazione non e' una copia: la legge dal
   * ledger del sistema, come StreetWire.
   */
  #modelloAgent() {
    return haAgentInterno(this.attore) ? "KIROSHI · IN-LINE" : "AGENT · POCKET";
  }

  #contestoDispositivo(quantiLavori) {
    const rep = trovaReputazione(this.attore);

    return {
      modelloAgent: this.#modelloAgent(),
      conteggi: [
        {
          valore: leggiVoci(this.attore, "contatti").length,
          etichetta: game.i18n.localize("CPRX.AppContatti")
        },
        {
          valore: quantiLavori,
          etichetta: game.i18n.localize("CPRX.RiepilogoAttivi")
        },
        {
          valore: rep.valore === null ? "—" : rep.valore,
          etichetta: game.i18n.localize("CPRX.StreetCred")
        }
      ]
    };
  }

  /**
   * Le notifiche: cosa e' successo sull'Agent, non cosa c'e' scritto dentro.
   * Tre sorgenti — il filo (messaggi, chiamate, sfide), il registro della
   * banca, e le voci messe dal master su contatti, lavori e note.
   *
   * Un numero coperto resta coperto anche qui: la notifica passa da
   * `#coperto()` come tutto il resto.
   */
  #contestoNotifiche(ora) {
    const mio = this.attore.id;
    const letti = this.attore.getFlag(MODULO, "letti") ?? {};
    const lette = postaLette(this.attore);
    const avvisi = [];

    for (const v of traffico(this.attore)) {
      const uscente = v.daAttore === mio;
      if (uscente) continue;

      const numero = v.da;
      // Un messaggio di gruppo non si apre col numero di chi l'ha scritto:
      // la chiave del filo e' quella del gruppo, e il titolo e' il suo nome.
      const chiave = v.idGruppo ? chiaveGruppo(v.idGruppo) : numero;
      const coperto = !v.idGruppo && this.#coperto(numero, !!v.anonimo);
      const chi = coperto
        ? etichettaCoperta()
        : (nomePerNumero(this.attore, numero) || v.daNome || numero || "—");

      if (v.tipo === TIPO.SMS) {
        avvisi.push({
          genere: v.idGruppo ? "gruppo" : "sms",
          icona: v.idGruppo ? "fa-solid fa-users" : "fa-solid fa-comment-sms",
          titolo: v.idGruppo
            ? (v.nomeGruppo || nomeGruppoPredefinito(membriDi(v)))
            : chi,
          testo: v.idGruppo
            ? `${chi}: ${(v.testo ?? "").slice(0, 60)}`
            : (v.testo ?? "").slice(0, 70),
          mondo: v.mondo, quando: v.quando, app: "messaggi", numero: chiave,
          nuovo: v.quando > (letti[chiave] ?? 0)
        });
      } else if (v.tipo === TIPO.CHIAMATA && v.stato === "squilla") {
        // Persa se nella catena non c'e' mai stata una risposta.
        const catena = traffico(this.attore).filter(x => x.idChiamata === v.idChiamata);
        const risposta = catena.some(x => x.stato === "risposta");
        avvisi.push({
          genere: risposta ? "chiamata" : "persa",
          icona: risposta ? "fa-solid fa-phone" : "fa-solid fa-phone-slash",
          titolo: chi,
          testo: game.i18n.localize(risposta ? "CPRX.AvvisoChiamataFatta" : "CPRX.AvvisoChiamataPersa"),
          quando: v.quando, mondo: v.mondo,
          // Una chiamata si apre nel telefono, sotto «recenti»: nei messaggi
          // non c'e' piu' niente da vedere.
          app: "telefono", scheda: "recenti",
          nuovo: !risposta && v.quando > (Number(this.attore.getFlag(MODULO, "chiamateViste")) || 0)
        });
      } else if (v.tipo === TIPO.EMAIL) {
        // Una mail si apre lei, non la casella: la notifica porta l'oggetto,
        // perche' e' l'oggetto che dice di cosa si tratta.
        avvisi.push({
          genere: "posta", icona: APP_ACQUISTABILI.zpost.icona,
          titolo: this.#mittenteMail(v),
          testo: v.oggetto || game.i18n.localize("CPRX.ZpostSenzaOggetto"),
          mondo: v.mondo, quando: v.quando, app: "zpost", email: v.idVoce,
          nuovo: !lette.has(v.idVoce)
        });
      } else if (v.tipo === TIPO.SFIDA && v.stato === "invito") {
        avvisi.push({
          genere: "sfida", icona: APP_ACQUISTABILI.gladiator.icona,
          titolo: chi, testo: game.i18n.localize("CPRX.AvvisoSfidaBreve"),
          mondo: v.mondo, quando: v.quando, app: "gladiator"
        });
      }
    }

    for (const m of movimenti(this.attore)) {
      avvisi.push({
        genere: m.importo > 0 ? "entrata" : "uscita",
        icona: APP.banca.icona,
        titolo: game.i18n.format(m.importo > 0 ? "CPRX.AvvisoAccredito" : "CPRX.AvvisoAddebito",
          { quanto: Math.abs(m.importo) }),
        testo: m.causale || m.controparte || game.i18n.localize("CPRX.BancaSenzaCausale"),
        mondo: m.mondo, quando: m.quando, app: "banca"
      });
    }

    // Il calendario: settimane e mesi che passano. Non sono corrispondenza
    // e non hanno un mittente, per questo hanno un flag loro.
    // Il genere e' sempre `master`: l'addebito del canone la sua riga rossa
    // ce l'ha gia' dal registro della banca, e ripeterla qui la
    // raddoppierebbe.
    for (const a of avvisiDi(this.attore)) {
      avvisi.push({
        genere: "master",
        icona: a.icona || APP.calendario.icona,
        titolo: a.titolo, testo: a.testo,
        mondo: a.mondo, quando: a.quando, app: a.app || "calendario"
      });
    }

    // Quello che il master ha messo sulla scheda: un incarico, un contatto.
    for (const [chiave, def] of Object.entries(APP)) {
      if (def.speciale) continue;
      for (const v of leggiVoci(this.attore, chiave)) {
        if (!v.daMaster || !v.creato) continue;
        avvisi.push({
          genere: "master", icona: def.icona,
          titolo: def.titolo(v),
          testo: game.i18n.localize(def.etichetta),
          mondo: v.mondo, quando: v.creato, app: chiave
        });
      }
    }

    // Una notifica con un numero apre quel filo, non l'elenco: toccarla
    // deve portarti dove e' successa la cosa.
    const elenco = avvisi
      .sort((a, b) => b.quando - a.quando)
      .slice(0, 8)
      .map(a => ({
        ...a,
        ora: ora(a),
        azione: a.numero ? "apriConversazione" : "apriApp"
      }));

    return { notifiche: elenco, haNotifiche: elenco.length > 0 };
  }

  /**
   * La striscia che scende dall'alto quando arriva qualcosa. Viene dal
   * prototipo, e copre il buco che le notifiche del quadro lasciavano
   * aperto: dentro un'App non c'era **niente** che dicesse che ti hanno
   * scritto, e il quadro lo vedevi solo tornando indietro.
   *
   * Mostra una riga sola — la piu' recente non letta — e non e' un elenco:
   * un telefono che impila cinque strisce sopra lo schermo non fa leggere
   * niente. Le altre restano nelle notifiche del quadro, che e' il posto
   * dove si guarda cos'e' successo.
   *
   * Scende una volta sola per messaggio: resta qualche secondo, poi si
   * ritira da sola e viene segnata come vista (`#gestisciStriscia()`). Il
   * pallino del non letto resta, e il quadro continua a portare la riga.
   *
   * Non compare sul filo che stai gia' leggendo — ti direbbe una cosa che
   * hai sotto gli occhi — e un numero coperto resta `???` qui come ovunque.
   */
  #contestoBanner() {
    const mio = this.attore.id;
    const letti = this.attore.getFlag(MODULO, "letti") ?? {};
    const viste = Number(this.attore.getFlag(MODULO, "chiamateViste")) || 0;
    // Una striscia gia' vista non torna: ne' riaprendo l'Agent, ne' a ogni
    // ridisegno. Il segno sta sulla scheda (`bannerVisto`) — sull'istanza
    // moriva con la finestra, e la stessa notifica ricadeva a ogni apertura.
    const chiuso = Math.max(Number(this.attore.getFlag(MODULO, "bannerVisto")) || 0,
      Number(this._bannerChiuso) || 0);

    const lette = postaLette(this.attore);
    let ultima = null;
    for (const v of traffico(this.attore)) {
      if (v.daAttore === mio) continue;
      if (v.tipo !== TIPO.SMS && v.tipo !== TIPO.EMAIL
        && !(v.tipo === TIPO.CHIAMATA && v.stato === "squilla")) continue;

      const chiave = v.idGruppo ? chiaveGruppo(v.idGruppo) : v.da;
      const nuovo = v.tipo === TIPO.SMS
        ? v.quando > (letti[chiave] ?? 0)
        : (v.tipo === TIPO.EMAIL ? !lette.has(v.idVoce) : v.quando > viste);
      if (!nuovo || v.quando <= chiuso) continue;
      if (!ultima || v.quando > ultima.quando) ultima = { ...v, chiave };
    }

    if (!ultima) return {};

    // Il filo che stai leggendo non ha bisogno di una striscia che te lo
    // annunci.
    if (this.stato.app === "messaggi" && this.stato.conversazione === ultima.chiave) return {};

    // Una mail ha la sua striscia: chi, l'oggetto, e toccarla la apre.
    if (ultima.tipo === TIPO.EMAIL) {
      if (this.stato.app === "zpost" && this.stato.email === ultima.idVoce) return {};
      return {
        banner: {
          titolo: this.#mittenteMail(ultima),
          testo: ultima.oggetto || game.i18n.localize("CPRX.ZpostSenzaOggetto"),
          app: APP_ACQUISTABILI.zpost.nome,
          icona: APP_ACQUISTABILI.zpost.icona,
          genere: "sms",
          numero: "",
          email: ultima.idVoce,
          quando: ultima.quando
        }
      };
    }

    const coperto = !ultima.idGruppo && this.#coperto(ultima.da, !!ultima.anonimo);
    const chi = coperto
      ? etichettaCoperta()
      : (nomePerNumero(this.attore, ultima.da) || ultima.daNome || ultima.da || "—");

    const gruppo = !!ultima.idGruppo;
    const chiamata = ultima.tipo === TIPO.CHIAMATA;

    return {
      banner: {
        titolo: gruppo ? (ultima.nomeGruppo || nomeGruppoPredefinito(membriDi(ultima))) : chi,
        testo: chiamata
          ? game.i18n.localize("CPRX.AvvisoChiamataPersa")
          : (gruppo ? `${chi}: ` : "") + (ultima.testo ?? "").slice(0, 70),
        app: game.i18n.localize(chiamata ? "CPRX.AppTelefono" : "CPRX.AppMessaggi"),
        icona: chiamata ? "fa-solid fa-phone-slash"
          : (gruppo ? "fa-solid fa-users" : "fa-solid fa-comment-sms"),
        genere: chiamata ? "persa" : "sms",
        numero: chiamata ? "" : ultima.chiave,
        quando: ultima.quando
      }
    };
  }

  /**
   * La pagina di sistema. Il mockup qui mostrava segnale, batteria e tre
   * interruttori inventati: al loro posto stanno le uniche cose che l'Agent
   * sa davvero di se stesso — il numero, quanto e' pieno l'archivio, se il
   * dispositivo e' impiantato — e il registro e' il filo vero.
   */
  #contestoSistema(ora) {
    const voci = filo(this.attore);
    const limite = limiteFilo();

    const registro = traffico(this.attore)
      .slice(-4)
      .reverse()
      .map(v => ({
        ora: ora(v),
        allarme: v.tipo === TIPO.CHIAMATA && ["persa", "rifiuto"].includes(v.stato),
        testo: this.#rigaRegistro(v)
      }));

    return {
      numeroSistema: numeroDi(this.attore) || "—",
      agentInterno: haAgentInterno(this.attore),
      archivio: voci.length,
      archivioLimite: limite,
      archivioPercento: Math.min(100, Math.round((voci.length / limite) * 100)),
      registro,
      haRegistro: registro.length > 0,

      /* La scheda del dispositivo sta qui, non piu' nel quadro: sono dati
         che non cambiano mai, e questa e' la pagina dove si vanno a
         cercare. */
      dispositivo: [
        { etichetta: game.i18n.localize("CPRX.Dispositivo"), valore: this.#modelloAgent() },
        { etichetta: game.i18n.localize("CPRX.NumeroSerie"), valore: serialeDi(this.attore) }
      ]
    };
  }

  /** Una riga di registro: cosa e' successo, non con chi. */
  #rigaRegistro(voce) {
    const chiave = {
      [TIPO.SMS]: "CPRX.RegistroSms",
      [TIPO.CHIAMATA]: "CPRX.RegistroChiamata",
      [TIPO.SFIDA]: "CPRX.RegistroSfida",
      [TIPO.EMAIL]: "CPRX.RegistroMail"
    }[voce.tipo] ?? "CPRX.RegistroTraffico";

    const uscente = voce.daAttore === this.attore.id;
    return game.i18n.format(chiave, {
      verso: game.i18n.localize(uscente ? "CPRX.RegistroUscita" : "CPRX.RegistroEntrata")
    });
  }

  /* ---------------------------------------------------------------- */
  /* Rete: messaggi, chiamate, guasto                                  */
  /* ---------------------------------------------------------------- */

  /**
   * La prima accensione. Cinque passi, uno per schermata, e alla fine il
   * telefono e' tuo: come ti chiami, che faccia ha, dove abiti, com'e' fatto
   * il dispositivo.
   *
   * **Non chiede niente di nuovo.** Ogni passo e' un pezzo di una schermata
   * che gia' esiste — Impostazioni e Casa — chiesto una volta invece che
   * lasciato da cercare. Per questo i tasti dei temi e degli sfondi sono
   * quelli veri (`scegliTema`, `sfondo`): scrivono subito, e il setup li
   * mostra e basta.
   *
   * Il passo sta su `this._setupPasso`, sull'istanza come `_pagina`: e' dove
   * sei arrivato adesso, non un dato del personaggio. Quello che si salva a
   * ogni passo, invece, va sulla scheda: chi chiude la finestra a meta' non
   * deve ricominciare da capo, e ritrova il setup dove l'aveva lasciato.
   */
  #contestoSetup() {
    const passo = SETUP_PASSI[this._setupPasso] ?? SETUP_PASSI[0];
    const indice = SETUP_PASSI.indexOf(passo);
    const chi = identita(this.attore);
    const stato = statoCasa(this.attore);
    const temaAttuale = game.settings.get(MODULO, "tema");

    return {
      vistaSetup: true,
      appCorrente: "setup",
      // Come il vetro di blocco: il setup copre tutto, dock compreso.
      dock: null,
      sfondoVisibile: passo === "aspetto" && !!percorsoSfondo(sfondoDi(this.attore)),

      setupPasso: passo,
      setupAvvio: passo === "avvio",
      setupIdentita: passo === "identita",
      setupAspetto: passo === "aspetto",
      setupCasa: passo === "casa",
      setupDispositivo: passo === "dispositivo",
      setupUltimo: indice === SETUP_PASSI.length - 1,
      setupPrimo: indice === 0,
      setupNumero: indice + 1,
      setupTotale: SETUP_PASSI.length,
      setupPunti: SETUP_PASSI.map((chiave, i) => ({ chiave, fatto: i <= indice })),

      /* --- avvio: cos'e' questo aggeggio --- */
      modello: this.#modelloAgent(),
      seriale: serialeDi(this.attore),
      numero: numeroDi(this.attore),
      nomeAttore: this.attore?.name ?? "",

      /* --- identita' --- */
      handleScelte: handleSuggeriti(this.attore),
      handle: this.attore.getFlag(MODULO, "handle") ?? "",
      nomeVero: this.attore.getFlag(MODULO, "nomeVero") ?? "",
      salutoHandle: salutoCon(this.attore) === "handle",
      // L'anteprima del saluto: e' la frase che vedra' all'accensione, e
      // vederla mentre scegli e' l'unico modo per capire cosa stai scegliendo.
      salutoAnteprima: game.i18n.format("CPRX.Bentornato", { nome: this.appellativo }),

      /* --- aspetto --- */
      temi: Object.entries(TEMI).map(([chiave, etichetta]) => ({
        chiave,
        etichetta: game.i18n.localize(etichetta),
        attivo: chiave === temaAttuale
      })),
      sfondi: [
        {
          chiave: "",
          etichetta: game.i18n.localize("CPRX.SfondoNessuno"),
          url: "",
          scelto: sfondoDi(this.attore) === ""
        },
        ...SFONDI.map(s => ({
          chiave: s.chiave,
          etichetta: s.etichetta,
          url: percorsoSfondo(s.chiave),
          scelto: s.chiave === sfondoDi(this.attore)
        }))
      ],

      /* --- casa --- */
      corporativo: stato.corporativo,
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
      totale: stato.totale,

      /* --- dispositivo --- */
      agentInterno: !!this.attore.getFlag(MODULO, "agentInterno"),
      gps: !!this.attore.getFlag(MODULO, "gps")
    };
  }

  /**
   * La schermata di blocco: ora, data, chi sei, e l'impronta in basso.
   * Non e' una password — l'Agent e' gia' protetto dai permessi di Foundry.
   * E' il gesto: apri la finestra e il telefono e' spento come lo avevi
   * lasciato.
   */
  #contestoBlocco() {
    const chi = identita(this.attore);
    return {
      vistaBlocco: true,
      appCorrente: "blocco",
      // Il vetro di blocco copre tutto: dock compreso.
      dock: null,
      // Lo sfondo e' la prima cosa che si vede aprendo il telefono.
      sfondoVisibile: !!percorsoSfondo(sfondoDi(this.attore)),
      dataLunga: formattaData(istante(),
        { weekday: "long", day: "2-digit", month: "long" }),
      nomeBlocco: salutoCon(this.attore) === "nome" ? chi.nome : chi.handle,
      nonLetti: messaggiNonLetti(this.attore),
      numeroMio: numeroDi(this.attore)
    };
  }

  #contestoDistrutto() {
    return {
      vistaDistrutto: true,
      appCorrente: "guasto",
      dock: null,
      prezzoAgent: game.settings.get(MODULO, "prezzoAgent"),
      eddies: trovaEddies(this.attore).valore,
      puoRiparare: game.user.isGM
        || (this.puoScrivere && (trovaEddies(this.attore).valore ?? 0) >= game.settings.get(MODULO, "prezzoAgent"))
    };
  }

  /** mm:ss da un istante di partenza. */
  static #durataTesto(da) {
    const secondi = da ? Math.max(0, Math.floor((Date.now() - da) / 1000)) : 0;
    return `${String(Math.floor(secondi / 60)).padStart(2, "0")}:${String(secondi % 60).padStart(2, "0")}`;
  }

  #contestoChiamata(chiamata) {
    const durata = chiamata.rispostaQuando
      ? Math.floor((Date.now() - chiamata.rispostaQuando) / 1000)
      : 0;

    const inCorso = chiamata.connesso;
    const daRispondere = chiamata.inArrivo;

    // Le tre etichette si decidono qui: nel template diventerebbero tre
    // {{#if}} annidati per una parola.
    const etichettaStato = inCorso ? "CPRX.ChiamataConnessa"
      : (daRispondere ? "CPRX.ChiamataInArrivo" : "CPRX.ChiamataInUscita");
    const etichettaChiudi = inCorso ? "CPRX.Riaggancia"
      : (daRispondere ? "CPRX.Rifiuta" : "CPRX.Annulla");

    return {
      vistaChiamata: true,
      // Dentro una chiamata il dock non serve: si riaggancia, o si manda in
      // secondo piano e il dock torna con tutto il resto.
      dock: null,
      // Una chiamata e' il telefono, da qualunque App ti abbia sorpreso.
      appCorrente: "telefono",
      etichettaApp: game.i18n.localize("CPRX.AppTelefono"),
      iconaApp: APP.telefono.icona,
      chiamata: {
        ...chiamata,
        nome: chiamata.nome || chiamata.numero,
        inCorso,
        daRispondere,
        // Le iniziali al posto della faccia: qui non ci sono immagini, e un
        // cerchio vuoto sarebbe peggio di due lettere.
        iniziali: iniziali(chiamata.nome || chiamata.numero),
        etichettaStato: game.i18n.localize(etichettaStato),
        etichettaChiudi: game.i18n.localize(etichettaChiudi),
        durataTesto: `${String(Math.floor(durata / 60)).padStart(2, "0")}:${String(durata % 60).padStart(2, "0")}`
      },
      // Si aggiunge gente solo a chiamata aperta: invitare qualcuno a uno
      // squillo che non hai ancora risposto non vuol dire niente.
      puoAggiungere: inCorso && this.puoScrivere,
      ...(this.stato.chiamataAggiungi && inCorso ? this.#contestoInvito(chiamata) : {})
    };
  }

  /** Chi si puo' tirare dentro a una chiamata in corso. */
  #contestoInvito(chiamata) {
    const mio = numeroDi(this.attore);
    const dentro = new Set([...chiamata.membri, mio]);

    const candidati = leggiVoci(this.attore, "contatti")
      .filter(v => v.numero)
      .map(v => ({ numero: normalizzaNumero(v.numero), nome: v.nome || v.numero }))
      .filter(v => v.numero && !dentro.has(v.numero) && !this.#coperto(v.numero)
        && !nascondoCon(this.attore, v.numero));

    return {
      invito: true,
      invitabili: candidati,
      haInvitabili: candidati.length > 0
    };
  }

  /**
   * La striscia della chiamata in secondo piano. Sta in `base` perche' si
   * rende fuori da ogni vista, come la barra di stato.
   */
  #contestoBarraChiamata(chiamata) {
    return {
      chiamataBarra: {
        nome: chiamata.nome || chiamata.numero,
        gruppo: chiamata.gruppo,
        quanti: chiamata.partecipanti.filter(p => p.inLinea).length + 1,
        durataTesto: Agent.#durataTesto(chiamata.rispostaQuando)
      }
    };
  }

  #contestoMessaggi() {
    // Solo SMS: lo storico delle chiamate sta in Phone, sotto «recenti».
    const soloNuovi = this.stato.filtroMsg === "nuovi";
    const cerca = (this.stato.ricerca ?? "").trim().toLowerCase();

    const elenco = conversazioniSms(this.attore)
      .filter(c => !soloNuovi || c.nonLetti)
      // Si cerca nel nome del filo, non nel numero: un numero coperto non
      // si scrive, e cercarlo lo farebbe emergere da chi resta in elenco.
      .filter(c => !cerca || (c.nome ?? "").toLowerCase().includes(cerca));

    return {
      vistaMessaggi: true,
      etichettaApp: game.i18n.localize("CPRX.AppMessaggi"),
      iconaApp: APP.messaggi.icona,
      vuoto: elenco.length === 0,
      // Il campo per il numero nuovo si apre col tasto in fondo, e sta
      // sull'istanza come `_pagina`: entrare in un filo e tornare indietro
      // non deve lasciarlo aperto.
      compositore: !!this._compositore,
      ricerca: this.stato.ricerca ?? "",
      filtriMsg: [
        { chiave: "tutti", etichetta: game.i18n.localize("CPRX.FiltroTutte"), attiva: !soloNuovi },
        { chiave: "nuovi", etichetta: game.i18n.localize("CPRX.FiltroNonLette"), attiva: soloNuovi }
      ],
      conversazioni: elenco.map(c => {
        const ultima = c.voci[c.voci.length - 1];
        const testo = (ultima.testo ?? "").slice(0, 60);
        return {
          // `numero` resta il nome del campo che il template usa per
          // instradare: per un gruppo ci va la sua chiave.
          numero: c.chiave,
          gruppo: !!c.gruppo,
          nome: c.nome,
          iniziale: iniziali(c.nome),
          // Le iniziali di un numero sono due cifre a caso: chi non e' in
          // rubrica prende la sagoma, non «50».
          senzaNome: !c.gruppo && !/\p{L}/u.test(c.nome ?? ""),
          nonLetti: c.nonLetti,
          // In un gruppo l'anteprima dice anche chi ha parlato, altrimenti
          // sei nel filo di sei persone e non sai chi ti ha scritto.
          anteprima: c.gruppo && !ultima.uscente
            ? `${this.#nomeDaNumero(ultima.da, ultima.daNome)}: ${testo}`
            : testo,
          uscente: ultima.uscente,
          // L'ora dell'ultima riga sta a destra del nome, come su un
          // telefono: oggi l'orario, prima di oggi la data corta.
          quando: etichettaQuando(ultima)
        };
      })
    };
  }

  /** Come si chiama, per me, il numero che ha scritto questa riga. */
  #nomeDaNumero(numero, ripiego = "") {
    return nomePerNumero(this.attore, numero) || ripiego || numero || "—";
  }

  /**
   * Chi firma una mail. Coperto resta `???`; una mail del master porta la
   * firma che ha scelto lui — «Arasaka · Risorse Umane» — e non il nome
   * che il giocatore ha dato in rubrica al numero libero: su una mail il
   * mittente e' quello che c'e' scritto, ed e' il master a scriverlo.
   */
  #mittenteMail(v) {
    if (this.#coperto(v.da, !!v.anonimo)) return etichettaCoperta();
    if (v.daMaster && v.daNome) return v.daNome;
    return this.#nomeDaNumero(v.da, v.daNome);
  }

  #contestoConversazione(chiave) {
    if (eChiaveGruppo(chiave)) return this.#contestoGruppo(chiave);

    const numero = chiave;
    const conversazione = conversazioni(this.attore).find(c => c.chiave === numero);
    // Il numero libero del master risponde anche se non e' un attore.
    const png = identitaPerNumero(numero);
    const attore = attorePerNumero(numero) ?? (png ? { name: png.nome || png.numero } : null);
    const coperto = !!conversazione?.coperto;
    const chiuse = richiesteChiuse(this.attore);

    return {
      vistaConversazione: true,
      etichettaApp: conversazione?.nome ?? (nomePerNumero(this.attore, numero) || numero),
      iconaApp: APP.messaggi.icona,
      numeroAltro: numero,
      chiaveFilo: numero,
      coperto,
      raggiungibile: !!attore,
      inRubrica: leggiVoci(this.attore, "contatti")
        .some(v => v.numero && normalizzaNumero(v.numero) === numero),
      vuoto: !conversazione,
      voci: (conversazione?.voci ?? []).map(v => ({
        uscente: v.uscente,
        chiamata: v.tipo === TIPO.CHIAMATA,
        immagine: v.tipo === TIPO.SMS ? (v.immagine ?? "") : "",
        testo: v.tipo === TIPO.CHIAMATA ? this.#testoChiamata(v, numero, coperto) : v.testo,
        ora: oraDi(momento(v)),
        // Una richiesta di soldi ricevuta porta il suo tasto «Paga» finche'
        // e' aperta; chiusa, una riga che lo dice.
        richiesta: !v.uscente && eRichiesta(v)
          ? { id: v.idVoce, importo: Math.floor(Number(v.richiesta.importo)), aperta: !chiuse.has(v.idVoce) }
          : null
      }))
    };
  }

  /**
   * Il filo di un gruppo. Niente tasto chiama e niente salva-contatto: si
   * chiama una persona, non sei persone, e in rubrica ci va un numero, non
   * un elenco. Ogni bolla porta il nome di chi ha parlato — senza, un filo
   * a sei voci e' illeggibile.
   */
  #contestoGruppo(chiave) {
    const conversazione = conversazioni(this.attore).find(c => c.chiave === chiave);
    const mio = numeroDi(this.attore);
    const membri = conversazione?.membri ?? [];

    return {
      vistaConversazione: true,
      gruppo: true,
      etichettaApp: conversazione?.nome ?? game.i18n.localize("CPRX.GruppoTitolo"),
      iconaApp: "fa-solid fa-users",
      chiaveFilo: chiave,
      coperto: false,
      raggiungibile: membri.some(n => n !== mio && !!attorePerNumero(n)),
      vuoto: !conversazione,
      membri: membri.map(n => ({
        numero: n,
        io: n === mio,
        nome: n === mio ? game.i18n.localize("CPRX.GruppoIo") : this.#nomeDaNumero(n)
      })),
      membriTesto: membri
        .map(n => (n === mio ? game.i18n.localize("CPRX.GruppoIo") : this.#nomeDaNumero(n)))
        .join(", "),
      quantiMembri: membri.length,
      voci: (conversazione?.voci ?? []).map(v => ({
        uscente: v.uscente,
        chiamata: false,
        mittente: v.uscente ? "" : this.#nomeDaNumero(v.da, v.daNome),
        immagine: v.immagine ?? "",
        testo: v.testo,
        ora: oraDi(momento(v))
      }))
    };
  }

  /**
   * Il modulo per fare un gruppo. I candidati sono la rubrica: un gruppo si
   * fa con gente che hai in rubrica, e un numero coperto in rubrica non ci
   * puo' stare — quindi il problema di mostrarlo qui non si pone.
   *
   * Chi nasconde il proprio numero verso qualcuno non lo puo' mettere nel
   * gruppo: dentro, il numero si vede. Meglio dirlo prima che scoprirlo
   * dopo averlo mandato.
   */
  #contestoNuovoGruppo() {
    const mio = numeroDi(this.attore);
    const candidati = leggiVoci(this.attore, "contatti")
      .filter(v => v.numero && normalizzaNumero(v.numero) !== mio)
      .map(v => ({
        numero: normalizzaNumero(v.numero),
        nome: v.nome || normalizzaNumero(v.numero),
        nascosto: !!v.nascosto
      }))
      .filter(v => !this.#coperto(v.numero));

    return {
      vistaNuovoGruppo: true,
      etichettaApp: game.i18n.localize("CPRX.GruppoNuovo"),
      iconaApp: "fa-solid fa-users",
      candidati: candidati.filter(v => !v.nascosto),
      haCandidati: candidati.some(v => !v.nascosto),
      // Verso questi il numero lo nascondo: nel gruppo non ci possono stare.
      esclusi: candidati.filter(v => v.nascosto).map(v => v.nome),
      haEsclusi: candidati.some(v => v.nascosto)
    };
  }

  /**
   * La riga di una chiamata dentro il filo. I capi non si leggono dalla voce
   * accorpata — quella porta il mittente dell'ultimo evento, che spesso sono
   * io — ma dal numero del filo: cosi' con la copertura accesa non ci finisce
   * ne' il nome ne' il numero dell'altro.
   */
  #testoChiamata(voce, numero, coperto) {
    const chiavi = {
      squilla: "CPRX.CartaChiamataSquilla",
      risposta: "CPRX.CartaChiamataRisposta",
      rifiuto: "CPRX.CartaChiamataRifiuto",
      chiusa: "CPRX.CartaChiamataChiusa",
      persa: "CPRX.CartaChiamataPersa"
    };

    const io = this.attore.name || numeroDi(this.attore);
    const altro = coperto
      ? etichettaCoperta()
      : (nomePerNumero(this.attore, numero) || numero);

    return game.i18n.format(chiavi[voce.stato] ?? chiavi.squilla, {
      da: voce.uscente ? io : altro,
      a: voce.uscente ? altro : io,
      durata: voce.durata ?? "—"
    });
  }

  /**
   * La Banca. Il saldo si legge dalla scheda, sempre: qui non c'e' un
   * secondo saldo da tenere allineato. Quello che la Banca possiede e' il
   * registro dei movimenti.
   */
  /**
   * La Banca: una carta di credito in cima, il flusso della settimana, e i
   * movimenti raggruppati per giorno.
   *
   * I numeri sono **tutti veri** e vengono dal registro: il flusso dei sette
   * giorni, i totali di trenta, i totali di giornata. Non c'e' niente di
   * riempitivo — se il registro e' vuoto, il grafico e' piatto e lo dice.
   */
  #contestoBanca() {
    const eddies = trovaEddies(this.attore);
    const tutti = [...movimenti(this.attore)].sort((a, b) => b.quando - a.quando);

    const filtro = ["entrate", "uscite"].includes(this.stato.filtroBanca)
      ? this.stato.filtroBanca
      : "tutti";

    const giorno = 86400000;
    const oggi = oggiGioco();

    // Sette colonne, dalla piu' vecchia, sui giorni del gioco. Entrate sopra e uscite sotto sulla
    // stessa colonna, come nel progetto: la scala e' il giorno piu' grosso,
    // altrimenti un solo movimento riempie il grafico.
    const settimana = Array.from({ length: 7 }, (_, i) => {
      const inizio = oggi - (6 - i) * giorno;
      const delGiorno = tutti.filter(v => {
        const ms = momento(v);
        return ms !== null && ms >= inizio && ms < inizio + giorno;
      });
      return {
        etichetta: giornoDi(inizio, { weekday: "short" }).toUpperCase(),
        dentro: delGiorno.filter(v => v.importo > 0).reduce((s, v) => s + v.importo, 0),
        fuori: delGiorno.filter(v => v.importo < 0).reduce((s, v) => s - v.importo, 0)
      };
    });
    const piu = Math.max(1, ...settimana.map(g => Math.max(g.dentro, g.fuori)));

    const daMese = tutti.filter(v => (momento(v) ?? -Infinity) >= oggi - 30 * giorno);
    const entrateMese = daMese.filter(v => v.importo > 0).reduce((s, v) => s + v.importo, 0);
    const usciteMese = daMese.filter(v => v.importo < 0).reduce((s, v) => s - v.importo, 0);

    // Raggruppati per giorno, col totale della giornata in testa: e' come
    // si legge un estratto conto, non come si legge una lista.
    const gruppi = [];
    for (const v of tutti.slice(0, 60)) {
      if (filtro === "entrate" && v.importo <= 0) continue;
      if (filtro === "uscite" && v.importo >= 0) continue;

      const chiave = giornoDi(momento(v),
        { weekday: "short", day: "2-digit", month: "short" }).toUpperCase();
      let gruppo = gruppi.find(g => g.giorno === chiave);
      if (!gruppo) {
        gruppo = { giorno: chiave, saldo: 0, righe: [] };
        gruppi.push(gruppo);
      }
      gruppo.saldo += v.importo;
      gruppo.righe.push({
        entrata: v.importo > 0,
        importo: `${v.importo > 0 ? "+" : "−"}${Math.abs(v.importo)}`,
        segno: v.importo > 0 ? "fa-solid fa-arrow-down" : "fa-solid fa-arrow-up",
        causale: v.causale || game.i18n.localize("CPRX.BancaSenzaCausale"),
        controparte: v.controparte || "",
        ora: oraDi(momento(v))
      });
    }
    for (const g of gruppi) {
      g.saldoTesto = `${g.saldo > 0 ? "+" : g.saldo < 0 ? "−" : ""}${Math.abs(g.saldo)}`;
      g.positivo = g.saldo >= 0;
    }

    return {
      vistaBanca: true,
      etichettaApp: game.i18n.localize("CPRX.AppBanca"),
      iconaApp: APP.banca.icona,
      eddies: eddies.valore === null ? "—" : eddies.valore,
      eddiesNoti: eddies.valore !== null,
      eddiesOrigine: eddies.origine ?? game.i18n.localize("CPRX.EddiesNonTrovati"),
      intestatario: identita(this.attore).handle,
      numeroMio: numeroDi(this.attore),
      // Il numero della carta non e' un dato: e' cifratura di facciata,
      // ricavata dall'identificativo dell'attore come il seriale. Stabile,
      // e uguale a ogni apertura.
      numeroCarta: numeroCarta(this.attore),
      scadenzaCarta: scadenzaCarta(this.attore),
      bersaglio: this.stato.bersaglio ?? "",

      // Il pannello del bonifico si apre da un tasto: la Banca si apre per
      // guardare il saldo, non per mandare soldi.
      bancaModulo: this.stato.bancaModulo ?? "",
      bancaInvio: this.stato.bancaModulo === "invia",
      bancaRichiesta: this.stato.bancaModulo === "richiedi",
      bancaRichieste: this.stato.bancaModulo === "richieste",
      bancaScadenze: this.stato.bancaModulo === "scadenze",
      richieste: this.#contestoRichieste(),
      scadenze: this.stato.bancaModulo === "scadenze" ? this.#contestoScadenze(eddies) : null,
      // Mandare e chiedere hanno una schermata loro: carta, grafico e
      // movimenti spariscono finche' non hai finito o annullato.
      bancaPassi: ["invia", "richiedi"].includes(this.stato.bancaModulo),
      trasf: ["invia", "richiedi"].includes(this.stato.bancaModulo)
        ? this.#contestoTrasferimento(this.stato.bancaModulo === "richiedi" ? "chiedi" : "invia")
        : null,
      settimana: settimana.map(g => ({
        etichetta: g.etichetta,
        dentro: Math.round((g.dentro / piu) * 100),
        fuori: Math.round((g.fuori / piu) * 100)
      })),
      nettoSettimana: settimana.reduce((s, g) => s + g.dentro - g.fuori, 0),
      entrateMese,
      usciteMese,

      filtriBanca: [
        { chiave: "tutti", etichetta: game.i18n.localize("CPRX.FiltroTutti"), attiva: filtro === "tutti" },
        { chiave: "entrate", etichetta: game.i18n.localize("CPRX.FiltroEntrate"), attiva: filtro === "entrate" },
        { chiave: "uscite", etichetta: game.i18n.localize("CPRX.FiltroUscite"), attiva: filtro === "uscite" }
      ],
      vuoto: gruppi.length === 0,
      giorni: gruppi
    };
  }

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
  #contestoQg() {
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
  }

  #contestoCasa() {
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
  }

  /**
   * Corp Link: il portale dipendenti. Il badge, cosa ti fa aprire, cosa
   * l'azienda ti manda a dire e cosa ti passa.
   *
   * **Qui dentro non si scrive niente.** Non c'e' un tasto: la Corporazione
   * e il livello del badge li assegna il master dalla console, e avvisi,
   * accessi e incarichi stanno nell'archivio aziendale, che e'
   * un'impostazione di mondo. E' la stessa regola dell'NCPD — da un telefono
   * non ti dai un badge di Arasaka, come non ti metti nel casellario della
   * polizia.
   *
   * L'unica linguetta che non legge l'archivio e' quella dei benefit: quelli
   * si ricavano da dove stanno gia' — casa corporativa, abbonamento Trauma
   * Team, livello del badge — e una lista scritta a mano sarebbe stata una
   * seconda verita'.
   */
  #contestoCorp() {
    const corp = statoCorp(this.attore);
    const scheda = this.stato.corpScheda ?? "bacheca";

    // Senza badge non c'e' niente da mostrare, e non c'e' niente da fare:
    // il tasto per scegliere non esiste piu' nemmeno per il master, che la
    // Corporazione la assegna dalla console.
    if (!corp.scelta) {
      return { vistaCorp: true, corpSenzaBadge: true, eGm: game.user.isGM };
    }

    const schede = [
      { chiave: "bacheca", etichetta: game.i18n.localize("CPRX.CorpBacheca") },
      { chiave: "accessi", etichetta: game.i18n.localize("CPRX.CorpAccessi") },
      { chiave: "incarichi", etichetta: game.i18n.localize("CPRX.CorpIncarichi") },
      { chiave: "benefit", etichetta: game.i18n.localize("CPRX.CorpBenefit") }
    ].map(s => ({ ...s, attiva: s.chiave === scheda }));

    const mio = corp.chiave || "*";

    /* --- bacheca --- */
    const avvisi = corpArchivio(mio, "avviso").map(v => ({
      id: v.id,
      titolo: v.titolo || "—",
      testo: v.testo ?? "",
      tag: v.tag ?? "",
      quando: etichettaQuando(v)
    }));

    /* --- accessi: le aree le scrive il master, il confronto lo fa il badge.
       Finche' non ne ha scritta nessuna valgono le cinque di serie: un'App
       che si apre vuota non dice cos'e'. --}} */
    const scritti = corpArchivio(mio, "accesso");
    const aree = scritti.length ? scritti.map(v => ({
      chiave: v.id,
      nome: v.titolo || "—",
      nota: v.testo ?? "",
      livello: Math.max(1, Math.min(LIVELLO_CORP_MASSIMO, Number(v.livello) || 1))
    })) : AREE_CORP.map(a => ({
      chiave: a.chiave,
      nome: game.i18n.localize(`CPRX.CorpArea_${a.chiave}`),
      nota: game.i18n.localize(`CPRX.CorpArea_${a.chiave}_Nota`),
      livello: a.livello
    }));

    const accessi = aree
      .slice()
      .sort((a, b) => a.livello - b.livello)
      .map(a => ({
        ...a,
        // Un badge sospeso non apre piu' niente: e' il senso di sospenderlo.
        aperto: corp.attivo && corp.livello >= a.livello
      }));

    /* --- incarichi: li mette il master, come gli avvisi --- */
    const incarichi = corpArchivio(mio, "incarico").map(v => ({
      id: v.id,
      titolo: v.titolo || "—",
      testo: v.testo ?? "",
      tag: v.tag ?? "",
      importo: Number(v.importo) || 0
    }));

    /* --- benefit: si leggono da dove stanno gia' --- */
    const casa = statoCasa(this.attore);
    const benefit = [
      {
        chiave: "alloggio",
        nome: game.i18n.localize("CPRX.CorpBenefitAlloggio"),
        nota: etichettaCasa(alloggi()[casa.alloggio]),
        attivo: casa.corporativo
      },
      {
        chiave: "medica",
        nome: game.i18n.localize("CPRX.CorpBenefitMedica"),
        nota: game.i18n.localize("CPRX.CorpBenefitMedicaNota"),
        attivo: abbonatoTrauma(this.attore)
      },
      {
        chiave: "mensa",
        nome: game.i18n.localize("CPRX.CorpBenefitMensa"),
        nota: game.i18n.localize("CPRX.CorpBenefitMensaNota"),
        attivo: corp.attivo && corp.livello >= 2
      },
      {
        chiave: "buonuscita",
        nome: game.i18n.localize("CPRX.CorpBenefitBuonuscita"),
        nota: game.i18n.localize("CPRX.CorpBenefitBuonuscitaNota"),
        attivo: corp.attivo && corp.livello >= 4
      }
    ];

    return {
      vistaCorp: true,
      corpSetup: false,
      corp,
      // L'App si chiama come la Corporazione: sul telefono di un dipendente
      // Arasaka l'icona dice «Arasaka», non «Corp Link». Il nome del
      // prodotto resta in vetrina, dove sei tu a comprarlo.
      etichettaApp: corp.nome,
      corpSchede: schede,
      corpScheda: scheda,
      corpBachecaAperta: scheda === "bacheca",
      corpAccessiAperta: scheda === "accessi",
      corpIncarichiAperta: scheda === "incarichi",
      corpBenefitAperta: scheda === "benefit",
      avvisi,
      haAvvisi: avvisi.length > 0,
      accessi,
      incarichi,
      haIncarichi: incarichi.length > 0,
      benefit,
      corpStato: game.i18n.localize(corp.attivo ? "CPRX.CorpValido" : "CPRX.CorpSospeso"),
      corpHaScheda: !!corp.qg
    };
  }

  /**
   * StreetWire: il tuo nome sulla strada. Numero, livello, e il registro di
   * come ci sei arrivato.
   *
   * **Non tiene niente.** Il valore e' `system.reputation.value` e il
   * registro e' `system.reputation.transactions`: tutti e due del sistema,
   * tutti e due visibili anche sulla scheda. L'App e' una lente, non un
   * archivio — se il master cambia la REP dalla scheda, qui si vede
   * subito, e viceversa.
   *
   * Il registro si legge **dal fondo**: l'ultima cosa che si dice di te e'
   * quella che conta.
   */
  #contestoReputazione() {
    const { valore, registro } = trovaReputazione(this.attore);
    const noto = valore === null ? null : livelloRep(valore);

    return {
      vistaReputazione: true,
      repNota: valore !== null,
      repValore: valore,
      repLivello: noto ? game.i18n.localize(noto.etichetta) : "",
      // Quanto lontano arriva il nome: sopra la soglia gira da solo.
      repPubblica: repPubblica(valore),
      repPortata: game.i18n.localize(
        repPubblica(valore) ? "CPRX.RepPortataAperta" : "CPRX.RepPortataChiusa"),

      // La scala intera, per far vedere dove sei e quanto manca al gradino
      // dopo. Si legge dal basso, come una tacca di segnale.
      repScala: [...LIVELLI_REP].reverse().map(l => ({
        etichetta: game.i18n.localize(l.etichetta),
        da: l.da > -99 ? l.da : 0,
        qui: noto === l
      })),

      // Ogni transazione del sistema e' `[frase, motivo]`. La frase e' gia'
      // tradotta da lui: non si tocca, si mostra.
      repRegistro: [...registro].reverse().slice(0, 20).map(v => ({
        testo: Array.isArray(v) ? (v[0] ?? "") : String(v ?? ""),
        motivo: Array.isArray(v) ? (v[1] ?? "") : ""
      })),
      repHaRegistro: registro.length > 0
    };
  }

  /* ---------------------------------------------------------------- */
  /* Le App del DLC «Tutto sugli Agent»                                */
  /* ---------------------------------------------------------------- */

  /**
   * Ask Alex Anything: «permette di cercare ed esaminare informazioni sulla
   * CitiNet locale». La CitiNet locale, qui, e' il **Database Urbano** —
   * l'archivio che il master compila dalla console. Alex non inventa un
   * secondo archivio: cerca in quello, ed e' il motivo per cui e' gratis e
   * utile solo a un tavolo che il database lo riempie.
   *
   * Il riassunto e' il conto delle fonti, non un testo generato: quello che
   * l'App sa dire e' quante voci ha trovato e in quali categorie.
   */
  #contestoAlex() {
    const testo = (this.stato.ricerca ?? "").trim();
    const categoria = this.stato.alexCategoria ?? "";
    const db = zigguratDb();
    const garden = gardenPatch();
    const calendario = calendarioPubblico();
    const trovate = cercaCitinet({ testo, categoria, db, garden, calendario });

    const NOMI_FONTE = {
      db: game.i18n.localize("CPRX.AlexFonteDb"),
      garden: game.i18n.localize("CPRX.AlexFonteGarden"),
      calendario: game.i18n.localize("CPRX.AlexFonteCalendario")
    };
    // Le fonti che hanno prodotto qualcosa: e' tutto quello che si puo'
    // dire onestamente sulla «confidenza» di una ricerca.
    const fonti = [...new Set(trovate.map(r => r.fonte))].map(f => NOMI_FONTE[f]);

    const riga = ({ fonte, voce: v }) => {
      if (fonte === "garden") return {
        fonte: NOMI_FONTE.garden, icona: APP_ACQUISTABILI.garden.icona,
        nome: v.autore ? handleSocial(v.autore) : "—",
        riga: momentoTesto(momento(v)),
        testo: v.testo ?? ""
      };
      if (fonte === "calendario") {
        const giorno = daChiaveGiorno(v.giorno);
        return {
          fonte: NOMI_FONTE.calendario, icona: APP.calendario.icona,
          nome: v.titolo ?? "—",
          riga: giorno ? formattaData(giorno, { weekday: "short", day: "numeric", month: "short" }) : "",
          testo: v.testo ?? ""
        };
      }
      return {
        fonte: NOMI_FONTE.db, icona: APP_ACQUISTABILI.ziggurat.icona,
        nome: v.nome ?? "—",
        testo: v.testo ?? "",
        riga: [
          game.i18n.localize(ZIGGURAT_CATEGORIE[v.categoria] ?? v.categoria ?? ""),
          v.zona, v.citta
        ].filter(Boolean).join(" · ")
      };
    };

    // Prima di cercare: le categorie del Database Urbano che hanno voci, e
    // le ultime ricerche. Un campo vuoto e basta non dice cosa c'e' dentro.
    const conti = {};
    for (const v of db) if (v.categoria) conti[v.categoria] = (conti[v.categoria] ?? 0) + 1;
    const dati = this.attore.getFlag(MODULO, "alex") ?? {};
    const ultimo = dati.ultimo;

    return {
      vistaAlex: true,
      ricerca: this.stato.ricerca ?? "",
      alexBonus: bonusArchivistica(this.attore),
      alexGrande: statoBigIaaa(this.attore),
      alexHaDb: db.length + garden.length + calendario.length > 0,
      alexCercato: !!testo || !!categoria,
      alexCategoriaNome: categoria ? game.i18n.localize(ZIGGURAT_CATEGORIE[categoria] ?? categoria) : "",
      alexCategorie: Object.entries(ZIGGURAT_CATEGORIE)
        .filter(([chiave]) => conti[chiave])
        .map(([chiave, etichetta]) => ({
          chiave, nome: game.i18n.localize(etichetta), conto: conti[chiave], attiva: chiave === categoria
        })),
      alexRecenti: (Array.isArray(dati.recenti) ? dati.recenti : []).map(r => ({ testo: r.testo })),
      alexQuante: trovate.length,
      alexFonti: fonti.join(" · "),
      alexRisultati: trovate.slice(0, 30).map(riga),
      alexTroppi: trovate.length > 30,
      // L'ultimo tiro resta qui, accanto alla tabella dei VD del manuale:
      // il VD lo sceglie il master, l'App dice dove arriva il numero.
      alexUltimo: ultimo ? {
        totale: ultimo.totale,
        dettaglio: `${ultimo.dado} + ${ultimo.modificatore}`,
        cerca: ultimo.cerca,
        quando: momentoTesto(momento(ultimo)),
        soglie: VD_LIVELLI.map(l => ({
          vd: l.vd, nome: game.i18n.localize(l.chiave), superata: ultimo.totale >= l.vd
        }))
      } : null
    };
  }

  /**
   * ZPost: la posta. E' corrispondenza come gli SMS — stesso filo, stesso
   * ufficio postale — ma con un oggetto e un testo lungo, e per questo non
   * si mescola ai messaggi: `TIPO.EMAIL` la tiene separata in tutte e due
   * le direzioni.
   */
  #contestoZpost() {
    // `traffico()` torna le voci grezze: `uscente` lo calcola chi le usa —
    // `conversazioni()` per gli SMS, questa funzione per la posta.
    const voci = traffico(this.attore)
      .filter(v => v.tipo === TIPO.EMAIL)
      .map(v => ({ ...v, uscente: v.daAttore === this.attore.id }));
    const lette = postaLette(this.attore);
    const senzaOggetto = game.i18n.localize("CPRX.ZpostSenzaOggetto");
    const quando = (voce) => momentoTesto(momento(voce));
    const destinatarioDi = (v) => this.#nomeDaNumero(v.a, v.aNome);

    // Scrivere ha una schermata sua: in fondo a un elenco di mail un modulo
    // sempre aperto era la stessa riga di troppo che c'era nei Messaggi.
    if (this.stato.zpostScrivi) {
      const coperti = numeriCoperti(this.attore);
      const risposta = this.stato.zpostA ?? null;
      const rubrica = leggiVoci(this.attore, "contatti")
        .filter(c => c.numero && !coperti.has(normalizzaNumero(c.numero)))
        .map(c => ({ numero: normalizzaNumero(c.numero), nome: c.nome || normalizzaNumero(c.numero) }))
        .sort((a, b) => a.nome.localeCompare(b.nome));
      return {
        vistaZpost: true,
        zpostScrivi: true,
        // Chi risponde non sceglie il destinatario, e non lo vede scritto
        // in un campo: di un numero coperto si mostra solo `???`, e il
        // numero vero resta in `stato.zpostA`, che non si rende.
        zpostRisposta: risposta ? { nome: risposta.nome } : null,
        zpostRubrica: rubrica,
        haRubrica: rubrica.length > 0,
        zpostOggetto: this.stato.zpostOggetto ?? "",
        zpostTesto: this.stato.zpostTesto ?? ""
      };
    }

    const aperta = this.stato.email
      ? voci.find(v => v.idVoce === this.stato.email) ?? null
      : null;

    if (aperta) {
      const coperto = this.#coperto(aperta.da, aperta.anonimo);
      return {
        vistaZpost: true,
        zpostAperta: {
          idVoce: aperta.idVoce,
          oggetto: aperta.oggetto || senzaOggetto,
          testo: aperta.testo ?? "",
          mittente: aperta.uscente
            ? game.i18n.localize("CPRX.ZpostIo")
            : this.#mittenteMail(aperta),
          destinatario: aperta.uscente ? destinatarioDi(aperta) : game.i18n.localize("CPRX.ZpostIo"),
          coperto,
          uscente: !!aperta.uscente,
          quando: quando(aperta)
        }
      };
    }

    const scritte = this.stato.zpostScritte === true;
    const nuove = voci.filter(v => !v.uscente && !lette.has(v.idVoce)).length;
    const elenco = voci
      .filter(v => (scritte ? v.uscente : !v.uscente))
      .slice()
      .reverse()
      .map(v => {
        const chi = v.uscente ? destinatarioDi(v) : this.#mittenteMail(v);
        return {
          idVoce: v.idVoce,
          chi,
          iniziale: iniziali(chi),
          oggetto: v.oggetto || senzaOggetto,
          anteprima: (v.testo ?? "").slice(0, 80),
          quando: quando(v),
          nuovo: !v.uscente && !lette.has(v.idVoce)
        };
      });

    return {
      vistaZpost: true,
      zpostScritte: scritte,
      zpostLinguette: [
        { chiave: "ricevute", attiva: !scritte,
          etichetta: game.i18n.localize("CPRX.ZpostRicevute") + (nuove ? ` · ${nuove}` : "") },
        { chiave: "inviate", etichetta: game.i18n.localize("CPRX.ZpostInviate"), attiva: scritte }
      ],
      zpostVuoto: elenco.length === 0,
      zpostElenco: elenco
    };
  }

  /**
   * Garden: il Data Pool locale. E' l'unico archivio condiviso su cui
   * scrivono anche i giocatori, quindi i post viaggiano come buste e li
   * deposita il postino — la stessa strada dei messaggi, per lo stesso
   * motivo (sulle impostazioni di mondo scrive solo un GM).
   */
  #contestoGarden() {
    const mio = numeroDi(this.attore);
    const tutte = gardenPatch();
    const apertoId = this.stato.gardenPost ?? null;
    const miei = this.stato.gardenFeed === "miei";
    const puo = this.puoScrivere && !!mio;

    const autore = (voce) => ({
      autore: voce.autore || "—",
      handle: handleSocial(voce.autore),
      iniziale: iniziali(voce.autore || "—"),
      tinta: tintaAvatar(voce.autore),
      quando: etichettaQuando(voce)
    });
    const post = (v) => {
      const commenti = Array.isArray(v.commenti) ? v.commenti : [];
      const cuori = Array.isArray(v.cuori) ? v.cuori : [];
      return {
        id: v.id,
        ...autore(v),
        testo: v.testo ?? "",
        cuori: cuori.length,
        // Un cuore per numero: il conto sta nell'elenco di chi l'ha messo,
        // non in un contatore che chiunque puo' far salire premendo due volte.
        acceso: !!mio && cuori.includes(mio),
        mio: !!mio && v.numero === mio,
        risposte: commenti.length
      };
    };

    // Il post aperto: una schermata sua, con le risposte sotto e il campo
    // per rispondere in fondo, come su un social vero. Se nel frattempo e'
    // stato cancellato si torna al feed.
    const aperto = apertoId ? tutte.find(v => v.id === apertoId) : null;
    if (aperto) {
      const principale = post(aperto);
      const risposte = (Array.isArray(aperto.commenti) ? aperto.commenti : []).map(c => ({
        id: c.id,
        ...autore(c),
        testo: c.testo ?? "",
        // Si cancella solo quello che porta il proprio numero.
        mio: !!mio && c.numero === mio
      }));
      return {
        vistaGarden: true,
        gardenAperto: true,
        gardenPost: { ...principale, data: momentoTesto(momento(aperto)) },
        gardenRisposte: risposte,
        gardenHaRisposte: risposte.length > 0,
        gardenPuoScrivere: puo,
        gardenCaratteri: GARDEN_CARATTERI
      };
    }

    if (this.stato.gardenScrivi && puo) {
      const io = identita(this.attore).handle;
      return {
        vistaGarden: true,
        gardenScrivi: true,
        gardenIo: { iniziale: iniziali(io), tinta: tintaAvatar(io), handle: handleSocial(io), nome: io },
        gardenCaratteri: GARDEN_CARATTERI,
        gardenPuoScrivere: puo
      };
    }

    const voci = [...tutte].reverse()
      .filter(v => !miei || (!!mio && v.numero === mio))
      .slice(0, 60)
      .map(post);

    return {
      vistaGarden: true,
      gardenFeed: true,
      gardenSchede: [
        { chiave: "tutti", etichetta: game.i18n.localize("CPRX.GardenPerTe"), attiva: !miei },
        { chiave: "miei", etichetta: game.i18n.localize("CPRX.GardenITuoi"), attiva: miei }
      ],
      gardenVuoto: voci.length === 0,
      gardenVuotoTesto: game.i18n.localize(miei ? "CPRX.GardenVuotoMiei" : "CPRX.GardenVuoto"),
      gardenVoci: voci,
      gardenPuoScrivere: puo
    };
  }

  /**
   * BangMe!: «trasferire denaro tra due Agent con l'app installata». I soldi
   * sono quelli della scheda e la strada e' quella della Banca — `accredita()`
   * da una parte, la busta con `accredito` dall'altra. Qui cambia solo il
   * gesto: importi pronti e i destinatari presi dalla rubrica.
   */
  #contestoBangme() {
    const eddies = trovaEddies(this.attore);
    return {
      vistaBangme: true,
      eddies: eddies.valore,
      eddiesNoti: eddies.valore !== null,
      trasf: this.#contestoTrasferimento("invia")
    };
  }

  /**
   * Mandare o chiedere soldi, in tre passi: a chi, quanto, conferma. Lo usano
   * BangMe e i due pannelli della Banca, che prima erano tre moduli diversi
   * per la stessa cosa — e quello della Banca erano tre campi senza nome.
   *
   * Un passo alla volta: finche' non hai scelto a chi, «quanto» non c'e'.
   * Il tasto in fondo dice tutta la frase — «Invia 200 eb a Rogue» — cosi'
   * prima di premerlo si legge cosa succedera'.
   *
   * Il destinatario si sceglie toccando la rubrica, o scrivendo un numero.
   * Un numero coperto resta `???`: il numero va solo in `data-numero`.
   */
  #contestoTrasferimento(modo) {
    const coperti = numeriCoperti(this.attore);
    const scelto = normalizzaNumero(this.stato.bersaglio ?? "");
    const importo = Math.max(0, Math.floor(Number(this.stato.importo) || 0));
    const eddies = trovaEddies(this.attore);

    const nomeDi = (numero) => coperti.has(numero)
      ? etichettaCoperta()
      : (nomePerNumero(this.attore, numero) || numero);

    const destinatari = leggiVoci(this.attore, "contatti")
      .filter(v => v.numero)
      .map(v => {
        const numero = normalizzaNumero(v.numero);
        const coperto = coperti.has(numero);
        const nome = coperto ? etichettaCoperta() : (v.nome || numero);
        return { numero, nome, iniziale: iniziali(nome), sotto: coperto ? "" : numero };
      });

    const chi = scelto ? nomeDi(scelto) : "";
    const formato = modo === "chiedi" ? "CPRX.TrasfChiedi" : "CPRX.TrasfInvia";
    const restano = eddies.valore === null ? null : eddies.valore - importo;

    return {
      chiedi: modo === "chiedi",
      destinatari,
      vuoto: destinatari.length === 0,
      scelto: scelto ? { nome: chi, iniziale: iniziali(chi) } : null,
      importo: importo || "",
      importi: [50, 200, 1000, 5000].map(v => ({
        valore: v,
        etichetta: v >= 1000 ? `${v / 1000}K` : String(v),
        scelto: importo === v
      })),
      pronto: !!scelto && importo > 0,
      // Pagando una richiesta la causale arriva gia' scritta.
      causale: this.stato.causale ?? "",
      chi,
      formato,
      etichetta: importo > 0
        ? game.i18n.format(formato, { quanto: importo, chi })
        : game.i18n.localize("CPRX.TrasfMettiImporto"),
      // Quanto ti resta dopo: chi chiede non spende niente.
      restano: modo === "chiedi" || restano === null ? null : restano,
      saldo: eddies.valore,
      sotto: modo !== "chiedi" && restano !== null && restano < 0
    };
  }

  /**
   * HusTool: «schiaccia VOGLIO IL CASH e trova qualcosa». Mezz'ora, dieci
   * eurodollari, e un 1d10 che decide se e' andata storta (1), bene (2-9) o
   * bene ma con dei guai (10).
   *
   * Lo storico sta nel flag: senza, il tasto sarebbe un accredito e basta e
   * non resterebbe traccia di quante ore hai passato a portare divani.
   */
  #contestoHustool() {
    const voci = leggiVoci(this.attore, "hustool");
    const quando = (voce) => momentoTesto(momento(voce));

    const esitoTesto = (v) => game.i18n.localize(v.esito === "male"
      ? "CPRX.HusAndataMale"
      : (v.esito === "guai" ? "CPRX.HusConGuai" : "CPRX.HusAndataBene"));
    const nomeLavoro = (chiave) => chiave
      ? game.i18n.localize(`CPRX.HusLav_${chiave}`)
      : game.i18n.localize("CPRX.HusLavoretto");
    const ultimo = voci.at(-1);

    return {
      vistaHustool: true,
      husPaga: HUSTOOL_PAGA,
      husMinuti: HUSTOOL_DURATA / 60,
      // Le offerte cambiano quando ne prendi una, non a ogni ridisegno.
      husOfferte: offerteHustool(this.attore.id, voci.length).map(chiave => ({
        chiave, nome: nomeLavoro(chiave)
      })),
      // L'esito dell'ultimo lavoretto si legge qui, non solo nella carta in
      // chat: e' la cosa che chi ha premuto vuole sapere.
      husUltimo: ultimo ? {
        nome: nomeLavoro(ultimo.lavoro),
        esito: esitoTesto(ultimo),
        frase: game.i18n.localize(`CPRX.HusFrase_${ultimo.esito}`),
        pagaTesto: ultimo.paga > 0 ? `+${ultimo.paga} eb` : "0 eb",
        male: ultimo.esito === "male",
        guai: ultimo.esito === "guai",
        quando: quando(ultimo)
      } : null,
      husFatti: voci.length,
      husVuoto: voci.length === 0,
      husStorico: [...voci].reverse().slice(0, 12).map(v => ({
        titolo: v.lavoro ? nomeLavoro(v.lavoro) : esitoTesto(v),
        sotto: v.lavoro ? esitoTesto(v) : "",
        quando: quando(v),
        // Un lavoretto andato male non paga «+0»: paga zero.
        pagaTesto: v.paga > 0 ? `+${v.paga}` : "0",
        male: v.esito === "male",
        guai: v.esito === "guai"
      })),
      husTotale: voci.reduce((somma, v) => somma + (Number(v.paga) || 0), 0)
    };
  }

  /**
   * Roach Race: la corsa del tavolo. Quattro facce — nessuna corsa, corsa
   * aperta, gara in corso, ultima corsa arrivata — e tutte si ricavano
   * dall'archivio e dall'ora: non c'e' uno stato da tenere allineato.
   */
  #contestoRoach() {
    const ora = Date.now();
    const corse = corseRoach();
    const attiva = corsaRoachAttiva(corse, ora);
    const corsa = attiva ?? ultimaCorsaRoach(corse, ora);
    const fase = corsa ? faseCorsaRoach(corsa, ora) : "nessuna";

    // Il timer della finestra legge da qui: conto alla rovescia e corsie.
    this._roach = attiva ? {
      id: attiva.id, seme: attiva.seme, creata: attiva.creata, partenza: attiva.partenza,
      puntate: puntateRoach(attiva, attiva.puntate)
    } : null;
    this.#contaCorseRoach(corse, ora);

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
  }

  /**
   * Conta le corse finite su cui questo Agent aveva puntato. Le scrive il
   * client di chi gioca, una volta sola per corsa (`contate`), e mai il GM
   * che guarda dentro il telefono di un giocatore: lo conterebbe lui al
   * posto suo, e poi il giocatore non avrebbe piu' niente da contare.
   */
  async #contaCorseRoach(corse, ora) {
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
  }

  /**
   * WatchBox: cinque minuti per mappare la stanza, poi l'Agent resta li' e
   * suona se qualcuno entra. Due limiti del manuale che valgono davvero:
   * non funziona con un Agent Interno, e si elude con Furtivita' VD 13.
   */
  #contestoWatchbox() {
    const stato = statoWatchbox(this.attore);
    const interno = haAgentInterno(this.attore);
    const allarmi = Array.isArray(stato?.allarmi) ? stato.allarmi : [];
    const ultimo = allarmi.at(-1);
    let cellaAccesa = -1;
    if (ultimo) {
      let h = 0;
      for (const c of String(ultimo.id)) h = (h * 31 + c.codePointAt(0)) >>> 0;
      cellaAccesa = h % 36;
    }

    return {
      vistaWatchbox: true,
      watchInterno: interno,
      watchLato: WATCHBOX_LATO,
      watchVd: WATCHBOX_VD_FURTIVITA,
      watchMinuti: WATCHBOX_MAPPATURA / 60,
      watchStanza: this.stato.bersaglio ?? "",
      watchAttivo: !!stato,
      watch: stato ? {
        stanza: stato.stanza,
        quando: momentoTesto(momento(stato))
      } : null,
      // Gli allarmi li fa scattare il master dalla console: e' lui a sapere
      // se qualcuno e' entrato. Qui c'e' il registro, dal piu' recente.
      watchAllarmi: [...allarmi].reverse().map(a => ({
        quando: momentoTesto(momento(a)),
        nota: a.nota || game.i18n.localize("CPRX.WatchMovimento")
      })),
      // La piantina e' disegno: trentasei celle, e l'ultimo allarme ne
      // accende una scelta dal suo id, cosi' resta la stessa a ogni
      // ridisegno. Non dice dove e' entrato qualcuno — non lo sa nessuno.
      watchCelle: stato ? Array.from({ length: 36 }, (_, i) => ({ accesa: i === cellaAccesa })) : []
    };
  }

  /**
   * Brainwasher: un'ora al giorno per una settimana prima di cominciare la
   * terapia, poi 1d10 — pari, la terapia dura un giorno di meno; dispari,
   * uno di piu'. Il conto e' di giorni **di mondo**: due sessioni nello
   * stesso giorno non contano due volte.
   */
  #contestoBrainwasher() {
    const stato = statoBrainwasher(this.attore);
    const fatte = Math.min(BRAINWASHER_GIORNI, stato.sessioni);
    const oggiFatta = brainwasherOggiFatta(this.attore);

    return {
      vistaBrainwasher: true,
      bwGiorni: BRAINWASHER_GIORNI,
      bwFatte: fatte,
      bwPercento: Math.round((fatte / BRAINWASHER_GIORNI) * 100),
      bwCompleto: fatte >= BRAINWASHER_GIORNI,
      bwOggiFatta: oggiFatta,
      bwEsito: stato.esito,
      bwPrima: stato.esito === "prima",
      bwSessioni: Array.from({ length: BRAINWASHER_GIORNI }, (_, i) => ({
        numero: i + 1,
        fatta: i < fatte,
        oggi: i === fatte && !oggiFatta
      }))
    };
  }

  /**
   * Elflines Online Elftracker. Tre facce: la creazione dell'elfo secondo il
   * manuale (quando non c'e' un account, o quello che c'e' e' della versione
   * inventata), il modulo per cambiare nome, Elfline e campo, e la scheda —
   * quattro linguette: elfo, abilita', zaino e magia.
   */
  #contestoElflines() {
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
  }

  /**
   * Netwatch Sentinel. Nel manuale non c'e' un'App che difende un Agent —
   * c'e' il giro per **hackerarlo**: Breacher a venti metri con linea di
   * vista, prova di Elettronica e Sicurezza contro un VD che dipende dalla
   * qualita' del dispositivo, e il proprietario che puo' accorgersene
   * tirando lui, o riavviare e buttare fuori tutti.
   *
   * Sentinel e' quella pagina vista dall'altra parte. I numeri sono quelli
   * del manuale; la controscansione e' una prova vera; i nodi non sono
   * inventati — sono le cose dell'Agent che parlano davvero verso fuori.
   */
  #contestoSentinel() {
    const stato = statoSentinel(this.attore);
    const def = QUALITA_AGENT[stato.qualita];
    const interno = haAgentInterno(this.attore);
    const installate = appInstallate(this.attore);

    const nodo = (nome, meta, sicuro) => ({
      nome,
      meta,
      sicuro,
      stato: game.i18n.localize(sicuro ? "CPRX.NodoSicuro" : "CPRX.NodoEsposto")
    });

    const nodi = [
      // Un Agent Interno non si hackera col Breacher: lo dice il manuale.
      interno
        ? nodo(game.i18n.localize("CPRX.NodoAgent"), game.i18n.localize("CPRX.NodoInterno"), true)
        : nodo(game.i18n.localize("CPRX.NodoAgent"),
            game.i18n.format("CPRX.NodoVd", { vd: def.vdRemoto }), false)
    ];

    if (this.attore.getFlag(MODULO, "gps")) {
      nodi.push(nodo(game.i18n.localize("CPRX.TracciamentoGps"),
        game.i18n.localize("CPRX.NodoGps"), false));
    }
    // Big IAAA trasmette in continuazione, e non si puo' spegnere: e' un
    // nodo esposto per definizione, non per una scelta di questo modulo.
    if (statoBigIaaa(this.attore)) {
      nodi.push(nodo(APP_ACQUISTABILI.bigiaaa.nome,
        game.i18n.localize("CPRX.NodoTelemetria"), false));
    }
    if (installate.includes("watchbox") && statoWatchbox(this.attore)) {
      nodi.push(nodo(APP_ACQUISTABILI.watchbox.nome,
        game.i18n.localize("CPRX.NodoWatchbox"), false));
    }

    const quando = (voce) => momentoTesto(momento(voce));

    return {
      vistaSentinel: true,
      sentQualita: stato.qualita,
      sentQualitaNome: game.i18n.localize(def.etichetta),
      sentVdRemoto: def.vdRemoto,
      sentVdDiretto: def.vdDiretto,
      sentQualitaScelte: Object.entries(QUALITA_AGENT).map(([chiave, q]) => ({
        chiave,
        etichetta: game.i18n.localize(q.etichetta),
        scelta: chiave === stato.qualita
      })),
      sentNodi: nodi,
      // Il perimetro e' pulito se non c'e' niente di esposto. Non e' un
      // punteggio: e' il conto delle righe rosse qui sopra.
      sentPulito: nodi.every(n => n.sicuro),
      sentEsposti: nodi.filter(n => !n.sicuro).length,
      sentRiavvio: stato.riavvio ? quando(stato.riavvio) : "",
      sentMinuti: SENTINEL_RIAVVIO / 60,
      sentRegistro: [...stato.registro].reverse().slice(0, 8).map(v => ({
        quando: quando(v),
        testo: game.i18n.format("CPRX.SentTiroRiga", { totale: v.totale }),
        buono: v.totale >= def.vdRemoto
      })),
      sentHaRegistro: stato.registro.length > 0
    };
  }

  /**
   * Ziggurat Patch Pro: lo studio dietro la Patch. Non tiene un secondo
   * archivio — bozze a parte, tutto quello che mostra lo legge da Garden.
   * Gli iscritti del prototipo non ci sono: al loro posto ci sono i post e
   * i cuori veri, che sono numeri che al tavolo esistono.
   */
  #contestoPatchpro() {
    const scheda = PATCHPRO_SCHEDE.includes(this.stato.patchScheda)
      ? this.stato.patchScheda
      : "bozze";

    const mio = numeroDi(this.attore);
    const miei = gardenPatch().filter(v => !!mio && v.numero === mio);
    const bozze = bozzePatch(this.attore);

    const quando = (voce) => etichettaQuando(voce);
    const cuoriDi = (v) => (Array.isArray(v.cuori) ? v.cuori.length : 0);
    // Le risposte che contano sono quelle degli altri: rispondersi da soli
    // non e' pubblico.
    const risposteDi = (v) => (Array.isArray(v.commenti) ? v.commenti : [])
      .filter(c => c.numero !== mio);
    const coinvolgimento = (v) => cuoriDi(v) + risposteDi(v).length;

    const cuoriTotali = miei.reduce((somma, v) => somma + cuoriDi(v), 0);
    const risposteTotali = miei.reduce((somma, v) => somma + risposteDi(v).length, 0);
    const media = miei.length ? (cuoriTotali + risposteTotali) / miei.length : 0;

    // Sette giorni, due serie vere: i post che hai pubblicato e le risposte
    // che ti sono arrivate. La colonna piu' alta fa da scala: con due post
    // la prima riempirebbe il grafico e sembrerebbe un record.
    const giorno = 86400000;
    const oggi = oggiGioco();
    const dentro = (voce, inizio) => {
      const ms = momento(voce);
      return ms !== null && ms >= inizio && ms < inizio + giorno;
    };
    const tutteRisposte = miei.flatMap(v => risposteDi(v).map(c => ({ ...c, post: v })));
    const settimana = Array.from({ length: 7 }, (_, i) => {
      const inizio = oggi - (6 - i) * giorno;
      return {
        etichetta: giornoDi(inizio, { weekday: "narrow" }).toUpperCase(),
        oggi: i === 6,
        post: miei.filter(v => dentro(v, inizio)).length,
        risposte: tutteRisposte.filter(c => dentro(c, inizio)).length
      };
    });
    const massimo = Math.max(1, ...settimana.map(g => g.post + g.risposte));

    const anteprima = (testo, n = 90) => {
      const t = String(testo ?? "");
      return t.length > n ? `${t.slice(0, n - 1)}…` : t;
    };
    const pubblicato = (v) => ({
      id: v.id,
      testo: v.testo ?? "",
      quando: quando(v),
      cuori: cuoriDi(v),
      risposte: risposteDi(v).length
    });

    const classifica = [...miei].sort((a, b) => coinvolgimento(b) - coinvolgimento(a)).slice(0, 10);
    const migliore = Math.max(1, ...classifica.map(coinvolgimento));

    const elenchi = {
      bozze: [...bozze].reverse().map(v => ({
        id: v.id,
        testo: v.testo ?? "",
        quando: quando(v),
        caratteri: String(v.testo ?? "").length,
        aperta: this.stato.patchBozza === v.id
      })),
      pubblicate: [...miei].reverse().map(pubblicato),
      top: classifica.map((v, i) => ({
        ...pubblicato(v),
        posto: i + 1,
        testo: anteprima(v.testo),
        punti: coinvolgimento(v),
        pct: Math.round(coinvolgimento(v) / migliore * 100)
      })),
      risposte: [...tutteRisposte]
        .sort((a, b) => (momento(b) ?? b.quando ?? 0) - (momento(a) ?? a.quando ?? 0))
        .slice(0, 30)
        .map(c => ({
          id: c.post.id,
          autore: c.autore || "—",
          handle: handleSocial(c.autore),
          iniziale: iniziali(c.autore || "—"),
          tinta: tintaAvatar(c.autore),
          testo: c.testo ?? "",
          quando: quando(c),
          suPost: anteprima(c.post.testo, 50)
        }))
    };

    // L'editor: vuoto per una bozza nuova, pieno se ne stai riprendendo una.
    const inModifica = bozze.find(v => v.id === this.stato.patchBozza) ?? null;
    const io = identita(this.attore).handle;

    return {
      vistaPatchpro: true,
      patchScheda: scheda,
      patchSchede: PATCHPRO_SCHEDE.map(chiave => ({
        chiave,
        etichetta: game.i18n.localize(`CPRX.Patch${chiave.charAt(0).toUpperCase()}${chiave.slice(1)}`),
        conta: { bozze: bozze.length, pubblicate: miei.length, top: 0, risposte: risposteTotali }[chiave] || "",
        attiva: chiave === scheda
      })),
      patchIo: { nome: io, handle: handleSocial(io), iniziale: iniziali(io), tinta: tintaAvatar(io) },
      patchNumeri: [
        { valore: miei.length, etichetta: game.i18n.localize("CPRX.PatchKpiPost"), icona: "fa-solid fa-feather-pointed" },
        { valore: cuoriTotali, etichetta: game.i18n.localize("CPRX.PatchKpiCuori"), icona: "fa-solid fa-heart" },
        { valore: risposteTotali, etichetta: game.i18n.localize("CPRX.PatchKpiRisposte"), icona: "fa-solid fa-comment" },
        { valore: media.toFixed(1), etichetta: game.i18n.localize("CPRX.PatchKpiMedia"), icona: "fa-solid fa-chart-line" }
      ],
      patchSettimana: settimana.map(g => ({
        ...g,
        // 85 e non 100: sopra la barra piu' alta ci sta la sua cifra.
        altezzaPost: Math.round((g.post / massimo) * 85),
        altezzaRisposte: Math.round((g.risposte / massimo) * 85),
        totale: g.post + g.risposte
      })),
      patchCaratteri: GARDEN_CARATTERI,
      patchTestoEditor: inModifica?.testo ?? "",
      patchInModifica: !!inModifica,
      patchElenco: elenchi[scheda],
      patchVuoto: elenchi[scheda].length === 0,
      patchVuotoTesto: game.i18n.localize(`CPRX.PatchVuoto${scheda.charAt(0).toUpperCase()}${scheda.slice(1)}`),
      patchInBozze: scheda === "bozze",
      patchInPubblicate: scheda === "pubblicate",
      patchInTop: scheda === "top",
      patchInRisposte: scheda === "risposte",
      patchPuoScrivere: this.puoScrivere && !!mio
    };
  }

  /* --- Braindance Player -------------------------------------------- */

  /**
   * Il riproduttore. La libreria e' l'archivio condiviso filtrato sul proprio
   * numero: gli shard che girano per la citta' (`a: "*"`) piu' quelli
   * arrivati a te. Nell'App non c'e' un tasto di scrittura, per la stessa
   * ragione per cui non ce n'e' uno nell'NCPD — cosa c'e' dentro una
   * registrazione non lo decide chi la guarda.
   *
   * I cinque filtri sensoriali stanno sul flag e non fanno di per se' niente:
   * finiscono scritti nella carta in chat, e a quel punto e' il tavolo a
   * decidere cosa vuol dire aver guardato un BD nero a sensi aperti. E' la
   * stessa scelta del tempo morto — etichette, non meccaniche.
   */
  #contestoBraindance() {
    const mio = numeroDi(this.attore);
    const stato = statoBraindance(this.attore);
    const libreria = bdArchivio(mio);

    // Lo shard scelto, con il ripiego sul primo della libreria: aprire il
    // riproduttore su un lettore vuoto quando hai quattro registrazioni in
    // tasca non dice niente a nessuno.
    const corrente = libreria.find(v => v.id === stato.shard) ?? libreria[0] ?? null;
    const genere = corrente ? genereBd(corrente) : null;

    const minuti = (v) => Math.max(1, Math.floor(Number(v?.durata) || 1));
    const durata = (v) => `${minuti(v)}:00`;

    return {
      vistaBraindance: true,
      bdVuota: libreria.length === 0,
      bdHaShard: !!corrente,
      bdPuoScrivere: this.puoScrivere,
      bdTitolo: corrente?.titolo ?? "",
      bdAutore: corrente?.autore ?? "",
      bdMeta: corrente?.meta ?? "",
      bdGenere: genere ? game.i18n.localize(BD_GENERI[genere].etichetta) : "",
      bdGenereChiave: genere,
      bdIllegale: genere === "illegale",
      bdDurata: corrente ? durata(corrente) : "0:00",
      bdOnda: corrente ? ondaBd(corrente.id) : [],
      bdVd: corrente ? vdBd(corrente) : 0,
      bdAvviso: corrente ? game.i18n.localize(BD_GENERI[genere].avviso) : "",
      bdVisto: !!corrente && stato.visti.includes(corrente.id),
      bdFiltri: BD_FILTRI.map(chiave => ({
        chiave,
        etichetta: game.i18n.localize(`CPRX.BdFiltro${chiave.charAt(0).toUpperCase()}${chiave.slice(1)}`),
        acceso: stato.filtri[chiave]
      })),
      bdLibreria: libreria.map(v => ({
        id: v.id,
        titolo: v.titolo || "—",
        autore: v.autore || "",
        meta: [game.i18n.localize(BD_GENERI[genereBd(v)].etichetta),
               `${minuti(v)}′`, v.meta].filter(Boolean).join(" · "),
        genere: genereBd(v),
        corrente: v.id === corrente?.id,
        visto: stato.visti.includes(v.id)
      }))
    };
  }

  /**
   * Big IAAA: da +2 a +3 alle Prove di Archivistica, e i dati di utilizzo
   * alla Ziggurat. La seconda meta' non e' una battuta: e' scritta nel
   * manuale, sta nella schermata, e non si puo' spegnere.
   */
  #contestoBigIaaa() {
    const acceso = statoBigIaaa(this.attore);
    const mio = normalizzaNumero(numeroDi(this.attore));
    const dati = this.attore.getFlag(MODULO, "alex") ?? {};

    // Cosa parte verso la Ziggurat. Ogni riga e' un dato che l'Agent ha
    // davvero: niente traffico inventato, niente numeri a caso.
    const righe = telemetriaIaaa({
      ricerche: Array.isArray(dati.recenti) ? dati.recenti : [],
      contatti: leggiVoci(this.attore, "contatti").length,
      mail: filo(this.attore).filter(v => v.tipo === TIPO.EMAIL && normalizzaNumero(v.da) === mio).length,
      post: mio ? gardenPatch().filter(v => normalizzaNumero(v.numero) === mio).length : 0,
      gps: !!this.attore.getFlag(MODULO, "gps")
    }).map(r => ({
      icona: {
        ricerca: "fa-solid fa-magnifying-glass", rubrica: "fa-solid fa-address-book",
        posta: "fa-solid fa-envelope", garden: APP_ACQUISTABILI.garden.icona,
        gps: "fa-solid fa-location-dot", gpsSpento: "fa-solid fa-location-dot"
      }[r.tipo],
      testo: game.i18n.format(`CPRX.IaaaTele_${r.tipo}`, { testo: r.testo ?? "", n: r.n ?? 0 }),
      quando: r.mondo !== undefined && r.mondo !== null ? momentoTesto(momento({ mondo: r.mondo })) : "",
      spento: r.tipo === "gpsSpento"
    }));

    return {
      vistaBigIaaa: true,
      iaaaAcceso: acceso,
      iaaaBonus: acceso ? IAAA_BONUS_GRANDE : IAAA_BONUS_BASE,
      iaaaBase: IAAA_BONUS_BASE,
      iaaaGrande: IAAA_BONUS_GRANDE,
      iaaaTelemetria: righe
    };
  }

  /**
   * Il calendario: che giorno e' nel mondo, cosa c'e' in programma, e cosa
   * fai della settimana.
   *
   * La griglia del mese e' una griglia vera — sette colonne, la settimana
   * che comincia di lunedi' come in Europa — e i giorni che sporgono dal
   * mese sono resi lo stesso, spenti, perche' una griglia con dei buchi si
   * legge peggio di una piena.
   *
   * Il giorno scelto sta in `stato.giorno`, il mese sfogliato in
   * `stato.mese` (uno scarto in mesi da oggi, non una data). La griglia la
   * costruisce `grigliaMese()`: qui si aggiunge solo quello che il
   * calendario non sa da solo — qual e' oggi, qual e' aperto, dove c'e'
   * qualcosa in programma.
   */
  #contestoCalendario() {
    const oggi = istante();
    const chiaveOggi = chiaveGiorno(oggi);
    const scarto = Number(this.stato.mese) || 0;
    const scelto = this.stato.giorno ?? chiaveOggi;

    const conEventi = new Set(calendarioPubblico().map(v => v.giorno));
    const { primo, celle } = grigliaMese(scarto, oggi);

    for (const c of celle) {
      if (c.fuori) continue;
      c.oggi = c.chiave === chiaveOggi;
      c.scelto = c.chiave === scelto;
      c.punto = conEventi.has(c.chiave);
    }

    const dataScelta = daChiaveGiorno(scelto);
    const eventi = calendarioPubblico()
      .filter(v => v.giorno === scelto)
      .map(v => ({ id: v.id, titolo: v.titolo || "—", testo: v.testo ?? "" }));

    // Il prossimo che arriva, da oggi in avanti: un calendario che non dice
    // cosa sta per succedere non serve a niente.
    const prossimi = calendarioPubblico()
      .filter(v => v.giorno >= chiaveOggi)
      .sort((a, b) => a.giorno.localeCompare(b.giorno))
      .slice(0, 4)
      .map(v => ({
        id: v.id,
        titolo: v.titolo || "—",
        quando: formattaData(daChiaveGiorno(v.giorno) ?? oggi,
          { day: "numeric", month: "short" }),
        oggi: v.giorno === chiaveOggi
      }));

    // Le scadenze: quello che ti verra' addebitato, e quando. Non e' un
    // elenco archiviato — si ricava da dove i numeri stanno gia': il canone
    // dalla Casa, l'abbonamento dall'App che ce l'ha. Chi aggiunge una spesa
    // ricorrente la aggiunga qui, non in un secondo registro.
    const casa = statoCasa(this.attore);
    // Il primo del mese che viene. Passa da `istante()` e non da una data
    // costruita a mano: la data del mondo e' il contatore piu' `dataZero`,
    // e un `new Date(worldTime * 1000)` finirebbe nel 1970.
    const primoProssimo = istante(oraMondo() + secondiAlMeseProssimo(oggi));
    const scadenze = [];

    if (casa.totale > 0) {
      scadenze.push({
        chiave: "casa",
        titolo: game.i18n.localize("CPRX.CasaCausale"),
        nota: etichettaCasa(alloggi()[casa.alloggio]),
        quando: formattaData(primoProssimo, { day: "numeric", month: "short" }),
        importo: -casa.totale
      });
    }

    if (appInstallate(this.attore).includes("brainwasher")) {
      scadenze.push({
        chiave: "brainwasher",
        titolo: APP_ACQUISTABILI.brainwasher.nome,
        nota: game.i18n.localize("CPRX.CalMensile"),
        quando: formattaData(primoProssimo, { day: "numeric", month: "short" }),
        importo: -APP_ACQUISTABILI.brainwasher.prezzo
      });
    }

    return {
      vistaCalendario: true,
      etichettaApp: game.i18n.localize("CPRX.AppCalendario"),
      iconaApp: APP.calendario.icona,
      scadenze,
      haScadenze: scadenze.length > 0,

      /* --- oggi --- */
      oggiLungo: formattaData(oggi),
      oggiOra: istante().toLocaleTimeString(game.i18n.lang,
        { hour: "2-digit", minute: "2-digit", timeZone: "UTC" }),
      settimanaNumero: settimanaDellAnno(),

      /* --- la griglia --- */
      intestazioneMese: formattaData(primo, { month: "long", year: "numeric" }).toUpperCase(),
      iniziali: GIORNI_INIZIALI.map(k => game.i18n.localize(k)),
      celle,
      seguente: scarto + 1,
      precedente: scarto - 1,
      tornaOggi: scarto !== 0,

      /* --- il giorno aperto --- */
      giornoScelto: scelto,
      giornoLungo: formattaData(dataScelta ?? oggi, { weekday: "long", day: "numeric", month: "long" }),
      eventi,
      haEventi: eventi.length > 0,
      prossimi,
      haProssimi: prossimi.length > 0,

      /* --- il downtime della settimana --- */
      ...this.#contestoDowntime()
    };
  }

  /**
   * La settimana corrente: cosa hai dichiarato di fare, e cosa ne ha detto
   * il master. Una dichiarazione per settimana — il downtime e' la
   * settimana, non un elenco di cose da fare dentro la settimana — e
   * finche' il master non la chiude resta modificabile.
   */
  #contestoDowntime() {
    const settimana = settimanaDiGioco();
    const voci = downtimeDi(this.attore);
    const questa = voci.find(v => v.settimana === settimana) ?? null;
    const chiuso = questa?.stato === "chiuso";

    const attivita = Object.entries(ATTIVITA).map(([chiave, def]) => ({
      chiave,
      etichetta: game.i18n.localize(def.etichetta),
      icona: def.icona,
      scelta: chiave === (questa?.attivita ?? "riposo")
    }));

    return {
      // Il numero mostrato e' quello dell'anno; `settimana` resta la chiave.
      dtSettimana: settimanaDellAnno(),
      dtModulo: this.stato.dichiara === true && !chiuso,
      dtAttivita: attivita,
      dtVoce: questa ? {
        etichetta: game.i18n.localize(ATTIVITA[questa.attivita]?.etichetta ?? "CPRX.DtAffari"),
        icona: ATTIVITA[questa.attivita]?.icona ?? ATTIVITA.affari.icona,
        nota: questa.nota ?? "",
        chiuso,
        esito: questa.esito ?? ""
      } : null,
      // Chiusa dal master non si tocca piu': l'esito e' scritto.
      dtModificabile: !chiuso,
      // Le settimane passate, per ricordarsi cosa si e' fatto.
      dtStorico: voci
        .filter(v => v.settimana !== settimana)
        .slice(0, 6)
        .map(v => ({
          settimana: etichettaSettimana(v.settimana),
          etichetta: game.i18n.localize(ATTIVITA[v.attivita]?.etichetta ?? "CPRX.DtAffari"),
          icona: ATTIVITA[v.attivita]?.icona ?? ATTIVITA.affari.icona,
          esito: v.esito ?? "",
          chiuso: v.stato === "chiuso"
        })),
      dtHaStorico: voci.some(v => v.settimana !== settimana)
    };
  }

  /**
   * Phone: una sola App, quattro linguette in basso — preferiti, recenti,
   * contatti, tastierino. Su un telefono la rubrica non e' un'applicazione
   * a parte, ed era l'unica ragione per cui qui ce n'erano due.
   *
   * La linguetta sta in `stato.telefonoScheda`, di serie il tastierino:
   * aprire il telefono vuol dire poter comporre un numero.
   *
   * Sopra le quattro linguette ce n'e' una quinta che non e' una linguetta:
   * la **scheda di un contatto**, in `stato.contattoNumero`. Prende tutto
   * lo schermo e nasconde le liste, come su un telefono vero — la barra
   * delle linguette resta, e toccarne una chiude la scheda.
   */
  #contestoTelefono() {
    const scheda = ["preferiti", "recenti", "contatti"].includes(this.stato.telefonoScheda)
      ? this.stato.telefonoScheda
      : "tastierino";

    const apertoContatto = !!this.stato.contattoNumero;

    const base = {
      vistaTelefono: true,
      etichettaApp: game.i18n.localize("CPRX.AppTelefono"),
      iconaApp: APP.telefono.icona,
      telefonoScheda: scheda,
      schedaContatto: apertoContatto,
      schedaTastierino: !apertoContatto && scheda === "tastierino",
      schedaRecenti: !apertoContatto && scheda === "recenti",
      schedaContatti: !apertoContatto && scheda === "contatti",
      schedaPreferiti: !apertoContatto && scheda === "preferiti",
      telefonoSchede: [
        { chiave: "preferiti", icona: "fa-solid fa-star", etichetta: game.i18n.localize("CPRX.TelefonoPreferiti"), attiva: !apertoContatto && scheda === "preferiti" },
        { chiave: "recenti", icona: "fa-solid fa-clock-rotate-left", etichetta: game.i18n.localize("CPRX.Recenti"), attiva: !apertoContatto && scheda === "recenti", conteggio: chiamatePerse(this.attore) },
        { chiave: "contatti", icona: APP.contatti.icona, etichetta: game.i18n.localize("CPRX.AppContatti"), attiva: !apertoContatto && scheda === "contatti" },
        { chiave: "tastierino", icona: "fa-solid fa-grip", etichetta: game.i18n.localize("CPRX.TelefonoTastierino"), attiva: !apertoContatto && scheda === "tastierino" }
      ]
    };

    if (apertoContatto) return { ...base, ...this.#contestoContatto() };
    if (scheda === "recenti") return { ...base, ...this.#contestoRecenti() };
    if (scheda === "contatti" || scheda === "preferiti") {
      return { ...base, ...this.#contestoRubrica(scheda === "preferiti") };
    }

    const composto = this.stato.composto ?? "";

    return {
      ...base,
      composto,
      // La riga sotto il display dice a che punto sei: e' la sola cosa che
      // il telefono sa di un numero mentre lo stai ancora scrivendo.
      numeroInfo: game.i18n.localize(composto
        ? (attorePerNumero(normalizzaNumero(composto))
            ? "CPRX.NumeroRaggiungibile"
            : "CPRX.NumeroInComposizione")
        : "CPRX.ComponiNumero"),
      // Le lettere sotto le cifre: su un tastierino ci sono, e senza si vede
      // subito che non e' un telefono.
      tasti: [
        { cifra: "1", lettere: "" }, { cifra: "2", lettere: "ABC" }, { cifra: "3", lettere: "DEF" },
        { cifra: "4", lettere: "GHI" }, { cifra: "5", lettere: "JKL" }, { cifra: "6", lettere: "MNO" },
        { cifra: "7", lettere: "PQRS" }, { cifra: "8", lettere: "TUV" }, { cifra: "9", lettere: "WXYZ" },
        { cifra: "*", lettere: "" }, { cifra: "0", lettere: "+" }, { cifra: "#", lettere: "" }
      ]
    };
  }

  /** Lo storico: una riga per telefonata, con l'esito e l'ora. */
  #contestoRecenti() {
    const ora = (voce) => oraDi(momento(voce));
    const giorno = (voce) => giornoDi(momento(voce));

    const righe = chiamateRecenti(this.attore).map(r => {
      const coperto = this.#coperto(r.numero, r.anonimo);
      return {
        idChiamata: r.idChiamata,
        numero: r.numero,
        coperto,
        gruppo: r.gruppo,
        nome: r.gruppo
          ? (r.nomeGruppo || nomeGruppoPredefinito(r.membri))
          : (coperto ? etichettaCoperta() : (nomePerNumero(this.attore, r.numero) || r.nome || r.numero)),
        // Coperto vuol dire coperto anche qui: nei recenti il numero non si
        // scrive, e il tasto richiama lo stesso perche' passa da `data-numero`.
        // In un gruppo il numero non ce n'e' uno solo, quindi non se ne
        // scrive nessuno.
        etichettaNumero: (coperto || r.gruppo) ? "" : r.numero,
        esito: r.esito,
        persa: r.esito === "persa",
        icona: r.esito === "persa" ? "fa-solid fa-phone-slash"
          : (r.esito === "fatta" ? "fa-solid fa-phone-arrow-up-right" : "fa-solid fa-phone"),
        quando: `${giorno(r)} · ${ora(r)}`
      };
    });

    return { recenti: righe, haRecenti: righe.length > 0 };
  }

  /**
   * La rubrica dentro Phone: chiama, scrivi, apri la scheda. Con
   * `soloPreferiti` e' la stessa lista filtrata — una linguetta in meno da
   * mantenere, e i preferiti sono contatti, non un'altra cosa.
   */
  #contestoRubrica(soloPreferiti = false) {
    const coperti = numeriCoperti(this.attore);
    const cerca = soloPreferiti ? "" : (this.stato.ricerca ?? "").trim().toLowerCase();

    const rubrica = leggiVoci(this.attore, "contatti")
      .filter(v => !soloPreferiti || v.preferito)
      // La ricerca non guarda il numero: un numero coperto non si scrive,
      // e cercarlo lo farebbe emergere da quale riga resta in elenco.
      .filter(v => !cerca || [v.nome, v.ruolo, v.handle]
        .filter(Boolean).join(" ").toLowerCase().includes(cerca))
      .map(v => {
        const numero = v.numero ? normalizzaNumero(v.numero) : "";
        const coperto = !!numero && coperti.has(numero);
        return {
          id: v.id,
          numero,
          coperto,
          preferito: !!v.preferito,
          chiamabile: !!numero,
          iniziale: iniziali(coperto ? etichettaCoperta() : (v.nome || numero || "—")),
          nome: coperto ? etichettaCoperta() : (v.nome || numero || "—"),
          sotto: coperto ? "" : [numero, v.ruolo, v.handle].filter(Boolean).join(" · ")
        };
      });

    return {
      rubrica,
      haRubrica: rubrica.length > 0,
      mostraRubrica: true,
      soloPreferiti,
      ricerca: cerca ? (this.stato.ricerca ?? "") : "",
      // Due elenchi vuoti diversi: «non hai contatti» e «non ne hai messo
      // nessuno fra i preferiti» non sono lo stesso problema.
      vuotoRubrica: game.i18n.localize(
        soloPreferiti ? "CPRX.NessunPreferito" : "CPRX.NessunContatto")
    };
  }

  /**
   * La scheda di un contatto. Si apre da un numero, non da un identificativo
   * di rubrica: cosi' funziona anche per chi in rubrica non c'e' — e per
   * quello che c'e' si trova la voce e si prendono ruolo, handle e note.
   *
   * La copertura vale qui come ovunque: di un numero coperto non si scrive
   * la cifra, non si offre di salvarlo in rubrica e non si apre in modifica.
   */
  #contestoContatto() {
    const numero = normalizzaNumero(this.stato.contattoNumero ?? "");
    const voce = leggiVoci(this.attore, "contatti")
      .find(v => v.numero && normalizzaNumero(v.numero) === numero) ?? null;

    const coperto = this.#coperto(numero, false);
    const nome = coperto
      ? etichettaCoperta()
      : (voce?.nome || nomePerNumero(this.attore, numero) || numero);

    const ora = (voce) => oraDi(momento(voce));
    const giorno = (voce) => giornoDi(momento(voce));

    const storico = chiamateRecenti(this.attore)
      .filter(r => !r.gruppo && r.numero === numero)
      .slice(0, 6)
      .map(r => ({
        esito: r.esito,
        persa: r.esito === "persa",
        icona: r.esito === "persa" ? "fa-solid fa-phone-slash"
          : (r.esito === "fatta" ? "fa-solid fa-phone-arrow-up-right" : "fa-solid fa-phone"),
        etichetta: game.i18n.localize(ESITO_CHIAMATA[r.esito] ?? ESITO_CHIAMATA.fatta),
        quando: `${giorno(r)} · ${ora(r)}`
      }));

    const righe = [];
    if (!coperto) righe.push({ etichetta: game.i18n.localize("CPRX.CampoNumero"), valore: numero });
    if (voce?.ruolo) righe.push({ etichetta: game.i18n.localize("CPRX.CampoRuolo"), valore: voce.ruolo });
    if (voce?.handle) righe.push({ etichetta: game.i18n.localize("CPRX.CampoHandle"), valore: voce.handle });

    return {
      contatto: {
        numero,
        coperto,
        nome,
        iniziale: iniziali(nome),
        sotto: voce?.ruolo || "",
        note: coperto ? "" : (voce?.note || ""),
        id: voce?.id ?? "",
        inRubrica: !!voce,
        preferito: !!voce?.preferito,
        righe,
        storico,
        haStorico: storico.length > 0
      }
    };
  }

  /* ---------------------------------------------------------------- */
  /* App acquistabili con una funzione                                 */
  /* ---------------------------------------------------------------- */

  #intestazioneApp(chiave) {
    const def = APP_ACQUISTABILI[chiave];
    return {
      etichettaApp: def.nome,
      iconaApp: def.icona,
      produttore: def.produttore,
      descrizione: game.i18n.localize(def.descrizione),
      chiaveApp: chiave
    };
  }

  #contestoGladiator() {
    const sfida = sfidaAperta(this.attore);
    const glad = gladiatoreDi(this.attore);
    const bilancio = arenaBilancio(this.attore);

    // Candidati a gladiatore: gli attori che possiedo, meno me stesso — il
    // gladiatore e' una scheda a parte, non il personaggio che lo pilota.
    const candidati = game.actors
      .filter(a => a.isOwner && a.id !== this.attore.id)
      .map(a => ({ id: a.id, nome: a.name, scelto: a.id === glad?.id }))
      .sort((a, b) => a.nome.localeCompare(b.nome));

    return {
      vistaGladiator: true,
      // Tre passi: il tuo gladiatore, chi sfidi, come. Il secondo usa la
      // stessa scelta dalla rubrica dei soldi.
      glScegli: !glad || !!this.stato.glCambia,
      trasf: glad ? this.#contestoTrasferimento("invia") : null,
      composto: this.stato.composto ?? "",
      posta: this.stato.posta ?? "",
      agentInterno: haAgentInterno(this.attore),

      /* --- la scheda del gladiatore --- */
      gladiatore: glad ? {
        id: glad.id,
        nome: glad.name,
        immagine: glad.img,
        ...schedaArena(glad),
        attore: undefined
      } : null,
      candidati,
      haCandidati: candidati.length > 0,

      /* --- classifica --- */
      bilancio,
      haStorico: bilancio.duelli > 0,
      storico: [...arenaStorico(this.attore)].reverse().slice(0, 6).map(v => ({
        ...v,
        etichettaModo: game.i18n.localize(
          v.modo === "amichevole" ? "CPRX.ArenaAmichevole" : "CPRX.ArenaClassificata"),
        quando: giornoDi(momento(v))
      })),

      sfida: sfida ? {
        ...sfida,
        nome: this.#nomeAltro(sfida, sfida.inArrivo),
        amichevole: sfida.modo === "amichevole",
        etichettaModo: game.i18n.localize(
          sfida.modo === "amichevole" ? "CPRX.ArenaAmichevole" : "CPRX.ArenaClassificata")
      } : null
    };
  }

  /**
   * Un numero e' coperto se lo e' il suo filo, o se la voce che lo porta
   * arriva anonima. Un solo posto da chiamare, cosi' nessuna vista si
   * dimentica un pezzo.
   */
  #coperto(numero, anonimo = false) {
    if (vedoInChiaro()) return false;
    if (anonimo) return true;
    const cercato = normalizzaNumero(numero);
    return !!cercato && numeriCoperti(this.attore).has(cercato);
  }

  /** Il nome dell'altro capo di una voce, coperto se ha nascosto il numero. */
  #nomeAltro(voce, inArrivo) {
    const numero = inArrivo ? voce.da : voce.a;
    if (this.#coperto(numero, inArrivo && !!voce.anonimo)) return etichettaCoperta();
    return nomePerNumero(this.attore, numero) || (inArrivo ? voce.daNome : voce.aNome) || numero;
  }

  /**
   * 4Tify: cinque minuti su una copertura entro un metro, un dado in piu'
   * al primo attacco contro di lei. Le coperture da toccare sono gli esempi
   * del Manuale Base coi loro PF — un'informazione che il tavolo usa
   * comunque, ed e' quella che una scansione di sicurezza ti direbbe.
   */
  #contestoFortify() {
    const stato = statoFortify(this.attore);
    const scelta = this.stato.fortifyCop ?? "";
    const storico = leggiVoci(this.attore, "fortifyStorico");
    return {
      vistaFortify: true,
      bersaglio: this.stato.bersaglio ?? "",
      marcatura: stato ? {
        bersaglio: stato.bersaglio,
        pf: stato.pf ?? null,
        quando: oraDi(momento(stato))
      } : null,
      coperture: COPERTURE.map(c => ({
        chiave: c.chiave,
        nome: game.i18n.localize(`CPRX.Cop_${c.chiave}`),
        pf: c.pf,
        scelta: c.chiave === scelta
      })),
      fortifyStorico: [...storico].reverse().slice(0, 8).map(v => ({
        bersaglio: v.bersaglio,
        pf: v.pf ?? null,
        quando: momentoTesto(momento(v)),
        esito: v.id && v.id === stato?.id
          ? game.i18n.localize("CPRX.FortifyInCorso")
          : (v.esito === "usato"
            ? game.i18n.format("CPRX.FortifyUsato", { valore: v.dado ?? "—" })
            : game.i18n.localize("CPRX.FortifySpenta"))
      }))
    };
  }

  /**
   * NCPD: l'elenco degli schedati e nient'altro. Lo compila il master dalla
   * sua console, lo consulta chi ha l'App. Niente ricerche, niente foto: se
   * una faccia non e' in elenco, non e' schedata.
   *
   * Qui dentro non si scrive, e non c'e' un ramo per il GM: un Agent e' il
   * telefono di un personaggio, e da un telefono non si mette gente nel
   * casellario della polizia.
   */
  #contestoNcpd() {
    const voci = schedario();
    const aperta = this.stato.scheda
      ? voci.find(v => v.id === this.stato.scheda) ?? null
      : null;

    return {
      vistaNcpd: true,
      vuoto: voci.length === 0,
      voci: voci.map(v => ({
        id: v.id,
        nome: v.nome,
        riga: [v.alias, v.taglia ? `${v.taglia} eb` : ""].filter(Boolean).join(" · ")
      })),
      scheda: aperta ? {
        id: aperta.id ?? "",
        nome: aperta.nome ?? "",
        alias: aperta.alias ?? "",
        taglia: aperta.taglia ?? "",
        mandati: aperta.mandati ?? "",
        precedenti: aperta.precedenti ?? ""
      } : null
    };
  }

  #contestoMedscan() {
    const stato = statoMedscan(this.attore);
    const eddies = trovaEddies(this.attore);
    const abbonato = abbonatoTrauma(this.attore);
    const def = stato ? MEDSCAN_LIVELLI[stato.livello] : null;

    // Due passi: cosa ti serve, per chi. Il secondo compare solo dopo il
    // primo, e il tasto in fondo dice tutta la frase. Prima c'era un campo
    // «per quale Agent» sopra il listino, e un tasto «Collega» su ogni
    // voce: non si capiva che il campo andava riempito prima.
    const scelta = MEDSCAN_LIVELLI[this.stato.medLivello] ? this.stato.medLivello : "";
    const perAltro = this.stato.medPer === "altro";
    const trasf = perAltro ? this.#contestoTrasferimento("invia") : null;
    const defScelta = scelta ? MEDSCAN_LIVELLI[scelta] : null;
    const prezzoScelta = defScelta ? (abbonato ? 0 : defScelta.prezzo) : 0;
    const perChi = perAltro ? (trasf?.scelto?.nome ?? "") : "";

    return {
      vistaMedscan: true,
      composto: this.stato.composto ?? "",
      eddies: eddies.valore,
      eddiesNoti: eddies.valore !== null,
      abbonato,
      livelli: Object.entries(MEDSCAN_LIVELLI).map(([chiave, l]) => ({
        chiave,
        etichetta: game.i18n.localize(l.etichetta),
        usi: game.i18n.localize(l.usi),
        prezzo: abbonato ? 0 : l.prezzo,
        bonus: l.bonus,
        ore: l.ore,
        scelto: chiave === scelta,
        // L'abbonato non paga: il prezzo non puo' fermarlo.
        troppoCaro: !abbonato && eddies.valore !== null && l.prezzo > eddies.valore
      })),
      medScelta: scelta,
      medPerAltro: perAltro,
      trasf,
      // Pronto: un livello, e — se e' per un altro — a chi.
      medPronto: !!scelta && (!perAltro || !!trasf?.scelto),
      medEtichetta: !scelta ? "" : game.i18n.format(
        perAltro ? "CPRX.MedscanCollegaPer" : "CPRX.MedscanCollegaMe", {
          cosa: game.i18n.localize(defScelta.etichetta),
          chi: perChi || "…",
          prezzo: prezzoScelta ? `${prezzoScelta} eb` : game.i18n.localize("CPRX.MedscanGratis")
        }),
      consulto: stato && !stato.scaduto ? {
        etichetta: game.i18n.localize(def?.etichetta ?? "CPRX.MedscanPronto"),
        usi: game.i18n.localize(def?.usi ?? "CPRX.MedscanUsiPronto"),
        bonus: def?.bonus ?? 1,
        per: stato.per ?? "",
        restano: Math.max(0, Math.round((stato.fino - (game.time?.worldTime ?? 0)) / 60))
      } : null
    };
  }

  #contestoZiggurat() {
    const stato = statoZiggurat(this.attore);
    const citta = stato?.citta ?? "";
    const filtro = (this.stato.categoria ?? "").trim();
    const cerca = (this.stato.ricerca ?? "").trim().toLowerCase();

    // Lo sportello mostra la citta' impostata; se non ne hai impostata
    // nessuna, mostra tutto — meglio troppo che niente.
    const tutte = zigguratDb().filter(v => !citta || !v.citta || v.citta === citta);

    const voci = tutte
      .filter(v => !filtro || v.categoria === filtro)
      .filter(v => !cerca || `${v.nome} ${v.zona} ${v.testo}`.toLowerCase().includes(cerca))
      .map(v => ({
        id: v.id,
        nome: v.nome || "—",
        categoria: game.i18n.localize(ZIGGURAT_CATEGORIE[v.categoria] ?? "CPRX.ZigCatServizi"),
        zona: v.zona ?? "",
        testo: v.testo ?? "",
        aperta: v.id === this.stato.scheda
      }));

    return {
      vistaZiggurat: true,
      citta,
      bonus: ZIGGURAT_BONUS,
      attiva: !!stato,
      ricerca: this.stato.ricerca ?? "",
      categorie: Object.entries(ZIGGURAT_CATEGORIE).map(([chiave, etichetta]) => ({
        chiave,
        etichetta: game.i18n.localize(etichetta),
        attiva: chiave === filtro,
        conteggio: tutte.filter(v => v.categoria === chiave).length
      })),
      filtroAttivo: !!filtro,
      voci,
      vuoto: voci.length === 0,
      dbVuoto: tutte.length === 0
    };
  }

  #contestoElenco(def, voci) {
    // Un contatto che tiene il numero coperto non mostra niente: ne' nome,
    // ne' recapito, ne' numero. Resta la riga, e resta il collegamento.
    const coperti = def.contattabile ? numeriCoperti(this.attore) : new Set();
    const cerca = (this.stato.ricerca ?? "").trim().toLowerCase();

    const righe = voci.map(v => {
      // I contatti con un numero si chiamano e si messaggiano dall'elenco.
      const numero = def.contattabile?.(v) ? normalizzaNumero(v.numero) : null;
      const coperto = !!numero && coperti.has(numero);

      return {
        id: v.id,
        titolo: coperto ? etichettaCoperta() : def.titolo(v),
        sottotitolo: coperto ? "" : def.sottotitolo(v),
        // Il corpo per intero, non la scia: una nota si legge dall'elenco,
        // e tre righe dicono molto piu' di sessanta caratteri. Senza i
        // segni: l'elenco taglia a tre righe, e un `**` mozzato si legge
        // peggio del testo. Formattata la si legge aprendola.
        corpo: coperto ? "" : (def.formatta ? testoNota(v.testo) : (v.testo ?? "")),
        spunte: def.formatta ? spunteNota(v.testo) : null,
        quando: v.creato
          ? giornoDi(momento(v), { day: "2-digit", month: "short" }).toUpperCase()
          : "",
        stato: v.stato ?? null,
        daMaster: !!v.daMaster,
        numero,
        coperto
      };
    })
      // La ricerca gira su quello che si vede gia': una riga coperta porta
      // `???` e una stringa vuota, quindi non c'e' niente da far emergere.
      .filter(r => !cerca || `${r.titolo} ${r.sottotitolo}`.toLowerCase().includes(cerca));

    return {
      vistaLista: true,
      formattato: !!def.formatta,
      etichettaApp: game.i18n.localize(def.etichetta),
      iconaApp: def.icona,
      // Il tasto in fondo dice cosa aggiunge, non «nuova voce»: in Note e'
      // una nota, in rubrica un contatto.
      etichettaNuovo: game.i18n.localize(def.nuovo ?? "CPRX.NuovaVoce"),
      ricerca: this.stato.ricerca ?? "",
      vuoto: righe.length === 0,
      voci: righe
    };
  }

  /**
   * Gli Incarichi. Una scheda per lavoro invece di una riga: committente,
   * descrizione, avanzamento e paga stanno tutti sul lavoro, e in un elenco
   * a righe l'unica cosa che si leggeva era il titolo.
   *
   * L'avanzamento non e' un campo — nessuno lo terrebbe aggiornato: viene
   * dallo stato, che e' l'unica cosa che al tavolo si cambia davvero.
   */
  #contestoLavori(def, voci) {
    const AVANZAMENTO = { proposto: 5, corso: 55, concluso: 100, fallito: 100 };
    const chiusi = this.stato.filtroGig === "chiusi";

    // Prima quelli del master, poi i propri. Un incarico del master non si
    // modifica da qui: lo stato lo cambia lui dalla console, e la riga lo
    // dice — «per tutta la squadra» o «solo per te».
    const delMaster = incarichiPer(this.attore)
      .slice()
      .sort((a, b) => (b.creato ?? 0) - (a.creato ?? 0))
      .map(v => ({ ...v, _master: true }));

    const righe = [...delMaster, ...voci]
      .filter(v => {
        const finito = v.stato === "concluso" || v.stato === "fallito";
        return chiusi ? finito : !finito;
      })
      .map(v => ({
        id: v.id,
        titolo: def.titolo(v),
        committente: v.committente ?? "",
        iniziale: iniziali(v.committente || def.titolo(v)),
        dettagli: v.dettagli ?? "",
        ricompensa: v.ricompensa ? `${v.ricompensa} eb` : "",
        stato: v.stato ?? "proposto",
        etichettaStato: etichettaStatoIncarico(v.stato),
        avanzamento: AVANZAMENTO[v.stato] ?? 5,
        daMaster: !!v.daMaster || !!v._master,
        delMaster: !!v._master,
        etichettaPer: v._master
          ? game.i18n.localize(v.per === "*" ? "CPRX.GigPerSquadra" : "CPRX.GigPerTe")
          : "",
        perSquadra: v._master && v.per === "*"
      }));

    return {
      vistaLavori: true,
      etichettaApp: game.i18n.localize(def.etichetta),
      iconaApp: def.icona,
      vuoto: righe.length === 0,
      lavori: righe,
      filtriGig: [
        { chiave: "aperti", etichetta: game.i18n.localize("CPRX.GigAttivi"), attiva: !chiusi },
        { chiave: "chiusi", etichetta: game.i18n.localize("CPRX.GigCompletati"), attiva: chiusi }
      ]
    };
  }

  #contestoModulo(def, voci) {
    const esistente = this.stato.modifica === "nuovo"
      ? {}
      : voci.find(v => v.id === this.stato.modifica) ?? {};

    return {
      vistaForm: true,
      etichettaApp: game.i18n.localize(def.etichetta),
      nuovo: this.stato.modifica === "nuovo",
      campi: def.campi.map(c => ({
        chiave: c.chiave,
        etichetta: game.i18n.localize(c.etichetta),
        richiesto: !!c.richiesto,
        valore: esistente[c.chiave] ?? c.predefinito ?? "",
        eTesto: c.tipo === "text",
        eNumero: c.tipo === "number",
        eArea: c.tipo === "textarea",
        righe: c.righe ?? 4,
        aiuto: c.aiuto ? game.i18n.localize(c.aiuto) : "",
        eSelect: c.tipo === "select",
        eCheck: c.tipo === "check",
        acceso: c.tipo === "check" && !!esistente[c.chiave],
        opzioni: (c.opzioni ?? []).map(o => ({
          valore: o.valore,
          etichetta: game.i18n.localize(o.etichetta),
          selezionato: (esistente[c.chiave] ?? c.predefinito) === o.valore
        }))
      }))
    };
  }

  /**
   * Una nota aperta: il testo formattato per intero, e le caselle che si
   * spuntano toccandole. La matita porta al modulo, e salvando si torna
   * qui — `notaAperta` resta in `stato` mentre si modifica.
   */
  #contestoNota(def, nota) {
    const spunte = spunteNota(nota.testo);
    return {
      vistaNota: true,
      etichettaApp: game.i18n.localize(def.etichetta),
      iconaApp: def.icona,
      nota: {
        id: nota.id,
        titolo: def.titolo(nota),
        quando: nota.creato ? momentoTesto(momento(nota)) : "",
        daMaster: !!nota.daMaster,
        html: formattaNota(nota.testo, { spuntabile: this.puoScrivere, id: nota.id }),
        vuota: !String(nota.testo ?? "").trim(),
        spunte: spunte.totali ? spunte : null
      }
    };
  }

  /** App Store: si compra una volta, poi si installa e disinstalla a piacere. */
  #contestoAppStore() {
    const eddies = trovaEddies(this.attore);
    const possedute = appPossedute(this.attore);
    const installate = appInstallate(this.attore);

    const fascia = ["gratis", "pagamento"].includes(this.stato.fascia)
      ? this.stato.fascia
      : "tutte";
    const cerca = (this.stato.ricerca ?? "").trim().toLowerCase();

    const catalogo = Object.entries(APP_ACQUISTABILI)
      .filter(([, def]) => fascia === "tutte"
        || (fascia === "gratis" ? def.prezzo === 0 : def.prezzo > 0))
      .filter(([, def]) => !cerca
        || `${def.nome} ${def.produttore}`.toLowerCase().includes(cerca))
      .map(([chiave, def]) => ({
        chiave,
        nome: def.nome,
        produttore: def.produttore,
        icona: def.icona,
        prezzo: def.prezzo,
        gratuita: def.prezzo === 0,
        disponibilita: game.i18n.localize(def.disponibilita),
        descrizione: game.i18n.localize(def.descrizione),
        posseduta: possedute.includes(chiave),
        installata: installate.includes(chiave),
        // Un'App di serie sta in catalogo — e' li' che si legge cosa fa —
        // ma non ha tasti: non c'e' niente da comprare e niente da togliere.
        diSerie: !!def.diSerie,
        // Un'App che la mette il master resta in catalogo per la stessa
        // ragione, ma i tasti li vede solo lui.
        soloMaster: !!def.soloMaster && !game.user.isGM,
        troppoCara: eddies.valore !== null && def.prezzo > eddies.valore
      }));

    return {
      vistaAppStore: true,
      etichettaApp: game.i18n.localize("CPRX.AppStore"),
      iconaApp: APP.appstore.icona,
      eddies: eddies.valore,
      eddiesNoti: eddies.valore !== null,
      ricerca: this.stato.ricerca ?? "",
      fasce: [
        { chiave: "tutte", etichetta: game.i18n.localize("CPRX.FiltroTutte"), attiva: fascia === "tutte" },
        { chiave: "gratis", etichetta: game.i18n.localize("CPRX.StoreGratuite"), attiva: fascia === "gratis" },
        { chiave: "pagamento", etichetta: game.i18n.localize("CPRX.StoreAPagamento"), attiva: fascia === "pagamento" }
      ],
      vuoto: catalogo.length === 0,
      catalogo
    };
  }

  #contestoAppInstallata(chiave) {
    const def = APP_ACQUISTABILI[chiave];
    return {
      vistaInstallata: true,
      etichettaApp: def.nome,
      iconaApp: def.icona,
      produttore: def.produttore,
      descrizione: game.i18n.localize(def.descrizione),
      chiaveApp: chiave
    };
  }

  /**
   * Vetrina. Due schermate, non una sola piena di filtri: finche' non hai
   * scelto vedi il banco delle categorie, appena scegli vedi la merce con
   * una briciola in cima per tornare indietro. La ricerca sta sempre in
   * alto e funziona anche senza aver scelto niente — prima bisognava
   * aprire un menu a scomparsa per fare qualunque cosa.
   */
  async #contestoNegozio() {
    const eddies = trovaEddies(this.attore);

    // Il catalogo non si aspetta piu' dentro il ridisegno: la finestra
    // restava ferma per i secondi dell'indicizzazione, senza dire niente.
    // Finche' non e' pronto la Vetrina mostra a che punto e', e si
    // ridisegna da sola quando ha finito.
    const tutti = catalogoPronto();
    if (!tutti) {
      this._attesaCatalogo ??= catalogo().then(() => {
        this._attesaCatalogo = null;
        if (this.stato.app === "negozio") this.aggiorna();
      });
      const { fatti, totali } = avanzamentoCatalogo();
      return {
        vistaNegozio: true,
        etichettaApp: game.i18n.localize("CPRX.AppNegozio"),
        iconaApp: APP.negozio.icona,
        eddies: eddies.valore,
        eddiesNoti: eddies.valore !== null,
        caricamento: { fatti, totali }
      };
    }
    const cerca = (this.stato.ricerca ?? "").trim().toLowerCase();
    const categoria = this.stato.categoria ?? null;

    const conteggi = new Map();
    for (const a of tutti) conteggi.set(a.tipo, (conteggi.get(a.tipo) ?? 0) + 1);

    const categorie = [...conteggi.keys()].sort((a, b) => {
      const ia = ORDINE_TIPI.indexOf(a), ib = ORDINE_TIPI.indexOf(b);
      return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
    }).map(tipo => ({
      tipo,
      etichetta: etichettaTipo(tipo),
      conteggio: conteggi.get(tipo),
      attiva: categoria === tipo
    }));

    let articoli = categoria
      ? tutti.filter(a => a.tipo === categoria)
      : (cerca ? tutti : []);

    // Sottocategorie: si sceglie l'asse che divide meglio la categoria aperta.
    let sottocategorie = [];
    let campoSotto = null;

    if (categoria) {
      campoSotto = assePerCategoria(categoria, articoli);

      if (campoSotto) {
        const gruppi = new Map();
        for (const a of articoli) {
          const v = a.sotto?.[campoSotto];
          if (v) gruppi.set(v, (gruppi.get(v) ?? 0) + 1);
        }
        sottocategorie = [...gruppi.entries()]
          .sort((a, b) => a[0].localeCompare(b[0]))
          .map(([valore, conteggio]) => ({
            valore,
            etichetta: leggibile(valore),
            conteggio,
            attiva: this.stato.sotto === valore
          }));
      }
    }

    if (campoSotto && this.stato.sotto) {
      articoli = articoli.filter(a => a.sotto?.[campoSotto] === this.stato.sotto);
    }

    if (cerca) articoli = articoli.filter(a => a.nome.toLowerCase().includes(cerca));
    if (this.stato.soloAbbordabili && eddies.valore !== null) {
      articoli = articoli.filter(a => a.prezzo !== null && a.prezzo <= eddies.valore);
    }

    articoli = articoli.slice().sort((a, b) => (a.prezzo ?? Infinity) - (b.prezzo ?? Infinity));

    const totale = articoli.length;
    const limite = 80;

    return {
      vistaNegozio: true,
      etichettaApp: game.i18n.localize("CPRX.AppNegozio"),
      iconaApp: APP.negozio.icona,
      categorie,
      sottocategorie,
      haSotto: sottocategorie.length > 0,
      categoriaAperta: categoria ? etichettaTipo(categoria) : null,
      // Due schermate: il banco delle categorie, oppure la merce.
      alBanco: !categoria && !cerca,
      sottoAperta: this.stato.sotto ? leggibile(this.stato.sotto) : null,
      ricerca: this.stato.ricerca ?? "",
      soloAbbordabili: !!this.stato.soloAbbordabili,
      eddies: eddies.valore,
      eddiesNoti: eddies.valore !== null,
      quantiMostrati: Math.min(totale, limite),
      totale,
      articoli: articoli.slice(0, limite).map(a => ({
        ...a,
        etichettaTipo: etichettaTipo(a.tipo),
        prezzoTesto: a.prezzo === null ? "—" : `${a.prezzo} eb`,
        troppoCaro: eddies.valore !== null && a.prezzo !== null && a.prezzo > eddies.valore,
        acquistabile: a.prezzo !== null
      })),
      troncato: totale > limite,
      vuoto: totale === 0 && (!!categoria || !!cerca)
    };
  }

  /**
   * Le impostazioni come su un telefono vero: in cima chi sei, sotto un
   * elenco di sezioni, e ogni sezione una schermata sua
   * (`stato.impSezione`). Prima era tutto in una colonna — tema, sfondo,
   * numero, nomi, accento, backup — e sembrava un modulo da compilare.
   *
   * Nessun interruttore finto: ogni riga e' un dato o un'impostazione che
   * il modulo ha davvero. Le impostazioni client (suoni, apertura sulle
   * chiamate, righe di scansione) erano solo nel menu di Foundry, e qui
   * finalmente si trovano dove le cerca chi ha il telefono in mano.
   */
  #contestoImpostazioni() {
    const temaAttuale = game.settings.get(MODULO, "tema");
    const sezione = this.stato.impSezione ?? null;
    const contatti = leggiVoci(this.attore, "contatti");
    const coperti = contatti.filter(c => c.nascosto).length;
    const comprate = appInstallate(this.attore).filter(k => APP_ACQUISTABILI[k] && !APP_ACQUISTABILI[k].diSerie);
    const limite = Math.max(1, Number(game.settings.get(MODULO, "limiteFilo")) || 300);
    const archivio = filo(this.attore).length;
    const leva = (chiave) => !!game.settings.get(MODULO, chiave);
    const nomeTema = game.i18n.localize(TEMI[temaAttuale] ?? "");

    const voce = (chiave, icona, valore) => ({
      chiave, icona, valore,
      nome: game.i18n.localize(`CPRX.ImpSez_${chiave}`)
    });

    return {
      vistaImpostazioni: true,
      impSezione: sezione,
      impTitolo: sezione ? game.i18n.localize(`CPRX.ImpSez_${sezione}`) : game.i18n.localize("CPRX.Impostazioni"),
      impElenco: !sezione,
      [`imp_${sezione ?? "elenco"}`]: true,

      // L'elenco: tre gruppi, come le impostazioni di un telefono.
      impGruppi: [
        { nome: game.i18n.localize("CPRX.ImpGruppoTuo"), voci: [
          voce("aspetto", "fa-solid fa-palette", nomeTema),
          voce("suoni", "fa-solid fa-bell", leva("suoni") ? game.i18n.localize("CPRX.Acceso") : game.i18n.localize("CPRX.Spento"))
        ] },
        { nome: game.i18n.localize("CPRX.ImpGruppoRete"), voci: [
          voce("privacy", "fa-solid fa-user-secret",
            coperti ? game.i18n.format("CPRX.ImpCoperti", { n: coperti }) : numeroDi(this.attore)),
          voce("app", "fa-solid fa-table-cells", String(comprate.length))
        ] },
        { nome: game.i18n.localize("CPRX.ImpGruppoDispositivo"), voci: [
          voce("dispositivo", "fa-solid fa-microchip", this.#modelloAgent()),
          ...(this.puoScrivere ? [voce("backup", "fa-solid fa-box-archive", "")] : [])
        ] }
      ],

      temi: Object.entries(TEMI).map(([chiave, etichetta]) => ({
        chiave,
        etichetta: game.i18n.localize(etichetta),
        attivo: chiave === temaAttuale
      })),
      accento: game.settings.get(MODULO, "accento") ?? "",
      handle: this.attore.getFlag(MODULO, "handle") ?? "",
      nomeVero: this.attore.getFlag(MODULO, "nomeVero") ?? "",
      // Due caselle e un interruttore: l'Agent ti chiama con l'una o con
      // l'altra. Non c'e' piu' un terzo nome da inventare.
      salutoHandle: salutoCon(this.attore) === "handle",
      numero: numeroDi(this.attore),
      // La scheda d'identita' in cima: chi sei e su che linea, come sul
      // telefono vero.
      iniziale: iniziali(this.appellativo),
      identitaNome: this.appellativo,
      identitaRiga: `${this.#modelloAgent()} · ${numeroDi(this.attore)}`,
      agentInterno: !!this.attore.getFlag(MODULO, "agentInterno"),
      gps: !!this.attore.getFlag(MODULO, "gps"),

      // Suoni e notifiche: le impostazioni client del modulo. Valgono per
      // chi ha il monitor davanti, non per il personaggio — e la sezione
      // lo dice.
      scanlines: leva("scanlines"),
      impLeve: ["suoni", "apriSuChiamata", "avvisaModifiche"].map(chiave => ({
        chiave, acceso: leva(chiave),
        nome: game.i18n.localize(`CPRX.ImpLeva_${chiave}`),
        nota: game.i18n.localize(`CPRX.ImpLevaNota_${chiave}`)
      })),

      // Privacy: verso chi il numero esce coperto. Il segno sta sulla voce
      // di rubrica, e qui si vede tutto insieme.
      impContatti: contatti.map(c => ({
        id: c.id, nome: c.nome || "—", nascosto: !!c.nascosto
      })),
      impCoperti: coperti,

      // Le App comprate e installate: quelle di serie non si tolgono e
      // non stanno qui.
      impApp: comprate.map(k => ({
        chiave: k,
        nome: nomeAppPer(this.attore, k),
        produttore: APP_ACQUISTABILI[k].produttore ?? "",
        icona: APP_ACQUISTABILI[k].icona,
        mensile: !!APP_ACQUISTABILI[k].mensile,
        fissa: !!APP_ACQUISTABILI[k].soloMaster && !game.user.isGM
      })),

      // Info dispositivo: solo cose che l'Agent sa di se'.
      impInfo: [
        { nome: game.i18n.localize("CPRX.Dispositivo"), valore: this.#modelloAgent() },
        { nome: game.i18n.localize("CPRX.NumeroSerie"), valore: serialeDi(this.attore) },
        { nome: game.i18n.localize("CPRX.NumeroAgent"), valore: numeroDi(this.attore) || "—" },
        { nome: game.i18n.localize("CPRX.ImpArchivio"), valore: `${archivio} / ${limite}` },
        { nome: game.i18n.localize("CPRX.ImpAppInstallate"), valore: String(appInstallate(this.attore).length) },
        { nome: game.i18n.localize("CPRX.ImpSistema"), valore: `CPRX OS ${game.modules.get(MODULO)?.version ?? ""}`.trim() }
      ],
      impArchivioPercento: Math.min(100, Math.round((archivio / limite) * 100)),

      // Lo sfondo. La prima tessera e' «nessuno»: senza, l'unico modo di
      // tornare al fondo del tema sarebbe non averne mai scelto uno.
      sfondoScelto: sfondoDi(this.attore),
      sfondoNome: SFONDI.find(s => s.chiave === sfondoDi(this.attore))?.etichetta
        ?? game.i18n.localize("CPRX.SfondoNessuno"),
      sfondi: [
        {
          chiave: "",
          etichetta: game.i18n.localize("CPRX.SfondoNessuno"),
          url: "",
          scelto: sfondoDi(this.attore) === ""
        },
        ...SFONDI.map(s => ({
          chiave: s.chiave,
          etichetta: s.etichetta,
          url: percorsoSfondo(s.chiave),
          scelto: s.chiave === sfondoDi(this.attore)
        }))
      ]
    };
  }

  /* ---------------------------------------------------------------- */
  /* Presentazione                                                     */
  /* ---------------------------------------------------------------- */

  /**
   * Il ridisegno che arriva **da fuori**: il postino che archivia, un altro
   * che ti scrive, l'orologio che avanza, il master che tocca la scheda.
   *
   * Un ridisegno ricostruisce il DOM, quindi senza questo quello che stavi
   * scrivendo spariva appena qualcun altro mandava un messaggio. Qui i campi
   * si fotografano prima e si rimettono dopo, se la schermata e' la stessa.
   *
   * I ridisegni delle tue azioni restano `render()` e **non** conservano
   * niente, di proposito: dopo «invia» il campo deve tornare vuoto, e
   * conservarlo rimetterebbe sotto le dita il messaggio appena mandato.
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
    for (const campo of this.element.querySelectorAll("input[name], textarea[name]")) {
      if (CAMPI_NON_CONSERVATI.has(campo.type)) continue;
      if (!(campo.name in valori)) valori[campo.name] = campo.value;
    }
    const attivo = document.activeElement;
    const fuoco = attivo?.name && this.element.contains(attivo)
      ? { nome: attivo.name, inizio: attivo.selectionStart, fine: attivo.selectionEnd }
      : null;
    this._campiSalvati = { chiave: this._chiaveVista, valori, fuoco };
  }

  /** Rimette i campi fotografati da `_preRender`, solo sulla stessa schermata. */
  #rimettiCampi() {
    const salvati = this._campiSalvati;
    this._campiSalvati = null;
    if (!salvati || salvati.chiave !== this._chiaveVista) return;

    for (const [nome, valore] of Object.entries(salvati.valori)) {
      const campo = this.element.querySelector(`[name="${CSS.escape(nome)}"]`);
      if (!campo || CAMPI_NON_CONSERVATI.has(campo.type)) continue;
      campo.value = valore;
    }
    if (salvati.fuoco) {
      const campo = this.element.querySelector(`[name="${CSS.escape(salvati.fuoco.nome)}"]`);
      if (campo) {
        campo.focus({ preventScroll: true });
        try { campo.setSelectionRange(salvati.fuoco.inizio, salvati.fuoco.fine); } catch { /* non e' un campo di testo */ }
      }
    }
  }

  _onRender(context, options) {
    super._onRender?.(context, options);
    this.#applicaTema();

    // La schermata e' la navigazione piu' la pagina della home: se resta la
    // stessa, i campi fotografati prima del ridisegno tornano al loro posto.
    this._chiaveVista = JSON.stringify([this.stato, this._pagina ?? 0]);
    this.#rimettiCampi();
    this.#gestisciStriscia(context.banner);

    if (!this._avviato) {
      this._avviato = true;
      this.element.classList.add("in-avvio");
      window.setTimeout(() => this.element?.classList.remove("in-avvio"), 800);
    }

    this.#avviaOrologio();
    this.#avviaRoach();
    this.#avviaAttesaCatalogo(context.caricamento);
    this.#agganciaTrascinamento();

    // ZPost: scegliere dalla rubrica riempie il campo del numero, senza
    // ridisegnare — un `render()` qui butterebbe via oggetto e testo. Una
    // tendina si ascolta al cambio: le azioni di ApplicationV2 sono clic.
    this.element.querySelector('select[name="zpostRubrica"]')
      ?.addEventListener("change", (evento) => {
        const campo = this.element.querySelector('[name="composto"]');
        if (campo) campo.value = evento.currentTarget.value ?? "";
      });

    // Soldi, passo «quanto»: scrivere l'importo aggiorna la frase del tasto
    // — «Invia 340 eb a Rogue» — senza ridisegnare, che toglierebbe il
    // fuoco dal campo a ogni cifra.
    const campoImporto = this.element.querySelector("[data-trasf-importo]");
    campoImporto?.addEventListener("input", () => this.#scriviImporto(campoImporto.value));

    // Garden e Patch Pro: il contatore dei caratteri si aggiorna scrivendo
    // sul DOM, non ridisegnando — un render a ogni lettera toglie il fuoco.
    for (const campo of this.element.querySelectorAll("[data-conta-caratteri]")) {
      const chiave = campo.dataset.contaCaratteri;
      const contatore = this.element.querySelector(`[data-contatore="${chiave}"]`);
      const massimo = Number(campo.getAttribute("maxlength")) || GARDEN_CARATTERI;
      const aggiorna = () => {
        const restano = massimo - campo.value.length;
        if (contatore) {
          contatore.textContent = String(restano);
          contatore.classList.toggle("poco", restano <= 20);
          contatore.style.setProperty("--pieno", `${Math.min(100, campo.value.length / massimo * 100)}%`);
        }
        for (const tasto of this.element.querySelectorAll(`[data-serve-testo="${chiave}"]`)) {
          tasto.disabled = !campo.value.trim();
        }
      };
      campo.addEventListener("input", aggiorna);
      aggiorna();
    }

    // La creazione di un elfo tiene il conto mentre scegli, scrivendo sul
    // DOM: un ridisegno a ogni tendina riporterebbe tutto ai valori di serie.
    // La regola e' la stessa del salvataggio, `eloValidaCreazione()`.
    const creaElfo = this.element.querySelector("[data-elo-crea]");
    if (creaElfo) {
      const aggiorna = () => {
        const valore = (nome) => Number.parseInt(creaElfo.querySelector(`[name="${nome}"]`)?.value, 10) || 0;
        const pietra = !!creaElfo.querySelector('[name="eloPietra"]')?.checked;
        const magia = creaElfo.querySelector('[name="eloAbil-magia"]');
        if (magia) {
          magia.disabled = !pietra;
          if (!pietra) magia.value = "0";
        }
        const stat = Object.fromEntries(ELO_STAT.map(k => [k, valore(`eloStat-${k}`)]));
        const abilita = Object.fromEntries(ELO_ABILITA.map(a => [a.chiave, valore(`eloAbil-${a.chiave}`)]));
        const esito = eloValidaCreazione({ stat, abilita, pietra });
        const scrivi = (chiave, usati, totale, giusto) => {
          const elemento = creaElfo.querySelector(`[data-elo-conta="${chiave}"]`);
          if (!elemento) return;
          elemento.textContent = `${usati} / ${totale}`;
          elemento.classList.toggle("giusto", giusto);
          elemento.classList.toggle("troppo", usati > totale);
        };
        scrivi("stat", esito.puntiStat, ELO_CREAZIONE.puntiStat, esito.puntiStat === ELO_CREAZIONE.puntiStat);
        scrivi("abilita", esito.puntiAbilita, ELO_CREAZIONE.puntiAbilita, esito.puntiAbilita === ELO_CREAZIONE.puntiAbilita);
        const pf = creaElfo.querySelector("[data-elo-pf]");
        if (pf) pf.textContent = String(eloPf(stat).max);
        const nome = creaElfo.querySelector('[name="eloNome"]')?.value.trim();
        for (const tasto of creaElfo.querySelectorAll('[data-action="eloCrea"]')) tasto.disabled = !esito.ok || !nome;
      };
      creaElfo.addEventListener("change", aggiorna);
      creaElfo.addEventListener("input", aggiorna);
      aggiorna();
    }

    // Salendo di Rango dal 4 in poi, le abilita' normali si scelgono a due a
    // due: il tasto si accende con due spunte, e una terza non si mette.
    const dueAbilita = this.element.querySelector("[data-elo-due]");
    if (dueAbilita) {
      const aggiorna = () => {
        const spuntate = dueAbilita.querySelectorAll('[name="eloDue"]:checked').length;
        for (const casella of dueAbilita.querySelectorAll('[name="eloDue"]')) {
          casella.disabled = !casella.checked && spuntate >= 2;
        }
        for (const tasto of dueAbilita.querySelectorAll('[data-action="eloSali"]')) tasto.disabled = spuntate !== 2;
      };
      dueAbilita.addEventListener("change", aggiorna);
      aggiorna();
    }

    // Scorrimento conservato: dopo un acquisto la lista deve restare dov'era.
    // Sulla home scorre la pagina attiva, non il contenitore che le tiene
    // affiancate — quello si muove in orizzontale e non scorre mai.
    const schermo = this.element.querySelector(".agent-pagina.attiva")
      ?? this.element.querySelector(".agent-schermo");
    if (schermo) {
      schermo.scrollTop = this._scorrimento ?? 0;
      schermo.addEventListener("scroll", () => { this._scorrimento = schermo.scrollTop; });
    }

    // Le frecce cambiano pagina solo mentre la home e' aperta: dentro un'App
    // non devono fare niente, nemmeno un ridisegno a vuoto.
    if (context.vistaHome) this.#agganciaScorrimentoPagine();
    else this.#staccaTasti();

    const ricerca = this.element.querySelector('[name="ricerca"]');
    if (ricerca) {
      ricerca.addEventListener("keydown", (evento) => {
        if (evento.key !== "Enter") return;
        evento.preventDefault();
        this.stato.ricerca = ricerca.value;
        this._scorrimento = 0;
        this.render();
      });
    }

    // Filo dei messaggi: Invio manda, Maiusc+Invio va a capo, e il filo si
    // apre gia' in fondo, sull'ultimo messaggio arrivato.
    const testo = this.element.querySelector('[name="testo"]');
    if (testo && context.vistaConversazione) {
      testo.addEventListener("keydown", (evento) => {
        if (evento.key !== "Enter" || evento.shiftKey) return;
        evento.preventDefault();
        Agent.#onInviaSms.call(this);
      });
      if (schermo) {
        schermo.scrollTop = schermo.scrollHeight;
        this._scorrimento = schermo.scrollTop;
      }
    }

    // Il cronometro serve anche alla striscia del secondo piano: li' la
    // chiamata e' aperta per definizione, quindi `inCorso` e' vero.
    this.#avviaCronometro(
      context.vistaChiamata ? context.chiamata
        : (context.chiamataBarra ? { inCorso: true, rispostaQuando: chiamataCorrente(this.attore)?.rispostaQuando, scadeFra: 0 } : null));
  }

  _onClose(options) {
    this.#fermaOrologio();
    this.#fermaCronometro();
    this.#fermaRoach();
    this.#fermaAttesaCatalogo();
    this.#staccaTasti();
    this.#staccaTrascinamento();
    this._avviato = false;
    // Chiudere la finestra e' mettere via il telefono: si riblocca.
    this._sbloccato = false;
    window.clearTimeout(this._timerStriscia);
    this._timerStriscia = null;
    super._onClose?.(options);
  }

  /**
   * Senza cornice, il manico lo fa la targhetta. Il movimento si scrive con
   * `setPosition()`, che funziona anche a finestra senza cornice, e gli
   * ascoltatori stanno su `window` — quindi vanno staccati, altrimenti
   * restano appesi come quelli delle frecce (trappola 19).
   *
   * Il tasto di chiusura sta dentro la targhetta e non deve trascinare: un
   * `closest("button")` lo esclude.
   */
  #agganciaTrascinamento() {
    this.#staccaTrascinamento();

    const manico = this.element?.querySelector("[data-manico]");
    if (!manico) return;

    const parti = (evento) => {
      if (evento.button !== 0 || evento.target.closest("button")) return;
      evento.preventDefault();
      this.bringToFront();

      const inizio = {
        x: evento.clientX,
        y: evento.clientY,
        left: this.position.left,
        top: this.position.top
      };

      const muovi = (e) => this.setPosition({
        left: inizio.left + (e.clientX - inizio.x),
        top: inizio.top + (e.clientY - inizio.y)
      });

      const molla = () => {
        window.removeEventListener("pointermove", muovi);
        window.removeEventListener("pointerup", molla);
      };

      window.addEventListener("pointermove", muovi);
      window.addEventListener("pointerup", molla);
    };

    // Cliccare in un punto qualunque del telefono lo porta davanti: senza
    // cornice non lo fa piu' Foundry.
    const inPrimoPiano = () => this.bringToFront();

    manico.addEventListener("pointerdown", parti);
    this.element.addEventListener("pointerdown", inPrimoPiano);

    this._staccaTrascinamento = () => {
      manico.removeEventListener("pointerdown", parti);
      this.element?.removeEventListener("pointerdown", inPrimoPiano);
    };
  }

  #staccaTrascinamento() {
    this._staccaTrascinamento?.();
    this._staccaTrascinamento = null;
  }

  /**
   * La home scorre di lato: frecce da tastiera e trascinamento.
   *
   * Durante il trascinamento la trasformazione si scrive direttamente sul
   * nodo, senza ridisegnare: un render per movimento del dito rileggerebbe
   * tutto il filo, e comunque perderebbe il gesto a meta'. Il ridisegno
   * arriva una volta sola, quando si lascia.
   */
  #agganciaScorrimentoPagine() {
    const pista = this.element.querySelector("[data-pista]");
    if (!pista) return;

    const passo = 100 / PAGINE_HOME;
    const posa = (px) => {
      pista.style.transition = px === null ? "" : "none";
      pista.style.transform = px === null
        ? `translateX(-${this._pagina * passo}%)`
        : `translateX(calc(-${this._pagina * passo}% + ${px}px))`;
    };

    let x0 = 0, y0 = 0, asse = null, dx = 0, preso = false;

    pista.addEventListener("pointerdown", (e) => {
      // Solo il tasto sinistro, e mai partendo da un comando: il tocco su
      // un'icona deve restare un clic.
      if (e.button !== 0 || e.target.closest("button, input, textarea, select, a")) return;
      x0 = e.clientX; y0 = e.clientY; asse = null; dx = 0; preso = true;
      try { pista.setPointerCapture(e.pointerId); } catch (errore) { /* senza cattura va uguale */ }
    });

    pista.addEventListener("pointermove", (e) => {
      if (!preso) return;
      const ddx = e.clientX - x0;
      const ddy = e.clientY - y0;

      // Finche' non e' chiaro se il gesto e' orizzontale o verticale non si
      // muove niente: altrimenti si ruba lo scorrimento dell'elenco.
      if (!asse && (Math.abs(ddx) > 6 || Math.abs(ddy) > 6)) {
        asse = Math.abs(ddx) > Math.abs(ddy) ? "x" : "y";
      }
      if (asse !== "x") return;

      // Ai due capi il trascinamento fa resistenza invece di staccarsi.
      const capo = (this._pagina === 0 && ddx > 0) || (this._pagina === PAGINE_HOME - 1 && ddx < 0);
      dx = capo ? ddx * 0.28 : ddx;
      posa(dx);
    });

    const lascia = () => {
      if (!preso) return;
      preso = false;
      const scelta = dx < -60 ? this._pagina + 1 : (dx > 60 ? this._pagina - 1 : this._pagina);
      posa(null);
      dx = 0;
      this.#vaiPagina(scelta);
    };

    pista.addEventListener("pointerup", lascia);
    pista.addEventListener("pointercancel", lascia);

    this.#staccaTasti();
    this._tasti = (e) => {
      if (ui.activeWindow !== this) return;
      if (e.target?.closest?.("input, textarea, select")) return;
      if (e.key === "ArrowRight") this.#vaiPagina(this._pagina + 1);
      else if (e.key === "ArrowLeft") this.#vaiPagina(this._pagina - 1);
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", this._tasti);
  }

  #staccaTasti() {
    if (this._tasti) window.removeEventListener("keydown", this._tasti);
    this._tasti = null;
  }

  /**
   * Durante una chiamata il secondo scorre nel DOM, senza ridisegnare: un
   * render al secondo rileggerebbe tutto il registro dei messaggi. Uno
   * squillo, invece, si spegne da solo, quindi basta un ridisegno a scadenza.
   */
  #avviaCronometro(chiamata) {
    this.#fermaCronometro();
    if (!chiamata) return;

    if (chiamata.inCorso && chiamata.rispostaQuando) {
      // I punti da scrivere sono due — la schermata di chiamata e la
      // striscia del secondo piano — e non ci sono mai tutti e due insieme.
      // `querySelectorAll` come per gli orologi: con `querySelector` la
      // striscia resterebbe ferma sul primo valore.
      const scrivi = () => {
        const campi = this.element?.querySelectorAll("[data-durata]");
        if (!campi?.length) return;
        const secondi = Math.floor((Date.now() - chiamata.rispostaQuando) / 1000);
        const testo =
          `${String(Math.floor(secondi / 60)).padStart(2, "0")}:${String(secondi % 60).padStart(2, "0")}`;
        for (const campo of campi) campo.textContent = testo;
      };
      scrivi();
      this._cronometro = window.setInterval(scrivi, 1000);
      return;
    }

    if (chiamata.scadeFra > 0) {
      this._cronometro = window.setTimeout(() => this.aggiorna(), chiamata.scadeFra + 250);
    }
  }

  #fermaCronometro() {
    if (this._cronometro) {
      window.clearInterval(this._cronometro);
      window.clearTimeout(this._cronometro);
    }
    this._cronometro = null;
  }

  #applicaTema() {
    applicaTemaA(this.element);
  }

  /**
   * Gli orologi sono due — quello della barra di stato e quello grande del
   * quadro — e vanno scritti tutti e due: con `querySelector` il secondo
   * restava fermo su `--:--` per sempre.
   */
  #avviaOrologio() {
    this.#fermaOrologio();
    const scrivi = () => {
      const campi = this.element?.querySelectorAll("[data-orologio]");
      if (!campi?.length) return;
      // L'ora del gioco, non quella del monitor: se il master non fa
      // avanzare il tempo, l'orologio resta fermo, ed e' giusto cosi'.
      const ora = istante();
      const testo =
        `${String(ora.getUTCHours()).padStart(2, "0")}:${String(ora.getUTCMinutes()).padStart(2, "0")}`;
      for (const campo of campi) campo.textContent = testo;
    };
    scrivi();
    this._orologio = window.setInterval(scrivi, 15000);
  }

  #fermaOrologio() {
    if (this._orologio) window.clearInterval(this._orologio);
    this._orologio = null;
  }

  /* ---------------------------------------------------------------- */
  /* Navigazione                                                       */
  /* ---------------------------------------------------------------- */

  #vai(app, extra = {}) {
    this.stato = { app, modifica: null, ...extra };
    this._scorrimento = 0;
    this._compositore = false;
    this.render();
  }

  // `data-scheda` porta dritto a una linguetta di Phone: serve alle notifiche
  // delle chiamate perse e alle tessere del dock.
  static #onApriApp(event, target) {
    const extra = target.dataset.scheda ? { telefonoScheda: target.dataset.scheda } : {};
    // Una notifica di posta apre la mail, non la casella.
    if (target.dataset.email) extra.email = target.dataset.email;
    this.#vai(target.dataset.app, extra);
    if (extra.telefonoScheda === "recenti") this.#segnaChiamateViste();
    if (extra.email) segnaPostaLetta(this.attore, extra.email);
  }

  static #onHome() { this.#vai(null); }

  static #onTelefonoScheda(event, target) {
    this.stato.telefonoScheda = target.dataset.scheda;
    // Toccare una linguetta chiude la scheda di un contatto: la scheda sta
    // *sopra* le liste, non accanto, e restare aperti su un contatto mentre
    // in fondo si accende «recenti» non vorrebbe dire niente.
    this.stato.contattoNumero = null;
    this._scorrimento = 0;
    if (this.stato.telefonoScheda === "recenti") this.#segnaChiamateViste();
    this.render();
  }

  /** La scheda di un contatto: si apre da un numero, e da qualunque lista. */
  /** Le tre pillole dell'App Store: tutte, gratuite, a pagamento. */
  static #onFasciaStore(event, target) {
    this.stato = { ...this.stato, fascia: target.dataset.fascia };
    this._scorrimento = 0;
    this.render();
  }

  /** Le tre pillole sopra i movimenti: tutti, solo entrate, solo uscite. */
  static #onFiltroBanca(event, target) {
    this.stato = { ...this.stato, filtroBanca: target.dataset.filtro };
    this._scorrimento = 0;
    this.render();
  }

  /**
   * I quattro tasti sotto la carta. Ognuno apre un pannello e nessuno e'
   * finto: mandare, chiedere, le richieste che ti sono arrivate, e quello
   * che ti verra' addebitato il primo del mese. Premuto due volte richiude
   * — sono interruttori, non pagine.
   *
   * Prima il terzo era «Carta», che mostrava intestatario, numero e seriale
   * gia' scritti altrove, e il quarto «Componi», che apriva il tastierino
   * del telefono: due tasti che in una banca non volevano dire niente.
   */
  static #onBancaPannello(event, target) {
    const quale = target.dataset.pannello;
    this.stato = {
      ...this.stato,
      bancaModulo: this.stato.bancaModulo === quale ? "" : quale,
      bersaglio: "",
      importo: 0,
      causale: "",
      richiestaId: null,
      richiestaDa: null
    };
    this.render();
  }

  /**
   * «Paga» su una richiesta: si apre il bonifico gia' compilato — a chi,
   * quanto e perche' — e resta da confermare. Funziona dalla Banca e dalla
   * bolla del messaggio, che porta lo stesso tasto.
   */
  static #onBancaPagaRichiesta(event, target) {
    const voce = richiesteAperte(this.attore).find(v => v.idVoce === target.dataset.richiesta);
    if (!voce) return;
    this.#vai("banca", {
      bancaModulo: "invia",
      bersaglio: normalizzaNumero(voce.da),
      importo: Math.floor(Number(voce.richiesta.importo)),
      causale: String(voce.richiesta.causale ?? ""),
      richiestaId: voce.idVoce,
      richiestaDa: normalizzaNumero(voce.da)
    });
  }

  /** «Ignora»: la richiesta esce dall'elenco. Non parte niente. */
  static async #onBancaIgnoraRichiesta(event, target) {
    if (!this.puoScrivere) return;
    await chiudiRichiesta(this.attore, target.dataset.richiesta);
    this.render();
  }

  /** Le richieste aperte, pronte per il pannello e per il tasto. */
  #contestoRichieste() {
    const coperti = numeriCoperti(this.attore);
    const aperte = richiesteAperte(this.attore);
    return {
      conta: aperte.length,
      vuoto: aperte.length === 0,
      righe: aperte.slice(0, 20).map(v => {
        const numero = normalizzaNumero(v.da);
        const nome = (coperti.has(numero) || v.anonimo)
          ? etichettaCoperta()
          : (nomePerNumero(this.attore, numero) || v.daNome || numero);
        return {
          id: v.idVoce,
          nome,
          iniziale: iniziali(nome),
          importo: Math.floor(Number(v.richiesta.importo)),
          causale: v.richiesta.causale || game.i18n.localize("CPRX.BancaSenzaCausale"),
          quando: etichettaQuando(v)
        };
      })
    };
  }

  /**
   * Il pannello delle scadenze: cosa parte il primo del mese, quando, e se
   * ci stai dentro. I conti sono quelli di `scadenzeDelMese()`.
   */
  #contestoScadenze(eddies) {
    const sc = scadenzeDelMese(this.attore);
    const casa = statoCasa(this.attore);
    const ora = istante();
    const primo = Date.UTC(ora.getUTCFullYear(), ora.getUTCMonth() + 1, 1);
    const giorni = Math.max(1, Math.ceil(secondiAlMeseProssimo(ora) / 86400));

    const righe = sc.voci.map(v => {
      if (v.chiave === "casa") {
        return {
          nome: game.i18n.localize("CPRX.ScadCasa"),
          sotto: v.gratis
            ? game.i18n.localize("CPRX.ScadPagaAzienda")
            : `${etichettaCasa(alloggi()[casa.alloggio])} · ${etichettaCasa(vitti()[casa.vitto])}`,
          importo: v.importo,
          gratis: v.importo === 0,
          app: "casa"
        };
      }
      if (v.chiave === "elflines") {
        return {
          nome: game.i18n.localize("CPRX.ScadElflines"),
          sotto: v.incluso ? game.i18n.localize("CPRX.ScadIncluso") : game.i18n.localize("CPRX.ScadAbbonamento"),
          importo: v.importo,
          gratis: v.importo === 0,
          app: "elflines"
        };
      }
      return {
        nome: v.nome,
        sotto: game.i18n.localize("CPRX.ScadAbbonamento"),
        importo: v.importo,
        gratis: false,
        app: v.chiave.slice(4)
      };
    });

    const saldo = eddies.valore;
    const dopo = saldo === null ? null : saldo - sc.totale;
    return {
      data: giornoDi(primo, { day: "numeric", month: "long", year: "numeric" }),
      giorni,
      domani: giorni === 1,
      righe,
      totale: sc.totale,
      dopo,
      manca: dopo !== null && dopo < 0 ? -dopo : 0,
      arretrati: sc.arretrati,
      arretratoImporto: sc.arretratoImporto,
      // Chi non e' nel tavolo del master non lo tocca nessuno, e
      // `mesiAuto` spento vuol dire che il mese lo riscuote il master.
      auto: game.settings.get(MODULO, "mesiAuto") !== false,
      nelTavolo: elencoGiocatori().some(a => a.id === this.attore.id)
    };
  }

  /**
   * «Richiedi»: non muove soldi, manda un messaggio. E' l'unico modo
   * onesto — chiedere dei soldi a qualcuno non e' una transazione, e'
   * una richiesta, e chi la riceve decide.
   */
  static async #onBancaRichiedi() {
    if (!this.puoScrivere) return;

    const quanto = this.#importoScritto();
    const numero = this.stato.bersaglio ?? "";
    const causale = (this.element.querySelector('[name="causale"]')?.value ?? "").trim();

    if (!Number.isFinite(quanto) || quanto <= 0) {
      ui.notifications.warn(game.i18n.localize("CPRX.BancaImportoNonValido"));
      return;
    }

    const rotta = await this.#rotta(numero);
    if (!rotta) return;

    await invia({
      tipo: TIPO.SMS,
      da: rotta.mio,
      a: rotta.altro,
      daAttore: this.attore,
      aAttore: rotta.attoreAltro,
      aMaster: !!rotta.aMaster,
      testo: game.i18n.format("CPRX.BancaRichiestaTesto", {
        quanto,
        causale: causale || game.i18n.localize("CPRX.BancaSenzaCausale")
      }),
      richiesta: { importo: quanto, causale }
    });

    this.stato = { ...this.stato, bancaModulo: "", bersaglio: "", importo: 0 };
    ui.notifications.info(game.i18n.format("CPRX.BancaRichiestaMandata", { quanto }));
    this.render();
  }

  /** Le due pillole sopra gli incarichi: aperti, o gia' chiusi. */
  static #onFiltroGig(event, target) {
    this.stato = { ...this.stato, filtroGig: target.dataset.filtro };
    this._scorrimento = 0;
    this.render();
  }

  /** Le due pillole sopra l'elenco dei messaggi: tutte, o solo le nuove. */
  static #onFiltroMsg(event, target) {
    this.stato = { ...this.stato, filtroMsg: target.dataset.filtro };
    this._scorrimento = 0;
    this.render();
  }

  /** Il tasto in fondo ai messaggi: apre e chiude il campo del numero nuovo. */
  static #onCompositore() {
    this._compositore = !this._compositore;
    this.render();
  }

  /**
   * Lo sfondo. Sta sull'attore e non nelle impostazioni client: il tema e'
   * il gusto di chi ha il monitor davanti, lo sfondo e' il telefono di un
   * personaggio — e due personaggi dello stesso giocatore ne hanno due.
   */
  static async #onSfondo(event, target) {
    if (!this.puoScrivere) return;
    await this.attore.setFlag(MODULO, "sfondo", target.dataset.sfondo ?? "");
    this.render();
  }

  static #onApriContatto(event, target) {
    const numero = normalizzaNumero(target.dataset.numero ?? "");
    if (!numero) return;
    this.stato = { ...this.stato, app: "telefono", contattoNumero: numero };
    this._scorrimento = 0;
    this.render();
  }

  static #onChiudiContatto() {
    this.stato = { ...this.stato, contattoNumero: null };
    this._scorrimento = 0;
    this.render();
  }

  /**
   * La stella. Vale solo su chi e' gia' in rubrica: un preferito e' un
   * contatto marcato, non una seconda lista con dentro dei numeri.
   */
  static async #onPreferito(event, target) {
    if (!this.attore?.isOwner) return;

    const numero = normalizzaNumero(target.dataset.numero ?? "");
    const voci = leggiVoci(this.attore, "contatti");
    const voce = voci.find(v => v.numero && normalizzaNumero(v.numero) === numero);
    if (!voce) return;

    await scriviVoci(this.attore, "contatti",
      voci.map(v => (v === voce ? { ...v, preferito: !v.preferito } : v)));
    this.render();
  }

  /** Aprire i recenti spegne il pallino delle perse. */
  async #segnaChiamateViste() {
    if (!this.attore?.isOwner) return;
    await this.attore.setFlag(MODULO, "chiamateViste", Date.now());
  }

  /** L'impronta. Il blocco torna da solo alla chiusura della finestra. */
  static #onSblocca() {
    this._sbloccato = true;
    this.element?.classList.add("in-sblocco");
    window.setTimeout(() => this.element?.classList.remove("in-sblocco"), 420);
    this.render();
  }

  /**
   * Rimettere il telefono in tasca senza chiudere la finestra. Riporta
   * anche alla prima pagina: riaprendolo si riparte dal quadro, come su un
   * telefono vero.
   */
  static #onBlocca() {
    this._sbloccato = false;
    this._pagina = 0;
    this.stato = { ...this.stato, app: null };
    this.render();
  }

  /** I pallini e le frecce: la home scorre, non cambia vista. */
  static #onPagina(event, target) { this.#vaiPagina(Number(target.dataset.pagina)); }

  #vaiPagina(indice) {
    const p = Math.min(PAGINE_HOME - 1, Math.max(0, Number.isFinite(indice) ? indice : 0));
    if (p === this._pagina) return;
    this._pagina = p;
    this._scorrimento = 0;
    this.render();
  }

  // `data-app` apre il modulo di un'altra App: serve alla rubrica, che vive
  // dentro Phone e non ha un elenco suo da cui partire.
  static #onNuovo(event, target) {
    if (!this.puoScrivere) return;
    const app = target?.dataset?.app;
    if (app && app !== this.stato.app) this.stato = { app, modifica: "nuovo" };
    else this.stato.modifica = "nuovo";
    this.render();
  }

  /**
   * Il modulo mostra i campi per esteso, numero compreso: un contatto coperto
   * — quelli salvati prima che la copertura tenesse — non si apre.
   */
  static #onModifica(event, target) {
    const app = target.dataset.app || this.stato.app;
    const voce = leggiVoci(this.attore, app).find(v => v.id === target.dataset.id);
    if (app === "contatti" && this.#coperto(voce?.numero)) {
      ui.notifications.warn(game.i18n.localize("CPRX.ContattoCoperto"));
      return;
    }

    if (app !== this.stato.app) this.stato = { app, modifica: target.dataset.id };
    else this.stato.modifica = target.dataset.id;
    this.render();
  }

  static #onAnnulla() {
    if (this.#tornaDentro()) return;
    this.stato.modifica = null;
    this.render();
  }

  static #onNotaApri(event, target) {
    // I tasti dentro la scheda (matita, cestino) hanno la loro azione:
    // ApplicationV2 prende il `data-action` piu' vicino, quindi qui ci si
    // arriva solo toccando la scheda fuori da quei tasti.
    this.stato.notaAperta = target.dataset.id;
    this.render();
  }

  static #onNotaChiudi() {
    this.stato.notaAperta = null;
    this.render();
  }

  /**
   * Spunta una casella. Rilegge la nota dalla scheda invece di fidarsi di
   * quella resa: se nel frattempo e' cambiata, `spuntaNota()` non tocca una
   * riga che non e' piu' una casella.
   */
  static async #onNotaSpunta(event, target) {
    if (!this.puoScrivere) return;
    const app = this.stato.app;
    const voci = leggiVoci(this.attore, app);
    const indice = voci.findIndex(v => v.id === target.dataset.id);
    if (indice < 0) return;
    const testo = spuntaNota(voci[indice].testo, Number(target.dataset.riga));
    if (testo === voci[indice].testo) return;
    voci[indice] = { ...voci[indice], testo };
    await scriviVoci(this.attore, app, voci);
    this.render();
  }

  /**
   * Chiudere il modulo di un'App che vive dentro un'altra riporta li', non a
   * un elenco che non esiste: la rubrica sta dentro Phone.
   */
  #tornaDentro() {
    const dentro = APP[this.stato.app]?.dentro;
    if (!dentro) return false;
    this.#vai(dentro, { telefonoScheda: "contatti" });
    return true;
  }

  /* ---------------------------------------------------------------- */
  /* Vetrina                                                           */
  /* ---------------------------------------------------------------- */

  /**
   * Un `data-tipo` vuoto e' il tasto "torna al banco": svuota anche la
   * ricerca, altrimenti resteresti in vetrina senza capire perche'.
   */
  static #onScegliCategoria(event, target) {
    const tipo = target.dataset.tipo || "";
    if (!tipo) {
      this.stato.categoria = null;
      this.stato.sotto = null;
      this.stato.ricerca = "";
    } else {
      this.stato.categoria = this.stato.categoria === tipo ? null : tipo;
      this.stato.sotto = null;
    }
    this._scorrimento = 0;
    this.render();
  }

  static #onScegliSotto(event, target) {
    const valore = target.dataset.sotto || "";
    this.stato.sotto = (!valore || this.stato.sotto === valore) ? null : valore;
    this._scorrimento = 0;
    this.render();
  }

  static #onCerca() {
    const campo = this.element.querySelector('[name="ricerca"]');
    this.stato.ricerca = campo?.value ?? "";
    this._scorrimento = 0;
    this.render();
  }

  static #onAbbordabili(event, target) {
    // Due pillole, non un interruttore: `data-tutti` e' quella che spegne.
    this.stato.soloAbbordabili = !target.dataset.tutti;
    this.render();
  }

  /**
   * Acquisto di un oggetto. Soldi e oggetto non sono un'operazione atomica:
   * se la creazione fallisce, i soldi tornano indietro.
   */
  static async #onCompra(event, target) {
    if (!this.puoScrivere) return;

    const documento = await fromUuid(target.dataset.uuid);
    if (!documento) {
      ui.notifications.error(game.i18n.localize("CPRX.OggettoIntrovabile"));
      return;
    }

    const prezzo = prezzoDi(documento) ?? 0;
    const eddies = trovaEddies(this.attore);

    if (eddies.valore === null) {
      ui.notifications.error(game.i18n.localize("CPRX.EddiesNonTrovati"));
      return;
    }
    if (prezzo > eddies.valore) {
      ui.notifications.warn(game.i18n.localize("CPRX.SoldiInsufficienti"));
      return;
    }

    const conferma = await Agent.#chiediConferma(
      game.i18n.localize("CPRX.ConfermaAcquistoTitolo"),
      game.i18n.format("CPRX.ConfermaAcquistoTesto", {
        oggetto: documento.name, prezzo, residuo: eddies.valore - prezzo
      })
    );
    if (!conferma) return;

    if (!(await paga(this.attore, prezzo, documento.name))) {
      ui.notifications.error(game.i18n.localize("CPRX.EddiesNonScrivibili"));
      return;
    }

    try {
      await this.attore.createEmbeddedDocuments("Item", [documento.toObject()]);
    } catch (errore) {
      // `accredita` col segno piu': `paga()` il segno lo mette lei, e con
      // `paga(-prezzo)` il "rimborso" addebitava il prezzo una seconda volta.
      await accredita(this.attore, prezzo, game.i18n.format("CPRX.Rimborso", { oggetto: documento.name }));
      console.error("cprx-agent | acquisto fallito, soldi restituiti:", errore);
      ui.notifications.error(game.i18n.localize("CPRX.AcquistoFallito"));
      return;
    }

    if (prezzo > 0) {
      await segnaMovimento(this.attore, {
        id: foundry.utils.randomID(),
        quando: Date.now(), mondo: oraMondo(),
        importo: -prezzo,
        causale: documento.name,
        controparte: game.i18n.localize("CPRX.AppNegozio")
      });
    }

    ui.notifications.info(game.i18n.format("CPRX.Acquistato", { oggetto: documento.name }));
    this.render();
  }

  /* ---------------------------------------------------------------- */
  /* App Store                                                         */
  /* ---------------------------------------------------------------- */

  static async #onCompraApp(event, target) {
    if (!this.puoScrivere) return;

    const chiave = target.dataset.chiave;
    const def = APP_ACQUISTABILI[chiave];
    if (!def) return;

    // Un'App fornita dall'azienda la scarica il datore di lavoro, e al
    // tavolo il datore di lavoro e' il master. Il tasto non c'e' nemmeno,
    // ma da macro ci si arriva.
    if (def.soloMaster && !game.user.isGM) {
      ui.notifications.warn(game.i18n.localize("CPRX.StoreSoloMaster"));
      return;
    }

    const possedute = appPossedute(this.attore);
    if (possedute.includes(chiave)) {
      ui.notifications.info(game.i18n.localize("CPRX.AppGiaPosseduta"));
      return;
    }

    const eddies = trovaEddies(this.attore);
    if (eddies.valore === null) {
      ui.notifications.error(game.i18n.localize("CPRX.EddiesNonTrovati"));
      return;
    }
    if (def.prezzo > eddies.valore) {
      ui.notifications.warn(game.i18n.localize("CPRX.SoldiInsufficienti"));
      return;
    }

    const conferma = await Agent.#chiediConferma(
      game.i18n.localize("CPRX.ConfermaAcquistoTitolo"),
      game.i18n.format("CPRX.ConfermaAcquistoTesto", {
        oggetto: def.nome, prezzo: def.prezzo, residuo: eddies.valore - def.prezzo
      })
    );
    if (!conferma) return;

    if (!(await paga(this.attore, def.prezzo, def.nome))) {
      ui.notifications.error(game.i18n.localize("CPRX.EddiesNonScrivibili"));
      return;
    }

    if (def.prezzo > 0) {
      await segnaMovimento(this.attore, {
        id: foundry.utils.randomID(),
        quando: Date.now(), mondo: oraMondo(),
        importo: -def.prezzo,
        causale: def.nome,
        controparte: def.produttore ?? game.i18n.localize("CPRX.AppStore")
      });
    }

    // Comprata una volta: resta di proprieta' anche se poi la disinstalli.
    await this.attore.setFlag(MODULO, "appPossedute", [...possedute, chiave]);
    await this.attore.setFlag(MODULO, "appInstallate",
      [...new Set([...appInstallate(this.attore), chiave])]);

    ui.notifications.info(game.i18n.format("CPRX.Acquistato", { oggetto: def.nome }));
    this.render();
  }

  static async #onInstallaApp(event, target) {
    if (!this.puoScrivere) return;
    const chiave = target.dataset.chiave;
    if (!appPossedute(this.attore).includes(chiave)) return;

    // Un'App a canone si riattiva pagando il mese: altrimenti la si toglie il
    // giorno prima del rinnovo e la si rimette il giorno dopo, gratis.
    const def = APP_ACQUISTABILI[chiave];
    if (def?.mensile && def.prezzo > 0 && !game.user.isGM) {
      const eddies = trovaEddies(this.attore);
      if (eddies.valore === null || eddies.valore < def.prezzo) {
        ui.notifications.warn(game.i18n.localize("CPRX.SoldiInsufficienti"));
        return;
      }
      const conferma = await Agent.#chiediConferma(
        game.i18n.localize("CPRX.ConfermaAcquistoTitolo"),
        game.i18n.format("CPRX.ConfermaAcquistoTesto", {
          oggetto: def.nome, prezzo: def.prezzo, residuo: eddies.valore - def.prezzo
        })
      );
      if (!conferma) return;

      const causale = game.i18n.format("CPRX.AbbonamentoCausale", { app: def.nome });
      if (!(await paga(this.attore, def.prezzo, causale))) {
        ui.notifications.error(game.i18n.localize("CPRX.EddiesNonScrivibili"));
        return;
      }
      await segnaMovimento(this.attore, {
        id: foundry.utils.randomID(),
        quando: Date.now(), mondo: oraMondo(),
        importo: -def.prezzo,
        causale,
        controparte: def.produttore ?? ""
      });
    }

    await this.attore.setFlag(MODULO, "appInstallate",
      [...new Set([...appInstallate(this.attore), chiave])]);
    this.render();
  }

  static async #onDisinstallaApp(event, target) {
    if (!this.puoScrivere) return;
    const chiave = target.dataset.chiave;
    // Un'App di serie non si toglie: il tasto non c'e', ma da macro ci si
    // arriva comunque, e il flag ripulito non cambierebbe niente.
    if (APP_DI_SERIE.includes(chiave)) return;
    // E quella che mette il datore di lavoro non se la toglie il dipendente.
    if (APP_ACQUISTABILI[chiave]?.soloMaster && !game.user.isGM) return;

    await this.attore.setFlag(MODULO, "appInstallate",
      appInstallate(this.attore).filter(c => c !== chiave));

    if (this.stato.app === chiave) this.#vai(null);
    else this.render();
  }

  /* ---------------------------------------------------------------- */
  /* Rete: messaggi e chiamate                                         */
  /* ---------------------------------------------------------------- */

  /**
   * Controlli comuni a tutto cio' che esce dall'Agent: chi scrive, da quale
   * numero, verso quale numero. Restituisce null e avvisa se qualcosa manca.
   */
  async #rotta(numeroAltro) {
    if (!this.puoScrivere) return null;

    const mio = await assegnaNumero(this.attore);
    if (!mio) return null;

    const altro = normalizzaNumero(numeroAltro);
    if (!altro) {
      ui.notifications.warn(game.i18n.localize("CPRX.NumeroNonValido"));
      return null;
    }
    if (altro === mio) {
      ui.notifications.warn(game.i18n.localize("CPRX.NumeroTuo"));
      return null;
    }

    // Il numero libero del master non ha una scheda dietro: la sua posta la
    // archivia il postino nell'impostazione di mondo, non su un attore.
    if (identitaPerNumero(altro)) {
      return { mio, altro, attoreAltro: null, aMaster: true };
    }

    const attoreAltro = attorePerNumero(altro);
    if (!attoreAltro) {
      ui.notifications.warn(game.i18n.format("CPRX.NumeroInesistente", { numero: altro }));
      return null;
    }

    return { mio, altro, attoreAltro };
  }

  static async #onApriConversazione(event, target) {
    const grezzo = target.dataset.numero || "";

    // Un gruppo si indirizza con la sua chiave, che numero non e' e da
    // normalizzare non c'e' niente.
    if (eChiaveGruppo(grezzo)) {
      this.stato = { app: "messaggi", modifica: null, conversazione: grezzo };
      this._scorrimento = 0;
      await segnaLetta(this.attore, grezzo);
      this.render();
      return;
    }

    const digitato = this.element.querySelector('[name="composto"]')?.value;
    const numero = normalizzaNumero(grezzo || digitato || "");
    if (!numero) {
      ui.notifications.warn(game.i18n.localize("CPRX.NumeroNonValido"));
      return;
    }

    this.stato = { app: "messaggi", modifica: null, conversazione: numero };
    this._scorrimento = 0;
    await segnaLetta(this.attore, numero);
    this.render();
  }

  static async #onInviaSms() {
    const campo = this.element.querySelector('[name="testo"]');
    const testo = (campo?.value ?? "").trim();
    if (!testo) return;

    if (eChiaveGruppo(this.stato.conversazione)) {
      if (!(await this.#scriviAlGruppo(this.stato.conversazione, testo))) return;
      campo.value = "";
      this.render();
      return;
    }

    const rotta = await this.#rotta(this.stato.conversazione);
    if (!rotta) return;

    campo.value = "";
    await invia({
      tipo: TIPO.SMS,
      testo,
      da: rotta.mio,
      a: rotta.altro,
      daAttore: this.attore,
      aAttore: rotta.attoreAltro,
      aMaster: !!rotta.aMaster
    });
    this.render();
  }

  /* ---------------------------------------------------------------- */
  /* Gruppi                                                            */
  /* ---------------------------------------------------------------- */

  /**
   * Una busta sola per tutto il gruppo: il postino ne scrive una copia sulla
   * scheda di ognuno. Mandare N buste separate avrebbe fatto N fili, che e'
   * l'altra cosa — quella la fa il master con «manda a ognuno».
   */
  async #scriviAlGruppo(chiave, testo) {
    if (!this.puoScrivere) return false;

    const conversazione = conversazioni(this.attore).find(c => c.chiave === chiave);
    if (!conversazione?.gruppo) return false;

    const mio = await assegnaNumero(this.attore);
    if (!mio) return false;

    return spedisciAlGruppo({
      idGruppo: conversazione.idGruppo,
      nomeGruppo: conversazione.nomeGruppo,
      membri: conversazione.membri,
      testo,
      da: mio,
      daAttore: this.attore
    });
  }

  static #onGruppoNuovo() {
    if (!this.puoScrivere) return;
    this.stato = { app: "messaggi", modifica: null, conversazione: null, nuovoGruppo: true };
    this._scorrimento = 0;
    this.render();
  }

  static #onGruppoAnnulla() {
    this.stato = { app: "messaggi", modifica: null, conversazione: null };
    this._scorrimento = 0;
    this.render();
  }

  /**
   * Crea il gruppo e ci manda dentro la prima riga. Le due cose stanno
   * insieme perche' un gruppo senza messaggi non esiste: non c'e' nessun
   * registro dei gruppi, ci sono le voci che li nominano.
   */
  static async #onGruppoCrea() {
    if (!this.puoScrivere) return;

    const nome = (this.element.querySelector('[name="gruppoNome"]')?.value ?? "").trim();
    const testo = (this.element.querySelector('[name="gruppoTesto"]')?.value ?? "").trim();
    if (!testo) {
      ui.notifications.warn(game.i18n.localize("CPRX.GruppoSenzaTesto"));
      return;
    }

    const mio = await assegnaNumero(this.attore);
    if (!mio) return;

    const scelti = [...this.element.querySelectorAll('[name^="gruppoM-"]')]
      .filter(c => c.checked)
      .map(c => normalizzaNumero(c.name.slice("gruppoM-".length)));

    const sciolti = (this.element.querySelector('[name="gruppoNumeri"]')?.value ?? "")
      .split(/[,;\s]+/)
      .map(n => normalizzaNumero(n))
      .filter(Boolean);

    const altri = [...new Set([...scelti, ...sciolti])].filter(n => n && n !== mio);
    if (altri.length < 2) {
      ui.notifications.warn(game.i18n.localize("CPRX.GruppoPochiMembri"));
      return;
    }

    // Verso qualcuno di questi nascondo il numero: nel gruppo si vedrebbe.
    const nascosti = altri.filter(n => nascondoCon(this.attore, n));
    if (nascosti.length) {
      ui.notifications.warn(game.i18n.localize("CPRX.GruppoNienteCoperti"));
      return;
    }

    const idGruppo = foundry.utils.randomID();
    const fatto = await spedisciAlGruppo({
      idGruppo,
      nomeGruppo: nome,
      membri: [mio, ...altri],
      testo,
      da: mio,
      daAttore: this.attore
    });
    if (!fatto) return;

    this.stato = { app: "messaggi", modifica: null, conversazione: chiaveGruppo(idGruppo) };
    this._scorrimento = 0;
    this.render();
  }

  /**
   * Uscire da un gruppo e' mandare una riga con l'elenco accorciato: da li'
   * in poi le voci nuove non ti nominano piu' e non ti arrivano. Quelle
   * vecchie restano sulla tua scheda, come in un telefono vero — per
   * toglierle c'e' «cancella chat».
   */
  static async #onGruppoEsci() {
    if (!this.puoScrivere) return;

    const chiave = this.stato.conversazione;
    const conversazione = conversazioni(this.attore).find(c => c.chiave === chiave);
    if (!conversazione?.gruppo) return;

    const conferma = await Agent.#chiediConferma(
      game.i18n.localize("CPRX.GruppoEsci"),
      game.i18n.localize("CPRX.GruppoEsciTesto")
    );
    if (!conferma) return;

    const mio = numeroDi(this.attore);
    const restano = conversazione.membri.filter(n => n !== mio);

    await spedisciAlGruppo({
      idGruppo: conversazione.idGruppo,
      nomeGruppo: conversazione.nomeGruppo,
      membri: restano,
      testo: game.i18n.format("CPRX.GruppoUscito", { nome: identita(this.attore).handle }),
      da: mio,
      daAttore: this.attore
    });

    this.#vai("messaggi");
  }

  /**
   * Tastierino: le cifre si accumulano in `composto`, senza toccare i flag.
   * Si rilegge sempre il campo prima, altrimenti un numero scritto a mano
   * verrebbe cancellato dal primo tasto premuto.
   */
  static #onCifra(event, target) {
    const attuale = this.element.querySelector('[name="composto"]')?.value ?? this.stato.composto ?? "";
    this.stato.composto = `${attuale}${target.dataset.cifra}`.slice(0, 12);
    this.render();
  }

  static #onCancellaCifra() {
    const attuale = this.element.querySelector('[name="composto"]')?.value ?? this.stato.composto ?? "";
    this.stato.composto = attuale.slice(0, -1);
    this.render();
  }

  static async #onChiama(event, target) {
    const digitato = this.element.querySelector('[name="composto"]')?.value;
    const rotta = await this.#rotta(target.dataset.numero ?? digitato ?? this.stato.composto ?? "");
    if (!rotta) return;

    await spedisciChiamata({
      idChiamata: foundry.utils.randomID(),
      stato: "squilla",
      membri: [rotta.mio, rotta.altro],
      da: rotta.mio,
      daAttore: this.attore
    });

    this.stato.composto = "";
    this._chiamataSfondo = null;
    this.render();
  }

  /** Chiama tutti quelli di una chat di gruppo, in un colpo solo. */
  static async #onGruppoChiama() {
    if (!this.puoScrivere) return;

    const conversazione = conversazioni(this.attore)
      .find(c => c.chiave === this.stato.conversazione);
    if (!conversazione?.gruppo) return;

    const mio = await assegnaNumero(this.attore);
    if (!mio) return;

    const fatto = await spedisciChiamata({
      idChiamata: foundry.utils.randomID(),
      stato: "squilla",
      membri: conversazione.membri,
      da: mio,
      daAttore: this.attore,
      idGruppo: conversazione.idGruppo,
      nomeGruppo: conversazione.nomeGruppo
    });
    if (!fatto) {
      ui.notifications.warn(game.i18n.localize("CPRX.GruppoPochiMembri"));
      return;
    }

    this._chiamataSfondo = null;
    this.render();
  }

  static async #onRispondiChiamata() {
    const chiamata = chiamataCorrente(this.attore);
    if (!chiamata?.inArrivo) return;

    const mio = await assegnaNumero(this.attore);
    if (!mio) return;

    await spedisciChiamata({
      idChiamata: chiamata.idChiamata,
      stato: "risposta",
      membri: chiamata.membri,
      da: mio,
      daAttore: this.attore,
      idGruppo: chiamata.idGruppo,
      nomeGruppo: chiamata.nomeGruppo
    });
    this._chiamataSfondo = null;
    this.render();
  }

  /**
   * Riaggancia, rifiuta o annulla: dipende da dove sta la chiamata. In un
   * gruppo chiude **solo per me** — gli altri restano in linea, e la
   * chiamata finisce quando non ne resta nessuno.
   */
  static async #onChiudiChiamata() {
    const chiamata = chiamataCorrente(this.attore);
    if (!chiamata) return;

    const mio = await assegnaNumero(this.attore);
    if (!mio) return;

    const secondi = chiamata.rispostaQuando
      ? Math.round((Date.now() - chiamata.rispostaQuando) / 1000)
      : 0;

    await spedisciChiamata({
      idChiamata: chiamata.idChiamata,
      stato: chiamata.mioStato === "squilla"
        ? (chiamata.inArrivo ? "rifiuto" : "persa")
        : "chiusa",
      membri: chiamata.membri,
      da: mio,
      daAttore: this.attore,
      idGruppo: chiamata.idGruppo,
      nomeGruppo: chiamata.nomeGruppo,
      durata: `${String(Math.floor(secondi / 60)).padStart(2, "0")}:${String(secondi % 60).padStart(2, "0")}`
    });

    this._chiamataSfondo = null;
    this.stato.chiamataAggiungi = false;
    this.render();
  }

  /* --- chiamate: aggiungere gente e mandarle in secondo piano --- */

  static #onChiamataAggiungi() {
    this.stato.chiamataAggiungi = !this.stato.chiamataAggiungi;
    this.render();
  }

  /**
   * Aggiunge qualcuno a una chiamata gia' aperta: parte una voce con
   * l'elenco dei membri allargato, e da li' in poi e' quello che vale.
   */
  static async #onChiamataInvita() {
    const chiamata = chiamataCorrente(this.attore);
    if (!chiamata) return;

    const mio = await assegnaNumero(this.attore);
    if (!mio) return;

    const spuntati = [...this.element.querySelectorAll('[name^="invita-"]')]
      .filter(c => c.checked)
      .map(c => normalizzaNumero(c.name.slice("invita-".length)));

    const scritti = (this.element.querySelector('[name="invitaNumeri"]')?.value ?? "")
      .split(/[,;\s]+/)
      .map(n => normalizzaNumero(n))
      .filter(Boolean);

    const nuovi = [...new Set([...spuntati, ...scritti])]
      .filter(n => n && !chiamata.membri.includes(n));

    if (!nuovi.length) {
      ui.notifications.warn(game.i18n.localize("CPRX.ChiamataNessunInvitato"));
      return;
    }

    // Chi nasconde il numero verso qualcuno non se lo puo' portare in
    // chiamata di gruppo: li' dentro il numero si vede, come nei gruppi.
    if (nuovi.some(n => nascondoCon(this.attore, n))) {
      ui.notifications.warn(game.i18n.localize("CPRX.GruppoNienteCoperti"));
      return;
    }

    await spedisciChiamata({
      idChiamata: chiamata.idChiamata,
      stato: "squilla",
      membri: [...chiamata.membri, ...nuovi],
      da: mio,
      daAttore: this.attore,
      idGruppo: chiamata.idGruppo,
      nomeGruppo: chiamata.nomeGruppo
    });

    this.stato.chiamataAggiungi = false;
    this.render();
  }

  /**
   * La chiamata va in secondo piano: resta aperta, ma il telefono torna
   * usabile. Sta sull'istanza e non in `stato` perche' `#vai()` azzera
   * `stato`, e girare fra le App non deve far ripartire la schermata a
   * schermo intero.
   *
   * Ci va **solo una chiamata a cui hai gia' risposto**: uno squillo in
   * arrivo prende sempre lo schermo, come su un telefono.
   */
  static #onChiamataSfondo() {
    const chiamata = chiamataCorrente(this.attore);
    if (!chiamata?.connesso) return;

    this._chiamataSfondo = chiamata.idChiamata;
    this.stato.chiamataAggiungi = false;
    this.render();
  }

  static #onChiamataApri() {
    this._chiamataSfondo = null;
    this.render();
  }

  /* ---------------------------------------------------------------- */
  /* Banca                                                             */
  /* ---------------------------------------------------------------- */

  /**
   * Bonifico da giocatore a giocatore. Il mittente possiede la propria
   * scheda e si addebita da solo; l'accredito sulla scheda dell'altro non
   * puo' scriverlo lui, quindi viaggia come ordine di servizio e lo applica
   * il client eletto — la stessa strada di MedScan.
   *
   * L'addebito viene prima: se fallisce non parte niente. Il buco possibile
   * e' quello gia' noto degli acquisti — soldi tolti e messaggio mai
   * partito — e Foundry non ha transazioni per chiuderlo.
   */
  static async #onBancaInvia() {
    await this.#eseguiTrasferimento("banca");
  }


  /**
   * Alloggio e vitto si premono, non si salvano: sono pillole, e una pillola
   * che chiede conferma non e' una pillola. La stessa strada dei temi.
   */
  static async #onCasaScegli(event, target) {
    if (!this.puoScrivere || eCorporativo(this.attore)) return;

    const campo = target.dataset.campo;
    const valore = target.dataset.valore;
    const tabella = campo === "alloggio" ? alloggi() : vitti();
    if (!["alloggio", "vitto"].includes(campo) || !tabella[valore]) return;

    const attuale = this.attore.getFlag(MODULO, "casa") ?? {};
    await this.attore.setFlag(MODULO, "casa", { ...attuale, [campo]: valore });
    this.render();
  }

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
  static async #onQgProponi(event, target) {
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
      id: foundry.utils.randomID(), chiave, tipo, quando: Date.now(), mondo: oraMondo()
    }]);
    ui.notifications.info(game.i18n.localize("CPRX.QgPropostaInviata"));
    this.render();
  }

  static async #onQgRitira(event, target) {
    if (!this.puoScrivere) return;
    const attuali = this.attore.getFlag(MODULO, "qgProposte") ?? [];
    await this.attore.setFlag(MODULO, "qgProposte", attuali.filter(p => p.id !== target.dataset.id));
    this.render();
  }

  /** Vivere nel QG: e' cio' che fa valere la Riduzione dell'Affitto. */
  static async #onQgNelQg() {
    if (!this.puoScrivere) return;
    const attuale = this.attore.getFlag(MODULO, "casa") ?? {};
    await this.attore.setFlag(MODULO, "casa", { ...attuale, nelQg: !attuale.nelQg });
    this.render();
  }

  static async #onCasaPaga() {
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
      quando: Date.now(), mondo: oraMondo(),
      importo: -stato.totale,
      causale: game.i18n.localize("CPRX.CasaCausale"),
      controparte: game.i18n.localize("CPRX.CasaPadrone")
    });

    const attuale = this.attore.getFlag(MODULO, "casa") ?? {};
    await this.attore.setFlag(MODULO, "casa", {
      ...attuale,
      arretrati: Math.max(0, (Number(attuale.arretrati) || 0) - 1),
      ultimoPagamento: Date.now(),
      ultimoPagamentoMondo: oraMondo()
    });

    ui.notifications.info(game.i18n.localize("CPRX.CasaPagato"));
    this.render();
  }

  /* --- calendario e downtime --- */

  /**
   * Sfoglia i mesi. Lo scarto sta in `stato`, non una data: vedi il contesto.
   *
   * Sfogliando si sposta anche il giorno aperto, al primo del mese che si
   * apre — o a oggi, se si torna al mese corrente. Lasciarlo dov'era voleva
   * dire aprire febbraio e leggerci sotto gli eventi del 3 gennaio.
   */
  static #onCalMese(event, target) {
    const scarto = Number(target.dataset.mese) || 0;
    this.stato.mese = scarto;

    const oggi = istante();
    this.stato.giorno = scarto === 0
      ? chiaveGiorno(oggi)
      : chiaveGiorno(new Date(Date.UTC(oggi.getUTCFullYear(), oggi.getUTCMonth() + scarto, 1)));

    this.render();
  }

  static #onCalGiorno(event, target) {
    this.stato.giorno = target.dataset.giorno;
    this.render();
  }

  static #onDtApri() {
    this.stato.dichiara = true;
    this.render();
  }

  static #onDtAnnulla() {
    this.stato.dichiara = false;
    this.render();
  }

  /**
   * Dichiara — o corregge — cosa fai della settimana. Una voce per
   * settimana: se c'e' gia' si riscrive, e finche' il master non l'ha
   * chiusa resta tua.
   */
  static async #onDtSalva() {
    if (!this.puoScrivere) return;

    const attivita = this.element.querySelector('[name="dtAttivita"]')?.value;
    if (!ATTIVITA[attivita]) return;

    const nota = (this.element.querySelector('[name="dtNota"]')?.value ?? "").trim();
    const settimana = settimanaDiGioco();
    const voci = downtimeDi(this.attore);
    const questa = voci.find(v => v.settimana === settimana);

    // Chiusa dal master non si tocca: l'esito e' gia' scritto.
    if (questa?.stato === "chiuso") return;

    const aggiornate = [
      ...voci.filter(v => v.settimana !== settimana),
      {
        id: questa?.id ?? foundry.utils.randomID(),
        creato: questa?.creato ?? Date.now(),
        mondo: questa?.mondo ?? oraMondo(),
        settimana,
        attivita,
        nota,
        stato: "attesa",
        esito: ""
      }
    ];

    await scriviDowntime(this.attore, aggiornate);
    this.stato.dichiara = false;
    this.render();
  }

  /** Ci ho ripensato: la settimana torna libera. Solo se non e' chiusa. */
  static async #onDtRitira() {
    if (!this.puoScrivere) return;

    const settimana = settimanaDiGioco();
    const voci = downtimeDi(this.attore);
    if (voci.find(v => v.settimana === settimana)?.stato === "chiuso") return;

    await scriviDowntime(this.attore, voci.filter(v => v.settimana !== settimana));
    this.stato.dichiara = false;
    this.render();
  }

  static async #onSalvaContatto(event, target) {
    if (!this.puoScrivere) return;

    const numero = normalizzaNumero(target.dataset.numero);
    if (!numero) return;

    // Un numero che non hai mai letto non lo puoi salvare: in rubrica
    // finirebbe scritto per esteso, ed e' esattamente quello che la
    // copertura deve impedire.
    if (this.#coperto(numero)) {
      ui.notifications.warn(game.i18n.localize("CPRX.ContattoCoperto"));
      return;
    }

    const voci = leggiVoci(this.attore, "contatti");
    if (voci.some(v => v.numero && normalizzaNumero(v.numero) === numero)) return;

    voci.push({
      id: foundry.utils.randomID(),
      creato: Date.now(), mondo: oraMondo(),
      nome: attorePerNumero(numero)?.name || numero,
      numero
    });
    await scriviVoci(this.attore, "contatti", voci);
    this.render();
  }

  /**
   * Cancella un filo. Sparisce solo dalla propria scheda: la copia dell'altro
   * resta dov'e', come in un telefono vero.
   */
  static async #onCancellaChat(event, target) {
    if (!this.puoScrivere) return;

    const chiave = target.dataset.numero || this.stato.conversazione;
    if (!chiave) return;

    const conferma = await Agent.#chiediConferma(
      game.i18n.localize("CPRX.CancellaChat"),
      game.i18n.localize("CPRX.CancellaChatTesto")
    );
    if (!conferma) return;

    const idGruppo = idGruppoDa(chiave);
    const restano = filo(this.attore).filter(voce => {
      if (voce.tipo !== TIPO.SMS && voce.tipo !== TIPO.CHIAMATA) return true;
      if (idGruppo) return voce.idGruppo !== idGruppo;
      if (voce.idGruppo) return true;
      const altro = voce.daAttore === this.attore.id ? voce.a : voce.da;
      return altro !== chiave;
    });

    await this.attore.setFlag(MODULO, "filo", restano);

    if (this.stato.conversazione === chiave) this.#vai("messaggi");
    else this.render();
  }

  static async #onRigeneraNumero() {
    if (!this.puoScrivere) return;

    const conferma = await Agent.#chiediConferma(
      game.i18n.localize("CPRX.RigeneraNumero"),
      game.i18n.localize("CPRX.RigeneraNumeroTesto")
    );
    if (!conferma) return;

    await assegnaNumero(this.attore, { forza: true });
    this.render();
  }

  /* ---------------------------------------------------------------- */
  /* Agent bruciato                                                    */
  /* ---------------------------------------------------------------- */

  static async #onRiparaAgent() {
    const prezzo = game.settings.get(MODULO, "prezzoAgent");

    // Il GM rimette in piedi l'Agent gratis; il giocatore ne compra uno nuovo.
    if (!game.user.isGM) {
      if (!this.puoScrivere) return;

      const eddies = trovaEddies(this.attore);
      if (eddies.valore === null || eddies.valore < prezzo) {
        ui.notifications.warn(game.i18n.localize("CPRX.SoldiInsufficienti"));
        return;
      }

      const conferma = await Agent.#chiediConferma(
        game.i18n.localize("CPRX.SostituisciAgent"),
        game.i18n.format("CPRX.SostituisciAgentTesto", { prezzo, residuo: eddies.valore - prezzo })
      );
      if (!conferma) return;

      const causale = game.i18n.localize("CPRX.SostituisciAgent");
      if (!(await paga(this.attore, prezzo, causale))) {
        ui.notifications.error(game.i18n.localize("CPRX.EddiesNonScrivibili"));
        return;
      }
      if (prezzo > 0) {
        await segnaMovimento(this.attore, {
          id: foundry.utils.randomID(),
          quando: Date.now(), mondo: oraMondo(),
          importo: -prezzo,
          causale,
          controparte: game.i18n.localize("CPRX.AppNegozio")
        });
      }
    }

    await this.attore.unsetFlag(MODULO, "agentDistrutto");
    // Le App restano di proprieta': un Agent nuovo se le riscarica tutte.
    await this.attore.setFlag(MODULO, "appInstallate", appPossedute(this.attore));
    this.#vai(null);
  }

  /* ---------------------------------------------------------------- */
  /* Digital Gladiator                                                 */
  /* ---------------------------------------------------------------- */

  static async #onSfida(event, target) {
    const digitato = this.element.querySelector('[name="composto"]')?.value;
    const numero = target.dataset.numero || this.stato.bersaglio || digitato || this.stato.composto || "";
    if (!numero) {
      ui.notifications.warn(game.i18n.localize("CPRX.ArenaScegliChi"));
      return;
    }
    const rotta = await this.#rotta(numero);
    if (!rotta) return;

    if (!appInstallate(rotta.attoreAltro).includes("gladiator")) {
      ui.notifications.warn(game.i18n.format("CPRX.AppMancanteAltrove", {
        nome: rotta.attoreAltro.name, app: APP_ACQUISTABILI.gladiator.nome
      }));
      return;
    }

    // Senza gladiatore non si scende in arena: il duello e' fra due Solitari
    // di Grado 4, non fra due Agent.
    if (!gladiatoreDi(this.attore)) {
      ui.notifications.warn(game.i18n.localize("CPRX.GladiatoreMancante"));
      return;
    }

    const amichevole = target.dataset.modo === "amichevole";
    const posta = amichevole
      ? (this.element.querySelector('[name="posta"]')?.value ?? "").trim()
      : "";

    await invia({
      tipo: TIPO.SFIDA,
      stato: "invito",
      idSfida: foundry.utils.randomID(),
      modo: amichevole ? "amichevole" : "classificata",
      posta,
      da: rotta.mio,
      a: rotta.altro,
      daAttore: this.attore,
      aAttore: rotta.attoreAltro
    });

    this.stato.composto = "";
    this.render();
  }

  /**
   * Il duello lo tira il client di chi accetta. Il perdente non viene toccato
   * da qui: il messaggio di esito porta il suo id, e sara' un suo proprietario
   * ad applicarsi le conseguenze.
   */
  static async #onAccettaSfida() {
    const sfida = sfidaAperta(this.attore);
    if (!sfida?.inArrivo) return;

    const sfidante = game.actors.get(sfida.daAttore);
    if (!sfidante) {
      ui.notifications.warn(game.i18n.localize("CPRX.SfidanteSparito"));
      return;
    }

    const mio = gladiatoreDi(this.attore);
    if (!mio) {
      ui.notifications.warn(game.i18n.localize("CPRX.GladiatoreMancante"));
      return;
    }

    // In arena scendono i gladiatori, non i loro proprietari. Se lo
    // sfidante non ne ha piu' uno collegato, combatte lui.
    const suo = gladiatoreDi(sfidante) ?? sfidante;
    const amichevole = sfida.modo === "amichevole";

    const esito = await risolviDuello(suo, mio, {
      danno: game.settings.get(MODULO, "dannoArena") || "2d6"
    });

    // Il vincitore fra i gladiatori dice chi ha vinto fra i proprietari.
    const vinceSfidante = esito.vincitore === suo;
    const perdente = vinceSfidante ? this.attore : sfidante;

    // Un duello con conseguenze meccaniche e' un fatto del tavolo, non
    // corrispondenza privata: il risultato va in chiaro, in chat.
    await annuncia(this.attore, APP_ACQUISTABILI.gladiator.icona,
      `${APP_ACQUISTABILI.gladiator.nome} — ${game.i18n.localize(
        amichevole ? "CPRX.ArenaAmichevole" : "CPRX.ArenaClassificata")}`,
      [esito.riassunto, ...esito.resoconto].join("\n"));

    await this.#segnaArena(esito, amichevole);

    if (amichevole) {
      // Un'amichevole non brucia niente. La posta resta un accordo fra i
      // due: la applica il master, l'App non muove soldi ne' oggetti.
      if (sfida.posta) {
        await annuncia(this.attore, APP_ACQUISTABILI.gladiator.icona,
          game.i18n.localize("CPRX.ArenaPosta"),
          game.i18n.format("CPRX.ArenaPostaTesto", {
            vincitore: (vinceSfidante ? sfidante : this.attore).name,
            posta: sfida.posta
          }));
      }
      this.render();
      return;
    }

    // Questa invece e' una busta di servizio: dice a chi ha perso di
    // bruciarsi l'Agent, e sparisce appena consegnata.
    await invia({
      tipo: TIPO.ESITO,
      idSfida: sfida.idSfida,
      perdente: perdente.id,
      da: sfida.a,
      a: sfida.da,
      daAttore: this.attore,
      aAttore: sfidante
    });
    this.render();
  }

  /** Una riga di classifica per parte, sulla scheda di ciascuno. */
  async #segnaArena(esito, amichevole) {
    const vinceMio = esito.vincitore === gladiatoreDi(this.attore);
    const voce = {
      id: foundry.utils.randomID(),
      quando: Date.now(), mondo: oraMondo(),
      modo: amichevole ? "amichevole" : "classificata",
      avversario: (vinceMio ? esito.perdente : esito.vincitore).name,
      vinto: vinceMio,
      round: esito.round
    };

    const storia = [...arenaStorico(this.attore), voce].slice(-40);
    try {
      await this.attore.setFlag(MODULO, "arena", storia);
    } catch (errore) {
      console.warn("cprx-agent | classifica non scrivibile:", errore);
    }
  }

  /** Collega la scheda del gladiatore, o la stacca scegliendo il vuoto. */
  static async #onGladiatoreScegli() {
    if (!this.puoScrivere) return;
    const id = this.element.querySelector('[name="gladiatore"]')?.value ?? "";
    if (id) await this.attore.setFlag(MODULO, "gladiatore", id);
    else await this.attore.unsetFlag(MODULO, "gladiatore");
    this.stato = { ...this.stato, glCambia: false };
    this.render();
  }

  /** Arena, passo «il tuo gladiatore»: riapre la tendina per cambiarlo. */
  static #onGladiatoreCambia() {
    this.stato = { ...this.stato, glCambia: !this.stato.glCambia };
    this.render();
  }

  /** La scheda vera si apre nel foglio del sistema, non qui dentro. */
  static #onGladiatoreApri() {
    gladiatoreDi(this.attore)?.sheet?.render(true);
  }

  static async #onRifiutaSfida() {
    const sfida = sfidaAperta(this.attore);
    if (!sfida) return;

    const altro = game.actors.get(sfida.inArrivo ? sfida.daAttore : sfida.aAttore);
    await invia({
      tipo: TIPO.SFIDA,
      stato: "rifiuto",
      idSfida: sfida.idSfida,
      da: numeroDi(this.attore),
      a: sfida.inArrivo ? sfida.da : sfida.a,
      daAttore: this.attore,
      aAttore: altro
    });
    this.render();
  }

  /* ---------------------------------------------------------------- */
  /* 4Tify                                                             */
  /* ---------------------------------------------------------------- */

  static async #onFortifyScandisci() {
    if (!this.puoScrivere) return;

    const bersaglio = (this.element.querySelector('[name="bersaglio"]')?.value ?? "").trim();
    if (!bersaglio) {
      ui.notifications.warn(game.i18n.localize("CPRX.CampoObbligatorio"));
      return;
    }

    // I PF si scrivono solo se la copertura e' quella toccata nell'elenco:
    // un nome scritto a mano non ha un numero da manuale dietro.
    const cop = COPERTURE.find(c => c.chiave === this.stato.fortifyCop);
    const pf = cop && game.i18n.localize(`CPRX.Cop_${cop.chiave}`) === bersaglio ? cop.pf : null;
    const id = foundry.utils.randomID();
    const voce = { id, bersaglio, pf, quando: Date.now(), mondo: oraMondo() };

    await this.attore.setFlag(MODULO, "fortify", voce);
    await scriviVoci(this.attore, "fortifyStorico",
      [...leggiVoci(this.attore, "fortifyStorico"), voce].slice(-FORTIFY_STORICO_MASSIMO));
    const avanzato = await avanzaTempo(FORTIFY_SCANSIONE);

    await annuncia(this.attore, "fa-solid fa-shield-halved", APP_ACQUISTABILI.fortify.nome,
      game.i18n.format(avanzato ? "CPRX.FortifyScansioneTempo" : "CPRX.FortifyScansione",
        { bersaglio, minuti: FORTIFY_SCANSIONE / 60 }));

    this.stato.bersaglio = "";
    this.stato.fortifyCop = "";
    this.render();
  }

  /** Tocca una copertura dell'elenco: il nome va nel campo. */
  static #onFortifyCopertura(event, target) {
    const cop = COPERTURE.find(c => c.chiave === target.dataset.copertura);
    if (!cop) return;
    this.stato.fortifyCop = cop.chiave;
    this.stato.bersaglio = game.i18n.localize(`CPRX.Cop_${cop.chiave}`);
    this.render();
  }

  /** Chiude la marcatura nello storico, col dado se e' stato speso. */
  async #chiudiMarcatura(id, esito, dado = null) {
    if (!id) return;
    const voci = leggiVoci(this.attore, "fortifyStorico")
      .map(v => (v.id === id ? { ...v, esito, dado } : v));
    await scriviVoci(this.attore, "fortifyStorico", voci);
  }

  static async #onFortifyUsa() {
    const stato = statoFortify(this.attore);
    if (!stato || !this.puoScrivere) return;

    const tiro = await new Roll("1d6").evaluate();
    await this.attore.unsetFlag(MODULO, "fortify");
    await this.#chiudiMarcatura(stato.id, "usato", tiro.total);

    await annuncia(this.attore, "fa-solid fa-shield-halved", APP_ACQUISTABILI.fortify.nome,
      game.i18n.format("CPRX.FortifyDado", { bersaglio: stato.bersaglio, valore: tiro.total }),
      [tiro]);

    this.render();
  }

  static async #onFortifyScarta() {
    if (!this.puoScrivere) return;
    const stato = statoFortify(this.attore);
    await this.attore.unsetFlag(MODULO, "fortify");
    await this.#chiudiMarcatura(stato?.id, "scartato");
    this.render();
  }

  /* ---------------------------------------------------------------- */
  /* NCPD                                                              */
  /* ---------------------------------------------------------------- */

  /* --- NCPD: il casellario ------------------------------------------ */

  /**
   * L'App NCPD e' un terminale di consultazione: apre un fascicolo e lo
   * chiude, niente altro. Chi scheda qualcuno lo fa dalla console del
   * master — anche quando a tenere in mano l'Agent e' il master stesso.
   */
  static #onSchedaApri(event, target) {
    this.stato.scheda = target.dataset.id;
    this._scorrimento = 0;
    this.render();
  }

  static #onSchedaAnnulla() {
    this.stato.scheda = null;
    this.render();
  }


  /* ---------------------------------------------------------------- */
  /* MedScan                                                          */
  /* ---------------------------------------------------------------- */

  static async #onMedscanRichiedi(event, target) {
    if (!this.puoScrivere) return;

    const livello = target.dataset.livello || this.stato.medLivello;
    const def = MEDSCAN_LIVELLI[livello];
    if (!def) return;

    // Il consulto si puo' pagare per se' o per un altro Agent.
    const grezzo = this.stato.medPer === "altro" ? (this.stato.bersaglio ?? "").trim() : "";
    if (this.stato.medPer === "altro" && !grezzo) {
      ui.notifications.warn(game.i18n.localize("CPRX.MedscanScegliChi"));
      return;
    }
    let beneficiario = this.attore;
    if (grezzo) {
      beneficiario = attorePerNumero(grezzo);
      if (!beneficiario) {
        ui.notifications.warn(game.i18n.format("CPRX.NumeroInesistente",
          { numero: normalizzaNumero(grezzo) }));
        return;
      }
    }

    // Un abbonato Trauma Team Executive non paga: niente conto, niente
    // conferma di spesa, si collega e basta.
    const abbonato = abbonatoTrauma(this.attore);
    const eddies = trovaEddies(this.attore);

    if (!abbonato) {
      if (eddies.valore === null || eddies.valore < def.prezzo) {
        ui.notifications.warn(game.i18n.localize("CPRX.SoldiInsufficienti"));
        return;
      }

      const conferma = await Agent.#chiediConferma(
        game.i18n.localize("CPRX.ConfermaAcquistoTitolo"),
        game.i18n.format("CPRX.ConfermaAcquistoTesto", {
          oggetto: game.i18n.localize(def.etichetta),
          prezzo: def.prezzo,
          residuo: eddies.valore - def.prezzo
        })
      );
      if (!conferma) return;

      if (!(await paga(this.attore, def.prezzo, game.i18n.localize(def.etichetta)))) {
        ui.notifications.error(game.i18n.localize("CPRX.EddiesNonScrivibili"));
        return;
      }

      await segnaMovimento(this.attore, {
        id: foundry.utils.randomID(),
        quando: Date.now(), mondo: oraMondo(),
        importo: -def.prezzo,
        causale: game.i18n.localize(def.etichetta),
        controparte: APP_ACQUISTABILI.medscan.produttore
      });
    }

    const valore = {
      livello,
      fino: (game.time?.worldTime ?? 0) + def.ore * 3600,
      per: this.attore.name,
      gratis: abbonato
    };

    await invia({
      tipo: TIPO.SERVIZIO,
      app: "medscan",
      titolo: APP_ACQUISTABILI.medscan.nome,
      da: numeroDi(this.attore),
      a: numeroDi(beneficiario) || null,
      daAttore: this.attore,
      aAttore: beneficiario === this.attore ? null : beneficiario,
      testo: game.i18n.format("CPRX.MedscanAttivo", {
        livello: game.i18n.localize(def.etichetta),
        ore: def.ore,
        nome: beneficiario.name
      }),
      // Se il beneficiario non e' mio, glielo scrive un suo proprietario —
      // flag e ActiveEffect insieme, dallo stesso client.
      applica: {
        su: beneficiario.id,
        flag: "medscan",
        valore,
        effetto: {
          descrizione: game.i18n.localize(def.etichetta),
          secondi: def.ore * 3600,
          // Il +1 va alle abilita' di questo livello, non a quelle dell'altro.
          modifiche: def.modifiche
        }
      }
    });

    this.stato = { ...this.stato, medLivello: "", medPer: "", bersaglio: "" };
    this.render();
  }

  /** MedScan, passo «cosa ti serve». Toccato due volte si toglie. */
  static #onMedscanLivello(event, target) {
    const livello = target.dataset.livello;
    this.stato = { ...this.stato, medLivello: this.stato.medLivello === livello ? "" : livello };
    this.render();
  }

  /** MedScan, passo «per chi»: io, o un altro Agent. */
  static #onMedscanPer(event, target) {
    this.stato = { ...this.stato, medPer: target.dataset.per === "altro" ? "altro" : "", bersaglio: "" };
    this.render();
  }

  /* ---------------------------------------------------------------- */
  /* Ziggurat                                                          */
  /* ---------------------------------------------------------------- */

  static #onZigguratCategoria(event, target) {
    this.stato.categoria = target.dataset.categoria ?? "";
    this._scorrimento = 0;
    this.render();
  }

  static #onZigguratCerca() {
    this.stato.ricerca = this.element.querySelector('[name="ricerca"]')?.value ?? "";
    this._scorrimento = 0;
    this.render();
  }

  static async #onZigguratSalva() {
    if (!this.puoScrivere) return;

    const citta = (this.element.querySelector('[name="citta"]')?.value ?? "").trim();
    if (citta) {
      await this.attore.setFlag(MODULO, "ziggurat", { citta });
      // La guida della citta' non scade: effetto senza durata, e nessuno
      // te la toglie dalla console.
      await accendiEffetto(this.attore, "ziggurat", { descrizione: citta });
    } else {
      await this.attore.unsetFlag(MODULO, "ziggurat");
      await spegniEffetto(this.attore, "ziggurat", { forza: true });
    }
    this.render();
  }

  static async #onZigguratConsulta() {
    const stato = statoZiggurat(this.attore);
    if (!stato) return;

    // Se sulla scheda c'e' un'abilita' di conoscenza locale la si usa,
    // altrimenti resta il solo bonus della guida.
    const abilita = (this.attore.items ?? []).find(i =>
      /skill/i.test(i.type ?? "") && NOMI_ESPERTO_LOCALE.test(i.name ?? ""));
    const livello = Number(abilita?.system?.level ?? 0) || 0;
    const base = statistica(this.attore, abilita?.system?.stat ?? "int");

    const tiro = await tiroCpr(base + livello + ZIGGURAT_BONUS);

    await annuncia(this.attore, "fa-solid fa-city", APP_ACQUISTABILI.ziggurat.nome,
      game.i18n.format("CPRX.ZigguratTiro", {
        citta: stato.citta,
        totale: tiro.totale,
        dado: tiro.dado,
        modificatore: tiro.modificatore,
        bonus: ZIGGURAT_BONUS
      }));

    this.render();
  }

  /* ---------------------------------------------------------------- */
  /* Le App del DLC «Tutto sugli Agent»                                */
  /* ---------------------------------------------------------------- */

  /**
   * Alex cerca nel Database Urbano e tira Archivistica. Il tiro e' vero —
   * STAT + abilita' + il bonus dell'Agent — e il bonus e' +2, o +3 con Big
   * IAAA installata.
   */
  static async #onAlexCerca() {
    this.stato.ricerca = this.element.querySelector('[name="ricerca"]')?.value ?? "";
    this.stato.alexCategoria = "";
    this._scorrimento = 0;
    // Le ricerche recenti stanno sulla scheda: si scrivono solo se e' tua.
    if (this.puoScrivere && this.stato.ricerca.trim()) {
      const dati = this.attore.getFlag(MODULO, "alex") ?? {};
      await this.attore.setFlag(MODULO, "alex", {
        ...dati, recenti: aggiungiRecente(dati.recenti, this.stato.ricerca, oraMondo())
      });
    }
    this.render();
  }

  /** Una categoria del Database Urbano, o una ricerca recente. */
  static #onAlexScorciatoia(event, target) {
    if (target.dataset.categoria !== undefined) {
      const stessa = this.stato.alexCategoria === target.dataset.categoria;
      this.stato.alexCategoria = stessa ? "" : target.dataset.categoria;
      this.stato.ricerca = "";
    } else {
      this.stato.ricerca = target.dataset.testo ?? "";
      this.stato.alexCategoria = "";
    }
    this._scorrimento = 0;
    this.render();
  }

  /** Torna alla schermata d'apertura di Alex. */
  static #onAlexAzzera() {
    this.stato.ricerca = "";
    this.stato.alexCategoria = "";
    this._scorrimento = 0;
    this.render();
  }

  static async #onAlexTira() {
    const abilita = (this.attore.items ?? []).find(i =>
      /skill/i.test(i.type ?? "") && NOMI_ARCHIVISTICA.test(i.name ?? ""));
    const livello = Number(abilita?.system?.level ?? 0) || 0;
    const base = statistica(this.attore, abilita?.system?.stat ?? "int");
    const bonus = bonusArchivistica(this.attore);

    const tiro = await tiroCpr(base + livello + bonus);

    if (this.puoScrivere) {
      const dati = this.attore.getFlag(MODULO, "alex") ?? {};
      await this.attore.setFlag(MODULO, "alex", { ...dati, ultimo: {
        totale: tiro.totale, dado: tiro.dado, modificatore: tiro.modificatore, bonus,
        cerca: (this.stato.ricerca ?? "").trim(), quando: Date.now(), mondo: oraMondo()
      } });
    }

    await annuncia(this.attore, "fa-solid fa-magnifying-glass-chart",
      APP_ACQUISTABILI.alex.nome,
      game.i18n.format("CPRX.AlexTiro", {
        cerca: (this.stato.ricerca ?? "").trim() || game.i18n.localize("CPRX.AlexSenzaChiave"),
        totale: tiro.totale,
        dado: tiro.dado,
        modificatore: tiro.modificatore,
        bonus
      }));

    this.render();
  }

  /* --- ZPost -------------------------------------------------------- */

  static #onZpostLinguetta(event, target) {
    this.stato = { ...this.stato, zpostScritte: target.dataset.scheda === "inviate", email: null };
    this._scorrimento = 0;
    this.render();
  }

  static #onZpostApri(event, target) {
    this.stato = { ...this.stato, email: target.dataset.id };
    this._scorrimento = 0;
    segnaPostaLetta(this.attore, target.dataset.id);
    this.render();
  }

  static #onZpostChiudi() {
    this.stato = { ...this.stato, email: null, zpostScrivi: false,
      zpostA: null, zpostOggetto: "", zpostTesto: "" };
    this._scorrimento = 0;
    this.render();
  }

  /** La mail aperta, per chi risponde o inoltra. */
  #mailAperta() {
    return traffico(this.attore)
      .find(v => v.tipo === TIPO.EMAIL && v.idVoce === this.stato.email) ?? null;
  }

  static #onZpostNuova() {
    this.stato = { ...this.stato, email: null, zpostScrivi: true,
      zpostA: null, zpostOggetto: "", zpostTesto: "" };
    this._scorrimento = 0;
    this.render();
  }

  /**
   * Rispondere: il destinatario e' chi ti ha scritto, e l'oggetto prende
   * «Re: » una volta sola. Il numero sta in `stato.zpostA` e non in un
   * campo: un numero coperto non deve finire scritto nel modulo — prima ci
   * finiva, ed era l'unico posto dell'Agent dove la copertura cadeva.
   */
  static #onZpostRispondi() {
    const mail = this.#mailAperta();
    if (!mail || mail.daAttore === this.attore.id) return;
    this.stato = {
      ...this.stato, email: null, zpostScrivi: true, zpostScritte: false,
      zpostA: { numero: mail.da, nome: this.#mittenteMail({ ...mail }) },
      zpostOggetto: oggettoRisposta(mail.oggetto),
      zpostTesto: ""
    };
    this._scorrimento = 0;
    this.render();
  }

  /**
   * Inoltrare: il testo viaggia con la sua intestazione, il destinatario lo
   * scegli tu. Un mittente coperto resta `???` anche dentro l'inoltro.
   */
  static #onZpostInoltra() {
    const mail = this.#mailAperta();
    if (!mail) return;
    const uscente = mail.daAttore === this.attore.id;
    const da = uscente ? game.i18n.localize("CPRX.ZpostIo") : this.#mittenteMail(mail);
    const oggetto = String(mail.oggetto ?? "").replace(/^\s*(fwd?|i)\s*:\s*/i, "").trim();
    const intestazione = game.i18n.format("CPRX.ZpostInoltroTesta",
      { da, quando: momentoTesto(momento(mail)) });
    this.stato = {
      ...this.stato, email: null, zpostScrivi: true,
      zpostA: null,
      zpostOggetto: oggetto ? `Fwd: ${oggetto}` : "",
      zpostTesto: `\n\n${intestazione}\n${mail.testo ?? ""}`
    };
    this._scorrimento = 0;
    this.render();
  }

  static async #onZpostCancella() {
    const id = this.stato.email;
    if (!id || !this.puoScrivere) return;
    const conferma = await Agent.#chiediConferma(
      game.i18n.localize("CPRX.ZpostCancella"),
      game.i18n.localize("CPRX.ZpostCancellaTesto"));
    if (!conferma) return;
    await cancellaMail(this.attore, id);
    this.stato = { ...this.stato, email: null };
    this._scorrimento = 0;
    this.render();
  }

  static async #onZpostInvia() {
    if (!this.puoScrivere) return;

    const numero = this.stato.zpostA?.numero
      || this.element.querySelector('[name="composto"]')?.value
      || "";
    const oggetto = (this.element.querySelector('[name="oggetto"]')?.value ?? "").trim();
    const testo = (this.element.querySelector('[name="testo"]')?.value ?? "").trim();

    if (!testo) {
      ui.notifications.warn(game.i18n.localize("CPRX.CampoObbligatorio"));
      return;
    }

    const rotta = await this.#rotta(numero);
    if (!rotta) return;

    await invia({
      tipo: TIPO.EMAIL,
      da: rotta.mio,
      a: rotta.altro,
      daAttore: this.attore,
      aAttore: rotta.attoreAltro,
      aMaster: !!rotta.aMaster,
      oggetto,
      testo
    });

    ui.notifications.info(game.i18n.localize("CPRX.ZpostInviata"));
    // Dopo l'invio si torna alle inviate: e' li' che la mail compare.
    this.stato = { ...this.stato, email: null, zpostScrivi: false, zpostScritte: true,
      zpostA: null, zpostOggetto: "", zpostTesto: "" };
    this._scorrimento = 0;
    this.render();
  }

  /* --- Garden ------------------------------------------------------- */

  /**
   * Un post viaggia come una busta: sulla bacheca — che e' un'impostazione
   * di mondo — scrive solo il postino. Senza un GM collegato il post resta
   * in giacenza e compare quando ne arriva uno.
   */
  static async #onGardenPubblica() {
    if (!this.puoScrivere) return;

    const testo = (this.element.querySelector('[name="testo"]')?.value ?? "").trim()
      .slice(0, GARDEN_CARATTERI);
    if (!testo) return;

    const mio = await assegnaNumero(this.attore);
    if (!mio) return;

    await invia({
      tipo: TIPO.GARDEN,
      da: mio,
      daAttore: this.attore,
      // Sulla Patch si firma con l'handle, non col nome della scheda: su
      // una bacheca pubblica ci va il nome di strada, che e' anche quello
      // che l'Agent usa dappertutto.
      daNome: identita(this.attore).handle,
      // Su Garden si firma: e' una bacheca pubblica, non corrispondenza.
      // Chi vuole restare coperto non pubblica.
      anonimo: false,
      testo
    });

    // Pubblicato, si torna al feed: il post compare appena il postino lo
    // deposita.
    this.stato = { ...this.stato, gardenScrivi: false, gardenPost: null, gardenFeed: "tutti" };
    ui.notifications.info(game.i18n.localize("CPRX.GardenPubblicato"));
    this.render();
  }

  /** Il feed: tutti i post, o solo i tuoi. */
  static #onGardenFeed(event, target) {
    this.stato = { ...this.stato, gardenFeed: target.dataset.feed, gardenPost: null };
    this._scorrimento = 0;
    this.render();
  }

  /** Apre un post nella sua schermata, con le risposte. Senza id, torna. */
  static #onGardenApri(event, target) {
    this.stato = { ...this.stato, gardenPost: target.dataset.id || null, gardenScrivi: false };
    this._scorrimento = 0;
    this.render();
  }

  /** Il compositore: una schermata sua, come sul telefono. */
  static #onGardenScrivi(event, target) {
    this.stato = { ...this.stato, gardenScrivi: !target.dataset.chiudi, gardenPost: null };
    this.render();
  }

  /**
   * Il cuore. La bacheca e' un'impostazione di mondo, quindi lo scrive un
   * GM: da un client giocatore passa dalla busta, come il post. L'ordine
   * porta lo stato voluto, non «inverti»: rifatto due volte non cambia.
   */
  static async #onGardenCuore(event, target) {
    if (!this.puoScrivere) return;
    const mio = numeroDi(this.attore);
    const voce = gardenPatch().find(v => v.id === target.dataset.id);
    if (!mio || !voce) return;

    const acceso = !(Array.isArray(voce.cuori) && voce.cuori.includes(mio));
    await mandaGarden(this.attore, { azione: "cuore", id: voce.id, acceso });
    this.render();
  }

  static async #onGardenCommenta(event, target) {
    if (!this.puoScrivere) return;
    const campo = this.element.querySelector('[name="gardenCommento"]');
    const testo = (campo?.value ?? "").trim().slice(0, GARDEN_CARATTERI);
    if (!testo) return;

    const mio = await assegnaNumero(this.attore);
    if (!mio) return;

    await mandaGarden(this.attore, {
      azione: "commenta",
      id: target.dataset.id,
      idCommento: foundry.utils.randomID(),
      // Si firma con l'handle, come il post.
      autore: identita(this.attore).handle,
      testo,
      quando: Date.now(),
      mondo: oraMondo()
    });

    if (campo) campo.value = "";
    this.render();
  }

  /** Il proprio post, e con lui i commenti che aveva sotto. */
  static async #onGardenCancella(event, target) {
    if (!this.puoScrivere) return;
    const conferma = await Agent.#chiediConferma(
      game.i18n.localize("CPRX.GardenCancella"),
      game.i18n.localize("CPRX.GardenCancellaTesto"));
    if (!conferma) return;

    await mandaGarden(this.attore, { azione: "cancella", id: target.dataset.id });
    this.render();
  }

  static async #onGardenCancellaCommento(event, target) {
    if (!this.puoScrivere) return;
    await mandaGarden(this.attore, {
      azione: "cancellaCommento",
      id: target.dataset.id,
      idCommento: target.dataset.commento
    });
    this.render();
  }

  /* --- BangMe! ------------------------------------------------------ */

  /** Passo «a chi»: tocchi una riga della rubrica. Vuoto vuol dire «cambia». */
  static #onTrasfA(event, target) {
    this.stato = { ...this.stato, bersaglio: target.dataset.numero ?? "" };
    this.render();
  }

  /** Passo «a chi», col numero scritto a mano invece che preso dalla rubrica. */
  static #onTrasfNumero() {
    const numero = normalizzaNumero(this.element.querySelector('[name="trasfNumero"]')?.value ?? "");
    if (!numero) {
      ui.notifications.warn(game.i18n.localize("CPRX.NumeroNonValido"));
      return;
    }
    this.stato = { ...this.stato, bersaglio: numero };
    this.render();
  }

  /** Passo «quanto»: le pillole degli importi pronti. */
  static #onTrasfImporto(event, target) {
    this.stato = { ...this.stato, importo: Number(target.dataset.importo) || 0 };
    this.render();
  }

  /**
   * Il trasferimento e' quello della Banca: mi addebito da solo, e
   * l'accredito viaggia sulla busta perche' sulla scheda di un altro non
   * posso scrivere. L'addebito viene prima: se fallisce non parte niente.
   */
  static async #onBangInvia() {
    await this.#eseguiTrasferimento("bangme");
  }

  /**
   * Il trasferimento e' uno solo, per BangMe e per la Banca: mi addebito da
   * solo, e l'accredito viaggia sulla busta perche' sulla scheda di un altro
   * non posso scrivere — lo applica il client eletto, la stessa strada di
   * MedScan. L'addebito viene prima: se fallisce non parte niente. Il buco
   * possibile e' quello gia' noto degli acquisti — soldi tolti e messaggio
   * mai partito — e Foundry non ha transazioni per chiuderlo.
   */
  async #eseguiTrasferimento(app) {
    if (!this.puoScrivere) return;

    const quanto = this.#importoScritto();
    if (!Number.isFinite(quanto) || quanto <= 0) {
      ui.notifications.warn(game.i18n.localize("CPRX.BancaImportoNonValido"));
      return;
    }

    const rotta = await this.#rotta(this.stato.bersaglio ?? "");
    if (!rotta) return;
    // Il numero libero del master non ha una scheda: non c'e' dove
    // accreditare. Prima la Banca ci provava e si rompeva a meta'.
    if (!rotta.attoreAltro) {
      ui.notifications.warn(game.i18n.localize("CPRX.TrasfNessunConto"));
      return;
    }

    const eddies = trovaEddies(this.attore);
    if (eddies.valore === null || eddies.valore < quanto) {
      ui.notifications.warn(game.i18n.localize("CPRX.SoldiInsufficienti"));
      return;
    }

    const scritta = (this.element.querySelector('[name="causale"]')?.value ?? "").trim();
    const causale = scritta || (app === "bangme"
      ? game.i18n.localize("CPRX.BangCausale")
      : game.i18n.localize("CPRX.BancaSenzaCausale"));

    if (!(await accredita(this.attore, -quanto, causale))) {
      ui.notifications.error(game.i18n.localize("CPRX.EddiesNonScrivibili"));
      return;
    }

    await segnaMovimento(this.attore, {
      id: foundry.utils.randomID(),
      quando: Date.now(), mondo: oraMondo(),
      importo: -quanto,
      causale,
      controparte: identita(rotta.attoreAltro).handle
    });

    await invia({
      tipo: TIPO.SERVIZIO,
      app,
      titolo: app === "bangme"
        ? APP_ACQUISTABILI.bangme.nome
        : game.i18n.localize("CPRX.AppBanca"),
      da: rotta.mio,
      a: rotta.altro,
      daAttore: this.attore,
      aAttore: rotta.attoreAltro,
      testo: game.i18n.format("CPRX.BancaRicevuto", { quanto, da: identita(this.attore).handle }),
      accredito: {
        su: rotta.attoreAltro.id,
        importo: quanto,
        causale,
        controparte: identita(this.attore).handle
      }
    });

    // Se il bonifico paga una richiesta, e va a chi l'ha fatta, la
    // richiesta si chiude. Cambiato il destinatario, resta aperta.
    if (this.stato.richiestaId && normalizzaNumero(rotta.altro) === this.stato.richiestaDa) {
      await chiudiRichiesta(this.attore, this.stato.richiestaId);
    }

    // Fatto: si torna al primo passo, e la Banca torna al conto.
    this.stato = {
      ...this.stato, importo: 0, bersaglio: "", bancaModulo: "",
      causale: "", richiestaId: null, richiestaDa: null
    };
    ui.notifications.info(game.i18n.format("CPRX.BancaInviato", { quanto }));
    this.render();
  }

  /** Il campo dell'importo cambia: stato, pillole, tasto e saldo che resta. */
  #scriviImporto(valore) {
    const quanto = Math.max(0, Math.floor(Number(valore) || 0));
    this.stato.importo = quanto;
    for (const p of this.element.querySelectorAll("[data-action='trasfImporto']")) {
      p.classList.toggle("attiva", Number(p.dataset.importo) === quanto);
    }
    const cta = this.element.querySelector("[data-trasf-cta]");
    if (cta) {
      cta.textContent = quanto > 0
        ? game.i18n.format(cta.dataset.formato, { quanto, chi: cta.dataset.chi })
        : game.i18n.localize("CPRX.TrasfMettiImporto");
      cta.classList.toggle("scarica", quanto <= 0);
    }
    const resto = this.element.querySelector("[data-trasf-restano]");
    if (resto) {
      const dopo = Number(resto.dataset.saldo) - quanto;
      resto.textContent = game.i18n.format("CPRX.TrasfRestano", { quanto: dopo });
      resto.classList.toggle("critico", dopo < 0);
    }
  }

  /** L'importo del passo «quanto»: il campo vince sulla pillola. */
  #importoScritto() {
    const campo = this.element.querySelector('[name="importo"]')?.value;
    return Math.floor(Number(campo || this.stato.importo || 0));
  }


  /* --- HusTool ------------------------------------------------------ */

  /**
   * «VOGLIO IL CASH»: mezz'ora, dieci eurodollari, e un 1d10. Con 1 il
   * lavoretto va male e non prendi niente; con 10 lo concludi ma ci sono
   * guai, e il master tira sulla tabella degli incontri. I soldi si
   * accreditano davvero, e il tempo avanza se a premere e' un GM.
   */
  static async #onHustoolLavoretto(event, target) {
    if (!this.puoScrivere) return;
    // Il lavoretto scelto e' solo un titolo: si accetta se e' fra le
    // offerte del momento, altrimenti il lavoretto resta senza nome.
    const offerte = offerteHustool(this.attore.id, leggiVoci(this.attore, "hustool").length);
    const lavoro = offerte.includes(target?.dataset?.lavoro) ? target.dataset.lavoro : null;

    const dado = await new Roll("1d10").evaluate();
    const risultato = dado.total;
    const esito = risultato === 1 ? "male" : (risultato === 10 ? "guai" : "bene");
    const paga = esito === "male" ? 0 : HUSTOOL_PAGA;

    if (paga > 0) {
      if (!(await accredita(this.attore, paga, game.i18n.localize("CPRX.HusCausale")))) {
        ui.notifications.error(game.i18n.localize("CPRX.EddiesNonScrivibili"));
        return;
      }
      await segnaMovimento(this.attore, {
        id: foundry.utils.randomID(),
        quando: Date.now(), mondo: oraMondo(),
        importo: paga,
        causale: game.i18n.localize("CPRX.HusCausale"),
        controparte: APP_ACQUISTABILI.hustool.produttore
      });
    }

    const voci = leggiVoci(this.attore, "hustool");
    await scriviVoci(this.attore, "hustool",
      [...voci, { id: foundry.utils.randomID(), quando: Date.now(), mondo: oraMondo(), esito, paga, lavoro }].slice(-60));

    const avanzato = await avanzaTempo(HUSTOOL_DURATA);

    await annuncia(this.attore, "fa-solid fa-hand-holding-dollar",
      APP_ACQUISTABILI.hustool.nome,
      (lavoro ? `${game.i18n.localize(`CPRX.HusLav_${lavoro}`)} — ` : "")
      + game.i18n.format(`CPRX.HusEsito${esito.charAt(0).toUpperCase()}${esito.slice(1)}`, {
        paga, minuti: HUSTOOL_DURATA / 60
      }) + (avanzato ? ` ${game.i18n.localize("CPRX.TempoAvanzato")}` : ""),
      [dado]);

    this.render();
  }

  /* --- Roach Race --------------------------------------------------- */

  /**
   * Apre una corsa. Se ce n'e' gia' una aperta non se ne apre una seconda:
   * le puntate si dividerebbero su due piste e nessuna delle due avrebbe
   * senso.
   */
  static async #onRoachApri() {
    if (!this.puoScrivere) return;
    const ora = Date.now();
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
  }

  /** Punta su uno scarafaggio. Si puo' cambiare idea fino al via. */
  static async #onRoachPunta(event, target) {
    if (!this.puoScrivere) return;
    const ora = Date.now();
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
  }

  /**
   * Il conto alla rovescia e le corsie si muovono scrivendo sul DOM, non
   * ridisegnando: cinque render al secondo rileggerebbero tutto il filo. Si
   * ridisegna una volta sola quando la fase cambia — al via e all'arrivo.
   */
  #avviaRoach() {
    this.#fermaRoach();
    const corsa = this._roach;
    if (!corsa || this.stato.app !== "roachrace") return;

    const fasePartenza = faseCorsaRoach(corsa, Date.now());
    const batti = () => {
      if (!this.rendered || !this.element) return this.#fermaRoach();
      const ora = Date.now();
      if (faseCorsaRoach(corsa, ora) !== fasePartenza) {
        this.#fermaRoach();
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
  }

  #fermaRoach() {
    window.clearInterval(this._timerRoach);
    this._timerRoach = null;
  }

  /**
   * Mentre la Vetrina aspetta il catalogo, il conto dei compendi letti si
   * scrive sul DOM: un ridisegno per compendio rifarebbe la schermata
   * sessanta volte. Quando il catalogo e' pronto ridisegna `catalogo()`.
   */
  #avviaAttesaCatalogo(caricamento) {
    this.#fermaAttesaCatalogo();
    if (!caricamento) return;
    this._timerCatalogo = window.setInterval(() => {
      if (!this.rendered || !this.element) return this.#fermaAttesaCatalogo();
      const { fatti, totali } = avanzamentoCatalogo();
      for (const nodo of this.element.querySelectorAll("[data-catalogo-fatti]")) nodo.textContent = String(fatti);
      for (const nodo of this.element.querySelectorAll("[data-catalogo-totali]")) nodo.textContent = String(totali);
      for (const nodo of this.element.querySelectorAll("[data-catalogo-barra]")) {
        nodo.style.setProperty("--pieno", `${totali ? Math.round(fatti / totali * 100) : 0}%`);
      }
    }, 250);
  }

  #fermaAttesaCatalogo() {
    window.clearInterval(this._timerCatalogo);
    this._timerCatalogo = null;
  }

  /* --- WatchBox ----------------------------------------------------- */

  /**
   * Cinque minuti per mappare la stanza. Un Agent Interno non puo' farlo —
   * e' scritto nel manuale, e il motivo e' che l'Agent va **lasciato** in
   * mezzo alla stanza.
   */
  static async #onWatchboxAvvia() {
    if (!this.puoScrivere) return;

    if (haAgentInterno(this.attore)) {
      ui.notifications.warn(game.i18n.localize("CPRX.WatchInterno"));
      return;
    }

    const stanza = (this.element.querySelector('[name="bersaglio"]')?.value ?? "").trim();
    if (!stanza) {
      ui.notifications.warn(game.i18n.localize("CPRX.CampoObbligatorio"));
      return;
    }

    await this.attore.setFlag(MODULO, "watchbox", { stanza, quando: Date.now(), mondo: oraMondo() });
    const avanzato = await avanzaTempo(WATCHBOX_MAPPATURA);

    await annuncia(this.attore, "fa-solid fa-video", APP_ACQUISTABILI.watchbox.nome,
      game.i18n.format("CPRX.WatchAvviata", {
        stanza, lato: WATCHBOX_LATO, vd: WATCHBOX_VD_FURTIVITA
      }) + (avanzato ? ` ${game.i18n.localize("CPRX.TempoAvanzato")}` : ""));

    this.render();
  }

  static async #onWatchboxSpegni() {
    if (!this.puoScrivere) return;
    await this.attore.unsetFlag(MODULO, "watchbox");
    this.render();
  }

  /* --- Brainwasher -------------------------------------------------- */

  /**
   * Una sessione al giorno, e il giorno e' quello del mondo: senza quel
   * controllo si preme sette volte di fila e il ciclo di una settimana si
   * chiude in tre secondi.
   */
  static async #onBrainwasherSessione() {
    if (!this.puoScrivere) return;

    if (brainwasherOggiFatta(this.attore)) {
      ui.notifications.warn(game.i18n.localize("CPRX.BwGiaOggi"));
      return;
    }

    const stato = statoBrainwasher(this.attore);
    const sessioni = Math.min(BRAINWASHER_GIORNI, stato.sessioni + 1);

    await this.attore.setFlag(MODULO, "brainwasher",
      { sessioni, ultima: oraMondo(), esito: stato.esito });

    await annuncia(this.attore, "fa-solid fa-head-side-virus",
      APP_ACQUISTABILI.brainwasher.nome,
      game.i18n.format("CPRX.BwSessione", { fatte: sessioni, totale: BRAINWASHER_GIORNI }));

    this.render();
  }

  /**
   * Il ciclo completo: 1d10. Pari, la terapia dura un giorno di meno;
   * dispari, uno di piu' per via dei «blocchi» prodotti dall'app. E' tutto
   * quello che il manuale dice, e il modulo non tocca la terapia — la
   * gestisce il master, come ogni altra cosa del tempo morto.
   */
  static async #onBrainwasherChiudi() {
    if (!this.puoScrivere) return;

    const stato = statoBrainwasher(this.attore);
    if (stato.sessioni < BRAINWASHER_GIORNI) return;

    const dado = await new Roll("1d10").evaluate();
    const pari = dado.total % 2 === 0;
    const esito = pari ? "prima" : "dopo";

    await this.attore.setFlag(MODULO, "brainwasher",
      { sessioni: 0, ultima: null, esito });

    await annuncia(this.attore, "fa-solid fa-head-side-virus",
      APP_ACQUISTABILI.brainwasher.nome,
      game.i18n.format(pari ? "CPRX.BwEsitoPrima" : "CPRX.BwEsitoDopo", { dado: dado.total }),
      [dado]);

    this.render();
  }

  /* --- Elftracker --------------------------------------------------- */

  /** Scrive l'account per intero, nella forma nuova. */
  async #scriviElflines(dati) {
    await this.attore.unsetFlag(MODULO, "elflines");
    await this.attore.setFlag(MODULO, "elflines", { ...dati, versione: 2 });
  }

  /**
   * Gli eurodollari veri che entrano nel gioco: gp, pietre, l'abbonamento.
   * Passano dalla Banca come tutto il resto, con la riga nel registro.
   */
  async #spendiEb(importo, causale) {
    if (!(await paga(this.attore, importo, causale))) {
      ui.notifications.warn(game.i18n.localize("CPRX.SoldiInsufficienti"));
      return false;
    }
    await segnaMovimento(this.attore, {
      id: foundry.utils.randomID(),
      quando: Date.now(), mondo: oraMondo(),
      importo: -Math.abs(importo),
      causale,
      controparte: "Segotari"
    });
    return true;
  }

  static #onEloScheda(event, target) {
    this.stato = { ...this.stato, eloScheda: target.dataset.scheda, eloSali: false, eloMagiaModo: null };
    this.render();
  }

  static #onEloNuovo() {
    this.stato = { ...this.stato, eloCrea: true };
    this.render();
  }

  static #onEloModifica() {
    this.stato = { ...this.stato, modifica: "elflines" };
    this.render();
  }

  static #onEloAnnulla() {
    this.stato = { ...this.stato, modifica: null, eloCrea: false };
    this.render();
  }

  /**
   * La creazione. Il modulo tiene il conto mentre scegli, ma la regola la
   * controlla qui `eloValidaCreazione()`: a un tasto acceso si arriva anche
   * togliendo `disabled` dal DOM.
   */
  static async #onEloCrea() {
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
    if (pietra && !(await this.#spendiEb(ELO_PIETRA_PREZZO, game.i18n.localize("CPRX.EloCausalePietre")))) return;

    const aspira = leggi("eloAspira");
    await this.#scriviElflines({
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
      creato: Date.now()
    });
    this.stato = { ...this.stato, eloCrea: false, eloScheda: "zaino" };
    this.render();
  }

  /** Nome, Elfline, campo e titolo a cui aspira: il resto non si scrive a mano. */
  static async #onEloSalva() {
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
  }

  /** Cancella l'account. Le pietre e i gp comprati con eurodollari veri non tornano. */
  static async #onEloElimina() {
    if (!this.puoScrivere) return;
    const ok = await Agent.#chiediConferma(
      game.i18n.localize("CPRX.EloElimina"),
      game.i18n.localize("CPRX.EloEliminaConferma"));
    if (!ok) return;
    await this.attore.unsetFlag(MODULO, "elflines");
    this.stato = { ...this.stato, modifica: null, eloCrea: false, eloScheda: "elfo" };
    this.render();
  }

  static #onEloSaliApri() {
    this.stato = { ...this.stato, eloSali: !this.stato.eloSali };
    this.render();
  }

  /**
   * Sale di un Rango. La scelta arriva da tre posti: una STAT
   * (`data-stat`), un'abilita' (x2) (`data-abilita`), o le due abilita'
   * spuntate. Se `eloSali()` dice no, non si scrive niente.
   */
  static async #onEloSali(event, target) {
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
  }

  /** Toglie l'ultimo Rango: serve a correggere un tasto premuto per sbaglio. */
  static async #onEloScendi() {
    if (!this.puoScrivere) return;
    const stato = statoElflines(this.attore);
    if (!stato || stato.vecchio || !stato.progressi.length) return;
    const ok = await Agent.#chiediConferma(
      game.i18n.localize("CPRX.EloScendi"),
      game.i18n.format("CPRX.EloScendiConferma", { rango: stato.progressi.length }));
    if (!ok) return;
    await this.attore.setFlag(MODULO, "elflines", { progressi: stato.progressi.slice(0, -1) });
    this.render();
  }

  /**
   * I punti ferita. Fuori dal Miasma e fuori combattimento un elfo
   * stabilizzato torna al massimo in un minuto: «pieno» e' quel minuto.
   */
  static async #onEloPf(event, target) {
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
  }

  /**
   * La morte di ELO: si torna all'ultimo campo e si paga la tassa di 2000 gp.
   * Chi non li ha si prende la Revive Sickness — MOVE a 1 — finche' non li
   * paga. I punti ferita tornano pieni: si rinasce.
   */
  static async #onEloMorte() {
    if (!this.puoScrivere) return;
    const stato = statoElflines(this.attore);
    if (!stato || stato.vecchio) return;
    const ok = await Agent.#chiediConferma(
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
  }

  static async #onEloGuarisci() {
    if (!this.puoScrivere) return;
    const stato = statoElflines(this.attore);
    if (!stato || stato.vecchio || !stato.malattia) return;
    if (stato.oro < ELO_TASSA_MORTE) {
      ui.notifications.warn(game.i18n.format("CPRX.EloOroNonBasta", { gp: ELO_TASSA_MORTE }));
      return;
    }
    await this.attore.setFlag(MODULO, "elflines", { oro: stato.oro - ELO_TASSA_MORTE, malattia: false });
    this.render();
  }

  /** I gp che entrano ed escono a mano: il bottino, la ricompensa, la parte di un PK. */
  static async #onEloOro(event, target) {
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
  }

  /** «Paying to Win»: un eurodollaro, cento gp, quando vuoi. */
  static async #onEloCompraGp(event, target) {
    if (!this.puoScrivere) return;
    const stato = statoElflines(this.attore);
    const eb = Number.parseInt(target.dataset.eb, 10);
    if (!stato || stato.vecchio || !ELO_PACCHI_GP.includes(eb)) return;
    const causale = game.i18n.format("CPRX.EloCausaleGp", { gp: eb * ELO_GP_PER_EB });
    if (!(await this.#spendiEb(eb, causale))) return;
    const dopo = statoElflines(this.attore);
    await this.attore.setFlag(MODULO, "elflines", { oro: dopo.oro + eb * ELO_GP_PER_EB });
    this.render();
  }

  /** L'armeria: si compra coi gp del gioco, non con gli eurodollari. */
  static async #onEloCompra(event, target) {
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
  }

  /** Togliere dallo zaino: una freccia tirata, un'erba mangiata, un'arma persa. Non rende gp. */
  static async #onEloTogli(event, target) {
    if (!this.puoScrivere) return;
    const stato = statoElflines(this.attore);
    const voce = ELO_ARMERIA.find(v => v.chiave === target.dataset.chiave);
    if (!stato || stato.vecchio || !voce || stato.zaino[voce.chiave] <= 0) return;
    await this.attore.setFlag(MODULO, "elflines", {
      zaino: { ...stato.zaino, [voce.chiave]: stato.zaino[voce.chiave] - 1 }
    });
    this.render();
  }

  /**
   * Attivare o sospendere l'abbonamento. Riattivarlo, se il vitto non lo
   * comprende, paga il mese subito: e' cosi' che si torna a giocare.
   */
  static async #onEloAbbonamento() {
    if (!this.puoScrivere) return;
    const stato = statoElflines(this.attore);
    if (!stato || stato.vecchio) return;
    if (!stato.abbonamento && !eloAbbonamentoIncluso(this.attore)) {
      if (!(await this.#spendiEb(ELO_ABBONAMENTO, game.i18n.localize("CPRX.EloAbbonamentoCausale")))) return;
    }
    await this.attore.setFlag(MODULO, "elflines", { abbonamento: !stato.abbonamento });
    this.render();
  }

  /** Le Pietre incantate dal negozio del gioco: 10 eb l'una, 80 le dieci. */
  static async #onEloPietre(event, target) {
    if (!this.puoScrivere) return;
    const stato = statoElflines(this.attore);
    if (!stato || stato.vecchio) return;
    const pacco = target.dataset.pacco === "10";
    const quante = pacco ? ELO_PIETRE_PACCO.quante : 1;
    const prezzo = pacco ? ELO_PIETRE_PACCO.prezzo : ELO_PIETRA_PREZZO;
    if (!(await this.#spendiEb(prezzo, game.i18n.localize("CPRX.EloCausalePietre")))) return;
    const dopo = statoElflines(this.attore);
    await this.attore.setFlag(MODULO, "elflines", { magia: { ...dopo.magia, pietre: dopo.magia.pietre + quante } });
    this.render();
  }

  /**
   * La pietra della Breccia: chi danneggia il Nucleo di una Breccia ne
   * riceve una, **una a settimana**. La settimana e' quella del calendario
   * di gioco.
   */
  static async #onEloBreccia() {
    if (!this.puoScrivere) return;
    const stato = statoElflines(this.attore);
    if (!stato || stato.vecchio) return;
    const settimana = settimanaDiGioco();
    if (stato.magia.breccia === settimana) return;
    await this.attore.setFlag(MODULO, "elflines", {
      magia: { ...stato.magia, pietre: stato.magia.pietre + 1, breccia: settimana }
    });
    this.render();
  }

  /** La prima pietra: tre incantesimi a caso, e l'abilita' Magia. */
  static async #onEloSintonizza() {
    if (!this.puoScrivere) return;
    const stato = statoElflines(this.attore);
    if (!stato || stato.vecchio || stato.magia.sintonia || stato.magia.pietre < 1) return;
    const incantesimi = eloTiraIncantesimi(ELO_INCANTESIMI_NOTI);
    await this.attore.setFlag(MODULO, "elflines", {
      magia: { ...stato.magia, pietre: stato.magia.pietre - 1, sintonia: { incantesimi, potenziato: null } }
    });
    this.render();
  }

  static #onEloMagiaModo(event, target) {
    const modo = target.dataset.modo;
    this.stato = { ...this.stato, eloMagiaModo: this.stato.eloMagiaModo === modo ? null : modo };
    this.render();
  }

  /**
   * Potenziare costa una pietra e vale per un incantesimo solo: potenziarne
   * un altro toglie il potenziamento al primo. Toccare quello gia'
   * potenziato lo riporta normale — anche quello costa una pietra.
   */
  static async #onEloPotenzia(event, target) {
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
  }

  static async #onEloEvolvi(event, target) {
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
  }

  /** La corruzione si prende in combattimento e si purifica in una zona sicura: lo dice il tavolo. */
  static async #onEloCorrotta() {
    if (!this.puoScrivere) return;
    const stato = statoElflines(this.attore);
    if (!stato?.magia?.sintonia) return;
    await this.attore.setFlag(MODULO, "elflines", { magia: { ...stato.magia, corrotta: !stato.magia.corrotta } });
    this.render();
  }

  /* --- Big IAAA ----------------------------------------------------- */

  /**
   * L'unico interruttore dell'App, e accende un ActiveEffect vero: il
   * bonus ad Archivistica si somma sulla scheda, non solo qui dentro.
   */
  static async #onIaaaCommuta() {
    if (!this.puoScrivere) return;

    const acceso = !statoBigIaaa(this.attore);
    await this.attore.setFlag(MODULO, "bigiaaa", { acceso });

    if (acceso) await accendiEffetto(this.attore, "bigiaaa");
    else await spegniEffetto(this.attore, "bigiaaa", { forza: true });

    this.render();
  }

  /* --- Netwatch Sentinel -------------------------------------------- */

  static async #onSentQualita(event, target) {
    if (!this.puoScrivere) return;
    const qualita = target.dataset.qualita;
    if (!QUALITA_AGENT[qualita]) return;

    const stato = statoSentinel(this.attore);
    await this.attore.setFlag(MODULO, "sentinel", { ...stato, qualita });
    this.render();
  }

  /**
   * La controscansione. Il manuale dice che chi sospetta di essere stato
   * hackerato tira **Elettronica e Sicurezza** contro il risultato della
   * prova dell'hacker. Quel numero il modulo non ce l'ha — lo sa il master —
   * quindi qui si tira e si mette il totale in chat, che e' esattamente
   * quello che serve al tavolo per confrontarlo.
   */
  static async #onSentScansiona() {
    if (!this.puoScrivere) return;

    const abilita = (this.attore.items ?? []).find(i =>
      /skill/i.test(i.type ?? "") && NOMI_ELETTRONICA.test(i.name ?? ""));
    const livello = Number(abilita?.system?.level ?? 0) || 0;
    const base = statistica(this.attore, abilita?.system?.stat ?? "tech");

    const tiro = await tiroCpr(base + livello);
    const stato = statoSentinel(this.attore);

    await this.attore.setFlag(MODULO, "sentinel", {
      ...stato,
      registro: [...stato.registro, { quando: Date.now(), mondo: oraMondo(), totale: tiro.totale }].slice(-30)
    });

    await annuncia(this.attore, "fa-solid fa-shield-virus", APP_ACQUISTABILI.sentinel.nome,
      game.i18n.format("CPRX.SentTiro", {
        totale: tiro.totale, dado: tiro.dado, modificatore: tiro.modificatore
      }));

    this.render();
  }

  /**
   * Il riavvio del manuale: cinque minuti, il Breacher si stacca e ogni
   * comando installato sparisce. Non tocca la scheda — quello che pulisce
   * sta nella finzione, e il tavolo ne prende atto dalla carta in chat.
   */
  static async #onSentRiavvia() {
    if (!this.puoScrivere) return;

    const stato = statoSentinel(this.attore);
    await this.attore.setFlag(MODULO, "sentinel", { ...stato, riavvio: Date.now() });
    const avanzato = await avanzaTempo(SENTINEL_RIAVVIO);

    await annuncia(this.attore, "fa-solid fa-shield-virus", APP_ACQUISTABILI.sentinel.nome,
      game.i18n.format("CPRX.SentRiavviato", { minuti: SENTINEL_RIAVVIO / 60 })
      + (avanzato ? ` ${game.i18n.localize("CPRX.TempoAvanzato")}` : ""));

    this.render();
  }

  /* --- la striscia di notifica --------------------------------------- */

  /**
   * Toccare la striscia porta dove e' successa la cosa: un filo se c'e' un
   * numero, i recenti del telefono se era una chiamata persa. E' la stessa
   * regola delle notifiche del quadro, e passa dagli stessi due handler.
   */
  static async #onBannerApri(event, target) {
    await this.#segnaStrisciaVista(Number(target.dataset.quando) || Date.now(), { ridisegna: false });

    if (target.dataset.email) {
      this.#vai("zpost", { email: target.dataset.email });
      await segnaPostaLetta(this.attore, target.dataset.email);
      return;
    }

    const numero = target.dataset.numero || "";
    if (numero) {
      this.stato = { app: "messaggi", modifica: null, conversazione: numero };
      this._scorrimento = 0;
      await segnaLetta(this.attore, numero);
      this.render();
      return;
    }

    this.#vai("telefono", { telefonoScheda: "recenti" });
    this.#segnaChiamateViste();
  }

  /**
   * Chiudere la striscia non segna niente per letto: il pallino nell'elenco
   * resta, e il quadro continua a portare la riga. Segna solo che quella
   * striscia l'hai vista, e non ricade piu'.
   */
  static async #onBannerChiudi(event, target) {
    event.stopPropagation();
    await this.#segnaStrisciaVista(Number(target.dataset.quando) || Date.now());
  }

  /**
   * La striscia appena comparsa: scende con l'animazione **solo la prima
   * volta** — un ridisegno a ogni riga archiviata dal postino la faceva
   * ricadere di continuo — e dopo qualche secondo si ritira da sola.
   */
  #gestisciStriscia(banner) {
    if (!banner) return;
    const nodo = this.element.querySelector(".agent-banner");
    if (this._strisciaAnimata === banner.quando) nodo?.classList.add("ferma");
    this._strisciaAnimata = banner.quando;

    if (this._timerStriscia && this._timerStrisciaPer === banner.quando) return;
    window.clearTimeout(this._timerStriscia);
    this._timerStrisciaPer = banner.quando;
    this._timerStriscia = window.setTimeout(() => {
      this._timerStriscia = null;
      this.#segnaStrisciaVista(banner.quando);
    }, STRISCIA_DURATA);
  }

  async #segnaStrisciaVista(quando, { ridisegna = true } = {}) {
    this._bannerChiuso = Math.max(Number(this._bannerChiuso) || 0, quando);
    const gia = Number(this.attore.getFlag(MODULO, "bannerVisto")) || 0;
    // La scrive chi possiede la scheda. Il master che guarda dentro il
    // telefono di un giocatore se la tiene sull'istanza: altrimenti, solo
    // aprendolo, la striscia sparirebbe al giocatore prima che la veda.
    const delGiocatore = game.user.isGM && this.attore.hasPlayerOwner;
    if (this.attore.isOwner && !delGiocatore && quando > gia) {
      await this.attore.setFlag(MODULO, "bannerVisto", quando);
    } else if (ridisegna) {
      this.aggiorna();
    }
  }

  /* --- Braindance Player -------------------------------------------- */

  static async #onBdScegli(event, target) {
    if (!this.puoScrivere) return;
    const stato = statoBraindance(this.attore);
    await this.attore.setFlag(MODULO, "braindance", { ...stato, shard: target.dataset.id });
    this.render();
  }

  /**
   * Avanti e indietro nella libreria. Il riproduttore ha i tre tasti del
   * prototipo, ma qui non c'e' niente da mandare avanti dentro una
   * registrazione: quello che si cambia e' lo shard.
   */
  static async #onBdSalta(event, target) {
    if (!this.puoScrivere) return;

    const libreria = bdArchivio(numeroDi(this.attore));
    if (!libreria.length) return;

    const stato = statoBraindance(this.attore);
    const dove = Math.max(0, libreria.findIndex(v => v.id === stato.shard));
    const passo = target.dataset.verso === "indietro" ? -1 : 1;
    const prossimo = libreria[(dove + passo + libreria.length) % libreria.length];

    await this.attore.setFlag(MODULO, "braindance", { ...stato, shard: prossimo.id });
    this.render();
  }

  static async #onBdFiltro(event, target) {
    if (!this.puoScrivere) return;

    const chiave = target.dataset.filtro;
    if (!BD_FILTRI.includes(chiave)) return;

    const stato = statoBraindance(this.attore);
    await this.attore.setFlag(MODULO, "braindance", {
      ...stato,
      filtri: { ...stato.filtri, [chiave]: !stato.filtri[chiave] }
    });
    this.render();
  }

  /**
   * Riprodurre uno shard. Tre cose, in quest'ordine:
   *
   * 1. il tempo del mondo avanza della durata della registrazione, con la
   *    solita regola — solo se a premere e' un GM, come 4Tify e HusTool;
   * 2. se lo shard ha una soglia si tira **VOL + Resistere a Torture/Droghe**,
   *    che e' l'unica prova che il manuale mette davvero in mano a chi si
   *    infila in testa roba grezza;
   * 3. la carta in chat dice cosa hai visto e a quali sensi eri aperto.
   *
   * Il tiro non decide niente da solo: mette il totale accanto al VD e li
   * lascia al tavolo, esattamente come la controscansione di Sentinel.
   */
  static async #onBdRiproduci() {
    if (!this.puoScrivere) return;

    const stato = statoBraindance(this.attore);
    const libreria = bdArchivio(numeroDi(this.attore));
    const shard = libreria.find(v => v.id === stato.shard) ?? libreria[0];
    if (!shard) return;

    const minuti = Math.max(1, Math.floor(Number(shard.durata) || 1));
    const avanzato = await avanzaTempo(minuti * 60);

    const accesi = BD_FILTRI.filter(c => stato.filtri[c])
      .map(c => game.i18n.localize(`CPRX.BdFiltro${c.charAt(0).toUpperCase()}${c.slice(1)}`));

    const righe = [
      shard.testo || game.i18n.localize("CPRX.BdSenzaTesto"),
      game.i18n.format("CPRX.BdSensi", {
        sensi: accesi.length ? accesi.join(", ") : game.i18n.localize("CPRX.BdNessunSenso")
      })
    ];

    const vd = vdBd(shard);
    if (vd > 0) {
      const abilita = (this.attore.items ?? []).find(i =>
        /skill/i.test(i.type ?? "") && NOMI_RESISTERE.test(i.name ?? ""));
      const livello = Number(abilita?.system?.level ?? 0) || 0;
      const base = statistica(this.attore, abilita?.system?.stat ?? "will");

      const tiro = await tiroCpr(base + livello);
      righe.push(game.i18n.format("CPRX.BdProva", {
        totale: tiro.totale, dado: tiro.dado, modificatore: tiro.modificatore, vd
      }));
      righe.push(game.i18n.localize(tiro.totale >= vd ? "CPRX.BdRetto" : "CPRX.BdCeduto"));
    }

    if (avanzato) righe.push(game.i18n.localize("CPRX.TempoAvanzato"));

    await this.attore.setFlag(MODULO, "braindance", {
      ...stato,
      shard: shard.id,
      visti: [...new Set([...stato.visti, shard.id])].slice(-100)
    });

    await annuncia(this.attore, APP_ACQUISTABILI.braindance.icona,
      `${APP_ACQUISTABILI.braindance.nome} · ${shard.titolo}`, righe.join(" "));

    this.render();
  }

  /* --- Ziggurat Patch Pro ------------------------------------------- */

  static #onPatchScheda(event, target) {
    this.stato = { ...this.stato, patchScheda: target.dataset.scheda };
    this._scorrimento = 0;
    this.render();
  }

  /**
   * Salva l'editor nelle bozze. Se stavi riprendendo una bozza, la
   * aggiorna invece di farne una seconda.
   */
  static async #onPatchBozza() {
    if (!this.puoScrivere) return;

    const campo = this.element.querySelector('[name="patchTesto"]');
    const testo = (campo?.value ?? "").trim().slice(0, GARDEN_CARATTERI);
    if (!testo) return;

    const bozze = bozzePatch(this.attore);
    const indice = bozze.findIndex(v => v.id === this.stato.patchBozza);
    const nuove = indice >= 0
      ? bozze.map((v, i) => (i === indice ? { ...v, testo, mondo: oraMondo() } : v))
      : [...bozze, { id: foundry.utils.randomID(), creato: Date.now(), mondo: oraMondo(), testo }].slice(-40);
    await this.attore.setFlag(MODULO, "patchpro", { bozze: nuove });

    if (campo) campo.value = "";
    this.stato = { ...this.stato, patchBozza: null, patchScheda: "bozze" };
    this.render();
  }

  /** Riprende una bozza nell'editor; toccandola di nuovo la lascia. */
  static #onPatchModifica(event, target) {
    const id = target.dataset.id;
    this.stato = { ...this.stato, patchBozza: this.stato.patchBozza === id ? null : id, patchScheda: "bozze" };
    this._scorrimento = 0;
    this.render();
  }

  static async #onPatchElimina(event, target) {
    if (!this.puoScrivere) return;
    await this.attore.setFlag(MODULO, "patchpro", {
      bozze: bozzePatch(this.attore).filter(v => v.id !== target.dataset.id)
    });
    if (this.stato.patchBozza === target.dataset.id) this.stato.patchBozza = null;
    this.render();
  }

  /**
   * Pubblicare e' pubblicare su Garden: stessa busta, stesso postino. Patch
   * Pro non ha una bacheca sua — sarebbe la seconda verita' che questo
   * modulo evita ovunque. Si pubblica una bozza dall'elenco (`data-id`) o
   * quello che c'e' nell'editor; in tutti e due i casi la bozza se ne va.
   */
  static async #onPatchPubblica(event, target) {
    if (!this.puoScrivere) return;

    const bozze = bozzePatch(this.attore);
    const daElenco = target.dataset.id ? bozze.find(v => v.id === target.dataset.id) : null;
    const campo = this.element.querySelector('[name="patchTesto"]');
    const testo = (daElenco ? daElenco.testo : (campo?.value ?? "")).trim().slice(0, GARDEN_CARATTERI);
    if (!testo) return;
    const via = daElenco?.id ?? this.stato.patchBozza ?? null;

    const mio = await assegnaNumero(this.attore);
    if (!mio) return;

    await invia({
      tipo: TIPO.GARDEN,
      da: mio,
      daAttore: this.attore,
      daNome: identita(this.attore).handle,
      anonimo: false,
      testo
    });

    if (via) {
      await this.attore.setFlag(MODULO, "patchpro", { bozze: bozze.filter(v => v.id !== via) });
    }

    ui.notifications.info(game.i18n.localize("CPRX.GardenPubblicato"));
    this.stato = { ...this.stato, patchScheda: "pubblicate", patchBozza: null };
    this.render();
  }

  /** Un post o una risposta si apre in Garden, dov'e' la conversazione. */
  static #onPatchApriGarden(event, target) {
    this.#vai("garden", { gardenPost: target.dataset.id || null });
  }

  /* ---------------------------------------------------------------- */
  /* Voci di contatti, lavori, note                                    */
  /* ---------------------------------------------------------------- */

  static async #onElimina(event, target) {
    if (!this.puoScrivere) return;
    const id = target.dataset.id;

    const conferma = await Agent.#chiediConferma(
      game.i18n.localize("CPRX.ConfermaEliminaTitolo"),
      game.i18n.localize("CPRX.ConfermaEliminaTesto")
    );
    if (!conferma) return;

    const voci = leggiVoci(this.attore, this.stato.app).filter(v => v.id !== id);
    await scriviVoci(this.attore, this.stato.app, voci);
    if (this.stato.notaAperta === id) this.stato.notaAperta = null;
    if (this.#tornaDentro()) return;
    this.render();
  }

  static async #onSalva() {
    if (!this.puoScrivere) return;

    const def = APP[this.stato.app];
    const voci = leggiVoci(this.attore, this.stato.app);
    const nuovo = this.stato.modifica === "nuovo";

    const dati = {};
    for (const c of def.campi) {
      const campo = this.element.querySelector(`[name="${c.chiave}"]`);
      if (!campo) continue;
      if (c.tipo === "check") dati[c.chiave] = campo.checked;
      else if (c.tipo === "number") dati[c.chiave] = Number(campo.value) || 0;
      else if (c.numero) dati[c.chiave] = normalizzaNumero(campo.value);
      else dati[c.chiave] = campo.value.trim();
    }

    const obbligatorio = def.campi.find(c => c.richiesto);
    if (obbligatorio && !dati[obbligatorio.chiave]) {
      ui.notifications.warn(game.i18n.localize("CPRX.CampoObbligatorio"));
      return;
    }

    if (nuovo) {
      voci.push({
        id: foundry.utils.randomID(),
        creato: Date.now(), mondo: oraMondo(),
        daMaster: game.user.isGM && !this.attore.testUserPermission(game.user, "OWNER", { exact: true }),
        ...dati
      });
    } else {
      const indice = voci.findIndex(v => v.id === this.stato.modifica);
      if (indice >= 0) voci[indice] = { ...voci[indice], ...dati };
    }

    await scriviVoci(this.attore, this.stato.app, voci);
    if (this.#tornaDentro()) return;
    this.stato.modifica = null;
    this.render();
  }

  /* ---------------------------------------------------------------- */
  /* Aspetto e preferenze                                              */
  /* ---------------------------------------------------------------- */

  static async #onScegliTema(event, target) {
    await game.settings.set(MODULO, "tema", target.dataset.tema);
    this.render();
  }

  /* --- Corp Link ----------------------------------------------------- */

  /**
   * L'unica cosa che si preme in Corp Link: cambiare linguetta. Non c'e'
   * nient'altro, ed e' voluto — la Corporazione e il livello del badge li
   * assegna il master dalla console, avvisi, accessi e incarichi li scrive
   * lui nell'archivio aziendale. Da un telefono non ti dai un badge di
   * Arasaka, come non ti metti nel casellario della polizia.
   */
  static #onCorpScheda(event, target) {
    this.stato.corpScheda = target.dataset.scheda;
    this._scorrimento = 0;
    this.render();
  }

  /* --- prima accensione --------------------------------------------- */

  /**
   * Ogni passo si salva prima di passare al successivo. Non e' una comodita':
   * il setup vive su `this._setupPasso`, che muore con la finestra, mentre le
   * risposte stanno sulla scheda — chi chiude a meta' ritrova quello che
   * aveva gia' scritto.
   *
   * Tema e sfondo non passano di qui: hanno i loro tasti, che scrivono
   * subito. Qui ci sono solo i campi di modulo, che vanno letti dal DOM.
   */
  async #salvaPassoSetup(passo) {
    if (!this.puoScrivere) return;
    const leggi = (nome) => this.element.querySelector(`[name="${nome}"]`);

    if (passo === "identita") {
      await this.attore.setFlag(MODULO, "handle", (leggi("handle")?.value ?? "").trim());
      await this.attore.setFlag(MODULO, "nomeVero", (leggi("nomeVero")?.value ?? "").trim());
      await this.attore.setFlag(MODULO, "saluto", leggi("saluto")?.checked ? "nome" : "handle");
    }

    if (passo === "casa" && !eCorporativo(this.attore)) {
      const attuale = this.attore.getFlag(MODULO, "casa") ?? {};
      await this.attore.setFlag(MODULO, "casa", {
        ...attuale,
        alloggio: leggi("alloggio")?.value ?? attuale.alloggio,
        vitto: leggi("vitto")?.value ?? attuale.vitto
      });
    }

    if (passo === "dispositivo") {
      await this.attore.setFlag(MODULO, "agentInterno", !!leggi("agentInterno")?.checked);
      await this.attore.setFlag(MODULO, "gps", !!leggi("gps")?.checked);
    }
  }

  /**
   * Un nome di strada suggerito. Riempie il campo e non salva niente: a
   * salvare ci pensa il passo, come per quello che scrivi a mano. Per questo
   * non ridisegna — un `render()` qui butterebbe via proprio il valore
   * appena messo.
   */
  static #onSetupHandle(event, target) {
    const campo = this.element.querySelector('[name="handle"]');
    if (!campo) return;
    campo.value = target.dataset.handle ?? "";
    campo.focus();
  }

  static async #onSetupAvanti() {
    const passo = SETUP_PASSI[this._setupPasso] ?? SETUP_PASSI[0];

    // Il setup e' cominciato: da qui in poi decide il flag, non l'euristica
    // sul telefono gia' usato. Va scritto **prima** di salvare il passo,
    // altrimenti il primo handle scritto chiude il giro a meta'.
    if (!this.attore.getFlag(MODULO, "setup")) {
      await this.attore.setFlag(MODULO, "setup", { fatto: false, iniziato: Date.now() });
    }

    await this.#salvaPassoSetup(passo);

    if (this._setupPasso < SETUP_PASSI.length - 1) {
      this._setupPasso += 1;
      this.render();
      return;
    }

    // Ultimo passo: il telefono e' configurato. Si apre gia' sbloccato —
    // hai appena finito di averlo in mano, farti rifare l'impronta subito
    // sarebbe stato solo un tasto in piu'.
    await this.attore.setFlag(MODULO, "setup", { fatto: true, quando: Date.now(), mondo: oraMondo() });
    this._setupPasso = 0;
    this._sbloccato = true;
    this.render();
  }

  static #onSetupIndietro() {
    if (this._setupPasso > 0) this._setupPasso -= 1;
    this.render();
  }

  /**
   * Ripristino: il telefono torna come appena comprato e riparte dal setup.
   * Cancella quello che sta sul dispositivo e **non** le App comprate ne' i
   * soldi, che stanno sulla scheda.
   *
   * La conferma non e' cerimonia: qui si perdono rubrica, note, lavori e
   * archivio, e non c'e' modo di rimetterli.
   */
  static async #onRipristina() {
    if (!this.puoScrivere) return;

    const ok = await Agent.#chiediConferma(
      game.i18n.localize("CPRX.Ripristina"),
      game.i18n.localize("CPRX.RipristinaConferma"));
    if (!ok) return;

    await ripristinaAgent(this.attore);
    this.stato = { app: null, modifica: null };
    this._setupPasso = 0;
    this._sbloccato = false;
    this._pagina = 0;
    this.render();
    ui.notifications.info(game.i18n.localize("CPRX.RipristinoFatto"));
  }

  /**
   * L'Agent in un file. Si scarica dal browser con un collegamento creato al
   * volo: non passa dal server e non tocca la cartella dei dati.
   */
  static #onAgentEsporta() {
    if (!this.puoScrivere) return;
    const contenuto = datiBackup(this.attore.flags?.[MODULO] ?? {}, {
      nome: this.attore.name,
      versioneModulo: game.modules.get(MODULO)?.version ?? "",
      quando: Date.now()
    });
    const nomeFile = `agent-${(this.attore.name || "senza-nome").toLowerCase()
      .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "agent"}.json`;
    const blob = new Blob([JSON.stringify(contenuto, null, 2)], { type: "application/json" });
    const indirizzo = URL.createObjectURL(blob);
    const collegamento = document.createElement("a");
    collegamento.href = indirizzo;
    collegamento.download = nomeFile;
    document.body.appendChild(collegamento);
    collegamento.click();
    collegamento.remove();
    window.setTimeout(() => URL.revokeObjectURL(indirizzo), 1000);
    ui.notifications.info(game.i18n.format("CPRX.BackupEsportato", { file: nomeFile }));
  }

  /**
   * Un file scelto dal disco di chi gioca e letto nel browser: non e' un
   * `FilePicker` e non carica niente nel mondo (trappola 1). Il campo si
   * crea al volo e non sta nel template — un `input[type=file]` passerebbe
   * dalla regola generica sugli input (trappola 20).
   */
  static async #onAgentImporta() {
    if (!this.puoScrivere) return;
    const file = await new Promise((risolvi) => {
      const campo = document.createElement("input");
      campo.type = "file";
      campo.accept = "application/json,.json";
      campo.addEventListener("change", () => risolvi(campo.files?.[0] ?? null), { once: true });
      campo.addEventListener("cancel", () => risolvi(null), { once: true });
      campo.click();
    });
    if (!file) return;

    let letto;
    try {
      letto = JSON.parse(await file.text());
    } catch {
      ui.notifications.error(game.i18n.localize("CPRX.BackupNonValido"));
      return;
    }

    const master = game.user.isGM;
    const piano = preparaBackup(letto, {
      master, limiteFilo: limiteFilo(),
      gladiatoreValido: (id) => !!game.actors.get(id)
    });
    if (piano.errore) {
      ui.notifications.error(game.i18n.localize(piano.errore));
      return;
    }

    // Il nome nel file l'ha scritto chiunque: si sfugge prima di metterlo
    // nella finestra di conferma, che e' HTML.
    const righe = [game.i18n.format("CPRX.BackupConferma", {
      nome: esc(piano.nome || "—"),
      data: piano.esportato ? esc(new Date(piano.esportato).toLocaleString(game.i18n.lang)) : "—",
      attore: esc(this.attore.name)
    })];
    if (!master) righe.push(game.i18n.localize("CPRX.BackupSoloPersonali"));
    if (piano.saltate.length) {
      righe.push(game.i18n.format("CPRX.BackupSaltate", { chiavi: esc(piano.saltate.join(", ")) }));
    }
    const ok = await Agent.#chiediConferma(game.i18n.localize("CPRX.BackupImporta"), righe.join("</p><p>"));
    if (!ok) return;

    await importaAgent(this.attore, piano);
    this.stato = { app: null, modifica: null };
    this._pagina = 0;
    this.render();
    ui.notifications.info(game.i18n.localize("CPRX.BackupImportato"));
  }

  /**
   * Salva quello che c'e' nella sezione aperta, e solo quello. Prima le
   * impostazioni erano una schermata sola e il tasto leggeva tutto; con le
   * sezioni un campo che non c'e' tornava «vuoto» o «spento» e cancellava
   * il valore — l'Agent interno si spegneva salvando l'accento.
   */
  static async #onSalvaPreferenze() {
    const campo = (nome) => this.element.querySelector(`[name="${nome}"]`);

    if (campo("accento")) await game.settings.set(MODULO, "accento", (campo("accento").value ?? "").trim());
    if (!this.puoScrivere) return this.render();

    if (campo("handle")) await this.attore.setFlag(MODULO, "handle", (campo("handle").value ?? "").trim());
    if (campo("nomeVero")) await this.attore.setFlag(MODULO, "nomeVero", (campo("nomeVero").value ?? "").trim());
    if (campo("saluto")) await this.attore.setFlag(MODULO, "saluto", campo("saluto").checked ? "nome" : "handle");
    ui.notifications.info(game.i18n.localize("CPRX.ImpSalvato"));
    this.render();
  }

  /** Entra in una sezione delle impostazioni, o torna all'elenco. */
  static #onImpSezione(event, target) {
    this.stato.impSezione = target.dataset.sezione || null;
    this._scorrimento = 0;
    this.render();
  }

  /**
   * Le impostazioni client del modulo, dalle Impostazioni dell'Agent. Sono
   * di chi ha il monitor davanti: le cambia chiunque, anche senza
   * possedere la scheda. L'elenco e' chiuso.
   */
  static async #onImpLeva(event, target) {
    const chiave = target.dataset.chiave;
    if (!["suoni", "apriSuChiamata", "avvisaModifiche", "scanlines"].includes(chiave)) return;
    await game.settings.set(MODULO, chiave, !game.settings.get(MODULO, chiave));
    this.render();
  }

  /** Copre o scopre il numero verso un contatto, dalla sezione Privacy. */
  static async #onImpNascondi(event, target) {
    if (!this.puoScrivere) return;
    const voci = leggiVoci(this.attore, "contatti")
      .map(c => (c.id === target.dataset.id ? { ...c, nascosto: !c.nascosto } : c));
    await scriviVoci(this.attore, "contatti", voci);
    this.render();
  }

  /**
   * Gli interruttori della pagina di sistema si premono e basta: niente
   * tasto di conferma, come su un telefono vero. Il proprietario e' l'unico
   * che puo' scrivere sulla propria scheda.
   */
  static async #onCommuta(event, target) {
    if (!this.puoScrivere) return;
    const flag = target.dataset.flag;
    if (!["agentInterno", "gps"].includes(flag)) return;

    await this.attore.setFlag(MODULO, flag, !this.attore.getFlag(MODULO, flag));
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
}
