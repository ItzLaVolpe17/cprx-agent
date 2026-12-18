/**
 * Il personaggio: statistiche e tiri, identita', la prima accensione, casa
 * e vitto, il Quartier Generale, Corp Link, la reputazione, il calendario e
 * il tempo morto.
 *
 * Uno dei pezzi di `agent.js`: vedi «Struttura» in CLAUDE.md.
 */

import {
  APP_ACQUISTABILI, MODULO, TIPO, accredita, trovaEddies, adesso, inCoda
} from "./comune.js";
import {
  elencoGiocatori, postaDaVoci, segnaMovimento, sonoIlPostino, vociFilo
} from "./rete.js";
import {
  ELO_ABBONAMENTO, appInstallate, eloAbbonamentoIncluso, oraMondo,
  statoElflines
} from "./meccaniche.js";
import {
  Agent
} from "./finestra.js";
/* ------------------------------------------------------------------ */
/* Meccaniche delle App                                                 */
/*                                                                      */
/* Le conseguenze si applicano da sole. Ogni scrittura sulla scheda      */
/* passa da un percorso cercato a runtime e sta dentro un try: se il     */
/* sistema cambia nomi, l'App degrada a carta in chat invece di          */
/* rompersi.                                                             */
/* ------------------------------------------------------------------ */

const PERCORSI_STATISTICA = ["stats.%.value", "stats.%.max", "%.value", "%"];

export function statistica(attore, nome) {
  for (const modello of PERCORSI_STATISTICA) {
    const valore = Number(foundry.utils.getProperty(attore?.system ?? {}, modello.replace("%", nome)));
    if (Number.isFinite(valore)) return valore;
  }
  return 0;
}

/** Tiro da Cyberpunk RED: 1d10, il 10 esplode e l'1 morde. */
export async function tiroCpr(modificatore = 0) {
  const primo = await new Roll("1d10").evaluate();
  let dado = primo.total;
  let nota = "";

  if (primo.total === 10) {
    const extra = await new Roll("1d10").evaluate();
    dado += extra.total;
    nota = "critico";
  } else if (primo.total === 1) {
    const extra = await new Roll("1d10").evaluate();
    dado -= extra.total;
    nota = "fumble";
  }

  return { totale: dado + modificatore, dado, modificatore, nota };
}

/**
 * Con che nome l'Agent si rivolge al proprietario: "handle" o "nome". Sono
 * le uniche due possibilita' — il campo libero dove scrivevi un terzo nome
 * qualsiasi non c'e' piu'.
 */
export function salutoCon(attore) {
  return attore?.getFlag(MODULO, "saluto") === "nome" ? "nome" : "handle";
}

/** Handle e nome vero, con i ripieghi: senza handle vale il nome dell'attore. */
export function identita(attore) {
  const handle = (attore?.getFlag(MODULO, "handle") ?? "").trim();
  const nome = (attore?.getFlag(MODULO, "nomeVero") ?? "").trim();
  return {
    handle: handle || attore?.name || "",
    nome: nome || attore?.name || ""
  };
}

/**
 * Numero di serie: e' flavor, ma nasce dall'id dell'attore e quindi resta
 * lo stesso per sempre. Un dato finto che cambia a ogni apertura si nota
 * subito e fa sembrare rotto tutto il resto.
 */
/**
 * Il numero della carta e la sua scadenza. Non sono dati: sono cifre di
 * facciata, ricavate dall'identificativo dell'attore come il seriale, e
 * quindi stabili — la stessa carta a ogni apertura. Il mezzo numero coperto
 * (`4471 ·· ·· 8820`) e' quello che una banca stampa davvero.
 */
export function numeroCarta(attore) {
  const id = attore?.id ?? "";
  let a = 0, b = 0;
  for (let i = 0; i < id.length; i++) {
    a = (a * 41 + id.charCodeAt(i)) % 10000;
    b = (b * 43 + id.charCodeAt(i)) % 10000;
  }
  const q = (n) => String(n).padStart(4, "0");
  return `${q(a)} ·· ·· ${q(b)}`;
}

export function scadenzaCarta(attore) {
  const id = attore?.id ?? "";
  let m = 0;
  for (let i = 0; i < id.length; i++) m = (m * 17 + id.charCodeAt(i)) % 12;
  const anno = istante().getUTCFullYear() + 3;
  return `${String(m + 1).padStart(2, "0")}/${String(anno % 100).padStart(2, "0")}`;
}

export function serialeDi(attore) {
  const id = attore?.id ?? "";
  let a = 0, b = 0;
  for (let i = 0; i < id.length; i++) {
    a = (a * 31 + id.charCodeAt(i)) % 46656;
    b = (b * 37 + id.charCodeAt(i)) % 46656;
  }
  const base36 = (n) => n.toString(36).toUpperCase().padStart(3, "0");
  return `CR-${base36(a)}-${base36(b)}`;
}

/* --- la prima accensione ---------------------------------------------- */

/**
 * Un Agent appena tirato fuori dalla scatola non e' il telefono di nessuno:
 * non sa come ti chiami, che sfondo vuoi, dove abiti. Prima di lasciarti
 * entrare fa la stessa cosa che fa un telefono vero — chiede.
 *
 * Il segno che l'ha gia' fatto e' il flag `setup`. E' una sola chiave e non
 * un conto dei passi: mezzo setup non esiste, o l'hai finito o lo rifai.
 *
 * Le domande sono quelle a cui il modulo sa gia' rispondere da solo se non
 * gliele fai — handle, saluto, tema, sfondo, alloggio, vitto, Agent interno.
 * Nessuna e' una meccanica nuova: e' la stessa roba delle Impostazioni e di
 * Casa, chiesta una volta invece che cercata in due schermate.
 */
export const SETUP_PASSI = ["avvio", "identita", "aspetto", "casa", "dispositivo"];

/**
 * Nomi di strada da cui pescare, per chi al passo dell'identita' resta a
 * guardare il campo vuoto. Sono un suggerimento, non una scelta: il campo
 * resta scrivibile e la pillola lo riempie e basta.
 *
 * Sono un **elenco chiuso** spedito col modulo, come gli sfondi, e non si
 * traducono: un nome di strada e' un nome proprio.
 */
const HANDLE_SUGGERITI = [
  "Nomad", "Static", "Vixen", "Crash", "Halo", "Fuse", "Nyx", "Rook",
  "Ghost", "Sable", "Wire", "Cinder", "Vega", "Ronin", "Echo", "Kestrel",
  "Molotov", "Zenit", "Bishop", "Onyx", "Rasp", "Vetro", "Quarzo", "Lupo"
];

/** Quanti suggerimenti si mostrano. */
const HANDLE_QUANTI = 6;

/**
 * Sei nomi, sempre gli stessi per quel personaggio: nascono dal suo
 * identificativo, come il seriale e come l'onda del braindance. Sei nomi che
 * cambiano a ogni ridisegno sarebbero una slot machine, non un suggerimento.
 */
export function handleSuggeriti(attore) {
  const testo = String(attore?.id ?? "");
  let seme = 7;
  for (let i = 0; i < testo.length; i++) seme = (seme * 31 + testo.charCodeAt(i)) % 2147483647;

  const rimasti = HANDLE_SUGGERITI.slice();
  const scelti = [];
  while (scelti.length < HANDLE_QUANTI && rimasti.length) {
    seme = (seme * 1103515245 + 12345) % 2147483648;
    scelti.push(rimasti.splice(seme % rimasti.length, 1)[0]);
  }
  return scelti;
}

export function setupFatto(attore) {
  // Una volta che il setup e' cominciato decide solo il flag. Senza questo
  // ramo il primo passo si sabotava da solo: scrivi l'handle, l'euristica
  // qui sotto vede un Agent «gia' usato» e ti butta fuori a meta' giro.
  const segno = attore?.getFlag(MODULO, "setup");
  if (segno) return segno.fatto === true;

  // Un Agent gia' usato non si fa riconfigurare: il setup e' arrivato dopo,
  // e senza questo controllo il primo aggiornamento avrebbe messo la
  // schermata di benvenuto davanti a chi gioca con quel telefono da mesi.
  // Basta un segno di vita — un handle scritto, una voce in rubrica, un
  // messaggio in archivio.
  const dati = attore?.flags?.[MODULO] ?? {};
  return !!(dati.handle || dati.nomeVero
    || (Array.isArray(dati.contatti) && dati.contatti.length)
    || (Array.isArray(dati.filo) && dati.filo.length));
}

/**
 * Il ripristino: il telefono torna come appena comprato e riparte dal setup.
 *
 * Cancella quello che sta **sul dispositivo** — identita', preferenze,
 * rubrica, note, lavori, archivio, registro della banca. Non tocca la scheda
 * del personaggio (eddies e reputazione sono suoi, non del telefono) e non
 * tocca le App comprate: quelle sono pagate, e un ripristino non ti
 * ripresenta il conto. Si riscaricano da sole, come dopo un Agent bruciato.
 */
const CHIAVI_RIPRISTINO = [
  "setup", "handle", "nomeVero", "saluto", "gps", "agentInterno", "sfondo",
  "contatti", "note", "lavori", "banca", "filo", "posta", "letti", "chiamateViste", "zpostLette",
  "richiesteChiuse", "casa", "corp", "calendario", "downtime",
  "fortify", "medscan", "ziggurat", "watchbox", "brainwasher", "bigiaaa",
  "hustool", "roachrace", "elflines", "sentinel", "patchpro", "braindance",
  "gladiatore", "bannerVisto", "alex", "fortifyStorico"
];

