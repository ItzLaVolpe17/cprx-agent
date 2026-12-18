/**
 * Esportare e importare un Agent: cosa va nel file e chi importa cosa.
 * Fino alla 0.20 stava in personaggio.js.
 */

import {
  MODULO
} from "./comune.js";
import {
  postaDaVoci, vociFilo
} from "./archivio.js";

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
export const FORMATO_BACKUP = "cprx-agent";
export const VERSIONE_BACKUP = 1;

const CHIAVI_BACKUP_PERSONALI = [
  "setup", "handle", "nomeVero", "saluto", "gps", "agentInterno", "sfondo",
  "contatti", "note", "lavori", "banca", "filo", "letti", "chiamateViste",
  "zpostLette", "richiesteChiuse", "calendario", "bannerVisto",
  "roachrace", "hustool", "patchpro", "braindance", "alex", "fortifyStorico"
];

const CHIAVI_BACKUP_MASTER = [
  "appPossedute", "appInstallate", "corp", "casa", "downtime", "watchbox",
  "brainwasher", "elflines", "sentinel", "arena", "agentDistrutto",
  "corporativo", "traumaExec", "gladiatore"
];

// La forma che ogni chiave deve avere. Una chiave scritta storta si salta,
// invece di finire sulla scheda e rompere la vista che la legge.
const FORMA_BACKUP = {
  // `hustool` e' una lista da sempre: prima non stava qui, e all'import
  // lo storico dei lavoretti si scartava come «forma sbagliata».
  lista: new Set(["contatti", "note", "lavori", "banca", "filo", "zpostLette",
    "richiesteChiuse", "appPossedute", "appInstallate", "hustool", "fortifyStorico"]),
  testo: new Set(["handle", "nomeVero", "saluto", "sfondo", "gladiatore"]),
  vero: new Set(["gps", "agentInterno", "agentDistrutto", "corporativo", "traumaExec"]),
  numero: new Set(["chiamateViste", "bannerVisto"])
};

function formaBackupGiusta(chiave, valore) {
  if (FORMA_BACKUP.lista.has(chiave)) return Array.isArray(valore);
  if (FORMA_BACKUP.testo.has(chiave)) return typeof valore === "string";
  if (FORMA_BACKUP.vero.has(chiave)) return typeof valore === "boolean";
  if (FORMA_BACKUP.numero.has(chiave)) return typeof valore === "number" && Number.isFinite(valore);
  return !!valore && typeof valore === "object" && !Array.isArray(valore);
}

/** Il contenuto del file: solo le chiavi che un import sa rimettere. */
export function datiBackup(flag, { nome = "", versioneModulo = "", quando = 0 } = {}) {
  const dati = {};
  for (const chiave of [...CHIAVI_BACKUP_PERSONALI, ...CHIAVI_BACKUP_MASTER]) {
    if (flag?.[chiave] !== undefined) dati[chiave] = flag[chiave];
  }
  // Nel file l'archivio resta un elenco, qualunque sia la forma sulla scheda:
  // un file esportato da una versione e importato in un'altra si legge
  // sempre allo stesso modo.
  if (flag?.filo !== undefined || flag?.posta !== undefined) dati.filo = vociFilo(flag);
  return {
    formato: FORMATO_BACKUP, versione: VERSIONE_BACKUP,
    modulo: versioneModulo, esportato: quando, nome, dati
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
export function preparaBackup(file, { master = false, limiteFilo = 0, gladiatoreValido = () => true } = {}) {
  if (!file || typeof file !== "object" || file.formato !== FORMATO_BACKUP) {
    return { errore: "CPRX.BackupNonValido" };
  }
  if (!Number.isInteger(file.versione) || file.versione > VERSIONE_BACKUP) {
    return { errore: "CPRX.BackupTroppoNuovo" };
  }
  const dati = file.dati;
  if (!dati || typeof dati !== "object" || Array.isArray(dati)) {
    return { errore: "CPRX.BackupNonValido" };
  }

  const permesse = master
    ? [...CHIAVI_BACKUP_PERSONALI, ...CHIAVI_BACKUP_MASTER]
    : [...CHIAVI_BACKUP_PERSONALI];
  const scrivi = {};
  const togli = [];
  const saltate = [];

  for (const chiave of permesse) {
    if (!(chiave in dati)) { togli.push(chiave); continue; }
    let valore = dati[chiave];
    if (!formaBackupGiusta(chiave, valore)) { saltate.push(chiave); continue; }
    if (chiave === "gladiatore" && !gladiatoreValido(valore)) { saltate.push(chiave); continue; }
    if (chiave === "filo" && limiteFilo > 0 && valore.length > limiteFilo) valore = valore.slice(-limiteFilo);
    scrivi[chiave] = valore;
  }
  for (const chiave of Object.keys(dati)) {
    if (!permesse.includes(chiave)) saltate.push(chiave);
  }

  return {
    scrivi, togli, saltate,
    nome: typeof file.nome === "string" ? file.nome : "",
    esportato: Number.isFinite(file.esportato) ? file.esportato : 0
  };
}

/**
 * Scrive un import preparato. Due aggiornamenti e non uno: prima si
 * tolgono le chiavi, poi si scrivono. In un aggiornamento solo Foundry
 * **fonde** gli oggetti — `casa` importata si sarebbe mescolata con quella
 * di prima, e un arretrato cancellato nel file sarebbe rimasto sulla scheda.
 */
export async function importaAgent(attore, { scrivi = {}, togli = [] } = {}) {
  if (!attore?.isOwner) return false;
  // L'archivio nel file e' l'elenco `filo`; sulla scheda e' `posta`, una
  // voce per chiave. Toglierlo vuol dire togliere tutte e due le forme.
  const cancella = {};
  for (const chiave of [...togli, ...Object.keys(scrivi)]) {
    cancella[`flags.${MODULO}.-=${chiave}`] = null;
    if (chiave === "filo") cancella[`flags.${MODULO}.-=posta`] = null;
  }
  if (Object.keys(cancella).length) await attore.update(cancella);
  const nuovi = {};
  for (const [chiave, valore] of Object.entries(scrivi)) {
    if (chiave === "filo") nuovi[`flags.${MODULO}.posta`] = postaDaVoci(valore);
    else nuovi[`flags.${MODULO}.${chiave}`] = valore;
  }
  if (Object.keys(nuovi).length) await attore.update(nuovi);
  return true;
}
