/**
 * Prova le regole di Elflines Online fuori da Foundry: la creazione (50
 * punti STAT, 60 di abilita', le x2 che costano doppio, l'Elfico gratis a 4,
 * la Magia solo con la pietra), i punti ferita, la salita di Rango, il
 * titolo e il nome della Pietra incantata.
 *
 * I numeri di confronto vengono dai personaggi pronti di Expansion Pack 1:
 * se il modulo e il manuale non danno lo stesso numero, sbaglia il modulo.
 *
 * Come le altre verifiche **non ricopia niente**: costanti e funzioni si
 * estraggono da `agent.js` e si eseguono quelle.
 *
 *     node verifica-elflines.cjs
 */

const fs = require("fs");
const path = require("path");
const vm = require("vm");

const sorgente = fs.readFileSync(path.join(__dirname, "scripts/agent.js"), "utf8");

function estrai(nome) {
  const m = new RegExp(`^function ${nome}\\(`, "m").exec(sorgente);
  if (!m) throw new Error(`verifica-elflines: ${nome}() non c'e' piu' in agent.js`);
  const fine = sorgente.indexOf("\n}\n", m.index);
  if (fine < 0) throw new Error(`verifica-elflines: ${nome}() non si chiude`);
  return sorgente.slice(m.index, fine + 3);
}

/** Una costante, anche su piu' righe: finisce al primo `;` a fine riga. */
function costante(nome) {
  const m = new RegExp(`^const ${nome} = `, "m").exec(sorgente);
  if (!m) throw new Error(`verifica-elflines: la costante ${nome} non c'e' piu'`);
  const fine = sorgente.indexOf(";\n", m.index);
  return sorgente.slice(m.index, fine + 2);
}

const COSTANTI = ["ELO_STAT", "ELO_CREAZIONE", "ELO_RANGO_MAX", "ELO_RANGHI_STAT", "ELO_TETTO",
  "ELO_ABILITA", "ELO_TITOLI", "ELO_INCANTESIMI_NOTI", "ELO_INCANTESIMI"];
const FUNZIONI = ["eloRango", "eloStatAttuali", "eloAbilitaAttuali", "eloTitolo", "eloPf",
  "eloCostoAbilita", "eloValidaCreazione", "eloHaMagia", "eloScelteSalita", "eloSali",
  "eloNomePietra", "eloTiraIncantesimi", "eloEvolvi"];

const contesto = {};
vm.runInNewContext(
  [...COSTANTI.map(costante), ...FUNZIONI.map(estrai)].join("\n")
    + `\nthis.esporta = { ${[...COSTANTI, ...FUNZIONI].join(", ")} };`,
  contesto);
const E = contesto.esporta;

let falliti = 0;
let fatti = 0;
function prova(nome, condizione) {
  fatti += 1;
  if (condizione) return;
  falliti += 1;
  console.error(`FALLITO  ${nome}`);
}

/* --- le tabelle ------------------------------------------------------- */

prova("nove STAT, niente FORTUNA", E.ELO_STAT.length === 9 && !E.ELO_STAT.includes("luck"));
prova("ventidue abilita' del manuale piu' la Magia", E.ELO_ABILITA.length === 23);
prova("quaranta incantesimi", E.ELO_INCANTESIMI.length === 40);
prova("le chiavi degli incantesimi non si ripetono",
  new Set(E.ELO_INCANTESIMI.map(i => i[0])).size === 40);
prova("le abilita' x2 sono Arco, Evasione, Medicina e Mischia",
  E.ELO_ABILITA.filter(a => a.x2).map(a => a.chiave).sort().join() === "arco,evasione,medicina,mischia");

/* --- i personaggi pronti di Expansion Pack 1 -------------------------- */

const SAGE = {
  stat: { int: 8, ref: 6, dex: 8, tech: 3, cool: 3, will: 6, move: 6, body: 5, emp: 5 },
  abilita: { rissa: 4, composizione: 6, resistenza: 6, evasione: 6, elfico: 6, mischia: 6,
             percezione: 6, persuasione: 6, sopravvivenza: 6 }
};
const WARMHEART = {
  stat: { int: 7, ref: 3, dex: 8, tech: 6, cool: 8, will: 3, move: 3, body: 4, emp: 8 },
  abilita: { tecnica: 6, composizione: 6, evasione: 6, elfico: 4, mischia: 6, percezione: 6,
             persuasione: 6, strumento: 6, cavalcare: 6 }
};
const WILDBLOOD = { int: 3, ref: 3, dex: 8, tech: 6, cool: 3, will: 8, move: 8, body: 8, emp: 3 };

for (const [nome, pg] of [["Sage", SAGE], ["Warmheart", WARMHEART]]) {
  const esito = E.eloValidaCreazione({ ...pg, pietra: false });
  prova(`${nome}: la creazione del manuale passa`, esito.ok);
  prova(`${nome}: 50 punti STAT`, esito.puntiStat === 50);
  prova(`${nome}: 60 punti abilita'`, esito.puntiAbilita === 60);
}

