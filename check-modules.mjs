/**
 * Loads the module outside Foundry, with fake globals, and checks that the
 * pieces of `agent.js` hold together.
 *
 * It catches what no other check sees, because the others extract the
 * functions from the text and never load the real module:
 *
 * - a syntax error in any piece;
 * - an import of a name its piece does not export (a link error);
 * - a piece that, while loading, uses a constant of another piece not yet
 *   loaded (imports between pieces are circular: whoever adds a constant
 *   computed by a function of another piece can fall into it);
 * - a hook that is no longer attached.
 *
 * It tests nothing of what happens after loading: the fake globals answer
 * everything and do nothing.
 *
 *     node check-modules.mjs
 */

const hooked = [];

/** An object that answers any property and call, doing nothing. */
const fake = (name) => new Proxy(function () {}, {
  get: (_, k) => {
    if (k === "then") return undefined;
    if (k === Symbol.toPrimitive) return () => "";
    return fake(`${name}.${String(k)}`);
  },
  apply: () => fake(`${name}()`),
  construct: () => fake(`new ${name}`)
});

class ApplicationV2 {}
const api = { ApplicationV2, HandlebarsApplicationMixin: (Base) => class extends Base {} };
globalThis.foundry = new Proxy({ applications: { api } }, {
  get: (t, k) => (k in t ? t[k] : fake(`foundry.${String(k)}`))
});
globalThis.Hooks = {
  on: (name) => hooked.push(name),
  once: (name) => hooked.push(name),
  call() {},
  callAll() {}
};
globalThis.window = globalThis;
globalThis.addEventListener = () => {};
for (const g of ["game", "ui", "CONFIG", "document", "canvas", "ChatMessage", "Actor",
  "Item", "Dialog", "TextEditor", "Roll", "AudioHelper", "renderTemplate", "fromUuid"]) {
  if (!(g in globalThis)) globalThis[g] = fake(g);
}

const REQUIRED = ["init", "ready", "updateActor", "updateWorldTime", "createChatMessage",
  "renderChatMessage", "getSceneControlButtons", "getActorDirectoryEntryContext",
  "getActorSheetHeaderButtons"];

try {
  await import("./scripts/agent.js");
} catch (error) {
  console.error("verifica-moduli: il modulo non si carica");
  console.error(error.stack.split("\n").slice(0, 6).join("\n"));
  process.exit(1);
}

const absent = REQUIRED.filter(n => !hooked.includes(n));
if (absent.length) {
  console.error(`verifica-moduli: hook non agganciati: ${absent.join(", ")}`);
  process.exit(1);
}
console.log(`verifica-moduli: tutto a posto (${hooked.length} hook)`);
