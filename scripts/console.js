/**
 * The master's console: the `AgentMaster` class.
 *
 * One of the pieces of `agent.js`: see "Structure" in CLAUDE.md.
 */

import {
  APP, APP_PURCHASABLE, ApplicationV2, HandlebarsApplicationMixin, MODULE,
  loadPartials, front, mix, protectActions, redrawBatched
} from "./common.js";
import {
  applyMotionTo, applyThemeTo, listPlayers
} from "./network.js";
import {
  identityMasterAll
} from "./npcs.js";
import {
  requestsToMaster
} from "./bank.js";
import {
  callMaster, durationFrom, unreadMaster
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

/** The views, in the order they had in the class. */
const VIEWS = [
  viewBank, viewNcpd, viewMail, viewTable, viewZiggurat, viewArena,
  viewTime, viewStates, viewCorp, viewBraindance, viewGarden,
  viewGigs, viewHq, viewSession
];


/* ------------------------------------------------------------------ */
/* The master's console                                                 */
/*                                                                      */
/* It opens when a GM asks for the Agent without a token selected: it   */
/* is nobody's phone, it is the desk from which the master runs the     */
/* table. Three things: the bank, the NCPD records and the mail.        */
/*                                                                      */
/* To write, the master has two roads — impersonate an actor of the     */
/* world (and then it is that actor's Agent, with their number, nothing */
/* new underneath) or an NPC, which has no sheet behind it and whose    */
/* archive is a world setting.                                          */
/* ------------------------------------------------------------------ */

/** «2 h 15 min»: how long the evening has lasted so far. */
export function durationSession(ms) {
  const minutes = Math.max(0, Math.floor(ms / 60000));
  const hours = Math.floor(minutes / 60);
  return hours ? `${hours} h ${String(minutes % 60).padStart(2, "0")} min` : `${minutes} min`;
}

/**
 * The summary as plain text, to paste into the campaign notes. The same
 * data as the tab, without icons: a list that reads outside Foundry too.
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
  if (context.toDo.length) {
    rows.push("", `# ${t("CPRX.SessionToDo")}`);
    for (const v of context.toDo) rows.push(`  - ${v.text}`);
  }
  return rows.join("\n");
}

export class AgentMaster extends HandlebarsApplicationMixin(ApplicationV2) {

  constructor(options = {}) {
    super(options);
    // `sheet` is the open tab, `file` the NCPD record being worked on:
    // two different things, two different keys.
    // The starting tab is chosen at the first render: with the table
    // empty "Table" opens, because almost everything else works on the
    // characters in it.
    this.status = {
      sheet: null, target: "", conversation: null, file: null,
      groupName: ""
    };
  }

  // The view methods live in console/, one per file. They are
  // mounted here, before DEFAULT_OPTIONS, which names the actions.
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
    // As wide as two columns need: the written entries on the left, and on
    // the right rows with three fields and two buttons.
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
      // Braindance: the shard library
      bdSave: AgentMaster._onBdSave,
      bdRemove: AgentMaster._onBdRemove,
      // Garden: the board, with the moderator's bin
      gardenMPublish: AgentMaster._onGardenMPublish,
      gardenMCommentOpen: AgentMaster._onGardenMCommentOpen,
      gardenMComment: AgentMaster._onGardenMComment,
      gardenMDelete: AgentMaster._onGardenMDelete,
      gardenMDeleteComment: AgentMaster._onGardenMDeleteComment,
      // Time, calendar and downtime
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
      // The NPCs' calls
      masterAnswer: AgentMaster._onMasterAnswer,
      masterHangUp: AgentMaster._onMasterHangUp,
      masterCall: AgentMaster._onMasterCall,
      // ZPost mail from the NPCs
      mailMode: AgentMaster._onMailMode,
      mailOpen: AgentMaster._onMailOpen,
      mailClose: AgentMaster._onMailClose,
      mailNew: AgentMaster._onMailNew,
      mailAnswer: AgentMaster._onMailAnswer,
      mailSend: AgentMaster._onMailSend,
      mailDelete: AgentMaster._onMailDelete,
      // The session summary
      sessionNew: AgentMaster._onSessionNew,
      sessionCopy: AgentMaster._onSessionCopy
    }
  };

  // A double click does not run the same action twice: see
  // `protectActions()`.
  static {
    protectActions(this.DEFAULT_OPTIONS.actions, { free: ["sendImage"] });
  }

  static PARTS = { screen: { template: `modules/${MODULE}/templates/console.hbs` } };

  static instance = null;

  static open() {
    if (!game.user.isGM) {
      ui.notifications.warn(game.i18n.localize("CPRX.OnlyMaster"));
      return null;
    }
    AgentMaster.instance ??= new AgentMaster();
    front(AgentMaster.instance.render(true), AgentMaster.instance);
    return AgentMaster.instance;
  }

  // The title says what it is and nothing more: it is not an Agent, and
  // "Agent — GM Console" next to "Agent — Zero" made it look like someone's phone.
  get title() {
    return game.i18n.localize("CPRX.ConsoleMaster");
  }

  _onRender(context, options) {
    super._onRender?.(context, options);
    applyThemeTo(this.element);
    applyMotionTo(this.element);

    // Scrolling is kept: closing a record or paying someone must not bring
    // the list back to the top.
    const screen = this.element.querySelector(".agent-screen");
    if (screen) {
      screen.scrollTop = this._scroll ?? 0;
      screen.addEventListener("scroll", () => { this._scroll = screen.scrollTop; });
    }

    // The bank rows left open stay open after a payment: the redraw redoes
    // the DOM, and a row that closes by itself on every button forces you
    // to reopen it every time.
    this.status.accountsOpen ??= new Set();
    for (const fold of this.element.querySelectorAll("details[data-row-id]")) {
      fold.addEventListener("toggle", () => {
        if (fold.open) this.status.accountsOpen.add(fold.dataset.rowId);
        else this.status.accountsOpen.delete(fold.dataset.rowId);
      });
    }

    // Housing and food are written as soon as they change: they are two
    // dropdowns, and a "save" button next to each would be a step you forget.
    for (const dropdown of this.element.querySelectorAll("select[data-housing]")) {
      dropdown.addEventListener("change", () => AgentMaster._housingChange.call(this, dropdown));
    }
    // A gig's status, from the row: the same idea as housing and food.
    for (const dropdown of this.element.querySelectorAll("select[data-gig-status]")) {
      dropdown.addEventListener("change", () => AgentMaster._gigStatus.call(this, dropdown));
    }

    // A conversation just opened starts from the bottom: the last row is
    // the one you answer.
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
   * A redraw that does not come from a gesture of the master — an incoming
   * message, the postman archiving, time passing — must not throw away
   * what they are writing. It is the Agent's trap 41, and the console fell
   * into it just the same: now that calls and replies arrive there, it fell
   * into it all the time.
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
        try { field.setSelectionRange(saved.focus.start, saved.focus.end); } catch { /* not text */ }
      }
    }
  }

  /**
   * The NPC's call lives in time: a ring expires after 45 seconds, a phone
   * call counts its minutes. A single interval, which writes the stopwatch
   * on the DOM and redraws only when the call changes face — it arrives,
   * someone answers, it ends.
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

  /** The call strip: above every tab, because it is ringing now. */
  _contextCall() {
    const c = callMaster();
    if (!c) return null;
    return {
      inIncoming: c.inIncoming,
      inLine: c.connected,
      calling: c.outgoing && !c.connected,
      name: c.name,
      // With several NPCs the strip says who is being called: the master must
      // know with which voice to answer before pressing.
      npc: identityMasterAll().length > 1 ? c.identityName : "",
      duration: durationFrom(c.answerWhen)
    };
  }

  /**
   * The master moves a character house or changes their food. It writes
   * directly: it owns every sheet. It holds for a Corporate too — the master
   * decides where the company puts them — and the rent stays zero as long as
   * they stay Corporate.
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
   * The tabs that work on the table's characters: with the table empty, the
   * notice with the button to fill it appears at the top of these.
   */
  static NEEDS_TABLE = new Set(["bank", "mail", "arena", "states", "corp", "session"]);

  async _prepareContext() {
    const tableEmpty = listPlayers().length === 0;
    this.status.sheet ??= tableEmpty ? "table" : "bank";
    const sheet = this.status.sheet;

    // The order is the order of use: first who is at the table and the things
    // done every session (writing, paying, moving time), then what is
    // checked, then the archives that are filled in once and touched
    // rarely.
    const entry = (key, label, icon, count = 0) => ({
      key, label, icon, count, active: sheet === key
    });
    const groups = [
      { title: game.i18n.localize("CPRX.ConsoleGroupSession"), sheets: [
        entry("table", game.i18n.localize("CPRX.Table"), "fa-solid fa-users"),
        entry("mail", game.i18n.localize("CPRX.AppMessages"), APP.messages.icon,
          identityMasterAll().reduce((sum, i) => sum + unreadMaster(i.id).total, 0)),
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
      // A row under the tabs that says what the open one is for: ten tabs
      // with an icon and a word are not enough to understand it.
      guideSheet: game.i18n.localize(`CPRX.Guide.${sheet}`),
      noticeTable: tableEmpty && AgentMaster.NEEDS_TABLE.has(sheet)
    };

    // One colour for every tab: the green bank, the blue NCPD and the orange
    // arena made ten screens in ten colours.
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
    } catch {
      return window.confirm(`${title}\n\n${content}`);
    }
  }
}

