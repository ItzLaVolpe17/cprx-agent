/**
 * Prova la bacheca di Garden fuori da Foundry: chi puo' cancellare cosa,
 * che i commenti si attacchino al post giusto, che ogni ordine rifatto due
 * volte non cambi niente — una busta in giacenza puo' passare due volte.
 *
 * Come le altre verifiche **non ricopia niente**: `opGarden()` si estrae da
 * `agent.js` e si esegue quella.
 *
 *     node verifica-garden.cjs
 */

const fs = require("fs");
const path = require("path");
const vm = require("vm");

const sorgente = fs.readFileSync(path.join(__dirname, "scripts/agent.js"), "utf8");

function estrai(nome) {
  const m = new RegExp(`^(async )?function ${nome}\\(`, "m").exec(sorgente);
  if (!m) throw new Error(`verifica-garden: ${nome}() non c'e' piu' in agent.js`);
  const fine = sorgente.indexOf("\n}\n", m.index);
  if (fine < 0) throw new Error(`verifica-garden: ${nome}() non si chiude`);
  return sorgente.slice(m.index, fine + 3);
}

function costante(nome) {
  const m = new RegExp(`^const ${nome} = [^;]+;`, "m").exec(sorgente);
  if (!m) throw new Error(`verifica-garden: la costante ${nome} non c'e' piu'`);
  return m[0];
}

const contesto = {};
vm.runInNewContext(
  [costante("GARDEN_COMMENTI_MASSIMO"), estrai("opGarden")].join("\n")
    + "\nthis.esporta = { opGarden, GARDEN_COMMENTI_MASSIMO };",
  contesto);
const { opGarden, GARDEN_COMMENTI_MASSIMO } = contesto.esporta;

let falliti = 0;
let fatti = 0;
function prova(nome, condizione) {
  fatti += 1;
  if (condizione) return;
  falliti += 1;
  console.error(`FALLITO  ${nome}`);
}

const A = "555-0001";
const B = "555-0002";

/* --- pubblicare -------------------------------------------------------- */

let voci = opGarden([], { azione: "pubblica", id: "p1", autore: "EZ", numero: A, testo: "ciao" });
prova("si pubblica", voci?.length === 1 && voci[0].numero === A);
prova("il post nasce con cuori e commenti vuoti",
  Array.isArray(voci[0].cuori) && Array.isArray(voci[0].commenti));
prova("lo stesso post due volte non si raddoppia",
  opGarden(voci, { azione: "pubblica", id: "p1", autore: "EZ", numero: A, testo: "ciao" }) === null);
prova("un post vuoto non si pubblica",
  opGarden(voci, { azione: "pubblica", id: "p2", numero: A, testo: "   " }) === null);
voci = opGarden(voci, { azione: "pubblica", id: "p2", autore: "Nix", numero: B, testo: "secondo" });

/* --- commentare -------------------------------------------------------- */

voci = opGarden(voci, { azione: "commenta", id: "p1", idCommento: "c1", numero: B, autore: "Nix", testo: "si'" });
prova("il commento va sotto il post giusto",
  voci.find(v => v.id === "p1").commenti.length === 1
  && voci.find(v => v.id === "p2").commenti.length === 0);
prova("lo stesso commento due volte non si raddoppia",
  opGarden(voci, { azione: "commenta", id: "p1", idCommento: "c1", numero: B, testo: "si'" }) === null);
prova("non si commenta un post che non c'e'",
  opGarden(voci, { azione: "commenta", id: "nessuno", idCommento: "c9", numero: B, testo: "x" }) === null);
prova("un post di prima, senza `commenti`, si commenta lo stesso",
  opGarden([{ id: "v", numero: A, testo: "vecchio", cuori: [] }],
    { azione: "commenta", id: "v", idCommento: "c", numero: B, testo: "x" })?.[0].commenti.length === 1);

let pieno = [{ id: "p", numero: A, testo: "t", cuori: [], commenti: [] }];
for (let i = 0; i < GARDEN_COMMENTI_MASSIMO + 5; i++) {
  pieno = opGarden(pieno, { azione: "commenta", id: "p", idCommento: `k${i}`, numero: B, testo: `${i}` });
}
prova("i commenti hanno un tetto, e cadono i piu' vecchi",
  pieno[0].commenti.length === GARDEN_COMMENTI_MASSIMO && pieno[0].commenti[0].id === "k5");

/* --- cancellare: i permessi -------------------------------------------- */

prova("un giocatore non cancella il post di un altro",
  opGarden(voci, { azione: "cancella", id: "p1", numero: B }) === null);
prova("senza numero non si cancella niente",
  opGarden(voci, { azione: "cancella", id: "p1" }) === null);
prova("un giocatore non cancella il commento di un altro",
  opGarden(voci, { azione: "cancellaCommento", id: "p1", idCommento: "c1", numero: A }) === null);

const dopoCommento = opGarden(voci, { azione: "cancellaCommento", id: "p1", idCommento: "c1", numero: B });
prova("il proprio commento si cancella",
  dopoCommento?.find(v => v.id === "p1").commenti.length === 0);
prova("cancellare un commento gia' cancellato non cambia niente",
  opGarden(dopoCommento, { azione: "cancellaCommento", id: "p1", idCommento: "c1", numero: B }) === null);

const dopoPost = opGarden(voci, { azione: "cancella", id: "p1", numero: A });
prova("il proprio post si cancella, e con lui i suoi commenti",
  dopoPost?.length === 1 && dopoPost[0].id === "p2");
prova("cancellare un post gia' cancellato non cambia niente",
  opGarden(dopoPost, { azione: "cancella", id: "p1", numero: A }) === null);

prova("il master cancella il post di chiunque",
  opGarden(voci, { azione: "cancella", id: "p2", master: true })?.length === 1);
prova("il master cancella il commento di chiunque",
  opGarden(voci, { azione: "cancellaCommento", id: "p1", idCommento: "c1", master: true })
    ?.find(v => v.id === "p1").commenti.length === 0);

/* --- il cuore ---------------------------------------------------------- */

voci = opGarden(voci, { azione: "cuore", id: "p1", numero: B, acceso: true });
prova("il cuore si accende", voci.find(v => v.id === "p1").cuori.includes(B));
prova("acceso due volte resta uno",
  opGarden(voci, { azione: "cuore", id: "p1", numero: B, acceso: true }) === null);
voci = opGarden(voci, { azione: "cuore", id: "p1", numero: B, acceso: false });
prova("il cuore si spegne", !voci.find(v => v.id === "p1").cuori.includes(B));
prova("spento due volte resta spento",
  opGarden(voci, { azione: "cuore", id: "p1", numero: B, acceso: false }) === null);
prova("un cuore senza numero non conta",
  opGarden(voci, { azione: "cuore", id: "p1", acceso: true }) === null);

prova("un ordine sconosciuto non cambia niente",
  opGarden(voci, { azione: "esplodi", id: "p1", master: true }) === null);

if (falliti) {
  console.error(`\n${falliti} su ${fatti} falliti`);
  process.exit(1);
}
console.log(`verifica-garden: tutto a posto (${fatti})`);
