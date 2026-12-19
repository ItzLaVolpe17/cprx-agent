/**
 * Roach Race: the race, decided entirely by the seed, and where the races live.
 * Until 0.20 it lived in meccaniche.js.
 */

import {
  MODULE, SOUND_MESSAGE, TYPE, now, inQueue, play
} from "./common.js";
import {
  timeWorld
} from "./clock.js";
import {
  cardChat
} from "./cards.js";
import {
  agentDestroyed
} from "./item.js";
import {
  appInstalled
} from "./data.js";

/* --- Roach Race: la corsa -------------------------------------------- */

/**
 * Roach Race was a platformer, and a platformer does not fit inside a Foundry
 * Agent: a score was rolled and announced in chat, one card per
 * game. The table was swamped by them. Now it is a **roach
 * race** people bet on: whoever opens the race gives everyone a minute to
 * choose, then the six run and whoever arrives first makes their backers
 * win. Nothing goes to chat.
 *
 * The race is decided **entirely by the seed**: stable, bots, the whole race. Every
 * client recomputes it by itself and sees the same thing without anyone having to
 * transmit the race step by step — and without a «referee» client that,
 * closing the browser halfway, would leave the race hanging.
 *
 * The names are not translated: they are proper names, like street names.
 */
const ROACH_STABLE = [
  { name: "Blattarella", color: "#ff5f9e" },
  { name: "Chitin Express", color: "#5ad1ff" },
  { name: "Kibble Kid", color: "#ffc93a" },
  { name: "Neon Nymph", color: "#b06cff" },
  { name: "Sewer King", color: "#6ee7a8" },
  { name: "Glitch", color: "#ff7a1a" },
  { name: "Mama Cucaracha", color: "#e0e6f0" },
  { name: "Cromo", color: "#8fa8c8" },
  { name: "Lil' Choom", color: "#ffe45e" },
  { name: "Rust Bucket", color: "#ff6b6b" },
  { name: "Zero-G", color: "#4ad9b5" },
  { name: "Night Crawler", color: "#9b6cff" }
];

/** Quanti scarafaggi corrono. */
const ROACH_IN_TRACK = 6;
/** How long the race stays open for choosing, in milliseconds. */
export const ROACH_WAITING = 60000;
/** How long one race step lasts, in milliseconds. */
const ROACH_STEP = 500;
export const ROACH_FINISH = 100;
/** A cap on the steps: a race that never ends must not exist. */
const ROACH_STEPS_MAX = 240;
/**
 * The network: those who bet without being at the table. On every roach there are
 * at least four from the opening — a race with an empty stable looks
 * dead — and up to twelve at the start, because the others arrive during
 * the wait. The number changes on purpose: with the players on top, two races
 * with the same participants must be a coincidence, not the rule.
 */
const ROACH_NETWORK_MIN = 4;
const ROACH_NETWORK_MAX = 12;
/** How many races the table's archive keeps. */
const ROACH_RACES_KEPT = 6;
/**
 * Client clocks are not aligned to the millisecond: a choice
 * made at the last second on a client running slightly ahead must not be thrown away.
 */
const ROACH_TOLERANCE = 3000;

