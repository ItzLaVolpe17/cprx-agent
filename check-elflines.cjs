/**
 * Tests the Elflines Online rules outside Foundry: creation (50 STAT
 * points, 60 skill points, the x2 skills that cost double, Elvish free at 4,
 * Magic only with the stone), hit points, going up a Rank, the title and
 * the name of the Enchanted Stone.
 *
 * The numbers to compare against come from the ready-made characters of
 * Expansion Pack 1: if the module and the manual disagree, the module is
 * wrong.
 *
 * Like the other checks it **copies nothing**: constants and functions are
 * extracted from the module (`check-source.cjs`) and those are run.
 *
 *     node check-elflines.cjs
 */

const vm = require("vm");

const source = require("./check-source.cjs");

function extract(name) {
  const m = new RegExp(`^function ${name}\\(`, "m").exec(source);
  if (!m) throw new Error(`check-elflines: ${name}() is no longer in the module`);
  const end = source.indexOf("\n}\n", m.index);
  if (end < 0) throw new Error(`check-elflines: ${name}() does not close`);
  return source.slice(m.index, end + 3);
}

/** A constant, even over several lines: it ends at the first `;` at end of line. */
function constant(name) {
  const m = new RegExp(`^const ${name} = `, "m").exec(source);
  if (!m) throw new Error(`check-elflines: the constant ${name} is no longer there`);
  const end = source.indexOf(";\n", m.index);
  return source.slice(m.index, end + 2);
}

const CONSTANTS = ["ELO_STAT", "ELO_CREATION", "ELO_RANK_MAX", "ELO_RANKS_STAT", "ELO_CAP",
  "ELO_SKILL", "ELO_TITLES", "ELO_SPELLS_KNOWN", "ELO_SPELLS"];
const FUNCTIONS = ["eloRank", "eloStatCurrent", "eloSkillCurrent", "eloTitle", "eloHp",
  "eloCostSkill", "eloValidCreation", "eloHasMagic", "eloChoicesRankUp", "eloRankUp",
  "eloNameStone", "eloRollSpells", "eloEvolve"];

const context = {};
vm.runInNewContext(
  [...CONSTANTS.map(constant), ...FUNCTIONS.map(extract)].join("\n")
    + `\nthis.export = { ${[...CONSTANTS, ...FUNCTIONS].join(", ")} };`,
  context);
const E = context.export;

let failed = 0;
let doneCount = 0;
function test(name, condition) {
  doneCount += 1;
  if (condition) return;
  failed += 1;
  console.error(`FAILED  ${name}`);
}

/* --- the tables ------------------------------------------------------- */

test("nine STATs, no LUCK", E.ELO_STAT.length === 9 && !E.ELO_STAT.includes("luck"));
test("the book's twenty-two skills plus Magic", E.ELO_SKILL.length === 23);
test("forty spells", E.ELO_SPELLS.length === 40);
test("spell keys do not repeat",
  new Set(E.ELO_SPELLS.map(i => i[0])).size === 40);
test("the x2 skills are Bow, Evasion, Medicine and Melee",
  E.ELO_SKILL.filter(a => a.x2).map(a => a.key).sort().join() === "bow,evasion,medicine,melee");

/* --- the ready-made characters of Expansion Pack 1 -------------------- */

const SAGE = {
  stat: { int: 8, ref: 6, dex: 8, tech: 3, cool: 3, will: 6, move: 6, body: 5, emp: 5 },
  skill: { brawling: 4, dialing: 6, endurance: 6, evasion: 6, elvish: 6, melee: 6,
             perception: 6, persuasion: 6, survival: 6 }
};
const WARMHEART = {
  stat: { int: 7, ref: 3, dex: 8, tech: 6, cool: 8, will: 3, move: 3, body: 4, emp: 8 },
  skill: { technique: 6, dialing: 6, evasion: 6, elvish: 4, melee: 6, perception: 6,
             persuasion: 6, instrument: 6, riding: 6 }
};
const WILDBLOOD = { int: 3, ref: 3, dex: 8, tech: 6, cool: 3, will: 8, move: 8, body: 8, emp: 3 };

for (const [name, pg] of [["Sage", SAGE], ["Warmheart", WARMHEART]]) {
  const outcome = E.eloValidCreation({ ...pg, stone: false });
  test(`${name}: the book's creation passes`, outcome.ok);
  test(`${name}: 50 STAT points`, outcome.pointsStat === 50);
  test(`${name}: 60 skill points`, outcome.pointsSkill === 60);
}

