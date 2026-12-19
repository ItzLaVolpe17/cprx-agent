/**
 * Tests the Garden board outside Foundry: who may delete what, that
 * comments attach to the right post, that every order run twice changes
 * nothing — an envelope held in storage may pass twice.
 *
 * Like the other checks it **copies nothing**: `opGarden()` is extracted
 * from the module (`check-source.cjs`) and that is run.
 *
 *     node check-garden.cjs
 */

const vm = require("vm");

const source = require("./check-source.cjs");

function extract(name) {
  const m = new RegExp(`^(async )?function ${name}\\(`, "m").exec(source);
  if (!m) throw new Error(`check-garden: ${name}() is no longer in the module`);
  const end = source.indexOf("\n}\n", m.index);
  if (end < 0) throw new Error(`check-garden: ${name}() does not close`);
  return source.slice(m.index, end + 3);
}

function constant(name) {
  const m = new RegExp(`^const ${name} = [^;]+;`, "m").exec(source);
  if (!m) throw new Error(`check-garden: the constant ${name} is no longer there`);
  return m[0];
}

const context = {};
vm.runInNewContext(
  [constant("GARDEN_COMMENTS_MAX"), extract("opGarden")].join("\n")
    + "\nthis.export = { opGarden, GARDEN_COMMENTS_MAX };",
  context);
const { opGarden, GARDEN_COMMENTS_MAX } = context.export;

let failed = 0;
let doneCount = 0;
function test(name, condition) {
  doneCount += 1;
  if (condition) return;
  failed += 1;
  console.error(`FAILED  ${name}`);
}

const A = "555-0001";
const B = "555-0002";

/* --- posting ----------------------------------------------------------- */

let entries = opGarden([], { action: "publish", id: "p1", author: "EZ", number: A, text: "hello" });
test("a post is published", entries?.length === 1 && entries[0].number === A);
test("the post is born with empty hearts and comments",
  Array.isArray(entries[0].hearts) && Array.isArray(entries[0].comments));
test("the same post twice is not doubled",
  opGarden(entries, { action: "publish", id: "p1", author: "EZ", number: A, text: "hello" }) === null);
test("an empty post is not published",
  opGarden(entries, { action: "publish", id: "p2", number: A, text: "   " }) === null);
entries = opGarden(entries, { action: "publish", id: "p2", author: "Nix", number: B, text: "second" });

/* --- commentare -------------------------------------------------------- */

entries = opGarden(entries, { action: "comment", id: "p1", idComment: "c1", number: B, author: "Nix", text: "si'" });
test("the comment goes under the right post",
  entries.find(v => v.id === "p1").comments.length === 1
  && entries.find(v => v.id === "p2").comments.length === 0);
test("the same comment twice is not doubled",
  opGarden(entries, { action: "comment", id: "p1", idComment: "c1", number: B, text: "si'" }) === null);
test("you cannot comment on a post that does not exist",
  opGarden(entries, { action: "comment", id: "nobody", idComment: "c9", number: B, text: "x" }) === null);
test("an older post, without `comments`, can be commented on anyway",
  opGarden([{ id: "v", number: A, text: "old", hearts: [] }],
    { action: "comment", id: "v", idComment: "c", number: B, text: "x" })?.[0].comments.length === 1);

let full = [{ id: "p", number: A, text: "t", hearts: [], comments: [] }];
for (let i = 0; i < GARDEN_COMMENTS_MAX + 5; i++) {
  full = opGarden(full, { action: "comment", id: "p", idComment: `k${i}`, number: B, text: `${i}` });
}
test("comments have a cap, and the oldest drop",
  full[0].comments.length === GARDEN_COMMENTS_MAX && full[0].comments[0].id === "k5");

/* --- cancellare: i permessi -------------------------------------------- */

test("a player does not delete someone else's post",
  opGarden(entries, { action: "delete", id: "p1", number: B }) === null);
test("without a number nothing is deleted",
  opGarden(entries, { action: "delete", id: "p1" }) === null);
test("a player does not delete someone else's comment",
  opGarden(entries, { action: "deleteComment", id: "p1", idComment: "c1", number: A }) === null);

const afterComment = opGarden(entries, { action: "deleteComment", id: "p1", idComment: "c1", number: B });
test("your own comment is deleted",
  afterComment?.find(v => v.id === "p1").comments.length === 0);
test("deleting a comment already deleted changes nothing",
  opGarden(afterComment, { action: "deleteComment", id: "p1", idComment: "c1", number: B }) === null);

const afterPost = opGarden(entries, { action: "delete", id: "p1", number: A });
test("your own post is deleted, and its comments with it",
  afterPost?.length === 1 && afterPost[0].id === "p2");
test("deleting a post already deleted changes nothing",
  opGarden(afterPost, { action: "delete", id: "p1", number: A }) === null);

test("the master deletes anyone's post",
  opGarden(entries, { action: "delete", id: "p2", master: true })?.length === 1);
test("the master deletes anyone's comment",
  opGarden(entries, { action: "deleteComment", id: "p1", idComment: "c1", master: true })
    ?.find(v => v.id === "p1").comments.length === 0);

/* --- the heart --------------------------------------------------------- */

entries = opGarden(entries, { action: "heart", id: "p1", number: B, on: true });
test("the heart turns on", entries.find(v => v.id === "p1").hearts.includes(B));
test("turned on twice stays one",
  opGarden(entries, { action: "heart", id: "p1", number: B, on: true }) === null);
entries = opGarden(entries, { action: "heart", id: "p1", number: B, on: false });
test("the heart turns off", !entries.find(v => v.id === "p1").hearts.includes(B));
test("turned off twice stays off",
  opGarden(entries, { action: "heart", id: "p1", number: B, on: false }) === null);
test("a heart without a number does not count",
  opGarden(entries, { action: "heart", id: "p1", on: true }) === null);

test("an unknown order changes nothing",
  opGarden(entries, { action: "explode", id: "p1", master: true }) === null);

if (failed) {
  console.error(`\n${failed} of ${doneCount} failed`);
  process.exit(1);
}
console.log(`check-garden: all good (${doneCount})`);
