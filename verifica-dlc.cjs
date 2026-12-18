/**
 * Prova le App del DLC riempite nella 0.19.0 fuori da Foundry: le offerte
 * di HusTool, la CitiNet di Alex, le ricerche recenti, il registro di Big
 * IAAA, le coperture di 4Tify e la scala dei VD.
 *
 * Come le altre verifiche **non ricopia niente**: le funzioni si estraggono
 * dal modulo (`verifica-sorgente.cjs`) e si eseguono quelle.
 *
 *     node verifica-dlc.cjs
 */

const fs = require("fs");
const path = require("path");
const vm = require("vm");

const sorgente = require("./verifica-sorgente.cjs");

function estrai(nome) {
  const m = new RegExp(`^(async )?function ${nome}\\(`, "m").exec(sorgente);
  if (!m) throw new Error(`verifica-dlc: ${nome}() non c'e' piu' nel modulo`);
  const fine = sorgente.indexOf("\n}\n", m.index);
  if (fine < 0) throw new Error(`verifica-dlc: ${nome}() non si chiude`);
  return sorgente.slice(m.index, fine + 3);
}

function costante(nome) {
  const m = new RegExp(`^const ${nome} = [^;]+;`, "m").exec(sorgente);
  if (!m) throw new Error(`verifica-dlc: la costante ${nome} non c'e' piu'`);
  return m[0];
}

const NOMI = ["offerteHustool", "giroHustool", "aggiungiHustool", "cercaCitinet", "aggiungiRecente", "telemetriaIaaa"];
const COSTANTI = ["HUSTOOL_LAVORETTI", "HUSTOOL_STORICO", "HUSTOOL_OFFERTE", "COPERTURE", "ALEX_RECENTI", "VD_LIVELLI"];

const contesto = {};
vm.runInNewContext(
  [...COSTANTI.map(costante), ...NOMI.map(estrai)].join("\n")
    + `\nthis.esporta = { ${[...NOMI, ...COSTANTI].join(", ")} };`,
  contesto);
const {
  offerteHustool, giroHustool, aggiungiHustool, cercaCitinet, aggiungiRecente, telemetriaIaaa,
  HUSTOOL_LAVORETTI, HUSTOOL_STORICO, HUSTOOL_OFFERTE, COPERTURE, ALEX_RECENTI, VD_LIVELLI
} = contesto.esporta;

let falliti = 0;
let fatti = 0;
function prova(nome, condizione) {
  fatti += 1;
  if (condizione) return;
  falliti += 1;
  console.error(`FALLITO  ${nome}`);
}

/* --- HusTool: tre offerte, sempre le stesse finche' non ne prendi una ---- */

const prime = offerteHustool("attoreA", 0);
prova("tre offerte", prime.length === HUSTOOL_OFFERTE && HUSTOOL_OFFERTE === 3);
prova("offerte tutte diverse", new Set(prime).size === prime.length);
prova("offerte tutte dall'elenco chiuso", prime.every(k => HUSTOOL_LAVORETTI.includes(k)));
prova("stesso seme, stesse offerte",
  JSON.stringify(offerteHustool("attoreA", 0)) === JSON.stringify(prime));

// Su cento lavoretti di fila le offerte devono girare: un elenco che non
// cambia mai sarebbe un tasto con tre scritte sopra.
const viste = new Set();
let cambiate = 0;
let prima = prime;
for (let n = 1; n <= 100; n++) {
  const ora = offerteHustool("attoreA", n);
  if (JSON.stringify(ora) !== JSON.stringify(prima)) cambiate += 1;
  ora.forEach(k => viste.add(k));
  prova(`offerte valide al lavoretto ${n}`,
    ora.length === 3 && new Set(ora).size === 3 && ora.every(k => HUSTOOL_LAVORETTI.includes(k)));
  prima = ora;
}
prova("le offerte cambiano prendendone una", cambiate >= 90);
prova("in cento lavoretti esce tutto l'elenco", viste.size === HUSTOOL_LAVORETTI.length);
prova("due personaggi non hanno le stesse offerte in tutto",
  [0, 1, 2, 3, 4].some(n => JSON.stringify(offerteHustool("attoreA", n)) !== JSON.stringify(offerteHustool("attoreB", n))));

