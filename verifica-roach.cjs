/**
 * Prova la corsa di Roach Race fuori da Foundry: che lo stesso seme dia la
 * stessa corsa su ogni client, che la gara finisca, che i bot cambino di
 * numero, che le puntate tardive non contino.
 *
 * Come le altre verifiche **non ricopia niente**: le funzioni si estraggono
 * da `agent.js` e si eseguono quelle.
 *
 *     node verifica-roach.cjs
 */

const fs = require("fs");
const path = require("path");
const vm = require("vm");

const sorgente = fs.readFileSync(path.join(__dirname, "scripts/agent.js"), "utf8");

function estrai(nome) {
  const m = new RegExp(`^(async )?function ${nome}\\(`, "m").exec(sorgente);
  if (!m) throw new Error(`verifica-roach: ${nome}() non c'e' piu' in agent.js`);
  const riga = sorgente.slice(m.index, sorgente.indexOf("\n", m.index));
  if (riga.trimEnd().endsWith("}")) return riga + "\n";
  const fine = sorgente.indexOf("\n}\n", m.index);
  if (fine < 0) throw new Error(`verifica-roach: ${nome}() non si chiude`);
  return sorgente.slice(m.index, fine + 3);
}

function costante(nome) {
  const m = new RegExp(`^const ${nome} = `, "m").exec(sorgente);
  if (!m) throw new Error(`verifica-roach: la costante ${nome} non c'e' piu'`);
  let profondita = 0;
  let stringa = null;
  for (let i = m.index; i < sorgente.length; i += 1) {
    const c = sorgente[i];
    if (stringa) {
      if (c === "\\") i += 1;
      else if (c === stringa) stringa = null;
      continue;
    }
    if (c === '"' || c === "'" || c === "`") stringa = c;
    else if ("([{".includes(c)) profondita += 1;
    else if (")]}".includes(c)) profondita -= 1;
    else if (c === "/" && sorgente[i + 1] === "/") i = sorgente.indexOf("\n", i);
    else if (c === ";" && profondita === 0) return sorgente.slice(m.index, i + 1);
  }
  throw new Error(`verifica-roach: la costante ${nome} non si chiude`);
}

const COSTANTI = [
  "ROACH_STALLA", "ROACH_IN_PISTA", "ROACH_ATTESA", "ROACH_PASSO",
  "ROACH_TRAGUARDO", "ROACH_PASSI_MASSIMI", "ROACH_RETE_MIN", "ROACH_RETE_MAX",
  "ROACH_TOLLERANZA", "PISTE_ROACH"
];
const FUNZIONI = [
  "semeRoach", "casualeRoach", "pistaRoach", "fineCorsaRoach", "faseCorsaRoach",
  "posizioniRoach", "puntateRoach", "contaPuntateRoach", "corsaRoachAttiva", "ultimaCorsaRoach"
];

const codice = [...COSTANTI.map(costante), ...FUNZIONI.map(estrai)].join("\n")
  + `\nthis.esporta = { ${[...COSTANTI, ...FUNZIONI].join(", ")} };`;
const contesto = {};
vm.runInNewContext(codice, contesto);
const R = contesto.esporta;

let falliti = 0;
let fatti = 0;
function prova(nome, condizione, dettaglio = "") {
  fatti += 1;
  if (condizione) return;
  falliti += 1;
  console.error(`FALLITO  ${nome}${dettaglio ? ` — ${dettaglio}` : ""}`);
}

/* --- la stessa corsa dappertutto --------------------------------------- */

const a = R.pistaRoach("seme-uno");
R.PISTE_ROACH.clear();
const b = R.pistaRoach("seme-uno");
prova("stesso seme, stessa corsa (ricalcolata da capo)",
  JSON.stringify(a) === JSON.stringify(b));
prova("semi diversi, corse diverse",
  JSON.stringify(R.pistaRoach("seme-due").arrivo) !== JSON.stringify(a.arrivo));

prova("sei in pista", a.scarafaggi.length === R.ROACH_IN_PISTA);
prova("nessuno scarafaggio due volte",
  new Set(a.scarafaggi.map(s => s.nome)).size === a.scarafaggi.length);

/* --- la gara ------------------------------------------------------------ */

let massimo = 0;
let minimo = Infinity;
const totaliAlVia = new Set();
const vincitori = new Map();
for (let i = 0; i < 400; i++) {
  const p = R.pistaRoach(`giro-${i}`);
  massimo = Math.max(massimo, p.passi);
  minimo = Math.min(minimo, p.passi);
  const c = { creata: 0, partenza: 60000, seme: `giro-${i}` };
  const allApertura = R.contaPuntateRoach(c, [], 0);
  const alVia = R.contaPuntateRoach(c, [], 60000);
  if (allApertura.some(n => n < R.ROACH_RETE_MIN)) prova(`giro-${i}: almeno quattro su ognuno gia' all'apertura`, false);
  if (alVia.some((n, k) => n < allApertura[k] || n > R.ROACH_RETE_MAX)) prova(`giro-${i}: la rete sale e resta nel tetto`, false);
  totaliAlVia.add(alVia.reduce((x, y) => x + y, 0));
  vincitori.set(p.scarafaggi[p.arrivi[0]].nome, (vincitori.get(p.scarafaggi[p.arrivi[0]].nome) ?? 0) + 1);

  if (p.passi >= R.ROACH_PASSI_MASSIMI) prova(`giro-${i}: la gara finisce prima del tetto`, false);
  if (p.arrivi.length !== R.ROACH_IN_PISTA || new Set(p.arrivi).size !== R.ROACH_IN_PISTA) {
    prova(`giro-${i}: ordine d'arrivo completo`, false);
  }
  const ultimo = p.quadri[p.passi];
  if (!ultimo.every(x => x >= R.ROACH_TRAGUARDO)) prova(`giro-${i}: all'ultimo passo sono tutti arrivati`, false);
  for (let k = 1; k < p.arrivi.length; k++) {
    if (p.arrivo[p.arrivi[k]] < p.arrivo[p.arrivi[k - 1]]) prova(`giro-${i}: ordine coerente coi tempi`, false);
  }
  if (p.bot.some(x => x.roach < 0 || x.roach >= p.scarafaggi.length)) prova(`giro-${i}: la rete punta in pista`, false);
}

