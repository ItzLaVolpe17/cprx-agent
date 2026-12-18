/**
 * La finestra dell'Agent: la classe `Agent`, una vista per App.
 *
 * Uno dei pezzi di `agent.js`: vedi «Struttura» in CLAUDE.md.
 */

import {
  APP, APP_ACQUISTABILI, ApplicationV2, HandlebarsApplicationMixin, MODULO,
  PAGINE_HOME, caricaParziali, davanti, mescola, percorsoSfondo,
  proteggiAzioni, ridisegnoRaccolto, sfondoDi
} from "./comune.js";
import {
  applicaTemaA, assegnaNumero, normalizzaNumero, numeroDi
} from "./rete.js";
import {
  numeriCoperti, vedoInChiaro
} from "./copertura.js";
import {
  segnaPostaLetta
} from "./zpost.js";
import {
  chiamataCorrente
} from "./chiamate.js";
import {
  identita, salutoCon
} from "./personaggio.js";
import {
  setupFatto
} from "./setup.js";
import {
  agentDistrutto, puoAvereAgent
} from "./oggetto.js";
import {
  istante
} from "./tempo.js";
import {
  ELO_ABILITA, ELO_CREAZIONE, ELO_STAT, eloPf, eloValidaCreazione
} from "./elflines.js";
import {
  GARDEN_CARATTERI
} from "./garden.js";
import {
  leggiVoci
} from "./dati.js";
import * as vistaHome from "./finestra/home.js";
import * as vistaStriscia from "./finestra/striscia.js";
import * as vistaBlocco from "./finestra/blocco.js";
import * as vistaSetup from "./finestra/setup.js";
import * as vistaChiamata from "./finestra/chiamata.js";
import * as vistaMessaggi from "./finestra/messaggi.js";
import * as vistaTelefono from "./finestra/telefono.js";
import * as vistaBanca from "./finestra/banca.js";
import * as vistaCasa from "./finestra/casa.js";
import * as vistaCalendario from "./finestra/calendario.js";
import * as vistaElenchi from "./finestra/elenchi.js";
import * as vistaNegozio from "./finestra/negozio.js";
import * as vistaAppstore from "./finestra/appstore.js";
import * as vistaImpostazioni from "./finestra/impostazioni.js";
import * as vistaGladiator from "./finestra/gladiator.js";
import * as vistaFortify from "./finestra/fortify.js";
import * as vistaNcpd from "./finestra/ncpd.js";
import * as vistaMedscan from "./finestra/medscan.js";
import * as vistaZiggurat from "./finestra/ziggurat.js";
import * as vistaReputazione from "./finestra/reputazione.js";
import * as vistaCorp from "./finestra/corp.js";
import * as vistaAlex from "./finestra/alex.js";
import * as vistaZpost from "./finestra/zpost.js";
import * as vistaGarden from "./finestra/garden.js";
import * as vistaBangme from "./finestra/bangme.js";
import * as vistaHustool from "./finestra/hustool.js";
import * as vistaRoach from "./finestra/roach.js";
import * as vistaWatchbox from "./finestra/watchbox.js";
import * as vistaBrainwasher from "./finestra/brainwasher.js";
import * as vistaElflines from "./finestra/elflines.js";
import * as vistaBigiaaa from "./finestra/bigiaaa.js";
import * as vistaSentinel from "./finestra/sentinel.js";
import * as vistaPatchpro from "./finestra/patchpro.js";
import * as vistaBraindance from "./finestra/braindance.js";

/** Le viste, nell'ordine in cui stavano nella classe. */
const VISTE = [
  vistaHome, vistaStriscia, vistaBlocco, vistaSetup, vistaChiamata,
  vistaMessaggi, vistaTelefono, vistaBanca, vistaCasa, vistaCalendario,
  vistaElenchi, vistaNegozio, vistaAppstore, vistaImpostazioni, vistaGladiator,
  vistaFortify, vistaNcpd, vistaMedscan, vistaZiggurat, vistaReputazione,
  vistaCorp, vistaAlex, vistaZpost, vistaGarden, vistaBangme, vistaHustool,
  vistaRoach, vistaWatchbox, vistaBrainwasher, vistaElflines, vistaBigiaaa,
  vistaSentinel, vistaPatchpro, vistaBraindance
];

