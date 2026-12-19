/**
 * The calendar, downtime, the notices and the consequences of time
 * passing.
 * Until 0.20 it lived in personaggio.js (`advanceTime()` in meccaniche.js).
 */

import {
  MODULE, now, inQueue
} from "./common.js";
import {
  listPlayers
} from "./network.js";
import {
  timeWorld
} from "./clock.js";
import {
  amThePostman
} from "./postman.js";
import {
  collectMonth
} from "./month.js";

/* --- calendario e downtime -------------------------------------------- */

export const HOUR = 3600;
export const DAY = 24 * HOUR;
export const WEEK = 7 * DAY;

/**
 * Foundry counts time in seconds from a zero with no date: `worldTime` is
 * a counter, not a calendar. This block makes the date, putting
 * that zero on a real day — the `dateZero` setting, by default
 * January 1st 2045, the year Cyberpunk RED begins.
 *
 * The maths is done **in UTC**, and it is not pedantry: with local time a
 * world played across a daylight-saving change moves midnight by
 * sixty minutes, and the days start to slip. `Date.UTC` plus the
 * `getUTC*` keep days exactly 86400 seconds wide.
 *
 * The rest — how many days February has, leap years, what day of the
 * week it was — `Date` already knows. There is no hand-written calendar
 * arithmetic here, on purpose: it is the kind of code that
 * looks right for years and then gets one year in four wrong.
 */
export function dateZero() {
  const label = String(game.settings.get(MODULE, "dateZero") ?? "").trim();
  const pieces = /^(\d{1,5})-(\d{1,2})-(\d{1,2})$/.exec(label);
  if (!pieces) return Date.UTC(2045, 0, 1);
  return Date.UTC(Number(pieces[1]), Number(pieces[2]) - 1, Number(pieces[3]));
}

/** The world date, as a `Date` object to read with the `getUTC*`. */
export function instant(seconds = null) {
  const t = seconds === null ? (game.time?.worldTime ?? 0) : seconds;
  return new Date(dateZero() + t * 1000);
}

/** `YYYY-MM-DD`: the key by which an event hooks onto a day. */
export function keyDay(date) {
  const m = String(date.getUTCMonth() + 1).padStart(2, "0");
  const g = String(date.getUTCDate()).padStart(2, "0");
  return `${date.getUTCFullYear()}-${m}-${g}`;
}

export function fromKeyDay(key) {
  const pieces = /^(\d{1,5})-(\d{1,2})-(\d{1,2})$/.exec(String(key ?? ""));
  if (!pieces) return null;
  return new Date(Date.UTC(Number(pieces[1]), Number(pieces[2]) - 1, Number(pieces[3])));
}

/**
 * The week's identifier: how many weeks have passed since the clock's
 * zero. Downtime needs it, being declared "per week" and needing
 * a stable key to lean on.
 *
 * **It is not a number to show.** In a world where someone has already
 * moved `worldTime` — and it happens, a calendar module passing through
 * once is enough — this is five thousand, and «week 5492» means
 * nothing to anyone. For the user there is `weekOfYear()`.
 */
export function weekOfGame(seconds = null) {
  const t = seconds === null ? (game.time?.worldTime ?? 0) : seconds;
  return Math.floor(t / WEEK) + 1;
}

/**
 * The week of the year, counted as ISO 8601: week 1 is the one
 * that contains the year's first Thursday. It is the number that is shown —
 * always between 1 and 53, and independent of where someone left
 * the world clock.
 *
 * It is counted on the week's Thursday for exactly this reason: Thursday is
 * the only day that always falls in the year the week belongs to,
 * even when the week straddles two years.
 */
export function weekOfYear(date = null) {
  const d = date ?? instant();
  const g = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));

  // To the Thursday of the same week, with the week starting on Monday.
  g.setUTCDate(g.getUTCDate() - ((g.getUTCDay() + 6) % 7) + 3);

  const firstThursday = new Date(Date.UTC(g.getUTCFullYear(), 0, 4));
  firstThursday.setUTCDate(
    firstThursday.getUTCDate() - ((firstThursday.getUTCDay() + 6) % 7) + 3);

  return 1 + Math.round((g - firstThursday) / (7 * 86400000));
}

/**
 * The number to show for an already archived week key: go back
 * to its first instant and read which week of the year it was. So
 * the downtime history does not show five-digit keys.
 */
export function labelWeek(key) {
  return weekOfYear(instant((Number(key) - 1) * WEEK));
}

export function formatDate(date, options = { weekday: "long", day: "numeric", month: "long", year: "numeric" }) {
  return date.toLocaleDateString(game.i18n.lang, { ...options, timeZone: "UTC" });
}

/**
 * The downtime activities. They are **labels, not mechanics**: the module
 * rolls nothing and does not touch the sheet. The player declares what they do
 * in the week, the GM reads, decides and writes the outcome.
 *
 * It is deliberate. Automating healing, IP or pay meant
 * guessing where they are on the sheet, which is the trap already paid for with
 * the effects: when the system renames a field, the automation stops
 * working without saying so. Here there is nothing that can break in
 * silence, because there is nothing automatic.
 */
