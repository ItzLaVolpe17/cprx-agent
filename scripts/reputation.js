/**
 * La reputazione: la legge dal ledger del sistema, non la ricopia.
 * Fino alla 0.20 stava in personaggio.js.
 */

import {
  MODULE
} from "./common.js";

/* --- reputazione ------------------------------------------------------ */

/**
 * La reputazione sta sulla scheda, e il sistema la tiene **gia' fatta**:
 * `system.reputation` e' un ledger — `value` piu' `transactions`, coppie
 * `[cosa e' cambiato, perche']` — con la stessa forma di `wealth`.
 *
 * Quindi qui non si tiene niente. Nessun secondo numero, nessun secondo
 * registro: sarebbero due verita' destinate a divergere, la stessa ragione
 * per cui la Banca non tiene un saldo suo. L'Agent legge e basta, e quando
 * scrive passa da `deltaLedgerProperty()`, che e' l'API del sistema e
 * aggiorna valore e registro insieme.
 *
 * Il percorso non e' indovinato: sta in
 * `modules/datamodels/actor/mixins/common-schema.js` e lo usa
 * `_createFacedownRoll()` per tirare COOL + REP.
 */
export function findReputation(actor) {
  const rep = actor?.system?.reputation;
  if (!rep || typeof rep !== "object") return { value: null, log: [] };

  const value = Number(rep.value);
  return {
    value: Number.isFinite(value) ? value : null,
    // Le transazioni del sistema sono array di stringhe: `[frase, motivo]`.
    log: Array.isArray(rep.transactions) ? rep.transactions : []
  };
}

/**
 * I livelli della tabella del manuale: quanto lontano arriva il tuo nome.
 * `da` e' il valore minimo del livello, e l'ultimo prende tutto il resto.
 *
 * Le soglie sono qui e non in un'impostazione perche' sono la tabella, non
 * una preferenza: chi gioca con numeri diversi cambia questa riga. Il
 * confine oltre il quale «ti conoscono in citta'» invece e' un'impostazione
 * (`repPubblica`), perche' quello e' il punto in cui un tavolo decide
 * quanto pesa la fama, e cambia da campagna a campagna.
 */
export const LEVELS_REP = [
  { from: 9, label: "CPRX.RepLegend" },
  { from: 7, label: "CPRX.RepRegion" },
  { from: 5, label: "CPRX.RepCity" },
  { from: 3, label: "CPRX.RepDistrict" },
  { from: 1, label: "CPRX.RepRound" },
  { from: -99, label: "CPRX.RepNobody" }
];

export function levelRep(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return LEVELS_REP[LEVELS_REP.length - 1];
  return LEVELS_REP.find(l => n >= l.from) ?? LEVELS_REP[LEVELS_REP.length - 1];
}

/** Sopra questa soglia il nome gira da solo: non serve conoscerti. */
export function repPublish(value) {
  const threshold = Number(game.settings.get(MODULE, "repPublish"));
  const n = Number(value);
  return Number.isFinite(n) && Number.isFinite(threshold) && n >= threshold;
}

/**
 * Muove la reputazione passando dal sistema: `deltaLedgerProperty` scrive
 * il valore **e** la riga nel registro, con la frase gia' tradotta nella
 * lingua del tavolo. Farlo a mano vorrebbe dire scrivere due campi e
 * inventarsi la frase, cioe' rifare peggio una cosa che c'e'.
 */
export async function moveReputation(actor, howMuch, reason) {
  const delta = Math.trunc(Number(howMuch));
  if (!actor?.isOwner || !Number.isFinite(delta) || delta === 0) return false;

  if (typeof actor.deltaLedgerProperty !== "function") {
    console.warn("cprx-agent | il sistema non espone deltaLedgerProperty");
    return false;
  }

  try {
    await actor.deltaLedgerProperty("reputation", delta,
      reason || game.i18n.localize("CPRX.RepWithoutReason"));
    return true;
  } catch (error) {
    console.warn("cprx-agent | reputazione non scrivibile:", error);
    return false;
  }
}
