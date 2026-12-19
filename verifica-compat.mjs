/**
 * Prova scripts/compat.js: i quattro hook che cambiano forma in Foundry v13
 * stanno dietro una funzione ciascuno, e chi li usa riceve sempre la stessa
 * forma. Qui si provano con le forme di v12 (quelle che girano oggi) e, per
 * la barra degli strumenti, anche con quella di v13: e' l'unico caso dove
 * normalizzare costa una riga e non vuol dire migrare.
 *
 *   node verifica-compat.mjs
 */

const agganciati = new Map();
globalThis.Hooks = { on: (name, fn) => agganciati.set(name, fn) };
const actors = new Map([["a1", { id: "a1", name: "Zero" }]]);
globalThis.game = { actors: { get: (id) => actors.get(id) } };

const compat = await import("./scripts/compat.js");

let errori = 0;
let casi = 0;
function test(name, real) {
  casi += 1;
  if (real) return;
  errori += 1;
  console.error(`verifica-compat: ROTTO ${name}`);
}

// --- la barra degli strumenti -------------------------------------------
{
  const button = { name: "cprx-agent", title: "T", icon: "i", button: true, onClick() {} };
  let on = true;
  compat.buttonBar(() => (on ? button : null));
  const hook = agganciati.get("getSceneControlButtons");
  test("barra: hook agganciato col nome di v12", typeof hook === "function");

  const v12 = [{ name: "notes", tools: [] }, { name: "token", tools: [{ name: "select" }] }];
  hook(v12);
  test("barra v12: il tasto finisce nel gruppo token, in coda",
    v12[1].tools.length === 2 && v12[1].tools[1] === button && v12[0].tools.length === 0);

  const withoutToken = [{ name: "notes", tools: [] }];
  hook(withoutToken);
  test("barra v12: senza gruppo token non succede niente", withoutToken[0].tools.length === 0);

  on = false;
  const off = [{ name: "token", tools: [] }];
  hook(off);
  test("barra: se chi crea il tasto torna null non si aggiunge niente", off[0].tools.length === 0);
  on = true;

  const v13 = { tokens: { name: "tokens", tools: { select: { name: "select", order: 1 } } } };
  hook(v13);
  test("barra v13: il tasto finisce in tokens.tools per nome",
    v13.tokens.tools["cprx-agent"]?.name === "cprx-agent");
}

// --- i messaggi in chat ---------------------------------------------------
{
  const seen = [];
  compat.messageRendered((message, element) => seen.push([message, element]));
  const hook = agganciati.get("renderChatMessage");
  test("chat: hook agganciato col nome di v12", typeof hook === "function");

  const el = { style: {} };
  hook("m1", [el]);
  hook("m2", el);
  hook("m3", undefined);
  test("chat: l'elemento arriva sempre nudo, da jQuery o no",
    seen.length === 3 && seen[0][1] === el && seen[1][1] === el && seen[0][0] === "m1");
  test("chat: senza elemento arriva null", seen[2][1] === null);
}

// --- il menu della rubrica degli attori -----------------------------------
{
  const open = [];
  compat.entryContactsActors({
    name: "Apri", icon: "<i></i>",
    condition: (actor) => actor?.name === "Zero",
    action: (actor) => open.push(actor)
  });
  const hook = agganciati.get("getActorDirectoryEntryContext");
  test("rubrica: hook agganciato col nome di v12", typeof hook === "function");

  const entries = [];
  hook({}, entries);
  const [entry] = entries;
  test("rubrica: una voce con nome e icona", entries.length === 1 && entry.name === "Apri" && entry.icon === "<i></i>");
  let traduzione = "first";
  compat.entryContactsActors({ name: () => traduzione, icon: "", condition: () => true, action() {} });
  traduzione = "after";
  const altre = [];
  agganciati.get("getActorDirectoryEntryContext")({}, altre);
  test("rubrica: un nome-funzione si chiede quando il menu si apre", altre[0]?.name === "after");
  const li = (id) => ({ data: (key) => (key === "documentId" ? id : undefined) });
  test("rubrica: la condizione riceve l'attore", entry.condition(li("a1")) === true);
  test("rubrica: la condizione su un attore che non c'e' e' falsa", entry.condition(li("zz")) === false);
  entry.callback(li("a1"));
  test("rubrica: l'azione riceve l'attore", open.length === 1 && open[0].id === "a1");
}

// --- l'intestazione della scheda -------------------------------------------
{
  let dai = true;
  compat.buttonSheet((actor) => (dai ? { label: "Agent", class: "c", icon: "i", action: () => actor } : null));
  const hook = agganciati.get("getActorSheetHeaderButtons");
  test("scheda: hook agganciato col nome di v12", typeof hook === "function");

  const buttons = [{ label: "Chiudi" }];
  hook({ document: actors.get("a1") }, buttons);
  test("scheda: il tasto va in testa, con onclick",
    buttons.length === 2 && buttons[0].label === "Agent" && buttons[0].class === "c"
    && buttons[0].icon === "i" && buttons[0].onclick().id === "a1");

  const old = [];
  hook({ actor: actors.get("a1") }, old);
  test("scheda: l'attore si prende anche da .actor", old[0]?.onclick().id === "a1");

  dai = false;
  const nothing = [];
  hook({ document: actors.get("a1") }, nothing);
  test("scheda: se chi crea il tasto torna null non si aggiunge niente", nothing.length === 0);
}

if (errori) process.exit(1);
console.log(`verifica-compat: tutto a posto (${casi})`);
