/**
 * Phase 1b, step 2: translate the language keys (`CPRX.*`).
 *
 *   node tools/rename-keys.mjs          writes the "langKeys" section and applies it
 *
 * A key is cut into segments on "." and "_". A segment that starts with a
 * capital is a run of words and each word goes through the "words" section;
 * a segment that starts lower-case is a data key (`CPRX.Hq_riduzione_Note`:
 * "riduzione" is the id of an HQ upgrade) and is left alone until step 6
 * translates the data. Keys built at runtime by capitalising a data value
 * (`CPRX.Stato${Cap(s)}`) keep that last word for the same reason.
 *
 * The same fragment rule is applied to the static parts of template literals
 * that start with `CPRX.`, so `CPRX.Qg_${k}_Nota` and the key
 * `CPRX.Qg_riduzione_Nota` move together.
 */
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const FILE = path.join(ROOT, "tools/dictionary.json");
const dict = JSON.parse(fs.readFileSync(FILE, "utf8"));
const words = dict.words;

/* runtime-built keys: prefix + capitalised data value */
const PROTECTED = {
  PatchVuoto: ["Bozze", "Pubblicate", "Top", "Risposte"],
  Patch: ["Bozze", "Pubblicate", "Top", "Risposte"],
  Stato: ["Proposto", "Corso", "Concluso", "Fallito"],
  BdFiltro: ["Vista", "Udito", "Olfatto", "Tatto", "Emozioni"],
  HusEsito: ["Bene", "Male", "Guai"]
};

const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
function camel(segment) {
  return segment.split(/(?<=[a-z0-9])(?=[A-Z])/)
    .map(w => (w.toLowerCase() in words ? cap(words[w.toLowerCase()]) : w)).join("");
}
function sub(segment) {
  if (!/^[A-Z]/.test(segment)) return segment;
  for (const [prefix, values] of Object.entries(PROTECTED)) {
    const rest = segment.slice(prefix.length);
    if (segment.startsWith(prefix) && values.includes(rest)) return camel(prefix) + rest;
  }
  return camel(segment);
}
const fragment = (f) => f.split(".").map(s => s.split("_").map(sub).join("_")).join(".");

/* the map */
const it = JSON.parse(fs.readFileSync(path.join(ROOT, "lang/it.json"), "utf8"));
const map = {};
const seen = new Map();
const OVERRIDES = dict.keyOverrides ?? {};
const collisions = [];
for (const key of Object.keys(it)) {
  const next = OVERRIDES[key] ?? fragment(key);
  if (seen.has(next)) collisions.push(`${seen.get(next)} | ${key} -> ${next}`);
  seen.set(next, key);
  if (next !== key) map[key] = next;
}
if (collisions.length) { console.log(collisions.join("\n")); process.exit(1); }
for (const [a, b] of Object.entries(map)) if (b in it && !(b in map)) throw new Error(`${a} -> ${b} hits an existing key`);
dict.langKeys = map;
fs.writeFileSync(FILE, JSON.stringify(dict, null, 2) + "\n");

/* apply: full tokens, and static parts of `CPRX.` template literals */
const tracked = execFileSync("git", ["ls-files"], { cwd: ROOT, encoding: "utf8" }).trim().split("\n")
  .filter(f => /\.(js|mjs|cjs|hbs|json|html)$/.test(f) && !f.startsWith("tools/"));
let changed = 0;
for (const f of tracked) {
  const full = path.join(ROOT, f);
  const before = fs.readFileSync(full, "utf8");
  let after = before.replace(/`CPRX\.(?:[^`$]|\$(?!\{)|\$\{[^}]*\})*`/g, (lit) =>
    lit.replace(/(^`|\})((?:[^$`]|\$(?!\{))*)/g, (m, open, text) => open + fragment(text)));
  after = after.replace(/CPRX\.[A-Za-z0-9_.]*[A-Za-z0-9_]/g, (t) => OVERRIDES[t] ?? fragment(t));
  if (after !== before) { fs.writeFileSync(full, after); changed += 1; }
}
console.log(`${Object.keys(map).length} keys renamed, ${changed} files changed`);
