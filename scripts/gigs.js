/**
 * Gli incarichi del master.
 * Fino alla 0.20 stava in personaggio.js.
 */

import {
  MODULO
} from "./common.js";
import {
  elencoGiocatori
} from "./network.js";

/**
 * Gli incarichi del master. Stanno in un archivio di mondo e non sulle
 * schede, come il calendario: un incarico «per tutti» e' uno, e quando il
 * master lo chiude si chiude sul telefono di tutti — copiato su sei schede
 * sarebbero sei incarichi da tenere allineati. `per` vale `"*"` (tutto il
 * tavolo) o l'id di un attore (un incarico personale).
 *
 * Gli incarichi che un giocatore si scrive da solo restano nel flag
 * `lavori` della sua scheda: sono appunti suoi, e il master non li tocca.
 */
export const INCARICO_STATI = ["proposto", "corso", "concluso", "fallito"];

export function incarichiVoci() {
  const dati = game.settings.get(MODULO, "incarichi");
  return Array.isArray(dati) ? dati : [];
}

export function incarichiPer(attore) {
  if (!attore) return [];
  return incarichiVoci().filter(v => v.per === "*" || v.per === attore.id);
}

export async function scriviIncarichi(voci) {
  return game.settings.set(MODULO, "incarichi", voci);
}

/** A chi arriva un incarico: tutto il tavolo, o la scheda a cui e' dato. */
export function destinatariIncarico(voce) {
  if (voce.per === "*") return elencoGiocatori();
  const attore = game.actors.get(voce.per);
  return attore ? [attore] : [];
}

export function etichettaStatoIncarico(stato) {
  const s = INCARICO_STATI.includes(stato) ? stato : "proposto";
  return game.i18n.localize(`CPRX.Status${s.charAt(0).toUpperCase()}${s.slice(1)}`);
}
