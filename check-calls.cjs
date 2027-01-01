/**
 * Tests the logic every message and call goes through, outside Foundry:
 * the threads and number hiding, the current call worked out from its
 * chain (ring, answer, the half-hour ceiling), the recents and the missed
 * calls, and group members joining and leaving.
 *
 * Like the other checks it **copies nothing**: the functions are extracted
 * from the module (`check-source.cjs`) and run in a fake world with four
 * actors with a number. Only `thread()` is a stand-in: it hands back the
 * entries the test put on the sheet, so the archive's shape stays
 * `check-queues.cjs`'s business.
 *
 * Trap 15 is why this file exists: a call's folded row carries the last
 * event, often mine, and reading hiding there uncovered the thread.
 *
 *     node check-calls.cjs
 */

const vm = require("vm");

const source = require("./check-source.cjs");

function extract(name) {
  const m = new RegExp(`^(async )?function ${name}\\(`, "m").exec(source);
  if (!m) throw new Error(`check-calls: ${name}() is no longer in the module`);
  const end = source.indexOf("\n}\n", m.index);
  if (end < 0) throw new Error(`check-calls: ${name}() does not close`);
  return source.slice(m.index, end + 3);
}

function constant(name) {
  const m = new RegExp(`^const ${name} = `, "m").exec(source);
  if (!m) throw new Error(`check-calls: the constant ${name} is no longer there`);
  const end = source.indexOf(";\n", m.index);
  return source.slice(m.index, end + 2);
}

const FUNCTIONS = [
  "clockBase", "now", "prefixNumbers", "normalizeNumber", "numberOf", "contactsNumbers",
  "actorForNumber", "nameForNumber", "readEntries",
  "keyGroup", "membersOf", "nameGroupDefault",
  "seeInClear", "entryPresents", "labelHidden", "numbersHidden",
  "pending", "traffic", "conversations", "conversationsSms", "messagesNotRead",
  "callCurrent", "challengeOpen", "statusCall", "callsRecent", "callsMissed", "clockOf", "durationFrom"
];
const CONSTANTS = ["TYPE", "TYPES_TO_ARCHIVE", "PREFIX_GROUP", "DURATION_RING", "DURATION_MAX_CALL", "DURATION_INVITE",
  "CLOCK_TOLERANCE"];

/* --- the fake world ---------------------------------------------------- */

const MODULE = "cprx-agent";
const SECOND = 1000;
const MINUTE = 60 * SECOND;
const T0 = 1_700_000_000_000;

const actor = (id, number, flags = {}) => ({
  id, name: id, entries: [], flags: { [MODULE]: { number, ...flags } },
  getFlag(_m, k) { return this.flags[MODULE][k]; }
});
const ALBA = actor("Alba", "555-0001", { contacts: [{ name: "Bruno R.", number: "5550002" }] });
const BRUNO = actor("Bruno", "555-0002");
const CORA = actor("Cora", "555-0003");
const DARIO = actor("Dario", "555-0004");

const world = { gm: false, gmSeesHidden: false, clock: T0 };
const box = {
  globalThis: null,
  game: {
    get user() { return { isGM: world.gm }; },
    actors: [ALBA, BRUNO, CORA, DARIO],
    messages: [],
    // No anchor (`clockBase`): `now()` reads the computer's clock, which
    // is the test's (`Date` below).
    time: { serverTime: 535012 },
    settings: {
      get: (_m, k) => {
        if (k === "prefixNumbers") return "555";
        if (k === "gmSeesHidden") return world.gmSeesHidden;
        return undefined;
      }
    },
    i18n: {
      localize: (k) => k,
      format: (k, data) => `${k}:${JSON.stringify(data)}`
    }
  },
  // Stand-ins: the archive is the test's list, and no NPC answers.
  thread: (a) => a?.entries ?? [],
  identityForNumber: () => null,
  Date: class extends Date { static now() { return world.clock; } }
};
box.globalThis = box;
vm.createContext(box);