export async function ripristinaAgent(attore) {
  if (!attore?.isOwner) return false;
  const cancella = {};
  for (const chiave of CHIAVI_RIPRISTINO) cancella[`flags.${MODULO}.-=${chiave}`] = null;
  await attore.update(cancella);
  return true;
}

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

/**
 * L'Agent e' un oggetto: senza quello in inventario il telefono non ce
 * l'hai, e il tasto per aprirlo non deve nemmeno comparire.
 *
 * Il nome e' l'unico appiglio: nel sistema l'Agent e' gear come tutto il
 * resto, e non porta niente che lo distingua a livello di dati.
 *
 * Il confronto e' volutamente largo. Il sistema traduce i compendi con
 * babele, e nelle sue tabelle l'oggetto si chiama "Agent", "Agente",
 * "Agent Interno", "Agente interno", "Internal Agent", "Interner Agent",
 * "Agent wewnetrzny": un `\bagent\b` avrebbe fatto sparire il tasto a
 * tutti i tavoli che giocano in italiano. Vale anche per l'Agent interno,
 * che e' un Agent a tutti gli effetti.
 */
export const NOMI_AGENT = /agent/i;
// Oggetti che hanno "Agent" nel nome ma non sono un Agent: il «Gioco
// Segotari Agent» dei Compendi Extra e' una cartuccia da 20 E$, e con la sola
// regola larga bastava averla in tasca per avere il telefono.
const NOMI_NON_AGENT = /\b(gioc[oh]i?|games?)\b/i;

function eOggettoAgent(nome) {
  return NOMI_AGENT.test(nome ?? "") && !NOMI_NON_AGENT.test(nome ?? "");
}

export function haOggettoAgent(attore) {
  return (attore?.items ?? []).some(i => eOggettoAgent(i.name));
}

/**
 * Chi puo' aprire l'Agent di questo attore. Il master passa sempre: gli
 * serve poter guardare dentro il telefono di chiunque, anche di un NPC a
 * cui non ha mai messo l'oggetto in tasca. L'impostazione di mondo
 * `richiediOggetto` toglie del tutto il vincolo per i tavoli che l'Agent
 * lo danno per scontato.
 */
export function puoAvereAgent(attore) {
  if (!attore) return false;
  if (game.user.isGM) return true;
  if (!game.settings.get(MODULO, "richiediOggetto")) return true;
  return haOggettoAgent(attore);
}

export function haAgentInterno(attore) {
  if (attore.getFlag(MODULO, "agentInterno")) return true;
  return (attore.items ?? []).some(i =>
    NOMI_AGENT.test(i.name ?? "") && /intern|impiant|wewn/i.test(i.name ?? ""));
}

export function agentDistrutto(attore) {
  return attore?.getFlag(MODULO, "agentDistrutto") === true;
}

const NOMI_COMMOZIONE = /commozione|concussion/i;

/** Pesca la ferita critica dai compendi. Se non c'e', restituisce null. */
export async function applicaCommozione(attore) {
  for (const pacchetto of game.packs.filter(p => p.documentName === "Item")) {
    let indice;
    try {
      indice = await pacchetto.getIndex();
    } catch (errore) {
      continue;
    }
    const voce = indice.contents.find(v =>
      /critical/i.test(v.type ?? "") && NOMI_COMMOZIONE.test(v.name ?? ""));
    if (!voce) continue;

    try {
      const documento = await pacchetto.getDocument(voce._id);
      await attore.createEmbeddedDocuments("Item", [documento.toObject()]);
      return documento.name;
    } catch (errore) {
      console.warn("cprx-agent | ferita critica non applicabile:", errore);
      return null;
    }
  }
  return null;
}

/* --- casa e vitto ----------------------------------------------------- */

/**
 * Gli alloggi del manuale, col canone mensile. Il Corporativo non paga: la
 * casa gliela da' l'azienda, ed e' anche il guinzaglio — se perde il posto
 * perde pure il tetto, ma quello e' un fatto da giocare, non da automatizzare.
 */
const ALLOGGI = {
  cubicolo: { etichetta: "CPRX.CasaCubicolo", canone: 200 },
  conapt: { etichetta: "CPRX.CasaConapt", canone: 1000 },
  conaptCorp: { etichetta: "CPRX.CasaConaptCorp", canone: 2000, corporativo: true },
  villa: { etichetta: "CPRX.CasaVilla", canone: 5000, corporativo: true },
  strada: { etichetta: "CPRX.CasaStrada", canone: 0 }
};

/** I livelli di vitto: quanto spendi al mese per mangiare. */
export const VITTO = {
  kibble: { etichetta: "CPRX.VittoKibble", costo: 100 },
  generico: { etichetta: "CPRX.VittoGenerico", costo: 500 },
  buono: { etichetta: "CPRX.VittoBuono", costo: 1000 }
};

/**
 * Le tabelle qui sopra sono quelle del manuale, e restano dove sono: sono la
 * regola scritta. Ma non sono l'unica verita' — il master puo' aggiungere
 * alloggi e vitti suoi e cambiare i canoni di serie, e quello sta
 * nell'impostazione di mondo `casaExtra`:
 *
 *   { alloggi: [{ chiave, nome, canone }], vitti: [...], canoni: { chiave: n } }
 *
 * Una voce del manuale porta `etichetta` (chiave di lingua), una homebrew
 * porta `nome` (testo scritto dal master): `etichettaCasa()` risolve tutti e
 * due i casi, e nessun chiamante deve sapere quale dei due ha in mano.
 *
 * **Nessuno legge piu' `ALLOGGI` e `VITTO` direttamente.** Si passa da
 * `alloggi()` e `vitti()`, altrimenti un canone cambiato dal master vale in
 * una schermata e non nell'altra.
 */
export function casaExtra() {
  const dati = game.settings.get(MODULO, "casaExtra") ?? {};
  return {
    alloggi: Array.isArray(dati.alloggi) ? dati.alloggi : [],
    vitti: Array.isArray(dati.vitti) ? dati.vitti : [],
    canoni: (dati.canoni && typeof dati.canoni === "object") ? dati.canoni : {}
  };
}

export async function scriviCasaExtra(dati) {
  return game.settings.set(MODULO, "casaExtra", { ...casaExtra(), ...dati });
}

/** Il nome da mostrare: chiave di lingua per il manuale, testo per l'homebrew. */
export function etichettaCasa(def) {
  if (!def) return "";
  return def.etichetta ? game.i18n.localize(def.etichetta) : (def.nome || "—");
}

function tabellaCasa(base, chiaveCosto, elenco) {
  const extra = casaExtra();
  const fuse = {};

  for (const [chiave, def] of Object.entries(base)) {
    const scostamento = Number(extra.canoni?.[chiave]);
    fuse[chiave] = {
      ...def,
      [chiaveCosto]: Number.isFinite(scostamento) ? Math.max(0, scostamento) : def[chiaveCosto],
      // Il canone di serie serve alla console, per dire cosa e' stato cambiato.
      base: def[chiaveCosto]
    };
  }

  for (const voce of extra[elenco]) {
    if (!voce?.chiave) continue;
    const costo = Math.max(0, Math.floor(Number(voce[chiaveCosto] ?? voce.canone ?? voce.costo) || 0));
    fuse[voce.chiave] = { nome: voce.nome || voce.chiave, [chiaveCosto]: costo, homebrew: true };
  }

  return fuse;
}

export function alloggi() {
  return tabellaCasa(ALLOGGI, "canone", "alloggi");
}

export function vitti() {
  return tabellaCasa(VITTO, "costo", "vitti");
}

/** Il Corporativo ha casa e vitto pagati dall'azienda. */
const NOMI_CORPORATIVO = /corporate|corporativo|corpo\b/i;

export function eCorporativo(attore) {
  if (attore?.getFlag(MODULO, "corporativo")) return true;
  if (!game.settings.get(MODULO, "corpGratis")) return false;
  return (attore?.items ?? []).some(i =>
    i.type === "role" && NOMI_CORPORATIVO.test(i.name ?? ""));
}

/**
 * Il Quartier Generale, dal DLC «Non c'e' Posto Come Casa».
 *
 * La prima versione era inventata: punti per personaggio, quattro migliorie
 * di cui una (l'orto) che il manuale non ha, e uno sconto d'affitto di un
 * terzo che il manuale non dice. Adesso segue il DLC:
 *
 * - i **PMQG sono della squadra**, non di un personaggio: il GM li assegna
 *   insieme ai PM della colonna Gruppo, e si spendono con una decisione
 *   collettiva — nel modulo un giocatore **propone**, il master **approva**;
 * - le **migliorie sono dodici**, 40 PMQG l'una, ognuna si compra una volta
 *   e prende **un potenziamento** da 40. Due fanno eccezione: la Riduzione
 *   dell'Affitto prende un potenziamento per letto fino a raddoppiare i letti
 *   del QG, il Sostegno Morale fino a dieci;
 * - **i punti non tornano**: il manuale non prevede di smontare, e
 *   un'Autorimessa distrutta li perde per scritto. Togliere una miglioria
 *   dalla console e' una distruzione, non un rimborso;
 * - senza **accesso** al QG i benefici non valgono.
 *
 * Del modulo fanno conti solo due migliorie, perche' sono le due che
 * toccano i soldi che il modulo tiene gia': la Riduzione dell'Affitto (per
 * chi vive nel QG, una categoria piu' in basso nella tabella degli alloggi)
 * e il Sostegno Morale (50 eb in meno di vitto a testa). Il resto sono
 * bonus a prove, guarigione, progetti: stanno scritti nell'App, e li
 * applica il tavolo — la stessa scelta del tempo morto.
 */
