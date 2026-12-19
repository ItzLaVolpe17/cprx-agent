/**
 * Esportare e importare un Agent: cosa va nel file e chi importa cosa.
 * Fino alla 0.20 stava in personaggio.js.
 */

import {
  MODULE
} from "./common.js";
import {
  mailFromEntries, entriesThread
} from "./archive.js";

/* --- esportare e importare un Agent ----------------------------------- */

/**
 * Un Agent si porta via in un file JSON: per un personaggio che cambia
 * mondo, per un backup prima di una sessione che finira' male, per il
 * telefono di un PNG che il master vuole riusare.
 *
 * Il file e' **testo che chiunque puo' scrivere a mano**, quindi chi importa
 * non decide tutto. Le chiavi sono in tre elenchi:
 *
 * - quelle **personali** le importa il proprietario della scheda: stanno sul
 *   dispositivo e sono sue — identita', rubrica, note, archivio, preferenze.
 *   Sono le stesse cose che il ripristino cancella, e scriverle a mano non
 *   da' niente che il giocatore non possa gia' scriversi;
 * - quelle **del master** le importa solo un GM: App comprate (sono pagate),
 *   badge della Corporazione, casa e arretrati, l'esito del tempo morto,
 *   l'account di Elflines (l'oro si compra con soldi veri);
 * - **mai**: il numero (e' la SIM di questo mondo, non i dati), le proposte
 *   per il QG (erano per un altro tavolo) e gli stati legati a un effetto
 *   sulla scheda — MedScan, Ziggurat, Big IAAA, 4Tify. L'effetto sta fra gli
 *   ActiveEffect, non nel file, e un flag senza il suo effetto direbbe una
 *   cosa che la scheda non fa.
 *
 * Soldi e reputazione non ci sono: stanno sulla scheda, come per il
 * ripristino. Il registro della banca viaggia, ed e' solo storia.
 */
export const FORMAT_BACKUP = "cprx-agent";
export const VERSION_BACKUP = 1;

const KEYS_BACKUP_PERSONAL = [
  "setup", "handle", "nameReal", "greeting", "gps", "agentInternal", "wallpaper",
  "contacts", "notes", "jobs", "bank", "thread", "readMarks", "callsViews",
  "zpostRead", "requestsClosed", "calendar", "bannerSeen",
  "roachrace", "hustool", "patchpro", "braindance", "alex", "fortifyHistory"
];

const KEYS_BACKUP_MASTER = [
  "appOwned", "appInstalled", "corp", "housing", "downtime", "watchbox",
  "brainwasher", "elflines", "sentinel", "arena", "agentDestroyed",
  "corporate", "traumaExec", "gladiator"
];

// La forma che ogni chiave deve avere. Una chiave scritta storta si salta,
// invece di finire sulla scheda e rompere la vista che la legge.
const SHAPE_BACKUP = {
  // `hustool` e' una lista da sempre: prima non stava qui, e all'import
  // lo storico dei lavoretti si scartava come «forma sbagliata».
  list: new Set(["contacts", "notes", "jobs", "bank", "thread", "zpostRead",
    "requestsClosed", "appOwned", "appInstalled", "hustool", "fortifyHistory"]),
  text: new Set(["handle", "nameReal", "greeting", "wallpaper", "gladiator"]),
  real: new Set(["gps", "agentInternal", "agentDestroyed", "corporate", "traumaExec"]),
  number: new Set(["callsViews", "bannerSeen"])
};

function shapeBackupRight(key, value) {
  if (SHAPE_BACKUP.list.has(key)) return Array.isArray(value);
  if (SHAPE_BACKUP.text.has(key)) return typeof value === "string";
  if (SHAPE_BACKUP.real.has(key)) return typeof value === "boolean";
  if (SHAPE_BACKUP.number.has(key)) return typeof value === "number" && Number.isFinite(value);
  return !!value && typeof value === "object" && !Array.isArray(value);
}

/** Il contenuto del file: solo le chiavi che un import sa rimettere. */
export function dataBackup(flag, { name = "", moduleVersion = "", when = 0 } = {}) {
  const data = {};
  for (const key of [...KEYS_BACKUP_PERSONAL, ...KEYS_BACKUP_MASTER]) {
    if (flag?.[key] !== undefined) data[key] = flag[key];
  }
  // Nel file l'archivio resta un elenco, qualunque sia la forma sulla scheda:
  // un file esportato da una versione e importato in un'altra si legge
  // sempre allo stesso modo.
  if (flag?.thread !== undefined || flag?.mail !== undefined) data.thread = entriesThread(flag);
  return {
    format: FORMAT_BACKUP, version: VERSION_BACKUP,
    module: moduleVersion, exported: when, name, data
  };
}

/**
 * Cosa farebbe l'import di un file, senza scrivere niente. Torna
 * `{ errore }` (una chiave di lingua) se il file non e' un Agent, oppure:
 *
 * - `scrivi`: le chiavi da mettere sulla scheda, col loro valore;
 * - `togli`: le chiavi che l'importatore puo' toccare e che il file non ha.
 *   Importare **sostituisce**: una rubrica vuota nel file vuol dire una
 *   rubrica vuota, non «tieni quella di prima»;
 * - `saltate`: le chiavi del file che non si importano — per permesso, per
 *   forma, o perche' non si importano mai.
 *
 * Un giocatore non tocca le chiavi del master nemmeno per toglierle.
 */
export function prepareBackup(file, { master = false, limitThread = 0, gladiatorValid = () => true } = {}) {
  if (!file || typeof file !== "object" || file.format !== FORMAT_BACKUP) {
    return { error: "CPRX.BackupNotValid" };
  }
  if (!Number.isInteger(file.version) || file.version > VERSION_BACKUP) {
    return { error: "CPRX.BackupTooMuchNew" };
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
    if (!shapeBackupRight(key, value)) { skipped.push(key); continue; }
    if (key === "gladiator" && !gladiatorValid(value)) { skipped.push(key); continue; }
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
 * Scrive un import preparato. Due aggiornamenti e non uno: prima si
 * tolgono le chiavi, poi si scrivono. In un aggiornamento solo Foundry
 * **fonde** gli oggetti — `casa` importata si sarebbe mescolata con quella
 * di prima, e un arretrato cancellato nel file sarebbe rimasto sulla scheda.
 */
export async function importAgent(actor, { write = {}, remove = [] } = {}) {
  if (!actor?.isOwner) return false;
  // L'archivio nel file e' l'elenco `filo`; sulla scheda e' `posta`, una
  // voce per chiave. Toglierlo vuol dire togliere tutte e due le forme.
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