const f = vm.runInContext(`
  const MODULE = "${MODULE}";
  ${CONSTANTS.map(constant).join("\n")}
  ${FUNCTIONS.map(extract).join("\n")}
  ({ ${FUNCTIONS.join(", ")}, DURATION_RING, DURATION_MAX_CALL });
`, box);

/* --- the entries ------------------------------------------------------- */

let serial = 0;
const ofNumber = { "555-0001": ALBA, "555-0002": BRUNO, "555-0003": CORA, "555-0004": DARIO };
function entry(type, from, to, when, extra = {}) {
  return {
    type, idEntry: `e${++serial}`, from, to, when, world: when / 1000,
    fromActor: ofNumber[from]?.id ?? null, toActor: ofNumber[to]?.id ?? null,
    fromName: ofNumber[from]?.name ?? "", toName: ofNumber[to]?.name ?? "",
    ...extra
  };
}
const sms = (from, to, when, extra) => entry("sms", from, to, when, extra);
const call = (idCall, status, from, to, when, extra) => entry("call", from, to, when, { idCall, status, ...extra });

/** Starts each test from an empty world. */
function reset() {
  for (const a of [ALBA, BRUNO, CORA, DARIO]) a.entries = [];
  ALBA.flags[MODULE].readMarks = {};
  ALBA.flags[MODULE].callsSeen = 0;
  box.game.messages = [];
  Object.assign(world, { gm: false, gmSeesHidden: false, clock: T0 });
}

/* --- the tests --------------------------------------------------------- */

let failed = 0;
let doneCount = 0;
function test(name, body) {
  doneCount += 1;
  reset();
  try {
    body();
  } catch (error) {
    failed += 1;
    console.log(`NO   ${name}\n     ${error.message}`);
  }
}
function equal(current, expected, what) {
  if (JSON.stringify(current) !== JSON.stringify(expected)) {
    throw new Error(`${what}: expected ${JSON.stringify(expected)}, found ${JSON.stringify(current)}`);
  }
}
/** The hidden number must not reach anything the user reads. */
function noNumber(thing, number, what) {
  const text = JSON.stringify({ name: thing?.name, labelNumber: thing?.labelNumber,
    participants: (thing?.participants ?? []).map(p => [p.name, p.labelNumber]) });
  if (text.includes(number)) throw new Error(`${what}: the hidden ${number} shows in ${text}`);
}

const thread = (key) => f.conversations(ALBA).find(c => c.key === key);

/* Threads and hiding ---------------------------------------------------- */

test("a message in clear opens a thread named after the contact", () => {
  ALBA.entries = [sms("555-0002", "555-0001", T0)];
  const c = thread("555-0002");
  equal([c.hidden, c.name, c.labelNumber, c.notRead], [false, "Bruno R.", "555-0002", 1], "thread");
});

test("an anonymous message opens a hidden thread", () => {
  ALBA.entries = [sms("555-0003", "555-0001", T0, { anonymous: true })];
  const c = thread("555-0003");
  equal([c.hidden, c.name, c.labelNumber], [true, "CPRX.Unknown", ""], "thread");
  noNumber(c, "555-0003", "thread");
  equal([...f.numbersHidden(ALBA)], ["555-0003"], "numbersHidden");
});

test("trap 15: my answer and hang-up do not uncover an anonymous caller", () => {
  ALBA.entries = [
    call("c1", "ring", "555-0003", "555-0001", T0, { anonymous: true }),
    call("c1", "answer", "555-0001", "555-0003", T0 + 5 * SECOND),
    call("c1", "closed", "555-0001", "555-0003", T0 + MINUTE)
  ];
  const c = thread("555-0003");
  equal(c.entries.length, 1, "the call is one row");
  equal(c.entries[0].status, "closed", "with its latest state");
  equal(c.hidden, true, "and the thread stays hidden");
  noNumber(c, "555-0003", "thread");
});

