/**
 * Calls: the state worked out from the chain, the NPCs' calls, the recents
 * and the missed ones, and the arena's open challenge.
 * Until 0.20 it lived in rete.js.
 */

import {
  DURATION_INVITE, DURATION_MAX_CALL, DURATION_RING, MODULE,
  TYPES_TO_ARCHIVE, TYPE, now
} from "./common.js";
import {
  actorForNumber, nameForNumber, normalizeNumber, numberOf
} from "./network.js";
import {
  identityMaster, identityMasterAll, identityForNumber, numbersMaster,
  entryOfIdentity
} from "./npcs.js";
import {
  labelHidden, numbersHidden, seeInClear
} from "./hiding.js";
import {
  keyGroup, membersOf, nameGroupDefault
} from "./groups.js";
import {
  send, traffic
} from "./traffic.js";

/**
 * The call's state is written nowhere: it is worked out from the last
 * chain of entries with the same `idCall`. That way an unanswered ring
 * expires by itself, with no timer to stop when the window closes.
 *
 * **There are N parties.** A group call is the same thing with `members`
 * inside — the same numbers group messages carry — and each party's state
 * is read from their entries: who answered, who declined, who hung up.
 * Whoever does not appear is still ringing.
 *
 * The call is over for me when I hung up, or when nobody else is left on
 * the line.
 */
export function callCurrent(actor) {
  return statusCall(traffic(actor), numberOf(actor), {
    hiddenNumbers: numbersHidden(actor),
    // A master's NPC has no sheet: when it calls, the display shows the name
    // the master gave it, not ten digits.
    nameOf: (n) => nameForNumber(actor, n) || actorForNumber(n)?.name
      || identityForNumber(n)?.name || n
  });
}

/**
 * A master's NPC's call. The same machine as an Agent — the entries are the
 * same, only where they are read from changes — and no hiding: the console
 * sees the names, as for messages.
 *
 * Without `id` it searches **all** the NPCs, the active one first: the
 * fixer rings even while the master is writing as the policewoman, and the
 * strip must say who is being called. The call carries `identity`, the id
 * of the NPC that answers.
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
 * A master's NPC's traffic: its archive in the world setting plus the
 * envelopes still around that touch it, like `traffic()` for an actor.
 * Without the envelopes a ring to the master would show only after the
 * postman archived it — and after 45 seconds it no longer rings.
 */
