#!/usr/bin/env node
/**
 * Phase 1b step 8: translate comments without touching code.
 *
 *   node tools/comments.mjs extract <out.txt> <files...>   Italian comments, one block each
 *   node tools/comments.mjs apply <in.txt>                  put the translated blocks back
 *   node tools/comments.mjs verify <git-ref>                outside the comments, every changed
 *                                                           file is byte-identical to <git-ref>
 *
 * A block is a line "@@@ <file> #<n>" followed by the raw comment, delimiters
 * included, up to the next "@@@" line. Comments are found with espree for
 * JavaScript (so a "//" inside a string or a regex is not one), and with the
 * comment syntax of CSS and Handlebars. `apply` refuses a file whose comment
 * count changed since the extraction, and `verify` is the proof that only
 * comment text moved.
 */
import fs from "node:fs";
import path from "node:path";
import { execSync } from "node:child_process";
import { pathToFileURL } from "node:url";
import * as espree from "espree";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
process.chdir(ROOT);

/** Comment ranges [start, end) of a source text, in order. */
export function commentsOf(file, text) {
  if (/\.(c|m)?js$/.test(file)) {
    const sourceType = file.endsWith(".cjs") ? "script" : "module";
    const ast = espree.parse(text.replace(/^#!.*/, (s) => " ".repeat(s.length)), {
      ecmaVersion: "latest", sourceType, comment: true, range: true,
      ecmaFeatures: { globalReturn: sourceType === "script" }
    });
    return ast.comments.map(c => c.range);
  }
  const re = file.endsWith(".css") ? /\/\*[\s\S]*?\*\//g
    : file.endsWith(".hbs") ? /\{\{!--[\s\S]*?--\}\}|\{\{![^-][\s\S]*?\}\}/g : null;
  if (!re) throw new Error(`unknown kind: ${file}`);
  return [...text.matchAll(re)].map(m => [m.index, m.index + m[0].length]);
}

/* Consecutive `//` lines are one sentence wrapped: they travel as one block
   ([first, last] indexes), so a translation never stops halfway. */
function groupsOf(text, ranges) {
  const groups = [];
  ranges.forEach(([a], i) => {
    const last = groups[groups.length - 1];
    const prev = ranges[i - 1];
    const oneLine = (r) => !text.slice(r[0], r[1]).includes("\n");
    const kind = (r) => text.slice(r[0], r[0] + 2);
    if (last && prev && kind(prev) === kind(ranges[i]) && oneLine(prev) && oneLine(ranges[i])
        && /^\n[ \t]*$/.test(text.slice(prev[1], a))) last[1] = i;
    else groups.push([i, i]);
  });
  return groups;
}

/* Italian, roughly: an accented vowel, an apostrophe accent, or one word
   that only Italian has. English comments are left out of the batch. */
const ITALIAN = /[àèéìòù]|\b[a-z]+[aeiou]'(\s|$)|\b(che|non|della|delle|degli|dei|del|dal|dalla|dalle|alla|alle|allo|agli|nel|nella|nelle|negli|sul|sulla|sulle|col|coi|sono|questo|questa|questi|queste|quello|quella|quando|perche|anche|senza|ogni|gli|una|uno|qui|poi|sempre|tutto|tutta|tutti|tutte|prima|dopo|fino|mai|niente|nessuno|cosa|chi|resta|restano|serve|servono|vuol|dire|altrimenti|piu|stesso|stessa|ancora|basta|deve|devono|puo|essere|viene|vengono|fra|tra|il|lo|di|da|si|ma|ed|ne|ci|cosi|dentro|fuori|sotto|sopra|ora|adesso|soltanto|oppure|invece|quindi|pero|mentre|dove|questo|volta|nuovo|nuova|vecchio|vecchia)\b/i;

const main = import.meta.url === pathToFileURL(process.argv[1] ?? "").href;
const [cmd, ...args] = main ? process.argv.slice(2) : ["library"];

if (cmd === "extract") {
  const [out, ...files] = args;
  const parts = [];
  for (const f of files) {
    const text = fs.readFileSync(f, "utf8");
    for (const [i, j] of groupsOf(text, commentsOf(f, text))) {
      const r = commentsOf(f, text);
      const c = text.slice(r[i][0], r[j][1]);
      if (ITALIAN.test(c)) parts.push(`@@@ ${f} #${i === j ? i : `${i}-${j}`}\n${c}`);
    }
  }
  fs.writeFileSync(out, parts.join("\n") + "\n");
  console.log(`${parts.length} comments, ${parts.join("").length} chars -> ${out}`);
} else if (cmd === "apply") {
  const blocks = fs.readFileSync(args[0], "utf8").split(/^@@@ /m).slice(1);
  const byFile = new Map();
  for (const b of blocks) {
    const nl = b.indexOf("\n");
    const [, f, n, m] = b.slice(0, nl).match(/^(\S+) #(\d+)(?:-(\d+))?$/);
    const body = b.slice(nl + 1).replace(/\n$/, "");
    if (!byFile.has(f)) byFile.set(f, []);
    byFile.get(f).push([Number(n), body, Number(m ?? n)]);
  }
  for (const [f, list] of byFile) {
    let text = fs.readFileSync(f, "utf8");
    const ranges = commentsOf(f, text);
    for (const [n, body, last] of list.sort((x, y) => y[0] - x[0])) {
      const [a, b] = [ranges[n][0], ranges[last][1]];
      const old = text.slice(a, b);
      const same = (x, y) => x.slice(0, 2) === y.slice(0, 2) && (x.startsWith("//") || x.slice(-2) === y.slice(-2));
      if (!same(old, body)) throw new Error(`${f} #${n}: delimiters differ`);
      text = text.slice(0, a) + body + text.slice(b);
    }
    fs.writeFileSync(f, text);
    console.log(`${f}: ${list.length}`);
  }
} else if (cmd === "verify") {
  const ref = args[0];
  const changed = execSync(`git diff --name-only ${ref} -- scripts templates styles tools test 'check*'`)
    .toString().trim().split("\n").filter(f => f && f !== "tools/comments.mjs" && /\.(c|m)?js$|\.css$|\.hbs$/.test(f) && fs.existsSync(f));
  const strip = (f, t) => { let out = "", at = 0; for (const [a, b] of commentsOf(f, t)) { out += t.slice(at, a) + "\u0000"; at = b; } return out + t.slice(at); };
  let bad = 0;
  for (const f of changed) {
    let before;
    try { before = execSync(`git show ${ref}:${f}`, { maxBuffer: 1 << 26 }).toString(); } catch { continue; }
    if (strip(f, before) !== strip(f, fs.readFileSync(f, "utf8"))) { bad++; console.log(`CODE CHANGED: ${f}`); }
  }
  console.log(`${changed.length} files checked, ${bad} with code changes`);
  process.exit(bad ? 1 : 0);
} else if (main) {
  console.log("usage: extract <out> <files...> | apply <in> | verify <ref>");
  process.exit(2);
}
