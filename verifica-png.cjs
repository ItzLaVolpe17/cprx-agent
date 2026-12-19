/**
 * Prova i PNG del master fuori da Foundry: la lettura della forma vecchia,
 * crearli, sceglierli, toglierli, e soprattutto che la posta di uno non
 * finisca nell'archivio di un altro.
 *
 * Come `verifica-soldi.cjs`, **non ricopia niente**: le funzioni si
 * estraggono dal modulo (`verifica-sorgente.cjs`) e si eseguono quelle, dentro un mondo finto con
 * un'impostazione `identitaMaster` vera e un paio di attori con un numero.
 *
 *     node verifica-png.cjs
 */

const vm = require("vm");

const source = require("./verifica-sorgente.cjs");

function estrai(name) {
  const m = new RegExp(`^(async )?function ${name}\\(`, "m").exec(source);
  if (!m) throw new Error(`verifica-png: ${name}() non c'e' piu' nel modulo`);
  const row = source.slice(m.index, source.indexOf("\n", m.index));
  if (row.trimEnd().endsWith("}")) return row + "\n";
  const end = source.indexOf("\n}\n", m.index);
  if (end < 0) throw new Error(`verifica-png: ${name}() non si chiude`);
  return source.slice(m.index, end + 3);
}

function costante(name) {
  const m = new RegExp(`^const ${name} = `, "m").exec(source);
  if (!m) throw new Error(`verifica-png: la costante ${name} non c'e' piu'`);
  const end = source.indexOf(";\n", m.index);
  return source.slice(m.index, end + 2);
}

const FUNZIONI = [
  "prefixNumbers", "normalizeNumber", "numberOf", "contactsNumbers", "actorForNumber",
  "cleanIdentity", "dataMaster", "writeDataMaster", "editDataMaster", "inQueue",
  "identityMasterAll", "identityMaster",
  "identityForNumber", "numbersMaster", "writeIdentityMaster", "addIdentityMaster",
  "activeIdentityMaster", "removeIdentityMaster", "numberMasterFree", "numberMasterProposed",
  "entryOfIdentity", "trafficMaster", "newMaster", "eRequest", "requestsToMaster",
  "closeRequestMaster", "keyGroup"
];
const COSTANTI = ["TYPE", "TYPES_FROM_ARCHIVE", "PREFIX_GROUP", "CODE_JOBS", "NOT_WRITE"];

/* --- il mondo finto ---------------------------------------------------- */

const MODULE = "cprx-agent";
let counter = 0;
const settings = new Map();
const actor = (id, number) => ({
  id, name: id, flags: { [MODULE]: { number } },
  getFlag(_m, k) { return this.flags[MODULE][k]; }
});
const scatola = {
  structuredClone,
  game: {
    actors: [actor("Zero", "555-0142"), actor("Rogue", "555-0001")],
    messages: [],
    settings: {
      get: (_m, k) => (k === "prefixNumbers" ? "555" : structuredClone(settings.get(k))),
      set: async (_m, k, v) => { settings.set(k, structuredClone(v)); return v; }
    }
  },
  foundry: { utils: { randomID: () => `id${++counter}` } }
};
vm.createContext(scatola);

const f = vm.runInContext(`
  const MODULE = "${MODULE}";
  ${COSTANTI.map(costante).join("\n")}
  ${FUNZIONI.map(estrai).join("\n")}
  ({ ${FUNZIONI.join(", ")} });
`, scatola);

/* --- le prove ---------------------------------------------------------- */

let falliti = 0;
let doneCount = 0;
async function test(name, body) {
  doneCount += 1;
  try {
    await body();
    console.log(`ok   ${name}`);
  } catch (error) {
    falliti += 1;
    console.log(`NO   ${name}\n     ${error.message}`);
  }
}
function uguale(current, atteso, what) {
  if (JSON.stringify(current) !== JSON.stringify(atteso)) {
    throw new Error(`${what}: atteso ${JSON.stringify(atteso)}, trovato ${JSON.stringify(current)}`);
  }
}
const sms = (idEntry, da, a, extra = {}) =>
  ({ type: "sms", idEntry, from: da, to: a, when: Number(idEntry.replace(/\D/g, "")) || 1, ...extra });

