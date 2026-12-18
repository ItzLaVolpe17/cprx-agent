/**
 * Compila agent.hbs e lo rende una volta per ogni vista, con un helper
 * `localize` che segna le chiavi non trovate nel file di lingua.
 *
 * Gli errori di blocchi non chiusi ({{#unless}} chiuso con {{/if}}) e le
 * chiavi di lingua dimenticate non si vedono altrimenti fino a runtime.
 *
 *   node verifica.cjs
 *
 * Handlebars arriva da `npm install` (la 4.7.8, quella di Foundry v12), cosi'
 * la prova gira su qualunque macchina. HANDLEBARS=<percorso> punta a un'altra
 * copia — quella dentro Foundry, per dire — e il percorso di Windows resta
 * come ultimo ripiego per chi non ha mai lanciato npm.
 */
const fs = require("fs");
const path = require("path");

function caricaHandlebars() {
  // Un percorso chiesto a mano non ripiega: se e' sbagliato, lo si deve sapere.
  // FOUNDRY_HANDLEBARS e' il nome che usava la prova prima di npm.
  const chiesto = process.env.HANDLEBARS || process.env.FOUNDRY_HANDLEBARS;
  if (chiesto) return require(chiesto);
  // "handlebars" lo trova anche da NODE_PATH, come fa il workflow di release.
  const candidati = [
    "handlebars",
    "D:/Foundry/FoundryV12/Code/resources/app/node_modules/handlebars"
  ];
  for (const candidato of candidati) {
    try {
      return require(candidato);
    } catch (errore) {
      if (errore.code !== "MODULE_NOT_FOUND") throw errore;
    }
  }
  throw new Error("Handlebars non trovato: lancia `npm install`, oppure HANDLEBARS=<percorso>.");
}

const Handlebars = caricaHandlebars();

const RADICE = __dirname;
const sorgente = fs.readFileSync(path.join(RADICE, "templates/phone.hbs"), "utf8");
const it = JSON.parse(fs.readFileSync(path.join(RADICE, "lang/it.json"), "utf8"));

const mancanti = new Set();
Handlebars.registerHelper("localize", (chiave) => {
  if (typeof chiave !== "string") return "";
  if (!(chiave in it)) mancanti.add(chiave);
  return it[chiave] ?? chiave;
});

// Le viste stanno in parziali (templates/agent/, templates/master/): si
// registrano col nome che hanno in Foundry, e devono essere quelli che il
// modulo carica (PARZIALI in comune.js).
let parzialiSbagliati = false;
const parzialiSuDisco = require("./test/parziali.cjs").registraParziali(Handlebars, RADICE);
{
  const testo = fs.readFileSync(path.join(RADICE, "scripts/common.js"), "utf8");
  const elenco = /export const PARZIALI = \[([\s\S]*?)\]\.map/.exec(testo);
  const dichiarati = elenco ? [...elenco[1].matchAll(/"([^"]+)"/g)].map(m => m[1]) : [];
  const percorsi = dichiarati.map(p => p.startsWith("modules/") ? p : `modules/cprx-agent/templates/${p}`);
  const mancano = parzialiSuDisco.filter(p => !percorsi.includes(p));
  const inPiu = percorsi.filter(p => !parzialiSuDisco.includes(p));
  if (mancano.length || inPiu.length) {
    console.log(`ROTTA PARZIALI in comune.js non corrisponde a templates/: mancano ${mancano.join(", ") || "-"}; in piu' ${inPiu.join(", ") || "-"}`);
    parzialiSbagliati = true;
  }
}

const modello = Handlebars.compile(sorgente);

const base = {
  nomeAttore: "Zero", immagine: "a.png", puoScrivere: true, eGm: true,
  // Il dock sta fuori dalle viste: come la barra di stato, legge da qui.
  dock: [
    { app: "telefono", icona: "i", etichetta: "Phone", attiva: true, conteggio: 1 },
    { app: "messaggi", icona: "i", etichetta: "Messaggi", attiva: false },
    { app: "telefono", scheda: "contatti", icona: "i", etichetta: "Contatti", attiva: false },
    { app: "lavori", icona: "i", etichetta: "Incarichi", attiva: false }
  ],
  numeroMio: "555-0142", bentornato: "Bentornato, Zero",
  // Lo sfondo si rende fuori dalle viste, come la barra di stato.
  sfondo: "modules/cprx-agent/assets/sfondi/nightcity.jpg", sfondoVisibile: true,
  etichettaApp: "App", iconaApp: "fa-solid fa-x", descrizione: "descrizione",
  produttore: "Segotari", chiaveApp: "gladiator", appCorrente: "home"
};

/* Quello che ogni sezione delle Impostazioni si porta dietro. */
const impBase = () => ({
  vistaImpostazioni: true,
  temi: [{ chiave: "notte", etichetta: "Notte", attivo: true }],
  accento: "#fff", handle: "Zero", nomeVero: "Anastasia Laskowska", salutoHandle: true,
  iniziale: "ZE", identitaNome: "Zero", identitaRiga: "AGENT · POCKET · 555-0142",
  numero: "555-0142", agentInterno: true, gps: false, scanlines: true,
  impLeve: [
    { chiave: "suoni", acceso: true, nome: "Suoni", nota: "Messaggi, chiamate e avvisi" },
    { chiave: "apriSuChiamata", acceso: false, nome: "Apri", nota: "Una chiamata" }
  ],
  impContatti: [{ id: "c1", nome: "Rogue", nascosto: true }, { id: "c2", nome: "Kiwi", nascosto: false }],
  impCoperti: 1,
  impApp: [
    { chiave: "medscan", nome: "MedScan", produttore: "Trauma Team", icona: "i", mensile: false, fissa: false },
    { chiave: "corp", nome: "Arasaka", produttore: "Corporate", icona: "i", mensile: false, fissa: true }
  ],
  impInfo: [{ nome: "Numero di serie", valore: "CR-0A1-B2C" }],
  impArchivioPercento: 12,
  sfondoScelto: "arasaka", sfondoNome: "ARASAKA",
  sfondi: [
    { chiave: "", etichetta: "Nessuno", url: "", scelto: false },
    { chiave: "arasaka", etichetta: "ARASAKA", url: "a.jpg", scelto: true }
  ]
});

