/**
 * Il giro di tutte le viste: il contesto di ogni schermata, costruito dal
 * vero codice del modulo e reso col vero template.
 *
 * Il banco visivo (`banco.mjs`) fotografa quattordici scene scelte, con gli
 * screenshot. Questo giro non fa screenshot ma passa da **tutte**: ogni App
 * dell'Agent, i moduli delle App con elenco, le linguette di Phone, le viste
 * che coprono lo schermo (guasto, setup, blocco), e ogni linguetta della
 * console del master. Serve a spostare il codice delle finestre: un metodo
 * spostato male in una vista che il banco non fotografa lo prende questo
 * giro, con un errore o con un HTML diverso.
 *
 *   node test/banco/giro.mjs              confronta con test/visivo/giro/
 *   node test/banco/giro.mjs --fotografa  riscrive i riferimenti
 *
 * Una vista che oggi si rompe non si nasconde: il riferimento registra
 * l'errore, e lo spostamento deve romperla allo stesso modo.
 */
process.env.TZ = "UTC";

import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";

import { installaFoundry } from "./foundry-finto.mjs";
import { creaAltri, creaZero } from "./scene.mjs";

const require = createRequire(import.meta.url);
const QUI = path.dirname(fileURLToPath(import.meta.url));
const RADICE = path.resolve(QUI, "../..");
const RIFERIMENTI = path.join(RADICE, "test/visivo/giro");
const FOTOGRAFA = process.argv.includes("--fotografa");

const { hookInit } = installaFoundry({ radice: RADICE, lingua: "en" });
await import(pathToFileURL(path.join(RADICE, "scripts/agent.js")).href);
for (const funzione of hookInit) funzione();
await game.settings.set("cprx-agent", "dataZero", "1970-01-01");

const { Agent, AgentMaster, APP, APP_ACQUISTABILI } = game.modules.get("cprx-agent").api;

// Le azioni nominano metodi che stanno nei file delle viste e si montano
// sulla classe: un'azione che punta a un nome non montato e' `undefined`, e
// il tasto non fa niente senza dire niente. Qui si ferma tutto.
for (const Classe of [Agent, AgentMaster]) {
  for (const [nome, azione] of Object.entries(Classe.DEFAULT_OPTIONS.actions)) {
    if (typeof (azione?.handler ?? azione) !== "function") {
      throw new Error(`giro: l'azione ${nome} di ${Classe.name} non e' una funzione`);
    }
  }
}

const Handlebars = require("handlebars");
Handlebars.registerHelper("localize", (chiave, opzioni) => {
  const dati = opzioni?.hash ?? {};
  return Object.keys(dati).length ? game.i18n.format(chiave, dati) : game.i18n.localize(chiave);
});
const leggi = (nome) => fs.readFileSync(path.join(RADICE, "templates", nome), "utf8");
require("../parziali.cjs").registraParziali(Handlebars, RADICE);
const modelloAgent = Handlebars.compile(leggi("phone.hbs"));
const modelloMaster = Handlebars.compile(leggi("console.hbs"));

/* --- le viste ------------------------------------------------------------ */

const giocatore = game.users.find(u => !u.isGM);
const master = game.users.find(u => u.isGM);

/** Una vista dell'Agent: lo stato da mettere sulla finestra e il personaggio. */
function vistaAgent(chiave, prepara, { attore = {}, sbloccato = true, utente = giocatore } = {}) {
  return { chiave: `agent-${chiave}`, prepara, attore, sbloccato, utente, modello: modelloAgent };
}

const app = (nome, extra = {}) => (w) => { w.stato.app = nome; Object.assign(w.stato, extra); };

const VISTE = [
  vistaAgent("home", app(null)),
  vistaAgent("home-app", (w) => { w._pagina = 1; }),
  vistaAgent("home-sistema", (w) => { w._pagina = 2; }),
  vistaAgent("blocco", () => {}, { sbloccato: false }),
  vistaAgent("setup", () => {}, { attore: { vuoto: true, senzaSetup: true } }),
  vistaAgent("distrutto", () => {}, { attore: { distrutto: true } }),
  vistaAgent("chiamata-in-arrivo", () => {}, { attore: { chiamataInArrivo: true } }),
  vistaAgent("chiamata-in-corso", () => {}, { attore: { chiamataInCorso: true } }),
  vistaAgent("chiamata-sfondo", (w) => { w._chiamataSfondo = "cBanco"; }, { attore: { chiamataInCorso: true } }),
  // Le App che hanno un ramo loro in `_prepareContext`.
  ...["impostazioni", "negozio", "appstore", "messaggi", "banca", "casa", "qg", "calendario"]
    .map(nome => vistaAgent(nome, app(nome))),
  vistaAgent("messaggi-filo", app("messaggi", { conversazione: "555-0001" })),
  vistaAgent("messaggi-gruppo-nuovo", app("messaggi", { nuovoGruppo: true })),
  ...["preferiti", "recenti", "contatti", "tastierino"]
    .map(scheda => vistaAgent(`telefono-${scheda}`, app("telefono", { telefonoScheda: scheda }))),
  vistaAgent("telefono-contatto", app("telefono", { contattoNumero: "555-0001" })),
  // Le App con elenco (quelle che hanno dei campi), e il loro modulo vuoto.
  ...Object.keys(APP).filter(nome => APP[nome].campi).flatMap(nome => [
    vistaAgent(`elenco-${nome}`, app(nome)),
    vistaAgent(`modulo-${nome}`, app(nome, { modifica: "nuovo" }))
  ]),
  // Ogni App comprabile: quelle con una schermata loro e quelle senza.
  ...Object.keys(APP_ACQUISTABILI).map(nome => vistaAgent(`app-${nome}`, app(nome))),
];

