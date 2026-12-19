/**
 * Phase 1b, step 5b: the names step 5 left behind.
 *
 *   node tools/rename-tail.mjs --plan    reports every replacement, touches nothing
 *   node tools/rename-tail.mjs           applies them
 *
 * Step 5 cut names into words and never touched a whole name of three letters
 * or fewer, so short Italian locals (`mio`, `ora`, `chi`, `qg`) survived, and
 * so did the verb prefixes `ha` (has) and `e` (is), which were not in the
 * word list. A few names were also translated wrong: "oggetto" is both
 * "subject" and "item", and the setting that asks for the Agent item became
 * `requestSubject`.
 *
 * This tool takes an explicit map, the "tail" section of dictionary.json,
 * from whole name to whole name. No word splitting: each entry was chosen by
 * reading its uses.
 *
 * Where it looks, and how:
 *   - JS (scripts, checks, tests): Identifier tokens equal to a key, and
 *     string tokens whose whole content equals a key (flag keys, setting
 *     keys, error codes, function names the checks extract by name);
 *   - templates: inside mustaches, every path segment outside quotes; outside
 *     mustaches, the words of a class attribute;
 *   - CSS and reference HTML: class names, as `.name` in CSS and as a word of
 *     a class attribute in HTML;
 *   - everywhere: `CPRX.<key>` language keys, and the keys of both lang files.
 *
 * A key can be limited to some files with "tailFiles" (same name, other
 * meaning elsewhere: `due` is "two" in the arena and "owed" in the bank).
 */
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const require = createRequire(import.meta.url);
const espree = require(path.join(ROOT, "node_modules/espree"));
const DICT = path.join(ROOT, "tools/dictionary.json");
const dict = JSON.parse(fs.readFileSync(DICT, "utf8"));
const MAP = Object.assign(Object.create(null), dict.tail);
const ONLY = Object.assign(Object.create(null), dict.tailFiles);
const PLAN = process.argv.includes("--plan");

const files = execFileSync("git", ["ls-files"], { cwd: ROOT, encoding: "utf8" })
  .split("\n").filter(Boolean)
  .filter(f => !f.startsWith("tools/") && !f.startsWith("docs/") && !/\.md$/.test(f))
  .filter(f => /\.(js|mjs|cjs|hbs|css|html|json)$/.test(f))
  .filter(f => !/^(package(-lock)?|module)\.json$/.test(f));

const allowed = (key, file) => !ONLY[key] || ONLY[key].some(p => file.startsWith(p));
const report = new Map();
const note = (file, kind, from) => {
  const k = `${from} -> ${MAP[from]} [${kind}]`;
  report.set(k, (report.get(k) ?? new Set()).add(file));
};

/** Replace spans (sorted, non-overlapping) in a string. */
function splice(src, spans) {
  let out = "", at = 0;
  for (const s of spans.sort((a, b) => a.start - b.start)) {
    out += src.slice(at, s.start) + s.text;
    at = s.end;
  }
  return out + src.slice(at);
}

const langKey = (src, file) => src.replace(/\bCPRX\.([A-Za-z0-9_]+)\b/g, (m, k) => {
  if (!(k in MAP) || !allowed(k, file)) return m;
  note(file, "lang", k);
  return `CPRX.${MAP[k]}`;
});

function doJs(src, file) {
  let toks;
  for (const sourceType of ["module", "script"]) {
    try { toks = espree.tokenize(src, { ecmaVersion: "latest", sourceType, range: true }); break; }
    catch { /* try the other */ }
  }
  if (!toks) throw new Error(`${file}: does not tokenize`);
  const spans = [];
  for (const t of toks) {
    if ((t.type === "Identifier" || t.type === "PrivateIdentifier") && t.value in MAP && allowed(t.value, file)) {
      note(file, "id", t.value);
      spans.push({ start: t.range[0], end: t.range[1], text: MAP[t.value] });
    } else if (t.type === "String") {
      const inner = t.value.slice(1, -1);
      if (inner in MAP && allowed(inner, file)) {
        note(file, "str", inner);
        spans.push({ start: t.range[0] + 1, end: t.range[1] - 1, text: MAP[inner] });
      } else {
        const fixed = classWords(inner, file);
        if (fixed !== inner) spans.push({ start: t.range[0] + 1, end: t.range[1] - 1, text: fixed });
      }
    }
  }
  return langKey(splice(src, spans), file);
}

/** Class-name keys inside markup or class lists held in a string. */
function classWords(text, file) {
  return text.replace(/(class="|agent-[\w-]+ )([^"]*)/g, (m, lead, rest) =>
    lead + rest.replace(/[\w-]+/g, w => (CLASSES.has(w) && allowed(w, file)) ? (note(file, "class", w), MAP[w]) : w));
}

const CLASSES = new Set(dict.tailClasses ?? []);

function doHbs(src, file) {
  src = src.replace(/\{\{(?!!)([^}]*)\}\}/g, (m, body) => {
    const parts = body.split(/("[^"]*")/);
    const out = parts.map(p => p.startsWith('"') ? p : p.replace(/[A-Za-z_][\w]*/g, w =>
      (w in MAP && allowed(w, file)) ? (note(file, "hbs", w), MAP[w]) : w)).join("");
    return `{{${out}}}`;
  });
  src = src.replace(/class="([^"]*)"/g, (m, v) => `class="${v.replace(/(?<![{\w-])[\w-]+(?![\w-])/g, w =>
    (CLASSES.has(w) && allowed(w, file)) ? (note(file, "class", w), MAP[w]) : w)}"`);
  return langKey(src, file);
}

function doCss(src, file) {
  return src.replace(/\.([\w-]+)/g, (m, w) => (CLASSES.has(w) && allowed(w, file)) ? (note(file, "class", w), `.${MAP[w]}`) : m);
}

function doHtml(src, file) {
  return src.replace(/class="([^"]*)"/g, (m, v) => `class="${v.replace(/[\w-]+/g, w =>
    (CLASSES.has(w) && allowed(w, file)) ? (note(file, "class", w), MAP[w]) : w)}"`);
}

function doLang(src, file) {
  const data = JSON.parse(src);
  const out = {};
  for (const [k, v] of Object.entries(data)) {
    const m = /^CPRX\.(.+)$/.exec(k);
    if (m && m[1] in MAP) { note(file, "langkey", m[1]); out[`CPRX.${MAP[m[1]]}`] = v; }
    else out[k] = v;
  }
  return JSON.stringify(out, null, 2) + "\n";
}

let changed = 0;
for (const file of files) {
  const full = path.join(ROOT, file);
  const src = fs.readFileSync(full, "utf8");
  let out;
  if (/^lang\/.*\.json$/.test(file)) out = doLang(src, file);
  else if (file.endsWith(".json")) continue;
  else if (/\.(js|mjs|cjs)$/.test(file)) out = doJs(src, file);
  else if (file.endsWith(".hbs")) out = doHbs(src, file);
  else if (file.endsWith(".css")) out = doCss(src, file);
  else out = doHtml(src, file);
  if (out !== src) { changed++; if (!PLAN) fs.writeFileSync(full, out); }
}
for (const [k, set] of [...report].sort()) console.log(`${k}  ${set.size} file(s)${process.argv.includes("--files") ? "  " + [...set].join(" ") : ""}`);
console.log(`${changed} files ${PLAN ? "would change" : "changed"}`);
