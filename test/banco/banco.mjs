/**
 * Il banco di prova visivo.
 *
 * Fa girare il vero `agent.js` dentro un Foundry finto, mette la finestra in
 * ogni scena di `scene.mjs`, le chiede il contesto e rende `agent.hbs` con
 * quello. Poi due controlli:
 *
 * 1. **L'HTML di ogni scena** contro `test/visivo/<scena>.html`. E' il
 *    controllo che copre il JavaScript: `verifica.cjs` prova i template con
 *    contesti scritti a mano, questo prova le funzioni che i contesti li
 *    costruiscono. Non dipende dalla macchina.
 * 2. **Lo screenshot** di ogni scena, 400×720 come la finestra vera, contro
 *    `test/visivo/<scena>-<tema>.png`, pixel per pixel. Copre il CSS. I
 *    riferimenti sono fatti su Linux con il Chromium del container: altrove
 *    i caratteri si disegnano un po' diversi e il confronto va solo letto.
 *
 *   node test/banco/banco.mjs              confronta
 *   node test/banco/banco.mjs --fotografa  riscrive i riferimenti
 *   node test/banco/banco.mjs --only-html  salta gli screenshot (senza Playwright)
 *
 * Quello che il banco NON vede: il foglio di stile di Foundry. Le guerre di
 * specificita' delle trappole 4, 32 e 36 si vedono solo dentro Foundry.
 */
process.env.TZ = "UTC";

import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";

import { installFoundry } from "./foundry-finto.mjs";
import { createOthers, createZero, SCENE, SCENE_IN_EACH_THEME } from "./scene.mjs";

const require = createRequire(import.meta.url);
const QUI = path.dirname(fileURLToPath(import.meta.url));
const RADICE = path.resolve(QUI, "../..");
// I fogli di stile nell'ordine del manifest: e' l'ordine della cascata.
const FOGLI = JSON.parse(fs.readFileSync(path.join(RADICE, "module.json"), "utf8")).styles;
const RIFERIMENTI = path.join(RADICE, "test/visivo");
const RENDER = path.join(QUI, "render");

const FOTOGRAFA = process.argv.includes("--fotografa");
const ONLY_HTML = process.argv.includes("--only-html");

const LARGHEZZA = 400;
const HEIGHT = 720;

/* --- il modulo vero, dentro il Foundry finto ---------------------------- */

const { hookInit } = installFoundry({ radice: RADICE, lingua: "en" });
await import(pathToFileURL(path.join(RADICE, "scripts/agent.js")).href);
for (const funzione of hookInit) funzione();
// Il calendario del banco parte dal 1970: vedi `worldTime` nel Foundry finto.
await game.settings.set("cprx-agent", "dateZero", "1970-01-01");

const { Agent } = game.modules.get("cprx-agent").api ?? {};
if (!Agent) throw new Error("banco: agent.js non ha esposto api.Agent durante init");

const THEMES = Object.keys(game.settings.settings.get("cprx-agent.theme")?.choices ?? {});
if (!THEMES.length) throw new Error("banco: nessun tema registrato");

/* --- Handlebars come lo usa Foundry ------------------------------------- */

const Handlebars = require("handlebars");
Handlebars.registerHelper("localize", (key, options) => {
  const data = options?.hash ?? {};
  return Object.keys(data).length ? game.i18n.format(key, data) : game.i18n.localize(key);
});
require("../parziali.cjs").registraPartials(Handlebars, RADICE);
const template = Handlebars.compile(
  fs.readFileSync(path.join(RADICE, "templates/phone.hbs"), "utf8"));

/* --- le scene ------------------------------------------------------------ */

async function rendiScena(scena) {
  const zero = createZero(scena.actor ?? {});
  game.actors.length = 0;
  game.actors.push(zero, ...createOthers());

  const win = new Agent(zero);
  win._unlocked = true;
  if (!scena.banner) win._bannerClosed = Date.now();
  scena.prepare(win);
  const context = await win._prepareContext({});
  return template(context);
}

/** I percorsi di Foundry (`modules/cprx-agent/...`) diventano relativi a `resa/`. */
function forTheBench(html) {
  const radice = path.relative(RENDER, RADICE).split(path.sep).join("/");
  return html.replaceAll("modules/cprx-agent/", `${radice}/`);
}

function page(html, theme) {
  const relativo = (p) => path.relative(RENDER, p).split(path.sep).join("/");
  const fa = relativo(require.resolve("@fortawesome/fontawesome-free/css/all.min.css"));
  return `<!doctype html>
<html><head><meta charset="utf-8">
<link rel="stylesheet" href="${fa}">
${FOGLI.map(f => `<link rel="stylesheet" href="${relativo(path.join(RADICE, f))}">`).join("\n")}
<style>
  body { margin: 0; padding: 24px; background: #2b2f36; }
  *, *::before, *::after { animation: none !important; transition: none !important; }
</style>
</head><body>
<div id="bench" class="cprx cprx-agent cprx-agent-phone theme-${theme}"
     style="position: relative; width: ${LARGHEZZA}px; height: ${HEIGHT}px;">
${forTheBench(html)}
</div>
<script>
  // L'clock lo scrive il JS della window after il render: qui e' fermo.
  for (const el of document.querySelectorAll("[data-clock]")) el.textContent = "02:14";
</script>
</body></html>`;
}

/* --- i caratteri, senza rete --------------------------------------------- */

function cssChars() {
  const file = (pack, name) => pathToFileURL(
    require.resolve(`@fontsource/${pack}/files/${name}`)).href;
  const face = (famiglia, pack, peso) => `@font-face {
  font-family: "${famiglia}"; font-style: normal; font-weight: ${peso}; font-display: block;
  src: url("${file(pack, `${pack}-latin-${peso}-normal.woff2`)}") format("woff2");
}`;
  return [
    ...[400, 500, 600, 700].map(p => face("Rajdhani", "rajdhani", p)),
    face("Share Tech Mono", "share-tech-mono", 400)
  ].join("\n");
}

