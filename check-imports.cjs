/**
 * Checks that every piece of `agent.js` imports what it uses.
 *
 * No other check sees a forgotten import: the module loads all the same,
 * and the name is missing only when the function that uses it runs — in
 * Foundry, at the first click, with a `ReferenceError`. Here every piece
 * goes through ESLint with the single rule `no-undef`: a name that is
 * neither declared nor imported, and is not one of the Foundry or browser
 * globals listed below, is a missing import.
 *
 * ESLint is not in the repository, like Handlebars: it is installed outside
 * and passed with NODE_PATH.
 *
 *     NODE_PATH=<folder>/node_modules node check-imports.cjs
 */

const fs = require("fs");
const path = require("path");

let Linter;
try {
  ({ Linter } = require("eslint"));
} catch {
  console.error("verifica-import: ESLint non trovato. Installalo fuori dal repository "
    + "(npm install --prefix <folder> eslint@9.17.0) e passalo con NODE_PATH.");
  process.exit(1);
}

/**
 * The globals the module really uses. They were these thirteen in the
 * single file too, before the split. Whoever uses a new one (`setTimeout`,
 * `navigator`…) adds it here.
 */
const GLOBALS = [
  "foundry", "game", "ui", "canvas", "Hooks", "ChatMessage", "Roll",
  "FilePicker", "fromUuid", "CSS", "console", "document", "window",
  // From the browser: the export file and the summary's clipboard.
  "Blob", "URL", "navigator"
];

const folder = path.join(__dirname, "scripts");
const linter = new Linter({ configType: "flat" });
const configuration = [{
  languageOptions: {
    ecmaVersion: 2024,
    sourceType: "module",
    globals: Object.fromEntries(GLOBALS.map(g => [g, "readonly"]))
  },
  rules: { "no-undef": "error" }
}];

let errors = 0;
// Subfolders too: the window methods live in scripts/phone/
// and scripts/console/, and an import missing there is a missing import all the same.
const pieces = fs.readdirSync(folder, { recursive: true })
  .map(f => f.split(path.sep).join("/"))
  .filter(f => f.endsWith(".js")).sort();
for (const file of pieces) {
  const messages = linter.verify(fs.readFileSync(path.join(folder, file), "utf8"), configuration);
  for (const m of messages) {
    errors += 1;
    console.error(`${file}:${m.line} ${m.fatal ? "error" : "manca l'import di"} ${m.fatal ? m.message : m.message.split("'")[1]}`);
  }
}

if (errors) process.exit(1);
console.log("verifica-import: tutto a posto");
