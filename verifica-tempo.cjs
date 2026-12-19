/**
 * Prova l'aritmetica del calendario fuori da Foundry.
 *
 * Le funzioni **non sono ricopiate qui**: si estraggono dal modulo (`verifica-sorgente.cjs`) e si
 * eseguono quelle. Una copia si sarebbe scollata dal codice vero al primo
 * ritocco, e una prova che passa mentre il modulo e' rotto e' peggio di
 * nessuna prova.
 *
 * Si estrae solo il blocco delle funzioni pure — quelle che toccano solo
 * `Date` e un'impostazione. Il resto del modulo non viene caricato: qui non
 * c'e' Foundry, e non serve.
 *
 *     node verifica-tempo.cjs
 */

const vm = require("vm");

const source = require("./verifica-sorgente.cjs");

/**
 * Le funzioni da provare, prese per nome dal sorgente. Si taglia dalla
 * riga della dichiarazione fino alla graffa in colonna zero che la chiude:
 * nel file le funzioni di primo livello sono indentate cosi', sempre.
 */
function estrai(name) {
  const start = source.indexOf(`function ${name}(`);
  if (start < 0) throw new Error(`verifica-tempo: ${name}() non c'e' piu' nel modulo`);
  const end = source.indexOf("\n}\n", start);
  if (end < 0) throw new Error(`verifica-tempo: ${name}() non si chiude`);
  return source.slice(start, end + 3);
}

const NAMES = [
  "dateZero", "instant", "keyDay", "fromKeyDay",
  "weekOfGame", "weekOfYear", "labelWeek",
  "gridMonth", "secondsToMonthNext", "monthsScavalcati", "timeFromDate",
  "moment", "timeOf", "dayOf", "todayGame", "labelWhen"
];

/* Le costanti dei tempi, sempre dal sorgente: se qualcuno cambia SETTIMANA
   la prova deve cambiare con lui, non restare indietro. */
const costanti = ["ORA", "DAY", "WEEK"]
  .map(n => {
    const row = new RegExp(`^const ${n} = .*;$`, "m").exec(source);
    if (!row) throw new Error(`verifica-tempo: la costante ${n} non c'e' piu'`);
    return row[0];
  })
  .join("\n");

/* Il mondo finto: l'orologio e l'unica impostazione che queste funzioni
   leggono. Niente altro di Foundry serve. */
const scatola = {
  console,
  game: {
    time: { worldTime: 0 },
    i18n: { lang: "it" },
    settings: { get: (_form, key) => (key === "dateZero" ? scatola.ZERO : undefined) }
  },
  ZERO: "2045-01-01"
};

vm.createContext(scatola);

/* `const` dentro la scatola resta lessicale e non diventa una sua
   proprieta': per tirare fuori le funzioni il codice si chiude con un
   oggetto, e si prende quello che `runInContext` restituisce. */
const estratte = vm.runInContext(`
  const MODULE = "cprx-agent";
  ${costanti}
  ${NAMES.map(estrai).join("\n")}
  ({ ${[...NAMES, "ORA", "DAY", "WEEK"].join(", ")} });
`, scatola);

const {
  moment, timeOf, dayOf, todayGame, labelWhen,
  instant, keyDay, fromKeyDay, weekOfGame, weekOfYear,
  labelWeek, gridMonth, secondsToMonthNext, monthsScavalcati,
  timeFromDate, ORA, DAY, WEEK
} = estratte;

/* ---------------------------------------------------------------------- */

let falliti = 0;
const eq = (name, avuto, atteso) => {
  const ok = JSON.stringify(avuto) === JSON.stringify(atteso);
  if (!ok) falliti += 1;
  console.log(`${ok ? "ok  " : "ROTTO"} ${name}${ok ? ""
    : ` — avuto ${JSON.stringify(avuto)}, atteso ${JSON.stringify(atteso)}`}`);
};

/* --- le costanti --- */
eq("un'ora e' 3600", ORA, 3600);
eq("un giorno e' 86400", DAY, 86400);
eq("una settimana e' sette giorni", WEEK, 7 * DAY);

