/**
 * L'oggetto Agent in inventario: chi ce l'ha, chi puo' averlo, quando
 * e' interno o bruciato.
 * Fino alla 0.20 stava in personaggio.js.
 */

import {
  MODULE
} from "./common.js";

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
export const NAMES_AGENT = /agent/i;
// Oggetti che hanno "Agent" nel nome ma non sono un Agent: il «Gioco
// Segotari Agent» dei Compendi Extra e' una cartuccia da 20 E$, e con la sola
// regola larga bastava averla in tasca per avere il telefono.
const NAMES_NOT_AGENT = /\b(gioc[oh]i?|games?)\b/i;

function eSubjectAgent(name) {
  return NAMES_AGENT.test(name ?? "") && !NAMES_NOT_AGENT.test(name ?? "");
}

export function haSubjectAgent(actor) {
  return (actor?.items ?? []).some(i => eSubjectAgent(i.name));
}

/**
 * Chi puo' aprire l'Agent di questo attore. Il master passa sempre: gli
 * serve poter guardare dentro il telefono di chiunque, anche di un NPC a
 * cui non ha mai messo l'oggetto in tasca. L'impostazione di mondo
 * `richiediOggetto` toglie del tutto il vincolo per i tavoli che l'Agent
 * lo danno per scontato.
 */
export function canHaveAgent(actor) {
  if (!actor) return false;
  if (game.user.isGm) return true;
  if (!game.settings.get(MODULE, "requestSubject")) return true;
  return haSubjectAgent(actor);
}

export function haAgentInternal(actor) {
  if (actor.getFlag(MODULE, "agentInternal")) return true;
  return (actor.items ?? []).some(i =>
    NAMES_AGENT.test(i.name ?? "") && /intern|impiant|wewn/i.test(i.name ?? ""));
}

export function agentDestroyed(actor) {
  return actor?.getFlag(MODULE, "agentDestroyed") === true;
}

const NAMES_CONCUSSION = /commozione|concussion/i;

/** Pesca la ferita critica dai compendi. Se non c'e', restituisce null. */
export async function applyConcussion(actor) {
  for (const pack of game.packs.filter(p => p.documentName === "Item")) {
    let index;
    try {
      index = await pack.getIndex();
    } catch (error) {
      continue;
    }
    const entry = index.contents.find(v =>
      /critical/i.test(v.type ?? "") && NAMES_CONCUSSION.test(v.name ?? ""));
    if (!entry) continue;

    try {
      const documento = await pack.getDocument(entry._id);
      await actor.createEmbeddedDocuments("Item", [documento.toObject()]);
      return documento.name;
    } catch (error) {
      console.warn("cprx-agent | ferita critica non applicabile:", error);
      return null;
    }
  }
  return null;
}
