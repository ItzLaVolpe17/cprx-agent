/**
 * Prova il Quartier Generale fuori da Foundry, contro le regole del DLC
 * «Non c'e' Posto Come Casa»: i PMQG della squadra, le dodici migliorie da
 * 40 con un potenziamento (la Riduzione per letto, il Sostegno fino a
 * dieci), i punti che non tornano, la Postazione di Lavoro, l'affitto una
 * categoria piu' in basso e i livelli del Sostegno che si rimpiazzano.
 *
 * Come le altre verifiche **non ricopia niente**: le funzioni si estraggono
 * dal modulo (`verifica-sorgente.cjs`) e si esegue quelle.
 *
 *     node verifica-qg.cjs
 */

const vm = require("vm");

const source = require("./verifica-sorgente.cjs");

function estrai(name) {
  const m = new RegExp(`^(async )?function ${name}\\(`, "m").exec(source);
  if (!m) throw new Error(`verifica-qg: ${name}() non c'e' piu' nel modulo`);
  const end = source.indexOf("\n}\n", m.index);
  if (end < 0) throw new Error(`verifica-qg: ${name}() non si chiude`);
  return source.slice(m.index, end + 3);
}

function costante(name) {
  const m = new RegExp(`^const ${name} = [^;]+;`, "m").exec(source);
  if (!m) throw new Error(`verifica-qg: la costante ${name} non c'e' piu'`);
  return m[0];
}

const COSTANTI = ["HQ_COST", "HQ_UPGRADES", "HQ_MORALE_SOSTITUISCE", "HQ_CAPSULE",
  "HQ_LOG_MAX"];
const FUNZIONI = ["cleanHq", "boostsMax", "bonusMorale", "feeRidotto", "opHq"];

const context = {};
vm.runInNewContext(
  [...COSTANTI.map(costante), ...FUNZIONI.map(estrai)].join("\n")
    + `\nthis.export = { ${[...COSTANTI, ...FUNZIONI].join(", ")} };`,
  context);
const { HQ_COST, HQ_UPGRADES, cleanHq, bonusMorale, feeRidotto, opHq } = context.export;

let falliti = 0;
let doneCount = 0;
function test(name, condition) {
  doneCount += 1;
  if (condition) return;
  falliti += 1;
  console.error(`FALLITO  ${name}`);
}
const ora = { when: 1, world: 1 };

/* --- il catalogo ------------------------------------------------------- */

test("dodici migliorie", Object.keys(HQ_UPGRADES).length === 12);
test("costano 40", HQ_COST === 40);
test("l'orto della prima versione non c'e' piu'", !HQ_UPGRADES.orto);

/* --- i punti ----------------------------------------------------------- */

let qg = cleanHq({});
test("un QG nuovo parte acceso, con accesso, senza punti",
  qg.enabled && qg.access && qg.pmqg === 0 && Object.keys(qg.upgrades).length === 0);
qg = opHq(qg, { action: "points", delta: 40, reason: "prima missione", ora }).hq;
test("il master da' 40 PMQG", qg.pmqg === 40 && qg.log.at(-1).delta === 40);
test("i punti non scendono sotto zero",
  opHq(qg, { action: "points", delta: -100, ora }).hq.pmqg === 0);
test("zero punti non e' un ordine", opHq(qg, { action: "points", delta: 0 }).error === "nothing");

/* --- comprare e potenziare --------------------------------------------- */

let r = opHq(qg, { action: "buy", key: "autorimessa", ora });
test("si compra una miglioria", !r.error && "autorimessa" in r.hq.upgrades && r.hq.pmqg === 0);
qg = r.hq;
test("senza punti non si compra", opHq(qg, { action: "buy", key: "studio" }).error === "points");
qg = opHq(qg, { action: "points", delta: 200, ora }).hq;
test("una miglioria si compra una volta sola",
  opHq(qg, { action: "buy", key: "autorimessa" }).error === "gia");
test("non si potenzia quello che non c'e'",
  opHq(qg, { action: "upgrade", key: "studio" }).error === "notBuilt");
qg = opHq(qg, { action: "upgrade", key: "autorimessa", ora }).hq;
test("un potenziamento costa 40", qg.pmqg === 160 && qg.upgrades.autorimessa === 1);
test("di solito un potenziamento solo",
  opHq(qg, { action: "upgrade", key: "autorimessa" }).error === "max");
test("una chiave inventata non passa", opHq(qg, { action: "buy", key: "orto" }).error === "key");

