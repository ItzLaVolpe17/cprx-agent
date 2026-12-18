/**
 * L'oggetto Agent in inventario: chi ce l'ha, chi puo' averlo, quando
 * e' interno o bruciato.
 * Fino alla 0.20 stava in personaggio.js.
 */

import {
  MODULO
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
