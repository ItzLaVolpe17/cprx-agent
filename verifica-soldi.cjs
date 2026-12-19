/**
 * Prova il giro dei soldi fuori da Foundry: addebiti, rimborsi, accrediti
 * che viaggiano sulla busta, abbonamenti mensili.
 *
 * Come `verifica-tempo.cjs`, **non ricopia niente**: le funzioni si estraggono
 * dal modulo (`verifica-sorgente.cjs`) e si eseguono quelle, dentro un mondo finto che ha solo quello
 * che serve — un attore con `system.wealth`, i suoi flag e, a scelta,
 * `deltaLedgerProperty()` come lo espone `cyberpunk-red-core`.
 *
 *     node verifica-soldi.cjs
 */

const vm = require("vm");

const source = require("./verifica-sorgente.cjs");

/** Da `function` (o `async function`) fino alla graffa in colonna zero. */
function extract(name) {
  const m = new RegExp(`^(async )?function ${name}\\(`, "m").exec(source);
  if (!m) throw new Error(`verifica-soldi: ${name}() non c'e' piu' nel modulo`);
  // Una funzione su una riga sola finisce li'.
  const row = source.slice(m.index, source.indexOf("\n", m.index));
  if (row.trimEnd().endsWith("}")) return row + "\n";
  const end = source.indexOf("\n}\n", m.index);
  if (end < 0) throw new Error(`verifica-soldi: ${name}() non si chiude`);
  return source.slice(m.index, end + 3);
}

/**
 * Una costante di primo livello, anche su piu' righe: si va avanti fino al
 * primo `;` fuori da parentesi e stringhe. Basta per oggetti, array e catene
 * di metodi; non deve capire tutto JavaScript, solo questo file.
 */
function constant(name) {
  const m = new RegExp(`^const ${name} = `, "m").exec(source);
  if (!m) throw new Error(`verifica-soldi: la costante ${name} non c'e' piu'`);
  let depth = 0;
  let string = null;
  for (let i = m.index; i < source.length; i += 1) {
    const c = source[i];
    if (string) {
      if (c === "\\") i += 1;
      else if (c === string) string = null;
      continue;
    }
    if (c === '"' || c === "'" || c === "`") string = c;
    else if ("([{".includes(c)) depth += 1;
    else if (")]}".includes(c)) depth -= 1;
    else if (c === "/" && source[i + 1] === "/") i = source.indexOf("\n", i);
    else if (c === ";" && depth === 0) return source.slice(m.index, i + 1);
  }
  throw new Error(`verifica-soldi: la costante ${name} non si chiude`);
}

const FUNCTIONS = [
  "findEddies", "pay", "credit", "movements", "limitThread", "markMovement",
  "applyCredit", "applyCreditTime", "applyRemote", "markNotice",
  // L'ora del server e le code, che i giri dei soldi usano.
  "now", "inQueue", "appOwned", "appInstalled",
  "renewSubscriptions", "timeWorld",
  // L'abbonamento a Elflines passa dallo stesso giro del mese.
  // Chi puo' scrivere cosa sulla scheda di un altro.
  "remoteAllowed", "labelFrom", "outcomeAuthentic", "thread", "entriesThread", "keyEntry",
  "integerIn", "statusElflines", "eloSubscriptionIncluded", "housingExtra", "tableHousing", "foods",
  // Le scadenze della Banca leggono lo stesso conto prima che arrivi.
  "dueDatesOfMonth"
];
const CONSTANTS = ["CODE_JOBS", "PATHS_EDDIES", "NOTICES_MAX", "APP_PURCHASABLE", "APP_OF_DEFAULT",
  "TYPE", "MEDSCAN_LEVELS",
  "FOOD", "ELO_STAT", "ELO_CREATION", "ELO_RANK_MAX", "ELO_CAP", "ELO_SUBSCRIPTION",
  "ELO_SKILL", "ELO_TITLES", "ELO_ARMORY", "ELO_SPELLS", "ELO_PLACES"];

/* --- il mondo finto ---------------------------------------------------- */

const MODULE = "cprx-agent";
let counter = 0;

function actorFake({ money = 0, ledger = true, flag = {}, owners = [] } = {}) {
  const a = {
    name: "Prova",
    isOwner: true,
    testUserPermission(user) { return !!user?.isGm || owners.includes(user?.id); },
    items: [],
    system: { wealth: { value: money, transactions: [] } },
    flags: { [MODULE]: structuredClone(flag) },
    getFlag(_m, k) { return this.flags[MODULE][k]; },
    async setFlag(_m, k, v) { this.flags[MODULE][k] = structuredClone(v); },
    async update(data) {
      for (const [k, v] of Object.entries(data)) {
        const parts = k.split(".");
        let o = this;
        while (parts.length > 1) o = o[parts.shift()];
        o[parts[0]] = v;
      }
    }
  };
  // La forma della API del sistema: muove il valore e scrive la riga.
  if (ledger) {
    a.deltaLedgerProperty = async function (prop, delta, reason) {
      this.system[prop].value += delta;
      this.system[prop].transactions.push([`${delta > 0 ? "+" : ""}${delta}`, reason]);
    };
  }
  return a;
}

