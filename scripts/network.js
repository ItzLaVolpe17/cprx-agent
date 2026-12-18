/**
 * La rete: numeri, PNG del master, banca e richieste, numero coperto,
 * l'ora di gioco, i gruppi, l'ufficio postale, ZPost, NCPD e le carte in chat.
 *
 * Uno dei pezzi di `agent.js`: vedi «Struttura» in CLAUDE.md.
 */

import {
  MODULO, TEMI
} from "./common.js";
import {
  numeriMaster
} from "./npcs.js";
import {
  leggiVoci
} from "./data.js";
/* --- numeri --------------------------------------------------------- */

export function prefissoNumeri() {
  const grezzo = (game.settings.get(MODULO, "prefissoNumeri") ?? "").replace(/\D/g, "");
  return grezzo || "555";
}

/** "5550142", "555 0142", "0142" diventano tutti "555-0142". */
export function normalizzaNumero(grezzo) {
  const cifre = String(grezzo ?? "").replace(/\D/g, "");
  if (!cifre) return "";
  if (cifre.length <= 4) return `${prefissoNumeri()}-${cifre.padStart(4, "0")}`;
  return `${cifre.slice(0, -4)}-${cifre.slice(-4)}`;
}

export function numeroDi(attore) {
  return attore?.getFlag(MODULO, "numero") ?? "";
}

function rubricaNumeri() {
  const mappa = new Map();
  for (const attore of game.actors) {
    const numero = attore.getFlag(MODULO, "numero");
    if (numero) mappa.set(numero, attore);
  }
  return mappa;
}

export function attorePerNumero(grezzo) {
  const numero = normalizzaNumero(grezzo);
  return numero ? (rubricaNumeri().get(numero) ?? null) : null;
}

/** Il nome da mostrare accanto a un numero: prima la rubrica, poi il mondo. */
export function nomePerNumero(attore, numero) {
  const contatto = leggiVoci(attore, "contatti")
    .find(v => v.numero && normalizzaNumero(v.numero) === numero);
  if (contatto?.nome) return contatto.nome;
  return attorePerNumero(numero)?.name ?? "";
}

/**
 * Il numero nasce dall'id dell'attore: cancellarlo e riassegnarlo restituisce
 * lo stesso, a meno che nel frattempo qualcuno non se lo sia preso. Con
 * `forza` si pesca a caso, per cambiare numero dopo che ti hanno scoperto.
 */
export async function assegnaNumero(attore, { forza = false } = {}) {
  if (!attore?.isOwner) return numeroDi(attore);
  if (!forza && numeroDi(attore)) return numeroDi(attore);

  const usati = rubricaNumeri();
  usati.delete(numeroDi(attore));
  // I numeri dei PNG del master non hanno una scheda, ma sono presi lo
  // stesso: due capi con un numero solo vorrebbero dire posta a caso.
  for (const n of numeriMaster()) usati.set(n, null);

  let seme = 0;
  for (const carattere of attore.id) seme = (seme * 31 + carattere.charCodeAt(0)) % 10000;
  if (forza) seme = Math.floor(Math.random() * 10000);

  const prefisso = prefissoNumeri();
  for (let passo = 0; passo < 10000; passo++) {
    const candidato = `${prefisso}-${String((seme + passo) % 10000).padStart(4, "0")}`;
    if (usati.has(candidato)) continue;
    await attore.setFlag(MODULO, "numero", candidato);
    return candidato;
  }

  ui.notifications.error(game.i18n.localize("CPRX.NumbersExhausted"));
  return "";
}

/* --- chi riceve, chi applica ---------------------------------------- */

/**
 * Tema e accento sulla radice della finestra. Le classi dei temi valgono
 * **solo** sull'elemento radice, quindi qui e non su un figlio.
 *
 * La usano tutte e due le finestre: la console e' un Agent anche in questo,
 * e un banco del master col tema di serie mentre il tavolo gioca in verde
 * acido si vedeva subito che era un'altra cosa.
 */
export function applicaTemaA(elemento) {
  if (!elemento) return;

  for (const classe of [...elemento.classList]) {
    if (classe.startsWith("tema-")) elemento.classList.remove(classe);
  }
  const tema = game.settings.get(MODULO, "tema");
  elemento.classList.add(`tema-${TEMI[tema] ? tema : "notte"}`);

  const accento = (game.settings.get(MODULO, "accento") ?? "").trim();
  if (/^#[0-9a-fA-F]{6}$/.test(accento)) elemento.style.setProperty("--agent-accento", accento);
  else elemento.style.removeProperty("--agent-accento");
}

/** Utenti che devono vedere il messaggio: i GM piu' i proprietari coinvolti. */
export function ascoltatori(...attori) {
  const ids = new Set();
  for (const utente of game.users) {
    if (utente.isGM) { ids.add(utente.id); continue; }
    if (attori.some(a => a?.testUserPermission(utente, "OWNER"))) ids.add(utente.id);
  }
  return [...ids];
}

/**
 * Le conseguenze di un'App si scrivono sulla scheda di chi le subisce, e solo
 * un suo proprietario puo' farlo. Il messaggio arriva a tutti i client, quindi
 * serve eleggerne uno: il primo giocatore collegato, altrimenti il primo GM.
 */
export function applicanteDi(attore) {
  if (!attore) return null;
  const attivi = game.users.filter(u => u.active && attore.testUserPermission(u, "OWNER"));
  const giocatori = attivi.filter(u => !u.isGM).sort((a, b) => a.id.localeCompare(b.id));
  if (giocatori.length) return giocatori[0].id;
  const master = attivi.filter(u => u.isGM).sort((a, b) => a.id.localeCompare(b.id));
  return master[0]?.id ?? null;
}

export function toccaAMe(attore) {
  return applicanteDi(attore) === game.user.id;
}

/* --- la rubrica di lavoro del master ---------------------------------- */

/**
 * Gli attori che il master gestisce sempre: bersagli dei pagamenti,
 * destinatari degli avvisi. E' un'impostazione di mondo perche' non
 * appartiene a nessun personaggio — la compila il master una volta.
 */
export function elencoGiocatori() {
  const dati = game.settings.get(MODULO, "elencoGiocatori");
  const ids = Array.isArray(dati?.ids) ? dati.ids : [];
  return ids.map(id => game.actors.get(id)).filter(Boolean);
}

export async function scriviElencoGiocatori(ids) {
  return game.settings.set(MODULO, "elencoGiocatori", { ids });
}
