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
  if (!m) throw new Error(`check-backup: ${name}() is no longer in the module`);
  const end = source.indexOf("\n}\n", m.index);
  if (end < 0) throw new Error(`check-backup: ${name}() does not close`);
  return source.slice(m.index, end + 3);
}

function constant(name) {
  const m = new RegExp(`^const ${name} = [^;]+;`, "m").exec(source);
  if (!m) throw new Error(`check-backup: the constant ${name} is no longer there`);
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
  console.error(`FAILED  ${name}`);
}

const flag = {
  number: "555-0142", handle: "Zero", gps: true, contacts: [{ id: "c1", name: "Rogue" }],
  notes: [], thread: [1, 2, 3, 4, 5].map(n => ({ idEntry: `v${n}`, when: n })), appOwned: ["ncpd"], appInstalled: ["ncpd"],
  housing: { lodging: "conapt", arrears: 2 }, hqProposals: [{ id: "q" }],
  medscan: { until: 9 }, ziggurat: { city: "Night City" }, unknown: 1
};

/* --- the file ------------------------------------------------------------ */

const file = dataBackup(flag, { name: "Zero", moduleVersion: "0.18.0", when: 1000 });
test("the file says what it is", file.format === "cprx-agent" && file.version === VERSION_BACKUP);
test("the number is not exported", !("number" in file.data));
test("states tied to an effect are not exported",
  !("medscan" in file.data) && !("ziggurat" in file.data));
test("HQ proposals and unknown keys are not exported",
  !("hqProposals" in file.data) && !("unknown" in file.data));
test("the rest is exported", file.data.handle === "Zero" && file.data.housing.arrears === 2
  && file.data.appOwned[0] === "ncpd");

// The file goes through JSON, as in real life: no shared references.
const parsed = JSON.parse(JSON.stringify(file));

/* --- the player ---------------------------------------------------------- */

const player = prepareBackup(parsed, { master: false });
test("the player restores the personal data",
  player.write.handle === "Zero" && player.write.contacts.length === 1 && player.write.gps === true);
test("but not the bought Apps", !("appOwned" in player.write) && player.skipped.includes("appOwned"));
test("nor housing and arrears", !("housing" in player.write) && player.skipped.includes("housing"));
test("and does not remove them either", !player.remove.includes("appOwned") && !player.remove.includes("housing"));
test("importing replaces: what the file lacks is removed",
  player.remove.includes("jobs") && player.remove.includes("nameReal"));

/* --- the master ---------------------------------------------------------- */

const master = prepareBackup(parsed, { master: true, limitThread: 3 });
test("the master also restores Apps and housing",
  master.write.appOwned?.[0] === "ncpd" && master.write.housing?.arrears === 2);
test("the archive is cut at the limit, keeping the newest",
  master.write.thread.map(v => v.idEntry).join() === "v3,v4,v5");
test("nobody imports the number",
  !("number" in prepareBackup({ ...parsed, data: { ...parsed.data, number: "555-9999" } }, { master: true }).write));

const gladiator = { ...parsed, data: { ...parsed.data, gladiator: "actorCheNotCe" } };
test("a gladiator who is not in this world is skipped",
  prepareBackup(gladiator, { master: true, gladiatorValid: () => false }).skipped.includes("gladiator"));

const wallpaper = { ...parsed, data: { ...parsed.data, wallpaper: "https://elsewhere.example/a.jpg" } };
test("a wallpaper that is not an image of ours is skipped",
  prepareBackup(wallpaper, { wallpaperValid: () => false }).skipped.includes("wallpaper"));

/* --- malformed files ----------------------------------------------------- */

// HusTool and the 4Tify history are lists: the shape used to expect
// an object, and the gig history was always thrown away.
const lists = { ...parsed, data: { ...parsed.data,
  hustool: [{ id: "h1", outcome: "good", pay: 10 }],
  fortifyHistory: [{ id: "f1", target: "lowWall" }],
  alex: { recent: [{ text: "afterlife" }] } } };
