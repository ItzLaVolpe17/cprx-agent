/**
 * The NCPD records: only the GM writes them.
 * Until 0.20 it lived in rete.js.
 */

import {
  MODULE
} from "./common.js";

/* --- NCPD: the GM's records ------------------------------------------- */

/**
 * The records are a world setting, not a compendium: only the GM writes
 * them, anyone with the App reads them. Whoever is not on file does not
 * show up — the App invents nothing, the GM decides who ends up in there.
 */
export function records() {
  const data = game.settings.get(MODULE, "ncpdRecords");
  return Array.isArray(data?.entries) ? data.entries : [];
}

export async function writeRecords(entries) {
  return game.settings.set(MODULE, "ncpdRecords", { entries });
}