(async () => {
  await test("senza niente salvato non c'e' nessun PNG, e il guscio ha il numero vuoto", async () => {
    settings.delete("identityMaster");
    uguale(f.identityMasterAll().length, 0, "PNG");
    uguale(f.identityMaster().number, "", "number");
    uguale(f.trafficMaster().length, 0, "traffic");
  });

  await test("la forma vecchia diventa il primo PNG, con la sua posta", async () => {
    settings.set("identityMaster", {
      name: "Fixer", number: "555-9000",
      thread: [sms("v1", "555-0142", "555-9000")], mailRead: ["m1"], readMarks: { "555-0142": 5 }
    });
    const all = f.identityMasterAll();
    uguale(all.length, 1, "PNG");
    uguale([all[0].id, all[0].name, all[0].number], ["free", "Fixer", "555-9000"], "il primo");
    uguale(f.identityMaster().thread.length, 1, "thread");
    uguale(f.identityMaster().mailRead, ["m1"], "mail lette");
  });

  await test("la prima scrittura salva la forma nuova senza perdere la posta", async () => {
    await f.writeIdentityMaster({ name: "Fixer K" });
    const grezzi = settings.get("identityMaster");
    uguale(Array.isArray(grezzi.identity), true, "forma nuova");
    uguale(grezzi.active, "free", "active");
    uguale(grezzi.identity[0].thread.length, 1, "filo intatto");
    uguale(f.identityMaster().name, "Fixer K", "name");
  });

  await test("un PNG nuovo nasce attivo, e il vecchio resta", async () => {
    const fresh = await f.addIdentityMaster({ name: "Sgt. Ortega", number: "5559001" });
    uguale(fresh.number, "555-9001", "numero normalizzato");
    uguale(f.identityMaster().id, fresh.id, "enabled");
    uguale(f.identityMasterAll().map(i => i.name), ["Fixer K", "Sgt. Ortega"], "list");
    uguale([...f.numbersMaster()], ["555-9000", "555-9001"], "numbers");
  });

  await test("un numero e' libero solo se non e' di un attore ne' di un altro PNG", async () => {
    uguale(f.numberMasterFree("555-0142"), false, "di Zero");
    uguale(f.numberMasterFree("555-9000"), false, "del Fixer");
    uguale(f.numberMasterFree("555-9000", "free"), true, "del Fixer, per il Fixer");
    uguale(f.numberMasterFree("555-7777"), true, "free");
    uguale(f.numberMasterFree(""), false, "empty");
    const proposed = f.numberMasterProposed();
    uguale(f.numberMasterFree(proposed), true, "il numero proposto");
  });

  await test("ogni voce va al PNG che tocca, e a nessun altro", async () => {
    const fixer = f.identityMaster("free");
    const ortega = f.identityForNumber("555-9001");
    const toOrtega = sms("v2", "555-0142", "555-9001");
    const group = sms("v3", "555-0001", null, { idGroup: "g1", members: ["555-0001", "555-9000", "555-0142"] });
    uguale(f.entryOfIdentity(toOrtega, ortega), true, "a Ortega");
    uguale(f.entryOfIdentity(toOrtega, fixer), false, "non al Fixer");
    uguale(f.entryOfIdentity(group, fixer), true, "il Fixer nel gruppo");
    uguale(f.entryOfIdentity(group, ortega), false, "Ortega fuori dal gruppo");
    uguale(f.entryOfIdentity(sms("v4", "555-9001", "555-0142"), ortega), true, "da Ortega");
  });

  await test("le buste ancora in giro si leggono solo dal PNG giusto", async () => {
    scatola.game.messages = [
      { flags: { [MODULE]: sms("v5", "555-0142", "555-9001", { toMaster: true }) } },
      { flags: { [MODULE]: sms("v6", "555-0001", "555-9000", { toMaster: true }) } },
      // Una busta fra due giocatori non e' di nessun PNG.
      { flags: { [MODULE]: sms("v7", "555-0001", "555-0142") } }
    ];
    const ortega = f.identityForNumber("555-9001");
    uguale(f.trafficMaster(ortega.id).map(v => v.idEntry), ["v5"], "Ortega");
    uguale(f.trafficMaster("free").map(v => v.idEntry), ["v1", "v6"], "Fixer");
  });

  await test("i non letti si contano per PNG", async () => {
    const ortega = f.identityForNumber("555-9001");
    uguale(f.newMaster(ortega.id).sms, 1, "Ortega");
    // Il Fixer ha letto il filo di Zero fino a 5: v1 (1) e' letto, v6 no.
    uguale(f.newMaster("free").sms, 1, "Fixer");
    await f.writeIdentityMaster({ readMarks: { "555-9000": 0, "555-0142": 99 } }, ortega.id);
    uguale(f.newMaster(ortega.id).sms, 0, "Ortega dopo averlo letto");
    uguale(f.newMaster("free").sms, 1, "il Fixer non cambia");
  });

  await test("una richiesta di soldi sta sul PNG a cui l'hanno chiesta, e si chiude li'", async () => {
    scatola.game.messages = [
      { flags: { [MODULE]: sms("v8", "555-0142", "555-9001",
        { toMaster: true, request: { amount: 300, reason: "munizioni" } }) } }
    ];
    const ortega = f.identityForNumber("555-9001");
    const all = f.requestsToMaster();
    uguale(all.map(v => [v.idEntry, v._identity]), [["v8", ortega.id]], "all");
    uguale(f.requestsToMaster("free").length, 0, "il Fixer non ne ha");
    await f.closeRequestMaster("v8", ortega.id);
    uguale(f.requestsToMaster().length, 0, "closed");
    uguale(f.identityMaster("free").requestsClosed, [], "il Fixer intatto");
  });

  await test("scegliere un PNG cambia quello attivo, e un id inesistente non fa niente", async () => {
    await f.activeIdentityMaster("free");
    uguale(f.identityMaster().id, "free", "Fixer");
    await f.activeIdentityMaster("nobody");
    uguale(f.identityMaster().id, "free", "ancora il Fixer");
  });

  await test("togliere il PNG attivo passa al primo che resta", async () => {
    await f.removeIdentityMaster("free");
    uguale(f.identityMasterAll().map(i => i.name), ["Sgt. Ortega"], "resta Ortega");
    uguale(f.identityMaster().name, "Sgt. Ortega", "enabled");
    uguale(f.identityForNumber("555-9000"), null, "il numero del Fixer non risponde piu'");
    await f.removeIdentityMaster(f.identityMaster().id);
    uguale(f.identityMasterAll().length, 0, "nobody");
    uguale(f.identityMaster().number, "", "guscio");
  });

  await test("senza PNG una scrittura senza numero non crea un PNG vuoto", async () => {
    uguale(f.identityMaster().id, null, "il guscio non ha id");
    await f.writeIdentityMaster({ readMarks: { "555-0142": 1 } });
    await f.closeRequestMaster("v8");
    uguale(f.identityMasterAll().length, 0, "nobody");
  });

  await test("senza PNG la prima scrittura con un numero ne crea uno e lo fa attivo", async () => {
    await f.writeIdentityMaster({ name: "Centralino", number: "555-1000" });
    uguale(f.identityMasterAll().length, 1, "uno");
    uguale(f.identityMaster().name, "Centralino", "enabled");
  });

  await test("due scritture sovrapposte sui PNG non si cancellano a vicenda", async () => {
    // Il server risponde dopo 40 ms: senza la coda la seconda scrittura
    // leggeva i PNG di prima e si portava via la prima.
    const set = scatola.game.settings.set;
    scatola.game.settings.set = (m, k, v) =>
      new Promise(r => setTimeout(() => r(set(m, k, v)), 40));
    try {
      const id = f.identityMaster().id;
      await Promise.all([
        f.writeIdentityMaster({ readMarks: { "555-0142": 7 } }, id),
        f.writeIdentityMaster({ thread: [sms("v20", "555-0142", "555-1000")] }, id),
        f.addIdentityMaster({ name: "Ricettatore", number: "555-2000" })
      ]);
      const centralino = f.identityMasterAll().find(i => i.id === id);
      uguale(centralino.readMarks, { "555-0142": 7 }, "i letti");
      uguale(centralino.thread.map(v => v.idEntry), ["v20"], "il filo");
      uguale(f.identityMasterAll().map(i => i.name), ["Centralino", "Ricettatore"], "il PNG nuovo");
    } finally {
      scatola.game.settings.set = set;
    }
  });

  console.log(falliti ? `\n${falliti} su ${doneCount} non passano` : `\nverifica-png: tutto a posto (${doneCount})`);
  process.exit(falliti ? 1 : 0);
})();