test("a line in clear from the other end uncovers the thread", () => {
  ALBA.entries = [
    sms("555-0003", "555-0001", T0, { anonymous: true }),
    sms("555-0001", "555-0003", T0 + SECOND),
    sms("555-0003", "555-0001", T0 + 2 * SECOND)
  ];
  const c = thread("555-0003");
  equal([c.hidden, c.labelNumber], [false, "555-0003"], "thread");
});

test("only my own lines in clear keep it hidden", () => {
  ALBA.entries = [
    sms("555-0003", "555-0001", T0, { anonymous: true }),
    sms("555-0001", "555-0003", T0 + SECOND)
  ];
  equal(thread("555-0003").hidden, true, "hidden");
});

test("the GM sees in clear only with the setting on", () => {
  ALBA.entries = [sms("555-0003", "555-0001", T0, { anonymous: true })];
  world.gm = true;
  equal(thread("555-0003").hidden, true, "GM, setting off");
  world.gmSeesHidden = true;
  equal(thread("555-0003").hidden, false, "GM, setting on");
  world.gm = false;
  equal(thread("555-0003").hidden, true, "a player with the setting on");
});

test("read marks count only what came after, and a call counts once", () => {
  ALBA.entries = [
    sms("555-0002", "555-0001", T0),
    sms("555-0002", "555-0001", T0 + 10),
    call("c2", "ring", "555-0002", "555-0001", T0 + 20),
    call("c2", "closed", "555-0002", "555-0001", T0 + 30)
  ];
  ALBA.flags[MODULE].readMarks = { "555-0002": T0 + 5 };
  equal(thread("555-0002").notRead, 2, "one message and one call");
  equal(f.messagesNotRead(ALBA), 1, "Messages counts only the SMS");
});

test("Messages leaves out threads that are only calls", () => {
  ALBA.entries = [
    call("c3", "ring", "555-0004", "555-0001", T0),
    sms("555-0002", "555-0001", T0 + 10)
  ];
  equal(f.conversations(ALBA).map(c => c.key), ["555-0002", "555-0004"], "all threads, newest first");
  equal(f.conversationsSms(ALBA).map(c => c.key), ["555-0002"], "only the SMS ones");
});

test("an envelope still in storage is read once, with the archive", () => {
  const e = sms("555-0002", "555-0001", T0);
  ALBA.entries = [e];
  box.game.messages = [{ timestamp: T0, flags: { [MODULE]: { ...e } } },
    { timestamp: T0 + 1, flags: { [MODULE]: sms("555-0002", "555-0001", T0 + 1) } }];
  equal(f.traffic(ALBA).length, 2, "the archived one once, the pending one added");
});

/* Groups ---------------------------------------------------------------- */

test("a group is one thread, never hidden, named by its members", () => {
  const members = ["555-0001", "555-0002", "5550003"];
  ALBA.entries = [sms("555-0002", "555-0001", T0, { idGroup: "g1", members, anonymous: true })];
  const c = thread("g:g1");
  equal([c.group, c.hidden, c.labelNumber], [true, false, ""], "group");
  equal(c.members, ["555-0001", "555-0002", "555-0003"], "members normalised");
  equal(c.name, 'CPRX.GroupWithoutName:{"howMany":3}', "default name");
});

test("whoever leaves sends a shorter list, and the last list wins", () => {
  ALBA.entries = [
    sms("555-0002", "555-0001", T0, { idGroup: "g2", members: ["555-0001", "555-0002", "555-0003", "555-0004"], nameGroup: "Aldecaldos" }),
    sms("555-0004", "555-0001", T0 + 10, { idGroup: "g2", members: ["555-0001", "555-0002", "555-0003"] })
  ];
  const c = thread("g:g2");
  equal(c.members, ["555-0001", "555-0002", "555-0003"], "Dario left");
  equal(c.name, "Aldecaldos", "the name is kept from the earlier line");
});

