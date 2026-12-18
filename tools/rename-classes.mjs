/**
 * Phase 1b, step 3: translate CSS classes and custom properties.
 *
 *   node tools/rename-classes.mjs
 *
 * Tokens: `agent-*` and `cprx-*` classes, and `--*` custom properties.
 * Each kebab word goes through the "words" section of tools/dictionary.json.
 * Left for step 6, because their last part is a data key: `app-<app>`,
 * `tema-<theme>`, `macchia-<theme>`, `genere-<genre>` and the
 * `cprx-tasto--<mode>` modifiers.
 * The map is written to the "cssClasses" section.
 */
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const FILE = path.join(ROOT, "tools/dictionary.json");
const dict = JSON.parse(fs.readFileSync(FILE, "utf8"));
const words = dict.words;
const OVERRIDES = dict.classOverrides ?? {};

const RE = /(?<![\w-])(?:agent|cprx)-[a-z0-9-]*[a-z0-9]|(?<![\w-])--[a-z][a-z0-9-]*[a-z0-9]/g;
const SKIP = /^cprx-tasto--/;
const translate = (t) => OVERRIDES[t] ?? (SKIP.test(t) ? t
  : t.split("-").map(p => (p in words ? words[p].replace(/[A-Z]/g, c => "-" + c.toLowerCase()) : p)).join("-"));

const files = execFileSync("git", ["ls-files"], { cwd: ROOT, encoding: "utf8" }).trim().split("\n")
  .filter(f => /\.(js|mjs|cjs|hbs|css|html|json)$/.test(f) && !f.startsWith("tools/") && !f.startsWith("lang/"));
const tokens = new Set();
for (const f of files) for (const m of fs.readFileSync(path.join(ROOT, f), "utf8").matchAll(RE)) tokens.add(m[0]);
const map = {};
const back = new Map();
const problems = [];
for (const t of [...tokens].sort()) {
  const n = translate(t);
  if (back.has(n) && back.get(n) !== t) problems.push(`${back.get(n)} | ${t} -> ${n}`);
  back.set(n, t);
  if (n !== t) map[t] = n;
}
for (const [t, n] of Object.entries(map)) if (tokens.has(n) && !(n in map)) problems.push(`${t} -> ${n} hits an existing token`);
if (problems.length) { console.log(problems.join("\n")); process.exit(1); }
dict.cssClasses = map;
fs.writeFileSync(FILE, JSON.stringify(dict, null, 2) + "\n");
if (process.argv.includes("--dry")) { console.log(JSON.stringify(map, null, 1)); process.exit(0); }
let changed = 0;
for (const f of files) {
  const full = path.join(ROOT, f);
  const before = fs.readFileSync(full, "utf8");
  const after = before.replace(RE, (t) => map[t] ?? t);
  if (after !== before) { fs.writeFileSync(full, after); changed += 1; }
}
console.log(`${Object.keys(map).length} tokens renamed, ${changed} files changed`);
