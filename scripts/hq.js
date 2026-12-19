/**
 * The team's Headquarters, from the «Non c'è Posto Come Casa» DLC.
 * Until 0.20 it lived in personaggio.js.
 */

import {
  MODULE
} from "./common.js";
import {
  identity
} from "./character.js";

/**
 * The Headquarters, from the «Non c'è Posto Come Casa» DLC.
 *
 * The first version was made up: points per character, four upgrades one
 * of which (the garden) the rulebook does not have, and a rent discount of
 * a third the rulebook does not mention. Now it follows the DLC:
 *
 * - **HQ IP belong to the team**, not to a character: the GM awards them
 *   together with the IP of the Group column, and they are spent by a
 *   collective decision — in the module a player **proposes**, the GM **approves**;
 * - **there are twelve upgrades**, 40 HQ IP each, each bought once and
 *   taking **one enhancement** of 40. Two are exceptions: Rent Reduction
 *   takes one enhancement per bed up to doubling the HQ's beds, Morale
 *   Support up to ten;
 * - **points do not come back**: the rulebook has no dismantling, and a
 *   destroyed Garage loses them in writing. Removing an upgrade from the
 *   console is a destruction, not a refund;
 * - without **access** to the HQ the benefits do not apply.
 *
 * The module does the maths for only two upgrades, because they are the
 * two that touch money the module already holds: Rent Reduction (for
 * whoever lives in the HQ, one category lower in the lodgings table) and
 * Morale Support (50 eb less food each). The rest are bonuses to checks,
 * healing, projects: they are written in the App, and the table applies
 * them — the same choice as downtime.
 */
export const HQ_COST = 40;

export const HQ_UPGRADES = {
  garage: { boosts: 1 },
  training: { boosts: 1 },
  infirmary: { boosts: 1 },
  laboratory: { boosts: 1 },
  whiteboard: { boosts: 1 },
  workstation: { boosts: 1 },
  prison: { boosts: 1 },
  reduction: { boosts: "beds" },
  server: { boosts: 1 },
  lounge: { boosts: 1 },
  morale: { boosts: 10 },
  studio: { boosts: 1 }
};

/** Which Morale Support levels replace a lower level. */
const HQ_MORALE_REPLACES = { 4: 1, 8: 6, 9: 4 };
export const HQ_DISCOUNT_MORALE = 50;
const HQ_CAPSULE = 100;
const HQ_LOG_MAX = 40;
export const HQ_PROPOSALS_MAX = 5;

/**
 * The HQ as it stands in the `hq` world setting, cleaned up: keys that do
 * not exist dropped, enhancements cut to the maximum, whole numbers.
 */
function cleanHq(data) {
  const d = (data && typeof data === "object") ? data : {};
  const beds = Math.max(1, Math.floor(Number(d.beds) || 1));
  const upgrades = {};
  for (const [key, value] of Object.entries(d.upgrades ?? {})) {
    if (!HQ_UPGRADES[key]) continue;
    const max = HQ_UPGRADES[key].boosts === "beds" ? beds : HQ_UPGRADES[key].boosts;
    upgrades[key] = Math.min(max, Math.max(0, Math.floor(Number(value) || 0)));
  }
  return {
    version: 1,
    enabled: d.enabled !== false,
    access: d.access !== false,
    name: String(d.name ?? ""),
    place: String(d.place ?? ""),
    description: String(d.description ?? ""),
    notes: String(d.notes ?? ""),
    beds,
    pmqg: Math.max(0, Math.floor(Number(d.pmqg) || 0)),
    upgrades,
    workstationMissed: !!d.workstationMissed,
    log: Array.isArray(d.log) ? d.log.slice(-HQ_LOG_MAX) : []
  };
}

/** How many enhancements an upgrade takes in this HQ. */
export function boostsMax(qg, key) {
  const def = HQ_UPGRADES[key];
  if (!def) return 0;
  return def.boosts === "beds" ? qg.beds : def.boosts;
}

/**
 * The Morale Support bonuses switched on with `n` enhancements. Some levels
 * replace a lower one (the 4 the first, the 9 the fourth, the 8 the sixth):
 * only the ones nobody replaced remain.
 */
