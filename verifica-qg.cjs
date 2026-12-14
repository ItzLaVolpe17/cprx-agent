/**
 * Prova il Quartier Generale fuori da Foundry, contro le regole del DLC
 * «Non c'e' Posto Come Casa»: i PMQG della squadra, le dodici migliorie da
 * 40 con un potenziamento (la Riduzione per letto, il Sostegno fino a
 * dieci), i punti che non tornano, la Postazione di Lavoro, l'affitto una
 * categoria piu' in basso e i livelli del Sostegno che si rimpiazzano.
 *
 * Come le altre verifiche **non ricopia niente**: le funzioni si estraggono
 * da `agent.js` e si esegue quelle.
 *
 *     node verifica-qg.cjs
 */

const fs = require("fs");
const path = require("path");
const vm = require("vm");

const sorgente = fs.readFileSync(path.join(__dirname, "scripts/agent.js"), "utf8");

function estrai(nome) {
  const m = new RegExp(`^(async )?function ${nome}\\(`, "m").exec(sorgente);
  if (!m) throw new Error(`verifica-qg: ${nome}() non c'e' piu' in agent.js`);
  const fine = sorgente.indexOf("\n}\n", m.index);
  if (fine < 0) throw new Error(`verifica-qg: ${nome}() non si chiude`);
  return sorgente.slice(m.index, fine + 3);
}

function costante(nome) {
  const m = new RegExp(`^const ${nome} = [^;]+;`, "m").exec(sorgente);
  if (!m) throw new Error(`verifica-qg: la costante ${nome} non c'e' piu'`);
  return m[0];
}

const COSTANTI = ["QG_COSTO", "QG_MIGLIORIE", "QG_SOSTEGNO_SOSTITUISCE", "QG_CAPSULA",
  "QG_REGISTRO_MASSIMO"];
const FUNZIONI = ["pulisciQg", "potenziamentiMassimi", "bonusSostegno", "canoneRidotto", "opQg"];

const contesto = {};
vm.runInNewContext(
  [...COSTANTI.map(costante), ...FUNZIONI.map(estrai)].join("\n")
    + `\nthis.esporta = { ${[...COSTANTI, ...FUNZIONI].join(", ")} };`,
  contesto);
const { QG_COSTO, QG_MIGLIORIE, pulisciQg, bonusSostegno, canoneRidotto, opQg } = contesto.esporta;

let falliti = 0;
let fatti = 0;
function prova(nome, condizione) {
  fatti += 1;
  if (condizione) return;
  falliti += 1;
  console.error(`FALLITO  ${nome}`);
}
const ora = { quando: 1, mondo: 1 };

/* --- il catalogo ------------------------------------------------------- */

prova("dodici migliorie", Object.keys(QG_MIGLIORIE).length === 12);
prova("costano 40", QG_COSTO === 40);
prova("l'orto della prima versione non c'e' piu'", !QG_MIGLIORIE.orto);

/* --- i punti ----------------------------------------------------------- */

let qg = pulisciQg({});
prova("un QG nuovo parte acceso, con accesso, senza punti",
  qg.attivo && qg.accesso && qg.pmqg === 0 && Object.keys(qg.migliorie).length === 0);
qg = opQg(qg, { azione: "punti", delta: 40, motivo: "prima missione", ora }).qg;
prova("il master da' 40 PMQG", qg.pmqg === 40 && qg.registro.at(-1).delta === 40);
prova("i punti non scendono sotto zero",
  opQg(qg, { azione: "punti", delta: -100, ora }).qg.pmqg === 0);
prova("zero punti non e' un ordine", opQg(qg, { azione: "punti", delta: 0 }).errore === "niente");

/* --- comprare e potenziare --------------------------------------------- */

let r = opQg(qg, { azione: "compra", chiave: "autorimessa", ora });
prova("si compra una miglioria", !r.errore && "autorimessa" in r.qg.migliorie && r.qg.pmqg === 0);
qg = r.qg;
prova("senza punti non si compra", opQg(qg, { azione: "compra", chiave: "studio" }).errore === "punti");
qg = opQg(qg, { azione: "punti", delta: 200, ora }).qg;
prova("una miglioria si compra una volta sola",
  opQg(qg, { azione: "compra", chiave: "autorimessa" }).errore === "gia");
prova("non si potenzia quello che non c'e'",
  opQg(qg, { azione: "potenzia", chiave: "studio" }).errore === "nonCostruita");
qg = opQg(qg, { azione: "potenzia", chiave: "autorimessa", ora }).qg;
prova("un potenziamento costa 40", qg.pmqg === 160 && qg.migliorie.autorimessa === 1);
prova("di solito un potenziamento solo",
  opQg(qg, { azione: "potenzia", chiave: "autorimessa" }).errore === "massimo");
prova("una chiave inventata non passa", opQg(qg, { azione: "compra", chiave: "orto" }).errore === "chiave");

