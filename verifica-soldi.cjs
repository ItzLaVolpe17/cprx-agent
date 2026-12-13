/**
 * Prova il giro dei soldi fuori da Foundry: addebiti, rimborsi, accrediti
 * che viaggiano sulla busta, abbonamenti mensili.
 *
 * Come `verifica-tempo.cjs`, **non ricopia niente**: le funzioni si estraggono
 * da `agent.js` e si eseguono quelle, dentro un mondo finto che ha solo quello
 * che serve — un attore con `system.wealth`, i suoi flag e, a scelta,
 * `deltaLedgerProperty()` come lo espone `cyberpunk-red-core`.
 *
 *     node verifica-soldi.cjs
 */

const fs = require("fs");
const path = require("path");
const vm = require("vm");

const sorgente = fs.readFileSync(path.join(__dirname, "scripts/agent.js"), "utf8");

/** Da `function` (o `async function`) fino alla graffa in colonna zero. */
function estrai(nome) {
  const m = new RegExp(`^(async )?function ${nome}\\(`, "m").exec(sorgente);
  if (!m) throw new Error(`verifica-soldi: ${nome}() non c'e' piu' in agent.js`);
  // Una funzione su una riga sola finisce li'.
  const riga = sorgente.slice(m.index, sorgente.indexOf("\n", m.index));
  if (riga.trimEnd().endsWith("}")) return riga + "\n";
  const fine = sorgente.indexOf("\n}\n", m.index);
  if (fine < 0) throw new Error(`verifica-soldi: ${nome}() non si chiude`);
  return sorgente.slice(m.index, fine + 3);
}

/**
 * Una costante di primo livello, anche su piu' righe: si va avanti fino al
 * primo `;` fuori da parentesi e stringhe. Basta per oggetti, array e catene
 * di metodi; non deve capire tutto JavaScript, solo questo file.
 */
function costante(nome) {
  const m = new RegExp(`^const ${nome} = `, "m").exec(sorgente);
  if (!m) throw new Error(`verifica-soldi: la costante ${nome} non c'e' piu'`);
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
  throw new Error(`verifica-soldi: la costante ${nome} non si chiude`);
}

const FUNZIONI = [
  "trovaEddies", "paga", "accredita", "movimenti", "limiteFilo", "segnaMovimento",
  "applicaAccredito", "applicaRemoto", "segnaAvviso", "appPossedute", "appInstallate",
  "rinnovaAbbonamenti", "oraMondo",
  // L'abbonamento a Elflines passa dallo stesso giro del mese.
  "interoFra", "statoElflines", "eloAbbonamentoIncluso", "casaExtra", "tabellaCasa", "vitti"
];
const COSTANTI = ["PERCORSI_EDDIES", "AVVISI_MASSIMI", "APP_ACQUISTABILI", "APP_DI_SERIE",
  "VITTO", "ELO_STAT", "ELO_CREAZIONE", "ELO_RANGO_MAX", "ELO_TETTO", "ELO_ABBONAMENTO",
  "ELO_ABILITA", "ELO_TITOLI", "ELO_ARMERIA", "ELO_INCANTESIMI", "ELO_LUOGHI"];

/* --- il mondo finto ---------------------------------------------------- */

const MODULO = "cprx-agent";
let contatore = 0;

function attoreFinto({ soldi = 0, ledger = true, flag = {} } = {}) {
  const a = {
    name: "Prova",
    isOwner: true,
    items: [],
    system: { wealth: { value: soldi, transactions: [] } },
    flags: { [MODULO]: structuredClone(flag) },
    getFlag(_m, k) { return this.flags[MODULO][k]; },
    async setFlag(_m, k, v) { this.flags[MODULO][k] = structuredClone(v); },
    async update(dati) {
      for (const [k, v] of Object.entries(dati)) {
        const parti = k.split(".");
        let o = this;
        while (parti.length > 1) o = o[parti.shift()];
        o[parti[0]] = v;
      }
    }
  };
  // La forma della API del sistema: muove il valore e scrive la riga.
  if (ledger) {
    a.deltaLedgerProperty = async function (prop, delta, motivo) {
      this.system[prop].value += delta;
      this.system[prop].transactions.push([`${delta > 0 ? "+" : ""}${delta}`, motivo]);
    };
  }
  return a;
}

