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
  if (!m) throw new Error(`verifica-elflines: ${name}() non c'e' piu' nel modulo`);
  const end = source.indexOf("\n}\n", m.index);
  if (end < 0) throw new Error(`verifica-elflines: ${name}() non si chiude`);
  return source.slice(m.index, end + 3);
}

/** A constant, even over several lines: it ends at the first `;` at end of line. */
function constant(name) {
  const m = new RegExp(`^const ${name} = `, "m").exec(source);
  if (!m) throw new Error(`verifica-elflines: la costante ${name} non c'e' piu'`);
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
  console.error(`FALLITO  ${name}`);
}

/* --- the tables ------------------------------------------------------- */

test("nove STAT, niente FORTUNA", E.ELO_STAT.length === 9 && !E.ELO_STAT.includes("luck"));
test("ventidue abilita' del manuale piu' la Magia", E.ELO_SKILL.length === 23);
test("quaranta incantesimi", E.ELO_SPELLS.length === 40);
test("le chiavi degli incantesimi non si ripetono",
  new Set(E.ELO_SPELLS.map(i => i[0])).size === 40);
test("le abilita' x2 sono Arco, Evasione, Medicina e Mischia",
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
  test(`${name}: la creazione del manuale passa`, outcome.ok);
  test(`${name}: 50 punti STAT`, outcome.pointsStat === 50);
  test(`${name}: 60 punti abilita'`, outcome.pointsSkill === 60);
}

/* Hit points: 10 + 5 per half of BODY+WILL, rounded up. */
const hp = s => E.eloHp(s);
test("Sage: 40 PF, ferito a 20, TS 5", hp(SAGE.stat).max === 40 && hp(SAGE.stat).serious === 20 && hp(SAGE.stat).death === 5);
test("Warmheart: 30 PF, ferito a 15", hp(WARMHEART.stat).max === 30 && hp(WARMHEART.stat).serious === 15);
test("Wildblood: 50 PF, TS 8", hp(WILDBLOOD).max === 50 && hp(WILDBLOOD).death === 8);
test("CORPO+VOLONTA' dispari arrotonda in su (5+4 -> 35, ferito 18)",
  hp({ body: 5, will: 4 }).max === 35 && hp({ body: 5, will: 4 }).serious === 18);

/* --- creation: what is refused ---------------------------------------- */

const base = { int: 6, ref: 6, dex: 6, tech: 6, cool: 6, will: 5, move: 5, body: 5, emp: 5 };
test("tutte a 6 e 5 fanno 50", E.eloValidCreation({ stat: base, skill: {} }).ok);
test("49 punti STAT non bastano",
  E.eloValidCreation({ stat: { ...base, emp: 4 }, skill: {} }).errors.includes("pointsStat"));
test("una STAT a 9 e' troppo",
  E.eloValidCreation({ stat: { ...base, int: 9, emp: 2 }, skill: {} }).errors.includes("stat"));
test("una STAT a 2 e' troppo poco",
  E.eloValidCreation({ stat: { ...base, int: 2, ref: 10 }, skill: {} }).errors.includes("stat"));
test("l'Elfico a 4 non costa niente", E.eloCostSkill({ elvish: 4 }) === 0);
test("l'Elfico a 6 costa due punti", E.eloCostSkill({ elvish: 6 }) === 2);
test("l'Elfico sotto 4 non si puo'",
  E.eloValidCreation({ stat: base, skill: { elvish: 2 } }).errors.includes("skill"));
test("un'abilita' x2 costa doppio", E.eloCostSkill({ bow: 6 }) === 12);
test("un'abilita' a 7 alla creazione no",
  E.eloValidCreation({ stat: base, skill: { perception: 7 } }).errors.includes("skill"));
test("61 punti abilita' sono troppi",
  E.eloValidCreation({ stat: base, skill: { ...SAGE.skill, tracking: 1 } }).errors.includes("pointsSkill"));
test("meno di 60 punti va bene (il Wayfarer ne lascia due)",
  E.eloValidCreation({ stat: base, skill: { perception: 6 } }).ok);
test("la Magia senza pietra no",
  E.eloValidCreation({ stat: base, skill: { magic: 2 } }).errors.includes("magic"));
test("la Magia con la pietra si'",
  E.eloValidCreation({ stat: base, skill: { magic: 2 }, stone: true }).ok);

/* --- going up a Rank --------------------------------------------------- */

let elf = { stat: SAGE.stat, skill: SAGE.skill, progress: [] };
let choices = E.eloChoicesRankUp(elf);
test("dal Rango 0 si sale con una STAT", choices.type === "stat" && choices.next === 1);
test("un'abilita' ai Ranghi 1-3 si rifiuta", E.eloRankUp(elf, { skill: ["perception", "tracking"] }) === null);
elf = { ...elf, progress: E.eloRankUp(elf, { stat: "int" }) };
test("la STAT sale di uno", E.eloStatCurrent(elf).int === 9 && E.eloRank(elf) === 1);
test("prima del Rango 3 non c'e' titolo", E.eloTitle(elf) === null);
elf = { ...elf, progress: E.eloRankUp(elf, { stat: "int" }) };
elf = { ...elf, progress: E.eloRankUp(elf, { stat: "dex" }) };
test("INT due volte e DES una: Sage", E.ELO_TITLES[E.eloTitle(elf)] === "Sage");
test("INT arriva a 10 e non oltre", E.eloStatCurrent(elf).int === 10);

