/**
 * Le chiamate: lo stato ricavato dalla catena, quelle dei PNG, i
 * recenti e le perse, e la sfida aperta dell'arena.
 * Fino alla 0.20 stava in rete.js.
 */

import {
  DURATION_INVITE, DURATION_MAX_CALL, DURATION_RING, MODULE,
  TYPES_FROM_ARCHIVE, TYPE, now
} from "./common.js";
import {
  actorForNumber, nameForNumber, normalizeNumber, numberOf
} from "./network.js";
import {
  identityMaster, identityMasterAll, identityForNumber, numbersMaster,
  entryOfIdentity
} from "./npcs.js";
import {
  labelHidden, numbersHidden, seeInLight
} from "./hiding.js";
import {
  keyGroup, membersOf, nameGroupDefault
} from "./groups.js";
import {
  send, traffic
} from "./traffic.js";

/**
 * Lo stato della chiamata non e' scritto da nessuna parte: si ricava
 * dall'ultima catena di voci con lo stesso `idChiamata`. Cosi' uno squillo
 * senza risposta scade da solo, senza timer da fermare quando la finestra
 * si chiude.
 *
 * **I capi sono N.** Una chiamata di gruppo e' la stessa cosa con dentro
 * `membri` — gli stessi numeri che portano i messaggi di gruppo — e lo stato
 * di ognuno si legge dalle sue voci: chi ha risposto, chi ha rifiutato, chi
 * ha riagganciato. Chi non compare sta ancora squillando.
 *
 * La chiamata e' finita per me quando ho chiuso io, o quando non e' rimasto
 * nessun altro in linea.
 */
export function callCurrent(actor) {
  return statusCall(traffic(actor), numberOf(actor), {
    hiddenNumbers: numbersHidden(actor),
    // Un PNG del master non ha una scheda: quando chiama, sul display va
    // il nome che il master gli ha dato, non dieci cifre.
    nameOf: (n) => nameForNumber(actor, n) || actorForNumber(n)?.name
      || identityForNumber(n)?.name || n
  });
}

/**
 * La chiamata di un PNG del master. Stessa macchina di un Agent — le voci
 * sono le stesse, cambia solo da dove si leggono — e nessuna copertura: la
 * console vede i nomi, come per i messaggi.
 *
 * Senza `id` cerca su **tutti** i PNG, prima quello attivo: il fixer
 * squilla anche mentre il master sta scrivendo come la poliziotta, e la
 * striscia deve dire a chi stanno telefonando. La chiamata porta
 * `identita`, l'id del PNG che risponde.
 */
export function callMaster(id = null) {
  const active = identityMaster();
  const list = id
    ? [identityMaster(id)]
    : [active, ...identityMasterAll().filter(i => i.id !== active.id)];
  for (const identity of list) {
    if (!identity.number) continue;
    const c = statusCall(trafficMaster(identity.id), identity.number, {
      hiddenNumbers: new Set(), covers: false,
      nameOf: (n) => actorForNumber(n)?.name || identityForNumber(n)?.name || n
    });
    if (c) return { ...c, identity: identity.id, identityName: identity.name || identity.number };
  }
  return null;
}

/**
 * Il traffico di un PNG del master: il suo archivio nell'impostazione di
 * mondo piu' le buste ancora in giro che lo toccano, come `traffico()` per
 * un attore. Senza le buste uno squillo al master si vedrebbe solo dopo
 * che il postino l'ha archiviato — e dopo 45 secondi non squilla piu'.
 */
export function trafficMaster(id = null) {
  const master = identityMaster(id);
  if (!master.number && !master.thread.length) return [];
  const views = new Set();
  const entries = [];
  const inTransit = [];
  for (const message of game.messages) {
    const f = message.flags?.[MODULE];
    if (!f?.type || !TYPES_FROM_ARCHIVE.has(f.type)) continue;
    if (!f.toMaster && !f.fromMaster) continue;
    if (!entryOfIdentity(f, master)) continue;
    inTransit.push({ ...f, when: f.when ?? message.timestamp });
  }
  for (const entry of [...master.thread, ...inTransit]) {
    if (entry.idEntry) {
      if (views.has(entry.idEntry)) continue;
      views.add(entry.idEntry);
    }
    entries.push(entry);
  }
  return entries.sort((a, b) => a.when - b.when);
}

/**
 * Quanto c'e' di nuovo per un PNG: messaggi non letti (per filo, con la
 * mappa `letti`) e mail non aperte. E' il pallino accanto al suo nome nella
 * console, e la somma su tutti e' il numero accanto alla voce Posta: un
 * giocatore che scrive al fixer mentre il master parla come la poliziotta
 * deve vedersi lo stesso.
 */
