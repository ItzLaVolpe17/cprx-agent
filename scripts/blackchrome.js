/**
 * The Black Chrome Apps with a state: 4Tify, MedScan, Ziggurat.
 * Until 0.20 it lived in meccaniche.js.
 */

import {
  MODULE
} from "./common.js";

/* --- 4Tify ----------------------------------------------------------- */

export const FORTIFY_SCAN = 300;

export function statusFortify(actor) {
  const status = actor.getFlag(MODULE, "fortify");
  return status?.target ? status : null;
}

/* --- MedScan --------------------------------------------------------- */

/**
 * MedScan, from the rulebook: 100 E$ for an hour of a specialist on the
 * line, +1 to First Aid and Paramedic checks to Stabilize or perform a
 * Quick Fix; 500 E$ for four hours, +1 to Surgery or Medical Tech — the
 * time a treatment, an installation, a bodysculpt or an operation takes.
 *
 * `uses` is the language key that names the skills the consultation helps
 * with: it applies to those and no other, and that is what the App must say
 * plainly instead of just showing a timer.
 */
export const MEDSCAN_LEVELS = {
  ready: {
    price: 100, hours: 1, bonus: 1,
    label: "CPRX.MedscanReady",
    uses: "CPRX.MedscanUsesReady",
    // The keys come from the system, not from a guess: see EFFECTS.
    changes: [
      { key: "bonuses.firstAid", mode: 2, value: "1", priority: null },
      { key: "bonuses.paramedic", mode: 2, value: "1", priority: null }
    ]
  },
  surgery: {
    price: 500, hours: 4, bonus: 1,
    label: "CPRX.MedscanSurgery",
    uses: "CPRX.MedscanUsesSurgery",
    changes: [
      { key: "bonuses.surgery", mode: 2, value: "1", priority: null },
      { key: "bonuses.medicalTechSkill", mode: 2, value: "1", priority: null }
    ]
  }
};

export function statusMedscan(actor) {
  const status = actor.getFlag(MODULE, "medscan");
  if (!status?.until) return null;
  return { ...status, expired: (game.time?.worldTime ?? 0) >= status.until };
}

/**
 * A Trauma Team Executive subscriber uses the App without paying. The
 * rulebook warns that abusing it can cost the subscription: that is a table
 * matter, not a code one — the App simply does not ask for money.
 */
export function subscriberTrauma(actor) {
  if (actor?.getFlag(MODULE, "traumaExec")) return true;
  return (actor?.items ?? []).some(i =>
    /trauma team/i.test(i.name ?? "") && /exec/i.test(i.name ?? ""));
}

/* --- Ziggurat -------------------------------------------------------- */

export const NAMES_EXPERT_LOCALE = /local expert|esperto locale|conoscenza locale/i;
// Black Chrome, p. 14: +1 to Local Expert checks on the districts and
// communities of the covered city. It was +2, which is not in the rulebook.
export const ZIGGURAT_BONUS = 1;

export function statusZiggurat(actor) {
  const status = actor.getFlag(MODULE, "ziggurat");
  return status?.city ? status : null;
}

/**
 * The rulebook's City Database: "a one-stop shop for information on a
 * city, from restaurants to concerts to sex work". So not just a bonus —
 * a real list, which the master fills in from the console and whoever has
 * the App consults.
 *
 * It is a world setting for the same reason as the NCPD records: it
 * belongs to no character, and holds for the whole table.
 */
export const ZIGGURAT_CATEGORIES = {
  venues: "CPRX.ZigCatVenues",
  events: "CPRX.ZigCatEvents",
  services: "CPRX.ZigCatServices",
  people: "CPRX.ZigCatPeople",
  zones: "CPRX.ZigCatZones"
};

export function zigguratDb() {
  const data = game.settings.get(MODULE, "zigguratDb");
  return Array.isArray(data?.entries) ? data.entries : [];
}

export async function writeZigguratDb(entries) {
  return game.settings.set(MODULE, "zigguratDb", { entries });
}