export const QG_COSTO = 40;

export const QG_MIGLIORIE = {
  autorimessa: { potenziamenti: 1 },
  addestramento: { potenziamenti: 1 },
  infermeria: { potenziamenti: 1 },
  laboratorio: { potenziamenti: 1 },
  lavagna: { potenziamenti: 1 },
  postazione: { potenziamenti: 1 },
  prigione: { potenziamenti: 1 },
  riduzione: { potenziamenti: "letti" },
  server: { potenziamenti: 1 },
  salotto: { potenziamenti: 1 },
  sostegno: { potenziamenti: 10 },
  studio: { potenziamenti: 1 }
};

/** Quali livelli del Sostegno Morale rimpiazzano un livello piu' basso. */
const QG_SOSTEGNO_SOSTITUISCE = { 4: 1, 8: 6, 9: 4 };
const QG_SCONTO_SOSTEGNO = 50;
const QG_CAPSULA = 100;
const QG_REGISTRO_MASSIMO = 40;
export const QG_PROPOSTE_MASSIME = 5;

/**
 * Il QG come sta nell'impostazione di mondo `qg`, ripulito: chiavi che non
 * esistono fuori, potenziamenti tagliati al massimo, numeri interi.
 */
function pulisciQg(dati) {
  const d = (dati && typeof dati === "object") ? dati : {};
  const letti = Math.max(1, Math.floor(Number(d.letti) || 1));
  const migliorie = {};
  for (const [chiave, valore] of Object.entries(d.migliorie ?? {})) {
    if (!QG_MIGLIORIE[chiave]) continue;
    const massimo = QG_MIGLIORIE[chiave].potenziamenti === "letti" ? letti : QG_MIGLIORIE[chiave].potenziamenti;
    migliorie[chiave] = Math.min(massimo, Math.max(0, Math.floor(Number(valore) || 0)));
  }
  return {
    versione: 1,
    attivo: d.attivo !== false,
    accesso: d.accesso !== false,
    nome: String(d.nome ?? ""),
    luogo: String(d.luogo ?? ""),
    descrizione: String(d.descrizione ?? ""),
    note: String(d.note ?? ""),
    letti,
    pmqg: Math.max(0, Math.floor(Number(d.pmqg) || 0)),
    migliorie,
    postazionePersa: !!d.postazionePersa,
    registro: Array.isArray(d.registro) ? d.registro.slice(-QG_REGISTRO_MASSIMO) : []
  };
}

/** Quanti potenziamenti prende una miglioria in questo QG. */
export function potenziamentiMassimi(qg, chiave) {
  const def = QG_MIGLIORIE[chiave];
  if (!def) return 0;
  return def.potenziamenti === "letti" ? qg.letti : def.potenziamenti;
}

/**
 * I bonus del Sostegno Morale accesi con `n` potenziamenti. Alcuni livelli
 * rimpiazzano uno piu' basso (il 4 il primo, il 9 il quarto, l'8 il sesto):
 * restano solo quelli che nessuno ha rimpiazzato.
 */
export function bonusSostegno(n) {
  const fino = Math.max(0, Math.min(10, Math.floor(Number(n) || 0)));
  const livelli = Array.from({ length: fino }, (_, i) => i + 1);
  const spenti = new Set(livelli.map(l => QG_SOSTEGNO_SOSTITUISCE[l]).filter(Boolean));
  return livelli.filter(l => !spenti.has(l));
}

/**
 * L'affitto «una categoria piu' in basso»: il canone piu' alto fra quelli
 * piu' bassi del tuo, saltando gli alloggi forniti dalla Corp e quelli a
 * zero. Chi sta gia' nel piu' economico paga quanto un Hotel a Capsule
 * ridotto, cioe' 100 eb, se pagava di piu'.
 */
function canoneRidotto(canone, tabella) {
  if (!(canone > 0)) return canone;
  const piuBassi = Object.values(tabella ?? {})
    .filter(d => !d.corporativo && d.canone > 0 && d.canone < canone)
    .map(d => d.canone);
  return piuBassi.length ? Math.max(...piuBassi) : Math.min(canone, QG_CAPSULA);
}

/**
 * Ogni cambiamento del QG e' un ordine, e passa da qui. Torna `{ qg }` con
 * il QG nuovo, o `{ errore }` con il motivo per cui non si puo'. Pura:
 * l'ora del registro arriva nell'ordine (`ora: { quando, mondo }`).
 *
 * La Postazione di Lavoro ha una regola sua: se va persa, spendere PMQG in
 * altro prima di ricostruirla fa andare via il membro della squadra. Non
 * blocca — il manuale da' la scelta — ma l'ordine torna `avviso` e il
 * registro lo scrive.
 */
export function opQg(qgDati, ordine) {
  const qg = pulisciQg(qgDati);
  const o = ordine ?? {};
  const riga = (extra) => ({ id: o.id ?? `${o.ora?.quando ?? 0}-${qg.registro.length}`,
    quando: o.ora?.quando ?? null, mondo: o.ora?.mondo ?? null, chi: o.chi ?? "", ...extra });
  const scrivi = (extra) => { qg.registro = [...qg.registro, riga(extra)].slice(-QG_REGISTRO_MASSIMO); };

  switch (o.azione) {
    case "punti": {
      const delta = Math.trunc(Number(o.delta) || 0);
      const pmqg = Math.max(0, qg.pmqg + delta);
      if (pmqg === qg.pmqg) return { errore: "niente" };
      scrivi({ tipo: "punti", delta: pmqg - qg.pmqg, motivo: String(o.motivo ?? "") });
      qg.pmqg = pmqg;
      return { qg };
    }
    case "compra":
    case "potenzia": {
      const chiave = o.chiave;
      if (!QG_MIGLIORIE[chiave]) return { errore: "chiave" };
      const ha = chiave in qg.migliorie;
      if (o.azione === "compra" && ha) return { errore: "gia" };
      if (o.azione === "potenzia" && !ha) return { errore: "nonCostruita" };
      if (o.azione === "potenzia" && qg.migliorie[chiave] >= potenziamentiMassimi(qg, chiave)) {
        return { errore: "massimo" };
      }
      if (qg.pmqg < QG_COSTO) return { errore: "punti" };

      let avviso = null;
      if (qg.postazionePersa) {
        if (chiave === "postazione") {
          qg.postazionePersa = false;
        } else {
          qg.postazionePersa = false;
          avviso = "postazione";
          scrivi({ tipo: "postazioneVia" });
        }
      }
      qg.pmqg -= QG_COSTO;
      qg.migliorie[chiave] = o.azione === "compra" ? 0 : qg.migliorie[chiave] + 1;
      scrivi({ tipo: o.azione, chiave, livello: qg.migliorie[chiave] });
      return { qg, avviso };
    }
    case "togli": {
      if (!(o.chiave in qg.migliorie)) return { errore: "nonCostruita" };
      delete qg.migliorie[o.chiave];
      if (o.chiave === "postazione") qg.postazionePersa = true;
      scrivi({ tipo: "togli", chiave: o.chiave });
      return { qg };
    }
    case "depotenzia": {
      if (!(qg.migliorie[o.chiave] > 0)) return { errore: "niente" };
      qg.migliorie[o.chiave] -= 1;
      scrivi({ tipo: "depotenzia", chiave: o.chiave, livello: qg.migliorie[o.chiave] });
      return { qg };
    }
    case "lascia": {
      // La squadra rinuncia alla Postazione per sempre: il membro se ne va
      // e la regola smette di pesare.
      if (!qg.postazionePersa) return { errore: "niente" };
      qg.postazionePersa = false;
      scrivi({ tipo: "postazioneVia" });
      return { qg };
    }
    case "dati": {
      for (const campo of ["nome", "luogo", "descrizione", "note"]) {
        if (campo in o) qg[campo] = String(o[campo] ?? "");
      }
      if ("letti" in o) {
        qg.letti = Math.max(1, Math.floor(Number(o.letti) || 1));
        if ("riduzione" in qg.migliorie) qg.migliorie.riduzione = Math.min(qg.migliorie.riduzione, qg.letti);
      }
      return { qg };
    }
    case "accesso":
    case "attivo": {
      qg[o.azione] = !!o.valore;
      if (o.azione === "accesso") scrivi({ tipo: o.valore ? "accessoTorna" : "accessoPerso" });
      return { qg };
    }
  }
  return { errore: "azione" };
}

/** Un'App di serie sta sulla griglia se non vive dentro un'altra — e il QG solo se il tavolo lo usa. */
export function appDiSerieVisibile(chiave, def) {
  if (def?.dentro) return false;
  if (chiave === "qg") return statoQg().attivo;
  return true;
}

export function statoQg() {
  return pulisciQg(game.settings.get(MODULO, "qg"));
}