/* --- la data di partenza --- */
eq("worldTime 0 e' il giorno zero", keyDay(instant(0)), "2045-01-01");
eq("un giorno dopo", keyDay(instant(DAY)), "2045-01-02");
eq("31 giorni dopo e' febbraio", keyDay(instant(31 * DAY)), "2045-02-01");
eq("mezzogiorno e' ancora lo stesso giorno", keyDay(instant(12 * ORA)), "2045-01-01");

/* --- i bisestili --- */
scatola.ZERO = "2048-02-28";
eq("2048 ha il 29 febbraio", keyDay(instant(DAY)), "2048-02-29");
scatola.ZERO = "2045-02-28";
eq("2045 salta al primo marzo", keyDay(instant(DAY)), "2045-03-01");
scatola.ZERO = "2045-01-01";

/* --- una data d'inizio scritta male non deve buttare giu' niente --- */
scatola.ZERO = "non una data";
eq("una data storta ripiega sul 2045", keyDay(instant(0)), "2045-01-01");
scatola.ZERO = "";
eq("vuota ripiega uguale", keyDay(instant(0)), "2045-01-01");
scatola.ZERO = "2045-1-5";
eq("mese e giorno a una cifra vanno bene", keyDay(instant(0)), "2045-01-05");
scatola.ZERO = "2045-01-01";

/* --- andata e ritorno delle chiavi --- */
eq("la chiave torna indietro", keyDay(fromKeyDay("2045-07-04")), "2045-07-04");
eq("una chiave storta da' null", fromKeyDay("quattro luglio"), null);
eq("una chiave vuota da' null", fromKeyDay(""), null);

/* --- le settimane di gioco --- */
eq("settimana 1 al giorno zero", weekOfGame(0), 1);
eq("settimana 1 al sesto giorno", weekOfGame(6 * DAY), 1);
eq("settimana 2 al settimo", weekOfGame(7 * DAY), 2);
eq("settimana 3 al quattordicesimo", weekOfGame(14 * DAY), 3);

/* --- la settimana dell'anno: e' il numero che l'utente legge --- */
const week = (a, m, g) => weekOfYear(new Date(Date.UTC(a, m - 1, g)));
// Il 2045 comincia di domenica: il 1 gennaio appartiene alla settimana 52
// del 2044, e la settimana 1 del 2045 parte il 2.
eq("1/1/2045 e' l'ultima settimana del 2044", week(2045, 1, 1), 52);
eq("2/1/2045 e' la settimana 1", week(2045, 1, 2), 1);
eq("8/1/2045 e' la settimana 2", week(2045, 1, 9), 2);
// Il 2048 comincia di mercoledi': il primo gennaio e' gia' settimana 1.
eq("1/1/2048 e' la settimana 1", week(2048, 1, 1), 1);
// Il 31 dicembre 2045 e' domenica: il giovedi' della sua settimana e' il 28,
// che dista 51 settimane dal primo giovedi' dell'anno. Fa 52, non 53.
eq("31/12/2045 e' la settimana 52", week(2045, 12, 31), 52);
// Gli anni ISO lunghi esistono e devono uscire: fra il 2040 e il 2080 ce ne
// sono, e in quelli il 31 dicembre o il 28 dicembre tocca la 53.
eq("qualche anno arriva alla 53", (() => {
  let lunghi = 0;
  for (let a = 2040; a <= 2080; a += 1) if (week(a, 12, 28) === 53) lunghi += 1;
  return lunghi > 0;
})(), true);
eq("resta sempre fra 1 e 53", (() => {
  let outside = 0;
  for (let a = 2040; a <= 2080; a += 1) {
    for (let m = 1; m <= 12; m += 1) {
      for (const g of [1, 15, 28]) {
        const n = week(a, m, g);
        if (!(n >= 1 && n <= 53)) outside += 1;
      }
    }
  }
  return outside;
})(), 0);

// Il numero mostrato non deve mai essere la chiave: in un mondo con
// l'orologio gia' avanti la chiave vale migliaia, il numero no.
const keyLontana = weekOfGame(3321216427);
eq("la chiave di una settimana lontana e' grande", keyLontana > 5000, true);
eq("ma l'etichetta resta leggibile",
   labelWeek(keyLontana) >= 1 && labelWeek(keyLontana) <= 53, true);

