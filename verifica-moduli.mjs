/**
 * Carica il modulo fuori da Foundry, con globali finti, e controlla che i
 * pezzi di `agent.js` stiano insieme.
 *
 * Prende quello che nessun'altra verifica vede, perche' le altre estraggono
 * le funzioni dal testo e non caricano mai il modulo vero:
 *
 * - un errore di sintassi in un pezzo qualunque;
 * - un import di un nome che il suo pezzo non esporta (errore di link);
 * - un pezzo che, mentre si carica, usa una costante di un altro pezzo non
 *   ancora caricato (gli import fra pezzi sono circolari: chi aggiunge una
 *   costante calcolata da una funzione di un altro pezzo puo' cascarci);
 * - un hook che non viene piu' agganciato.
 *
 * Non prova niente di quello che succede dopo il caricamento: i globali
 * finti rispondono a tutto e non fanno niente.
 *
 *     node verifica-moduli.mjs
 */

const agganciati = [];

/** Un oggetto che risponde a qualunque proprieta' e chiamata, senza fare niente. */
const finto = (nome) => new Proxy(function () {}, {
  get: (_, k) => {
    if (k === "then") return undefined;
    if (k === Symbol.toPrimitive) return () => "";
    return finto(`${nome}.${String(k)}`);
  },
  apply: () => finto(`${nome}()`),
  construct: () => finto(`new ${nome}`)
});

class ApplicationV2 {}
const api = { ApplicationV2, HandlebarsApplicationMixin: (Base) => class extends Base {} };
globalThis.foundry = new Proxy({ applications: { api } }, {
  get: (t, k) => (k in t ? t[k] : finto(`foundry.${String(k)}`))
});
globalThis.Hooks = {
  on: (nome) => agganciati.push(nome),
  once: (nome) => agganciati.push(nome),
  call() {},
  callAll() {}
};
globalThis.window = globalThis;
globalThis.addEventListener = () => {};
for (const g of ["game", "ui", "CONFIG", "document", "canvas", "ChatMessage", "Actor",
  "Item", "Dialog", "TextEditor", "Roll", "AudioHelper", "renderTemplate", "fromUuid"]) {
  if (!(g in globalThis)) globalThis[g] = finto(g);
}

const NECESSARI = ["init", "ready", "updateActor", "updateWorldTime", "createChatMessage",
  "renderChatMessage", "getSceneControlButtons", "getActorDirectoryEntryContext",
  "getActorSheetHeaderButtons"];

try {
  await import("./scripts/agent.js");
} catch (errore) {
  console.error("verifica-moduli: il modulo non si carica");
  console.error(errore.stack.split("\n").slice(0, 6).join("\n"));
  process.exit(1);
}

const mancanti = NECESSARI.filter(n => !agganciati.includes(n));
if (mancanti.length) {
  console.error(`verifica-moduli: hook non agganciati: ${mancanti.join(", ")}`);
  process.exit(1);
}
console.log(`verifica-moduli: tutto a posto (${agganciati.length} hook)`);
