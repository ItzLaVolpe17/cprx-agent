/**
 * Le App di Black Chrome con uno stato: 4Tify, MedScan, Ziggurat.
 * Fino alla 0.20 stava in meccaniche.js.
 */

import {
  MODULE
} from "./common.js";

/* --- 4Tify ----------------------------------------------------------- */

export const FORTIFY_SCAN = 300;

export function statusFortify(actor) {
  const status = actor.getFlag(MODULE, "fortify");
  return status?.target ? status : null;
}

/* --- MedScan --------------------------------------------------------- */

/**
 * MedScan, dal manuale: 100 E$ per un'ora di specialista in linea, +1 alle
 * prove di Pronto Soccorso e Paramedico per Stabilizzare o fare un
 * Trattamento Rapido; 500 E$ per quattro ore, +1 a Chirurgia o Tecnologia
 * Medica — il tempo che serve a un trattamento, un'installazione, una
 * bioscultura o un intervento.
 *
 * `abilita` sono i nomi da cercare sulla scheda: il consulto vale per
 * quelle e per nessun'altra, ed e' quello che l'App deve dire in chiaro
 * invece di limitarsi a un timer.
 */
export const MEDSCAN_LEVELS = {
  ready: {
    price: 100, hours: 1, bonus: 1,
    label: "CPRX.MedscanReady",
    uses: "CPRX.MedscanUsesReady",
    // Le chiavi vengono dal sistema, non da un'ipotesi: vedi EFFETTI.
    changes: [
      { key: "bonuses.firstAid", mode: 2, value: "1", priority: null },
      { key: "bonuses.paramedic", mode: 2, value: "1", priority: null }
    ]
  },
  surgery: {
    price: 500, hours: 4, bonus: 1,
    label: "CPRX.MedscanSurgery",
    uses: "CPRX.MedscanUsesSurgery",
    changes: [
      { key: "bonuses.surgery", mode: 2, value: "1", priority: null },
      { key: "bonuses.medicalTechSkill", mode: 2, value: "1", priority: null }
    ]
  }
};

export function statusMedscan(actor) {
  const status = actor.getFlag(MODULE, "medscan");
  if (!status?.until) return null;
  return { ...status, expired: (game.time?.worldTime ?? 0) >= status.until };
}

/**
 * Un abbonato Trauma Team Executive usa l'App senza pagare. Il manuale
 * avverte che abusarne puo' costare l'abbonamento: quella e' una faccenda
 * da tavolo, non da codice — l'App si limita a non chiedere soldi.
 */
export function subscriberTrauma(actor) {
  if (actor?.getFlag(MODULE, "traumaExec")) return true;
  return (actor?.items ?? []).some(i =>
    /trauma team/i.test(i.name ?? "") && /exec/i.test(i.name ?? ""));
}

/* --- Ziggurat -------------------------------------------------------- */

export const NAMES_EXPERT_LOCALE = /local expert|esperto locale|conoscenza locale/i;
// Black Chrome, p. 14: +1 alle Prove di Conoscenza della Zona sui quartieri e
// le comunita' della citta' coperta. Era +2, che non sta nel manuale.
export const ZIGGURAT_BONUS = 1;

export function statusZiggurat(actor) {
  const status = actor.getFlag(MODULE, "ziggurat");
  return status?.city ? status : null;
}

/**
 * Il Database Urbano del manuale: "uno sportello unico per informazioni su
 * una citta', dai ristoranti ai concerti al sex working". Quindi non un
 * bonus e basta — un elenco vero, che il master compila dalla sua console e
 * chi ha l'App consulta.
 *
 * E' un'impostazione di mondo per la stessa ragione del casellario NCPD:
 * non appartiene a nessun personaggio, e vale per tutto il tavolo.
 */
export const ZIGGURAT_CATEGORIES = {
  venues: "CPRX.ZigCatVenues",
  events: "CPRX.ZigCatEvents",
  services: "CPRX.ZigCatServices",
  people: "CPRX.ZigCatPeople",
  zones: "CPRX.ZigCatZones"
};

export function zigguratDb() {
  const data = game.settings.get(MODULE, "zigguratDb");
  return Array.isArray(data?.entries) ? data.entries : [];
}

export async function writeZigguratDb(entries) {
  return game.settings.set(MODULE, "zigguratDb", { entries });
}
