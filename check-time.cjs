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
  if (start < 0) throw new Error(`check-time: ${name}() is no longer in the module`);
  const end = source.indexOf("\n}\n", start);
  if (end < 0) throw new Error(`check-time: ${name}() does not close`);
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
    if (!row) throw new Error(`check-time: the constant ${n} is no longer there`);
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
  console.log(`${ok ? "ok  " : "BROKEN"} ${name}${ok ? ""
    : ` — got ${JSON.stringify(had)}, expected ${JSON.stringify(expected)}`}`);
};

/* --- the constants --- */
eq("an hour is 3600", HOUR, 3600);
eq("a day is 86400", DAY, 86400);
eq("a week is seven days", WEEK, 7 * DAY);

/* --- the start date --- */
eq("worldTime 0 is day zero", keyDay(instant(0)), "2045-01-01");
eq("one day later", keyDay(instant(DAY)), "2045-01-02");
eq("31 days later is February", keyDay(instant(31 * DAY)), "2045-02-01");
eq("noon is still the same day", keyDay(instant(12 * HOUR)), "2045-01-01");

/* --- leap years --- */
box.ZERO = "2048-02-28";
eq("2048 has 29 February", keyDay(instant(DAY)), "2048-02-29");
box.ZERO = "2045-02-28";
eq("2045 jumps to the first of March", keyDay(instant(DAY)), "2045-03-01");
box.ZERO = "2045-01-01";

/* --- a badly written start date must not bring anything down --- */
box.ZERO = "non una data";
eq("a malformed date falls back on 2045", keyDay(instant(0)), "2045-01-01");
box.ZERO = "";
eq("an empty one falls back the same", keyDay(instant(0)), "2045-01-01");
box.ZERO = "2045-1-5";
eq("one-digit month and day are fine", keyDay(instant(0)), "2045-01-05");
box.ZERO = "2045-01-01";

/* --- keys there and back --- */
eq("the key goes back", keyDay(fromKeyDay("2045-07-04")), "2045-07-04");
eq("a malformed key gives null", fromKeyDay("quattro luglio"), null);
eq("an empty key gives null", fromKeyDay(""), null);

/* --- game weeks --- */
eq("week 1 on day zero", weekOfGame(0), 1);
eq("week 1 on the sixth day", weekOfGame(6 * DAY), 1);
eq("week 2 on the seventh", weekOfGame(7 * DAY), 2);
eq("week 3 on the fourteenth", weekOfGame(14 * DAY), 3);