/* --- confronti ----------------------------------------------------------- */

const errori = [];

function confrontaHtml(key, html) {
  const file = path.join(RIFERIMENTI, `${key}.html`);
  if (FOTOGRAFA) return fs.writeFileSync(file, html);
  if (!fs.existsSync(file)) return errori.push(`${key}: manca il riferimento HTML (--fotografa)`);
  const atteso = fs.readFileSync(file, "utf8").replace(/\r\n/g, "\n");
  if (atteso === html.replace(/\r\n/g, "\n")) return;
  const a = atteso.split("\n"), b = html.split("\n");
  let row = 0;
  while (row < a.length && a[row] === b[row]) row += 1;
  errori.push(`${key}: HTML diverso alla riga ${row + 1}\n` +
    `    prima: ${(a[row] ?? "<end>").trim().slice(0, 120)}\n` +
    `    ora:   ${(b[row] ?? "<end>").trim().slice(0, 120)}`);
}

async function confrontaNpc(name, png) {
  const file = path.join(RIFERIMENTI, `${name}.png`);
  if (FOTOGRAFA) return fs.writeFileSync(file, png);
  if (!fs.existsSync(file)) return errori.push(`${name}: manca lo screenshot di riferimento (--fotografa)`);

  const { PNG } = require("pngjs");
  const { default: pixelmatch } = await import("pixelmatch");
  const first = PNG.sync.read(fs.readFileSync(file));
  const ora = PNG.sync.read(png);
  if (first.width !== ora.width || first.height !== ora.height) {
    return errori.push(`${name}: misura diversa (${first.width}×${first.height} → ${ora.width}×${ora.height})`);
  }
  const diff = new PNG({ width: ora.width, height: ora.height });
  const diversi = pixelmatch(first.data, ora.data, diff.data, ora.width, ora.height, { threshold: 0.1 });
  if (diversi) {
    const where = path.join(RENDER, `${name}-diff.png`);
    fs.writeFileSync(where, PNG.sync.write(diff));
    errori.push(`${name}: ${diversi} pixel diversi (vedi ${path.relative(RADICE, where)})`);
  }
}

/* --- giro ---------------------------------------------------------------- */

fs.mkdirSync(RIFERIMENTI, { recursive: true });
fs.mkdirSync(RENDER, { recursive: true });

const rese = [];
for (const scena of SCENE) {
  try {
    const html = await rendiScena(scena);
    for (const pezzo of scena.contiene ?? []) {
      if (!html.includes(pezzo)) errori.push(`${scena.key}: manca dalla resa ${pezzo}`);
    }
    for (const [pezzo, howMany] of Object.entries(scena.almeno ?? {})) {
      const found = html.split(pezzo).length - 1;
      if (found < howMany) errori.push(`${scena.key}: ${found} volte ${pezzo}, ne servono ${howMany}`);
    }
    confrontaHtml(scena.key, html);
    rese.push({ scena, html });
  } catch (error) {
    errori.push(`${scena.key}: la resa si e' rotta — ${error.stack?.split("\n").slice(0, 3).join(" | ")}`);
  }
}

/** Playwright non e' una dipendenza del progetto: se manca, lo si dice. */
function loadPlaywright() {
  try {
    return require("playwright");
  } catch (error) {
    if (error.code !== "MODULE_NOT_FOUND" || !/'playwright'/.test(error.message)) throw error;
    console.log("banco: Playwright non c'e'. Per gli screenshot:\n" +
      "  npm install --no-save playwright\n" +
      "  npx playwright install chromium\n" +
      "Oppure --only-html, che controlla solo l'HTML.");
    process.exit(1);
  }
}

if (!ONLY_HTML) {
  const { chromium } = loadPlaywright();
  const browser = await chromium.launch();
  const context = await browser.newContext({
    viewport: { width: LARGHEZZA + 48, height: HEIGHT + 48 },
    deviceScaleFactor: 1,
    reducedMotion: "reduce"
  });
  // Niente rete: i caratteri di Google arrivano dai pacchetti locali.
  const chars = cssChars();
  await context.route(/^https?:/, (request) =>
    request.request().url().startsWith("https://fonts.googleapis.com/")
      ? request.fulfill({ status: 200, contentType: "text/css", body: chars })
      : request.abort());

  const sheet = await context.newPage();
  for (const { scena, html } of rese) {
    const themes = SCENE_IN_EACH_THEME.includes(scena.key) ? THEMES : ["night"];
    for (const theme of themes) {
      const name = `${scena.key}-${theme}`;
      const file = path.join(RENDER, `${name}.html`);
      fs.writeFileSync(file, page(html, theme));
      await sheet.goto(pathToFileURL(file).href);
      await sheet.evaluate(() => document.fonts.ready);
      const png = await sheet.locator("#bench").screenshot();
      fs.writeFileSync(path.join(RENDER, `${name}.png`), png);
      await confrontaNpc(name, png);
    }
  }
  await browser.close();
}

const scatti = rese.reduce((n, { scena }) =>
  n + (SCENE_IN_EACH_THEME.includes(scena.key) ? THEMES.length : 1), 0);
for (const error of errori) console.log(`ROTTA ${error}`);
console.log(errori.length
  ? `\n${errori.length} problemi`
  : `banco: ${rese.length} scene${ONLY_HTML ? "" : `, ${scatti} screenshot`}${FOTOGRAFA ? " fotografati" : " a posto"}`);
process.exit(errori.length ? 1 : 0);
