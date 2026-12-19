/**
 * Braindance Player: the shard library.
 * Until 0.20 it lived in meccaniche.js.
 */

import {
  MODULE
} from "./common.js";

/* --- Braindance Player ------------------------------------------------ */

/**
 * A shard belongs to no character: it is a recording going around Night
 * City, and the master decides what is inside. So the library is the
 * **fourth shared archive** after the NCPD records, the City Database and
 * the company archive, with the same rule: only the GM writes it, from the
 * console, and the App has no write button.
 *
 *   { id, title, author, genre, duration, meta, text, dv, to, when }
 *
 * `to` is the number the shard reached, or `"*"` if it is stuff found
 * around — the same shape as `corp: "*"` in the company archive.
 * `duration` is minutes, `dv` the test threshold (0 = no test).
 */
export const BD_GENRES = {
  legal: { label: "CPRX.BdLegal", notice: "CPRX.BdNoticeLegal", dv: 0 },
  raw: { label: "CPRX.BdRaw", notice: "CPRX.BdNoticeRaw", dv: 13 },
  illegal: { label: "CPRX.BdIllegal", notice: "CPRX.BdNoticeIllegal", dv: 15 }
};

/**
 * The five sensory filters. They are **labels, not mechanics**, for the
 * same reason as the downtime activities: how much it weighs to feel the
 * pain of whoever recorded it is the master's call, not a table made up
 * here. The module only writes in the chat card which senses were on,
 * which is exactly what the table needs to judge.
 */
export const BD_FILTERS = ["sight", "hearing", "smell", "touch", "emotions"];

/** What Resist Torture/Drugs is called on the sheet, in every language. */
export const NAMES_RESIST = /tortur|folter/i;

/** How many shards the shared library keeps: beyond that, the oldest fall. */
const BD_MAX = 200;

export function bdArchive(number = null) {
  const data = game.settings.get(MODULE, "bdArchive");
  let entries = Array.isArray(data) ? data : [];

  if (number !== null) entries = entries.filter(v => (v.to ?? "*") === "*" || v.to === number);

  return entries.slice().sort((a, b) => (b.when ?? 0) - (a.when ?? 0));
}

export async function writeBdArchive(entries) {
  return game.settings.set(MODULE, "bdArchive", entries.slice(-BD_MAX));
}

/** A shard's genre, with the fallback: what I do not know is legal. */
export function genreBd(entry) {
  return BD_GENRES[entry?.genre] ? entry.genre : "legal";
}

/**
 * The test threshold. It is on the entry if the master wrote it, otherwise
 * it is the genre's: so a master who adds a black BD without touching the
 * field still gets the test, and one who wants their own number writes it.
 */
export function dvBd(entry) {
  const written = Number(entry?.dv);
  return Number.isFinite(written) && written > 0 ? written : BD_GENRES[genreBd(entry)].dv;
}

export function statusBraindance(actor) {
  const status = actor?.getFlag(MODULE, "braindance") ?? {};
  const filters = {};
  for (const key of BD_FILTERS) filters[key] = status.filters?.[key] !== false;
  return {
    shard: status.shard ?? null,
    filters,
    seen: Array.isArray(status.seen) ? status.seen : []
  };
}

/**
 * The player's waveform. It is decoration, but **stable**: it is born
 * from the shard's identifier, so the same recording always has the same
 * shape. A random wave that changes on every redraw is noticed at once
 * and makes everything else look broken — the same reason the serial is
 * born from the actor's id.
 */
export function waveBd(id, howMany = 40) {
  const text = String(id ?? "");
  const bars = [];
  let seed = 0;
  for (let i = 0; i < text.length; i++) seed = (seed * 31 + text.charCodeAt(i)) % 100000;
  for (let i = 0; i < howMany; i++) {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    bars.push(18 + (seed % 82));
  }
  return bars;
}