// Una gara deve durare abbastanza da guardarla e non tanto da annoiare.
const secondiMax = massimo * R.ROACH_PASSO / 1000;
const secondiMin = minimo * R.ROACH_PASSO / 1000;
prova("la gara piu' lunga sta sotto il minuto", secondiMax < 60, `${secondiMax}s`);
prova("la gara piu' corta dura almeno dieci secondi", secondiMin >= 10, `${secondiMin}s`);
prova("il totale al via cambia da una corsa all'altra", totaliAlVia.size >= 20, `${totaliAlVia.size} totali diversi`);

/* --- la rete che punta durante l'attesa --------------------------------- */

const attesa = { creata: 0, partenza: 60000, seme: "seme-uno" };
const meta = R.contaPuntateRoach(attesa, [], 30000);
const fine0 = R.contaPuntateRoach(attesa, [], 60000);
const dopo = R.contaPuntateRoach(attesa, [], 999999);
prova("la rete cresce durante l'attesa",
  meta.reduce((x, y) => x + y, 0) <= fine0.reduce((x, y) => x + y, 0));
prova("dopo il via la rete non cresce piu'", JSON.stringify(dopo) === JSON.stringify(fine0));
const conMe = R.contaPuntateRoach(attesa, [{ attoreId: "A", roach: 2, quando: 1 }], 60000);
prova("un giocatore si somma alla rete", conMe[2] === fine0[2] + 1);
prova("vincono scarafaggi diversi", vincitori.size >= 8, `${vincitori.size} nomi`);

/* --- le fasi e le posizioni --------------------------------------------- */

const corsa = { id: "c1", seme: "seme-uno", creata: 1000, partenza: 61000, puntate: [] };
const fine = R.fineCorsaRoach(corsa);
prova("prima del via: attesa", R.faseCorsaRoach(corsa, 60999) === "attesa");
prova("al via: gara", R.faseCorsaRoach(corsa, 61000) === "gara");
prova("all'arrivo: finita", R.faseCorsaRoach(corsa, fine) === "finita");
prova("fine = partenza + passi", fine === 61000 + a.passi * R.ROACH_PASSO);

prova("al via sono tutti al palo", R.posizioniRoach(corsa, 61000).every(x => x === 0));
prova("prima del via restano al palo", R.posizioniRoach(corsa, 30000).every(x => x === 0));
prova("all'arrivo sono tutti al traguardo", R.posizioniRoach(corsa, fine).every(x => x >= R.ROACH_TRAGUARDO));
const mezzo = R.posizioniRoach(corsa, 61000 + R.ROACH_PASSO * 2.5);
const due = a.quadri[2];
const tre = a.quadri[3];
prova("fra due passi si interpola",
  mezzo.every((x, k) => Math.abs(x - (due[k] + tre[k]) / 2) < 1e-9));

/* --- le puntate ------------------------------------------------------------ */

const puntate = R.puntateRoach(corsa, [
  { attoreId: "A", roach: 1, quando: 2000 },
  { attoreId: "A", roach: 3, quando: 50000 },           // ha cambiato idea
  { attoreId: "B", roach: 2, quando: 61000 + 2999 },    // al limite della tolleranza
  { attoreId: "C", roach: 0, quando: 61000 + 3000 },    // troppo tardi
  { roach: 4, quando: 3000 }                             // senza attore: scartata
]);
prova("una puntata per attore", puntate.length === 2, JSON.stringify(puntate));
prova("vale l'ultima scelta", puntate.find(p => p.attoreId === "A")?.roach === 3);
prova("tolleranza sugli orologi", puntate.some(p => p.attoreId === "B"));
prova("dopo il via non conta", !puntate.some(p => p.attoreId === "C"));

/* --- quale corsa si mostra -------------------------------------------------- */

const vecchia = { id: "v", seme: "seme-due", creata: 0, partenza: 100 };
const nuova = { id: "n", seme: "seme-tre", creata: 500, partenza: 60500 };
const doppione = { id: "d", seme: "seme-quattro", creata: 700, partenza: 60700 };
const ora = 30000;
prova("la prima aperta vince sulle doppie",
  R.corsaRoachAttiva([doppione, nuova, vecchia], 30000)?.id === "n");
prova("l'ultima finita", R.ultimaCorsaRoach([doppione, nuova, vecchia], 30000)?.id === "v");
prova("nessuna corsa: niente da mostrare", R.corsaRoachAttiva([], ora) === null);

if (falliti) {
  console.error(`\n${falliti} su ${fatti} falliti`);
  process.exit(1);
}
console.log(`verifica-roach: tutto a posto (${fatti})`);