export function newMaster(id = null) {
  const master = identityMaster(id);
  const mio = master.number;
  if (!mio) return { sms: 0, mail: 0, total: 0 };
  const read = new Set(master.mailRead);
  let sms = 0;
  let mail = 0;
  for (const v of trafficMaster(master.id)) {
    if (normalizeNumber(v.from) === mio) continue;
    if (v.type === TYPE.EMAIL) {
      if (!read.has(v.idEntry)) mail += 1;
    } else if (v.type === TYPE.SMS) {
      const key = v.idGroup ? keyGroup(v.idGroup) : normalizeNumber(v.from);
      if ((v.when ?? 0) > (master.readMarks[key] ?? 0)) sms += 1;
    }
  }
  return { sms, mail, total: sms + mail };
}

/**
 * Lo stato di una chiamata letto da una lista di voci, dal punto di vista
 * del numero `mio`. Non sa di chi sia il telefono: `chiamataCorrente()` gli
 * passa un Agent, `chiamataMaster()` il numero libero.
 */
function statusCall(entries, mio, { hiddenNumbers = new Set(), covers = true, nameOf = (n) => n } = {}) {
  const calls = entries.filter(v => v.type === TYPE.CALL);
  if (!calls.length || !mio) return null;

  const idCall = calls[calls.length - 1].idCall;
  const events = calls.filter(v => v.idCall === idCall);
  const opening = events[0];

  // I membri sono quelli dell'ultima voce che li porta: chi si aggiunge in
  // corsa manda una voce con l'elenco allargato.
  let members = [];
  for (const v of events) {
    const list = membersOf(v);
    if (list.length) members = list;
  }
  if (!members.length) members = [opening.from, opening.to].filter(Boolean);

  // `persa` la scrive chi annulla uno squillo a cui non ha risposto nessuno:
  // vale per tutta la chiamata, non per un capo solo.
  if (events.some(v => v.status === "missed")) return null;

  const statusOf = (number) => {
    const his = events.filter(v => normalizeNumber(v.from) === number);
    for (let i = his.length - 1; i >= 0; i -= 1) {
      if (["answer", "declined", "closed"].includes(his[i].status)) return his[i].status;
    }
    // Chi ha aperto la chiamata e' in linea dal primo squillo.
    return normalizeNumber(opening.from) === number ? "answer" : "ring";
  };

  const myStatus = statusOf(mio);
  if (["declined", "closed"].includes(myStatus)) return null;

  const others = members.filter(n => n !== mio).map(n => ({ number: n, status: statusOf(n) }));
  const inLine = others.filter(a => a.status === "answer");
  const ring = others.filter(a => a.status === "ring");

  // Nessuno in linea e nessuno che squilla piu': la chiamata e' finita.
  if (!inLine.length && !ring.length) return null;

  const answer = events.find(v => v.status === "answer");
  const expired = !inLine.length && now() - opening.when > DURATION_RING;
  if (expired) return null;
  if (answer && now() - answer.when > DURATION_MAX_CALL) return null;

  const outgoing = normalizeNumber(opening.from) === mio;
  const inIncoming = !outgoing && myStatus === "ring";
  const group = members.length > 2;

  // Il capo di una chiamata a due: e' quello che finisce sul display.
  const number = outgoing ? (others[0]?.number ?? opening.to) : opening.from;

  // Coperta se squilla anonima, ma anche se sto richiamando un filo coperto:
  // il numero non lo conosco, e il display non deve insegnarmelo. In un
  // gruppo non si copre niente: entrarci vuol dire mostrarsi.
  const hidden = covers && !group && !seeInLight()
    && ((!outgoing && !!opening.anonymous) || hiddenNumbers.has(number));

  return {
    idCall,
    // «In linea» vuol dire che c'e' qualcun altro dall'altra parte: chi ha
    // chiamato e' in linea per definizione, ma finche' non risponde nessuno
    // la sua schermata deve dire «sto chiamando».
    status: inLine.length ? "answer" : "ring",
    connected: inLine.length > 0 && myStatus === "answer",
    myStatus,
    inIncoming,
    outgoing,
    group,
    hidden,
    number,
    members,
    // Chi ha riagganciato sparisce dall'elenco: e' uscito dalla stanza, e
    // lasciarlo scritto farebbe sembrare che ci sia ancora.
    participants: others.filter(a => a.status !== "closed" && a.status !== "declined").map(a => ({
      number: a.number,
      status: a.status,
      inLine: a.status === "answer",
      ring: a.status === "ring",
      name: (!group && hidden) ? labelHidden() : nameOf(a.number),
      labelNumber: (!group && hidden) ? "" : a.number
    })),
    labelNumber: hidden ? "" : (group ? "" : number),
    // Il nome di una chiamata di gruppo conta chi c'e' adesso, non chi c'era
    // all'inizio: se due se ne vanno, «Gruppo · 5» sarebbe una bugia.
    name: group
      ? (opening.nameGroup
          || nameGroupDefault([mio, ...inLine.map(a => a.number), ...ring.map(a => a.number)]))
      : (hidden ? labelHidden() : (nameOf(number) || (outgoing ? opening.toName : opening.fromName))),
    idGroup: opening.idGroup ?? null,
    nameGroup: opening.nameGroup ?? "",
    fromWhen: opening.when,
    answerWhen: answer?.when ?? null,
    expiresIn: inLine.length ? 0 : Math.max(0, DURATION_RING - (now() - opening.when))
  };
}

