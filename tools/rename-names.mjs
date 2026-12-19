/**
 * Phase 1b, step 5: translate every remaining name.
 *
 *   node tools/rename-names.mjs --plan    writes the "names" section and reports, touches nothing else
 *   node tools/rename-names.mjs           writes the "names" section and applies it
 *
 * A name is cut into words (camelCase, PascalCase, kebab-case, snake_case,
 * UPPER_SNAKE) and every word goes through the "words" section; the result
 * is put back together in the same style. So `contaCaratteri`,
 * `data-conta-caratteri` and `CONTA_CARATTERI` move together, and a flag key,
 * the setting that reads it, the template path and the test context all get
 * the same English name.
 *
 * Where it looks:
 *   - JS (scripts, checks, tests): identifiers, property keys, and the name
 *     pieces of string literals and template quasis that are names or
 *     selectors or markup. A string with spaces that is not markup is prose
 *     and is left alone;
 *   - templates: inside mustaches every path segment, hash key and string;
 *     outside, data-* attribute names and the values of name-like
 *     attributes;
 *   - CSS: selectors and keyframe names;
 *   - lang files: the lower-case (data) segments of the keys, and the data
 *     words that runtime-built keys carry;
 *   - reference HTML (snapshots, bench, tour): the same tag rule as the
 *     templates, plus the file names that come from case and scene names.
 *
 * What it never touches: a whole name of three letters or fewer (`a`, `i`,
 * `e` are loop and callback variables), anything in "nameProtected", regex
 * literals, prose, and text between tags.
 *
 * Every target is checked: two names that become one, a name that becomes an
 * existing name, a reserved word or a browser/Foundry global is a collision,
 * and the run stops until "nameOverrides" settles it.
 */
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const require = createRequire(path.join(ROOT, "x.js"));
const acorn = require("acorn");
const FILE = path.join(ROOT, "tools/dictionary.json");
const dict = JSON.parse(fs.readFileSync(FILE, "utf8"));
const WORDS = Object.assign(Object.create(null), dict.words);
const OVERRIDES = Object.assign(Object.create(null), dict.nameOverrides ?? {});
/* names of the browser and of JavaScript (every property along the prototype
   chains of window, document, elements, events and the built-ins, dumped from
   Chromium into tools/api-names.json): `isFinite` must not become `isFinished`
   because "finite" is also an Italian word */
const API = JSON.parse(fs.readFileSync(path.join(ROOT, "tools/api-names.json"), "utf8"));
const PROTECTED = new Set(["data", ...API, ...(dict.nameProtected ?? [])]);
const PLAN = process.argv.includes("--plan");
/* --only=<file>: a later pass that touches only the names holding one of
   these words. The tree is English by then, and English names that hold an
   Italian homograph ("note") must not be translated twice. */
const ONLY_ARG = process.argv.find(a => a.startsWith("--only="));
const ONLY = ONLY_ARG ? new Set(Object.keys(JSON.parse(fs.readFileSync(path.resolve(ROOT, ONLY_ARG.slice(7)), "utf8")))) : null;
/* a word that is a reserved word or a global as a local gets another name there */
const inOnly = (o) => Object.fromEntries(Object.entries(o).filter(([k]) => !ONLY || split(k).some(w => ONLY.has(w.toLowerCase()))));
const BIND = Object.assign(Object.create(null), inOnly(dict.nameBindOverrides ?? {}));
/* a word with two meanings in this code: per file, by token */
const BYFILE = ONLY ? {} : dict.nameFileOverrides ?? {};
/* one token, one name, whatever its words say */
const EXACT = Object.assign(Object.create(null), inOnly(dict.nameExact ?? {}));
/* a name of three letters or fewer is never translated as a local (`a`, `i`,
   `qg` in a loop), but these are keys and values in the data and are: */
