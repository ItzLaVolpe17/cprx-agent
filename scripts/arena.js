/**
 * Digital Gladiator: the gladiator's sheet and the duel.
 * Until 0.20 it lived in meccaniche.js.
 */

import {
  MODULE
} from "./common.js";
import {
  stat, rollCpr
} from "./character.js";

/* --- Digital Gladiator: la scheda e l'arena --------------------------- */

/**
 * The gladiator is a real actor of the world — a Grade 4 Solo built with
 * the Complete Package: 62 STAT points, 86 Skill points, 2,550 E$ of
 * equipment, explosives excluded. The App neither builds nor validates it:
 * those are sheet sums, and the system's sheet already does them. Only the
 * link is kept here.
 */
export function gladiatorOf(actor) {
  const id = actor?.getFlag(MODULE, "gladiator");
  return id ? (game.actors.get(id) ?? null) : null;
}

/** The gladiator's record: one row per duel, won or lost. */
export function arenaHistory(actor) {
  const data = actor?.getFlag(MODULE, "arena");
  return Array.isArray(data) ? data : [];
}

export function arenaBalance(actor) {
  const entries = arenaHistory(actor);
  return {
    duels: entries.length,
    won: entries.filter(v => v.won).length,
    lost: entries.filter(v => !v.won).length
  };
}

/**
 * Numbers that are on the sheet but whose path the system decides in
 * code: a list of candidates is tried, then a fallback. Same idea as
 * `findEddies()`, and same reason — `template.json` does not declare them.
 */
function findNumber(actor, paths, fallback) {
  for (const keyPath of paths) {
    const value = Number(foundry.utils.getProperty(actor?.system ?? {}, keyPath));
    if (Number.isFinite(value) && value > 0) return value;
  }
  return fallback;
}

const PATHS_WOUNDS = [
  "derivedStats.hp.max", "derivedStats.hp.value", "hp.max", "health.max"
];
const PATHS_ARMOR = [
  "externalData.currentArmorBody.value", "armor.body.sp", "derivedStats.armor.body", "armor.sp"
];

export function sheetArena(actor) {
  return {
    actor,
    name: actor.name,
    wounds: findNumber(actor, PATHS_WOUNDS, 40),
    armor: findNumber(actor, PATHS_ARMOR, 11),
    ref: stat(actor, "ref"),
    body: stat(actor, "body") || 8
  };
}

/**
 * A duel is a fight to the death between two Solos, and cannot be
 * interrupted. Here it runs in rounds: initiative, then each shoots at the
 * other until one is at zero.
 *
 * WARNING: this is NOT Cyberpunk RED combat. The real weapons and skills
 * sit on the sheet in places the system decides in code, and reading them
 * by trial would be an elaborate way of getting it wrong. Here the rolls
 * are on STATs — REF to hit and dodge, a fixed configurable damage, armor
 * that absorbs — and the result is a believable brawl, not a simulation.
 * Whoever wants real combat has the two gladiators fight at the table and
 * uses the refereed mode.
 */
const ARENA_ROUND_MAX = 20;

export async function resolveDuel(challenger, challenged, { damage = "2d6" } = {}) {
  const one = sheetArena(challenger);
  const two = sheetArena(challenged);

  const initiative = [
    { g: one, roll: (await rollCpr(one.ref)).total },
    { g: two, roll: (await rollCpr(two.ref)).total }
  ].sort((a, b) => b.roll - a.roll);

  const lives = new Map([[one.actor.id, one.wounds], [two.actor.id, two.wounds]]);
  const rows = [];
  rows.push(game.i18n.format("CPRX.ArenaInitiative", {
    first: initiative[0].g.name, second: initiative[1].g.name
  }));

  let round = 0;
  let fallen = null;

  while (!fallen && round < ARENA_ROUND_MAX) {
    round += 1;
    for (const { g } of initiative) {
      const target = g === one ? two : one;
      if (lives.get(g.actor.id) <= 0) continue;

      const hit = await rollCpr(g.ref);
      const margin = await rollCpr(target.ref);

      if (hit.total <= margin.total) {
        rows.push(game.i18n.format("CPRX.ArenaMiss", {
          round, who: g.name, other: target.name,
          hit: hit.total, dodge: margin.total
        }));
        continue;
      }

      const roll = await new Roll(damage).evaluate();
      const passes = Math.max(1, roll.total - target.armor);
      const left = Math.max(0, lives.get(target.actor.id) - passes);
      lives.set(target.actor.id, left);

      rows.push(game.i18n.format("CPRX.ArenaHit", {
        round, who: g.name, other: target.name,
        damage: passes, left
      }));

      if (left <= 0) { fallen = target; break; }
    }
  }

  // Nobody down within the cap: whoever is better off wins. The cap exists
  // because two armored and unlucky gladiators would go round forever.
  if (!fallen) {
    const a = lives.get(one.actor.id);
    const b = lives.get(two.actor.id);
    fallen = a === b ? (Math.random() < 0.5 ? one : two) : (a < b ? one : two);
    rows.push(game.i18n.format("CPRX.ArenaTimeExpired", { round }));
  }

  const loser = fallen.actor;
  const winner = loser === challenger ? challenged : challenger;

  return {
    winner,
    loser,
    round,
    report: rows,
    summary: game.i18n.format("CPRX.OutcomeDuelArena", {
      winner: winner.name, loser: loser.name, round
    })
  };
}
