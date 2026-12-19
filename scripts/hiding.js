/**
 * Il numero coperto: verso chi si nasconde, chi lo vede in chiaro,
 * quali fili restano coperti.
 * Fino alla 0.20 stava in rete.js.
 */

import {
  MODULE, TYPE
} from "./common.js";
import {
  normalizeNumber
} from "./network.js";
import {
  conversations
} from "./traffic.js";
import {
  readEntries
} from "./data.js";

/* --- numero coperto --------------------------------------------------- */

/**
 * Il numero si nasconde per contatto, non in blocco: la spunta sta sulla
 * voce della rubrica, e vale solo verso quella persona. Chi non e' in
 * rubrica riceve il numero in chiaro.
 */
export function nascondoWith(actor, number) {
  const searched = normalizeNumber(number);
  if (!searched) return false;

  return readEntries(actor, "contacts").some(v =>
    v.concealed && v.number && normalizeNumber(v.number) === searched);
}

/**
 * Il GM smista la posta, quindi i numeri coperti li ha comunque sotto mano:
 * l'impostazione decide solo se glieli mostra anche l'interfaccia. Di serie
 * e' spenta — coperto vuol dire coperto per tutti, GM compreso.
 *
 * ATTENZIONE: la copertura e' una convenzione da tavolo, non un lucchetto.
 * Il numero resta nei dati della voce, e la voce sta sulla scheda di chi la
 * riceve: chi apre la console lo trova. Serve a far giocare "numero
 * sconosciuto", non a reggere contro un giocatore che vuole barare.
 */
export function seeInLight() {
  if (!game.user?.isGm) return false;
  try {
    return game.settings.get(MODULE, "gmSeesHidden") === true;
  } catch (error) {
    return false;
  }
}

/**
 * Solo le voci che aprono un contatto dicono se il filo e' coperto: un SMS
 * o uno squillo. Risposta, chiusura e rifiuto sono contabilita' della
 * chiamata — arrivano anche da me, e comunque non sono qualcuno che si
 * presenta col suo numero.
 */
export function entryPresenta(entry) {
  return entry.type === TYPE.SMS || (entry.type === TYPE.CALL && entry.status === "ring");
}

/**
 * Le iniziali di un nome: due lettere, per il tondo della chiamata.
 *
 * Le parentesi vanno tolte, non contate: «Riffstorm (Bradley Ortiz)» dava
 * `R(`, che non e' un'iniziale di niente.
 */
export function initials(name) {
  const parole = String(name ?? "")
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean);

  if (!parole.length) return "?";
  if (parole.length === 1) return parole[0].slice(0, 2).toUpperCase();
  return (parole[0][0] + parole[1][0]).toUpperCase();
}

/** Al posto del nome, e al posto di qualunque altra informazione. */
export function labelHidden() {
  return game.i18n.localize("CPRX.Unknown");
}

/** I numeri che questo Agent non deve vedere: rubrica compresa. */
export function numbersHidden(actor) {
  return new Set(conversations(actor)
    .filter(c => c.hidden && c.number)
    .map(c => c.number));
}
