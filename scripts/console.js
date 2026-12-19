/**
 * La console del master: la classe `AgentMaster`.
 *
 * Uno dei pezzi di `agent.js`: vedi «Struttura» in CLAUDE.md.
 */

import {
  APP, APP_PURCHASABLE, ApplicationV2, HandlebarsApplicationMixin, MODULE,
  loadPartials, front, mix, protectActions, redrawBatched
} from "./common.js";
import {
  applyThemeTo, listPlayers
} from "./network.js";
import {
  identityMasterAll
} from "./npcs.js";
import {
  requestsToMaster
} from "./bank.js";
import {
  callMaster, durationFrom, newMaster
} from "./calls.js";
import {
  lodgings, foods
} from "./housing.js";
import {
  proposalsHq
} from "./hq.js";
import {
  FIELDS_NOT_KEPT
} from "./phone.js";
import * as viewBank from "./console/bank.js";
import * as viewNcpd from "./console/ncpd.js";
import * as viewMail from "./console/mail.js";
import * as viewTable from "./console/table.js";
import * as viewZiggurat from "./console/ziggurat.js";
import * as viewArena from "./console/arena.js";
import * as viewTime from "./console/time.js";
import * as viewStates from "./console/effects.js";
import * as viewCorp from "./console/corp.js";
import * as viewBraindance from "./console/braindance.js";
import * as viewGarden from "./console/garden.js";
import * as viewGigs from "./console/gigs.js";
import * as viewHq from "./console/hq.js";
import * as viewSession from "./console/session.js";

