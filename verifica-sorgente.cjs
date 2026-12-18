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
const PEZZI = [
  "comune.js", "rete.js", "png.js", "banca.js", "copertura.js", "ora.js",
  "gruppi.js", "archivio.js", "postino.js", "traffico.js", "zpost.js",
  "chiamate.js", "ncpd.js", "carte.js", "personaggio.js", "setup.js",
  "backup.js", "oggetto.js", "casa.js", "qg.js", "mese.js", "corp.js",
  "reputazione.js", "tempo.js", "incarichi.js", "sessione.js", "effetti.js",
  "arena.js", "blackchrome.js", "dlc.js", "roach.js", "elflines.js",
  "garden.js", "sentinel.js", "braindance.js", "catalogo.js", "dati.js",
  "finestra.js", "master.js", "compat.js", "agent.js"
];

const CARTELLA = path.join(__dirname, "scripts");

const presenti = fs.readdirSync(CARTELLA).filter(f => f.endsWith(".js")).sort();
const elencati = [...PEZZI].sort();
if (JSON.stringify(presenti) !== JSON.stringify(elencati)) {
  throw new Error(`verifica-sorgente: in scripts/ ci sono ${presenti.join(", ")}, `
    + `ma l'elenco dei pezzi e' ${elencati.join(", ")}`);
}

/** Un pezzo senza la testata e gli import, e senza `export`. */
function corpo(file) {
  let testo = fs.readFileSync(path.join(CARTELLA, file), "utf8");
  const fineImport = /^\} from "\.\/[^"]+";\n/gm;
  let ultimo = null;
  for (let m; (m = fineImport.exec(testo));) ultimo = m;
  if (ultimo) testo = testo.slice(ultimo.index + ultimo[0].length);
  return testo.replace(/^export /gm, "");
}

module.exports = PEZZI.map(corpo).join("");
