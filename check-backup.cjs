/**
 * Tests exporting and importing an Agent outside Foundry: what ends up in
 * the file, what a player may put back and what not, and that a hand-written
 * file brings nothing crooked onto the sheet.
 *
 * Like the other checks it **copies nothing**: the functions are extracted
 * from the module (`check-source.cjs`) and those are run.
 *
 *     node check-backup.cjs
 */

const vm = require("vm");

const source = require("./check-source.cjs");

function extract(name) {
  const m = new RegExp(`^(async )?function ${name}\\(`, "m").exec(source);
  if (!m) throw new Error(`verifica-backup: ${name}() non c'e' piu' nel modulo`);
  const end = source.indexOf("\n}\n", m.index);
  if (end < 0) throw new Error(`verifica-backup: ${name}() non si chiude`);
  return source.slice(m.index, end + 3);
}

function constant(name) {
  const m = new RegExp(`^const ${name} = [^;]+;`, "m").exec(source);
  if (!m) throw new Error(`verifica-backup: la costante ${name} non c'e' piu'`);
  return m[0];
}

const context = {};
vm.runInNewContext(
  [
    ...["FORMAT_BACKUP", "VERSION_BACKUP", "VERSION_BACKUP_MIN", "KEYS_BACKUP_PERSONAL", "KEYS_BACKUP_MASTER",
      "SHAPE_BACKUP"].map(constant),
    ...["shapeBackupValid", "dataBackup", "prepareBackup",
      "keyEntry", "entriesThread", "mailFromEntries", "changesForArchive"].map(extract)
  ].join("\n") + "\nthis.export = { dataBackup, prepareBackup, VERSION_BACKUP, keyEntry, entriesThread, mailFromEntries, changesForArchive };",
  context);
const { dataBackup, prepareBackup, VERSION_BACKUP, keyEntry, entriesThread, mailFromEntries, changesForArchive } = context.export;

let failed = 0;
let doneCount = 0;
function test(name, condition) {
  doneCount += 1;
  if (condition) return;
  failed += 1;
  console.error(`FALLITO  ${name}`);
}

const flag = {
  number: "555-0142", handle: "Zero", gps: true, contacts: [{ id: "c1", name: "Rogue" }],
  notes: [], thread: [1, 2, 3, 4, 5].map(n => ({ idEntry: `v${n}`, when: n })), appOwned: ["ncpd"], appInstalled: ["ncpd"],
  housing: { lodging: "conapt", arrears: 2 }, hqProposals: [{ id: "q" }],
  medscan: { until: 9 }, ziggurat: { city: "Night City" }, unknown: 1
};

/* --- the file ------------------------------------------------------------ */

const file = dataBackup(flag, { name: "Zero", moduleVersion: "0.18.0", when: 1000 });
test("il file dice cos'e'", file.format === "cprx-agent" && file.version === VERSION_BACKUP);
test("il numero non si esporta", !("number" in file.data));
test("gli stati legati a un effetto non si esportano",
  !("medscan" in file.data) && !("ziggurat" in file.data));
test("le proposte del QG e le chiavi sconosciute non si esportano",
  !("hqProposals" in file.data) && !("unknown" in file.data));
test("il resto si esporta", file.data.handle === "Zero" && file.data.housing.arrears === 2
  && file.data.appOwned[0] === "ncpd");

// The file goes through JSON, as in real life: no shared references.
const parsed = JSON.parse(JSON.stringify(file));

/* --- the player ---------------------------------------------------------- */

const player = prepareBackup(parsed, { master: false });
test("il giocatore rimette i dati personali",
  player.write.handle === "Zero" && player.write.contacts.length === 1 && player.write.gps === true);
test("ma non le App comprate", !("appOwned" in player.write) && player.skipped.includes("appOwned"));
test("ne' casa e arretrati", !("housing" in player.write) && player.skipped.includes("housing"));
test("e non le toglie nemmeno", !player.remove.includes("appOwned") && !player.remove.includes("housing"));
test("importare sostituisce: quello che il file non ha si toglie",
  player.remove.includes("jobs") && player.remove.includes("nameReal"));

/* --- the master ---------------------------------------------------------- */

const master = prepareBackup(parsed, { master: true, limitThread: 3 });
test("il master rimette anche le App e la casa",
  master.write.appOwned?.[0] === "ncpd" && master.write.housing?.arrears === 2);
test("l'archivio si taglia al limite, tenendo le piu' recenti",
  master.write.thread.map(v => v.idEntry).join() === "v3,v4,v5");
test("nessuno importa il numero",
  !("number" in prepareBackup({ ...parsed, data: { ...parsed.data, number: "555-9999" } }, { master: true }).write));

const gladiator = { ...parsed, data: { ...parsed.data, gladiator: "actorCheNotCe" } };
test("un gladiatore che in questo mondo non c'e' si salta",
  prepareBackup(gladiator, { master: true, gladiatorValid: () => false }).skipped.includes("gladiator"));

