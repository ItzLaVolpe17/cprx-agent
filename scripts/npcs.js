/**
 * The GM's NPCs: who they are, their archive, their numbers.
 * Until 0.20 it lived in rete.js.
 */

import {
  MODULE, inQueue
} from "./common.js";
import {
  actorForNumber, normalizeNumber, prefixNumbers
} from "./network.js";

/* --- the GM's identities ---------------------------------------------- */

/**
 * The GM plays several NPCs, and many have no sheet: the fixer, the Arasaka
 * switchboard operator, the fence. Each is an **identity** — a name and a
 * number — with **its own** archive: messages, calls, mail, read marks and
 * closed money requests. Two NPCs do not read each other's mail, like two
 * phones.
 *
 * The `identityMaster` setting holds `{ identity: [...], active }`. The
 * old shape — a single object with `name`, `number` and `thread` — reads
 * as a list of one identity with the fixed id `free`, so whoever updates
 * loses nothing, and the first write rewrites it in the new shape.
 *
 * `identityMaster()` returns **the active one**: it is the NPC the console
 * is writing as, and almost every caller wants that one. Whoever routes —
 * the postman, `_route()`, the notices — looks at **all** of them instead,
 * with `identityForNumber()`: a player writes to the fixer even while the
 * GM is talking as the cop.
 */
export function cleanIdentity(data, id) {
  return {
    id: data?.id || id || foundry.utils.randomID(),
    name: data?.name ?? "",
    number: normalizeNumber(data?.number ?? "") || "",
    thread: Array.isArray(data?.thread) ? data.thread : [],
    // The mail already opened from the console: the same rule as `zpostRead`,
    // one by one and not per thread.
    mailRead: Array.isArray(data?.mailRead) ? data.mailRead : [],
    // The money requests to this number already paid or refused.
    requestsClosed: Array.isArray(data?.requestsClosed) ? data.requestsClosed : [],
    // The messages read from the console, per thread: the same shape as
    // `readMarks` on an Agent — `{ key: when }`, a number or `g:<id>`.
    readMarks: (data?.readMarks && typeof data.readMarks === "object") ? data.readMarks : {}
  };
}

/** The whole setting, already in the new shape. */
function dataMaster() {
  const raw = game.settings.get(MODULE, "identityMaster") ?? {};
  if (Array.isArray(raw.identity)) {
    const identity = raw.identity.map(d => cleanIdentity(d));
    const active = identity.some(i => i.id === raw.active) ? raw.active : (identity[0]?.id ?? null);
    return { identity, active };
  }
  // The old shape: a single free number. It becomes the first identity.
  const old = (raw.name || raw.number || raw.thread?.length)
    ? [cleanIdentity(raw, "free")]
    : [];
  return { identity: old, active: old[0]?.id ?? null };
}

async function writeDataMaster(data) {
  return game.settings.set(MODULE, "identityMaster", {
    identity: data.identity, active: data.active ?? null
  });
}

/**
 * Reads the NPCs, lets `change` modify them and writes them back, **in the
 * queue**: the postman archiving a reply and the GM marking the same thread
 * read both rewrote the whole setting, and the last one won — the reply
 * vanished from the NPC's archive. `change` works on the data it receives
 * and returns what the caller expects; if it returns `undefined` without
 * changing anything the write happens anyway, and costs nothing.
 * Return `NOT_WRITE` to stop without writing.
 */
export const NOT_WRITE = Symbol("notWrite");

export function editDataMaster(change) {
  return inQueue("npc", async () => {
    const data = dataMaster();
    const outcome = await change(data);
    if (outcome === NOT_WRITE) return null;
    const written = await writeDataMaster(data);
    return outcome === undefined ? written : outcome;
  });
}

export function identityMasterAll() {
  return dataMaster().identity;
}

/**
 * The active identity, or the one with this id. Without identities it
 * returns an empty shell — `number: ""` — so whoever reads it need not check
 * for `null` before asking the name.
 */
export function identityMaster(id = null) {
  const data = dataMaster();
  const search = id ?? data.active;
  return data.identity.find(i => i.id === search) ?? { ...cleanIdentity({}, "shell"), id: null };
}

/** The GM identity that has this number, or `null`. */
export function identityForNumber(raw) {
  const number = normalizeNumber(raw);
  if (!number) return null;
  return identityMasterAll().find(i => i.number === number) ?? null;
}

/** The numbers of all the GM's NPCs. */
export function numbersMaster() {
  return new Set(identityMasterAll().map(i => i.number).filter(Boolean));
}

/**
 * Writes to an identity — the active one unless told which. If that
 * identity does not exist, one is created only if the write carries a
 * number: marking a thread read when there is no NPC must not leave an NPC
 * with no name and no number in the list.
 */
export function writeIdentityMaster(partial, id = null) {
  return editDataMaster((data) => {
    const search = id ?? data.active;
    const index = data.identity.findIndex(i => i.id === search);
    if (index >= 0) {
      data.identity[index] = cleanIdentity({ ...data.identity[index], ...partial });
      return undefined;
    }
    if (!normalizeNumber(partial?.number)) return NOT_WRITE;
    const fresh = cleanIdentity({ ...partial, id: search ?? undefined });
    data.identity.push(fresh);
    if (!data.active) data.active = fresh.id;
    return undefined;
  });
}

/** A new NPC: it is born active, because you create it to write as it right away. */
export function addIdentityMaster({ name = "", number = "" } = {}) {
  return editDataMaster((data) => {
    const fresh = cleanIdentity({ name, number });
    data.identity.push(fresh);
    data.active = fresh.id;
    return fresh;
  });
}

export async function activeIdentityMaster(id) {
  await editDataMaster((data) => {
    if (!data.identity.some(i => i.id === id) || data.active === id) return NOT_WRITE;
    data.active = id;
    return undefined;
  });
}

/**
 * Removes an NPC and its archive. The copies on the players' sheets stay —
 * like deleting a chat — but from then on that number no longer answers:
 * writing to it returns «number does not exist».
 */
export async function removeIdentityMaster(id) {
  await editDataMaster((data) => {
    data.identity = data.identity.filter(i => i.id !== id);
    if (data.active === id) data.active = data.identity[0]?.id ?? null;
    return undefined;
  });
}

/**
 * A number is free for an NPC if it does not belong to an actor and is not
 * already another NPC's. `except` is the identity being edited: its number
 * is already its own.
 */
export function numberMasterAvailable(number, except = null) {
  const n = normalizeNumber(number);
  if (!n) return false;
  if (actorForNumber(n)) return false;
  return !identityMasterAll().some(i => i.number === n && i.id !== except);
}

/** A random number that belongs to nobody, for a new NPC. */
export function numberMasterProposed() {
  const prefix = prefixNumbers();
  for (let step = 0; step < 10000; step++) {
    const candidate = `${prefix}-${String(Math.floor(Math.random() * 10000)).padStart(4, "0")}`;
    if (numberMasterAvailable(candidate)) return candidate;
  }
  return "";
}

/**
 * Does the entry touch this identity? From it, to it, or it among a
 * group's members. It is the rule by which the postman picks which archive
 * to write to, and by which `trafficMaster()` picks the envelopes still around.
 */
export function entryOfIdentity(entry, identity) {
  const myNumber = identity?.number;
  if (!myNumber) return false;
  if (normalizeNumber(entry.from) === myNumber || normalizeNumber(entry.to) === myNumber) return true;
  return Array.isArray(entry.members) && entry.members.some(n => normalizeNumber(n) === myNumber);
}