const withLists = prepareBackup(lists, { master: false });
test("the HusTool history is imported", Array.isArray(withLists.write.hustool) && !withLists.skipped.includes("hustool"));
test("the 4Tify history is imported", Array.isArray(withLists.write.fortifyHistory));
test("Alex's searches are imported", !!withLists.write.alex);
test("a malformed HusTool is skipped",
  prepareBackup({ ...parsed, data: { ...parsed.data, hustool: { to: 1 } } }, { master: false }).skipped.includes("hustool"));

test("a file that is not an Agent", prepareBackup({ to: 1 }).error === "CPRX.BackupNotValid");
test("no file", prepareBackup(null).error === "CPRX.BackupNotValid");
test("a file from a future version",
  prepareBackup({ ...parsed, version: VERSION_BACKUP + 1 }).error === "CPRX.BackupTooMuchNew");
// A file exported before the keys were translated (version 1) holds only
// Italian keys: importing it would remove every current key and write none.
test("a file from before the translation is refused",
  prepareBackup({ format: "cprx-agent", version: 1, data: { handle: "Zero", rubrica: [], filo: [] } }).error
    === "CPRX.BackupTooOld");
test("the file version is at least 2", VERSION_BACKUP >= 2);
test("data that is not an object", prepareBackup({ ...parsed, data: [1] }).error === "CPRX.BackupNotValid");

const crooked = prepareBackup({ ...parsed, data: {
  contacts: "non una lista", handle: 42, gps: "yes", housing: [1], callsSeen: "yesterday", notes: []
} }, { master: true });
test("a key with the wrong shape is skipped",
  ["contacts", "handle", "gps", "housing", "callsSeen"].every(k => crooked.skipped.includes(k) && !(k in crooked.write)));
test("and the right ones pass", Array.isArray(crooked.write.notes));
test("a key skipped for its shape is not removed", !crooked.remove.includes("contacts"));

/* --- the archive: one entry per key ------------------------------------- */

const old = (n) => ({ idEntry: `v${n}`, when: n * 10 });

test("the old shape reads as it was",
  entriesThread({ thread: [old(2), old(1)] }).map(v => v.idEntry).join() === "v1,v2");
test("the new shape reads in time order, not key order",
  entriesThread({ mail: { z: old(1), to: old(3), m: old(2) } }).map(v => v.idEntry).join() === "v1,v2,v3");
test("the two shapes together make no duplicates",
  entriesThread({ thread: [old(1), old(2)], mail: { v2: old(2), v3: old(3) } }).length === 3);
test("a broken entry does not get in", entriesThread({ thread: [null, 4, old(1)], mail: { x: "text" } }).length === 1);
test("the key carries no dots, which Foundry would read as a path",
  keyEntry({ idEntry: "a.b.c" }) === "abc" && keyEntry({ when: 5 }, 2) === "v5_2");

const mail = mailFromEntries([1, 2, 3, 4, 5].map(old), 3);
test("converting keeps the newest", Object.keys(mail).join() === "v3,v4,v5");

const changes = changesForArchive(mail, old(6), 3);
test("archiving sends only the new entry and removes the oldest",
  JSON.stringify(Object.keys(changes).sort()) === JSON.stringify(["-=v3", "v6"]) && changes["-=v3"] === null);
test("an entry already archived is not rewritten", changesForArchive(mail, old(4), 3) === null);
test("an entry older than all, with a full archive, does not get in",
  changesForArchive(mail, old(0), 3) === null);
test("without a limit nothing is removed",
  Object.keys(changesForArchive(mail, old(9), 0)).join() === "v9");
test("with an empty archive it just writes", Object.keys(changesForArchive(undefined, old(1), 3)).join() === "v1");

const fresh = dataBackup({ mail: { v2: old(2), v1: old(1) } });
test("in the file the archive stays a list, even from the new shape",
  Array.isArray(fresh.data.thread) && fresh.data.thread.map(v => v.idEntry).join() === "v1,v2");

console.log(failed
  ? `check-backup: ${failed} of ${doneCount} failed`
  : `check-backup: all good (${doneCount})`);
process.exit(failed ? 1 : 0);
