/**
 * Tests the Headquarters outside Foundry, against the rules of the DLC
 * "No Place Like Home": the team's HQ points, the twelve upgrades at 40
 * with one boost (the Rent Reduction per bed, Morale Support up to ten),
 * points that do not come back, the Workstation, rent one category lower
 * and the Morale Support levels that replace each other.
 *
 * Like the other checks it **copies nothing**: the functions are extracted
 * from the module (`check-source.cjs`) and those are run.
 *
 *     node check-hq.cjs
 */

const vm = require("vm");

const source = require("./check-source.cjs");

function extract(name) {
  const m = new RegExp(`^(async )?function ${name}\\(`, "m").exec(source);
  if (!m) throw new Error(`verifica-qg: ${name}() non c'e' piu' nel modulo`);
  const end = source.indexOf("\n}\n", m.index);
  if (end < 0) throw new Error(`verifica-qg: ${name}() non si chiude`);
  return source.slice(m.index, end + 3);
}

function constant(name) {
  const m = new RegExp(`^const ${name} = [^;]+;`, "m").exec(source);
  if (!m) throw new Error(`verifica-qg: la costante ${name} non c'e' piu'`);
  return m[0];
}

const CONSTANTS = ["HQ_COST", "HQ_UPGRADES", "HQ_MORALE_REPLACES", "HQ_CAPSULE",
  "HQ_LOG_MAX"];
const FUNCTIONS = ["cleanHq", "boostsMax", "bonusMorale", "feeReduced", "opHq"];

const context = {};
vm.runInNewContext(
  [...CONSTANTS.map(constant), ...FUNCTIONS.map(extract)].join("\n")
    + `\nthis.export = { ${[...CONSTANTS, ...FUNCTIONS].join(", ")} };`,
  context);
const { HQ_COST, HQ_UPGRADES, cleanHq, bonusMorale, feeReduced, opHq } = context.export;

let failed = 0;
let doneCount = 0;
function test(name, condition) {
  doneCount += 1;
  if (condition) return;
  failed += 1;
  console.error(`FALLITO  ${name}`);
}
const time = { when: 1, world: 1 };

/* --- the catalog ------------------------------------------------------- */

test("dodici migliorie", Object.keys(HQ_UPGRADES).length === 12);
test("costano 40", HQ_COST === 40);
test("l'orto della prima versione non c'e' piu'", !HQ_UPGRADES.orto);

/* --- the points -------------------------------------------------------- */

let hq = cleanHq({});
test("un QG nuovo parte acceso, con accesso, senza punti",
  hq.enabled && hq.access && hq.hqPoints === 0 && Object.keys(hq.upgrades).length === 0);
hq = opHq(hq, { action: "points", delta: 40, reason: "prima missione", time }).hq;
test("il master da' 40 PMQG", hq.hqPoints === 40 && hq.log.at(-1).delta === 40);
test("i punti non scendono sotto zero",
  opHq(hq, { action: "points", delta: -100, time }).hq.hqPoints === 0);
test("zero punti non e' un ordine", opHq(hq, { action: "points", delta: 0 }).error === "nothing");

/* --- buying and boosting ----------------------------------------------- */

let r = opHq(hq, { action: "buy", key: "garage", time });
test("si compra una miglioria", !r.error && "garage" in r.hq.upgrades && r.hq.hqPoints === 0);
hq = r.hq;
test("senza punti non si compra", opHq(hq, { action: "buy", key: "studio" }).error === "points");
hq = opHq(hq, { action: "points", delta: 200, time }).hq;
test("una miglioria si compra una volta sola",
  opHq(hq, { action: "buy", key: "garage" }).error === "already");
test("non si potenzia quello che non c'e'",
  opHq(hq, { action: "upgrade", key: "studio" }).error === "notBuilt");
hq = opHq(hq, { action: "upgrade", key: "garage", time }).hq;
test("un potenziamento costa 40", hq.hqPoints === 160 && hq.upgrades.garage === 1);
test("di solito un potenziamento solo",
  opHq(hq, { action: "upgrade", key: "garage" }).error === "max");
test("una chiave inventata non passa", opHq(hq, { action: "buy", key: "orto" }).error === "key");

/* --- Morale Support and Rent Reduction --------------------------------- */