/** I benefici valgono solo se il tavolo usa il QG e la squadra ci puo' entrare. */
function qgInVigore(qg = statoQg()) {
  return qg.attivo && qg.accesso;
}

export async function scriviQg(qg) {
  return game.settings.set(MODULO, "qg", pulisciQg(qg));
}

/** Le proposte aperte di tutti i personaggi, le piu' vecchie prima. */
export function proposteQg() {
  return game.actors.contents.flatMap(a => {
    const elenco = a.getFlag(MODULO, "qgProposte");
    return (Array.isArray(elenco) ? elenco : [])
      .filter(p => p && QG_MIGLIORIE[p.chiave])
      .map(p => ({ ...p, attoreId: a.id, chi: identita(a).handle }));
  }).sort((a, b) => (a.quando ?? 0) - (b.quando ?? 0));
}

/** Una riga del registro del QG, scritta per chi la legge. */
export function testoRegistroQg(r) {
  const nome = r.chiave ? game.i18n.localize(`CPRX.Qg_${r.chiave}`) : "";
  const chi = r.chi ? ` · ${r.chi}` : "";
  switch (r.tipo) {
    case "punti":
      return game.i18n.format(r.delta > 0 ? "CPRX.QgRegPiu" : "CPRX.QgRegMeno",
        { n: Math.abs(r.delta), motivo: r.motivo ? ` · ${r.motivo}` : "" });
    case "compra": return game.i18n.format("CPRX.QgRegCompra", { nome }) + chi;
    case "potenzia": return game.i18n.format("CPRX.QgRegPotenzia", { nome, n: r.livello }) + chi;
    case "togli": return game.i18n.format("CPRX.QgRegTogli", { nome });
    case "depotenzia": return game.i18n.format("CPRX.QgRegDepotenzia", { nome });
    case "postazioneVia": return game.i18n.localize("CPRX.QgRegPostazioneVia");
    case "accessoPerso": return game.i18n.localize("CPRX.QgRegAccessoPerso");
    case "accessoTorna": return game.i18n.localize("CPRX.QgRegAccessoTorna");
  }
  return "—";
}

/**
 * Il QG della prima versione stava sulle schede: punti e migliorie di ogni
 * personaggio. Alla prima apertura dopo l'aggiornamento il postino li
 * raccoglie nel conto della squadra — le migliorie che esistono anche nel
 * manuale restano costruite, quelle doppie e l'orto (che il manuale non ha)
 * tornano in punti, e chi aveva la riduzione risulta vivere nel QG.
 */
export async function migraQgVecchio() {
  if (game.settings.get(MODULO, "qg")?.versione) return;
  const vecchie = { riduzione: "riduzione", infermeria: "infermeria", salotto: "salotto" };
  const qg = pulisciQg({});
  let trovato = false;
  for (const attore of game.actors.contents) {
    const casa = attore.getFlag(MODULO, "casa");
    if (!casa) continue;
    const punti = Math.max(0, Math.floor(Number(casa.pmqg) || 0));
    const fatte = Array.isArray(casa.migliorie) ? casa.migliorie : [];
    if (!punti && !fatte.length) continue;
    trovato = true;
    qg.pmqg += punti;
    for (const m of fatte) {
      const nuova = vecchie[m];
      if (nuova && !(nuova in qg.migliorie)) qg.migliorie[nuova] = 0;
      else qg.pmqg += QG_COSTO;
    }
    if (fatte.includes("riduzione")) {
      await attore.setFlag(MODULO, "casa", { ...casa, nelQg: true });
    }
  }
  if (trovato) await scriviQg(qg);
  else await game.settings.set(MODULO, "qg", { ...game.settings.get(MODULO, "qg"), versione: 1 });
}

export function statoCasa(attore) {
  const stato = attore?.getFlag(MODULO, "casa") ?? {};
  const corp = eCorporativo(attore);
  const tabellaAlloggi = alloggi();
  const tabellaVitti = vitti();

  const alloggio = tabellaAlloggi[stato.alloggio] ? stato.alloggio
    : (corp ? "conaptCorp" : "conapt");
  const vitto = tabellaVitti[stato.vitto] ? stato.vitto : "generico";

  const canonePieno = corp ? 0 : tabellaAlloggi[alloggio].canone;
  const ciboPieno = corp ? 0 : tabellaVitti[vitto].costo;

  // Il QG della squadra: la Riduzione vale per chi ci vive, il Sostegno
  // Morale per tutti. Senza accesso al QG, nessuno dei due.
  const qg = statoQg();
  const vigore = qgInVigore(qg);
  const nelQg = !!stato.nelQg;
  const canone = vigore && nelQg && "riduzione" in qg.migliorie
    ? canoneRidotto(canonePieno, tabellaAlloggi) : canonePieno;
  const cibo = vigore && "sostegno" in qg.migliorie
    ? Math.max(0, ciboPieno - QG_SCONTO_SOSTEGNO) : ciboPieno;

  return {
    alloggio,
    vitto,
    corporativo: corp,
    canone,
    cibo,
    canonePieno,
    ciboPieno,
    nelQg,
    sconto: (canonePieno - canone) + (ciboPieno - cibo),
    totale: canone + cibo,
    // Quanti mesi il master ha segnato come non pagati.
    arretrati: Number(stato.arretrati) || 0,
    ultimoPagamento: stato.ultimoPagamento ?? null
  };
}

/**
 * Riscuote il mese su tutti quelli in rubrica: canone e vitto. Chi non ha i
 * soldi **non va sotto zero** — gli si segna un mese di arretrato, e cosa
 * succede a chi non paga l'affitto a Night City lo decide il master.
 *
 * Sta fuori dalla console perche' adesso ha due chiamanti: il tasto del
 * master e il calendario, quando il tempo del mondo scavalca il primo del
 * mese. Il conto e' lo stesso in tutti e due i casi.
 */
export async function riscuotiMese({ causale = null } = {}) {
  let pagati = 0;
  let morosi = 0;

  for (const attore of elencoGiocatori()) {
    // Prima degli abbonamenti, e prima del `continue`: un Corporativo la casa
    // non la paga, ma Brainwasher si'.
    await rinnovaAbbonamenti(attore);

    const stato = statoCasa(attore);
    if (stato.totale <= 0) continue;

    const eddies = trovaEddies(attore);
    const puoPagare = eddies.valore !== null && eddies.valore >= stato.totale;
    const attuale = attore.getFlag(MODULO, "casa") ?? {};

    if (puoPagare && await accredita(attore, -stato.totale, causale ?? game.i18n.localize("CPRX.CasaCausale"))) {
      await segnaMovimento(attore, {
        id: foundry.utils.randomID(),
        quando: adesso(), mondo: oraMondo(),
        importo: -stato.totale,
        causale: causale ?? game.i18n.localize("CPRX.CasaCausale"),
        controparte: game.i18n.localize("CPRX.CasaPadrone")
      });
      await attore.setFlag(MODULO, "casa", { ...attuale, ultimoPagamento: adesso(), ultimoPagamentoMondo: oraMondo() });
      pagati += 1;
    } else {
      await attore.setFlag(MODULO, "casa", {
        ...attuale,
        arretrati: (Number(attuale.arretrati) || 0) + 1
      });
      morosi += 1;
    }

    Agent.istanze.get(attore.id)?.aggiorna();
  }

  return { pagati, morosi };
}

/**
 * Le App a canone (`mensile: true` in `APP_ACQUISTABILI`) si pagano ogni primo
 * del mese finche' sono installate. Il Calendario la scadenza la mostrava gia',
 * ma nessuno la riscuoteva. Chi non ha i soldi non va sotto zero, come per
 * l'affitto: l'abbonamento decade e l'App si disinstalla. Resta comprata —
 * reinstallarla paga il mese, ed e' cosi' che si riattiva.
 */
async function rinnovaAbbonamenti(attore) {
  const installate = appInstallate(attore);
  for (const chiave of installate) {
    const def = APP_ACQUISTABILI[chiave];
    if (!def?.mensile || !(def.prezzo > 0)) continue;

    const causale = game.i18n.format("CPRX.AbbonamentoCausale", { app: def.nome });
    if (await accredita(attore, -def.prezzo, causale)) {
      await segnaMovimento(attore, {
        id: foundry.utils.randomID(),
        quando: adesso(), mondo: oraMondo(),
        importo: -def.prezzo,
        causale,
        controparte: def.produttore ?? ""
      });
      continue;
    }

    await attore.setFlag(MODULO, "appInstallate",
      appInstallate(attore).filter(c => c !== chiave));
    await segnaAvviso(attore, {
      genere: "mese",
      titolo: game.i18n.format("CPRX.AbbonamentoScaduto", { app: def.nome }),
      testo: game.i18n.format("CPRX.AbbonamentoScadutoTesto", { app: def.nome, prezzo: def.prezzo })
    });
  }

  // L'abbonamento a Elflines Online non e' l'App: l'Elftracker si compra una
  // volta, il gioco si paga ogni mese. Solo se l'account e' attivo, e solo
  // se il vitto non lo comprende gia'.
  const elo = statoElflines(attore);
  if (!elo || elo.vecchio || !elo.abbonamento || eloAbbonamentoIncluso(attore)) return;
  const causale = game.i18n.localize("CPRX.EloAbbonamentoCausale");
  if (await accredita(attore, -ELO_ABBONAMENTO, causale)) {
    await segnaMovimento(attore, {
      id: foundry.utils.randomID(),
      quando: adesso(), mondo: oraMondo(),
      importo: -ELO_ABBONAMENTO,
      causale,
      controparte: "Segotari"
    });
    return;
  }
  // L'oggetto intero, non solo la chiave: non conta che `setFlag` fonda.
  await attore.setFlag(MODULO, "elflines", { ...attore.getFlag(MODULO, "elflines"), abbonamento: false });
  await segnaAvviso(attore, {
    genere: "mese",
    app: "elflines",
    icona: "fa-solid fa-dungeon",
    titolo: game.i18n.localize("CPRX.EloAbbonamentoScaduto"),
    testo: game.i18n.format("CPRX.EloAbbonamentoScadutoTesto", { prezzo: ELO_ABBONAMENTO })
  });
}

