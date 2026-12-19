/**
 * Le App del DLC «Tutto sugli Agent»: le regole in cima, poi HusTool,
 * WatchBox, Alex, Big IAAA e Brainwasher.
 * Fino alla 0.20 stava in meccaniche.js.
 */

import {
  APP_PURCHASABLE, MODULE, now
} from "./common.js";
import {
  timeWorld
} from "./clock.js";
import {
  DAY, markNotice
} from "./time.js";
import {
  readEntries
} from "./data.js";

/* ------------------------------------------------------------------ */
/* Le App del DLC «Tutto sugli Agent»                                   */
/*                                                                      */
/* Le regole vengono dal manuale e sono tutte qui in cima, dove si       */
/* leggono insieme. Dove il manuale tace — Roach Race non ha numeri —  */
/* non c'e' una regola finta: c'e' una corsa da bar e basta.             */
/* ------------------------------------------------------------------ */

/**
 * Il bonus che un Agent da' alle Prove di Archivistica: +2 di serie, +3 con
 * Big IAAA installata. L'effetto scrive la **differenza**, perche' il +2 di
 * base ce l'ha gia' chi ha un Agent in mano e non lo mette questo modulo.
 */
export const IAAA_BONUS_BASE = 2;
export const IAAA_BONUS_BIG = 3;

/**
 * Come si chiama Archivistica sulla scheda. Il confronto e' sul nome perche'
 * i compendi passano da babele — in inglese e' «Library Search», in italiano
 * «Archivistica», e le due parole non si somigliano nemmeno. La stessa
 * ragione per cui `NOMI_ESPERTO_LOCALE` esiste.
 */
export const NAMES_LIBRARY_SEARCH = /library search|archivistica|bibliotheks|recherche|biblioteca/i;

/** Quanto ci mette WatchBox a mappare la stanza, e quanto e' grande. */
export const WATCHBOX_MAPPING = 300;
export const WATCHBOX_SIDE = 20;
export const WATCHBOX_DV_STEALTH = 13;

/** Un lavoretto di HusTool: mezz'ora, dieci eurodollari. */
export const HUSTOOL_DURATION = 1800;
export const HUSTOOL_PAY = 10;

/**
 * Cosa ti propone HusTool. Sono **titoli e basta**: ogni lavoretto dura
 * mezz'ora, paga dieci e si decide col d10 del manuale, qualunque cosa ci
 * sia scritto sopra. Il manuale dice «trova qualcosa» e non dice cosa —
 * l'elenco serve a far leggere un lavoretto invece di un tasto, non a
 * cambiarne il conto. Chiavi di lingua `CPRX.HusJob_<chiave>`.
 */
export const HUSTOOL_JOBS = [
  "fila", "trasloco", "parcel", "cane", "volantini", "shop",
  "queue", "pulizie", "mobili", "spesa", "ripetizioni", "autista",
  "piante", "inventario", "comparsa", "sondaggio"
];
export const HUSTOOL_OFFERS = 3;

/**
 * Le tre offerte del momento. Nascono da chi sei e dal giro dello storico
 * (`giroHustool()`): restano le stesse a ogni ridisegno, cambiano quando ne
 * prendi uno. Tre offerte che girano a ogni clic sarebbero una slot machine.
 */
export function offersHustool(seed, doneCount) {
  let h = 2166136261;
  for (const c of `${seed}:${doneCount}`) h = Math.imul(h ^ c.codePointAt(0), 16777619) >>> 0;
  const restanti = [...HUSTOOL_JOBS];
  const choices = [];
  while (choices.length < HUSTOOL_OFFERS && restanti.length) {
    h = Math.imul(h ^ (h >>> 15), 2246822507) >>> 0;
    choices.push(restanti.splice(h % restanti.length, 1)[0]);
  }
  return choices;
}

/**
 * Il giro delle offerte: cambia a ogni lavoretto preso. Prima era il numero
 * di lavoretti nello storico, e lo storico si ferma a `HUSTOOL_STORICO`:
 * al sessantesimo le offerte restavano le stesse per sempre. L'id
 * dell'ultimo lavoretto cambia ogni volta, anche a storico pieno.
 */
export function roundHustool(entries) {
  return Array.isArray(entries) && entries.length ? `${entries.length}:${entries.at(-1)?.id ?? ""}` : 0;
}