const viste = {
  // La prima accensione: cinque passi, e ognuno accende un blocco diverso.
  // Il dock non c'e' — come sul vetro di blocco, non c'e' niente da aprire.
  vistaSetupAvvio: {
    vistaSetup: true, appCorrente: "setup", dock: null,
    _con: ['data-action="setupAvanti"', "agent-setup-punto"],
    _senza: ["agent-dock", 'data-action="setupIndietro"'],
    setupAvvio: true, setupPrimo: true, setupUltimo: false,
    setupPunti: [{ chiave: "avvio", fatto: true }, { chiave: "identita", fatto: false }],
    modello: "Agent · Pocket", seriale: "CR-I77-ZRV", numero: "555-0142"
  },
  vistaSetupIdentita: {
    vistaSetup: true, appCorrente: "setup", dock: null,
    _con: ['data-action="setupIndietro"', 'name="handle"', "agent-setup-anteprima",
           'data-action="setupHandle"', 'data-handle="Ronin"'],
    setupIdentita: true, setupPrimo: false, setupUltimo: false,
    setupPunti: [{ chiave: "avvio", fatto: true }, { chiave: "identita", fatto: true }],
    handleScelte: ["Ronin", "Static", "Vixen"],
    handle: "Zero", nomeVero: "Anna Vega", salutoHandle: true,
    salutoAnteprima: "Bentornato, Zero"
  },
  vistaSetupAspetto: {
    vistaSetup: true, appCorrente: "setup", dock: null,
    _con: ['data-action="scegliTema"', 'data-action="sfondo"'],
    setupAspetto: true, setupPrimo: false, setupUltimo: false,
    setupPunti: [{ chiave: "avvio", fatto: true }],
    temi: [{ chiave: "notte", etichetta: "Notte", attivo: true }],
    sfondi: [
      { chiave: "", etichetta: "Nessuno", url: "", scelto: false },
      { chiave: "nightcity", etichetta: "Night City", url: "a.jpg", scelto: true }
    ]
  },
  // Un Corporativo non sceglie dove vive: glielo da' l'azienda.
  vistaSetupCasa: {
    vistaSetup: true, appCorrente: "setup", dock: null,
    _con: ['name="alloggio"', 'name="vitto"'],
    setupCasa: true, setupPrimo: false, setupUltimo: false,
    setupPunti: [{ chiave: "avvio", fatto: true }],
    corporativo: false, totale: 1500,
    alloggi: [{ chiave: "conapt", etichetta: "Conapt", canone: 1000, scelto: true }],
    vitti: [{ chiave: "generico", etichetta: "Generico", costo: 500, scelto: true }]
  },
  vistaSetupCasaCorp: {
    vistaSetup: true, appCorrente: "setup", dock: null,
    _senza: ['name="alloggio"'],
    setupCasa: true, setupPrimo: false, setupUltimo: false,
    setupPunti: [{ chiave: "avvio", fatto: true }],
    corporativo: true, alloggi: [], vitti: []
  },
  vistaSetupDispositivo: {
    vistaSetup: true, appCorrente: "setup", dock: null,
    _con: ['name="agentInterno"', 'name="gps"'],
    setupDispositivo: true, setupPrimo: false, setupUltimo: true,
    setupPunti: [{ chiave: "avvio", fatto: true }],
    agentInterno: false, gps: true
  },
  vistaBlocco: {
    dataLunga: "venerdi' 08 agosto", nomeBlocco: "Zero", nonLetti: 3, numeroMio: "555-0142"
  },
  // Sul vetro di blocco il dock non c'e': non c'e' niente da aprire.
  vistaBloccoSenzaDock: {
    vistaBlocco: true, dock: null,
    _senza: ["agent-dock"],
    dataLunga: "venerdi' 08 agosto", nomeBlocco: "Zero", nonLetti: 0, numeroMio: "555-0142"
  },
  vistaBloccoLetto: {
    vistaBlocco: true,
    dataLunga: "venerdi' 08 agosto", nomeBlocco: "Zero", nonLetti: 0, numeroMio: "555-0142"
  },
  vistaBanca: {
    appCorrente: "banca",
    _con: ["app-banca", "agent-carta-chip", "agent-flusso", 'data-action="filtroBanca"',
           'data-action="bancaPannello"', 'data-pannello="richieste"', 'data-pannello="scadenze"',
           "agent-carta-nome", "agent-conto-tasto-conta"],
    // «Carta» e «Componi» non ci sono piu': il primo mostrava dati gia'
    // scritti altrove, il secondo apriva il tastierino del telefono.
    _senza: ['data-pannello="carta"', "fa-qrcode"],
    richieste: { conta: 2, vuoto: false, righe: [] },
    eddies: 999280, eddiesNoti: true, eddiesOrigine: "system.wealth.value",
    intestatario: "Zero", numeroMio: "555-0142", bersaglio: "",
    numeroCarta: "4471 \u00b7\u00b7 \u00b7\u00b7 8820", scadenzaCarta: "08/79", seriale: "CR-I77-ZRV",
    bancaModulo: "", bancaInvio: false, bancaRichiesta: false, bancaRichieste: false,
    settimana: [{ etichetta: "GIO", dentro: 40, fuori: 10 }, { etichetta: "VEN", dentro: 0, fuori: 100 }],
    nettoSettimana: 1900, entrateMese: 48200, usciteMese: 12750,
    filtriBanca: [
      { chiave: "tutti", etichetta: "Tutti", attiva: true },
      { chiave: "entrate", etichetta: "Entrate", attiva: false }
    ],
    vuoto: false,
    giorni: [{
      giorno: "VEN 08 AGO", saldoTesto: "+1900", positivo: true,
      righe: [
        { entrata: true, importo: "+2400", segno: "i", causale: "Lavoro Watson", controparte: "Fixer", ora: "01:52" },
        { entrata: false, importo: "\u2212500", segno: "i", causale: "MedScan", controparte: "", ora: "22:10" }
      ]
    }]
  },
  /* Il pannello del bonifico si apre da un tasto: chiuso non c'e'. */
  vistaBancaInvio: {
    vistaBanca: true, appCorrente: "banca",
    // Mandare ha una schermata sua: la carta e i movimenti non ci sono.
    _con: ['data-action="bancaInvia"', 'name="causale"', "agent-passo-testa"],
    _senza: ["agent-conto-tasti", "agent-flusso"],
    eddies: 4000, intestatario: "Zero", numeroMio: "555-0142",
    bersaglio: "", numeroCarta: "0000 \u00b7\u00b7 \u00b7\u00b7 0000", scadenzaCarta: "01/79",
    seriale: "CR-000-000", bancaModulo: "invia", bancaInvio: true,
    bancaRichiesta: false, bancaRichieste: false, bancaPassi: true, eddiesNoti: true,
    trasf: { chiedi: false, destinatari: [], vuoto: false,
      scelto: { nome: "Rogue", iniziale: "R" }, importo: 200,
      importi: [{ valore: 50, etichetta: "50", scelto: false }, { valore: 200, etichetta: "200", scelto: true }],
      pronto: true, chi: "Rogue", formato: "CPRX.TransferSend", etichetta: "Invia 200 eb a Rogue",
      restano: 3800, saldo: 4000, sotto: false },
    settimana: [], nettoSettimana: 0, entrateMese: 0, usciteMese: 0,
    filtriBanca: [], vuoto: true, giorni: []
  },
  vistaBancaRichiesta: {
    vistaBanca: true, appCorrente: "banca",
    _con: ['data-action="bancaRichiedi"', "Chiedi a Rogue"],
    _senza: ["Sul conto ti restano", "agent-conto-tasti"],
    eddies: 4000, eddiesNoti: true, bancaModulo: "richiedi", bancaRichiesta: true, bancaPassi: true,
    trasf: { chiedi: true, destinatari: [], vuoto: false, scelto: { nome: "Rogue", iniziale: "R" },
      importo: "", importi: [], pronto: false, chi: "Rogue", formato: "CPRX.TransferAsk",
      etichetta: "Chiedi a Rogue", restano: null, saldo: 4000, sotto: false },
    settimana: [], filtriBanca: [], vuoto: true, giorni: []
  },

  /* Le richieste ricevute: chi, quanto, perche', e i due tasti. Una
     richiesta coperta resta ??? e il numero non compare. */
  vistaBancaRichieste: {
    vistaBanca: true, appCorrente: "banca",
    _con: ['data-action="bancaPagaRichiesta"', 'data-action="bancaIgnoraRichiesta"',
           "Affitto del garage", "300 eb", "???"],
    _vietato: ["555-0099"],
    eddies: 4000, eddiesNoti: true, intestatario: "Zero", bancaModulo: "richieste", bancaRichieste: true,
    richieste: { conta: 2, vuoto: false, righe: [
      { id: "r1", nome: "Rogue", iniziale: "R", importo: 300, causale: "Affitto del garage", quando: "21:04" },
      { id: "r2", nome: "???", iniziale: "?", importo: 50, causale: "Senza causale", quando: "12 ago" }
    ] },
    settimana: [], filtriBanca: [], vuoto: true, giorni: []
  },
  vistaBancaRichiesteVuote: {
    vistaBanca: true, appCorrente: "banca",
    _con: ["Nessuno ti ha chiesto soldi"],
    _senza: ['data-action="bancaPagaRichiesta"', "agent-conto-tasto-conta"],
    eddies: 4000, eddiesNoti: true, bancaModulo: "richieste", bancaRichieste: true,
    richieste: { conta: 0, vuoto: true, righe: [] },
    settimana: [], filtriBanca: [], vuoto: true, giorni: []
  },
  /* Le scadenze: casa, un abbonamento, Elflines compreso nel vitto, i soldi
     che non bastano e un arretrato, col tasto che porta a House. */
  vistaBancaScadenze: {
    vistaBanca: true, appCorrente: "banca",
    _con: ["Casa e vitto", "Brainwasher", "Compreso nel vitto", "Mancano {quanto} eb",
           'data-app="casa"', 'data-app="brainwasher"', "Sei indietro di"],
    _senza: ["Non sei nel tavolo", "riscuote il mese a mano"],
    eddies: 1000, eddiesNoti: true, bancaModulo: "scadenze", bancaScadenze: true,
    richieste: { conta: 0, vuoto: true, righe: [] },
    scadenze: {
      data: "1 settembre 2075", giorni: 24,
      righe: [
        { nome: "Casa e vitto", sotto: "Conapt · Generico", importo: 1100, gratis: false, app: "casa" },
        { nome: "Brainwasher", sotto: "Abbonamento mensile", importo: 50, gratis: false, app: "brainwasher" },
        { nome: "Elflines Online", sotto: "Compreso nel vitto", importo: 0, gratis: true, app: "elflines" }
      ],
      totale: 1150, dopo: -150, manca: 150, arretrati: 2, arretratoImporto: 2200,
      auto: true, nelTavolo: true
    },
    settimana: [], filtriBanca: [], vuoto: true, giorni: []
  },
  vistaBancaScadenzeFuori: {
    vistaBanca: true, appCorrente: "banca",
    _con: ["Non sei nel tavolo", "Li paga l", "primo del mese è domani"],
    _senza: ["Mancano", "Salda da House", "−0"],
    eddies: 1000, eddiesNoti: true, bancaModulo: "scadenze", bancaScadenze: true,
    richieste: { conta: 0, vuoto: true, righe: [] },
    scadenze: {
      data: "1 settembre 2075", giorni: 1, domani: true,
      righe: [{ nome: "Casa e vitto", sotto: "Li paga l'azienda", importo: 0, gratis: true, app: "casa" }],
      totale: 0, dopo: 1000, manca: 0, arretrati: 0, arretratoImporto: 0,
      auto: false, nelTavolo: false
    },
    settimana: [], filtriBanca: [], vuoto: true, giorni: []
  },

  vistaBancaVuota: {
    vistaBanca: true, eddies: "\u2014", eddiesNoti: false, intestatario: "Zero",
    numeroMio: "555-0142", bersaglio: "", numeroCarta: "0000 \u00b7\u00b7 \u00b7\u00b7 0000",
    scadenzaCarta: "01/79", seriale: "CR-000-000", bancaModulo: "", bancaInvio: false,
    bancaRichiesta: false, bancaRichieste: false,
    settimana: [], nettoSettimana: 0, entrateMese: 0, usciteMese: 0,
    filtriBanca: [], vuoto: true, giorni: []
  },
  /* Corp Link. La schermata di scelta e le quattro linguette: tre non
     leggono niente di archiviato, e infatti nei casi qui sotto arrivano
     senza nessuna sorgente dietro. */
  /* Senza badge non c'e' niente da mostrare e niente da premere: la
     Corporazione la assegna il master dalla console. */
  vistaCorpSenzaBadge: {
    vistaCorp: true, appCorrente: "corp", corpSenzaBadge: true, eGm: true,
    _con: ["app-corp", "agent-corp-badge"],
    _senza: ['data-action="corpScheda"', 'data-action="corpScegli"']
  },
  vistaCorpBacheca: {
    vistaCorp: true, appCorrente: "corp", corpSetup: false,
    _con: ['data-action="corpScheda"', "agent-corp-badge", "agent-marchietto"],
    corp: {
      scelta: true, chiave: "arasaka", homebrew: false, nome: "Arasaka",
      glifo: "亜", colore: "#e03b3b", settore: "Sicurezza corporativa",
      qg: "Tokyo, Giappone", uffici: "Ovunque", note: "Tre fazioni interne.",
      dirigente: "Hanako Arasaka", impiegati: "1 000 000",
      livello: 2, badge: "774-A", attivo: true
    },
    corpStato: "Valido", corpHaScheda: true,
    corpSchede: [
      { chiave: "bacheca", etichetta: "Bacheca", attiva: true },
      { chiave: "accessi", etichetta: "Accessi", attiva: false }
    ],
    corpBachecaAperta: true,
    avvisi: [{ id: "a1", titolo: "Protocollo di sicurezza", testo: "Badge a ogni varco.",
               tag: "OBBLIGO", quando: "12/08" }],
    haAvvisi: true, accessi: [], incarichi: [], haIncarichi: false, benefit: []
  },
  /* Badge sospeso: nessuna area aperta, e la scheda della Corporazione non
     c'e' perche' e' una inventata al tavolo. */
  vistaCorpAccessi: {
    vistaCorp: true, appCorrente: "corp", corpSetup: false,
    _con: ["agent-corp-accesso"],
    corp: {
      scelta: true, chiave: "", homebrew: true, nome: "Kang Tao",
      glifo: "K", colore: "#8fa8c8", settore: "Corporazione indipendente",
      qg: "", uffici: "", note: "", dirigente: "", impiegati: "",
      livello: 1, badge: "112-C", attivo: false
    },
    corpStato: "Sospeso", corpHaScheda: false,
    corpSchede: [{ chiave: "accessi", etichetta: "Accessi", attiva: true }],
    corpAccessiAperta: true,
    accessi: [
      { chiave: "atrio", nome: "Atrio", nota: "Orari d'ufficio.", livello: 1, aperto: false },
      { chiave: "eliporto", nome: "Eliporto", nota: "Solo dirigenza.", livello: 5, aperto: false }
    ],
    avvisi: [], haAvvisi: false, incarichi: [], haIncarichi: false, benefit: []
  },
  vistaCorpIncarichi: {
    vistaCorp: true, appCorrente: "corp", corpSetup: false,
    // Gli incarichi li mette l'azienda: si leggono, non si aprono.
    _con: ["agent-voce-cifra", "agent-corp-incarico"],
    _senza: [`data-action="modifica"`],
    corp: {
      scelta: true, chiave: "militech", homebrew: false, nome: "Militech International",
      glifo: "▼", colore: "#4a7fe0", settore: "Armi", qg: "Washington D.C.",
      uffici: "Roma, Zurigo", note: "Nazionalizzata e poi no.",
      dirigente: "Donald Lundee", impiegati: "350 000", livello: 3, badge: "301-F", attivo: true
    },
    etichettaApp: "Militech International",
    corpStato: "Valido", corpHaScheda: true,
    corpSchede: [{ chiave: "incarichi", etichetta: "Incarichi", attiva: true }],
    corpIncarichiAperta: true,
    incarichi: [{ id: "l1", titolo: "Scorta a un dirigente",
                  testo: "Trasferimento notturno da Japantown a Northside.",
                  tag: "SICUREZZA", importo: 6500 }],
    haIncarichi: true, avvisi: [], haAvvisi: false, accessi: [], benefit: []
  },
  vistaCorpBenefit: {
    vistaCorp: true, appCorrente: "corp", corpSetup: false,
    _con: ["agent-corp-benefit"],
    corp: {
      scelta: true, chiave: "traumateam", homebrew: false, nome: "Trauma Team",
      glifo: "✚", colore: "#ff2e6e", settore: "Paramedici", qg: "Seattle",
      uffici: "Nord America", note: "Neutrale durante la Guerra.",
      dirigente: "Bob Jones", impiegati: "15 000", livello: 4, badge: "550-B", attivo: true
    },
    corpStato: "Valido", corpHaScheda: true,
    corpSchede: [{ chiave: "benefit", etichetta: "Benefit", attiva: true }],
    corpBenefitAperta: true,
    benefit: [
      { chiave: "medica", nome: "Copertura medica", nota: "A carico dell'azienda.", attivo: true },
      { chiave: "buonuscita", nome: "Buonuscita", nota: "Gradi alti.", attivo: false }
    ],
    avvisi: [], haAvvisi: false, accessi: [], incarichi: [], haIncarichi: false
  },
  vistaCasa: {
    appCorrente: "casa",
    // Il QG non sta piu' qui: ha un'App sua.
    _con: ["app-casa", 'data-action="casaScegli"', 'data-action="casaPaga"'],
    _senza: ["casaMiglioria", "PMQG", "agent-qg"],
    alloggio: "conapt", vitto: "generico", corporativo: false,
    canone: 1000, cibo: 500, totale: 1500, arretrati: 0, sconto: 0, haSconto: false,
    etichettaAlloggio: "Conapt", etichettaVitto: "Cibo generico",
    alloggi: [{ chiave: "conapt", etichetta: "Conapt", canone: 1000, scelto: true }],
    vitti: [{ chiave: "generico", etichetta: "Cibo generico", costo: 500, scelto: true }],
    eddies: 9000, eddiesNoti: true, scoperto: false, haArretrati: false,
    puoPagare: true,
    storico: [], haStorico: false,
    ultimoTesto: "08/08/2077"
  },
  /* Con una miglioria che sconta, il totale non torna con le tabelle: la
     riga che lo dice deve esserci, altrimenti sembra un errore. */
  vistaCasaScontata: {
    vistaCasa: true, alloggio: "conapt", vitto: "generico", corporativo: false,
    _con: ["agent-riga-stato"],
    canone: 670, cibo: 400, totale: 1070, arretrati: 0, sconto: 430, haSconto: true,
    etichettaAlloggio: "Conapt", etichettaVitto: "Cibo generico",
    alloggi: [], vitti: [], eddies: 9000, eddiesNoti: true, scoperto: false,
    haArretrati: false, puoPagare: true,
    storico: [{ quando: "01/08", importo: -1070, controparte: "Padrone di casa" }],
    haStorico: true, ultimoTesto: "01/08/2077"
  },
  vistaCasaCorporativo: {
    vistaCasa: true, alloggio: "conaptCorp", vitto: "buono", corporativo: true,
    canone: 0, cibo: 0, totale: 0, arretrati: 0,
    etichettaAlloggio: "Conapt corporativo", etichettaVitto: "Cibo buono",
    alloggi: [{ chiave: "conaptCorp", etichetta: "Conapt corporativo", canone: 2000, scelto: true }],
    vitti: [{ chiave: "buono", etichetta: "Cibo buono", costo: 1000, scelto: true }],
    eddies: 500, eddiesNoti: true, scoperto: false, haArretrati: false,
    // Un Corporativo non sceglie dove vive e non paga: casa e vitto glieli
    // da' l'azienda.
    _senza: ['data-action="casaScegli"', 'data-action="casaPaga"'],
    puoPagare: false,
    storico: [], haStorico: false,
    ultimoTesto: "mai"
  },
  vistaCasaMoroso: {
    vistaCasa: true, alloggio: "cubicolo", vitto: "kibble", corporativo: false,
    canone: 200, cibo: 100, totale: 300, arretrati: 3,
    etichettaAlloggio: "Cubicolo", etichettaVitto: "Kibble",
    alloggi: [], vitti: [], eddies: 12, eddiesNoti: true,
    scoperto: true, haArretrati: true, ultimoTesto: "mai"
  },
  /* Affitto non automatico: la riga che lo dice, e un alloggio homebrew
     nell'elenco (arriva col suo nome, non con una chiave di lingua). */
  vistaCasaAMano: {
    vistaCasa: true, alloggio: "x-capsula", vitto: "generico", corporativo: false,
    mesiAuto: false,
    canone: 80, cibo: 500, totale: 580, arretrati: 0,
    etichettaAlloggio: "Hotel capsula", etichettaVitto: "Cibo generico",
    alloggi: [{ chiave: "x-capsula", etichetta: "Hotel capsula", canone: 80, scelto: true }],
    vitti: [{ chiave: "generico", etichetta: "Cibo generico", costo: 500, scelto: true }],
    eddies: 900, eddiesNoti: true, scoperto: false, haArretrati: false,
    ultimoTesto: "mai"
  },
  /* Il calendario. La griglia si prova piena: un mese che comincia di
     giovedi' ha caselle fuori mese in testa e in coda, ed e' li' che una
     griglia storta si vede. */
  /* Il Quartier Generale: il conto della squadra, una proposta di un altro
     e una mia, una miglioria costruita col Sostegno Morale a tre (il
     terzo livello acceso), e le altre da proporre. Nessun tasto che compra:
     da un telefono si propone, compra il master. */
  vistaQg: {
    appCorrente: "qg", puoScrivere: true,
    _con: ["app-qg", 'data-action="qgProponi"', 'data-tipo="compra"', 'data-tipo="potenzia"',
           'data-action="qgRitira"', 'data-action="qgNelQg"', "Vivo nel QG", "proposta da {chi}",
           "agent-qg-sostegno", "FORTUNA +1", "Mighty Manor", "120"],
    _senza: ['data-action="qgCompra"', 'data-action="qgTogli"', 'data-action="qgPunti"',
             "agent-arena-avviso"],
    etichettaApp: "QG", iconaApp: "i", qgAttivo: true, qgAccesso: true,
    qgNome: "Mighty Manor", qgLuogo: "Santo Domingo", qgDescrizione: "Garage", qgNote: "",
    pmqg: 120, quanteCostruite: 1, costo: 40, postazionePersa: false, nelQg: true,
    haRiduzione: false, troppeProposte: false,
    costruite: [{ chiave: "sostegno", nome: "Sostegno Morale", nota: "50 eb in meno", pot: "Fino a dieci",
      costruita: true, livello: 3, massimo: 10, multiplo: true, completa: false, tipo: "potenzia",
      propostaDi: "", propostaMia: "", abbordabile: true,
      sostegno: [{ n: 2, testo: "Si guarisce" }, { n: 3, testo: "FORTUNA +1 a tutti" }] }],
    disponibili: [
      { chiave: "studio", nome: "Studio", nota: "Rocker +2", pot: "Progetto", costruita: false,
        livello: 0, massimo: 1, tipo: "compra", propostaDi: "Kiwi", propostaMia: "", abbordabile: true, sostegno: [] },
      { chiave: "laboratorio", nome: "Laboratorio", nota: "Due progetti", pot: "Tre", costruita: false,
        livello: 0, massimo: 1, tipo: "compra", propostaDi: "Zero", propostaMia: "pm1", abbordabile: true, sostegno: [] },
      { chiave: "prigione", nome: "Prigione", nota: "Un prigioniero", pot: "Tre celle", costruita: false,
        livello: 0, massimo: 1, tipo: "compra", propostaDi: "", propostaMia: "", abbordabile: true, sostegno: [] }
    ],
    proposte: [{ id: "pk", chi: "Kiwi", mia: false, cosa: "Costruire: Studio" },
               { id: "pm1", chi: "Zero", mia: true, cosa: "Costruire: Laboratorio" }],
    haProposte: true,
    registro: [{ testo: "+40 PMQG", quando: "01/08" }], haRegistro: true
  },
  /* Senza accesso e con la Postazione persa: i due avvisi. Senza punti i
     tasti per proporre sono spenti. */
  vistaQgSenzaAccesso: {
    vistaQg: true, appCorrente: "qg", puoScrivere: true,
    _con: ["agent-arena-avviso", "non ha accesso al QG", "Postazione di Lavoro è andata persa", "disabled",
           "Non vivo nel QG"],
    etichettaApp: "QG", iconaApp: "i", qgAttivo: true, qgAccesso: false, qgNome: "QG",
    pmqg: 0, quanteCostruite: 0, costo: 40, postazionePersa: true, nelQg: false,
    costruite: [], disponibili: [{ chiave: "studio", nome: "Studio", nota: "n", pot: "p",
      tipo: "compra", propostaDi: "", propostaMia: "", abbordabile: false, sostegno: [] }],
    proposte: [], haProposte: false, registro: [], haRegistro: false
  },
  /* Il tavolo non usa il QG: se ci si arriva lo stesso, lo dice e basta. */
  vistaQgSpento: {
    vistaQg: true, appCorrente: "qg", qgAttivo: false, etichettaApp: "QG", iconaApp: "i",
    _con: ["non usa il Quartier Generale"],
    _senza: ['data-action="qgProponi"', "agent-conto-cifra"]
  },
  vistaCalendario: {
    etichettaApp: "Calendario", iconaApp: "i", puoScrivere: true,
    oggiLungo: "lunedi' 3 gennaio 2045", oggiOra: "08:00", settimanaNumero: 1,
    intestazioneMese: "GENNAIO 2045",
    iniziali: ["L", "M", "M", "G", "V", "S", "D"],
    celle: [
      { chiave: "2044-12-29", numero: 29, fuori: true },
      { chiave: "2045-01-01", numero: 1, oggi: false, scelto: false, punto: true },
      { chiave: "2045-01-03", numero: 3, oggi: true, scelto: true, punto: false },
      { chiave: "2045-02-01", numero: 1, fuori: true }
    ],
    seguente: 1, precedente: -1, tornaOggi: false,
    giornoScelto: "2045-01-03", giornoLungo: "martedi' 3 gennaio",
    eventi: [{ id: "1", titolo: "Consegna a Watson", testo: "Al molo, mezzanotte." }],
    haEventi: true,
    prossimi: [{ id: "1", titolo: "Consegna a Watson", quando: "3 gen", oggi: true }],
    haProssimi: true,
    // Le scadenze non sono archiviate: il canone lo sa Casa, l'abbonamento
    // l'App che ce l'ha.
    scadenze: [
      { chiave: "casa", titolo: "Affitto e stile di vita", nota: "Conapt",
        quando: "1 feb", importo: -1500 },
      { chiave: "brainwasher", titolo: "Brainwasher", nota: "Abbonamento mensile",
        quando: "1 feb", importo: -50 }
    ],
    haScadenze: true,
    dtSettimana: 1, dtModulo: false, dtAttivita: [],
    dtVoce: { etichetta: "Officina", icona: "i", nota: "ripara la moto",
              chiuso: false, esito: "" },
    dtModificabile: true, dtStorico: [], dtHaStorico: false,
    _con: ['data-action="calGiorno"', 'data-action="dtApri"', 'data-action="dtRitira"',
           "agent-cal-scadenza", "app-calendario"],
    appCorrente: "calendario"
  },
  vistaCalendarioModulo: {
    vistaCalendario: true, etichettaApp: "Calendario", iconaApp: "i", puoScrivere: true,
    oggiLungo: "d", oggiOra: "08:00", settimanaNumero: 2, intestazioneMese: "M",
    iniziali: ["L"], celle: [], seguente: 1, precedente: -1, tornaOggi: true,
    giornoScelto: "2045-01-08", giornoLungo: "g", eventi: [], haEventi: false,
    prossimi: [], haProssimi: false,
    dtSettimana: 2, dtModulo: true,
    dtAttivita: [{ chiave: "riposo", etichetta: "Riposo", icona: "i", scelta: true }],
    dtVoce: null, dtModificabile: true, dtStorico: [], dtHaStorico: false,
    _con: ['name="dtAttivita"', 'name="dtNota"', 'data-action="dtSalva"']
  },
  /* Chiusa dal master: niente tasti per cambiarla, e l'esito si legge. */
  vistaCalendarioChiusa: {
    vistaCalendario: true, etichettaApp: "Calendario", iconaApp: "i", puoScrivere: true,
    oggiLungo: "d", oggiOra: "08:00", settimanaNumero: 3, intestazioneMese: "M",
    iniziali: [], celle: [], seguente: 1, precedente: -1, tornaOggi: false,
    giornoScelto: "2045-01-15", giornoLungo: "g", eventi: [], haEventi: false,
    prossimi: [], haProssimi: false,
    dtSettimana: 3, dtModulo: false, dtAttivita: [],
    dtVoce: { etichetta: "Allenamento", icona: "i", nota: "",
              chiuso: true, esito: "Due giorni persi, un contatto in piu'." },
    dtModificabile: false,
    dtStorico: [{ settimana: 2, etichetta: "Riposo", icona: "i", esito: "", chiuso: true }],
    dtHaStorico: true,
    _senza: ['data-action="dtApri"', 'data-action="dtRitira"']
  },
  vistaHome: {
    scanlines: true,
    pagina: 0, paginaQuadro: true, pista: "translateX(-0%)",
    pagine: [{ indice: 0, attiva: true }, { indice: 1, attiva: false }, { indice: 2, attiva: false }],
    dataLunga: "VEN 08 AGO", handle: "Zero", nomeSotto: "Anastasia Laskowska",
    modelloAgent: "AGENT · POCKET",
    specifiche: [
      { etichetta: "Numero collegato", valore: "555-0142", acceso: true },
      { etichetta: "Numero di serie", valore: "CR-A1B-2C3" },
      { etichetta: "Lavori aperti", valore: 3 }
    ],
    haNotifiche: true,
    notifiche: [
      { genere: "persa", icona: "i", titolo: "Rogue", testo: "Chiamata persa",
        ora: "01:52", app: "messaggi", numero: "555-0001",
        azione: "apriConversazione", nuovo: true },
      { genere: "entrata", icona: "i", titolo: "Accreditati 2400 eb",
        testo: "Lavoro Watson", ora: "00:41", app: "banca", azione: "apriApp" },
      { genere: "master", icona: "i", titolo: "Recupero dati", testo: "Lavori",
        ora: "IERI", app: "lavori", azione: "apriApp" }
    ],
    nonLetti: 3, quanteApp: 8,
    app: [{ chiave: "contatti", icona: "i", etichetta: "Contatti", conteggio: 2 }],
    installate: [{ chiave: "ncpd", icona: "i", etichetta: "NCPD" }],
    numeroSistema: "555-0142", agentInterno: true,
    archivio: 42, archivioLimite: 300, archivioPercento: 14,
    registro: [{ ora: "02:04", allarme: false, testo: "messaggio in entrata" }], haRegistro: true
  },
  vistaHomeApp: {
    vistaHome: true, scanlines: false,
    pagina: 1, paginaApp: true, pista: "translateX(-33.3333%)",
    pagine: [{ indice: 0, attiva: false }, { indice: 1, attiva: true }, { indice: 2, attiva: false }],
    specifiche: [], nonLetti: 0, quanteApp: 2,
    app: [{ chiave: "messaggi", icona: "i", etichetta: "Messaggi", conteggio: 0 }],
    installate: [{ chiave: "ziggurat", icona: "i", etichetta: "Ziggurat" }],
    registro: [], haRegistro: false, notifiche: [], haNotifiche: false
  },
  vistaHomeSistema: {
    vistaHome: true, scanlines: true,
    pagina: 2, paginaSistema: true, pista: "translateX(-66.6666%)",
    pagine: [{ indice: 0, attiva: false }, { indice: 1, attiva: false }, { indice: 2, attiva: true }],
    specifiche: [], nonLetti: 0, quanteApp: 0, app: [], installate: [],
    numeroSistema: "555-0142", agentInterno: false, gps: true,
    archivio: 300, archivioLimite: 300, archivioPercento: 100,
    registro: [
      { ora: "02:04", allarme: false, testo: "messaggio in entrata" },
      { ora: "01:31", allarme: true, testo: "chiamata in uscita" }
    ],
    haRegistro: true, notifiche: [], haNotifiche: false
  },
  vistaDistrutto: { prezzoAgent: 100, eddies: 500, puoRiparare: true },
  vistaChiamata: {
    _con: ['data-action="rispondiChiamata"', 'agent-chiamata-tondo'],
    chiamata: {
      nome: "Rogue", numero: "555-0001", etichettaNumero: "555-0001",
      iniziali: "RO", inCorso: false, daRispondere: true,
      etichettaStato: "In arrivo", etichettaChiudi: "Rifiuta", durataTesto: "00:00"
    }
  },
  vistaChiamataCoperta: {
    _vietato: ["555-0001"],
    vistaChiamata: true,
    chiamata: {
      nome: "???", numero: "555-0001", etichettaNumero: "",
      iniziali: "??", coperto: true, inCorso: true, daRispondere: false,
      etichettaStato: "In linea", etichettaChiudi: "Riaggancia", durataTesto: "01:12"
    },
    // A chiamata aperta si puo' aggiungere gente e mandarla in secondo piano.
    puoAggiungere: true,
    _con: ['data-action="chiamataSfondo"', 'data-action="chiamataAggiungi"']
  },
  /* Una chiamata a piu' capi: chi c'e' dentro e chi sta ancora squillando. */
  vistaChiamataGruppo: {
    vistaChiamata: true,
    _con: ['agent-chiamata-gente', 'data-action="chiamataInvita"', 'name="invita-555-0003"'],
    chiamata: {
      nome: "La banda", gruppo: true, etichettaNumero: "", iniziali: "LA",
      inCorso: true, daRispondere: false,
      etichettaStato: "In linea", etichettaChiudi: "Riaggancia", durataTesto: "02:41",
      partecipanti: [
        { numero: "555-0001", nome: "Rogue", inLinea: true, squilla: false },
        { numero: "555-0002", nome: "Kiwi", inLinea: false, squilla: true }
      ]
    },
    puoAggiungere: true,
    invito: true, haInvitabili: true,
    invitabili: [{ numero: "555-0003", nome: "Falco" }]
  },
  /* La chiamata in secondo piano: la striscia in cima e il telefono usabile. */
  vistaHomeConChiamata: {
    vistaHome: true,
    _con: ['data-action="chiamataApri"', "agent-chiamata-striscia"],
    chiamataBarra: { nome: "Rogue", gruppo: false, quanti: 2, durataTesto: "01:04" },
    pagina: 0, paginaQuadro: true, paginaApp: false, paginaSistema: false,
    pista: "translateX(-0%)", pagine: [{ indice: 0, attiva: true }],
    dataLunga: "VEN 08 AGO", handle: "Zero", nomeSotto: "Anastasia",
    dispositivo: [], notifiche: [], haNotifiche: false, nonLetti: 0,
    app: [], installate: [], quanteApp: 0,
    numeroSistema: "555-0142", agentInterno: false, archivio: 0,
    archivioLimite: 300, archivioPercento: 0, registro: [], haRegistro: false
  },
  vistaMessaggi: {
    // Il campo del numero nuovo e' chiuso: si apre col tasto in fondo.
    _con: ['data-action="compositore"', "agent-cerca", 'data-action="filtroMsg"', "agent-punto"],
    _senza: ['data-action="gruppoNuovo"'],
    vuoto: false,
    ricerca: "",
    compositore: false,
    filtriMsg: [
      { chiave: "tutti", etichetta: "Tutte", attiva: true },
      { chiave: "nuovi", etichetta: "Non lette", attiva: false }
    ],
    conversazioni: [
      { numero: "555-0001", nome: "Rogue", iniziale: "R", nonLetti: 2, anteprima: "ciao",
        uscente: false, quando: "21:04" },
      { numero: "g:abc123", gruppo: true, nome: "La banda", iniziale: "LB", nonLetti: 1,
        anteprima: "Rogue: si parte", uscente: false, quando: "12/03" }
    ]
  },
  vistaMessaggiCompositore: {
    _con: ['data-action="gruppoNuovo"', 'name="composto"'],
    vistaMessaggi: true,
    vuoto: true,
    ricerca: "",
    compositore: true,
    filtriMsg: [{ chiave: "tutti", etichetta: "Tutte", attiva: true }],
    conversazioni: []
  },
  vistaConversazione: {
    numeroAltro: "555-0001", chiaveFilo: "555-0001",
    raggiungibile: true, inRubrica: false, vuoto: false, coperto: false,
    voci: [{ uscente: true, chiamata: false, testo: "ciao", ora: "21:04" }]
  },
  /* Una richiesta di soldi nel filo: aperta porta «Paga», chiusa lo dice. */
  vistaConversazioneRichiesta: {
    _con: ['data-action="bancaPagaRichiesta"', "Paga {quanto} eb", "Richiesta chiusa"],
    vistaConversazione: true,
    numeroAltro: "555-0001", chiaveFilo: "555-0001",
    raggiungibile: true, inRubrica: true, vuoto: false, coperto: false,
    voci: [
      { uscente: false, chiamata: false, testo: "Ti chiedo 50 eb — birra", ora: "20:00",
        richiesta: { id: "r0", importo: 50, aperta: false } },
      { uscente: false, chiamata: false, testo: "Ti chiedo 300 eb — garage", ora: "21:04",
        richiesta: { id: "r1", importo: 300, aperta: true } }
    ]
  },
  vistaConversazioneCoperta: {
    _vietato: ["555-0001"],
    _senza: ['data-action="salvaContatto"'],
    vistaConversazione: true,
    numeroAltro: "555-0001", chiaveFilo: "555-0001",
    raggiungibile: true, inRubrica: false, vuoto: false, coperto: true,
    voci: [{ uscente: false, chiamata: true, testo: "??? sta chiamando Zero.", ora: "03:12" }]
  },
  // In un gruppo non c'e' niente da chiamare e niente da salvare in rubrica:
  // c'e' l'uscita. Le bolle degli altri portano il nome di chi ha parlato.
  vistaConversazioneGruppo: {
    _con: ['data-action="gruppoEsci"', 'agent-bolla-mittente', 'agent-gruppo-membri'],
    _senza: ['data-action="chiama"', 'data-action="salvaContatto"'],
    vistaConversazione: true,
    gruppo: true, chiaveFilo: "g:abc123", numeroAltro: "",
    etichettaApp: "La banda", raggiungibile: true, vuoto: false, coperto: false,
    membriTesto: "Tu, Rogue, Kiwi", quantiMembri: 3,
    membri: [
      { numero: "555-0142", io: true, nome: "Tu" },
      { numero: "555-0001", io: false, nome: "Rogue" }
    ],
    voci: [
      { uscente: false, chiamata: false, mittente: "Rogue", testo: "si parte", ora: "21:04" },
      { uscente: true, chiamata: false, mittente: "", testo: "arrivo", ora: "21:05" }
    ]
  },
  vistaNuovoGruppo: {
    _con: ['data-action="gruppoCrea"', 'name="gruppoM-555-0001"'],
    candidati: [
      { numero: "555-0001", nome: "Rogue", nascosto: false },
      { numero: "555-0003", nome: "Kiwi", nascosto: false }
    ],
    haCandidati: true,
    esclusi: ["Fixer"], haEsclusi: true
  },
  vistaNuovoGruppoSenzaRubrica: {
    vistaNuovoGruppo: true,
    candidati: [], haCandidati: false, esclusi: [], haEsclusi: false
  },
  /* Phone: una sola App, tre linguette. Il tastierino e' quello che si apre
     per primo, e le lettere sotto le cifre ci devono essere. */
  vistaTelefono: {
    _con: ['data-action="cifra"', "agent-tasto-lettere", 'data-action="telefonoScheda"'],
    schedaTastierino: true, schedaRecenti: false, schedaContatti: false,
    telefonoScheda: "tastierino",
    telefonoSchede: [
      { chiave: "tastierino", icona: "i", etichetta: "Tastierino", attiva: true },
      { chiave: "recenti", icona: "i", etichetta: "Recenti", attiva: false, conteggio: 2 },
      { chiave: "contatti", icona: "i", etichetta: "Contatti", attiva: false }
    ],
    composto: "5550001",
    tasti: [{ cifra: "1", lettere: "" }, { cifra: "2", lettere: "ABC" }]
  },
  /* Nei recenti un numero coperto non si scrive, come in ogni altra vista. */
  vistaTelefonoRecenti: {
    vistaTelefono: true,
    _vietato: ["555-0002"],
    _senza: ["agent-tastierino"],
    schedaTastierino: false, schedaRecenti: true, schedaContatti: false,
    telefonoScheda: "recenti", telefonoSchede: [],
    recenti: [
      { idChiamata: "a", numero: "555-0001", nome: "Rogue", etichettaNumero: "555-0001",
        esito: "fatta", persa: false, gruppo: false, icona: "i", quando: "08/08 · 21:04" },
      { idChiamata: "b", numero: "555-0002", nome: "???", etichettaNumero: "",
        coperto: true, esito: "persa", persa: true, gruppo: false, icona: "i", quando: "08/08 · 03:12" }
    ],
    haRecenti: true
  },
  vistaTelefonoRecentiVuoti: {
    vistaTelefono: true,
    schedaTastierino: false, schedaRecenti: true, schedaContatti: false,
    telefonoScheda: "recenti", telefonoSchede: [], recenti: [], haRecenti: false
  },
  /* La rubrica dentro Phone: la ricerca, il tasto per aggiungere, e un
     numero coperto che non compare da nessuna parte. */
  vistaTelefonoContatti: {
    vistaTelefono: true,
    _vietato: ["555-0002"],
    _con: ['data-action="nuovo"', 'data-app="contatti"', "agent-cerca", 'data-action="apriContatto"'],
    schedaTastierino: false, schedaRecenti: false, schedaContatti: true,
    telefonoScheda: "contatti", telefonoSchede: [], mostraRubrica: true,
    soloPreferiti: false, ricerca: "", vuotoRubrica: "Rubrica vuota.",
    rubrica: [
      { id: "1", nome: "Rogue", iniziale: "R", numero: "555-0001", sotto: "555-0001", chiamabile: true, coperto: false },
      { id: "2", nome: "???", iniziale: "?", numero: "555-0002", sotto: "", chiamabile: true, coperto: true }
    ],
    haRubrica: true
  },
  /* I preferiti sono la stessa lista filtrata: niente ricerca, niente
     tasto per aggiungere — un preferito si marca da una scheda. */
  vistaTelefonoPreferiti: {
    vistaTelefono: true,
    _senza: ["agent-cerca", 'data-action="nuovo"'],
    schedaTastierino: false, schedaRecenti: false, schedaContatti: false,
    schedaPreferiti: true, telefonoScheda: "preferiti", telefonoSchede: [],
    mostraRubrica: true, soloPreferiti: true, ricerca: "",
    vuotoRubrica: "Nessun preferito.",
    rubrica: [
      { id: "1", nome: "Rogue", iniziale: "R", numero: "555-0001", sotto: "555-0001",
        chiamabile: true, coperto: false, preferito: true }
    ],
    haRubrica: true
  },
  vistaTelefonoPreferitiVuoti: {
    vistaTelefono: true,
    schedaPreferiti: true, telefonoScheda: "preferiti", telefonoSchede: [],
    mostraRubrica: true, soloPreferiti: true, ricerca: "",
    vuotoRubrica: "Nessun preferito.", rubrica: [], haRubrica: false
  },
  /* La scheda di un contatto: i tre comandi tondi, i dati, la cronologia.
     Su un contatto gia' in rubrica il tasto e' «modifica», non «salva». */
  vistaTelefonoScheda: {
    vistaTelefono: true,
    _con: ['data-action="chiudiContatto"', 'data-action="contattoPreferito"',
           'data-action="modifica"', "agent-contatto-comandi"],
    schedaContatto: true, telefonoScheda: "contatti", telefonoSchede: [],
    contatto: {
      numero: "555-0001", coperto: false, nome: "Rogue", iniziale: "R",
      sotto: "Fixer", note: "Non chiamare di giorno.", id: "1",
      inRubrica: true, preferito: true,
      righe: [{ etichetta: "Numero", valore: "555-0001" }],
      storico: [{ esito: "persa", persa: true, icona: "i", etichetta: "Chiamata persa", quando: "08/08 · 03:12" }],
      haStorico: true
    }
  },
  /* Su un numero coperto la scheda non scrive la cifra, non offre di
     salvarlo in rubrica e non ha la stella. */
  vistaTelefonoSchedaCoperta: {
    vistaTelefono: true,
    _vietato: ["555-0002"],
    _senza: ['data-action="salvaContatto"', 'data-action="contattoPreferito"'],
    schedaContatto: true, telefonoScheda: "recenti", telefonoSchede: [],
    contatto: {
      numero: "555-0002", coperto: true, nome: "???", iniziale: "?",
      sotto: "", note: "", id: "", inRubrica: false, preferito: false,
      righe: [], storico: [], haStorico: false
    }
  },
  vistaGladiator: {
    appCorrente: "gladiator", _con: ["app-gladiator"],
    composto: "", posta: "", agentInterno: true,
    gladiatore: null, candidati: [], haCandidati: false,
    bilancio: { duelli: 0, vinti: 0, persi: 0 }, haStorico: false, storico: [],
    sfida: { inArrivo: true, nome: "Rogue", amichevole: false,
             etichettaModo: "Classificata", posta: "" }
  },
  vistaGladiatorSenzaSfida: {
    vistaGladiator: true, composto: "", posta: "", agentInterno: false, sfida: null,
    _con: ['data-action="gladiatoreCambia"', 'data-action="sfida"', 'name="posta"', "agent-passo fatto"],
    _senza: ['name="gladiatore"'],
    gladiatore: { id: "g", nome: "Ronin", immagine: "r.png",
                  ferite: 40, armatura: 11, ref: 8, corpo: 8 },
    candidati: [{ id: "g", nome: "Ronin", scelto: true }], haCandidati: true, glScegli: false,
    trasf: { destinatari: [], vuoto: false, scelto: { nome: "Kiwi", iniziale: "K" } },
    bilancio: { duelli: 4, vinti: 3, persi: 1 }, haStorico: true,
    storico: [{ id: "1", avversario: "Kiwi", vinto: true, round: 5,
                etichettaModo: "Classificata", quando: "08/08" }]
  },
  // Gladiatore collegato, nessuno scelto da sfidare: niente tasti di sfida.
  vistaGladiatorChi: {
    vistaGladiator: true, composto: "", posta: "", agentInterno: false, sfida: null,
    _con: ['data-action="trasfA"', "agent-passo spento"],
    _senza: ['data-action="sfida"'],
    gladiatore: { id: "g", nome: "Ronin", immagine: "r.png", ferite: 40, armatura: 11, ref: 8 },
    candidati: [], glScegli: false,
    trasf: { destinatari: [{ numero: "555-0001", nome: "Rogue", iniziale: "R", sotto: "555-0001" }],
             vuoto: false, scelto: null },
    bilancio: { duelli: 0, vinti: 0, persi: 0 }, haStorico: false, storico: []
  },

  vistaGladiatorSenzaScheda: {
    vistaGladiator: true, composto: "", posta: "", agentInterno: false, sfida: null,
    gladiatore: null, candidati: [{ id: "g", nome: "Ronin", scelto: false }], glScegli: true,
    haCandidati: true, bilancio: { duelli: 0, vinti: 0, persi: 0 },
    haStorico: false, storico: [],
    _senza: ['data-action="sfida"']
  },
  vistaFortify: {
    appCorrente: "fortify", _con: ["app-fortify", "agent-fortify-pf", 'data-action="fortifyUsa"'],
    _senza: ['data-action="fortifyCopertura"'],
    bersaglio: "", marcatura: { bersaglio: "Portiera d'auto", pf: "25", quando: "21:04" },
    coperture: [], fortifyStorico: [
      { bersaglio: "Portiera d'auto", pf: "25", quando: "08/08 21:04", esito: "marcata, dado pronto" },
      { bersaglio: "muretto", pf: null, quando: "07/08 20:00", esito: "dado speso: 4" }
    ]
  },
  /* Senza marcatura: le coperture del manuale coi loro PF, da toccare. */
  vistaFortifyCoperture: {
    appCorrente: "fortify", vistaFortify: true,
    _con: ['data-action="fortifyCopertura"', 'data-copertura="motore"', "agent-fortify-cop scelta",
           'data-action="fortifyScandisci"'],
    bersaglio: "Blocco motore", marcatura: null, fortifyStorico: [],
    coperture: [
      { chiave: "motore", nome: "Blocco motore", pf: "50", scelta: true },
      { chiave: "finestrino", nome: "Finestrino blindato", pf: "15/30", scelta: false }
    ]
  },

  /* --- le App del DLC «Tutto sugli Agent» -------------------------- */

  vistaAlex: {
    appCorrente: "alex", _con: ["app-alex", "agent-cerca", 'data-action="alexTira"', "agent-alex-fonte",
      'data-action="alexAzzera"'],
    vistaAlex: true, ricerca: "watson", alexBonus: 3, alexGrande: true,
    alexHaDb: true, alexCercato: true, alexQuante: 3, alexFonti: "Database Urbano · Garden",
    alexRisultati: [
      { fonte: "Database Urbano", icona: "i", nome: "Afterlife", riga: "Locali · Watson", testo: "Il bar dei solitari." },
      { fonte: "Database Urbano", icona: "i", nome: "Watson", riga: "Zone", testo: "Distretto nord." },
      { fonte: "Garden", icona: "i", nome: "@zero", riga: "08/08 21:04", testo: "Watson stanotte e' blindata." }
    ],
    alexTroppi: false, alexCategorie: [], alexRecenti: [], alexUltimo: null
  },
  /* Prima di cercare: le categorie che hanno voci, le ricerche recenti e
     l'ultimo tiro con la scala dei VD. */
  vistaAlexApertura: {
    appCorrente: "alex", vistaAlex: true, ricerca: "",
    _con: ['data-action="alexScorciatoia"', 'data-categoria="locali"', 'data-testo="afterlife"',
           "agent-alex-soglia superata", 'data-action="home"'],
    _senza: ['data-action="alexAzzera"'],
    alexBonus: 2, alexHaDb: true, alexCercato: false, alexQuante: 0, alexFonti: "",
    alexRisultati: [], alexTroppi: false,
    alexCategorie: [{ chiave: "locali", nome: "Locali", conto: 4, attiva: false }],
    alexRecenti: [{ testo: "afterlife" }],
    alexUltimo: { totale: 16, dettaglio: "7 + 9", cerca: "afterlife", quando: "08/08 21:04",
      soglie: [{ vd: 13, nome: "Quotidiano", superata: true }, { vd: 17, nome: "Professionale", superata: false }] }
  },
  vistaAlexSenzaDb: {
    appCorrente: "alex", vistaAlex: true, ricerca: "",
    alexBonus: 2, alexHaDb: false, alexCercato: false,
    alexQuante: 0, alexFonti: "", alexRisultati: [], alexTroppi: false
  },
  vistaZpost: {
    // L'elenco non porta piu' il modulo: scrivere ha una schermata sua.
    appCorrente: "zpost", _con: ["app-zpost", 'data-action="zpostApri"', 'data-action="zpostNuova"',
      "agent-punto"],
    _senza: ['data-action="zpostInvia"', 'name="oggetto"'],
    vistaZpost: true, zpostScritte: false, composto: "",
    zpostLinguette: [
      { chiave: "ricevute", etichetta: "In arrivo", attiva: true },
      { chiave: "inviate", etichetta: "Inviate", attiva: false }
    ],
    zpostVuoto: false,
    zpostElenco: [
      { idVoce: "a", chi: "Wakako", iniziale: "W", oggetto: "Contratto",
        anteprima: "Allegato il percorso.", quando: "08/08 01:12", nuovo: true }
    ]
  },
  // Scrivere: la rubrica fra cui scegliere, il numero, oggetto e testo.
  vistaZpostScrivi: {
    appCorrente: "zpost", vistaZpost: true, zpostScrivi: true,
    _con: ['data-action="zpostInvia"', 'name="zpostRubrica"', 'name="composto"', "Wakako",
      'value="Fwd: Contratto"', "testo inoltrato"],
    _senza: ['data-action="zpostApri"', "agent-zpost-a"],
    zpostRisposta: null, haRubrica: true,
    zpostRubrica: [{ numero: "555-0001", nome: "Wakako" }],
    zpostOggetto: "Fwd: Contratto", zpostTesto: "testo inoltrato"
  },
  // Rispondere a un mittente coperto: il destinatario e' `???`, e il
  // numero non compare da nessuna parte — prima finiva nel campo.
  vistaZpostRispostaCoperta: {
    appCorrente: "zpost", vistaZpost: true, zpostScrivi: true,
    _con: ['data-action="zpostInvia"', "agent-zpost-a", "???", 'value="Re: Lavoro"'],
    _senza: ['name="composto"', 'name="zpostRubrica"'],
    _vietato: ["555-0666"],
    zpostRisposta: { nome: "???" }, haRubrica: true,
    zpostRubrica: [{ numero: "555-0001", nome: "Wakako" }],
    zpostOggetto: "Re: Lavoro", zpostTesto: ""
  },
  /* Una email aperta: si legge, si risponde, e il numero non ci va scritto. */
  vistaZpostAperta: {
    appCorrente: "zpost",
    _con: ['data-action="zpostRispondi"', 'data-action="zpostInoltra"', 'data-action="zpostCancella"'],
    _senza: ['data-action="zpostApri"'],
    _vietato: ["555-0001"],
    vistaZpost: true,
    zpostAperta: {
      idVoce: "a", oggetto: "Contratto", testo: "Ci vediamo alle due.",
      mittente: "Wakako", destinatario: "Io", coperto: false,
      uscente: false, quando: "08/08 01:12"
    }
  },
  vistaZpostVuoto: {
    appCorrente: "zpost", vistaZpost: true, zpostScritte: true, composto: "",
    zpostLinguette: [], zpostVuoto: true, zpostElenco: []
  },
  // Il proprio post ha il cestino, quello di un altro no; il proprio
  // commento ha la x. Il campo del commento compare solo sul post aperto.
  /* Garden ha la forma di un social: feed con le linguette «Per te» e «I
     tuoi post», il testo che apre il post, il tasto per scrivere che
     galleggia. Il numero non compare mai: l'autore e' un @handle. */
  vistaGarden: {
    appCorrente: "garden",
    _con: ["app-garden", 'data-action="gardenCuore"', 'data-action="gardenFeed"',
           'data-action="gardenApri"', 'data-action="gardenScrivi"', 'data-action="gardenCancella"',
           "agent-x-post", "@ez_8", "Stasera all", "fa-solid fa-heart"],
    _senza: ['name="testo"', 'name="gardenCommento"'],
    _vietato: ["555-0142"],
    vistaGarden: true, gardenFeed: true, gardenPuoScrivere: true, gardenVuoto: false,
    gardenSchede: [{ chiave: "tutti", etichetta: "Per te", attiva: true },
                   { chiave: "miei", etichetta: "I tuoi post", attiva: false }],
    gardenVoci: [
      { id: "1", autore: "EZ-8", handle: "@ez_8", iniziale: "E", tinta: "hsl(10 65% 62%)",
        testo: "Stasera all'Atlantis.", quando: "01:12", cuori: 3, acceso: true, mio: true, risposte: 1 }
    ]
  },
  // Il post di un altro: niente cestino, cuore spento.
  vistaGardenAltrui: {
    appCorrente: "garden", vistaGarden: true, gardenFeed: true, gardenPuoScrivere: true, gardenVuoto: false,
    _con: ['data-action="gardenApri"', "fa-regular fa-heart"],
    _senza: ['data-action="gardenCancella"'],
    gardenSchede: [],
    gardenVoci: [
      { id: "2", autore: "Rogue", handle: "@rogue", iniziale: "R", testo: "Lavoro pulito.", quando: "—",
        cuori: 0, acceso: false, mio: false, risposte: 0 }
    ]
  },
  // Il post aperto: le risposte sotto, la x solo sulla propria, e il campo
  // per rispondere in fondo.
  vistaGardenAperto: {
    appCorrente: "garden", vistaGarden: true, gardenAperto: true, gardenPuoScrivere: true,
    _con: ['data-action="gardenCommenta"', 'name="gardenCommento"', 'data-commento="c1"',
           "In risposta a", "Ci vediamo dentro.", 'data-action="gardenApri" data-id=""'],
    _senza: ['data-commento="c2"', 'data-action="gardenScrivi"'],
    gardenCaratteri: 280,
    gardenPost: { id: "1", autore: "EZ-8", handle: "@ez_8", iniziale: "E", testo: "Stasera all'Atlantis.",
                  cuori: 3, acceso: false, mio: false, risposte: 2, data: "08/08 01:12" },
    gardenHaRisposte: true,
    gardenRisposte: [
      { id: "c1", autore: "Zero", handle: "@zero", iniziale: "Z", testo: "Ci vediamo dentro.", quando: "01:20", mio: true },
      { id: "c2", autore: "Nix", handle: "@nix", iniziale: "N", testo: "Quanto paga?", quando: "01:22", mio: false }
    ]
  },
  // Scrivere: una schermata sua col contatore, e il tasto parte spento.
  vistaGardenScrivi: {
    appCorrente: "garden", vistaGarden: true, gardenScrivi: true, gardenPuoScrivere: true,
    _con: ['name="testo"', 'maxlength="280"', 'data-contatore="garden"', 'data-serve-testo="garden" disabled',
           'data-action="gardenPubblica"', "@zero"],
    _senza: ['data-action="gardenFeed"'],
    gardenCaratteri: 280,
    gardenIo: { iniziale: "Z", tinta: "red", handle: "@zero", nome: "Zero" }
  },
  vistaGardenVuoto: {
    appCorrente: "garden", vistaGarden: true, gardenFeed: true, gardenPuoScrivere: false,
    _senza: ['data-action="gardenScrivi"'],
    gardenVuoto: true, gardenVuotoTesto: "La Patch è vuota.", gardenVoci: [], gardenSchede: []
  },
  vistaBangme: {
    appCorrente: "bangme",
    _con: ["app-bangme", 'data-action="trasfImporto"', 'data-action="bangInvia"', "Invia 200 eb a Rogue",
           "data-trasf-importo", "agent-passo fatto", "Sul conto ti restano", 'data-saldo="4000"'],
    _senza: ['data-action="trasfNumero"'],
    vistaBangme: true, eddies: 4000, eddiesNoti: true,
    trasf: { chiedi: false, destinatari: [], vuoto: false,
      scelto: { nome: "Rogue", iniziale: "R" }, importo: 200,
      importi: [{ valore: 50, etichetta: "50", scelto: false }, { valore: 200, etichetta: "200", scelto: true }],
      pronto: true, chi: "Rogue", formato: "CPRX.TransferSend", etichetta: "Invia 200 eb a Rogue",
      restano: 3800, saldo: 4000, sotto: false }
  },
  // Primo passo: la rubrica da toccare, «quanto» spento, nessun tasto
  // d'invio. Il numero coperto resta solo in data-numero.
  vistaBangmeAChi: {
    vistaBangme: true, appCorrente: "bangme", eddies: 4000, eddiesNoti: true,
    _con: ['data-action="trasfA"', 'data-action="trasfNumero"', "agent-passo spento"],
    _senza: ['data-action="bangInvia"', 'data-action="trasfImporto"'],
    _vietato: ["555-0666"],
    trasf: { chiedi: false, destinatari: [
        { numero: "555-0001", nome: "Rogue", iniziale: "R", sotto: "555-0001" },
        { numero: "555-0666", nome: "???", iniziale: "?", sotto: "" }
      ], vuoto: false, scelto: null, importo: "", importi: [], pronto: false,
      chi: "", formato: "CPRX.TransferSend", etichetta: "Scegli quanto", restano: null, saldo: 4000, sotto: false }
  },

  vistaHustool: {
    appCorrente: "hustool", _con: ["app-hustool", 'data-action="husLavoretto"', 'data-lavoro="fila"',
      "agent-hus-esito", "agent-hus-frase"],
    vistaHustool: true, husPaga: 10, husMinuti: 30, husVuoto: false, husTotale: 20,
    husOfferte: [
      { chiave: "fila", nome: "Fare la fila all'ufficio permessi" },
      { chiave: "cane", nome: "Portare fuori un cane cyber" },
      { chiave: "spesa", nome: "Fare la spesa per un anziano" }
    ],
    husUltimo: { nome: "Portare fuori un cane cyber", esito: "Lavoretto concluso",
      frase: "Fatto e pagato.", pagaTesto: "+10 eb", male: false, guai: false, quando: "08/08 11:04" },
    husStorico: [
      { titolo: "Portare fuori un cane cyber", sotto: "Lavoretto concluso", quando: "08/08 11:04", pagaTesto: "+10", male: false, guai: false },
      { titolo: "Lavoretto andato male", sotto: "", quando: "07/08 09:00", pagaTesto: "0", male: true, guai: false }
    ]
  },
  /* I guai: l'esito tinge il riquadro, e il master lo vede in console. */
  vistaHustoolGuai: {
    appCorrente: "hustool", vistaHustool: true, husPaga: 10, husMinuti: 30,
    _con: ["agent-hus-esito  guai"],
    husVuoto: false, husTotale: 10, husOfferte: [],
    husUltimo: { nome: "Consegnare un pacco", esito: "Concluso, con dei guai", frase: "Pagato, ma...",
      pagaTesto: "+10 eb", male: false, guai: true, quando: "08/08 11:04" },
    husStorico: []
  },
  vistaHustoolVuoto: {
    appCorrente: "hustool", vistaHustool: true, husPaga: 10, husMinuti: 30,
    _con: ['data-action="husLavoretto"'], _senza: ["agent-hus-esito"],
    husVuoto: true, husTotale: 0, husStorico: [], husUltimo: null,
    husOfferte: [{ chiave: "fila", nome: "Fila" }]
  },
  vistaRoachAttesa: {
    appCorrente: "roachrace", _con: ["app-roachrace", 'data-action="roachPunta"', "data-roach-conto", 'data-roach-quanti="0"', "data-roach-tot"],
    _senza: ['data-action="roachApri"', "disabled"],
    vistaRoach: true, roachAttesa: true, roachPuoPuntare: true, roachSecondi: 42,
    roachApertoDa: "Zero", roachRighe: [
      { indice: 0, nome: "Blattarella", colore: "#ff5f9e", quanti: 7, mio: true, posto: 2, pos: "0.420" },
      { indice: 1, nome: "Glitch", colore: "#ff7a1a", quanti: 4, mio: false, posto: 1, pos: "0.610" }
    ],
    roachTot: 4, roachGiocatori: 1, roachHoPuntato: true, roachMia: "Blattarella",
    roachCorse: 3, roachVinte: 1, roachHaClassifica: true,
    roachClassifica: [{ nome: "Zero", corse: 3, vinte: 1, io: true }]
  },
  vistaRoachChiusa: {
    appCorrente: "roachrace", _con: ["disabled"],
    vistaRoach: true, roachAttesa: true, roachPuoPuntare: false, roachSecondi: 3,
    roachApertoDa: "Zero", roachRighe: [
      { indice: 0, nome: "Blattarella", colore: "#ff5f9e", quanti: 7, mio: true, posto: 2, pos: "0.420" },
      { indice: 1, nome: "Glitch", colore: "#ff7a1a", quanti: 4, mio: false, posto: 1, pos: "0.610" }
    ],
    roachTot: 4, roachGiocatori: 1, roachHoPuntato: false,
    roachCorse: 0, roachVinte: 0, roachHaClassifica: false, roachClassifica: []
  },
  vistaRoachGara: {
    appCorrente: "roachrace", _con: ['data-corsia="0"', "--roach-pos: 0.420"],
    _senza: ['data-action="roachApri"', 'data-action="roachPunta"'],
    vistaRoach: true, roachGara: true, roachRighe: [
      { indice: 0, nome: "Blattarella", colore: "#ff5f9e", quanti: 7, mio: true, posto: 2, pos: "0.420" },
      { indice: 1, nome: "Glitch", colore: "#ff7a1a", quanti: 4, mio: false, posto: 1, pos: "0.610" }
    ],
    roachHoPuntato: true, roachMia: "Blattarella",
    roachCorse: 3, roachVinte: 1, roachHaClassifica: false, roachClassifica: []
  },
  vistaRoachFinita: {
    appCorrente: "roachrace", _con: ['data-action="roachApri"', "agent-roach-arrivo"],
    vistaRoach: true, roachFinita: true, roachRighe: [
      { indice: 0, nome: "Blattarella", colore: "#ff5f9e", quanti: 7, mio: true, posto: 2, pos: "0.420" },
      { indice: 1, nome: "Glitch", colore: "#ff7a1a", quanti: 4, mio: false, posto: 1, pos: "0.610" }
    ],
    roachArrivi: [
      { indice: 0, nome: "Blattarella", colore: "#ff5f9e", quanti: 7, mio: true, posto: 2, pos: "0.420" },
      { indice: 1, nome: "Glitch", colore: "#ff7a1a", quanti: 4, mio: false, posto: 1, pos: "0.610" }
    ], roachPodio: [], roachPrimo: "Glitch",
    roachTot: 4, roachGiocatori: 1, roachHoPuntato: true, roachHoVinto: false,
    roachMia: "Blattarella", roachMioPosto: 2,
    roachCorse: 3, roachVinte: 1, roachHaClassifica: false, roachClassifica: []
  },
  vistaRoachVergine: {
    appCorrente: "roachrace", _con: ['data-action="roachApri"'],
    _senza: ["data-roach-conto", "data-corsia"],
    vistaRoach: true, roachNessuna: true, roachCorse: 0, roachVinte: 0,
    roachHaClassifica: false, roachClassifica: []
  },
  vistaWatchbox: {
    appCorrente: "watchbox", _con: ["app-watchbox", 'data-action="watchAvvia"'],
    vistaWatchbox: true, watchInterno: false, watchLato: 20, watchVd: 13,
    watchMinuti: 5, watchStanza: "", watchAttivo: false, watch: null
  },
  vistaWatchboxAttiva: {
    appCorrente: "watchbox", _con: ['data-action="watchSpegni"', "agent-watch-mappa", "agent-watch-cella accesa",
      "agent-watch-allarme", "Passi nel corridoio"],
    _senza: ['data-action="watchAvvia"'],
    vistaWatchbox: true, watchInterno: false, watchLato: 20, watchVd: 13,
    watchMinuti: 5, watchStanza: "", watchAttivo: true,
    watch: { stanza: "Retro del bar", quando: "08/08 01:12" },
    watchAllarmi: [{ quando: "08/08 03:40", nota: "Passi nel corridoio" }],
    watchCelle: Array.from({ length: 36 }, (_, i) => ({ accesa: i === 14 }))
  },
  /* Accesa e senza allarmi: la stanza e' tranquilla, e lo dice. */
  vistaWatchboxQuieta: {
    appCorrente: "watchbox", _senza: ["agent-watch-allarme", "agent-watch-cella accesa"],
    vistaWatchbox: true, watchInterno: false, watchLato: 20, watchVd: 13,
    watchMinuti: 5, watchStanza: "", watchAttivo: true,
    watch: { stanza: "Retro del bar", quando: "08/08 01:12" },
    watchAllarmi: [], watchCelle: [{ accesa: false }, { accesa: false }]
  },
  /* Con un Agent interno WatchBox non parte: il tasto non c'e' proprio. */
  vistaWatchboxInterno: {
    appCorrente: "watchbox", _senza: ['data-action="watchAvvia"'],
    vistaWatchbox: true, watchInterno: true, watchLato: 20, watchVd: 13,
    watchMinuti: 5, watchStanza: "", watchAttivo: false, watch: null
  },
  vistaBrainwasher: {
    appCorrente: "brainwasher", _con: ["app-brainwasher", 'data-action="bwSessione"'],
    vistaBrainwasher: true, bwGiorni: 7, bwFatte: 4, bwPercento: 57,
    bwCompleto: false, bwOggiFatta: false, bwEsito: null, bwPrima: false,
    bwSessioni: [
      { numero: 1, fatta: true, oggi: false },
      { numero: 5, fatta: false, oggi: true },
      { numero: 6, fatta: false, oggi: false }
    ]
  },
  vistaBrainwasherCompleto: {
    appCorrente: "brainwasher", _con: ['data-action="bwChiudi"'],
    _senza: ['data-action="bwSessione"'],
    vistaBrainwasher: true, bwGiorni: 7, bwFatte: 7, bwPercento: 100,
    bwCompleto: true, bwOggiFatta: true, bwEsito: "prima", bwPrima: true,
    bwSessioni: [{ numero: 1, fatta: true, oggi: false }]
  },
  /* Elflines con le regole del manuale. La creazione: nove STAT a tendina
     da 3 a 8 (niente FORTUNA), le abilita' da 0 a 6 con la Magia spenta
     finche' non si compra la pietra, i due contatori dal vivo. La scheda:
     quattro linguette, e nessuna traccia della versione inventata. */
  vistaElflinesCrea: {
    appCorrente: "elflines",
    _con: ["data-elo-crea", 'data-action="eloCrea"', 'name="eloNome"', 'name="eloStat-int"',
           'name="eloStat-emp"', '<option value="3" >3</option>', '<option value="8" >8</option>',
           'data-elo-conta="stat"', 'data-elo-conta="abilita"', 'name="eloPietra"',
           'name="eloAbil-elfico"', 'name="eloAbil-magia" disabled', "data-elo-pf", 'data-action="eloAnnulla"'],
    _senza: ['name="eloStat-luck"', 'name="elfClasse"', 'name="elfLivello"', 'type="text" name="eloStat'],
    vistaElflines: true, eloCrea: true, eloNome: "", eloElfline: "",
    eloRegole: "regole", eloPuntiStat: 50, eloPuntiAbilita: 60, eloPietraPrezzo: 10,
    eloTitoli: [{ valore: "", etichetta: "Nessuno", scelto: true }, { valore: "ref", etichetta: "Bowmaster", scelto: false }],
    eloStatModulo: [
      { chiave: "int", sigla: "INT", opzioni: [{ valore: 3, scelto: false }, { valore: 6, scelto: true }, { valore: 8, scelto: false }] },
      { chiave: "emp", sigla: "EMP", opzioni: [{ valore: 5, scelto: true }] }
    ],
    eloAbilitaModulo: [
      { chiave: "elfico", nome: "Lingua (Elfico)", stat: "INT", lingua: true, opzioni: [{ valore: 4, scelto: true }, { valore: 6, scelto: false }] },
      { chiave: "arco", nome: "Tiro con l'Arco", stat: "RIF", x2: true, opzioni: [{ valore: 0, scelto: true }] },
      { chiave: "magia", nome: "Magia", stat: "INT", magia: true, opzioni: [{ valore: 0, scelto: true }] }
    ]
  },
  /* Un account della versione inventata: niente scheda, l'avviso e il tasto
     per ricrearlo. */
  vistaElflinesVecchio: {
    appCorrente: "elflines", _con: ['data-action="eloNuovo"', "Account da rifare"],
    _senza: ["agent-elo-stat", 'data-action="eloScheda"'],
    vistaElflines: true, eloCollegato: false, eloVecchio: true, eloRequisiti: "visore"
  },
  vistaElflinesVuoto: {
    appCorrente: "elflines", _con: ['data-action="eloNuovo"', "visore"],
    vistaElflines: true, eloCollegato: false, eloVecchio: false, eloRequisiti: "visore"
  },
  vistaElflines: {
    appCorrente: "elflines",
    _con: ["app-elflines", 'data-action="eloScheda"', 'data-scheda="magia"', "agent-elo-stat-voce",
           'data-action="eloSaliApri"', 'data-action="eloMorte"', 'data-action="eloPf"',
           "Daeric", "Bowmaster", "&#123;Nature", "Night City Airgap", "Razorfire Caverns",
           'data-action="eloScendi"', 'data-action="eloAbbonamento"'],
    _senza: ['data-action="elfConta"', "agent-elf-attr", 'name="eloNome"', "Revive"],
    vistaElflines: true, eloCollegato: true, eloInElfo: true, puoScrivere: true,
    eloSchede: [{ chiave: "elfo", etichetta: "Elfo", attiva: true }, { chiave: "magia", etichetta: "Magia", attiva: false }],
    elo: { nome: "Daeric Sylar", iniziale: "DS", elfline: "Nature_Thorns", server: "Night City Airgap",
           campo: "Razorfire Caverns", rango: 4, rangoMax: 10, rangoPct: 40, titolo: "Bowmaster", oro: "1.250" },
    eloPf: { attuali: 32, max: 40, grave: 20, morte: 5, pct: 80 },
    eloStat: [{ chiave: "int", sigla: "INT", valore: 5 }, { chiave: "ref", sigla: "RIF", valore: 10, cresciuta: true }],
    eloAbbonamento: { incluso: false, attivo: true, testo: "Attivo · 20 eb al mese" },
    eloPuoSalire: true, eloPuoScendere: true
  },
  /* Salire dal Rango 3 in giu': una STAT, le altre spente se gia' a 10. */
  vistaElflinesSaliStat: {
    appCorrente: "elflines",
    _con: ['data-action="eloSali" data-stat="ref"', "disabled", "Al Rango 3"],
    _senza: ['data-action="eloSaliApri">\n        <i class="fa-solid fa-arrow-up">', "data-elo-due"],
    vistaElflines: true, eloCollegato: true, eloInElfo: true, puoScrivere: true,
    elo: { nome: "Nyx", rango: 2, rangoMax: 10, titolo: "", aspira: "Bladedancer" },
    eloPf: { attuali: 40, max: 40 }, eloStat: [], eloAbbonamento: { incluso: true, testo: "Compreso" },
    eloSali: { prossimo: 3, stat: true, nota: "nota", titoloInArrivo: true,
               voci: [{ chiave: "ref", sigla: "RIF", valore: 8, possibile: true },
                      { chiave: "dex", sigla: "DES", valore: 10, possibile: false }] }
  },
  /* Dal Rango 4: un'abilita' x2, o due normali spuntate. */
  vistaElflinesSaliAbilita: {
    appCorrente: "elflines",
    _con: ['data-action="eloSali" data-abilita="arco"', "data-elo-due", 'name="eloDue" value="percezione"', "6→8"],
    _senza: ["data-stat="],
    vistaElflines: true, eloCollegato: true, eloInElfo: true, puoScrivere: true,
    elo: { nome: "Nyx", rango: 4, rangoMax: 10, titolo: "Bladedancer" },
    eloPf: { attuali: 40, max: 40 }, eloStat: [], eloAbbonamento: { incluso: true, testo: "Compreso" },
    eloSali: { prossimo: 5, stat: false, nota: "nota",
               doppie: [{ chiave: "arco", nome: "Tiro con l'Arco", livello: 6, dopo: 8 }],
               singole: [{ chiave: "percezione", nome: "Percezione", livello: 2, dopo: 4 }] }
  },
  vistaElflinesMalato: {
    appCorrente: "elflines", _con: ['data-action="eloGuarisci"', "malata", "Revive"],
    vistaElflines: true, eloCollegato: true, eloInElfo: true, puoScrivere: true,
    elo: { nome: "Bur", rango: 2, rangoMax: 10, malattia: true },
    eloTassa: "2.000",
    eloPf: { attuali: 25, max: 25 },
    eloStat: [{ chiave: "move", sigla: "MOV", valore: 1, malata: true }],
    eloAbbonamento: { incluso: true, testo: "Compreso" }
  },
  vistaElflinesAbilita: {
    appCorrente: "elflines", _con: ["agent-elo-abil-base", "Tiro con l", "×2", "agent-elo-piega"],
    vistaElflines: true, eloCollegato: true, eloInAbilita: true, puoScrivere: true,
    elo: { nome: "Daeric", rango: 4, rangoMax: 10 },
    eloAbilitaUsate: [{ chiave: "arco", nome: "Tiro con l'Arco", stat: "RIF", livello: 8, base: 18, x2: true, cresciuta: true }],
    eloAbilitaVuote: [{ chiave: "navigare", nome: "Pilotare", stat: "RIF", livello: 0, base: 10 }]
  },
  vistaElflinesZaino: {
    appCorrente: "elflines",
    _con: ['data-action="eloCompra" data-chiave="arco"', 'data-action="eloTogli" data-chiave="freccia"',
           'data-action="eloCompraGp" data-eb="20"', 'name="eloOroImporto"', "/10", "Speedheal"],
    vistaElflines: true, eloCollegato: true, eloInZaino: true, puoScrivere: true,
    elo: { nome: "Daeric", rango: 4, rangoMax: 10, oro: "180" },
    eloPacchi: [{ eb: 20, gp: "2.000" }],
    eloArmeria: [
      { chiave: "arco", nome: "Arco", cpr: "Arco", prezzo: "100", quanti: 0, puoComprare: true },
      { chiave: "freccia", nome: "Frecce", cpr: "Freccia base", prezzo: "10", lotto: 10, quanti: 20, puoComprare: true },
      { chiave: "erbe", nome: "Erbe Sacre", cpr: "Speedheal", prezzo: "50", quanti: 0, puoComprare: false }
    ]
  },
  /* La magia sintonizzata, in modo «evolvi»: un «tieni» per incantesimo. */
  vistaElflinesMagia: {
    appCorrente: "elflines",
    _con: ["Zazzowavinfizz", 'data-action="eloEvolvi" data-chiave="miasmaWave"', "potenziato",
           'data-action="eloPietre" data-pacco="10"', 'data-action="eloBreccia"', 'data-action="eloCorrotta"'],
    _senza: ['data-action="eloSintonizza"', 'data-action="eloPotenzia"'],
    vistaElflines: true, eloCollegato: true, eloInMagia: true, puoScrivere: true,
    elo: { nome: "ElfYou", rango: 1, rangoMax: 10 },
    eloMagia: { pietre: 2, sintonia: true, nomePietra: "Zazzowavinfizz", livello: 2, base: 10,
                puoCambiare: true, prezzo: 10, pacco: { quante: 10, prezzo: 80 },
                incantesimi: [{ chiave: "miasmaWave", nome: "Onda di Miasma", sillaba: "wavin", potenziato: true }] },
    eloMagiaEvolvi: true
  },
  vistaElflinesMagiaSenza: {
    appCorrente: "elflines", _con: ['data-action="eloSintonizza"', "Nessuna Pietra"],
    _senza: ['data-action="eloEvolvi"', 'data-action="eloCorrotta"'],
    vistaElflines: true, eloCollegato: true, eloInMagia: true, puoScrivere: true,
    elo: { nome: "ElfYou", rango: 0, rangoMax: 10 },
    eloMagia: { pietre: 1, sintonia: false, puoSintonizzare: true, prezzo: 10, pacco: { quante: 10, prezzo: 80 } }
  },
  vistaElflinesModulo: {
    appCorrente: "elflines",
    _con: ['data-action="eloSalva"', 'name="eloCampo"', 'value="Autumn Palace" selected', 'data-action="eloElimina"'],
    _senza: ['name="eloStat-', 'name="eloAspira"'],
    vistaElflines: true, eloCollegato: true, eloModulo: true, eloHaTitolo: true,
    eloNome: "Daeric", eloElfline: "",
    eloCampi: [{ valore: "Elfhold", etichetta: "Elfhold" }, { valore: "Autumn Palace", etichetta: "Autumn Palace", scelto: true }]
  },
  vistaBigIaaa: {
    appCorrente: "bigiaaa", _con: ["app-bigiaaa", 'data-action="iaaaCommuta"'],
    vistaBigIaaa: true, iaaaAcceso: true, iaaaBonus: 3, iaaaBase: 2, iaaaGrande: 3,
    _con: ["agent-iaaa-registro", "Ricerca «afterlife»", "agent-voce spento"],
    iaaaTelemetria: [
      { icona: "i", testo: "Ricerca «afterlife»", quando: "08/08 21:04", spento: false },
      { icona: "i", testo: "Rubrica sincronizzata · 4 contatti", quando: "", spento: false },
      { icona: "i", testo: "Posizione GPS · spenta", quando: "", spento: true }
    ]
  },
  /* Sentinel: i due VD del manuale, i nodi, il riavvio. */
  vistaSentinel: {
    appCorrente: "sentinel",
    _con: ["app-sentinel", 'data-action="sentScansiona"', 'data-action="sentRiavvia"',
           'data-action="sentQualita"'],
    vistaSentinel: true, sentQualita: "standard", sentQualitaNome: "Qualita' standard",
    sentVdRemoto: 21, sentVdDiretto: 17,
    sentQualitaScelte: [
      { chiave: "bassa", etichetta: "Bassa", scelta: false },
      { chiave: "standard", etichetta: "Standard", scelta: true }
    ],
    sentNodi: [
      { nome: "Questo Agent", meta: "Un Breacher a 20 m lo apre con VD 21", sicuro: false, stato: "Esposto" },
      { nome: "Big IAAA", meta: "Trasmissione continua", sicuro: false, stato: "Esposto" }
    ],
    sentPulito: false, sentEsposti: 2, sentRiavvio: "08/08 01:12", sentMinuti: 5,
    sentRegistro: [{ quando: "08/08 01:12", testo: "controscansione: 19", buono: false }],
    sentHaRegistro: true
  },
  /* Un Agent interno non si hackera col Breacher: il perimetro e' pulito e
     il registro non c'e' ancora. */
  vistaSentinelPulito: {
    appCorrente: "sentinel", vistaSentinel: true,
    sentQualita: "alta", sentQualitaNome: "Alta qualita'",
    sentVdRemoto: 24, sentVdDiretto: 21, sentQualitaScelte: [],
    sentNodi: [{ nome: "Questo Agent", meta: "Interno", sicuro: true, stato: "Sicuro" }],
    sentPulito: true, sentEsposti: 0, sentRiavvio: "", sentMinuti: 5,
    sentRegistro: [], sentHaRegistro: false
  },
  /* Patch Pro: le bozze hanno i tasti pubblica ed elimina, le altre no. */
  /* Patch Pro: lo studio. Cruscotto con i quattro numeri, il grafico a
     due serie, l'editor col contatore e le bozze con modifica, cestino e
     pubblica. */
  vistaPatchpro: {
    appCorrente: "patchpro",
    _con: ["app-patchpro", 'data-action="patchScheda"', 'data-action="patchBozza"',
           'data-action="patchPubblica"', 'data-action="patchModifica"', 'data-action="patchElimina"',
           'name="patchTesto"', 'data-contatore="patch"', "agent-studio-numero", "agent-studio-pila",
           "Convoglio a Watson", "@zero"],
    vistaPatchpro: true, patchScheda: "bozze", patchInBozze: true, patchPuoScrivere: true,
    patchIo: { nome: "Zero", handle: "@zero", iniziale: "Z", tinta: "red" },
    patchSchede: [
      { chiave: "bozze", etichetta: "Bozze", conta: 1, attiva: true },
      { chiave: "pubblicate", etichetta: "Pubblicati", conta: 3, attiva: false }
    ],
    patchNumeri: [{ valore: 3, etichetta: "Post", icona: "i" }, { valore: 7, etichetta: "Cuori", icona: "i" }],
    patchSettimana: [{ etichetta: "L", post: 2, risposte: 1, totale: 3, altezzaPost: 66, altezzaRisposte: 33 },
                     { etichetta: "M", post: 0, risposte: 0, totale: 0, altezzaPost: 0, altezzaRisposte: 0, oggi: true }],
    patchCaratteri: 280, patchTestoEditor: "", patchInModifica: false,
    patchElenco: [{ id: "1", testo: "Convoglio a Watson. Sei ore.", quando: "01:12", caratteri: 28 }],
    patchVuoto: false
  },
  // Riprendere una bozza: l'editor la porta dentro e il tasto dice «Aggiorna».
  vistaPatchproModifica: {
    appCorrente: "patchpro", vistaPatchpro: true, patchInBozze: true, patchPuoScrivere: true,
    _con: ["Stai modificando una bozza", "Aggiorna", "Convoglio a Watson", "agent-studio-bozza aperta"],
    patchSchede: [], patchNumeri: [], patchSettimana: [], patchCaratteri: 280,
    patchTestoEditor: "Convoglio a Watson.", patchInModifica: true,
    patchElenco: [{ id: "1", testo: "Convoglio a Watson.", quando: "01:12", caratteri: 19, aperta: true }]
  },
  // Pubblicati, migliori e risposte aprono il post in Garden.
  vistaPatchproPubblicate: {
    appCorrente: "patchpro", vistaPatchpro: true, patchInPubblicate: true, patchPuoScrivere: true,
    _con: ['data-action="patchApriGarden" data-id="p1"', "agent-studio-stat"],
    _senza: ['name="patchTesto"'],
    patchSchede: [], patchNumeri: [], patchSettimana: [],
    patchElenco: [{ id: "p1", testo: "Stasera.", quando: "01:12", cuori: 4, risposte: 2 }]
  },
  vistaPatchproTop: {
    appCorrente: "patchpro", vistaPatchpro: true, patchInTop: true, patchPuoScrivere: true,
    _con: ["agent-studio-posto", 'data-id="p1"', "width: 100%"],
    patchSchede: [], patchNumeri: [], patchSettimana: [],
    patchElenco: [{ id: "p1", posto: 1, testo: "Stasera.", cuori: 4, risposte: 2, punti: 6, pct: 100 }]
  },
  vistaPatchproRisposte: {
    appCorrente: "patchpro", vistaPatchpro: true, patchInRisposte: true, patchPuoScrivere: true,
    _con: ["Sul tuo post", "@rogue", 'data-action="patchApriGarden"'],
    patchSchede: [], patchNumeri: [], patchSettimana: [],
    patchElenco: [{ id: "p1", autore: "Rogue", handle: "@rogue", iniziale: "R", tinta: "red",
                    testo: "Ci sto.", quando: "01:30", suPost: "Stasera." }]
  },
  vistaPatchproVuoto: {
    appCorrente: "patchpro", vistaPatchpro: true, patchInRisposte: true, patchPuoScrivere: true,
    _con: ["Nessuno ti ha ancora risposto."],
    _senza: ['data-action="patchBozza"', 'data-action="patchPubblica"'],
    patchSchede: [], patchNumeri: [], patchSettimana: [], patchElenco: [], patchVuoto: true,
    patchVuotoTesto: "Nessuno ti ha ancora risposto."
  },
  /* Braindance: la libreria e' l'archivio condiviso, e nell'App non c'e' un
     solo tasto di scrittura — come nell'NCPD. Il VD compare solo quando lo
     shard ne ha uno. */
  vistaBraindance: {
    appCorrente: "braindance",
    _con: ["app-braindance", 'data-action="bdRiproduci"', 'data-action="bdFiltro"',
           'data-action="bdSalta"', 'data-action="bdScegli"', "agent-bd-onda"],
    _senza: ['data-action="fascicoloNuovo"', 'data-action="bdSalva"', 'name="bdTitolo"'],
    vistaBraindance: true, bdVuota: false, bdHaShard: true, bdPuoScrivere: true,
    bdTitolo: "Notte all'Atlantis", bdAutore: "EZ-8 · CONCERTO",
    bdMeta: "REGISTRAZIONE AUTORIZZATA", bdGenere: "Legale", bdGenereChiave: "legale",
    bdIllegale: false, bdDurata: "4:00", bdOnda: [40, 72, 55], bdVd: 0,
    bdAvviso: "Registrazione autorizzata.", bdVisto: true,
    bdFiltri: [{ chiave: "vista", etichetta: "Vista", acceso: true },
               { chiave: "emozioni", etichetta: "Emozioni", acceso: false }],
    bdLibreria: [
      { id: "1", titolo: "Notte all'Atlantis", autore: "EZ-8", meta: "Legale · 4′",
        genere: "legale", corrente: true, visto: true }
    ]
  },
  /* Uno shard con una soglia: la riga della prova c'e', e il filo rosso
     della riga marca il BD nero. */
  vistaBraindanceNero: {
    appCorrente: "braindance", vistaBraindance: true,
    _con: ["VD 15", "agent-bd-avviso illegale", "agent-punto"],
    bdVuota: false, bdHaShard: true, bdPuoScrivere: true,
    bdTitolo: "Ultimo respiro", bdAutore: "SCROLLER · BD NERO", bdMeta: "SNUFF",
    bdGenere: "Illegale", bdGenereChiave: "illegale", bdIllegale: true,
    bdDurata: "2:00", bdOnda: [30, 90], bdVd: 15,
    bdAvviso: "BD nero: rischio di danno neurale permanente.", bdVisto: false,
    bdFiltri: [{ chiave: "tatto", etichetta: "Tatto", acceso: true }],
    bdLibreria: [
      { id: "2", titolo: "Ultimo respiro", autore: "SCROLLER", meta: "Illegale · 2′",
        genere: "illegale", corrente: true, visto: false }
    ]
  },
  /* Libreria vuota: niente lettore, e la nota che dice chi mette in circolo
     gli shard. Il tasto per riprodurre non deve comparire. */
  vistaBraindanceVuota: {
    appCorrente: "braindance", vistaBraindance: true,
    _senza: ['data-action="bdRiproduci"', 'data-action="bdFiltro"'],
    bdVuota: true, bdHaShard: false, bdPuoScrivere: true,
    bdOnda: [], bdFiltri: [], bdLibreria: []
  },
  /* La striscia di notifica. Si rende fuori dalle viste, come il dock e la
     barra di stato: qualunque contesto la accende, e il numero coperto qui
     resta coperto come ovunque. */
  vistaBanner: {
    vistaFortify: true, bersaglio: "", marcatura: null,
    _con: ['data-action="bannerApri"', 'data-action="bannerChiudi"',
           'data-numero="555-0199"'],
    banner: {
      titolo: "Regina", testo: "Chiamami appena puoi.", app: "Messaggi",
      icona: "fa-solid fa-comment-sms", genere: "sms",
      numero: "555-0199", quando: 1700000000000
    }
  },
  vistaBannerCoperto: {
    vistaFortify: true, bersaglio: "", marcatura: null,
    _vietato: ["555-0177"],
    banner: {
      titolo: "???", testo: "Chiamata persa", app: "Telefono",
      icona: "fa-solid fa-phone-slash", genere: "persa",
      numero: "", quando: 1700000000000
    }
  },
  vistaFortifySenza: { vistaFortify: true, bersaglio: "x", marcatura: null },
  // L'App NCPD non scrive piu': nessun tasto di scrittura, in nessun caso,
  // nemmeno per un GM. Si scheda dalla console del master.
  vistaNcpd: {
    appCorrente: "ncpd", _con: ['app-ncpd'],
    _senza: ['data-action="fascicoloNuovo"', 'data-action="fascicoloSalva"',
             'data-action="fascicoloElimina"', 'name="schedaNome"'],
    vuoto: false,
    voci: [{ id: "1", nome: "Rogue", riga: "R · 5000 eb" }]
  },
  vistaNcpdFascicolo: {
    vistaNcpd: true, vuoto: false, voci: [],
    _senza: ['data-action="fascicoloSalva"', 'name="schedaNome"'],
    scheda: { id: "1", nome: "Rogue", alias: "R",
              taglia: "5000", mandati: "M", precedenti: "P" }
  },
  vistaNcpdVuoto: { vistaNcpd: true, vuoto: true, voci: [], scheda: null },
  vistaMedscan: {
    appCorrente: "medscan", _con: ["app-medscan", 'data-action="medscanLivello"', "agent-passo spento"],
    _senza: ['data-action="medscanRichiedi"'],
    composto: "", eddies: 900, eddiesNoti: true, abbonato: false,
    livelli: [
      { chiave: "pronto", etichetta: "Pronto soccorso", usi: "+1 a Pronto Soccorso.",
        prezzo: 100, bonus: 1, ore: 1, troppoCaro: false },
      { chiave: "chirurgia", etichetta: "Chirurgia", usi: "+1 a Chirurgia.",
        prezzo: 500, bonus: 1, ore: 4, troppoCaro: true }
    ],
    consulto: { etichetta: "Pronto soccorso", usi: "+1 a Pronto Soccorso.",
                bonus: 1, per: "Zero", restano: 45 }
  },
  // Livello scelto, per un altro Agent non ancora scelto: la rubrica compare
  // sotto le due pillole, il tasto c'e' ma e' scarico.
  vistaMedscanPerAltro: {
    vistaMedscan: true, appCorrente: "medscan", eddies: 900, eddiesNoti: true, abbonato: false,
    _con: ['data-action="medscanPer"', 'data-action="trasfA"', 'data-action="medscanRichiedi"',
           "agent-listino-voce scelto", "agent-cta scarica"],
    livelli: [{ chiave: "pronto", etichetta: "Pronto soccorso", usi: "+1.", prezzo: 100,
                bonus: 1, ore: 1, scelto: true, troppoCaro: false }],
    medScelta: "pronto", medPerAltro: true, medPronto: false,
    medEtichetta: "Collega per … · Pronto soccorso · 100 eb",
    trasf: { destinatari: [{ numero: "555-0001", nome: "Rogue", iniziale: "R", sotto: "555-0001" }],
             vuoto: false, scelto: null },
    consulto: null
  },

  vistaMedscanAbbonato: {
    vistaMedscan: true, composto: "", eddies: 0, eddiesNoti: true, abbonato: true,
    livelli: [{ chiave: "pronto", etichetta: "Pronto soccorso", usi: "+1.",
                prezzo: 0, bonus: 1, ore: 1, troppoCaro: false }],
    consulto: null
  },
  vistaZiggurat: {
    appCorrente: "ziggurat", _con: ["app-ziggurat"],
    citta: "Night City", bonus: 2, attiva: true, ricerca: "", filtroAttivo: false,
    categorie: [{ chiave: "locali", etichetta: "Locali", attiva: false, conteggio: 2 }],
    voci: [{ id: "1", nome: "Afterlife", categoria: "Locali", zona: "Watson",
             testo: "Il bar dei Solo." }],
    vuoto: false, dbVuoto: false
  },
  vistaZigguratVuoto: {
    vistaZiggurat: true, citta: "", bonus: 2, attiva: false, ricerca: "",
    filtroAttivo: false, categorie: [], voci: [], vuoto: true, dbVuoto: true
  },
  vistaReputazione: {
    appCorrente: "reputazione", etichettaApp: "StreetWire", iconaApp: "i",
    repNota: true, repValore: 6, repLivello: "Ti conoscono in citta'",
    repPubblica: true, repPortata: "Il tuo nome gira da solo.",
    repScala: [
      { etichetta: "Nessuno in particolare", da: 0, qui: false },
      { etichetta: "Ti conoscono in citta'", da: 5, qui: true }
    ],
    repRegistro: [
      { testo: "Reputation increased by 2 to 6", motivo: "Ha tenuto testa a un Solo dei Maelstrom." }
    ],
    repHaRegistro: true,
    _con: ['app-reputazione', 'agent-rep-gradino qui']
  },
  /* Una scheda che la reputazione non ce l'ha: un avviso, e nient'altro. */
  vistaReputazioneMuta: {
    vistaReputazione: true, appCorrente: "reputazione",
    etichettaApp: "StreetWire", iconaApp: "i",
    repNota: false, repValore: null, repLivello: "", repPubblica: false,
    repPortata: "", repScala: [], repRegistro: [], repHaRegistro: false,
    _senza: ['agent-rep-scala', 'agent-conto-cifra']
  },
  // Il catalogo non e' ancora pronto: niente banco, niente merce, la barra.
  vistaNegozioAttesa: {
    vistaNegozio: true, appCorrente: "negozio", eddiesNoti: true, eddies: 900,
    caricamento: { fatti: 12, totali: 60 },
    _con: ["data-catalogo-barra", "data-catalogo-fatti", "agent-vetrina-attesa"],
    _senza: ['data-action="abbordabili"']
  },
  vistaNegozioBanco: {
    vistaNegozio: true, appCorrente: "negozio",
    _con: ['data-action="scegliCategoria"'],
    _senza: ['data-action="scegliSotto"'],
    categorie: [
      { tipo: "gear", etichetta: "Equipaggiamento", conteggio: 120, attiva: false },
      { tipo: "cyberware", etichetta: "Cyberware", conteggio: 88, attiva: false }
    ],
    sottocategorie: [], haSotto: false, categoriaAperta: null, alBanco: true,
    sottoAperta: null, ricerca: "", soloAbbordabili: false,
    eddies: 100, eddiesNoti: true, quantiMostrati: 0, totale: 0,
    articoli: [], troncato: false, vuoto: false
  },
  vistaNegozio: {
    appCorrente: "negozio", _con: ["app-negozio", "agent-briciola", "agent-articolo-foto", "agent-articolo-scorta"],
    categorie: [{ tipo: "gear", etichetta: "Equip", conteggio: 3, attiva: true }],
    sottocategorie: [{ valore: "v", etichetta: "V", conteggio: 1, attiva: false }],
    haSotto: true, categoriaAperta: "Equip", alBanco: false, sottoAperta: "V",
    ricerca: "", quantiMostrati: 1, totale: 1,
    soloAbbordabili: false, eddies: 100, eddiesNoti: true,
    articoli: [{ uuid: "u", nome: "N", immagine: "i.png", etichettaTipo: "T", fonte: "F",
                 disponibilita: "D", prezzoTesto: "10 eb", troppoCaro: false, acquistabile: true }],
    troncato: true, vuoto: false
  },
  vistaAppStore: {
    ricerca: "", vuoto: false,
    fasce: [{ chiave: "tutte", etichetta: "Tutte", attiva: true }],
    appCorrente: "appstore", _con: ['app-appstore', "agent-store-serie"],
    // Due righe senza tasto per due ragioni diverse: di serie e fornita
    // dall'azienda. Il tasto d'acquisto resta solo sulla terza.
    _senza: ['data-chiave="corp"'],
    eddies: 100, eddiesNoti: true,
    catalogo: [{ chiave: "ncpd", nome: "NCPD", produttore: "P", icona: "i", prezzo: 500,
                 disponibilita: "D", descrizione: "d", posseduta: true, installata: false, troppoCara: false },
               { chiave: "garden", nome: "Garden", produttore: "Ziggurat", icona: "i", prezzo: 0,
                 disponibilita: "D", descrizione: "d", posseduta: true, installata: true,
                 diSerie: true, gratuita: true, troppoCara: false },
               // Corp Link resta in catalogo — e' li' che si legge cosa fa —
               // ma il tasto per scaricarla ce l'ha solo il master.
               { chiave: "corp", nome: "Corp Link", produttore: "Corporate", icona: "i", prezzo: 0,
                 disponibilita: "D", descrizione: "d", posseduta: false, installata: false,
                 soloMaster: true, gratuita: true, troppoCara: false }]
  },
  vistaInstallata: {},
  /* Le impostazioni sono un elenco di sezioni: la scheda del profilo in
     cima, tre gruppi, il blocco in fondo. Nessun campo e nessun selettore
     di file: quelli stanno dentro le sezioni. */
  vistaImpostazioni: {
    _con: ['data-action="impSezione"', 'data-sezione="profilo"', 'data-sezione="aspetto"',
           'data-sezione="backup"', 'data-action="blocca"', "agent-imp-tessera", "agent-identita-scheda"],
    _senza: ['name="sfondoPercorso"', "FilePicker", 'type="file"', 'data-action="sfondo"', 'name="handle"'],
    ...impBase(),
    impElenco: true, impSezione: null, imp_elenco: true, impTitolo: "Impostazioni",
    impGruppi: [
      { nome: "Personalizza", voci: [
        { chiave: "aspetto", icona: "i", nome: "Aspetto", valore: "Notte" },
        { chiave: "suoni", icona: "i", nome: "Suoni e notifiche", valore: "Accesi" }] },
      { nome: "Dispositivo", voci: [
        { chiave: "backup", icona: "i", nome: "Backup e ripristino", valore: "" }] }
    ]
  },
  vistaImpProfilo: {
    _con: ['name="handle"', 'name="nomeVero"', 'name="saluto"', 'data-action="salvaPreferenze"',
           'data-sezione=""'],
    _senza: ['data-action="home"'],
    ...impBase(), impSezione: "profilo", imp_profilo: true, impTitolo: "Profilo"
  },
  /* Lo sfondo si sceglie da una lista chiusa: nessun campo dove scrivere
     un percorso, nessun selettore di file. */
  vistaImpAspetto: {
    _con: ['data-action="sfondo"', 'data-sfondo="arasaka"', 'data-action="scegliTema"',
           'data-chiave="scanlines"', 'name="accento"'],
    _senza: ['name="sfondoPercorso"', "FilePicker", 'type="file"'],
    ...impBase(), impSezione: "aspetto", imp_aspetto: true, impTitolo: "Aspetto"
  },
  vistaImpSuoni: {
    _con: ['data-action="impLeva"', 'data-chiave="suoni"', 'data-chiave="apriSuChiamata"', "agent-imp-leva-nota"],
    ...impBase(), impSezione: "suoni", imp_suoni: true, impTitolo: "Suoni e notifiche"
  },
  /* Privacy: verso chi il numero esce coperto, tutto insieme. */
  vistaImpPrivacy: {
    _con: ['data-action="impNascondi"', 'data-id="c1"', 'data-flag="gps"', 'data-action="rigeneraNumero"'],
    ...impBase(), impSezione: "privacy", imp_privacy: true, impTitolo: "Numero e privacy"
  },
  vistaImpPrivacyVuota: {
    _senza: ['data-action="impNascondi"'],
    ...impBase(), impContatti: [], impCoperti: 0,
    impSezione: "privacy", imp_privacy: true, impTitolo: "Numero e privacy"
  },
  vistaImpApp: {
    _con: ['data-action="disinstallaApp"', 'data-chiave="medscan"', 'data-app="appstore"'],
    // Corp Link la mette il datore di lavoro: il dipendente non la toglie.
    _senza: ['data-chiave="corp"'],
    ...impBase(), impSezione: "app", imp_app: true, impTitolo: "App installate"
  },
  vistaImpDispositivo: {
    _con: ["CR-0A1-B2C", 'data-flag="agentInterno"', "agent-imp-barra"],
    ...impBase(), impSezione: "dispositivo", imp_dispositivo: true, impTitolo: "Info dispositivo"
  },
  vistaImpBackup: {
    _con: ['data-action="ripristina"', 'data-action="agentEsporta"', 'data-action="agentImporta"'],
    _senza: ['type="file"'],
    ...impBase(), impSezione: "backup", imp_backup: true, impTitolo: "Backup e ripristino"
  },
  /* Senza sfondo scelto il velo non si rende: e' quello che tiene in piedi
     la home dei tavoli che lo sfondo non lo vogliono. */
  vistaHomeSenzaSfondo: {
    vistaHome: true, sfondo: "", sfondoVisibile: false,
    _senza: ["agent-sfondo-velo"],
    dataLunga: "MER 08 AGO", handle: "Zero", nomeSotto: "Anastasia",
    conteggi: [], notifiche: [], haNotifiche: false, nonLetti: 0,
    pagina: 0, paginaQuadro: true, pista: "translateX(0%)",
    pagine: [{ indice: 0, attiva: true }], app: [], installate: [], quanteApp: 0,
    numeroSistema: "555-0142", archivio: 0, archivioLimite: 300, archivioPercento: 0,
    registro: [], haRegistro: false, dispositivo: []
  },
  /* Incarichi: una scheda per lavoro, coi filtri e lo stato che tinge. */
  vistaLavori: {
    _con: ['data-action="filtroGig"', "agent-gig-scheda", "stato-corso"],
    etichettaApp: "Lavori", iconaApp: "i", vuoto: false,
    filtriGig: [
      { chiave: "aperti", etichetta: "Attivi", attiva: true },
      { chiave: "chiusi", etichetta: "Completati", attiva: false }
    ],
    lavori: [{
      id: "1", titolo: "Recupero dati", committente: "Regina Jones \u00b7 Watson",
      iniziale: "R", dettagli: "Estrarre uno shard dai server di Corpo Plaza.",
      ricompensa: "12000 eb", stato: "corso", etichettaStato: "In corso",
      avanzamento: 55, daMaster: true
    }]
  },
  /* Un incarico dato dal master: dice a chi e' dato e non ha i tasti per
     modificarlo — lo stato lo cambia lui dalla console. */
  vistaLavoriDelMaster: {
    _con: ["agent-gig-per squadra", "Per tutta la squadra", "agent-gig-per ", "Solo per te",
           'data-id="mio"'],
    _senza: ['data-id="tav1"', 'data-id="tav2"'],
    vistaLavori: true, etichettaApp: "Lavori", iconaApp: "i", vuoto: false, filtriGig: [],
    lavori: [
      { id: "tav1", titolo: "La retata", stato: "corso", etichettaStato: "In corso", avanzamento: 55,
        daMaster: true, delMaster: true, perSquadra: true, etichettaPer: "Per tutta la squadra" },
      { id: "tav2", titolo: "Il debito", stato: "proposto", etichettaStato: "Proposto", avanzamento: 5,
        daMaster: true, delMaster: true, perSquadra: false, etichettaPer: "Solo per te" },
      { id: "mio", titolo: "Appunto mio", stato: "proposto", etichettaStato: "Proposto", avanzamento: 5 }
    ]
  },
  vistaLavoriVuoto: {
    vistaLavori: true, etichettaApp: "Lavori", iconaApp: "i", vuoto: true,
    filtriGig: [], lavori: []
  },
  vistaLista: {
    _vietato: ["555-0002"],
    _con: ['data-action="nuovo"'],
    etichettaNuovo: "+ Nuova nota",
    _senza: ['data-action="modifica" data-id="2"'],
    vuoto: false,
    voci: [
      { id: "1", titolo: "T", sottotitolo: "s", corpo: "corpo lungo", quando: "08 AGO",
        stato: "corso", daMaster: true, numero: "555-0001", coperto: false },
      { id: "2", titolo: "???", sottotitolo: "", numero: "555-0002", coperto: true }
    ]
  },
  // Le note: l'elenco si apre toccando la scheda e porta il conto delle
  // caselle; aperta, la nota e' formattata e le caselle si spuntano.
  vistaListaNote: {
    vistaLista: true, formattato: true, etichettaNuovo: "+ Nuova nota", vuoto: false,
    _con: ['data-action="notaApri" data-id="n1"', "agent-nota-conto", "1/3", "apribile"],
    voci: [{ id: "n1", titolo: "Spesa", corpo: "☐ kibble\n☑ munizioni", quando: "08 AGO",
      spunte: { fatte: 1, totali: 3 } }]
  },
  vistaNota: {
    _con: ['data-action="notaChiudi"', 'data-action="notaSpunta"', "<strong>due</strong>",
      'data-action="modifica" data-id="n1"', 'data-action="elimina" data-id="n1"'],
    nota: { id: "n1", titolo: "Il colpo", quando: "12/08 21:04", spunte: { fatte: 0, totali: 1 },
      html: '<p>Prendi <strong>due</strong> pistole</p><ul class="agent-nota-spunte"><li class=""><button type="button" class="agent-nota-spunta" data-action="notaSpunta" data-id="n1" data-riga="1" aria-pressed="false"><i class="fa-regular fa-square"></i></button><span>granata</span></li></ul>' }
  },
  vistaNotaSolaLettura: {
    vistaNota: true, puoScrivere: false,
    _senza: ['data-action="modifica"', 'data-action="elimina"'],
    nota: { id: "n1", titolo: "Del master", quando: "—", daMaster: true, html: "<p>x</p>" }
  },
  vistaNotaVuota: {
    vistaNota: true, _con: ["agent-vuoto"],
    nota: { id: "n2", titolo: "Vuota", quando: "—", vuota: true, html: "" }
  },
  vistaFormNota: {
    vistaForm: true, nuovo: false,
    _con: ['rows="10"', "agent-campo-aiuto"],
    campi: [
      { chiave: "titolo", etichetta: "Titolo", richiesto: true, valore: "x", eTesto: true, opzioni: [] },
      { chiave: "testo", etichetta: "Testo", eArea: true, righe: 10, aiuto: "**grassetto**", valore: "", opzioni: [] }
    ]
  },
  vistaForm: {
    nuovo: true,
    campi: [
      { chiave: "nome", etichetta: "Nome", richiesto: true, valore: "x", eTesto: true, opzioni: [] },
      { chiave: "nascosto", etichetta: "Nascondi", eCheck: true, acceso: true, opzioni: [] },
      { chiave: "stato", etichetta: "Stato", eSelect: true,
        opzioni: [{ valore: "a", etichetta: "A", selezionato: true }] }
    ]
  }
};

