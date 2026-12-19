/**
 * Prova la corsa di Roach Race fuori da Foundry: che lo stesso seme dia la
 * stessa corsa su ogni client, che la gara finisca, che i bot cambino di
 * numero, che le puntate tardive non contino.
 *
 * Come le altre verifiche **non ricopia niente**: le funzioni si estraggono
 * dal modulo (`verifica-sorgente.cjs`) e si eseguono quelle.
 *
 *     node verifica-roach.cjs
 */

const vm = require("vm");

const source = require("./verifica-sorgente.cjs");

function estrai(name) {
  const m = new RegExp(`^(async )?function ${name}\\(`, "m").exec(source);
  if (!m) throw new Error(`verifica-roach: ${name}() non c'e' piu' nel modulo`);
  const row = source.slice(m.index, source.indexOf("\n", m.index));
  if (row.trimEnd().endsWith("}")) return row + "\n";
  const end = source.indexOf("\n}\n", m.index);
  if (end < 0) throw new Error(`verifica-roach: ${name}() non si chiude`);
  return source.slice(m.index, end + 3);
}

function costante(name) {
  const m = new RegExp(`^const ${name} = `, "m").exec(source);
  if (!m) throw new Error(`verifica-roach: la costante ${name} non c'e' piu'`);
  let profondita = 0;
  let stringa = null;
  for (let i = m.index; i < source.length; i += 1) {
    const c = source[i];
    if (stringa) {
      if (c === "\\") i += 1;
      else if (c === stringa) stringa = null;
      continue;
    }
    if (c === '"' || c === "'" || c === "`") stringa = c;
    else if ("([{".includes(c)) profondita += 1;
    else if (")]}".includes(c)) profondita -= 1;
    else if (c === "/" && source[i + 1] === "/") i = source.indexOf("\n", i);
    else if (c === ";" && profondita === 0) return source.slice(m.index, i + 1);
  }
  throw new Error(`verifica-roach: la costante ${name} non si chiude`);
}

const COSTANTI = [
  "ROACH_STABLE", "ROACH_IN_TRACK", "ROACH_WAITING", "ROACH_STEP",
  "ROACH_TRAGUARDO", "ROACH_STEPS_MAX", "ROACH_NETWORK_MIN", "ROACH_NETWORK_MAX",
  "ROACH_TOLLERANZA", "PISTE_ROACH"
];
const FUNZIONI = [
  "seedRoach", "casualeRoach", "trackRoach", "endRaceRoach", "phaseRaceRoach",
  "positionsRoach", "betsRoach", "countBetsRoach", "raceRoachActive", "lastRaceRoach"
];

const codice = [...COSTANTI.map(costante), ...FUNZIONI.map(estrai)].join("\n")
  + `\nthis.export = { ${[...COSTANTI, ...FUNZIONI].join(", ")} };`;
const context = {};
vm.runInNewContext(codice, context);
const R = context.export;

let falliti = 0;
let doneCount = 0;
function test(name, condition, dettaglio = "") {
  doneCount += 1;
  if (condition) return;
  falliti += 1;
  console.error(`FALLITO  ${name}${dettaglio ? ` — ${dettaglio}` : ""}`);
}

/* --- la stessa corsa dappertutto --------------------------------------- */

const a = R.trackRoach("seed-one");
R.PISTE_ROACH.clear();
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
let minimo = Infinity;
const totalsToAway = new Set();
const vincitori = new Map();
for (let i = 0; i < 400; i++) {
  const p = R.trackRoach(`round-${i}`);
  max = Math.max(max, p.steps);
  minimo = Math.min(minimo, p.steps);
  const c = { creata: 0, start: 60000, seed: `round-${i}` };
  const allOpening = R.countBetsRoach(c, [], 0);
  const toAway = R.countBetsRoach(c, [], 60000);
  if (allOpening.some(n => n < R.ROACH_NETWORK_MIN)) test(`round-${i}: almeno quattro su ognuno gia' all'apertura`, false);
  if (toAway.some((n, k) => n < allOpening[k] || n > R.ROACH_NETWORK_MAX)) test(`round-${i}: la rete sale e resta nel tetto`, false);
  totalsToAway.add(toAway.reduce((x, y) => x + y, 0));
  vincitori.set(p.scarafaggi[p.arrivals[0]].name, (vincitori.get(p.scarafaggi[p.arrivals[0]].name) ?? 0) + 1);

  if (p.steps >= R.ROACH_STEPS_MAX) test(`round-${i}: la gara finisce prima del tetto`, false);
  if (p.arrivals.length !== R.ROACH_IN_TRACK || new Set(p.arrivals).size !== R.ROACH_IN_TRACK) {
    test(`round-${i}: ordine d'arrivo completo`, false);
  }
  const last = p.quadri[p.steps];
  if (!last.every(x => x >= R.ROACH_TRAGUARDO)) test(`round-${i}: all'ultimo passo sono tutti arrivati`, false);
  for (let k = 1; k < p.arrivals.length; k++) {
    if (p.incoming[p.arrivals[k]] < p.incoming[p.arrivals[k - 1]]) test(`round-${i}: ordine coerente coi tempi`, false);
  }
  if (p.bot.some(x => x.roach < 0 || x.roach >= p.scarafaggi.length)) test(`round-${i}: la rete punta in pista`, false);
}

