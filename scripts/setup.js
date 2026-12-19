/**
 * The first power-on and the reset.
 * Until 0.20 it lived in personaggio.js.
 */

import {
  MODULE
} from "./common.js";

/* --- the first power-on ----------------------------------------------- */

/**
 * An Agent just taken out of the box is nobody's phone:
 * it does not know your name, which wallpaper you want, where you live. Before letting you
 * in it does the same thing a real phone does — it asks.
 *
 * The sign that it has already done so is the `setup` flag. It is a single key and not
 * a count of steps: half a setup does not exist, either you finished it or you redo it.
 *
 * The questions are the ones the module can already answer by itself if you do not
 * ask them — handle, greeting, theme, wallpaper, lodging, food, internal Agent.
 * None is a new mechanic: it is the same stuff as Settings and
 * Housing, asked once instead of looked for on two screens.
 */
export const SETUP_STEPS = ["boot", "identity", "look", "housing", "device"];

/**
 * Street names to pick from, for whoever at the identity step keeps
 * staring at the empty field. They are a suggestion, not a choice: the field
 * stays writable and the pill just fills it.
 *
 * They are a **closed list** shipped with the module, like the wallpapers, and are not
 * translated: a street name is a proper name.
 */
const HANDLE_SUGGESTED = [
  "Nomad", "Static", "Vixen", "Crash", "Halo", "Fuse", "Nyx", "Rook",
  "Ghost", "Sable", "Wire", "Cinder", "Vega", "Ronin", "Echo", "Kestrel",
  "Molotov", "Zenit", "Bishop", "Onyx", "Rasp", "Vetro", "Quarzo", "Lupo"
];

/** How many suggestions are shown. */
const HANDLE_HOW_MANY = 6;

/**
 * Six names, always the same for that character: they come from its
 * identifier, like the serial and like the braindance wave. Six names that
 * change at every redraw would be a slot machine, not a suggestion.
 */
export function handleSuggested(actor) {
  const text = String(actor?.id ?? "");
  let seed = 7;
  for (let i = 0; i < text.length; i++) seed = (seed * 31 + text.charCodeAt(i)) % 2147483647;

  const remaining = HANDLE_SUGGESTED.slice();
  const chosen = [];
  while (chosen.length < HANDLE_HOW_MANY && remaining.length) {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    chosen.push(remaining.splice(seed % remaining.length, 1)[0]);
  }
  return chosen;
}

export function setupDone(actor) {
  // Once setup has started only the flag decides. Without this
  // branch the first step sabotaged itself: you type the handle, the heuristic
  // below sees an «already used» Agent and throws you out halfway.
  const mark = actor?.getFlag(MODULE, "setup");
  if (mark) return mark.done === true;

  // An already-used Agent is not made to reconfigure: setup came later,
  // and without this check the first update would have put the
  // welcome screen in front of someone who has played with that phone for months.
  // One sign of life is enough — a handle written, a contacts entry, a
  // message in the archive.
  const data = actor?.flags?.[MODULE] ?? {};
  return !!(data.handle || data.nameReal
    || (Array.isArray(data.contacts) && data.contacts.length)
    || (Array.isArray(data.thread) && data.thread.length));
}

/**
 * The reset: the phone goes back to as-bought and restarts from setup.
 *
 * It wipes what is **on the device** — identity, preferences,
 * contacts, notes, jobs, archive, bank log. It does not touch the character's
 * sheet (eddies and reputation are the character's, not the phone's) and does not
 * touch the bought Apps: they are paid for, and a reset does not hand you
 * the bill again. They download again by themselves, as after a burnt Agent.
 */
const KEYS_RESET = [
  "setup", "handle", "nameReal", "greeting", "gps", "agentInternal", "wallpaper",
  "contacts", "notes", "jobs", "bank", "thread", "mail", "readMarks", "callsViews", "zpostRead",
  "requestsClosed", "housing", "corp", "calendar", "downtime",
  "fortify", "medscan", "ziggurat", "watchbox", "brainwasher", "bigiaaa",
  "hustool", "roachrace", "elflines", "sentinel", "patchpro", "braindance",
  "gladiator", "bannerSeen", "alex", "fortifyHistory"
];

export async function resetAgent(actor) {
  if (!actor?.isOwner) return false;
  const toDelete = {};
  for (const key of KEYS_RESET) toDelete[`flags.${MODULE}.-=${key}`] = null;
  await actor.update(toDelete);
  return true;
}
