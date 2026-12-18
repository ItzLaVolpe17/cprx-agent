/**
 * La posta di ZPost: cosa e' gia' stato letto, cancellare, rispondere.
 * Fino alla 0.20 stava in rete.js.
 */

import {
  MODULO, TIPO
} from "./comune.js";
import {
  togliDalFilo
} from "./archivio.js";
import {
  segnoPerConto, traffico
} from "./traffico.js";

/* --- la posta di ZPost: cosa e' gia' stato letto ---------------------- */

/**
 * Una mail si legge una alla volta, non per filo: la posta non ha fili, e
 * aprire la casella non vuol dire aver letto tutto quello che c'e' dentro.
 * Per questo il segno non sta in `letti` (una soglia per filo) ma in un
 * elenco di identificativi, `zpostLette`, potato a ogni scrittura su
 * quelli che l'archivio ha ancora: una mail caduta oltre `limiteFilo` non
 * ha bisogno di restare segnata.
 */
export function postaLette(attore) {
  return new Set(attore?.getFlag(MODULO, "zpostLette") ?? []);
}

/** Le mail in arrivo non ancora aperte, dalla piu' vecchia. */
export function postaNonLetta(attore) {
  if (!attore) return [];
  const lette = postaLette(attore);
  return traffico(attore).filter(v =>
    v.tipo === TIPO.EMAIL && v.daAttore !== attore.id && !lette.has(v.idVoce));
}

export async function segnaPostaLetta(attore, idVoce) {
  if (!segnoPerConto(attore) || !idVoce) return;
  const lette = postaLette(attore);
  if (lette.has(idVoce)) return;
  const vive = new Set(traffico(attore)
    .filter(v => v.tipo === TIPO.EMAIL)
    .map(v => v.idVoce));
  const resta = [...lette].filter(id => vive.has(id));
  resta.push(idVoce);
  await attore.setFlag(MODULO, "zpostLette", resta);
}

/** Toglie una mail sola dalla propria scheda: la copia dell'altro resta. */
export async function cancellaMail(attore, idVoce) {
  if (!attore?.isOwner || !idVoce) return;
  await togliDalFilo(attore, v => v.idVoce === idVoce);
}

/** «Re: » una volta sola, anche dopo dieci risposte. */
export function oggettoRisposta(oggetto) {
  const pulito = String(oggetto ?? "").replace(/^\s*((re|r|ri)\s*:\s*)+/i, "").trim();
  return pulito ? `Re: ${pulito}` : "";
}
