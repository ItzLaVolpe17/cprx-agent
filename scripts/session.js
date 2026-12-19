/**
 * La sessione: quando e' cominciata e cosa e' successo da allora.
 * Fino alla 0.20 stava in personaggio.js.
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
/* La sessione                                                          */
/*                                                                      */
/* Il riepilogo della console: cosa e' successo al tavolo da quando la  */
/* sessione e' cominciata. Non tiene un registro suo — legge quelli che */
/* ci sono gia' (banca, filo, ledger del sistema) e li taglia sull'ora  */
/* d'inizio. L'unica cosa scritta e' quell'ora, piu' una fotografia di  */
/* soldi e REP: il ledger della reputazione non ha date, e senza la     */
/* fotografia «quanta REP stasera» non si saprebbe.                     */
/* ------------------------------------------------------------------ */

/**
 * Dopo quanto una sessione si considera finita. Al primo avvio di un GM,
 * se l'ultima e' cominciata prima di cosi', ne comincia una nuova da sola:
 * una sessione non dura dodici ore, e un master che si scorda di premere
 * «nuova sessione» non deve trovarsi il riepilogo di tre serate insieme.
 */
export const SESSION_EXPIRES = 12 * 60 * 60 * 1000;

export function sessionCurrent() {
  const data = game.settings.get(MODULE, "session");
  return data && Number.isFinite(data.start) ? data : null;
}

/** Comincia una sessione adesso: l'ora, e la fotografia del tavolo. */
export async function newSession() {
  if (!game.user.isGm) return null;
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

/** Al primo avvio del postino: se l'ultima sessione e' vecchia, ne apre una. */
export async function sessionAutomatic(now = now()) {
  if (!game.user.isGm || !amThePostman()) return;
  const session = sessionCurrent();
  if (session && now - session.start < SESSION_EXPIRES) return;
  await newSession();
}

/**
 * Il riassunto di un personaggio da un istante in poi. Pura: riceve i
 * registri gia' letti, e `verifica-sessione.cjs` la prova cosi'.
 *
 * Tutto si taglia su `quando` — l'ora vera — e non su `mondo`: la sessione
 * e' una serata al tavolo, e in una serata il master puo' far passare un
 * mese di gioco o nemmeno un minuto.
 *
 * Una chiamata conta una volta sola, anche se nel filo e' una catena di
 * squillo, risposta e chiusura. Le voci senza `quando` sono di prima.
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
    // La stessa voce puo' stare due volte se la giacenza e' passata due
    // volte prima di essere archiviata: si conta per `idVoce`.
    if (v.idEntry) {
      if (seen.has(v.idEntry)) continue;
      seen.add(v.idEntry);
    }
    const mia = v.fromActor === id;
    if (v.type === TYPE.SMS) sms[mia ? "sent" : "received"] += 1;
    else if (v.type === TYPE.EMAIL) mail[mia ? "sent" : "received"] += 1;
    else if (v.type === TYPE.CALL && v.idCall) calls.add(v.idCall);
  }

  const difference = (first, now) =>
    Number.isFinite(first) && Number.isFinite(now) ? now - first : null;
  const deltaEddies = difference(eddies.start, eddies.ora);
  const deltaRep = difference(rep.start, rep.ora);

  return {
    movements, income, outgoing, deltaEddies, deltaRep, sms, mail,
    calls: calls.size,
    enabled: movements.length > 0 || sms.sent + sms.received + mail.sent + mail.received > 0
      || calls.size > 0 || !!deltaEddies || !!deltaRep
  };
}
