/**
 * I gruppi: non hanno un registro, esistono nelle voci.
 * Fino alla 0.20 stava in rete.js.
 */

import {
  normalizzaNumero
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
const PREFISSO_GRUPPO = "g:";

export function chiaveGruppo(id) {
  return `${PREFISSO_GRUPPO}${id}`;
}

export function eChiaveGruppo(chiave) {
  return typeof chiave === "string" && chiave.startsWith(PREFISSO_GRUPPO);
}

export function idGruppoDa(chiave) {
  return eChiaveGruppo(chiave) ? chiave.slice(PREFISSO_GRUPPO.length) : null;
}

/** I numeri di un gruppo, normalizzati e senza doppioni. */
export function membriDi(voce) {
  const numeri = Array.isArray(voce?.membri) ? voce.membri : [];
  return [...new Set(numeri.map(n => normalizzaNumero(n)).filter(Boolean))];
}

/**
 * Il nome che si mostra a un gruppo senza nome. Un gruppo puo' non averlo:
 * meglio "Gruppo · 4" che una riga vuota nell'elenco.
 */
export function nomeGruppoPredefinito(membri) {
  return game.i18n.format("CPRX.GroupWithoutName", { quanti: membri.length });
}