/** Le viste, nell'ordine in cui stavano nella classe. */
const VIEWS = [
  viewBank, viewNcpd, viewMail, viewTable, viewZiggurat, viewArena,
  viewTime, viewStates, viewCorp, viewBraindance, viewGarden,
  viewGigs, viewHq, viewSession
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
export function durationSession(ms) {
  const minutes = Math.max(0, Math.floor(ms / 60000));
  const ore = Math.floor(minutes / 60);
  return ore ? `${ore} h ${String(minutes % 60).padStart(2, "0")} min` : `${minutes} min`;
}

/**
 * Il riepilogo in testo semplice, da incollare negli appunti della
 * campagna. Gli stessi dati della scheda, senza icone: un elenco che si
 * legge anche fuori da Foundry.
 */
export function textSession(context, people) {
  const t = (key, data) => (data ? game.i18n.format(key, data) : game.i18n.localize(key));
  const rows = [
    `${t("CPRX.SessionTitle")} — ${context.start} (${context.duration})`,
    `${t("CPRX.SessionInGame")}: ${context.gameFrom} → ${context.gameTo} (${context.timePast})`,
    ""
  ];
  for (const p of people) {
    rows.push(`# ${p.name}`);
    if (!p.enabled) { rows.push(`  ${t("CPRX.SessionNothing")}`); continue; }
    if (p.deltaEddies !== null) rows.push(`  ${t("CPRX.SessionMoney")}: ${p.deltaEddies} eb`);
    if (p.deltaRep) rows.push(`  REP: ${p.deltaRep}`);
    for (const m of p._summary.movements) rows.push(`  ${m.amount > 0 ? "+" : ""}${m.amount} eb · ${m.reason || m.counterpart || "—"}`);
    rows.push(`  ${t("CPRX.SessionCorrespondence", {
      sms: p.sms.sent + p.sms.received, mail: p.mail.sent + p.mail.received, calls: p.calls
    })}`);
  }
  if (context.npc.length) {
    rows.push("", `# ${t("CPRX.SessionNpc")}`);
    for (const p of context.npc) {
      rows.push(`  ${p.name}: ${t("CPRX.SessionCorrespondence", { sms: p.messages, mail: p.mail, calls: p.calls })}`);
    }
  }
  if (context.fromDo.length) {
    rows.push("", `# ${t("CPRX.SessionFromDo")}`);
    for (const v of context.fromDo) rows.push(`  - ${v.text}`);
  }
  return rows.join("\n");
}

export class AgentMaster extends HandlebarsApplicationMixin(ApplicationV2) {

  constructor(options = {}) {
    super(options);
    // `scheda` e' la linguetta aperta, `fascicolo` la scheda NCPD in
    // lavorazione: due cose diverse, due chiavi diverse.
    // La linguetta di partenza si sceglie alla prima resa: con il tavolo
    // vuoto si apre «Tavolo», perche' quasi tutto il resto lavora sui
    // personaggi che ci sono dentro.
    this.status = {
      sheet: null, target: "", conversation: null, file: null,
      groupName: ""
    };
  }

  // I metodi delle viste stanno in master/, uno per file. Si
  // montano qui, prima di DEFAULT_OPTIONS, che nomina le azioni.
  static {
    for (const view of VIEWS) {
      mix(this, view.actions);
      mix(this.prototype, view.methods);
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
      sheet: AgentMaster._onSheet,
      fileNew: AgentMaster._onFileNew,
      fileOpen: AgentMaster._onFileOpen,
      fileSave: AgentMaster._onFileSave,
      fileRemove: AgentMaster._onFileRemove,
      fileCancel: AgentMaster._onFileCancel,
      zigSave: AgentMaster._onZigSave,
      zigRemove: AgentMaster._onZigRemove,
      // Corp Link
      corpNoticeSave: AgentMaster._onCorpNoticeSave,
      corpNoticeRemove: AgentMaster._onCorpNoticeRemove,
      corpAssign: AgentMaster._onCorpAssign,
      corpSuspend: AgentMaster._onCorpSuspend,
      corpApp: AgentMaster._onCorpApp,
      // Braindance: la libreria degli shard
      bdSave: AgentMaster._onBdSave,
      bdRemove: AgentMaster._onBdRemove,
      // Garden: la bacheca, con il cestino del moderatore
      gardenMPublish: AgentMaster._onGardenMPublish,
      gardenMCommentOpen: AgentMaster._onGardenMCommentOpen,
      gardenMComment: AgentMaster._onGardenMComment,
      gardenMDelete: AgentMaster._onGardenMDelete,
      gardenMDeleteComment: AgentMaster._onGardenMDeleteComment,
      // Tempo, calendario e downtime
      timeAdvance: AgentMaster._onTimeAdvance,
      timeMonth: AgentMaster._onTimeMonth,
      timeSet: AgentMaster._onTimeSet,
      timeAuto: AgentMaster._onTimeAuto,
      gigSave: AgentMaster._onGigSave,
      gigRemove: AgentMaster._onGigRemove,
      gigFilter: AgentMaster._onGigFilter,
      calSave: AgentMaster._onCalSave,
      calRemove: AgentMaster._onCalRemove,
      calMonth: AgentMaster._onCalMonth,
      calDay: AgentMaster._onCalDay,
      dtClose: AgentMaster._onDtClose,
      repairFromConsole: AgentMaster._onRepairFromConsole,
      revokeStatus: AgentMaster._onRevokeStatus,
      watchTrigger: AgentMaster._onWatchTrigger,
      husHandled: AgentMaster._onHusHandled,
      collectMonth: AgentMaster._onCollectMonth,
      forgive: AgentMaster._onForgive,
      homeSaveEntry: AgentMaster._onHomeSaveEntry,
      homeRemoveEntry: AgentMaster._onHomeRemoveEntry,
      homeAdd: AgentMaster._onHomeAdd,
      sendImage: AgentMaster._onSendImage,
      removeImage: AgentMaster._onRemoveImage,
      pay: AgentMaster._onPay,
      hqActivate: AgentMaster._onHqActivate,
      hqAccess: AgentMaster._onHqAccess,
      hqPoints: AgentMaster._onHqPoints,
      hqApprove: AgentMaster._onHqApprove,
      hqDecline: AgentMaster._onHqDecline,
      hqBuy: AgentMaster._onHqBuy,
      hqRemove: AgentMaster._onHqRemove,
      hqDowngrade: AgentMaster._onHqDowngrade,
      hqLeave: AgentMaster._onHqLeave,
      hqSaveDate: AgentMaster._onHqSaveData,
      hqInHqMaster: AgentMaster._onHqInHqMaster,
      repMove: AgentMaster._onRepMove,
      addPlayer: AgentMaster._onAddPlayer,
      removePlayer: AgentMaster._onRemovePlayer,
      saveIdentity: AgentMaster._onSaveIdentity,
      regenerateIdentity: AgentMaster._onRegenerateIdentity,
      impersonate: AgentMaster._onImpersonate,
      consoleMailSend: AgentMaster._onConsoleMailSend,
      requestPay: AgentMaster._onRequestPay,
      requestDecline: AgentMaster._onRequestDecline,
      consoleMailNew: AgentMaster._onConsoleMailNew,
      mailNewSend: AgentMaster._onMailNewSend,
      mailList: AgentMaster._onMailList,
      identityOpen: AgentMaster._onIdentityOpen,
      identityNew: AgentMaster._onIdentityNew,
      identityChoose: AgentMaster._onIdentityChoose,
      identityRemove: AgentMaster._onIdentityRemove,
      consoleMailDelete: AgentMaster._onConsoleMailDelete,
      openThread: AgentMaster._onOpenThread,
      // Le chiamate del numero libero
      masterAnswer: AgentMaster._onMasterAnswer,
      masterHangUp: AgentMaster._onMasterHangUp,
      masterCall: AgentMaster._onMasterCall,
      // La posta di ZPost dal numero libero
      mailMode: AgentMaster._onMailMode,
      mailOpen: AgentMaster._onMailOpen,
      mailClose: AgentMaster._onMailClose,
      mailNew: AgentMaster._onMailNew,
      mailAnswer: AgentMaster._onMailAnswer,
      mailSend: AgentMaster._onMailSend,
      mailDelete: AgentMaster._onMailDelete,
      // Il riepilogo della sessione
      sessionNew: AgentMaster._onSessionNew,
      sessionCopy: AgentMaster._onSessionCopy
    }
  };

  // Un doppio clic non fa partire due volte la stessa azione: vedi
  // `proteggiAzioni()`.
  static {
    protectActions(this.DEFAULT_OPTIONS.actions, { free: ["sendImage"] });
  }

  static PARTS = { screen: { template: `modules/${MODULE}/templates/console.hbs` } };

  static instance = null;

  static open() {
    if (!game.user.isGm) {
      ui.notifications.warn(game.i18n.localize("CPRX.OnlyMaster"));
      return null;
    }
    AgentMaster.instance ??= new AgentMaster();
    front(AgentMaster.instance.render(true), AgentMaster.instance);
    return AgentMaster.instance;
  }

  // Il titolo dice cos'e' e basta: non e' un Agent, e «Agent — Console GM»
  // accanto ad «Agent — Zero» faceva pensare al telefono di qualcuno.
  get title() {
    return game.i18n.localize("CPRX.ConsoleMaster");
  }

  _onRender(context, options) {
    super._onRender?.(context, options);
    applyThemeTo(this.element);

    // Lo scorrimento si conserva: chiudere un fascicolo o pagare qualcuno
    // non deve riportare la lista in cima.
    const screen = this.element.querySelector(".agent-screen");
    if (screen) {
      screen.scrollTop = this._scroll ?? 0;
      screen.addEventListener("scroll", () => { this._scroll = screen.scrollTop; });
    }

    // Le righe della banca aperte restano aperte dopo un pagamento: il
    // ridisegno rifa' il DOM, e una riga che si richiude da sola a ogni
    // tasto costringe a riaprirla ogni volta.
    this.status.accountsOpen ??= new Set();
    for (const fold of this.element.querySelectorAll("details[data-row-id]")) {
      fold.addEventListener("toggle", () => {
        if (fold.open) this.status.accountsOpen.add(fold.dataset.rowId);
        else this.status.accountsOpen.delete(fold.dataset.rowId);
      });
    }

    // Alloggio e vitto si scrivono appena cambiano: sono due tendine, e un
    // tasto «salva» accanto a ognuna sarebbe un passo che si dimentica.
    for (const dropdown of this.element.querySelectorAll("select[data-housing]")) {
      dropdown.addEventListener("change", () => AgentMaster._housingChange.call(this, dropdown));
    }
    // Lo stato di un incarico, dalla riga: stessa idea di casa e vitto.
    for (const dropdown of this.element.querySelectorAll("select[data-gig-status]")) {
      dropdown.addEventListener("change", () => AgentMaster._gigStatus.call(this, dropdown));
    }

    // Una conversazione appena aperta parte dal fondo: l'ultima riga e'
    // quella a cui si risponde.
    const threadOpen = this.element.querySelector("[data-thread-open]")?.dataset.threadOpen ?? null;
    if (screen && threadOpen && threadOpen !== this._threadLast) {
      screen.scrollTop = screen.scrollHeight;
      this._scroll = screen.scrollTop;
    }
    this._threadLast = threadOpen;

    this._keyView = JSON.stringify([this.status.sheet, this.status.conversation,
      this.status.mailView, this.status.mailMode, this.status.mailOpen, this.status.file]);
    this._restoreFields();
    this._startRing(context.call);
  }

  /**
   * Un ridisegno che non nasce da un gesto del master — un messaggio in
   * arrivo, il postino che archivia, il tempo che passa — non deve buttare
   * via quello che sta scrivendo. E' la trappola 41 dell'Agent, e la console
   * ci cadeva uguale: adesso che ci arrivano chiamate e risposte, ci cadeva
   * di continuo.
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
    const checks = {};
    for (const field of this.element.querySelectorAll("input[name], textarea[name], select[name]")) {
      if (field.type === "checkbox") { checks[field.name] = field.checked; continue; }
      if (FIELDS_NOT_KEPT.has(field.type)) continue;
      if (!(field.name in values)) values[field.name] = field.value;
    }
    const enabled = document.activeElement;
    const focus = enabled?.name && this.element.contains(enabled)
      ? { name: enabled.name, start: enabled.selectionStart, end: enabled.selectionEnd }
      : null;
    this._fieldsSaved = { key: this._keyView, values, checks, focus };
  }

  _restoreFields() {
    const saved = this._fieldsSaved;
    this._fieldsSaved = null;
    if (!saved || saved.key !== this._keyView) return;
    const find = (name) => this.element.querySelector(`[name="${CSS.escape(name)}"]`);
    for (const [name, value] of Object.entries(saved.values)) {
      const field = find(name);
      if (field && !FIELDS_NOT_KEPT.has(field.type)) field.value = value;
    }
    for (const [name, on] of Object.entries(saved.checks)) {
      const field = find(name);
      if (field?.type === "checkbox") field.checked = on;
    }
    if (saved.focus) {
      const field = find(saved.focus.name);
      if (field) {
        field.focus({ preventScroll: true });
        try { field.setSelectionRange(saved.focus.start, saved.focus.end); } catch { /* non e' testo */ }
      }
    }
  }

  /**
   * La chiamata del numero libero vive nel tempo: uno squillo scade dopo
   * 45 secondi, una telefonata conta i suoi minuti. Un intervallo solo, che
   * scrive il cronometro sul DOM e ridisegna soltanto quando la chiamata
   * cambia faccia — arriva, risponde qualcuno, finisce.
   */
  _startRing(call) {
    this._faceCall = AgentMaster._faceCall(call);
    if (!call) {
      window.clearInterval(this._intervalRing);
      this._intervalRing = null;
      return;
    }
    if (this._intervalRing) return;
    this._intervalRing = window.setInterval(() => {
      if (!this.rendered) return;
      const now = callMaster();
      if (AgentMaster._faceCall(now) !== this._faceCall) {
        this.refresh();
        return;
      }
      for (const node of this.element.querySelectorAll("[data-duration-master]")) {
        node.textContent = durationFrom(now?.answerWhen);
      }
    }, 1000);
  }

  static _faceCall(c) {
    return c ? `${c.idCall}|${c.status}|${c.connected}|${c.inIncoming}|${c.participants.length}` : "";
  }

  _onClose(options) {
    window.clearInterval(this._intervalRing);
    this._intervalRing = null;
    super._onClose?.(options);
  }

  /** La striscia della chiamata: sopra a tutte le schede, perche' squilla adesso. */
  _contextCall() {
    const c = callMaster();
    if (!c) return null;
    return {
      inIncoming: c.inIncoming,
      inLine: c.connected,
      calling: c.outgoing && !c.connected,
      name: c.name,
      // Con piu' PNG la striscia dice chi stanno chiamando: il master deve
      // sapere con che voce rispondere prima di premere.
      npc: identityMasterAll().length > 1 ? c.identityName : "",
      duration: durationFrom(c.answerWhen)
    };
  }

  /**
   * Il master trasloca un personaggio o gli cambia il vitto. Scrive diretto:
   * possiede ogni scheda. Vale anche per un Corporativo — e' il master a
   * decidere dove l'azienda lo mette — e il canone resta zero finche' resta
   * Corporativo.
   */
  static async _housingChange(dropdown) {
    const actor = game.actors.get(dropdown.dataset.id);
    const field = dropdown.dataset.housing;
    const table = field === "lodging" ? lodgings() : foods();
    if (!actor || !["lodging", "food"].includes(field) || !table[dropdown.value]) return;

    const current = actor.getFlag(MODULE, "housing") ?? {};
    await actor.setFlag(MODULE, "housing", { ...current, [field]: dropdown.value });
    this.render();
  }

  /**
   * Le linguette che lavorano sui personaggi del tavolo: con il tavolo
   * vuoto, in cima a queste compare l'avviso con il tasto per riempirlo.
   */
  static NEEDS_TABLE = new Set(["bank", "mail", "arena", "states", "corp", "session"]);

  async _prepareContext() {
    const tableEmpty = listPlayers().length === 0;
    this.status.sheet ??= tableEmpty ? "table" : "bank";
    const sheet = this.status.sheet;

    // L'ordine e' quello dell'uso: prima chi c'e' al tavolo e le cose che
    // si fanno a ogni sessione (scrivere, pagare, far passare il tempo),
    // poi quello che si controlla, poi gli archivi che si compilano una
    // volta e si toccano di rado.
    const entry = (key, label, icon, count = 0) => ({
      key, label, icon, count, active: sheet === key
    });
    const groups = [
      { title: game.i18n.localize("CPRX.ConsoleGroupSession"), sheets: [
        entry("table", game.i18n.localize("CPRX.Table"), "fa-solid fa-users"),
        entry("mail", game.i18n.localize("CPRX.AppMessages"), APP.messages.icon,
          identityMasterAll().reduce((sum, i) => sum + newMaster(i.id).total, 0)),
        entry("gigs", game.i18n.localize("CPRX.AppJobs"), APP.jobs.icon),
        entry("bank", game.i18n.localize("CPRX.AppBank"), APP.bank.icon, requestsToMaster().length),
        entry("hq", game.i18n.localize("CPRX.AppHq"), APP.hq.icon, proposalsHq().length),
        entry("time", game.i18n.localize("CPRX.TimeTitle"), APP.calendar.icon),
        entry("states", game.i18n.localize("CPRX.StatesTitle"), "fa-solid fa-wand-magic-sparkles"),
        entry("arena", game.i18n.localize("CPRX.ArenaTitle"), APP_PURCHASABLE.gladiator.icon),
        entry("session", game.i18n.localize("CPRX.SessionTitle"), "fa-solid fa-clipboard-list")
      ] },
      { title: game.i18n.localize("CPRX.ConsoleGroupArchives"), sheets: [
        entry("ncpd", "NCPD", APP_PURCHASABLE.ncpd.icon),
        entry("ziggurat", game.i18n.localize("CPRX.ConsoleZiggurat"), APP_PURCHASABLE.ziggurat.icon),
        entry("corp", APP_PURCHASABLE.corp.name, APP_PURCHASABLE.corp.icon),
        entry("braindance", game.i18n.localize("CPRX.BdShard"), APP_PURCHASABLE.braindance.icon),
        entry("garden", APP_PURCHASABLE.garden.name, APP_PURCHASABLE.garden.icon)
      ] }
    ];
    const open = groups.flatMap(g => g.sheets).find(v => v.active);

    const base = {
      groups,
      call: this._contextCall(),
      titleSheet: open?.label ?? "",
      // Una riga sotto le linguette che dice a cosa serve quella aperta:
      // dieci linguette con un'icona e una parola non bastano a capirlo.
      guideSheet: game.i18n.localize(`CPRX.Guide.${sheet}`),
      noticeTable: tableEmpty && AgentMaster.NEEDS_TABLE.has(sheet)
    };

    // Un colore solo per tutte le linguette: la banca verde, l'NCPD blu e
    // l'arena arancione facevano dieci schermate di dieci colori.
    base.appCurrent = "console";

    switch (sheet) {
      case "ncpd": return { ...base, ...this._contextNcpd() };
      case "mail": return { ...base, ...this._contextInbox() };
      case "table": return { ...base, ...this._contextTable() };
      case "ziggurat": return { ...base, ...this._contextZiggurat() };
      case "arena": return { ...base, ...this._contextArena() };
      case "time": return { ...base, ...this._contextTime() };
      case "states": return { ...base, ...this._contextStates() };
      case "corp": return { ...base, ...this._contextCorp() };
      case "braindance": return { ...base, ...this._contextBraindance() };
      case "garden": return { ...base, ...this._contextGarden() };
      case "gigs": return { ...base, ...this._contextGigs() };
      case "hq": return { ...base, ...this._contextHq() };
      case "session": return { ...base, ...this._contextSession() };
      default: return { ...base, ...this._contextBank() };
    }
  }

  static _onSheet(event, target) {
    this.status.sheet = target.dataset.sheet;
    this.status.conversation = null;
    this.status.file = null;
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

