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

function estrai(name) {
  const m = new RegExp(`^(export )?(async )?function ${name}\\(`, "m").exec(source);
  if (!m) throw new Error(`verifica-code: la funzione ${name} non c'e' piu'`);
  const end = source.indexOf("\n}\n", m.index);
  return source.slice(m.index, end + 3);
}

function costante(name) {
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
  [costante("CODE_JOBS"), costante("DELAY_REFRESH"), costante("MODULE"), ...NAMES.map(estrai)].join("\n") + `\n({ ${NAMES.join(", ")} });`,
  context);

let falliti = 0;
let doneCount = 0;
async function test(name, body) {
  doneCount += 1;
  try {
    await body();
    console.log(`ok   ${name}`);
  } catch (error) {
    falliti += 1;
    console.log(`NO   ${name}\n     ${error.message}`);
  }
}
function real(condition, what) {
  if (!condition) throw new Error(what);
}
const pausa = (ms) => new Promise(r => setTimeout(r, ms));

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
    const rotto = f.inQueue("test", async () => { throw new Error("rotto"); });
    const after = f.inQueue("test", () => add("D"));
    let taken = false;
    await rotto.catch(() => { taken = true; });
    await after;
    real(taken, "l'errore arriva a chi l'ha messo in coda");
    real(archive.entries.join("") === "D", `voci ${archive.entries}`);
  });

  await test("chiavi diverse non si aspettano", async () => {
    const order = [];
    const lento = f.inQueue("lenta", async () => { await pausa(40); order.push("lento"); });
    const veloce = f.inQueue("veloce", async () => { order.push("veloce"); });
    await Promise.all([lento, veloce]);
    real(order.join(",") === "veloce,lento", order.join(","));
  });

  await test("una coda si annida in una coda di un'altra chiave", async () => {
    const outcome = await f.inQueue("outside", () => f.inQueue("inside", async () => 7));
    real(outcome === 7, `esito ${outcome}`);
  });

  /* --- la guardia sul doppio clic -------------------------------------- */

  await test("un doppio clic su un'azione che aspetta la fa partire una volta", async () => {
    let giri = 0;
    const actions = f.protectActions({ send: async function () { giri += 1; await pausa(30); } });
    const win = {};
    actions.send.call(win);
    actions.send.call(win);
    await pausa(50);
    real(giri === 1, `giri ${giri}`);
    await actions.send.call(win);
    real(giri === 2, "finita la prima, il tasto torna a funzionare");
  });

  await test("mentre un'azione aspetta, i clic sulle altre della stessa finestra cadono", async () => {
    const done = [];
    const actions = f.protectActions({
      pay: async function () { await pausa(30); done.push("pay"); },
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
    let giri = 0;
    const actions = f.protectActions({ send: async function () { giri += 1; await pausa(20); } });
    await Promise.all([actions.send.call({}), actions.send.call({})]);
    real(giri === 2, `giri ${giri}`);
  });

  await test("un'azione che non aspetta niente non tiene occupato nessuno", async () => {
    let giri = 0;
    const actions = f.protectActions({ figure: function () { giri += 1; return "x"; } });
    const win = {};
    const esiti = [actions.figure.call(win), actions.figure.call(win), actions.figure.call(win)];
    real(giri === 3 && esiti.every(e => e === "x"), `giri ${giri}`);
  });

  await test("un'azione che fallisce libera la finestra", async () => {
    const actions = f.protectActions({ route: async function () { throw new Error("no"); } });
    const win = {};
    await actions.route.call(win).catch(() => {});
    real(!win._actionInProgress, "la finestra resta occupata");
  });

  await test("le azioni libere non passano dalla guardia", async () => {
    const importFile = async function () {};
    const actions = f.protectActions({ import: importFile, altra: async function () {} }, { free: ["import"] });
    real(actions.import === importFile, "l'azione libera e' stata avvolta");
    real(actions.altra !== importFile, "l'altra non e' stata avvolta");
  });

  await test("la guardia passes event e target e il this della window", async () => {
    let seen = null;
    const actions = f.protectActions({ touch: function (e, t) { seen = [this, e, t]; } });
    const win = {};
    actions.touch.call(win, "event", "target");
    real(seen[0] === win && seen[1] === "event" && seen[2] === "target", "argomenti persi");
  });

  /* --- i ridisegni raccolti ------------------------------------------- */

  function windowFinta() {
    return { rendered: true, disegni: 0, render() { this.disegni += 1; return this.disegni; } };
  }

  await test("quattro richieste di ridisegno fanno un ridisegno solo", async () => {
    const win = windowFinta();
    const promesse = [1, 2, 3, 4].map(() => f.redrawBatched(win));
    real(promesse.every(p => p === promesse[0]), "promesse diverse");
    real(win.disegni === 0, "ha ridisegnato subito");
    await promesse[0];
    real(win.disegni === 1, `disegni ${win.disegni}`);
    real(win._keepFields === true, "il ridisegno non conserva i campi");
  });

  await test("una richiesta dopo il ridisegno ne fa un altro", async () => {
    const win = windowFinta();
    await f.redrawBatched(win);
    await f.redrawBatched(win);
    real(win.disegni === 2, `disegni ${win.disegni}`);
  });

  await test("una finestra chiusa nel frattempo non si ridisegna", async () => {
    const win = windowFinta();
    const waiting = f.redrawBatched(win);
    win.rendered = false;
    await waiting;
    real(win.disegni === 0, "ha ridisegnato una finestra chiusa");
    real(f.redrawBatched(win) === undefined, "chiusa, chiede lo stesso");
  });

  /* --- l'archivio della posta ------------------------------------------ */

  // Una scheda finta che aggiorna come Foundry: percorsi a punti, `-=` per
  // togliere una chiave, e il cambiamento che arriva dopo un giro dal server.
  function sheetFinta(flag = {}, delay = 15) {
    const a = {
      id: "A1", isOwner: true, aggiornamenti: [],
      flags: { "cprx-agent": structuredClone(flag) },
      getFlag(_m, k) { return this.flags["cprx-agent"][k]; },
      async update(changes) {
        this.aggiornamenti.push(changes);
        await pausa(delay);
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
    const a = sheetFinta({ mail: { v1: entry(1), v2: entry(2) } });
    await f.archive(a, entry(3));
    real(a.aggiornamenti.length === 1, `aggiornamenti ${a.aggiornamenti.length}`);
    real(Object.keys(a.aggiornamenti[0]).join() === "flags.cprx-agent.mail.v3", Object.keys(a.aggiornamenti[0]).join());
    real(f.thread(a).map(v => v.idEntry).join() === "v1,v2,v3", "archivio sbagliato");
  });

  await test("oltre il limite cade la piu' vecchia", async () => {
    const a = sheetFinta({ mail: { v1: entry(1), v2: entry(2), v3: entry(3) } });
    await f.archive(a, entry(4));
    real(f.thread(a).map(v => v.idEntry).join() === "v2,v3,v4", f.thread(a).map(v => v.idEntry).join());
  });

  await test("due voci archiviate insieme restano tutte e due", async () => {
    const a = sheetFinta({});
    await Promise.all([f.archive(a, entry(1)), f.archive(a, entry(2))]);
    real(f.thread(a).length === 2, `voci ${f.thread(a).length}`);
  });

  await test("la forma vecchia si converte in un aggiornamento solo", async () => {
    const a = sheetFinta({ thread: [entry(1), entry(2), entry(3), entry(4)] });
    real(await f.migrateThread(a) === true, "non convertita");
    real(a.aggiornamenti.length === 1, `aggiornamenti ${a.aggiornamenti.length}`);
    real(a.getFlag("cprx-agent", "thread") === undefined, "il flag vecchio resta");
    real(Object.keys(a.getFlag("cprx-agent", "mail")).join() === "v2,v3,v4", "limite non applicato");
    real(await f.migrateThread(a) === false, "convertita due volte");
  });

  await test("archiviare su una scheda vecchia la converte prima", async () => {
    const a = sheetFinta({ thread: [entry(1)] });
    await f.archive(a, entry(2));
    real(a.getFlag("cprx-agent", "thread") === undefined, "il flag vecchio resta");
    real(f.thread(a).map(v => v.idEntry).join() === "v1,v2", "voci perse");
  });

  await test("togliere una chat toglie solo quelle voci", async () => {
    const a = sheetFinta({ mail: { v1: entry(1), v2: { ...entry(2), type: "email" }, v3: entry(3) } });
    await f.removeFromThread(a, v => v.type === "sms");
    real(f.thread(a).map(v => v.idEntry).join() === "v2", f.thread(a).map(v => v.idEntry).join());
  });

  await test("chi non possiede la scheda non scrive", async () => {
    const a = sheetFinta({});
    a.isOwner = false;
    real(await f.archive(a, entry(1)) === false, "ha scritto");
    real(a.aggiornamenti.length === 0, "ha mandato un aggiornamento");
  });
  context.game = undefined;

  /* --- le finestre divise: mescola() e i parziali -------------------------- */

  const montaggio = { Promise, foundry: undefined, globalThis: {} };
  vm.createContext(montaggio);
  const m = vm.runInContext([costante("MODULE"), costante("PARTIALS"), "let partialsLoaded = null;",
    estrai("mix"), estrai("loadPartials"), "({ mix, loadPartials, PARTIALS });"].join("\n"), montaggio);

  await test("l'elenco dei parziali non ha buchi", async () => {
    const buchi = m.PARTIALS.length - Object.keys(m.PARTIALS).length;
    real(buchi === 0, `${buchi} buchi su ${m.PARTIALS.length}`);
    real(m.PARTIALS.every(p => typeof p === "string" && p.endsWith(".hbs")), "una voce non e' un percorso");
  });

  await test("un caricamento dei parziali fallito si riprova", async () => {
    let calls = 0;
    montaggio.foundry = { applications: { handlebars: { loadTemplates: async () => {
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
    let proprio = false, ereditato = false;
    try { m.mix(Window.prototype, { _mio() {} }); } catch { proprio = true; }
    try { m.mix(Window.prototype, { _onRender() {} }); } catch { ereditato = true; }
    real(proprio, "un nome della classe passa");
    real(ereditato, "un nome ereditato passa e sostituisce quello di Foundry");
    m.mix(Window.prototype, { _new() { return 1; } });
    real(new Window()._new() === 1, "un nome nuovo non si monta");
  });

  console.log(falliti ? `\n${falliti} su ${doneCount} non passano` : `\nverifica-code: tutto a posto (${doneCount})`);
  process.exit(falliti ? 1 : 0);
})();
