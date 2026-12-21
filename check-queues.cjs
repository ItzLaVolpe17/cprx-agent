/**
 * Check — the queues, the double-click guard and the server time.
 *
 * Three things you do not see until two people at the table do the same
 * thing at the same moment, or one person clicks twice. Like the other
 * tests, no copies: the functions are extracted from the module
 * (`check-source.cjs`) and those are run.
 *
 *   node check-queues.cjs
 */
"use strict";

const vm = require("vm");
const source = require("./check-source.cjs");

function extract(name) {
  const m = new RegExp(`^(export )?(async )?function ${name}\\(`, "m").exec(source);
  if (!m) throw new Error(`check-queues: the function ${name} is no longer there`);
  const end = source.indexOf("\n}\n", m.index);
  return source.slice(m.index, end + 3);
}

function constant(name) {
  const m = new RegExp(`^const ${name} = [^;]+;`, "m").exec(source);
  if (!m) throw new Error(`check-queues: the constant ${name} is no longer there`);
  return m[0];
}

const NAMES = ["clockBase", "now", "anchorClock", "inQueue", "protectActions", "aToTime", "redrawBatched",
  // The mail archive: one entry per key, and who writes it.
  "limitThread", "keyEntry", "entriesThread", "mailFromEntries", "changesForArchive", "thread",
  "migrateThread", "migrateThreadTime", "archive", "removeFromThread"];
const context = { Date, Promise, setTimeout, structuredClone, console, game: undefined };
vm.createContext(context);
const f = vm.runInContext(
  [constant("CODE_JOBS"), constant("CLOCK_TOLERANCE"), constant("CLOCK_REANCHOR"), constant("DELAY_REFRESH"), constant("MODULE"), ...NAMES.map(extract)].join("\n") + `\n({ ${NAMES.join(", ")} });`,
  context);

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
function real(condition, what) {
  if (!condition) throw new Error(what);
}
const pause = (ms) => new Promise(r => setTimeout(r, ms));

