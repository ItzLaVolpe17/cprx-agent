/**
 * The Apps of the «Tutto sugli Agent» DLC: the rules at the top, then
 * HusTool, WatchBox, Alex, Big IAAA and Brainwasher.
 * Until 0.20 it lived in meccaniche.js.
 */

import {
  APP_PURCHASABLE, MODULE, now
} from "./common.js";
import {
  timeWorld
} from "./clock.js";
import {
  DAY, markNotice
} from "./time.js";
import {
  readEntries
} from "./data.js";

/* ------------------------------------------------------------------ */
/* The Apps of the «Tutto sugli Agent» DLC                              */
/*                                                                      */
/* The rules come from the rulebook and are all here at the top, where  */
/* they read together. Where the rulebook is silent — Roach Race has no */
/* numbers — there is no fake rule: there is a bar race and that is it. */
/* ------------------------------------------------------------------ */

/**
 * The bonus an Agent gives to Library Search checks: +2 by default, +3 with
 * Big IAAA installed. The effect writes the **difference**, because the base
 * +2 is already there for anyone holding an Agent and this module does not
 * add it.
 */
export const IAAA_BONUS_BASE = 2;
export const IAAA_BONUS_BIG = 3;

/**
 * What Library Search is called on the sheet. The match is on the name
 * because the compendiums go through babele — in English it is «Library
 * Search», in Italian «Archivistica», and the two words are not even alike.
 * The same reason `NAMES_EXPERT_LOCALE` exists.
 */
export const NAMES_LIBRARY_SEARCH = /library search|archivistica|bibliotheks|recherche|biblioteca/i;

/** How long WatchBox takes to map the room, and how big the room is. */
export const WATCHBOX_MAPPING = 300;
export const WATCHBOX_SIDE = 20;
export const WATCHBOX_DV_STEALTH = 13;

/** One HusTool odd job: half an hour, ten eurodollars. */
export const HUSTOOL_DURATION = 1800;
export const HUSTOOL_PAY = 10;

/**
 * What HusTool offers you. They are **titles and nothing more**: every odd
 * job lasts half an hour, pays ten and is decided by the rulebook's d10,
 * whatever is written on it. The rulebook says «find something» and does
 * not say what — the list is there to make an odd job readable instead of a
 * button, not to change its maths. Language keys `CPRX.HusJob_<key>`.
 */
export const HUSTOOL_JOBS = [
  "permitLine", "moving", "parcel", "dog", "flyers", "window",
  "gigLine", "cleaning", "furniture", "groceries", "tutoring", "driver",
  "plants", "inventory", "extra", "survey"
];
export const HUSTOOL_OFFERS = 3;

/**
 * The three current offers. They come from who you are and from the round
 * of the history (`roundHustool()`): they stay the same on every redraw and
 * change when you take one. Three offers that spin on every click would be
 * a slot machine.
 */
export function offersHustool(seed, doneCount) {
  let h = 2166136261;
  for (const c of `${seed}:${doneCount}`) h = Math.imul(h ^ c.codePointAt(0), 16777619) >>> 0;
  const remaining = [...HUSTOOL_JOBS];
  const choices = [];
  while (choices.length < HUSTOOL_OFFERS && remaining.length) {
    h = Math.imul(h ^ (h >>> 15), 2246822507) >>> 0;
    choices.push(remaining.splice(h % remaining.length, 1)[0]);
  }
  return choices;
}

/**
 * The round of the offers: it changes with every odd job taken. It used to
 * be the number of jobs in the history, and the history stops at
 * `HUSTOOL_HISTORY`: at the sixtieth the offers stayed the same forever.
 * The id of the last odd job changes every time, even with a full history.
 */
export function roundHustool(entries) {
  return Array.isArray(entries) && entries.length ? `${entries.length}:${entries.at(-1)?.id ?? ""}` : 0;
}

