/**
 * Prova la bacheca di Garden fuori da Foundry: chi puo' cancellare cosa,
 * che i commenti si attacchino al post giusto, che ogni ordine rifatto due
 * volte non cambi niente — una busta in giacenza puo' passare due volte.
 *
 * Come le altre verifiche **non ricopia niente**: `opGarden()` si estrae dal
 * modulo (`verifica-sorgente.cjs`) e si esegue quella.
 *
 *     node verifica-garden.cjs
 */

const vm = require("vm");

const source = require("./verifica-sorgente.cjs");

function estrai(name) {
  const m = new RegExp(`^(async )?function ${name}\\(`, "m").exec(source);
  if (!m) throw new Error(`verifica-garden: ${name}() non c'e' piu' nel modulo`);
  const end = source.indexOf("\n}\n", m.index);
  if (end < 0) throw new Error(`verifica-garden: ${name}() non si chiude`);
  return source.slice(m.index, end + 3);
}

function costante(name) {
  const m = new RegExp(`^const ${name} = [^;]+;`, "m").exec(source);
  if (!m) throw new Error(`verifica-garden: la costante ${name} non c'e' piu'`);
  return m[0];
}

const context = {};
vm.runInNewContext(
  [costante("GARDEN_COMMENTS_MAX"), estrai("opGarden")].join("\n")
    + "\nthis.export = { opGarden, GARDEN_COMMENTS_MAX };",
  context);
const { opGarden, GARDEN_COMMENTS_MAX } = context.export;

let falliti = 0;
let doneCount = 0;
function test(name, condition) {
  doneCount += 1;
  if (condition) return;
  falliti += 1;
  console.error(`FALLITO  ${name}`);
}

const A = "555-0001";
const B = "555-0002";

/* --- pubblicare -------------------------------------------------------- */

let entries = opGarden([], { action: "publish", id: "p1", author: "EZ", number: A, text: "ciao" });
test("si pubblica", entries?.length === 1 && entries[0].number === A);
test("il post nasce con cuori e commenti vuoti",
  Array.isArray(entries[0].hearts) && Array.isArray(entries[0].comments));
test("lo stesso post due volte non si raddoppia",
  opGarden(entries, { action: "publish", id: "p1", author: "EZ", number: A, text: "ciao" }) === null);
test("un post vuoto non si pubblica",
  opGarden(entries, { action: "publish", id: "p2", number: A, text: "   " }) === null);
entries = opGarden(entries, { action: "publish", id: "p2", author: "Nix", number: B, text: "second" });

/* --- commentare -------------------------------------------------------- */

entries = opGarden(entries, { action: "comment", id: "p1", idComment: "c1", number: B, author: "Nix", text: "si'" });
test("il commento va sotto il post giusto",
  entries.find(v => v.id === "p1").comments.length === 1
  && entries.find(v => v.id === "p2").comments.length === 0);
test("lo stesso commento due volte non si raddoppia",
  opGarden(entries, { action: "comment", id: "p1", idComment: "c1", number: B, text: "si'" }) === null);
test("non si commenta un post che non c'e'",
  opGarden(entries, { action: "comment", id: "nobody", idComment: "c9", number: B, text: "x" }) === null);
test("un post di prima, senza `commenti`, si commenta lo stesso",
  opGarden([{ id: "v", number: A, text: "old", hearts: [] }],
    { action: "comment", id: "v", idComment: "c", number: B, text: "x" })?.[0].comments.length === 1);

let full = [{ id: "p", number: A, text: "t", hearts: [], comments: [] }];
for (let i = 0; i < GARDEN_COMMENTS_MAX + 5; i++) {
  full = opGarden(full, { action: "comment", id: "p", idComment: `k${i}`, number: B, text: `${i}` });
}
test("i commenti hanno un tetto, e cadono i piu' vecchi",
  full[0].comments.length === GARDEN_COMMENTS_MAX && full[0].comments[0].id === "k5");

/* --- cancellare: i permessi -------------------------------------------- */

test("un giocatore non cancella il post di un altro",
  opGarden(entries, { action: "delete", id: "p1", number: B }) === null);
test("senza numero non si cancella niente",
  opGarden(entries, { action: "delete", id: "p1" }) === null);
test("un giocatore non cancella il commento di un altro",
  opGarden(entries, { action: "deleteComment", id: "p1", idComment: "c1", number: A }) === null);

const afterComment = opGarden(entries, { action: "deleteComment", id: "p1", idComment: "c1", number: B });
test("il proprio commento si cancella",
  afterComment?.find(v => v.id === "p1").comments.length === 0);
test("cancellare un commento gia' cancellato non cambia niente",
  opGarden(afterComment, { action: "deleteComment", id: "p1", idComment: "c1", number: B }) === null);

const afterPost = opGarden(entries, { action: "delete", id: "p1", number: A });
test("il proprio post si cancella, e con lui i suoi commenti",
  afterPost?.length === 1 && afterPost[0].id === "p2");
test("cancellare un post gia' cancellato non cambia niente",
  opGarden(afterPost, { action: "delete", id: "p1", number: A }) === null);

test("il master cancella il post di chiunque",
  opGarden(entries, { action: "delete", id: "p2", master: true })?.length === 1);
test("il master cancella il commento di chiunque",
  opGarden(entries, { action: "deleteComment", id: "p1", idComment: "c1", master: true })
    ?.find(v => v.id === "p1").comments.length === 0);

/* --- il cuore ---------------------------------------------------------- */

entries = opGarden(entries, { action: "heart", id: "p1", number: B, on: true });
test("il cuore si accende", entries.find(v => v.id === "p1").hearts.includes(B));
test("acceso due volte resta uno",
  opGarden(entries, { action: "heart", id: "p1", number: B, on: true }) === null);
entries = opGarden(entries, { action: "heart", id: "p1", number: B, on: false });
test("il cuore si spegne", !entries.find(v => v.id === "p1").hearts.includes(B));
test("spento due volte resta spento",
  opGarden(entries, { action: "heart", id: "p1", number: B, on: false }) === null);
test("un cuore senza numero non conta",
  opGarden(entries, { action: "heart", id: "p1", on: true }) === null);

test("un ordine sconosciuto non cambia niente",
  opGarden(entries, { action: "esplodi", id: "p1", master: true }) === null);

if (falliti) {
  console.error(`\n${falliti} su ${doneCount} falliti`);
  process.exit(1);
}
console.log(`verifica-garden: tutto a posto (${doneCount})`);
