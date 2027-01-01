/**
 * Exporting and importing an Agent: what goes in the file and who imports what.
 * Until 0.20 it lived in personaggio.js.
 */

import {
  MODULE
} from "./common.js";
import {
  mailFromEntries, entriesThread
} from "./archive.js";

/* --- exporting and importing an Agent --------------------------------- */

/**
 * An Agent can be carried away in a JSON file: for a character changing
 * worlds, for a backup before a session that will end badly, for an NPC's
 * phone the master wants to reuse.
 *
 * The file is **text anyone can write by hand**, so whoever imports does
 * not decide everything. The keys are in three lists:
 *
 * - the **personal** ones are imported by the sheet's owner: they live on
 *   the device and are theirs — identity, contacts, notes, archive,
 *   preferences. They are the same things the reset erases, and writing
 *   them by hand gives nothing the player cannot already write;
 * - the **master's** ones are imported only by a GM: bought Apps (they are
 *   paid for), the Corporation badge, housing and arrears, the downtime
 *   outcome, the Elflines account (gold is bought with real money);
 * - **never**: the number (it is this world's SIM, not the data), the HQ
 *   proposals (they were for another table) and the states tied to an effect
 *   on the sheet — MedScan, Ziggurat, Big IAAA, 4Tify. The effect lives among
 *   the ActiveEffects, not in the file, and a flag without its effect would
 *   say something the sheet does not do.
 *
 * Money and reputation are not there: they live on the sheet, as for the
 * reset. The bank log travels, and it is only history.
 */
export const FORMAT_BACKUP = "cprx-agent";
// 2 from 0.21.0: the keys were translated to English. A version-1 file holds
// only Italian keys, and importing it would remove every key and write none.
export const VERSION_BACKUP = 2;
const VERSION_BACKUP_MIN = 2;

const KEYS_BACKUP_PERSONAL = [
  "setup", "handle", "nameReal", "greeting", "gps", "agentInternal", "wallpaper",
  "contacts", "notes", "jobs", "bank", "thread", "readMarks", "callsSeen",
  "zpostRead", "requestsClosed", "calendar", "bannerSeen",
  "roachrace", "hustool", "patchpro", "braindance", "alex", "fortifyHistory"
];

const KEYS_BACKUP_MASTER = [
  "appOwned", "appInstalled", "corp", "housing", "downtime", "watchbox",
  "brainwasher", "elflines", "sentinel", "arena", "agentDestroyed",
  "corporate", "traumaExec", "gladiator"
];

// The shape every key must have. A key written crooked is skipped,
// instead of landing on the sheet and breaking the view that reads it.
const SHAPE_BACKUP = {
  // `hustool` has always been a list: it used not to be here, and on import
  // the gig history was thrown away as "wrong shape".
  list: new Set(["contacts", "notes", "jobs", "bank", "thread", "zpostRead",
    "requestsClosed", "appOwned", "appInstalled", "hustool", "fortifyHistory"]),
  text: new Set(["handle", "nameReal", "greeting", "wallpaper", "gladiator"]),
  boolean: new Set(["gps", "agentInternal", "agentDestroyed", "corporate", "traumaExec"]),
  number: new Set(["callsSeen", "bannerSeen"])
};

function shapeBackupValid(key, value) {
  if (SHAPE_BACKUP.list.has(key)) return Array.isArray(value);
  if (SHAPE_BACKUP.text.has(key)) return typeof value === "string";
  if (SHAPE_BACKUP.boolean.has(key)) return typeof value === "boolean";
  if (SHAPE_BACKUP.number.has(key)) return typeof value === "number" && Number.isFinite(value);
  return !!value && typeof value === "object" && !Array.isArray(value);
}

