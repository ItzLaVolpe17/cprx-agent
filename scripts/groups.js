/**
 * I gruppi: non hanno un registro, esistono nelle voci.
 * Fino alla 0.20 stava in rete.js.
 */

import {
  normalizeNumber
} from "./network.js";

/* --- i gruppi -------------------------------------------------------- */

/**
 * Un gruppo **non ha un registro**. Esiste nelle voci: ogni SMS di gruppo
 * porta `idGruppo`, `nomeGruppo` e `membri`, e il filo si ricava leggendoli —
 * la stessa strada degli stati di una chiamata. Nessuna impostazione da
 * tenere allineata, nessuna scheda da possedere per creare un gruppo, e chi
 * riceve il messaggio riceve anche l'elenco di chi altro lo ha ricevuto.
 *
 * Il prezzo e' che l'elenco dei membri e' quello dell'**ultima voce**: chi
 * esce dal gruppo lo fa mandando una riga con l'elenco accorciato.
 *
 * Nel filo un gruppo si indirizza con una chiave `g:<id>` invece che con un
 * numero. `stato.conversazione` e la mappa `letti` accettano tutte e due le
 * forme, perche' per loro sono solo stringhe.
 */
const PREFIX_GROUP = "g:";

export function keyGroup(id) {
  return `${PREFIX_GROUP}${id}`;
}

export function eKeyGroup(key) {
  return typeof key === "string" && key.startsWith(PREFIX_GROUP);
}

export function idGroupFrom(key) {
  return eKeyGroup(key) ? key.slice(PREFIX_GROUP.length) : null;
}

/** I numeri di un gruppo, normalizzati e senza doppioni. */
export function membersOf(entry) {
  const numbers = Array.isArray(entry?.members) ? entry.members : [];
  return [...new Set(numbers.map(n => normalizeNumber(n)).filter(Boolean))];
}

/**
 * Il nome che si mostra a un gruppo senza nome. Un gruppo puo' non averlo:
 * meglio "Gruppo · 4" che una riga vuota nell'elenco.
 */
export function nameGroupDefault(members) {
  return game.i18n.format("CPRX.GroupWithoutName", { howMany: members.length });
}