/** Quanti lavoretti tiene lo storico. */
export const HUSTOOL_HISTORY = 60;

/**
 * Lo storico con un lavoretto in piu', tagliato a `HUSTOOL_STORICO` — ma
 * senza buttare i guai che il master non ha ancora segnato «Fatto»:
 * stanno nella sua console finche' non li sistema, e un giocatore che
 * insiste con HusTool non deve farli sparire.
 */
export function addHustool(entries, fresh) {
  const all = [...(Array.isArray(entries) ? entries : []), fresh];
  if (all.length <= HUSTOOL_HISTORY) return all;
  const kept = all.slice(-HUSTOOL_HISTORY);
  const open = all.slice(0, -HUSTOOL_HISTORY).filter(v => v?.outcome === "trouble" && !v.handled);
  return [...open, ...kept];
}

/** I guai di HusTool che il master non ha ancora sistemato. */
export function troubleHustool(actor) {
  return readEntries(actor, "hustool").filter(v => v.outcome === "trouble" && !v.handled);
}

/**
 * Le coperture del Manuale Base, con i loro Punti Ferita: la tabella degli
 * esempi del capitolo sul combattimento. Sono **solo i numeri** — i nomi
 * stanno nelle chiavi `CPRX.Cover_<chiave>` — e mancano le due voci a zero
 * (il cubicolo e il parabrezza), che il manuale dice non essere coperture:
 * 4Tify su una cosa che non ferma un proiettile non ha niente da scandire.
 * Il finestrino blindato vale 15 o 30 secondo lo spessore, e lo dice.
 */
export const COVERS = [
  { key: "albero", hp: "20" },
  { key: "bancone", hp: "20" },
  { key: "motore", hp: "50" },
  { key: "container", hp: "25" },
  { key: "dataterm", hp: "25" },
  { key: "divano", hp: "15" },
  { key: "finestrino", hp: "15/30" },
  { key: "frigorifero", hp: "25" },
  { key: "guardaroba", hp: "5" },
  { key: "idrante", hp: "50" },
  { key: "macigno", hp: "40" },
  { key: "muro", hp: "15" },
  { key: "lampione", hp: "25" },
  { key: "capanna", hp: "20" },
  { key: "caveau", hp: "50" },
  { key: "portalegno", hp: "5" },
  { key: "portametallo", hp: "20" },
  { key: "portiera", hp: "25" },
  { key: "statua", hp: "20" },
  { key: "table", hp: "5" },
  { key: "vetrata", hp: "30" },
  { key: "parlatorio", hp: "15" }
];

/** Le marcature passate di 4Tify, dalla piu' vecchia. */
export const FORTIFY_HISTORY_MAX = 20;

/** Quanti allarmi di WatchBox restano nel registro della stanza. */
export const WATCHBOX_ALARMS_MAX = 20;

/**
 * Fa scattare WatchBox. La chiama il master dalla console — e' lui a sapere
 * se qualcuno e' entrato nella stanza, e se ha superato Furtivita' VD 13 —
 * e scrive diretto perche' possiede la scheda. Il proprietario sente
 * squillare il telefono: un antifurto che non suona non e' un antifurto.
 */
export async function triggerWatchbox(actor, note = "") {
  const status = statusWatchbox(actor);
  if (!status) return false;
  const alarms = [...(Array.isArray(status.alarms) ? status.alarms : []), {
    id: foundry.utils.randomID(), when: now(), world: timeWorld(), note: String(note ?? "").trim()
  }].slice(-WATCHBOX_ALARMS_MAX);
  await actor.setFlag(MODULE, "watchbox", { ...status, alarms });
  await markNotice(actor, {
    app: "watchbox", icon: APP_PURCHASABLE.watchbox.icon, ring: true,
    title: game.i18n.format("CPRX.WatchAlarm", { room: status.room }),
    text: String(note ?? "").trim()
  });
  return true;
}

/**
 * La CitiNet locale di Alex: il Database Urbano, i post di Garden e gli
 * eventi pubblici del calendario. Tre archivi che il modulo ha gia', e tutti
 * pubblici — niente casellario NCPD, niente posta, niente note del master.
 * Pura: riceve gli archivi e torna i risultati con la loro fonte.
 *
 * `categoria` filtra solo il Database Urbano, che e' l'unico ad averne.
 */
