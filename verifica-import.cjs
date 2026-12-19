/**
 * Controlla che ogni pezzo di `agent.js` importi quello che usa.
 *
 * Un import dimenticato non lo vede nessun'altra verifica: il modulo si
 * carica lo stesso, e il nome manca solo quando la funzione che lo usa
 * gira — in Foundry, al primo clic, con un `ReferenceError`. Qui ogni pezzo
 * passa da ESLint con la sola regola `no-undef`: un nome che non e' ne'
 * dichiarato ne' importato, e non e' un globale di Foundry o del browser
 * fra quelli qui sotto, e' un import che manca.
 *
 * ESLint non sta nel repository, come Handlebars: si installa fuori e si
 * passa con NODE_PATH.
 *
 *     NODE_PATH=<cartella>/node_modules node verifica-import.cjs
 */

const fs = require("fs");
const path = require("path");

let Linter;
try {
  ({ Linter } = require("eslint"));
} catch {
  console.error("verifica-import: ESLint non trovato. Installalo fuori dal repository "
    + "(npm install --prefix <cartella> eslint@9.17.0) e passalo con NODE_PATH.");
  process.exit(1);
}

/**
 * I globali che il modulo usa davvero. Erano questi tredici anche nel file
 * unico, prima della divisione. Chi ne usa uno nuovo (`setTimeout`,
 * `navigator`…) lo aggiunge qui.
 */
const GLOBALI = [
  "foundry", "game", "ui", "canvas", "Hooks", "ChatMessage", "Roll",
  "FilePicker", "fromUuid", "CSS", "console", "document", "window",
  // Del browser: il file dell'esportazione e gli appunti del riepilogo.
  "Blob", "URL", "navigator"
];

const cartella = path.join(__dirname, "scripts");
const linter = new Linter({ configType: "flat" });
const configurazione = [{
  languageOptions: {
    ecmaVersion: 2024,
    sourceType: "module",
    globals: Object.fromEntries(GLOBALI.map(g => [g, "readonly"]))
  },
  rules: { "no-undef": "error" }
}];

let errori = 0;
// Anche le sottocartelle: i metodi delle finestre stanno in scripts/finestra/
// e scripts/master/, e un import che manca li' e' lo stesso import che manca.
const pieces = fs.readdirSync(cartella, { recursive: true })
  .map(f => f.split(path.sep).join("/"))
  .filter(f => f.endsWith(".js")).sort();
for (const file of pieces) {
  const messages = linter.verify(fs.readFileSync(path.join(cartella, file), "utf8"), configurazione);
  for (const m of messages) {
    errori += 1;
    console.error(`${file}:${m.line} ${m.fatal ? "error" : "manca l'import di"} ${m.fatal ? m.message : m.message.split("'")[1]}`);
  }
}

if (errori) process.exit(1);
console.log("verifica-import: tutto a posto");
