/**
 * Il sorgente del modulo come un testo solo, per le verifiche che estraggono
 * le funzioni con `vm`.
 *
 * `agent.js` e' diviso in pezzi (vedi «Struttura» in CLAUDE.md). Le verifiche
 * cercano le funzioni con `^function nome(` e `^const NOME = `: qui ogni pezzo
 * perde gli import in testa e la parola `export` davanti alle dichiarazioni,
 * e i pezzi si mettono in fila nell'ordine in cui stavano nel file unico.
 * Il risultato e' quel file, riga per riga.
 *
 * Non e' codice che gira in Foundry: lo usano solo i verifica-*.cjs.
 */

const fs = require("fs");
const path = require("path");

/** L'ordine dei pezzi. Un file nuovo in scripts/ va aggiunto qui. */
const PIECES = [
  "common.js", "network.js", "npcs.js", "bank.js", "hiding.js", "clock.js",
  "groups.js", "archive.js", "postman.js", "traffic.js", "zpost.js",
  "calls.js", "ncpd.js", "cards.js", "character.js", "setup.js",
  "backup.js", "item.js", "housing.js", "hq.js", "month.js", "corp.js",
  "reputation.js", "time.js", "gigs.js", "session.js", "effects.js",
  "arena.js", "blackchrome.js", "dlc.js", "roach.js", "elflines.js",
  "garden.js", "sentinel.js", "braindance.js", "catalog.js", "data.js",
  "phone.js", "console.js", "compat.js", "agent.js"
];

const CARTELLA = path.join(__dirname, "scripts");

const present = fs.readdirSync(CARTELLA).filter(f => f.endsWith(".js")).sort();
const elencati = [...PIECES].sort();
if (JSON.stringify(present) !== JSON.stringify(elencati)) {
  throw new Error(`verifica-sorgente: in scripts/ ci sono ${present.join(", ")}, `
    + `ma l'elenco dei pezzi e' ${elencati.join(", ")}`);
}

/** Un pezzo senza la testata e gli import, e senza `export`. */
function body(file) {
  let text = fs.readFileSync(path.join(CARTELLA, file), "utf8");
  const endImport = /^\} from "\.\/[^"]+";\n/gm;
  let last = null;
  for (let m; (m = endImport.exec(text));) last = m;
  if (last) text = text.slice(last.index + last[0].length);
  return text.replace(/^export /gm, "");
}

module.exports = PIECES.map(body).join("");
