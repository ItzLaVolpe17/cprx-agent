/**
 * Phase 1b, step 4: translate the `data-action` names.
 *
 *   node tools/rename-actions.mjs [--dry]
 *
 * The names are the keys of `DEFAULT_OPTIONS.actions` in phone.js and
 * console.js; each camelCase word goes through "words". They are rewritten
 * only where they are actions: those keys, `options.actions.<name>`, the
 * `libere` lists, `data-action="..."` attributes (templates, HTML built in
 * JS, selectors, test strings, reference snapshots) and the one context
 * value that feeds `data-action="{{this.azione}}"` (phone/home.js).
 * A blanket replace would also hit Garden and HQ orders that share names
 * (`cancella`, `commenta`). The map goes to the "actions" section.
 */
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const acorn = require("acorn");
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const FILE = path.join(ROOT, "tools/dictionary.json");
const dict = JSON.parse(fs.readFileSync(FILE, "utf8"));
const words = dict.words;
const OVERRIDES = dict.actionOverrides ?? {};
const camel = (n) => OVERRIDES[n] ?? n.split(/(?<=[a-z0-9])(?=[A-Z])/).map((p, i) => {
  const e = words[p.toLowerCase()] ?? p.toLowerCase();
  return i === 0 ? e : e.charAt(0).toUpperCase() + e.slice(1);
}).join("");

function walk(n, f) {
  if (!n || typeof n.type !== "string") return;
  f(n);
  for (const k in n) {
    const v = n[k];
    if (Array.isArray(v)) v.forEach(x => walk(x, f)); else if (v && typeof v.type === "string") walk(v, f);
  }
}
const parse = (t) => acorn.parse(t, { ecmaVersion: "latest", sourceType: "module" });

/* the names */
const names = new Set();
for (const f of ["scripts/phone.js", "scripts/console.js"]) {
  walk(parse(fs.readFileSync(path.join(ROOT, f), "utf8")), (n) => {
    if (n.type === "Property" && !n.computed && n.key.name === "actions" && n.value.type === "ObjectExpression") {
      for (const p of n.value.properties) names.add(p.key.name ?? p.key.value);
    }
  });
}
const map = {};
const back = new Map();
const clashes = [];
for (const n of names) {
  const e = camel(n);
  if (back.has(e)) clashes.push(`${back.get(e)} | ${n} -> ${e}`);
  back.set(e, n);
  if (e !== n) map[n] = e;
}
for (const [n, e] of Object.entries(map)) if (names.has(e) && !(e in map)) clashes.push(`${n} -> ${e} hits an existing action`);
if (clashes.length) { console.log(clashes.join("\n")); process.exit(1); }
dict.actions = map;
fs.writeFileSync(FILE, JSON.stringify(dict, null, 2) + "\n");
if (process.argv.includes("--dry")) { console.log(JSON.stringify(map, null, 1)); process.exit(0); }

const word = new RegExp(`\\b(${Object.keys(map).sort((a, b) => b.length - a.length).join("|")})\\b`, "g");
const inAttr = (text) => text.replace(/data-action=(\\?["'])((?:(?!\1).)*)\1/g,
  (m, q, v) => `data-action=${q}${v.replace(word, x => map[x])}${q}`);

const files = execFileSync("git", ["ls-files"], { cwd: ROOT, encoding: "utf8" }).trim().split("\n")
  .filter(f => /\.(js|mjs|cjs|hbs|html)$/.test(f) && !f.startsWith("tools/"));
let changed = 0;
for (const f of files) {
  const full = path.join(ROOT, f);
  const before = fs.readFileSync(full, "utf8");
  let after = before;
  if (f.startsWith("scripts/") && f.endsWith(".js")) {
    const edits = [];
    walk(parse(before), (n) => {
      if (n.type === "Property" && !n.computed && n.key.name === "actions" && n.value.type === "ObjectExpression") {
        for (const p of n.value.properties) if (map[p.key.name]) edits.push([p.key.start, p.key.end, map[p.key.name]]);
      }
      if (n.type === "MemberExpression" && !n.computed && n.object.type === "MemberExpression"
        && !n.object.computed && n.object.property.name === "actions" && map[n.property.name]) {
        edits.push([n.property.start, n.property.end, map[n.property.name]]);
      }
      if (n.type === "Property" && !n.computed && n.key.name === "libere" && n.value.type === "ArrayExpression") {
        for (const e of n.value.elements) if (e.type === "Literal" && map[e.value]) edits.push([e.start, e.end, JSON.stringify(map[e.value])]);
      }
      if (f === "scripts/phone/home.js" && n.type === "Property" && !n.computed && n.key.name === "azione"
        && n.value.type === "ConditionalExpression") {
        for (const e of [n.value.consequent, n.value.alternate]) if (e.type === "Literal" && map[e.value]) edits.push([e.start, e.end, JSON.stringify(map[e.value])]);
      }
    });
    for (const [s, e, r] of edits.sort((a, b) => b[0] - a[0])) after = after.slice(0, s) + r + after.slice(e);
  }
  after = inAttr(after);
  if (after !== before) { fs.writeFileSync(full, after); changed += 1; }
}
console.log(`${Object.keys(map).length} actions renamed, ${changed} files changed`);
