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
const pezzi = fs.readdirSync(path.join(RADICE, "scripts"), { recursive: true })
  .map(f => f.split(path.sep).join("/"))
  .filter(f => f.endsWith(".js")).sort()
  .map(f => ({
    nome: `sintassi ${f}`,
    argomenti: ["--input-type=module", "--check"],
    stdin: fs.readFileSync(path.join(RADICE, "scripts", f))
  }));

const lingue = {
  nome: "json",
  argomenti: ["-e", "for (const f of ['module.json','lang/it.json','lang/en.json']) " +
    "JSON.parse(require('fs').readFileSync(f, 'utf8'))"]
};

const file = [
  "verifica-moduli.mjs", "verifica-import.cjs", "verifica.cjs", "verifica-tempo.cjs",
  "verifica-soldi.cjs", "verifica-roach.cjs", "verifica-garden.cjs", "verifica-elflines.cjs",
  "verifica-png.cjs", "verifica-qg.cjs", "verifica-note.cjs", "verifica-backup.cjs",
  "verifica-sessione.cjs", "verifica-dlc.cjs", "verifica-code.cjs",
  "verifica-compat.mjs"
].map(f => ({ nome: f, argomenti: [f] }));

const banco = { nome: "banco (html)", argomenti: ["test/banco/banco.mjs", "--only-html"] };
const giro = { nome: "giro di tutte le viste", argomenti: ["test/banco/giro.mjs"] };

for (const passo of [...pezzi, lingue, ...file, banco, giro]) {
  const esito = spawnSync(process.execPath, passo.argomenti, {
    cwd: RADICE,
    input: passo.stdin,
    stdio: [passo.stdin ? "pipe" : "inherit", "pipe", "pipe"],
    encoding: "utf8"
  });
  if (esito.status !== 0) {
    process.stdout.write(esito.stdout ?? "");
    process.stderr.write(esito.stderr ?? "");
    console.error(`\nFALLITO: ${passo.nome}`);
    process.exit(esito.status ?? 1);
  }
  const ultima = (esito.stdout ?? "").trim().split("\n").pop() ?? "";
  console.log(`ok   ${passo.nome}${ultima && !ultima.startsWith("ok ") ? `  — ${ultima}` : ""}`);
}
console.log("\ntutto a posto");