/* Punti ferita: 10 + 5 per meta' di CORPO+VOLONTA', arrotondata in su. */
const pf = s => E.eloPf(s);
prova("Sage: 40 PF, ferito a 20, TS 5", pf(SAGE.stat).max === 40 && pf(SAGE.stat).grave === 20 && pf(SAGE.stat).morte === 5);
prova("Warmheart: 30 PF, ferito a 15", pf(WARMHEART.stat).max === 30 && pf(WARMHEART.stat).grave === 15);
prova("Wildblood: 50 PF, TS 8", pf(WILDBLOOD).max === 50 && pf(WILDBLOOD).morte === 8);
prova("CORPO+VOLONTA' dispari arrotonda in su (5+4 -> 35, ferito 18)",
  pf({ body: 5, will: 4 }).max === 35 && pf({ body: 5, will: 4 }).grave === 18);

/* --- la creazione: cosa si rifiuta ------------------------------------ */

const base = { int: 6, ref: 6, dex: 6, tech: 6, cool: 6, will: 5, move: 5, body: 5, emp: 5 };
prova("tutte a 6 e 5 fanno 50", E.eloValidaCreazione({ stat: base, abilita: {} }).ok);
prova("49 punti STAT non bastano",
  E.eloValidaCreazione({ stat: { ...base, emp: 4 }, abilita: {} }).errori.includes("puntiStat"));
prova("una STAT a 9 e' troppo",
  E.eloValidaCreazione({ stat: { ...base, int: 9, emp: 2 }, abilita: {} }).errori.includes("stat"));
prova("una STAT a 2 e' troppo poco",
  E.eloValidaCreazione({ stat: { ...base, int: 2, ref: 10 }, abilita: {} }).errori.includes("stat"));
prova("l'Elfico a 4 non costa niente", E.eloCostoAbilita({ elfico: 4 }) === 0);
prova("l'Elfico a 6 costa due punti", E.eloCostoAbilita({ elfico: 6 }) === 2);
prova("l'Elfico sotto 4 non si puo'",
  E.eloValidaCreazione({ stat: base, abilita: { elfico: 2 } }).errori.includes("abilita"));
prova("un'abilita' x2 costa doppio", E.eloCostoAbilita({ arco: 6 }) === 12);
prova("un'abilita' a 7 alla creazione no",
  E.eloValidaCreazione({ stat: base, abilita: { percezione: 7 } }).errori.includes("abilita"));
prova("61 punti abilita' sono troppi",
  E.eloValidaCreazione({ stat: base, abilita: { ...SAGE.abilita, tracce: 1 } }).errori.includes("puntiAbilita"));
prova("meno di 60 punti va bene (il Wayfarer ne lascia due)",
  E.eloValidaCreazione({ stat: base, abilita: { percezione: 6 } }).ok);
prova("la Magia senza pietra no",
  E.eloValidaCreazione({ stat: base, abilita: { magia: 2 } }).errori.includes("magia"));
prova("la Magia con la pietra si'",
  E.eloValidaCreazione({ stat: base, abilita: { magia: 2 }, pietra: true }).ok);

/* --- la salita di Rango ------------------------------------------------ */

let elfo = { stat: SAGE.stat, abilita: SAGE.abilita, progressi: [] };
let scelte = E.eloScelteSalita(elfo);
prova("dal Rango 0 si sale con una STAT", scelte.tipo === "stat" && scelte.prossimo === 1);
prova("un'abilita' ai Ranghi 1-3 si rifiuta", E.eloSali(elfo, { abilita: ["percezione", "tracce"] }) === null);
elfo = { ...elfo, progressi: E.eloSali(elfo, { stat: "int" }) };
prova("la STAT sale di uno", E.eloStatAttuali(elfo).int === 9 && E.eloRango(elfo) === 1);
prova("prima del Rango 3 non c'e' titolo", E.eloTitolo(elfo) === null);
elfo = { ...elfo, progressi: E.eloSali(elfo, { stat: "int" }) };
elfo = { ...elfo, progressi: E.eloSali(elfo, { stat: "dex" }) };
prova("INT due volte e DES una: Sage", E.ELO_TITOLI[E.eloTitolo(elfo)] === "Sage");
prova("INT arriva a 10 e non oltre", E.eloStatAttuali(elfo).int === 10);

