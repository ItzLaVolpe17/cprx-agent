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
  if (!m) throw new Error(`check-hq: ${name}() is no longer in the module`);
  const end = source.indexOf("\n}\n", m.index);
  if (end < 0) throw new Error(`check-hq: ${name}() does not close`);
  return source.slice(m.index, end + 3);
}

function constant(name) {
  const m = new RegExp(`^const ${name} = [^;]+;`, "m").exec(source);
  if (!m) throw new Error(`check-hq: the constant ${name} is no longer there`);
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
  console.error(`FAILED  ${name}`);
}
const time = { when: 1, world: 1 };

/* --- the catalog ------------------------------------------------------- */

test("twelve upgrades", Object.keys(HQ_UPGRADES).length === 12);
test("they cost 40", HQ_COST === 40);
test("the first version's garden is gone", !HQ_UPGRADES.orto);

/* --- the points -------------------------------------------------------- */

let hq = cleanHq({});
test("a new HQ starts on, with access, without points",
  hq.enabled && hq.access && hq.hqPoints === 0 && Object.keys(hq.upgrades).length === 0);
hq = opHq(hq, { action: "points", delta: 40, reason: "prima missione", time }).hq;
test("the master gives 40 HQ points", hq.hqPoints === 40 && hq.log.at(-1).delta === 40);
test("points do not go below zero",
  opHq(hq, { action: "points", delta: -100, time }).hq.hqPoints === 0);
test("zero points is not an order", opHq(hq, { action: "points", delta: 0 }).error === "nothing");

/* --- buying and boosting ----------------------------------------------- */

let r = opHq(hq, { action: "buy", key: "garage", time });
test("an upgrade is bought", !r.error && "garage" in r.hq.upgrades && r.hq.hqPoints === 0);
hq = r.hq;
test("without points nothing is bought", opHq(hq, { action: "buy", key: "studio" }).error === "points");
hq = opHq(hq, { action: "points", delta: 200, time }).hq;
test("an upgrade is bought once only",
  opHq(hq, { action: "buy", key: "garage" }).error === "already");
test("what is not there cannot be enhanced",
  opHq(hq, { action: "upgrade", key: "studio" }).error === "notBuilt");
hq = opHq(hq, { action: "upgrade", key: "garage", time }).hq;
test("an enhancement costs 40", hq.hqPoints === 160 && hq.upgrades.garage === 1);
test("usually one enhancement only",
  opHq(hq, { action: "upgrade", key: "garage" }).error === "max");
test("an invented key does not pass", opHq(hq, { action: "buy", key: "orto" }).error === "key");

/* --- Morale Support and Rent Reduction --------------------------------- */

let rich = cleanHq({ hqPoints: 2000, beds: 2 });
rich = opHq(rich, { action: "buy", key: "morale", time }).hq;
for (let i = 0; i < 10; i++) rich = opHq(rich, { action: "upgrade", key: "morale", time }).hq;
test("Morale Support reaches ten", rich.upgrades.morale === 10);
test("and no further", opHq(rich, { action: "upgrade", key: "morale" }).error === "max");
rich = opHq(rich, { action: "buy", key: "reduction", time }).hq;
rich = opHq(rich, { action: "upgrade", key: "reduction", time }).hq;
rich = opHq(rich, { action: "upgrade", key: "reduction", time }).hq;
test("Reduction takes one bed per enhancement up to double the beds",
  rich.upgrades.reduction === 2
  && opHq(rich, { action: "upgrade", key: "reduction" }).error === "max");
test("fewer beds cut Reduction's enhancements",
  opHq(rich, { action: "data", beds: 1 }).hq.upgrades.reduction === 1);

test("Morale at 5: 4 replaces 1",
  JSON.stringify(bonusMorale(5)) === JSON.stringify([2, 3, 4, 5]));
test("Morale at 9: 2 3 5 7 8 9 remain",
  JSON.stringify(bonusMorale(9)) === JSON.stringify([2, 3, 5, 7, 8, 9]));
test("Morale at 0: nothing", bonusMorale(0).length === 0);

/* --- removing: the points do not come back ----------------------------- */

r = opHq(hq, { action: "remove", key: "garage", time });
test("removing an upgrade does not refund", !("garage" in r.hq.upgrades) && r.hq.hqPoints === hq.hqPoints);
test("only what is there is removed", opHq(r.hq, { action: "remove", key: "garage" }).error === "notBuilt");
test("removing an enhancement does not refund",
  opHq(hq, { action: "downgrade", key: "garage", time }).hq.hqPoints === hq.hqPoints);

/* --- the Workstation --------------------------------------------------- */

let corp = cleanHq({ hqPoints: 200 });
corp = opHq(corp, { action: "buy", key: "workstation", time }).hq;
r = opHq(corp, { action: "remove", key: "workstation", time });
test("a plain Workstation lost asks for nothing", !r.hq.workstationMissed);
r = opHq(r.hq, { action: "buy", key: "studio", time });
test("and spending on something else makes nobody leave",
  !r.error && !r.notice && !r.hq.log.some(x => x.type === "workstationLeft"));
corp = opHq(corp, { action: "upgrade", key: "workstation", time }).hq;
corp = opHq(corp, { action: "remove", key: "workstation", time }).hq;
test("upgraded Workstation lost, the HQ knows", corp.workstationMissed);
r = opHq(corp, { action: "buy", key: "studio", time });
test("spending on something else is allowed, but the member leaves",
  !r.error && r.notice === "workstation" && !r.hq.workstationMissed
  && r.hq.log.some(x => x.type === "workstationLeft"));
r = opHq(corp, { action: "buy", key: "workstation", time });
test("rebuilding it closes the matter without a notice", !r.error && !r.notice && !r.hq.workstationMissed);

/* --- rent one category lower --------------------------------------------- */

const table = {
  cubicle: { fee: 200 }, conapt: { fee: 1000 },
  conaptCorp: { fee: 2000, corporate: true }, villa: { fee: 5000, corporate: true },
  street: { fee: 0 }, loft: { fee: 3000, homebrew: true }
};
test("the conapt drops to the cubicle", feeReduced(1000, table) === 200);
test("the cheapest drops to 100", feeReduced(200, table) === 100);
test("below 100 it stays as it is", feeReduced(80, table) === 80);
test("whoever does not pay does not drop", feeReduced(0, table) === 0);
test("Corp lodgings are skipped", feeReduced(3000, table) === 1000);

/* --- ripulire ---------------------------------------------------------- */

const dirty = cleanHq({ hqPoints: "12.7", upgrades: { orto: 0, studio: 9, morale: -3 }, beds: 0 });
test("cleanHq removes the garden, cuts the enhancements, keeps at least one bed",
  dirty.hqPoints === 12 && !("orto" in dirty.upgrades) && dirty.upgrades.studio === 1
  && dirty.upgrades.morale === 0 && dirty.beds === 1);
test("without access the HQ remembers it",
  opHq(hq, { action: "access", value: false, time }).hq.access === false);

if (failed) {
  console.error(`check-hq: ${failed} of ${doneCount} failed`);
  process.exit(1);
}
console.log(`check-hq: all good (${doneCount})`);
