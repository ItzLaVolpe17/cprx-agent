/**
 * La posta di ZPost: cosa e' gia' stato letto, cancellare, rispondere.
 * Fino alla 0.20 stava in rete.js.
 */

import {
  MODULE, TYPE
} from "./common.js";
import {
  removeFromThread
} from "./archive.js";
import {
  markForAccount, traffic
} from "./traffic.js";

/* --- la posta di ZPost: cosa e' gia' stato letto ---------------------- */

/**
 * Una mail si legge una alla volta, non per filo: la posta non ha fili, e
 * aprire la casella non vuol dire aver letto tutto quello che c'e' dentro.
 * Per questo il segno non sta in `letti` (una soglia per filo) ma in un
 * elenco di identificativi, `zpostLette`, potato a ogni scrittura su
 * quelli che l'archivio ha ancora: una mail caduta oltre `limiteFilo` non
 * ha bisogno di restare segnata.
 */
export function mailRead(actor) {
  return new Set(actor?.getFlag(MODULE, "zpostRead") ?? []);
}

/** Le mail in arrivo non ancora aperte, dalla piu' vecchia. */
export function mailNotRead(actor) {
  if (!actor) return [];
  const read = mailRead(actor);
  return traffic(actor).filter(v =>
    v.type === TYPE.EMAIL && v.fromActor !== actor.id && !read.has(v.idEntry));
}

export async function markMailRead(actor, idEntry) {
  if (!markForAccount(actor) || !idEntry) return;
  const read = mailRead(actor);
  if (read.has(idEntry)) return;
  const lives = new Set(traffic(actor)
    .filter(v => v.type === TYPE.EMAIL)
    .map(v => v.idEntry));
  const stays = [...read].filter(id => lives.has(id));
  stays.push(idEntry);
  await actor.setFlag(MODULE, "zpostRead", stays);
}

/** Toglie una mail sola dalla propria scheda: la copia dell'altro resta. */
export async function deleteMail(actor, idEntry) {
  if (!actor?.isOwner || !idEntry) return;
  await removeFromThread(actor, v => v.idEntry === idEntry);
}

/** «Re: » una volta sola, anche dopo dieci risposte. */
export function subjectAnswer(subject) {
  const clean = String(subject ?? "").replace(/^\s*((re|r|ri)\s*:\s*)+/i, "").trim();
  return clean ? `Re: ${clean}` : "";
}