/**
 * Manda una voce di chiamata a tutti i capi: una busta sola, come per i
 * messaggi di gruppo. Vale anche per la telefonata a due — li' `membri` ha
 * due numeri e cambia solo quello.
 */
export async function sendCall({
  idCall, status, members = [], from: da, fromActor = null, fromName = "", fromMaster = false,
  idGroup = null, nameGroup = "", duration = null, anonymous = undefined
} = {}) {
  const numbers = [...new Set(members.map(n => normalizeNumber(n)).filter(Boolean))];
  const mio = normalizeNumber(da);
  const recipients = numbers.filter(n => n !== mio);
  if (!recipients.length) return false;

  const ofMaster = numbersMaster();
  const actors = [];
  let toMaster = false;

  for (const number of recipients) {
    if (ofMaster.has(number)) { toMaster = true; continue; }
    const actor = actorForNumber(number);
    if (actor) actors.push(actor);
  }
  if (!actors.length && !toMaster) return false;

  const group = numbers.length > 2;

  await send({
    type: TYPE.CALL,
    status,
    idCall,
    from: mio,
    // A due capi il destinatario resta scritto: e' quello che leggono le
    // viste vecchie e il registro di sistema.
    to: group ? null : recipients[0],
    members: numbers,
    idGroup,
    nameGroup,
    duration,
    fromActor,
    fromName,
    fromMaster,
    toActor: group ? null : actors[0] ?? null,
    toActors: group ? actors : actors.slice(1),
    toMaster,
    // In un gruppo il numero non si copre, come per i messaggi.
    anonymous: group ? false : anonymous
  });
  return true;
}

/** «mm:ss» da un istante in millisecondi veri: il cronometro di una telefonata. */
export function durationFrom(da) {
  if (!da) return "00:00";
  const seconds = Math.max(0, Math.round((now() - da) / 1000));
  return `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;
}

/** Come si chiama, a schermo, l'esito di una telefonata. */
export const OUTCOME_CALL = {
  done: "CPRX.CallDone",
  received: "CPRX.CallReceived",
  missed: "CPRX.CallMissed"
};

/**
 * Lo storico delle chiamate, dalla piu' recente. Una telefonata e' fatta di
 * piu' voci con lo stesso `idChiamata`: qui diventano una riga sola, con
 * l'esito ricavato dalla catena — persa se non c'e' mai stata una risposta.
 *
 * Sta qui e non nei messaggi: su un telefono le chiamate stanno nel telefono.
 * La copertura la applica chi rende (`#coperto()`), come ovunque.
 */
export function callsRecent(actor, howMany = 40) {
  const rows = new Map();

  for (const entry of traffic(actor)) {
    if (entry.type !== TYPE.CALL) continue;
    const id = entry.idCall;
    if (!id) continue;

    const outgoing = entry.fromActor === actor.id;
    const row = rows.get(id) ?? {
      idCall: id,
      when: entry.when,
      world: entry.world,
      outgoing,
      number: outgoing ? entry.to : entry.from,
      name: outgoing ? entry.toName : entry.fromName,
      anonymous: !outgoing && !!entry.anonymous,
      members: [],
      nameGroup: entry.nameGroup ?? "",
      answer: false
    };

    if (Array.isArray(entry.members) && entry.members.length) row.members = membersOf(entry);
    if (entry.nameGroup) row.nameGroup = entry.nameGroup;
    if (entry.status === "answer") row.answer = true;
    if (entry.when >= row.when) {
      row.when = entry.when;
      row.world = entry.world;
    }

    rows.set(id, row);
  }

  return [...rows.values()]
    .sort((a, b) => b.when - a.when)
    .slice(0, howMany)
    .map(r => ({
      ...r,
      group: r.members.length > 2,
      // Tre esiti, come su un telefono: fatta, ricevuta, persa.
      outcome: r.outgoing ? "done" : (r.answer ? "received" : "missed")
    }));
}

/** Quante chiamate perse non ancora guardate: il pallino sull'icona Phone. */
export function callsMissed(actor) {
  const seen = Number(actor?.getFlag(MODULE, "callsViews")) || 0;
  return callsRecent(actor)
    .filter(r => r.outcome === "missed" && r.when > seen)
    .length;
}

export function challengeOpen(actor) {
  const challenges = traffic(actor).filter(v => v.type === TYPE.CHALLENGE);
  if (!challenges.length) return null;

  const events = challenges.filter(v => v.idChallenge === challenges[challenges.length - 1].idChallenge);
  if (events[events.length - 1].status !== "invite") return null;

  const opening = events[0];
  if (now() - opening.when > DURATION_INVITE) return null;

  return { ...opening, inIncoming: opening.toActor === actor.id };
}