export const ACTIVITY = {
  rest: { label: "CPRX.DtRest", icon: "fa-solid fa-bed" },
  heal: { label: "CPRX.DtHeal", icon: "fa-solid fa-kit-medical" },
  training: { label: "CPRX.DtTraining", icon: "fa-solid fa-dumbbell" },
  work: { label: "CPRX.DtWork", icon: "fa-solid fa-hammer" },
  contacts: { label: "CPRX.DtContacts", icon: "fa-solid fa-handshake" },
  workshop: { label: "CPRX.DtWorkshop", icon: "fa-solid fa-screwdriver-wrench" },
  network: { label: "CPRX.DtNetwork", icon: "fa-solid fa-network-wired" },
  street: { label: "CPRX.DtStreet", icon: "fa-solid fa-masks-theater" },
  business: { label: "CPRX.DtBusiness", icon: "fa-solid fa-ellipsis" }
};

/**
 * A month's grid: seven columns, the week starting on
 * Monday as in Europe, and the days spilling over from the month drawn anyway —
 * dimmed — because a grid with holes reads worse than a full one.
 *
 * `margin` is in months from now, not a date: browsing back and forth
 * must not know how many days the current month has. `Date.UTC`
 * normalizes by itself, so month 12 becomes January of the next year and month
 * -1 December of the previous one, without an `if` in sight.
 *
 * It lives outside the window because it is a pure function, and a pure
 * function can be tested: `check-time.cjs` really runs this one,
 * not a copy of it.
 */
export function gridMonth(margin = 0, reference = null) {
  const today = reference ?? instant();
  const first = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() + margin, 1));

  // Day zero of the following month is the last of this one: that is how you
  // ask `Date` how many days a month has without knowing.
  const daysInMonth = new Date(Date.UTC(
    first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();

  // `getUTCDay()` puts Sunday at 0: here the week starts on
  // Monday, so it is rotated.
  const firstBox = (first.getUTCDay() + 6) % 7;
  const cells = [];

  const cell = (index) => new Date(Date.UTC(
    first.getUTCFullYear(), first.getUTCMonth(), index - firstBox + 1));

  for (let i = 0; i < firstBox; i += 1) {
    const date = cell(i);
    cells.push({ key: keyDay(date), number: date.getUTCDate(), outside: true });
  }

  for (let g = 1; g <= daysInMonth; g += 1) {
    const date = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth(), g));
    cells.push({ key: keyDay(date), number: g });
  }

  // The tail fills up until the last row is closed, so the grid
  // stays rectangular instead of ending in a staircase.
  while (cells.length % 7 !== 0) {
    const date = cell(cells.length);
    cells.push({ key: keyDay(date), number: date.getUTCDate(), outside: true });
  }

  return { first, daysInMonth, firstBox, cells };
}

/**
 * The `worldTime` that matches a date and time written by hand.
 * The inverse of `instant()`: the date is what you read in the calendar,
 * the number is what Foundry keeps.
 *
 * Returns `null` if the date does not hold up, instead of falling back on
 * something: here a silent fallback would mean moving the campaign to
 * a year nobody asked for.
 */
export function timeFromDate(day, hour = "00:00") {
  const date = fromKeyDay(day);
  if (!date) return null;

  const pieces = /^(\d{1,2}):(\d{2})$/.exec(String(hour ?? "").trim());
  const hours = pieces ? Number(pieces[1]) : 0;
  const minutes = pieces ? Number(pieces[2]) : 0;
  if (hours > 23 || minutes > 59) return null;

  return Math.round((date.getTime() - dateZero()) / 1000) + hours * HOUR + minutes * 60;
}

/**
 * How many seconds are left until the first of next month. A month **is not** a
 * fixed number of seconds: jumping "thirty days" makes the date slip by
 * a few days a year, and after a while the first of the month no longer falls on the
 * first of the month.
 */
export function secondsToMonthNext(reference = null) {
  const time = reference ?? instant();
  const next = Date.UTC(time.getUTCFullYear(), time.getUTCMonth() + 1, 1);
  return Math.round((next - time.getTime()) / 1000);
}

/**
 * The initials above the grid. They are language keys and not
 * `toLocaleDateString`: a single letter has to be chosen by hand language by language
 * — in Italian M stands for both martedì and mercoledì, and they must be told apart.
 */
export const DAYS_INITIALS = [
  "CPRX.DayMon", "CPRX.DayTue", "CPRX.DayWed",
  "CPRX.DayThu", "CPRX.DayFri", "CPRX.DaySat", "CPRX.DaySun"
];

/** The shared calendar: the GM fills it in, the table reads it. */
export function calendarEntries() {
  const data = game.settings.get(MODULE, "calendar");
  return Array.isArray(data?.entries) ? data.entries : [];
}

/**
 * What the table sees. A `private` event is a GM's note —
 * «the raid comes here», «the debt with Rogue falls due» — and it cannot be read from a
 * player's phone. Events written before the choice existed
 * do not have the key, and were public: they stay public.
 */
