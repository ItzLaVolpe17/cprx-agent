/**
 * Corp Link: the Corporations, the badge, the company archive.
 * Until 0.20 it lived in personaggio.js.
 */

import {
  APP_PURCHASABLE, MODULE
} from "./common.js";

/* --- Corp Link -------------------------------------------------------- */

/**
 * The rulebook's Corporations. What sits here is their profile —
 * headquarters, who runs it, how many people work there — and it is
 * setting data, not mechanics: nobody does any maths on it.
 *
 * Proper names and figures are in plain text because they are not
 * translated. Anything that is a phrase — sector, offices, notes — goes
 * through a language key, otherwise an English table ends up with
 * «SICUREZZA CORPORATIVA» on screen.
 *
 * The color is not arbitrary: it is the one the Corporation has in the
 * prototype, and it becomes the header tint when the App is open.
 */
export const CORPORATIONS = {
  arasaka: {
    name: "Arasaka", glyph: "亜", color: "#e03b3b",
    executive: "Hanako Arasaka", employees: "1 000 000"
  },
  militech: {
    name: "Militech International", glyph: "▼", color: "#4a7fe0",
    executive: "Donald Lundee", employees: "350 000 + 700 000"
  },
  biotechnica: {
    name: "Biotechnica", glyph: "❦", color: "#6ee7a8",
    executive: "Nicolò Loggagia", employees: "36 256"
  },
  traumateam: {
    name: "Trauma Team", glyph: "✚", color: "#ff2e6e",
    executive: "Carrie Lachanan · Bob Jones", employees: "15 000"
  },
  petrochem: {
    name: "Petrochem", glyph: "◆", color: "#ffb02e",
    executive: "Angus Youngblood", employees: "338 000"
  },
  sovoil: {
    name: "SovOil", glyph: "★", color: "#d8564f",
    executive: "Comitato Centrale", employees: "245 000"
  },
  continental: {
    name: "Continental Brands", glyph: "◗", color: "#e07a3b",
    executive: "Olivia Forsythe", employees: "147 000"
  },
  dangergal: {
    name: "Danger Gal", glyph: "◈", color: "#c98cff",
    executive: "Michiko Sanderson", employees: "1 800"
  },
  rocklin: {
    name: "Rocklin Augmentics", glyph: "R", color: "#8ec5ff",
    executive: "Jacinda Hidalgo", employees: "125 000"
  },
  network54: {
    name: "Network 54", glyph: "◉", color: "#b06ee7",
    executive: "Michelle Dreyer", employees: "62 000"
  }
};

/** The colors to pick from for whoever invents a Corporation of their own. */
export const COLORS_CORP = ["#e03b3b", "#4a7fe0", "#6ee7a8", "#ffb02e", "#c98cff", "#8fa8c8"];

/**
 * The five default areas. **They are not the archive**: they are what shows
 * until the GM has written an access entry of their own for that
 * Corporation. An App that opens empty does not say what it is, and a GM
 * who has to write five rows before showing anything will not use it.
 *
 * The level is the threshold: an area is open if the badge reaches it. The
 * same goes for areas the GM writes — the GM decides which they are and at
 * what level, the module does the comparison.
 */
export const AREAS_CORP = [
  { key: "lobby", level: 1 },
  { key: "offices", level: 2 },
  { key: "operations", level: 3 },
  { key: "archive", level: 4 },
  { key: "helipad", level: 5 }
];

/**
 * What the GM can write in the Corp Link archive. Three kinds, one
 * archive: they are all things the company tells its employees, and keeping
 * them in three different settings meant the same code three times.
 */
export const CORP_TYPES = {
  notice: { label: "CPRX.CorpBoard" },
  access: { label: "CPRX.CorpAccesses" },
  gig: { label: "CPRX.CorpGigs" }
};

export const LEVEL_CORP_MAX = 5;

