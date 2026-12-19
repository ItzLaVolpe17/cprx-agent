/**
 * Netwatch Sentinel.
 * Until 0.20 it lived in meccaniche.js.
 */

import {
  MODULE
} from "./common.js";

/* --- Netwatch Sentinel ----------------------------------------------- */

/**
 * The DVs to hack an Agent, from the DLC. They change with the device's
 * quality, and change again if the hacker holds it in hand instead of being
 * twenty meters away: direct access does not need the Breacher.
 */
export const QUALITY_AGENT = {
  low: { label: "CPRX.QualityLow", dvRemote: 17, dvDirect: 15 },
  standard: { label: "CPRX.QualityStandard", dvRemote: 21, dvDirect: 17 },
  high: { label: "CPRX.QualityHigh", dvRemote: 24, dvDirect: 21 }
};

/** The rulebook's reboot: five minutes, and every installed command is dropped. */
export const SENTINEL_REBOOT = 300;

/** What Electronics/Security Tech is called on the sheet, in every language. */
export const NAMES_ELECTRONICS = /electronics|security tech|elettronica|sicurezza|elektronik/i;

export function statusSentinel(actor) {
  const status = actor.getFlag(MODULE, "sentinel") ?? {};
  return {
    quality: QUALITY_AGENT[status.quality] ? status.quality : "standard",
    reboot: Number(status.reboot) || null,
    log: Array.isArray(status.log) ? status.log : []
  };
}
