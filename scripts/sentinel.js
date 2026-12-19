/**
 * Netwatch Sentinel.
 * Fino alla 0.20 stava in meccaniche.js.
 */

import {
  MODULE
} from "./common.js";

/* --- Netwatch Sentinel ----------------------------------------------- */

/**
 * I VD per hackerare un Agent, dal DLC. Cambiano con la qualita' del
 * dispositivo, e cambiano ancora se l'hacker ce l'ha in mano invece che a
 * venti metri: l'accesso diretto non ha bisogno del Breacher.
 */
export const QUALITY_AGENT = {
  low: { label: "CPRX.QualityLow", dvRemote: 17, dvDirect: 15 },
  standard: { label: "CPRX.QualityStandard", dvRemote: 21, dvDirect: 17 },
  high: { label: "CPRX.QualityHigh", dvRemote: 24, dvDirect: 21 }
};

/** Il riavvio del manuale: cinque minuti, e ogni comando installato salta. */
export const SENTINEL_REBOOT = 300;

/** Come si chiama Elettronica e Sicurezza sulla scheda, in ogni lingua. */
export const NAMES_ELETTRONICA = /electronics|security tech|elettronica|sicurezza|elektronik/i;

export function statusSentinel(actor) {
  const status = actor.getFlag(MODULE, "sentinel") ?? {};
  return {
    quality: QUALITY_AGENT[status.quality] ? status.quality : "standard",
    reboot: Number(status.reboot) || null,
    log: Array.isArray(status.log) ? status.log : []
  };
}