// Una gara deve durare abbastanza da guardarla e non tanto da annoiare.
const secondsMax = max * R.ROACH_STEP / 1000;
const secondsMin = minimo * R.ROACH_STEP / 1000;
test("la gara piu' lunga sta sotto il minuto", secondsMax < 60, `${secondsMax}s`);
test("la gara piu' corta dura almeno dieci secondi", secondsMin >= 10, `${secondsMin}s`);
test("il totale al via cambia da una corsa all'altra", totalsToAway.size >= 20, `${totalsToAway.size} totali diversi`);

/* --- la rete che punta durante l'attesa --------------------------------- */

const waiting = { creata: 0, start: 60000, seed: "seed-one" };
const meta = R.countBetsRoach(waiting, [], 30000);
const fine0 = R.countBetsRoach(waiting, [], 60000);
const after = R.countBetsRoach(waiting, [], 999999);
test("la rete cresce durante l'attesa",
  meta.reduce((x, y) => x + y, 0) <= fine0.reduce((x, y) => x + y, 0));
test("dopo il via la rete non cresce piu'", JSON.stringify(after) === JSON.stringify(fine0));
const withMe = R.countBetsRoach(waiting, [{ actorId: "A", roach: 2, when: 1 }], 60000);
test("un giocatore si somma alla rete", withMe[2] === fine0[2] + 1);
test("vincono scarafaggi diversi", vincitori.size >= 8, `${vincitori.size} nomi`);

/* --- le fasi e le posizioni --------------------------------------------- */

const race = { id: "c1", seed: "seed-one", creata: 1000, start: 61000, bets: [] };
const end = R.endRaceRoach(race);
test("prima del via: attesa", R.phaseRaceRoach(race, 60999) === "waiting");
test("al via: gara", R.phaseRaceRoach(race, 61000) === "race");
test("all'arrivo: finita", R.phaseRaceRoach(race, end) === "finished");
test("fine = partenza + passi", end === 61000 + a.steps * R.ROACH_STEP);

test("al via sono tutti al palo", R.positionsRoach(race, 61000).every(x => x === 0));
test("prima del via restano al palo", R.positionsRoach(race, 30000).every(x => x === 0));
test("all'arrivo sono tutti al traguardo", R.positionsRoach(race, end).every(x => x >= R.ROACH_TRAGUARDO));
const mezzo = R.positionsRoach(race, 61000 + R.ROACH_STEP * 2.5);
const due = a.quadri[2];
const tre = a.quadri[3];
test("fra due passi si interpola",
  mezzo.every((x, k) => Math.abs(x - (due[k] + tre[k]) / 2) < 1e-9));

/* --- le puntate ------------------------------------------------------------ */

const bets = R.betsRoach(race, [
  { actorId: "A", roach: 1, when: 2000 },
  { actorId: "A", roach: 3, when: 50000 },           // ha cambiato idea
  { actorId: "B", roach: 2, when: 61000 + 2999 },    // al limite della tolleranza
  { actorId: "C", roach: 0, when: 61000 + 3000 },    // troppo tardi
  { roach: 4, when: 3000 }                             // senza attore: scartata
]);
test("una puntata per attore", bets.length === 2, JSON.stringify(bets));
test("vale l'ultima scelta", bets.find(p => p.actorId === "A")?.roach === 3);
test("tolleranza sugli orologi", bets.some(p => p.actorId === "B"));
test("dopo il via non conta", !bets.some(p => p.actorId === "C"));

/* --- quale corsa si mostra -------------------------------------------------- */

const old = { id: "v", seed: "seed-two", creata: 0, start: 100 };
const fresh = { id: "n", seed: "seed-three", creata: 500, start: 60500 };
const doppione = { id: "d", seed: "seed-four", creata: 700, start: 60700 };
const ora = 30000;
test("la prima aperta vince sulle doppie",
  R.raceRoachActive([doppione, fresh, old], 30000)?.id === "n");
test("l'ultima finita", R.lastRaceRoach([doppione, fresh, old], 30000)?.id === "v");
test("nessuna corsa: niente da mostrare", R.raceRoachActive([], ora) === null);

if (falliti) {
  console.error(`\n${falliti} su ${doneCount} falliti`);
  process.exit(1);
}
console.log(`verifica-roach: tutto a posto (${doneCount})`);
