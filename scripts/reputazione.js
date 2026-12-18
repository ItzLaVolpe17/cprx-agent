/**
 * La reputazione: la legge dal ledger del sistema, non la ricopia.
 * Fino alla 0.20 stava in personaggio.js.
 */

import {
  MODULO
} from "./comune.js";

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
export function trovaReputazione(attore) {
  const rep = attore?.system?.reputation;
  if (!rep || typeof rep !== "object") return { valore: null, registro: [] };

  const valore = Number(rep.value);
  return {
    valore: Number.isFinite(valore) ? valore : null,
    // Le transazioni del sistema sono array di stringhe: `[frase, motivo]`.
    registro: Array.isArray(rep.transactions) ? rep.transactions : []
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
export const LIVELLI_REP = [
  { da: 9, etichetta: "CPRX.RepLeggenda" },
  { da: 7, etichetta: "CPRX.RepRegione" },
  { da: 5, etichetta: "CPRX.RepCitta" },
  { da: 3, etichetta: "CPRX.RepQuartiere" },
  { da: 1, etichetta: "CPRX.RepGiro" },
  { da: -99, etichetta: "CPRX.RepNessuno" }
];

export function livelloRep(valore) {
  const n = Number(valore);
  if (!Number.isFinite(n)) return LIVELLI_REP[LIVELLI_REP.length - 1];
  return LIVELLI_REP.find(l => n >= l.da) ?? LIVELLI_REP[LIVELLI_REP.length - 1];
}

/** Sopra questa soglia il nome gira da solo: non serve conoscerti. */
export function repPubblica(valore) {
  const soglia = Number(game.settings.get(MODULO, "repPubblica"));
  const n = Number(valore);
  return Number.isFinite(n) && Number.isFinite(soglia) && n >= soglia;
}

/**
 * Muove la reputazione passando dal sistema: `deltaLedgerProperty` scrive
 * il valore **e** la riga nel registro, con la frase gia' tradotta nella
 * lingua del tavolo. Farlo a mano vorrebbe dire scrivere due campi e
 * inventarsi la frase, cioe' rifare peggio una cosa che c'e'.
 */
export async function muoviReputazione(attore, quanto, motivo) {
  const delta = Math.trunc(Number(quanto));
  if (!attore?.isOwner || !Number.isFinite(delta) || delta === 0) return false;

  if (typeof attore.deltaLedgerProperty !== "function") {
    console.warn("cprx-agent | il sistema non espone deltaLedgerProperty");
    return false;
  }

  try {
    await attore.deltaLedgerProperty("reputation", delta,
      motivo || game.i18n.localize("CPRX.RepSenzaMotivo"));
    return true;
  } catch (errore) {
    console.warn("cprx-agent | reputazione non scrivibile:", errore);
    return false;
  }
}