test("a member list drops duplicates and empty numbers", () => {
  equal(f.membersOf({ members: ["5550001", "555-0001", "", null, "0002"] }), ["555-0001", "555-0002"], "membersOf");
  equal(f.membersOf({}), [], "no list");
});

/* The current call ----------------------------------------------------- */

test("an incoming ring rings, then expires by itself", () => {
  ALBA.entries = [call("k1", "ring", "555-0002", "555-0001", T0)];
  world.clock = T0 + 10 * SECOND;
  const c = f.callCurrent(ALBA);
  equal([c.inIncoming, c.outgoing, c.connected, c.myStatus, c.name], [true, false, false, "ring", "Bruno R."], "ringing");
  // The receiver's screen schedules its own redraw from this: at zero the
  // ring never goes away.
  equal(c.expiresIn, f.DURATION_RING - 10 * SECOND, "expiresIn");
  // The caller may have closed the browser: nobody sends a message, the
  // ring expires on the receiver's phone too.
  world.clock = T0 + f.DURATION_RING + 1;
  equal(f.callCurrent(ALBA), null, "after the ring time");
});

test("an outgoing ring expires on the caller's phone", () => {
  ALBA.entries = [call("k1b", "ring", "555-0001", "555-0002", T0)];
  world.clock = T0 + f.DURATION_RING - SECOND;
  equal(f.callCurrent(ALBA).expiresIn, SECOND, "expiresIn");
  world.clock = T0 + f.DURATION_RING + 1;
  equal(f.callCurrent(ALBA), null, "after the ring time");
});

test("an outgoing call says calling until someone answers", () => {
  ALBA.entries = [call("k2", "ring", "555-0001", "555-0002", T0)];
  world.clock = T0 + SECOND;
  const c = f.callCurrent(ALBA);
  equal([c.status, c.outgoing, c.myStatus, c.connected], ["ring", true, "answer", false], "calling");
});

test("an answered call is on the line, and the half-hour ceiling closes it", () => {
  const answer = T0 + 5 * SECOND;
  ALBA.entries = [
    call("k3", "ring", "555-0002", "555-0001", T0),
    call("k3", "answer", "555-0001", "555-0002", answer)
  ];
  world.clock = answer + f.DURATION_MAX_CALL - SECOND;
  const c = f.callCurrent(ALBA);
  equal([c.status, c.connected, c.answerWhen, c.expiresIn], ["answer", true, answer, 0], "on the line");
  world.clock = answer + f.DURATION_MAX_CALL + SECOND;
  equal(f.callCurrent(ALBA), null, "past the ceiling, with no closing message");
});

test("the call ends when I hang up, when I decline, when the other hangs up, when it is missed", () => {
  const ring = call("k4", "ring", "555-0002", "555-0001", T0);
  world.clock = T0 + SECOND;
  ALBA.entries = [ring, call("k4", "closed", "555-0001", "555-0002", T0 + 1)];
  equal(f.callCurrent(ALBA), null, "I hung up");
  ALBA.entries = [ring, call("k4", "declined", "555-0001", "555-0002", T0 + 1)];
  equal(f.callCurrent(ALBA), null, "I declined");
  ALBA.entries = [ring, call("k4", "answer", "555-0001", "555-0002", T0 + 1),
    call("k4", "closed", "555-0002", "555-0001", T0 + 2)];
  equal(f.callCurrent(ALBA), null, "the other hung up");
  ALBA.entries = [ring, call("k4", "missed", "555-0002", "555-0001", T0 + 1)];
  equal(f.callCurrent(ALBA), null, "missed");
});

test("only the last call counts", () => {
  world.clock = T0 + 2 * MINUTE;
  ALBA.entries = [
    call("old", "ring", "555-0004", "555-0001", T0),
    call("new", "ring", "555-0002", "555-0001", T0 + 2 * MINUTE - SECOND)
  ];
  equal(f.callCurrent(ALBA).idCall, "new", "idCall");
});

