/**
 * Tutte le verifiche in fila, come le fa il workflow di release prima di
 * pubblicare: `npm test`. Si ferma alla prima che fallisce.
 *
 * Gli screenshot del banco restano fuori (`--only-html`): dipendono da
 * Playwright e dalla macchina. Si lanciano a parte con `npm run banco`.
 *
 * E' in Node e non in bash perche' deve girare anche su Windows.
 */
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const RADICE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

// I pezzi sono moduli ES: `node --check file.js` esce con 0 anche con un
// errore di sintassi (trappola 51). Letto da stdin come modulo, lo trova.
const pieces = fs.readdirSync(path.join(RADICE, "scripts"), { recursive: true })
  .map(f => f.split(path.sep).join("/"))
  .filter(f => f.endsWith(".js")).sort()
  .map(f => ({
    name: `sintassi ${f}`,
    argomenti: ["--input-type=module", "--check"],
    stdin: fs.readFileSync(path.join(RADICE, "scripts", f))
  }));

const lingue = {
  name: "json",
  argomenti: ["-e", "for (const f of ['module.json','lang/it.json','lang/en.json']) " +
    "JSON.parse(require('fs').readFileSync(f, 'utf8'))"]
};

const file = [
  "verifica-moduli.mjs", "verifica-import.cjs", "verifica.cjs", "verifica-tempo.cjs",
  "verifica-soldi.cjs", "verifica-roach.cjs", "verifica-garden.cjs", "verifica-elflines.cjs",
  "verifica-png.cjs", "verifica-qg.cjs", "verifica-note.cjs", "verifica-backup.cjs",
  "verifica-sessione.cjs", "verifica-dlc.cjs", "verifica-code.cjs",
  "verifica-compat.mjs"
].map(f => ({ name: f, argomenti: [f] }));

const bench = { name: "banco (html)", argomenti: ["test/banco/banco.mjs", "--only-html"] };
const round = { name: "giro di tutte le viste", argomenti: ["test/banco/giro.mjs"] };

for (const step of [...pieces, lingue, ...file, bench, round]) {
  const outcome = spawnSync(process.execPath, step.argomenti, {
    cwd: RADICE,
    input: step.stdin,
    stdio: [step.stdin ? "pipe" : "inherit", "pipe", "pipe"],
    encoding: "utf8"
  });
  if (outcome.status !== 0) {
    process.stdout.write(outcome.stdout ?? "");
    process.stderr.write(outcome.stderr ?? "");
    console.error(`\nFALLITO: ${step.name}`);
    process.exit(outcome.status ?? 1);
  }
  const last = (outcome.stdout ?? "").trim().split("\n").pop() ?? "";
  console.log(`ok   ${step.name}${last && !last.startsWith("ok ") ? `  — ${last}` : ""}`);
}
console.log("\ntutto a posto");
