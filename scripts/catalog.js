/**
 * Il catalogo della Vetrina.
 * Fino alla 0.20 stava in meccaniche.js.
 */

import {
  MODULE
} from "./common.js";

/* ------------------------------------------------------------------ */
/* Catalogo della Vetrina                                               */
/* Tutti i compendi di oggetti in un elenco solo. L'indicizzazione e'    */
/* lenta, quindi si fa una volta per sessione: api.svuotaCatalogo() la   */
/* rifa'.                                                                */
/* ------------------------------------------------------------------ */

const TYPES_EXCLUDED = new Set(["skill", "role", "criticalInjury", "critical-injury"]);

export const ORDER_TYPES = [
  "gear", "cyberware", "weapon", "ammo", "armor", "clothing",
  "cyberdeck", "program", "vehicle", "drug", "itemUpgrade"
];

/**
 * Possibili assi di sottocategoria. Non so quale usi il sistema per ogni
 * tipo, quindi si indicizzano tutti e si sceglie a posteriori quello che
 * produce piu' gruppi distinti dentro la categoria aperta.
 */
const FIELDS_SUBCATEGORY = [
  "system.type", "system.category", "system.subtype",
  "system.slotType", "system.weaponType", "system.class", "system.gearType"
];

/**
 * Per i tipi che conosciamo l'asse giusto e' scritto qui, e non si tira a
 * indovinare. Serviva: un pugno di cyberware sono anche armi e portano un
 * `weaponType`, che da solo produce piu' valori distinti di `system.type` —
 * e l'euristica finiva per dividere il Cyberware in "Lanciagranate" e
 * "Corpo a corpo pesante".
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
 * L'asse su cui dividere una categoria. Si guarda prima la mappa, poi si
 * ripiega sul campo che **copre piu' articoli** — non su quello con piu'
 * valori distinti: un campo che vale per dieci pezzi su trecento puo'
 * avere dieci valori diversi e vincere lo stesso, ed e' esattamente come
 * le armi finivano dentro il cyberware.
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
    // Un asse che divide in un gruppo solo non divide niente, e uno che
    // lascia fuori piu' di meta' della categoria confonde e basta.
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
 * I Compendi Extra rifanno in italiano **tutti** gli oggetti del sistema: il
 * Manuale Base nei `cprx-base-*` (un clone per ogni voce dei `core_*`), i DLC
 * nei compendi per categoria. Con tutti e due attivi la Vetrina mostrava ogni
 * pistola due o tre volte, una in inglese tradotta da babele e una in
 * italiano. Se il modulo c'e', di serie si tengono i suoi e si lasciano fuori
 * quelli del sistema; chi vuole un altro giro scrive i compendi a mano
 * nell'impostazione, e quella vince sempre.
 */
const COMPENDIUMS_EXTRA = "cprx-compendiums";

function redoneGiveCompendiumsExtra(pack) {
  if (!game.modules.get(COMPENDIUMS_EXTRA)?.active) return false;
  return pack.metadata.packageType === "system"
    && pack.metadata.packageName === game.system.id;
}

let CATALOG = null;
let CATALOG_IN_PROGRESS = null;
// Quanti compendi sono gia' stati letti: la Vetrina lo mostra mentre aspetta,
// e sessanta compendi senza un numero che si muove sembrano un telefono
// piantato.
let CATALOG_PROGRESS = { done: 0, totals: 0 };

async function buildCatalog() {
  const filter = (game.settings.get(MODULE, "compendiumsShop") ?? "")
    .split(",").map(x => x.trim()).filter(Boolean);

  const packs = game.packs.filter(p =>
    p.documentName === "Item" && (filter.length === 0
      ? !redoneGiveCompendiumsExtra(p)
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
      console.warn(`cprx-agent | compendio non leggibile: ${pack.metadata.id}`, error);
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
 * Il catalogo, costruito una volta sola. Chi lo chiede mentre si sta
 * costruendo riceve la stessa promessa: la precarica e la Vetrina aperta
 * nello stesso momento non indicizzano due volte.
 *
 * Se la costruzione fallisce tutta (non un compendio: quelli si saltano)
 * si torna a niente, e la prossima richiesta riprova — una promessa
 * rifiutata tenuta in memoria avrebbe chiuso la Vetrina per la sessione.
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
        console.error("cprx-agent | catalogo della Vetrina non costruito:", error);
        return [];
      })
      .finally(() => {
        if (CATALOG_IN_PROGRESS === round) CATALOG_IN_PROGRESS = null;
      });
    CATALOG_IN_PROGRESS = round;
  }
  return CATALOG_IN_PROGRESS;
}

/** Il catalogo se e' gia' pronto, altrimenti `null`: non aspetta niente. */
export function catalogReady() {
  return CATALOG;
}

/** A che punto e' la costruzione: `{ fatti, totali }` compendi. */
export function progressCatalog() {
  return { ...CATALOG_PROGRESS };
}

/**
 * La precarica: il catalogo si costruisce in sottofondo poco dopo
 * l'avvio, cosi' la prima apertura della Vetrina non aspetta. Gira solo
 * per chi la Vetrina la puo' aprire — un GM, o un giocatore con un Agent
 * in tasca — e mai due volte.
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

/** Rende leggibile un valore come "cyberEye" o "medium_pistol". */
export function readable(raw) {
  return String(raw)
    .replace(/[_-]+/g, " ")
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^./, c => c.toUpperCase());
}
