/**
 * Elflines Online, with the rules of R. Talsorian's rulebooks.
 * Until 0.20 it lived in meccaniche.js.
 */

import {
  MODULE
} from "./common.js";
import {
  FOOD, statusHousing, foods
} from "./housing.js";

/**
 * Elflines Online, with the rules of R. Talsorian's free DLCs
 * («Elflines Online», «Expansion Pack 1», «Daeric Sylar's Guide»,
 * «Magic Returns»). The earlier version was made up — lineages, classes,
 * six attributes from 1 to 10 and a level up to 60 — and the rulebook says
 * something else entirely: an ELO elf is a Cyberpunk RED character with no
 * Role, with their own STATs, skills and a Rank from 0 to 10.
 *
 * Creation (ELO p. 2-3): 50 STAT points over nine STATs — **no LUCK** —
 * each between 3 and 8; 60 skill points over a reduced list, none above 6,
 * (x2) skills cost double; Language (Elvish) is free at 4. Then an
 * Elfname and 200 gp of gear from the armory, and you keep the rest.
 *
 * Progression (ELO p. 4): at Ranks 1-3 one STAT goes up by one, and it is
 * mandatory; from 4 to 10 either one (x2) skill by two, or two different
 * normal skills by two. Nothing goes above 10. At Rank 3 comes the title,
 * from the STAT raised the most — Wayfarer if the three are different.
 *
 * What stays at the table: fights are rolled with the Cyberpunk RED rules,
 * and the module rolls nothing here. It keeps count.
 */
export const ELO_STAT = ["int", "ref", "dex", "tech", "cool", "will", "move", "body", "emp"];
export const ELO_CREATION = { pointsStat: 50, statMin: 3, statMax: 8, pointsSkill: 60, skillMax: 6, language: 4, gold: 200 };
export const ELO_RANK_MAX = 10;
export const ELO_RANKS_STAT = 3;
const ELO_CAP = 10;
export const ELO_TAX_DEATH = 2000;
export const ELO_GP_FOR_EB = 100;
export const ELO_SUBSCRIPTION = 20;
export const ELO_VALUE_RANK_10 = 500;
export const ELO_SERVER = "Night City Airgap";

/**
 * The list of ELO skills, with the STAT they start from. Two change STAT
 * compared to Cyberpunk RED (Animals and Riding go on EMP), many are
 * merged. Magic (INT) comes from «Magic Returns» and can be taken at
 * creation only by buying an Enchanted Stone.
 */
export const ELO_SKILL = [
  { key: "animals", stat: "emp" },
  { key: "bow", stat: "ref", x2: true },
  { key: "athletics", stat: "dex" },
  { key: "technique", stat: "tech" },
  { key: "brawling", stat: "dex" },
  { key: "hiding", stat: "int" },
  { key: "dialing", stat: "int" },
  { key: "concentration", stat: "will" },
  { key: "endurance", stat: "will" },
  { key: "evasion", stat: "dex", x2: true },
  { key: "medicine", stat: "tech", x2: true },
  { key: "elvish", stat: "int", language: true },
  { key: "melee", stat: "dex", x2: true },
  { key: "perception", stat: "int" },
  { key: "persuasion", stat: "cool" },
  { key: "lockpicking", stat: "tech" },
  { key: "navigation", stat: "ref" },
  { key: "instrument", stat: "tech" },
  { key: "riding", stat: "emp" },
  { key: "stealth", stat: "dex" },
  { key: "tracking", stat: "int" },
  { key: "survival", stat: "int" },
  { key: "magic", stat: "int", magic: true }
];

/** The Rank 3 titles. They are game names and are not translated. */
export const ELO_TITLES = {
  int: "Sage", ref: "Bowmaster", dex: "Bladedancer", tech: "Quickhand", cool: "Warmheart",
  will: "Wildblood", move: "Windkin", body: "Barkshield", emp: "Druid", even: "Wayfarer"
};