/** The badge number: fake like the serial, and stable for the same reason. */
function badgeCorp(actor) {
  const id = actor?.id ?? "";
  let n = 0;
  for (let i = 0; i < id.length; i++) n = (n * 29 + id.charCodeAt(i)) % 1000;
  const letter = String.fromCharCode(65 + (n % 26));
  return `${String(n).padStart(3, "0")}-${letter}`;
}

/**
 * Which Corporation you answer to. It lives in the `corp` flag, and can be
 * one from the rulebook (`key`) or one invented at the table (`name` and
 * `color` written by hand): `statusCorp()` resolves the two cases, and no
 * caller needs to know which one it holds — the same rule as housings and
 * foods.
 *
 * `enabled` is not written by the player: a badge is suspended by the
 * company, and at the table the company is the GM. It is turned off from
 * the console.
 */
export function statusCorp(actor) {
  const data = actor?.getFlag(MODULE, "corp") ?? {};
  const def = CORPORATIONS[data.key] ?? null;
  const level = Math.min(LEVEL_CORP_MAX,
    Math.max(1, Math.floor(Number(data.level) || 2)));

  return {
    choice: !!(def || (data.name ?? "").trim()),
    key: def ? data.key : "",
    homebrew: !def && !!(data.name ?? "").trim(),
    name: def ? def.name : (data.name ?? "").trim(),
    glyph: def ? def.glyph : ((data.name ?? "").trim().charAt(0).toUpperCase() || "?"),
    color: def ? def.color : (data.color || COLORS_CORP[0]),
    sector: def ? game.i18n.localize(`CPRX.Corp_${data.key}_Sector`)
      : game.i18n.localize("CPRX.CorpIndependent"),
    hq: def ? game.i18n.localize(`CPRX.Corp_${data.key}_Hq`) : "",
    offices: def ? game.i18n.localize(`CPRX.Corp_${data.key}_Offices`) : "",
    notes: def ? game.i18n.localize(`CPRX.Corp_${data.key}_Notes`) : "",
    executive: def ? def.executive : "",
    employees: def ? def.employees : "",
    level,
    badge: badgeCorp(actor),
    enabled: data.enabled !== false
  };
}

/**
 * The company archive: notices, accesses and gigs the company puts in
 * front of its employees.
 *
 * It is a world setting and not a flag, for the same reason as the NCPD
 * records and the Urban Database: it belongs to no character. **Only the
 * GM writes to it**, from the console; the App only reads, and indeed there
 * is not a single write button in it.
 *
 * An entry with `corp: "*"` applies to every Corporation — a NET notice
 * that concerns anyone with a badge.
 *
 *   { id, corp, type, title, text, tag, level, amount, when }
 *
 * `level` is read only by an access (it is the badge threshold), `amount`
 * only by a gig. One key too many on an entry that does not use it costs
 * less than three archives to keep in step.
 */
export function corpArchive(key = null, type = null) {
  const data = game.settings.get(MODULE, "corpArchive");
  let entries = Array.isArray(data) ? data : [];

  if (key !== null) entries = entries.filter(v => v.corp === "*" || v.corp === key);
  if (type !== null) entries = entries.filter(v => (v.type ?? "notice") === type);

  return entries.slice().sort((a, b) => (b.when ?? 0) - (a.when ?? 0));
}

export async function writeCorpArchive(entries) {
  return game.settings.set(MODULE, "corpArchive", entries);
}

/**
 * What an App is called **on that phone**. For all of them it is the
 * product name; for Corp Link it is the Corporation you work for, because
 * on an Arasaka employee's phone the icon says «Arasaka».
 *
 * It lives in one place: the grid, the header and the App Store go through
 * here, and the only one left with the product name is the catalogue —
 * there you are looking at what you download, not at what you have.
 */
export function nameAppFor(actor, key) {
  const def = APP_PURCHASABLE[key];
  if (!def) return "";
  if (key !== "corp") return def.name;

  const corp = statusCorp(actor);
  return corp.choice ? corp.name : def.name;
}
