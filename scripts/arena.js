/**
 * Digital Gladiator: la scheda del gladiatore e il duello.
 * Fino alla 0.20 stava in meccaniche.js.
 */

import {
  MODULE
} from "./common.js";
import {
  stat, rollCpr
} from "./character.js";

/* --- Digital Gladiator: la scheda e l'arena --------------------------- */

/**
 * Il gladiatore e' un attore vero del mondo — un Solitario di Grado 4 fatto
 * col Pacchetto Completo: 62 punti STAT, 86 di Abilita', 2.550 E$ di
 * equipaggiamento, esplosivi esclusi. L'App non lo costruisce e non lo
 * valida: quelli sono conti da scheda, e la scheda del sistema li fa gia'.
 * Qui si tiene solo il collegamento.
 */
export function gladiatorOf(actor) {
  const id = actor?.getFlag(MODULE, "gladiator");
  return id ? (game.actors.get(id) ?? null) : null;
}

/** Il curriculum del gladiatore: una riga per duello, vinto o perso. */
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
 * Numeri che stanno sulla scheda ma il cui percorso il sistema decide in
 * codice: si prova un elenco di candidati e si ripiega. Stessa idea di
 * `trovaEddies()`, e stesso motivo — `template.json` non li dichiara.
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
 * Un duello e' uno scontro all'ultimo sangue fra due Solitari, e non si puo'
 * interrompere. Qui gira per round: iniziativa, poi ognuno tira addosso
 * all'altro finche' uno resta a zero.
 *
 * ATTENZIONE: questo NON e' il combattimento di Cyberpunk RED. Le armi e le
 * abilita' vere stanno sulla scheda in posti che il sistema decide in
 * codice, e leggerle a tentativi sarebbe un modo elaborato di sbagliare.
 * Qui si tira sulle STAT — REF per colpire e schivare, un danno fisso
 * configurabile, l'armatura che assorbe — e il risultato e' una scazzottata
 * verosimile, non una simulazione. Chi vuole il combattimento vero fa
 * combattere i due gladiatori al tavolo e usa la modalita' arbitrata.
 */
const ARENA_ROUND_MAX = 20;

export async function resolveDuel(challenger, challenged, { damage = "2d6" } = {}) {
  const uno = sheetArena(challenger);
  const due = sheetArena(challenged);

  const initiative = [
    { g: uno, roll: (await rollCpr(uno.ref)).total },
    { g: due, roll: (await rollCpr(due.ref)).total }
  ].sort((a, b) => b.roll - a.roll);

  const lives = new Map([[uno.actor.id, uno.wounds], [due.actor.id, due.wounds]]);
  const rows = [];
  rows.push(game.i18n.format("CPRX.ArenaInitiative", {
    first: initiative[0].g.name, second: initiative[1].g.name
  }));

  let round = 0;
  let fallen = null;

  while (!fallen && round < ARENA_ROUND_MAX) {
    round += 1;
    for (const { g } of initiative) {
      const target = g === uno ? due : uno;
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

  // Nessuno a terra entro il tetto: vince chi sta meglio. Il tetto c'e'
  // perche' due gladiatori corazzati e sfortunati girerebbero all'infinito.
  if (!fallen) {
    const a = lives.get(uno.actor.id);
    const b = lives.get(due.actor.id);
    fallen = a === b ? (Math.random() < 0.5 ? uno : due) : (a < b ? uno : due);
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
