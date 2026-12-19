/**
 * Braindance Player: la libreria degli shard.
 * Fino alla 0.20 stava in meccaniche.js.
 */

import {
  MODULE
} from "./common.js";

/* --- Braindance Player ------------------------------------------------ */

/**
 * Uno shard non e' di nessun personaggio: e' una registrazione che gira per
 * Night City, e chi decide cosa c'e' dentro e' il master. Quindi la libreria
 * e' il **quarto archivio condiviso** dopo il casellario NCPD, il Database
 * Urbano e l'archivio aziendale, con la stessa regola: ci scrive solo il GM,
 * dalla console, e l'App non ha un tasto di scrittura.
 *
 *   { id, titolo, autore, genere, durata, meta, testo, vd, a, quando }
 *
 * `a` e' il numero a cui lo shard e' arrivato, oppure `"*"` se e' roba che
 * si trova in giro — la stessa forma di `corp: "*"` nell'archivio aziendale.
 * `durata` sono minuti, `vd` la soglia della prova (0 = nessuna prova).
 */
export const BD_GENRES = {
  legal: { label: "CPRX.BdLegal", notice: "CPRX.BdNoticeLegal", dv: 0 },
  raw: { label: "CPRX.BdRaw", notice: "CPRX.BdNoticeRaw", dv: 13 },
  illegal: { label: "CPRX.BdIllegal", notice: "CPRX.BdNoticeIllegal", dv: 15 }
};

/**
 * I cinque filtri sensoriali. Sono **etichette, non meccaniche**, per la
 * stessa ragione delle attivita' del tempo morto: quanto pesa sentire il
 * dolore di chi ha registrato lo decide il master, non una tabella inventata
 * qui. Il modulo si limita a scrivere nella carta in chat quali sensi erano
 * accesi, che e' esattamente quello che serve al tavolo per giudicare.
 */
export const BD_FILTERS = ["view", "hearing", "smell", "touch", "emotions"];

/** Come si chiama Resistere a Torture/Droghe sulla scheda, in ogni lingua. */
export const NAMES_RESIST = /tortur|folter/i;

/** Quanti shard tiene la libreria condivisa: oltre, cadono i piu' vecchi. */
const BD_MAX = 200;

export function bdArchive(number = null) {
  const data = game.settings.get(MODULE, "bdArchive");
  let entries = Array.isArray(data) ? data : [];

  if (number !== null) entries = entries.filter(v => (v.to ?? "*") === "*" || v.to === number);

  return entries.slice().sort((a, b) => (b.when ?? 0) - (a.when ?? 0));
}

export async function writeBdArchive(entries) {
  return game.settings.set(MODULE, "bdArchive", entries.slice(-BD_MAX));
}

/** Il genere di uno shard, con il ripiego: quello che non conosco e' legale. */
export function genreBd(entry) {
  return BD_GENRES[entry?.genre] ? entry.genre : "legal";
}

/**
 * La soglia della prova. Sta sulla voce se il master l'ha scritta, altrimenti
 * e' quella del genere: cosi' un master che aggiunge un BD nero senza toccare
 * il campo ottiene comunque la prova, e uno che vuole un numero suo lo scrive.
 */
export function dvBd(entry) {
  const written = Number(entry?.dv);
  return Number.isFinite(written) && written > 0 ? written : BD_GENRES[genreBd(entry)].dv;
}

export function statusBraindance(actor) {
  const status = actor?.getFlag(MODULE, "braindance") ?? {};
  const filters = {};
  for (const key of BD_FILTERS) filters[key] = status.filters?.[key] !== false;
  return {
    shard: status.shard ?? null,
    filters,
    seen: Array.isArray(status.seen) ? status.seen : []
  };
}

/**
 * L'onda del riproduttore. E' decorazione, ma **stabile**: nasce
 * dall'identificativo dello shard, quindi la stessa registrazione ha sempre
 * la stessa forma. Un'onda casuale che cambia a ogni ridisegno si nota
 * subito e fa sembrare rotto tutto il resto — la stessa ragione per cui il
 * seriale nasce dall'id dell'attore.
 */
export function waveBd(id, howMany = 40) {
  const text = String(id ?? "");
  const bars = [];
  let seed = 0;
  for (let i = 0; i < text.length; i++) seed = (seed * 31 + text.charCodeAt(i)) % 100000;
  for (let i = 0; i < howMany; i++) {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    bars.push(18 + (seed % 82));
  }
  return bars;
}