// Lo storico si ferma a HUSTOOL_STORICO: prima le offerte nascevano dalla
// sua lunghezza, e da li' in poi restavano le stesse per sempre.
let storico = [];
let giriFermi = 0;
let precedenti = offerteHustool("attoreA", giroHustool(storico));
for (let n = 1; n <= HUSTOOL_STORICO + 40; n++) {
  storico = aggiungiHustool(storico, { id: `l${n}`, esito: "bene" });
  const ora = offerteHustool("attoreA", giroHustool(storico));
  if (n > HUSTOOL_STORICO && JSON.stringify(ora) === JSON.stringify(precedenti)) giriFermi += 1;
  precedenti = ora;
}
prova("lo storico resta a HUSTOOL_STORICO", storico.length === HUSTOOL_STORICO);
prova("a storico pieno le offerte girano ancora", giriFermi <= 8);
prova("il giro e' lo stesso a ogni ridisegno",
  giroHustool(storico) === giroHustool([...storico]));

// Un guaio non ancora sistemato dal master non esce dallo storico.
storico = aggiungiHustool([], { id: "g1", esito: "guai" });
storico = aggiungiHustool(storico, { id: "g2", esito: "guai", gestito: true });
for (let n = 1; n <= HUSTOOL_STORICO + 5; n++) storico = aggiungiHustool(storico, { id: `b${n}`, esito: "bene" });
prova("il guaio aperto resta nello storico", storico.some(v => v.id === "g1"));
prova("il guaio gia' sistemato cade come gli altri", !storico.some(v => v.id === "g2"));
prova("il guaio aperto non allunga lo storico di piu' di se stesso", storico.length === HUSTOOL_STORICO + 1);

/* --- Alex: la CitiNet locale --------------------------------------------- */

const db = [
  { nome: "Afterlife", testo: "Il bar dei solitari", categoria: "locali", zona: "Watson" },
  { nome: "Ospedale", testo: "Pronto soccorso", categoria: "servizi", zona: "Heywood" },
  { nome: "Kabuki", testo: "Mercato", categoria: "zone", zona: "Watson" }
];
const garden = [{ autore: "Zero", testo: "Stanotte Watson e' blindata", numero: "555-0001" }];
const calendario = [{ titolo: "Concerto a Watson", giorno: "2045-01-10", testo: "" }];

let r = cercaCitinet({ testo: "watson", db, garden, calendario });
prova("Alex cerca nelle tre fonti",
  r.filter(x => x.fonte === "db").length === 2
  && r.filter(x => x.fonte === "garden").length === 1
  && r.filter(x => x.fonte === "calendario").length === 1);
prova("Alex non distingue le maiuscole", cercaCitinet({ testo: "AFTERLIFE", db }).length === 1);
prova("senza ricerca e senza categoria non trova niente",
  cercaCitinet({ testo: "  ", db, garden, calendario }).length === 0);
r = cercaCitinet({ categoria: "locali", db, garden, calendario });
prova("la categoria filtra solo il Database Urbano",
  r.length === 1 && r[0].fonte === "db" && r[0].voce.nome === "Afterlife");
prova("categoria e testo insieme",
  cercaCitinet({ testo: "kabuki", categoria: "locali", db }).length === 0);
prova("Alex non cerca nel numero di chi ha scritto su Garden",
  cercaCitinet({ testo: "555-0001", garden }).length === 0);

/* --- Alex: le ricerche recenti ------------------------------------------- */