/* --- the week of the year: it is the number the user reads --- */
const week = (a, m, g) => weekOfYear(new Date(Date.UTC(a, m - 1, g)));
// 2045 starts on a Sunday: 1 January belongs to week 52
// of 2044, and week 1 of 2045 starts on the 2nd.
eq("1/1/2045 is the last week of 2044", week(2045, 1, 1), 52);
eq("2/1/2045 is week 1", week(2045, 1, 2), 1);
eq("8/1/2045 is week 2", week(2045, 1, 9), 2);
// 2048 starts on a Wednesday: 1 January is already week 1.
eq("1/1/2048 is week 1", week(2048, 1, 1), 1);
// 31 December 2045 is a Sunday: the Thursday of its week is the 28th,
// which is 51 weeks from the year's first Thursday. That makes 52, not 53.
eq("31/12/2045 is week 52", week(2045, 12, 31), 52);
// Long ISO years exist and must come out: there are some between 2040 and
// 2080, and in those 31 December or 28 December falls in week 53.
eq("some years reach 53", (() => {
  let long = 0;
  for (let a = 2040; a <= 2080; a += 1) if (week(a, 12, 28) === 53) long += 1;
  return long > 0;
})(), true);
eq("it always stays between 1 and 53", (() => {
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
eq("the key of a far week is large", keyFar > 5000, true);
eq("but the label stays readable",
   labelWeek(keyFar) >= 1 && labelWeek(keyFar) <= 53, true);

/* --- months crossed: it decides who pays the rent --- */
eq("no month in a day", monthsCrossed(0, DAY), 0);
eq("no month from the 1st to the 31st", monthsCrossed(0, 30 * DAY), 0);
eq("one month from 31/1 to 1/2", monthsCrossed(30 * DAY, 31 * DAY), 1);
eq("three months in one go", monthsCrossed(0, 90 * DAY), 3);
eq("twelve months are a year", monthsCrossed(0, 365 * DAY), 12);
eq("going back gives a negative", monthsCrossed(31 * DAY, 0), -1);

/* --- the month grid --- */
const january = gridMonth(0, instant(0));
eq("January 2045 has 31 days", january.daysInMonth, 31);
eq("the grid is rectangular", january.cells.length % 7, 0);
eq("all the month's days are there", january.cells.filter(c => !c.outside).length, 31);
// 1 January 2045 is a Sunday: with the week starting on Monday
// it must have six blank cells in front.
eq("1/1/2045 is a Sunday", new Date(Date.UTC(2045, 0, 1)).getUTCDay(), 0);
eq("six cells before", january.firstBox, 6);
eq("the first cell is 26 December", january.cells[0].key, "2044-12-26");
eq("the last one closes the row", january.cells[january.cells.length - 1].key, "2045-02-05");
eq("the trailing cells are off", january.cells[january.cells.length - 1].outside, true);

const february = gridMonth(1, instant(0));
eq("February 2045 has 28 days", february.daysInMonth, 28);
eq("February starts on the first", keyDay(february.first), "2045-02-01");
eq("February is rectangular too", february.cells.length % 7, 0);

eq("going back reaches December 2044", keyDay(gridMonth(-1, instant(0)).first), "2044-12-01");
eq("offset -13 is December 2043", keyDay(gridMonth(-13, instant(0)).first), "2043-12-01");
eq("offset 12 is January 2046", keyDay(gridMonth(12, instant(0)).first), "2046-01-01");

box.ZERO = "2048-01-01";
eq("February 2048 has 29 days", gridMonth(1, instant(0)).daysInMonth, 29);
eq("and stays rectangular", gridMonth(1, instant(0)).cells.length % 7, 0);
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
eq("twenty-five months in a row, none malformed", crooked, 0);

/* --- a date set by hand: it is the inverse of `instant()` --- */
eq("day zero is worldTime zero", timeFromDate("2045-01-01"), 0);
eq("one day later", timeFromDate("2045-01-02"), DAY);
eq("with the time", timeFromDate("2045-01-01", "14:30"), 14 * HOUR + 30 * 60);
eq("midnight is zero", timeFromDate("2045-01-01", "00:00"), 0);
eq("without a time it means midnight", timeFromDate("2045-01-02"), timeFromDate("2045-01-02", "00:00"));
// Before zero: a negative number is legitimate, it is a world
// set before the counted start.
eq("before zero gives a negative", timeFromDate("2044-12-31"), -DAY);
// The year you want: 2045 and 2074 are the two real cases.
eq("there and back on 2074",
   keyDay(instant(timeFromDate("2074-11-16", "20:00"))), "2074-11-16");
eq("and the time comes back", instant(timeFromDate("2074-11-16", "20:00")).getUTCHours(), 20);
// Thirty years apart: the number is large but the round trip closes all the same.
eq("thirty years forward and back",
   keyDay(instant(timeFromDate("2075-06-30"))), "2075-06-30");

// Malformed input gives null, not a fallback: a fallback here would mean
// moving the campaign to a year nobody asked for.
eq("malformed date gives null", timeFromDate("il 3 di maggio"), null);
eq("empty date gives null", timeFromDate(""), null);
eq("malformed hour gives null", timeFromDate("2045-01-01", "25:00"), null);
eq("malformed minutes give null", timeFromDate("2045-01-01", "10:99"), null);
eq("a meaningless time falls back on midnight", timeFromDate("2045-01-01", "boh"), 0);

/* --- the jump to next month --- */
eq("from 1/1 to 1/2 is 31 days", secondsToMonthNext(instant(0)), 31 * DAY);
eq("from 31/1 to 1/2 is one day", secondsToMonthNext(instant(30 * DAY)), DAY);
eq("the jump always crosses one month, and one only",
   monthsCrossed(0, secondsToMonthNext(instant(0))), 1);
eq("starting from midday too",
   monthsCrossed(12 * HOUR, 12 * HOUR + secondsToMonthNext(instant(12 * HOUR))), 1);
eq("December moves to the next year",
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
eq("twelve jumps all land on the first", first, 12);
eq("and make twelve whole months", months, 12);
eq("twelve jumps from January 2045 reach January 2046",
   keyDay(instant(t)), "2046-01-01");

/* --- the time you read is the game's --- */
box.ZERO = "2045-01-01";
box.game.time.worldTime = 10 * DAY + 14 * HOUR + 30 * 60;
eq("an entry without world does not know when it happened", moment({ when: 123 }), null);
eq("world 0 is a real moment, not an empty one", moment({ world: 0 }), Date.UTC(2045, 0, 1));
eq("game time, not the monitor's", timeOf(moment({ world: 10 * DAY + 14 * HOUR + 30 * 60 })), "14:30");
eq("today is midnight of 11 January 2045", todayGame(), Date.UTC(2045, 0, 11));
eq("an entry from today shows the time", labelWhen({ when: 1, world: 10 * DAY + 9 * HOUR }), "09:00");
eq("an entry from yesterday shows the date", labelWhen({ when: 1, world: 9 * DAY + 9 * HOUR }), "10/01");
eq("an old entry without world shows a dash", labelWhen({ when: 1 }), "—");
eq("and an empty one stays empty", labelWhen(null), "");
eq("the day does not slide with the monitor's time zone", dayOf(Date.UTC(2045, 0, 1, 23, 30)), "01/01");
box.game.time.worldTime = 0;

/* --- a time jump: how many months it crosses, and what it costs -------- */

/*
 * `timeAdvanced()` runs in the `updateWorldTime` hook and debits one month
 * per first of the month crossed. It is where a wrong count empties
 * wallets: a manual date change, a jump backwards or a second GM must cost
 * nothing, and one jump never costs more than a year.
 */
function asyncPiece(name) {
  const start = source.search(new RegExp(`^async function ${name}\\(`, "m"));
  if (start < 0) throw new Error(`check-time: ${name}() is no longer in the module`);
  return source.slice(start, source.indexOf("\n}\n", start) + 3);
}
function constantRow(name) {
  const row = new RegExp(`^const ${name} = .*;$`, "m").exec(source);
  if (!row) throw new Error(`check-time: the constant ${name} is no longer there`);
  return row[0];
}

async function jump({ from, by, options = {}, postman = true, monthsAuto = true, players = ["Alba", "Bruno"] }) {
  const collected = [];
  const notices = [];
  const world = {
    console,
    game: {
      time: { worldTime: from + by },
      i18n: { lang: "it", localize: (k) => k, format: (k) => k },
      settings: {
        get: (_form, key) => (key === "dateZero" ? "2045-01-01" : key === "monthsAuto" ? monthsAuto : undefined)
      }
    },
    ui: { notifications: { info: () => {} } },
    amThePostman: () => postman,
    collectMonth: async () => { collected.push(true); return {}; },
    markNotice: async (actor, notice) => { notices.push([actor, notice.genre]); },
    listPlayers: () => players,
    formatDate: () => "date"
  };
  vm.createContext(world);
  const run = vm.runInContext(`
    const MODULE = "cprx-agent";
    ${constants}
    ${["JUMP_MANUAL", "MONTHS_MAX_IN_A_HIT"].map(constantRow).join("\n")}
    ${["dateZero", "instant", "weekOfGame", "weekOfYear", "monthsCrossed"].map(extract).join("\n")}
    ${asyncPiece("timeAdvanced")}
    ({ timeAdvanced, JUMP_MANUAL });
  `, world);
  const opts = options === "manual" ? { [run.JUMP_MANUAL]: true } : options;
  await run.timeAdvanced(from + by, by, opts);
  return { months: collected.length, notices };
}

(async () => {
  const JAN31 = 30 * DAY;

  let r = await jump({ from: 0, by: DAY });
  eq("a day in January costs nothing", r.months, 0);

  r = await jump({ from: JAN31, by: DAY });
  eq("31 January to 1 February: one month", r.months, 1);
  eq("every player gets the month notice", r.notices, [["Alba", "month"], ["Bruno", "month"]]);

  r = await jump({ from: 0, by: 90 * DAY });
  eq("a quarter in one go: three months", r.months, 3);

  r = await jump({ from: 0, by: 3 * 365 * DAY });
  eq("three years in one go cost one year at most", r.months, 12);

  r = await jump({ from: 334 * DAY, by: 31 * DAY });
  eq("1 December to 1 January crosses the year: one month", r.months, 1);

  r = await jump({ from: 0, by: 90 * DAY, options: "manual" });
  eq("setting the date by hand costs nothing", [r.months, r.notices.length], [0, 0]);

  r = await jump({ from: 90 * DAY, by: -60 * DAY });
  eq("winding the clock back costs nothing", [r.months, r.notices.length], [0, 0]);

  r = await jump({ from: 0, by: 90 * DAY, postman: false });
  eq("a GM who is not the postman debits nothing", [r.months, r.notices.length], [0, 0]);

  r = await jump({ from: 0, by: 90 * DAY, monthsAuto: false });
  eq("with automatic months off nothing is debited", r.months, 0);
  eq("and the players get the week notice instead", r.notices.map(n => n[1]), ["week", "week"]);

  r = await jump({ from: 0, by: HOUR });
  eq("an hour gives no notice at all", r.notices.length, 0);

  console.log(failed === 0 ? "\nall good" : `\n${failed} broken`);
  process.exit(failed === 0 ? 0 : 1);
})();
