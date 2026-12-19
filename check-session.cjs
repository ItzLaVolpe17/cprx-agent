/**
 * Tests the session summary outside Foundry: that it cuts at the start
 * time, that a call counts once even if it is a chain in the thread, that
 * money and REP are read from the snapshot.
 *
 * Like the other checks it **copies nothing**: `summarySession()` is
 * extracted from the module (`check-source.cjs`) and that is run.
 *
 *     node check-session.cjs
 */

const vm = require("vm");

const source = require("./check-source.cjs");

function extract(name) {
  const m = new RegExp(`^(async )?function ${name}\\(`, "m").exec(source);
  if (!m) throw new Error(`check-session: ${name}() is no longer in the module`);
  const end = source.indexOf("\n}\n", m.index);
  if (end < 0) throw new Error(`check-session: ${name}() does not close`);
  return source.slice(m.index, end + 3);
}

function constant(name) {
  const m = new RegExp(`^const ${name} = [^;]+;`, "m").exec(source);
  if (!m) throw new Error(`check-session: the constant ${name} is no longer there`);
  return m[0];
}

const context = {};
vm.runInNewContext(
  [constant("TYPE"), extract("summarySession")].join("\n")
    + "\nthis.export = { summarySession };",
  context);
const { summarySession } = context.export;

let failed = 0;
let doneCount = 0;
function test(name, condition) {
  doneCount += 1;
  if (condition) return;
  failed += 1;
  console.error(`FAILED  ${name}`);
}

const START = 1_000_000;
const me = "a1";

const bank = [
  { id: "b0", when: START - 10, amount: 5000, reason: "Ieri" },
  { id: "b1", when: START + 10, amount: 600, reason: "Paga" },
  { id: "b2", when: START + 20, amount: -200, reason: "Medkit" },
  { id: "b3", when: START + 30, amount: 0, reason: "Niente" },
  { id: "b4", amount: 999, reason: "Senza ora" }
];

const thread = [
  { idEntry: "v0", type: "sms", fromActor: me, when: START - 5 },
  { idEntry: "v1", type: "sms", fromActor: me, when: START + 1 },
  { idEntry: "v1", type: "sms", fromActor: me, when: START + 1 },
  { idEntry: "v2", type: "sms", fromActor: "a2", when: START + 2 },
  { idEntry: "v3", type: "email", fromActor: "a2", when: START + 3 },
  { idEntry: "c1", type: "call", idCall: "k1", fromActor: me, when: START + 4 },
  { idEntry: "c2", type: "call", idCall: "k1", fromActor: "a2", when: START + 5, outcome: "answer" },
  { idEntry: "c3", type: "call", idCall: "k1", fromActor: me, when: START + 9, outcome: "closed" },
  { idEntry: "c4", type: "call", idCall: "k2", fromActor: "a2", when: START + 50 },
  { idEntry: "s1", type: "challenge", fromActor: "a2", when: START + 60 }
];

const r = summarySession({
  id: me, bank, thread,
  eddies: { start: 1000, time: 1400 }, rep: { start: 3, time: 4 }
}, START);

test("movements before the start stay out", !r.movements.some(m => m.reason === "Ieri"));
test("those without a time too", !r.movements.some(m => m.reason === "Senza ora"));
test("a zero movement does not count", r.movements.length === 2);
test("income and outgoings", r.income === 600 && r.outgoing === 200);
test("in time order", r.movements[0].reason === "Paga");
test("messages split by direction", r.sms.sent === 1 && r.sms.received === 1);
test("the same entry passed twice counts once", r.sms.sent === 1);
test("mail apart", r.mail.received === 1 && r.mail.sent === 0);
test("a call is one, not its chain", r.calls === 2);
test("a challenge is not correspondence to count", r.sms.received + r.mail.received === 2);
test("money and REP from the snapshot", r.deltaEddies === 400 && r.deltaRep === 1);
test("was active", r.enabled === true);

const still = summarySession({ id: me, bank, thread, eddies: { start: 10, time: 10 } }, START + 1000);
test("after the last entry nothing is left",
  still.movements.length === 0 && still.calls === 0 && still.sms.sent === 0);
test("still money is not activity", still.deltaEddies === 0 && still.enabled === false);
test("without a snapshot REP is unknown", still.deltaRep === null);

const fresh = summarySession({
  id: "a9", eddies: { start: undefined, time: 500 }, rep: { start: null, time: 2 }
}, START);
test("whoever joined the table after the start has no invented differences",
  fresh.deltaEddies === null && fresh.deltaRep === null && fresh.enabled === false);
test("and missing ledgers break nothing", fresh.movements.length === 0 && fresh.calls === 0);

/*
 * `sessionAutomatic()` runs in every client's `ready` hook, before the held
 * mail is delivered: if it throws, the rest of the hook never runs. Its
 * default argument once shadowed the `now()` it called, and threw at every
 * start-up.
 */
async function automatic({ gm, postman, session, clock }) {
  const opened = [];
  const box = {
    game: { user: { isGM: gm } },
    amThePostman: () => postman,
    sessionCurrent: () => session,
    newSession: async () => { opened.push(true); },
    now: () => clock
  };
  vm.runInNewContext(
    [constant("SESSION_EXPIRES"), extract("sessionAutomatic")].join("\n")
      + "\nthis.run = sessionAutomatic;",
    box);
  let error = null;
  try { await box.run(); } catch (e) { error = e; }
  return { error, opened: opened.length };
}

(async () => {
  const HOUR = 60 * 60 * 1000;
  const player = await automatic({ gm: false, postman: false, session: null, clock: 50 * HOUR });
  test(`a player's start-up does not throw (${player.error?.message ?? "ok"})`, player.error === null);
  test("a player opens no session", player.opened === 0);

  const old = await automatic({ gm: true, postman: true, session: { start: 0 }, clock: 50 * HOUR });
  test(`the postman's start-up does not throw (${old.error?.message ?? "ok"})`, old.error === null);
  test("an old session is replaced", old.opened === 1);

  const recent = await automatic({ gm: true, postman: true, session: { start: 49 * HOUR }, clock: 50 * HOUR });
  test("the same evening's session stays", recent.error === null && recent.opened === 0);

  const none = await automatic({ gm: true, postman: true, session: null, clock: 50 * HOUR });
  test("without a session one is opened", none.error === null && none.opened === 1);

  console.log(failed
    ? `check-session: ${failed} of ${doneCount} failed`
    : `check-session: all good (${doneCount})`);
  process.exit(failed ? 1 : 0);
})();