/* --- Corp Link -------------------------------------------------------- */

/**
 * Le Corporazioni del manuale. Quello che sta qui e' la loro scheda —
 * quartier generale, chi comanda, quanta gente ci lavora — e sono dati di
 * ambientazione, non meccaniche: nessuno ci fa un conto sopra.
 *
 * I nomi propri e le cifre stanno in chiaro perche' non si traducono. Quello
 * che e' una frase — settore, uffici, note — passa da una chiave di lingua,
 * altrimenti un tavolo inglese si ritrova «SICUREZZA CORPORATIVA» sullo
 * schermo.
 *
 * Il colore non e' arbitrario: e' quello con cui la Corporazione compare nel
 * prototipo, e diventa la tinta della testata quando l'App e' aperta.
 */
export const CORPORAZIONI = {
  arasaka: {
    nome: "Arasaka", glifo: "亜", colore: "#e03b3b",
    dirigente: "Hanako Arasaka", impiegati: "1 000 000"
  },
  militech: {
    nome: "Militech International", glifo: "▼", colore: "#4a7fe0",
    dirigente: "Donald Lundee", impiegati: "350 000 + 700 000"
  },
  biotechnica: {
    nome: "Biotechnica", glifo: "❦", colore: "#6ee7a8",
    dirigente: "Nicolò Loggagia", impiegati: "36 256"
  },
  traumateam: {
    nome: "Trauma Team", glifo: "✚", colore: "#ff2e6e",
    dirigente: "Carrie Lachanan · Bob Jones", impiegati: "15 000"
  },
  petrochem: {
    nome: "Petrochem", glifo: "◆", colore: "#ffb02e",
    dirigente: "Angus Youngblood", impiegati: "338 000"
  },
  sovoil: {
    nome: "SovOil", glifo: "★", colore: "#d8564f",
    dirigente: "Comitato Centrale", impiegati: "245 000"
  },
  continental: {
    nome: "Continental Brands", glifo: "◗", colore: "#e07a3b",
    dirigente: "Olivia Forsythe", impiegati: "147 000"
  },
  dangergal: {
    nome: "Danger Gal", glifo: "◈", colore: "#c98cff",
    dirigente: "Michiko Sanderson", impiegati: "1 800"
  },
  rocklin: {
    nome: "Rocklin Augmentics", glifo: "R", colore: "#8ec5ff",
    dirigente: "Jacinda Hidalgo", impiegati: "125 000"
  },
  network54: {
    nome: "Network 54", glifo: "◉", colore: "#b06ee7",
    dirigente: "Michelle Dreyer", impiegati: "62 000"
  }
};

/** I colori fra cui sceglie chi si inventa una Corporazione sua. */
export const COLORI_CORP = ["#e03b3b", "#4a7fe0", "#6ee7a8", "#ffb02e", "#c98cff", "#8fa8c8"];

/**
 * Le cinque aree di serie. **Non sono l'archivio**: sono quello che si vede
 * finche' il master non ha scritto un accesso suo per quella Corporazione.
 * Un'App che si apre vuota non dice cos'e', e un master che deve scrivere
 * cinque righe prima di far vedere qualcosa non la usa.
 *
 * Il livello e' la soglia: un'area e' aperta se il badge ci arriva. Vale
 * anche per le aree scritte dal master — lui decide quali sono e a che
 * livello, il confronto lo fa il modulo.
 */
export const AREE_CORP = [
  { chiave: "atrio", livello: 1 },
  { chiave: "uffici", livello: 2 },
  { chiave: "operativi", livello: 3 },
  { chiave: "archivio", livello: 4 },
  { chiave: "eliporto", livello: 5 }
];

/**
 * Cosa puo' scrivere il master nell'archivio di Corp Link. Tre generi, un
 * archivio solo: sono tutte cose che l'azienda dice ai dipendenti, e tenerle
 * in tre impostazioni diverse voleva dire tre volte lo stesso codice.
 */
export const CORP_TIPI = {
  avviso: { etichetta: "CPRX.CorpBacheca" },
  accesso: { etichetta: "CPRX.CorpAccessi" },
  incarico: { etichetta: "CPRX.CorpIncarichi" }
};

export const LIVELLO_CORP_MASSIMO = 5;

/** Il numero di badge: finto come il seriale, e stabile per la stessa ragione. */
function badgeCorp(attore) {
  const id = attore?.id ?? "";
  let n = 0;
  for (let i = 0; i < id.length; i++) n = (n * 29 + id.charCodeAt(i)) % 1000;
  const lettera = String.fromCharCode(65 + (n % 26));
  return `${String(n).padStart(3, "0")}-${lettera}`;
}

/**
 * A che Corporazione rispondi. Sta nel flag `corp`, e puo' essere una del
 * manuale (`chiave`) o una inventata al tavolo (`nome` e `colore` scritti a
 * mano): `statoCorp()` risolve i due casi, e nessun chiamante deve sapere
 * quale dei due ha in mano — la stessa regola di alloggi e vitti.
 *
 * `attivo` non lo scrive il giocatore: un badge lo sospende l'azienda, e al
 * tavolo l'azienda e' il master. Si spegne dalla console.
 */
export function statoCorp(attore) {
  const dati = attore?.getFlag(MODULO, "corp") ?? {};
  const def = CORPORAZIONI[dati.chiave] ?? null;
  const livello = Math.min(LIVELLO_CORP_MASSIMO,
    Math.max(1, Math.floor(Number(dati.livello) || 2)));

  return {
    scelta: !!(def || (dati.nome ?? "").trim()),
    chiave: def ? dati.chiave : "",
    homebrew: !def && !!(dati.nome ?? "").trim(),
    nome: def ? def.nome : (dati.nome ?? "").trim(),
    glifo: def ? def.glifo : ((dati.nome ?? "").trim().charAt(0).toUpperCase() || "?"),
    colore: def ? def.colore : (dati.colore || COLORI_CORP[0]),
    settore: def ? game.i18n.localize(`CPRX.Corp_${dati.chiave}_Settore`)
      : game.i18n.localize("CPRX.CorpIndipendente"),
    qg: def ? game.i18n.localize(`CPRX.Corp_${dati.chiave}_Qg`) : "",
    uffici: def ? game.i18n.localize(`CPRX.Corp_${dati.chiave}_Uffici`) : "",
    note: def ? game.i18n.localize(`CPRX.Corp_${dati.chiave}_Note`) : "",
    dirigente: def ? def.dirigente : "",
    impiegati: def ? def.impiegati : "",
    livello,
    badge: badgeCorp(attore),
    attivo: dati.attivo !== false
  };
}

/**
 * L'archivio aziendale: avvisi, accessi e incarichi che l'azienda mette
 * davanti ai dipendenti.
 *
 * E' un'impostazione di mondo e non un flag, per la stessa ragione del
 * casellario NCPD e del Database Urbano: non appartiene a nessun
 * personaggio. **Ci scrive solo il master**, dalla console; l'App legge e
 * basta, e infatti li' dentro non c'e' un solo tasto di scrittura.
 *
 * Una voce con `corp: "*"` vale per tutte le Corporazioni — un avviso della
 * NET che riguarda chiunque abbia un badge.
 *
 *   { id, corp, tipo, titolo, testo, tag, livello, importo, quando }
 *
 * `livello` lo legge solo un accesso (e' la soglia del badge), `importo`
 * solo un incarico. Una chiave in piu' su una voce che non la usa costa
 * meno di tre archivi da tenere allineati.
 */
export function corpArchivio(chiave = null, tipo = null) {
  const dati = game.settings.get(MODULO, "corpArchivio");
  let voci = Array.isArray(dati) ? dati : [];

  if (chiave !== null) voci = voci.filter(v => v.corp === "*" || v.corp === chiave);
  if (tipo !== null) voci = voci.filter(v => (v.tipo ?? "avviso") === tipo);

  return voci.slice().sort((a, b) => (b.quando ?? 0) - (a.quando ?? 0));
}

export async function scriviCorpArchivio(voci) {
  return game.settings.set(MODULO, "corpArchivio", voci);
}

/**
 * Come si chiama un'App **su quel telefono**. Per tutte e' il nome del
 * prodotto; per Corp Link e' la Corporazione per cui lavori, perche' sul
 * telefono di un dipendente Arasaka l'icona dice «Arasaka».
 *
 * Sta in un posto solo: griglia, testata e App Store passano di qui, e
 * l'unico che resta al nome del prodotto e' il catalogo — li' stai
 * guardando cosa scarichi, non cosa hai.
 */
