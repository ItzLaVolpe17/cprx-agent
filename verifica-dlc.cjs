/**
 * Prova le App del DLC riempite nella 0.19.0 fuori da Foundry: le offerte
 * di HusTool, la CitiNet di Alex, le ricerche recenti, il registro di Big
 * IAAA, le coperture di 4Tify e la scala dei VD.
 *
 * Come le altre verifiche **non ricopia niente**: le funzioni si estraggono
 * dal modulo (`verifica-sorgente.cjs`) e si eseguono quelle.
 *
 *     node verifica-dlc.cjs
 */

const fs = require("fs");
const path = require("path");
const vm = require("vm");

const source = require("./verifica-sorgente.cjs");

function extract(name) {
  const m = new RegExp(`^(async )?function ${name}\\(`, "m").exec(source);
  if (!m) throw new Error(`verifica-dlc: ${name}() non c'e' piu' nel modulo`);
  const end = source.indexOf("\n}\n", m.index);
  if (end < 0) throw new Error(`verifica-dlc: ${name}() non si chiude`);
  return source.slice(m.index, end + 3);
}

function constant(name) {
  const m = new RegExp(`^const ${name} = [^;]+;`, "m").exec(source);
  if (!m) throw new Error(`verifica-dlc: la costante ${name} non c'e' piu'`);
  return m[0];
}

const NAMES = ["offersHustool", "roundHustool", "addHustool", "searchCitinet", "addRecent", "telemetryIaaa"];
const CONSTANTS = ["HUSTOOL_JOBS", "HUSTOOL_HISTORY", "HUSTOOL_OFFERS", "COVERS", "ALEX_RECENT", "DV_LEVELS"];

const context = {};
vm.runInNewContext(
  [...CONSTANTS.map(constant), ...NAMES.map(extract)].join("\n")
    + `\nthis.export = { ${[...NAMES, ...CONSTANTS].join(", ")} };`,
  context);
const {
  offersHustool, roundHustool, addHustool, searchCitinet, addRecent, telemetryIaaa,
  HUSTOOL_JOBS, HUSTOOL_HISTORY, HUSTOOL_OFFERS, COVERS, ALEX_RECENT, DV_LEVELS
} = context.export;

let failed = 0;
let doneCount = 0;
function test(name, condition) {
  doneCount += 1;
  if (condition) return;
  failed += 1;
  console.error(`FALLITO  ${name}`);
}

/* --- HusTool: tre offerte, sempre le stesse finche' non ne prendi una ---- */

const firstBatch = offersHustool("actorTo", 0);
test("tre offerte", firstBatch.length === HUSTOOL_OFFERS && HUSTOOL_OFFERS === 3);
test("offerte tutte diverse", new Set(firstBatch).size === firstBatch.length);
test("offerte tutte dall'elenco chiuso", firstBatch.every(k => HUSTOOL_JOBS.includes(k)));
test("stesso seme, stesse offerte",
  JSON.stringify(offersHustool("actorTo", 0)) === JSON.stringify(firstBatch));

// Su cento lavoretti di fila le offerte devono girare: un elenco che non
// cambia mai sarebbe un tasto con tre scritte sopra.
const views = new Set();
let changed = 0;
let first = firstBatch;
for (let n = 1; n <= 100; n++) {
  const ora = offersHustool("actorTo", n);
  if (JSON.stringify(ora) !== JSON.stringify(first)) changed += 1;
  ora.forEach(k => views.add(k));
  test(`offerte valide al lavoretto ${n}`,
    ora.length === 3 && new Set(ora).size === 3 && ora.every(k => HUSTOOL_JOBS.includes(k)));
  first = ora;
}
test("le offerte cambiano prendendone una", changed >= 90);
test("in cento lavoretti esce tutto l'elenco", views.size === HUSTOOL_JOBS.length);
test("due personaggi non hanno le stesse offerte in tutto",
  [0, 1, 2, 3, 4].some(n => JSON.stringify(offersHustool("actorTo", n)) !== JSON.stringify(offersHustool("actorB", n))));

// Lo storico si ferma a HUSTOOL_STORICO: prima le offerte nascevano dalla
// sua lunghezza, e da li' in poi restavano le stesse per sempre.
let history = [];
let roundsStill = 0;
let previous = offersHustool("actorTo", roundHustool(history));
for (let n = 1; n <= HUSTOOL_HISTORY + 40; n++) {
  history = addHustool(history, { id: `l${n}`, outcome: "good" });
  const ora = offersHustool("actorTo", roundHustool(history));
  if (n > HUSTOOL_HISTORY && JSON.stringify(ora) === JSON.stringify(previous)) roundsStill += 1;
  previous = ora;
}
test("lo storico resta a HUSTOOL_STORICO", history.length === HUSTOOL_HISTORY);
test("a storico pieno le offerte girano ancora", roundsStill <= 8);
test("il giro e' lo stesso a ogni ridisegno",
  roundHustool(history) === roundHustool([...history]));

// Un guaio non ancora sistemato dal master non esce dallo storico.
history = addHustool([], { id: "g1", outcome: "trouble" });
history = addHustool(history, { id: "g2", outcome: "trouble", handled: true });
for (let n = 1; n <= HUSTOOL_HISTORY + 5; n++) history = addHustool(history, { id: `b${n}`, outcome: "good" });
test("il guaio aperto resta nello storico", history.some(v => v.id === "g1"));
test("il guaio gia' sistemato cade come gli altri", !history.some(v => v.id === "g2"));
test("il guaio aperto non allunga lo storico di piu' di se stesso", history.length === HUSTOOL_HISTORY + 1);

