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
  if (!m) throw new Error(`verifica-roach: ${name}() non c'e' piu' nel modulo`);
  const row = source.slice(m.index, source.indexOf("\n", m.index));
  if (row.trimEnd().endsWith("}")) return row + "\n";
  const end = source.indexOf("\n}\n", m.index);
  if (end < 0) throw new Error(`verifica-roach: ${name}() non si chiude`);
  return source.slice(m.index, end + 3);
}

function constant(name) {
  const m = new RegExp(`^const ${name} = `, "m").exec(source);
  if (!m) throw new Error(`verifica-roach: la costante ${name} non c'e' piu'`);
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
  throw new Error(`verifica-roach: la costante ${name} non si chiude`);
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
  console.error(`FALLITO  ${name}${detail ? ` — ${detail}` : ""}`);
}

/* --- the same race everywhere ------------------------------------------ */

const a = R.trackRoach("seed-one");
R.TRACKS_ROACH.clear();
const b = R.trackRoach("seed-one");
test("stesso seme, stessa corsa (ricalcolata da capo)",
  JSON.stringify(a) === JSON.stringify(b));
test("semi diversi, corse diverse",
  JSON.stringify(R.trackRoach("seed-two").incoming) !== JSON.stringify(a.incoming));

test("sei in pista", a.scarafaggi.length === R.ROACH_IN_TRACK);
test("nessuno scarafaggio due volte",
  new Set(a.scarafaggi.map(s => s.name)).size === a.scarafaggi.length);

/* --- la gara ------------------------------------------------------------ */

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
  if (allOpening.some(n => n < R.ROACH_NETWORK_MIN)) test(`round-${i}: almeno quattro su ognuno gia' all'apertura`, false);
  if (toAway.some((n, k) => n < allOpening[k] || n > R.ROACH_NETWORK_MAX)) test(`round-${i}: la rete sale e resta nel tetto`, false);
  totalsToAway.add(toAway.reduce((x, y) => x + y, 0));
  winners.set(p.scarafaggi[p.arrivals[0]].name, (winners.get(p.scarafaggi[p.arrivals[0]].name) ?? 0) + 1);

  if (p.steps >= R.ROACH_STEPS_MAX) test(`round-${i}: la gara finisce prima del tetto`, false);
  if (p.arrivals.length !== R.ROACH_IN_TRACK || new Set(p.arrivals).size !== R.ROACH_IN_TRACK) {
    test(`round-${i}: ordine d'arrivo completo`, false);
  }
  const last = p.frames[p.steps];
  if (!last.every(x => x >= R.ROACH_FINISH)) test(`round-${i}: all'ultimo passo sono tutti arrivati`, false);
  for (let k = 1; k < p.arrivals.length; k++) {
    if (p.incoming[p.arrivals[k]] < p.incoming[p.arrivals[k - 1]]) test(`round-${i}: ordine coerente coi tempi`, false);
  }
  if (p.bot.some(x => x.roach < 0 || x.roach >= p.scarafaggi.length)) test(`round-${i}: la rete punta in pista`, false);
}

// A race must last long enough to watch and not so long it bores.
const secondsMax = max * R.ROACH_STEP / 1000;
const secondsMin = min * R.ROACH_STEP / 1000;
test("la gara piu' lunga sta sotto il minuto", secondsMax < 60, `${secondsMax}s`);
test("la gara piu' corta dura almeno dieci secondi", secondsMin >= 10, `${secondsMin}s`);
test("il totale al via cambia da una corsa all'altra", totalsToAway.size >= 20, `${totalsToAway.size} totali diversi`);

/* --- the network betting during the wait -------------------------------- */

const waiting = { created: 0, start: 60000, seed: "seed-one" };
const meta = R.countBetsRoach(waiting, [], 30000);
const fine0 = R.countBetsRoach(waiting, [], 60000);
const after = R.countBetsRoach(waiting, [], 999999);
test("la rete cresce durante l'attesa",
  meta.reduce((x, y) => x + y, 0) <= fine0.reduce((x, y) => x + y, 0));
test("dopo il via la rete non cresce piu'", JSON.stringify(after) === JSON.stringify(fine0));
const withMe = R.countBetsRoach(waiting, [{ actorId: "A", roach: 2, when: 1 }], 60000);
test("un giocatore si somma alla rete", withMe[2] === fine0[2] + 1);
test("vincono scarafaggi diversi", winners.size >= 8, `${winners.size} nomi`);

/* --- le fasi e le posizioni --------------------------------------------- */

const race = { id: "c1", seed: "seed-one", created: 1000, start: 61000, bets: [] };
const end = R.endRaceRoach(race);
test("prima del via: attesa", R.phaseRaceRoach(race, 60999) === "waiting");
test("al via: gara", R.phaseRaceRoach(race, 61000) === "race");
test("all'arrivo: finita", R.phaseRaceRoach(race, end) === "finished");
test("fine = partenza + passi", end === 61000 + a.steps * R.ROACH_STEP);

test("al via sono tutti al palo", R.positionsRoach(race, 61000).every(x => x === 0));
test("prima del via restano al palo", R.positionsRoach(race, 30000).every(x => x === 0));
test("all'arrivo sono tutti al traguardo", R.positionsRoach(race, end).every(x => x >= R.ROACH_FINISH));
const half = R.positionsRoach(race, 61000 + R.ROACH_STEP * 2.5);
const due = a.frames[2];
const three = a.frames[3];
test("fra due passi si interpola",
  half.every((x, k) => Math.abs(x - (due[k] + three[k]) / 2) < 1e-9));

/* --- le puntate ------------------------------------------------------------ */

const bets = R.betsRoach(race, [
  { actorId: "A", roach: 1, when: 2000 },
  { actorId: "A", roach: 3, when: 50000 },           // ha cambiato idea
  { actorId: "B", roach: 2, when: 61000 + 2999 },    // at the edge of the tolerance
  { actorId: "C", roach: 0, when: 61000 + 3000 },    // troppo tardi
  { roach: 4, when: 3000 }                             // no actor: thrown away
]);
test("una puntata per attore", bets.length === 2, JSON.stringify(bets));
test("vale l'ultima scelta", bets.find(p => p.actorId === "A")?.roach === 3);
test("tolleranza sugli orologi", bets.some(p => p.actorId === "B"));
test("dopo il via non conta", !bets.some(p => p.actorId === "C"));

/* --- which race is shown ---------------------------------------------------- */

const old = { id: "v", seed: "seed-two", created: 0, start: 100 };
const fresh = { id: "n", seed: "seed-three", created: 500, start: 60500 };
const duplicate = { id: "d", seed: "seed-four", created: 700, start: 60700 };
const time = 30000;
test("la prima aperta vince sulle doppie",
  R.raceRoachActive([duplicate, fresh, old], 30000)?.id === "n");
test("l'ultima finita", R.lastRaceRoach([duplicate, fresh, old], 30000)?.id === "v");
test("nessuna corsa: niente da mostrare", R.raceRoachActive([], time) === null);

if (failed) {
  console.error(`\n${failed} su ${doneCount} falliti`);
  process.exit(1);
}
console.log(`verifica-roach: tutto a posto (${doneCount})`);
