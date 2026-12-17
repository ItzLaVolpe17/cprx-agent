/**
 * Verifica — le code, la guardia sul doppio clic e l'ora del server.
 *
 * Tre cose che non si vedono finche' al tavolo non ci sono due persone che
 * fanno la stessa cosa nello stesso momento, o una persona che clicca due
 * volte. Come le altre prove, niente copie: le funzioni si estraggono dal
 * modulo (`verifica-sorgente.cjs`) e si eseguono quelle.
 *
 *   node verifica-code.cjs
 */
"use strict";

const vm = require("vm");
const sorgente = require("./verifica-sorgente.cjs");

function estrai(nome) {
  const m = new RegExp(`^(export )?(async )?function ${nome}\\(`, "m").exec(sorgente);
  if (!m) throw new Error(`verifica-code: la funzione ${nome} non c'e' piu'`);
  const fine = sorgente.indexOf("\n}\n", m.index);
  return sorgente.slice(m.index, fine + 3);
}

function costante(nome) {
  const m = new RegExp(`^const ${nome} = [^;]+;`, "m").exec(sorgente);
  if (!m) throw new Error(`verifica-code: la costante ${nome} non c'e' piu'`);
  return m[0];
}

const NOMI = ["adesso", "inCoda", "proteggiAzioni", "unaAllaVolta", "ridisegnoRaccolto"];
const contesto = { Date, Promise, setTimeout, game: undefined };
vm.createContext(contesto);
const f = vm.runInContext(
  [costante("CODE_LAVORI"), costante("RITARDO_AGGIORNA"), ...NOMI.map(estrai)].join("\n") + `\n({ ${NOMI.join(", ")} });`,
  contesto);

let falliti = 0;
let fatti = 0;
async function prova(nome, corpo) {
  fatti += 1;
  try {
    await corpo();
    console.log(`ok   ${nome}`);
  } catch (errore) {
    falliti += 1;
    console.log(`NO   ${nome}\n     ${errore.message}`);
  }
}
function vero(condizione, cosa) {
  if (!condizione) throw new Error(cosa);
}
const pausa = (ms) => new Promise(r => setTimeout(r, ms));