export function nomeAppPer(attore, chiave) {
  const def = APP_ACQUISTABILI[chiave];
  if (!def) return "";
  if (chiave !== "corp") return def.nome;

  const corp = statoCorp(attore);
  return corp.scelta ? corp.nome : def.nome;
}

/* --- reputazione ------------------------------------------------------ */

/**
 * La reputazione sta sulla scheda, e il sistema la tiene **gia' fatta**:
 * `system.reputation` e' un ledger — `value` piu' `transactions`, coppie
 * `[cosa e' cambiato, perche']` — con la stessa forma di `wealth`.
 *
 * Quindi qui non si tiene niente. Nessun secondo numero, nessun secondo
 * registro: sarebbero due verita' destinate a divergere, la stessa ragione
 * per cui la Banca non tiene un saldo suo. L'Agent legge e basta, e quando
 * scrive passa da `deltaLedgerProperty()`, che e' l'API del sistema e
 * aggiorna valore e registro insieme.
 *
 * Il percorso non e' indovinato: sta in
 * `modules/datamodels/actor/mixins/common-schema.js` e lo usa
 * `_createFacedownRoll()` per tirare COOL + REP.
 */
export function trovaReputazione(attore) {
  const rep = attore?.system?.reputation;
  if (!rep || typeof rep !== "object") return { valore: null, registro: [] };

  const valore = Number(rep.value);
  return {
    valore: Number.isFinite(valore) ? valore : null,
    // Le transazioni del sistema sono array di stringhe: `[frase, motivo]`.
    registro: Array.isArray(rep.transactions) ? rep.transactions : []
  };
}

/**
 * I livelli della tabella del manuale: quanto lontano arriva il tuo nome.
 * `da` e' il valore minimo del livello, e l'ultimo prende tutto il resto.
 *
 * Le soglie sono qui e non in un'impostazione perche' sono la tabella, non
 * una preferenza: chi gioca con numeri diversi cambia questa riga. Il
 * confine oltre il quale «ti conoscono in citta'» invece e' un'impostazione
 * (`repPubblica`), perche' quello e' il punto in cui un tavolo decide
 * quanto pesa la fama, e cambia da campagna a campagna.
 */
export const LIVELLI_REP = [
  { da: 9, etichetta: "CPRX.RepLeggenda" },
  { da: 7, etichetta: "CPRX.RepRegione" },
  { da: 5, etichetta: "CPRX.RepCitta" },
  { da: 3, etichetta: "CPRX.RepQuartiere" },
  { da: 1, etichetta: "CPRX.RepGiro" },
  { da: -99, etichetta: "CPRX.RepNessuno" }
];

export function livelloRep(valore) {
  const n = Number(valore);
  if (!Number.isFinite(n)) return LIVELLI_REP[LIVELLI_REP.length - 1];
  return LIVELLI_REP.find(l => n >= l.da) ?? LIVELLI_REP[LIVELLI_REP.length - 1];
}

/** Sopra questa soglia il nome gira da solo: non serve conoscerti. */
export function repPubblica(valore) {
  const soglia = Number(game.settings.get(MODULO, "repPubblica"));
  const n = Number(valore);
  return Number.isFinite(n) && Number.isFinite(soglia) && n >= soglia;
}

/**
 * Muove la reputazione passando dal sistema: `deltaLedgerProperty` scrive
 * il valore **e** la riga nel registro, con la frase gia' tradotta nella
 * lingua del tavolo. Farlo a mano vorrebbe dire scrivere due campi e
 * inventarsi la frase, cioe' rifare peggio una cosa che c'e'.
 */
export async function muoviReputazione(attore, quanto, motivo) {
  const delta = Math.trunc(Number(quanto));
  if (!attore?.isOwner || !Number.isFinite(delta) || delta === 0) return false;

  if (typeof attore.deltaLedgerProperty !== "function") {
    console.warn("cprx-agent | il sistema non espone deltaLedgerProperty");
    return false;
  }

  try {
    await attore.deltaLedgerProperty("reputation", delta,
      motivo || game.i18n.localize("CPRX.RepSenzaMotivo"));
    return true;
  } catch (errore) {
    console.warn("cprx-agent | reputazione non scrivibile:", errore);
    return false;
  }
}

/* --- calendario e downtime -------------------------------------------- */

export const ORA = 3600;
export const GIORNO = 24 * ORA;
export const SETTIMANA = 7 * GIORNO;

/**
 * Foundry conta il tempo in secondi da uno zero senza data: `worldTime` e'
 * un contatore, non un calendario. La data la fa questo blocco, mettendo
 * quello zero su un giorno vero — l'impostazione `dataZero`, di serie il
 * primo gennaio 2045, che e' l'anno in cui comincia Cyberpunk RED.
 *
 * I conti si fanno **in UTC**, e non e' pignoleria: con l'ora locale un
 * mondo giocato a cavallo del cambio dell'ora legale sposta la mezzanotte
 * di sessanta minuti, e i giorni cominciano a scivolare. `Date.UTC` piu' i
 * `getUTC*` tengono i giorni larghi esattamente 86400 secondi.
 *
 * Il resto — quanti giorni ha febbraio, i bisestili, che giorno della
 * settimana era — lo sa gia' `Date`. Non c'e' nessuna aritmetica di
 * calendario scritta a mano qui, ed e' voluto: e' il genere di codice che
 * sembra giusto per anni e poi sbaglia un anno su quattro.
 */
export function dataZero() {
  const scritta = String(game.settings.get(MODULO, "dataZero") ?? "").trim();
  const pezzi = /^(\d{1,5})-(\d{1,2})-(\d{1,2})$/.exec(scritta);
  if (!pezzi) return Date.UTC(2045, 0, 1);
  return Date.UTC(Number(pezzi[1]), Number(pezzi[2]) - 1, Number(pezzi[3]));
}

/** La data del mondo, come oggetto `Date` da leggere con i `getUTC*`. */
export function istante(secondi = null) {
  const t = secondi === null ? (game.time?.worldTime ?? 0) : secondi;
  return new Date(dataZero() + t * 1000);
}

/** `YYYY-MM-DD`: la chiave con cui un evento si aggancia a un giorno. */
export function chiaveGiorno(data) {
  const m = String(data.getUTCMonth() + 1).padStart(2, "0");
  const g = String(data.getUTCDate()).padStart(2, "0");
  return `${data.getUTCFullYear()}-${m}-${g}`;
}

export function daChiaveGiorno(chiave) {
  const pezzi = /^(\d{1,5})-(\d{1,2})-(\d{1,2})$/.exec(String(chiave ?? ""));
  if (!pezzi) return null;
  return new Date(Date.UTC(Number(pezzi[1]), Number(pezzi[2]) - 1, Number(pezzi[3])));
}

/**
 * L'identificativo della settimana: quante settimane sono passate dallo
 * zero dell'orologio. Serve al downtime, che si dichiara "a settimana" e ha
 * bisogno di una chiave stabile su cui appoggiarsi.
 *
 * **Non e' un numero da mostrare.** In un mondo dove qualcuno ha gia'
 * spostato `worldTime` — e capita, basta un modulo di calendario passato di
 * li' una volta — questo vale cinquemila, e «settimana 5492» non dice
 * niente a nessuno. Per l'utente c'e' `settimanaDellAnno()`.
 */
export function settimanaDiGioco(secondi = null) {
  const t = secondi === null ? (game.time?.worldTime ?? 0) : secondi;
  return Math.floor(t / SETTIMANA) + 1;
}

/**
 * La settimana dell'anno, contata come ISO 8601: la settimana 1 e' quella
 * che contiene il primo giovedi' dell'anno. E' il numero che si mostra —
 * sta sempre fra 1 e 53, e non dipende da dove qualcuno ha lasciato
 * l'orologio del mondo.
 *
 * Si conta sul giovedi' della settimana proprio per questo: il giovedi' e'
 * l'unico giorno che cade sempre nell'anno a cui la settimana appartiene,
 * anche quando la settimana sta a cavallo di due anni.
 */
export function settimanaDellAnno(data = null) {
  const d = data ?? istante();
  const g = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));

  // Al giovedi' della stessa settimana, con la settimana che parte lunedi'.
  g.setUTCDate(g.getUTCDate() - ((g.getUTCDay() + 6) % 7) + 3);

  const primoGiovedi = new Date(Date.UTC(g.getUTCFullYear(), 0, 4));
  primoGiovedi.setUTCDate(
    primoGiovedi.getUTCDate() - ((primoGiovedi.getUTCDay() + 6) % 7) + 3);

  return 1 + Math.round((g - primoGiovedi) / (7 * 86400000));
}

/**
 * Il numero da mostrare per una chiave di settimana gia' archiviata: si
 * torna al suo primo istante e si legge che settimana dell'anno era. Cosi'
 * lo storico del downtime non mostra chiavi a cinque cifre.
 */
export function etichettaSettimana(chiave) {
  return settimanaDellAnno(istante((Number(chiave) - 1) * SETTIMANA));
}

export function formattaData(data, opzioni = { weekday: "long", day: "numeric", month: "long", year: "numeric" }) {
  return data.toLocaleDateString(game.i18n.lang, { ...opzioni, timeZone: "UTC" });
}

