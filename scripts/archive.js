/**
 * The mail archive on the sheet (`mail`, one key per entry).
 * Until 0.20 it lived in rete.js.
 */

import {
  MODULE, inQueue
} from "./common.js";

/* --- archive on the sheet -------------------------------------------- */

export function limitThread() {
  const value = Number(game.settings.get(MODULE, "limitThread"));
  return Number.isFinite(value) && value > 0 ? value : 300;
}

/*
 * The archive lives in the `mail` flag, **one entry per key**: `{ idEntry: entry }`.
 * Until 0.19.2 it was the `thread` flag, a list, and Foundry sends a changed
 * list again in full: every message shipped to every client the whole
 * archive of two sheets, ninety kilobytes each with the archive full. With
 * one key per entry a new message travels alone, and removing the oldest
 * entries is one `-=` row per entry. Reading understands both shapes; the
 * old one is converted by `migrateThread()`, once per sheet.
 */

/** The key of an entry inside `mail`: its `idEntry`, without characters Foundry reads as a path. */
export function keyEntry(entry, fallback = 0) {
  const id = String(entry?.idEntry ?? "").replace(/[^A-Za-z0-9_-]/g, "");
  return id || `v${Number(entry?.when) || 0}_${fallback}`;
}

/** The archive from the flags, oldest entry first. Reads the old shape and the new, without duplicates. */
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

/** From a list of entries to the `mail` flag, keeping the most recent if there is a limit. */
export function mailFromEntries(entries, limit = 0) {
  const list = Array.isArray(entries) ? entries.filter(v => v && typeof v === "object") : [];
  const kept = limit > 0 && list.length > limit ? list.slice(-limit) : list;
  const mail = {};
  kept.forEach((entry, i) => { mail[keyEntry(entry, i)] = entry; });
  return mail;
}

/**
 * The changes to send to Foundry to add an entry to `mail` while removing
 * the oldest beyond the limit. Returns `null` if there is nothing to do:
 * the entry is already there, or it is itself the oldest one too many.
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
 * Brings the archive from the old shape (the `thread` flag, a list) to the
 * new one. A single update: the entry is never in two places, nor in none.
 * The postman does it for every sheet at startup, and so does whoever writes
 * the archive of a sheet not yet converted.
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

/** Writes an entry into an Agent's archive. Requires owning the sheet. */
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
 * Removes from the archive the entries for which `remove(entry)` says yes.
 * It disappears only from your own sheet: the other party's copy stays.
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