test("an anonymous ring hides the number everywhere on the call screen", () => {
  ALBA.entries = [call("k5", "ring", "555-0003", "555-0001", T0, { anonymous: true })];
  world.clock = T0 + SECOND;
  const c = f.callCurrent(ALBA);
  equal([c.hidden, c.name, c.labelNumber], [true, "CPRX.Unknown", ""], "hidden");
  noNumber(c, "555-0003", "call");
});

test("calling back a hidden thread does not teach me the number", () => {
  ALBA.entries = [
    sms("555-0003", "555-0001", T0, { anonymous: true }),
    call("k6", "ring", "555-0001", "555-0003", T0 + MINUTE)
  ];
  world.clock = T0 + MINUTE + SECOND;
  const c = f.callCurrent(ALBA);
  equal([c.outgoing, c.hidden], [true, true], "hidden on the way out too");
  noNumber(c, "555-0003", "call");
});

test("a group call: who answered, who rings, who left", () => {
  const members = ["555-0001", "555-0002", "555-0003", "555-0004"];
  ALBA.entries = [
    call("k7", "ring", "555-0001", "555-0002", T0, { members, anonymous: true }),
    call("k7", "answer", "555-0002", "555-0001", T0 + SECOND, { members })
  ];
  world.clock = T0 + 2 * SECOND;
  let c = f.callCurrent(ALBA);
  equal([c.group, c.hidden, c.status, c.connected], [true, false, "answer", true], "group on the line");
  equal(c.participants.map(p => [p.number, p.status]),
    [["555-0002", "answer"], ["555-0003", "ring"], ["555-0004", "ring"]], "participants");
  equal(c.name, 'CPRX.GroupWithoutName:{"howMany":4}', "everyone counted");

  ALBA.entries.push(call("k7", "declined", "555-0004", "555-0001", T0 + 3 * SECOND, { members }));
  c = f.callCurrent(ALBA);
  equal(c.participants.map(p => p.number), ["555-0002", "555-0003"], "Dario declined and left the list");
  equal(c.name, 'CPRX.GroupWithoutName:{"howMany":3}', "the name counts who is there now");

  ALBA.entries.push(call("k7", "closed", "555-0002", "555-0001", T0 + 4 * SECOND, { members }));
  world.clock = T0 + f.DURATION_RING + 1;
  equal(f.callCurrent(ALBA), null, "nobody on the line and the ring expired");
});

test("a group ring expires for every callee when nobody answers", () => {
  const members = ["555-0001", "555-0002", "555-0003"];
  ALBA.entries = [call("k8", "ring", "555-0002", "555-0003", T0, { members })];
  world.clock = T0 + 10 * SECOND;
  const c = f.callCurrent(ALBA);
  equal([c.group, c.inIncoming, c.expiresIn], [true, true, f.DURATION_RING - 10 * SECOND], "ringing");
  world.clock = T0 + f.DURATION_RING + 1;
  equal(f.callCurrent(ALBA), null, "after the ring time");
});

test("a group ring keeps ringing while someone else is on the line", () => {
  const members = ["555-0001", "555-0002", "555-0003"];
  ALBA.entries = [
    call("k9", "ring", "555-0002", "555-0003", T0, { members }),
    call("k9", "answer", "555-0003", "555-0002", T0 + SECOND, { members })
  ];
  world.clock = T0 + 5 * MINUTE;
  const c = f.callCurrent(ALBA);
  equal([c.inIncoming, c.expiresIn], [true, 0], "still ringing, no expiry");
});

test("when the only one who answered leaves, the ring is over for everybody", () => {
  const members = ["555-0001", "555-0002", "555-0003"];
  const chain = [
    call("k10", "ring", "555-0002", "555-0003", T0, { members }),
    call("k10", "answer", "555-0003", "555-0002", T0 + 5 * SECOND, { members }),
    call("k10", "closed", "555-0003", "555-0002", T0 + 2 * MINUTE, { members })
  ];
  world.clock = T0 + 2 * MINUTE + SECOND;
  ALBA.entries = chain;
  equal(f.callCurrent(ALBA), null, "the callee still ringing");
  BRUNO.entries = chain;
  equal(f.callCurrent(BRUNO), null, "the caller");
});

