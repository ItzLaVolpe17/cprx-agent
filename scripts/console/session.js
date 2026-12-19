/**
 * Il riepilogo della sessione.
 *
 * Metodi della classe `AgentMaster`: si montano sulla classe in
 * `master.js` con `mescola()`, quindi `this` e' la finestra come se
 * fossero scritti dentro. `azioni` sono i metodi statici (i gestori di
 * `data-action`), `metodi` quelli dell'istanza.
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
  DAY, ORA, downtimeOf, formatDate, instant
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
        eddies: { start: session.eddies?.[actor.id], ora: findEddies(actor).value },
        rep: { start: session.rep?.[actor.id], ora: findReputation(actor).value }
      }, start);
      return {
        id: actor.id,
        name: identity(actor).handle,
        initial: initials(identity(actor).handle),
        open: this.status.accountsOpen?.has(`s-${actor.id}`) ?? false,
        enabled: r.enabled,
        // Zero non si scrive: «0 eb» accanto a chi ha solo mandato messaggi
        // sembra un conto, ed e' rumore.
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

    // La posta arrivata ai PNG: e' la corrispondenza a cui il master deve
    // ancora pensare, e senza questa riga starebbe solo nella scheda Posta.
    const png = identityMasterAll().map(i => {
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

    // Quello che resta aperto, di qualunque sessione: e' la lista di cosa
    // fare prima di chiudere la serata.
    let declarations = 0;
    for (const actor of game.actors) {
      declarations += downtimeOf(actor).filter(v => v.status !== "closed").length;
    }
    // I guai di HusTool si contano a parte: non sono effetti scaduti, sono
    // una tabella degli incontri da tirare.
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
        : game.i18n.format("CPRX.SessionHours", { n: Math.floor(seconds / ORA) }),
      people: people.map(({ _summary, ...rest }) => rest),
      active: people.filter(p => p.enabled).length,
      npc: png, haNpc: png.length > 0,
      fromDo, haFromDo: fromDo.length > 0,
      newGigs, post
    };
    this._textSession = textSession(context, people);
    return context;
  },
};

export const actions = {

  /** Comincia una sessione nuova adesso, dopo una conferma. */
  async _onSessionNew() {
    const ok = await AgentMaster._askConfirm(
      game.i18n.localize("CPRX.SessionNew"), game.i18n.localize("CPRX.SessionNewConfirm"));
    if (!ok) return;
    await newSession();
    this.render();
  },

  /** Il riepilogo in testo semplice, per gli appunti del master. */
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
