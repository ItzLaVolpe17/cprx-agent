/**
 * The network: numbers and who owns them, themes on the window root, who
 * receives and who applies a message, and the GM's table list.
 *
 * One of the pieces of `agent.js`: see «Structure» in CLAUDE.md.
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
import {
  motionMode
} from "./motion.js";

/* --- numbers -------------------------------------------------------- */

export function prefixNumbers() {
  const raw = (game.settings.get(MODULE, "prefixNumbers") ?? "").replace(/\D/g, "");
  return raw || "555";
}

/** "5550142", "555 0142", "0142" all become "555-0142". */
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

/** The name to show next to a number: first the contacts, then the world. */
export function nameForNumber(actor, number) {
  const contact = readEntries(actor, "contacts")
    .find(v => v.number && normalizeNumber(v.number) === number);
  if (contact?.name) return contact.name;
  return actorForNumber(number)?.name ?? "";
}

/**
 * The number is born from the actor's id: deleting and reassigning it gives
 * back the same one, unless someone took it in the meantime. With
 * `strength` it is drawn at random, to change number after you were found
 * out.
 */
export async function assignNumber(actor, { strength = false } = {}) {
  if (!actor?.isOwner) return numberOf(actor);
  if (!strength && numberOf(actor)) return numberOf(actor);

  const used = contactsNumbers();
  used.delete(numberOf(actor));
  // The GM's NPC numbers have no sheet, but they are taken all the
  // same: two ends sharing one number would mean mail delivered at random.
  for (const n of numbersMaster()) used.set(n, null);

  let seed = 0;
  for (const char of actor.id) seed = (seed * 31 + char.charCodeAt(0)) % 10000;
  if (strength) seed = Math.floor(Math.random() * 10000);

  const prefix = prefixNumbers();
  for (let step = 0; step < 10000; step++) {
    const candidate = `${prefix}-${String((seed + step) % 10000).padStart(4, "0")}`;
    if (used.has(candidate)) continue;
    await actor.setFlag(MODULE, "number", candidate);
    return candidate;
  }

  ui.notifications.error(game.i18n.localize("CPRX.NumbersExhausted"));
  return "";
}

/* --- who receives, who applies -------------------------------------- */

/**
 * Theme and accent on the window's root. Theme classes apply **only** to
 * the root element, so here and not on a child.
 *
 * Both windows use it: a GM desk in the default theme while the table
 * plays in acid green was instantly recognisable as something else.
 */
export function applyThemeTo(element) {
  if (!element) return;

  for (const kind of [...element.classList]) {
    if (kind.startsWith("theme-")) element.classList.remove(kind);
  }
  const theme = game.settings.get(MODULE, "theme");
  element.classList.add(`theme-${THEMES[theme] ? theme : "night"}`);

  const accent = (game.settings.get(MODULE, "accent") ?? "").trim();
  if (/^#[0-9a-fA-F]{6}$/.test(accent)) element.style.setProperty("--agent-accent", accent);
  else element.style.removeProperty("--agent-accent");
}

/**
 * The motion mode on a window's root: `motion-full`, `motion-reduced` or
 * `motion-off`, from the client setting and the OS preference
 * (`motionMode()`). Like the theme it works only on the root, and both
 * windows call it at every render; the stylesheet and the transitions read
 * nothing else.
 */
export function applyMotionTo(element) {
  if (!element) return;
  const reduced = !!globalThis.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
  const mode = motionMode(game.settings.get(MODULE, "animations"), reduced);
  element.classList.remove("motion-full", "motion-reduced", "motion-off");
  element.classList.add(`motion-${mode}`);
}

/** Users who must see the message: the GMs plus the owners involved. */
export function listeners(...actors) {
  const ids = new Set();
  for (const user of game.users) {
    if (user.isGM) { ids.add(user.id); continue; }
    if (actors.some(a => a?.testUserPermission(user, "OWNER"))) ids.add(user.id);
  }
  return [...ids];
}

/**
 * An App's consequences are written on the sheet of whoever suffers them,
 * and only one of its owners can do it. The message reaches every client,
 * so one must be elected: the first connected player, otherwise the first GM.
 */
export function applicantOf(actor) {
  if (!actor) return null;
  const active = game.users.filter(u => u.active && actor.testUserPermission(u, "OWNER"));
  const players = active.filter(u => !u.isGM).sort((a, b) => a.id.localeCompare(b.id));
  if (players.length) return players[0].id;
  const master = active.filter(u => u.isGM).sort((a, b) => a.id.localeCompare(b.id));
  return master[0]?.id ?? null;
}

export function fallsToMe(actor) {
  return applicantOf(actor) === game.user.id;
}

/* --- the GM's working table list -------------------------------------- */

/**
 * The actors the GM always manages: payment targets, notice recipients.
 * It is a world setting because it belongs to no character — the GM fills
 * it in once.
 */
export function listPlayers() {
  const data = game.settings.get(MODULE, "listPlayers");
  const ids = Array.isArray(data?.ids) ? data.ids : [];
  return ids.map(id => game.actors.get(id)).filter(Boolean);
}

export async function writeListPlayers(ids) {
  return game.settings.set(MODULE, "listPlayers", { ids });
}
