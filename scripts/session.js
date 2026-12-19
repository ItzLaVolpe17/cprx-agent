/**
 * The session: when it started and what has happened since.
 * Until 0.20 it lived in personaggio.js.
 */

import {
  MODULE, TYPE, now, findEddies
} from "./common.js";
import {
  listPlayers
} from "./network.js";
import {
  timeWorld
} from "./clock.js";
import {
  amThePostman
} from "./postman.js";
import {
  findReputation
} from "./reputation.js";

/* ------------------------------------------------------------------ */
/* The session                                                          */
/*                                                                      */
/* The console summary: what has happened at the table since the        */
/* session started. It keeps no log of its own — it reads the ones that */
/* already exist (bank, thread, the system's ledgers) and cuts them at  */
/* the start time. The only thing written is that time, plus a snapshot */
/* of money and REP: the reputation ledger has no dates, and without    */
/* the snapshot «how much REP tonight» could not be known.              */
/* ------------------------------------------------------------------ */

/**
 * After how long a session counts as over. On a GM's first start-up,
 * if the last one began before that, a new one starts by itself:
 * a session does not last twelve hours, and a GM who forgets to press
 * «new session» must not get the summary of three evenings together.
 */
export const SESSION_EXPIRES = 12 * 60 * 60 * 1000;

export function sessionCurrent() {
  const data = game.settings.get(MODULE, "session");
  return data && Number.isFinite(data.start) ? data : null;
}

/** Starts a session now: the time, and the table snapshot. */
export async function newSession() {
  if (!game.user.isGM) return null;
  const eddies = {};
  const rep = {};
  for (const actor of listPlayers()) {
    eddies[actor.id] = findEddies(actor).value;
    rep[actor.id] = findReputation(actor).value;
  }
  const data = { start: now(), world: timeWorld(), eddies, rep };
  await game.settings.set(MODULE, "session", data);
  return data;
}

/** On the postman's first start-up: if the last session is old, it opens one. */
export async function sessionAutomatic(time = now()) {
  if (!game.user.isGM || !amThePostman()) return;
  const session = sessionCurrent();
  if (session && time - session.start < SESSION_EXPIRES) return;
  await newSession();
}

/**
 * A character's summary from a given instant on. Pure: it receives the
 * logs already read, and `check-session.cjs` tests it that way.
 *
 * Everything is cut on `when` — real time — and not on `world`: the session
 * is an evening at the table, and in one evening the GM can let a
 * month of game time pass, or not even a minute.
 *
 * A call counts only once, even if in the thread it is a chain of
 * ring, answer and hang-up. Entries without `when` are from before.
 */
export function summarySession({ id, bank = [], thread = [], eddies = {}, rep = {} } = {}, start = 0) {
  const after = (v) => Number.isFinite(v?.when) && v.when >= start;

  const movements = bank.filter(after)
    .map(v => ({ amount: Number(v.amount) || 0, reason: v.reason ?? "", counterpart: v.counterpart ?? "", when: v.when }))
    .filter(v => v.amount !== 0)
    .sort((a, b) => a.when - b.when);
  const income = movements.filter(v => v.amount > 0).reduce((sum, v) => sum + v.amount, 0);
  const outgoing = movements.filter(v => v.amount < 0).reduce((sum, v) => sum - v.amount, 0);

  const sms = { sent: 0, received: 0 };
  const mail = { sent: 0, received: 0 };
  const calls = new Set();
  const seen = new Set();
  for (const v of thread) {
    if (!after(v)) continue;
    // The same entry can appear twice if storage went through twice
    // before being archived: it is counted by `idEntry`.
    if (v.idEntry) {
      if (seen.has(v.idEntry)) continue;
      seen.add(v.idEntry);
    }
    const mine = v.fromActor === id;
    if (v.type === TYPE.SMS) sms[mine ? "sent" : "received"] += 1;
    else if (v.type === TYPE.EMAIL) mail[mine ? "sent" : "received"] += 1;
    else if (v.type === TYPE.CALL && v.idCall) calls.add(v.idCall);
  }

  const difference = (first, last) =>
    Number.isFinite(first) && Number.isFinite(last) ? last - first : null;
  const deltaEddies = difference(eddies.start, eddies.time);
  const deltaRep = difference(rep.start, rep.time);

  return {
    movements, income, outgoing, deltaEddies, deltaRep, sms, mail,
    calls: calls.size,
    enabled: movements.length > 0 || sms.sent + sms.received + mail.sent + mail.received > 0
      || calls.size > 0 || !!deltaEddies || !!deltaRep
  };
}
