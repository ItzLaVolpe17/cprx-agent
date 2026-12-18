/**
 * Prova il giro dei soldi fuori da Foundry: addebiti, rimborsi, accrediti
 * che viaggiano sulla busta, abbonamenti mensili.
 *
 * Come `verifica-tempo.cjs`, **non ricopia niente**: le funzioni si estraggono
 * dal modulo (`verifica-sorgente.cjs`) e si eseguono quelle, dentro un mondo finto che ha solo quello
 * che serve — un attore con `system.wealth`, i suoi flag e, a scelta,
 * `deltaLedgerProperty()` come lo espone `cyberpunk-red-core`.
 *
 *     node verifica-soldi.cjs
 */

const vm = require("vm");

const sorgente = require("./verifica-sorgente.cjs");

/** Da `function` (o `async function`) fino alla graffa in colonna zero. */
function estrai(nome) {
  const m = new RegExp(`^(async )?function ${nome}\\(`, "m").exec(sorgente);
  if (!m) throw new Error(`verifica-soldi: ${nome}() non c'e' piu' nel modulo`);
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
  "applicaAccredito", "applicaAccreditoOra", "applicaRemoto", "segnaAvviso",
  // L'ora del server e le code, che i giri dei soldi usano.
  "adesso", "inCoda", "appPossedute", "appInstallate",
  "rinnovaAbbonamenti", "oraMondo",
  // L'abbonamento a Elflines passa dallo stesso giro del mese.
  // Chi puo' scrivere cosa sulla scheda di un altro.
  "remotoAmmesso", "scrittaDa", "esitoAutentico", "filo", "vociFilo", "chiaveVoce",
  "interoFra", "statoElflines", "eloAbbonamentoIncluso", "casaExtra", "tabellaCasa", "vitti",
  // Le scadenze della Banca leggono lo stesso conto prima che arrivi.
  "scadenzeDelMese"
];
const COSTANTI = ["CODE_LAVORI", "PERCORSI_EDDIES", "AVVISI_MASSIMI", "APP_ACQUISTABILI", "APP_DI_SERIE",
  "TIPO", "MEDSCAN_LIVELLI",
  "VITTO", "ELO_STAT", "ELO_CREAZIONE", "ELO_RANGO_MAX", "ELO_TETTO", "ELO_ABBONAMENTO",
  "ELO_ABILITA", "ELO_TITOLI", "ELO_ARMERIA", "ELO_INCANTESIMI", "ELO_LUOGHI"];

/* --- il mondo finto ---------------------------------------------------- */

const MODULO = "cprx-agent";
let contatore = 0;

