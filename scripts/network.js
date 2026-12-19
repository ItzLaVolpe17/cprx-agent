/**
 * La rete: numeri, PNG del master, banca e richieste, numero coperto,
 * l'ora di gioco, i gruppi, l'ufficio postale, ZPost, NCPD e le carte in chat.
 *
 * Uno dei pezzi di `agent.js`: vedi «Struttura» in CLAUDE.md.
 */

import {
  MODULE, THEMES
} from "./common.js";
import {
  numbersMaster
} from "./npcs.js";
import {
  readEntries
} from "./data.js";
/* --- numeri --------------------------------------------------------- */

export function prefixNumbers() {
  const raw = (game.settings.get(MODULE, "prefixNumbers") ?? "").replace(/\D/g, "");
  return raw || "555";
}

/** "5550142", "555 0142", "0142" diventano tutti "555-0142". */
export function normalizeNumber(raw) {
  const figures = String(raw ?? "").replace(/\D/g, "");
  if (!figures) return "";
  if (figures.length <= 4) return `${prefixNumbers()}-${figures.padStart(4, "0")}`;
  return `${figures.slice(0, -4)}-${figures.slice(-4)}`;
}

export function numberOf(actor) {
  return actor?.getFlag(MODULE, "number") ?? "";
}

function contactsNumbers() {
  const map = new Map();
  for (const actor of game.actors) {
    const number = actor.getFlag(MODULE, "number");
    if (number) map.set(number, actor);
  }
  return map;
}

export function actorForNumber(raw) {
  const number = normalizeNumber(raw);
  return number ? (contactsNumbers().get(number) ?? null) : null;
}

/** Il nome da mostrare accanto a un numero: prima la rubrica, poi il mondo. */
export function nameForNumber(actor, number) {
  const contact = readEntries(actor, "contacts")
    .find(v => v.number && normalizeNumber(v.number) === number);
  if (contact?.name) return contact.name;
  return actorForNumber(number)?.name ?? "";
}

/**
 * Il numero nasce dall'id dell'attore: cancellarlo e riassegnarlo restituisce
 * lo stesso, a meno che nel frattempo qualcuno non se lo sia preso. Con
 * `forza` si pesca a caso, per cambiare numero dopo che ti hanno scoperto.
 */
export async function assignNumber(actor, { forza = false } = {}) {
  if (!actor?.isOwner) return numberOf(actor);
  if (!forza && numberOf(actor)) return numberOf(actor);

  const usati = contactsNumbers();
  usati.delete(numberOf(actor));
  // I numeri dei PNG del master non hanno una scheda, ma sono presi lo
  // stesso: due capi con un numero solo vorrebbero dire posta a caso.
  for (const n of numbersMaster()) usati.set(n, null);

  let seed = 0;
  for (const char of actor.id) seed = (seed * 31 + char.charCodeAt(0)) % 10000;
  if (forza) seed = Math.floor(Math.random() * 10000);

  const prefix = prefixNumbers();
  for (let step = 0; step < 10000; step++) {
    const candidate = `${prefix}-${String((seed + step) % 10000).padStart(4, "0")}`;
    if (usati.has(candidate)) continue;
    await actor.setFlag(MODULE, "number", candidate);
    return candidate;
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
export function applyThemeTo(element) {
  if (!element) return;

  for (const classe of [...element.classList]) {
    if (classe.startsWith("theme-")) element.classList.remove(classe);
  }
  const theme = game.settings.get(MODULE, "theme");
  element.classList.add(`theme-${THEMES[theme] ? theme : "night"}`);

  const accent = (game.settings.get(MODULE, "accent") ?? "").trim();
  if (/^#[0-9a-fA-F]{6}$/.test(accent)) element.style.setProperty("--agent-accent", accent);
  else element.style.removeProperty("--agent-accent");
}

/** Utenti che devono vedere il messaggio: i GM piu' i proprietari coinvolti. */
export function ascoltatori(...actors) {
  const ids = new Set();
  for (const user of game.users) {
    if (user.isGm) { ids.add(user.id); continue; }
    if (actors.some(a => a?.testUserPermission(user, "OWNER"))) ids.add(user.id);
  }
  return [...ids];
}

/**
 * Le conseguenze di un'App si scrivono sulla scheda di chi le subisce, e solo
 * un suo proprietario puo' farlo. Il messaggio arriva a tutti i client, quindi
 * serve eleggerne uno: il primo giocatore collegato, altrimenti il primo GM.
 */
export function applicantOf(actor) {
  if (!actor) return null;
  const active = game.users.filter(u => u.active && actor.testUserPermission(u, "OWNER"));
  const players = active.filter(u => !u.isGm).sort((a, b) => a.id.localeCompare(b.id));
  if (players.length) return players[0].id;
  const master = active.filter(u => u.isGm).sort((a, b) => a.id.localeCompare(b.id));
  return master[0]?.id ?? null;
}

export function touchToMe(actor) {
  return applicantOf(actor) === game.user.id;
}

/* --- la rubrica di lavoro del master ---------------------------------- */

/**
 * Gli attori che il master gestisce sempre: bersagli dei pagamenti,
 * destinatari degli avvisi. E' un'impostazione di mondo perche' non
 * appartiene a nessun personaggio — la compila il master una volta.
 */
export function listPlayers() {
  const data = game.settings.get(MODULE, "listPlayers");
  const ids = Array.isArray(data?.ids) ? data.ids : [];
  return ids.map(id => game.actors.get(id)).filter(Boolean);
}

export async function writeListPlayers(ids) {
  return game.settings.set(MODULE, "listPlayers", { ids });
}
