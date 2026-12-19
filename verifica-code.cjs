/**
 * Verifica — le code, la guardia sul doppio clic e l'ora del server.
 *
 * Tre cose che non si vedono finche' al tavolo non ci sono due persone che
 * fanno la stessa cosa nello stesso momento, o una persona che clicca due
 * volte. Come le altre prove, niente copie: le funzioni si estraggono dal
 * modulo (`verifica-sorgente.cjs`) e si eseguono quelle.
 *
 *   node verifica-code.cjs
 */
"use strict";

const vm = require("vm");
const source = require("./verifica-sorgente.cjs");

function extract(name) {
  const m = new RegExp(`^(export )?(async )?function ${name}\\(`, "m").exec(source);
  if (!m) throw new Error(`verifica-code: la funzione ${name} non c'e' piu'`);
  const end = source.indexOf("\n}\n", m.index);
  return source.slice(m.index, end + 3);
}

function constant(name) {
  const m = new RegExp(`^const ${name} = [^;]+;`, "m").exec(source);
  if (!m) throw new Error(`verifica-code: la costante ${name} non c'e' piu'`);
  return m[0];
}

const NAMES = ["now", "inQueue", "protectActions", "aToTime", "redrawBatched",
  // L'archivio della posta: una voce per chiave, e chi lo scrive.
  "limitThread", "keyEntry", "entriesThread", "mailFromEntries", "changesForArchive", "thread",
  "migrateThread", "migrateThreadTime", "archive", "removeFromThread"];
