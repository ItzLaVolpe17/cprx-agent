/**
 * La finestra dell'Agent: la classe `Agent`, una vista per App.
 *
 * Uno dei pezzi di `agent.js`: vedi «Struttura» in CLAUDE.md.
 */

import {
  APP, APP_PURCHASABLE, ApplicationV2, HandlebarsApplicationMixin, MODULE,
  PAGES_HOME, loadPartials, front, mix, pathWallpaper,
  protectActions, redrawBatched, wallpaperOf
} from "./common.js";
import {
  applyThemeTo, assignNumber, normalizeNumber, numberOf
} from "./network.js";
import {
  numbersHidden, seeInLight
} from "./hiding.js";
import {
  markMailRead
} from "./zpost.js";
import {
  callCurrent
} from "./calls.js";
import {
  identity, greetingWith
} from "./character.js";
import {
  setupDone
} from "./setup.js";
import {
  agentDestroyed, canHaveAgent
} from "./item.js";
import {
  instant
} from "./time.js";
import {
  ELO_SKILL, ELO_CREATION, ELO_STAT, eloHp, eloValidCreation
} from "./elflines.js";
import {
  GARDEN_CHARS
} from "./garden.js";
import {
  readEntries
} from "./data.js";
import * as viewHome from "./phone/home.js";
import * as viewBanner from "./phone/banner.js";
import * as viewLock from "./phone/lock.js";
import * as viewSetup from "./phone/setup.js";
import * as viewCall from "./phone/call.js";
import * as viewMessages from "./phone/messages.js";
import * as viewPhone from "./phone/phone.js";
import * as viewBank from "./phone/bank.js";
import * as viewHousing from "./phone/housing.js";
import * as viewCalendar from "./phone/calendar.js";
import * as viewLists from "./phone/lists.js";
import * as viewShop from "./phone/shop.js";
import * as viewAppstore from "./phone/appstore.js";
import * as viewSettings from "./phone/settings.js";
import * as viewGladiator from "./phone/gladiator.js";
import * as viewFortify from "./phone/fortify.js";
import * as viewNcpd from "./phone/ncpd.js";
import * as viewMedscan from "./phone/medscan.js";
import * as viewZiggurat from "./phone/ziggurat.js";
import * as viewReputation from "./phone/reputation.js";
import * as viewCorp from "./phone/corp.js";
import * as viewAlex from "./phone/alex.js";
import * as viewZpost from "./phone/zpost.js";
import * as viewGarden from "./phone/garden.js";
import * as viewBangme from "./phone/bangme.js";
import * as viewHustool from "./phone/hustool.js";
import * as viewRoach from "./phone/roach.js";
import * as viewWatchbox from "./phone/watchbox.js";
import * as viewBrainwasher from "./phone/brainwasher.js";
import * as viewElflines from "./phone/elflines.js";
import * as viewBigiaaa from "./phone/bigiaaa.js";
import * as viewSentinel from "./phone/sentinel.js";
import * as viewPatchpro from "./phone/patchpro.js";
import * as viewBraindance from "./phone/braindance.js";

/** Le viste, nell'ordine in cui stavano nella classe. */
const VIEWS = [
  viewHome, viewBanner, viewLock, viewSetup, viewCall,
  viewMessages, viewPhone, viewBank, viewHousing, viewCalendar,
  viewLists, viewShop, viewAppstore, viewSettings, viewGladiator,
  viewFortify, viewNcpd, viewMedscan, viewZiggurat, viewReputation,
  viewCorp, viewAlex, viewZpost, viewGarden, viewBangme, viewHustool,
  viewRoach, viewWatchbox, viewBrainwasher, viewElflines, viewBigiaaa,
  viewSentinel, viewPatchpro, viewBraindance
];

/* ------------------------------------------------------------------ */
/* La finestra                                                          */
/* ------------------------------------------------------------------ */

/** I campi che un ridisegno da fuori non deve toccare: non contengono testo. */
export const FIELDS_NOT_KEPT = new Set(["checkbox", "radio", "hidden", "file", "button", "submit", "range", "color"]);

/** Quanto resta giu' la striscia prima di ritirarsi da sola. */
export const BANNER_DURATION = 6000;

export class Agent extends HandlebarsApplicationMixin(ApplicationV2) {

  constructor(actor, options = {}) {
    super(options);
    this.actor = actor;
    this.status = { app: null, edit: null };
    this._scroll = 0;
    // La pagina della home sta sull'istanza, non in `stato`: entrare in
    // un'App e tornare indietro deve riportarti dov'eri.
    this._page = 0;
    // A che punto sei della prima accensione. Anche questo e' dove sei
    // adesso, non un dato del personaggio: quello che scegli si salva subito.
    this._setupStep = 0;
  }

