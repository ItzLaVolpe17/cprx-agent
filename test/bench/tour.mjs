/**
 * The tour of every view: the context of each screen, built by the
 * module's real code and rendered with the real template.
 *
 * The visual bench (`bench.mjs`) snapshots fourteen chosen scenes, with
 * screenshots. This tour takes no screenshots but goes through **all** of
 * them: every Agent app, the forms of the list apps, Phone's tabs, the
 * views that cover the screen (broken, setup, lock), and every tab of the
 * master console. It exists for moving the windows' code: a method moved
 * badly in a view the bench does not snapshot is caught by this tour, with
 * an error or with different HTML.
 *
 *   node test/bench/tour.mjs              compares with test/visual/tour/
 *   node test/bench/tour.mjs --snapshot   rewrites the references
 *
 * A view that breaks today is not hidden: the reference records the error,
 * and a move must break it the same way.
 */
process.env.TZ = "UTC";

import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";

import { installFoundry } from "./fake-foundry.mjs";
import { createOthers, createZero } from "./scenes.mjs";

const require = createRequire(import.meta.url);
const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "../..");
const REFERENCES = path.join(ROOT, "test/visual/tour");
const SNAPSHOT = process.argv.includes("--snapshot");

const { hookInit } = installFoundry({ root: ROOT, language: "en" });
await import(pathToFileURL(path.join(ROOT, "scripts/agent.js")).href);
for (const fn of hookInit) fn();
await game.settings.set("cprx-agent", "dateZero", "1970-01-01");

const { Agent, AgentMaster, APP, APP_PURCHASABLE } = game.modules.get("cprx-agent").api;

// Actions name methods that live in the view files and are mounted on
// the class: an action pointing at a name that is not mounted is
// `undefined`, and the button silently does nothing. Here everything stops.
for (const Kind of [Agent, AgentMaster]) {
  for (const [name, action] of Object.entries(Kind.DEFAULT_OPTIONS.actions)) {
    if (typeof (action?.handler ?? action) !== "function") {
      throw new Error(`tour: action ${name} of ${Kind.name} is not a function`);
    }
  }
}

const Handlebars = require("handlebars");
Handlebars.registerHelper("localize", (key, options) => {
  const data = options?.hash ?? {};
  return Object.keys(data).length ? game.i18n.format(key, data) : game.i18n.localize(key);
});
const read = (name) => fs.readFileSync(path.join(ROOT, "templates", name), "utf8");
const { registerPartials, assembleAgent } = require("../partials.cjs");
registerPartials(Handlebars, ROOT);
const templateAgent = assembleAgent(Handlebars, ROOT);
const templateMaster = Handlebars.compile(read("console.hbs"));

/* --- the views ----------------------------------------------------------- */

const player = game.users.find(u => !u.isGM);
const master = game.users.find(u => u.isGM);

/** An Agent view: the state to put on the window and the character. */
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
  viewAgent("call-wallpaper", (w) => { w._callBackground = "cBench"; }, { actor: { callInProgress: true } }),
  // The apps that have a branch of their own in `_prepareContext`.
  ...["settings", "shop", "appstore", "messages", "bank", "housing", "hq", "calendar"]
    .map(name => viewAgent(name, app(name))),
  // Every settings section: the context lights its own with a composed
  // key (`set_<section>`), which the hand-written cases do not test.
  ...["profile", "look", "sounds", "privacy", "app", "device", "backup"]
    .map(section => viewAgent(`settings-${section}`, app("settings", { setSection: section }))),
  viewAgent("messages-thread", app("messages", { conversation: "555-0001" })),
  viewAgent("messages-group-new", app("messages", { newGroup: true })),
  ...["favorites", "recent", "contacts", "keypad"]
    .map(sheet => viewAgent(`phone-${sheet}`, app("phone", { phoneSheet: sheet }))),
  viewAgent("phone-contact", app("phone", { contactNumber: "555-0001" })),
  // The list apps (the ones with fields), and their empty form.
  ...Object.keys(APP).filter(name => APP[name].fields).flatMap(name => [
    viewAgent(`list-${name}`, app(name)),
    viewAgent(`form-${name}`, app(name, { edit: "new" }))
  ]),
  // Every purchasable app: those with a screen of their own and those without.
  ...Object.keys(APP_PURCHASABLE).map(name => viewAgent(`app-${name}`, app(name))),
];

const SHEETS_MASTER = ["bank", "ncpd", "mail", "table", "ziggurat", "arena", "time",
  "states", "corp", "braindance", "garden", "gigs", "hq", "session"];

/* --- the render ---------------------------------------------------------- */

function prepareTable(actor = {}) {
  const zero = createZero(actor);
  // A new phone: no setup and no sign of life, otherwise the Agent
  // takes it for one already in use and skips the first boot.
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

/** The HTML, or the error: a broken view has a reference too. */
async function render(work) {
  try {
    return await work();
  } catch (error) {
    return `ERROR ${error.name}: ${error.message}\n`;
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
  if (keys.has(key)) throw new Error(`tour: duplicate view ${key}`);
  keys.add(key);
  const html = await render(work);
  if (html.startsWith("ERROR ")) routes.push(`${key}: ${html.trim()}`);
  const file = path.join(REFERENCES, `${key}.html`);
  if (SNAPSHOT) { fs.writeFileSync(file, html); continue; }
  if (!fs.existsSync(file)) { errors.push(`${key}: missing the reference (--snapshot)`); continue; }
  const expected = fs.readFileSync(file, "utf8").replace(/\r\n/g, "\n");
  if (expected === html) continue;
  const a = expected.split("\n"), b = html.split("\n");
  let row = 0;
  while (row < a.length && a[row] === b[row]) row += 1;
  errors.push(`${key}: differs at line ${row + 1}\n    before: ${(a[row] ?? "").trim()}\n    now:    ${(b[row] ?? "").trim()}`);
}

// A reference no view produces any more is a view lost along the way.
if (!SNAPSHOT) {
  for (const file of fs.readdirSync(REFERENCES)) {
    if (!keys.has(file.replace(/\.html$/, ""))) errors.push(`${file}: reference without a view`);
  }
}

for (const r of routes) console.log(`broken view (recorded) ${r}`);
for (const e of errors) console.log(`BROKEN ${e}`);
if (errors.length) process.exit(1);
console.log(`tour: ${keys.size} views ${SNAPSHOT ? "snapshotted" : "all good"}` +
  (routes.length ? `, ${routes.length} routes in the reference too` : ""));