const actors = new Map();
const box = {
  console: { ...console, warn() {}, error() {} },
  structuredClone,
  Date,
  game: {
    time: { worldTime: 1000 },
    actors: { get: (id) => actors.get(id) },
    messages: [],
    settings: { get: (_m, k) => (k === "pathEddies" ? "" : k === "limitThread" ? 300 : undefined) },
    i18n: {
      localize: (k) => k,
      format: (k, d) => `${k}:${Object.values(d ?? {}).join("|")}`
    }
  },
  foundry: {
    utils: {
      getProperty: (o, p) => p.split(".").reduce((x, k) => (x == null ? x : x[k]), o),
      randomID: () => `id${++counter}`,
      objectsEqual: (x, y) => JSON.stringify(x) === JSON.stringify(y)
    }
  },
  turnOnEffect: async (actor, key, options) => {
    actor.effectsLit = (actor.effectsLit ?? 0) + 1;
    actor.lastEffect = options;
  },
  // statoCasa() vera si porta dietro mezzo modulo (Corporativo, migliorie):
  // qui serve solo il vitto.
  statusHousing: (actor) => {
    const c = actor.getFlag(MODULE, "housing") ?? {};
    return { food: c.food ?? "kibble", corporate: !!c.corp, total: c.corp ? 0 : (c.total ?? 0),
      arrears: c.arrears ?? 0 };
  }
};
vm.createContext(box);

const f = vm.runInContext(`
  const MODULE = "${MODULE}";
  ${CONSTANTS.map(constant).join("\n")}
  ${FUNCTIONS.map(extract).join("\n")}
  ({ ${FUNCTIONS.join(", ")} });
`, box);

/* --- le prove ---------------------------------------------------------- */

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