(async () => {
  /* --- l'ora del server ------------------------------------------------ */

  await prova("senza Foundry l'ora e' quella del computer", async () => {
    contesto.game = undefined;
    const prima = Date.now();
    const ora = f.adesso();
    vero(ora >= prima && ora <= Date.now(), `ora ${ora}`);
  });

  await prova("con Foundry l'ora e' quella del server", async () => {
    contesto.game = { time: { serverTime: 1234567890000 } };
    vero(f.adesso() === 1234567890000, `ora ${f.adesso()}`);
  });

  await prova("un'ora del server non valida ripiega sul computer", async () => {
    for (const serverTime of [undefined, NaN, 0, -5]) {
      contesto.game = { time: { serverTime } };
      vero(Math.abs(f.adesso() - Date.now()) < 1000, `con ${serverTime}`);
    }
    contesto.game = undefined;
  });

  /* --- le code --------------------------------------------------------- */

  // Un archivio finto: la scrittura risponde dopo 30 ms, come il server.
  const archivio = { voci: [] };
  const leggi = () => [...archivio.voci];
  const scrivi = (voci) => new Promise(r => setTimeout(() => { archivio.voci = voci; r(); }, 30));
  const aggiungi = async (v) => { const voci = leggi(); voci.push(v); await scrivi(voci); };

  await prova("senza coda due scritture sovrapposte se ne mangiano una", async () => {
    archivio.voci = [];
    await Promise.all([aggiungi("A"), aggiungi("B")]);
    vero(archivio.voci.length === 1, `voci ${archivio.voci}`);
  });

  await prova("in coda arrivano tutte e due, nell'ordine", async () => {
    archivio.voci = [];
    await Promise.all(["A", "B", "C"].map(v => f.inCoda("prova", () => aggiungi(v))));
    vero(archivio.voci.join("") === "ABC", `voci ${archivio.voci}`);
  });

  await prova("un lavoro che fallisce non ferma la coda", async () => {
    archivio.voci = [];
    const rotto = f.inCoda("prova", async () => { throw new Error("rotto"); });
    const dopo = f.inCoda("prova", () => aggiungi("D"));
    let preso = false;
    await rotto.catch(() => { preso = true; });
    await dopo;
    vero(preso, "l'errore arriva a chi l'ha messo in coda");
    vero(archivio.voci.join("") === "D", `voci ${archivio.voci}`);
  });

  await prova("chiavi diverse non si aspettano", async () => {
    const ordine = [];
    const lento = f.inCoda("lenta", async () => { await pausa(40); ordine.push("lento"); });
    const veloce = f.inCoda("veloce", async () => { ordine.push("veloce"); });
    await Promise.all([lento, veloce]);
    vero(ordine.join(",") === "veloce,lento", ordine.join(","));
  });

  await prova("una coda si annida in una coda di un'altra chiave", async () => {
    const esito = await f.inCoda("fuori", () => f.inCoda("dentro", async () => 7));
    vero(esito === 7, `esito ${esito}`);
  });

  /* --- la guardia sul doppio clic -------------------------------------- */

  await prova("un doppio clic su un'azione che aspetta la fa partire una volta", async () => {
    let giri = 0;
    const azioni = f.proteggiAzioni({ invia: async function () { giri += 1; await pausa(30); } });
    const finestra = {};
    azioni.invia.call(finestra);
    azioni.invia.call(finestra);
    await pausa(50);
    vero(giri === 1, `giri ${giri}`);
    await azioni.invia.call(finestra);
    vero(giri === 2, "finita la prima, il tasto torna a funzionare");
  });

  await prova("mentre un'azione aspetta, i clic sulle altre della stessa finestra cadono", async () => {
    const fatto = [];
    const azioni = f.proteggiAzioni({
      paga: async function () { await pausa(30); fatto.push("paga"); },
      annulla: function () { fatto.push("annulla"); }
    });
    const finestra = {};
    const p = azioni.paga.call(finestra);
    azioni.annulla.call(finestra);
    await p;
    azioni.annulla.call(finestra);
    vero(fatto.join(",") === "paga,annulla", fatto.join(","));
  });

  await prova("due finestre diverse non si bloccano fra loro", async () => {
    let giri = 0;
    const azioni = f.proteggiAzioni({ invia: async function () { giri += 1; await pausa(20); } });
    await Promise.all([azioni.invia.call({}), azioni.invia.call({})]);
    vero(giri === 2, `giri ${giri}`);
  });

  await prova("un'azione che non aspetta niente non tiene occupato nessuno", async () => {
    let giri = 0;
    const azioni = f.proteggiAzioni({ cifra: function () { giri += 1; return "x"; } });
    const finestra = {};
    const esiti = [azioni.cifra.call(finestra), azioni.cifra.call(finestra), azioni.cifra.call(finestra)];
    vero(giri === 3 && esiti.every(e => e === "x"), `giri ${giri}`);
  });

  await prova("un'azione che fallisce libera la finestra", async () => {
    const azioni = f.proteggiAzioni({ rotta: async function () { throw new Error("no"); } });
    const finestra = {};
    await azioni.rotta.call(finestra).catch(() => {});
    vero(!finestra._azioneInCorso, "la finestra resta occupata");
  });

  await prova("le azioni libere non passano dalla guardia", async () => {
    const importa = async function () {};
    const azioni = f.proteggiAzioni({ importa, altra: async function () {} }, { libere: ["importa"] });
    vero(azioni.importa === importa, "l'azione libera e' stata avvolta");
    vero(azioni.altra !== importa, "l'altra non e' stata avvolta");
  });

  await prova("la guardia passa evento e bersaglio e il this della finestra", async () => {
    let visto = null;
    const azioni = f.proteggiAzioni({ tocca: function (e, t) { visto = [this, e, t]; } });
    const finestra = {};
    azioni.tocca.call(finestra, "evento", "bersaglio");
    vero(visto[0] === finestra && visto[1] === "evento" && visto[2] === "bersaglio", "argomenti persi");
  });

  /* --- i ridisegni raccolti ------------------------------------------- */

  function finestraFinta() {
    return { rendered: true, disegni: 0, render() { this.disegni += 1; return this.disegni; } };
  }

  await prova("quattro richieste di ridisegno fanno un ridisegno solo", async () => {
    const finestra = finestraFinta();
    const promesse = [1, 2, 3, 4].map(() => f.ridisegnoRaccolto(finestra));
    vero(promesse.every(p => p === promesse[0]), "promesse diverse");
    vero(finestra.disegni === 0, "ha ridisegnato subito");
    await promesse[0];
    vero(finestra.disegni === 1, `disegni ${finestra.disegni}`);
    vero(finestra._conservaCampi === true, "il ridisegno non conserva i campi");
  });

  await prova("una richiesta dopo il ridisegno ne fa un altro", async () => {
    const finestra = finestraFinta();
    await f.ridisegnoRaccolto(finestra);
    await f.ridisegnoRaccolto(finestra);
    vero(finestra.disegni === 2, `disegni ${finestra.disegni}`);
  });

  await prova("una finestra chiusa nel frattempo non si ridisegna", async () => {
    const finestra = finestraFinta();
    const attesa = f.ridisegnoRaccolto(finestra);
    finestra.rendered = false;
    await attesa;
    vero(finestra.disegni === 0, "ha ridisegnato una finestra chiusa");
    vero(f.ridisegnoRaccolto(finestra) === undefined, "chiusa, chiede lo stesso");
  });

  console.log(falliti ? `\n${falliti} su ${fatti} non passano` : `\nverifica-code: tutto a posto (${fatti})`);
  process.exit(falliti ? 1 : 0);
})();
