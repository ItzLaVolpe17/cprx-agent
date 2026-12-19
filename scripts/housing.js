/**
 * Housing and food: the tables, the GM's ones, the Corporate, and the
 * state of a character's housing.
 * Until 0.20 it lived in personaggio.js.
 */

import {
  MODULE
} from "./common.js";
import {
  HQ_DISCOUNT_MORALE, feeReduced, hqInForce, statusHq
} from "./hq.js";

/* --- housing and food ------------------------------------------------- */

/**
 * The rulebook's lodgings, with the monthly fee. The Corporate does not pay:
 * the company provides the home, and it is also the leash — lose the job and
 * you lose the roof too, but that is something to play, not to automate.
 */
const LODGINGS = {
  cubicle: { label: "CPRX.HomeCubicle", fee: 200 },
  conapt: { label: "CPRX.HomeConapt", fee: 1000 },
  conaptCorp: { label: "CPRX.HomeConaptCorp", fee: 2000, corporate: true },
  villa: { label: "CPRX.HomeVilla", fee: 5000, corporate: true },
  street: { label: "CPRX.HomeStreet", fee: 0 }
};

/** The food levels: how much you spend a month on eating. */
export const FOOD = {
  kibble: { label: "CPRX.FoodKibble", cost: 100 },
  generic: { label: "CPRX.FoodGeneric", cost: 500 },
  good: { label: "CPRX.FoodGood", cost: 1000 }
};

/**
 * The tables above are the rulebook's, and they stay where they are: they
 * are the written rule. But they are not the only truth — the GM can add
 * lodgings and foods of their own and change the default fees, and that
 * lives in the world setting `housingExtra`:
 *
 *   { lodgings: [{ key, name, fee }], foods: [...], fees: { key: n } }
 *
 * A rulebook entry carries `label` (a language key), a homebrew one
 * carries `name` (text written by the GM): `labelHousing()` resolves both
 * cases, and no caller needs to know which one it holds.
 *
 * **Nobody reads `LODGINGS` and `FOOD` directly any more.** Go through
 * `lodgings()` and `foods()`, otherwise a fee changed by the GM holds on
 * one screen and not on the other.
 */
export function housingExtra() {
  const data = game.settings.get(MODULE, "housingExtra") ?? {};
  return {
    lodgings: Array.isArray(data.lodgings) ? data.lodgings : [],
    foods: Array.isArray(data.foods) ? data.foods : [],
    fees: (data.fees && typeof data.fees === "object") ? data.fees : {}
  };
}

export async function writeHousingExtra(data) {
  return game.settings.set(MODULE, "housingExtra", { ...housingExtra(), ...data });
}

/** The name to show: a language key for the rulebook, text for homebrew. */
export function labelHousing(def) {
  if (!def) return "";
  return def.label ? game.i18n.localize(def.label) : (def.name || "—");
}

function tableHousing(base, keyCost, list) {
  const extra = housingExtra();
  const fuse = {};

  for (const [key, def] of Object.entries(base)) {
    const offset = Number(extra.fees?.[key]);
    fuse[key] = {
      ...def,
      [keyCost]: Number.isFinite(offset) ? Math.max(0, offset) : def[keyCost],
      // The default fee is for the console, to say what has been changed.
      base: def[keyCost]
    };
  }

  for (const entry of extra[list]) {
    if (!entry?.key) continue;
    const cost = Math.max(0, Math.floor(Number(entry[keyCost] ?? entry.fee ?? entry.cost) || 0));
    fuse[entry.key] = { name: entry.name || entry.key, [keyCost]: cost, homebrew: true };
  }

  return fuse;
}

export function lodgings() {
  return tableHousing(LODGINGS, "fee", "lodgings");
}

export function foods() {
  return tableHousing(FOOD, "cost", "foods");
}

/** The Corporate has housing and food paid by the company. */
const NAMES_CORPORATE = /corporate|corporativo|corpo\b/i;

export function isCorporate(actor) {
  if (actor?.getFlag(MODULE, "corporate")) return true;
  if (!game.settings.get(MODULE, "corpFree")) return false;
  return (actor?.items ?? []).some(i =>
    i.type === "role" && NAMES_CORPORATE.test(i.name ?? ""));
}

export function statusHousing(actor) {
  const status = actor?.getFlag(MODULE, "housing") ?? {};
  const corp = isCorporate(actor);
  const tableLodgings = lodgings();
  const tableFoods = foods();

  const lodging = tableLodgings[status.lodging] ? status.lodging
    : (corp ? "conaptCorp" : "conapt");
  const food = tableFoods[status.food] ? status.food : "generic";

  const feeFull = corp ? 0 : tableLodgings[lodging].fee;
  const foodFull = corp ? 0 : tableFoods[food].cost;

  // The team's HQ: the Reduction applies to whoever lives there, Morale
  // Support to everyone. Without access to the HQ, neither.
  const hq = statusHq();
  const force = hqInForce(hq);
  const inHq = !!status.inHq;
  const fee = force && inHq && "reduction" in hq.upgrades
    ? feeReduced(feeFull, tableLodgings) : feeFull;
  const foodCost = force && "morale" in hq.upgrades
    ? Math.max(0, foodFull - HQ_DISCOUNT_MORALE) : foodFull;

  return {
    lodging,
    food,
    corporate: corp,
    fee,
    foodCost,
    feeFull,
    foodFull,
    inHq,
    discount: (feeFull - fee) + (foodFull - foodCost),
    total: fee + foodCost,
    // How many months the GM has marked as unpaid.
    arrears: Number(status.arrears) || 0,
    lastPayment: status.lastPayment ?? null
  };
}
