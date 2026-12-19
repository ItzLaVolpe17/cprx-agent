/**
 * The visual test bench.
 *
 * It runs the real `agent.js` inside a fake Foundry, puts the window in
 * every scene of `scenes.mjs`, asks it for the context and renders the
 * phone template with it. Then two checks:
 *
 * 1. **Each scene's HTML** against `test/visual/<scene>.html`. This is the
 *    check that covers the JavaScript: `check.cjs` tests the templates with
 *    hand-written contexts, this tests the functions that build them. It
 *    does not depend on the machine.
 * 2. **The screenshot** of each scene, 400×720 like the real window,
 *    against `test/visual/<scene>-<theme>.png`, pixel by pixel. It covers
 *    the CSS. The references are made on Linux with the container's
 *    Chromium: elsewhere fonts draw a little differently and the
 *    comparison must only be read.
 *
 *   node test/bench/bench.mjs              compares
 *   node test/bench/bench.mjs --snapshot   rewrites the references
 *   node test/bench/bench.mjs --only-html  skips the screenshots (no Playwright)
 *
 * What the bench does NOT see: Foundry's stylesheet. The specificity wars
 * of traps 4, 32 and 36 only show inside Foundry.
 */
process.env.TZ = "UTC";

import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";

import { installFoundry } from "./fake-foundry.mjs";
import { createOthers, createZero, SCENE, SCENE_IN_EACH_THEME } from "./scenes.mjs";

const require = createRequire(import.meta.url);
const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "../..");
// The stylesheets in manifest order: that is the cascade order.
const SHEETS = JSON.parse(fs.readFileSync(path.join(ROOT, "module.json"), "utf8")).styles;
const REFERENCES = path.join(ROOT, "test/visual");
const RENDER = path.join(HERE, "output");

const SNAPSHOT = process.argv.includes("--snapshot");
const ONLY_HTML = process.argv.includes("--only-html");

const WIDTH = 400;
const HEIGHT = 720;

/* --- the real module, inside the fake Foundry --------------------------- */

const { hookInit } = installFoundry({ root: ROOT, language: "en" });
await import(pathToFileURL(path.join(ROOT, "scripts/agent.js")).href);
for (const fn of hookInit) fn();
// The bench calendar starts from 1970: see `worldTime` in the fake Foundry.
await game.settings.set("cprx-agent", "dateZero", "1970-01-01");

const { Agent } = game.modules.get("cprx-agent").api ?? {};
if (!Agent) throw new Error("bench: agent.js did not expose api.Agent during init");

const THEMES = Object.keys(game.settings.settings.get("cprx-agent.theme")?.choices ?? {});
if (!THEMES.length) throw new Error("bench: no theme registered");

/* --- Handlebars as Foundry uses it -------------------------------------- */

const Handlebars = require("handlebars");
Handlebars.registerHelper("localize", (key, options) => {
  const data = options?.hash ?? {};
  return Object.keys(data).length ? game.i18n.format(key, data) : game.i18n.localize(key);
});
require("../partials.cjs").registerPartials(Handlebars, ROOT);
const template = Handlebars.compile(
  fs.readFileSync(path.join(ROOT, "templates/phone.hbs"), "utf8"));

/* --- the scenes ---------------------------------------------------------- */

async function renderScene(scene) {
  const zero = createZero(scene.actor ?? {});
  game.actors.length = 0;
  game.actors.push(zero, ...createOthers());

  const win = new Agent(zero);
  win._unlocked = true;
  if (!scene.banner) win._bannerClosed = Date.now();
  scene.prepare(win);
  const context = await win._prepareContext({});
  return template(context);
}

/** Foundry paths (`modules/cprx-agent/...`) become relative to `output/`. */
function forTheBench(html) {
  const root = path.relative(RENDER, ROOT).split(path.sep).join("/");
  return html.replaceAll("modules/cprx-agent/", `${root}/`);
}

function page(html, theme) {
  const relative = (p) => path.relative(RENDER, p).split(path.sep).join("/");
  const fa = relative(require.resolve("@fortawesome/fontawesome-free/css/all.min.css"));
  return `<!doctype html>
<html><head><meta charset="utf-8">
<link rel="stylesheet" href="${fa}">
${SHEETS.map(f => `<link rel="stylesheet" href="${relative(path.join(ROOT, f))}">`).join("\n")}
<style>
  body { margin: 0; padding: 24px; background: #2b2f36; }
  *, *::before, *::after { animation: none !important; transition: none !important; }
</style>
</head><body>
<div id="bench" class="cprx cprx-agent cprx-agent-phone theme-${theme}"
     style="position: relative; width: ${WIDTH}px; height: ${HEIGHT}px;">
${forTheBench(html)}
</div>
<script>
  // The clock is written by the window's JS after the render: here it is still.
  for (const el of document.querySelectorAll("[data-clock]")) el.textContent = "02:14";
</script>
</body></html>`;
}

/* --- the fonts, without network ------------------------------------------ */

function cssChars() {
  const file = (pack, name) => pathToFileURL(
    require.resolve(`@fontsource/${pack}/files/${name}`)).href;
  const face = (family, pack, weight) => `@font-face {
  font-family: "${family}"; font-style: normal; font-weight: ${weight}; font-display: block;
  src: url("${file(pack, `${pack}-latin-${weight}-normal.woff2`)}") format("woff2");
}`;
  return [
    ...[400, 500, 600, 700].map(p => face("Rajdhani", "rajdhani", p)),
    face("Share Tech Mono", "share-tech-mono", 400)
  ].join("\n");
}