export function searchCitinet({ text = "", category = "", db = [], garden = [], calendar = [] }) {
  const search = String(text ?? "").trim().toLowerCase();
  const touch = (...fields) => !search || fields.filter(Boolean).join(" ").toLowerCase().includes(search);
  if (!search && !category) return [];

  const urbano = db
    .filter(v => !category || v.category === category)
    .filter(v => touch(v.name, v.text, v.zone, v.city))
    .map(v => ({ source: "db", entry: v }));
  if (category) return urbano;

  return [
    ...urbano,
    ...garden.filter(v => touch(v.text, v.author)).map(v => ({ source: "garden", entry: v })),
    ...calendar.filter(v => touch(v.title, v.text)).map(v => ({ source: "calendar", entry: v }))
  ];
}

/** Le ricerche recenti di Alex: le ultime sei, senza doppioni. */
export const ALEX_RECENT = 6;
export function addRecent(recent, text, world) {
  const clean = String(text ?? "").trim();
  if (!clean) return Array.isArray(recent) ? recent : [];
  const altre = (Array.isArray(recent) ? recent : [])
    .filter(r => String(r.text).toLowerCase() !== clean.toLowerCase());
  return [{ text: clean, world }, ...altre].slice(0, ALEX_RECENT);
}

/**
 * La tabella dei Valori di Difficolta' del Manuale Base. Alex la usa per
 * dire quali soglie supera il tiro appena fatto: il VD lo sceglie il
 * master, l'App mostra solo dove arriva il numero.
 */
export const DV_LEVELS = [
  { dv: 9, key: "CPRX.Dv_semplice" },
  { dv: 13, key: "CPRX.Dv_quotidiano" },
  { dv: 15, key: "CPRX.Dv_difficile" },
  { dv: 17, key: "CPRX.Dv_professionale" },
  { dv: 21, key: "CPRX.Dv_eroico" },
  { dv: 24, key: "CPRX.Dv_incredibile" },
  { dv: 29, key: "CPRX.Dv_leggendario" }
];

/**
 * Il registro di Big IAAA: quello che l'App «manda alla Ziggurat». Non e'
 * inventato — ogni riga e' un dato che l'Agent ha davvero: le ricerche di
 * Alex, la rubrica, la posta uscita, i post su Garden, il GPS. Pura: riceve
 * i conti e torna le righe; i testi li mette chi la chiama.
 */
export function telemetryIaaa({ ricerche = [], contacts = 0, mail = 0, post = 0, gps = false }) {
  const rows = ricerche.map(r => ({ type: "ricerca", text: r.text, world: r.world ?? null }));
  rows.push({ type: "contacts", n: contacts });
  rows.push({ type: "mail", n: mail });
  rows.push({ type: "garden", n: post });
  rows.push({ type: gps ? "gps" : "gpsOff" });
  return rows;
}

/** Il ciclo preparatorio di Brainwasher: un'ora al giorno per una settimana. */
export const BRAINWASHER_DAYS = 7;

export function statusBigIaaa(actor) {
  return !!actor.getFlag(MODULE, "bigiaaa")?.on;
}

/** Il bonus ad Archivistica che l'Agent sta dando adesso. */
export function bonusLibrarySearch(actor) {
  return statusBigIaaa(actor) ? IAAA_BONUS_BIG : IAAA_BONUS_BASE;
}

export function statusWatchbox(actor) {
  const status = actor.getFlag(MODULE, "watchbox");
  return status?.when ? status : null;
}

export function statusBrainwasher(actor) {
  const status = actor.getFlag(MODULE, "brainwasher");
  return {
    sessions: Number(status?.sessions) || 0,
    last: Number(status?.last) || null,
    outcome: status?.outcome ?? null
  };
}

/**
 * Una sessione di Brainwasher al giorno, e il giorno e' quello del mondo:
 * senza questo controllo si preme il tasto sette volte di fila e il ciclo
 * di una settimana si chiude in tre secondi.
 */
export function brainwasherTodayDone(actor) {
  const { last } = statusBrainwasher(actor);
  if (last === null) return false;
  return Math.floor(timeWorld() / DAY) === Math.floor(last / DAY);
}
