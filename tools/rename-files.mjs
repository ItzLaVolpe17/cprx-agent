/**
 * Phase 1b, step 1: rename files and folders through the `files` section of
 * tools/dictionary.json, and rewrite every reference to them.
 *
 *   node tools/rename-files.mjs
 *
 * - JS imports are rewritten from the syntax tree: each specifier is resolved
 *   against the file's old location and rebuilt from the new one.
 * - Everything else (templates, manifest, tests, docs) gets the repo-relative
 *   path replaced, longest first, plus the short `phone/x.hbs` form used by
 *   the PARZIALI list.
 *
 * Not shipped with the module: Foundry never loads tools/.
 */
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const acorn = require("acorn");
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const { files } = JSON.parse(fs.readFileSync(path.join(ROOT, "tools/dictionary.json"), "utf8"));
const moves = Object.entries(files).filter(([from, to]) => from !== to);

/* 1. read every script and resolve its imports against the old layout */
const scripts = Object.keys(files).filter(f => f.endsWith(".js"));
const rewritten = new Map(); // new path -> text
for (const from of scripts) {
  const text = fs.readFileSync(path.join(ROOT, from), "utf8");
  const ast = acorn.parse(text, { ecmaVersion: "latest", sourceType: "module" });
  const edits = [];
  for (const node of ast.body) {
    if (node.type !== "ImportDeclaration" && !(node.type === "ExportNamedDeclaration" && node.source)) continue;
    const spec = node.source.value;
    if (!spec.startsWith(".")) continue;
    const target = path.posix.normalize(path.posix.join(path.posix.dirname(from), spec));
    if (!(target in files)) throw new Error(`${from}: import ${spec} -> ${target} is not in the dictionary`);
    let next = path.posix.relative(path.posix.dirname(files[from]), files[target]);
    if (!next.startsWith(".")) next = "./" + next;
    edits.push([node.source.start, node.source.end, JSON.stringify(next)]);
  }
  let out = text;
  for (const [s, e, r] of edits.sort((a, b) => b[0] - a[0])) out = out.slice(0, s) + r + out.slice(e);
  rewritten.set(files[from], out);
}

/* 2. move with git, so history follows */
for (const [from, to] of moves) {
  fs.mkdirSync(path.join(ROOT, path.dirname(to)), { recursive: true });
  execFileSync("git", ["mv", from, to], { cwd: ROOT });
}
for (const [to, text] of rewritten) fs.writeFileSync(path.join(ROOT, to), text);
for (const dir of ["scripts/finestra", "scripts/master", "templates/agent", "templates/master"]) {
  const full = path.join(ROOT, dir);
  if (fs.existsSync(full) && fs.readdirSync(full).length === 0) fs.rmdirSync(full);
}

/* 3. text references everywhere else */
const pairs = [];
for (const [from, to] of moves) {
  pairs.push([from, to]);
  const short = from.match(/^templates\/((?:agent|master)\/[^/]+\.hbs)$/);
  if (short) pairs.push([`"${short[1]}"`, `"${to.replace(/^templates\//, "")}"`]);
}
pairs.sort((a, b) => b[0].length - a[0].length);
const tracked = execFileSync("git", ["ls-files"], { cwd: ROOT, encoding: "utf8" }).trim().split("\n");
const textual = tracked.filter(f => /\.(js|mjs|cjs|hbs|json|md|yml|css)$/.test(f))
  .filter(f => !f.startsWith("test/istantanee/") && !f.startsWith("test/visivo/") && f !== "tools/dictionary.json");
let changed = 0;
for (const f of textual) {
  const full = path.join(ROOT, f);
  if (!fs.existsSync(full)) continue;
  const before = fs.readFileSync(full, "utf8");
  let after = before;
  for (const [a, b] of pairs) after = after.split(a).join(b);
  if (after !== before) { fs.writeFileSync(full, after); changed += 1; }
}
console.log(`moved ${moves.length} files, rewrote references in ${changed} files`);
