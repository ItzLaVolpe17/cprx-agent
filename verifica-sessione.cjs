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

const sorgente = require("./verifica-sorgente.cjs");

function estrai(nome) {
  const m = new RegExp(`^(async )?function ${nome}\\(`, "m").exec(sorgente);
  if (!m) throw new Error(`verifica-sessione: ${nome}() non c'e' piu' nel modulo`);
  const fine = sorgente.indexOf("\n}\n", m.index);
  if (fine < 0) throw new Error(`verifica-sessione: ${nome}() non si chiude`);
  return sorgente.slice(m.index, fine + 3);
}

function costante(nome) {
  const m = new RegExp(`^const ${nome} = [^;]+;`, "m").exec(sorgente);
  if (!m) throw new Error(`verifica-sessione: la costante ${nome} non c'e' piu'`);
  return m[0];
}

const contesto = {};
vm.runInNewContext(
  [costante("TIPO"), estrai("riassuntoSessione")].join("\n")
    + "\nthis.esporta = { riassuntoSessione };",
  contesto);
const { riassuntoSessione } = contesto.esporta;

let falliti = 0;
let fatti = 0;
function prova(nome, condizione) {
  fatti += 1;
  if (condizione) return;
  falliti += 1;
  console.error(`FALLITO  ${nome}`);
}

const INIZIO = 1_000_000;
const io = "a1";

const banca = [
  { id: "b0", quando: INIZIO - 10, importo: 5000, causale: "Ieri" },
  { id: "b1", quando: INIZIO + 10, importo: 600, causale: "Paga" },
  { id: "b2", quando: INIZIO + 20, importo: -200, causale: "Medkit" },
  { id: "b3", quando: INIZIO + 30, importo: 0, causale: "Niente" },
  { id: "b4", importo: 999, causale: "Senza ora" }
];

const filo = [
  { idVoce: "v0", tipo: "sms", daAttore: io, quando: INIZIO - 5 },
  { idVoce: "v1", tipo: "sms", daAttore: io, quando: INIZIO + 1 },
  { idVoce: "v1", tipo: "sms", daAttore: io, quando: INIZIO + 1 },
  { idVoce: "v2", tipo: "sms", daAttore: "a2", quando: INIZIO + 2 },
  { idVoce: "v3", tipo: "email", daAttore: "a2", quando: INIZIO + 3 },
  { idVoce: "c1", tipo: "chiamata", idChiamata: "k1", daAttore: io, quando: INIZIO + 4 },
  { idVoce: "c2", tipo: "chiamata", idChiamata: "k1", daAttore: "a2", quando: INIZIO + 5, esito: "risposta" },
  { idVoce: "c3", tipo: "chiamata", idChiamata: "k1", daAttore: io, quando: INIZIO + 9, esito: "chiusa" },
  { idVoce: "c4", tipo: "chiamata", idChiamata: "k2", daAttore: "a2", quando: INIZIO + 50 },
  { idVoce: "s1", tipo: "sfida", daAttore: "a2", quando: INIZIO + 60 }
];

const r = riassuntoSessione({
  id: io, banca, filo,
  eddies: { inizio: 1000, ora: 1400 }, rep: { inizio: 3, ora: 4 }
}, INIZIO);

prova("i movimenti di prima dell'inizio restano fuori", !r.movimenti.some(m => m.causale === "Ieri"));
prova("anche quelli senza ora", !r.movimenti.some(m => m.causale === "Senza ora"));
prova("un movimento a zero non conta", r.movimenti.length === 2);
prova("entrate e uscite", r.entrate === 600 && r.uscite === 200);
prova("in ordine di tempo", r.movimenti[0].causale === "Paga");
prova("i messaggi si dividono per verso", r.sms.inviati === 1 && r.sms.ricevuti === 1);
prova("la stessa voce passata due volte conta una volta", r.sms.inviati === 1);
prova("le mail a parte", r.mail.ricevute === 1 && r.mail.inviate === 0);
prova("una chiamata e' una, non la sua catena", r.chiamate === 2);
prova("una sfida non e' corrispondenza da contare", r.sms.ricevuti + r.mail.ricevute === 2);
prova("soldi e REP dalla fotografia", r.deltaEddies === 400 && r.deltaRep === 1);
prova("e' stato attivo", r.attivo === true);

const fermo = riassuntoSessione({ id: io, banca, filo, eddies: { inizio: 10, ora: 10 } }, INIZIO + 1000);
prova("dopo l'ultima voce non resta niente",
  fermo.movimenti.length === 0 && fermo.chiamate === 0 && fermo.sms.inviati === 0);
prova("soldi fermi non sono attivita'", fermo.deltaEddies === 0 && fermo.attivo === false);
prova("senza fotografia la REP non si sa", fermo.deltaRep === null);

const nuovo = riassuntoSessione({
  id: "a9", eddies: { inizio: undefined, ora: 500 }, rep: { inizio: null, ora: 2 }
}, INIZIO);
prova("chi e' entrato nel tavolo dopo l'inizio non ha differenze inventate",
  nuovo.deltaEddies === null && nuovo.deltaRep === null && nuovo.attivo === false);
prova("e i registri mancanti non rompono niente", nuovo.movimenti.length === 0 && nuovo.chiamate === 0);

console.log(falliti
  ? `verifica-sessione: ${falliti} su ${fatti} falliti`
  : `verifica-sessione: tutto a posto (${fatti})`);
process.exit(falliti ? 1 : 0);
