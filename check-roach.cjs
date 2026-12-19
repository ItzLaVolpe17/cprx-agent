/**
 * Tests the Roach Race outside Foundry: that the same seed gives the same
 * race on every client, that the race ends, that the bots change in
 * number, that late bets do not count.
 *
 * Like the other checks it **copies nothing**: the functions are extracted
 * from the module (`check-source.cjs`) and those are run.
 *
 *     node check-roach.cjs
 */

const vm = require("vm");

const source = require("./check-source.cjs");

function extract(name) {
  const m = new RegExp(`^(async )?function ${name}\\(`, "m").exec(source);
  if (!m) throw new Error(`check-roach: ${name}() is no longer in the module`);
  const row = source.slice(m.index, source.indexOf("\n", m.index));
  if (row.trimEnd().endsWith("}")) return row + "\n";
  const end = source.indexOf("\n}\n", m.index);
  if (end < 0) throw new Error(`check-roach: ${name}() does not close`);
  return source.slice(m.index, end + 3);
}

function constant(name) {
  const m = new RegExp(`^const ${name} = `, "m").exec(source);
  if (!m) throw new Error(`check-roach: the constant ${name} is no longer there`);
  let depth = 0;
  let string = null;
  for (let i = m.index; i < source.length; i += 1) {
    const c = source[i];
    if (string) {
      if (c === "\\") i += 1;
      else if (c === string) string = null;
      continue;
    }
    if (c === '"' || c === "'" || c === "`") string = c;
    else if ("([{".includes(c)) depth += 1;
    else if (")]}".includes(c)) depth -= 1;
    else if (c === "/" && source[i + 1] === "/") i = source.indexOf("\n", i);
    else if (c === "/" && source[i + 1] === "*") i = source.indexOf("*/", i) + 1;
    else if (c === ";" && depth === 0) return source.slice(m.index, i + 1);
  }
  throw new Error(`check-roach: the constant ${name} does not close`);
}

const CONSTANTS = [
  "ROACH_STABLE", "ROACH_IN_TRACK", "ROACH_WAITING", "ROACH_STEP",
  "ROACH_FINISH", "ROACH_STEPS_MAX", "ROACH_NETWORK_MIN", "ROACH_NETWORK_MAX",
  "ROACH_TOLERANCE", "TRACKS_ROACH"
];
const FUNCTIONS = [
  "seedRoach", "randomRoach", "trackRoach", "endRaceRoach", "phaseRaceRoach",
  "positionsRoach", "betsRoach", "countBetsRoach", "raceRoachActive", "lastRaceRoach"
];

const code = [...CONSTANTS.map(constant), ...FUNCTIONS.map(extract)].join("\n")
  + `\nthis.export = { ${[...CONSTANTS, ...FUNCTIONS].join(", ")} };`;
const context = {};
vm.runInNewContext(code, context);
const R = context.export;

let failed = 0;
let doneCount = 0;
function test(name, condition, detail = "") {
  doneCount += 1;
  if (condition) return;
  failed += 1;
  console.error(`FAILED  ${name}${detail ? ` — ${detail}` : ""}`);
}

/* --- the same race everywhere ------------------------------------------ */

const a = R.trackRoach("seed-one");
R.TRACKS_ROACH.clear();
const b = R.trackRoach("seed-one");
test("same seed, same race (recomputed from scratch)",
  JSON.stringify(a) === JSON.stringify(b));
test("different seeds, different races",
  JSON.stringify(R.trackRoach("seed-two").incoming) !== JSON.stringify(a.incoming));

test("six on the track", a.roaches.length === R.ROACH_IN_TRACK);
test("no roach twice",
  new Set(a.roaches.map(s => s.name)).size === a.roaches.length);

/* --- the race ----------------------------------------------------------- */

let max = 0;
let min = Infinity;
const totalsToAway = new Set();
const winners = new Map();
for (let i = 0; i < 400; i++) {
  const p = R.trackRoach(`round-${i}`);
  max = Math.max(max, p.steps);
  min = Math.min(min, p.steps);
  const c = { created: 0, start: 60000, seed: `round-${i}` };
  const allOpening = R.countBetsRoach(c, [], 0);
  const toAway = R.countBetsRoach(c, [], 60000);
  if (allOpening.some(n => n < R.ROACH_NETWORK_MIN)) test(`round-${i}: at least four on each already at opening`, false);
  if (toAway.some((n, k) => n < allOpening[k] || n > R.ROACH_NETWORK_MAX)) test(`round-${i}: the network grows and stays under the cap`, false);
  totalsToAway.add(toAway.reduce((x, y) => x + y, 0));
  winners.set(p.roaches[p.arrivals[0]].name, (winners.get(p.roaches[p.arrivals[0]].name) ?? 0) + 1);

  if (p.steps >= R.ROACH_STEPS_MAX) test(`round-${i}: the race ends before the cap`, false);
  if (p.arrivals.length !== R.ROACH_IN_TRACK || new Set(p.arrivals).size !== R.ROACH_IN_TRACK) {
    test(`round-${i}: arrival order complete`, false);
  }
  const last = p.frames[p.steps];
  if (!last.every(x => x >= R.ROACH_FINISH)) test(`round-${i}: at the last step everyone has arrived`, false);
  for (let k = 1; k < p.arrivals.length; k++) {
    if (p.incoming[p.arrivals[k]] < p.incoming[p.arrivals[k - 1]]) test(`round-${i}: order consistent with the times`, false);
  }
  if (p.bot.some(x => x.roach < 0 || x.roach >= p.roaches.length)) test(`round-${i}: the network bets on the track`, false);
}