const SHORT = Object.assign(Object.create(null), ONLY ? {} : dict.nameShort ?? {});
const SHORT_NOT_STRING = new Set(["a", "da"]); /* "a" is also the anchor tag */
/* the handlers follow the actions renamed in step 4: _onPostaInvia -> _onConsoleMailSend */
const ACTIONS = Object.assign(Object.create(null), Object.fromEntries(
  Object.entries(dict.actions ?? {}).map(([a, b]) => ["_on" + a.charAt(0).toUpperCase() + a.slice(1), "_on" + b.charAt(0).toUpperCase() + b.slice(1)])));

/* ---------- words ---------- */

const PREFIX = /^[_#$]*/;
function split(core) {
  return core.split(/[-_]+|(?<=[a-z0-9])(?=[A-Z])|(?<=[A-Z])(?=[A-Z][a-z])/).filter(Boolean);
}
function style(core) {
  if (/^[A-Z0-9]+(_[A-Z0-9]+)+$/.test(core) || /^[A-Z]{2,}[0-9]*$/.test(core)) return "upper";
  if (core.includes("-")) return "kebab";
  if (core.includes("_")) return "snake";
  if (/^[A-Z]/.test(core)) return "pascal";
  return "camel";
}
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
function build(words, kind, sep) {
  switch (kind) {
    case "upper": return words.map(w => w.toUpperCase()).join("_");
    case "kebab": return words.join(sep ?? "-");
    case "snake": return words.join("_");
    case "pascal": return words.map(cap).join("");
    default: return words[0] + words.slice(1).map(cap).join("");
  }
}
const english = (v) => split(v).map(w => w.toLowerCase());

/** The English name, or null when the name has no Italian word in it. */
function translate(token, inCompound = false) {
  if (!token || PROTECTED.has(token) || token.startsWith("fa-")) return null; /* Font Awesome */
  /* the module's classes and custom properties are English since step 3
     ("note" there is the English singular); only the "--" modifiers waited */
  if (/^(--)?(agent|cprx)-/.test(token) && !/[a-z]--[a-z]/.test(token)) return null;
  if (token in EXACT) return EXACT[token] === token ? null : EXACT[token];
  if (!ONLY && token in ACTIONS) return ACTIONS[token] === token ? null : ACTIONS[token];
  if (/^data-./.test(token)) {
    /* data-per and data-chi slipped through as short words: an attribute
       name is never prose, so the short list applies; and the result is
       lower-case kebab, as the browser will read it */
    const bare = token.slice(5);
    const rest = /^[a-z]+$/.test(bare) && bare in SHORT && !SHORT_NOT_STRING.has(bare) ? SHORT[bare] : translate(bare);
    return rest ? "data-" + rest.replace(/[A-Z]/g, (c) => "-" + c.toLowerCase()) : null;
  }
  const prefix = token.match(PREFIX)[0];
  const core = token.slice(prefix.length);
  if (!core) return null;
  const trail = core.match(/[-_]+$/)?.[0] ?? "";
  const lead = core.match(/^[-_]+/)?.[0] ?? "";
  const body = core.slice(lead.length, core.length - trail.length);
  if (!body) return null;
  /* kebab: each segment in its own style, so watchNota-3 -> watchNote-3 */
  if (/[a-z0-9]-[a-zA-Z0-9]/.test(body) && !body.includes("--")) {
    const segs = body.split("-");
    /* a lower-case segment stays lower-case: data-quanto -> data-how-much,
       or the browser lower-cases the attribute and dataset.howMuch misses it */
    const outSegs = segs.map(g => { const t = translate(g, true) ?? g; return /^[a-z0-9]+$/.test(g) ? t.replace(/[A-Z]/g, (c) => "-" + c.toLowerCase()) : t; });
    const r = prefix + lead + outSegs.join("-") + trail;
    return r === token ? null : r;
  }
  const parts = split(body);
  const lower = parts.map(p => p.toLowerCase());
  if (!lower.some(w => w in WORDS)) return null;
  if (ONLY && !lower.some(w => ONLY.has(w))) return null;
  if (parts.length === 1 && body.length <= 3 && !inCompound) return null;
  const kind = style(body);
  const key = lower.join(" ");
  let out;
  if (key in OVERRIDES) out = english(OVERRIDES[key]);
  else out = lower.flatMap(w => (w in WORDS ? english(WORDS[w]) : [w]));
  const sep = kind === "kebab" && body.includes("--") ? null : undefined;
  let rebuilt = build(out, kind, sep);
  /* keep "--" modifiers: cprx-tasto--flottante */
  if (body.includes("--")) {
    rebuilt = body.split("--").map(piece => translate(piece) ?? piece).join("--");
  }
  const result = prefix + lead + rebuilt + trail;
  return result === token ? null : result;
}

/* a path to a tracked file or folder, other than the assets (they move here) */
const TRACKED = execFileSync("git", ["ls-files"], { cwd: ROOT, encoding: "utf8" }).trim().split("\n");
const PATHS = new Set(TRACKED.flatMap(f => f.split("/").map((_, i, a) => a.slice(0, i + 1).join("/"))));
function isPath(value) {
  if (/assets\//.test(value) || !/[/.]/.test(value)) return false;
  const v = value.replace(/^((\.\.?)?\/)+/, "").replace(/^modules\/cprx-agent\//, "");
  return PATHS.has(v) || [...PATHS].some(p => p.endsWith("/" + v) && /\.[a-z]+$/.test(v));
}

/* ---------- scanners: each returns [{start, end, text}] of name pieces ---------- */

const NAME = /[A-Za-z_$#][A-Za-z0-9_$-]*/g;
const WORDLIKE = /^([A-Z][a-z]+|[A-Z]{3,})$/; /* "Notte", "Paga": a word shown to the player, not a name */
const EXTENSION = /^(png|jpe?g|webp|svg|hbs|m?js|cjs|css|json|html|ogg|mp3|wav)$/;
function pieces(text, offset, out, role) {
  for (const m of text.matchAll(NAME)) if (!WORDLIKE.test(m[0]) && !(text[m.index - 1] === "." && EXTENSION.test(m[0]))) out.push({ start: offset + m.index, end: offset + m.index + m[0].length, text: m[0], role });
}

/* the data words that runtime-built keys carry capitalised: CPRX.State${cap(s)} */
const KEY_DATA = ["Bozze", "Pubblicate", "Risposte", "Proposto", "Corso", "Concluso", "Fallito", "Vista", "Udito", "Olfatto", "Tatto", "Emozioni", "Bene", "Male", "Guai"];
/** a lang key: its capitalised segments are English since step 2; the
    lower-case ones are data, and so is a capitalised data word at the end */
function langKey(text, offset, out) {
  let pos = 0;
  for (const seg of text.split(/([._])/)) {
    if (seg && /^[a-z][A-Za-z0-9-]*$/.test(seg)) out.push({ start: offset + pos, end: offset + pos + seg.length, text: seg, role: "langkey" });
    else if (seg && /^[A-Z]/.test(seg)) {
      const tail = KEY_DATA.find(w => seg.endsWith(w) && seg.length > w.length);
      if (tail) out.push({ start: offset + pos + seg.length - tail.length, end: offset + pos + seg.length, text: tail, role: "langkey" });
    }
    pos += seg.length;
  }
}

function stringPieces(value, offset, out, role) {
  if (value.startsWith("CPRX.")) return langKey(value, offset, out);
  if (isPath(value)) return; /* a file or folder of the repository: step 7 renames the test ones */
  const markup = /[<[]|="|^\s*[.#]/.test(value) || (/^[a-z0-9 _-]+$/.test(value) && /\b(agent|cprx)-/.test(value));
  if (/\s/.test(value) && !markup) return; /* prose */
  if (markup) return markupPieces(value, offset, out, role);
  pieces(value, offset, out, role);
}

/** HTML or a selector: tag names and English attributes are English already; text between tags is prose */
function markupPieces(text, offset, out, role) {
  /* drop text nodes */
  const keep = [];
  let inTag = !/</.test(text);
  let start = 0;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === "<") { if (!inTag) { start = i; inTag = true; } }
    else if (c === ">" && /</.test(text)) { keep.push([start, i + 1]); inTag = false; }
  }
  if (!/</.test(text)) keep.push([0, text.length]);
  else if (inTag) keep.push([start, text.length]);
  const TEXTY = /\b(title|placeholder|aria-label|alt|style)\s*=\s*"[^"]*"|\b(?!class\b)[a-z-]+\s*=\s*"[^"]*\s[^"]*"/g;
  for (const [a, b] of keep) {
    const chunk = text.slice(a, b);
    const blank = chunk.replace(TEXTY, (m) => " ".repeat(m.length));
    pieces(blank, offset + a, out, role);
  }
}

function walk(node, f, parent = null) {
  if (!node || typeof node.type !== "string") return;
  f(node, parent);
  for (const k in node) {
    if (k === "parent") continue;
    const v = node[k];
    if (Array.isArray(v)) v.forEach(x => walk(x, f, node));
    else if (v && typeof v.type === "string") walk(v, f, node);
  }
}
/** is this identifier a property name rather than a binding? */
function propertyRole(n, parent) {
  if (!parent) return "bind";
  if (parent.type === "MemberExpression" && parent.property === n && !parent.computed) return "prop";
  if ((parent.type === "Property") && parent.key === n && !parent.computed) return parent.shorthand ? "both" : "prop";
  if ((parent.type === "MethodDefinition" || parent.type === "PropertyDefinition") && parent.key === n && !parent.computed) return "prop";
  return "bind";
}

/* a string of code that a check runs in a vm */
const CODE = /\b(const|let|return|function|this)\b|=>|\(\{|=\s*\{/;
function scanJs(file, text) {
  const out = [];
  const ast = acorn.parse(text, { ecmaVersion: "latest", sourceType: /\.cjs$/.test(file) ? "script" : "module", allowHashBang: true, allowReturnOutsideFunction: true });
  walk(ast, (n, parent) => {
    if (n.type === "Identifier" || n.type === "PrivateIdentifier") {
      const r = n.type === "PrivateIdentifier" ? "prop" : propertyRole(n, parent);
      if (r === "both") { out.push({ start: n.end - n.name.length, end: n.end, text: n.name, role: "bind" }); out.push({ start: n.end - n.name.length, end: n.end, text: n.name, role: "prop" }); }
      else out.push({ start: n.end - n.name.length, end: n.end, text: n.name, role: r });
    } else if (n.type === "Literal" && typeof n.value === "string") {
      const raw = text.slice(n.start + 1, n.end - 1);
      if (!file.startsWith("scripts/") && CODE.test(raw)) { pieces(raw, n.start + 1, out, "str"); return; }
      if (raw.includes("\\")) { if (!/\s/.test(n.value)) pieces(raw, n.start + 1, out, "str"); return; }
      stringPieces(raw, n.start + 1, out, "str");
    } else if (n.regex && !file.startsWith("scripts/")) {
      /* a check that reads the source with a regex: /export const PARZIALI = .../
         (in scripts/ a regex matches the players' text, babele names: left alone) */
      const pattern = n.regex.pattern.replace(/\\[a-zA-Z]/g, "  ");
      pieces(pattern, n.start + 1, out, "str");
    } else if (n.type === "TemplateLiteral" && n.quasis[0].value.raw.startsWith("CPRX.")) {
      /* `CPRX.Hq_${k}_Note`: every piece is part of a lang key */
      for (const q of n.quasis) { langKey(q.value.raw, q.start, out); q.done = true; }
    } else if (n.type === "TemplateElement" && !n.done && !file.startsWith("scripts/") && CODE.test(n.value.raw)) {
      /* code that a check runs in a vm: `const MODULO = ...; ({ ${NOMI} })` */
      pieces(n.value.raw.replace(/"[^"\n]*"/g, (q) => " ".repeat(q.length)), n.start, out, "str");
    } else if (n.type === "TemplateElement" && !n.done) {
      const raw = n.value.raw;
      stringPieces(raw, n.start, out, "str");
    }
  });
  /* template literal quasis that are fragments of a CPRX key: `CPRX.Hq_${k}_Note` */
  return out;
}

function scanTags(text, offset, out, role) {
  /* data-* names and the values of name-like attributes */
  for (const tag of text.matchAll(/<[a-zA-Z][^>]*>/g)) {
    const t = tag[0];
    const base = offset + tag.index;
    for (const a of t.matchAll(/([a-zA-Z_:][-a-zA-Z0-9_:.]*)(\s*=\s*("[^"]*"|'[^']*'|[^\s>"']+))?/g)) {
      const name = a[1];
      const nameAt = base + a.index;
      if (name.startsWith("data-")) out.push({ start: nameAt, end: nameAt + name.length, text: name, role: "attr" });
      if (!a[2]) continue;
      if (/^(title|placeholder|aria-label|alt|style|href|src|content)$/.test(name)) continue;
      if (/\s/.test(a[3]) && name !== "class") continue; /* prose in a value */
      let v = a[3];
      let vAt = nameAt + a[0].length - v.length;
      if (/^["']/.test(v)) { v = v.slice(1, -1); vAt += 1; }
      pieces(v, vAt, out, "attrval");
    }
  }
}

function scanHbs(text) {
  const out = [];
  /* mustaches */
  for (const m of text.matchAll(/\{\{\{?([\s\S]*?)\}?\}\}/g)) {
    const inner = m[1];
    if (inner.startsWith("!")) continue; /* a comment: prose, step 8 */
    const at = m.index + m[0].indexOf(inner);
    /* strings inside the mustache */
    const blanks = inner.replace(/"[^"]*"|'[^']*'/g, (s, i) => {
      const v = s.slice(1, -1);
      stringPieces(v, at + i + 1, out, "hbsstr");
      return " ".repeat(s.length);
    });
    for (const w of blanks.matchAll(/[A-Za-z_$][A-Za-z0-9_$-]*/g)) out.push({ start: at + w.index, end: at + w.index + w[0].length, text: w[0], role: "hbs" });
  }
  /* tags, with the mustaches blanked */
  const blanked = text.replace(/\{\{\{?[\s\S]*?\}?\}\}/g, (s) => s.replace(/[^\n]/g, "\u0001"));
  scanTags(blanked, 0, out, "attr");
  return out;
}

function scanHtml(text) {
  const out = [];
  scanTags(text, 0, out, "attr");
  return out;
}

function scanCss(text) {
  const out = [];
  /* strip comments and strings, keep offsets */
  const clean = text.replace(/\/\*[\s\S]*?\*\//g, (s) => " ".repeat(s.length));
  let depth = 0, sel = 0;
  for (let i = 0; i < clean.length; i++) {
    const c = clean[i];
    if (c === "{") {
      const selector = clean.slice(sel, i);
      if (!/^\s*@(media|supports|font-face|layer|import)/.test(selector)) {
        const kf = selector.match(/@keyframes\s+([A-Za-z0-9_-]+)/);
        if (kf) out.push({ start: sel + selector.indexOf(kf[1], selector.indexOf("@keyframes") + 10), end: sel + selector.indexOf(kf[1], selector.indexOf("@keyframes") + 10) + kf[1].length, text: kf[1], role: "css" });
        else if (!/^\s*(from|to|[0-9.%,\s]+)\s*$/.test(selector)) {
          const noPseudo = selector.replace(/::?[a-z-]+(\([^)]*\))?/g, (s) => s.startsWith(":is(") || s.startsWith(":not(") || s.startsWith(":has(") || s.startsWith(":where(") ? s : " ".repeat(s.length));
          for (const w of noPseudo.matchAll(/[A-Za-z_][A-Za-z0-9_-]*/g)) out.push({ start: sel + w.index, end: sel + w.index + w[0].length, text: w[0], role: "css" });
        }
      }
      depth++; sel = i + 1;
    } else if (c === "}") { depth--; sel = i + 1; }
    else if (c === ";" ) {
      const decl = clean.slice(sel, i);
      const an = decl.match(/^\s*(animation(-name)?)\s*:\s*([^;]*)$/);
      if (an) { const at = sel + decl.indexOf(an[3]); for (const w of an[3].matchAll(/[A-Za-z_][A-Za-z0-9_-]*/g)) out.push({ start: at + w.index, end: at + w.index + w[0].length, text: w[0], role: "css" }); }
      sel = i + 1;
    }
  }
  return out;
}

function scanLang(text) {
  const out = [];
  for (const m of text.matchAll(/^\s*"(CPRX\.[^"]+)"\s*:/gm)) langKey(m[1], m.index + m[0].indexOf(m[1]), out);
  /* the placeholders of game.i18n.format() and of {{localize "X" n=...}} are the keys of the data passed in */
  for (const m of text.matchAll(/\{([A-Za-z_][A-Za-z0-9_]*)\}/g)) out.push({ start: m.index + 1, end: m.index + 1 + m[1].length, text: m[1], role: "prop" });
  return out;
}

/* ---------- files ---------- */

const tracked = execFileSync("git", ["ls-files"], { cwd: ROOT, encoding: "utf8" }).trim().split("\n");
const JS = tracked.filter(f => /^(scripts\/.*\.js|verifica[^/]*\.(c|m)?js|test\/.*\.(m|c)?js)$/.test(f));
const HBS = tracked.filter(f => /^templates\/.*\.hbs$/.test(f));
const CSS = tracked.filter(f => /^styles\/.*\.css$/.test(f));
const LANG = ["lang/it.json", "lang/en.json"];
const HTML = tracked.filter(f => /^test\/(istantanee|visivo)\/.*\.html$/.test(f));

const scanners = [[JS, scanJs], [HBS, scanHbs], [CSS, scanCss], [LANG, scanLang], [HTML, scanHtml]];
const found = new Map(); /* file -> pieces */
const all = new Map(); /* token -> Set(role) */
for (const [list, scan] of scanners) for (const f of list) {
  const text = fs.readFileSync(path.join(ROOT, f), "utf8");
  let p;
  try { p = scan === scanJs ? scanJs(f, text) : scan(text); } catch (e) { console.error("scan", f, e.message); process.exit(1); }
  found.set(f, p);
  for (const x of p) { if (!all.has(x.text)) all.set(x.text, new Set()); all.get(x.text).add(x.role); }
}

/* ---------- the map, and its collisions ---------- */

const map = Object.create(null);
for (const t of all.keys()) { const e = translate(t); if (e) map[t] = e; }

const RESERVED = new Set("break case catch class const continue debugger default delete do else enum export extends false finally for function if implements import in instanceof interface let new null package private protected public return static super switch this throw true try typeof var void while with yield await arguments eval undefined NaN Infinity of async get set".split(" "));
const GLOBALS = new Set("window document game ui foundry Hooks CONFIG canvas Handlebars console navigator location history name event status screen performance crypto fetch Blob URL setTimeout clearTimeout setInterval clearInterval requestAnimationFrame cancelAnimationFrame Element HTMLElement Node Event CustomEvent localStorage sessionStorage Math JSON Object Array String Number Boolean Date Promise Map Set Symbol Error RegExp Intl structuredClone globalThis process require module exports top parent self frames length origin close open print alert confirm prompt find focus blur scroll stop".split(" "));

/* Collisions. Locals and functions may share an English name across scopes:
   two in one scope is a redeclaration or a shadow, and the ESLint pass around
   the apply reports it. Object keys that meet in one literal are ESLint's
   no-dupe-keys. What neither sees are the names that live in the world's data:
   flag keys, setting keys, App keys and traffic types. Those must stay two. */
const problems = [];
const info = [];
/* collisions read by hand and found harmless: a hash key of a helper, a path */
const ACCEPTED = new Set(dict.nameAccepted ?? []);
const byTarget = new Map();
for (const [s, t] of Object.entries(map)) { if (!byTarget.has(t)) byTarget.set(t, []); byTarget.get(t).push(s); }
for (const [t, ss] of byTarget) if (ss.length > 1) info.push(`merge: ${ss.join(", ")} -> ${t}`);
/* template context keys and data-* names are read by the templates and the
   selectors: two that become one would read each other */
for (const [t, ss] of byTarget) for (const role of ["hbs", "attr"]) {
  const hit = ss.filter(x => all.get(x).has(role));
  if (hit.length > 1 || (hit.length && all.has(t) && !(t in map) && all.get(t).has(role))) problems.push(`${role}: ${hit.join(", ")}${hit.length > 1 ? "" : " and existing " + t} -> ${t}`);
}
for (const [s, t] of Object.entries(map)) if (all.has(t) && !(t in map)) info.push(`exists: ${s} -> ${t} (${[...all.get(t)].join("/")})`);

const source = JS.filter(f => f.startsWith("scripts/")).map(f => fs.readFileSync(path.join(ROOT, f), "utf8")).join("\n");
const NAMESPACES = {
  flag: [...source.matchAll(/(?:get|set|unset)Flag\(\s*MODULO\s*,\s*["'`]([A-Za-z0-9_]+)/g)].map(m => m[1]),
  setting: [...source.matchAll(/game\.settings\.(?:register|get|set)\(\s*MODULO\s*,\s*["'`]([A-Za-z0-9_]+)/g)].map(m => m[1]),
  app: [...source.matchAll(/^export const (?:APP|APP_ACQUISTABILI) = \{([\s\S]*?)^\};/gm)].flatMap(m => [...m[1].matchAll(/^  ([A-Za-z0-9_]+):/gm)].map(k => k[1])),
  type: [...(source.match(/^export const TIPO = \{([\s\S]*?)^\};/m)?.[1] ?? "").matchAll(/"([A-Za-z0-9_]+)"/g)].map(m => m[1])
};
for (const [ns, keys] of Object.entries(NAMESPACES)) {
  const uniq = [...new Set(keys)];
  const seen = new Map();
  for (const k of uniq) {
    const t = map[k] ?? k;
    if (seen.has(t)) problems.push(`${ns}: ${seen.get(t)} and ${k} -> ${t}`);
    seen.set(t, k);
  }
}
const GLOBAL_NAMES = new Set([...RESERVED, ...fs.readFileSync(path.join(ROOT, "verifica-import.cjs"), "utf8").match(/const GLOBAL[IS] = \[([\s\S]*?)\];/)[1].match(/"[^"]+"/g).map(x => x.slice(1, -1))]);
/* the two windows: a name that becomes a member of ApplicationV2 would
   override Foundry's (this.opzioni -> this.options, _onChiudi -> _onClose) */
const APPV2 = new Set(("options tabGroups position classList id title element minimized rendered state hasFrame window render _renderHTML close setPosition " +
  "toggleControls minimize maximize bringToFront changeTab _onChangeForm _awaitTransition addEventListener removeEventListener dispatchEvent " +
  "_initializeApplicationOptions _configureRenderOptions _prepareContext _getHeaderControls _headerControlButtons _replaceHTML _renderFrame " +
  "_renderHeaderControl _updateFrame _insertElement _removeElement _updatePosition _canRender _preFirstRender _onFirstRender _preRender _onRender " +
  "_preClose _onClose _prePosition _onPosition _attachFrameListeners _onClickAction _onSubmitForm inheritanceChain parseCSSDimension " +
  "BASE_APPLICATION DEFAULT_OPTIONS RENDER_STATES emittedEvents PARTS parts _preparePartContext _preSyncPartState _syncPartState _attachPartListeners").split(" "));
const windows = JS.filter(f => /^scripts\/(phone|console)(\.js|\/)/.test(f)).map(f => fs.readFileSync(path.join(ROOT, f), "utf8")).join("\n");
for (const [s, t] of Object.entries(map)) {
  if (!APPV2.has(t)) continue;
  const esc = s.replace(/[$]/g, "\\$");
  if (new RegExp(`this\\.${esc}\\b|^\\s*(static\\s+)?(async\\s+)?${esc}\\s*\\(`, "m").test(windows)) problems.push(`ApplicationV2 member: ${s} -> ${t}`);
}
for (const [s, t] of Object.entries(map)) {
  if (all.get(s).has("bind") && GLOBAL_NAMES.has(BIND[s] ?? t)) problems.push(`reserved/global as a local: ${s} -> ${t} (needs nameBindOverrides)`);
}

for (let i = problems.length - 1; i >= 0; i--) if (ACCEPTED.has(problems[i])) problems.splice(i, 1);
if (ONLY) dict.names = { ...dict.names, ...map }; else dict.names = Object.fromEntries(Object.entries(map).sort(([a], [b]) => a.localeCompare(b)));
fs.writeFileSync(FILE, JSON.stringify(dict, null, 2) + "\n");

const report = path.join(process.env.SCRATCH ?? "/tmp", "rename-names-report.txt");
const single = Object.entries(map).filter(([s]) => split(s.replace(PREFIX, "")).length === 1).map(([s, t]) => `${s}->${t}[${[...all.get(s)].join("/")}]`);
const VOCAB = new Set(API.flatMap(n => split(n).map(w => w.toLowerCase())));
const englishLooking = Object.entries(map).filter(([s]) => split(s.replace(PREFIX, "").replace(/^data-/, "")).every(w => VOCAB.has(w.toLowerCase()))).map(([s, t]) => `${s}->${t}`);
fs.writeFileSync(report, ["english-looking: " + englishLooking.join(" "), "", `names ${Object.keys(map).length}`, `problems ${problems.length}`, ...problems, "", "single-word renames:", single.join(" "), "", ...info].join("\n"));
console.log(`names: ${Object.keys(map).length}, problems: ${problems.length}, report: ${report}`);
if (problems.length) process.exit(PLAN ? 0 : 1);
if (PLAN) process.exit(0);

/* ---------- apply ---------- */

let changed = 0;
for (const [f, p] of found) {
  const file = path.join(ROOT, f);
  let text = fs.readFileSync(file, "utf8");
  const local = Object.assign(Object.create(null), BYFILE[f] ?? {});
  const target = (e) => local[e.text] ?? (e.role === "bind" ? BIND[e.text] : undefined) ?? short(e) ?? map[e.text] ?? e.text;
  const short = (e) => e.role !== "bind" && e.text in SHORT && !(SHORT_NOT_STRING.has(e.text) && !["prop", "hbs"].includes(e.role)) ? SHORT[e.text] : undefined;
  const edits = p.filter(x => x.text in map || x.text in local || (x.role === "bind" && x.text in BIND) || short(x)).sort((a, b) => b.start - a.start || (a.role === "prop" ? -1 : 1));
  const binds = new Map(p.filter(x => x.role === "bind").map(x => [x.start, x]));
  let last = Infinity;
  for (let i = 0; i < edits.length; i++) {
    const e = edits[i];
    if (e.end > last) continue; /* overlapping pieces: the outer one already done */
    if (text.slice(e.start, e.end) !== e.text) { console.error(`drift in ${f} at ${e.start}: ${e.text}`); process.exit(1); }
    let out = target(e);
    /* a shorthand whose key and binding now differ: { nuovo } -> { new: fresh } */
    const twin = e.role === "prop" ? binds.get(e.start) : null;
    if (twin && twin.end === e.end && target(twin) !== out) out = `${out}: ${target(twin)}`;
    text = text.slice(0, e.start) + out + text.slice(e.end);
    last = e.start;
  }
  if (edits.length) { fs.writeFileSync(file, text); changed++; }
}

/* reference files named after cases, scenes and themes */
let moved = 0;
for (const f of [...tracked.filter(f => /^test\/(istantanee|visivo)\//.test(f)), ...tracked.filter(f => /^assets\//.test(f))]) {
  const dir = f.startsWith("assets/") ? path.dirname(f).split("/").map(d => translate(d) ?? d).join("/") : path.dirname(f);
  const ext = path.extname(f);
  const base = path.basename(f, ext);
  const nb = translate(base) ?? base;
  const nf = path.join(dir, nb + ext);
  if (nf !== f) {
    fs.mkdirSync(path.join(ROOT, dir), { recursive: true });
    execFileSync("git", ["mv", f, nf], { cwd: ROOT });
    moved++;
  }
}
console.log(`files changed: ${changed}, files moved: ${moved}`);