/* --- malformed files ----------------------------------------------------- */

// HusTool and the 4Tify history are lists: the shape used to expect
// an object, and the gig history was always thrown away.
const lists = { ...parsed, data: { ...parsed.data,
  hustool: [{ id: "h1", outcome: "good", pay: 10 }],
  fortifyHistory: [{ id: "f1", target: "lowWall" }],
  alex: { recent: [{ text: "afterlife" }] } } };
const withLists = prepareBackup(lists, { master: false });
test("lo storico di HusTool si importa", Array.isArray(withLists.write.hustool) && !withLists.skipped.includes("hustool"));
test("lo storico di 4Tify si importa", Array.isArray(withLists.write.fortifyHistory));
test("le ricerche di Alex si importano", !!withLists.write.alex);
test("un HusTool scritto storto si salta",
  prepareBackup({ ...parsed, data: { ...parsed.data, hustool: { to: 1 } } }, { master: false }).skipped.includes("hustool"));

test("un file che non e' un Agent", prepareBackup({ to: 1 }).error === "CPRX.BackupNotValid");
test("niente file", prepareBackup(null).error === "CPRX.BackupNotValid");
test("un file di una versione futura",
  prepareBackup({ ...parsed, version: VERSION_BACKUP + 1 }).error === "CPRX.BackupTooMuchNew");
// A file exported before the keys were translated (version 1) holds only
// Italian keys: importing it would remove every current key and write none.
test("un file di prima della traduzione si rifiuta",
  prepareBackup({ format: "cprx-agent", version: 1, data: { handle: "Zero", rubrica: [], filo: [] } }).error
    === "CPRX.BackupTooOld");
test("la versione del file e' almeno 2", VERSION_BACKUP >= 2);
test("dati che non sono un oggetto", prepareBackup({ ...parsed, data: [1] }).error === "CPRX.BackupNotValid");

const crooked = prepareBackup({ ...parsed, data: {
  contacts: "non una lista", handle: 42, gps: "yes", housing: [1], callsSeen: "yesterday", notes: []
} }, { master: true });
test("una chiave con la forma sbagliata si salta",
  ["contacts", "handle", "gps", "housing", "callsSeen"].every(k => crooked.skipped.includes(k) && !(k in crooked.write)));
test("e quelle giuste passano", Array.isArray(crooked.write.notes));
test("una chiave saltata per forma non si toglie", !crooked.remove.includes("contacts"));

/* --- the archive: one entry per key ------------------------------------- */

const old = (n) => ({ idEntry: `v${n}`, when: n * 10 });

test("la forma vecchia si legge com'era",
  entriesThread({ thread: [old(2), old(1)] }).map(v => v.idEntry).join() === "v1,v2");
test("la forma nuova si legge in ordine di tempo, non di chiave",
  entriesThread({ mail: { z: old(1), to: old(3), m: old(2) } }).map(v => v.idEntry).join() === "v1,v2,v3");
test("le due forme insieme non fanno doppioni",
  entriesThread({ thread: [old(1), old(2)], mail: { v2: old(2), v3: old(3) } }).length === 3);
test("una voce rotta non entra", entriesThread({ thread: [null, 4, old(1)], mail: { x: "text" } }).length === 1);
test("la chiave non porta punti, che Foundry leggerebbe come percorso",
  keyEntry({ idEntry: "a.b.c" }) === "abc" && keyEntry({ when: 5 }, 2) === "v5_2");

const mail = mailFromEntries([1, 2, 3, 4, 5].map(old), 3);
test("convertire tiene le piu' recenti", Object.keys(mail).join() === "v3,v4,v5");

const changes = changesForArchive(mail, old(6), 3);
test("archiviare manda solo la voce nuova e toglie la piu' vecchia",
  JSON.stringify(Object.keys(changes).sort()) === JSON.stringify(["-=v3", "v6"]) && changes["-=v3"] === null);
test("una voce gia' archiviata non si riscrive", changesForArchive(mail, old(4), 3) === null);
test("una voce piu' vecchia di tutte, ad archivio pieno, non entra",
  changesForArchive(mail, old(0), 3) === null);
test("senza limite non si toglie niente",
  Object.keys(changesForArchive(mail, old(9), 0)).join() === "v9");
test("ad archivio vuoto si scrive e basta", Object.keys(changesForArchive(undefined, old(1), 3)).join() === "v1");

const fresh = dataBackup({ mail: { v2: old(2), v1: old(1) } });
test("nel file l'archivio resta un elenco, anche dalla forma nuova",
  Array.isArray(fresh.data.thread) && fresh.data.thread.map(v => v.idEntry).join() === "v1,v2");

console.log(failed
  ? `verifica-backup: ${failed} su ${doneCount} falliti`
  : `verifica-backup: tutto a posto (${doneCount})`);
process.exit(failed ? 1 : 0);