/** How many odd jobs the history keeps. */
export const HUSTOOL_HISTORY = 60;

/**
 * The history with one more odd job, cut to `HUSTOOL_HISTORY` — but
 * without throwing away the trouble the GM has not marked «Done» yet: it
 * stays in the GM's console until they deal with it, and a player who keeps
 * using HusTool must not make it disappear.
 */
export function addHustool(entries, fresh) {
  const all = [...(Array.isArray(entries) ? entries : []), fresh];
  if (all.length <= HUSTOOL_HISTORY) return all;
  const kept = all.slice(-HUSTOOL_HISTORY);
  const open = all.slice(0, -HUSTOOL_HISTORY).filter(v => v?.outcome === "trouble" && !v.handled);
  return [...open, ...kept];
}

/** The HusTool trouble the GM has not dealt with yet. */
export function troubleHustool(actor) {
  return readEntries(actor, "hustool").filter(v => v.outcome === "trouble" && !v.handled);
}

/**
 * The Core Rulebook's cover, with its Hit Points: the table of examples in
 * the combat chapter. They are **only the numbers** — the names live in the
 * `CPRX.Cover_<key>` keys — and the two zero entries are missing (the
 * cubicle and the windshield), which the rulebook says are not cover:
 * 4Tify on something that does not stop a bullet has nothing to scan.
 * Armored glass is worth 15 or 30 depending on thickness, and says so.
 */
export const COVERS = [
  { key: "tree", hp: "20" },
  { key: "counter", hp: "20" },
  { key: "engine", hp: "50" },
  { key: "container", hp: "25" },
  { key: "dataterm", hp: "25" },
  { key: "couch", hp: "15" },
  { key: "carWindow", hp: "15/30" },
  { key: "fridge", hp: "25" },
  { key: "wardrobe", hp: "5" },
  { key: "hydrant", hp: "50" },
  { key: "boulder", hp: "40" },
  { key: "wall", hp: "15" },
  { key: "streetlight", hp: "25" },
  { key: "hut", hp: "20" },
  { key: "vault", hp: "50" },
  { key: "woodDoor", hp: "5" },
  { key: "metalDoor", hp: "20" },
  { key: "carDoor", hp: "25" },
  { key: "statue", hp: "20" },
  { key: "table", hp: "5" },
  { key: "glassPane", hp: "30" },
  { key: "parlor", hp: "15" }
];

/** Past 4Tify markings, oldest first. */
export const FORTIFY_HISTORY_MAX = 20;

/** How many WatchBox alarms stay in the room log. */
export const WATCHBOX_ALARMS_MAX = 20;

/**
 * Triggers WatchBox. The GM calls it from the console — the GM is the one
 * who knows whether someone entered the room, and whether they beat Stealth
 * DV 13 — and it writes directly because the GM owns the sheet. The owner
 * hears the phone ring: a burglar alarm that does not ring is no alarm.
 */
export async function triggerWatchbox(actor, note = "") {
  const status = statusWatchbox(actor);
  if (!status) return false;
  const alarms = [...(Array.isArray(status.alarms) ? status.alarms : []), {
    id: foundry.utils.randomID(), when: now(), world: timeWorld(), note: String(note ?? "").trim()
  }].slice(-WATCHBOX_ALARMS_MAX);
  await actor.setFlag(MODULE, "watchbox", { ...status, alarms });
  await markNotice(actor, {
    app: "watchbox", icon: APP_PURCHASABLE.watchbox.icon, ring: true,
    title: game.i18n.format("CPRX.WatchAlarm", { room: status.room }),
    text: String(note ?? "").trim()
  });
  return true;
}

/**
 * Alex's local CitiNet: the Urban Database, the Garden posts and the public
 * calendar events. Three archives the module already has, all of them
 * public — no NCPD records, no mail, no GM notes. Pure: it receives the
 * archives and returns the results with their source.
 *
 * `category` filters only the Urban Database, the only one that has them.
 */
