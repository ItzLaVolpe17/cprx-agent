/**
 * The bank: the log of movements, money requests and the month's due
 * dates. The balance lives on the sheet, not here.
 * Until 0.20 it lived in rete.js.
 */

import {
  APP_PURCHASABLE, MODULE, TYPE
} from "./common.js";
import {
  normalizeNumber
} from "./network.js";
import {
  identityMaster, identityMasterAll, writeIdentityMaster
} from "./npcs.js";
import {
  limitThread
} from "./archive.js";
import {
  traffic
} from "./traffic.js";
import {
  trafficMaster
} from "./calls.js";
import {
  statusHousing
} from "./housing.js";
import {
  ELO_SUBSCRIPTION, eloSubscriptionIncluded, statusElflines
} from "./elflines.js";
import {
  appInstalled
} from "./data.js";

/* --- banca ------------------------------------------------------------ */

/**
 * The money stays where it has always been: `system.wealth.value` on the
 * sheet. The Bank keeps no second balance — it would be a second truth bound
 * to drift from the first. It keeps the **log**: who moved how much, when
 * and why. The balance is always read from the sheet.
 */
export function movements(actor) {
  const data = actor?.getFlag(MODULE, "bank");
  return Array.isArray(data) ? data : [];
}

/**
 * Writes a movement on a sheet's log. It requires owning the sheet: from the
 * side of whoever does not own it the movement travels as a service order
 * and the elected client writes it, as for every other remote consequence.
 */
export async function markMovement(actor, entry) {
  if (!actor?.isOwner) return false;

  const entries = movements(actor);
  if (entries.some(v => v.id === entry.id)) return true;

  entries.push(entry);
  const limit = limitThread();
  await actor.setFlag(MODULE, "bank", entries.length > limit ? entries.slice(-limit) : entries);
  return true;
}

/* --- money requests --------------------------------------------------- */

/**
 * "Request" sends an SMS, and the SMS also carries `request: { amount,
 * reason }`: whoever receives it finds the request in the Bank and pays it
 * with a tap, instead of copying number and figure by hand. Paying is not
 * automatic — the recipient decides — and that is why a fake request takes
 * nothing from anyone: it fills in a form that must be confirmed.
 *
 * The closing mark (paid or ignored) lives in `requestsClosed`, a list of
 * `idEntry` like `zpostRead`, pruned to what the archive still has.
 */
export function requestsClosed(actor) {
  return new Set(actor?.getFlag?.(MODULE, "requestsClosed") ?? []);
}

export function isRequest(entry) {
  return entry?.type === TYPE.SMS && !entry.idGroup
    && Number(entry.request?.amount) > 0;
}

/** The requests received and not yet closed, most recent first. */
export function requestsOpen(actor) {
  if (!actor) return [];
  const closed = requestsClosed(actor);
  return traffic(actor)
    .filter(v => isRequest(v) && v.fromActor !== actor.id && !closed.has(v.idEntry))
    .sort((a, b) => (b.when ?? 0) - (a.when ?? 0));
}

export async function closeRequest(actor, idEntry) {
  if (!actor?.isOwner || !idEntry) return;
  const closed = requestsClosed(actor);
  if (closed.has(idEntry)) return;
  const lives = new Set(traffic(actor).filter(isRequest).map(v => v.idEntry));
  const stays = [...closed].filter(id => lives.has(id));
  stays.push(idEntry);
  await actor.setFlag(MODULE, "requestsClosed", stays);
}

/**
 * The money requests that reached the master's NPCs. An NPC has no sheet
 * and so no wallet: "Pay" credits the requester directly, like every
 * payment by the master, and the master owns every sheet. Without `id` it
 * looks at all of them, because the console Bank shows the requests of
 * every NPC; each entry carries `_identity`, the id of the NPC it reached.
 */
export function requestsToMaster(id = null) {
  const list = id ? [identityMaster(id)] : identityMasterAll();
  const entries = [];
  for (const identity of list) {
    const myNumber = identity.number;
    if (!myNumber) continue;
    const closed = new Set(identity.requestsClosed);
    for (const v of trafficMaster(identity.id)) {
      if (!isRequest(v) || normalizeNumber(v.from) === myNumber || closed.has(v.idEntry)) continue;
      if (normalizeNumber(v.to) !== myNumber) continue;
      entries.push({ ...v, _identity: identity.id });
    }
  }
  return entries.sort((a, b) => (b.when ?? 0) - (a.when ?? 0));
}

export async function closeRequestMaster(idEntry, id = null) {
  const master = identityMaster(id);
  if (!idEntry || !master.id || master.requestsClosed.includes(idEntry)) return;
  const lives = new Set(trafficMaster(master.id).filter(isRequest).map(v => v.idEntry));
  await writeIdentityMaster({
    requestsClosed: [...master.requestsClosed.filter(i => lives.has(i)), idEntry]
  }, master.id);
}

/**
 * What will be charged on the first of the month: the same bill as
 * `collectMonth()` and `renewSubscriptions()`, read before it happens. It
 * keeps nothing of its own — if either of those changes, this one must
 * change with them.
 */
export function dueDatesOfMonth(actor) {
  const entries = [];
  const housing = statusHousing(actor);
  entries.push({ key: "housing", amount: housing.corporate ? 0 : housing.total, free: housing.corporate });

  for (const key of appInstalled(actor)) {
    const def = APP_PURCHASABLE[key];
    if (def?.monthly && def.price > 0) entries.push({ key: `app:${key}`, name: def.name, amount: def.price });
  }

  const elo = statusElflines(actor);
  if (elo && !elo.old && elo.subscription) {
    const included = eloSubscriptionIncluded(actor);
    entries.push({ key: "elflines", amount: included ? 0 : ELO_SUBSCRIPTION, included });
  }

  return {
    entries,
    total: entries.reduce((s, v) => s + v.amount, 0),
    arrears: housing.arrears,
    arrearAmount: housing.corporate ? 0 : housing.arrears * housing.total
  };
}
