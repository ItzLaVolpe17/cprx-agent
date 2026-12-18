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
 *   node test/banco/banco.mjs --solo-html  salta gli screenshot (senza Playwright)
 *
 * Quello che il banco NON vede: il foglio di stile di Foundry. Le guerre di
 * specificita' delle trappole 4, 32 e 36 si vedono solo dentro Foundry.
 */
process.env.TZ = "UTC";

import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";

import { installaFoundry } from "./foundry-finto.mjs";
import { creaAltri, creaZero, SCENE, SCENE_IN_OGNI_TEMA } from "./scene.mjs";

const require = createRequire(import.meta.url);
const QUI = path.dirname(fileURLToPath(import.meta.url));
const RADICE = path.resolve(QUI, "../..");
// I fogli di stile nell'ordine del manifest: e' l'ordine della cascata.
const FOGLI = JSON.parse(fs.readFileSync(path.join(RADICE, "module.json"), "utf8")).styles;
const RIFERIMENTI = path.join(RADICE, "test/visivo");
const RESA = path.join(QUI, "resa");

const FOTOGRAFA = process.argv.includes("--fotografa");
const SOLO_HTML = process.argv.includes("--solo-html");

const LARGHEZZA = 400;
const ALTEZZA = 720;

/* --- il modulo vero, dentro il Foundry finto ---------------------------- */

const { hookInit } = installaFoundry({ radice: RADICE, lingua: "en" });
await import(pathToFileURL(path.join(RADICE, "scripts/agent.js")).href);
for (const funzione of hookInit) funzione();
// Il calendario del banco parte dal 1970: vedi `worldTime` nel Foundry finto.
await game.settings.set("cprx-agent", "dataZero", "1970-01-01");

const { Agent } = game.modules.get("cprx-agent").api ?? {};
if (!Agent) throw new Error("banco: agent.js non ha esposto api.Agent durante init");

const TEMI = Object.keys(game.settings.settings.get("cprx-agent.tema")?.choices ?? {});
if (!TEMI.length) throw new Error("banco: nessun tema registrato");

/* --- Handlebars come lo usa Foundry ------------------------------------- */

const Handlebars = require("handlebars");
Handlebars.registerHelper("localize", (chiave, opzioni) => {
  const dati = opzioni?.hash ?? {};
  return Object.keys(dati).length ? game.i18n.format(chiave, dati) : game.i18n.localize(chiave);
});
require("../parziali.cjs").registraParziali(Handlebars, RADICE);
const modello = Handlebars.compile(
  fs.readFileSync(path.join(RADICE, "templates/phone.hbs"), "utf8"));

/* --- le scene ------------------------------------------------------------ */

async function rendiScena(scena) {
  const zero = creaZero(scena.attore ?? {});
  game.actors.length = 0;
  game.actors.push(zero, ...creaAltri());

  const finestra = new Agent(zero);
  finestra._sbloccato = true;
  if (!scena.striscia) finestra._bannerChiuso = Date.now();
  scena.prepara(finestra);
  const contesto = await finestra._prepareContext({});
  return modello(contesto);
}

/** I percorsi di Foundry (`modules/cprx-agent/...`) diventano relativi a `resa/`. */
function perIlBanco(html) {
  const radice = path.relative(RESA, RADICE).split(path.sep).join("/");
  return html.replaceAll("modules/cprx-agent/", `${radice}/`);
}

