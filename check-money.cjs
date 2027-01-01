/**
 * Tests the money flow outside Foundry: debits, refunds, credits that
 * travel on the envelope, monthly subscriptions.
 *
 * Like `check-time.cjs`, it **copies nothing**: the functions are extracted
 * from the module (`check-source.cjs`) and run inside a fake world that has
 * only what they need — an actor with `system.wealth`, its flags and,
 * optionally, `deltaLedgerProperty()` as `cyberpunk-red-core` exposes it.
 *
 *     node check-money.cjs
 */

const vm = require("vm");

const source = require("./check-source.cjs");

/** From `function` (or `async function`) to the brace in column zero. */
function extract(name) {
  const m = new RegExp(`^(async )?function ${name}\\(`, "m").exec(source);
  if (!m) throw new Error(`check-money: ${name}() is no longer in the module`);
  // A one-line function ends there.
  const row = source.slice(m.index, source.indexOf("\n", m.index));
  if (row.trimEnd().endsWith("}")) return row + "\n";
  const end = source.indexOf("\n}\n", m.index);
  if (end < 0) throw new Error(`check-money: ${name}() does not close`);
  return source.slice(m.index, end + 3);
}

/**
 * A top-level constant, even over several lines: it runs to the first `;`
 * outside brackets and strings. Enough for objects, arrays and method
 * chains; it does not have to understand all of JavaScript, only this file.
 */
function constant(name) {
  const m = new RegExp(`^const ${name} = `, "m").exec(source);
  if (!m) throw new Error(`check-money: the constant ${name} is no longer there`);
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
  throw new Error(`check-money: the constant ${name} does not close`);
}

const FUNCTIONS = [
  "findEddies", "pay", "credit", "movements", "limitThread", "markMovement",
  "applyCredit", "applyCreditTime", "applyRemote", "markDuel", "markDuelTime", "arenaHistory", "markNotice",
  // The server time and the queues, which the money flows use.
  "clockBase", "now", "inQueue", "appOwned", "appInstalled",
  "renewSubscriptions", "timeWorld",
  // The Elflines subscription goes through the same monthly round.
  // Who may write what on someone else's sheet.
  "remoteAllowed", "writtenBy", "outcomeAuthentic", "thread", "entriesThread", "keyEntry",
  "integerIn", "statusElflines", "eloSubscriptionIncluded", "housingExtra", "tableHousing", "foods",
  // The Bank's due dates read the same bill before it arrives.
  "dueDatesOfMonth",
  // Who is a GM: the postman, the elected client, the "already seen" marks.
  "amThePostman", "applicantOf", "fallsToMe", "markForAccount"
];
const CONSTANTS = ["CODE_JOBS", "CLOCK_TOLERANCE", "PATHS_EDDIES", "NOTICES_MAX", "APP_PURCHASABLE", "APP_BUILT_IN",
  "TYPE", "MEDSCAN_LEVELS",
  "FOOD", "ELO_STAT", "ELO_CREATION", "ELO_RANK_MAX", "ELO_CAP", "ELO_SUBSCRIPTION",
  "ELO_SKILL", "ELO_TITLES", "ELO_ARMORY", "ELO_SPELLS", "ELO_PLACES"];

/* --- the fake world ---------------------------------------------------- */

const MODULE = "cprx-agent";
let counter = 0;

function actorFake({ money = 0, ledger = true, flag = {}, owners = [] } = {}) {
  const a = {
    name: "Prova",
    isOwner: true,
    testUserPermission(user) { return !!user?.isGM || owners.includes(user?.id); },
    items: [],
    system: { wealth: { value: money, transactions: [] } },
    flags: { [MODULE]: structuredClone(flag) },
    getFlag(_m, k) { return this.flags[MODULE][k]; },
    async setFlag(_m, k, v) { this.flags[MODULE][k] = structuredClone(v); },
    async update(data) {
      for (const [k, v] of Object.entries(data)) {
        const parts = k.split(".");
        let o = this;
        while (parts.length > 1) o = o[parts.shift()];
        o[parts[0]] = v;
      }
    }
  };
  // The shape of the system's API: it moves the value and writes the row.
  if (ledger) {
    a.deltaLedgerProperty = async function (prop, delta, reason) {
      this.system[prop].value += delta;
      this.system[prop].transactions.push([`${delta > 0 ? "+" : ""}${delta}`, reason]);
    };
  }
  return a;
}

