/**
 * Tests the calendar arithmetic outside Foundry.
 *
 * The functions **are not copied here**: they are extracted from the module
 * (`check-source.cjs`) and those are run. A copy would have come apart from
 * the real code at the first touch, and a test that passes while the module
 * is broken is worse than no test.
 *
 * Only the block of pure functions is extracted — those that touch only
 * `Date` and one setting. The rest of the module is not loaded: there is no
 * Foundry here, and none is needed.
 *
 *     node check-time.cjs
 */

// The game calendar is UTC whatever the player's clock says: a format that
// forgets `timeZone: "UTC"` shows game times shifted by the player's offset.
// The machines that run these tests are usually on UTC, where the mistake
// cannot be seen, so the tests run in a zone fourteen hours away.
process.env.TZ = "Pacific/Kiritimati";

const vm = require("vm");

const source = require("./check-source.cjs");

/**
 * The functions to test, taken by name from the source. The cut runs from
 * the declaration line to the brace in column zero that closes it: in the
 * file top-level functions are always indented this way.
 */
function extract(name) {
  const start = source.indexOf(`function ${name}(`);
  if (start < 0) throw new Error(`verifica-tempo: ${name}() non c'e' piu' nel modulo`);
  const end = source.indexOf("\n}\n", start);
  if (end < 0) throw new Error(`verifica-tempo: ${name}() non si chiude`);
  return source.slice(start, end + 3);
}

const NAMES = [
  "dateZero", "instant", "keyDay", "fromKeyDay",
  "weekOfGame", "weekOfYear", "labelWeek",
  "gridMonth", "secondsToMonthNext", "monthsCrossed", "timeFromDate",
  "moment", "timeOf", "dayOf", "todayGame", "labelWhen"
];

/* The time constants, also from the source: if someone changes WEEK the
   test must change with it, not stay behind. */
const constants = ["HOUR", "DAY", "WEEK"]
  .map(n => {
    const row = new RegExp(`^const ${n} = .*;$`, "m").exec(source);
    if (!row) throw new Error(`verifica-tempo: la costante ${n} non c'e' piu'`);
    return row[0];
  })
  .join("\n");

/* The fake world: the clock and the only setting these functions read.
   Nothing else of Foundry is needed. */
const box = {
  console,
  game: {
    time: { worldTime: 0 },
    i18n: { lang: "it" },
    settings: { get: (_form, key) => (key === "dateZero" ? box.ZERO : undefined) }
  },
  ZERO: "2045-01-01"
};

vm.createContext(box);

/* `const` inside the sandbox stays lexical and does not become one of its
   properties: to get the functions out the code ends with an object, and
   we take what `runInContext` returns. */
const extracted = vm.runInContext(`
  const MODULE = "cprx-agent";
  ${constants}
  ${NAMES.map(extract).join("\n")}
  ({ ${[...NAMES, "HOUR", "DAY", "WEEK"].join(", ")} });
`, box);

const {
  moment, timeOf, dayOf, todayGame, labelWhen,
  instant, keyDay, fromKeyDay, weekOfGame, weekOfYear,
  labelWeek, gridMonth, secondsToMonthNext, monthsCrossed,
  timeFromDate, HOUR, DAY, WEEK
} = extracted;

/* ---------------------------------------------------------------------- */

let failed = 0;
const eq = (name, had, expected) => {
  const ok = JSON.stringify(had) === JSON.stringify(expected);
  if (!ok) failed += 1;
  console.log(`${ok ? "ok  " : "ROTTO"} ${name}${ok ? ""
    : ` — avuto ${JSON.stringify(had)}, atteso ${JSON.stringify(expected)}`}`);
};

/* --- the constants --- */
eq("un'ora e' 3600", HOUR, 3600);
eq("un giorno e' 86400", DAY, 86400);
eq("una settimana e' sette giorni", WEEK, 7 * DAY);

/* --- the start date --- */
eq("worldTime 0 e' il giorno zero", keyDay(instant(0)), "2045-01-01");
eq("un giorno dopo", keyDay(instant(DAY)), "2045-01-02");
eq("31 giorni dopo e' febbraio", keyDay(instant(31 * DAY)), "2045-02-01");
eq("mezzogiorno e' ancora lo stesso giorno", keyDay(instant(12 * HOUR)), "2045-01-01");

/* --- i bisestili --- */
box.ZERO = "2048-02-28";
eq("2048 ha il 29 febbraio", keyDay(instant(DAY)), "2048-02-29");
box.ZERO = "2045-02-28";
eq("2045 salta al primo marzo", keyDay(instant(DAY)), "2045-03-01");
box.ZERO = "2045-01-01";

/* --- a badly written start date must not bring anything down --- */
box.ZERO = "non una data";
eq("una data storta ripiega sul 2045", keyDay(instant(0)), "2045-01-01");
box.ZERO = "";
eq("vuota ripiega uguale", keyDay(instant(0)), "2045-01-01");
box.ZERO = "2045-1-5";
eq("mese e giorno a una cifra vanno bene", keyDay(instant(0)), "2045-01-05");
box.ZERO = "2045-01-01";