/** The ELO armory (p. 3), in gp. Arrows are bought ten at a time. */
export const ELO_ARMORY = [
  { key: "leather", price: 20 },
  { key: "studded", price: 50 },
  { key: "chainmail", price: 100 },
  { key: "plate", price: 500 },
  { key: "dagger", price: 50 },
  { key: "swordShort", price: 50 },
  { key: "swordLong", price: 100 },
  { key: "axe", price: 500 },
  { key: "shield", price: 100 },
  { key: "bow", price: 100 },
  { key: "arrow", price: 1, lot: 10 },
  { key: "arrowPoison", price: 10, lot: 10 },
  { key: "poison", price: 100 },
  { key: "herbs", price: 50 }
];

/** The gp packs at the rulebook's rate: one eurodollar, a hundred gp. */
export const ELO_PARCELS_GP = [5, 10, 20, 50];

/**
 * «Magic Returns». An Enchanted Stone costs 10 eb in the game's shop,
 * 80 eb for ten; one a week comes from a closed Breach. Attuning consumes a
 * stone and gives three random spells; empowering one or evolving the stone
 * consumes another.
 *
 * The table is the d20 with the coin: twenty with tails, twenty with
 * heads. The second field is the English name, which **matters**: the
 * stone's name is built in reverse alphabetical order of the English name,
 * even at a table that plays in Italian. Then the syllable in old Elfglish,
 * normal and empowered.
 */
export const ELO_STONE_PRICE = 10;
export const ELO_STONES_PARCEL = { howMany: 10, price: 80 };
export const ELO_SPELLS_KNOWN = 3;
export const ELO_SPELLS = [
  ["blessingArvish", "Blessing of Arvish", "arva", "arvish"],
  ["blessingEnthenox", "Blessing of Enthenox", "entha", "enthenox"],
  ["corruptMotes", "Corrupt Motes", "mine", "miasax"],
  ["curseArvish", "Curse of Arvish", "arvo", "arvixi"],
  ["curseEnthenox", "Curse of Enthenox", "entho", "enthish"],
  ["dazzlingStars", "Dazzling Stars", "fizz", "fizzizzi"],
  ["dragonbreath", "Dragonbreath", "draca", "dracara"],
  ["dragonstrike", "Dragonstrike", "draci", "drascio"],
  ["elementalAura", "Elemental Aura", "aur", "auros"],
  ["elementalBarrage", "Elemental Barrage", "daka", "dakas"],
  ["elementalBolt", "Elemental Bolt", "sliv", "silvara"],
  ["elementalSphere", "Elemental Sphere", "orba", "orboros"],
  ["elfWind", "Elf Wind", "aera", "aerasi"],
  ["empowerHerbs", "Empower Herbs", "herba", "herbala"],
  ["eraseInjury", "Erase Injury", "me", "medi"],
  ["floatingShield", "Floating Shield", "sto", "stopdis"],
  ["frozenTouch", "Frozen Touch", "froza", "frozara"],
  ["golemFist", "Golem Fist", "fista", "fisticuf"],
  ["goostrike", "Goostrike", "goo", "gooba"],
  ["hateshock", "Hateshock", "detes", "detesto"],
  ["hidePresence", "Hide Presence", "sho", "shoshi"],
  ["livingLightning", "Living Lightning", "zap", "zapa"],
  ["magicDance", "Magic Dance", "vis", "view"],
  ["magicEye", "Magic Eye", "eya", "eyas"],
  ["magicWard", "Magic Ward", "noh", "nohno"],
  ["magnifySpell", "Magnify Spell", "maxa", "maxam"],
  ["miasmaWave", "Miasma Wave", "wavi", "wavin"],
  ["motestorm", "Motestorm", "mote", "motez"],
  ["powerPrism", "Power Prism", "pri", "prisma"],
  ["purifyMotes", "Purify Motes", "puro", "puros"],
  ["repairMotes", "Repair Motes", "moto", "motori"],
  ["shareSpell", "Share Spell", "felis", "felisaga"],
  ["siphonStone", "Siphon Stone", "moza", "mozasax"],
  ["spellsight", "Spellsight", "zi", "ziti"],
  ["stealSpell", "Steal Spell", "tris", "tristaga"],
  ["transmuteSpell", "Transmute Spell", "tran", "transa"],
  ["trueflight", "Trueflight", "tru", "trutru"],
  ["walkElfline", "Walk Elfline", "elgo", "elgowo"],
  ["zazzolifFriend", "Zazzolif Friend", "zoom", "zoomba"],
  ["zazzoliteAura", "Zazzolite Aura", "zazzo", "zazzoli"]
];