export function trafficMaster(id = null) {
  const master = identityMaster(id);
  if (!master.number && !master.thread.length) return [];
  const views = new Set();
  const entries = [];
  const inTransit = [];
  for (const message of game.messages) {
    const f = message.flags?.[MODULE];
    if (!f?.type || !TYPES_TO_ARCHIVE.has(f.type)) continue;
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
 * How much is new for an NPC: unread messages (per thread, with the
 * `readMarks` map) and unopened mails. It is the dot next to its name in
 * the console, and the sum over all is the number next to the Mail entry:
 * a player writing to the fixer while the master speaks as the policewoman
 * must show all the same.
 */
export function unreadMaster(id = null) {
  const master = identityMaster(id);
  const myNumber = master.number;
  if (!myNumber) return { sms: 0, mail: 0, total: 0 };
  const read = new Set(master.mailRead);
  let sms = 0;
  let mail = 0;
  for (const v of trafficMaster(master.id)) {
    if (normalizeNumber(v.from) === myNumber) continue;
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
 * A call's state read from a list of entries, from the point of view of
 * the number `mine`. It does not know whose phone it is: `callCurrent()`
 * passes it an Agent, `callMaster()` an NPC's number.
 */
function statusCall(entries, myNumber, { hiddenNumbers = new Set(), covers = true, nameOf = (n) => n } = {}) {
  const calls = entries.filter(v => v.type === TYPE.CALL);
  if (!calls.length || !myNumber) return null;

  const idCall = calls[calls.length - 1].idCall;
  const events = calls.filter(v => v.idCall === idCall);
  const opening = events[0];

  // The members are those of the last entry that carries them: whoever joins
  // midway sends an entry with the widened list.
  let members = [];
  for (const v of events) {
    const list = membersOf(v);
    if (list.length) members = list;
  }
  if (!members.length) members = [opening.from, opening.to].filter(Boolean);

  // `missed` is written by whoever cancels a ring nobody answered: it holds
  // for the whole call, not for one party only.
  if (events.some(v => v.status === "missed")) return null;

  const statusOf = (number) => {
    const his = events.filter(v => normalizeNumber(v.from) === number);
    for (let i = his.length - 1; i >= 0; i -= 1) {
      if (["answer", "declined", "closed"].includes(his[i].status)) return his[i].status;
    }
    // Whoever opened the call is on the line from the first ring.
    return normalizeNumber(opening.from) === number ? "answer" : "ring";
  };

  const myStatus = statusOf(myNumber);
  if (["declined", "closed"].includes(myStatus)) return null;

  const others = members.filter(n => n !== myNumber).map(n => ({ number: n, status: statusOf(n) }));
  const inLine = others.filter(a => a.status === "answer");
  const ring = others.filter(a => a.status === "ring");

  // Nobody on the line and nobody ringing any more: the call is over.
  if (!inLine.length && !ring.length) return null;

  // The call only rings until somebody other than the caller is on the line
  // — now, me included, not "somebody answered once": the caller counts as
  // on the line from the first ring, and in a group whoever answered may
  // have left. While nobody else is there, DURATION_RING ends the call on
  // every phone with no message needed: the caller may have closed the
  // browser (trap 10).
  const answer = events.find(v => v.status === "answer");
  const caller = normalizeNumber(opening.from);
  const ringing = ![...others, { number: myNumber, status: myStatus }]
    .some(a => a.status === "answer" && a.number !== caller);
  const expired = ringing && now() - opening.when > DURATION_RING;
  if (expired) return null;
  if (answer && now() - answer.when > DURATION_MAX_CALL) return null;

  const outgoing = normalizeNumber(opening.from) === myNumber;
  const inIncoming = !outgoing && myStatus === "ring";
  const group = members.length > 2;

  // The other party of a two-way call: the one that ends up on the display.
  const number = outgoing ? (others[0]?.number ?? opening.to) : opening.from;

  // Hidden if it rings anonymously, but also if I am calling back a hidden
  // thread: I do not know the number, and the display must not teach it to
  // me. In a group nothing is hidden: joining means showing yourself.
  const hidden = covers && !group && !seeInClear()
    && ((!outgoing && !!opening.anonymous) || hiddenNumbers.has(number));

  return {
    idCall,
    // "On the line" means someone else is at the other end: the caller is on
    // the line by definition, but until someone answers their screen must
    // say "calling".
    status: inLine.length ? "answer" : "ring",
    connected: inLine.length > 0 && myStatus === "answer",
    myStatus,
    inIncoming,
    outgoing,
    group,
    hidden,
    number,
    members,
    // Whoever hung up leaves the list: they left the room, and leaving them
    // written would make it look as if they were still there.
    participants: others.filter(a => a.status !== "closed" && a.status !== "declined").map(a => ({
      number: a.number,
      status: a.status,
      inLine: a.status === "answer",
      ring: a.status === "ring",
      name: (!group && hidden) ? labelHidden() : nameOf(a.number),
      labelNumber: (!group && hidden) ? "" : a.number
    })),
    labelNumber: hidden ? "" : (group ? "" : number),
    // A group call's name counts who is there now, not who was there at the
    // start: if two leave, "Group · 5" would be a lie.
    name: group
      ? (opening.nameGroup
          || nameGroupDefault([myNumber, ...inLine.map(a => a.number), ...ring.map(a => a.number)]))
      : (hidden ? labelHidden() : (nameOf(number) || (outgoing ? opening.toName : opening.fromName))),
    idGroup: opening.idGroup ?? null,
    nameGroup: opening.nameGroup ?? "",
    fromWhen: opening.when,
    answerWhen: answer?.when ?? null,
    expiresIn: ringing ? Math.max(0, DURATION_RING - (now() - opening.when)) : 0
  };
}

/**
 * Sends a call entry to every party: one envelope, as for group messages.
 * It holds for a two-way call too — there `members` has two numbers and
 * only that changes.
 */
export async function sendCall({
  idCall, status, members = [], from: fromNumber, fromActor = null, fromName = "", fromMaster = false,
  idGroup = null, nameGroup = "", duration = null, anonymous = undefined
} = {}) {
  const numbers = membersOf({ members });
  const myNumber = normalizeNumber(fromNumber);
  const recipients = numbers.filter(n => n !== myNumber);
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
    from: myNumber,
    // With two parties the recipient stays written: it is what the old views
    // and the system log read.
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
    // In a group the number is not hidden, as for messages.
    anonymous: group ? false : anonymous
  });
  return true;
}

/** "mm:ss" from a number of whole seconds; below zero reads 00:00. */
export function clockOf(seconds) {
  const s = Math.max(0, seconds);
  return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
}

/** "mm:ss" from an instant in real milliseconds: a phone call's stopwatch. */
export function durationFrom(start) {
  if (!start) return "00:00";
  return clockOf(Math.round((now() - start) / 1000));
}

/** What a phone call's outcome is called on screen. */
export const OUTCOME_CALL = {
  done: "CPRX.CallDone",
  received: "CPRX.CallReceived",
  missed: "CPRX.CallMissed"
};

/**
 * The call history, most recent first. A phone call is made of several
 * entries with the same `idCall`: here they become one row, with the
 * outcome worked out from the chain — missed if there never was an answer.
 *
 * It lives here and not in the messages: on a phone, calls live in the
 * phone. Hiding is applied by whoever renders (`_hidden()`), as everywhere.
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
      // Three outcomes, as on a phone: made, received, missed.
      outcome: r.outgoing ? "done" : (r.answer ? "received" : "missed")
    }));
}

/** How many missed calls not yet seen: the dot on the Phone icon. */
export function callsMissed(actor) {
  const seen = Number(actor?.getFlag(MODULE, "callsSeen")) || 0;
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