/* --- confronti ----------------------------------------------------------- */

const errors = [];

function compareHtml(key, html) {
  const file = path.join(REFERENCES, `${key}.html`);
  if (SNAPSHOT) return fs.writeFileSync(file, html);
  if (!fs.existsSync(file)) return errors.push(`${key}: missing the HTML reference (--snapshot)`);
  const expected = fs.readFileSync(file, "utf8").replace(/\r\n/g, "\n");
  if (expected === html.replace(/\r\n/g, "\n")) return;
  const a = expected.split("\n"), b = html.split("\n");
  let row = 0;
  while (row < a.length && a[row] === b[row]) row += 1;
  errors.push(`${key}: HTML differs at line ${row + 1}\n` +
    `    before: ${(a[row] ?? "<end>").trim().slice(0, 120)}\n` +
    `    now:    ${(b[row] ?? "<end>").trim().slice(0, 120)}`);
}

async function compareScreenshot(name, shot) {
  const file = path.join(REFERENCES, `${name}.png`);
  if (SNAPSHOT) return fs.writeFileSync(file, shot);
  if (!fs.existsSync(file)) return errors.push(`${name}: missing the reference screenshot (--snapshot)`);

  const { PNG } = require("pngjs");
  const { default: pixelmatch } = await import("pixelmatch");
  const first = PNG.sync.read(fs.readFileSync(file));
  const current = PNG.sync.read(shot);
  if (first.width !== current.width || first.height !== current.height) {
    return errors.push(`${name}: different size (${first.width}×${first.height} → ${current.width}×${current.height})`);
  }
  const diff = new PNG({ width: current.width, height: current.height });
  const different = pixelmatch(first.data, current.data, diff.data, current.width, current.height, { threshold: 0.1 });
  if (different) {
    const where = path.join(RENDER, `${name}-diff.png`);
    fs.writeFileSync(where, PNG.sync.write(diff));
    errors.push(`${name}: ${different} pixels differ (see ${path.relative(ROOT, where)})`);
  }
}

/* --- tour ---------------------------------------------------------------- */

fs.mkdirSync(REFERENCES, { recursive: true });
fs.mkdirSync(RENDER, { recursive: true });

const renders = [];
for (const scene of SCENE) {
  try {
    const html = await renderScene(scene);
    for (const piece of scene.contains ?? []) {
      if (!html.includes(piece)) errors.push(`${scene.key}: missing from the render ${piece}`);
    }
    for (const [piece, howMany] of Object.entries(scene.atLeast ?? {})) {
      const found = html.split(piece).length - 1;
      if (found < howMany) errors.push(`${scene.key}: ${found} times ${piece}, needs ${howMany}`);
    }
    compareHtml(scene.key, html);
    renders.push({ scene, html });
  } catch (error) {
    errors.push(`${scene.key}: the render broke — ${error.stack?.split("\n").slice(0, 3).join(" | ")}`);
  }
}

/** Playwright is not a project dependency: if it is missing, say so. */
function loadPlaywright() {
  try {
    return require("playwright");
  } catch (error) {
    if (error.code !== "MODULE_NOT_FOUND" || !/'playwright'/.test(error.message)) throw error;
    console.log("bench: Playwright is not there. For the screenshots:\n" +
      "  npm install --no-save playwright\n" +
      "  npx playwright install chromium\n" +
      "Or --only-html, which checks only the HTML.");
    process.exit(1);
  }
}

if (!ONLY_HTML) {
  const { chromium } = loadPlaywright();
  const browser = await chromium.launch();
  const context = await browser.newContext({
    viewport: { width: WIDTH + 48, height: HEIGHT + 48 },
    deviceScaleFactor: 1,
    reducedMotion: "reduce"
  });
  // No network: Google's fonts come from the local packages.
  const chars = cssChars();
  await context.route(/^https?:/, (request) =>
    request.request().url().startsWith("https://fonts.googleapis.com/")
      ? request.fulfill({ status: 200, contentType: "text/css", body: chars })
      : request.abort());

  const sheet = await context.newPage();
  for (const { scene, html } of renders) {
    const themes = SCENE_IN_EACH_THEME.includes(scene.key) ? THEMES : ["night"];
    for (const theme of themes) {
      const name = `${scene.key}-${theme}`;
      const file = path.join(RENDER, `${name}.html`);
      fs.writeFileSync(file, page(html, theme));
      await sheet.goto(pathToFileURL(file).href);
      await sheet.evaluate(() => document.fonts.ready);
      const shot = await sheet.locator("#bench").screenshot();
      fs.writeFileSync(path.join(RENDER, `${name}.png`), shot);
      await compareScreenshot(name, shot);
    }
  }
  await browser.close();
}

const snaps = renders.reduce((n, { scene }) =>
  n + (SCENE_IN_EACH_THEME.includes(scene.key) ? THEMES.length : 1), 0);
for (const error of errors) console.log(`BROKEN ${error}`);
console.log(errors.length
  ? `\n${errors.length} problems`
  : `bench: ${renders.length} scenes${ONLY_HTML ? "" : `, ${snaps} screenshots`}${SNAPSHOT ? " snapshotted" : " all good"}`);
process.exit(errors.length ? 1 : 0);