/**
 * Un numero coperto puo' stare in un `data-numero` — serve a instradare — ma
 * mai in qualcosa che l'utente legge. Si toglie l'attributo dalla resa e si
 * cerca il numero in quello che resta: se salta fuori, e' un testo.
 */
function senzaInstradamento(html) {
  return html.replace(/data-numero="[^"]*"/g, "");
}

/* La console del master ha un template suo: stesse regole, stesso giro. */
const modelloMaster = Handlebars.compile(
  fs.readFileSync(path.join(RADICE, "templates/console.hbs"), "utf8"));

const SESSIONE = ["tavolo", "posta", "incarichi", "banca", "qg", "tempo", "stati", "arena", "sessione"];
const ARCHIVI = ["ncpd", "ziggurat", "corp", "braindance", "garden"];
const voci = (elenco, a) => elenco.map(c => ({ chiave: c, etichetta: c, icona: "i", attiva: c === a }));
const schede = (a) => [
  { titolo: "Al tavolo", schede: voci(SESSIONE, a) },
  { titolo: "Archivi", schede: voci(ARCHIVI, a) }
];

/* Quello che sta fuori dalle viste — scocca, barra di stato, testata — legge
   solo da qui, come sull'Agent. Se manca, la console si rende senza marca. */
const baseMaster = {
  appCorrente: "console",
  titoloScheda: "Titolo della scheda",
  guidaScheda: "A cosa serve questa linguetta."
};

