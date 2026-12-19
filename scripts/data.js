/**
 * Access to the data on the actor, and the owned and installed Apps.
 * Until 0.20 it lived in meccaniche.js.
 */

import {
  APP_PURCHASABLE, MODULE
} from "./common.js";

/* ------------------------------------------------------------------ */
/* Accesso ai dati sull'attore                                          */
/* ------------------------------------------------------------------ */

export function readEntries(actor, app) {
  const data = actor.getFlag(MODULE, app);
  return Array.isArray(data) ? data : [];
}

export async function writeEntries(actor, app, entries) {
  return actor.setFlag(MODULE, app, entries);
}

/**
 * The three free Ziggurat Apps are built in: they are on every Agent,
 * cannot be bought and cannot be uninstalled. They are not a separate list —
 * they sit in `APP_PURCHASABLE` like the others, with `ofDefault: true` —
 * because an App defined in two places is an App that sooner or later
 * diverges.
 *
 * The place where the rule really holds is here: owned and installed always
 * return them, so the home grid, the dock and the Store see them without
 * knowing anything about this.
 */
export const APP_OF_DEFAULT = Object.entries(APP_PURCHASABLE)
  .filter(([, def]) => def.ofDefault)
  .map(([key]) => key);

export function appOwned(actor) {
  const d = actor.getFlag(MODULE, "appOwned");
  return [...new Set([...APP_OF_DEFAULT, ...(Array.isArray(d) ? d : [])])];
}

export function appInstalled(actor) {
  const d = actor.getFlag(MODULE, "appInstalled");
  return [...new Set([...APP_OF_DEFAULT, ...(Array.isArray(d) ? d : [])])];
}