/**
 * Le attivita' di downtime. Sono **etichette, non meccaniche**: il modulo
 * non tira niente e non tocca la scheda. Il giocatore dichiara cosa fa
 * nella settimana, il master legge, decide e scrive l'esito.
 *
 * E' deliberato. Automatizzare la cura, gli IP o la paga voleva dire
 * indovinare dove stanno sulla scheda, che e' la trappola gia' pagata con
 * gli effetti: quando il sistema rinomina un campo, l'automatismo smette di
 * funzionare senza dirlo. Qui non c'e' niente che possa rompersi in
 * silenzio, perche' non c'e' niente di automatico.
 */
export const ATTIVITA = {
  riposo: { etichetta: "CPRX.DtRiposo", icona: "fa-solid fa-bed" },
  cura: { etichetta: "CPRX.DtCura", icona: "fa-solid fa-kit-medical" },
  allenamento: { etichetta: "CPRX.DtAllenamento", icona: "fa-solid fa-dumbbell" },
  lavoro: { etichetta: "CPRX.DtLavoro", icona: "fa-solid fa-hammer" },
  contatti: { etichetta: "CPRX.DtContatti", icona: "fa-solid fa-handshake" },
  officina: { etichetta: "CPRX.DtOfficina", icona: "fa-solid fa-screwdriver-wrench" },
  rete: { etichetta: "CPRX.DtRete", icona: "fa-solid fa-network-wired" },
  strada: { etichetta: "CPRX.DtStrada", icona: "fa-solid fa-masks-theater" },
  affari: { etichetta: "CPRX.DtAffari", icona: "fa-solid fa-ellipsis" }
};

/**
 * La griglia di un mese: sette colonne, la settimana che comincia di
 * lunedi' come in Europa, e i giorni che sporgono dal mese resi lo stesso —
 * spenti — perche' una griglia con dei buchi si legge peggio di una piena.
 *
 * `scarto` e' in mesi da adesso, non una data: sfogliare avanti e indietro
 * non deve sapere quanti giorni ha il mese in cui sei. `Date.UTC`
 * normalizza da solo, quindi mese 12 diventa gennaio dell'anno dopo e mese
 * -1 dicembre di quello prima, senza un `if` in vista.
 *
 * Sta fuori dalla finestra perche' e' una funzione pura, e una funzione
 * pura si puo' provare: `verifica-tempo.cjs` la esegue davvero, questa,
 * non una sua copia.
 */
export function grigliaMese(scarto = 0, riferimento = null) {
  const oggi = riferimento ?? istante();
  const primo = new Date(Date.UTC(oggi.getUTCFullYear(), oggi.getUTCMonth() + scarto, 1));

  // Il giorno zero del mese seguente e' l'ultimo di questo: e' cosi' che si
  // chiede a `Date` quanti giorni ha un mese senza saperlo.
  const giorniNelMese = new Date(Date.UTC(
    primo.getUTCFullYear(), primo.getUTCMonth() + 1, 0)).getUTCDate();

  // `getUTCDay()` mette la domenica a 0: qui la settimana comincia di
  // lunedi', quindi si ruota.
  const primaCasella = (primo.getUTCDay() + 6) % 7;
  const celle = [];

  const cella = (indice) => new Date(Date.UTC(
    primo.getUTCFullYear(), primo.getUTCMonth(), indice - primaCasella + 1));

  for (let i = 0; i < primaCasella; i += 1) {
    const data = cella(i);
    celle.push({ chiave: chiaveGiorno(data), numero: data.getUTCDate(), fuori: true });
  }

  for (let g = 1; g <= giorniNelMese; g += 1) {
    const data = new Date(Date.UTC(primo.getUTCFullYear(), primo.getUTCMonth(), g));
    celle.push({ chiave: chiaveGiorno(data), numero: g });
  }

  // La coda si riempie fino a chiudere l'ultima riga, cosi' la griglia
  // resta rettangolare invece di finire a scaletta.
  while (celle.length % 7 !== 0) {
    const data = cella(celle.length);
    celle.push({ chiave: chiaveGiorno(data), numero: data.getUTCDate(), fuori: true });
  }

  return { primo, giorniNelMese, primaCasella, celle };
}

/**
 * Il `worldTime` che corrisponde a una data e un'ora scritte a mano.
 * L'inverso di `istante()`: la data e' quella che si legge nel calendario,
 * il numero e' quello che Foundry tiene.
 *
 * Torna `null` se la data non sta in piedi, invece di ripiegare su
 * qualcosa: qui un ripiego silenzioso vorrebbe dire spostare la campagna a
 * un anno che nessuno ha chiesto.
 */
export function tempoDaData(giorno, orario = "00:00") {
  const data = daChiaveGiorno(giorno);
  if (!data) return null;

  const pezzi = /^(\d{1,2}):(\d{2})$/.exec(String(orario ?? "").trim());
  const ore = pezzi ? Number(pezzi[1]) : 0;
  const minuti = pezzi ? Number(pezzi[2]) : 0;
  if (ore > 23 || minuti > 59) return null;

  return Math.round((data.getTime() - dataZero()) / 1000) + ore * ORA + minuti * 60;
}

/**
 * Quanti secondi mancano al primo del mese prossimo. Un mese **non e'** un
 * numero fisso di secondi: saltare "trenta giorni" fa scivolare la data di
 * qualche giorno all'anno, e dopo un po' il primo del mese non cade piu' il
 * primo del mese.
 */
export function secondiAlMeseProssimo(riferimento = null) {
  const ora = riferimento ?? istante();
  const prossimo = Date.UTC(ora.getUTCFullYear(), ora.getUTCMonth() + 1, 1);
  return Math.round((prossimo - ora.getTime()) / 1000);
}

/**
 * Le iniziali sopra la griglia. Sono chiavi di lingua e non
 * `toLocaleDateString`: una lettera sola va scelta a mano lingua per lingua
 * — in italiano M vale per martedi' e mercoledi', e vanno distinte.
 */
export const GIORNI_INIZIALI = [
  "CPRX.GiornoLun", "CPRX.GiornoMar", "CPRX.GiornoMer",
  "CPRX.GiornoGio", "CPRX.GiornoVen", "CPRX.GiornoSab", "CPRX.GiornoDom"
];

/** Il calendario condiviso: lo compila il master, lo legge il tavolo. */
export function calendarioVoci() {
  const dati = game.settings.get(MODULO, "calendario");
  return Array.isArray(dati?.voci) ? dati.voci : [];
}

/**
 * Quello che il tavolo vede. Un evento `privato` e' un appunto del master —
 * «qui arriva la retata», «scade il debito con Rogue» — e dal telefono di un
 * giocatore non si legge. Gli eventi scritti prima che la scelta esistesse
 * non hanno la chiave, ed erano pubblici: restano pubblici.
 */
export function calendarioPubblico() {
  return calendarioVoci().filter(v => !v.privato);
}

export async function scriviCalendario(voci) {
  return game.settings.set(MODULO, "calendario", { voci });
}

/**
 * Gli incarichi del master. Stanno in un archivio di mondo e non sulle
 * schede, come il calendario: un incarico «per tutti» e' uno, e quando il
 * master lo chiude si chiude sul telefono di tutti — copiato su sei schede
 * sarebbero sei incarichi da tenere allineati. `per` vale `"*"` (tutto il
 * tavolo) o l'id di un attore (un incarico personale).
 *
 * Gli incarichi che un giocatore si scrive da solo restano nel flag
 * `lavori` della sua scheda: sono appunti suoi, e il master non li tocca.
 */
export const INCARICO_STATI = ["proposto", "corso", "concluso", "fallito"];

export function incarichiVoci() {
  const dati = game.settings.get(MODULO, "incarichi");
  return Array.isArray(dati) ? dati : [];
}

export function incarichiPer(attore) {
  if (!attore) return [];
  return incarichiVoci().filter(v => v.per === "*" || v.per === attore.id);
}

export async function scriviIncarichi(voci) {
  return game.settings.set(MODULO, "incarichi", voci);
}

/** A chi arriva un incarico: tutto il tavolo, o la scheda a cui e' dato. */
export function destinatariIncarico(voce) {
  if (voce.per === "*") return elencoGiocatori();
  const attore = game.actors.get(voce.per);
  return attore ? [attore] : [];
}

export function etichettaStatoIncarico(stato) {
  const s = INCARICO_STATI.includes(stato) ? stato : "proposto";
  return game.i18n.localize(`CPRX.Stato${s.charAt(0).toUpperCase()}${s.slice(1)}`);
}

/** Le dichiarazioni di downtime di un personaggio, dalla piu' recente. */
export function downtimeDi(attore) {
  const voci = attore?.getFlag(MODULO, "downtime");
  return Array.isArray(voci) ? [...voci].sort((a, b) => b.settimana - a.settimana) : [];
}

export async function scriviDowntime(attore, voci) {
  return attore.setFlag(MODULO, "downtime", voci);
}

/**
 * Gli avvisi del calendario: «nuova settimana», «nuovo mese, canone
 * addebitato». Non passano dal filo — non sono corrispondenza, non hanno un
 * mittente e non si risponde — quindi hanno un flag loro, che le notifiche
 * della home leggono come quarta sorgente.
 */
const AVVISI_MASSIMI = 20;

