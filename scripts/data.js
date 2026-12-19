/**
 * L'accesso ai dati sull'attore e le App possedute e installate.
 * Fino alla 0.20 stava in meccaniche.js.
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
 * Le tre App gratuite della Ziggurat sono di serie: ci sono su ogni Agent,
 * non si comprano e non si disinstallano. Non sono un elenco a parte —
 * stanno in `APP_ACQUISTABILI` come le altre, con `diSerie: true` — perche'
 * un'App definita in due posti e' un'App che prima o poi diverge.
 *
 * Il posto dove la regola vale davvero e' qui: possedute e installate le
 * riportano sempre, quindi la griglia della home, il dock e lo Store le
 * vedono senza sapere niente di tutto questo.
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

