/**
 * Every check in a row, as the release workflow runs them before
 * publishing: `npm test`. It stops at the first one that fails.
 *
 * The bench screenshots stay out (`--only-html`): they depend on
 * Playwright and on the machine. They run separately with `npm run bench`.
 *
 * It is in Node and not bash because it must run on Windows too.
 */
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

// The pieces are ES modules: `node --check file.js` exits 0 even with a
// syntax error (trap 51). Read from stdin as a module, it finds it.
const pieces = fs.readdirSync(path.join(ROOT, "scripts"), { recursive: true })
  .map(f => f.split(path.sep).join("/"))
  .filter(f => f.endsWith(".js")).sort()
  .map(f => ({
    name: `syntax ${f}`,
    args: ["--input-type=module", "--check"],
    stdin: fs.readFileSync(path.join(ROOT, "scripts", f))
  }));

const languages = {
  name: "json",
  args: ["-e", "for (const f of ['module.json','lang/it.json','lang/en.json']) " +
    "JSON.parse(require('fs').readFileSync(f, 'utf8'))"]
};

const file = [
  "check-modules.mjs", "check-imports.cjs", "check-lint.cjs", "check.cjs", "check-time.cjs",
  "check-money.cjs", "check-roach.cjs", "check-garden.cjs", "check-elflines.cjs",
  "check-npc.cjs", "check-hq.cjs", "check-notes.cjs", "check-backup.cjs",
  "check-session.cjs", "check-dlc.cjs", "check-queues.cjs", "check-calls.cjs", "check-motion.cjs",
  "check-compat.mjs", "check-wallpaper.cjs"
].map(f => ({ name: f, args: [f] }));

const bench = { name: "bench (html)", args: ["test/bench/bench.mjs", "--only-html"] };
const round = { name: "tour of every view", args: ["test/bench/tour.mjs"] };

for (const step of [...pieces, languages, ...file, bench, round]) {
  const outcome = spawnSync(process.execPath, step.args, {
    cwd: ROOT,
    input: step.stdin,
    stdio: [step.stdin ? "pipe" : "inherit", "pipe", "pipe"],
    encoding: "utf8"
  });
  if (outcome.status !== 0) {
    process.stdout.write(outcome.stdout ?? "");
    process.stderr.write(outcome.stderr ?? "");
    console.error(`\nFAILED: ${step.name}`);
    process.exit(outcome.status ?? 1);
  }
  const last = (outcome.stdout ?? "").trim().split("\n").pop() ?? "";
  console.log(`ok   ${step.name}${last && !last.startsWith("ok ") ? `  — ${last}` : ""}`);
}
console.log("\nall good");