test("the stopwatch", () => {
  world.clock = T0 + 83 * SECOND;
  equal(f.durationFrom(T0), "01:23", "mm:ss");
  equal(f.durationFrom(null), "00:00", "no start");
  equal(f.durationFrom(T0 + MINUTE * 10), "00:00", "a start in the future is zero");
  equal([f.clockOf(0), f.clockOf(59), f.clockOf(60), f.clockOf(3599), f.clockOf(-5)],
    ["00:00", "00:59", "01:00", "59:59", "00:00"], "clockOf");
});

/* Recents and missed calls --------------------------------------------- */

test("recents: one row per call, made, received or missed, newest first", () => {
  ALBA.entries = [
    call("r1", "ring", "555-0001", "555-0002", T0),
    call("r1", "closed", "555-0001", "555-0002", T0 + 10),
    call("r2", "ring", "555-0002", "555-0001", T0 + 100),
    call("r2", "answer", "555-0001", "555-0002", T0 + 110),
    call("r2", "closed", "555-0002", "555-0001", T0 + 120),
    call("r3", "ring", "555-0004", "555-0001", T0 + 200),
    call("r3", "missed", "555-0004", "555-0001", T0 + 245),
    sms("555-0002", "555-0001", T0 + 300)
  ];
  const rows = f.callsRecent(ALBA);
  equal(rows.map(r => [r.idCall, r.outcome, r.number]),
    [["r3", "missed", "555-0004"], ["r2", "received", "555-0002"], ["r1", "done", "555-0002"]], "rows");
  equal(rows[0].when, T0 + 245, "the row takes the time of its latest event");
  equal(f.callsRecent(ALBA, 2).length, 2, "howMany");
});

test("an anonymous call stays anonymous in the recents", () => {
  ALBA.entries = [call("r4", "ring", "555-0003", "555-0001", T0, { anonymous: true }),
    call("r4", "answer", "555-0001", "555-0003", T0 + 10)];
  equal(f.callsRecent(ALBA)[0].anonymous, true, "anonymous");
});

test("a group call is marked as such in the recents", () => {
  ALBA.entries = [call("r5", "ring", "555-0002", "555-0001", T0,
    { members: ["555-0001", "555-0002", "555-0003"], nameGroup: "Crew" })];
  const r = f.callsRecent(ALBA)[0];
  equal([r.group, r.nameGroup], [true, "Crew"], "group");
});

test("the missed-call dot counts only what came after the last look", () => {
  ALBA.entries = [
    call("m1", "ring", "555-0002", "555-0001", T0),
    call("m2", "ring", "555-0004", "555-0001", T0 + 100),
    call("m3", "ring", "555-0001", "555-0002", T0 + 200)
  ];
  equal(f.callsMissed(ALBA), 2, "two missed, my own call is not one");
  ALBA.flags[MODULE].callsSeen = T0 + 50;
  equal(f.callsMissed(ALBA), 1, "after looking");
});

test("an accepted challenge is closed on both sheets", () => {
  const step = (status, from, to, when) => ({
    type: "challenge", status, idChallenge: "d1", fromActor: from, toActor: to, when
  });
  const when = f.now();
  for (const [who, incoming] of [[ALBA, false], [BRUNO, true]]) {
    who.entries = [step("invite", "Alba", "Bruno", when)];
    equal(f.challengeOpen(who)?.inIncoming, incoming, "open");
    who.entries.push(step("accepted", "Bruno", "Alba", when + 1));
    equal(f.challengeOpen(who), null, "closed");
  }
});

console.log(failed
  ? `check-calls: ${failed} of ${doneCount} failed`
  : `check-calls: all good (${doneCount})`);
process.exit(failed ? 1 : 0);