let rich = cleanHq({ hqPoints: 2000, beds: 2 });
rich = opHq(rich, { action: "buy", key: "morale", time }).hq;
for (let i = 0; i < 10; i++) rich = opHq(rich, { action: "upgrade", key: "morale", time }).hq;
test("il Sostegno Morale arriva a dieci", rich.upgrades.morale === 10);
test("e non oltre", opHq(rich, { action: "upgrade", key: "morale" }).error === "max");
rich = opHq(rich, { action: "buy", key: "reduction", time }).hq;
rich = opHq(rich, { action: "upgrade", key: "reduction", time }).hq;
rich = opHq(rich, { action: "upgrade", key: "reduction", time }).hq;
test("la Riduzione prende un letto per potenziamento fino al doppio dei letti",
  rich.upgrades.reduction === 2
  && opHq(rich, { action: "upgrade", key: "reduction" }).error === "max");
test("meno letti tagliano i potenziamenti della Riduzione",
  opHq(rich, { action: "data", beds: 1 }).hq.upgrades.reduction === 1);

test("Sostegno a 5: il 4 rimpiazza l'1",
  JSON.stringify(bonusMorale(5)) === JSON.stringify([2, 3, 4, 5]));
test("Sostegno a 9: restano 2 3 5 7 8 9",
  JSON.stringify(bonusMorale(9)) === JSON.stringify([2, 3, 5, 7, 8, 9]));
test("Sostegno a 0: niente", bonusMorale(0).length === 0);

/* --- removing: the points do not come back ----------------------------- */

r = opHq(hq, { action: "remove", key: "garage", time });
test("togliere una miglioria non rimborsa", !("garage" in r.hq.upgrades) && r.hq.hqPoints === hq.hqPoints);
test("si toglie solo quello che c'e'", opHq(r.hq, { action: "remove", key: "garage" }).error === "notBuilt");
test("togliere un potenziamento non rimborsa",
  opHq(hq, { action: "downgrade", key: "garage", time }).hq.hqPoints === hq.hqPoints);

/* --- the Workstation --------------------------------------------------- */

let corp = cleanHq({ hqPoints: 200 });
corp = opHq(corp, { action: "buy", key: "workstation", time }).hq;
corp = opHq(corp, { action: "remove", key: "workstation", time }).hq;
test("persa la Postazione, il QG lo sa", corp.workstationMissed);
r = opHq(corp, { action: "buy", key: "studio", time });
test("spendere in altro si puo', ma il membro se ne va",
  !r.error && r.notice === "workstation" && !r.hq.workstationMissed
  && r.hq.log.some(x => x.type === "workstationLeft"));
r = opHq(corp, { action: "buy", key: "workstation", time });
test("ricostruirla chiude la questione senza avviso", !r.error && !r.notice && !r.hq.workstationMissed);

/* --- rent one category lower --------------------------------------------- */

const table = {
  cubicle: { fee: 200 }, conapt: { fee: 1000 },
  conaptCorp: { fee: 2000, corporate: true }, villa: { fee: 5000, corporate: true },
  street: { fee: 0 }, loft: { fee: 3000, homebrew: true }
};
test("il conapt scende al cubicolo", feeReduced(1000, table) === 200);
test("il piu' economico scende a 100", feeReduced(200, table) === 100);
test("sotto 100 resta com'e'", feeReduced(80, table) === 80);
test("chi non paga non scende", feeReduced(0, table) === 0);
test("gli alloggi della Corp si saltano", feeReduced(3000, table) === 1000);

/* --- ripulire ---------------------------------------------------------- */

const dirty = cleanHq({ hqPoints: "12.7", upgrades: { orto: 0, studio: 9, morale: -3 }, beds: 0 });
test("pulisciQg toglie l'orto, taglia i potenziamenti, tiene almeno un letto",
  dirty.hqPoints === 12 && !("orto" in dirty.upgrades) && dirty.upgrades.studio === 1
  && dirty.upgrades.morale === 0 && dirty.beds === 1);
test("senza accesso il QG lo ricorda",
  opHq(hq, { action: "access", value: false, time }).hq.access === false);

if (failed) {
  console.error(`verifica-qg: ${failed} su ${doneCount} falliti`);
  process.exit(1);
}
console.log(`verifica-qg: tutto a posto (${doneCount})`);