const context = { Date, Promise, setTimeout, structuredClone, console, game: undefined };
vm.createContext(context);
const f = vm.runInContext(
  [constant("CODE_JOBS"), constant("DELAY_REFRESH"), constant("MODULE"), ...NAMES.map(extract)].join("\n") + `\n({ ${NAMES.join(", ")} });`,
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
  /* --- l'ora del server ------------------------------------------------ */

  await test("senza Foundry l'ora e' quella del computer", async () => {
    context.game = undefined;
    const first = Date.now();
    const ora = f.now();
    real(ora >= first && ora <= Date.now(), `ora ${ora}`);
  });

  await test("con Foundry l'ora e' quella del server", async () => {
    context.game = { time: { serverTime: 1234567890000 } };
    real(f.now() === 1234567890000, `ora ${f.now()}`);
  });

  await test("un'ora del server non valida ripiega sul computer", async () => {
    for (const serverTime of [undefined, NaN, 0, -5]) {
      context.game = { time: { serverTime } };
      real(Math.abs(f.now() - Date.now()) < 1000, `con ${serverTime}`);
    }
    context.game = undefined;
  });

  /* --- le code --------------------------------------------------------- */

  // Un archivio finto: la scrittura risponde dopo 30 ms, come il server.
  const archive = { entries: [] };
  const read = () => [...archive.entries];
  const write = (entries) => new Promise(r => setTimeout(() => { archive.entries = entries; r(); }, 30));
  const add = async (v) => { const entries = read(); entries.push(v); await write(entries); };

  await test("senza coda due scritture sovrapposte se ne mangiano una", async () => {
    archive.entries = [];
    await Promise.all([add("A"), add("B")]);
    real(archive.entries.length === 1, `voci ${archive.entries}`);
  });

  await test("in coda arrivano tutte e due, nell'ordine", async () => {
    archive.entries = [];
    await Promise.all(["A", "B", "C"].map(v => f.inQueue("test", () => add(v))));
    real(archive.entries.join("") === "ABC", `voci ${archive.entries}`);
  });

  await test("un lavoro che fallisce non ferma la coda", async () => {
    archive.entries = [];
    const broken = f.inQueue("test", async () => { throw new Error("broken"); });
    const after = f.inQueue("test", () => add("D"));
    let taken = false;
    await broken.catch(() => { taken = true; });
    await after;
    real(taken, "l'errore arriva a chi l'ha messo in coda");
    real(archive.entries.join("") === "D", `voci ${archive.entries}`);
  });

  await test("chiavi diverse non si aspettano", async () => {
    const order = [];
    const slow = f.inQueue("slow", async () => { await pause(40); order.push("slow"); });
    const fast = f.inQueue("fast", async () => { order.push("fast"); });
    await Promise.all([slow, fast]);
    real(order.join(",") === "fast,slow", order.join(","));
  });

  await test("una coda si annida in una coda di un'altra chiave", async () => {
    const outcome = await f.inQueue("outside", () => f.inQueue("inside", async () => 7));
    real(outcome === 7, `esito ${outcome}`);
  });

  /* --- la guardia sul doppio clic -------------------------------------- */

  await test("un doppio clic su un'azione che aspetta la fa partire una volta", async () => {
    let rounds = 0;
    const actions = f.protectActions({ send: async function () { rounds += 1; await pause(30); } });
    const win = {};
    actions.send.call(win);
    actions.send.call(win);
    await pause(50);
    real(rounds === 1, `giri ${rounds}`);
    await actions.send.call(win);
    real(rounds === 2, "finita la prima, il tasto torna a funzionare");
  });

  await test("mentre un'azione aspetta, i clic sulle altre della stessa finestra cadono", async () => {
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

  await test("due finestre diverse non si bloccano fra loro", async () => {
    let rounds = 0;
    const actions = f.protectActions({ send: async function () { rounds += 1; await pause(20); } });
    await Promise.all([actions.send.call({}), actions.send.call({})]);
    real(rounds === 2, `giri ${rounds}`);
  });

  await test("un'azione che non aspetta niente non tiene occupato nessuno", async () => {
    let rounds = 0;
    const actions = f.protectActions({ figure: function () { rounds += 1; return "x"; } });
    const win = {};
    const outcomes = [actions.figure.call(win), actions.figure.call(win), actions.figure.call(win)];
    real(rounds === 3 && outcomes.every(e => e === "x"), `giri ${rounds}`);
  });

  await test("un'azione che fallisce libera la finestra", async () => {
    const actions = f.protectActions({ route: async function () { throw new Error("no"); } });
    const win = {};
    await actions.route.call(win).catch(() => {});
    real(!win._actionInProgress, "la finestra resta occupata");
  });

  await test("le azioni libere non passano dalla guardia", async () => {
    const importFile = async function () {};
    const actions = f.protectActions({ import: importFile, other: async function () {} }, { free: ["import"] });
    real(actions.import === importFile, "l'azione libera e' stata avvolta");
    real(actions.other !== importFile, "l'altra non e' stata avvolta");
  });

  await test("la guardia passes event e target e il this della window", async () => {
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

  await test("quattro richieste di ridisegno fanno un ridisegno solo", async () => {
    const win = windowFake();
    const promises = [1, 2, 3, 4].map(() => f.redrawBatched(win));
    real(promises.every(p => p === promises[0]), "promesse diverse");
    real(win.drawings === 0, "ha ridisegnato subito");
    await promises[0];
    real(win.drawings === 1, `disegni ${win.drawings}`);
    real(win._keepFields === true, "il ridisegno non conserva i campi");
  });

  await test("una richiesta dopo il ridisegno ne fa un altro", async () => {
    const win = windowFake();
    await f.redrawBatched(win);
    await f.redrawBatched(win);
    real(win.drawings === 2, `disegni ${win.drawings}`);
  });

  await test("una finestra chiusa nel frattempo non si ridisegna", async () => {
    const win = windowFake();
    const waiting = f.redrawBatched(win);
    win.rendered = false;
    await waiting;
    real(win.drawings === 0, "ha ridisegnato una finestra chiusa");
    real(f.redrawBatched(win) === undefined, "chiusa, chiede lo stesso");
  });

  /* --- l'archivio della posta ------------------------------------------ */

  // Una scheda finta che aggiorna come Foundry: percorsi a punti, `-=` per
  // togliere una chiave, e il cambiamento che arriva dopo un giro dal server.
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

  await test("archiviare manda solo la voce nuova, non l'archivio", async () => {
    const a = sheetFake({ mail: { v1: entry(1), v2: entry(2) } });
    await f.archive(a, entry(3));
    real(a.updates.length === 1, `aggiornamenti ${a.updates.length}`);
    real(Object.keys(a.updates[0]).join() === "flags.cprx-agent.mail.v3", Object.keys(a.updates[0]).join());
    real(f.thread(a).map(v => v.idEntry).join() === "v1,v2,v3", "archivio sbagliato");
  });

  await test("oltre il limite cade la piu' vecchia", async () => {
    const a = sheetFake({ mail: { v1: entry(1), v2: entry(2), v3: entry(3) } });
    await f.archive(a, entry(4));
    real(f.thread(a).map(v => v.idEntry).join() === "v2,v3,v4", f.thread(a).map(v => v.idEntry).join());
  });

  await test("due voci archiviate insieme restano tutte e due", async () => {
    const a = sheetFake({});
    await Promise.all([f.archive(a, entry(1)), f.archive(a, entry(2))]);
    real(f.thread(a).length === 2, `voci ${f.thread(a).length}`);
  });

  await test("la forma vecchia si converte in un aggiornamento solo", async () => {
    const a = sheetFake({ thread: [entry(1), entry(2), entry(3), entry(4)] });
    real(await f.migrateThread(a) === true, "non convertita");
    real(a.updates.length === 1, `aggiornamenti ${a.updates.length}`);
    real(a.getFlag("cprx-agent", "thread") === undefined, "il flag vecchio resta");
    real(Object.keys(a.getFlag("cprx-agent", "mail")).join() === "v2,v3,v4", "limite non applicato");
    real(await f.migrateThread(a) === false, "convertita due volte");
  });

  await test("archiviare su una scheda vecchia la converte prima", async () => {
    const a = sheetFake({ thread: [entry(1)] });
    await f.archive(a, entry(2));
    real(a.getFlag("cprx-agent", "thread") === undefined, "il flag vecchio resta");
    real(f.thread(a).map(v => v.idEntry).join() === "v1,v2", "voci perse");
  });

  await test("togliere una chat toglie solo quelle voci", async () => {
    const a = sheetFake({ mail: { v1: entry(1), v2: { ...entry(2), type: "email" }, v3: entry(3) } });
    await f.removeFromThread(a, v => v.type === "sms");
    real(f.thread(a).map(v => v.idEntry).join() === "v2", f.thread(a).map(v => v.idEntry).join());
  });

  await test("chi non possiede la scheda non scrive", async () => {
    const a = sheetFake({});
    a.isOwner = false;
    real(await f.archive(a, entry(1)) === false, "ha scritto");
    real(a.updates.length === 0, "ha mandato un aggiornamento");
  });
  context.game = undefined;

  /* --- le finestre divise: mescola() e i parziali -------------------------- */

  const mounting = { Promise, foundry: undefined, globalThis: {} };
  vm.createContext(mounting);
  const m = vm.runInContext([constant("MODULE"), constant("PARTIALS"), "let partialsLoaded = null;",
    extract("mix"), extract("loadPartials"), "({ mix, loadPartials, PARTIALS });"].join("\n"), mounting);

  await test("l'elenco dei parziali non ha buchi", async () => {
    const holes = m.PARTIALS.length - Object.keys(m.PARTIALS).length;
    real(holes === 0, `${holes} buchi su ${m.PARTIALS.length}`);
    real(m.PARTIALS.every(p => typeof p === "string" && p.endsWith(".hbs")), "una voce non e' un percorso");
  });

  await test("un caricamento dei parziali fallito si riprova", async () => {
    let calls = 0;
    mounting.foundry = { applications: { handlebars: { loadTemplates: async () => {
      calls += 1;
      if (calls === 1) throw new Error("rete giu'");
      return [];
    } } } };
    let fallen = false;
    try { await m.loadPartials(); } catch { fallen = true; }
    real(fallen, "il primo caricamento doveva fallire");
    await m.loadPartials();
    real(calls === 2, `caricato ${calls} volte: il fallimento resta in memoria`);
    await m.loadPartials();
    real(calls === 2, "un caricamento riuscito si rifa'");
  });

  await test("mescola rifiuta un nome che la classe ha gia', anche ereditato", async () => {
    class Base { _onRender() {} }
    class Window extends Base { _mio() {} }
    let own = false, inherited = false;
    try { m.mix(Window.prototype, { _mio() {} }); } catch { own = true; }
    try { m.mix(Window.prototype, { _onRender() {} }); } catch { inherited = true; }
    real(own, "un nome della classe passa");
    real(inherited, "un nome ereditato passa e sostituisce quello di Foundry");
    m.mix(Window.prototype, { _new() { return 1; } });
    real(new Window()._new() === 1, "un nome nuovo non si monta");
  });

  console.log(failed ? `\n${failed} su ${doneCount} non passano` : `\nverifica-code: tutto a posto (${doneCount})`);
  process.exit(failed ? 1 : 0);
})();
