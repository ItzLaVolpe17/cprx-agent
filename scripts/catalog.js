/**
 * The Shop catalog.
 * Until 0.20 it lived in meccaniche.js.
 */

import {
  MODULE
} from "./common.js";

/* ------------------------------------------------------------------ */
/* The Shop catalog                                                     */
/* Every item compendium in a single list. Indexing is slow, so it is   */
/* done once per session: api.emptyCatalog() redoes it.                 */
/*                                                                      */
/* ------------------------------------------------------------------ */

const TYPES_EXCLUDED = new Set(["skill", "role", "criticalInjury", "critical-injury"]);

export const ORDER_TYPES = [
  "gear", "cyberware", "weapon", "ammo", "armor", "clothing",
  "cyberdeck", "program", "vehicle", "drug", "itemUpgrade"
];

/**
 * Possible subcategory axes. I do not know which one the system uses for
 * each type, so all are indexed and the one that produces the most
 * distinct groups inside the open category is chosen afterwards.
 */
const FIELDS_SUBCATEGORY = [
  "system.type", "system.category", "system.subtype",
  "system.slotType", "system.weaponType", "system.class", "system.gearType"
];

/**
 * For the types we know, the right axis is written here, with no guessing.
 * It was needed: a handful of cyberware are also weapons and carry a
 * `weaponType`, which alone produces more distinct values than
 * `system.type` — and the heuristic ended up splitting Cyberware into
 * "Grenade Launcher" and "Heavy Melee".
 */
const FIELDS_FAVORITES = {
  weapon: "system.weaponType",
  cyberware: "system.type",
  program: "system.class",
  armor: "system.type",
  gear: "system.category",
  clothing: "system.type",
  vehicle: "system.category"
};

/**
 * The axis to split a category on. The map is looked at first, then it
 * falls back to the field that **covers the most items** — not the one with
 * the most distinct values: a field that holds for ten pieces out of three
 * hundred can have ten different values and win all the same, and that is
 * exactly how the weapons ended up inside cyberware.
 */
export function axisForCategory(category, articles) {
  const covers = (field) => articles.filter(a => a.under?.[field]).length;
  const distinct = (field) => new Set(articles.map(a => a.under?.[field]).filter(Boolean)).size;

  const favorite = FIELDS_FAVORITES[category];
  if (favorite && distinct(favorite) > 1 && covers(favorite) >= articles.length * 0.5) {
    return favorite;
  }

  let chosen = null;
  let bestCover = 0;
  let bestGroups = 0;

  for (const field of FIELDS_SUBCATEGORY) {
    const c = covers(field);
    const g = distinct(field);
    // An axis that splits into a single group splits nothing, and one that
    // leaves out more than half the category only confuses.
    if (g <= 1 || c < articles.length * 0.5) continue;
    if (c > bestCover || (c === bestCover && g > bestGroups)) {
      bestCover = c;
      bestGroups = g;
      chosen = field;
    }
  }
  return chosen;
}

const PATHS_PRICE = ["system.price.market", "system.price.value", "system.price", "system.cost"];

export function priceOf(entry) {
  for (const keyPath of PATHS_PRICE) {
    const v = Number(foundry.utils.getProperty(entry, keyPath));
    if (Number.isFinite(v) && v > 0) return v;
  }
  return null;
}

/**
 * The Extra Compendia redo **every** system item in Italian: the Core
 * Rulebook in `cprx-base-*` (one clone for each entry of `core_*`), the DLCs
 * in compendia by category. With both on, the Shop showed every pistol two
 * or three times, one in English translated by babele and one in Italian.
 * If the module is there, by default its compendia are kept and the
 * system's are left out; whoever wants another selection writes the
 * compendia by hand in the setting, and that always wins.
 */
const COMPENDIUMS_EXTRA = "cprx-compendi";

/**
 * From 0.93 (Foundry v13) the system keeps only the Core Rulebook, and Black
 * Chrome and the DLCs live in a module of the same team. Without it the Shop
 * shows the Core items only.
 */
const DLC_OF_SYSTEM = "cyberpunk-red-dlc";

