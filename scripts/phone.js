/**
 * The Agent window: the `Agent` class, one view per App.
 *
 * One of the pieces of `agent.js`: see «Structure» in CLAUDE.md.
 */

import {
  APP, APP_PURCHASABLE, ApplicationV2, HandlebarsApplicationMixin, MODULE,
  PAGES_HOME, loadPartials, front, mix,
  brandCss, protectActions, redrawBatched
} from "./common.js";
import {
  raiseFrameless
} from "./compat.js";
import {
  wallpaperOf
} from "./wallpaper.js";
import {
  applyMotionTo, applyThemeTo, assignNumber, normalizeNumber, numberOf
} from "./network.js";
import {
  numbersHidden, seeInClear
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
import {
  PARTS_ORDER, partSignatures, partsToRender
} from "./motion.js";
import * as viewHome from "./phone/home.js";
import * as viewTransitions from "./phone/transitions.js";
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

/** The views, in the order they had in the class. */
const VIEWS = [
  viewHome, viewBanner, viewLock, viewSetup, viewCall,
  viewMessages, viewPhone, viewBank, viewHousing, viewCalendar,
  viewLists, viewShop, viewAppstore, viewSettings, viewGladiator,
  viewFortify, viewNcpd, viewMedscan, viewZiggurat, viewReputation,
  viewCorp, viewAlex, viewZpost, viewGarden, viewBangme, viewHustool,
  viewRoach, viewWatchbox, viewBrainwasher, viewElflines, viewBigiaaa,
  viewSentinel, viewPatchpro, viewBraindance, viewTransitions
];

/* ------------------------------------------------------------------ */
/* The window                                                          */
/* ------------------------------------------------------------------ */

/** The fields an outside redraw must not touch: they hold no text. */
export const FIELDS_NOT_KEPT = new Set(["checkbox", "radio", "hidden", "file", "button", "submit", "range", "color"]);

/** How long the banner stays down before withdrawing by itself. */
export const BANNER_DURATION = 6000;

export class Agent extends HandlebarsApplicationMixin(ApplicationV2) {

  constructor(actor, options = {}) {
    super(options);
    this.actor = actor;
    this.status = { app: null, edit: null };
    this._scroll = 0;
    // The home page lives on the instance, not in `status`: going into
    // an App and coming back must bring you back where you were.
    this._page = 0;
    // How far you are through the first power-on. This too is where you are
    // now, not character data: what you choose is saved straight away.
    this._setupStep = 0;
  }

  // The views' methods live in phone/, one per file. They are
  // mounted here, before DEFAULT_OPTIONS, which names the actions.
  static {
    for (const view of VIEWS) {
      mix(this, view.actions);
      mix(this.prototype, view.methods);
    }
  }

  /**
   * **The window has no frame.** The phone is drawn inside — shell, notch,
   * side buttons — and two frames one inside the other were the reason the
   * phone body had never been carried over from the mockup.
   *
   * The price is that Foundry no longer provides dragging and closing: the
   * handle is the label (`data-grip`, `_hookDrag()`) and closing is its
   * button, which uses ApplicationV2's `close` action — that one works even
   * without a frame.
   *
   * No `resizable`: the resize handle sits on the frame, and in any case a
   * phone has its own size.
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
      // Notes: they open for reading, and the checkboxes are ticked from there
      notesOpen: Agent._onNoteOpen,
      notesClose: Agent._onNoteClose,
      notesCheck: Agent._onNoteCheck,
      chooseTheme: Agent._onChooseTheme,
      savePreferences: Agent._onSavePreferences,
      settingsSection: Agent._onSettingsSection,
      settingsToggle: Agent._onSettingsToggle,
      settingsHide: Agent._onSettingsHide,
      // First power-on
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
      // Calendar and downtime
      calMonth: Agent._onCalMonth,
      calDay: Agent._onCalDay,
      dtOpen: Agent._onDtOpen,
      dtSave: Agent._onDtSave,
      dtCancel: Agent._onDtCancel,
      dtWithdraw: Agent._onDtWithdraw,
      // Shop
      chooseCategory: Agent._onChooseCategory,
      chooseSubcategory: Agent._onChooseSubcategory,
      search: Agent._onSearch,
      affordable: Agent._onAffordable,
      buy: Agent._onBuy,
      // App Store
      buyApp: Agent._onBuyApp,
      installApp: Agent._onInstallApp,
      uninstallApp: Agent._onUninstallApp,
      // Network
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
      wallpaperRemove: Agent._onWallpaperRemove,
      wallpaperUpload: Agent._onWallpaperUpload,
      openContact: Agent._onOpenContact,
      closeContact: Agent._onCloseContact,
      contactFavorite: Agent._onFavorite,
      // Groups
      groupNew: Agent._onGroupNew,
      groupCreate: Agent._onGroupCreate,
      groupCancel: Agent._onGroupCancel,
      groupLeave: Agent._onGroupLeave,
      // Agent destroyed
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
      // The Apps of the «Tutto sugli Agent» DLC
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

  // A double click does not start the same action twice: see
  // `protectActions()`.
  static {
    protectActions(this.DEFAULT_OPTIONS.actions, { free: ["agentImport", "wallpaperUpload"] });
  }

  /**
   * Five parts since Phase 2 (`docs/architecture/phone.md`, "Parts"). The
   * frame is the phone's body, with an empty place for each of the others;
   * Foundry's own part replacement finds the place by its
   * `data-application-part` and puts the part there. Navigating redraws
   * only the screen: the status bar, the banner and the dock are redrawn
   * when what they show changes (`partsToRender()`), so the clock and the
   * call's timer are not rebuilt at every click.
   */
  static PARTS = {
    frame: { template: `modules/${MODULE}/templates/phone.hbs` },
    status: { template: `modules/${MODULE}/templates/parts/status.hbs` },
    banner: { template: `modules/${MODULE}/templates/parts/banner.hbs` },
    screen: { template: `modules/${MODULE}/templates/parts/screen.hbs` },
    dock: { template: `modules/${MODULE}/templates/parts/dock.hbs` }
  };

  static instances = new Map();

  static open(actor) {
    if (!actor) {
      ui.notifications.warn(game.i18n.localize("CPRX.NoActor"));
      return null;
    }

    // Last guard: the buttons disappear by themselves, but a macro or the
    // context menu still gets here.
    if (!canHaveAgent(actor)) {
      ui.notifications.warn(game.i18n.format("CPRX.WithoutAgent", { name: actor.name }));
      return null;
    }
    let win = Agent.instances.get(actor.id);
    if (!win) {
      win = new Agent(actor, { id: `cprx-agent-${actor.id}` });
      Agent.instances.set(actor.id, win);
    }
    // In front of everything, even if it was already open: opened from the
    // character sheet it ended up under the sheet itself, and looked unopened.
    front(win.render(true), win);

    // An Agent without a number cannot be reached: it gets one here, on the
    // first opening, instead of writing to every sheet in the world.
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

  /** How the Agent calls its owner in the welcome-back message. */
  get epithet() {
    const who = identity(this.actor);
    return greetingWith(this.actor) === "name" ? who.name : who.handle;
  }

  /* ---------------------------------------------------------------- */
  /* Context                                                          */
  /* ---------------------------------------------------------------- */

  async _prepareContext() {
    const base = {
      image: this.actor?.img ?? "",
      canWrite: this.canWrite,
      numberMy: numberOf(this.actor),
      userIsGm: game.user.isGM,
      scanlines: game.settings.get(MODULE, "scanlines") !== false,
      // The status-bar indicator needs it, and that bar is outside every view:
      // it goes in `base`, otherwise the toggle always reads off.
      gps: !!this.actor?.getFlag(MODULE, "gps"),
      // Marks the shell with the open App: it is the hook each App takes
      // its own tint from.
      appCurrent: this.status.app ?? "home",
      // The open app's brand line, from the language files: the shell
      // carries it as `--app-brand` and the header shows it.
      appBrand: brandCss(this.status.app ?? "home"),
      welcomeBack: game.i18n.format("CPRX.WelcomeBack", { name: this.epithet }),
      // On the label, where Foundry's frame would have put the title.
      nameActor: this.actor?.name ?? "",
      // The wallpaper shows on the home **and** on the lock glass, which are two
      // different views: like the status bar, it lives in the common context.
      wallpaper: wallpaperOf(this.actor),
      ...this._contextDock()
    };

    // A burnt Agent does nothing else: the fault screen covers everything.
    if (agentDestroyed(this.actor)) return { ...base, ...this._contextDestroyed() };

    // A ringing phone takes precedence over whatever you are doing,
    // lock glass included: you answer without unlocking.
    //
    // Unless the call has been sent to the background: then it stays
    // open, but the phone is usable again and the call keeps only the banner
    // at the top. The permission holds **only** for a call already answered —
    // an incoming ring always takes the screen.
    const call = callCurrent(this.actor);
    const inBackground = !!call
      && this._callBackground === call.idCall
      && call.connected;

    if (call && !inBackground) return { ...base, ...this._contextCall(call) };
    if (inBackground) Object.assign(base, this._contextBarCall(call));
    // The call is over: the banner must not outlive it.
    if (!call && this._callBackground) this._callBackground = null;

    // An Agent never set up has nothing to show: first it powers on.
    // It comes **after** the call and before the lock glass — a ringing
    // phone gets answered anyway, but a new phone has no lock glass
    // to raise until it knows whose it is.
    //
    // The condition is `canWrite`: whoever does not own the sheet cannot
    // answer the questions, and is shown the phone as it is.
    if (!setupDone(this.actor) && this.canWrite) {
      return { ...base, ...this._contextSetup() };
    }

    // The lock glass covers everything else until the fingerprint arrives.
    if (!this._unlocked) return { ...base, ...this._contextLock() };

    // The notification banner. It lives here and not in `base` on purpose: the
    // four views that cover the whole screen — fault, call, setup,
    // lock glass — have already returned, so there is no need to switch it
    // off in each by passing `banner: null`, which is the trick the dock has
    // to use because it really does live in `base`.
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

    // App bought and installed.
    if (APP_PURCHASABLE[this.status.app]) {
      const view = APP_PURCHASABLE[this.status.app].view;
      const builders = {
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
      if (builders[view]) {
        return { ...base, ...this._headerApp(this.status.app), ...builders[view]() };
      }
      return { ...base, ...this._contextAppInstalled(this.status.app) };
    }

    const def = APP[this.status.app];
    if (!def) return { ...base, ...this._contextHome() };

    const entries = readEntries(this.actor, this.status.app);
    if (this.status.edit) return { ...base, ...this._contextForm(def, entries) };
    // An open note is read formatted; if it has vanished in the meantime
    // (deleted from another window) you go back to the list.
    if (def.format && this.status.noteOpen) {
      const note = entries.find(v => v.id === this.status.noteOpen);
      if (note) return { ...base, ...this._contextNote(def, note) };
      this.status.noteOpen = null;
    }
    // Jobs have a screen of their own: client, progress and pay are
    // three things the generic list would flatten into a single row.
    if (this.status.app === "jobs") return { ...base, ...this._contextJobs(def, entries) };
    return { ...base, ...this._contextList(def, entries) };
  }

  /* ---------------------------------------------------------------- */
  /* Purchasable Apps with a function                                  */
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
   * A number is hidden if its thread is, or if the entry that carries it
   * arrives anonymous. One place to call, so no view forgets a
   * piece.
   */
  _hidden(number, anonymous = false) {
    if (seeInClear()) return false;
    if (anonymous) return true;
    const searched = normalizeNumber(number);
    return !!searched && numbersHidden(this.actor).has(searched);
  }

  /* ---------------------------------------------------------------- */
  /* Presentazione                                                     */
  /* ---------------------------------------------------------------- */

  /**
   * The redraw that comes **from outside**: the postman archiving, someone
   * writing to you, the clock advancing, the GM touching the sheet.
   *
   * A redraw rebuilds the DOM, so without this whatever you were typing
   * vanished as soon as someone else sent a message. Here the fields are
   * photographed before and put back after, if the screen is the same.
   *
   * The redraws from your own actions stay `render()` and keep **nothing**,
   * on purpose: after «send» the field must go back to empty, and keeping
   * it would put the message just sent back under your fingers.
   */
  refresh() {
    return redrawBatched(this);
  }

  /** The first render draws every part: there is nothing to keep yet. */
  _configureRenderOptions(options) {
    super._configureRenderOptions(options);
    if (options.isFirstRender) options.parts = [...PARTS_ORDER];
  }

  /**
   * Which parts this render redraws: the screen, plus every part whose
   * signature changed. A frame redraw takes them all, because it empties
   * their places (`partsToRender()`). The 171 `render()` calls need no
   * label: the window decides here.
   */
  async _renderHTML(context, options) {
    const next = partSignatures(context);
    // A window closed and opened again starts from an empty element: the
    // signatures of its previous life do not count.
    const prev = options.isFirstRender ? null : (this._signatures ?? null);
    options.parts = partsToRender(prev, next, options.parts);
    this._signatures = next;
    return super._renderHTML(context, options);
  }

  /**
   * Puts each part in its place in the frame. Foundry replaces the element
   * carrying `data-application-part`; if a version looks only among the
   * window's direct children, it appends the part at the end instead, and
   * the empty place stays in the frame. Then the part is moved there. When
   * Foundry already did it, the only match is the part itself: nothing to do.
   */
  _replaceHTML(result, content, options) {
    super._replaceHTML(result, content, options);
    for (const [id, part] of Object.entries(result)) {
      for (const place of content.querySelectorAll(`[data-application-part="${id}"]`)) {
        if (place !== part) place.replaceWith(part);
      }
    }
  }

  /**
   * Before Foundry swaps the screen, the transitions photograph the old
   * one: its element, box, lit tab and bubbles (`_snapshotScreen()`).
   */
  _preSyncPartState(partId, newElement, priorElement, state) {
    super._preSyncPartState?.(partId, newElement, priorElement, state);
    if (partId === "screen") this._snapshotScreen(priorElement);
  }

  /**
   * What the frame shows and the view decides — the App's class and brand
   * on the shell, the wallpaper's visibility — written in place, because
   * the frame is no longer redrawn when the view changes. The frame's
   * template writes the same on its own render, so the two agree.
   */
  _syncShell(context) {
    const shell = this.element?.querySelector(".agent-shell");
    if (!shell) return;
    shell.className = `agent-shell app-${context.appCurrent ?? "home"}`;
    if (context.appBrand) shell.style.setProperty("--app-brand", context.appBrand);
    else shell.style.removeProperty("--app-brand");
    for (const layer of shell.querySelectorAll(".agent-wallpaper, .agent-wallpaper-veil")) {
      layer.hidden = !context.wallpaperVisible;
    }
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

  /** Puts back the fields photographed by `_preRender`, only on the same screen. */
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
        try { field.setSelectionRange(saved.focus.start, saved.focus.end); } catch { /* not a text field */ }
      }
    }
  }

  _onRender(context, options) {
    super._onRender?.(context, options);
    this._syncShell(context);
    this._applyTheme();
    this._hookMotionOrigin();

    // The screen is the navigation plus the home page: if it stays the
    // same, the fields photographed before the redraw go back in place.
    this._keyView = JSON.stringify([this.status, this._page ?? 0]);
    this._restoreFields();
    this._handleBanner(context.banner);

    if (!this._started) {
      this._started = true;
      this.element.classList.add("in-boot");
      window.setTimeout(() => this.element?.classList.remove("in-boot"), 800);
    }

    this._startClock();
    this._startRoach();
    this._startWaitingCatalog(context.loading);
    this._hookDrag();

    // ZPost: picking from the contacts fills the number field without
    // redrawing — a `render()` here would throw away subject and text. A
    // dropdown is listened to on change: ApplicationV2 actions are clicks.
    this.element.querySelector('select[name="zpostContacts"]')
      ?.addEventListener("change", (event) => {
        const field = this.element.querySelector('[name="dialled"]');
        if (field) field.value = event.currentTarget.value ?? "";
      });

    // Money, «how much» step: typing the amount updates the button's phrase
    // — «Send 340 E$ to Rogue» — without redrawing, which would take the
    // focus off the field at every digit.
    const fieldAmount = this.element.querySelector("[data-transfer-amount]");
    fieldAmount?.addEventListener("input", () => this._writeAmount(fieldAmount.value));

    // Garden and Patch Pro: the character counter updates by writing to
    // the DOM, not by redrawing — a render at every letter steals the focus.
    for (const field of this.element.querySelectorAll("[data-count-chars]")) {
      const key = field.dataset.countChars;
      const counter = this.element.querySelector(`[data-counter="${key}"]`);
      const max = Number(field.getAttribute("maxlength")) || GARDEN_CHARS;
      const refresh = () => {
        const left = max - field.value.length;
        if (counter) {
          counter.textContent = String(left);
          counter.classList.toggle("little", left <= 20);
          counter.style.setProperty("--full", `${Math.min(100, field.value.length / max * 100)}%`);
        }
        for (const button of this.element.querySelectorAll(`[data-needs-text="${key}"]`)) {
          button.disabled = !field.value.trim();
        }
      };
      field.addEventListener("input", refresh);
      refresh();
    }

    // Creating an elf keeps count while you choose, writing to the
    // DOM: a redraw at every dropdown would reset everything to the defaults.
    // The rule is the same as on save, `eloValidCreation()`.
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
        const write = (key, used, total, right) => {
          const element = createElf.querySelector(`[data-elo-count="${key}"]`);
          if (!element) return;
          element.textContent = `${used} / ${total}`;
          element.classList.toggle("right", right);
          element.classList.toggle("tooMuch", used > total);
        };
        write("stat", outcome.pointsStat, ELO_CREATION.pointsStat, outcome.pointsStat === ELO_CREATION.pointsStat);
        write("skill", outcome.pointsSkill, ELO_CREATION.pointsSkill, outcome.pointsSkill === ELO_CREATION.pointsSkill);
        const hp = createElf.querySelector("[data-elo-hp]");
        if (hp) hp.textContent = String(eloHp(stat).max);
        const name = createElf.querySelector('[name="eloName"]')?.value.trim();
        for (const button of createElf.querySelectorAll('[data-action="eloCreate"]')) button.disabled = !outcome.ok || !name;
      };
      createElf.addEventListener("change", refresh);
      createElf.addEventListener("input", refresh);
      refresh();
    }

    // Going up a Rank from 4 on, normal skills are picked two at a
    // time: the button lights up with two ticks, and a third cannot be set.
    const twoSkill = this.element.querySelector("[data-elo-two]");
    if (twoSkill) {
      const refresh = () => {
        const checked = twoSkill.querySelectorAll('[name="eloTwo"]:checked').length;
        for (const box of twoSkill.querySelectorAll('[name="eloTwo"]')) {
          box.disabled = !box.checked && checked >= 2;
        }
        for (const button of twoSkill.querySelectorAll('[data-action="eloRankUp"]')) button.disabled = checked !== 2;
      };
      twoSkill.addEventListener("change", refresh);
      refresh();
    }

    // Scroll kept: after a purchase the list must stay where it was.
    // On the home the active page scrolls, not the container that holds them
    // side by side — that one moves horizontally and never scrolls.
    const screen = this.element.querySelector(".agent-page.active")
      ?? this.element.querySelector(".agent-screen");
    if (screen) {
      screen.scrollTop = this._scroll ?? 0;
      screen.addEventListener("scroll", () => {
        // Once this screen is the ghost of "back home", its scroll is not
        // the home's.
        if (screen.closest(".agent-motion-ghost")) return;
        this._scroll = screen.scrollTop;
      });
    }

    // The home scrolls with dragging and with the dashes. Not the arrows: in
    // Foundry they move the selected token — which is exactly the one whose
    // phone you opened — and Foundry takes them before the Agent, like Tab.
    if (context.viewHome) this._hookScrollPages();

    const search = this.element.querySelector('[name="search"]');
    if (search) {
      search.addEventListener("keydown", (event) => {
        if (event.key !== "Enter") return;
        event.preventDefault();
        this.status.search = search.value;
        this._scroll = 0;
        this.render();
      });
    }

    // Message thread: Enter sends, Shift+Enter starts a new line, and the thread
    // opens already at the bottom, on the last message that arrived.
    const text = this.element.querySelector('[name="text"]');
    if (text && context.viewConversation) {
      text.addEventListener("keydown", (event) => {
        if (event.key !== "Enter" || event.shiftKey) return;
        event.preventDefault();
        // Through the same action as the button, so the same guard applies.
        this.options.actions.sendSms.call(this, event, text);
      });
      if (screen) {
        screen.scrollTop = screen.scrollHeight;
        this._scroll = screen.scrollTop;
      }
    }

    // The stopwatch also serves the background banner: there the
    // call is open by definition, so `inProgress` is true.
    this._startStopwatch(
      context.viewCall ? context.call
        : (context.callBar ? { inProgress: true, answerWhen: callCurrent(this.actor)?.answerWhen, expiresIn: 0 } : null));

    // Last, after every hook above has found its fields: the transition
    // may put the old screen back as a ghost for a moment.
    this._playTransition(context);
  }

  _onClose(options) {
    this._stopClock();
    this._stopStopwatch();
    this._stopRoach();
    this._stopWaitingCatalog();
    this._detachDrag();
    this._stopTransitions();
    // Opened again, the window starts from no view: nothing to animate from.
    this._view = null;
    this._started = false;
    // Closing the window is putting the phone away: it locks again.
    this._unlocked = false;
    window.clearTimeout(this._timerBanner);
    this._timerBanner = null;
    super._onClose?.(options);
  }

  /**
   * Without a frame, the label is the handle. The movement is written with
   * `setPosition()`, which works even on a frameless window, and the
   * listeners sit on `window` — so they must be detached, otherwise they
   * stay hanging like the arrow-key ones did (trap 19).
   *
   * The close button sits inside the label and must not drag: a
   * `closest("button")` excludes it.
   */
  _hookDrag() {
    this._detachDrag();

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

      const release = () => {
        window.removeEventListener("pointermove", move);
        window.removeEventListener("pointerup", release);
      };

      window.addEventListener("pointermove", move);
      window.addEventListener("pointerup", release);
    };

    // Clicking anywhere on the phone brings it to the front: without a
    // frame Foundry no longer does it.
    const inForeground = () => this.bringToFront();

    grip.addEventListener("pointerdown", parts);
    this.element.addEventListener("pointerdown", inForeground);

    this._unhookGrip = () => {
      grip.removeEventListener("pointerdown", parts);
      this.element?.removeEventListener("pointerdown", inForeground);
    };
  }

  /** In v13 Foundry's own skips a window without a frame. */
  bringToFront() {
    super.bringToFront();
    raiseFrameless(this);
  }

  _detachDrag() {
    this._unhookGrip?.();
    this._unhookGrip = null;
  }

  /**
   * The home scrolls sideways with dragging.
   *
   * During the drag the transform is written directly on the node, without
   * redrawing: a render per finger movement would reread the whole thread,
   * and would lose the gesture halfway anyway. The redraw comes once,
   * on release.
   */
  _hookScrollPages() {
    const track = this.element.querySelector("[data-track]");
    if (!track) return;

    const step = 100 / PAGES_HOME;
    const place = (px) => {
      track.style.transition = px === null ? "" : "none";
      track.style.transform = px === null
        ? `translateX(-${this._page * step}%)`
        : `translateX(calc(-${this._page * step}% + ${px}px))`;
    };

    let x0 = 0, y0 = 0, axis = null, dx = 0, taken = false;

    track.addEventListener("pointerdown", (e) => {
      // Left button only, and never starting from a control: a tap on
      // an icon must stay a click.
      if (e.button !== 0 || e.target.closest("button, input, textarea, select, a")) return;
      x0 = e.clientX; y0 = e.clientY; axis = null; dx = 0; taken = true;
      try { track.setPointerCapture(e.pointerId); } catch { /* works without capture too */ }
    });

    track.addEventListener("pointermove", (e) => {
      if (!taken) return;
      const ddx = e.clientX - x0;
      const ddy = e.clientY - y0;

      // Until it is clear whether the gesture is horizontal or vertical nothing
      // moves: otherwise it steals the list's scrolling.
      if (!axis && (Math.abs(ddx) > 6 || Math.abs(ddy) > 6)) {
        axis = Math.abs(ddx) > Math.abs(ddy) ? "x" : "y";
      }
      if (axis !== "x") return;

      // At both ends the drag resists instead of coming loose.
      const head = (this._page === 0 && ddx > 0) || (this._page === PAGES_HOME - 1 && ddx < 0);
      dx = head ? ddx * 0.28 : ddx;
      place(dx);
    });

    const leave = () => {
      if (!taken) return;
      taken = false;
      const choice = dx < -60 ? this._page + 1 : (dx > 60 ? this._page - 1 : this._page);
      place(null);
      dx = 0;
      this._goPage(choice);
    };

    track.addEventListener("pointerup", leave);
    track.addEventListener("pointercancel", leave);
  }

  _applyTheme() {
    applyThemeTo(this.element);
    applyMotionTo(this.element);
  }

  /**
   * There are two clocks — the status bar one and the big one on the
   * dashboard — and both must be written: with `querySelector` the second
   * stayed stuck at `--:--` forever.
   */
  _startClock() {
    this._stopClock();
    const write = () => {
      const fields = this.element?.querySelectorAll("[data-clock]");
      if (!fields?.length) return;
      // Game time, not the monitor's: if the GM does not advance
      // time, the clock stays still, and that is right.
      const time = instant();
      const text =
        `${String(time.getUTCHours()).padStart(2, "0")}:${String(time.getUTCMinutes()).padStart(2, "0")}`;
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
  /* Navigation                                                       */
  /* ---------------------------------------------------------------- */

  _go(app, extra = {}) {
    this.status = { app, edit: null, ...extra };
    this._scroll = 0;
    this._composer = false;
    this.render();
  }

  // `data-sheet` leads straight to a Phone tab: the missed-call
  // notifications and the dock tiles need it.
  static _onOpenApp(event, target) {
    const extra = target.dataset.sheet ? { phoneSheet: target.dataset.sheet } : {};
    // A mail notification opens the mail, not the inbox.
    if (target.dataset.email) extra.email = target.dataset.email;
    this._go(target.dataset.app, extra);
    if (extra.phoneSheet === "recent") this._markCallsSeen();
    if (extra.email) markMailRead(this.actor, extra.email);
  }

  static _onHome() { this._go(null); }

  static _onSearch() {
    const field = this.element.querySelector('[name="search"]');
    this.status.search = field?.value ?? "";
    this._scroll = 0;
    this.render();
  }

  /**
   * The system-page toggles are simply pressed: no confirm button, as on a
   * real phone. The owner is the only one who can write on their own sheet.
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
    } catch {
      return window.confirm(`${title}\n\n${content}`);
    }
  }
}
