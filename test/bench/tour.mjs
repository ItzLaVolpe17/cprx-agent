/**
 * Il giro di tutte le viste: il contesto di ogni schermata, costruito dal
 * vero codice del modulo e reso col vero template.
 *
 * Il banco visivo (`bench.mjs`) fotografa quattordici scene scelte, con gli
 * screenshot. Questo giro non fa screenshot ma passa da **tutte**: ogni App
 * dell'Agent, i moduli delle App con elenco, le linguette di Phone, le viste
 * che coprono lo schermo (guasto, setup, blocco), e ogni linguetta della
 * console del master. Serve a spostare il codice delle finestre: un metodo
 * spostato male in una vista che il banco non fotografa lo prende questo
 * giro, con un errore o con un HTML diverso.
 *
 *   node test/bench/tour.mjs              confronta con test/visual/tour/
 *   node test/bench/tour.mjs --fotografa  riscrive i riferimenti
 *
 * Una vista che oggi si rompe non si nasconde: il riferimento registra
 * l'errore, e lo spostamento deve romperla allo stesso modo.
 */
process.env.TZ = "UTC";

import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";

import { installFoundry } from "./fake-foundry.mjs";
import { createOthers, createZero } from "./scenes.mjs";

const require = createRequire(import.meta.url);
const QUI = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(QUI, "../..");
const REFERENCES = path.join(ROOT, "test/visual/tour");
const SNAPSHOT = process.argv.includes("--snapshot");

const { hookInit } = installFoundry({ root: ROOT, language: "en" });
await import(pathToFileURL(path.join(ROOT, "scripts/agent.js")).href);
for (const fn of hookInit) fn();
await game.settings.set("cprx-agent", "dateZero", "1970-01-01");

const { Agent, AgentMaster, APP, APP_PURCHASABLE } = game.modules.get("cprx-agent").api;

// Le azioni nominano metodi che stanno nei file delle viste e si montano
// sulla classe: un'azione che punta a un nome non montato e' `undefined`, e
// il tasto non fa niente senza dire niente. Qui si ferma tutto.
for (const Kind of [Agent, AgentMaster]) {
  for (const [name, action] of Object.entries(Kind.DEFAULT_OPTIONS.actions)) {
    if (typeof (action?.handler ?? action) !== "function") {
      throw new Error(`giro: l'azione ${name} di ${Kind.name} non e' una funzione`);
    }
  }
}

const Handlebars = require("handlebars");
Handlebars.registerHelper("localize", (key, options) => {
  const data = options?.hash ?? {};
  return Object.keys(data).length ? game.i18n.format(key, data) : game.i18n.localize(key);
});
const read = (name) => fs.readFileSync(path.join(ROOT, "templates", name), "utf8");
require("../partials.cjs").registerPartials(Handlebars, ROOT);
const templateAgent = Handlebars.compile(read("phone.hbs"));
const templateMaster = Handlebars.compile(read("console.hbs"));

/* --- le viste ------------------------------------------------------------ */

const player = game.users.find(u => !u.isGm);
const master = game.users.find(u => u.isGm);

/** Una vista dell'Agent: lo stato da mettere sulla finestra e il personaggio. */
function viewAgent(key, prepare, { actor = {}, unlocked = true, user = player } = {}) {
  return { key: `agent-${key}`, prepare, actor, unlocked, user, template: templateAgent };
}

const app = (name, extra = {}) => (w) => { w.status.app = name; Object.assign(w.status, extra); };

const VIEWS = [
  viewAgent("home", app(null)),
  viewAgent("home-app", (w) => { w._page = 1; }),
  viewAgent("home-system", (w) => { w._page = 2; }),
  viewAgent("lock", () => {}, { unlocked: false }),
  viewAgent("setup", () => {}, { actor: { empty: true, withoutSetup: true } }),
  viewAgent("destroyed", () => {}, { actor: { destroyed: true } }),
  viewAgent("call-in-incoming", () => {}, { actor: { callInIncoming: true } }),
  viewAgent("call-in-progress", () => {}, { actor: { callInProgress: true } }),
  viewAgent("call-wallpaper", (w) => { w._callWallpaper = "cBench"; }, { actor: { callInProgress: true } }),
  // Le App che hanno un ramo loro in `_prepareContext`.
  ...["settings", "shop", "appstore", "messages", "bank", "housing", "hq", "calendar"]
    .map(name => viewAgent(name, app(name))),
  // Ogni sezione delle impostazioni: il contesto accende la sua con una
  // chiave composta (`set_<sezione>`), che i casi scritti a mano non provano.
  ...["profile", "look", "sounds", "privacy", "app", "device", "backup"]
    .map(section => viewAgent(`settings-${section}`, app("settings", { setSection: section }))),
  viewAgent("messages-thread", app("messages", { conversation: "555-0001" })),
  viewAgent("messages-group-new", app("messages", { newGroup: true })),
  ...["favorites", "recent", "contacts", "keypad"]
    .map(sheet => viewAgent(`phone-${sheet}`, app("phone", { phoneSheet: sheet }))),
  viewAgent("phone-contact", app("phone", { contactNumber: "555-0001" })),
  // Le App con elenco (quelle che hanno dei campi), e il loro modulo vuoto.
  ...Object.keys(APP).filter(name => APP[name].fields).flatMap(name => [
    viewAgent(`list-${name}`, app(name)),
    viewAgent(`form-${name}`, app(name, { edit: "new" }))
  ]),
  // Ogni App comprabile: quelle con una schermata loro e quelle senza.
  ...Object.keys(APP_PURCHASABLE).map(name => viewAgent(`app-${name}`, app(name))),
];