/* --- keys there and back --- */
eq("la chiave torna indietro", keyDay(fromKeyDay("2045-07-04")), "2045-07-04");
eq("una chiave storta da' null", fromKeyDay("quattro luglio"), null);
eq("una chiave vuota da' null", fromKeyDay(""), null);

/* --- game weeks --- */
eq("settimana 1 al giorno zero", weekOfGame(0), 1);
eq("settimana 1 al sesto giorno", weekOfGame(6 * DAY), 1);
eq("settimana 2 al settimo", weekOfGame(7 * DAY), 2);
eq("settimana 3 al quattordicesimo", weekOfGame(14 * DAY), 3);

/* --- the week of the year: it is the number the user reads --- */
const week = (a, m, g) => weekOfYear(new Date(Date.UTC(a, m - 1, g)));
// 2045 starts on a Sunday: 1 January belongs to week 52
// of 2044, and week 1 of 2045 starts on the 2nd.
eq("1/1/2045 e' l'ultima settimana del 2044", week(2045, 1, 1), 52);
eq("2/1/2045 e' la settimana 1", week(2045, 1, 2), 1);
eq("8/1/2045 e' la settimana 2", week(2045, 1, 9), 2);
// 2048 starts on a Wednesday: 1 January is already week 1.
eq("1/1/2048 e' la settimana 1", week(2048, 1, 1), 1);
// 31 December 2045 is a Sunday: the Thursday of its week is the 28th,
// which is 51 weeks from the year's first Thursday. That makes 52, not 53.
eq("31/12/2045 e' la settimana 52", week(2045, 12, 31), 52);
// Long ISO years exist and must come out: there are some between 2040 and
// 2080, and in those 31 December or 28 December falls in week 53.
eq("qualche anno arriva alla 53", (() => {
  let long = 0;
  for (let a = 2040; a <= 2080; a += 1) if (week(a, 12, 28) === 53) long += 1;
  return long > 0;
})(), true);
eq("resta sempre fra 1 e 53", (() => {
  let outside = 0;
  for (let a = 2040; a <= 2080; a += 1) {
    for (let m = 1; m <= 12; m += 1) {
      for (const g of [1, 15, 28]) {
        const n = week(a, m, g);
        if (!(n >= 1 && n <= 53)) outside += 1;
      }
    }
  }
  return outside;
})(), 0);

// The number shown must never be the key: in a world whose clock is
// already ahead the key is in the thousands, the number is not.
const keyFar = weekOfGame(3321216427);
eq("la chiave di una settimana lontana e' grande", keyFar > 5000, true);
eq("ma l'etichetta resta leggibile",
   labelWeek(keyFar) >= 1 && labelWeek(keyFar) <= 53, true);

/* --- months crossed: it decides who pays the rent --- */
eq("nessun mese in un giorno", monthsCrossed(0, DAY), 0);
eq("nessun mese dal 1 al 31", monthsCrossed(0, 30 * DAY), 0);
eq("un mese dal 31/1 al 1/2", monthsCrossed(30 * DAY, 31 * DAY), 1);
eq("tre mesi in un colpo", monthsCrossed(0, 90 * DAY), 3);
eq("dodici mesi sono un anno", monthsCrossed(0, 365 * DAY), 12);
eq("indietro da' negativo", monthsCrossed(31 * DAY, 0), -1);

/* --- the month grid --- */
const january = gridMonth(0, instant(0));
eq("gennaio 2045 ha 31 giorni", january.daysInMonth, 31);
eq("la griglia e' rettangolare", january.cells.length % 7, 0);
eq("i giorni del mese ci sono tutti", january.cells.filter(c => !c.outside).length, 31);
// 1 January 2045 is a Sunday: with the week starting on Monday
// it must have six blank cells in front.
eq("1/1/2045 e' domenica", new Date(Date.UTC(2045, 0, 1)).getUTCDay(), 0);
eq("sei caselle prima", january.firstBox, 6);
eq("la prima casella e' il 26 dicembre", january.cells[0].key, "2044-12-26");
eq("l'ultima chiude la riga", january.cells[january.cells.length - 1].key, "2045-02-05");
eq("le caselle di coda sono spente", january.cells[january.cells.length - 1].outside, true);

const february = gridMonth(1, instant(0));
eq("febbraio 2045 ha 28 giorni", february.daysInMonth, 28);
eq("febbraio comincia il primo", keyDay(february.first), "2045-02-01");
eq("anche febbraio e' rettangolare", february.cells.length % 7, 0);

eq("indietro va a dicembre 2044", keyDay(gridMonth(-1, instant(0)).first), "2044-12-01");
eq("scarto -13 e' dicembre 2043", keyDay(gridMonth(-13, instant(0)).first), "2043-12-01");
eq("scarto 12 e' gennaio 2046", keyDay(gridMonth(12, instant(0)).first), "2046-01-01");

box.ZERO = "2048-01-01";
eq("febbraio 2048 ha 29 giorni", gridMonth(1, instant(0)).daysInMonth, 29);
eq("e resta rettangolare", gridMonth(1, instant(0)).cells.length % 7, 0);
box.ZERO = "2045-01-01";