/**
 * The places in Daeric Sylar's guide, from A to Z: the path from Rank 0 to
 * 10. They say where the elf pitched their last camp — that is where they
 * return when they die. They are proper names from the game.
 */
export const ELO_PLACES = [
  "Elfhold", "Hero's Point", "Black Mountain Pass", "Autumn Palace", "Old Hero's Point",
  "Empty Vein", "Dripping Cove", "Port Treasure", "Deepgrave", "Point of No Return",
  "Firsthold", "Scorched Pass", "Valley of Cinders", "Charred Grove", "Whispering Cave",
  "Rotten Grotto", "Temple of Slime", "Razorfire Caverns", "Altar of Fire", "Port Forsaken",
  "Bog of Shadows", "Twisted Eldertree", "Flood Palace", "Pit of Dragons", "Warlock's Tower",
  "Heart of Miasma"
];

/** An integer within limits, or the fallback if the value is not a number. */
export function integerIn(value, min, max, fallback) {
  const n = Number.parseInt(value, 10);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

function capitalInitial(text) {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** The Rank is how many times the elf has gone up: not written, counted. */
export function eloRank(data) {
  return Math.min(ELO_RANK_MAX, Array.isArray(data?.progress) ? data.progress.length : 0);
}

/** The current STATs: those from creation plus Ranks 1-3. */
export function eloStatCurrent(data) {
  const stat = {};
  for (const k of ELO_STAT) stat[k] = Number(data?.stat?.[k]) || 0;
  for (const p of data?.progress ?? []) {
    if (p?.stat && p.stat in stat) stat[p.stat] = Math.min(ELO_CAP, stat[p.stat] + 1);
  }
  return stat;
}

/** The current skills: those from creation plus Ranks 4-10. */
export function eloSkillCurrent(data) {
  const skill = {};
  for (const a of ELO_SKILL) skill[a.key] = Number(data?.skill?.[a.key]) || 0;
  for (const p of data?.progress ?? []) {
    for (const k of p?.skill ?? []) {
      if (k in skill) skill[k] = Math.min(ELO_CAP, skill[k] + 2);
    }
  }
  return skill;
}

/**
 * The title, from Rank 3 on: the STAT raised the most in the first three
 * Ranks. With three different STATs it is Wayfarer. Before Rank 3 there is
 * none.
 */
export function eloTitle(data) {
  const first = (data?.progress ?? []).slice(0, ELO_RANKS_STAT).map(p => p?.stat).filter(Boolean);
  if (first.length < ELO_RANKS_STAT) return null;
  const count = {};
  for (const s of first) count[s] = (count[s] ?? 0) + 1;
  const [stat, times] = Object.entries(count).sort((a, b) => b[1] - a[1])[0];
  return times > 1 ? stat : "even";
}

/** Hit points, Seriously Wounded threshold and Death Save, as in Cyberpunk RED. */
export function eloHp(stat) {
  const max = 10 + 5 * Math.ceil(((Number(stat?.body) || 0) + (Number(stat?.will) || 0)) / 2);
  return { max, serious: Math.ceil(max / 2), death: Number(stat?.body) || 0 };
}

/** What a set of skills costs at creation. Language (Elvish) is free up to 4. */
function eloCostSkill(skill) {
  let points = 0;
  for (const a of ELO_SKILL) {
    const level = Number(skill?.[a.key]) || 0;
    const free = a.language ? ELO_CREATION.language : 0;
    points += Math.max(0, level - free) * (a.x2 ? 2 : 1);
  }
  return points;
}

/**
 * The creation rules, in one place: the form uses them (to enable the
 * button) and so does saving (to refuse). The STATs must **all** be spent;
 * skill points must not exceed 60 — the Expansion Pack 1 Wayfarer leaves
 * two, and the rulebook does not call that a mistake.
 */
export function eloValidCreation({ stat, skill, stone }) {
  const errors = [];
  let pointsStat = 0;
  for (const k of ELO_STAT) {
    const v = Number(stat?.[k]);
    if (!Number.isInteger(v) || v < ELO_CREATION.statMin || v > ELO_CREATION.statMax) errors.push("stat");
    pointsStat += Number.isFinite(v) ? v : 0;
  }
  if (pointsStat !== ELO_CREATION.pointsStat) errors.push("pointsStat");

  for (const a of ELO_SKILL) {
    const v = Number(skill?.[a.key] ?? (a.language ? ELO_CREATION.language : 0));
    const min = a.language ? ELO_CREATION.language : 0;
    if (!Number.isInteger(v) || v < min || v > ELO_CREATION.skillMax) errors.push("skill");
    if (a.magic && v > 0 && !stone) errors.push("magic");
  }
  const pointsSkill = eloCostSkill(skill);
  if (pointsSkill > ELO_CREATION.pointsSkill) errors.push("pointsSkill");

  return { ok: errors.length === 0, errors: [...new Set(errors)], pointsStat, pointsSkill };
}

/** The elf has magic if attuned to a stone, or if they already have the skill. */
export function eloHasMagic(data) {
  return !!data?.magic?.attunement || (Number(data?.skill?.magic) || 0) > 0;
}

/**
 * What can be chosen when going up a Rank. From 4 on Magic goes up only if
 * the elf has it: «a new (x1) skill … that they can raise normally» holds
 * from the moment they attune.
 */
export function eloChoicesRankUp(data) {
  const rank = eloRank(data);
  if (rank >= ELO_RANK_MAX) return null;
  const next = rank + 1;
  if (next <= ELO_RANKS_STAT) {
    const stat = eloStatCurrent(data);
    return { next, type: "stat", stat: ELO_STAT.filter(k => stat[k] + 1 <= ELO_CAP) };
  }
  const skill = eloSkillCurrent(data);
  const magic = eloHasMagic(data);
  const possible = ELO_SKILL.filter(a => (!a.magic || magic) && skill[a.key] + 2 <= ELO_CAP);
  return {
    next, type: "skill",
    double: possible.filter(a => a.x2).map(a => a.key),
    single: possible.filter(a => !a.x2).map(a => a.key)
  };
}

/**
 * Goes up one Rank. Returns the new progress, or `null` if the choice is
 * not allowed: a STAT after Rank 3, a single normal skill, two identical
 * skills, anything that goes above 10.
 */
export function eloRankUp(data, choice) {
  const options = eloChoicesRankUp(data);
  if (!options) return null;
  const progress = Array.isArray(data?.progress) ? data.progress : [];
  if (options.type === "stat") {
    if (!choice?.stat || !options.stat.includes(choice.stat)) return null;
    return [...progress, { rank: options.next, stat: choice.stat }];
  }
  const choices = Array.isArray(choice?.skill) ? choice.skill : [];
  if (choices.length === 1 && options.double.includes(choices[0])) {
    return [...progress, { rank: options.next, skill: [choices[0]] }];
  }
  if (choices.length === 2 && choices[0] !== choices[1]
      && choices.every(k => options.single.includes(k))) {
    return [...progress, { rank: options.next, skill: [choices[0], choices[1]] }];
  }
  return null;
}

/**
 * The Stone's name: the syllables of the three spells in a row, in
 * **reverse** alphabetical order of the English name, with the empowered
 * syllable for the empowered one. The rulebook's example: Zazzolite Aura,
 * Miasma Wave and Dazzling Stars make «Zazzowavifizz».
 */
export function eloNameStone(spells, upgraded = null) {
  const entries = (spells ?? [])
    .map(k => ELO_SPELLS.find(i => i[0] === k))
    .filter(Boolean)
    .sort((a, b) => {
      const x = a[1].toLowerCase();
      const y = b[1].toLowerCase();
      return x < y ? 1 : (x > y ? -1 : 0);
    });
  const name = entries.map(v => (v[0] === upgraded ? v[3] : v[2])).join("");
  return name ? name.charAt(0).toUpperCase() + name.slice(1) : "";
}

/**
 * Rolls spells different from each other and from the excluded ones: coin,
 * then d20, as in the rulebook. `scenario` can be passed in to test it.
 */
export function eloRollSpells(howMany, excluded = [], scenario = Math.random) {
  const forbidden = new Set(excluded);
  const chosen = [];
  for (let rounds = 0; chosen.length < howMany && rounds < 2000; rounds++) {
    const coin = scenario() < 0.5 ? 0 : 20;
    const d20 = Math.min(19, Math.floor(scenario() * 20));
    const key = ELO_SPELLS[coin + d20][0];
    if (forbidden.has(key)) continue;
    forbidden.add(key);
    chosen.push(key);
  }
  return chosen;
}

/**
 * Evolving the stone: you keep one, the other two are rerolled and can be
 * neither the kept one nor the ones that were there. The empowerment stays
 * only if the empowered spell stays.
 */
export function eloEvolve(attunement, keep, scenario = Math.random) {
  const current = attunement?.spells ?? [];
  if (!current.includes(keep)) return null;
  const added = eloRollSpells(ELO_SPELLS_KNOWN - 1, current, scenario);
  return {
    spells: [keep, ...added],
    upgraded: attunement.upgraded === keep ? keep : null
  };
}

/**
 * The account as it stands on the sheet. The one from the made-up version
 * (`stirpe`, `classe`, `attr`) is not converted: there is no honest way to
 * derive nine STATs from six attributes that never existed. It returns
 * `old`, with the name and the guild to restart from creation.
 */
export function statusElflines(actor) {
  const data = actor?.getFlag?.(MODULE, "elflines");
  if (!data?.name) return null;
  if (data.version !== 2) {
    return { old: true, name: String(data.name), elfline: String(data.elfline ?? data.guild ?? "") };
  }
  const backpack = {};
  for (const entry of ELO_ARMORY) backpack[entry.key] = integerIn(data.backpack?.[entry.key], 0, 99999, 0);
  const magic = data.magic ?? {};
  const attunement = Array.isArray(magic.attunement?.spells)
    ? {
      spells: magic.attunement.spells.filter(k => ELO_SPELLS.some(i => i[0] === k)),
      upgraded: magic.attunement.upgraded ?? null
    }
    : null;
  return {
    version: 2,
    name: String(data.name),
    elfline: String(data.elfline ?? ""),
    aims: ELO_TITLES[data.aims] ? data.aims : "",
    field: ELO_PLACES.includes(data.field) ? data.field : ELO_PLACES[0],
    stat: Object.fromEntries(ELO_STAT.map(k => [k, integerIn(data.stat?.[k], 0, ELO_CAP, ELO_CREATION.statMin)])),
    skill: Object.fromEntries(ELO_SKILL.map(a => [a.key, integerIn(data.skill?.[a.key], 0, ELO_CAP, 0)])),
    progress: (Array.isArray(data.progress) ? data.progress : []).slice(0, ELO_RANK_MAX),
    gold: integerIn(data.gold, 0, 999999999, 0),
    hp: data.hp === null || data.hp === undefined ? null : integerIn(data.hp, 0, 999, 0),
    sickness: !!data.sickness,
    backpack,
    subscription: data.subscription !== false,
    magic: {
      stones: integerIn(magic.stones, 0, 9999, 0),
      attunement,
      corrupted: !!magic.corrupted,
      breach: Number.isFinite(Number(magic.breach)) ? Number(magic.breach) : null
    }
  };
}

/**
 * The ELO subscription: 20 eb a month per character, but **included in
 * every lifestyle from Generic Prepak up** (ELO p. 5). The lifestyle here
 * is the House food, and the threshold is not a written key: it is the cost
 * of Generic Prepak. So a GM's homebrew food counts for what it costs, not
 * for what it is called.
 */
export function eloSubscriptionIncluded(actor) {
  const table = foods();
  const threshold = table.generic?.cost ?? FOOD.generic.cost;
  const food = statusHousing(actor).food;
  return (table[food]?.cost ?? 0) >= threshold;
}