const attori = new Map();
const scatola = {
  console: { ...console, warn() {}, error() {} },
  structuredClone,
  Date,
  game: {
    time: { worldTime: 1000 },
    actors: { get: (id) => attori.get(id) },
    settings: { get: (_m, k) => (k === "percorsoEddies" ? "" : k === "limiteFilo" ? 300 : undefined) },
    i18n: {
      localize: (k) => k,
      format: (k, d) => `${k}:${Object.values(d ?? {}).join("|")}`
    }
  },
  foundry: {
    utils: {
      getProperty: (o, p) => p.split(".").reduce((x, k) => (x == null ? x : x[k]), o),
      randomID: () => `id${++contatore}`,
      objectsEqual: (x, y) => JSON.stringify(x) === JSON.stringify(y)
    }
  },
  accendiEffetto: async (attore, chiave) => { attore.effettiAccesi = (attore.effettiAccesi ?? 0) + 1; },
  // statoCasa() vera si porta dietro mezzo modulo (Corporativo, migliorie):
  // qui serve solo il vitto.
  statoCasa: (attore) => ({ vitto: attore.getFlag(MODULO, "casa")?.vitto ?? "kibble" })
};
vm.createContext(scatola);

const f = vm.runInContext(`
  const MODULO = "${MODULO}";
  ${COSTANTI.map(costante).join("\n")}
  ${FUNZIONI.map(estrai).join("\n")}
  ({ ${FUNZIONI.join(", ")} });
`, scatola);

/* --- le prove ---------------------------------------------------------- */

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
function uguale(attuale, atteso, cosa) {
  if (JSON.stringify(attuale) !== JSON.stringify(atteso)) {
    throw new Error(`${cosa}: atteso ${JSON.stringify(atteso)}, trovato ${JSON.stringify(attuale)}`);
  }
}