/* Hit points: 10 + 5 per half of BODY+WILL, rounded up. */
const hp = s => E.eloHp(s);
test("Sage: 40 HP, wounded at 20, DS 5", hp(SAGE.stat).max === 40 && hp(SAGE.stat).serious === 20 && hp(SAGE.stat).death === 5);
test("Warmheart: 30 HP, wounded at 15", hp(WARMHEART.stat).max === 30 && hp(WARMHEART.stat).serious === 15);
test("Wildblood: 50 HP, DS 8", hp(WILDBLOOD).max === 50 && hp(WILDBLOOD).death === 8);
test("odd BODY+WILL rounds up (5+4 -> 35, wounded 18)",
  hp({ body: 5, will: 4 }).max === 35 && hp({ body: 5, will: 4 }).serious === 18);

/* --- creation: what is refused ---------------------------------------- */

const base = { int: 6, ref: 6, dex: 6, tech: 6, cool: 6, will: 5, move: 5, body: 5, emp: 5 };
test("all at 6 and 5 make 50", E.eloValidCreation({ stat: base, skill: {} }).ok);
test("49 STAT points are not enough",
  E.eloValidCreation({ stat: { ...base, emp: 4 }, skill: {} }).errors.includes("pointsStat"));
test("a STAT at 9 is too much",
  E.eloValidCreation({ stat: { ...base, int: 9, emp: 2 }, skill: {} }).errors.includes("stat"));
test("a STAT at 2 is too little",
  E.eloValidCreation({ stat: { ...base, int: 2, ref: 10 }, skill: {} }).errors.includes("stat"));
test("Elvish at 4 costs nothing", E.eloCostSkill({ elvish: 4 }) === 0);
test("Elvish at 6 costs two points", E.eloCostSkill({ elvish: 6 }) === 2);
test("Elvish below 4 is not allowed",
  E.eloValidCreation({ stat: base, skill: { elvish: 2 } }).errors.includes("skill"));
test("an x2 skill costs double", E.eloCostSkill({ bow: 6 }) === 12);
test("a skill at 7 at creation is not allowed",
  E.eloValidCreation({ stat: base, skill: { perception: 7 } }).errors.includes("skill"));
test("61 skill points are too many",
  E.eloValidCreation({ stat: base, skill: { ...SAGE.skill, tracking: 1 } }).errors.includes("pointsSkill"));
test("less than 60 points is fine (the Wayfarer leaves two)",
  E.eloValidCreation({ stat: base, skill: { perception: 6 } }).ok);
test("Magic without a stone is not allowed",
  E.eloValidCreation({ stat: base, skill: { magic: 2 } }).errors.includes("magic"));
test("Magic with a stone is",
  E.eloValidCreation({ stat: base, skill: { magic: 2 }, stone: true }).ok);

/* --- going up a Rank --------------------------------------------------- */

let elf = { stat: SAGE.stat, skill: SAGE.skill, progress: [] };
let choices = E.eloChoicesRankUp(elf);
test("from Rank 0 you rise with a STAT", choices.type === "stat" && choices.next === 1);
test("a skill at Ranks 1-3 is refused", E.eloRankUp(elf, { skill: ["perception", "tracking"] }) === null);
elf = { ...elf, progress: E.eloRankUp(elf, { stat: "int" }) };
test("the STAT rises by one", E.eloStatCurrent(elf).int === 9 && E.eloRank(elf) === 1);
test("before Rank 3 there is no title", E.eloTitle(elf) === null);
elf = { ...elf, progress: E.eloRankUp(elf, { stat: "int" }) };
elf = { ...elf, progress: E.eloRankUp(elf, { stat: "dex" }) };
test("INT twice and DEX once: Sage", E.ELO_TITLES[E.eloTitle(elf)] === "Sage");
test("INT reaches 10 and no further", E.eloStatCurrent(elf).int === 10);