// I PNG del master: uno attivo, e un altro a cui e' arrivato qualcosa
// mentre si parlava come il primo.
const PNG = [
  { id: "p1", nome: "Fixer", iniziale: "FI", numero: "555-9000", attiva: true, nuovi: 0, squilla: false },
  { id: "p2", nome: "Sgt. Ortega", iniziale: "SO", numero: "555-9001", attiva: false, nuovi: 2, squilla: false }
];

const visteMaster = {
  // Il riepilogo della sessione: uno che ha fatto qualcosa e uno no, la
  // posta arrivata ai PNG, e le cose da sistemare col tasto per andarci.
  vistaMasterSessione: {
    gruppi: schede("sessione"),
    _con: ['data-action="sessioneCopia"', 'data-action="sessioneNuova"', 'data-riga-id="s-1"',
           'data-scheda="banca"', "+400 eb", "agent-sessione-giu", "REP +1", "Fixer"],
    inizio: "mar 15 dic, 20:31", durata: "2 h 05 min", giocoDa: "3 mar 2045", giocoA: "5 mar 2045",
    tempoPassato: "2 giorni passati", nuoviIncarichi: 1, post: 3, attivi: 1,
    persone: [
      { id: "1", nome: "Zero", attivo: true, aperta: true, deltaEddies: "+400", eddiesSu: true, deltaRep: "+1",
        entrate: 600, uscite: 200, sms: { inviati: 3, ricevuti: 4 }, mail: { inviate: 0, ricevute: 1 }, chiamate: 2,
        movimenti: [{ importo: "+600", entrata: true, causale: "Paga del lavoro" },
                    { importo: "-200", entrata: false, causale: "Medkit" }], altriMovimenti: 0 },
      { id: "2", nome: "Kiwi", attivo: false, deltaEddies: null, sms: { inviati: 0, ricevuti: 0 },
        mail: { inviate: 0, ricevute: 0 }, chiamate: 0, movimenti: [] }
    ],
    png: [{ nome: "Fixer", messaggi: 2, mail: 0, chiamate: 1 }], haPng: true,
    daFare: [{ scheda: "banca", icona: "i", testo: "1 richieste di soldi ai PNG" }], haDaFare: true
  },
  vistaMasterSessioneVuota: {
    vistaMasterSessione: true, senzaSessione: true, gruppi: schede("sessione"),
    _con: ['data-action="sessioneNuova"'], _senza: ['data-action="sessioneCopia"']
  },
  vistaMasterBanca: {
    // Un colore solo: la scocca della console resta `app-console` anche
    // sulla banca, e la testata di marca non c'e' piu'.
    // Non e' un telefono: niente barra di stato, niente orologio, niente GM.
    _con: ['agent-console-guida', 'app-console', 'agent-console-lato',
           'agent-console-voce attiva', 'data-scheda="garden"', 'Archivi',
           '<h2>Titolo della scheda</h2>',
           'data-segno="piu"', 'data-segno="meno"',
           'data-riga-id="1"', 'data-casa="alloggio"', 'data-casa="vitto"',
           'value="cubicolo" selected', 'Cubicolo · 500 eb/mese'],
    _senza: ['agent-console-avviso', 'agent-console-testata', 'agent-spazzata',
             'data-action="richiestaPaga"', 'agent-console-conta',
             'data-orologio', 'agent-stato', '>GM<',
             'agent-batteria', 'app-banca', 'qualunque cosa scegli qui',
             'agent-schede', 'agent-scheda-tasto', 'casaPmqg', 'PMQG'],
    gruppi: schede("banca"), vuoto: false,
    giocatori: [{
      id: "1", nome: "Zero", numero: "555-0142", eddies: 999280, eddiesNoti: true,
      casaRiga: "Cubicolo · 500 eb/mese", corporativo: false, aperta: true,
      alloggi: [{ chiave: "cubicolo", nome: "Cubicolo", costo: 500, scelto: true },
                { chiave: "conapt", nome: "Conapt", costo: 1000, scelto: false }],
      vitti: [{ chiave: "kibble", nome: "Kibble", costo: 100, scelto: true }]
    }, {
      id: "2", nome: "Kiwi", numero: "555-0200", eddies: 100, eddiesNoti: true,
      casaRiga: "Conapt · 1500 eb/mese", corporativo: false, aperta: false,
      alloggi: [], vitti: []
    }]
  },
  /* Il QG dal banco: punti, una proposta che passa e una che non passa
     (col perche'), una miglioria potenziabile e una al massimo, chi ci vive. */
  vistaMasterQg: {
    gruppi: schede("qg"),
    _con: ['data-action="qgAttiva"', 'data-action="qgPunti"', 'name="qgImporto"', 'data-importo="40"',
           'data-action="qgApprova"', 'data-action="qgRifiuta"', 'data-attore="a1"',
           'data-action="qgCompra" data-tipo="potenzia" data-chiave="sostegno"',
           'data-action="qgDepotenzia"', 'data-action="qgTogli"', 'data-tipo="compra" data-chiave="studio"',
           'data-action="qgNelQgMaster"', 'data-action="qgAccesso"', 'data-action="qgSalvaDati"',
           'name="qgLetti"', 'value="Mighty Manor"', "agent-moroso", "Alla squadra non bastano",
           "Postazione di Lavoro è andata persa", 'data-action="qgLascia"'],
    _senza: ['data-tipo="potenzia" data-chiave="autorimessa"'],
    qgAttivo: true, qgAccesso: true, pmqg: 80, costo: 40,
    qgNome: "Mighty Manor", qgLuogo: "Santo Domingo", qgDescrizione: "", qgNote: "", qgLetti: 2,
    postazionePersa: true,
    proposte: [
      { id: "p1", attore: "a1", chi: "Kiwi", cosa: "Costruire: Studio", blocco: "" },
      { id: "p2", attore: "a2", chi: "Zero", cosa: "Potenziare: Sostegno Morale", blocco: "Alla squadra non bastano i PMQG." }
    ],
    haProposte: true,
    costruite: [
      { chiave: "sostegno", nome: "Sostegno Morale", nota: "n", costruita: true, livello: 3, massimo: 10,
        potenziabile: true, haPotenziamenti: true, abbordabile: true },
      { chiave: "autorimessa", nome: "Autorimessa", nota: "n", costruita: true, livello: 1, massimo: 1,
        potenziabile: false, haPotenziamenti: true, abbordabile: true }
    ],
    disponibili: [{ chiave: "studio", nome: "Studio", nota: "n", costruita: false, abbordabile: true }],
    giocatori: [{ id: "a1", nome: "Kiwi", nelQg: true, sconto: 850 }, { id: "a2", nome: "Zero", nelQg: false, sconto: 0 }],
    tavoloVuoto: false,
    registro: [{ testo: "+40 PMQG · prima missione", quando: "01/08" }]
  },
  /* Spento: c'e' solo l'interruttore e la riga che dice cosa succede. */
  vistaMasterQgSpento: {
    vistaMasterQg: true, gruppi: schede("qg"), qgAttivo: false,
    _con: ['data-action="qgAttiva"', "il QG compare come App"],
    _senza: ['data-action="qgPunti"', 'data-action="qgCompra"']
  },
  // Garden dal banco: ogni post e ogni commento si cancella, e la firma
  // e' quella scelta dal master.
  vistaMasterGarden: {
    gruppi: schede("garden"), gardenVuoto: false, gardenFirma: "Redazione Garden",
    _con: ['data-action="gardenMPubblica"', 'name="gardenFirma"', 'value="Redazione Garden"',
           'data-action="gardenMCancella"', 'data-action="gardenMCancellaCommento"',
           'data-action="gardenMCommentaApri"', 'agent-console-tuo', 'name="gardenCommento"',
           'data-action="gardenMCommenta"'],
    gardenVoci: [
      { id: "1", autore: "EZ-8", testo: "Stasera all'Atlantis.", quando: "—", master: false, cuori: 2,
        commenti: [{ id: "c1", autore: "Fixer", testo: "Occhi aperti.", quando: "—", master: true }],
        haCommenti: true, commentaAperto: true },
      { id: "2", autore: "Fixer", testo: "Cerco un netrunner.", quando: "—", master: true, cuori: 0,
        commenti: [], haCommenti: false, commentaAperto: false }
    ]
  },
  vistaMasterGardenVuoto: {
    vistaMasterGarden: true, gruppi: schede("garden"), gardenVuoto: true, gardenVoci: [],
    gardenFirma: "Fixer",
    _con: ['data-action="gardenMPubblica"'],
    _senza: ['data-action="gardenMCancella"']
  },
  // Un Corporativo: la casa la sceglie il master, ma la paga l'azienda.
  vistaMasterBancaCorp: {
    vistaMasterBanca: true, gruppi: schede("banca"), vuoto: false,
    _con: ['qualunque cosa scegli qui', 'agent-conto-piega', 'value="conaptCorp" selected'],
    giocatori: [{
      id: "2", nome: "Suit", eddies: 10, eddiesNoti: true,
      casaRiga: "Conapt corporativo · pagata dall'azienda", corporativo: true,
      alloggi: [{ chiave: "conaptCorp", nome: "Conapt corporativo", costo: 0, scelto: true }],
      vitti: []
    }]
  },
  // Le richieste di soldi al numero libero: in cima alla Banca, col numero
  // accanto alla voce. Chi non ha piu' una scheda si puo' solo rifiutare.
  vistaMasterBancaRichieste: {
    vistaMasterBanca: true, vuoto: true, giocatori: [],
    gruppi: schede("banca").map(g => ({ ...g, schede: g.schede.map(v =>
      v.chiave === "banca" ? { ...v, conta: 2 } : v) })),
    richieste: [
      { id: "r1", nome: "Zero", importo: 300, causale: "Munizioni", quando: "21:04", pagabile: true,
        png: "Sgt. Ortega" },
      { id: "r2", nome: "555-0777", importo: 50, causale: "Senza causale", quando: "12 ago", pagabile: false }
    ],
    _con: ['agent-console-conta', 'data-action="richiestaPaga" data-richiesta="r1"',
           'data-action="richiestaRifiuta" data-richiesta="r2"', "Munizioni", "agent-console-png"],
    _senza: ['data-action="richiestaPaga" data-richiesta="r2"']
  },
  // Il tavolo vuoto: l'avviso in cima, con il tasto che porta a riempirlo.
  vistaMasterBancaTavoloVuoto: {
    vistaMasterBanca: true, gruppi: schede("banca"), vuoto: true, giocatori: [],
    avvisoTavolo: true,
    _con: ['agent-console-avviso', 'data-scheda="tavolo"']
  },
  /* Alloggi e vitto: una riga del manuale riprezzata (col prezzo di serie
     accanto) e una homebrew, che si modifica nel nome e si toglie. */
  vistaMasterBancaCasa: {
    vistaMasterBanca: true, gruppi: schede("banca"), vuoto: true, giocatori: [],
    _con: ['data-action="casaSalvaVoce"', 'data-action="casaAggiungi"', 'name="nomeNuovo"'],
    casaGruppi: [
      {
        chiave: "alloggi", titolo: "Alloggio", segnaposto: "Nuovo alloggio",
        voci: [
          { chiave: "conapt", nome: "Conapt", costo: 1200, base: 1000,
            cambiato: true, homebrew: false, rimovibile: true },
          { chiave: "x-capsula", nome: "Hotel capsula", costo: 80,
            cambiato: false, homebrew: true, rimovibile: true }
        ]
      },
      {
        chiave: "vitti", titolo: "Vitto", segnaposto: "Nuovo vitto",
        voci: [
          { chiave: "kibble", nome: "Kibble", costo: 100, base: 100,
            cambiato: false, homebrew: false, rimovibile: false }
        ]
      }
    ]
  },
  vistaMasterBancaVuota: {
    vistaMasterBanca: true, gruppi: schede("banca"), vuoto: true, giocatori: []
  },
  vistaMasterNcpd: {
    gruppi: schede("ncpd"), vuoto: false, scheda: null,
    voci: [{ id: "1", nome: "Rogue", riga: "R · 5000 eb" }]
  },
  vistaMasterNcpdModifica: {
    vistaMasterNcpd: true, gruppi: schede("ncpd"), vuoto: false, voci: [],
    scheda: { nuova: false, id: "1", nome: "Rogue", alias: "R",
              taglia: "5000", mandati: "M", precedenti: "P" }
  },
  vistaMasterNcpdNuova: {
    vistaMasterNcpd: true, gruppi: schede("ncpd"), vuoto: true, voci: [],
    _senza: ['data-action="fascicoloElimina"'],
    scheda: { nuova: true, id: "", nome: "", alias: "", taglia: "", mandati: "", precedenti: "" }
  },
  // La posta del master, schermata 1: l'elenco delle conversazioni col
  // tasto per un messaggio nuovo in cima. Niente modulo, niente spunte.
  vistaMasterPosta: {
    _con: ['data-action="postaNuovo"', 'data-action="apriFilo"', 'data-action="postaCancella"',
           'data-action="identitaApri"', "Parli come", "Messaggi · 1", "agent-punto", "Tu: ok"],
    _senza: ['data-action="postaInvia"', 'name="testoLibero"', 'name="mdest-555-0142"',
             'name="nomeLibero"', 'data-action="mailInvia"'],
    gruppi: schede("posta"), nome: "Fixer", numero: "555-9000", configurata: true,
    haPng: true, pngs: PNG, modoMail: false, mailNuove: 0, smsNuovi: 1,
    postaElenco: true, postaNuovo: false, postaFilo: false,
    haDestinatari: true, destinatari: [{ numero: "555-0142", nome: "Zero" }],
    haFili: true,
    fili: [{ chiave: "555-0142", gruppo: false, nome: "Zero", iniziale: "Z",
             anteprima: "Tu: ok", quando: "21:04", nuovo: true }],
    conversazione: null
  },
  // Schermata 2: il messaggio nuovo, in tre passi scritti.
  vistaMasterPostaNuovo: {
    vistaMasterPosta: true,
    _con: ['name="mdest-555-0142"', 'name="bersaglio"', 'name="postaComeInvio"',
           'value="gruppo"', 'name="gruppoNomeMaster"', 'name="testoLibero"',
           'data-action="postaNuovoInvia"', 'data-action="postaElenco"', "agent-posta-passo"],
    _senza: ['data-action="apriFilo"', 'data-action="postaInvia"'],
    gruppi: schede("posta"), nome: "Fixer", numero: "555-9000", configurata: true,
    haPng: true, pngs: PNG, modoMail: false, postaElenco: false, postaNuovo: true, postaFilo: false,
    haDestinatari: true, destinatari: [{ numero: "555-0142", nome: "Zero" }],
    immagine: "foto.png", fili: [], haFili: false, conversazione: null
  },
  // Schermata 3: una conversazione aperta — bolle, risposta, chiama.
  vistaMasterPostaFilo: {
    vistaMasterPosta: true,
    _con: ['data-action="postaInvia"', 'data-action="postaElenco"', 'data-action="masterChiama"',
           'data-filo-aperto="555-0142"', "ci sei?", "Chiamata ricevuta", "agent-bolla-chiamata",
           'data-action="postaCancella"', "Rispondi a Zero"],
    _senza: ['name="mdest-555-0142"', 'name="postaComeInvio"', 'data-action="apriFilo"',
             'name="bersaglio"'],
    gruppi: schede("posta"), nome: "Fixer", numero: "555-9000", configurata: true,
    haPng: true, pngs: PNG, modoMail: false, postaElenco: false, postaNuovo: false, postaFilo: true,
    haDestinatari: true, destinatari: [], immagine: "", fili: [], haFili: true,
    conversazione: {
      chiave: "555-0142", gruppo: false, nome: "Zero", numero: "555-0142", chiamabile: true,
      membriTesto: "", vuoto: false,
      voci: [{ uscente: false, chiamata: true, mittente: "", testo: "Chiamata ricevuta", ora: "21:00" },
             { uscente: true, chiamata: false, mittente: "", testo: "ci sei?", ora: "21:04" }]
    }
  },
  // Una richiesta di soldi nel filo del master: aperta Paga e Rifiuta,
  // chiusa una riga che lo dice.
  vistaMasterPostaRichiesta: {
    vistaMasterPosta: true,
    _con: ['data-action="richiestaPaga" data-richiesta="r1"', 'data-action="richiestaRifiuta"',
           "Richiesta chiusa"],
    gruppi: schede("posta"), nome: "Fixer", numero: "555-9000", configurata: true,
    haPng: true, pngs: PNG, modoMail: false, postaElenco: false, postaNuovo: false, postaFilo: true,
    haDestinatari: true, destinatari: [], immagine: "", fili: [], haFili: true,
    conversazione: {
      chiave: "555-0142", gruppo: false, nome: "Zero", numero: "555-0142", chiamabile: true,
      membriTesto: "", vuoto: false,
      voci: [{ uscente: false, chiamata: false, mittente: "", testo: "Ti chiedo 50 eb — birra", ora: "20:00",
               richiesta: { id: "r0", importo: 50, aperta: false } },
             { uscente: false, chiamata: false, mittente: "", testo: "Ti chiedo 300 eb — munizioni", ora: "21:04",
               richiesta: { id: "r1", importo: 300, aperta: true } }]
    }
  },
  // Il filo di gruppo del master: la riga dei membri, chi parla, e niente
  // tasto per chiamare — si chiama una persona, non sei.
  vistaMasterPostaGruppo: {
    _con: ['agent-gruppo-membri', 'agent-bolla-mittente', 'data-filo-aperto="g:abc123"'],
    _senza: ['data-action="masterChiama"'],
    vistaMasterPosta: true,
    gruppi: schede("posta"), nome: "Fixer", numero: "555-9000", configurata: true,
    haPng: true, pngs: PNG, modoMail: false, postaElenco: false, postaNuovo: false, postaFilo: true,
    haDestinatari: true, destinatari: [], immagine: "", fili: [], haFili: true,
    conversazione: {
      chiave: "g:abc123", gruppo: true, nome: "La banda", numero: "", chiamabile: false,
      membriTesto: "Fixer, Zero, Rogue", vuoto: false,
      voci: [{ uscente: false, mittente: "Rogue", testo: "si parte", ora: "21:04" }]
    }
  },
  // Senza numero libero: solo il modulo per sceglierlo, e nient'altro.
  vistaMasterPostaSpenta: {
    vistaMasterPosta: true, gruppi: schede("posta"), nome: "", numero: "",
    configurata: false, haPng: false, pngs: [], fili: [], haFili: false, conversazione: null,
    identitaModulo: { nuova: true, nome: "", numero: "555-4321", annullabile: false },
    destinatari: [], haDestinatari: false,
    _con: ['name="nomeLibero"', 'data-action="salvaIdentita"', 'data-action="rigeneraIdentita"',
           'value="555-4321"', "Nuovo PNG"],
    _senza: ['data-action="postaModo"', 'data-action="postaNuovo"', 'data-action="identitaApri"',
             'data-action="identitaElimina"', 'data-action="identitaScegli"', "Annulla"]
  },
  // Piu' PNG: una pillola per uno, l'attivo acceso, il pallino su quello a
  // cui e' arrivato qualcosa, e la cornetta su quello che squilla.
  vistaMasterPostaPng: {
    vistaMasterPosta: true, gruppi: schede("posta"), nome: "Fixer", numero: "555-9000",
    configurata: true, haPng: true, modoMail: false, smsNuovi: 0, mailNuove: 0,
    pngs: [PNG[0], { ...PNG[1], squilla: true }],
    postaElenco: true, fili: [], haFili: false, conversazione: null,
    destinatari: [], haDestinatari: false,
    _con: ['data-action="identitaScegli" data-id="p1"', 'data-action="identitaScegli" data-id="p2"',
           "Sgt. Ortega", "agent-png-voce scelta", "agent-punto", "fa-phone-volume",
           'data-action="identitaNuova"', 'data-action="identitaApri"', "Parli come"],
    _senza: ['name="nomeLibero"']
  },
  // Il modulo di un PNG che c'e' gia': nome e numero suoi, e si elimina.
  vistaMasterPostaPngModifica: {
    vistaMasterPosta: true, gruppi: schede("posta"), nome: "Fixer", numero: "555-9000",
    configurata: true, haPng: true, pngs: PNG, modoMail: false,
    identitaModulo: { nuova: false, nome: "Fixer", numero: "555-9000", annullabile: true },
    postaElenco: true, fili: [], haFili: false, conversazione: null,
    destinatari: [], haDestinatari: false,
    _con: ['name="nomeLibero" value="Fixer"', 'value="555-9000"', 'data-action="identitaElimina"',
           "Nome e numero del PNG", 'data-action="identitaApri">Annulla'],
    _senza: ["agent-png-modifica"]
  },
  // La linguetta Mail: la mail nuova ha una schermata sua.
  vistaMasterMailScrivi: {
    vistaMasterPosta: true, modoMail: true, mailNuove: 1,
    _con: ['data-action="mailInvia"', 'name="mailFirma"', 'name="mailOggetto"', 'name="mailTesto"',
           'name="mdest-555-0142"', "Mail · 1", 'data-action="mailChiudi"'],
    _senza: ['data-action="postaInvia"', 'data-action="postaNuovoInvia"', 'name="testoLibero"',
             'data-action="mailApri"'],
    gruppi: schede("posta"), nome: "Fixer", numero: "555-9000", configurata: true,
    haDestinatari: true, destinatari: [{ numero: "555-0142", nome: "Zero" }],
    mailAperta: null, mailScrivi: true, mailRisposta: null,
    mailOggetto: "", mailFirma: "Arasaka · Risorse Umane",
    mailElenco: [{ idVoce: "m1", uscente: false, chi: "Zero", oggetto: "Offerta",
                   quando: "08/08 01:12", nuova: true, aperta: false }],
    haMail: true
  },
  vistaMasterMailElenco: {
    vistaMasterPosta: true, modoMail: true, mailNuove: 1,
    _con: ['data-action="mailNuova"', 'data-action="mailApri"', "agent-punto", "Offerta"],
    _senza: ['data-action="mailInvia"'],
    gruppi: schede("posta"), nome: "Fixer", numero: "555-9000", configurata: true,
    mailAperta: null, mailScrivi: false,
    mailElenco: [{ idVoce: "m1", uscente: false, chi: "Zero", oggetto: "Offerta",
                   quando: "08/08 01:12", nuova: true }],
    haMail: true
  },
  // Una mail aperta nella console: chi, a chi, testo e i tasti.
  vistaMasterMailAperta: {
    vistaMasterPosta: true, modoMail: true, mailNuove: 0,
    _con: ['data-action="mailRispondi"', 'data-action="mailCancella"', 'data-action="mailChiudi"',
           "Ci sto."],
    _senza: ['data-action="mailInvia"', 'data-action="mailApri"'],
    gruppi: schede("posta"), nome: "Fixer", numero: "555-9000", configurata: true,
    mailAperta: { idVoce: "m1", uscente: false, oggetto: "Offerta", da: "Zero", a: "Fixer",
                  testo: "Ci sto.", quando: "08/08 01:12" },
    mailScrivi: false, mailElenco: [], haMail: true
  },
  vistaMasterMailVuota: {
    vistaMasterPosta: true, modoMail: true, mailNuove: 0,
    _con: ['data-action="mailNuova"', "Nessuna mail."],
    gruppi: schede("posta"), nome: "Fixer", numero: "555-9000", configurata: true,
    mailAperta: null, mailScrivi: false, mailElenco: [], haMail: false
  },
  // La chiamata al numero libero: la striscia sta sopra qualunque scheda.
  vistaMasterChiamataInArrivo: {
    vistaMasterGarden: true, gruppi: schede("garden"), voci: [], vuoto: true, gardenFirma: "F",
    chiamata: { inArrivo: true, inLinea: false, chiamo: false, nome: "Zero", durata: "00:00",
                png: "Sgt. Ortega" },
    _con: ['data-action="masterRispondi"', 'data-action="masterRiaggancia"', "Ti sta chiamando", "Zero",
           "agent-console-chiamata-png"],
    _senza: ["data-durata-master"]
  },
  vistaMasterChiamataInLinea: {
    vistaMasterGarden: true, gruppi: schede("garden"), voci: [], vuoto: true, gardenFirma: "F",
    chiamata: { inArrivo: false, inLinea: true, chiamo: false, nome: "Zero", durata: "01:12", png: "" },
    _con: ['data-action="masterRiaggancia"', "data-durata-master", "01:12", "Riaggancia"],
    _senza: ['data-action="masterRispondi"', "agent-console-chiamata-png"]
  },
  vistaMasterZiggurat: {
    gruppi: schede("ziggurat"), vuoto: false, scheda: null,
    voci: [{ id: "1", nome: "Afterlife", riga: "Locali · Night City · Watson" }]
  },
  vistaMasterZigguratModifica: {
    vistaMasterZiggurat: true, gruppi: schede("ziggurat"), vuoto: false, voci: [],
    scheda: {
      nuova: false, id: "1", nome: "Afterlife", citta: "Night City",
      zona: "Watson", testo: "Il bar dei Solo.",
      categorie: [{ chiave: "locali", etichetta: "Locali", scelta: true },
                  { chiave: "eventi", etichetta: "Eventi", scelta: false }]
    }
  },
  /* La bacheca aziendale: elenco degli avvisi e badge del tavolo. */
  /* Il badge si assegna da qui, e da qui si installa l'App: nel telefono
     del giocatore non c'e' un tasto che faccia nessuna delle due cose. */
  vistaMasterCorp: {
    gruppi: schede("corp"), vuoto: false, scheda: null,
    _con: ['data-action="corpSospendi"', 'data-action="corpAvvisoElimina"',
           'data-action="corpAssegna"', 'data-action="corpApp"', 'name="corpQuale"'],
    voci: [{ id: "1", titolo: "Protocollo di sicurezza", riga: "Bacheca · Arasaka · OBBLIGO · 12/08" }],
    badge: [{
      attore: "a1", nome: "Zero", corp: "Arasaka", haCorp: true, numero: "774-A",
      attivo: true, haApp: true, nomeLibero: "",
      corporazioni: [{ chiave: "", nome: "Nessuna Corporazione", scelta: false },
                     { chiave: "arasaka", nome: "Arasaka", scelta: true }],
      livelli: [{ valore: 1, scelto: false }, { valore: 2, scelto: true }]
    }],
    haBadge: true
  },
  /* Chi non ha un badge sta in elenco lo stesso: e' li' che glielo si da'.
     Senza Corporazione non c'e' niente da sospendere. */
  vistaMasterCorpSenzaBadge: {
    vistaMasterCorp: true, gruppi: schede("corp"), vuoto: true, voci: [], scheda: null,
    _con: ['data-action="corpAssegna"', 'data-action="corpApp"'],
    _senza: ['data-action="corpSospendi"'],
    badge: [{
      attore: "a2", nome: "Riffstorm", corp: "", haCorp: false, numero: "112-C",
      attivo: true, haApp: false, nomeLibero: "",
      corporazioni: [{ chiave: "", nome: "Nessuna Corporazione", scelta: true }],
      livelli: [{ valore: 2, scelto: false }]
    }],
    haBadge: true
  },
  vistaMasterCorpModifica: {
    vistaMasterCorp: true, gruppi: schede("corp"), vuoto: false, voci: [],
    badge: [], haBadge: false,
    _con: ['name="corpTitolo"', 'name="corpDestinataria"', 'name="corpTipo"',
           'name="corpLivelloArea"', 'name="corpImporto"'],
    scheda: {
      nuova: false, id: "1", titolo: "Archivio dati riservati",
      testo: "Serve l'autorizzazione del responsabile.", tag: "", livello: 4, importo: 0,
      tipi: [{ chiave: "avviso", etichetta: "Bacheca", scelto: false },
             { chiave: "accesso", etichetta: "Accessi", scelto: true }],
      corporazioni: [{ chiave: "*", nome: "Tutte le Corporazioni", scelta: false },
                     { chiave: "arasaka", nome: "Arasaka", scelta: true }]
    }
  },
  /* La libreria degli shard: si scrive solo da qui, come il casellario e il
     Database Urbano. */
  vistaMasterBd: {
    gruppi: schede("braindance"), vuoto: false, scheda: null,
    _con: ['data-action="fascicoloNuovo"', 'data-action="bdElimina"',
           'data-action="fascicoloApri"'],
    _senza: ['name="bdTitolo"'],
    voci: [{ id: "1", titolo: "Ultimo respiro", riga: "Illegale · 2′ · VD 15 · A chiunque · SCROLLER" }]
  },
  vistaMasterBdModifica: {
    vistaMasterBd: true, gruppi: schede("braindance"), vuoto: false, voci: [],
    _con: ['name="bdTitolo"', 'name="bdAutore"', 'name="bdGenere"',
           'name="bdDestinatario"', 'name="bdDurata"', 'name="bdVd"',
           'name="bdMeta"', 'name="bdTesto"', 'data-action="bdSalva"'],
    scheda: {
      nuova: false, id: "1", titolo: "Ultimo respiro", autore: "SCROLLER · BD NERO",
      meta: "SNUFF", testo: "L'ultimo minuto di un corriere.", durata: 2, vd: 15,
      generi: [{ chiave: "legale", etichetta: "Legale", scelto: false },
               { chiave: "illegale", etichetta: "Illegale", scelto: true }],
      destinatari: [{ chiave: "*", nome: "A chiunque", scelta: false },
                    { chiave: "555-0142", nome: "Zero · 555-0142", scelta: true }]
    }
  },
  vistaMasterBdVuota: {
    vistaMasterBd: true, gruppi: schede("braindance"), vuoto: true, voci: [], scheda: null,
    _con: ['data-action="fascicoloNuovo"'],
    _senza: ['data-action="bdElimina"']
  },
  vistaMasterArena: {
    gruppi: schede("arena"), vuoto: false, danno: "2d6",
    righe: [
      { id: "1", nome: "Zero", gladiatore: "Ronin", haGladiatore: true,
        distrutto: true, duelli: 4, vinti: 3, persi: 1 },
      { id: "2", nome: "Rogue", gladiatore: "", haGladiatore: false,
        distrutto: false, duelli: 0, vinti: 0, persi: 0 }
    ]
  },
  // Il calendario: la griglia del mese, il giorno toccato e i suoi eventi.
  vistaMasterTempo: {
    gruppi: schede("tempo"), dataLunga: "lunedi' 1 gennaio 2045", oraDelMondo: "00:00",
    settimanaNumero: 1, mesiAuto: true, rubricaVuota: false, scheda: null,
    giornoOra: "2045-01-01", orarioOra: "00:00",
    salti: [{ chiave: "giorno", secondi: 86400, etichetta: "1 giorno" }],
    intestazioneMese: "GENNAIO 2045", iniziali: ["L", "M", "M", "G", "V", "S", "D"],
    celle: [{ chiave: "2044-12-31", numero: 31, fuori: true },
            { chiave: "2045-01-01", numero: 1, oggi: true },
            { chiave: "2045-01-03", numero: 3, scelto: true, punto: true }],
    precedente: -1, seguente: 1, tornaOggi: false,
    giornoLungo: "martedi' 3 gennaio", haEventiGiorno: true,
    eventiGiorno: [{ id: "1", titolo: "Consegna a Watson", testo: "il furgone" },
                   { id: "2", titolo: "Retata", testo: "", privato: true }],
    coda: [{ attore: "a1", id: "d1", nome: "Zero", settimana: 1,
             etichetta: "Officina", icona: "i", nota: "ripara la moto" }],
    codaVuota: false,
    _con: ['data-action="tempoAvanza"', 'data-action="tempoMese"',
           'data-action="tempoImposta"', 'name="tempoGiorno"', 'name="tempoOrario"',
           'data-action="dtChiudi"', 'name="dtEsito-d1"',
           'data-action="calGiorno" data-giorno="2045-01-03"', 'agent-cal-punto',
           'data-action="calMese"', 'Consegna a Watson', 'data-action="fascicoloNuovo"',
           'fa-lock', 'Solo tu', 'Visibile al tavolo'],
    _senza: ['name="calTitolo"']
  },
  // Un giorno senza eventi: lo dice, e il tasto per aggiungerne resta.
  vistaMasterTempoGiornoVuoto: {
    vistaMasterTempo: true, gruppi: schede("tempo"), dataLunga: "d", oraDelMondo: "00:00",
    settimanaNumero: 1, mesiAuto: true, giornoOra: "2045-01-01", orarioOra: "00:00",
    salti: [], coda: [], codaVuota: true, celle: [], iniziali: [], tornaOggi: true,
    haEventiGiorno: false, eventiGiorno: [], giornoLungo: "g",
    _con: ['data-action="fascicoloNuovo"', 'data-mese="0"']
  },
  vistaMasterTempoEvento: {
    vistaMasterTempo: true, gruppi: schede("tempo"), dataLunga: "d", oraDelMondo: "00:00",
    settimanaNumero: 1, mesiAuto: false, rubricaVuota: true,
    giornoOra: "2045-01-01", orarioOra: "00:00",
    salti: [], coda: [], codaVuota: true, celle: [], iniziali: [],
    scheda: { nuova: true, id: "", titolo: "", giorno: "2045-01-03", testo: "", privato: true },
    // Un evento nuovo nasce privato: la tendina parte su «Solo io».
    _con: ['name="calTitolo"', 'value="2045-01-03"', 'data-action="calSalva"',
           'name="calVisibilita"', 'value="privato" selected'],
    _senza: ['data-action="calElimina"', 'data-action="fascicoloNuovo"']
  },
  /* Gli incarichi del master: elenco con la tendina dello stato su ogni
     riga, e il modulo in tre passi con «per chi» in testa. */
  vistaMasterIncarichi: {
    vistaMasterIncarichi: true, gruppi: schede("incarichi"),
    _con: ['data-action="fascicoloNuovo"', 'data-gig-stato="g1"', 'data-action="gigFiltro"',
           "Tutto il tavolo", "Kiwi", "stato-corso"],
    _senza: ['name="gigTitolo"'],
    gigFiltri: [{ chiave: "aperti", etichetta: "Attivi", attiva: true }],
    haIncarichi: true,
    incarichi: [
      { id: "g1", titolo: "La retata", stato: "corso", perTutti: true, perNome: "Tutto il tavolo",
        committente: "Rogue", ricompensa: "500 eb",
        stati: [{ valore: "proposto", etichetta: "Proposto" }, { valore: "corso", etichetta: "In corso", scelto: true }] },
      { id: "g2", titolo: "Il debito", stato: "proposto", perTutti: false, perNome: "Kiwi", stati: [] }
    ]
  },
  vistaMasterIncarichiVuoto: {
    vistaMasterIncarichi: true, gruppi: schede("incarichi"), tavoloVuoto: true,
    _con: ['data-action="fascicoloNuovo"', "Il tavolo è vuoto"],
    gigFiltri: [], incarichi: [], haIncarichi: false
  },
  vistaMasterIncarichiModulo: {
    vistaMasterIncarichi: true, gruppi: schede("incarichi"),
    _con: ['name="gigPer"', '<option value="*" selected>', 'value="a1"', 'name="gigTitolo"',
           'name="gigRicompensa"', 'name="gigStato"', 'data-action="gigSalva"', "Assegna"],
    _senza: ['data-action="gigElimina"', 'data-gig-stato='],
    scheda: { nuova: true, perTutti: true, titolo: "", committente: "", dettagli: "", ricompensa: "",
              persone: [{ valore: "a1", nome: "Kiwi", scelto: false }],
              stati: [{ valore: "proposto", etichetta: "Proposto", scelto: true }] }
  },
  vistaMasterIncarichiModifica: {
    vistaMasterIncarichi: true, gruppi: schede("incarichi"),
    _con: ['value="a1" selected', 'data-action="gigElimina"', 'value="Il debito"'],
    scheda: { nuova: false, id: "g2", perTutti: false, titolo: "Il debito", committente: "", dettagli: "",
              ricompensa: 200, persone: [{ valore: "a1", nome: "Kiwi", scelto: true }], stati: [] }
  },
  vistaMasterStati: {
    gruppi: schede("stati"), vuoto: false,
    _con: ['data-action="revocaStato"', 'data-flag="medscan"', 'data-id="1"'],
    righe: [{
      id: "1", nome: "Zero",
      stati: [
        { flag: "medscan", nome: "MedScan", testo: "Pronto soccorso",
          scaduto: false, nota: "restano 45 min" },
        { flag: "fortify", nome: "4Tify", testo: "muretto",
          nota: "dado di danno in piu' non ancora speso" },
        { flag: "ziggurat", nome: "Ziggurat", testo: "Night City", nota: "non scade", fisso: true }
      ]
    }]
  },
  /* WatchBox si fa scattare da qui, e i guai di HusTool si chiudono. */
  vistaMasterStatiDlc: {
    vistaMasterStati: true, gruppi: schede("stati"), vuoto: false,
    _con: ['data-action="watchScatta"', 'name="watchNota-3"', 'data-action="husGestito"', 'data-voce="v1"'],
    righe: [{
      id: "3", nome: "Kiwi",
      stati: [
        { flag: "watchbox", nome: "WatchBox", testo: "Retro del bar", nota: "VD 13", scatta: true },
        { flag: "hustool", voce: "v1", nome: "HusTool", testo: "Consegnare un pacco",
          nota: "guai", gestisci: true, scaduto: true }
      ]
    }]
  },
  vistaMasterStatiScaduto: {
    vistaMasterStati: true, gruppi: schede("stati"), vuoto: false,
    righe: [{
      id: "2", nome: "Rogue",
      stati: [{ flag: "medscan", nome: "MedScan", testo: "Chirurgia",
                scaduto: true, nota: "gia' scaduto" }]
    }]
  },
  vistaMasterStatiVuoto: {
    vistaMasterStati: true, gruppi: schede("stati"), vuoto: true, righe: []
  },
  vistaMasterTavolo: {
    gruppi: schede("tavolo"), vuoto: false,
    giocatori: [
      { id: "1", nome: "Zero", numero: "555-0142",
        repNota: true, rep: 6, repLivello: "Ti conoscono in citta'" },
      // Una scheda senza reputazione leggibile: niente tasti, solo l'avviso.
      { id: "2", nome: "Rogue", numero: "555-0001", repNota: false, rep: null, repLivello: "" }
    ],
    candidati: [{ id: "3", nome: "Kiwi", numero: "555-0002" }],
    _con: ['data-action="repMuovi"', 'data-quanto="-1"', 'name="repMotivo-1"'],
    _senza: ['name="repMotivo-2"']
  }
};

