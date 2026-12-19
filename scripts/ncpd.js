/**
 * Il casellario dell'NCPD: lo scrive solo il GM.
 * Fino alla 0.20 stava in rete.js.
 */

import {
  MODULE
} from "./common.js";

/* --- NCPD: lo schedario del GM ---------------------------------------- */

/**
 * Il casellario e' un'impostazione di mondo, non un compendio: ci scrive solo
 * il GM, lo legge chiunque abbia l'App. Chi non e' schedato non risulta —
 * l'App non inventa niente, e' il GM a decidere chi ci finisce dentro.
 */
export function records() {
  const data = game.settings.get(MODULE, "ncpdRecords");
  return Array.isArray(data?.entries) ? data.entries : [];
}

export async function writeRecords(entries) {
  return game.settings.set(MODULE, "ncpdRecords", { entries });
}
