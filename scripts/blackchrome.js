/**
 * Le App di Black Chrome con uno stato: 4Tify, MedScan, Ziggurat.
 * Fino alla 0.20 stava in meccaniche.js.
 */

import {
  MODULO
} from "./comune.js";

/* --- 4Tify ----------------------------------------------------------- */

export const FORTIFY_SCANSIONE = 300;

export function statoFortify(attore) {
  const stato = attore.getFlag(MODULO, "fortify");
  return stato?.bersaglio ? stato : null;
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
export const MEDSCAN_LIVELLI = {
  pronto: {
    prezzo: 100, ore: 1, bonus: 1,
    etichetta: "CPRX.MedscanPronto",
    usi: "CPRX.MedscanUsiPronto",
    // Le chiavi vengono dal sistema, non da un'ipotesi: vedi EFFETTI.
    modifiche: [
      { key: "bonuses.firstAid", mode: 2, value: "1", priority: null },
      { key: "bonuses.paramedic", mode: 2, value: "1", priority: null }
    ]
  },
  chirurgia: {
    prezzo: 500, ore: 4, bonus: 1,
    etichetta: "CPRX.MedscanChirurgia",
    usi: "CPRX.MedscanUsiChirurgia",
    modifiche: [
      { key: "bonuses.surgery", mode: 2, value: "1", priority: null },
      { key: "bonuses.medicalTechSkill", mode: 2, value: "1", priority: null }
    ]
  }
};

export function statoMedscan(attore) {
  const stato = attore.getFlag(MODULO, "medscan");
  if (!stato?.fino) return null;
  return { ...stato, scaduto: (game.time?.worldTime ?? 0) >= stato.fino };
}

/**
 * Un abbonato Trauma Team Executive usa l'App senza pagare. Il manuale
 * avverte che abusarne puo' costare l'abbonamento: quella e' una faccenda
 * da tavolo, non da codice — l'App si limita a non chiedere soldi.
 */
export function abbonatoTrauma(attore) {
  if (attore?.getFlag(MODULO, "traumaExec")) return true;
  return (attore?.items ?? []).some(i =>
    /trauma team/i.test(i.name ?? "") && /exec/i.test(i.name ?? ""));
}

/* --- Ziggurat -------------------------------------------------------- */

export const NOMI_ESPERTO_LOCALE = /local expert|esperto locale|conoscenza locale/i;
// Black Chrome, p. 14: +1 alle Prove di Conoscenza della Zona sui quartieri e
// le comunita' della citta' coperta. Era +2, che non sta nel manuale.
export const ZIGGURAT_BONUS = 1;

export function statoZiggurat(attore) {
  const stato = attore.getFlag(MODULO, "ziggurat");
  return stato?.citta ? stato : null;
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
export const ZIGGURAT_CATEGORIE = {
  locali: "CPRX.ZigCatLocali",
  eventi: "CPRX.ZigCatEventi",
  servizi: "CPRX.ZigCatServizi",
  persone: "CPRX.ZigCatPersone",
  zone: "CPRX.ZigCatZone"
};

export function zigguratDb() {
  const dati = game.settings.get(MODULO, "zigguratDb");
  return Array.isArray(dati?.voci) ? dati.voci : [];
}

export async function scriviZigguratDb(voci) {
  return game.settings.set(MODULO, "zigguratDb", { voci });
}
