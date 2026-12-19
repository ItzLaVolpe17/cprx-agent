/**
 * Prova il riepilogo della sessione fuori da Foundry: che si tagli
 * sull'ora d'inizio, che una chiamata conti una volta sola anche se nel
 * filo e' una catena, che soldi e REP si leggano dalla fotografia.
 *
 * Come le altre verifiche **non ricopia niente**: `riassuntoSessione()` si
 * estrae dal modulo (`verifica-sorgente.cjs`) e si esegue quella.
 *
 *     node verifica-sessione.cjs
 */

const vm = require("vm");

const source = require("./verifica-sorgente.cjs");

function estrai(name) {
  const m = new RegExp(`^(async )?function ${name}\\(`, "m").exec(source);
  if (!m) throw new Error(`verifica-sessione: ${name}() non c'e' piu' nel modulo`);
  const end = source.indexOf("\n}\n", m.index);
  if (end < 0) throw new Error(`verifica-sessione: ${name}() non si chiude`);
  return source.slice(m.index, end + 3);
}

function costante(name) {
  const m = new RegExp(`^const ${name} = [^;]+;`, "m").exec(source);
  if (!m) throw new Error(`verifica-sessione: la costante ${name} non c'e' piu'`);
  return m[0];
}

const context = {};
vm.runInNewContext(
  [costante("TYPE"), estrai("summarySession")].join("\n")
    + "\nthis.export = { summarySession };",
  context);
const { summarySession } = context.export;

let falliti = 0;
let doneCount = 0;
function test(name, condition) {
  doneCount += 1;
  if (condition) return;
  falliti += 1;
  console.error(`FALLITO  ${name}`);
}

const START = 1_000_000;
const io = "a1";

const bank = [
  { id: "b0", when: START - 10, amount: 5000, reason: "Ieri" },
  { id: "b1", when: START + 10, amount: 600, reason: "Paga" },
  { id: "b2", when: START + 20, amount: -200, reason: "Medkit" },
  { id: "b3", when: START + 30, amount: 0, reason: "Niente" },
  { id: "b4", amount: 999, reason: "Senza ora" }
];

const thread = [
  { idEntry: "v0", type: "sms", fromActor: io, when: START - 5 },
  { idEntry: "v1", type: "sms", fromActor: io, when: START + 1 },
  { idEntry: "v1", type: "sms", fromActor: io, when: START + 1 },
  { idEntry: "v2", type: "sms", fromActor: "a2", when: START + 2 },
  { idEntry: "v3", type: "email", fromActor: "a2", when: START + 3 },
  { idEntry: "c1", type: "call", idCall: "k1", fromActor: io, when: START + 4 },
  { idEntry: "c2", type: "call", idCall: "k1", fromActor: "a2", when: START + 5, outcome: "answer" },
  { idEntry: "c3", type: "call", idCall: "k1", fromActor: io, when: START + 9, outcome: "closed" },
  { idEntry: "c4", type: "call", idCall: "k2", fromActor: "a2", when: START + 50 },
  { idEntry: "s1", type: "challenge", fromActor: "a2", when: START + 60 }
];

const r = summarySession({
  id: io, bank, thread,
  eddies: { start: 1000, ora: 1400 }, rep: { start: 3, ora: 4 }
}, START);

test("i movimenti di prima dell'inizio restano fuori", !r.movements.some(m => m.reason === "Ieri"));
test("anche quelli senza ora", !r.movements.some(m => m.reason === "Senza ora"));
test("un movimento a zero non conta", r.movements.length === 2);
test("entrate e uscite", r.income === 600 && r.outgoing === 200);
test("in ordine di tempo", r.movements[0].reason === "Paga");
test("i messaggi si dividono per verso", r.sms.sent === 1 && r.sms.received === 1);
test("la stessa voce passata due volte conta una volta", r.sms.sent === 1);
test("le mail a parte", r.mail.received === 1 && r.mail.sent === 0);
test("una chiamata e' una, non la sua catena", r.calls === 2);
test("una sfida non e' corrispondenza da contare", r.sms.received + r.mail.received === 2);
test("soldi e REP dalla fotografia", r.deltaEddies === 400 && r.deltaRep === 1);
test("e' stato attivo", r.enabled === true);

const fermo = summarySession({ id: io, bank, thread, eddies: { start: 10, ora: 10 } }, START + 1000);
test("dopo l'ultima voce non resta niente",
  fermo.movements.length === 0 && fermo.calls === 0 && fermo.sms.sent === 0);
test("soldi fermi non sono attivita'", fermo.deltaEddies === 0 && fermo.enabled === false);
test("senza fotografia la REP non si sa", fermo.deltaRep === null);

const fresh = summarySession({
  id: "a9", eddies: { start: undefined, ora: 500 }, rep: { start: null, ora: 2 }
}, START);
test("chi e' entrato nel tavolo dopo l'inizio non ha differenze inventate",
  fresh.deltaEddies === null && fresh.deltaRep === null && fresh.enabled === false);
test("e i registri mancanti non rompono niente", fresh.movements.length === 0 && fresh.calls === 0);

console.log(falliti
  ? `verifica-sessione: ${falliti} su ${doneCount} falliti`
  : `verifica-sessione: tutto a posto (${doneCount})`);
process.exit(falliti ? 1 : 0);
