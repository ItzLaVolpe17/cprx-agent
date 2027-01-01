/**
 * Lints the module and its tests with the few rules that catch dead code
 * and mistakes a rename makes. `check-imports.cjs` already runs `no-undef`
 * on `scripts/`; this runs the rest, on everything that is JavaScript:
 * `scripts/`, the checks, `test/` and `tools/`.
 *
 * Why these and not ESLint's whole recommended set: the recommended set
 * was clean on this code apart from these, and a rule that never fires is
 * one more thing to read. `no-shadow` is here because of a real bug: the
 * 1b rename turned a default argument into `now = now()`, which reads the
 * parameter itself and threw in every client's `ready` hook.
 *
 *     node check-lint.cjs
 */

const fs = require("fs");
const path = require("path");

let Linter;
try {
  ({ Linter } = require("eslint"));
} catch {
  console.error("check-lint: ESLint not found. Run npm install "
    + "(it installs eslint@9.17.0 from package.json).");
  process.exit(1);
}

const RULES = {
  // Dead code. A caught error that is not read is written `catch {`; a
  // property taken out with a rest (`{ _summary, ...rest }`) is the point.
  "no-unused-vars": ["error", { args: "after-used", caughtErrors: "all", ignoreRestSiblings: true }],
  "no-unused-private-class-members": "error",
  "no-unreachable": "error",
  // The second one wins and the first is dead, silently.
  "no-dupe-keys": "error",
  "no-dupe-class-members": "error",
  "no-dupe-else-if": "error",
  "no-duplicate-case": "error",
  "no-redeclare": "error",
  // What a rename does: two names become one.
  "no-shadow": ["error", { builtinGlobals: false, hoist: "functions" }],
  "no-use-before-define": ["error", { functions: false, classes: false, variables: true, allowNamedExports: true }],
  "no-self-assign": "error",
  "no-self-compare": "error",
  "no-constant-binary-expression": "error"
};

const ROOT = __dirname;
const FOLDERS = ["scripts", "test", "tools"];
const files = [
  ...fs.readdirSync(ROOT).filter(f => /^check.*\.(cjs|mjs)$/.test(f)),
  ...FOLDERS.flatMap(folder => fs.readdirSync(path.join(ROOT, folder), { recursive: true })
    .map(f => path.join(folder, f).split(path.sep).join("/")))
    .filter(f => /\.(js|cjs|mjs)$/.test(f))
].sort();

let errors = 0;

/**
 * A text's placeholders against the data its `format()` passes. Foundry
 * writes "undefined" for a missing one, and nothing else notices: the 1b
 * rename translated `{data}` in the code and left it in three texts. Only
 * calls with the key and the data written in full are read.
 */
const TEXTS = ["it", "en"].map(lang => [lang,
  JSON.parse(fs.readFileSync(path.join(ROOT, "lang", `${lang}.json`), "utf8"))]);

function checkTexts(file, node) {
  if (!node || typeof node !== "object") return;
  if (Array.isArray(node)) { for (const one of node) checkTexts(file, one); return; }
  const [key, data] = node.arguments ?? [];
  if (node.type === "CallExpression" && node.callee.property?.name === "format"
      && key?.type === "Literal" && data?.type === "ObjectExpression"
      && data.properties.every(p => p.type === "Property")) {
    const given = new Set(data.properties.map(p => p.key.name ?? p.key.value));
    for (const [lang, texts] of TEXTS) {
      for (const [, name] of String(texts[key.value] ?? "").matchAll(/\{(\w+)\}/g)) {
        if (given.has(name)) continue;
        errors += 1;
        console.error(`${file}:${node.loc.start.line} ${key.value} (${lang}): {${name}} is not passed`);
      }
    }
  }
  for (const [name, child] of Object.entries(node)) if (name !== "parent") checkTexts(file, child);
}

const linter = new Linter({ configType: "flat" });
for (const file of files) {
  const sourceType = file.endsWith(".cjs") ? "commonjs" : "module";
  const configuration = [{ languageOptions: { ecmaVersion: 2024, sourceType }, rules: RULES }];
  for (const m of linter.verify(fs.readFileSync(path.join(ROOT, file), "utf8"), configuration, file)) {
    errors += 1;
    console.error(`${file}:${m.line} ${m.ruleId ?? "parse"}: ${m.message}`);
  }
  if (file.startsWith("scripts/")) checkTexts(file, linter.getSourceCode()?.ast);
}

if (errors) {
  console.error(`check-lint: ${errors} problems in ${files.length} files`);
  process.exit(1);
}
console.log(`check-lint: all good (${files.length} files)`);
