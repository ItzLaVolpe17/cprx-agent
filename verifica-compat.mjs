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
globalThis.Hooks = { on: (nome, fn) => agganciati.set(nome, fn) };
const attori = new Map([["a1", { id: "a1", name: "Zero" }]]);
globalThis.game = { actors: { get: (id) => attori.get(id) } };

const compat = await import("./scripts/compat.js");

let errori = 0;
let casi = 0;
function prova(nome, vero) {
  casi += 1;
  if (vero) return;
  errori += 1;
  console.error(`verifica-compat: ROTTO ${nome}`);
}

// --- la barra degli strumenti -------------------------------------------
{
  const tasto = { name: "cprx-agent", title: "T", icon: "i", button: true, onClick() {} };
  let acceso = true;
  compat.tastoBarra(() => (acceso ? tasto : null));
  const hook = agganciati.get("getSceneControlButtons");
  prova("barra: hook agganciato col nome di v12", typeof hook === "function");

  const v12 = [{ name: "notes", tools: [] }, { name: "token", tools: [{ name: "select" }] }];
  hook(v12);
  prova("barra v12: il tasto finisce nel gruppo token, in coda",
    v12[1].tools.length === 2 && v12[1].tools[1] === tasto && v12[0].tools.length === 0);

  const senzaToken = [{ name: "notes", tools: [] }];
  hook(senzaToken);
  prova("barra v12: senza gruppo token non succede niente", senzaToken[0].tools.length === 0);

  acceso = false;
  const spento = [{ name: "token", tools: [] }];
  hook(spento);
  prova("barra: se chi crea il tasto torna null non si aggiunge niente", spento[0].tools.length === 0);
  acceso = true;

  const v13 = { tokens: { name: "tokens", tools: { select: { name: "select", order: 1 } } } };
  hook(v13);
  prova("barra v13: il tasto finisce in tokens.tools per nome",
    v13.tokens.tools["cprx-agent"]?.name === "cprx-agent");
}

// --- i messaggi in chat ---------------------------------------------------
{
  const visti = [];
  compat.messaggioReso((messaggio, elemento) => visti.push([messaggio, elemento]));
  const hook = agganciati.get("renderChatMessage");
  prova("chat: hook agganciato col nome di v12", typeof hook === "function");

  const el = { style: {} };
  hook("m1", [el]);
  hook("m2", el);
  hook("m3", undefined);
  prova("chat: l'elemento arriva sempre nudo, da jQuery o no",
    visti.length === 3 && visti[0][1] === el && visti[1][1] === el && visti[0][0] === "m1");
  prova("chat: senza elemento arriva null", visti[2][1] === null);
}

// --- il menu della rubrica degli attori -----------------------------------
{
  const aperti = [];
  compat.voceRubricaAttori({
    nome: "Apri", icona: "<i></i>",
    condizione: (attore) => attore?.name === "Zero",
    azione: (attore) => aperti.push(attore)
  });
  const hook = agganciati.get("getActorDirectoryEntryContext");
  prova("rubrica: hook agganciato col nome di v12", typeof hook === "function");

  const voci = [];
  hook({}, voci);
  const [voce] = voci;
  prova("rubrica: una voce con nome e icona", voci.length === 1 && voce.name === "Apri" && voce.icon === "<i></i>");
  let traduzione = "prima";
  compat.voceRubricaAttori({ nome: () => traduzione, icona: "", condizione: () => true, azione() {} });
  traduzione = "dopo";
  const altre = [];
  agganciati.get("getActorDirectoryEntryContext")({}, altre);
  prova("rubrica: un nome-funzione si chiede quando il menu si apre", altre[0]?.name === "dopo");
  const li = (id) => ({ data: (chiave) => (chiave === "documentId" ? id : undefined) });
  prova("rubrica: la condizione riceve l'attore", voce.condition(li("a1")) === true);
  prova("rubrica: la condizione su un attore che non c'e' e' falsa", voce.condition(li("zz")) === false);
  voce.callback(li("a1"));
  prova("rubrica: l'azione riceve l'attore", aperti.length === 1 && aperti[0].id === "a1");
}

// --- l'intestazione della scheda -------------------------------------------
{
  let dai = true;
  compat.tastoScheda((attore) => (dai ? { label: "Agent", class: "c", icon: "i", azione: () => attore } : null));
  const hook = agganciati.get("getActorSheetHeaderButtons");
  prova("scheda: hook agganciato col nome di v12", typeof hook === "function");

  const bottoni = [{ label: "Chiudi" }];
  hook({ document: attori.get("a1") }, bottoni);
  prova("scheda: il tasto va in testa, con onclick",
    bottoni.length === 2 && bottoni[0].label === "Agent" && bottoni[0].class === "c"
    && bottoni[0].icon === "i" && bottoni[0].onclick().id === "a1");

  const vecchia = [];
  hook({ actor: attori.get("a1") }, vecchia);
  prova("scheda: l'attore si prende anche da .actor", vecchia[0]?.onclick().id === "a1");

  dai = false;
  const niente = [];
  hook({ document: attori.get("a1") }, niente);
  prova("scheda: se chi crea il tasto torna null non si aggiunge niente", niente.length === 0);
}

if (errori) process.exit(1);
console.log(`verifica-compat: tutto a posto (${casi})`);
