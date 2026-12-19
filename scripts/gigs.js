/**
 * The GM's gigs.
 * Until 0.20 it lived in personaggio.js.
 */

import {
  MODULE
} from "./common.js";
import {
  listPlayers
} from "./network.js";

/**
 * The GM's gigs. They live in a world archive and not on the sheets, like
 * the calendar: a gig «for everyone» is one gig, and when the GM closes it
 * it closes on everyone's phone — copied onto six sheets it would be six
 * gigs to keep in step. `for` is `"*"` (the whole table) or an actor's id
 * (a personal gig).
 *
 * The gigs a player writes for themselves stay in the `jobs` flag of their
 * sheet: they are their own notes, and the GM does not touch them.
 */
export const GIG_STATES = ["proposed", "progress", "done", "failed"];

export function gigsEntries() {
  const data = game.settings.get(MODULE, "gigs");
  return Array.isArray(data) ? data : [];
}

export function gigsFor(actor) {
  if (!actor) return [];
  return gigsEntries().filter(v => v.for === "*" || v.for === actor.id);
}

export async function writeGigs(entries) {
  return game.settings.set(MODULE, "gigs", entries);
}

/** Who a gig reaches: the whole table, or the sheet it is given to. */
export function recipientsGig(entry) {
  if (entry.for === "*") return listPlayers();
  const actor = game.actors.get(entry.for);
  return actor ? [actor] : [];
}

export function labelStatusGig(status) {
  const s = GIG_STATES.includes(status) ? status : "proposed";
  return game.i18n.localize(`CPRX.Status${s.charAt(0).toUpperCase()}${s.slice(1)}`);
}
