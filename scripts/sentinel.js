/**
 * Netwatch Sentinel.
 * Fino alla 0.20 stava in meccaniche.js.
 */

import {
  MODULO
} from "./comune.js";

/* --- Netwatch Sentinel ----------------------------------------------- */

/**
 * I VD per hackerare un Agent, dal DLC. Cambiano con la qualita' del
 * dispositivo, e cambiano ancora se l'hacker ce l'ha in mano invece che a
 * venti metri: l'accesso diretto non ha bisogno del Breacher.
 */
export const QUALITA_AGENT = {
  bassa: { etichetta: "CPRX.QualitaBassa", vdRemoto: 17, vdDiretto: 15 },
  standard: { etichetta: "CPRX.QualitaStandard", vdRemoto: 21, vdDiretto: 17 },
  alta: { etichetta: "CPRX.QualitaAlta", vdRemoto: 24, vdDiretto: 21 }
};

/** Il riavvio del manuale: cinque minuti, e ogni comando installato salta. */
export const SENTINEL_RIAVVIO = 300;

/** Come si chiama Elettronica e Sicurezza sulla scheda, in ogni lingua. */
export const NOMI_ELETTRONICA = /electronics|security tech|elettronica|sicurezza|elektronik/i;

export function statoSentinel(attore) {
  const stato = attore.getFlag(MODULO, "sentinel") ?? {};
  return {
    qualita: QUALITA_AGENT[stato.qualita] ? stato.qualita : "standard",
    riavvio: Number(stato.riavvio) || null,
    registro: Array.isArray(stato.registro) ? stato.registro : []
  };
}