function attoreFinto({ soldi = 0, ledger = true, flag = {}, proprietari = [] } = {}) {
  const a = {
    name: "Prova",
    isOwner: true,
    testUserPermission(utente) { return !!utente?.isGM || proprietari.includes(utente?.id); },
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
    messages: [],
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
  accendiEffetto: async (attore, chiave, opzioni) => {
    attore.effettiAccesi = (attore.effettiAccesi ?? 0) + 1;
    attore.ultimoEffetto = opzioni;
  },
  // statoCasa() vera si porta dietro mezzo modulo (Corporativo, migliorie):
  // qui serve solo il vitto.
  statoCasa: (attore) => {
    const c = attore.getFlag(MODULO, "casa") ?? {};
    return { vitto: c.vitto ?? "kibble", corporativo: !!c.corp, totale: c.corp ? 0 : (c.totale ?? 0),
      arretrati: c.arretrati ?? 0 };
  }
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
    const busta = { applica: { su: "C", flag: "medscan", valore: { livello: "pronto", fino: 4600, per: "A" } } };
    await f.applicaRemoto(busta);
    await f.applicaRemoto(busta);
    uguale(c.getFlag(MODULO, "medscan"), { livello: "pronto", fino: 4600, per: "A", gratis: false }, "flag");
    uguale(c.effettiAccesi, 1, "effetti accesi");
  });

  /* Le buste le scrive chiunque con una macro: quello che toccano sulla
     scheda di un altro deve stare nelle regole dell'App, non nella busta. */

  await prova("un accredito negativo non toglie soldi a nessuno", async () => {
    const v = attoreFinto({ soldi: 500 });
    attori.set("V", v);
    uguale(await f.applicaAccredito({ idVoce: "furto", accredito: { su: "V", importo: -500 } }), false, "esito");
    uguale(await f.applicaAccredito({ idVoce: "furto2", accredito: { su: "V", importo: "x" } }), false, "non numero");
    uguale(v.system.wealth.value, 500, "saldo");
    uguale(f.movimenti(v).length, 0, "registro");
  });

  await prova("applica scrive solo MedScan, e mai un altro flag", async () => {
    const v = attoreFinto({ flag: { filo: [{ idVoce: "1" }] } });
    attori.set("V2", v);
    uguale(await f.applicaRemoto({ applica: { su: "V2", flag: "filo", valore: [] } }), false, "filo");
    uguale(await f.applicaRemoto({ applica: { su: "V2", flag: "agentDistrutto", valore: true } }), false, "bruciato");
    uguale(await f.applicaRemoto({ applica: { su: "V2", flag: "medscan", valore: { livello: "inventato" } } }), false, "livello");
    uguale(v.getFlag(MODULO, "filo").length, 1, "filo intatto");
    uguale(v.effettiAccesi ?? 0, 0, "effetti");
  });

  await prova("l'effetto MedScan si ricostruisce: i changes della busta non passano", async () => {
    const v = attoreFinto();
    attori.set("V3", v);
    await f.applicaRemoto({ applica: {
      su: "V3", flag: "medscan", valore: { livello: "chirurgia", fino: 99999999 },
      effetto: { secondi: 99999999, modifiche: [{ key: "system.stats.body.value", mode: 5, value: "1" }] }
    } });
    uguale(v.ultimoEffetto.modifiche.map(m => m.key), ["bonuses.surgery", "bonuses.medicalTechSkill"], "changes");
    uguale(v.ultimoEffetto.secondi, 4 * 3600, "durata");
    uguale(v.getFlag(MODULO, "medscan").fino, 1000 + 4 * 3600, "fine tagliata");
  });

  const giocatore = (id) => ({ id, isGM: false });
  const sfida = { tipo: "sfida", idSfida: "s1", modo: "classificata", daAttore: "SF", aAttore: "SD" };
  const esito = { tipo: "esito", idSfida: "s1", daAttore: "SD", aAttore: "SF" };
  attori.set("SF", attoreFinto({ proprietari: ["uSF"] }));
  attori.set("SD", attoreFinto({ proprietari: ["uSD"] }));

  await prova("un esito di duello senza duello non brucia niente", async () => {
    // Un terzo scrive «ha perso SF» a nome di SD: non e' un proprietario di SD.
    uguale(f.esitoAutentico({ author: giocatore("uX") }, { ...esito, perdente: "SF" }), false, "terzo");
    // SD scrive «ha perso SF», ma SF non l'ha mai sfidato.
    uguale(f.esitoAutentico({ author: giocatore("uSD") }, { ...esito, perdente: "SF" }), false, "senza sfida");
    // La sfida c'e', ma l'ha scritta SD fingendosi SF.
    scatola.game.messages = [{ author: giocatore("uSD"), flags: { [MODULO]: sfida } }];
    uguale(f.esitoAutentico({ author: giocatore("uSD") }, { ...esito, perdente: "SF" }), false, "sfida falsa");
    // Un'amichevole non brucia.
    scatola.game.messages = [{ author: giocatore("uSF"), flags: { [MODULO]: { ...sfida, modo: "amichevole" } } }];
    uguale(f.esitoAutentico({ author: giocatore("uSD") }, { ...esito, perdente: "SF" }), false, "amichevole");
    // Un terzo «perdente» che non e' nessuno dei due.
    uguale(f.esitoAutentico({ author: giocatore("uSD") }, { ...esito, perdente: "ALTRO" }), false, "estraneo");
    scatola.game.messages = [];
  });

  await prova("un esito vero brucia chi ha perso", async () => {
    // Ha perso lo sfidato, che e' anche chi tira: lo dice lui.
    uguale(f.esitoAutentico({ author: giocatore("uSD") }, { ...esito, perdente: "SD" }), true, "perde lo sfidato");
    // Ha perso lo sfidante: la sua sfida e' ancora in giro, scritta da lui.
    scatola.game.messages = [{ author: giocatore("uSF"), flags: { [MODULO]: sfida } }];
    uguale(f.esitoAutentico({ author: giocatore("uSD") }, { ...esito, perdente: "SF" }), true, "busta");
    scatola.game.messages = [];
    // ...oppure archiviata dal postino con il segno.
    await attori.get("SF").setFlag(MODULO, "filo", [{ ...sfida, autentica: true }]);
    uguale(f.esitoAutentico({ author: giocatore("uSD") }, { ...esito, perdente: "SF" }), true, "archiviata");
    await attori.get("SF").setFlag(MODULO, "filo", [{ ...sfida, autentica: false }]);
    uguale(f.esitoAutentico({ author: giocatore("uSD") }, { ...esito, perdente: "SF" }), false, "archiviata falsa");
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

  await prova("Scadenze: quello che la Banca annuncia e' quello che il mese addebita", async () => {
    const a = attoreFinto({ soldi: 1000, flag: {
      appPossedute: ["brainwasher"], appInstallate: ["brainwasher"],
      elflines: elfo, casa: { vitto: "kibble", totale: 400, arretrati: 2 } } });
    const sc = f.scadenzeDelMese(a);
    uguale(sc.voci.map(v => [v.chiave, v.importo]),
      [["casa", 400], ["app:brainwasher", 50], ["elflines", 20]], "voci");
    uguale(sc.totale, 470, "totale");
    uguale(sc.arretratoImporto, 800, "arretrato");
    // Gli abbonamenti li scala rinnovaAbbonamenti: tutto tranne la casa.
    await f.rinnovaAbbonamenti(a);
    uguale(1000 - a.system.wealth.value, sc.totale - 400, "abbonamenti addebitati");
  });

  await prova("Scadenze: il Corporativo non paga casa, Elflines compreso non conta", async () => {
    const a = attoreFinto({ flag: { elflines: elfo, casa: { vitto: "generico", corp: true } } });
    const sc = f.scadenzeDelMese(a);
    uguale(sc.voci.map(v => [v.chiave, v.importo, !!(v.gratis || v.incluso)]),
      [["casa", 0, true], ["elflines", 0, true]], "voci");
    uguale(sc.totale, 0, "totale");
  });

  console.log(falliti ? `\n${falliti} su ${fatti} non passano` : `\ntutto a posto (${fatti})`);
  process.exitCode = falliti ? 1 : 0;
})();
