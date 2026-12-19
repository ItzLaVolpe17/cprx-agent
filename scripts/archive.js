/**
 * L'archivio della posta sulla scheda (`posta`, una chiave per voce).
 * Fino alla 0.20 stava in rete.js.
 */

import {
  MODULE, inQueue
} from "./common.js";

/* --- archivio sulla scheda ------------------------------------------- */

export function limitThread() {
  const value = Number(game.settings.get(MODULE, "limitThread"));
  return Number.isFinite(value) && value > 0 ? value : 300;
}

/*
 * L'archivio sta nel flag `posta`, **una voce per chiave**: `{ idVoce: voce }`.
 * Fino alla 0.19.2 era il flag `filo`, un elenco, e Foundry un elenco
 * cambiato lo rimanda tutto: ogni messaggio spediva a ogni client l'archivio
 * intero di due schede, novanta kilobyte l'una ad archivio pieno. Con una
 * chiave per voce un messaggio nuovo viaggia da solo, e togliere le voci piu'
 * vecchie e' una riga `-=` per voce. La lettura capisce tutte e due le
 * forme; la vecchia la converte `migraFilo()`, una volta per scheda.
 */

/** La chiave di una voce dentro `posta`: il suo `idVoce`, senza caratteri che Foundry legge come percorso. */
export function keyEntry(entry, fallback = 0) {
  const id = String(entry?.idEntry ?? "").replace(/[^A-Za-z0-9_-]/g, "");
  return id || `v${Number(entry?.when) || 0}_${fallback}`;
}

/** L'archivio dai flag, dalla voce piu' vecchia. Legge la forma vecchia e la nuova, senza doppioni. */
export function entriesThread(flag) {
  const entries = new Map();
  const old = Array.isArray(flag?.thread) ? flag.thread : [];
  old.forEach((entry, i) => {
    if (entry && typeof entry === "object") entries.set(keyEntry(entry, i), entry);
  });
  const mail = flag?.mail;
  if (mail && typeof mail === "object" && !Array.isArray(mail)) {
    for (const [key, entry] of Object.entries(mail)) {
      if (entry && typeof entry === "object") entries.set(key, entry);
    }
  }
  return [...entries.values()].sort((a, b) => (Number(a.when) || 0) - (Number(b.when) || 0));
}

/** Da un elenco di voci al flag `posta`, tenendo le piu' recenti se c'e' un limite. */
export function mailFromEntries(entries, limit = 0) {
  const list = Array.isArray(entries) ? entries.filter(v => v && typeof v === "object") : [];
  const kept = limit > 0 && list.length > limit ? list.slice(-limit) : list;
  const mail = {};
  kept.forEach((entry, i) => { mail[keyEntry(entry, i)] = entry; });
  return mail;
}

/**
 * I cambiamenti da mandare a Foundry per aggiungere una voce a `posta`
 * togliendo le piu' vecchie oltre il limite. Torna `null` se non c'e' niente
 * da fare: la voce c'e' gia', o e' lei la piu' vecchia di troppo.
 */
export function changesForArchive(mail, entry, limit = 0) {
  const key = keyEntry(entry);
  const present = mail && typeof mail === "object" ? mail : {};
  if (present[key]) return null;
  const changes = { [key]: entry };
  const all = [...Object.entries(present), [key, entry]]
    .sort(([, a], [, b]) => (Number(a?.when) || 0) - (Number(b?.when) || 0));
  if (limit > 0 && all.length > limit) {
    for (const [old] of all.slice(0, all.length - limit)) {
      if (old === key) return null;
      changes[`-=${old}`] = null;
    }
  }
  return changes;
}

export function thread(actor) {
  return entriesThread({ thread: actor?.getFlag(MODULE, "thread"), mail: actor?.getFlag(MODULE, "mail") });
}

/**
 * Porta l'archivio della forma vecchia (il flag `filo`, un elenco) in quella
 * nuova. Un aggiornamento solo: la voce non resta mai in due posti, ne' in
 * nessuno. Lo fa il postino per tutte le schede all'avvio, e chiunque scriva
 * l'archivio di una scheda non ancora convertita.
 */
export function migrateThread(actor) {
  if (!actor?.isOwner || !Array.isArray(actor.getFlag(MODULE, "thread"))) return Promise.resolve(false);
  return inQueue(`thread:${actor.id}`, () => migrateThreadTime(actor));
}

async function migrateThreadTime(actor) {
  if (!Array.isArray(actor.getFlag(MODULE, "thread"))) return false;
  const mail = mailFromEntries(thread(actor), limitThread());
  const changes = { [`flags.${MODULE}.-=thread`]: null };
  for (const key of Object.keys(actor.getFlag(MODULE, "mail") ?? {})) {
    if (!(key in mail)) changes[`flags.${MODULE}.mail.-=${key}`] = null;
  }
  for (const [key, entry] of Object.entries(mail)) changes[`flags.${MODULE}.mail.${key}`] = entry;
  await actor.update(changes);
  return true;
}

/** Scrive una voce nell'archivio di un Agent. Serve possedere la scheda. */
export async function archive(actor, entry) {
  if (!actor?.isOwner) return false;
  return inQueue(`thread:${actor.id}`, async () => {
    await migrateThreadTime(actor);
    const changes = changesForArchive(actor.getFlag(MODULE, "mail"), entry, limitThread());
    if (!changes) return true;
    const update = {};
    for (const [key, value] of Object.entries(changes)) update[`flags.${MODULE}.mail.${key}`] = value;
    await actor.update(update);
    return true;
  });
}

/**
 * Toglie dall'archivio le voci per cui `togli(voce)` dice si'. Sparisce solo
 * dalla propria scheda: la copia dell'altro resta.
 */
export function removeFromThread(actor, remove) {
  if (!actor?.isOwner) return Promise.resolve(false);
  return inQueue(`thread:${actor.id}`, async () => {
    await migrateThreadTime(actor);
    const changes = {};
    for (const [key, entry] of Object.entries(actor.getFlag(MODULE, "mail") ?? {})) {
      if (remove(entry)) changes[`flags.${MODULE}.mail.-=${key}`] = null;
    }
    if (Object.keys(changes).length) await actor.update(changes);
    return true;
  });
}
