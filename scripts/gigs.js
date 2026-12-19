/**
 * Gli incarichi del master.
 * Fino alla 0.20 stava in personaggio.js.
 */

import {
  MODULE
} from "./common.js";
import {
  listPlayers
} from "./network.js";

/**
 * Gli incarichi del master. Stanno in un archivio di mondo e non sulle
 * schede, come il calendario: un incarico «per tutti» e' uno, e quando il
 * master lo chiude si chiude sul telefono di tutti — copiato su sei schede
 * sarebbero sei incarichi da tenere allineati. `per` vale `"*"` (tutto il
 * tavolo) o l'id di un attore (un incarico personale).
 *
 * Gli incarichi che un giocatore si scrive da solo restano nel flag
 * `lavori` della sua scheda: sono appunti suoi, e il master non li tocca.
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

/** A chi arriva un incarico: tutto il tavolo, o la scheda a cui e' dato. */
export function recipientsGig(entry) {
  if (entry.for === "*") return listPlayers();
  const actor = game.actors.get(entry.for);
  return actor ? [actor] : [];
}

export function labelStatusGig(status) {
  const s = GIG_STATES.includes(status) ? status : "proposed";
  return game.i18n.localize(`CPRX.Status${s.charAt(0).toUpperCase()}${s.slice(1)}`);
}
