/**
 * The transitions (Phase 2) played for real, in Chromium, on the bench's
 * pages: `scripts/phone/transitions.js` and `scripts/motion.js` run on a
 * stand-in window whose element is the bench's phone, and each test swaps
 * the screen part the way Foundry does (snapshot, replace, play).
 *
 * It checks what the Node checks cannot: that an App grows from the tile
 * you pressed, that the ghost of "back home" appears and goes away, that a
 * tab slides only its panel, that only a new bubble rises, that reduced
 * fades and off plays nothing, and that a render arriving mid-animation
 * cancels it and leaves nothing behind.
 *
 * Like the screenshots it needs Playwright, and the bench's pages:
 *
 *     node test/bench/bench.mjs --only-html && node test/bench/motion.mjs
 */
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import fs from "node:fs";
import path from "node:path";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const OUT = path.join(ROOT, "test/bench/output");

const strip = (file) => fs.readFileSync(path.join(ROOT, file), "utf8")
  .replace(/^import \{[\s\S]*?\} from "[^"]+";\n/gm, "").replace(/^export /gm, "");
const lib = `
  const now = () => Date.now();
  ${strip("scripts/motion.js")}
  const BOUND = new WeakMap();
  ${/export function bindOnce[\s\S]*?\n\}\n/.exec(fs.readFileSync(path.join(ROOT, "scripts/common.js"), "utf8"))[0].replace("export ", "")}
  ${strip("scripts/phone/transitions.js")}
  window.__m = { methods, viewOf };
`;
const partOf = (name) => {
  const html = fs.readFileSync(path.join(OUT, `${name}.html`), "utf8");
  const start = html.indexOf('<div class="agent-part agent-part-screen"');
  const end = html.indexOf('<div class="agent-part agent-part-dock"');
  return html.slice(start, html.lastIndexOf("</div>", end) + 6);
};

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 700, height: 1000 } });
const results = [];
const check = (name, ok, extra = "") => results.push(`${ok ? "ok  " : "NO  "} ${name} ${extra}`);

async function setup(from, mode = "full") {
  await page.goto("file://" + path.join(OUT, `${from}.html`));
  await page.addScriptTag({ content: lib });
  await page.evaluate((chosen) => {
    const root = document.getElementById("bench");
    root.classList.add(`motion-${chosen}`);
    const win = Object.assign({ element: root, _running: [] }, window.__m.methods);
    win._hookMotionOrigin();
    window.__win = win;
  }, mode);
}
// Swaps the screen part like Foundry, with the snapshot in between, then plays.
async function go(prevCtx, nextCtx, nextPart, { press = null, scroll = 0, sync = null } = {}) {
  return page.evaluate((args) => {
    const { prevCtx: before, nextCtx: after, nextPart: html, press: pressed, scroll: down, sync: app } = args;
    const win = window.__win;
    if (pressed) {
      const shell = document.querySelector(".agent-shell").getBoundingClientRect();
      const tile = [...document.querySelectorAll(`[data-action="openApp"][data-app="${pressed}"]`)].find(t => {
        const r = t.getBoundingClientRect();
        return r.width > 0 && r.left >= shell.left && r.right <= shell.right && r.top >= shell.top && r.bottom <= shell.bottom;
      });
      window.__pressed = !!tile;
      if (!tile) return { count: -1 };
      tile.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }));
    }
    win._view = window.__m.viewOf(before);
    const prior = document.querySelector('[data-application-part="screen"]');
    const oldRoot = prior.firstElementChild;
    if (down) oldRoot.scrollTop = down;
    const scrolled = oldRoot.scrollTop;
    const accent = getComputedStyle(oldRoot).getPropertyValue("--agent-accent").trim();
    const t = document.createElement("template");
    t.innerHTML = html.trim();
    const fresh = t.content.firstElementChild;
    fresh.setAttribute("data-application-part", "screen");
    win._snapshotScreen(prior);
    prior.replaceWith(fresh);
    // What `_syncShell()` does at the top of the real `_onRender`.
    if (app) document.querySelector(".agent-shell").className = `agent-shell app-${app}`;
    win._playTransition(after);
    const ghostRoot = document.querySelector(".agent-motion-ghost .agent-screen, .agent-screen.agent-motion-ghost");
    const anims = document.getAnimations();
    return {
      count: anims.length,
      frames: anims.map(a => a.effect.getKeyframes().map(k => ({ transform: k.transform, opacity: k.opacity }))),
      durations: anims.map(a => a.effect.getTiming().duration),
      ghost: !!document.querySelector(".agent-motion-ghost"),
      origin: anims[0]?.effect.target.style.transformOrigin ?? "",
      scrolled, ghostScroll: ghostRoot?.scrollTop ?? null,
      accent, ghostAccent: ghostRoot ? getComputedStyle(ghostRoot).getPropertyValue("--agent-accent").trim() : null
    };
  }, { prevCtx, nextCtx, nextPart, press, scroll, sync });
}

const HOME = { viewHome: true, appCurrent: "home" };
const BANK = { viewBank: true, appCurrent: "bank" };