export function searchCitinet({ text = "", category = "", db = [], garden = [], calendar = [] }) {
  const search = String(text ?? "").trim().toLowerCase();
  const touch = (...fields) => !search || fields.filter(Boolean).join(" ").toLowerCase().includes(search);
  if (!search && !category) return [];

  const urban = db
    .filter(v => !category || v.category === category)
    .filter(v => touch(v.name, v.text, v.zone, v.city))
    .map(v => ({ source: "db", entry: v }));
  if (category) return urban;

  return [
    ...urban,
    ...garden.filter(v => touch(v.text, v.author)).map(v => ({ source: "garden", entry: v })),
    ...calendar.filter(v => touch(v.title, v.text)).map(v => ({ source: "calendar", entry: v }))
  ];
}

/** Alex's recent searches: the last six, without duplicates. */
export const ALEX_RECENT = 6;
export function addRecent(recent, text, world) {
  const clean = String(text ?? "").trim();
  if (!clean) return Array.isArray(recent) ? recent : [];
  const other = (Array.isArray(recent) ? recent : [])
    .filter(r => String(r.text).toLowerCase() !== clean.toLowerCase());
  return [{ text: clean, world }, ...other].slice(0, ALEX_RECENT);
}

/**
 * The Core Rulebook's Difficulty Value table. Alex uses it to say which
 * thresholds the roll just made beats: the GM picks the DV, the App only
 * shows how far the number reaches.
 */
export const DV_LEVELS = [
  { dv: 9, key: "CPRX.Dv_semplice" },
  { dv: 13, key: "CPRX.Dv_daily" },
  { dv: 15, key: "CPRX.Dv_difficile" },
  { dv: 17, key: "CPRX.Dv_professional" },
  { dv: 21, key: "CPRX.Dv_eroico" },
  { dv: 24, key: "CPRX.Dv_incredibile" },
  { dv: 29, key: "CPRX.Dv_leggendario" }
];

/**
 * The Big IAAA log: what the App «sends to the Ziggurat». It is not made
 * up — every row is data the Agent really has: Alex's searches, the
 * contacts, outgoing mail, Garden posts, the GPS. Pure: it receives the
 * counts and returns the rows; the caller adds the text.
 */
export function telemetryIaaa({ searches = [], contacts = 0, mail = 0, post = 0, gps = false }) {
  const rows = searches.map(r => ({ type: "search", text: r.text, world: r.world ?? null }));
  rows.push({ type: "contacts", n: contacts });
  rows.push({ type: "mail", n: mail });
  rows.push({ type: "garden", n: post });
  rows.push({ type: gps ? "gps" : "gpsOff" });
  return rows;
}

/** The Brainwasher preparation cycle: one hour a day for a week. */
export const BRAINWASHER_DAYS = 7;

export function statusBigIaaa(actor) {
  return !!actor.getFlag(MODULE, "bigiaaa")?.on;
}

/** The Library Search bonus the Agent is giving right now. */
export function bonusLibrarySearch(actor) {
  return statusBigIaaa(actor) ? IAAA_BONUS_BIG : IAAA_BONUS_BASE;
}

export function statusWatchbox(actor) {
  const status = actor.getFlag(MODULE, "watchbox");
  return status?.when ? status : null;
}

export function statusBrainwasher(actor) {
  const status = actor.getFlag(MODULE, "brainwasher");
  return {
    sessions: Number(status?.sessions) || 0,
    last: Number(status?.last) || null,
    outcome: status?.outcome ?? null
  };
}

/**
 * One Brainwasher session a day, and the day is the world's: without this
 * check you press the button seven times in a row and a week-long cycle
 * closes in three seconds.
 */
export function brainwasherTodayDone(actor) {
  const { last } = statusBrainwasher(actor);
  if (last === null) return false;
  return Math.floor(timeWorld() / DAY) === Math.floor(last / DAY);
}