export function bonusMorale(n) {
  const until = Math.max(0, Math.min(10, Math.floor(Number(n) || 0)));
  const levels = Array.from({ length: until }, (_, i) => i + 1);
  const off = new Set(levels.map(l => HQ_MORALE_REPLACES[l]).filter(Boolean));
  return levels.filter(l => !off.has(l));
}

/**
 * The rent «one category lower»: the highest fee among those lower than
 * yours, skipping lodgings provided by the Corp and those at zero. Whoever
 * is already in the cheapest pays as much as a reduced Capsule Hotel, that
 * is 100 eb, if they paid more.
 */
export function feeReduced(fee, table) {
  if (!(fee > 0)) return fee;
  const moreLow = Object.values(table ?? {})
    .filter(d => !d.corporate && d.fee > 0 && d.fee < fee)
    .map(d => d.fee);
  return moreLow.length ? Math.max(...moreLow) : Math.min(fee, HQ_CAPSULE);
}

/**
 * Every change to the HQ is an order, and goes through here. Returns
 * `{ hq }` with the new HQ, or `{ error }` with the reason it cannot be
 * done. Pure: the log time comes in the order (`ora: { when, world }`).
 *
 * The Workstation has a rule of its own: if it is lost, spending HQ IP on
 * anything else before rebuilding it makes the team member leave. It does
 * not block — the rulebook gives the choice — but the order returns
 * `notice` and the log records it.
 */
export function opHq(hqData, order) {
  const qg = cleanHq(hqData);
  const o = order ?? {};
  const row = (extra) => ({ id: o.id ?? `${o.ora?.when ?? 0}-${qg.log.length}`,
    when: o.ora?.when ?? null, world: o.ora?.world ?? null, who: o.who ?? "", ...extra });
  const write = (extra) => { qg.log = [...qg.log, row(extra)].slice(-HQ_LOG_MAX); };

  switch (o.action) {
    case "points": {
      const delta = Math.trunc(Number(o.delta) || 0);
      const pmqg = Math.max(0, qg.pmqg + delta);
      if (pmqg === qg.pmqg) return { error: "nothing" };
      write({ type: "points", delta: pmqg - qg.pmqg, reason: String(o.reason ?? "") });
      qg.pmqg = pmqg;
      return { hq: qg };
    }
    case "buy":
    case "upgrade": {
      const key = o.key;
      if (!HQ_UPGRADES[key]) return { error: "key" };
      const ha = key in qg.upgrades;
      if (o.action === "buy" && ha) return { error: "gia" };
      if (o.action === "upgrade" && !ha) return { error: "notBuilt" };
      if (o.action === "upgrade" && qg.upgrades[key] >= boostsMax(qg, key)) {
        return { error: "max" };
      }
      if (qg.pmqg < HQ_COST) return { error: "points" };

      let notice = null;
      if (qg.workstationMissed) {
        if (key === "workstation") {
          qg.workstationMissed = false;
        } else {
          qg.workstationMissed = false;
          notice = "workstation";
          write({ type: "workstationAway" });
        }
      }
      qg.pmqg -= HQ_COST;
      qg.upgrades[key] = o.action === "buy" ? 0 : qg.upgrades[key] + 1;
      write({ type: o.action, key, level: qg.upgrades[key] });
      return { hq: qg, notice };
    }
    case "remove": {
      if (!(o.key in qg.upgrades)) return { error: "notBuilt" };
      delete qg.upgrades[o.key];
      if (o.key === "workstation") qg.workstationMissed = true;
      write({ type: "remove", key: o.key });
      return { hq: qg };
    }
    case "downgrade": {
      if (!(qg.upgrades[o.key] > 0)) return { error: "nothing" };
      qg.upgrades[o.key] -= 1;
      write({ type: "downgrade", key: o.key, level: qg.upgrades[o.key] });
      return { hq: qg };
    }
    case "leave": {
      // The team gives up the Workstation for good: the member leaves
      // and the rule stops weighing.
      if (!qg.workstationMissed) return { error: "nothing" };
      qg.workstationMissed = false;
      write({ type: "workstationAway" });
      return { hq: qg };
    }
    case "data": {
      for (const field of ["name", "place", "description", "notes"]) {
        if (field in o) qg[field] = String(o[field] ?? "");
      }
      if ("beds" in o) {
        qg.beds = Math.max(1, Math.floor(Number(o.beds) || 1));
        if ("reduction" in qg.upgrades) qg.upgrades.reduction = Math.min(qg.upgrades.reduction, qg.beds);
      }
      return { hq: qg };
    }
    case "access":
    case "enabled": {
      qg[o.action] = !!o.value;
      if (o.action === "access") write({ type: o.value ? "accessBack" : "accessLost" });
      return { hq: qg };
    }
  }
  return { error: "action" };
}