choices = E.eloChoicesRankUp(elf);
test("dal Rango 4 si sale con le abilita'", choices.type === "skill" && choices.next === 4);
test("una STAT dopo il Rango 3 si rifiuta", E.eloRankUp(elf, { stat: "body" }) === null);
test("un'abilita' normale da sola no", E.eloRankUp(elf, { skill: ["perception"] }) === null);
test("la stessa abilita' due volte no", E.eloRankUp(elf, { skill: ["tracking", "tracking"] }) === null);
test("due abilita' x2 insieme no", E.eloRankUp(elf, { skill: ["bow", "melee"] }) === null);
test("la Magia senza sintonia non si offre", !choices.single.includes("magic"));
const withDouble = E.eloRankUp(elf, { skill: ["bow"] });
test("una x2 da sola si'", withDouble && E.eloSkillCurrent({ ...elf, progress: withDouble }).bow === 2);
const withTwo = E.eloRankUp(elf, { skill: ["tracking", "perception"] });
const after = E.eloSkillCurrent({ ...elf, progress: withTwo });
test("due normali, +2 ciascuna", after.tracking === 2 && after.perception === 8);

/* Perception starts at 6: 8 at Rank 4, 10 at 5, and at 6 it is no longer offered. */
elf = { ...elf, progress: withTwo };
elf = { ...elf, progress: E.eloRankUp(elf, { skill: ["perception", "tracking"] }) };
test("Percezione arriva a 10", E.eloSkillCurrent(elf).perception === 10);
test("un'abilita' a 10 non si offre piu'", !E.eloChoicesRankUp(elf).single.includes("perception"));
test("oltre 10 si rifiuta", E.eloRankUp(elf, { skill: ["perception", "tracking"] }) === null);
while (E.eloRank(elf) < 10) {
  elf = { ...elf, progress: E.eloRankUp(elf, { skill: ["evasion"] }) ?? E.eloRankUp(elf, { skill: ["bow"] }) };
}
test("si arriva al Rango 10", E.eloRank(elf) === 10);
test("dal Rango 10 non si sale", E.eloChoicesRankUp(elf) === null && E.eloRankUp(elf, { skill: ["bow"] }) === null);

/* The title: three different STATs make a Wayfarer, the same one three times does not. */
const title = (...stat) => E.ELO_TITLES[E.eloTitle({ progress: stat.map(s => ({ stat: s })) })];
test("tre STAT diverse: Wayfarer", title("int", "ref", "dex") === "Wayfarer");
test("CORPO tre volte: Barkshield", title("body", "body", "body") === "Barkshield");
test("EMP due volte e MOV una: Druid", title("move", "emp", "emp") === "Druid");

test("con la sintonia la Magia si offre",
  E.eloChoicesRankUp({ stat: base, progress: [{ stat: "int" }, { stat: "int" }, { stat: "ref" }],
                      magic: { attunement: { spells: [] } } }).single.includes("magic"));

/* --- the Enchanted Stone ---------------------------------------------- */

test("l'esempio del manuale: Zazzowavifizz",
  E.eloNameStone(["dazzlingStars", "miasmaWave", "zazzoliteAura"]) === "Zazzowavifizz");
test("l'ordine in cui si passano non conta",
  E.eloNameStone(["zazzoliteAura", "dazzlingStars", "miasmaWave"]) === "Zazzowavifizz");
test("il potenziato cambia la sua sillaba",
  E.eloNameStone(["dazzlingStars", "miasmaWave", "zazzoliteAura"], "dazzlingStars") === "Zazzowavifizzizzi");

let seed = 7;
const scenario = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
for (let round = 0; round < 200; round++) {
  const three = E.eloRollSpells(3, [], scenario);
  if (three.length !== 3 || new Set(three).size !== 3) { test(`tre incantesimi diversi (giro ${round})`, false); break; }
  const evolved = E.eloEvolve({ spells: three, upgraded: three[1] }, three[0], scenario);
  const added = evolved.spells.slice(1);
  if (evolved.spells[0] !== three[0] || added.length !== 2 || added.some(k => three.includes(k))
      || evolved.upgraded !== null) {
    test(`evolvere tiene il primo e cambia gli altri (giro ${round})`, false);
    break;
  }
}
test("si tirano tre incantesimi diversi", true);
test("evolvere su un incantesimo che non c'e' si rifiuta",
  E.eloEvolve({ spells: ["miasmaWave"] }, "dazzlingStars", scenario) === null);
test("evolvere tenendo il potenziato lo lascia potenziato",
  E.eloEvolve({ spells: ["miasmaWave", "dazzlingStars", "zazzoliteAura"], upgraded: "miasmaWave" },
              "miasmaWave", scenario).upgraded === "miasmaWave");

console.log(`verifica-elflines: ${doneCount - failed}/${doneCount} casi`);
if (failed) process.exit(1);