choices = E.eloChoicesRankUp(elf);
test("from Rank 4 you rise with skills", choices.type === "skill" && choices.next === 4);
test("a STAT after Rank 3 is refused", E.eloRankUp(elf, { stat: "body" }) === null);
test("a single normal skill is not allowed", E.eloRankUp(elf, { skill: ["perception"] }) === null);
test("the same skill twice is not allowed", E.eloRankUp(elf, { skill: ["tracking", "tracking"] }) === null);
test("two x2 skills together are not allowed", E.eloRankUp(elf, { skill: ["bow", "melee"] }) === null);
test("Magic without attunement is not offered", !choices.single.includes("magic"));
const withDouble = E.eloRankUp(elf, { skill: ["bow"] });
test("a single x2 is allowed", withDouble && E.eloSkillCurrent({ ...elf, progress: withDouble }).bow === 2);
const withTwo = E.eloRankUp(elf, { skill: ["tracking", "perception"] });
const after = E.eloSkillCurrent({ ...elf, progress: withTwo });
test("two normal ones, +2 each", after.tracking === 2 && after.perception === 8);

/* Perception starts at 6: 8 at Rank 4, 10 at 5, and at 6 it is no longer offered. */
elf = { ...elf, progress: withTwo };
elf = { ...elf, progress: E.eloRankUp(elf, { skill: ["perception", "tracking"] }) };
test("Perception reaches 10", E.eloSkillCurrent(elf).perception === 10);
test("a skill at 10 is no longer offered", !E.eloChoicesRankUp(elf).single.includes("perception"));
test("past 10 is refused", E.eloRankUp(elf, { skill: ["perception", "tracking"] }) === null);
while (E.eloRank(elf) < 10) {
  elf = { ...elf, progress: E.eloRankUp(elf, { skill: ["evasion"] }) ?? E.eloRankUp(elf, { skill: ["bow"] }) };
}
test("you reach Rank 10", E.eloRank(elf) === 10);
test("from Rank 10 you do not rise", E.eloChoicesRankUp(elf) === null && E.eloRankUp(elf, { skill: ["bow"] }) === null);

/* The title: three different STATs make a Wayfarer, the same one three times does not. */
const title = (...stat) => E.ELO_TITLES[E.eloTitle({ progress: stat.map(s => ({ stat: s })) })];
test("three different STATs: Wayfarer", title("int", "ref", "dex") === "Wayfarer");
test("BODY three times: Barkshield", title("body", "body", "body") === "Barkshield");
test("EMP twice and MOVE once: Druid", title("move", "emp", "emp") === "Druid");

test("with attunement Magic is offered",
  E.eloChoicesRankUp({ stat: base, progress: [{ stat: "int" }, { stat: "int" }, { stat: "ref" }],
                      magic: { attunement: { spells: [] } } }).single.includes("magic"));

/* --- the Enchanted Stone ---------------------------------------------- */

test("the book's example: Zazzowavifizz",
  E.eloNameStone(["dazzlingStars", "miasmaWave", "zazzoliteAura"]) === "Zazzowavifizz");
test("the order they are passed in does not matter",
  E.eloNameStone(["zazzoliteAura", "dazzlingStars", "miasmaWave"]) === "Zazzowavifizz");
test("the empowered one changes its syllable",
  E.eloNameStone(["dazzlingStars", "miasmaWave", "zazzoliteAura"], "dazzlingStars") === "Zazzowavifizzizzi");

let seed = 7;
const scenario = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
for (let round = 0; round < 200; round++) {
  const three = E.eloRollSpells(3, [], scenario);
  if (three.length !== 3 || new Set(three).size !== 3) { test(`three different spells (round ${round})`, false); break; }
  const evolved = E.eloEvolve({ spells: three, upgraded: three[1] }, three[0], scenario);
  const added = evolved.spells.slice(1);
  if (evolved.spells[0] !== three[0] || added.length !== 2 || added.some(k => three.includes(k))
      || evolved.upgraded !== null) {
    test(`evolving keeps the first and changes the others (round ${round})`, false);
    break;
  }
}
test("three different spells are rolled", true);
test("evolving on a missing spell is refused",
  E.eloEvolve({ spells: ["miasmaWave"] }, "dazzlingStars", scenario) === null);
test("evolving while keeping the empowered one leaves it empowered",
  E.eloEvolve({ spells: ["miasmaWave", "dazzlingStars", "zazzoliteAura"], upgraded: "miasmaWave" },
              "miasmaWave", scenario).upgraded === "miasmaWave");

console.log(`check-elflines: ${doneCount - failed}/${doneCount} cases`);
if (failed) process.exit(1);