/* ------------------------------------------------------------------ */
/* La finestra                                                          */
/* ------------------------------------------------------------------ */

/** I campi che un ridisegno da fuori non deve toccare: non contengono testo. */
export const CAMPI_NON_CONSERVATI = new Set(["checkbox", "radio", "hidden", "file", "button", "submit", "range", "color"]);

/** Quanto resta giu' la striscia prima di ritirarsi da sola. */
export const STRISCIA_DURATA = 6000;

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

  // I metodi delle viste stanno in finestra/, uno per file. Si
  // montano qui, prima di DEFAULT_OPTIONS, che nomina le azioni.
  static {
    for (const vista of VISTE) {
      mescola(this, vista.azioni);
      mescola(this.prototype, vista.metodi);
    }
  }

  /**
   * **La finestra non ha cornice.** Il telefono e' disegnato dentro — scocca,
   * tacca, tasti laterali — e due cornici una dentro l'altra erano il motivo
   * per cui il corpo del telefono non era mai stato portato dal mockup.
   *
   * Il prezzo e' che trascinamento e chiusura non ce li da' piu' Foundry: il
   * manico e' la targhetta (`data-manico`, `_agganciaTrascinamento()`) e la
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
      apriApp: Agent._onApriApp,
      home: Agent._onHome,
      pagina: Agent._onPagina,
      nuovo: Agent._onNuovo,
      modifica: Agent._onModifica,
      elimina: Agent._onElimina,
      salva: Agent._onSalva,
      annulla: Agent._onAnnulla,
      // Le note: si aprono per leggerle, e le caselle si spuntano da li'
      notaApri: Agent._onNotaApri,
      notaChiudi: Agent._onNotaChiudi,
      notaSpunta: Agent._onNotaSpunta,
      scegliTema: Agent._onScegliTema,
      salvaPreferenze: Agent._onSalvaPreferenze,
      impSezione: Agent._onImpSezione,
      impLeva: Agent._onImpLeva,
      impNascondi: Agent._onImpNascondi,
      // Prima accensione
      setupAvanti: Agent._onSetupAvanti,
      setupHandle: Agent._onSetupHandle,
      setupIndietro: Agent._onSetupIndietro,
      ripristina: Agent._onRipristina,
      agentEsporta: Agent._onAgentEsporta,
      agentImporta: Agent._onAgentImporta,
      // Corp Link
      corpScheda: Agent._onCorpScheda,
      commuta: Agent._onCommuta,
      sblocca: Agent._onSblocca,
      blocca: Agent._onBlocca,
      bancaInvia: Agent._onBancaInvia,
      casaScegli: Agent._onCasaScegli,
      casaPaga: Agent._onCasaPaga,
      qgProponi: Agent._onQgProponi,
      qgRitira: Agent._onQgRitira,
      qgNelQg: Agent._onQgNelQg,
      // Calendario e downtime
      calMese: Agent._onCalMese,
      calGiorno: Agent._onCalGiorno,
      dtApri: Agent._onDtApri,
      dtSalva: Agent._onDtSalva,
      dtAnnulla: Agent._onDtAnnulla,
      dtRitira: Agent._onDtRitira,
      // Vetrina
      scegliCategoria: Agent._onScegliCategoria,
      scegliSotto: Agent._onScegliSotto,
      cerca: Agent._onCerca,
      abbordabili: Agent._onAbbordabili,
      compra: Agent._onCompra,
      // App Store
      compraApp: Agent._onCompraApp,
      installaApp: Agent._onInstallaApp,
      disinstallaApp: Agent._onDisinstallaApp,
      // Rete
      apriConversazione: Agent._onApriConversazione,
      inviaSms: Agent._onInviaSms,
      cifra: Agent._onCifra,
      cancellaCifra: Agent._onCancellaCifra,
      chiama: Agent._onChiama,
      gruppoChiama: Agent._onGruppoChiama,
      rispondiChiamata: Agent._onRispondiChiamata,
      chiudiChiamata: Agent._onChiudiChiamata,
      chiamataAggiungi: Agent._onChiamataAggiungi,
      chiamataInvita: Agent._onChiamataInvita,
      chiamataSfondo: Agent._onChiamataSfondo,
      chiamataApri: Agent._onChiamataApri,
      salvaContatto: Agent._onSalvaContatto,
      cancellaChat: Agent._onCancellaChat,
      rigeneraNumero: Agent._onRigeneraNumero,
      // Phone
      telefonoScheda: Agent._onTelefonoScheda,
      filtroMsg: Agent._onFiltroMsg,
      compositore: Agent._onCompositore,
      filtroGig: Agent._onFiltroGig,
      filtroBanca: Agent._onFiltroBanca,
      fasciaStore: Agent._onFasciaStore,
      bancaPannello: Agent._onBancaPannello,
      bancaPagaRichiesta: Agent._onBancaPagaRichiesta,
      bancaIgnoraRichiesta: Agent._onBancaIgnoraRichiesta,
      bancaRichiedi: Agent._onBancaRichiedi,
      sfondo: Agent._onSfondo,
      apriContatto: Agent._onApriContatto,
      chiudiContatto: Agent._onChiudiContatto,
      contattoPreferito: Agent._onPreferito,
      // Gruppi
      gruppoNuovo: Agent._onGruppoNuovo,
      gruppoCrea: Agent._onGruppoCrea,
      gruppoAnnulla: Agent._onGruppoAnnulla,
      gruppoEsci: Agent._onGruppoEsci,
      // Agent distrutto
      riparaAgent: Agent._onRiparaAgent,
      // Digital Gladiator
      sfida: Agent._onSfida,
      accettaSfida: Agent._onAccettaSfida,
      rifiutaSfida: Agent._onRifiutaSfida,
      gladiatoreScegli: Agent._onGladiatoreScegli,
      gladiatoreApri: Agent._onGladiatoreApri,
      // 4Tify
      fortifyScandisci: Agent._onFortifyScandisci,
      fortifyUsa: Agent._onFortifyUsa,
      fortifyCopertura: Agent._onFortifyCopertura,
      alexScorciatoia: Agent._onAlexScorciatoia,
      alexAzzera: Agent._onAlexAzzera,
      fortifyScarta: Agent._onFortifyScarta,
      // NCPD
      schedaApri: Agent._onSchedaApri,
      schedaAnnulla: Agent._onSchedaAnnulla,
      // MedScan
      medscanRichiedi: Agent._onMedscanRichiedi,
      // Ziggurat
      zigguratSalva: Agent._onZigguratSalva,
      zigguratConsulta: Agent._onZigguratConsulta,
      zigguratCategoria: Agent._onZigguratCategoria,
      zigguratCerca: Agent._onZigguratCerca,
      // Le App del DLC «Tutto sugli Agent»
      alexCerca: Agent._onAlexCerca,
      alexTira: Agent._onAlexTira,
      zpostLinguetta: Agent._onZpostLinguetta,
      zpostApri: Agent._onZpostApri,
      zpostChiudi: Agent._onZpostChiudi,
      zpostRispondi: Agent._onZpostRispondi,
      zpostInvia: Agent._onZpostInvia,
      zpostNuova: Agent._onZpostNuova,
      zpostInoltra: Agent._onZpostInoltra,
      zpostCancella: Agent._onZpostCancella,
      gardenPubblica: Agent._onGardenPubblica,
      gardenCuore: Agent._onGardenCuore,
      gardenFeed: Agent._onGardenFeed,
      gardenApri: Agent._onGardenApri,
      gardenScrivi: Agent._onGardenScrivi,
      gardenCommenta: Agent._onGardenCommenta,
      gardenCancella: Agent._onGardenCancella,
      gardenCancellaCommento: Agent._onGardenCancellaCommento,
      trasfA: Agent._onTrasfA,
      medscanLivello: Agent._onMedscanLivello,
      gladiatoreCambia: Agent._onGladiatoreCambia,
      medscanPer: Agent._onMedscanPer,
      trasfNumero: Agent._onTrasfNumero,
      trasfImporto: Agent._onTrasfImporto,
      bangInvia: Agent._onBangInvia,
      husLavoretto: Agent._onHustoolLavoretto,
      roachApri: Agent._onRoachApri,
      roachPunta: Agent._onRoachPunta,
      watchAvvia: Agent._onWatchboxAvvia,
      watchSpegni: Agent._onWatchboxSpegni,
      bwSessione: Agent._onBrainwasherSessione,
      bwChiudi: Agent._onBrainwasherChiudi,
      eloScheda: Agent._onEloScheda,
      eloNuovo: Agent._onEloNuovo,
      eloModifica: Agent._onEloModifica,
      eloAnnulla: Agent._onEloAnnulla,
      eloCrea: Agent._onEloCrea,
      eloSalva: Agent._onEloSalva,
      eloElimina: Agent._onEloElimina,
      eloSaliApri: Agent._onEloSaliApri,
      eloSali: Agent._onEloSali,
      eloScendi: Agent._onEloScendi,
      eloPf: Agent._onEloPf,
      eloMorte: Agent._onEloMorte,
      eloGuarisci: Agent._onEloGuarisci,
      eloOro: Agent._onEloOro,
      eloCompraGp: Agent._onEloCompraGp,
      eloCompra: Agent._onEloCompra,
      eloTogli: Agent._onEloTogli,
      eloAbbonamento: Agent._onEloAbbonamento,
      eloPietre: Agent._onEloPietre,
      eloBreccia: Agent._onEloBreccia,
      eloSintonizza: Agent._onEloSintonizza,
      eloMagiaModo: Agent._onEloMagiaModo,
      eloPotenzia: Agent._onEloPotenzia,
      eloEvolvi: Agent._onEloEvolvi,
      eloCorrotta: Agent._onEloCorrotta,
      iaaaCommuta: Agent._onIaaaCommuta,
      sentQualita: Agent._onSentQualita,
      sentScansiona: Agent._onSentScansiona,
      sentRiavvia: Agent._onSentRiavvia,
      patchScheda: Agent._onPatchScheda,
      patchBozza: Agent._onPatchBozza,
      patchElimina: Agent._onPatchElimina,
      patchPubblica: Agent._onPatchPubblica,
      patchModifica: Agent._onPatchModifica,
      patchApriGarden: Agent._onPatchApriGarden,
      bdScegli: Agent._onBdScegli,
      bdSalta: Agent._onBdSalta,
      bdFiltro: Agent._onBdFiltro,
      bdRiproduci: Agent._onBdRiproduci,
      bannerApri: Agent._onBannerApri,
      bannerChiudi: Agent._onBannerChiudi
    }
  };

  // Un doppio clic non fa partire due volte la stessa azione: vedi
  // `proteggiAzioni()`.
  static {
    proteggiAzioni(this.DEFAULT_OPTIONS.actions, { libere: ["agentImporta"] });
  }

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
      ...this._contestoDock()
    };

    // Un Agent bruciato non fa altro: la schermata di guasto copre tutto.
    if (agentDistrutto(this.attore)) return { ...base, ...this._contestoDistrutto() };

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

    if (chiamata && !inSfondo) return { ...base, ...this._contestoChiamata(chiamata) };
    if (inSfondo) Object.assign(base, this._contestoBarraChiamata(chiamata));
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
      return { ...base, ...this._contestoSetup() };
    }

    // Il vetro di blocco copre tutto il resto finche' non arriva l'impronta.
    if (!this._sbloccato) return { ...base, ...this._contestoBlocco() };

    // La striscia di notifica. Sta qui e non in `base` di proposito: le
    // quattro viste che coprono tutto lo schermo — guasto, chiamata, setup,
    // vetro di blocco — sono gia' uscite, e cosi' non serve spegnerla in
    // ognuna passando `banner: null`, che e' il trucco che il dock deve
    // usare perche' lui in `base` ci sta davvero.
    Object.assign(base, this._contestoBanner());

    switch (this.stato.app) {
      case null:
      case undefined:
        return { ...base, ...this._contestoHome() };
      case "impostazioni":
        return { ...base, ...this._contestoImpostazioni() };
      case "negozio":
        return { ...base, ...(await this._contestoNegozio()) };
      case "appstore":
        return { ...base, ...this._contestoAppStore() };
      case "messaggi":
        if (this.stato.nuovoGruppo) return { ...base, ...this._contestoNuovoGruppo() };
        return this.stato.conversazione
          ? { ...base, ...this._contestoConversazione(this.stato.conversazione) }
          : { ...base, ...this._contestoMessaggi() };
      case "telefono":
        return { ...base, ...this._contestoTelefono() };
      case "banca":
        return { ...base, ...this._contestoBanca() };
      case "casa":
        return { ...base, ...this._contestoCasa() };
      case "qg":
        return { ...base, ...this._contestoQg() };
      case "calendario":
        return { ...base, ...this._contestoCalendario() };
    }

    // App acquistata e installata.
    if (APP_ACQUISTABILI[this.stato.app]) {
      const vista = APP_ACQUISTABILI[this.stato.app].vista;
      const costruttori = {
        gladiator: () => this._contestoGladiator(),
        fortify: () => this._contestoFortify(),
        ncpd: () => this._contestoNcpd(),
        medscan: () => this._contestoMedscan(),
        ziggurat: () => this._contestoZiggurat(),
        reputazione: () => this._contestoReputazione(),
        alex: () => this._contestoAlex(),
        zpost: () => this._contestoZpost(),
        garden: () => this._contestoGarden(),
        bangme: () => this._contestoBangme(),
        hustool: () => this._contestoHustool(),
        roachrace: () => this._contestoRoach(),
        watchbox: () => this._contestoWatchbox(),
        brainwasher: () => this._contestoBrainwasher(),
        elflines: () => this._contestoElflines(),
        bigiaaa: () => this._contestoBigIaaa(),
        sentinel: () => this._contestoSentinel(),
        patchpro: () => this._contestoPatchpro(),
        braindance: () => this._contestoBraindance(),
        corp: () => this._contestoCorp()
      };
      if (costruttori[vista]) {
        return { ...base, ...this._intestazioneApp(this.stato.app), ...costruttori[vista]() };
      }
      return { ...base, ...this._contestoAppInstallata(this.stato.app) };
    }

    const def = APP[this.stato.app];
    if (!def) return { ...base, ...this._contestoHome() };

    const voci = leggiVoci(this.attore, this.stato.app);
    if (this.stato.modifica) return { ...base, ...this._contestoModulo(def, voci) };
    // Una nota aperta si legge formattata; se nel frattempo e' sparita
    // (cancellata da un'altra finestra) si torna all'elenco.
    if (def.formatta && this.stato.notaAperta) {
      const nota = voci.find(v => v.id === this.stato.notaAperta);
      if (nota) return { ...base, ...this._contestoNota(def, nota) };
      this.stato.notaAperta = null;
    }
    // I lavori hanno una schermata loro: committente, avanzamento e paga
    // sono tre cose che l'elenco generico appiattirebbe in una riga sola.
    if (this.stato.app === "lavori") return { ...base, ...this._contestoLavori(def, voci) };
    return { ...base, ...this._contestoElenco(def, voci) };
  }

  /* ---------------------------------------------------------------- */
  /* App acquistabili con una funzione                                 */
  /* ---------------------------------------------------------------- */

  _intestazioneApp(chiave) {
    const def = APP_ACQUISTABILI[chiave];
    return {
      etichettaApp: def.nome,
      iconaApp: def.icona,
      produttore: def.produttore,
      descrizione: game.i18n.localize(def.descrizione),
      chiaveApp: chiave
    };
  }

  /**
   * Un numero e' coperto se lo e' il suo filo, o se la voce che lo porta
   * arriva anonima. Un solo posto da chiamare, cosi' nessuna vista si
   * dimentica un pezzo.
   */
  _coperto(numero, anonimo = false) {
    if (vedoInChiaro()) return false;
    if (anonimo) return true;
    const cercato = normalizzaNumero(numero);
    return !!cercato && numeriCoperti(this.attore).has(cercato);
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
  _rimettiCampi() {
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
    this._applicaTema();

    // La schermata e' la navigazione piu' la pagina della home: se resta la
    // stessa, i campi fotografati prima del ridisegno tornano al loro posto.
    this._chiaveVista = JSON.stringify([this.stato, this._pagina ?? 0]);
    this._rimettiCampi();
    this._gestisciStriscia(context.banner);

    if (!this._avviato) {
      this._avviato = true;
      this.element.classList.add("in-avvio");
      window.setTimeout(() => this.element?.classList.remove("in-avvio"), 800);
    }

    this._avviaOrologio();
    this._avviaRoach();
    this._avviaAttesaCatalogo(context.caricamento);
    this._agganciaTrascinamento();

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
    campoImporto?.addEventListener("input", () => this._scriviImporto(campoImporto.value));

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

    // La home scorre col trascinamento e coi trattini. Le frecce no: in
    // Foundry muovono il token selezionato — che e' proprio quello di cui
    // hai aperto il telefono — e le prende prima dell'Agent, come il Tab.
    if (context.vistaHome) this._agganciaScorrimentoPagine();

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
        // Dalla stessa azione del tasto, cosi' vale la stessa guardia.
        this.options.actions.inviaSms.call(this, evento, testo);
      });
      if (schermo) {
        schermo.scrollTop = schermo.scrollHeight;
        this._scorrimento = schermo.scrollTop;
      }
    }

    // Il cronometro serve anche alla striscia del secondo piano: li' la
    // chiamata e' aperta per definizione, quindi `inCorso` e' vero.
    this._avviaCronometro(
      context.vistaChiamata ? context.chiamata
        : (context.chiamataBarra ? { inCorso: true, rispostaQuando: chiamataCorrente(this.attore)?.rispostaQuando, scadeFra: 0 } : null));
  }

  _onClose(options) {
    this._fermaOrologio();
    this._fermaCronometro();
    this._fermaRoach();
    this._fermaAttesaCatalogo();
    this._staccaTrascinamento();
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
  _agganciaTrascinamento() {
    this._staccaTrascinamento();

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

    this._sganciaManico = () => {
      manico.removeEventListener("pointerdown", parti);
      this.element?.removeEventListener("pointerdown", inPrimoPiano);
    };
  }

  _staccaTrascinamento() {
    this._sganciaManico?.();
    this._sganciaManico = null;
  }

  /**
   * La home scorre di lato col trascinamento.
   *
   * Durante il trascinamento la trasformazione si scrive direttamente sul
   * nodo, senza ridisegnare: un render per movimento del dito rileggerebbe
   * tutto il filo, e comunque perderebbe il gesto a meta'. Il ridisegno
   * arriva una volta sola, quando si lascia.
   */
  _agganciaScorrimentoPagine() {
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
      this._vaiPagina(scelta);
    };

    pista.addEventListener("pointerup", lascia);
    pista.addEventListener("pointercancel", lascia);
  }

  _applicaTema() {
    applicaTemaA(this.element);
  }

  /**
   * Gli orologi sono due — quello della barra di stato e quello grande del
   * quadro — e vanno scritti tutti e due: con `querySelector` il secondo
   * restava fermo su `--:--` per sempre.
   */
  _avviaOrologio() {
    this._fermaOrologio();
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

  _fermaOrologio() {
    if (this._orologio) window.clearInterval(this._orologio);
    this._orologio = null;
  }

  /* ---------------------------------------------------------------- */
  /* Navigazione                                                       */
  /* ---------------------------------------------------------------- */

  _vai(app, extra = {}) {
    this.stato = { app, modifica: null, ...extra };
    this._scorrimento = 0;
    this._compositore = false;
    this.render();
  }

  // `data-scheda` porta dritto a una linguetta di Phone: serve alle notifiche
  // delle chiamate perse e alle tessere del dock.
  static _onApriApp(event, target) {
    const extra = target.dataset.scheda ? { telefonoScheda: target.dataset.scheda } : {};
    // Una notifica di posta apre la mail, non la casella.
    if (target.dataset.email) extra.email = target.dataset.email;
    this._vai(target.dataset.app, extra);
    if (extra.telefonoScheda === "recenti") this._segnaChiamateViste();
    if (extra.email) segnaPostaLetta(this.attore, extra.email);
  }

  static _onHome() { this._vai(null); }

  static _onCerca() {
    const campo = this.element.querySelector('[name="ricerca"]');
    this.stato.ricerca = campo?.value ?? "";
    this._scorrimento = 0;
    this.render();
  }

  /**
   * Gli interruttori della pagina di sistema si premono e basta: niente
   * tasto di conferma, come su un telefono vero. Il proprietario e' l'unico
   * che puo' scrivere sulla propria scheda.
   */
  static async _onCommuta(event, target) {
    if (!this.puoScrivere) return;
    const flag = target.dataset.flag;
    if (!["agentInterno", "gps"].includes(flag)) return;

    await this.attore.setFlag(MODULO, flag, !this.attore.getFlag(MODULO, flag));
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
