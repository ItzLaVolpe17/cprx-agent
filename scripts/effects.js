/**
 * Effects on the sheet: the ActiveEffects that MedScan, Ziggurat and
 * Big IAAA create, how they are switched on and off, and the burnt Agent.
 *
 * One of the pieces of `agent.js`: see «Structure» in CLAUDE.md.
 */

import {
  MODULE
} from "./common.js";
import {
  applyConcussion, hasAgentInternal
} from "./item.js";
import {
  ZIGGURAT_BONUS
} from "./blackchrome.js";
import {
  IAAA_BONUS_BASE, IAAA_BONUS_BIG
} from "./dlc.js";
/* --- effects on the sheet -------------------------------------------- */

/**
 * App effects become real ActiveEffects: they show on the token and in the
 * character's effect list, with their duration.
 *
 * The bonuses are really written on the sheet, and the paths **are not
 * guessed**: `cyberpunk-red-core` exposes skills as `bonuses.<skill>` in
 * ActiveEffects, and the names below are taken from the system itself
 * (`grep bonuses\.` over its sources). `mode: 2` is ADD on Foundry's
 * scale.
 *
 * The effect is built **here**, always: no template Item to copy from, no
 * compendium. If a system update renamed a key the effect would stop
 * adding without saying so, and the fix is to change the keys in this
 * file.
 */
const SUM = 2;

/**
 * `cyberpunk-red-core` demands a flag of its own next to the `changes`, and
 * it is not optional: `CPRMod` reads
 *
 *   effect.flags[game.system.id].changes.cats?.[i]
 *
 * with optional chaining on `.cats`, **not** on `flags[...]`. An effect
 * with changes but without that flag throws a TypeError inside
 * `getAllModifiers()`, which brings down the sheet's whole effect list:
 * the effect does not "look wrong", everything disappears.
 *
 * `situational` too must be filled for **every** index, because there the
 * chaining stops before `.isSituational`.
 *
 * The shape is that of the real hand-written effects in the world:
 *   {"cats":{"0":"skill"},"situational":{"0":{"isSituational":false,"onByDefault":false}}}
 */
function flagChangesCpr(changes, category = "skill") {
  const cats = {};
  const situational = {};

  changes.forEach((_, i) => {
    cats[i] = category;
    situational[i] = { isSituational: false, onByDefault: false };
  });

  return { [game.system.id]: { changes: { cats, situational } } };
}

const EFFECTS = {
  medscan: {
    icon: "icons/svg/regen.svg",
    label: "CPRX.EffectMedscan",
    revocable: true,
    // The real changes come from the consult's level, not from the App.
    changes: () => []
  },
  ziggurat: {
    icon: "icons/svg/city.svg",
    label: "CPRX.EffectZiggurat",
    // You either have the city guide or you do not: it is not a timed
    // buff someone takes away, it is the App you bought.
    revocable: false,
    changes: () => [
      { key: "bonuses.localExpert", mode: SUM, value: String(ZIGGURAT_BONUS), priority: null }
    ]
  },
  bigiaaa: {
    icon: "icons/svg/book.svg",
    label: "CPRX.EffectBigIaaa",
    // Like Ziggurat: it is the App you bought, not a timed buff.
    revocable: false,
    // It writes the **difference**, not the total: the default +2 is already
    // there for anyone holding an Agent, and this module does not add it.
    // Adding 3 here would mean +5 at the table.
    changes: () => [
      {
        key: "bonuses.librarySearch",
        mode: SUM,
        value: String(IAAA_BONUS_BIG - IAAA_BONUS_BASE),
        priority: null
      }
    ]
  }
};

/** Marks our effects, to find them without mixing them up with others. */
function effectNostro(actor, key) {
  return (actor?.effects ?? []).find(e => e.getFlag(MODULE, "origin") === key) ?? null;
}

/**
 * Switches an effect on on the sheet. It requires owning the sheet: when the
 * target is not mine, the client elected by the same round as the other
 * remote consequences takes care of it.
 */
export async function turnOnEffect(actor, key, {
  description = "", seconds = null, changes = null
} = {}) {
  const def = EFFECTS[key];
  if (!def || !actor?.isOwner) return false;

  await turnOffEffect(actor, key, { strength: true });

  const data = {
    img: def.icon,
    name: `${game.i18n.localize(def.label)}${description ? ` — ${description}` : ""}`,
    origin: actor.uuid,
    disabled: false,
    flags: { [MODULE]: { origin: key } }
  };

  // The modifiers: the ones passed by the caller (the consult's level),
  // otherwise the App's fixed ones.
  data.changes = changes ?? def.changes?.() ?? [];

  // Without the system's flag, an effect with changes blows up the sheet
  // instead of showing on it.
  if (data.changes.length) {
    data.flags = { ...data.flags, ...flagChangesCpr(data.changes) };
  }

  // The duration is counted on the world clock, like everything else in
  // Foundry. If time does not advance at the table the effect stays on: the
  // console has a button for that.
  if (seconds) data.duration = { seconds: seconds, startTime: game.time?.worldTime ?? 0 };

  try {
    await actor.createEmbeddedDocuments("ActiveEffect", [data]);
    return true;
  } catch (error) {
    console.warn("cprx-agent | effetto non applicabile:", error);
    return false;
  }
}

export async function turnOffEffect(actor, key, { strength = false } = {}) {
  if (!strength && EFFECTS[key]?.revocable === false) return false;
  const effect = effectNostro(actor, key);
  if (!effect || !actor?.isOwner) return false;

  try {
    await effect.delete();
    return true;
  } catch (error) {
    console.warn("cprx-agent | effetto non cancellabile:", error);
    return false;
  }
}

/** Consequence of a lost duel. Only the elected client calls it. */
export async function burnAgent(actor) {
  const consequences = [];
  try {
    await actor.setFlag(MODULE, "agentDestroyed", true);
    await actor.setFlag(MODULE, "appInstalled", []);
    consequences.push(game.i18n.format("CPRX.OutcomeAgentDestroyed", { name: actor.name }));
  } catch (error) {
    console.error("cprx-agent | Agent non marcabile come distrutto:", error);
    return consequences;
  }

  if (!hasAgentInternal(actor)) return consequences;

  const wound = await applyConcussion(actor);
  consequences.push(wound
    ? game.i18n.format("CPRX.OutcomeConcussion", { name: actor.name, wound })
    : game.i18n.format("CPRX.OutcomeConcussionByHand", { name: actor.name }));
  return consequences;
}