(async () => {
  await prova("paga scala e scrive lo storico della scheda", async () => {
    const a = attoreFinto({ soldi: 100 });
    uguale(await f.paga(a, 30, "pistola"), true, "esito");
    uguale(a.system.wealth.value, 70, "saldo");
    uguale(a.system.wealth.transactions, [["-30", "pistola"]], "storico");
  });

  await prova("paga non va sotto zero e non tocca niente", async () => {
    const a = attoreFinto({ soldi: 20 });
    uguale(await f.paga(a, 30), false, "esito");
    uguale(a.system.wealth.value, 20, "saldo");
    uguale(a.system.wealth.transactions.length, 0, "storico");
  });

  await prova("paga col segno meno addebita lo stesso (per questo il rimborso usa accredita)", async () => {
    const a = attoreFinto({ soldi: 100 });
    await f.paga(a, -30);
    uguale(a.system.wealth.value, 70, "saldo");
  });

  await prova("il rimborso dopo un acquisto riporta il saldo dov'era", async () => {
    const a = attoreFinto({ soldi: 100 });
    await f.paga(a, 40, "x");
    await f.accredita(a, 40, "rimborso");
    uguale(a.system.wealth.value, 100, "saldo");
  });

  await prova("senza deltaLedgerProperty scrive il valore e basta", async () => {
    const a = attoreFinto({ soldi: 100, ledger: false });
    uguale(await f.accredita(a, 25), true, "esito");
    uguale(a.system.wealth.value, 125, "saldo");
  });

  await prova("l'accredito della busta si applica una volta sola", async () => {
    const b = attoreFinto({ soldi: 0 });
    attori.set("B", b);
    const busta = { idVoce: "busta1", quando: 1, accredito: { su: "B", importo: 50, causale: "debito" } };
    await f.applicaAccredito(busta);
    await f.applicaAccredito(busta);
    uguale(b.system.wealth.value, 50, "saldo");
    uguale(f.movimenti(b).length, 1, "righe di registro");
    uguale(f.movimenti(b)[0].mondo, 1000, "ora del gioco sulla riga");
  });

  await prova("l'effetto remoto non riparte se il valore c'e' gia'", async () => {
    const c = attoreFinto();
    attori.set("C", c);
    const busta = { applica: { su: "C", flag: "medscan", valore: { fino: 9 }, effetto: {} } };
    await f.applicaRemoto(busta);
    await f.applicaRemoto(busta);
    uguale(c.getFlag(MODULO, "medscan"), { fino: 9 }, "flag");
    uguale(c.effettiAccesi, 1, "effetti accesi");
  });

  await prova("Brainwasher installato si rinnova e lascia la riga", async () => {
    const a = attoreFinto({ soldi: 80, flag: { appPossedute: ["brainwasher"], appInstallate: ["brainwasher"] } });
    await f.rinnovaAbbonamenti(a);
    uguale(a.system.wealth.value, 30, "saldo");
    uguale(f.movimenti(a).map(v => v.importo), [-50], "registro");
    uguale(f.appInstallate(a).includes("brainwasher"), true, "ancora installato");
  });

  await prova("Brainwasher senza soldi si disinstalla, resta comprato, avvisa", async () => {
    const a = attoreFinto({ soldi: 10, flag: { appPossedute: ["brainwasher"], appInstallate: ["brainwasher"] } });
    await f.rinnovaAbbonamenti(a);
    uguale(a.system.wealth.value, 10, "saldo");
    uguale(f.appInstallate(a).includes("brainwasher"), false, "installato");
    uguale(f.appPossedute(a).includes("brainwasher"), true, "posseduto");
    uguale(a.getFlag(MODULO, "calendario").avvisi.length, 1, "avvisi");
  });

  await prova("un'App comprata ma non installata non si paga", async () => {
    const a = attoreFinto({ soldi: 80, flag: { appPossedute: ["brainwasher"], appInstallate: [] } });
    await f.rinnovaAbbonamenti(a);
    uguale(a.system.wealth.value, 80, "saldo");
  });

  await prova("le App senza canone non si pagano ogni mese", async () => {
    const a = attoreFinto({ soldi: 1000, flag: { appPossedute: ["gladiator", "ncpd"], appInstallate: ["gladiator", "ncpd"] } });
    await f.rinnovaAbbonamenti(a);
    uguale(a.system.wealth.value, 1000, "saldo");
  });

  const elfo = { versione: 2, nome: "Daeric", stat: {}, abilita: {}, progressi: [] };

  await prova("Elflines: l'abbonamento si paga col vitto Kibble", async () => {
    const a = attoreFinto({ soldi: 100, flag: { elflines: elfo, casa: { vitto: "kibble" } } });
    await f.rinnovaAbbonamenti(a);
    uguale(a.system.wealth.value, 80, "saldo");
    uguale(f.movimenti(a).map(v => v.importo), [-20], "registro");
  });

  await prova("Elflines: dal vitto Generico in su e' compreso", async () => {
    const a = attoreFinto({ soldi: 100, flag: { elflines: elfo, casa: { vitto: "generico" } } });
    await f.rinnovaAbbonamenti(a);
    uguale(a.system.wealth.value, 100, "saldo");
  });

  await prova("Elflines: senza soldi si sospende, l'elfo resta, avvisa", async () => {
    const a = attoreFinto({ soldi: 5, flag: { elflines: elfo, casa: { vitto: "kibble" } } });
    await f.rinnovaAbbonamenti(a);
    uguale(a.system.wealth.value, 5, "saldo");
    uguale(a.getFlag(MODULO, "elflines").abbonamento, false, "sospeso");
    uguale(a.getFlag(MODULO, "elflines").nome, "Daeric", "l'elfo c'e' ancora");
    uguale(a.getFlag(MODULO, "calendario").avvisi.length, 1, "avvisi");
  });

  await prova("Elflines: un account sospeso o della prima versione non si paga", async () => {
    const a = attoreFinto({ soldi: 100, flag: { elflines: { ...elfo, abbonamento: false } } });
    await f.rinnovaAbbonamenti(a);
    const b = attoreFinto({ soldi: 100, flag: { elflines: { nome: "Vecchio", classe: "ranger" } } });
    await f.rinnovaAbbonamenti(b);
    uguale([a.system.wealth.value, b.system.wealth.value], [100, 100], "saldi");
  });

  console.log(falliti ? `\n${falliti} su ${fatti} non passano` : `\ntutto a posto (${fatti})`);
  process.exitCode = falliti ? 1 : 0;
})();