const SHEETS_MASTER = ["bank", "ncpd", "mail", "table", "ziggurat", "arena", "time",
  "states", "corp", "braindance", "garden", "gigs", "hq", "session"];

/* --- la resa ------------------------------------------------------------- */

function prepareTable(actor = {}) {
  const zero = createZero(actor);
  // Un telefono nuovo: niente setup e nessun segno di vita, altrimenti
  // l'Agent lo prende per uno gia' in uso e salta la prima accensione.
  if (actor.withoutSetup) {
    for (const k of ["setup", "handle", "nameReal"]) delete zero.flags["cprx-agent"][k];
  }
  if (actor.destroyed) zero.flags["cprx-agent"].agentDestroyed = true;
  game.actors.length = 0;
  game.actors.push(zero, ...createOthers());
  return zero;
}

async function renderAgent(view) {
  game.user = view.user;
  const zero = prepareTable(view.actor);
  const win = new Agent(zero);
  win._unlocked = view.unlocked;
  win._bannerClosed = Date.now();
  view.prepare(win);
  return view.template(await win._prepareContext({}));
}

async function renderMaster(sheet) {
  game.user = master;
  prepareTable();
  const win = new AgentMaster();
  win.status.sheet = sheet;
  return templateMaster(await win._prepareContext({}));
}

/** L'HTML, o l'errore: anche una vista rotta ha un riferimento. */
async function render(work) {
  try {
    return await work();
  } catch (error) {
    return `ERRORE ${error.name}: ${error.message}\n`;
  }
}

/* --- confronto ----------------------------------------------------------- */

if (SNAPSHOT) {
  fs.rmSync(REFERENCES, { recursive: true, force: true });
  fs.mkdirSync(REFERENCES, { recursive: true });
}

const errors = [];
const routes = [];
const jobs = [
  ...VIEWS.map(v => [v.key, () => renderAgent(v)]),
  ...SHEETS_MASTER.map(s => [`console-${s}`, () => renderMaster(s)])
];

const keys = new Set();
for (const [key, work] of jobs) {
  if (keys.has(key)) throw new Error(`giro: vista doppia ${key}`);
  keys.add(key);
  const html = await render(work);
  if (html.startsWith("ERRORE ")) routes.push(`${key}: ${html.trim()}`);
  const file = path.join(REFERENCES, `${key}.html`);
  if (SNAPSHOT) { fs.writeFileSync(file, html); continue; }
  if (!fs.existsSync(file)) { errors.push(`${key}: manca il riferimento (--fotografa)`); continue; }
  const expected = fs.readFileSync(file, "utf8").replace(/\r\n/g, "\n");
  if (expected === html) continue;
  const a = expected.split("\n"), b = html.split("\n");
  let row = 0;
  while (row < a.length && a[row] === b[row]) row += 1;
  errors.push(`${key}: diverso alla riga ${row + 1}\n    prima: ${(a[row] ?? "").trim()}\n    ora:   ${(b[row] ?? "").trim()}`);
}

// Un riferimento che nessuna vista produce piu' e' una vista persa per strada.
if (!SNAPSHOT) {
  for (const file of fs.readdirSync(REFERENCES)) {
    if (!keys.has(file.replace(/\.html$/, ""))) errors.push(`${file}: riferimento senza vista`);
  }
}

for (const r of routes) console.log(`vista rotta (registrata) ${r}`);
for (const e of errors) console.log(`ROTTA ${e}`);
if (errors.length) process.exit(1);
console.log(`giro: ${keys.size} viste ${SNAPSHOT ? "snapshotted" : "a posto"}` +
  (routes.length ? `, ${routes.length} rotte anche nel riferimento` : ""));
