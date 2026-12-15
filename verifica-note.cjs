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

const sorgente = require("./verifica-sorgente.cjs");

function estrai(nome) {
  const m = new RegExp(`^(async )?function ${nome}\\(`, "m").exec(sorgente);
  if (!m) throw new Error(`verifica-note: ${nome}() non c'e' piu' nel modulo`);
  const fine = sorgente.indexOf("\n}\n", m.index);
  if (fine < 0) throw new Error(`verifica-note: ${nome}() non si chiude`);
  return sorgente.slice(m.index, fine + 3);
}

function costante(nome) {
  const m = new RegExp(`^const ${nome} = [^;]+;`, "m").exec(sorgente);
  if (!m) throw new Error(`verifica-note: la costante ${nome} non c'e' piu'`);
  return m[0];
}

const contesto = {};
vm.runInNewContext(
  [
    ...["NOTA_SPUNTA", "NOTA_PUNTO", "NOTA_NUMERO", "NOTA_TITOLO", "NOTA_RIGA"].map(costante),
    ...["esc", "formattaInLinea", "formattaNota", "testoNota", "spunteNota", "spuntaNota"].map(estrai)
  ].join("\n") + "\nthis.esporta = { formattaNota, testoNota, spunteNota, spuntaNota };",
  contesto);
const { formattaNota, testoNota, spunteNota, spuntaNota } = contesto.esporta;

let falliti = 0;
let fatti = 0;
function prova(nome, condizione) {
  fatti += 1;
  if (condizione) return;
  falliti += 1;
  console.error(`FALLITO  ${nome}`);
}

/* --- quello che il giocatore scrive non diventa marcatura ------------- */

const cattivo = formattaNota('<img src=x onerror="alert(1)"> **<b>ciao</b>**\n- [ ] <script>x</script>');
prova("i tag scritti a mano arrivano sfuggiti", !/<img|<script|<b>/.test(cattivo));
prova("anche dentro il grassetto", cattivo.includes("<strong>&lt;b&gt;ciao&lt;/b&gt;</strong>"));
prova("l'id della nota passa sfuggito anche lui",
  !formattaNota("- [ ] a", { spuntabile: true, id: '"><x' }).includes('"><x'));

/* --- i segni ------------------------------------------------------------ */

const tutto = formattaNota([
  "# Il colpo", "Prendi **due** pistole e *una* granata.", "riga dopo",
  "", "- primo", "- secondo", "1. uno", "2. due", "---", "`codice` ~~via~~ nome_con_trattini"
].join("\n"));
prova("titolo", tutto.includes("<h4>Il colpo</h4>"));
prova("grassetto e corsivo", tutto.includes("<strong>due</strong>") && tutto.includes("<em>una</em>"));
prova("due righe di fila sono un paragrafo con un a capo",
  tutto.includes("granata.<br>riga dopo</p>"));
prova("elenco puntato chiuso prima del numerato", /<ul><li>primo<\/li><li>secondo<\/li><\/ul><ol>/.test(tutto));
prova("elenco numerato chiuso prima della riga", tutto.includes("<li>due</li></ol><hr>"));
prova("codice e barrato", tutto.includes("<code>codice</code>") && tutto.includes("<s>via</s>"));
prova("i trattini bassi dentro una parola non sono corsivo", tutto.includes("nome_con_trattini"));
prova("nessun a capo nell'HTML: la scheda non e' pre-wrap", !tutto.includes("\n"));
prova("un asterisco solo non apre un corsivo", !formattaNota("5 * 3 = 15").includes("<em>"));
prova("una nota vuota non fa niente", formattaNota("") === "" && formattaNota(null) === "");

/* --- le caselle ---------------------------------------------------------- */

const spesa = "Spesa\n- [ ] kibble\n- [x] munizioni\n- [ ] kibble\n* [X] batterie";
const html = formattaNota(spesa, { spuntabile: true, id: "n1" });
prova("le caselle sono una lista sola", (html.match(/agent-nota-spunte/g) ?? []).length === 1);
prova("la casella porta il numero della sua riga",
  html.includes('data-riga="1"') && html.includes('data-riga="3"') && !html.includes('data-riga="0"'));
prova("la spuntata si vede", (html.match(/class="fatta"/g) ?? []).length === 2);
prova("senza permesso niente tasti",
  !formattaNota(spesa).includes("data-action") && formattaNota(spesa).includes("fa-square"));

prova("si contano", JSON.stringify(spunteNota(spesa)) === '{"fatte":2,"totali":4}');

const dopo = spuntaNota(spesa, 3);
prova("spuntare tocca la riga giusta", dopo.split("\n")[3] === "- [x] kibble");
prova("e solo quella", dopo.split("\n")[1] === "- [ ] kibble");
prova("si toglie la spunta", spuntaNota(spesa, 2).split("\n")[2] === "- [ ] munizioni");
prova("anche col segno maiuscolo e l'asterisco", spuntaNota(spesa, 4).split("\n")[4] === "* [ ] batterie");
prova("due volte torna com'era", spuntaNota(spuntaNota(spesa, 1), 1) === spesa);
prova("una riga che non e' una casella non cambia", spuntaNota(spesa, 0) === spesa);
prova("una riga che non c'e' non cambia", spuntaNota(spesa, 40) === spesa);

/* --- l'anteprima --------------------------------------------------------- */

const crudo = testoNota("# Titolo\n**forte** e *piano*\n- [ ] da fare\n- [x] fatto\n- punto\n---\nfine");
prova("l'anteprima perde i segni", !/[*#`]|\[[ x]\]/.test(crudo));
prova("e tiene le caselle come simboli", crudo.includes("☐ da fare") && crudo.includes("☑ fatto"));

console.log(falliti
  ? `verifica-note: ${falliti} su ${fatti} falliti`
  : `verifica-note: tutto a posto (${fatti})`);
process.exit(falliti ? 1 : 0);