/** A built-in App sits on the grid if it does not live inside another — and the HQ only if the table uses it. */
export function appOfDefaultVisible(key, def) {
  if (def?.inside) return false;
  if (key === "hq") return statusHq().enabled;
  return true;
}

export function statusHq() {
  return cleanHq(game.settings.get(MODULE, "hq"));
}

/** The benefits apply only if the table uses the HQ and the team can get in. */
export function hqInForce(qg = statusHq()) {
  return qg.enabled && qg.access;
}

export async function writeHq(qg) {
  return game.settings.set(MODULE, "hq", cleanHq(qg));
}

/** Every character's open proposals, oldest first. */
export function proposalsHq() {
  return game.actors.contents.flatMap(a => {
    const list = a.getFlag(MODULE, "hqProposals");
    return (Array.isArray(list) ? list : [])
      .filter(p => p && HQ_UPGRADES[p.key])
      .map(p => ({ ...p, actorId: a.id, who: identity(a).handle }));
  }).sort((a, b) => (a.when ?? 0) - (b.when ?? 0));
}

/** One row of the HQ log, written for whoever reads it. */
export function textLogHq(r) {
  const name = r.key ? game.i18n.localize(`CPRX.Hq_${r.key}`) : "";
  const chi = r.who ? ` · ${r.who}` : "";
  switch (r.type) {
    case "points":
      return game.i18n.format(r.delta > 0 ? "CPRX.HqLogMore" : "CPRX.HqLogLess",
        { n: Math.abs(r.delta), reason: r.reason ? ` · ${r.reason}` : "" });
    case "buy": return game.i18n.format("CPRX.HqLogBuy", { name }) + chi;
    case "upgrade": return game.i18n.format("CPRX.HqLogUpgrade", { name, n: r.level }) + chi;
    case "remove": return game.i18n.format("CPRX.HqLogRemove", { name });
    case "downgrade": return game.i18n.format("CPRX.HqLogDowngrade", { name });
    case "workstationAway": return game.i18n.localize("CPRX.HqLogWorkstationAway");
    case "accessLost": return game.i18n.localize("CPRX.HqLogAccessLost");
    case "accessBack": return game.i18n.localize("CPRX.HqLogAccessBack");
  }
  return "—";
}

/**
 * The first version's HQ lived on the sheets: every character's points and
 * upgrades. On the first opening after the update the postman gathers them
 * into the team's account — upgrades that also exist in the rulebook stay
 * built, duplicates and the garden (which the rulebook does not have) turn
 * back into points, and whoever had the reduction is set as living in the HQ.
 */
export async function migrateHqOld() {
  if (game.settings.get(MODULE, "hq")?.version) return;
  const old = { reduction: "reduction", infirmary: "infirmary", lounge: "lounge" };
  const qg = cleanHq({});
  let found = false;
  for (const actor of game.actors.contents) {
    const housing = actor.getFlag(MODULE, "housing");
    if (!housing) continue;
    const points = Math.max(0, Math.floor(Number(housing.pmqg) || 0));
    const done = Array.isArray(housing.upgrades) ? housing.upgrades : [];
    if (!points && !done.length) continue;
    found = true;
    qg.pmqg += points;
    for (const m of done) {
      const fresh = old[m];
      if (fresh && !(fresh in qg.upgrades)) qg.upgrades[fresh] = 0;
      else qg.pmqg += HQ_COST;
    }
    if (done.includes("reduction")) {
      await actor.setFlag(MODULE, "housing", { ...housing, inHq: true });
    }
  }
  if (found) await writeHq(qg);
  else await game.settings.set(MODULE, "hq", { ...game.settings.get(MODULE, "hq"), version: 1 });
}