const actors = new Map();
const box = {
  console: { ...console, warn() {}, error() {} },
  structuredClone,
  Date,
  game: {
    time: { worldTime: 1000 },
    actors: { get: (id) => actors.get(id) },
    messages: [],
    settings: { get: (_m, k) => (k === "pathEddies" ? "" : k === "limitThread" ? 300 : undefined) },
    i18n: {
      localize: (k) => k,
      format: (k, d) => `${k}:${Object.values(d ?? {}).join("|")}`
    }
  },
  foundry: {
    utils: {
      getProperty: (o, p) => p.split(".").reduce((x, k) => (x == null ? x : x[k]), o),
      randomID: () => `id${++counter}`,
      objectsEqual: (x, y) => JSON.stringify(x) === JSON.stringify(y)
    }
  },
  turnOnEffect: async (actor, key, options) => {
    actor.effectsLit = (actor.effectsLit ?? 0) + 1;
    actor.lastEffect = options;
  },
  // The real statusHousing() drags half the module along (Corporate, upgrades):
  // here only the food is needed.
  statusHousing: (actor) => {
    const c = actor.getFlag(MODULE, "housing") ?? {};
    return { food: c.food ?? "kibble", corporate: !!c.corp, total: c.corp ? 0 : (c.total ?? 0),
      arrears: c.arrears ?? 0 };
  }
};
vm.createContext(box);

const f = vm.runInContext(`
  const MODULE = "${MODULE}";
  ${CONSTANTS.map(constant).join("\n")}
  ${FUNCTIONS.map(extract).join("\n")}
  ({ ${FUNCTIONS.join(", ")} });
`, box);

/* --- the tests --------------------------------------------------------- */

