/**
 * Prova la formattazione delle note fuori da Foundry: che il testo del
 * giocatore arrivi sfuggito, che elenchi e caselle si chiudano, che spuntare
 * tocchi la riga giusta e nessun'altra.
 *
 * Come le altre verifiche **non ricopia niente**: le funzioni si estraggono
 * dal modulo (`verifica-sorgente.cjs`) e si esegue quelle.
 *
 *     node verifica-note.cjs
 */

const vm = require("vm");

const source = require("./verifica-sorgente.cjs");

function estrai(name) {
  const m = new RegExp(`^(async )?function ${name}\\(`, "m").exec(source);
  if (!m) throw new Error(`verifica-note: ${name}() non c'e' piu' nel modulo`);
  const end = source.indexOf("\n}\n", m.index);
  if (end < 0) throw new Error(`verifica-note: ${name}() non si chiude`);
  return source.slice(m.index, end + 3);
}

function costante(name) {
  const m = new RegExp(`^const ${name} = [^;]+;`, "m").exec(source);
  if (!m) throw new Error(`verifica-note: la costante ${name} non c'e' piu'`);
  return m[0];
}

const context = {};
vm.runInNewContext(
  [
    ...["NOTE_CHECK", "NOTE_DOT", "NOTE_NUMBER", "NOTE_TITLE", "NOTE_ROW"].map(costante),
    ...["esc", "formatInLine", "formatNote", "textNote", "checksNote", "checkNote"].map(estrai)
  ].join("\n") + "\nthis.export = { formatNote, textNote, checksNote, checkNote };",
  context);
const { formatNote, textNote, checksNote, checkNote } = context.export;

let falliti = 0;
let doneCount = 0;
function test(name, condition) {
  doneCount += 1;
  if (condition) return;
  falliti += 1;
  console.error(`FALLITO  ${name}`);
}

/* --- quello che il giocatore scrive non diventa marcatura ------------- */

const cattivo = formatNote('<img src=x onerror="alert(1)"> **<b>ciao</b>**\n- [ ] <script>x</script>');
test("i tag scritti a mano arrivano sfuggiti", !/<img|<script|<b>/.test(cattivo));
test("anche dentro il grassetto", cattivo.includes("<strong>&lt;b&gt;ciao&lt;/b&gt;</strong>"));
test("l'id della nota passa sfuggito anche lui",
  !formatNote("- [ ] a", { checkable: true, id: '"><x' }).includes('"><x'));

/* --- i segni ------------------------------------------------------------ */

const tutto = formatNote([
  "# Il colpo", "Prendi **due** pistole e *una* granata.", "riga dopo",
  "", "- primo", "- secondo", "1. uno", "2. due", "---", "`codice` ~~via~~ nome_con_trattini"
].join("\n"));
test("title", tutto.includes("<h4>Il colpo</h4>"));
test("grassetto e corsivo", tutto.includes("<strong>due</strong>") && tutto.includes("<em>una</em>"));
test("due righe di fila sono un paragrafo con un a capo",
  tutto.includes("granata.<br>riga dopo</p>"));
test("elenco puntato chiuso prima del numerato", /<ul><li>primo<\/li><li>secondo<\/li><\/ul><ol>/.test(tutto));
test("elenco numerato chiuso prima della riga", tutto.includes("<li>due</li></ol><hr>"));
test("codice e barrato", tutto.includes("<code>codice</code>") && tutto.includes("<s>via</s>"));
test("i trattini bassi dentro una parola non sono corsivo", tutto.includes("nome_con_trattini"));
test("nessun a capo nell'HTML: la scheda non e' pre-wrap", !tutto.includes("\n"));
test("un asterisco solo non apre un corsivo", !formatNote("5 * 3 = 15").includes("<em>"));
test("una nota vuota non fa niente", formatNote("") === "" && formatNote(null) === "");

/* --- le caselle ---------------------------------------------------------- */

const spesa = "Spesa\n- [ ] kibble\n- [x] munizioni\n- [ ] kibble\n* [X] batterie";
const html = formatNote(spesa, { checkable: true, id: "n1" });
test("le caselle sono una lista sola", (html.match(/agent-note-checks/g) ?? []).length === 1);
test("la casella porta il numero della sua riga",
  html.includes('data-row="1"') && html.includes('data-row="3"') && !html.includes('data-row="0"'));
test("la spuntata si vede", (html.match(/class="done"/g) ?? []).length === 2);
test("senza permesso niente tasti",
  !formatNote(spesa).includes("data-action") && formatNote(spesa).includes("fa-square"));

test("si contano", JSON.stringify(checksNote(spesa)) === '{"done":2,"totals":4}');

const after = checkNote(spesa, 3);
test("spuntare tocca la riga giusta", after.split("\n")[3] === "- [x] kibble");
test("e solo quella", after.split("\n")[1] === "- [ ] kibble");
test("si toglie la spunta", checkNote(spesa, 2).split("\n")[2] === "- [ ] munizioni");
test("anche col segno maiuscolo e l'asterisco", checkNote(spesa, 4).split("\n")[4] === "* [ ] batterie");
test("due volte torna com'era", checkNote(checkNote(spesa, 1), 1) === spesa);
test("una riga che non e' una casella non cambia", checkNote(spesa, 0) === spesa);
test("una riga che non c'e' non cambia", checkNote(spesa, 40) === spesa);

/* --- l'anteprima --------------------------------------------------------- */

const crudo = textNote("# Titolo\n**forte** e *piano*\n- [ ] da fare\n- [x] fatto\n- punto\n---\nfine");
test("l'anteprima perde i segni", !/[*#`]|\[[ x]\]/.test(crudo));
test("e tiene le caselle come simboli", crudo.includes("☐ da fare") && crudo.includes("☑ fatto"));

console.log(falliti
  ? `verifica-note: ${falliti} su ${doneCount} falliti`
  : `verifica-note: tutto a posto (${doneCount})`);
process.exit(falliti ? 1 : 0);