/* --- i mesi scavalcati: e' quello che decide chi paga l'affitto --- */
eq("nessun mese in un giorno", monthsScavalcati(0, DAY), 0);
eq("nessun mese dal 1 al 31", monthsScavalcati(0, 30 * DAY), 0);
eq("un mese dal 31/1 al 1/2", monthsScavalcati(30 * DAY, 31 * DAY), 1);
eq("tre mesi in un colpo", monthsScavalcati(0, 90 * DAY), 3);
eq("dodici mesi sono un anno", monthsScavalcati(0, 365 * DAY), 12);
eq("indietro da' negativo", monthsScavalcati(31 * DAY, 0), -1);

/* --- la griglia del mese --- */
const gennaio = gridMonth(0, instant(0));
eq("gennaio 2045 ha 31 giorni", gennaio.daysInMonth, 31);
eq("la griglia e' rettangolare", gennaio.cells.length % 7, 0);
eq("i giorni del mese ci sono tutti", gennaio.cells.filter(c => !c.outside).length, 31);
// Il 1 gennaio 2045 e' una domenica: con la settimana che parte di lunedi'
// deve avere sei caselle spente davanti.
eq("1/1/2045 e' domenica", new Date(Date.UTC(2045, 0, 1)).getUTCDay(), 0);
eq("sei caselle prima", gennaio.firstBox, 6);
eq("la prima casella e' il 26 dicembre", gennaio.cells[0].key, "2044-12-26");
eq("l'ultima chiude la riga", gennaio.cells[gennaio.cells.length - 1].key, "2045-02-05");
eq("le caselle di coda sono spente", gennaio.cells[gennaio.cells.length - 1].outside, true);

const febbraio = gridMonth(1, instant(0));
eq("febbraio 2045 ha 28 giorni", febbraio.daysInMonth, 28);
eq("febbraio comincia il primo", keyDay(febbraio.first), "2045-02-01");
eq("anche febbraio e' rettangolare", febbraio.cells.length % 7, 0);

eq("indietro va a dicembre 2044", keyDay(gridMonth(-1, instant(0)).first), "2044-12-01");
eq("scarto -13 e' dicembre 2043", keyDay(gridMonth(-13, instant(0)).first), "2043-12-01");
eq("scarto 12 e' gennaio 2046", keyDay(gridMonth(12, instant(0)).first), "2046-01-01");

scatola.ZERO = "2048-01-01";
eq("febbraio 2048 ha 29 giorni", gridMonth(1, instant(0)).daysInMonth, 29);
eq("e resta rettangolare", gridMonth(1, instant(0)).cells.length % 7, 0);
scatola.ZERO = "2045-01-01";

// Ogni mese di due anni: nessuno deve perdere o inventare giorni.
let storti = 0;
for (let m = -12; m <= 12; m += 1) {
  const g = gridMonth(m, instant(0));
  const inside = g.cells.filter(c => !c.outside);
  if (g.cells.length % 7 !== 0) storti += 1;
  if (inside.length !== g.daysInMonth) storti += 1;
  if (inside[0].number !== 1) storti += 1;
  if (inside[inside.length - 1].number !== g.daysInMonth) storti += 1;
}
eq("venticinque mesi di fila, nessuno storto", storti, 0);

/* --- la data messa a mano: e' l'inverso di `istante()` --- */
eq("il giorno zero e' worldTime zero", timeFromDate("2045-01-01"), 0);
eq("un giorno dopo", timeFromDate("2045-01-02"), DAY);
eq("con l'ora", timeFromDate("2045-01-01", "14:30"), 14 * ORA + 30 * 60);
eq("mezzanotte e' zero", timeFromDate("2045-01-01", "00:00"), 0);
eq("senza ora vale mezzanotte", timeFromDate("2045-01-02"), timeFromDate("2045-01-02", "00:00"));
// Indietro rispetto allo zero: un numero negativo e' legittimo, e' un
// mondo ambientato prima dell'inizio contato.
eq("prima dello zero da' negativo", timeFromDate("2044-12-31"), -DAY);
// L'anno che si vuole: 2045 e 2074 sono i due casi veri.
eq("andata e ritorno sul 2074",
   keyDay(instant(timeFromDate("2074-11-16", "20:00"))), "2074-11-16");