(async () => {
  /* --- the server time ------------------------------------------------- */

  await test("without Foundry the time is the computer's", async () => {
    context.game = undefined;
    const first = Date.now();
    const time = f.now();
    real(time >= first && time <= Date.now(), `now ${time}`);
  });

  // In v12 `serverTime` counts the milliseconds since the server started:
  // 535012 is nine minutes, not a date, and it starts again from zero at
  // every restart. Alone it put new calls before old ones.
  const SERVER = 535012;
  const withClock = (serverTime, clockBase, gm = false) => {
    context.game = {
      time: { serverTime },
      user: { isGM: gm },
      settings: {
        written: [],
        get: (_m, k) => {
          if (k !== "clockBase") throw new Error(`not a registered setting: ${k}`);
          return clockBase;
        },
        async set(_m, k, v) { this.written.push([k, v]); clockBase = v; }
      }
    };
    return context.game.settings;
  };

  await test("the server's uptime alone is not a date: the computer's time", async () => {
    withClock(SERVER, undefined);
    real(Math.abs(f.now() - Date.now()) < 1000, `now ${f.now()}`);
  });

  await test("with the GM's anchor the time is the server's, the same on every client", async () => {
    // This computer runs 40 seconds ahead of the GM's: it still agrees with him.
    const base = Date.now() - SERVER - 40000;
    withClock(SERVER, base);
    real(f.now() === base + SERVER, `now ${f.now()}, expected ${base + SERVER}`);
  });

  await test("an anchor from a previous server run falls back on the computer", async () => {
    withClock(SERVER, Date.now() - SERVER - 3 * 3600000);
    real(Math.abs(f.now() - Date.now()) < 1000, `now ${f.now()}`);
  });

  await test("a setting not registered yet falls back on the computer", async () => {
    context.game = { time: { serverTime: SERVER }, settings: { get() { throw new Error("not registered"); } } };
    real(Math.abs(f.now() - Date.now()) < 1000, `now ${f.now()}`);
  });

  await test("the GM anchors the clock when there is none, or when the server restarted", async () => {
    const settings = withClock(SERVER, undefined, true);
    real(await f.anchorClock() === true, "no anchor: written");
    const base = settings.written.at(-1)?.[1];
    real(Math.abs(base - (Date.now() - SERVER)) < 1000, `base ${base}`);
    const restarted = withClock(SERVER, Date.now() - SERVER - 3600000, true);
    real(await f.anchorClock() === true && restarted.written.length === 1, "a stale anchor is written again");
  });

  await test("the GM leaves a good anchor alone; a player never writes", async () => {
    const good = withClock(SERVER, Date.now() - SERVER - 20000, true);
    real(await f.anchorClock() === false && good.written.length === 0, "a second GM 20 s off does not rewrite it");
    const player = withClock(SERVER, undefined, false);
    real(await f.anchorClock() === false && player.written.length === 0, "a player wrote the anchor");
  });

  /* --- the queues ------------------------------------------------------ */

  // A fake archive: the write answers after 30 ms, like the server.
  const archive = { entries: [] };
  const read = () => [...archive.entries];
  const write = (entries) => new Promise(r => setTimeout(() => { archive.entries = entries; r(); }, 30));
  const add = async (v) => { const entries = read(); entries.push(v); await write(entries); };

  await test("without a queue two overlapping writes eat one", async () => {
    archive.entries = [];
    await Promise.all([add("A"), add("B")]);
    real(archive.entries.length === 1, `voci ${archive.entries}`);
  });

  await test("in a queue both arrive, in order", async () => {
    archive.entries = [];
    await Promise.all(["A", "B", "C"].map(v => f.inQueue("test", () => add(v))));
    real(archive.entries.join("") === "ABC", `voci ${archive.entries}`);
  });

  await test("a job that fails does not stop the queue", async () => {
    archive.entries = [];
    const broken = f.inQueue("test", async () => { throw new Error("broken"); });
    const after = f.inQueue("test", () => add("D"));
    let taken = false;
    await broken.catch(() => { taken = true; });
    await after;
    real(taken, "the error reaches whoever queued it");
    real(archive.entries.join("") === "D", `voci ${archive.entries}`);
  });

  await test("different keys do not wait for each other", async () => {
    const order = [];
    const slow = f.inQueue("slow", async () => { await pause(40); order.push("slow"); });
    const fast = f.inQueue("fast", async () => { order.push("fast"); });
    await Promise.all([slow, fast]);
    real(order.join(",") === "fast,slow", order.join(","));
  });

  await test("a queue nests in a queue of another key", async () => {
    const outcome = await f.inQueue("outside", () => f.inQueue("inside", async () => 7));
    real(outcome === 7, `esito ${outcome}`);
  });

  /* --- the double-click guard ------------------------------------------ */

  await test("a double click on an awaiting action runs it once", async () => {
    let rounds = 0;
    const actions = f.protectActions({ send: async function () { rounds += 1; await pause(30); } });
    const win = {};
    actions.send.call(win);
    actions.send.call(win);
    await pause(50);
    real(rounds === 1, `giri ${rounds}`);
    await actions.send.call(win);
    real(rounds === 2, "once the first is done, the button works again");
  });

  await test("while an action awaits, clicks on the others of the same window drop", async () => {
    const done = [];
    const actions = f.protectActions({
      pay: async function () { await pause(30); done.push("pay"); },
      cancel: function () { done.push("cancel"); }
    });
    const win = {};
    const p = actions.pay.call(win);
    actions.cancel.call(win);
    await p;
    actions.cancel.call(win);
    real(done.join(",") === "pay,cancel", done.join(","));
  });

  await test("two different windows do not block each other", async () => {
    let rounds = 0;
    const actions = f.protectActions({ send: async function () { rounds += 1; await pause(20); } });
    await Promise.all([actions.send.call({}), actions.send.call({})]);
    real(rounds === 2, `giri ${rounds}`);
  });

  await test("an action that awaits nothing keeps nobody busy", async () => {
    let rounds = 0;
    const actions = f.protectActions({ figure: function () { rounds += 1; return "x"; } });
    const win = {};
    const outcomes = [actions.figure.call(win), actions.figure.call(win), actions.figure.call(win)];
    real(rounds === 3 && outcomes.every(e => e === "x"), `giri ${rounds}`);
  });

  await test("an action that fails frees the window", async () => {
    const actions = f.protectActions({ route: async function () { throw new Error("no"); } });
    const win = {};
    await actions.route.call(win).catch(() => {});
    real(!win._actionInProgress, "the window stays busy");
  });

  await test("free actions do not go through the guard", async () => {
    const importFile = async function () {};
    const actions = f.protectActions({ import: importFile, other: async function () {} }, { free: ["import"] });
    real(actions.import === importFile, "l'azione libera e' stata avvolta");
    real(actions.other !== importFile, "the other one was not wrapped");
  });

  await test("the guard passes event, target and the window's this", async () => {
    let seen = null;
    const actions = f.protectActions({ touch: function (e, t) { seen = [this, e, t]; } });
    const win = {};
    actions.touch.call(win, "event", "target");
    real(seen[0] === win && seen[1] === "event" && seen[2] === "target", "argomenti persi");
  });

  /* --- i ridisegni raccolti ------------------------------------------- */

  function windowFake() {
    return { rendered: true, drawings: 0, render() { this.drawings += 1; return this.drawings; } };
  }

  await test("four redraw requests make one redraw", async () => {
    const win = windowFake();
    const promises = [1, 2, 3, 4].map(() => f.redrawBatched(win));
    real(promises.every(p => p === promises[0]), "promesse diverse");
    real(win.drawings === 0, "redrew at once");
    await promises[0];
    real(win.drawings === 1, `disegni ${win.drawings}`);
    real(win._keepFields === true, "the redraw does not keep the fields");
  });

  await test("a request after the redraw makes another", async () => {
    const win = windowFake();
    await f.redrawBatched(win);
    await f.redrawBatched(win);
    real(win.drawings === 2, `disegni ${win.drawings}`);
  });

  await test("a window closed meanwhile is not redrawn", async () => {
    const win = windowFake();
    const waiting = f.redrawBatched(win);
    win.rendered = false;
    await waiting;
    real(win.drawings === 0, "redrew a closed window");
    real(f.redrawBatched(win) === undefined, "closed, it asks anyway");
  });

  /* --- the mail archive ------------------------------------------------ */

  // A fake sheet that updates like Foundry: dotted paths, `-=` to
  // remove a key, and the change arriving one round trip later from the server.
  function sheetFake(flag = {}, delay = 15) {
    const a = {
      id: "A1", isOwner: true, updates: [],
      flags: { "cprx-agent": structuredClone(flag) },
      getFlag(_m, k) { return this.flags["cprx-agent"][k]; },
      async update(changes) {
        this.updates.push(changes);
        await pause(delay);
        for (const [keyPath, value] of Object.entries(changes)) {
          const parts = keyPath.split(".");
          let o = this;
          while (parts.length > 1) { const p = parts.shift(); o[p] ??= {}; o = o[p]; }
          const last = parts[0];
          if (last.startsWith("-=")) delete o[last.slice(2)];
          else o[last] = structuredClone(value);
        }
      }
    };
    return a;
  }
  const entry = (n) => ({ idEntry: `v${n}`, when: n * 10, type: "sms" });
  context.game = { settings: { get: () => 3 } };

  await test("archiving sends only the new entry, not the archive", async () => {
    const a = sheetFake({ mail: { v1: entry(1), v2: entry(2) } });
    await f.archive(a, entry(3));
    real(a.updates.length === 1, `aggiornamenti ${a.updates.length}`);
    real(Object.keys(a.updates[0]).join() === "flags.cprx-agent.mail.v3", Object.keys(a.updates[0]).join());
    real(f.thread(a).map(v => v.idEntry).join() === "v1,v2,v3", "archivio sbagliato");
  });

  await test("past the limit the oldest drops", async () => {
    const a = sheetFake({ mail: { v1: entry(1), v2: entry(2), v3: entry(3) } });
    await f.archive(a, entry(4));
    real(f.thread(a).map(v => v.idEntry).join() === "v2,v3,v4", f.thread(a).map(v => v.idEntry).join());
  });

  await test("two entries archived together both stay", async () => {
    const a = sheetFake({});
    await Promise.all([f.archive(a, entry(1)), f.archive(a, entry(2))]);
    real(f.thread(a).length === 2, `voci ${f.thread(a).length}`);
  });

  await test("the old shape is converted in one update", async () => {
    const a = sheetFake({ thread: [entry(1), entry(2), entry(3), entry(4)] });
    real(await f.migrateThread(a) === true, "not converted");
    real(a.updates.length === 1, `aggiornamenti ${a.updates.length}`);
    real(a.getFlag("cprx-agent", "thread") === undefined, "the old flag stays");
    real(Object.keys(a.getFlag("cprx-agent", "mail")).join() === "v2,v3,v4", "limit not applied");
    real(await f.migrateThread(a) === false, "convertita due volte");
  });

  await test("archiving on an old sheet converts it first", async () => {
    const a = sheetFake({ thread: [entry(1)] });
    await f.archive(a, entry(2));
    real(a.getFlag("cprx-agent", "thread") === undefined, "the old flag stays");
    real(f.thread(a).map(v => v.idEntry).join() === "v1,v2", "voci perse");
  });

  await test("removing a chat removes only those entries", async () => {
    const a = sheetFake({ mail: { v1: entry(1), v2: { ...entry(2), type: "email" }, v3: entry(3) } });
    await f.removeFromThread(a, v => v.type === "sms");
    real(f.thread(a).map(v => v.idEntry).join() === "v2", f.thread(a).map(v => v.idEntry).join());
  });

  await test("whoever does not own the sheet does not write", async () => {
    const a = sheetFake({});
    a.isOwner = false;
    real(await f.archive(a, entry(1)) === false, "it wrote");
    real(a.updates.length === 0, "it sent an update");
  });
  context.game = undefined;

  /* --- the split windows: mix() and the partials --------------------------- */

  const mounting = { Promise, foundry: undefined, globalThis: {} };
  vm.createContext(mounting);
  const m = vm.runInContext([constant("MODULE"), constant("PARTIALS"), "let partialsLoaded = null;",
    extract("mix"), extract("loadPartials"), "({ mix, loadPartials, PARTIALS });"].join("\n"), mounting);

  await test("the list of partials has no holes", async () => {
    const holes = m.PARTIALS.length - Object.keys(m.PARTIALS).length;
    real(holes === 0, `${holes} buchi su ${m.PARTIALS.length}`);
    real(m.PARTIALS.every(p => typeof p === "string" && p.endsWith(".hbs")), "an entry is not a path");
  });

  await test("a failed partials load is retried", async () => {
    let calls = 0;
    mounting.foundry = { applications: { handlebars: { loadTemplates: async () => {
      calls += 1;
      if (calls === 1) throw new Error("network down");
      return [];
    } } } };
    let fallen = false;
    try { await m.loadPartials(); } catch { fallen = true; }
    real(fallen, "the first load should have failed");
    await m.loadPartials();
    real(calls === 2, `loaded ${calls} times: the failure stays in memory`);
    await m.loadPartials();
    real(calls === 2, "a successful load is redone");
  });

  await test("mix refuses a name the class already has, inherited too", async () => {
    class Base { _onRender() {} }
    class Window extends Base { _mine() {} }
    let own = false, inherited = false;
    try { m.mix(Window.prototype, { _mine() {} }); } catch { own = true; }
    try { m.mix(Window.prototype, { _onRender() {} }); } catch { inherited = true; }
    real(own, "a name of the class passes");
    real(inherited, "an inherited name passes and replaces Foundry's");
    m.mix(Window.prototype, { _new() { return 1; } });
    real(new Window()._new() === 1, "a new name is not mounted");
  });

  console.log(failed ? `\n${failed} of ${doneCount} do not pass` : `\ncheck-queues: all good (${doneCount})`);
  process.exit(failed ? 1 : 0);
})();
