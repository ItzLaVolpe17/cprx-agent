/**
 * L'accesso ai dati sull'attore e le App possedute e installate.
 * Fino alla 0.20 stava in meccaniche.js.
 */

import {
  APP_ACQUISTABILI, MODULO
} from "./common.js";

/* ------------------------------------------------------------------ */
/* Accesso ai dati sull'attore                                          */
/* ------------------------------------------------------------------ */

export function leggiVoci(attore, app) {
  const dati = attore.getFlag(MODULO, app);
  return Array.isArray(dati) ? dati : [];
}

export async function scriviVoci(attore, app, voci) {
  return attore.setFlag(MODULO, app, voci);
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
export const APP_DI_SERIE = Object.entries(APP_ACQUISTABILI)
  .filter(([, def]) => def.diSerie)
  .map(([chiave]) => chiave);

export function appPossedute(attore) {
  const d = attore.getFlag(MODULO, "appPossedute");
  return [...new Set([...APP_DI_SERIE, ...(Array.isArray(d) ? d : [])])];
}

export function appInstallate(attore) {
  const d = attore.getFlag(MODULO, "appInstallate");
  return [...new Set([...APP_DI_SERIE, ...(Array.isArray(d) ? d : [])])];
}