export function calendarPublic() {
  return calendarEntries().filter(v => !v.private);
}

export async function writeCalendar(entries) {
  return game.settings.set(MODULE, "calendar", { entries });
}

/** A character's downtime declarations, most recent first. */
export function downtimeOf(actor) {
  const entries = actor?.getFlag(MODULE, "downtime");
  return Array.isArray(entries) ? [...entries].sort((a, b) => b.week - a.week) : [];
}

export async function writeDowntime(actor, entries) {
  return actor.setFlag(MODULE, "downtime", entries);
}

/**
 * The calendar notices: «new week», «new month, fee
 * debited». They do not go through the thread — they are not correspondence, have no
 * sender and cannot be answered — so they have a flag of their own, which the home
 * notifications read as their fourth source.
 */
const NOTICES_MAX = 20;

/**
 * A notice can also come from outside the calendar — a comment under
 * your Garden post, an event the GM made public — and
 * then it carries its own `app` and `icon`. With `ring: true` whoever owns the
 * sheet hears it too: the row on the dashboard alone is seen by nobody
 * until they go back to the home (see the `updateActor` hook).
 */
export function markNotice(actor, notice) {
  // Queued per sheet: two notices written together — a new gig
  // while the month ticks over — read the same list, and one vanished.
  return inQueue(`notices:${actor?.id ?? ""}`, () => {
    const current = actor.getFlag(MODULE, "calendar")?.notices ?? [];
    const notices = [...(Array.isArray(current) ? current : []), {
      id: foundry.utils.randomID(),
      when: now(), world: timeWorld(),
      ...notice
    }].slice(-NOTICES_MAX);

    return actor.setFlag(MODULE, "calendar", { notices });
  });
}

export function noticesOf(actor) {
  const notices = actor?.getFlag(MODULE, "calendar")?.notices;
  return Array.isArray(notices) ? notices : [];
}

/**
 * How many times, going from `first` to `after`, the first of the
 * month was crossed. It tells how many fees to debit when the GM skips a
 * quarter in one go.
 */
function monthsCrossed(first, after) {
  const a = instant(first);
  const b = instant(after);
  return (b.getUTCFullYear() - a.getUTCFullYear()) * 12 + (b.getUTCMonth() - a.getUTCMonth());
}

/**
 * Time has advanced: look at what was crossed and draw the
 * consequences. It runs on **one GM only** — the same one elected as postman —
 * otherwise with three GMs connected the rent would be paid three times.
 *
 * Forwards only: if the GM winds the clock back nothing
 * happens, and moving forward again the month **ticks again**. Winding time back is
 * a correction, and correcting must not empty wallets.
 */
const MONTHS_MAX_IN_A_HIT = 12;

/**
 * The mark that says «this is not time passing, it is the date being
 * set by hand». It travels in the options of `game.time.advance()`, which
 * Foundry carries all the way to the hook on every client (`GameTime.onUpdateWorldTime`
 * passes them as the third argument).
 *
 * It is needed because moving the campaign from 2075 to 2045 is thirty years
 * apart: without the mark, the hook would count three hundred and sixty firsts of the month
 * and deduct twelve fees from people who have not played a turn yet.
 * Setting the date is configuration, not time passing.
 */
export const JUMP_MANUAL = "cprxJump";

export async function timeAdvanced(fresh, delta, options = {}) {
  if (options?.[JUMP_MANUAL]) return;
  if (!amThePostman()) return;
  if (!(delta > 0)) return;

  const first = fresh - delta;
  const weeks = weekOfGame(fresh) - weekOfGame(first);
  const months = Math.min(monthsCrossed(first, fresh), MONTHS_MAX_IN_A_HIT);
  const automatic = game.settings.get(MODULE, "monthsAuto") !== false;

  for (let i = 0; i < months && automatic; i += 1) {
    const outcome = await collectMonth({ reason: game.i18n.localize("CPRX.HomeReason") });
    ui.notifications.info(game.i18n.format("CPRX.HomeCollected", outcome));
  }

  if (weeks <= 0 && !(months > 0 && automatic)) return;

  const date = formatDate(instant(fresh));
  for (const actor of listPlayers()) {
    if (months > 0 && automatic) {
      await markNotice(actor, {
        genre: "month",
        title: game.i18n.localize("CPRX.NoticeMonth"),
        text: game.i18n.format("CPRX.NoticeMonthText", { date })
      });
    } else if (weeks > 0) {
      await markNotice(actor, {
        genre: "week",
        title: game.i18n.localize("CPRX.NoticeWeek"),
        text: game.i18n.format("CPRX.NoticeWeekText", {
          number: weekOfYear(instant(fresh)), date
        })
      });
    }
  }
}

/** Advances world time, but only if whoever acts is a GM. */
export async function advanceTime(seconds) {
  if (!game.user.isGM) return false;
  if (!game.settings.get(MODULE, "advanceTime")) return false;
  try {
    await game.time.advance(seconds);
    return true;
  } catch (error) {
    console.warn("cprx-agent | tempo non avanzabile:", error);
    return false;
  }
}