let errori = 0;

/*
 * Le fotografie: l'HTML di ogni caso, salvato in test/istantanee/. Sono il
 * riferimento del refactor — uno spostamento giusto non cambia una virgola
 * della resa. `node verifica.cjs --fotografa` le riscrive; senza, ogni caso
 * si confronta con la sua e una differenza fa fallire la prova.
 * I fine riga non contano: Foundry non li vede, e su Windows un editor li
 * cambia senza chiedere.
 */
const ISTANTANEE = path.join(RADICE, "test/istantanee");
const FOTOGRAFA = process.argv.includes("--fotografa");
if (FOTOGRAFA) fs.mkdirSync(ISTANTANEE, { recursive: true });

function confrontaFotografia(nome, html) {
  const file = path.join(ISTANTANEE, `${nome}.html`);
  if (FOTOGRAFA) {
    fs.writeFileSync(file, html);
    return;
  }
  if (!fs.existsSync(file)) {
    throw new Error("manca la fotografia: lancia `node verifica.cjs --fotografa`");
  }
  const attesa = fs.readFileSync(file, "utf8").replace(/\r\n/g, "\n");
  if (attesa === html.replace(/\r\n/g, "\n")) return;
  const a = attesa.split("\n"), b = html.split("\n");
  let riga = 0;
  while (riga < a.length && a[riga] === b[riga]) riga += 1;
  throw new Error(`diversa dalla fotografia alla riga ${riga + 1}:\n` +
    `      prima: ${(a[riga] ?? "<fine>").trim().slice(0, 120)}\n` +
    `      ora:   ${(b[riga] ?? "<fine>").trim().slice(0, 120)}`);
}