/* --- Sostegno Morale e Riduzione --------------------------------------- */

let ricco = pulisciQg({ pmqg: 2000, letti: 2 });
ricco = opQg(ricco, { azione: "compra", chiave: "sostegno", ora }).qg;
for (let i = 0; i < 10; i++) ricco = opQg(ricco, { azione: "potenzia", chiave: "sostegno", ora }).qg;
prova("il Sostegno Morale arriva a dieci", ricco.migliorie.sostegno === 10);
prova("e non oltre", opQg(ricco, { azione: "potenzia", chiave: "sostegno" }).errore === "massimo");
ricco = opQg(ricco, { azione: "compra", chiave: "riduzione", ora }).qg;
ricco = opQg(ricco, { azione: "potenzia", chiave: "riduzione", ora }).qg;
ricco = opQg(ricco, { azione: "potenzia", chiave: "riduzione", ora }).qg;
prova("la Riduzione prende un letto per potenziamento fino al doppio dei letti",
  ricco.migliorie.riduzione === 2
  && opQg(ricco, { azione: "potenzia", chiave: "riduzione" }).errore === "massimo");
prova("meno letti tagliano i potenziamenti della Riduzione",
  opQg(ricco, { azione: "dati", letti: 1 }).qg.migliorie.riduzione === 1);

prova("Sostegno a 5: il 4 rimpiazza l'1",
  JSON.stringify(bonusSostegno(5)) === JSON.stringify([2, 3, 4, 5]));
prova("Sostegno a 9: restano 2 3 5 7 8 9",
  JSON.stringify(bonusSostegno(9)) === JSON.stringify([2, 3, 5, 7, 8, 9]));
prova("Sostegno a 0: niente", bonusSostegno(0).length === 0);

/* --- togliere: i punti non tornano ------------------------------------- */

r = opQg(qg, { azione: "togli", chiave: "autorimessa", ora });
prova("togliere una miglioria non rimborsa", !("autorimessa" in r.qg.migliorie) && r.qg.pmqg === qg.pmqg);
prova("si toglie solo quello che c'e'", opQg(r.qg, { azione: "togli", chiave: "autorimessa" }).errore === "nonCostruita");
prova("togliere un potenziamento non rimborsa",
  opQg(qg, { azione: "depotenzia", chiave: "autorimessa", ora }).qg.pmqg === qg.pmqg);

/* --- la Postazione di Lavoro ------------------------------------------- */

let corp = pulisciQg({ pmqg: 200 });
corp = opQg(corp, { azione: "compra", chiave: "postazione", ora }).qg;
corp = opQg(corp, { azione: "togli", chiave: "postazione", ora }).qg;
prova("persa la Postazione, il QG lo sa", corp.postazionePersa);
r = opQg(corp, { azione: "compra", chiave: "studio", ora });
prova("spendere in altro si puo', ma il membro se ne va",
  !r.errore && r.avviso === "postazione" && !r.qg.postazionePersa
  && r.qg.registro.some(x => x.tipo === "postazioneVia"));
r = opQg(corp, { azione: "compra", chiave: "postazione", ora });
prova("ricostruirla chiude la questione senza avviso", !r.errore && !r.avviso && !r.qg.postazionePersa);

/* --- l'affitto una categoria piu' in basso ----------------------------- */

const tabella = {
  cubicolo: { canone: 200 }, conapt: { canone: 1000 },
  conaptCorp: { canone: 2000, corporativo: true }, villa: { canone: 5000, corporativo: true },
  strada: { canone: 0 }, loft: { canone: 3000, homebrew: true }
};
prova("il conapt scende al cubicolo", canoneRidotto(1000, tabella) === 200);
prova("il piu' economico scende a 100", canoneRidotto(200, tabella) === 100);
prova("sotto 100 resta com'e'", canoneRidotto(80, tabella) === 80);
prova("chi non paga non scende", canoneRidotto(0, tabella) === 0);
prova("gli alloggi della Corp si saltano", canoneRidotto(3000, tabella) === 1000);

/* --- ripulire ---------------------------------------------------------- */

const sporco = pulisciQg({ pmqg: "12.7", migliorie: { orto: 0, studio: 9, sostegno: -3 }, letti: 0 });
prova("pulisciQg toglie l'orto, taglia i potenziamenti, tiene almeno un letto",
  sporco.pmqg === 12 && !("orto" in sporco.migliorie) && sporco.migliorie.studio === 1
  && sporco.migliorie.sostegno === 0 && sporco.letti === 1);
prova("senza accesso il QG lo ricorda",
  opQg(qg, { azione: "accesso", valore: false, ora }).qg.accesso === false);

if (falliti) {
  console.error(`verifica-qg: ${falliti} su ${fatti} falliti`);
  process.exit(1);
}
console.log(`verifica-qg: tutto a posto (${fatti})`);