// A race must last long enough to watch and not so long it bores.
const secondsMax = max * R.ROACH_STEP / 1000;
const secondsMin = min * R.ROACH_STEP / 1000;
test("the longest race stays under a minute", secondsMax < 60, `${secondsMax}s`);
test("the shortest race lasts at least ten seconds", secondsMin >= 10, `${secondsMin}s`);
test("the total at the start changes from one race to another", totalsToAway.size >= 20, `${totalsToAway.size} totali diversi`);

/* --- the network betting during the wait -------------------------------- */

const waiting = { created: 0, start: 60000, seed: "seed-one" };
const meta = R.countBetsRoach(waiting, [], 30000);
const fine0 = R.countBetsRoach(waiting, [], 60000);
const after = R.countBetsRoach(waiting, [], 999999);
test("the network grows during the wait",
  meta.reduce((x, y) => x + y, 0) <= fine0.reduce((x, y) => x + y, 0));
test("after the start the network stops growing", JSON.stringify(after) === JSON.stringify(fine0));
const withMe = R.countBetsRoach(waiting, [{ actorId: "A", roach: 2, when: 1 }], 60000);
test("a player adds to the network", withMe[2] === fine0[2] + 1);
test("different roaches win", winners.size >= 8, `${winners.size} nomi`);

/* --- phases and positions ----------------------------------------------- */

const race = { id: "c1", seed: "seed-one", created: 1000, start: 61000, bets: [] };
const end = R.endRaceRoach(race);
test("before the start: waiting", R.phaseRaceRoach(race, 60999) === "waiting");
test("at the start: racing", R.phaseRaceRoach(race, 61000) === "race");
test("at the finish: finished", R.phaseRaceRoach(race, end) === "finished");
test("end = start + steps", end === 61000 + a.steps * R.ROACH_STEP);

test("at the start everyone is at the post", R.positionsRoach(race, 61000).every(x => x === 0));
test("before the start they stay at the post", R.positionsRoach(race, 30000).every(x => x === 0));
test("at the finish everyone is at the line", R.positionsRoach(race, end).every(x => x >= R.ROACH_FINISH));
const half = R.positionsRoach(race, 61000 + R.ROACH_STEP * 2.5);
const due = a.frames[2];
const three = a.frames[3];
test("between two steps it interpolates",
  half.every((x, k) => Math.abs(x - (due[k] + three[k]) / 2) < 1e-9));

/* --- the bets -------------------------------------------------------------- */

const bets = R.betsRoach(race, [
  { actorId: "A", roach: 1, when: 2000 },
  { actorId: "A", roach: 3, when: 50000 },           // changed their mind
  { actorId: "B", roach: 2, when: 61000 + 2999 },    // at the edge of the tolerance
  { actorId: "C", roach: 0, when: 61000 + 3000 },    // too late
  { roach: 4, when: 3000 }                             // no actor: thrown away
]);
test("one bet per actor", bets.length === 2, JSON.stringify(bets));
test("the last choice holds", bets.find(p => p.actorId === "A")?.roach === 3);
test("tolerance on the clocks", bets.some(p => p.actorId === "B"));
test("after the start it does not count", !bets.some(p => p.actorId === "C"));

/* --- which race is shown ---------------------------------------------------- */

const old = { id: "v", seed: "seed-two", created: 0, start: 100 };
const fresh = { id: "n", seed: "seed-three", created: 500, start: 60500 };
const duplicate = { id: "d", seed: "seed-four", created: 700, start: 60700 };
const time = 30000;
test("the first opened wins over duplicates",
  R.raceRoachActive([duplicate, fresh, old], 30000)?.id === "n");
test("the last finished", R.lastRaceRoach([duplicate, fresh, old], 30000)?.id === "v");
test("no race: nothing to show", R.raceRoachActive([], time) === null);

if (failed) {
  console.error(`\n${failed} of ${doneCount} failed`);
  process.exit(1);
}
console.log(`check-roach: all good (${doneCount})`);