  // I metodi delle viste stanno in finestra/, uno per file. Si
  // montano qui, prima di DEFAULT_OPTIONS, che nomina le azioni.
  static {
    for (const view of VIEWS) {
      mix(this, view.actions);
      mix(this.prototype, view.methods);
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
    classes: ["cprx", "cprx-agent", "cprx-agent-phone"],
    tag: "div",
    window: {
      frame: false,
      positioned: true,
      title: "CPRX.TitleAgent",
      icon: "fa-solid fa-mobile-screen-button"
    },
    position: { width: 400, height: 720 },
    actions: {
      openApp: Agent._onOpenApp,
      home: Agent._onHome,
      page: Agent._onPage,
      new: Agent._onNew,
      edit: Agent._onEdit,
      remove: Agent._onRemove,
      save: Agent._onSave,
      cancel: Agent._onCancel,
      // Le note: si aprono per leggerle, e le caselle si spuntano da li'
      notesOpen: Agent._onNoteOpen,
      notesClose: Agent._onNoteClose,
      notesCheck: Agent._onNoteCheck,
      chooseTheme: Agent._onChooseTheme,
      savePreferences: Agent._onSavePreferences,
      settingsSection: Agent._onSettingsSection,
      settingsToggle: Agent._onSettingsToggle,
      settingsHide: Agent._onSettingsHide,
      // Prima accensione
      setupNext: Agent._onSetupNext,
      setupHandle: Agent._onSetupHandle,
      setupBack: Agent._onSetupBack,
      reset: Agent._onReset,
      agentExport: Agent._onAgentExport,
      agentImport: Agent._onAgentImport,
      // Corp Link
      corpSheet: Agent._onCorpSheet,
      toggle: Agent._onToggle,
      unlock: Agent._onUnlock,
      lock: Agent._onLock,
      bankSend: Agent._onBankSend,
      homeChoose: Agent._onHomeChoose,
      homePay: Agent._onHomePay,
      hqPropose: Agent._onHqPropose,
      hqWithdraw: Agent._onHqWithdraw,
      hqLiveIn: Agent._onHqLiveIn,
      // Calendario e downtime
      calMonth: Agent._onCalMonth,
      calDay: Agent._onCalDay,
      dtOpen: Agent._onDtOpen,
      dtSave: Agent._onDtSave,
      dtCancel: Agent._onDtCancel,
      dtWithdraw: Agent._onDtWithdraw,
      // Vetrina
      chooseCategory: Agent._onChooseCategory,
      chooseSubcategory: Agent._onChooseSubcategory,
      search: Agent._onSearch,
      affordable: Agent._onAffordable,
      buy: Agent._onBuy,
      // App Store
      buyApp: Agent._onBuyApp,
      installApp: Agent._onInstallApp,
      uninstallApp: Agent._onUninstallApp,
      // Rete
      openConversation: Agent._onOpenConversation,
      sendSms: Agent._onSendSms,
      digit: Agent._onDigit,
      deleteDigit: Agent._onDeleteDigit,
      call: Agent._onCall,
      groupCall: Agent._onGroupCall,
      answerCall: Agent._onAnswerCall,
      closeCall: Agent._onCloseCall,
      callAdd: Agent._onCallAdd,
      callInvite: Agent._onCallInvite,
      callToBackground: Agent._onCallToBackground,
      callOpen: Agent._onCallOpen,
      saveContact: Agent._onSaveContact,
      deleteChat: Agent._onDeleteChat,
      regenerateNumber: Agent._onRegenerateNumber,
      // Phone
      phoneSheet: Agent._onPhoneSheet,
      filterMsg: Agent._onFilterMsg,
      composer: Agent._onComposer,
      filterGig: Agent._onFilterGig,
      filterBank: Agent._onFilterBank,
      bandStore: Agent._onBandStore,
      bankPanel: Agent._onBankPanel,
      bankPayRequest: Agent._onBankPayRequest,
      bankIgnoreRequest: Agent._onBankIgnoreRequest,
      bankRequest: Agent._onBankRequest,
      wallpaper: Agent._onWallpaper,
      openContact: Agent._onOpenContact,
      closeContact: Agent._onCloseContact,
      contactFavorite: Agent._onFavorite,
      // Gruppi
      groupNew: Agent._onGroupNew,
      groupCreate: Agent._onGroupCreate,
      groupCancel: Agent._onGroupCancel,
      groupLeave: Agent._onGroupLeave,
      // Agent distrutto
      repairAgent: Agent._onRepairAgent,
      // Digital Gladiator
      challenge: Agent._onChallenge,
      acceptChallenge: Agent._onAcceptChallenge,
      declineChallenge: Agent._onDeclineChallenge,
      gladiatorChoose: Agent._onGladiatorChoose,
      gladiatorOpen: Agent._onGladiatorOpen,
      // 4Tify
      fortifyScan: Agent._onFortifyScan,
      fortifyUse: Agent._onFortifyUse,
      fortifyCover: Agent._onFortifyCover,
      alexShortcut: Agent._onAlexShortcut,
      alexClear: Agent._onAlexClear,
      fortifyDiscard: Agent._onFortifyDiscard,
      // NCPD
      sheetOpen: Agent._onSheetOpen,
      sheetCancel: Agent._onSheetCancel,
      // MedScan
      medscanRequest: Agent._onMedscanRequest,
      // Ziggurat
      zigguratSave: Agent._onZigguratSave,
      zigguratConsult: Agent._onZigguratConsult,
      zigguratCategory: Agent._onZigguratCategory,
      zigguratSearch: Agent._onZigguratSearch,
      // Le App del DLC «Tutto sugli Agent»
      alexSearch: Agent._onAlexSearch,
      alexRoll: Agent._onAlexRoll,
      zpostTab: Agent._onZpostTab,
      zpostOpen: Agent._onZpostOpen,
      zpostClose: Agent._onZpostClose,
      zpostAnswer: Agent._onZpostAnswer,
      zpostSend: Agent._onZpostSend,
      zpostNew: Agent._onZpostNew,
      zpostForward: Agent._onZpostForward,
      zpostDelete: Agent._onZpostDelete,
      gardenPublish: Agent._onGardenPublish,
      gardenHeart: Agent._onGardenHeart,
      gardenFeed: Agent._onGardenFeed,
      gardenOpen: Agent._onGardenOpen,
      gardenWrite: Agent._onGardenWrite,
      gardenComment: Agent._onGardenComment,
      gardenDelete: Agent._onGardenDelete,
      gardenDeleteComment: Agent._onGardenDeleteComment,
      transferTo: Agent._onTransferTo,
      medscanLevel: Agent._onMedscanLevel,
      gladiatorChange: Agent._onGladiatorChange,
      medscanFor: Agent._onMedscanFor,
      transferNumber: Agent._onTransferNumber,
      transferAmount: Agent._onTransferAmount,
      bangSend: Agent._onBangSend,
      husJob: Agent._onHustoolJob,
      roachOpen: Agent._onRoachOpen,
      roachBet: Agent._onRoachBet,
      watchStart: Agent._onWatchboxStart,
      watchTurnOff: Agent._onWatchboxTurnOff,
      bwSession: Agent._onBrainwasherSession,
      bwClose: Agent._onBrainwasherClose,
      eloSheet: Agent._onEloSheet,
      eloNew: Agent._onEloNew,
      eloEdit: Agent._onEloEdit,
      eloCancel: Agent._onEloCancel,
      eloCreate: Agent._onEloCreate,
      eloSave: Agent._onEloSave,
      eloRemove: Agent._onEloRemove,
      eloRankUpOpen: Agent._onEloRankUpOpen,
      eloRankUp: Agent._onEloRankUp,
      eloRankDown: Agent._onEloRankDown,
      eloHp: Agent._onEloHp,
      eloDeath: Agent._onEloDeath,
      eloHeal: Agent._onEloHeal,
      eloGold: Agent._onEloGold,
      eloBuyGp: Agent._onEloBuyGp,
      eloBuy: Agent._onEloBuy,
      eloTakeOff: Agent._onEloTakeOff,
      eloSubscription: Agent._onEloSubscription,
      eloStones: Agent._onEloStones,
      eloBreach: Agent._onEloBreach,
      eloAttune: Agent._onEloAttune,
      eloMagicMode: Agent._onEloMagicMode,
      eloUpgrade: Agent._onEloUpgrade,
      eloEvolve: Agent._onEloEvolve,
      eloCorrupted: Agent._onEloCorrupted,
      iaaaToggle: Agent._onIaaaToggle,
      sentQuality: Agent._onSentQuality,
      sentScan: Agent._onSentScan,
      sentReboot: Agent._onSentReboot,
      patchSheet: Agent._onPatchSheet,
      patchDraft: Agent._onPatchDraft,
      patchRemove: Agent._onPatchRemove,
      patchPublish: Agent._onPatchPublish,
      patchEdit: Agent._onPatchEdit,
      patchOpenGarden: Agent._onPatchOpenGarden,
      bdChoose: Agent._onBdChoose,
      bdSkip: Agent._onBdSkip,
      bdFilter: Agent._onBdFilter,
      bdPlay: Agent._onBdPlay,
      bannerOpen: Agent._onBannerOpen,
      bannerClose: Agent._onBannerClose
    }
  };

  // Un doppio clic non fa partire due volte la stessa azione: vedi
  // `proteggiAzioni()`.
  static {
    protectActions(this.DEFAULT_OPTIONS.actions, { free: ["agentImport"] });
  }

  static PARTS = { screen: { template: `modules/${MODULE}/templates/phone.hbs` } };

  static instances = new Map();

  static open(actor) {
    if (!actor) {
      ui.notifications.warn(game.i18n.localize("CPRX.NoActor"));
      return null;
    }

    // Ultima guardia: i tasti spariscono da soli, ma da macro o dal menu
    // contestuale si arriva comunque qui.
    if (!canHaveAgent(actor)) {
      ui.notifications.warn(game.i18n.format("CPRX.WithoutAgent", { name: actor.name }));
      return null;
    }
    let win = Agent.instances.get(actor.id);
    if (!win) {
      win = new Agent(actor, { id: `cprx-agent-${actor.id}` });
      Agent.instances.set(actor.id, win);
    }
    // Davanti a tutto, anche se era gia' aperto: aperto dalla scheda del
    // personaggio finiva sotto la scheda stessa, e sembrava non aperto.
    front(win.render(true), win);

    // Un Agent senza numero non e' raggiungibile: glielo si da' qui, alla
    // prima apertura, invece di scrivere su tutte le schede del mondo.
    if (actor.isOwner && !numberOf(actor)) {
      assignNumber(actor).then(() => win.render());
    }
    return win;
  }

  get title() {
    return `${game.i18n.localize("CPRX.TitleAgent")} — ${this.actor?.name ?? ""}`;
  }

  get canWrite() {
    return this.actor?.isOwner === true;
  }

  /** Come l'Agent chiama il proprietario nel messaggio di bentornato. */
  get appellativo() {
    const chi = identity(this.actor);
    return greetingWith(this.actor) === "name" ? chi.name : chi.handle;
  }

  /* ---------------------------------------------------------------- */
  /* Contesto                                                          */
  /* ---------------------------------------------------------------- */

  async _prepareContext(options) {
    const base = {
      nameActor: this.actor?.name ?? "",
      image: this.actor?.img ?? "",
      canWrite: this.canWrite,
      numberMy: numberOf(this.actor),
      eGm: game.user.isGm,
      scanlines: game.settings.get(MODULE, "scanlines") !== false,
      // Serve alla spia nella barra di stato, che sta fuori da ogni vista:
      // va in `base`, altrimenti l'interruttore risulta sempre spento.
      gps: !!this.actor?.getFlag(MODULE, "gps"),
      // Marca la scocca con l'App aperta: e' l'aggancio da cui ognuna
      // prende la propria tinta.
      appCurrent: this.status.app ?? "home",
      welcomeBack: game.i18n.format("CPRX.WelcomeBack", { name: this.appellativo }),
      // Sulla targhetta, dove la cornice di Foundry avrebbe messo il titolo.
      nameActor: this.actor?.name ?? "",
      // Lo sfondo si vede sulla home **e** sul vetro di blocco, che sono due
      // viste diverse: come la barra di stato, sta nel contesto comune.
      wallpaper: pathWallpaper(wallpaperOf(this.actor)),
      ...this._contextDock()
    };

    // Un Agent bruciato non fa altro: la schermata di guasto copre tutto.
    if (agentDestroyed(this.actor)) return { ...base, ...this._contextDestroyed() };

    // Un telefono che squilla ha la precedenza su qualunque cosa tu stia
    // facendo, vetro di blocco compreso: si risponde senza sbloccare.
    //
    // A meno che la chiamata non sia stata mandata in secondo piano: allora
    // resta aperta, ma il telefono torna usabile e di lei resta la striscia
    // in cima. Il permesso vale **solo** per una chiamata gia' risposta —
    // uno squillo in arrivo prende sempre lo schermo.
    const call = callCurrent(this.actor);
    const inWallpaper = !!call
      && this._callWallpaper === call.idCall
      && call.connected;

    if (call && !inWallpaper) return { ...base, ...this._contextCall(call) };
    if (inWallpaper) Object.assign(base, this._contextBarCall(call));
    // La chiamata e' finita: la striscia non deve sopravviverle.
    if (!call && this._callWallpaper) this._callWallpaper = null;

    // Un Agent mai configurato non ha niente da mostrare: prima si accende.
    // Sta **dopo** la chiamata e prima del vetro di blocco — un telefono che
    // squilla si risponde comunque, ma un telefono nuovo non ha un vetro di
    // blocco da alzare finche' non sa di chi e'.
    //
    // Il vincolo e' `puoScrivere`: chi non possiede la scheda non puo'
    // rispondere alle domande, e gli si mostra il telefono com'e'.
    if (!setupDone(this.actor) && this.canWrite) {
      return { ...base, ...this._contextSetup() };
    }

    // Il vetro di blocco copre tutto il resto finche' non arriva l'impronta.
    if (!this._unlocked) return { ...base, ...this._contextLock() };

    // La striscia di notifica. Sta qui e non in `base` di proposito: le
    // quattro viste che coprono tutto lo schermo — guasto, chiamata, setup,
    // vetro di blocco — sono gia' uscite, e cosi' non serve spegnerla in
    // ognuna passando `banner: null`, che e' il trucco che il dock deve
    // usare perche' lui in `base` ci sta davvero.
    Object.assign(base, this._contextBanner());

    switch (this.status.app) {
      case null:
      case undefined:
        return { ...base, ...this._contextHome() };
      case "settings":
        return { ...base, ...this._contextSettings() };
      case "shop":
        return { ...base, ...(await this._contextShop()) };
      case "appstore":
        return { ...base, ...this._contextAppStore() };
      case "messages":
        if (this.status.newGroup) return { ...base, ...this._contextNewGroup() };
        return this.status.conversation
          ? { ...base, ...this._contextConversation(this.status.conversation) }
          : { ...base, ...this._contextMessages() };
      case "phone":
        return { ...base, ...this._contextPhone() };
      case "bank":
        return { ...base, ...this._contextBank() };
      case "housing":
        return { ...base, ...this._contextHousing() };
      case "hq":
        return { ...base, ...this._contextHq() };
      case "calendar":
        return { ...base, ...this._contextCalendar() };
    }

    // App acquistata e installata.
    if (APP_PURCHASABLE[this.status.app]) {
      const view = APP_PURCHASABLE[this.status.app].view;
      const costruttori = {
        gladiator: () => this._contextGladiator(),
        fortify: () => this._contextFortify(),
        ncpd: () => this._contextNcpd(),
        medscan: () => this._contextMedscan(),
        ziggurat: () => this._contextZiggurat(),
        reputation: () => this._contextReputation(),
        alex: () => this._contextAlex(),
        zpost: () => this._contextZpost(),
        garden: () => this._contextGarden(),
        bangme: () => this._contextBangme(),
        hustool: () => this._contextHustool(),
        roachrace: () => this._contextRoach(),
        watchbox: () => this._contextWatchbox(),
        brainwasher: () => this._contextBrainwasher(),
        elflines: () => this._contextElflines(),
        bigiaaa: () => this._contextBigIaaa(),
        sentinel: () => this._contextSentinel(),
        patchpro: () => this._contextPatchpro(),
        braindance: () => this._contextBraindance(),
        corp: () => this._contextCorp()
      };
      if (costruttori[view]) {
        return { ...base, ...this._headerApp(this.status.app), ...costruttori[view]() };
      }
      return { ...base, ...this._contextAppInstalled(this.status.app) };
    }

    const def = APP[this.status.app];
    if (!def) return { ...base, ...this._contextHome() };

    const entries = readEntries(this.actor, this.status.app);
    if (this.status.edit) return { ...base, ...this._contextForm(def, entries) };
    // Una nota aperta si legge formattata; se nel frattempo e' sparita
    // (cancellata da un'altra finestra) si torna all'elenco.
    if (def.format && this.status.noteOpen) {
      const note = entries.find(v => v.id === this.status.noteOpen);
      if (note) return { ...base, ...this._contextNote(def, note) };
      this.status.noteOpen = null;
    }
    // I lavori hanno una schermata loro: committente, avanzamento e paga
    // sono tre cose che l'elenco generico appiattirebbe in una riga sola.
    if (this.status.app === "jobs") return { ...base, ...this._contextJobs(def, entries) };
    return { ...base, ...this._contextList(def, entries) };
  }

  /* ---------------------------------------------------------------- */
  /* App acquistabili con una funzione                                 */
  /* ---------------------------------------------------------------- */

  _headerApp(key) {
    const def = APP_PURCHASABLE[key];
    return {
      labelApp: def.name,
      iconApp: def.icon,
      maker: def.maker,
      description: game.i18n.localize(def.description),
      keyApp: key
    };
  }

  /**
   * Un numero e' coperto se lo e' il suo filo, o se la voce che lo porta
   * arriva anonima. Un solo posto da chiamare, cosi' nessuna vista si
   * dimentica un pezzo.
   */
  _hidden(number, anonymous = false) {
    if (seeInLight()) return false;
    if (anonymous) return true;
    const searched = normalizeNumber(number);
    return !!searched && numbersHidden(this.actor).has(searched);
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
  refresh() {
    return redrawBatched(this);
  }

  async _preRender(context, options) {
    await super._preRender?.(context, options);
    await loadPartials();
    this._fieldsSaved = null;
    if (!this._keepFields) return;
    this._keepFields = false;
    if (!this.element) return;

    const values = {};
    for (const field of this.element.querySelectorAll("input[name], textarea[name]")) {
      if (FIELDS_NOT_KEPT.has(field.type)) continue;
      if (!(field.name in values)) values[field.name] = field.value;
    }
    const enabled = document.activeElement;
    const focus = enabled?.name && this.element.contains(enabled)
      ? { name: enabled.name, start: enabled.selectionStart, end: enabled.selectionEnd }
      : null;
    this._fieldsSaved = { key: this._keyView, values, focus };
  }

  /** Rimette i campi fotografati da `_preRender`, solo sulla stessa schermata. */
  _restoreFields() {
    const saved = this._fieldsSaved;
    this._fieldsSaved = null;
    if (!saved || saved.key !== this._keyView) return;

    for (const [name, value] of Object.entries(saved.values)) {
      const field = this.element.querySelector(`[name="${CSS.escape(name)}"]`);
      if (!field || FIELDS_NOT_KEPT.has(field.type)) continue;
      field.value = value;
    }
    if (saved.focus) {
      const field = this.element.querySelector(`[name="${CSS.escape(saved.focus.name)}"]`);
      if (field) {
        field.focus({ preventScroll: true });
        try { field.setSelectionRange(saved.focus.start, saved.focus.end); } catch { /* non e' un campo di testo */ }
      }
    }
  }

  _onRender(context, options) {
    super._onRender?.(context, options);
    this._applyTheme();

    // La schermata e' la navigazione piu' la pagina della home: se resta la
    // stessa, i campi fotografati prima del ridisegno tornano al loro posto.
    this._keyView = JSON.stringify([this.status, this._page ?? 0]);
    this._restoreFields();
    this._handleBanner(context.banner);

    if (!this._avviato) {
      this._avviato = true;
      this.element.classList.add("in-boot");
      window.setTimeout(() => this.element?.classList.remove("in-boot"), 800);
    }

    this._startClock();
    this._startRoach();
    this._startWaitingCatalog(context.caricamento);
    this._hookDrag();

    // ZPost: scegliere dalla rubrica riempie il campo del numero, senza
    // ridisegnare — un `render()` qui butterebbe via oggetto e testo. Una
    // tendina si ascolta al cambio: le azioni di ApplicationV2 sono clic.
    this.element.querySelector('select[name="zpostContacts"]')
      ?.addEventListener("change", (event) => {
        const field = this.element.querySelector('[name="composto"]');
        if (field) field.value = event.currentTarget.value ?? "";
      });

    // Soldi, passo «quanto»: scrivere l'importo aggiorna la frase del tasto
    // — «Invia 340 eb a Rogue» — senza ridisegnare, che toglierebbe il
    // fuoco dal campo a ogni cifra.
    const fieldAmount = this.element.querySelector("[data-transfer-amount]");
    fieldAmount?.addEventListener("input", () => this._writeAmount(fieldAmount.value));

    // Garden e Patch Pro: il contatore dei caratteri si aggiorna scrivendo
    // sul DOM, non ridisegnando — un render a ogni lettera toglie il fuoco.
    for (const field of this.element.querySelectorAll("[data-count-chars]")) {
      const key = field.dataset.countChars;
      const counter = this.element.querySelector(`[data-counter="${key}"]`);
      const max = Number(field.getAttribute("maxlength")) || GARDEN_CHARS;
      const refresh = () => {
        const left = max - field.value.length;
        if (counter) {
          counter.textContent = String(left);
          counter.classList.toggle("poco", left <= 20);
          counter.style.setProperty("--full", `${Math.min(100, field.value.length / max * 100)}%`);
        }
        for (const button of this.element.querySelectorAll(`[data-needs-text="${key}"]`)) {
          button.disabled = !field.value.trim();
        }
      };
      field.addEventListener("input", refresh);
      refresh();
    }

    // La creazione di un elfo tiene il conto mentre scegli, scrivendo sul
    // DOM: un ridisegno a ogni tendina riporterebbe tutto ai valori di serie.
    // La regola e' la stessa del salvataggio, `eloValidaCreazione()`.
    const createElf = this.element.querySelector("[data-elo-create]");
    if (createElf) {
      const refresh = () => {
        const value = (name) => Number.parseInt(createElf.querySelector(`[name="${name}"]`)?.value, 10) || 0;
        const stone = !!createElf.querySelector('[name="eloStone"]')?.checked;
        const magic = createElf.querySelector('[name="eloSkill-magic"]');
        if (magic) {
          magic.disabled = !stone;
          if (!stone) magic.value = "0";
        }
        const stat = Object.fromEntries(ELO_STAT.map(k => [k, value(`eloStat-${k}`)]));
        const skill = Object.fromEntries(ELO_SKILL.map(a => [a.key, value(`eloSkill-${a.key}`)]));
        const outcome = eloValidCreation({ stat, skill, stone });
        const write = (key, usati, total, right) => {
          const element = createElf.querySelector(`[data-elo-count="${key}"]`);
          if (!element) return;
          element.textContent = `${usati} / ${total}`;
          element.classList.toggle("right", right);
          element.classList.toggle("tooMuch", usati > total);
        };
        write("stat", outcome.pointsStat, ELO_CREATION.pointsStat, outcome.pointsStat === ELO_CREATION.pointsStat);
        write("skill", outcome.pointsSkill, ELO_CREATION.pointsSkill, outcome.pointsSkill === ELO_CREATION.pointsSkill);
        const pf = createElf.querySelector("[data-elo-hp]");
        if (pf) pf.textContent = String(eloHp(stat).max);
        const name = createElf.querySelector('[name="eloName"]')?.value.trim();
        for (const button of createElf.querySelectorAll('[data-action="eloCreate"]')) button.disabled = !outcome.ok || !name;
      };
      createElf.addEventListener("change", refresh);
      createElf.addEventListener("input", refresh);
      refresh();
    }

    // Salendo di Rango dal 4 in poi, le abilita' normali si scelgono a due a
    // due: il tasto si accende con due spunte, e una terza non si mette.
    const twoSkill = this.element.querySelector("[data-elo-two]");
    if (twoSkill) {
      const refresh = () => {
        const spuntate = twoSkill.querySelectorAll('[name="eloTwo"]:checked').length;
        for (const box of twoSkill.querySelectorAll('[name="eloTwo"]')) {
          box.disabled = !box.checked && spuntate >= 2;
        }
        for (const button of twoSkill.querySelectorAll('[data-action="eloRankUp"]')) button.disabled = spuntate !== 2;
      };
      twoSkill.addEventListener("change", refresh);
      refresh();
    }

    // Scorrimento conservato: dopo un acquisto la lista deve restare dov'era.
    // Sulla home scorre la pagina attiva, non il contenitore che le tiene
    // affiancate — quello si muove in orizzontale e non scorre mai.
    const screen = this.element.querySelector(".agent-page.active")
      ?? this.element.querySelector(".agent-screen");
    if (screen) {
      screen.scrollTop = this._scroll ?? 0;
      screen.addEventListener("scroll", () => { this._scroll = screen.scrollTop; });
    }

    // La home scorre col trascinamento e coi trattini. Le frecce no: in
    // Foundry muovono il token selezionato — che e' proprio quello di cui
    // hai aperto il telefono — e le prende prima dell'Agent, come il Tab.
    if (context.viewHome) this._hookScrollPages();

    const ricerca = this.element.querySelector('[name="ricerca"]');
    if (ricerca) {
      ricerca.addEventListener("keydown", (event) => {
        if (event.key !== "Enter") return;
        event.preventDefault();
        this.status.ricerca = ricerca.value;
        this._scroll = 0;
        this.render();
      });
    }

    // Filo dei messaggi: Invio manda, Maiusc+Invio va a capo, e il filo si
    // apre gia' in fondo, sull'ultimo messaggio arrivato.
    const text = this.element.querySelector('[name="text"]');
    if (text && context.viewConversation) {
      text.addEventListener("keydown", (event) => {
        if (event.key !== "Enter" || event.shiftKey) return;
        event.preventDefault();
        // Dalla stessa azione del tasto, cosi' vale la stessa guardia.
        this.options.actions.sendSms.call(this, event, text);
      });
      if (screen) {
        screen.scrollTop = screen.scrollHeight;
        this._scroll = screen.scrollTop;
      }
    }

    // Il cronometro serve anche alla striscia del secondo piano: li' la
    // chiamata e' aperta per definizione, quindi `inCorso` e' vero.
    this._startStopwatch(
      context.viewCall ? context.call
        : (context.callBar ? { inProgress: true, answerWhen: callCurrent(this.actor)?.answerWhen, expiresIn: 0 } : null));
  }

  _onClose(options) {
    this._stopClock();
    this._stopStopwatch();
    this._stopRoach();
    this._stopWaitingCatalog();
    this._staccaDrag();
    this._avviato = false;
    // Chiudere la finestra e' mettere via il telefono: si riblocca.
    this._unlocked = false;
    window.clearTimeout(this._timerBanner);
    this._timerBanner = null;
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
  _hookDrag() {
    this._staccaDrag();

    const grip = this.element?.querySelector("[data-grip]");
    if (!grip) return;

    const parts = (event) => {
      if (event.button !== 0 || event.target.closest("button")) return;
      event.preventDefault();
      this.bringToFront();

      const start = {
        x: event.clientX,
        y: event.clientY,
        left: this.position.left,
        top: this.position.top
      };

      const move = (e) => this.setPosition({
        left: start.left + (e.clientX - start.x),
        top: start.top + (e.clientY - start.y)
      });

      const molla = () => {
        window.removeEventListener("pointermove", move);
        window.removeEventListener("pointerup", molla);
      };

      window.addEventListener("pointermove", move);
      window.addEventListener("pointerup", molla);
    };

    // Cliccare in un punto qualunque del telefono lo porta davanti: senza
    // cornice non lo fa piu' Foundry.
    const inForeground = () => this.bringToFront();

    grip.addEventListener("pointerdown", parts);
    this.element.addEventListener("pointerdown", inForeground);

    this._sganciaGrip = () => {
      grip.removeEventListener("pointerdown", parts);
      this.element?.removeEventListener("pointerdown", inForeground);
    };
  }

  _staccaDrag() {
    this._sganciaGrip?.();
    this._sganciaGrip = null;
  }

  /**
   * La home scorre di lato col trascinamento.
   *
   * Durante il trascinamento la trasformazione si scrive direttamente sul
   * nodo, senza ridisegnare: un render per movimento del dito rileggerebbe
   * tutto il filo, e comunque perderebbe il gesto a meta'. Il ridisegno
   * arriva una volta sola, quando si lascia.
   */
  _hookScrollPages() {
    const track = this.element.querySelector("[data-track]");
    if (!track) return;

    const step = 100 / PAGES_HOME;
    const posa = (px) => {
      track.style.transition = px === null ? "" : "none";
      track.style.transform = px === null
        ? `translateX(-${this._page * step}%)`
        : `translateX(calc(-${this._page * step}% + ${px}px))`;
    };

    let x0 = 0, y0 = 0, axis = null, dx = 0, taken = false;

    track.addEventListener("pointerdown", (e) => {
      // Solo il tasto sinistro, e mai partendo da un comando: il tocco su
      // un'icona deve restare un clic.
      if (e.button !== 0 || e.target.closest("button, input, textarea, select, a")) return;
      x0 = e.clientX; y0 = e.clientY; axis = null; dx = 0; taken = true;
      try { track.setPointerCapture(e.pointerId); } catch (error) { /* senza cattura va uguale */ }
    });

    track.addEventListener("pointermove", (e) => {
      if (!taken) return;
      const ddx = e.clientX - x0;
      const ddy = e.clientY - y0;

      // Finche' non e' chiaro se il gesto e' orizzontale o verticale non si
      // muove niente: altrimenti si ruba lo scorrimento dell'elenco.
      if (!axis && (Math.abs(ddx) > 6 || Math.abs(ddy) > 6)) {
        axis = Math.abs(ddx) > Math.abs(ddy) ? "x" : "y";
      }
      if (axis !== "x") return;

      // Ai due capi il trascinamento fa resistenza invece di staccarsi.
      const head = (this._page === 0 && ddx > 0) || (this._page === PAGES_HOME - 1 && ddx < 0);
      dx = head ? ddx * 0.28 : ddx;
      posa(dx);
    });

    const leave = () => {
      if (!taken) return;
      taken = false;
      const choice = dx < -60 ? this._page + 1 : (dx > 60 ? this._page - 1 : this._page);
      posa(null);
      dx = 0;
      this._goPage(choice);
    };

    track.addEventListener("pointerup", leave);
    track.addEventListener("pointercancel", leave);
  }

  _applyTheme() {
    applyThemeTo(this.element);
  }

  /**
   * Gli orologi sono due — quello della barra di stato e quello grande del
   * quadro — e vanno scritti tutti e due: con `querySelector` il secondo
   * restava fermo su `--:--` per sempre.
   */
  _startClock() {
    this._stopClock();
    const write = () => {
      const fields = this.element?.querySelectorAll("[data-clock]");
      if (!fields?.length) return;
      // L'ora del gioco, non quella del monitor: se il master non fa
      // avanzare il tempo, l'orologio resta fermo, ed e' giusto cosi'.
      const ora = instant();
      const text =
        `${String(ora.getUTCHours()).padStart(2, "0")}:${String(ora.getUTCMinutes()).padStart(2, "0")}`;
      for (const field of fields) field.textContent = text;
    };
    write();
    this._clock = window.setInterval(write, 15000);
  }

  _stopClock() {
    if (this._clock) window.clearInterval(this._clock);
    this._clock = null;
  }

  /* ---------------------------------------------------------------- */
  /* Navigazione                                                       */
  /* ---------------------------------------------------------------- */

  _vai(app, extra = {}) {
    this.status = { app, edit: null, ...extra };
    this._scroll = 0;
    this._composer = false;
    this.render();
  }

  // `data-scheda` porta dritto a una linguetta di Phone: serve alle notifiche
  // delle chiamate perse e alle tessere del dock.
  static _onOpenApp(event, target) {
    const extra = target.dataset.sheet ? { phoneSheet: target.dataset.sheet } : {};
    // Una notifica di posta apre la mail, non la casella.
    if (target.dataset.email) extra.email = target.dataset.email;
    this._vai(target.dataset.app, extra);
    if (extra.phoneSheet === "recent") this._markCallsViews();
    if (extra.email) markMailRead(this.actor, extra.email);
  }

  static _onHome() { this._vai(null); }

  static _onSearch() {
    const field = this.element.querySelector('[name="ricerca"]');
    this.status.ricerca = field?.value ?? "";
    this._scroll = 0;
    this.render();
  }

  /**
   * Gli interruttori della pagina di sistema si premono e basta: niente
   * tasto di conferma, come su un telefono vero. Il proprietario e' l'unico
   * che puo' scrivere sulla propria scheda.
   */
  static async _onToggle(event, target) {
    if (!this.canWrite) return;
    const flag = target.dataset.flag;
    if (!["agentInternal", "gps"].includes(flag)) return;

    await this.actor.setFlag(MODULE, flag, !this.actor.getFlag(MODULE, flag));
    this.render();
  }

  static async _askConfirm(title, content) {
    try {
      return await foundry.applications.api.DialogV2.confirm({
        window: { title: title },
        content: `<p>${content}</p>`,
        rejectClose: false,
        modal: true
      });
    } catch (error) {
      return window.confirm(`${title}\n\n${content}`);
    }
  }
}
