/**
 * The session summary.
 *
 * Methods of the `AgentMaster` class: they are mounted on the class in
 * `console.js` with `mix()`, so `this` is the window as if they were
 * written inside it. `actions` are the static methods (the `data-action`
 * handlers), `methods` the instance ones.
 */
import {
  APP, APP_PURCHASABLE, TYPE, now, findEddies
} from "../common.js";
import {
  listPlayers, normalizeNumber
} from "../network.js";
import {
  identityMasterAll
} from "../npcs.js";
import {
  movements, requestsToMaster
} from "../bank.js";
import {
  initials
} from "../hiding.js";
import {
  timeWorld
} from "../clock.js";
import {
  thread
} from "../archive.js";
import {
  identity
} from "../character.js";
import {
  proposalsHq
} from "../hq.js";
import {
  findReputation
} from "../reputation.js";
import {
  DAY, HOUR, downtimeOf, formatDate, instant
} from "../time.js";
import {
  gigsEntries
} from "../gigs.js";
import {
  newSession, summarySession, sessionCurrent
} from "../session.js";
import {
  gardenPatch
} from "../garden.js";
import {
  AgentMaster, durationSession, textSession
} from "../console.js";

export const methods = {

  /**
   * The effects lit on the table's characters, and the button to turn them off.
   *
   * It is needed because none of them expires reliably by itself: the
   * MedScan consultation dies when the world clock passes its time, and if
   * the table does not move time it never gets there; the 4Tify mark stays
   * until the die is spent; Ziggurat's city does not expire at all. Without
   * this tab the only way was the browser console.
   *
   * It runs over **all** actors, not the table list: an effect is lit from
   * the App and asks no list for permission, so it may well sit on an actor
   * that is not at the table — an NPC, a character just created, one removed
   * from the list later. Tying it to the list meant no longer being able to
   * turn it off, which is exactly what this tab exists to prevent. The list
   * decides only the order, so the table's characters stay at the top.
   */
  /**
   * The session summary: what happened at the table since it began. The
   * figures come from `summarySession()`, which reads the logs that already
   * exist; here the rows, the NPCs and the things left to settle are put
   * together — each with the button that leads to its tab.
   */
  _contextSession() {
    const session = sessionCurrent();
    if (!session) return { viewMasterSession: true, withoutSession: true };

    const start = session.start;
    const mark = (n) => (n > 0 ? `+${n}` : String(n));
    const people = listPlayers().map(actor => {
      const r = summarySession({
        id: actor.id,
        bank: movements(actor),
        thread: thread(actor),
        eddies: { start: session.eddies?.[actor.id], time: findEddies(actor).value },
        rep: { start: session.rep?.[actor.id], time: findReputation(actor).value }
      }, start);
      return {
        id: actor.id,
        name: identity(actor).handle,
        initial: initials(identity(actor).handle),
        open: this.status.accountsOpen?.has(`s-${actor.id}`) ?? false,
        enabled: r.enabled,
        // Zero is not written: "0 eb" next to someone who only sent messages
        // looks like a bill, and it is noise.
        deltaEddies: r.deltaEddies ? mark(r.deltaEddies) : null,
        eddiesOn: r.deltaEddies > 0,
        eddiesDown: r.deltaEddies < 0,
        deltaRep: r.deltaRep ? mark(r.deltaRep) : null,
        income: r.income,
        outgoing: r.outgoing,
        movements: r.movements.slice(-8).map(m => ({
          amount: mark(m.amount), income: m.amount > 0,
          reason: m.reason || m.counterpart || "—"
        })),
        othersMovements: Math.max(0, r.movements.length - 8),
        sms: r.sms, mail: r.mail, calls: r.calls,
        _summary: r
      };
    });

    // The mail that reached the NPCs: it is the correspondence the master
    // still has to think about, and without this row it would sit only in the Mail tab.
    const npc = identityMasterAll().map(i => {
      const arrived = (Array.isArray(i.thread) ? i.thread : []).filter(v =>
        Number.isFinite(v.when) && v.when >= start
        && normalizeNumber(v.from) !== normalizeNumber(i.number)
        && (v.type === TYPE.SMS || v.type === TYPE.EMAIL || v.type === TYPE.CALL));
      return {
        name: i.name || i.number,
        messages: arrived.filter(v => v.type === TYPE.SMS).length,
        mail: arrived.filter(v => v.type === TYPE.EMAIL).length,
        calls: new Set(arrived.filter(v => v.type === TYPE.CALL).map(v => v.idCall)).size
      };
    }).filter(p => p.messages + p.mail + p.calls > 0);

    // What stays open, from any session: it is the list of things to do
    // before closing the evening.
    let declarations = 0;
    for (const actor of game.actors) {
      declarations += downtimeOf(actor).filter(v => v.status !== "closed").length;
    }
    // HusTool trouble is counted apart: it is not expired effects, it is
    // an encounter table to roll.
    const statesOpen = this._contextStates().rows.flatMap(r => r.states);
    const expired = statesOpen.filter(s => s.expired && s.flag !== "hustool").length;
    const trouble = statesOpen.filter(s => s.flag === "hustool").length;
    const fromDo = [
      { sheet: "bank", icon: APP.bank.icon, account: requestsToMaster().length, key: "CPRX.SessionRequests" },
      { sheet: "hq", icon: APP.hq.icon, account: proposalsHq().length, key: "CPRX.SessionProposals" },
      { sheet: "time", icon: APP.calendar.icon, account: declarations, key: "CPRX.SessionDowntime" },
      { sheet: "states", icon: "fa-solid fa-wand-magic-sparkles", account: expired, key: "CPRX.SessionExpired" },
      { sheet: "states", icon: APP_PURCHASABLE.hustool.icon, account: trouble, key: "CPRX.SessionTrouble" }
    ].filter(v => v.account > 0)
      .map(v => ({ ...v, text: game.i18n.format(v.key, { n: v.account }) }));

    const seconds = Math.max(0, timeWorld() - (Number(session.world) || 0));
    const days = Math.floor(seconds / DAY);
    const newGigs = gigsEntries().filter(v => (v.created ?? 0) >= start).length;
    const post = gardenPatch().filter(v => (v.when ?? 0) >= start).length;

    const context = {
      viewMasterSession: true,
      start: new Date(start).toLocaleString(game.i18n.lang,
        { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }),
      duration: durationSession(now() - start),
      gameFrom: formatDate(instant(Number(session.world) || 0), { day: "numeric", month: "short", year: "numeric" }),
      gameTo: formatDate(instant(), { day: "numeric", month: "short", year: "numeric" }),
      timePast: days > 0
        ? game.i18n.format("CPRX.SessionDays", { n: days })
        : game.i18n.format("CPRX.SessionHours", { n: Math.floor(seconds / HOUR) }),
      people: people.map(({ _summary, ...rest }) => rest),
      active: people.filter(p => p.enabled).length,
      npc: npc, hasNpc: npc.length > 0,
      fromDo, hasFromDo: fromDo.length > 0,
      newGigs, post
    };
    this._textSession = textSession(context, people);
    return context;
  },
};

export const actions = {

  /** Starts a new session now, after a confirmation. */
  async _onSessionNew() {
    const ok = await AgentMaster._askConfirm(
      game.i18n.localize("CPRX.SessionNew"), game.i18n.localize("CPRX.SessionNewConfirm"));
    if (!ok) return;
    await newSession();
    this.render();
  },

  /** The summary as plain text, for the master's notes. */
  async _onSessionCopy() {
    const text = this._textSession ?? "";
    if (!text) return;
    try {
      if (game.clipboard?.copyPlainText) await game.clipboard.copyPlainText(text);
      else await navigator.clipboard.writeText(text);
      ui.notifications.info(game.i18n.localize("CPRX.SessionCopied"));
    } catch (error) {
      console.warn("cprx-agent | appunti non raggiungibili:", error);
      ui.notifications.warn(game.i18n.localize("CPRX.SessionNotCopied"));
    }
  },
};
