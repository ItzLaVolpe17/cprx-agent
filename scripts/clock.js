/**
 * The time you read: the game's, worked out from `world`.
 * Until 0.20 it lived in rete.js (`timeWorld()` in meccaniche.js).
 */

import {
  dateZero, instant
} from "./time.js";

/**
 * When something happened, written the way a phone would write it: the
 * time if it is from today, the short date if it is from before. A bare
 * time on a row from three weeks ago says nothing, and a full date on a
 * row from this morning steals the name's room.
 *
 * It is real-world time, like everything the phone shows outside the
 * calendar: the game clock lives in the console.
 */
/* --- the time you read: the game's -------------------------------------
 *
 * Every entry carries two times. `when` is the **real** time and drives the
 * mechanics: a ring expires after 45 real seconds, an invitation after ten
 * minutes, and the order of the rows is the order things happened in. If it
 * depended on the game clock, with time stopped a call would never expire.
 *
 * `world` is the `worldTime` of the moment the entry was born, and it is
 * what is **shown**: Night City's phone shows Night City's date, not the
 * monitor's. Entries written before it existed do not have it, and show a
 * dash instead of making up a date.
 */

/** An entry's game moment, in milliseconds, or null if it does not know. */
export function moment(entry) {
  const s = Number(entry?.world);
  return entry?.world !== undefined && entry?.world !== null && Number.isFinite(s)
    ? dateZero() + s * 1000
    : null;
}

/** The calendar is in UTC (see `instant()`): every format must say so. */
export function timeOf(ms) {
  if (ms === null || ms === undefined) return "—";
  return new Date(ms).toLocaleTimeString(game.i18n.lang,
    { hour: "2-digit", minute: "2-digit", timeZones: "UTC" });
}

export function dayOf(ms, options = { day: "2-digit", month: "2-digit" }) {
  if (ms === null || ms === undefined) return "—";
  return new Date(ms).toLocaleDateString(game.i18n.lang, { ...options, timeZones: "UTC" });
}

export function momentText(ms) {
  if (ms === null || ms === undefined) return "—";
  return new Date(ms).toLocaleString(game.i18n.lang,
    { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", timeZones: "UTC" });
}

/** Today's midnight on the game calendar, in milliseconds. */
export function todayGame() {
  const d = instant();
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
}

/**
 * The time if the entry is from today, the short date if it is from
 * before — today and before on the game calendar. It takes the entry, not
 * a number: the entry is what knows when it happened in game.
 */
export function labelWhen(entry) {
  const ms = moment(entry);
  if (ms === null) return entry?.when ? "—" : "";
  const today = todayGame();
  return ms >= today && ms < today + 86400000 ? timeOf(ms) : dayOf(ms);
}

/** The world clock, with zero as the fallback. */
export function timeWorld() { return game.time?.worldTime ?? 0; }
