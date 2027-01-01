/**
 * The module's source as a single text, for the checks that extract
 * functions with `vm`.
 *
 * `agent.js` is split into pieces (see "Structure" in CLAUDE.md). The checks
 * look for functions with `^function name(` and `^const NAME = `: here every
 * piece loses its imports at the top and the word `export` in front of its
 * declarations, and the pieces are lined up in the order they had in the
 * single file.
 *
 * It is not code that runs in Foundry: only the check-*.cjs files use it.
 */

const fs = require("fs");
const path = require("path");

/** The order of the pieces. A new file in scripts/ is added here. */
const PIECES = [
  "common.js", "wallpaper.js", "motion.js", "network.js", "npcs.js", "bank.js", "hiding.js", "clock.js",
  "groups.js", "archive.js", "postman.js", "traffic.js", "zpost.js",
  "calls.js", "ncpd.js", "cards.js", "character.js", "setup.js",
  "backup.js", "item.js", "housing.js", "hq.js", "month.js", "corp.js",
  "reputation.js", "time.js", "gigs.js", "session.js", "effects.js",
  "arena.js", "blackchrome.js", "dlc.js", "roach.js", "elflines.js",
  "garden.js", "sentinel.js", "braindance.js", "catalog.js", "data.js",
  "phone.js", "console.js", "compat.js", "agent.js"
];

const FOLDER = path.join(__dirname, "scripts");

const present = fs.readdirSync(FOLDER).filter(f => f.endsWith(".js")).sort();
const listed = [...PIECES].sort();
if (JSON.stringify(present) !== JSON.stringify(listed)) {
  throw new Error(`check-source: scripts/ holds ${present.join(", ")}, `
    + `but the list of pieces is ${listed.join(", ")}`);
}

/** A piece without its header and imports, and without `export`. */
function body(file) {
  let text = fs.readFileSync(path.join(FOLDER, file), "utf8");
  const endImport = /^\} from "\.\/[^"]+";\n/gm;
  let last = null;
  for (let m; (m = endImport.exec(text));) last = m;
  if (last) text = text.slice(last.index + last[0].length);
  return text.replace(/^export /gm, "");
}

module.exports = PIECES.map(body).join("");