// open from the tile
await setup("home-app-night");
let r = await go(HOME, BANK, partOf("bank-night"), { press: "bank" });
check("open: one animation", r.count === 1, JSON.stringify(r.durations));
check("open: grows from the tile", /translate\(.*scale\(/.test(r.frames[0]?.[0]?.transform ?? ""), r.frames[0]?.[0]?.transform);
check("open: 220 ms, corner origin", r.durations[0] === 220 && r.origin.startsWith("0px 0px"), r.origin);

// interrupted: another render 50 ms later cancels and cleans up
r = await page.evaluate(async () => {
  await new Promise(res => setTimeout(res, 50));
  window.__win._playTransition({ viewBank: true, appCurrent: "bank" });
  return { count: document.getAnimations().length };
});
check("interrupt: the running open is cancelled", r.count === 0);

// close into the tile, ghost removed afterwards
await setup("bank-night");
r = await go(BANK, HOME, partOf("home-app-night"));
check("close: one animation with a ghost", r.count === 1 && r.ghost, JSON.stringify(r));
check("close: 180 ms, fades to 0", r.durations[0] === 180 && Number(r.frames[0].at(-1).opacity) === 0);
await page.waitForTimeout(400);
check("close: the ghost is gone after", !(await page.evaluate(() => !!document.querySelector(".agent-motion-ghost"))));

// close from a scrolled App, after the shell went back to home: the ghost
// is the screen you left — same scroll, same App colours
await setup("bank-night");
r = await go(BANK, HOME, partOf("home-app-night"), { scroll: 200, sync: "home" });
check("close: the ghost keeps the scroll", r.scrolled > 0 && r.ghostScroll === r.scrolled, `${r.scrolled} -> ${r.ghostScroll}`);
check("close: the ghost keeps the App's colours", !!r.accent && r.ghostAccent === r.accent, `${r.accent} -> ${r.ghostAccent}`);

// unlock in reduced and off: the accent flash must not become a solid block
for (const mode of ["reduced", "off"]) {
  await setup("lock-night", mode);
  const cover = await page.evaluate(() => {
    const root = document.getElementById("bench");
    root.classList.add("in-unlock");
    const after = getComputedStyle(document.querySelector(".agent-shell"), "::after");
    return { display: after.display, opacity: Number(after.opacity), content: after.content };
  });
  check(`${mode}: unlock does not cover the screen`, cover.display === "none" || cover.content === "none" || cover.opacity < 0.3, JSON.stringify(cover));
}

// close interrupted: ghost removed at once
await setup("bank-night");
await go(BANK, HOME, partOf("home-app-night"));
const ghostAfter = await page.evaluate(() => { window.__win._playTransition({ viewHome: true, appCurrent: "home" }); return !!document.querySelector(".agent-motion-ghost"); });
check("close interrupted: no ghost left", !ghostAfter);

// tab
await setup("phone-keypad-night");
r = await go({ viewPhone: true, appCurrent: "phone", phoneSheet: "keypad" },
  { viewPhone: true, appCurrent: "phone", phoneSheet: "recent" }, partOf("phone-recent-night"));
check("tab: the panel slides", r.count > 0 && r.frames.every(f => /translateX\(-?16px\)/.test(f[0].transform)), JSON.stringify(r.frames[0]?.[0]));
check("tab: header and bar stay still", await page.evaluate(() => document.getAnimations().every(a => !a.effect.target.matches("header, [data-motion-tabs]"))));

// bubble: one new entry rises, the rest stay
await setup("conversation-night");
const conv = partOf("conversation-night");
const withNew = conv.replace(/(<li class="agent-bubble[^>]*data-entry=")([^"]*)("[\s\S]*?<\/li>)(?![\s\S]*<li class="agent-bubble)/,
  (all, a, id, b) => `${all}\n${a}fresh-one${b}`);
const C = { viewConversation: true, appCurrent: "messages", keyThread: "555" };
r = await go(C, C, withNew);
check("bubble: only the new one rises", r.count === 1 && r.durations[0] === 160, JSON.stringify(r.durations));
r = await go(C, C, withNew);
check("bubble: a redraw with nothing new moves nothing", r.count === 0);

// reduced: fades only
await setup("home-app-night", "reduced");
r = await go(HOME, BANK, partOf("bank-night"), { press: "bank" });
check("reduced: a fade, no transform", r.count === 1 && r.frames[0].every(k => !k.transform || k.transform === "none") && r.durations[0] === 150, JSON.stringify(r.frames[0]));

// off: nothing
await setup("home-app-night", "off");
r = await go(HOME, BANK, partOf("bank-night"), { press: "bank" });
check("off: nothing plays", r.count === 0);

// in-place update: nothing
await setup("bank-night");
r = await go(BANK, BANK, partOf("bank-night"));
check("in place: nothing plays", r.count === 0);

await browser.close();
console.log(results.join("\n"));
const failed = results.filter(l => l.startsWith("NO")).length;
console.log(failed ? `motion: ${failed} of ${results.length} failed` : `motion: all good (${results.length})`);
process.exit(failed ? 1 : 0);