for (const [nome, dati] of Object.entries(visteMaster)) {
  try {
    const { _senza = [], _con = [], ...contesto } = dati;
    const html = modelloMaster({ ...baseMaster, [nome]: true, ...contesto });
    if (!html.includes("agent-console")) throw new Error("resa vuota");
    // La marca sta sulla scocca: se qualcuno toglie `app-{{appCorrente}}`
    // dalla console, saltano tutti i casi insieme.
    if (!/agent-console app-\w+/.test(html)) throw new Error("scocca senza marca");
    for (const pezzo of _senza) {
      if (html.includes(pezzo)) throw new Error(`presente ma non dovrebbe: ${pezzo}`);
    }
    for (const pezzo of _con) {
      if (!html.includes(pezzo)) throw new Error(`manca dalla resa: ${pezzo}`);
    }
    confrontaFotografia(nome, html);
    console.log(`ok   ${nome}`);
  } catch (errore) {
    errori += 1;
    console.log(`ROTTA ${nome}: ${errore.message}`);
  }
}

for (const [nome, dati] of Object.entries(viste)) {
  try {
    const { _vietato = [], _senza = [], _con = [], ...contesto } = dati;
    const html = modello({ ...base, [nome]: true, ...contesto });
    if (!html.includes("agent-scocca")) throw new Error("resa vuota");

    const leggibile = senzaInstradamento(html);
    for (const numero of _vietato) {
      if (leggibile.includes(numero)) throw new Error(`numero coperto reso: ${numero}`);
    }
    for (const pezzo of _senza) {
      if (html.includes(pezzo)) throw new Error(`presente ma non dovrebbe: ${pezzo}`);
    }
    for (const pezzo of _con) {
      if (!html.includes(pezzo)) throw new Error(`manca dalla resa: ${pezzo}`);
    }

    confrontaFotografia(nome, html);
    console.log(`ok   ${nome}`);
  } catch (errore) {
    errori += 1;
    console.log(`ROTTA ${nome}: ${errore.message}`);
  }
}

