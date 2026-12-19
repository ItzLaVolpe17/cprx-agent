/**
 * The hidden number: who it is hidden from, who sees it in clear,
 * which threads stay hidden.
 * Until 0.20 it lived in rete.js.
 */

import {
  MODULE, TYPE
} from "./common.js";
import {
  normalizeNumber
} from "./network.js";
import {
  conversations
} from "./traffic.js";
import {
  readEntries
} from "./data.js";

/* --- hidden number ---------------------------------------------------- */

/**
 * The number is hidden per contact, not wholesale: the tick sits on the
 * contacts entry, and applies only towards that person. Whoever is not in
 * the contacts receives the number in clear.
 */
export function hideWith(actor, number) {
  const searched = normalizeNumber(number);
  if (!searched) return false;

  return readEntries(actor, "contacts").some(v =>
    v.concealed && v.number && normalizeNumber(v.number) === searched);
}

/**
 * The GM sorts the mail, so the hidden numbers are at hand anyway: the
 * setting only decides whether the interface shows them too. It is off
 * by default — hidden means hidden for everyone, GM included.
 *
 * WARNING: hiding is a table convention, not a lock. The number stays in
 * the entry's data, and the entry sits on the receiver's sheet: whoever
 * opens the console finds it. It is there to play "unknown number", not to
 * hold up against a player who wants to cheat.
 */
export function seeInLight() {
  if (!game.user?.isGM) return false;
  try {
    return game.settings.get(MODULE, "gmSeesHidden") === true;
  } catch (error) {
    return false;
  }
}

/**
 * Only the entries that open a contact say whether the thread is hidden: an
 * SMS or a ring. Answer, hang-up and refusal are the call's bookkeeping —
 * they come from me too, and in any case they are not someone introducing
 * themselves with their number.
 */
export function entryPresents(entry) {
  return entry.type === TYPE.SMS || (entry.type === TYPE.CALL && entry.status === "ring");
}

/**
 * A name's initials: two letters, for the call's circle.
 *
 * Brackets are removed, not counted: «Riffstorm (Bradley Ortiz)» gave
 * `R(`, which is nobody's initial.
 */
export function initials(name) {
  const words = String(name ?? "")
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean);

  if (!words.length) return "?";
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return (words[0][0] + words[1][0]).toUpperCase();
}

/** In place of the name, and in place of any other information. */
export function labelHidden() {
  return game.i18n.localize("CPRX.Unknown");
}

/** The numbers this Agent must not see: contacts included. */
export function numbersHidden(actor) {
  return new Set(conversations(actor)
    .filter(c => c.hidden && c.number)
    .map(c => c.number));
}