function redoneByCompendiExtra(pack) {
  if (!game.modules.get(COMPENDIUMS_EXTRA)?.active) return false;
  return pack.metadata.packageName === game.system.id
    || pack.metadata.packageName === DLC_OF_SYSTEM;
}

let CATALOG = null;
let CATALOG_IN_PROGRESS = null;
// How many compendia have been read: the Shop shows it while it waits,
// and sixty compendia without a moving number look like a frozen
// phone.
let CATALOG_PROGRESS = { done: 0, totals: 0 };

async function buildCatalog() {
  const filter = (game.settings.get(MODULE, "compendiumsShop") ?? "")
    .split(",").map(x => x.trim()).filter(Boolean);

  const packs = game.packs.filter(p =>
    p.documentName === "Item" && (filter.length === 0
      ? !redoneByCompendiExtra(p)
      : filter.includes(p.metadata.id)));

  const articles = [];
  CATALOG_PROGRESS = { done: 0, totals: packs.length };

  for (const pack of packs) {
    CATALOG_PROGRESS.done += 1;
    let index;
    try {
      index = await pack.getIndex({
        fields: ["system.price", "system.cost", "type", ...FIELDS_SUBCATEGORY]
      });
    } catch (error) {
      console.warn(`cprx-agent | compendium not readable: ${pack.metadata.id}`, error);
      continue;
    }

    for (const entry of index.contents) {
      const type = entry.type ?? "other";
      if (TYPES_EXCLUDED.has(type)) continue;

      const under = {};
      for (const field of FIELDS_SUBCATEGORY) {
        const v = foundry.utils.getProperty(entry, field);
        if (typeof v === "string" && v.trim()) under[field] = v.trim();
      }

      articles.push({
        uuid: `Compendium.${pack.metadata.id}.${entry._id}`,
        name: entry.name,
        image: entry.img,
        type,
        source: pack.metadata.label ?? pack.metadata.id,
        price: priceOf(entry),
        availability: foundry.utils.getProperty(entry, "system.price.category") ?? "",
        under
      });
    }
  }

  return articles;
}

/**
 * The catalog, built once. Whoever asks while it is being built gets the
 * same promise: the preload and an open Shop at the same moment do not
 * index twice.
 *
 * If the whole build fails (not a single compendium: those are skipped)
 * it goes back to nothing, and the next request retries — a rejected
 * promise kept in memory would have closed the Shop for the session.
 */
export async function catalog() {
  if (CATALOG) return CATALOG;
  if (!CATALOG_IN_PROGRESS) {
    const round = buildCatalog()
      .then(a => {
        if (CATALOG_IN_PROGRESS === round) CATALOG = a;
        return a;
      })
      .catch(error => {
        console.error("cprx-agent | Shop catalogue not built:", error);
        return [];
      })
      .finally(() => {
        if (CATALOG_IN_PROGRESS === round) CATALOG_IN_PROGRESS = null;
      });
    CATALOG_IN_PROGRESS = round;
  }
  return CATALOG_IN_PROGRESS;
}

/** The catalog if it is ready, otherwise `null`: it waits for nothing. */
export function catalogReady() {
  return CATALOG;
}

/** How far the build is: `{ done, totals }` compendia. */
export function progressCatalog() {
  return { ...CATALOG_PROGRESS };
}

/**
 * The preload: the catalog is built in the background shortly after
 * startup, so the Shop's first opening does not wait. It runs only for
 * whoever can open the Shop — a GM, or a player with an Agent in their
 * pocket — and never twice.
 */
export function preloadCatalog() {
  if (CATALOG || CATALOG_IN_PROGRESS) return;
  catalog();
}

export function emptyCatalog() {
  CATALOG = null;
  CATALOG_IN_PROGRESS = null;
  CATALOG_PROGRESS = { done: 0, totals: 0 };
}

export function labelType(type) {
  const key = `CPRX.Type.${type}`;
  const translated = game.i18n.localize(key);
  return translated === key ? type : translated;
}

/** Makes a value like "cyberEye" or "medium_pistol" readable. */
export function readable(raw) {
  return String(raw)
    .replace(/[_-]+/g, " ")
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^./, c => c.toUpperCase());
}