/** The file's content: only the keys an import knows how to put back. */
export function dataBackup(flag, { name = "", moduleVersion = "", when = 0 } = {}) {
  const data = {};
  for (const key of [...KEYS_BACKUP_PERSONAL, ...KEYS_BACKUP_MASTER]) {
    if (flag?.[key] !== undefined) data[key] = flag[key];
  }
  // In the file the archive stays a list, whatever its shape on the sheet:
  // a file exported from one version and imported into another always
  // reads the same way.
  if (flag?.thread !== undefined || flag?.mail !== undefined) data.thread = entriesThread(flag);
  return {
    format: FORMAT_BACKUP, version: VERSION_BACKUP,
    module: moduleVersion, exported: when, name, data
  };
}

/**
 * What importing a file would do, without writing anything. Returns
 * `{ error }` (a language key) if the file is not an Agent, or:
 *
 * - `write`: the keys to put on the sheet, with their value;
 * - `remove`: the keys the importer may touch and the file does not have.
 *   Importing **replaces**: empty contacts in the file mean empty contacts,
 *   not "keep the ones from before";
 * - `skipped`: the file's keys that are not imported — for permission, for
 *   shape, or because they are never imported.
 *
 * A player does not touch the master's keys, not even to remove them.
 */
export function prepareBackup(file, { master = false, limitThread = 0, gladiatorValid = () => true, wallpaperValid = () => true } = {}) {
  if (!file || typeof file !== "object" || file.format !== FORMAT_BACKUP) {
    return { error: "CPRX.BackupNotValid" };
  }
  if (!Number.isInteger(file.version) || file.version > VERSION_BACKUP) {
    return { error: "CPRX.BackupTooMuchNew" };
  }
  if (file.version < VERSION_BACKUP_MIN) {
    return { error: "CPRX.BackupTooOld" };
  }
  const data = file.data;
  if (!data || typeof data !== "object" || Array.isArray(data)) {
    return { error: "CPRX.BackupNotValid" };
  }

  const allowed = master
    ? [...KEYS_BACKUP_PERSONAL, ...KEYS_BACKUP_MASTER]
    : [...KEYS_BACKUP_PERSONAL];
  const write = {};
  const remove = [];
  const skipped = [];

  for (const key of allowed) {
    if (!(key in data)) { remove.push(key); continue; }
    let value = data[key];
    if (!shapeBackupValid(key, value)) { skipped.push(key); continue; }
    if (key === "gladiator" && !gladiatorValid(value)) { skipped.push(key); continue; }
    if (key === "wallpaper" && !wallpaperValid(value)) { skipped.push(key); continue; }
    if (key === "thread" && limitThread > 0 && value.length > limitThread) value = value.slice(-limitThread);
    write[key] = value;
  }
  for (const key of Object.keys(data)) {
    if (!allowed.includes(key)) skipped.push(key);
  }

  return {
    write, remove, skipped,
    name: typeof file.name === "string" ? file.name : "",
    exported: Number.isFinite(file.exported) ? file.exported : 0
  };
}

/**
 * Writes a prepared import. Two updates and not one: first the keys are
 * removed, then written. In a single update Foundry **merges** objects —
 * an imported `housing` would have mixed with the previous one, and an arrear
 * deleted in the file would have stayed on the sheet.
 */
export async function importAgent(actor, { write = {}, remove = [] } = {}) {
  if (!actor?.isOwner) return false;
  // In the file the archive is the `thread` list; on the sheet it is `mail`,
  // one entry per key. Removing it means removing both shapes.
  const toDelete = {};
  for (const key of [...remove, ...Object.keys(write)]) {
    toDelete[`flags.${MODULE}.-=${key}`] = null;
    if (key === "thread") toDelete[`flags.${MODULE}.-=mail`] = null;
  }
  if (Object.keys(toDelete).length) await actor.update(toDelete);
  const added = {};
  for (const [key, value] of Object.entries(write)) {
    if (key === "thread") added[`flags.${MODULE}.mail`] = mailFromEntries(value);
    else added[`flags.${MODULE}.${key}`] = value;
  }
  if (Object.keys(added).length) await actor.update(added);
  return true;
}