let failed = 0;
let doneCount = 0;
async function test(name, body) {
  doneCount += 1;
  try {
    await body();
    console.log(`ok   ${name}`);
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

(async () => {
  await test("pay takes money and writes the sheet's history", async () => {
    const a = actorFake({ money: 100 });
    equal(await f.pay(a, 30, "pistol"), true, "outcome");
    equal(a.system.wealth.value, 70, "balance");
    equal(a.system.wealth.transactions, [["-30", "pistol"]], "history");
  });

  await test("pay does not go below zero and touches nothing", async () => {
    const a = actorFake({ money: 20 });
    equal(await f.pay(a, 30), false, "outcome");
    equal(a.system.wealth.value, 20, "balance");
    equal(a.system.wealth.transactions.length, 0, "history");
  });

  await test("pay with a minus sign still charges (that is why the refund uses credit)", async () => {
    const a = actorFake({ money: 100 });
    await f.pay(a, -30);
    equal(a.system.wealth.value, 70, "balance");
  });

  await test("the refund after a purchase puts the balance back where it was", async () => {
    const a = actorFake({ money: 100 });
    await f.pay(a, 40, "x");
    await f.credit(a, 40, "refund");
    equal(a.system.wealth.value, 100, "balance");
  });

  await test("without deltaLedgerProperty it writes the value and that is all", async () => {
    const a = actorFake({ money: 100, ledger: false });
    equal(await f.credit(a, 25), true, "outcome");
    equal(a.system.wealth.value, 125, "balance");
  });

  await test("the envelope's credit applies once only", async () => {
    const b = actorFake({ money: 0 });
    actors.set("B", b);
    const envelope = { idEntry: "busta1", when: 1, credit: { target: "B", amount: 50, reason: "debit" } };
    await f.applyCredit(envelope);
    await f.applyCredit(envelope);
    equal(b.system.wealth.value, 50, "balance");
    equal(f.movements(b).length, 1, "righe di registro");
    equal(f.movements(b)[0].world, 1000, "game time on the line");
  });

  await test("the remote effect does not restart if the value is already there", async () => {
    const c = actorFake();
    actors.set("C", c);
    const envelope = { apply: { target: "C", flag: "medscan", value: { level: "ready", until: 4600, for: "A" } } };
    await f.applyRemote(envelope);
    await f.applyRemote(envelope);
    equal(c.getFlag(MODULE, "medscan"), { level: "ready", until: 4600, for: "A", free: false }, "flag");
    equal(c.effectsLit, 1, "effetti accesi");
  });

  /* Anyone can write envelopes with a macro: what they touch on someone
     else's sheet must follow the App's rules, not the envelope. */

  await test("a negative credit takes money from nobody", async () => {
    const v = actorFake({ money: 500 });
    actors.set("V", v);
    equal(await f.applyCredit({ idEntry: "theft", credit: { target: "V", amount: -500 } }), false, "outcome");
    equal(await f.applyCredit({ idEntry: "furto2", credit: { target: "V", amount: "x" } }), false, "not a number");
    equal(v.system.wealth.value, 500, "balance");
    equal(f.movements(v).length, 0, "log");
  });

  await test("apply writes only MedScan, never another flag", async () => {
    const v = actorFake({ flag: { thread: [{ idEntry: "1" }] } });
    actors.set("V2", v);
    equal(await f.applyRemote({ apply: { target: "V2", flag: "thread", value: [] } }), false, "thread");
    equal(await f.applyRemote({ apply: { target: "V2", flag: "agentDestroyed", value: true } }), false, "burned");
    equal(await f.applyRemote({ apply: { target: "V2", flag: "medscan", value: { level: "invented" } } }), false, "level");
    equal(v.getFlag(MODULE, "thread").length, 1, "filo intatto");
    equal(v.effectsLit ?? 0, 0, "effects");
  });

  await test("the MedScan effect is rebuilt: the envelope's changes do not pass", async () => {
    const v = actorFake();
    actors.set("V3", v);
    await f.applyRemote({ apply: {
      target: "V3", flag: "medscan", value: { level: "surgery", until: 99999999 },
      effect: { seconds: 99999999, changes: [{ key: "system.stats.body.value", mode: 5, value: "1" }] }
    } });
    equal(v.lastEffect.changes.map(m => m.key), ["bonuses.surgery", "bonuses.medicalTechSkill"], "changes");
    equal(v.lastEffect.seconds, 4 * 3600, "duration");
    equal(v.getFlag(MODULE, "medscan").until, 1000 + 4 * 3600, "fine tagliata");
  });

  const player = (id) => ({ id, isGM: false });
  const challenge = { type: "challenge", idChallenge: "s1", mode: "ranked", fromActor: "SF", toActor: "SD" };
  const outcome = { type: "outcome", idChallenge: "s1", fromActor: "SD", toActor: "SF" };
  actors.set("SF", actorFake({ owners: ["uSF"] }));
  actors.set("SD", actorFake({ owners: ["uSD"] }));

  await test("a duel outcome without a duel burns nothing", async () => {
    // A third party writes "SF lost" in SD's name: they are not an owner of SD.
    equal(f.outcomeAuthentic({ author: player("uX") }, { ...outcome, loser: "SF" }), false, "third");
    // SD writes "SF lost", but SF never challenged them.
    equal(f.outcomeAuthentic({ author: player("uSD") }, { ...outcome, loser: "SF" }), false, "without a challenge");
    // The challenge exists, but SD wrote it pretending to be SF.
    box.game.messages = [{ author: player("uSD"), flags: { [MODULE]: challenge } }];
    equal(f.outcomeAuthentic({ author: player("uSD") }, { ...outcome, loser: "SF" }), false, "sfida falsa");
    // A friendly match burns nothing.
    box.game.messages = [{ author: player("uSF"), flags: { [MODULE]: { ...challenge, mode: "friendly" } } }];
    equal(f.outcomeAuthentic({ author: player("uSD") }, { ...outcome, loser: "SF" }), false, "friendly");
    // A third "loser" who is neither of the two.
    equal(f.outcomeAuthentic({ author: player("uSD") }, { ...outcome, loser: "OTHER" }), false, "stranger");
    box.game.messages = [];
  });

  await test("a real outcome burns whoever lost", async () => {
    // The challenged one lost, and is also the one rolling: they say so themselves.
    equal(f.outcomeAuthentic({ author: player("uSD") }, { ...outcome, loser: "SD" }), true, "the challenged one loses");
    // The challenger lost: their challenge is still around, written by them.
    box.game.messages = [{ author: player("uSF"), flags: { [MODULE]: challenge } }];
    equal(f.outcomeAuthentic({ author: player("uSD") }, { ...outcome, loser: "SF" }), true, "envelope");
    box.game.messages = [];
    // ...or archived by the postman with the mark.
    await actors.get("SF").setFlag(MODULE, "thread", [{ ...challenge, authentic: true }]);
    equal(f.outcomeAuthentic({ author: player("uSD") }, { ...outcome, loser: "SF" }), true, "archived");
    await actors.get("SF").setFlag(MODULE, "thread", [{ ...challenge, authentic: false }]);
    equal(f.outcomeAuthentic({ author: player("uSD") }, { ...outcome, loser: "SF" }), false, "archiviata falsa");
  });

  await test("the challenger's line in the record follows a real challenge", async () => {
    const sf = actorFake({ owners: ["uSF"] });
    actors.set("SF", sf);
    const answer = {
      ...challenge, mode: "friendly", status: "accepted", fromActor: "SD", toActor: "SF",
      duel: { won: true, round: 3, opponent: "Razor" }
    };
    const by = (id) => ({ author: player(id) });
    equal(await f.markDuel(by("uSD"), answer), false, "no challenge");
    await sf.setFlag(MODULE, "thread", [{ ...challenge, status: "invite", authentic: true }]);
    equal(await f.markDuel(by("uX"), answer), false, "written by a third");
    equal(await f.markDuel(by("uSD"), answer), true, "real");
    await f.markDuel(by("uSD"), answer);
    const lines = sf.getFlag(MODULE, "arena");
    equal(lines.length, 1, "one line");
    // The mode is the challenge's, not the envelope's.
    equal([lines[0].mode, lines[0].won, lines[0].round, lines[0].opponent], ["ranked", true, 3, "Razor"], "line");
  });

  await test("Brainwasher installed renews and leaves the line", async () => {
    const a = actorFake({ money: 80, flag: { appOwned: ["brainwasher"], appInstalled: ["brainwasher"] } });
    await f.renewSubscriptions(a);
    equal(a.system.wealth.value, 30, "balance");
    equal(f.movements(a).map(v => v.amount), [-50], "log");
    equal(f.appInstalled(a).includes("brainwasher"), true, "still installed");
  });

  await test("Brainwasher without money is uninstalled, stays bought, notifies", async () => {
    const a = actorFake({ money: 10, flag: { appOwned: ["brainwasher"], appInstalled: ["brainwasher"] } });
    await f.renewSubscriptions(a);
    equal(a.system.wealth.value, 10, "balance");
    equal(f.appInstalled(a).includes("brainwasher"), false, "installed");
    equal(f.appOwned(a).includes("brainwasher"), true, "owned");
    equal(a.getFlag(MODULE, "calendar").notices.length, 1, "notices");
  });

  await test("an App bought but not installed is not charged", async () => {
    const a = actorFake({ money: 80, flag: { appOwned: ["brainwasher"], appInstalled: [] } });
    await f.renewSubscriptions(a);
    equal(a.system.wealth.value, 80, "balance");
  });

  await test("Apps without a fee are not charged every month", async () => {
    const a = actorFake({ money: 1000, flag: { appOwned: ["gladiator", "ncpd"], appInstalled: ["gladiator", "ncpd"] } });
    await f.renewSubscriptions(a);
    equal(a.system.wealth.value, 1000, "balance");
  });

  const elf = { version: 2, name: "Daeric", stat: {}, skill: {}, progress: [] };

  await test("Elflines: the subscription is paid with Kibble food", async () => {
    const a = actorFake({ money: 100, flag: { elflines: elf, housing: { food: "kibble" } } });
    await f.renewSubscriptions(a);
    equal(a.system.wealth.value, 80, "balance");
    equal(f.movements(a).map(v => v.amount), [-20], "log");
  });

  await test("Elflines: from Generic food up it is included", async () => {
    const a = actorFake({ money: 100, flag: { elflines: elf, housing: { food: "generic" } } });
    await f.renewSubscriptions(a);
    equal(a.system.wealth.value, 100, "balance");
  });

  await test("Elflines: without money it is suspended, the elf stays, notifies", async () => {
    const a = actorFake({ money: 5, flag: { elflines: elf, housing: { food: "kibble" } } });
    await f.renewSubscriptions(a);
    equal(a.system.wealth.value, 5, "balance");
    equal(a.getFlag(MODULE, "elflines").subscription, false, "suspended");
    equal(a.getFlag(MODULE, "elflines").name, "Daeric", "the elf is still there");
    equal(a.getFlag(MODULE, "calendar").notices.length, 1, "notices");
  });

  await test("Elflines: a suspended or first-version account is not charged", async () => {
    const a = actorFake({ money: 100, flag: { elflines: { ...elf, subscription: false } } });
    await f.renewSubscriptions(a);
    const b = actorFake({ money: 100, flag: { elflines: { name: "Vecchio", kind: "ranger" } } });
    await f.renewSubscriptions(b);
    equal([a.system.wealth.value, b.system.wealth.value], [100, 100], "balances");
  });

  await test("Due dates: what the Bank announces is what the month charges", async () => {
    const a = actorFake({ money: 1000, flag: {
      appOwned: ["brainwasher"], appInstalled: ["brainwasher"],
      elflines: elf, housing: { food: "kibble", total: 400, arrears: 2 } } });
    const sc = f.dueDatesOfMonth(a);
    equal(sc.entries.map(v => [v.key, v.amount]),
      [["housing", 400], ["app:brainwasher", 50], ["elflines", 20]], "entries");
    equal(sc.total, 470, "total");
    equal(sc.arrearAmount, 800, "arrear");
    // renewSubscriptions charges the subscriptions: everything except housing.
    await f.renewSubscriptions(a);
    equal(1000 - a.system.wealth.value, sc.total - 400, "abbonamenti addebitati");
  });

  await test("Due dates: the Corporate pays no housing, included Elflines does not count", async () => {
    const a = actorFake({ flag: { elflines: elf, housing: { food: "generic", corp: true } } });
    const sc = f.dueDatesOfMonth(a);
    equal(sc.entries.map(v => [v.key, v.amount, !!(v.free || v.included)]),
      [["housing", 0, true], ["elflines", 0, true]], "entries");
    equal(sc.total, 0, "total");
  });


  await test("who is GM is Foundry's to say, with isGM: the postman, the elected client, the marks", async () => {
    // A rename once turned `isGM` into `isGm`: Foundry has no such field, so
    // every GM check read false — no postman, no delivery. The fake users
    // here carry only Foundry's real field.
    const gm = { id: "uGM", isGM: true, active: true };
    const pl = { id: "uP1", isGM: false, active: true };
    box.game.users = [pl, gm];
    box.game.user = gm;
    equal(f.amThePostman(), true, "the GM is the postman");
    box.game.user = pl;
    equal(f.amThePostman(), false, "the player is not");
    const mine = actorFake({ owners: ["uP1"] });
    const npc = actorFake({ owners: [] });
    equal(f.applicantOf(mine), "uP1", "the owning player is elected");
    equal(f.applicantOf(npc), "uGM", "without players, the GM");
    const sheet = { isOwner: true, hasPlayerOwner: true };
    equal(f.markForAccount(sheet), true, "the owner marks");
    box.game.user = gm;
    equal(f.markForAccount(sheet), false, "the GM peeking does not mark");
  });

  console.log(failed ? `\n${failed} of ${doneCount} do not pass` : `\nall good (${doneCount})`);
  process.exitCode = failed ? 1 : 0;
})();