/* --- Alex: la CitiNet locale --------------------------------------------- */

const db = [
  { name: "Afterlife", text: "Il bar dei solitari", category: "venues", zone: "Watson" },
  { name: "Ospedale", text: "Pronto soccorso", category: "services", zone: "Heywood" },
  { name: "Kabuki", text: "Mercato", category: "zones", zone: "Watson" }
];
const garden = [{ author: "Zero", text: "Stanotte Watson e' blindata", number: "555-0001" }];
const calendar = [{ title: "Concerto a Watson", day: "2045-01-10", text: "" }];

let r = searchCitinet({ text: "watson", db, garden, calendar });
test("Alex cerca nelle tre fonti",
  r.filter(x => x.source === "db").length === 2
  && r.filter(x => x.source === "garden").length === 1
  && r.filter(x => x.source === "calendar").length === 1);
test("Alex non distingue le maiuscole", searchCitinet({ text: "AFTERLIFE", db }).length === 1);
test("senza ricerca e senza categoria non trova niente",
  searchCitinet({ text: "  ", db, garden, calendar }).length === 0);
r = searchCitinet({ category: "venues", db, garden, calendar });
test("la categoria filtra solo il Database Urbano",
  r.length === 1 && r[0].source === "db" && r[0].entry.name === "Afterlife");
test("categoria e testo insieme",
  searchCitinet({ text: "kabuki", category: "venues", db }).length === 0);
test("Alex non cerca nel numero di chi ha scritto su Garden",
  searchCitinet({ text: "555-0001", garden }).length === 0);

/* --- Alex: le ricerche recenti ------------------------------------------- */

let rec = addRecent([], "afterlife", 10);
rec = addRecent(rec, "kabuki", 20);
rec = addRecent(rec, "AFTERLIFE", 30);
test("la ricerca ripetuta torna in cima e non si raddoppia",
  rec.length === 2 && rec[0].text === "AFTERLIFE" && rec[0].world === 30);
test("una ricerca vuota non si segna", addRecent(rec, "   ", 40).length === 2);
for (let n = 0; n < 20; n++) rec = addRecent(rec, `r${n}`, n);
test("le recenti si fermano al tetto", rec.length === ALEX_RECENT && rec[0].text === "r19");
test("un flag rovinato non rompe niente", addRecent("x", "a", 1).length === 1);

/* --- Big IAAA: il registro ----------------------------------------------- */

const rows = telemetryIaaa({ searches: [{ text: "afterlife", world: 5 }], contacts: 4, mail: 2, post: 1, gps: false });
test("una riga per ricerca, poi rubrica, posta, Garden e GPS",
  rows.map(x => x.type).join(",") === "search,contacts,mail,garden,gpsOff");
test("i conti passano come sono",
  rows.find(x => x.type === "contacts").n === 4 && rows.find(x => x.type === "mail").n === 2);
test("GPS acceso", telemetryIaaa({ gps: true }).some(x => x.type === "gps"));

/* --- 4Tify: le coperture del Manuale Base -------------------------------- */

// La tabella degli esempi, coi PF: se qualcuno ritocca un numero, se ne
// accorge qui.
const EXPECTED = {
  tree: "20", counter: "20", engine: "50", container: "25", dataterm: "25",
  couch: "15", carWindow: "15/30", fridge: "25", wardrobe: "5", hydrant: "50",
  boulder: "40", wall: "15", streetlight: "25", hut: "20", vault: "50",
  woodDoor: "5", metalDoor: "20", carDoor: "25", statue: "20", table: "5",
  glassPane: "30", parlor: "15"
};
test("ventidue coperture", COVERS.length === Object.keys(EXPECTED).length);
test("chiavi senza doppioni", new Set(COVERS.map(c => c.key)).size === COVERS.length);
for (const c of COVERS) test(`PF della copertura ${c.key}`, EXPECTED[c.key] === c.hp);
test("nessuna copertura a zero PF", COVERS.every(c => !/^0/.test(c.hp)));

/* --- la scala dei VD ----------------------------------------------------- */

test("i sette VD del manuale",
  DV_LEVELS.map(l => l.dv).join(",") === "9,13,15,17,21,24,29");

/* --- i testi ci sono, in tutte e due le lingue --------------------------- */

for (const file of ["lang/it.json", "lang/en.json"]) {
  const language = JSON.parse(fs.readFileSync(path.join(__dirname, file), "utf8"));
  for (const c of COVERS) test(`${file}: CPRX.Cover_${c.key}`, !!language[`CPRX.Cover_${c.key}`]);
  for (const k of HUSTOOL_JOBS) test(`${file}: CPRX.HusJob_${k}`, !!language[`CPRX.HusJob_${k}`]);
  for (const l of DV_LEVELS) test(`${file}: ${l.key}`, !!language[l.key]);
  for (const e of ["good", "bad", "trouble"]) test(`${file}: CPRX.HusPhrase_${e}`, !!language[`CPRX.HusPhrase_${e}`]);
  for (const t of ["search", "contacts", "mail", "garden", "gps", "gpsOff"]) {
    test(`${file}: CPRX.IaaaTelemetry_${t}`, !!language[`CPRX.IaaaTelemetry_${t}`]);
  }
}

if (failed) {
  console.error(`verifica-dlc: ${failed} su ${doneCount} prove fallite`);
  process.exit(1);
}
console.log(`verifica-dlc: ${doneCount} prove passate`);