/* --- Sostegno Morale e Riduzione --------------------------------------- */

let ricco = cleanHq({ pmqg: 2000, beds: 2 });
ricco = opHq(ricco, { action: "buy", key: "morale", ora }).hq;
for (let i = 0; i < 10; i++) ricco = opHq(ricco, { action: "upgrade", key: "morale", ora }).hq;
test("il Sostegno Morale arriva a dieci", ricco.upgrades.morale === 10);
test("e non oltre", opHq(ricco, { action: "upgrade", key: "morale" }).error === "max");
ricco = opHq(ricco, { action: "buy", key: "reduction", ora }).hq;
ricco = opHq(ricco, { action: "upgrade", key: "reduction", ora }).hq;
ricco = opHq(ricco, { action: "upgrade", key: "reduction", ora }).hq;
test("la Riduzione prende un letto per potenziamento fino al doppio dei letti",
  ricco.upgrades.reduction === 2
  && opHq(ricco, { action: "upgrade", key: "reduction" }).error === "max");
test("meno letti tagliano i potenziamenti della Riduzione",
  opHq(ricco, { action: "data", beds: 1 }).hq.upgrades.reduction === 1);

test("Sostegno a 5: il 4 rimpiazza l'1",
  JSON.stringify(bonusMorale(5)) === JSON.stringify([2, 3, 4, 5]));
test("Sostegno a 9: restano 2 3 5 7 8 9",
  JSON.stringify(bonusMorale(9)) === JSON.stringify([2, 3, 5, 7, 8, 9]));
test("Sostegno a 0: niente", bonusMorale(0).length === 0);

/* --- togliere: i punti non tornano ------------------------------------- */

r = opHq(qg, { action: "remove", key: "autorimessa", ora });
test("togliere una miglioria non rimborsa", !("autorimessa" in r.hq.upgrades) && r.hq.pmqg === qg.pmqg);
test("si toglie solo quello che c'e'", opHq(r.hq, { action: "remove", key: "autorimessa" }).error === "notBuilt");
test("togliere un potenziamento non rimborsa",
  opHq(qg, { action: "downgrade", key: "autorimessa", ora }).hq.pmqg === qg.pmqg);

/* --- la Postazione di Lavoro ------------------------------------------- */

let corp = cleanHq({ pmqg: 200 });
corp = opHq(corp, { action: "buy", key: "workstation", ora }).hq;
corp = opHq(corp, { action: "remove", key: "workstation", ora }).hq;
test("persa la Postazione, il QG lo sa", corp.workstationMissed);
r = opHq(corp, { action: "buy", key: "studio", ora });
test("spendere in altro si puo', ma il membro se ne va",
  !r.error && r.notice === "workstation" && !r.hq.workstationMissed
  && r.hq.log.some(x => x.type === "workstationAway"));
r = opHq(corp, { action: "buy", key: "workstation", ora });
test("ricostruirla chiude la questione senza avviso", !r.error && !r.notice && !r.hq.workstationMissed);

/* --- l'affitto una categoria piu' in basso ----------------------------- */

const table = {
  cubicle: { fee: 200 }, conapt: { fee: 1000 },
  conaptCorp: { fee: 2000, corporate: true }, villa: { fee: 5000, corporate: true },
  street: { fee: 0 }, loft: { fee: 3000, homebrew: true }
};
test("il conapt scende al cubicolo", feeRidotto(1000, table) === 200);
test("il piu' economico scende a 100", feeRidotto(200, table) === 100);
test("sotto 100 resta com'e'", feeRidotto(80, table) === 80);
test("chi non paga non scende", feeRidotto(0, table) === 0);
test("gli alloggi della Corp si saltano", feeRidotto(3000, table) === 1000);

/* --- ripulire ---------------------------------------------------------- */

const sporco = cleanHq({ pmqg: "12.7", upgrades: { orto: 0, studio: 9, morale: -3 }, beds: 0 });
test("pulisciQg toglie l'orto, taglia i potenziamenti, tiene almeno un letto",
  sporco.pmqg === 12 && !("orto" in sporco.upgrades) && sporco.upgrades.studio === 1
  && sporco.upgrades.morale === 0 && sporco.beds === 1);
test("senza accesso il QG lo ricorda",
  opHq(qg, { action: "access", value: false, ora }).hq.access === false);

if (falliti) {
  console.error(`verifica-qg: ${falliti} su ${doneCount} falliti`);
  process.exit(1);
}
console.log(`verifica-qg: tutto a posto (${doneCount})`);
