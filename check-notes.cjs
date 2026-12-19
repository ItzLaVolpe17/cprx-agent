/**
 * Tests note formatting outside Foundry: that the player's text arrives
 * escaped, that lists and checkboxes close, that ticking touches the right
 * row and no other.
 *
 * Like the other checks it **copies nothing**: the functions are extracted
 * from the module (`check-source.cjs`) and those are run.
 *
 *     node check-notes.cjs
 */

const vm = require("vm");

const source = require("./check-source.cjs");

function extract(name) {
  const m = new RegExp(`^(async )?function ${name}\\(`, "m").exec(source);
  if (!m) throw new Error(`check-notes: ${name}() is no longer in the module`);
  const end = source.indexOf("\n}\n", m.index);
  if (end < 0) throw new Error(`check-notes: ${name}() does not close`);
  return source.slice(m.index, end + 3);
}

function constant(name) {
  const m = new RegExp(`^const ${name} = [^;]+;`, "m").exec(source);
  if (!m) throw new Error(`check-notes: the constant ${name} is no longer there`);
  return m[0];
}

const context = {};
vm.runInNewContext(
  [
    ...["NOTE_CHECK", "NOTE_DOT", "NOTE_NUMBER", "NOTE_TITLE", "NOTE_ROW"].map(constant),
    ...["esc", "formatInLine", "formatNote", "textNote", "checksNote", "checkNote"].map(extract)
  ].join("\n") + "\nthis.export = { formatNote, textNote, checksNote, checkNote };",
  context);
const { formatNote, textNote, checksNote, checkNote } = context.export;

let failed = 0;
let doneCount = 0;
function test(name, condition) {
  doneCount += 1;
  if (condition) return;
  failed += 1;
  console.error(`FAILED  ${name}`);
}

/* --- what the player writes does not become markup -------------------- */

const bad = formatNote('<img src=x onerror="alert(1)"> **<b>ciao</b>**\n- [ ] <script>x</script>');
test("hand-written tags come out escaped", !/<img|<script|<b>/.test(bad));
test("inside bold too", bad.includes("<strong>&lt;b&gt;ciao&lt;/b&gt;</strong>"));
test("the note's id comes out escaped too",
  !formatNote("- [ ] a", { checkable: true, id: '"><x' }).includes('"><x'));

/* --- i segni ------------------------------------------------------------ */

const all = formatNote([
  "# Il colpo", "Prendi **due** pistole e *una* granata.", "riga dopo",
  "", "- primo", "- secondo", "1. uno", "2. due", "---", "`codice` ~~via~~ nome_con_trattini"
].join("\n"));
test("title", all.includes("<h4>Il colpo</h4>"));
test("bold and italic", all.includes("<strong>due</strong>") && all.includes("<em>una</em>"));
test("two lines in a row are a paragraph with a line break",
  all.includes("granata.<br>riga dopo</p>"));
test("bullet list closed before the numbered one", /<ul><li>primo<\/li><li>secondo<\/li><\/ul><ol>/.test(all));
test("numbered list closed before the rule", all.includes("<li>due</li></ol><hr>"));
test("code and strike", all.includes("<code>codice</code>") && all.includes("<s>via</s>"));
test("underscores inside a word are not italic", all.includes("nome_con_trattini"));
test("no line breaks in the HTML: the card is not pre-wrap", !all.includes("\n"));
test("a lone asterisk does not open italic", !formatNote("5 * 3 = 15").includes("<em>"));
test("an empty note does nothing", formatNote("") === "" && formatNote(null) === "");

/* --- the checkboxes ------------------------------------------------------ */

const expense = "Spesa\n- [ ] kibble\n- [x] munizioni\n- [ ] kibble\n* [X] batterie";
const html = formatNote(expense, { checkable: true, id: "n1" });
test("the checkboxes are one list", (html.match(/agent-note-checks/g) ?? []).length === 1);
test("the checkbox carries its line number",
  html.includes('data-row="1"') && html.includes('data-row="3"') && !html.includes('data-row="0"'));
test("the ticked one shows", (html.match(/class="done"/g) ?? []).length === 2);
test("without permission no buttons",
  !formatNote(expense).includes("data-action") && formatNote(expense).includes("fa-square"));

test("they are counted", JSON.stringify(checksNote(expense)) === '{"done":2,"totals":4}');

const after = checkNote(expense, 3);
test("ticking touches the right line", after.split("\n")[3] === "- [x] kibble");
test("and only that one", after.split("\n")[1] === "- [ ] kibble");
test("the tick is removed", checkNote(expense, 2).split("\n")[2] === "- [ ] munizioni");
test("with the capital mark and the asterisk too", checkNote(expense, 4).split("\n")[4] === "* [ ] batterie");
test("twice goes back to how it was", checkNote(checkNote(expense, 1), 1) === expense);
test("a line that is not a checkbox does not change", checkNote(expense, 0) === expense);
test("a missing line does not change", checkNote(expense, 40) === expense);

/* --- the preview --------------------------------------------------------- */

const raw = textNote("# Titolo\n**forte** e *piano*\n- [ ] da fare\n- [x] fatto\n- punto\n---\nfine");
test("the preview loses the marks", !/[*#`]|\[[ x]\]/.test(raw));
test("and keeps the checkboxes as symbols", raw.includes("☐ da fare") && raw.includes("☑ fatto"));

console.log(failed
  ? `check-notes: ${failed} of ${doneCount} failed`
  : `check-notes: all good (${doneCount})`);
process.exit(failed ? 1 : 0);