// Every month of two years: none may lose or invent days.
let crooked = 0;
for (let m = -12; m <= 12; m += 1) {
  const g = gridMonth(m, instant(0));
  const inside = g.cells.filter(c => !c.outside);
  if (g.cells.length % 7 !== 0) crooked += 1;
  if (inside.length !== g.daysInMonth) crooked += 1;
  if (inside[0].number !== 1) crooked += 1;
  if (inside[inside.length - 1].number !== g.daysInMonth) crooked += 1;
}
eq("venticinque mesi di fila, nessuno storto", crooked, 0);

/* --- a date set by hand: it is the inverse of `instant()` --- */
eq("il giorno zero e' worldTime zero", timeFromDate("2045-01-01"), 0);
eq("un giorno dopo", timeFromDate("2045-01-02"), DAY);
eq("con l'ora", timeFromDate("2045-01-01", "14:30"), 14 * HOUR + 30 * 60);
eq("mezzanotte e' zero", timeFromDate("2045-01-01", "00:00"), 0);
eq("senza ora vale mezzanotte", timeFromDate("2045-01-02"), timeFromDate("2045-01-02", "00:00"));
// Before zero: a negative number is legitimate, it is a world
// set before the counted start.
eq("prima dello zero da' negativo", timeFromDate("2044-12-31"), -DAY);
// The year you want: 2045 and 2074 are the two real cases.
eq("andata e ritorno sul 2074",
   keyDay(instant(timeFromDate("2074-11-16", "20:00"))), "2074-11-16");
eq("e l'ora torna", instant(timeFromDate("2074-11-16", "20:00")).getUTCHours(), 20);
// Thirty years apart: the number is large but the round trip closes all the same.
eq("trent'anni avanti e indietro",
   keyDay(instant(timeFromDate("2075-06-30"))), "2075-06-30");

// Malformed input gives null, not a fallback: a fallback here would mean
// moving the campaign to a year nobody asked for.
eq("data storta da' null", timeFromDate("il 3 di maggio"), null);
eq("data vuota da' null", timeFromDate(""), null);
eq("ora storta da' null", timeFromDate("2045-01-01", "25:00"), null);
eq("minuti storti danno null", timeFromDate("2045-01-01", "10:99"), null);
eq("ora senza senso ripiega su mezzanotte", timeFromDate("2045-01-01", "boh"), 0);

/* --- the jump to next month --- */
eq("dal 1/1 al 1/2 sono 31 giorni", secondsToMonthNext(instant(0)), 31 * DAY);
eq("dal 31/1 al 1/2 e' un giorno", secondsToMonthNext(instant(30 * DAY)), DAY);
eq("il salto scavalca sempre un mese, e uno solo",
   monthsCrossed(0, secondsToMonthNext(instant(0))), 1);
eq("anche partendo da meta' giornata",
   monthsCrossed(12 * HOUR, 12 * HOUR + secondsToMonthNext(instant(12 * HOUR))), 1);
eq("dicembre passa all'anno dopo",
   keyDay(instant(334 * DAY + secondsToMonthNext(instant(334 * DAY)))),
   "2046-01-01");

// Twelve jumps in a row must always land on the first, and never skip one.
let t = 0;
let first = 0;
let months = 0;
for (let i = 0; i < 12; i += 1) {
  const step = secondsToMonthNext(instant(t));
  months += monthsCrossed(t, t + step);
  t += step;
  if (instant(t).getUTCDate() === 1) first += 1;
}
eq("dodici salti cadono tutti sul primo", first, 12);
eq("e valgono dodici mesi tondi", months, 12);
eq("dodici salti da gennaio 2045 arrivano a gennaio 2046",
   keyDay(instant(t)), "2046-01-01");

/* --- the time you read is the game's --- */
box.ZERO = "2045-01-01";
box.game.time.worldTime = 10 * DAY + 14 * HOUR + 30 * 60;
eq("una voce senza mondo non sa quando e' successa", moment({ when: 123 }), null);
eq("mondo 0 e' un momento vero, non un vuoto", moment({ world: 0 }), Date.UTC(2045, 0, 1));
eq("l'ora del gioco, non del monitor", timeOf(moment({ world: 10 * DAY + 14 * HOUR + 30 * 60 })), "14:30");
eq("oggi e' mezzanotte dell'11 gennaio 2045", todayGame(), Date.UTC(2045, 0, 11));
eq("una voce di oggi mostra l'ora", labelWhen({ when: 1, world: 10 * DAY + 9 * HOUR }), "09:00");
eq("una voce di ieri mostra la data", labelWhen({ when: 1, world: 9 * DAY + 9 * HOUR }), "10/01");
eq("una voce vecchia senza mondo mostra un trattino", labelWhen({ when: 1 }), "—");
eq("e un vuoto resta vuoto", labelWhen(null), "");
eq("il giorno non scivola col fuso del monitor", dayOf(Date.UTC(2045, 0, 1, 23, 30)), "01/01");
box.game.time.worldTime = 0;

console.log(failed === 0 ? "\ntutto a posto" : `\n${failed} rotti`);
process.exit(failed === 0 ? 0 : 1);