/**
 * Un avviso puo' venire anche da fuori del calendario — un commento sotto
 * il tuo post di Garden, un evento che il master ha reso pubblico — e
 * allora porta `app` e `icona` suoi. Con `squilla: true` chi possiede la
 * scheda lo sente anche: la riga nel quadro da sola non la vede nessuno
 * finche' non torna alla home (vedi l'hook `updateActor`).
 */
export function segnaAvviso(attore, avviso) {
  // In coda per scheda: due avvisi scritti insieme — un incarico nuovo
  // mentre scatta il mese — leggevano lo stesso elenco, e uno spariva.
  return inCoda(`avvisi:${attore?.id ?? ""}`, () => {
    const attuali = attore.getFlag(MODULO, "calendario")?.avvisi ?? [];
    const avvisi = [...(Array.isArray(attuali) ? attuali : []), {
      id: foundry.utils.randomID(),
      quando: adesso(), mondo: oraMondo(),
      ...avviso
    }].slice(-AVVISI_MASSIMI);

    return attore.setFlag(MODULO, "calendario", { avvisi });
  });
}

export function avvisiDi(attore) {
  const avvisi = attore?.getFlag(MODULO, "calendario")?.avvisi;
  return Array.isArray(avvisi) ? avvisi : [];
}

/**
 * Quante volte, andando da `prima` a `dopo`, si e' scavalcato il primo del
 * mese. Serve a sapere quanti canoni addebitare quando il master salta un
 * trimestre in un colpo solo.
 */
function mesiScavalcati(prima, dopo) {
  const a = istante(prima);
  const b = istante(dopo);
  return (b.getUTCFullYear() - a.getUTCFullYear()) * 12 + (b.getUTCMonth() - a.getUTCMonth());
}

/**
 * Il tempo e' avanzato: si guarda cosa e' stato scavalcato e si tirano le
 * conseguenze. Gira su **un GM solo** — lo stesso eletto che fa il postino —
 * altrimenti con tre GM collegati l'affitto si pagherebbe tre volte.
 *
 * Solo in avanti: se il master riporta indietro l'orologio non succede
 * niente, e riavanzando il mese **riscatta**. Rimettere indietro il tempo e'
 * una correzione, e correggere non deve svuotare i portafogli.
 */
const MESI_MASSIMI_IN_UN_COLPO = 12;

/**
 * La marca che dice «questo non e' tempo che passa, e' la data che viene
 * messa a mano». Viaggia nelle opzioni di `game.time.advance()`, che
 * Foundry porta fino all'hook su tutti i client (`GameTime.onUpdateWorldTime`
 * gliele passa come terzo argomento).
 *
 * Serve perche' spostare la campagna dal 2075 al 2045 sono trent'anni di
 * scarto: senza la marca, l'hook conterebbe trecentosessanta primi del mese
 * e scalerebbe dodici canoni a gente che non ha ancora giocato un turno.
 * Impostare la data e' configurazione, non tempo che passa.
 */
export const SALTO_MANUALE = "cprxSalto";

export async function tempoAvanzato(nuovo, delta, opzioni = {}) {
  if (opzioni?.[SALTO_MANUALE]) return;
  if (!sonoIlPostino()) return;
  if (!(delta > 0)) return;

  const prima = nuovo - delta;
  const settimane = settimanaDiGioco(nuovo) - settimanaDiGioco(prima);
  const mesi = Math.min(mesiScavalcati(prima, nuovo), MESI_MASSIMI_IN_UN_COLPO);
  const automatico = game.settings.get(MODULO, "mesiAuto") !== false;

  for (let i = 0; i < mesi && automatico; i += 1) {
    const esito = await riscuotiMese({ causale: game.i18n.localize("CPRX.CasaCausale") });
    ui.notifications.info(game.i18n.format("CPRX.CasaRiscosso", esito));
  }

  if (settimane <= 0 && !(mesi > 0 && automatico)) return;

  const data = formattaData(istante(nuovo));
  for (const attore of elencoGiocatori()) {
    if (mesi > 0 && automatico) {
      await segnaAvviso(attore, {
        genere: "mese",
        titolo: game.i18n.localize("CPRX.AvvisoMese"),
        testo: game.i18n.format("CPRX.AvvisoMeseTesto", { data })
      });
    } else if (settimane > 0) {
      await segnaAvviso(attore, {
        genere: "settimana",
        titolo: game.i18n.localize("CPRX.AvvisoSettimana"),
        testo: game.i18n.format("CPRX.AvvisoSettimanaTesto", {
          numero: settimanaDellAnno(istante(nuovo)), data
        })
      });
    }
  }
}

/* ------------------------------------------------------------------ */
/* La sessione                                                          */
/*                                                                      */
/* Il riepilogo della console: cosa e' successo al tavolo da quando la  */
/* sessione e' cominciata. Non tiene un registro suo — legge quelli che */
/* ci sono gia' (banca, filo, ledger del sistema) e li taglia sull'ora  */
/* d'inizio. L'unica cosa scritta e' quell'ora, piu' una fotografia di  */
/* soldi e REP: il ledger della reputazione non ha date, e senza la     */
/* fotografia «quanta REP stasera» non si saprebbe.                     */
/* ------------------------------------------------------------------ */

/**
 * Dopo quanto una sessione si considera finita. Al primo avvio di un GM,
 * se l'ultima e' cominciata prima di cosi', ne comincia una nuova da sola:
 * una sessione non dura dodici ore, e un master che si scorda di premere
 * «nuova sessione» non deve trovarsi il riepilogo di tre serate insieme.
 */
export const SESSIONE_SCADE = 12 * 60 * 60 * 1000;

export function sessioneCorrente() {
  const dati = game.settings.get(MODULO, "sessione");
  return dati && Number.isFinite(dati.inizio) ? dati : null;
}

/** Comincia una sessione adesso: l'ora, e la fotografia del tavolo. */
export async function nuovaSessione() {
  if (!game.user.isGM) return null;
  const eddies = {};
  const rep = {};
  for (const attore of elencoGiocatori()) {
    eddies[attore.id] = trovaEddies(attore).valore;
    rep[attore.id] = trovaReputazione(attore).valore;
  }
  const dati = { inizio: adesso(), mondo: oraMondo(), eddies, rep };
  await game.settings.set(MODULO, "sessione", dati);
  return dati;
}

/** Al primo avvio del postino: se l'ultima sessione e' vecchia, ne apre una. */
export async function sessioneAutomatica(adesso = adesso()) {
  if (!game.user.isGM || !sonoIlPostino()) return;
  const sessione = sessioneCorrente();
  if (sessione && adesso - sessione.inizio < SESSIONE_SCADE) return;
  await nuovaSessione();
}

/**
 * Il riassunto di un personaggio da un istante in poi. Pura: riceve i
 * registri gia' letti, e `verifica-sessione.cjs` la prova cosi'.
 *
 * Tutto si taglia su `quando` — l'ora vera — e non su `mondo`: la sessione
 * e' una serata al tavolo, e in una serata il master puo' far passare un
 * mese di gioco o nemmeno un minuto.
 *
 * Una chiamata conta una volta sola, anche se nel filo e' una catena di
 * squillo, risposta e chiusura. Le voci senza `quando` sono di prima.
 */
export function riassuntoSessione({ id, banca = [], filo = [], eddies = {}, rep = {} } = {}, inizio = 0) {
  const dopo = (v) => Number.isFinite(v?.quando) && v.quando >= inizio;

  const movimenti = banca.filter(dopo)
    .map(v => ({ importo: Number(v.importo) || 0, causale: v.causale ?? "", controparte: v.controparte ?? "", quando: v.quando }))
    .filter(v => v.importo !== 0)
    .sort((a, b) => a.quando - b.quando);
  const entrate = movimenti.filter(v => v.importo > 0).reduce((somma, v) => somma + v.importo, 0);
  const uscite = movimenti.filter(v => v.importo < 0).reduce((somma, v) => somma - v.importo, 0);

  const sms = { inviati: 0, ricevuti: 0 };
  const mail = { inviate: 0, ricevute: 0 };
  const chiamate = new Set();
  const visti = new Set();
  for (const v of filo) {
    if (!dopo(v)) continue;
    // La stessa voce puo' stare due volte se la giacenza e' passata due
    // volte prima di essere archiviata: si conta per `idVoce`.
    if (v.idVoce) {
      if (visti.has(v.idVoce)) continue;
      visti.add(v.idVoce);
    }
    const mia = v.daAttore === id;
    if (v.tipo === TIPO.SMS) sms[mia ? "inviati" : "ricevuti"] += 1;
    else if (v.tipo === TIPO.EMAIL) mail[mia ? "inviate" : "ricevute"] += 1;
    else if (v.tipo === TIPO.CHIAMATA && v.idChiamata) chiamate.add(v.idChiamata);
  }

  const differenza = (prima, adesso) =>
    Number.isFinite(prima) && Number.isFinite(adesso) ? adesso - prima : null;
  const deltaEddies = differenza(eddies.inizio, eddies.ora);
  const deltaRep = differenza(rep.inizio, rep.ora);

  return {
    movimenti, entrate, uscite, deltaEddies, deltaRep, sms, mail,
    chiamate: chiamate.size,
    attivo: movimenti.length > 0 || sms.inviati + sms.ricevuti + mail.inviate + mail.ricevute > 0
      || chiamate.size > 0 || !!deltaEddies || !!deltaRep
  };
}