/** A number from a string (FNV-1a): the same seed always gives the same race. */
function seedRoach(text) {
  let h = 2166136261;
  const s = String(text ?? "");
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** A deterministic generator (mulberry32): from 0 to 1, always the same sequence. */
function randomRoach(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const TRACKS_ROACH = new Map();

/**
 * The whole race, from the seed: who runs, who the bots are and whom they bet on, and
 * the race step by step with the finishing order. It is recomputed often (the
 * window's timer queries it five times a second), so it stays
 * in memory per seed.
 */
export function trackRoach(seed) {
  const key = String(seed ?? "");
  if (TRACKS_ROACH.has(key)) return TRACKS_ROACH.get(key);

  const r = randomRoach(seedRoach(key));

  // The stable: six out of twelve, every race a different line-up.
  const remaining = ROACH_STABLE.map((s, i) => ({ ...s, origin: i }));
  const scarafaggi = [];
  while (scarafaggi.length < ROACH_IN_TRACK && remaining.length) {
    scarafaggi.push(remaining.splice(Math.floor(r() * remaining.length), 1)[0]);
  }

  // The network: the first four on each are already there at the opening, the others
  // come in during the wait (`enters` is the fraction of the wait), so the
  // numbers rise while the table chooses.
  const bot = [];
  for (let k = 0; k < scarafaggi.length; k++) {
    const howMany = ROACH_NETWORK_MIN + Math.floor(r() * (ROACH_NETWORK_MAX - ROACH_NETWORK_MIN + 1));
    for (let j = 0; j < howMany; j++) {
      bot.push({ roach: k, enters: j < ROACH_NETWORK_MIN ? 0 : 0.05 + r() * 0.9 });
    }
  }

  // The race: each has its own pace, and at every step a bit of luck —
  // now and then it stalls, now and then the glitched sprint.
  const step = scarafaggi.map(() => 2.2 + r() * 0.8);
  const positions = scarafaggi.map(() => 0);
  const incoming = scarafaggi.map(() => null);
  const frames = [positions.slice()];

  for (let p = 1; p <= ROACH_STEPS_MAX && incoming.some(a => a === null); p++) {
    for (let i = 0; i < scarafaggi.length; i++) {
      if (incoming[i] !== null) continue;
      const fate = r();
      let advance = step[i] * (0.4 + r() * 1.2);
      if (fate < 0.06) advance = 0;
      else if (fate > 0.95) advance += 6;
      const first = positions[i];
      positions[i] = Math.min(ROACH_FINISH, first + advance);
      if (positions[i] >= ROACH_FINISH) {
        // The exact moment within the step: two arrivals in the same step
        // are separated here, not by the order of the list.
        incoming[i] = p - 1 + (ROACH_FINISH - first) / Math.max(advance, 1e-6);
      }
    }
    frames.push(positions.map(x => Math.round(x * 10) / 10));
  }
  for (let i = 0; i < incoming.length; i++) if (incoming[i] === null) incoming[i] = ROACH_STEPS_MAX;

  const arrivals = scarafaggi.map((_, i) => i).sort((a, b) => (incoming[a] - incoming[b]) || (a - b));
  const track = { scarafaggi, bot, frames, incoming, arrivals, steps: frames.length - 1 };

  if (TRACKS_ROACH.size > 20) TRACKS_ROACH.clear();
  TRACKS_ROACH.set(key, track);
  return track;
}

/** When the race ends: at the last arrival. */
function endRaceRoach(race) {
  return race.start + trackRoach(race.seed).steps * ROACH_STEP;
}

/** «waiting», «race» or «finished», at the given time. */
export function phaseRaceRoach(race, time) {
  if (time < race.start) return "waiting";
  if (time < endRaceRoach(race)) return "race";
  return "finished";
}

/**
 * Where each roach is, as a percentage of the track, at a given moment
 * of the race. Between one step and the next it interpolates: at five frames a
 * second and two steps a second, without it, the jumps would show.
 */
export function positionsRoach(race, time) {
  const track = trackRoach(race.seed);
  const t = Math.max(0, (time - race.start) / ROACH_STEP);
  const i = Math.min(track.steps, Math.floor(t));
  const j = Math.min(track.steps, i + 1);
  const f = t - Math.floor(t);
  return track.frames[i].map((x, k) => x + (track.frames[j][k] - x) * (i === j ? 0 : f));
}

/**
 * The players' choices: one per actor, the last one made before the start.
 * You can change your mind while the race is open, and a choice arriving
 * after the start (with the clock tolerance) does not count.
 */
export function betsRoach(race, bets) {
  const last = new Map();
  for (const p of bets ?? []) {
    if (!p?.actorId) continue;
    if (Number(p.when) >= race.start + ROACH_TOLERANCE) continue;
    const first = last.get(p.actorId);
    if (!first || Number(p.when) >= Number(first.when)) last.set(p.actorId, p);
  }
  return [...last.values()].sort((a, b) => a.when - b.when);
}

/**
 * How many bets each roach has at a given moment: the network that has come in
 * by then plus the players. Names are not shown — what counts is how many there are.
 */
export function countBetsRoach(race, bets, time) {
  const track = trackRoach(race.seed);
  const duration = Math.max(1, race.start - race.created);
  const elapsed = Math.min(1, Math.max(0, (time - race.created) / duration));
  const accounts = track.scarafaggi.map(() => 0);
  for (const b of track.bot) if (b.enters <= elapsed) accounts[b.roach] += 1;
  for (const p of bets ?? []) if (accounts[p.roach] !== undefined) accounts[p.roach] += 1;
  return accounts;
}

/** The race to show: the first open one still running, if there is one. */
export function raceRoachActive(races, time) {
  return [...races].sort((a, b) => a.created - b.created)
    .find(c => phaseRaceRoach(c, time) !== "finished") ?? null;
}

/** L'ultima corsa arrivata in fondo. */
export function lastRaceRoach(races, time) {
  return [...races].sort((a, b) => b.start - a.start)
    .find(c => phaseRaceRoach(c, time) === "finished") ?? null;
}

/**
 * The stats belong to whoever bet, and their client writes them the first
 * time it sees the race finished: `counted` says which it has already counted, so
 * opening and closing the App does not count the same race twice.
 */
export function statusRoach(actor) {
  const status = actor.getFlag(MODULE, "roachrace") ?? {};
  return {
    races: Number(status.races) || 0,
    won: Number(status.won) || 0,
    counted: Array.isArray(status.counted) ? status.counted : []
  };
}

/* --- Roach Race: where the races live --------------------------------- */

/** The table's race archive: a world setting, like Garden. */
function archiveRoach() {
  const data = game.settings.get(MODULE, "roachRaces");
  return Array.isArray(data?.races) ? data.races : [];
}

/**
 * The races as this client sees them: the archive plus the envelopes still
 * around. Without a GM connected nobody archives, but the race opens, people
 * bet and it runs all the same — it is the same road as `traffic()`.
 */
export function racesRoach() {
  const races = new Map(archiveRoach().map(c =>
    [c.id, { ...c, bets: [...(c.bets ?? [])] }]));
  const suspended = [];
  for (const message of game.messages) {
    const f = message.flags?.[MODULE];
    if (f?.type !== TYPE.ROACH) continue;
    if (f.race?.id && !races.has(f.race.id)) races.set(f.race.id, { ...f.race, bets: [] });
    if (f.bet?.idRace) suspended.push(f.bet);
  }
  for (const bet of suspended) races.get(bet.idRace)?.bets.push(bet);
  return [...races.values()];
}

/** The postman drops the envelope into the archive. Redoing it is harmless. */
export function depositRoach(f) {
  // Queued even though today only the postman calls it, which is already in line:
  // two bets arriving together left only one.
  return inQueue("roach", () => depositRoachTime(f));
}

async function depositRoachTime(f) {
  let races = archiveRoach();
  if (f.race?.id && !races.some(c => c.id === f.race.id)) {
    races = [...races, { ...f.race, bets: [] }];
  }
  if (f.bet?.idRace) {
    races = races.map(c => (c.id !== f.bet.idRace ? c
      : { ...c, bets: betsRoach(c, [...(c.bets ?? []), f.bet]) }));
  }
  races.sort((a, b) => a.created - b.created);
  return game.settings.set(MODULE, "roachRaces", { races: races.slice(-ROACH_RACES_KEPT) });
}

/**
 * A race's envelope goes to **everyone**: whoever has the App must be able to
 * see it and bet on it, and there is no recipient to start from. It stays
 * hidden like every envelope, and nothing shows in chat — that was the reason
 * Roach Race was redone.
 */
export async function sendRoach(data) {
  const payload = {
    type: TYPE.ROACH,
    idEntry: foundry.utils.randomID(),
    anonymous: false,
    when: now(), world: timeWorld(),
    ...data
  };
  return ChatMessage.create({
    speaker: { alias: "AGENT" },
    content: `<div class="cprx-envelope">${cardChat(payload)}</div>`,
    whisper: game.users.map(u => u.id),
    flags: { [MODULE]: payload }
  });
}

/**
 * Whoever has the App must know when someone opens a race: they have a minute,
 * and inside another App they would not see it. Not the GM — the GM does not bet, and with six
 * players would get six notices a night.
 */
export function notifyRaceRoach(f) {
  if (game.user.isGM) return;
  const mine = game.actors.filter(a => a.isOwner && !agentDestroyed(a)
    && appInstalled(a).includes("roachrace"));
  if (!mine.length) return;
  play(SOUND_MESSAGE);
  ui.notifications.info(game.i18n.format("CPRX.RoachNotice", {
    name: f.race?.openFrom?.name || "—",
    seconds: Math.round(ROACH_WAITING / 1000)
  }));
}
