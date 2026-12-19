/**
 * Tests the master's NPCs outside Foundry: reading the old shape, creating
 * them, choosing them, removing them, and above all that one's mail does not
 * end up in another's archive.
 *
 * Like `check-money.cjs`, it **copies nothing**: the functions are extracted
 * from the module (`check-source.cjs`) and run inside a fake world with a
 * real `identityMaster` setting and a couple of actors with a number.
 *
 *     node check-npc.cjs
 */

const vm = require("vm");

const source = require("./check-source.cjs");

function extract(name) {
  const m = new RegExp(`^(async )?function ${name}\\(`, "m").exec(source);
  if (!m) throw new Error(`verifica-png: ${name}() non c'e' piu' nel modulo`);
  const row = source.slice(m.index, source.indexOf("\n", m.index));
  if (row.trimEnd().endsWith("}")) return row + "\n";
  const end = source.indexOf("\n}\n", m.index);
  if (end < 0) throw new Error(`verifica-png: ${name}() non si chiude`);
  return source.slice(m.index, end + 3);
}

function constant(name) {
  const m = new RegExp(`^const ${name} = `, "m").exec(source);
  if (!m) throw new Error(`verifica-png: la costante ${name} non c'e' piu'`);
  const end = source.indexOf(";\n", m.index);
  return source.slice(m.index, end + 2);
}

const FUNCTIONS = [
  "prefixNumbers", "normalizeNumber", "numberOf", "contactsNumbers", "actorForNumber",
  "cleanIdentity", "dataMaster", "writeDataMaster", "editDataMaster", "inQueue",
  "identityMasterAll", "identityMaster",
  "identityForNumber", "numbersMaster", "writeIdentityMaster", "addIdentityMaster",
  "activeIdentityMaster", "removeIdentityMaster", "numberMasterAvailable", "numberMasterProposed",
  "entryOfIdentity", "trafficMaster", "unreadMaster", "isRequest", "requestsToMaster",
  "closeRequestMaster", "keyGroup"
];
const CONSTANTS = ["TYPE", "TYPES_TO_ARCHIVE", "PREFIX_GROUP", "CODE_JOBS", "NOT_WRITE"];

/* --- the fake world ---------------------------------------------------- */