scelte = E.eloScelteSalita(elfo);
prova("dal Rango 4 si sale con le abilita'", scelte.tipo === "abilita" && scelte.prossimo === 4);
prova("una STAT dopo il Rango 3 si rifiuta", E.eloSali(elfo, { stat: "body" }) === null);
prova("un'abilita' normale da sola no", E.eloSali(elfo, { abilita: ["percezione"] }) === null);
prova("la stessa abilita' due volte no", E.eloSali(elfo, { abilita: ["tracce", "tracce"] }) === null);
prova("due abilita' x2 insieme no", E.eloSali(elfo, { abilita: ["arco", "mischia"] }) === null);
prova("la Magia senza sintonia non si offre", !scelte.singole.includes("magia"));
const conDoppia = E.eloSali(elfo, { abilita: ["arco"] });
prova("una x2 da sola si'", conDoppia && E.eloAbilitaAttuali({ ...elfo, progressi: conDoppia }).arco === 2);
const conDue = E.eloSali(elfo, { abilita: ["tracce", "percezione"] });
const dopo = E.eloAbilitaAttuali({ ...elfo, progressi: conDue });
prova("due normali, +2 ciascuna", dopo.tracce === 2 && dopo.percezione === 8);

/* Percezione parte da 6: 8 al Rango 4, 10 al 5, e al 6 non si offre piu'. */
elfo = { ...elfo, progressi: conDue };
elfo = { ...elfo, progressi: E.eloSali(elfo, { abilita: ["percezione", "tracce"] }) };
prova("Percezione arriva a 10", E.eloAbilitaAttuali(elfo).percezione === 10);
prova("un'abilita' a 10 non si offre piu'", !E.eloScelteSalita(elfo).singole.includes("percezione"));
prova("oltre 10 si rifiuta", E.eloSali(elfo, { abilita: ["percezione", "tracce"] }) === null);
while (E.eloRango(elfo) < 10) {
  elfo = { ...elfo, progressi: E.eloSali(elfo, { abilita: ["evasione"] }) ?? E.eloSali(elfo, { abilita: ["arco"] }) };
}
prova("si arriva al Rango 10", E.eloRango(elfo) === 10);
prova("dal Rango 10 non si sale", E.eloScelteSalita(elfo) === null && E.eloSali(elfo, { abilita: ["arco"] }) === null);

/* Il titolo: tre STAT diverse fanno Wayfarer, tre volte la stessa no. */
const titolo = (...stat) => E.ELO_TITOLI[E.eloTitolo({ progressi: stat.map(s => ({ stat: s })) })];
prova("tre STAT diverse: Wayfarer", titolo("int", "ref", "dex") === "Wayfarer");
prova("CORPO tre volte: Barkshield", titolo("body", "body", "body") === "Barkshield");
prova("EMP due volte e MOV una: Druid", titolo("move", "emp", "emp") === "Druid");

prova("con la sintonia la Magia si offre",
  E.eloScelteSalita({ stat: base, progressi: [{ stat: "int" }, { stat: "int" }, { stat: "ref" }],
                      magia: { sintonia: { incantesimi: [] } } }).singole.includes("magia"));

/* --- la Pietra incantata ---------------------------------------------- */

prova("l'esempio del manuale: Zazzowavifizz",
  E.eloNomePietra(["dazzlingStars", "miasmaWave", "zazzoliteAura"]) === "Zazzowavifizz");
prova("l'ordine in cui si passano non conta",
  E.eloNomePietra(["zazzoliteAura", "dazzlingStars", "miasmaWave"]) === "Zazzowavifizz");
prova("il potenziato cambia la sua sillaba",
  E.eloNomePietra(["dazzlingStars", "miasmaWave", "zazzoliteAura"], "dazzlingStars") === "Zazzowavifizzizzi");

let seme = 7;
const caso = () => { seme = (seme * 16807) % 2147483647; return (seme - 1) / 2147483646; };
for (let giro = 0; giro < 200; giro++) {
  const tre = E.eloTiraIncantesimi(3, [], caso);
  if (tre.length !== 3 || new Set(tre).size !== 3) { prova(`tre incantesimi diversi (giro ${giro})`, false); break; }
  const evoluta = E.eloEvolvi({ incantesimi: tre, potenziato: tre[1] }, tre[0], caso);
  const nuovi = evoluta.incantesimi.slice(1);
  if (evoluta.incantesimi[0] !== tre[0] || nuovi.length !== 2 || nuovi.some(k => tre.includes(k))
      || evoluta.potenziato !== null) {
    prova(`evolvere tiene il primo e cambia gli altri (giro ${giro})`, false);
    break;
  }
}
prova("si tirano tre incantesimi diversi", true);
prova("evolvere su un incantesimo che non c'e' si rifiuta",
  E.eloEvolvi({ incantesimi: ["miasmaWave"] }, "dazzlingStars", caso) === null);
prova("evolvere tenendo il potenziato lo lascia potenziato",
  E.eloEvolvi({ incantesimi: ["miasmaWave", "dazzlingStars", "zazzoliteAura"], potenziato: "miasmaWave" },
              "miasmaWave", caso).potenziato === "miasmaWave");

console.log(`verifica-elflines: ${fatti - falliti}/${fatti} casi`);
if (falliti) process.exit(1);