const SCHEDE_MASTER = ["banca", "ncpd", "posta", "tavolo", "ziggurat", "arena", "tempo",
  "stati", "corp", "braindance", "garden", "incarichi", "qg", "sessione"];

/* --- la resa ------------------------------------------------------------- */

function preparaTavolo(attore = {}) {
  const zero = creaZero(attore);
  // Un telefono nuovo: niente setup e nessun segno di vita, altrimenti
  // l'Agent lo prende per uno gia' in uso e salta la prima accensione.
  if (attore.senzaSetup) {
    for (const k of ["setup", "handle", "nomeVero"]) delete zero.flags["cprx-agent"][k];
  }
  if (attore.distrutto) zero.flags["cprx-agent"].agentDistrutto = true;
  game.actors.length = 0;
  game.actors.push(zero, ...creaAltri());
  return zero;
}

async function rendiAgent(vista) {
  game.user = vista.utente;
  const zero = preparaTavolo(vista.attore);
  const finestra = new Agent(zero);
  finestra._sbloccato = vista.sbloccato;
  finestra._bannerChiuso = Date.now();
  vista.prepara(finestra);
  return vista.modello(await finestra._prepareContext({}));
}

async function rendiMaster(scheda) {
  game.user = master;
  preparaTavolo();
  const finestra = new AgentMaster();
  finestra.stato.scheda = scheda;
  return modelloMaster(await finestra._prepareContext({}));
}

/** L'HTML, o l'errore: anche una vista rotta ha un riferimento. */
async function resa(lavoro) {
  try {
    return await lavoro();
  } catch (errore) {
    return `ERRORE ${errore.name}: ${errore.message}\n`;
  }
}

/* --- confronto ----------------------------------------------------------- */

if (FOTOGRAFA) {
  fs.rmSync(RIFERIMENTI, { recursive: true, force: true });
  fs.mkdirSync(RIFERIMENTI, { recursive: true });
}

const errori = [];
const rotte = [];
const lavori = [
  ...VISTE.map(v => [v.chiave, () => rendiAgent(v)]),
  ...SCHEDE_MASTER.map(s => [`console-${s}`, () => rendiMaster(s)])
];

const chiavi = new Set();
for (const [chiave, lavoro] of lavori) {
  if (chiavi.has(chiave)) throw new Error(`giro: vista doppia ${chiave}`);
  chiavi.add(chiave);
  const html = await resa(lavoro);
  if (html.startsWith("ERRORE ")) rotte.push(`${chiave}: ${html.trim()}`);
  const file = path.join(RIFERIMENTI, `${chiave}.html`);
  if (FOTOGRAFA) { fs.writeFileSync(file, html); continue; }
  if (!fs.existsSync(file)) { errori.push(`${chiave}: manca il riferimento (--fotografa)`); continue; }
  const atteso = fs.readFileSync(file, "utf8").replace(/\r\n/g, "\n");
  if (atteso === html) continue;
  const a = atteso.split("\n"), b = html.split("\n");
  let riga = 0;
  while (riga < a.length && a[riga] === b[riga]) riga += 1;
  errori.push(`${chiave}: diverso alla riga ${riga + 1}\n    prima: ${(a[riga] ?? "").trim()}\n    ora:   ${(b[riga] ?? "").trim()}`);
}

// Un riferimento che nessuna vista produce piu' e' una vista persa per strada.
if (!FOTOGRAFA) {
  for (const file of fs.readdirSync(RIFERIMENTI)) {
    if (!chiavi.has(file.replace(/\.html$/, ""))) errori.push(`${file}: riferimento senza vista`);
  }
}

for (const r of rotte) console.log(`vista rotta (registrata) ${r}`);
for (const e of errori) console.log(`ROTTA ${e}`);
if (errori.length) process.exit(1);
console.log(`giro: ${chiavi.size} viste ${FOTOGRAFA ? "fotografate" : "a posto"}` +
  (rotte.length ? `, ${rotte.length} rotte anche nel riferimento` : ""));
