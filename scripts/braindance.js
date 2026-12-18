/**
 * Braindance Player: la libreria degli shard.
 * Fino alla 0.20 stava in meccaniche.js.
 */

import {
  MODULO
} from "./comune.js";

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
export const BD_GENERI = {
  legale: { etichetta: "CPRX.BdLegale", avviso: "CPRX.BdAvvisoLegale", vd: 0 },
  grezza: { etichetta: "CPRX.BdGrezza", avviso: "CPRX.BdAvvisoGrezza", vd: 13 },
  illegale: { etichetta: "CPRX.BdIllegale", avviso: "CPRX.BdAvvisoIllegale", vd: 15 }
};

/**
 * I cinque filtri sensoriali. Sono **etichette, non meccaniche**, per la
 * stessa ragione delle attivita' del tempo morto: quanto pesa sentire il
 * dolore di chi ha registrato lo decide il master, non una tabella inventata
 * qui. Il modulo si limita a scrivere nella carta in chat quali sensi erano
 * accesi, che e' esattamente quello che serve al tavolo per giudicare.
 */
export const BD_FILTRI = ["vista", "udito", "olfatto", "tatto", "emozioni"];

/** Come si chiama Resistere a Torture/Droghe sulla scheda, in ogni lingua. */
export const NOMI_RESISTERE = /tortur|folter/i;

/** Quanti shard tiene la libreria condivisa: oltre, cadono i piu' vecchi. */
const BD_MASSIMO = 200;

export function bdArchivio(numero = null) {
  const dati = game.settings.get(MODULO, "bdArchivio");
  let voci = Array.isArray(dati) ? dati : [];

  if (numero !== null) voci = voci.filter(v => (v.a ?? "*") === "*" || v.a === numero);

  return voci.slice().sort((a, b) => (b.quando ?? 0) - (a.quando ?? 0));
}

export async function scriviBdArchivio(voci) {
  return game.settings.set(MODULO, "bdArchivio", voci.slice(-BD_MASSIMO));
}

/** Il genere di uno shard, con il ripiego: quello che non conosco e' legale. */
export function genereBd(voce) {
  return BD_GENERI[voce?.genere] ? voce.genere : "legale";
}

/**
 * La soglia della prova. Sta sulla voce se il master l'ha scritta, altrimenti
 * e' quella del genere: cosi' un master che aggiunge un BD nero senza toccare
 * il campo ottiene comunque la prova, e uno che vuole un numero suo lo scrive.
 */
export function vdBd(voce) {
  const scritto = Number(voce?.vd);
  return Number.isFinite(scritto) && scritto > 0 ? scritto : BD_GENERI[genereBd(voce)].vd;
}

export function statoBraindance(attore) {
  const stato = attore?.getFlag(MODULO, "braindance") ?? {};
  const filtri = {};
  for (const chiave of BD_FILTRI) filtri[chiave] = stato.filtri?.[chiave] !== false;
  return {
    shard: stato.shard ?? null,
    filtri,
    visti: Array.isArray(stato.visti) ? stato.visti : []
  };
}

/**
 * L'onda del riproduttore. E' decorazione, ma **stabile**: nasce
 * dall'identificativo dello shard, quindi la stessa registrazione ha sempre
 * la stessa forma. Un'onda casuale che cambia a ogni ridisegno si nota
 * subito e fa sembrare rotto tutto il resto — la stessa ragione per cui il
 * seriale nasce dall'id dell'attore.
 */
export function ondaBd(id, quante = 40) {
  const testo = String(id ?? "");
  const barre = [];
  let seme = 0;
  for (let i = 0; i < testo.length; i++) seme = (seme * 31 + testo.charCodeAt(i)) % 100000;
  for (let i = 0; i < quante; i++) {
    seme = (seme * 1103515245 + 12345) % 2147483648;
    barre.push(18 + (seme % 82));
  }
  return barre;
}