const MODULE = "cprx-agent";
let counter = 0;
const settings = new Map();
const actor = (id, number) => ({
  id, name: id, flags: { [MODULE]: { number } },
  getFlag(_m, k) { return this.flags[MODULE][k]; }
});
const box = {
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
vm.createContext(box);

const f = vm.runInContext(`
  const MODULE = "${MODULE}";
  ${CONSTANTS.map(constant).join("\n")}
  ${FUNCTIONS.map(extract).join("\n")}
  ({ ${FUNCTIONS.join(", ")} });
`, box);

/* --- the tests --------------------------------------------------------- */

let failed = 0;
let doneCount = 0;
async function test(name, body) {
  doneCount += 1;
  try {
    await body();
    console.log(`ok   ${name}`);
  } catch (error) {
    failed += 1;
    console.log(`NO   ${name}\n     ${error.message}`);
  }
}
function equal(current, expected, what) {
  if (JSON.stringify(current) !== JSON.stringify(expected)) {
    throw new Error(`${what}: atteso ${JSON.stringify(expected)}, trovato ${JSON.stringify(current)}`);
  }
}
const sms = (idEntry, fromNumber, a, extra = {}) =>
  ({ type: "sms", idEntry, from: fromNumber, to: a, when: Number(idEntry.replace(/\D/g, "")) || 1, ...extra });

(async () => {
  await test("senza niente salvato non c'e' nessun PNG, e il guscio ha il numero vuoto", async () => {
    settings.delete("identityMaster");
    equal(f.identityMasterAll().length, 0, "PNG");
    equal(f.identityMaster().number, "", "number");
    equal(f.trafficMaster().length, 0, "traffic");
  });

  await test("la forma vecchia diventa il primo PNG, con la sua posta", async () => {
    settings.set("identityMaster", {
      name: "Fixer", number: "555-9000",
      thread: [sms("v1", "555-0142", "555-9000")], mailRead: ["m1"], readMarks: { "555-0142": 5 }
    });
    const all = f.identityMasterAll();
    equal(all.length, 1, "PNG");
    equal([all[0].id, all[0].name, all[0].number], ["free", "Fixer", "555-9000"], "il primo");
    equal(f.identityMaster().thread.length, 1, "thread");
    equal(f.identityMaster().mailRead, ["m1"], "mail lette");
  });

  await test("la prima scrittura salva la forma nuova senza perdere la posta", async () => {
    await f.writeIdentityMaster({ name: "Fixer K" });
    const raw = settings.get("identityMaster");
    equal(Array.isArray(raw.identity), true, "forma nuova");
    equal(raw.active, "free", "active");
    equal(raw.identity[0].thread.length, 1, "filo intatto");
    equal(f.identityMaster().name, "Fixer K", "name");
  });

  await test("un PNG nuovo nasce attivo, e il vecchio resta", async () => {
    const fresh = await f.addIdentityMaster({ name: "Sgt. Ortega", number: "5559001" });
    equal(fresh.number, "555-9001", "numero normalizzato");
    equal(f.identityMaster().id, fresh.id, "enabled");
    equal(f.identityMasterAll().map(i => i.name), ["Fixer K", "Sgt. Ortega"], "list");
    equal([...f.numbersMaster()], ["555-9000", "555-9001"], "numbers");
  });

  await test("un numero e' libero solo se non e' di un attore ne' di un altro PNG", async () => {
    equal(f.numberMasterAvailable("555-0142"), false, "di Zero");
    equal(f.numberMasterAvailable("555-9000"), false, "del Fixer");
    equal(f.numberMasterAvailable("555-9000", "free"), true, "del Fixer, per il Fixer");
    equal(f.numberMasterAvailable("555-7777"), true, "free");
    equal(f.numberMasterAvailable(""), false, "empty");
    const proposed = f.numberMasterProposed();
    equal(f.numberMasterAvailable(proposed), true, "il numero proposto");
  });

  await test("ogni voce va al PNG che tocca, e a nessun altro", async () => {
    const fixer = f.identityMaster("free");
    const ortega = f.identityForNumber("555-9001");
    const toOrtega = sms("v2", "555-0142", "555-9001");
    const group = sms("v3", "555-0001", null, { idGroup: "g1", members: ["555-0001", "555-9000", "555-0142"] });
    equal(f.entryOfIdentity(toOrtega, ortega), true, "a Ortega");
    equal(f.entryOfIdentity(toOrtega, fixer), false, "non al Fixer");
    equal(f.entryOfIdentity(group, fixer), true, "il Fixer nel gruppo");
    equal(f.entryOfIdentity(group, ortega), false, "Ortega fuori dal gruppo");
    equal(f.entryOfIdentity(sms("v4", "555-9001", "555-0142"), ortega), true, "da Ortega");
  });

  await test("le buste ancora in giro si leggono solo dal PNG giusto", async () => {
    box.game.messages = [
      { flags: { [MODULE]: sms("v5", "555-0142", "555-9001", { toMaster: true }) } },
      { flags: { [MODULE]: sms("v6", "555-0001", "555-9000", { toMaster: true }) } },
      // An envelope between two players belongs to no NPC.
      { flags: { [MODULE]: sms("v7", "555-0001", "555-0142") } }
    ];
    const ortega = f.identityForNumber("555-9001");
    equal(f.trafficMaster(ortega.id).map(v => v.idEntry), ["v5"], "Ortega");
    equal(f.trafficMaster("free").map(v => v.idEntry), ["v1", "v6"], "Fixer");
  });

  await test("i non letti si contano per PNG", async () => {
    const ortega = f.identityForNumber("555-9001");
    equal(f.unreadMaster(ortega.id).sms, 1, "Ortega");
    // The Fixer has read Zero's thread up to 5: v1 (1) is read, v6 is not.
    equal(f.unreadMaster("free").sms, 1, "Fixer");
    await f.writeIdentityMaster({ readMarks: { "555-9000": 0, "555-0142": 99 } }, ortega.id);
    equal(f.unreadMaster(ortega.id).sms, 0, "Ortega dopo averlo letto");
    equal(f.unreadMaster("free").sms, 1, "il Fixer non cambia");
  });

  await test("una richiesta di soldi sta sul PNG a cui l'hanno chiesta, e si chiude li'", async () => {
    box.game.messages = [
      { flags: { [MODULE]: sms("v8", "555-0142", "555-9001",
        { toMaster: true, request: { amount: 300, reason: "ammo" } }) } }
    ];
    const ortega = f.identityForNumber("555-9001");
    const all = f.requestsToMaster();
    equal(all.map(v => [v.idEntry, v._identity]), [["v8", ortega.id]], "all");
    equal(f.requestsToMaster("free").length, 0, "il Fixer non ne ha");
    await f.closeRequestMaster("v8", ortega.id);
    equal(f.requestsToMaster().length, 0, "closed");
    equal(f.identityMaster("free").requestsClosed, [], "il Fixer intatto");
  });

  await test("scegliere un PNG cambia quello attivo, e un id inesistente non fa niente", async () => {
    await f.activeIdentityMaster("free");
    equal(f.identityMaster().id, "free", "Fixer");
    await f.activeIdentityMaster("nobody");
    equal(f.identityMaster().id, "free", "ancora il Fixer");
  });

  await test("togliere il PNG attivo passa al primo che resta", async () => {
    await f.removeIdentityMaster("free");
    equal(f.identityMasterAll().map(i => i.name), ["Sgt. Ortega"], "resta Ortega");
    equal(f.identityMaster().name, "Sgt. Ortega", "enabled");
    equal(f.identityForNumber("555-9000"), null, "il numero del Fixer non risponde piu'");
    await f.removeIdentityMaster(f.identityMaster().id);
    equal(f.identityMasterAll().length, 0, "nobody");
    equal(f.identityMaster().number, "", "shell");
  });

  await test("senza PNG una scrittura senza numero non crea un PNG vuoto", async () => {
    equal(f.identityMaster().id, null, "il guscio non ha id");
    await f.writeIdentityMaster({ readMarks: { "555-0142": 1 } });
    await f.closeRequestMaster("v8");
    equal(f.identityMasterAll().length, 0, "nobody");
  });

  await test("senza PNG la prima scrittura con un numero ne crea uno e lo fa attivo", async () => {
    await f.writeIdentityMaster({ name: "Centralino", number: "555-1000" });
    equal(f.identityMasterAll().length, 1, "uno");
    equal(f.identityMaster().name, "Centralino", "enabled");
  });

  await test("due scritture sovrapposte sui PNG non si cancellano a vicenda", async () => {
    // The server answers after 40 ms: without the queue the second write
    // read the NPCs from before and wiped out the first.
    const set = box.game.settings.set;
    box.game.settings.set = (m, k, v) =>
      new Promise(r => setTimeout(() => r(set(m, k, v)), 40));
    try {
      const id = f.identityMaster().id;
      await Promise.all([
        f.writeIdentityMaster({ readMarks: { "555-0142": 7 } }, id),
        f.writeIdentityMaster({ thread: [sms("v20", "555-0142", "555-1000")] }, id),
        f.addIdentityMaster({ name: "Ricettatore", number: "555-2000" })
      ]);
      const switchboard = f.identityMasterAll().find(i => i.id === id);
      equal(switchboard.readMarks, { "555-0142": 7 }, "i letti");
      equal(switchboard.thread.map(v => v.idEntry), ["v20"], "il filo");
      equal(f.identityMasterAll().map(i => i.name), ["Centralino", "Ricettatore"], "il PNG nuovo");
    } finally {
      box.game.settings.set = set;
    }
  });

  console.log(failed ? `\n${failed} su ${doneCount} non passano` : `\nverifica-png: tutto a posto (${doneCount})`);
  process.exit(failed ? 1 : 0);
})();
