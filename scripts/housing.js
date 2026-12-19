/**
 * Casa e vitto: le tabelle, quelle del master, il Corporativo, e lo
 * stato della casa di un personaggio.
 * Fino alla 0.20 stava in personaggio.js.
 */

import {
  MODULE
} from "./common.js";
import {
  HQ_DISCOUNT_MORALE, feeRidotto, hqInForce, statusHq
} from "./hq.js";

/* --- casa e vitto ----------------------------------------------------- */

/**
 * Gli alloggi del manuale, col canone mensile. Il Corporativo non paga: la
 * casa gliela da' l'azienda, ed e' anche il guinzaglio — se perde il posto
 * perde pure il tetto, ma quello e' un fatto da giocare, non da automatizzare.
 */
const LODGINGS = {
  cubicle: { label: "CPRX.HomeCubicle", fee: 200 },
  conapt: { label: "CPRX.HomeConapt", fee: 1000 },
  conaptCorp: { label: "CPRX.HomeConaptCorp", fee: 2000, corporate: true },
  villa: { label: "CPRX.HomeVilla", fee: 5000, corporate: true },
  street: { label: "CPRX.HomeStreet", fee: 0 }
};

/** I livelli di vitto: quanto spendi al mese per mangiare. */
export const FOOD = {
  kibble: { label: "CPRX.FoodKibble", cost: 100 },
  generic: { label: "CPRX.FoodGeneric", cost: 500 },
  good: { label: "CPRX.FoodGood", cost: 1000 }
};

/**
 * Le tabelle qui sopra sono quelle del manuale, e restano dove sono: sono la
 * regola scritta. Ma non sono l'unica verita' — il master puo' aggiungere
 * alloggi e vitti suoi e cambiare i canoni di serie, e quello sta
 * nell'impostazione di mondo `casaExtra`:
 *
 *   { alloggi: [{ chiave, nome, canone }], vitti: [...], canoni: { chiave: n } }
 *
 * Una voce del manuale porta `etichetta` (chiave di lingua), una homebrew
 * porta `nome` (testo scritto dal master): `etichettaCasa()` risolve tutti e
 * due i casi, e nessun chiamante deve sapere quale dei due ha in mano.
 *
 * **Nessuno legge piu' `ALLOGGI` e `VITTO` direttamente.** Si passa da
 * `alloggi()` e `vitti()`, altrimenti un canone cambiato dal master vale in
 * una schermata e non nell'altra.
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

/** Il nome da mostrare: chiave di lingua per il manuale, testo per l'homebrew. */
export function labelHousing(def) {
  if (!def) return "";
  return def.label ? game.i18n.localize(def.label) : (def.name || "—");
}

function tableHousing(base, keyCost, list) {
  const extra = housingExtra();
  const fuse = {};

  for (const [key, def] of Object.entries(base)) {
    const scostamento = Number(extra.fees?.[key]);
    fuse[key] = {
      ...def,
      [keyCost]: Number.isFinite(scostamento) ? Math.max(0, scostamento) : def[keyCost],
      // Il canone di serie serve alla console, per dire cosa e' stato cambiato.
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

/** Il Corporativo ha casa e vitto pagati dall'azienda. */
const NAMES_CORPORATE = /corporate|corporativo|corpo\b/i;

export function eCorporate(actor) {
  if (actor?.getFlag(MODULE, "corporate")) return true;
  if (!game.settings.get(MODULE, "corpFree")) return false;
  return (actor?.items ?? []).some(i =>
    i.type === "role" && NAMES_CORPORATE.test(i.name ?? ""));
}

export function statusHousing(actor) {
  const status = actor?.getFlag(MODULE, "housing") ?? {};
  const corp = eCorporate(actor);
  const tableLodgings = lodgings();
  const tableFoods = foods();

  const lodging = tableLodgings[status.lodging] ? status.lodging
    : (corp ? "conaptCorp" : "conapt");
  const food = tableFoods[status.food] ? status.food : "generic";

  const feeFull = corp ? 0 : tableLodgings[lodging].fee;
  const foodFull = corp ? 0 : tableFoods[food].cost;

  // Il QG della squadra: la Riduzione vale per chi ci vive, il Sostegno
  // Morale per tutti. Senza accesso al QG, nessuno dei due.
  const qg = statusHq();
  const force = hqInForce(qg);
  const inHq = !!status.inHq;
  const fee = force && inHq && "reduction" in qg.upgrades
    ? feeRidotto(feeFull, tableLodgings) : feeFull;
  const foodCost = force && "morale" in qg.upgrades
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
    // Quanti mesi il master ha segnato come non pagati.
    arrears: Number(status.arrears) || 0,
    lastPayment: status.lastPayment ?? null
  };
}