(async () => {
  await test("paga scala e scrive lo storico della scheda", async () => {
    const a = actorFake({ money: 100 });
    equal(await f.pay(a, 30, "pistol"), true, "outcome");
    equal(a.system.wealth.value, 70, "balance");
    equal(a.system.wealth.transactions, [["-30", "pistol"]], "history");
  });

  await test("paga non va sotto zero e non tocca niente", async () => {
    const a = actorFake({ money: 20 });
    equal(await f.pay(a, 30), false, "outcome");
    equal(a.system.wealth.value, 20, "balance");
    equal(a.system.wealth.transactions.length, 0, "history");
  });

  await test("paga col segno meno addebita lo stesso (per questo il rimborso usa accredita)", async () => {
    const a = actorFake({ money: 100 });
    await f.pay(a, -30);
    equal(a.system.wealth.value, 70, "balance");
  });

  await test("il rimborso dopo un acquisto riporta il saldo dov'era", async () => {
    const a = actorFake({ money: 100 });
    await f.pay(a, 40, "x");
    await f.credit(a, 40, "refund");
    equal(a.system.wealth.value, 100, "balance");
  });

  await test("senza deltaLedgerProperty scrive il valore e basta", async () => {
    const a = actorFake({ money: 100, ledger: false });
    equal(await f.credit(a, 25), true, "outcome");
    equal(a.system.wealth.value, 125, "balance");
  });

  await test("l'accredito della busta si applica una volta sola", async () => {
    const b = actorFake({ money: 0 });
    actors.set("B", b);
    const envelope = { idEntry: "busta1", when: 1, credit: { target: "B", amount: 50, reason: "debit" } };
    await f.applyCredit(envelope);
    await f.applyCredit(envelope);
    equal(b.system.wealth.value, 50, "balance");
    equal(f.movements(b).length, 1, "righe di registro");
    equal(f.movements(b)[0].world, 1000, "ora del gioco sulla riga");
  });

  await test("l'effetto remoto non riparte se il valore c'e' gia'", async () => {
    const c = actorFake();
    actors.set("C", c);
    const envelope = { apply: { target: "C", flag: "medscan", value: { level: "ready", until: 4600, for: "A" } } };
    await f.applyRemote(envelope);
    await f.applyRemote(envelope);
    equal(c.getFlag(MODULE, "medscan"), { level: "ready", until: 4600, for: "A", free: false }, "flag");
    equal(c.effectsLit, 1, "effetti accesi");
  });

  /* Le buste le scrive chiunque con una macro: quello che toccano sulla
     scheda di un altro deve stare nelle regole dell'App, non nella busta. */

  await test("un accredito negativo non toglie soldi a nessuno", async () => {
    const v = actorFake({ money: 500 });
    actors.set("V", v);
    equal(await f.applyCredit({ idEntry: "theft", credit: { target: "V", amount: -500 } }), false, "outcome");
    equal(await f.applyCredit({ idEntry: "furto2", credit: { target: "V", amount: "x" } }), false, "non numero");
    equal(v.system.wealth.value, 500, "balance");
    equal(f.movements(v).length, 0, "log");
  });

  await test("applica scrive solo MedScan, e mai un altro flag", async () => {
    const v = actorFake({ flag: { thread: [{ idEntry: "1" }] } });
    actors.set("V2", v);
    equal(await f.applyRemote({ apply: { target: "V2", flag: "thread", value: [] } }), false, "thread");
    equal(await f.applyRemote({ apply: { target: "V2", flag: "agentDestroyed", value: true } }), false, "burned");
    equal(await f.applyRemote({ apply: { target: "V2", flag: "medscan", value: { level: "invented" } } }), false, "level");
    equal(v.getFlag(MODULE, "thread").length, 1, "filo intatto");
    equal(v.effectsLit ?? 0, 0, "effects");
  });

  await test("l'effetto MedScan si ricostruisce: i changes della busta non passano", async () => {
    const v = actorFake();
    actors.set("V3", v);
    await f.applyRemote({ apply: {
      target: "V3", flag: "medscan", value: { level: "surgery", until: 99999999 },
      effect: { seconds: 99999999, changes: [{ key: "system.stats.body.value", mode: 5, value: "1" }] }
    } });
    equal(v.lastEffect.changes.map(m => m.key), ["bonuses.surgery", "bonuses.medicalTechSkill"], "changes");
    equal(v.lastEffect.seconds, 4 * 3600, "duration");
    equal(v.getFlag(MODULE, "medscan").until, 1000 + 4 * 3600, "fine tagliata");
  });

  const player = (id) => ({ id, isGm: false });
  const challenge = { type: "challenge", idChallenge: "s1", mode: "ranked", fromActor: "SF", toActor: "SD" };
  const outcome = { type: "outcome", idChallenge: "s1", fromActor: "SD", toActor: "SF" };
  actors.set("SF", actorFake({ owners: ["uSF"] }));
  actors.set("SD", actorFake({ owners: ["uSD"] }));

  await test("un esito di duello senza duello non brucia niente", async () => {
    // Un terzo scrive «ha perso SF» a nome di SD: non e' un proprietario di SD.
    equal(f.outcomeAuthentic({ author: player("uX") }, { ...outcome, loser: "SF" }), false, "third");
    // SD scrive «ha perso SF», ma SF non l'ha mai sfidato.
    equal(f.outcomeAuthentic({ author: player("uSD") }, { ...outcome, loser: "SF" }), false, "senza sfida");
    // La sfida c'e', ma l'ha scritta SD fingendosi SF.
    box.game.messages = [{ author: player("uSD"), flags: { [MODULE]: challenge } }];
    equal(f.outcomeAuthentic({ author: player("uSD") }, { ...outcome, loser: "SF" }), false, "sfida falsa");
    // Un'amichevole non brucia.
    box.game.messages = [{ author: player("uSF"), flags: { [MODULE]: { ...challenge, mode: "friendly" } } }];
    equal(f.outcomeAuthentic({ author: player("uSD") }, { ...outcome, loser: "SF" }), false, "friendly");
    // Un terzo «perdente» che non e' nessuno dei due.
    equal(f.outcomeAuthentic({ author: player("uSD") }, { ...outcome, loser: "OTHER" }), false, "stranger");
    box.game.messages = [];
  });

  await test("un esito vero brucia chi ha perso", async () => {
    // Ha perso lo sfidato, che e' anche chi tira: lo dice lui.
    equal(f.outcomeAuthentic({ author: player("uSD") }, { ...outcome, loser: "SD" }), true, "perde lo sfidato");
    // Ha perso lo sfidante: la sua sfida e' ancora in giro, scritta da lui.
    box.game.messages = [{ author: player("uSF"), flags: { [MODULE]: challenge } }];
    equal(f.outcomeAuthentic({ author: player("uSD") }, { ...outcome, loser: "SF" }), true, "envelope");
    box.game.messages = [];
    // ...oppure archiviata dal postino con il segno.
    await actors.get("SF").setFlag(MODULE, "thread", [{ ...challenge, authentic: true }]);
    equal(f.outcomeAuthentic({ author: player("uSD") }, { ...outcome, loser: "SF" }), true, "archived");
    await actors.get("SF").setFlag(MODULE, "thread", [{ ...challenge, authentic: false }]);
    equal(f.outcomeAuthentic({ author: player("uSD") }, { ...outcome, loser: "SF" }), false, "archiviata falsa");
  });

  await test("Brainwasher installato si rinnova e lascia la riga", async () => {
    const a = actorFake({ money: 80, flag: { appOwned: ["brainwasher"], appInstalled: ["brainwasher"] } });
    await f.renewSubscriptions(a);
    equal(a.system.wealth.value, 30, "balance");
    equal(f.movements(a).map(v => v.amount), [-50], "log");
    equal(f.appInstalled(a).includes("brainwasher"), true, "ancora installato");
  });

  await test("Brainwasher senza soldi si disinstalla, resta comprato, avvisa", async () => {
    const a = actorFake({ money: 10, flag: { appOwned: ["brainwasher"], appInstalled: ["brainwasher"] } });
    await f.renewSubscriptions(a);
    equal(a.system.wealth.value, 10, "balance");
    equal(f.appInstalled(a).includes("brainwasher"), false, "installed");
    equal(f.appOwned(a).includes("brainwasher"), true, "owned");
    equal(a.getFlag(MODULE, "calendar").notices.length, 1, "notices");
  });

  await test("un'App comprata ma non installata non si paga", async () => {
    const a = actorFake({ money: 80, flag: { appOwned: ["brainwasher"], appInstalled: [] } });
    await f.renewSubscriptions(a);
    equal(a.system.wealth.value, 80, "balance");
  });

  await test("le App senza canone non si pagano ogni mese", async () => {
    const a = actorFake({ money: 1000, flag: { appOwned: ["gladiator", "ncpd"], appInstalled: ["gladiator", "ncpd"] } });
    await f.renewSubscriptions(a);
    equal(a.system.wealth.value, 1000, "balance");
  });

  const elf = { version: 2, name: "Daeric", stat: {}, skill: {}, progress: [] };

  await test("Elflines: l'abbonamento si paga col vitto Kibble", async () => {
    const a = actorFake({ money: 100, flag: { elflines: elf, housing: { food: "kibble" } } });
    await f.renewSubscriptions(a);
    equal(a.system.wealth.value, 80, "balance");
    equal(f.movements(a).map(v => v.amount), [-20], "log");
  });

  await test("Elflines: dal vitto Generico in su e' compreso", async () => {
    const a = actorFake({ money: 100, flag: { elflines: elf, housing: { food: "generic" } } });
    await f.renewSubscriptions(a);
    equal(a.system.wealth.value, 100, "balance");
  });

  await test("Elflines: senza soldi si sospende, l'elfo resta, avvisa", async () => {
    const a = actorFake({ money: 5, flag: { elflines: elf, housing: { food: "kibble" } } });
    await f.renewSubscriptions(a);
    equal(a.system.wealth.value, 5, "balance");
    equal(a.getFlag(MODULE, "elflines").subscription, false, "suspended");
    equal(a.getFlag(MODULE, "elflines").name, "Daeric", "l'elfo c'e' ancora");
    equal(a.getFlag(MODULE, "calendar").notices.length, 1, "notices");
  });

  await test("Elflines: un account sospeso o della prima versione non si paga", async () => {
    const a = actorFake({ money: 100, flag: { elflines: { ...elf, subscription: false } } });
    await f.renewSubscriptions(a);
    const b = actorFake({ money: 100, flag: { elflines: { name: "Vecchio", kind: "ranger" } } });
    await f.renewSubscriptions(b);
    equal([a.system.wealth.value, b.system.wealth.value], [100, 100], "balances");
  });

  await test("Scadenze: quello che la Banca annuncia e' quello che il mese addebita", async () => {
    const a = actorFake({ money: 1000, flag: {
      appOwned: ["brainwasher"], appInstalled: ["brainwasher"],
      elflines: elf, housing: { food: "kibble", total: 400, arrears: 2 } } });
    const sc = f.dueDatesOfMonth(a);
    equal(sc.entries.map(v => [v.key, v.amount]),
      [["housing", 400], ["app:brainwasher", 50], ["elflines", 20]], "entries");
    equal(sc.total, 470, "total");
    equal(sc.arrearAmount, 800, "arrear");
    // Gli abbonamenti li scala rinnovaAbbonamenti: tutto tranne la casa.
    await f.renewSubscriptions(a);
    equal(1000 - a.system.wealth.value, sc.total - 400, "abbonamenti addebitati");
  });

  await test("Scadenze: il Corporativo non paga casa, Elflines compreso non conta", async () => {
    const a = actorFake({ flag: { elflines: elf, housing: { food: "generic", corp: true } } });
    const sc = f.dueDatesOfMonth(a);
    equal(sc.entries.map(v => [v.key, v.amount, !!(v.free || v.included)]),
      [["housing", 0, true], ["elflines", 0, true]], "entries");
    equal(sc.total, 0, "total");
  });

  console.log(failed ? `\n${failed} su ${doneCount} non passano` : `\ntutto a posto (${doneCount})`);
  process.exitCode = failed ? 1 : 0;
})();
