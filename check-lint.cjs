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

const linter = new Linter({ configType: "flat" });
let errors = 0;
for (const file of files) {
  const sourceType = file.endsWith(".cjs") ? "commonjs" : "module";
  const configuration = [{ languageOptions: { ecmaVersion: 2024, sourceType }, rules: RULES }];
  for (const m of linter.verify(fs.readFileSync(path.join(ROOT, file), "utf8"), configuration, file)) {
    errors += 1;
    console.error(`${file}:${m.line} ${m.ruleId ?? "parse"}: ${m.message}`);
  }
}

if (errors) {
  console.error(`check-lint: ${errors} problems in ${files.length} files`);
  process.exit(1);
}
console.log(`check-lint: all good (${files.length} files)`);