let rec = aggiungiRecente([], "afterlife", 10);
rec = aggiungiRecente(rec, "kabuki", 20);
rec = aggiungiRecente(rec, "AFTERLIFE", 30);
prova("la ricerca ripetuta torna in cima e non si raddoppia",
  rec.length === 2 && rec[0].testo === "AFTERLIFE" && rec[0].mondo === 30);
prova("una ricerca vuota non si segna", aggiungiRecente(rec, "   ", 40).length === 2);
for (let n = 0; n < 20; n++) rec = aggiungiRecente(rec, `r${n}`, n);
prova("le recenti si fermano al tetto", rec.length === ALEX_RECENTI && rec[0].testo === "r19");
prova("un flag rovinato non rompe niente", aggiungiRecente("x", "a", 1).length === 1);

/* --- Big IAAA: il registro ----------------------------------------------- */

const righe = telemetriaIaaa({ ricerche: [{ testo: "afterlife", mondo: 5 }], contatti: 4, mail: 2, post: 1, gps: false });
prova("una riga per ricerca, poi rubrica, posta, Garden e GPS",
  righe.map(x => x.tipo).join(",") === "ricerca,rubrica,posta,garden,gpsSpento");
prova("i conti passano come sono",
  righe.find(x => x.tipo === "rubrica").n === 4 && righe.find(x => x.tipo === "posta").n === 2);
prova("GPS acceso", telemetriaIaaa({ gps: true }).some(x => x.tipo === "gps"));

/* --- 4Tify: le coperture del Manuale Base -------------------------------- */

// La tabella degli esempi, coi PF: se qualcuno ritocca un numero, se ne
// accorge qui.
const ATTESI = {
  albero: "20", bancone: "20", motore: "50", container: "25", dataterm: "25",
  divano: "15", finestrino: "15/30", frigorifero: "25", guardaroba: "5", idrante: "50",
  macigno: "40", muro: "15", lampione: "25", capanna: "20", caveau: "50",
  portalegno: "5", portametallo: "20", portiera: "25", statua: "20", tavolo: "5",
  vetrata: "30", parlatorio: "15"
};
prova("ventidue coperture", COPERTURE.length === Object.keys(ATTESI).length);
prova("chiavi senza doppioni", new Set(COPERTURE.map(c => c.chiave)).size === COPERTURE.length);
for (const c of COPERTURE) prova(`PF della copertura ${c.chiave}`, ATTESI[c.chiave] === c.pf);
prova("nessuna copertura a zero PF", COPERTURE.every(c => !/^0/.test(c.pf)));

/* --- la scala dei VD ----------------------------------------------------- */

prova("i sette VD del manuale",
  VD_LIVELLI.map(l => l.vd).join(",") === "9,13,15,17,21,24,29");

/* --- i testi ci sono, in tutte e due le lingue --------------------------- */

for (const file of ["lang/it.json", "lang/en.json"]) {
  const lingua = JSON.parse(fs.readFileSync(path.join(__dirname, file), "utf8"));
  for (const c of COPERTURE) prova(`${file}: CPRX.Cover_${c.chiave}`, !!lingua[`CPRX.Cover_${c.chiave}`]);
  for (const k of HUSTOOL_LAVORETTI) prova(`${file}: CPRX.HusJob_${k}`, !!lingua[`CPRX.HusJob_${k}`]);
  for (const l of VD_LIVELLI) prova(`${file}: ${l.chiave}`, !!lingua[l.chiave]);
  for (const e of ["bene", "male", "guai"]) prova(`${file}: CPRX.HusPhrase_${e}`, !!lingua[`CPRX.HusPhrase_${e}`]);
  for (const t of ["ricerca", "rubrica", "posta", "garden", "gps", "gpsSpento"]) {
    prova(`${file}: CPRX.IaaaTelemetry_${t}`, !!lingua[`CPRX.IaaaTelemetry_${t}`]);
  }
}

if (falliti) {
  console.error(`verifica-dlc: ${falliti} su ${fatti} prove fallite`);
  process.exit(1);
}
console.log(`verifica-dlc: ${fatti} prove passate`);
