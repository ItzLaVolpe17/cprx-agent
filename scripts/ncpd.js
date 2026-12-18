/**
 * Il casellario dell'NCPD: lo scrive solo il GM.
 * Fino alla 0.20 stava in rete.js.
 */

import {
  MODULO
} from "./common.js";

/* --- NCPD: lo schedario del GM ---------------------------------------- */

/**
 * Il casellario e' un'impostazione di mondo, non un compendio: ci scrive solo
 * il GM, lo legge chiunque abbia l'App. Chi non e' schedato non risulta —
 * l'App non inventa niente, e' il GM a decidere chi ci finisce dentro.
 */
export function schedario() {
  const dati = game.settings.get(MODULO, "ncpdSchedario");
  return Array.isArray(dati?.voci) ? dati.voci : [];
}

export async function scriviSchedario(voci) {
  return game.settings.set(MODULO, "ncpdSchedario", { voci });
}
