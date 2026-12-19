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
  if (!m) throw new Error(`check-npc: ${name}() is no longer in the module`);
  const row = source.slice(m.index, source.indexOf("\n", m.index));
  if (row.trimEnd().endsWith("}")) return row + "\n";
  const end = source.indexOf("\n}\n", m.index);
  if (end < 0) throw new Error(`check-npc: ${name}() does not close`);
  return source.slice(m.index, end + 3);
}

function constant(name) {
  const m = new RegExp(`^const ${name} = `, "m").exec(source);
  if (!m) throw new Error(`check-npc: the constant ${name} is no longer there`);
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
    throw new Error(`${what}: expected ${JSON.stringify(expected)}, found ${JSON.stringify(current)}`);
  }
}
const sms = (idEntry, fromNumber, a, extra = {}) =>
  ({ type: "sms", idEntry, from: fromNumber, to: a, when: Number(idEntry.replace(/\D/g, "")) || 1, ...extra });

(async () => {
  await test("with nothing saved there is no NPC, and the shell has an empty number", async () => {
    settings.delete("identityMaster");
    equal(f.identityMasterAll().length, 0, "PNG");
    equal(f.identityMaster().number, "", "number");
    equal(f.trafficMaster().length, 0, "traffic");
  });

  await test("the old shape becomes the first NPC, with its mail", async () => {
    settings.set("identityMaster", {
      name: "Fixer", number: "555-9000",
      thread: [sms("v1", "555-0142", "555-9000")], mailRead: ["m1"], readMarks: { "555-0142": 5 }
    });
    const all = f.identityMasterAll();
    equal(all.length, 1, "PNG");
    equal([all[0].id, all[0].name, all[0].number], ["free", "Fixer", "555-9000"], "the first");
    equal(f.identityMaster().thread.length, 1, "thread");
    equal(f.identityMaster().mailRead, ["m1"], "mail lette");
  });

  await test("the first write saves the new shape without losing the mail", async () => {
    await f.writeIdentityMaster({ name: "Fixer K" });
    const raw = settings.get("identityMaster");
    equal(Array.isArray(raw.identity), true, "new shape");
    equal(raw.active, "free", "active");
    equal(raw.identity[0].thread.length, 1, "filo intatto");
    equal(f.identityMaster().name, "Fixer K", "name");
  });

  await test("a new NPC is born active, and the old one stays", async () => {
    const fresh = await f.addIdentityMaster({ name: "Sgt. Ortega", number: "5559001" });
    equal(fresh.number, "555-9001", "number normalised");
    equal(f.identityMaster().id, fresh.id, "enabled");
    equal(f.identityMasterAll().map(i => i.name), ["Fixer K", "Sgt. Ortega"], "list");
    equal([...f.numbersMaster()], ["555-9000", "555-9001"], "numbers");
  });

  await test("a number is available only if it is neither an actor's nor another NPC's", async () => {
    equal(f.numberMasterAvailable("555-0142"), false, "di Zero");
    equal(f.numberMasterAvailable("555-9000"), false, "the Fixer's");
    equal(f.numberMasterAvailable("555-9000", "free"), true, "the Fixer's, for the Fixer");
    equal(f.numberMasterAvailable("555-7777"), true, "free");
    equal(f.numberMasterAvailable(""), false, "empty");
    const proposed = f.numberMasterProposed();
    equal(f.numberMasterAvailable(proposed), true, "the proposed number");
  });

  await test("every entry goes to the NPC it touches, and to no other", async () => {
    const fixer = f.identityMaster("free");
    const ortega = f.identityForNumber("555-9001");
    const toOrtega = sms("v2", "555-0142", "555-9001");
    const group = sms("v3", "555-0001", null, { idGroup: "g1", members: ["555-0001", "555-9000", "555-0142"] });
    equal(f.entryOfIdentity(toOrtega, ortega), true, "a Ortega");
    equal(f.entryOfIdentity(toOrtega, fixer), false, "not to the Fixer");
    equal(f.entryOfIdentity(group, fixer), true, "the Fixer in the group");
    equal(f.entryOfIdentity(group, ortega), false, "Ortega fuori dal gruppo");
    equal(f.entryOfIdentity(sms("v4", "555-9001", "555-0142"), ortega), true, "da Ortega");
  });

  await test("envelopes still around are read only by the right NPC", async () => {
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

  await test("unread messages are counted per NPC", async () => {
    const ortega = f.identityForNumber("555-9001");
    equal(f.unreadMaster(ortega.id).sms, 1, "Ortega");
    // The Fixer has read Zero's thread up to 5: v1 (1) is read, v6 is not.
    equal(f.unreadMaster("free").sms, 1, "Fixer");
    await f.writeIdentityMaster({ readMarks: { "555-9000": 0, "555-0142": 99 } }, ortega.id);
    equal(f.unreadMaster(ortega.id).sms, 0, "Ortega after reading it");
    equal(f.unreadMaster("free").sms, 1, "the Fixer does not change");
  });

  await test("a money request sits on the NPC it was asked of, and closes there", async () => {
    box.game.messages = [
      { flags: { [MODULE]: sms("v8", "555-0142", "555-9001",
        { toMaster: true, request: { amount: 300, reason: "ammo" } }) } }
    ];
    const ortega = f.identityForNumber("555-9001");
    const all = f.requestsToMaster();
    equal(all.map(v => [v.idEntry, v._identity]), [["v8", ortega.id]], "all");
    equal(f.requestsToMaster("free").length, 0, "the Fixer has none");
    await f.closeRequestMaster("v8", ortega.id);
    equal(f.requestsToMaster().length, 0, "closed");
    equal(f.identityMaster("free").requestsClosed, [], "the Fixer untouched");
  });

  await test("choosing an NPC changes the active one, and a missing id does nothing", async () => {
    await f.activeIdentityMaster("free");
    equal(f.identityMaster().id, "free", "Fixer");
    await f.activeIdentityMaster("nobody");
    equal(f.identityMaster().id, "free", "the Fixer again");
  });

  await test("removing the active NPC moves to the first left", async () => {
    await f.removeIdentityMaster("free");
    equal(f.identityMasterAll().map(i => i.name), ["Sgt. Ortega"], "Ortega stays");
    equal(f.identityMaster().name, "Sgt. Ortega", "enabled");
    equal(f.identityForNumber("555-9000"), null, "the Fixer's number no longer answers");
    await f.removeIdentityMaster(f.identityMaster().id);
    equal(f.identityMasterAll().length, 0, "nobody");
    equal(f.identityMaster().number, "", "shell");
  });

  await test("without NPCs a write without a number does not create an empty NPC", async () => {
    equal(f.identityMaster().id, null, "the shell has no id");
    await f.writeIdentityMaster({ readMarks: { "555-0142": 1 } });
    await f.closeRequestMaster("v8");
    equal(f.identityMasterAll().length, 0, "nobody");
  });

  await test("without NPCs the first write with a number creates one and makes it active", async () => {
    await f.writeIdentityMaster({ name: "Centralino", number: "555-1000" });
    equal(f.identityMasterAll().length, 1, "one");
    equal(f.identityMaster().name, "Centralino", "enabled");
  });

  await test("two overlapping writes on the NPCs do not erase each other", async () => {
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
      equal(switchboard.thread.map(v => v.idEntry), ["v20"], "the thread");
      equal(f.identityMasterAll().map(i => i.name), ["Centralino", "Ricettatore"], "the new NPC");
    } finally {
      box.game.settings.set = set;
    }
  });

  console.log(failed ? `\n${failed} of ${doneCount} do not pass` : `\ncheck-npc: all good (${doneCount})`);
  process.exit(failed ? 1 : 0);
})();
