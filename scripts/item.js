/**
 * The Agent item in the inventory: who has it, who can have it, when it is
 * implanted or burnt.
 * Until 0.20 it lived in personaggio.js.
 */

import {
  MODULE
} from "./common.js";

/**
 * The Agent is an item: without it in the inventory you do not have the
 * phone, and the button to open it must not even appear.
 *
 * The name is the only handle: in the system the Agent is gear like
 * everything else, and carries nothing that sets it apart in the data.
 *
 * The match is deliberately broad. The system translates the compendiums
 * with babele, and in its tables the item is called "Agent", "Agente",
 * "Agent Interno", "Agente interno", "Internal Agent", "Interner Agent",
 * "Agent wewnetrzny": a `\bagent\b` would have made the button vanish at
 * every table that plays in Italian. It also holds for the internal Agent,
 * which is an Agent in every respect.
 */
export const NAMES_AGENT = /agent/i;
// Items that have "Agent" in the name but are not an Agent: the «Gioco
// Segotari Agent» of the Compendi Extra is a 20 E$ cartridge, and with the
// broad rule alone having it in your pocket was enough to get the phone.
const NAMES_NOT_AGENT = /\b(gioc[oh]i?|games?)\b/i;

function eSubjectAgent(name) {
  return NAMES_AGENT.test(name ?? "") && !NAMES_NOT_AGENT.test(name ?? "");
}

export function haSubjectAgent(actor) {
  return (actor?.items ?? []).some(i => eSubjectAgent(i.name));
}

/**
 * Who can open this actor's Agent. The GM always passes: they need to be
 * able to look inside anyone's phone, even an NPC's they never put the item
 * in the pocket of. The world setting `requestSubject` removes the
 * constraint entirely for tables that take the Agent for granted.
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

/** Fetches the critical injury from the compendiums. If it is not there, returns null. */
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
      const doc = await pack.getDocument(entry._id);
      await actor.createEmbeddedDocuments("Item", [doc.toObject()]);
      return doc.name;
    } catch (error) {
      console.warn("cprx-agent | ferita critica non applicabile:", error);
      return null;
    }
  }
  return null;
}