// Il testo piu' piccolo del foglio di stile. Sotto i 10 pixel (0.625rem)
// non si legge su un monitor normale, e sullo schermo Retina di un Mac
// sembra nitido lo stesso: per questo si controlla qui e non a occhio.
// Le lettere sotto le cifre del tastierino sono decorazione e restano
// piu' piccole di proposito.
// Il foglio di stile e' diviso in piu' file, e Foundry li carica nell'ordine
// del manifest: l'ordine e' la cascata. I nomi portano un numero davanti
// proprio per questo, e il manifest deve elencarli tutti e in quell'ordine.
const FOGLI = JSON.parse(fs.readFileSync(path.join(RADICE, "module.json"), "utf8")).styles;
{
  const suDisco = fs.readdirSync(path.join(RADICE, "styles"))
    .filter(f => f.endsWith(".css")).sort().map(f => `styles/${f}`);
  if (JSON.stringify(FOGLI) !== JSON.stringify(suDisco)) {
    errori += 1;
    console.log(`ROTTI i fogli di stile del manifest: ${JSON.stringify(FOGLI)} contro ${JSON.stringify(suDisco)}`);
  }
}
const foglioIntero = () => FOGLI.map(f => fs.readFileSync(path.join(RADICE, f), "utf8")).join("");