eq("e l'ora torna", instant(timeFromDate("2074-11-16", "20:00")).getUTCHours(), 20);
// Trent'anni di scarto: il numero e' grande ma il giro chiude lo stesso.
eq("trent'anni avanti e indietro",
   keyDay(instant(timeFromDate("2075-06-30"))), "2075-06-30");

// Le storture danno null, non un ripiego: un ripiego qui vorrebbe dire
// spostare la campagna a un anno che nessuno ha chiesto.
eq("data storta da' null", timeFromDate("il 3 di maggio"), null);
eq("data vuota da' null", timeFromDate(""), null);
eq("ora storta da' null", timeFromDate("2045-01-01", "25:00"), null);
eq("minuti storti danno null", timeFromDate("2045-01-01", "10:99"), null);
eq("ora senza senso ripiega su mezzanotte", timeFromDate("2045-01-01", "boh"), 0);

/* --- il salto al mese prossimo --- */
eq("dal 1/1 al 1/2 sono 31 giorni", secondsToMonthNext(instant(0)), 31 * DAY);
eq("dal 31/1 al 1/2 e' un giorno", secondsToMonthNext(instant(30 * DAY)), DAY);
eq("il salto scavalca sempre un mese, e uno solo",
   monthsScavalcati(0, secondsToMonthNext(instant(0))), 1);
eq("anche partendo da meta' giornata",
   monthsScavalcati(12 * ORA, 12 * ORA + secondsToMonthNext(instant(12 * ORA))), 1);
eq("dicembre passa all'anno dopo",
   keyDay(instant(334 * DAY + secondsToMonthNext(instant(334 * DAY)))),
   "2046-01-01");

// Dodici salti di fila devono cadere sempre sul primo, e mai saltarne uno.
let t = 0;
let first = 0;
let months = 0;
for (let i = 0; i < 12; i += 1) {
  const step = secondsToMonthNext(instant(t));
  months += monthsScavalcati(t, t + step);
  t += step;
  if (instant(t).getUTCDate() === 1) first += 1;
}
eq("dodici salti cadono tutti sul primo", first, 12);
eq("e valgono dodici mesi tondi", months, 12);
eq("dodici salti da gennaio 2045 arrivano a gennaio 2046",
   keyDay(instant(t)), "2046-01-01");

/* --- l'ora che si legge e' quella del gioco --- */
scatola.ZERO = "2045-01-01";
scatola.game.time.worldTime = 10 * DAY + 14 * ORA + 30 * 60;
eq("una voce senza mondo non sa quando e' successa", moment({ when: 123 }), null);
eq("mondo 0 e' un momento vero, non un vuoto", moment({ world: 0 }), Date.UTC(2045, 0, 1));
eq("l'ora del gioco, non del monitor", timeOf(moment({ world: 10 * DAY + 14 * ORA + 30 * 60 })), "14:30");
eq("oggi e' mezzanotte dell'11 gennaio 2045", todayGame(), Date.UTC(2045, 0, 11));
eq("una voce di oggi mostra l'ora", labelWhen({ when: 1, world: 10 * DAY + 9 * ORA }), "09:00");
eq("una voce di ieri mostra la data", labelWhen({ when: 1, world: 9 * DAY + 9 * ORA }), "10/01");
eq("una voce vecchia senza mondo mostra un trattino", labelWhen({ when: 1 }), "—");
eq("e un vuoto resta vuoto", labelWhen(null), "");
eq("il giorno non scivola col fuso del monitor", dayOf(Date.UTC(2045, 0, 1, 23, 30)), "01/01");
scatola.game.time.worldTime = 0;

console.log(falliti === 0 ? "\ntutto a posto" : `\n${falliti} rotti`);
process.exit(falliti === 0 ? 0 : 1);