function pagina(html, tema) {
  const relativo = (p) => path.relative(RESA, p).split(path.sep).join("/");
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
<div id="banco" class="cprx cprx-agent cprx-agent-telefono tema-${tema}"
     style="position: relative; width: ${LARGHEZZA}px; height: ${ALTEZZA}px;">
${perIlBanco(html)}
</div>
<script>
  // L'orologio lo scrive il JS della finestra dopo il render: qui e' fermo.
  for (const el of document.querySelectorAll("[data-orologio]")) el.textContent = "02:14";
</script>
</body></html>`;
}

/* --- i caratteri, senza rete --------------------------------------------- */

function cssCaratteri() {
  const file = (pacchetto, nome) => pathToFileURL(
    require.resolve(`@fontsource/${pacchetto}/files/${nome}`)).href;
  const faccia = (famiglia, pacchetto, peso) => `@font-face {
  font-family: "${famiglia}"; font-style: normal; font-weight: ${peso}; font-display: block;
  src: url("${file(pacchetto, `${pacchetto}-latin-${peso}-normal.woff2`)}") format("woff2");
}`;
  return [
    ...[400, 500, 600, 700].map(p => faccia("Rajdhani", "rajdhani", p)),
    faccia("Share Tech Mono", "share-tech-mono", 400)
  ].join("\n");
}

/* --- confronti ----------------------------------------------------------- */

const errori = [];

function confrontaHtml(chiave, html) {
  const file = path.join(RIFERIMENTI, `${chiave}.html`);
  if (FOTOGRAFA) return fs.writeFileSync(file, html);
  if (!fs.existsSync(file)) return errori.push(`${chiave}: manca il riferimento HTML (--fotografa)`);
  const atteso = fs.readFileSync(file, "utf8").replace(/\r\n/g, "\n");
  if (atteso === html.replace(/\r\n/g, "\n")) return;
  const a = atteso.split("\n"), b = html.split("\n");
  let riga = 0;
  while (riga < a.length && a[riga] === b[riga]) riga += 1;
  errori.push(`${chiave}: HTML diverso alla riga ${riga + 1}\n` +
    `    prima: ${(a[riga] ?? "<fine>").trim().slice(0, 120)}\n` +
    `    ora:   ${(b[riga] ?? "<fine>").trim().slice(0, 120)}`);
}

async function confrontaPng(nome, png) {
  const file = path.join(RIFERIMENTI, `${nome}.png`);
  if (FOTOGRAFA) return fs.writeFileSync(file, png);
  if (!fs.existsSync(file)) return errori.push(`${nome}: manca lo screenshot di riferimento (--fotografa)`);

  const { PNG } = require("pngjs");
  const { default: pixelmatch } = await import("pixelmatch");
  const prima = PNG.sync.read(fs.readFileSync(file));
  const ora = PNG.sync.read(png);
  if (prima.width !== ora.width || prima.height !== ora.height) {
    return errori.push(`${nome}: misura diversa (${prima.width}×${prima.height} → ${ora.width}×${ora.height})`);
  }
  const diff = new PNG({ width: ora.width, height: ora.height });
  const diversi = pixelmatch(prima.data, ora.data, diff.data, ora.width, ora.height, { threshold: 0.1 });
  if (diversi) {
    const dove = path.join(RESA, `${nome}-diff.png`);
    fs.writeFileSync(dove, PNG.sync.write(diff));
    errori.push(`${nome}: ${diversi} pixel diversi (vedi ${path.relative(RADICE, dove)})`);
  }
}

/* --- giro ---------------------------------------------------------------- */

fs.mkdirSync(RIFERIMENTI, { recursive: true });
fs.mkdirSync(RESA, { recursive: true });

const rese = [];
for (const scena of SCENE) {
  try {
    const html = await rendiScena(scena);
    for (const pezzo of scena.contiene ?? []) {
      if (!html.includes(pezzo)) errori.push(`${scena.chiave}: manca dalla resa ${pezzo}`);
    }
    for (const [pezzo, quanti] of Object.entries(scena.almeno ?? {})) {
      const trovati = html.split(pezzo).length - 1;
      if (trovati < quanti) errori.push(`${scena.chiave}: ${trovati} volte ${pezzo}, ne servono ${quanti}`);
    }
    confrontaHtml(scena.chiave, html);
    rese.push({ scena, html });
  } catch (errore) {
    errori.push(`${scena.chiave}: la resa si e' rotta — ${errore.stack?.split("\n").slice(0, 3).join(" | ")}`);
  }
}

/** Playwright non e' una dipendenza del progetto: se manca, lo si dice. */
function caricaPlaywright() {
  try {
    return require("playwright");
  } catch (errore) {
    if (errore.code !== "MODULE_NOT_FOUND" || !/'playwright'/.test(errore.message)) throw errore;
    console.log("banco: Playwright non c'e'. Per gli screenshot:\n" +
      "  npm install --no-save playwright\n" +
      "  npx playwright install chromium\n" +
      "Oppure --solo-html, che controlla solo l'HTML.");
    process.exit(1);
  }
}

if (!SOLO_HTML) {
  const { chromium } = caricaPlaywright();
  const browser = await chromium.launch();
  const contesto = await browser.newContext({
    viewport: { width: LARGHEZZA + 48, height: ALTEZZA + 48 },
    deviceScaleFactor: 1,
    reducedMotion: "reduce"
  });
  // Niente rete: i caratteri di Google arrivano dai pacchetti locali.
  const caratteri = cssCaratteri();
  await contesto.route(/^https?:/, (richiesta) =>
    richiesta.request().url().startsWith("https://fonts.googleapis.com/")
      ? richiesta.fulfill({ status: 200, contentType: "text/css", body: caratteri })
      : richiesta.abort());

  const scheda = await contesto.newPage();
  for (const { scena, html } of rese) {
    const temi = SCENE_IN_OGNI_TEMA.includes(scena.chiave) ? TEMI : ["notte"];
    for (const tema of temi) {
      const nome = `${scena.chiave}-${tema}`;
      const file = path.join(RESA, `${nome}.html`);
      fs.writeFileSync(file, pagina(html, tema));
      await scheda.goto(pathToFileURL(file).href);
      await scheda.evaluate(() => document.fonts.ready);
      const png = await scheda.locator("#banco").screenshot();
      fs.writeFileSync(path.join(RESA, `${nome}.png`), png);
      await confrontaPng(nome, png);
    }
  }
  await browser.close();
}

const scatti = rese.reduce((n, { scena }) =>
  n + (SCENE_IN_OGNI_TEMA.includes(scena.chiave) ? TEMI.length : 1), 0);
for (const errore of errori) console.log(`ROTTA ${errore}`);
console.log(errori.length
  ? `\n${errori.length} problemi`
  : `banco: ${rese.length} scene${SOLO_HTML ? "" : `, ${scatti} screenshot`}${FOTOGRAFA ? " fotografati" : " a posto"}`);
process.exit(errori.length ? 1 : 0);