{
  const foglio = foglioIntero();
  const ECCEZIONI = [".agent-tasto-lettere"];
  for (const m of foglio.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const dim = /font-size:\s*([0-9.]+)rem/.exec(m[2]);
    if (!dim || Number(dim[1]) >= 0.625) continue;
    if (ECCEZIONI.some(e => m[1].includes(e))) continue;
    errori += 1;
    console.log(`ROTTA testo minuscolo: ${dim[1]}rem in ${m[1].trim().split("\n").pop()}`);
  }
}

// Le classi del foglio di stile che nessuno usa piu'. Nella 0.19.1 erano
// trentotto, rimaste da schermate rifatte: si portavano dietro regole che
// nessuno leggeva e che confondevano chi cercava quella giusta. Conta solo
// le classi `agent-`, che non si costruiscono mai a pezzi: `app-`, `tema-`,
// `genere-` e le altre nascono da un nome (`app-{{chiave}}`) e non si
// possono cercare cosi'.
{
  const foglio = foglioIntero()
    .replace(/\/\*[\s\S]*?\*\//g, "");
  // Anche le sottocartelle: le viste delle finestre stanno in scripts/finestra/.
  const tutti = (cartella, estensione) => fs.readdirSync(path.join(RADICE, cartella), { recursive: true })
    .filter(f => f.endsWith(estensione)).map(f => path.join(RADICE, cartella, f));
  const sorgenti = [...tutti("templates", ".hbs"), ...tutti("scripts", ".js")]
    .map(f => fs.readFileSync(f, "utf8")).join("\n");
  const classi = new Set([...foglio.matchAll(/\.(agent-[\w-]+)/g)].map(m => m[1]));
  for (const classe of [...classi].sort()) {
    if (sorgenti.includes(classe)) continue;
    errori += 1;
    console.log(`ROTTA classe mai usata: .${classe}`);
  }
}

if (mancanti.size) {
  console.log("\nchiavi di lingua mancanti:");
  for (const chiave of [...mancanti].sort()) console.log("  " + chiave);
  errori += mancanti.size;
}

process.exit(errori || parzialiSbagliati ? 1 : 0);
