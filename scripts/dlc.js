/**
 * Le App del DLC «Tutto sugli Agent»: le regole in cima, poi HusTool,
 * WatchBox, Alex, Big IAAA e Brainwasher.
 * Fino alla 0.20 stava in meccaniche.js.
 */

import {
  APP_ACQUISTABILI, MODULO, adesso
} from "./common.js";
import {
  oraMondo
} from "./clock.js";
import {
  GIORNO, segnaAvviso
} from "./time.js";
import {
  leggiVoci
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
export const IAAA_BONUS_GRANDE = 3;

/**
 * Come si chiama Archivistica sulla scheda. Il confronto e' sul nome perche'
 * i compendi passano da babele — in inglese e' «Library Search», in italiano
 * «Archivistica», e le due parole non si somigliano nemmeno. La stessa
 * ragione per cui `NOMI_ESPERTO_LOCALE` esiste.
 */
export const NOMI_ARCHIVISTICA = /library search|archivistica|bibliotheks|recherche|biblioteca/i;

/** Quanto ci mette WatchBox a mappare la stanza, e quanto e' grande. */
export const WATCHBOX_MAPPATURA = 300;
export const WATCHBOX_LATO = 20;
export const WATCHBOX_VD_FURTIVITA = 13;

/** Un lavoretto di HusTool: mezz'ora, dieci eurodollari. */
export const HUSTOOL_DURATA = 1800;
export const HUSTOOL_PAGA = 10;

/**
 * Cosa ti propone HusTool. Sono **titoli e basta**: ogni lavoretto dura
 * mezz'ora, paga dieci e si decide col d10 del manuale, qualunque cosa ci
 * sia scritto sopra. Il manuale dice «trova qualcosa» e non dice cosa —
 * l'elenco serve a far leggere un lavoretto invece di un tasto, non a
 * cambiarne il conto. Chiavi di lingua `CPRX.HusJob_<chiave>`.
 */
export const HUSTOOL_LAVORETTI = [
  "fila", "trasloco", "pacco", "cane", "volantini", "vetrina",
  "coda", "pulizie", "mobili", "spesa", "ripetizioni", "autista",
  "piante", "inventario", "comparsa", "sondaggio"
];
export const HUSTOOL_OFFERTE = 3;

/**
 * Le tre offerte del momento. Nascono da chi sei e dal giro dello storico
 * (`giroHustool()`): restano le stesse a ogni ridisegno, cambiano quando ne
 * prendi uno. Tre offerte che girano a ogni clic sarebbero una slot machine.
 */
export function offerteHustool(seme, fatti) {
  let h = 2166136261;
  for (const c of `${seme}:${fatti}`) h = Math.imul(h ^ c.codePointAt(0), 16777619) >>> 0;
  const restanti = [...HUSTOOL_LAVORETTI];
  const scelte = [];
  while (scelte.length < HUSTOOL_OFFERTE && restanti.length) {
    h = Math.imul(h ^ (h >>> 15), 2246822507) >>> 0;
    scelte.push(restanti.splice(h % restanti.length, 1)[0]);
  }
  return scelte;
}

/**
 * Il giro delle offerte: cambia a ogni lavoretto preso. Prima era il numero
 * di lavoretti nello storico, e lo storico si ferma a `HUSTOOL_STORICO`:
 * al sessantesimo le offerte restavano le stesse per sempre. L'id
 * dell'ultimo lavoretto cambia ogni volta, anche a storico pieno.
 */
export function giroHustool(voci) {
  return Array.isArray(voci) && voci.length ? `${voci.length}:${voci.at(-1)?.id ?? ""}` : 0;
}

/** Quanti lavoretti tiene lo storico. */
export const HUSTOOL_STORICO = 60;

/**
 * Lo storico con un lavoretto in piu', tagliato a `HUSTOOL_STORICO` — ma
 * senza buttare i guai che il master non ha ancora segnato «Fatto»:
 * stanno nella sua console finche' non li sistema, e un giocatore che
 * insiste con HusTool non deve farli sparire.
 */
export function aggiungiHustool(voci, nuova) {
  const tutte = [...(Array.isArray(voci) ? voci : []), nuova];
  if (tutte.length <= HUSTOOL_STORICO) return tutte;
  const tenute = tutte.slice(-HUSTOOL_STORICO);
  const aperti = tutte.slice(0, -HUSTOOL_STORICO).filter(v => v?.esito === "guai" && !v.gestito);
  return [...aperti, ...tenute];
}

/** I guai di HusTool che il master non ha ancora sistemato. */
export function guaiHustool(attore) {
  return leggiVoci(attore, "hustool").filter(v => v.esito === "guai" && !v.gestito);
}

/**
 * Le coperture del Manuale Base, con i loro Punti Ferita: la tabella degli
 * esempi del capitolo sul combattimento. Sono **solo i numeri** — i nomi
 * stanno nelle chiavi `CPRX.Cover_<chiave>` — e mancano le due voci a zero
 * (il cubicolo e il parabrezza), che il manuale dice non essere coperture:
 * 4Tify su una cosa che non ferma un proiettile non ha niente da scandire.
 * Il finestrino blindato vale 15 o 30 secondo lo spessore, e lo dice.
 */
export const COPERTURE = [
  { chiave: "albero", pf: "20" },
  { chiave: "bancone", pf: "20" },
  { chiave: "motore", pf: "50" },
  { chiave: "container", pf: "25" },
  { chiave: "dataterm", pf: "25" },
  { chiave: "divano", pf: "15" },
  { chiave: "finestrino", pf: "15/30" },
  { chiave: "frigorifero", pf: "25" },
  { chiave: "guardaroba", pf: "5" },
  { chiave: "idrante", pf: "50" },
  { chiave: "macigno", pf: "40" },
  { chiave: "muro", pf: "15" },
  { chiave: "lampione", pf: "25" },
  { chiave: "capanna", pf: "20" },
  { chiave: "caveau", pf: "50" },
  { chiave: "portalegno", pf: "5" },
  { chiave: "portametallo", pf: "20" },
  { chiave: "portiera", pf: "25" },
  { chiave: "statua", pf: "20" },
  { chiave: "tavolo", pf: "5" },
  { chiave: "vetrata", pf: "30" },
  { chiave: "parlatorio", pf: "15" }
];

/** Le marcature passate di 4Tify, dalla piu' vecchia. */
export const FORTIFY_STORICO_MASSIMO = 20;

/** Quanti allarmi di WatchBox restano nel registro della stanza. */
export const WATCHBOX_ALLARMI_MASSIMI = 20;

/**
 * Fa scattare WatchBox. La chiama il master dalla console — e' lui a sapere
 * se qualcuno e' entrato nella stanza, e se ha superato Furtivita' VD 13 —
 * e scrive diretto perche' possiede la scheda. Il proprietario sente
 * squillare il telefono: un antifurto che non suona non e' un antifurto.
 */
export async function scattaWatchbox(attore, nota = "") {
  const stato = statoWatchbox(attore);
  if (!stato) return false;
  const allarmi = [...(Array.isArray(stato.allarmi) ? stato.allarmi : []), {
    id: foundry.utils.randomID(), quando: adesso(), mondo: oraMondo(), nota: String(nota ?? "").trim()
  }].slice(-WATCHBOX_ALLARMI_MASSIMI);
  await attore.setFlag(MODULO, "watchbox", { ...stato, allarmi });
  await segnaAvviso(attore, {
    app: "watchbox", icona: APP_ACQUISTABILI.watchbox.icona, squilla: true,
    titolo: game.i18n.format("CPRX.WatchAlarm", { stanza: stato.stanza }),
    testo: String(nota ?? "").trim()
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
export function cercaCitinet({ testo = "", categoria = "", db = [], garden = [], calendario = [] }) {
  const cerca = String(testo ?? "").trim().toLowerCase();
  const tocca = (...campi) => !cerca || campi.filter(Boolean).join(" ").toLowerCase().includes(cerca);
  if (!cerca && !categoria) return [];

  const urbano = db
    .filter(v => !categoria || v.categoria === categoria)
    .filter(v => tocca(v.nome, v.testo, v.zona, v.citta))
    .map(v => ({ fonte: "db", voce: v }));
  if (categoria) return urbano;

  return [
    ...urbano,
    ...garden.filter(v => tocca(v.testo, v.autore)).map(v => ({ fonte: "garden", voce: v })),
    ...calendario.filter(v => tocca(v.titolo, v.testo)).map(v => ({ fonte: "calendario", voce: v }))
  ];
}

/** Le ricerche recenti di Alex: le ultime sei, senza doppioni. */
export const ALEX_RECENTI = 6;
export function aggiungiRecente(recenti, testo, mondo) {
  const pulito = String(testo ?? "").trim();
  if (!pulito) return Array.isArray(recenti) ? recenti : [];
  const altre = (Array.isArray(recenti) ? recenti : [])
    .filter(r => String(r.testo).toLowerCase() !== pulito.toLowerCase());
  return [{ testo: pulito, mondo }, ...altre].slice(0, ALEX_RECENTI);
}

/**
 * La tabella dei Valori di Difficolta' del Manuale Base. Alex la usa per
 * dire quali soglie supera il tiro appena fatto: il VD lo sceglie il
 * master, l'App mostra solo dove arriva il numero.
 */
export const VD_LIVELLI = [
  { vd: 9, chiave: "CPRX.Dv_semplice" },
  { vd: 13, chiave: "CPRX.Dv_quotidiano" },
  { vd: 15, chiave: "CPRX.Dv_difficile" },
  { vd: 17, chiave: "CPRX.Dv_professionale" },
  { vd: 21, chiave: "CPRX.Dv_eroico" },
  { vd: 24, chiave: "CPRX.Dv_incredibile" },
  { vd: 29, chiave: "CPRX.Dv_leggendario" }
];

/**
 * Il registro di Big IAAA: quello che l'App «manda alla Ziggurat». Non e'
 * inventato — ogni riga e' un dato che l'Agent ha davvero: le ricerche di
 * Alex, la rubrica, la posta uscita, i post su Garden, il GPS. Pura: riceve
 * i conti e torna le righe; i testi li mette chi la chiama.
 */
export function telemetriaIaaa({ ricerche = [], contatti = 0, mail = 0, post = 0, gps = false }) {
  const righe = ricerche.map(r => ({ tipo: "ricerca", testo: r.testo, mondo: r.mondo ?? null }));
  righe.push({ tipo: "rubrica", n: contatti });
  righe.push({ tipo: "posta", n: mail });
  righe.push({ tipo: "garden", n: post });
  righe.push({ tipo: gps ? "gps" : "gpsSpento" });
  return righe;
}

/** Il ciclo preparatorio di Brainwasher: un'ora al giorno per una settimana. */
export const BRAINWASHER_GIORNI = 7;

export function statoBigIaaa(attore) {
  return !!attore.getFlag(MODULO, "bigiaaa")?.acceso;
}

/** Il bonus ad Archivistica che l'Agent sta dando adesso. */
export function bonusArchivistica(attore) {
  return statoBigIaaa(attore) ? IAAA_BONUS_GRANDE : IAAA_BONUS_BASE;
}

export function statoWatchbox(attore) {
  const stato = attore.getFlag(MODULO, "watchbox");
  return stato?.quando ? stato : null;
}

export function statoBrainwasher(attore) {
  const stato = attore.getFlag(MODULO, "brainwasher");
  return {
    sessioni: Number(stato?.sessioni) || 0,
    ultima: Number(stato?.ultima) || null,
    esito: stato?.esito ?? null
  };
}

/**
 * Una sessione di Brainwasher al giorno, e il giorno e' quello del mondo:
 * senza questo controllo si preme il tasto sette volte di fila e il ciclo
 * di una settimana si chiude in tre secondi.
 */
export function brainwasherOggiFatta(attore) {
  const { ultima } = statoBrainwasher(attore);
  if (ultima === null) return false;
  return Math.floor(oraMondo() / GIORNO) === Math.floor(ultima / GIORNO);
}
