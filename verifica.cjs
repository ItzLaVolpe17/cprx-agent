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

function loadHandlebars() {
  // Un percorso chiesto a mano non ripiega: se e' sbagliato, lo si deve sapere.
  // FOUNDRY_HANDLEBARS e' il nome che usava la prova prima di npm.
  const asked = process.env.HANDLEBARS || process.env.FOUNDRY_HANDLEBARS;
  if (asked) return require(asked);
  // "handlebars" lo trova anche da NODE_PATH, come fa il workflow di release.
  const candidates = [
    "handlebars",
    "D:/Foundry/FoundryV12/Code/resources/app/node_modules/handlebars"
  ];
  for (const candidate of candidates) {
    try {
      return require(candidate);
    } catch (error) {
      if (error.code !== "MODULE_NOT_FOUND") throw error;
    }
  }
  throw new Error("Handlebars non trovato: lancia `npm install`, oppure HANDLEBARS=<path>.");
}

const Handlebars = loadHandlebars();

const ROOT = __dirname;
const source = fs.readFileSync(path.join(ROOT, "templates/phone.hbs"), "utf8");
const it = JSON.parse(fs.readFileSync(path.join(ROOT, "lang/it.json"), "utf8"));

const absent = new Set();
Handlebars.registerHelper("localize", (key) => {
  if (typeof key !== "string") return "";
  if (!(key in it)) absent.add(key);
  return it[key] ?? key;
});

// Le viste stanno in parziali (templates/agent/, templates/master/): si
// registrano col nome che hanno in Foundry, e devono essere quelli che il
// modulo carica (PARZIALI in comune.js).
let partialsWrong = false;
const partialsOnDisk = require("./test/parziali.cjs").registerPartials(Handlebars, ROOT);
{
  const text = fs.readFileSync(path.join(ROOT, "scripts/common.js"), "utf8");
  const list = /export const PARTIALS = \[([\s\S]*?)\]\.map/.exec(text);
  const declared = list ? [...list[1].matchAll(/"([^"]+)"/g)].map(m => m[1]) : [];
  const paths = declared.map(p => p.startsWith("modules/") ? p : `modules/cprx-agent/templates/${p}`);
  const missing = partialsOnDisk.filter(p => !paths.includes(p));
  const inMore = paths.filter(p => !partialsOnDisk.includes(p));
  if (missing.length || inMore.length) {
    console.log(`ROTTA PARZIALI in comune.js non corrisponde a templates/: mancano ${missing.join(", ") || "-"}; in piu' ${inMore.join(", ") || "-"}`);
    partialsWrong = true;
  }
}

const template = Handlebars.compile(source);

const base = {
  nameActor: "Zero", image: "a.png", canWrite: true, eGm: true,
  // Il dock sta fuori dalle viste: come la barra di stato, legge da qui.
  dock: [
    { app: "phone", icon: "i", label: "Phone", active: true, count: 1 },
    { app: "messages", icon: "i", label: "Messaggi", active: false },
    { app: "phone", sheet: "contacts", icon: "i", label: "Contatti", active: false },
    { app: "jobs", icon: "i", label: "Incarichi", active: false }
  ],
  numberMy: "555-0142", welcomeBack: "Bentornato, Zero",
  // Lo sfondo si rende fuori dalle viste, come la barra di stato.
  wallpaper: "modules/cprx-agent/assets/wallpapers/nightcity.jpg", wallpaperVisible: true,
  labelApp: "App", iconApp: "fa-solid fa-x", description: "description",
  maker: "Segotari", keyApp: "gladiator", appCurrent: "home"
};

/* Quello che ogni sezione delle Impostazioni si porta dietro. */
const setBase = () => ({
  viewSettings: true,
  themes: [{ key: "night", label: "Notte", enabled: true }],
  accent: "#fff", handle: "Zero", nameReal: "Anastasia Laskowska", greetingHandle: true,
  initial: "ZE", identityName: "Zero", identityRow: "AGENT · POCKET · 555-0142",
  number: "555-0142", agentInternal: true, gps: false, scanlines: true,
  setToggles: [
    { key: "sounds", on: true, name: "Suoni", note: "Messaggi, chiamate e avvisi" },
    { key: "openOnCall", on: false, name: "Apri", note: "Una chiamata" }
  ],
  setContacts: [{ id: "c1", name: "Rogue", concealed: true }, { id: "c2", name: "Kiwi", concealed: false }],
  setHidden: 1,
  setApp: [
    { key: "medscan", name: "MedScan", maker: "Trauma Team", icon: "i", monthly: false, fixed: false },
    { key: "corp", name: "Arasaka", maker: "Corporate", icon: "i", monthly: false, fixed: true }
  ],
  setInfo: [{ name: "Numero di serie", value: "CR-0A1-B2C" }],
  setArchivePercent: 12,
  wallpaperChosen: "arasaka", wallpaperName: "ARASAKA",
  wallpapers: [
    { key: "", label: "Nessuno", url: "", chosen: false },
    { key: "arasaka", label: "ARASAKA", url: "a.jpg", chosen: true }
  ]
});

const views = {
  // La prima accensione: cinque passi, e ognuno accende un blocco diverso.
  // Il dock non c'e' — come sul vetro di blocco, non c'e' niente da aprire.
  viewSetupBoot: {
    viewSetup: true, appCurrent: "setup", dock: null,
    _con: ['data-action="setupNext"', "agent-setup-dot"],
    _without: ["agent-dock", 'data-action="setupBack"'],
    setupBoot: true, setupFirst: true, setupLast: false,
    setupPoints: [{ key: "boot", done: true }, { key: "identity", done: false }],
    template: "Agent · Pocket", serial: "CR-I77-ZRV", number: "555-0142"
  },
  viewSetupIdentity: {
    viewSetup: true, appCurrent: "setup", dock: null,
    _con: ['data-action="setupBack"', 'name="handle"', "agent-setup-preview",
           'data-action="setupHandle"', 'data-handle="Ronin"'],
    setupIdentity: true, setupFirst: false, setupLast: false,
    setupPoints: [{ key: "boot", done: true }, { key: "identity", done: true }],
    handleChoices: ["Ronin", "Static", "Vixen"],
    handle: "Zero", nameReal: "Anna Vega", greetingHandle: true,
    greetingPreview: "Bentornato, Zero"
  },
  viewSetupLook: {
    viewSetup: true, appCurrent: "setup", dock: null,
    _con: ['data-action="chooseTheme"', 'data-action="wallpaper"'],
    setupLook: true, setupFirst: false, setupLast: false,
    setupPoints: [{ key: "boot", done: true }],
    themes: [{ key: "night", label: "Notte", enabled: true }],
    wallpapers: [
      { key: "", label: "Nessuno", url: "", chosen: false },
      { key: "nightcity", label: "Night City", url: "a.jpg", chosen: true }
    ]
  },
  // Un Corporativo non sceglie dove vive: glielo da' l'azienda.
  viewSetupHousing: {
    viewSetup: true, appCurrent: "setup", dock: null,
    _con: ['name="lodging"', 'name="food"'],
    setupHousing: true, setupFirst: false, setupLast: false,
    setupPoints: [{ key: "boot", done: true }],
    corporate: false, total: 1500,
    lodgings: [{ key: "conapt", label: "Conapt", fee: 1000, chosen: true }],
    foods: [{ key: "generic", label: "Generico", cost: 500, chosen: true }]
  },
  viewSetupHousingCorp: {
    viewSetup: true, appCurrent: "setup", dock: null,
    _without: ['name="lodging"'],
    setupHousing: true, setupFirst: false, setupLast: false,
    setupPoints: [{ key: "boot", done: true }],
    corporate: true, lodgings: [], foods: []
  },
  viewSetupDevice: {
    viewSetup: true, appCurrent: "setup", dock: null,
    _con: ['name="agentInternal"', 'name="gps"'],
    setupDevice: true, setupFirst: false, setupLast: true,
    setupPoints: [{ key: "boot", done: true }],
    agentInternal: false, gps: true
  },
  viewLock: {
    dateLong: "venerdi' 08 agosto", nameLock: "Zero", notRead: 3, numberMy: "555-0142"
  },
  // Sul vetro di blocco il dock non c'e': non c'e' niente da aprire.
  viewLockWithoutDock: {
    viewLock: true, dock: null,
    _without: ["agent-dock"],
    dateLong: "venerdi' 08 agosto", nameLock: "Zero", notRead: 0, numberMy: "555-0142"
  },
  viewLockBed: {
    viewLock: true,
    dateLong: "venerdi' 08 agosto", nameLock: "Zero", notRead: 0, numberMy: "555-0142"
  },
  viewBank: {
    appCurrent: "bank",
    _con: ["app-bank", "agent-card-chip", "agent-flow", 'data-action="filterBank"',
           'data-action="bankPanel"', 'data-panel="requests"', 'data-panel="dueDates"',
           "agent-card-name", "agent-account-button-count"],
    // «Carta» e «Componi» non ci sono piu': il primo mostrava dati gia'
    // scritti altrove, il secondo apriva il tastierino del telefono.
    _without: ['data-panel="card"', "fa-qrcode"],
    requests: { count: 2, empty: false, rows: [] },
    eddies: 999280, eddiesKnown: true, eddiesOrigin: "system.wealth.value",
    holder: "Zero", numberMy: "555-0142", target: "",
    numberCard: "4471 \u00b7\u00b7 \u00b7\u00b7 8820", expiryCard: "08/79", serial: "CR-I77-ZRV",
    bankForm: "", bankSend: false, bankRequest: false, bankRequests: false,
    week: [{ label: "GIO", inside: 40, outside: 10 }, { label: "VEN", inside: 0, outside: 100 }],
    netWeek: 1900, incomeMonth: 48200, outgoingMonth: 12750,
    filtersBank: [
      { key: "all", label: "Tutti", active: true },
      { key: "income", label: "Entrate", active: false }
    ],
    empty: false,
    days: [{
      day: "VEN 08 AGO", balanceText: "+1900", positive: true,
      rows: [
        { income: true, amount: "+2400", mark: "i", reason: "Lavoro Watson", counterpart: "Fixer", ora: "01:52" },
        { income: false, amount: "\u2212500", mark: "i", reason: "MedScan", counterpart: "", ora: "22:10" }
      ]
    }]
  },
  /* Il pannello del bonifico si apre da un tasto: chiuso non c'e'. */
  viewBankSend: {
    viewBank: true, appCurrent: "bank",
    // Mandare ha una schermata sua: la carta e i movimenti non ci sono.
    _con: ['data-action="bankSend"', 'name="reason"', "agent-step-head"],
    _without: ["agent-account-buttons", "agent-flow"],
    eddies: 4000, holder: "Zero", numberMy: "555-0142",
    target: "", numberCard: "0000 \u00b7\u00b7 \u00b7\u00b7 0000", expiryCard: "01/79",
    serial: "CR-000-000", bankForm: "send", bankSend: true,
    bankRequest: false, bankRequests: false, bankSteps: true, eddiesKnown: true,
    transfer: { ask: false, recipients: [], empty: false,
      chosen: { name: "Rogue", initial: "R" }, amount: 200,
      amounts: [{ value: 50, label: "50", chosen: false }, { value: 200, label: "200", chosen: true }],
      ready: true, who: "Rogue", format: "CPRX.TransferSend", label: "Invia 200 eb a Rogue",
      left: 3800, balance: 4000, under: false },
    week: [], netWeek: 0, incomeMonth: 0, outgoingMonth: 0,
    filtersBank: [], empty: true, days: []
  },
  viewBankRequest: {
    viewBank: true, appCurrent: "bank",
    _con: ['data-action="bankRequest"', "Chiedi a Rogue"],
    _without: ["Sul conto ti restano", "agent-account-buttons"],
    eddies: 4000, eddiesKnown: true, bankForm: "request", bankRequest: true, bankSteps: true,
    transfer: { ask: true, recipients: [], empty: false, chosen: { name: "Rogue", initial: "R" },
      amount: "", amounts: [], ready: false, who: "Rogue", format: "CPRX.TransferAsk",
      label: "Chiedi a Rogue", left: null, balance: 4000, under: false },
    week: [], filtersBank: [], empty: true, days: []
  },

  /* Le richieste ricevute: chi, quanto, perche', e i due tasti. Una
     richiesta coperta resta ??? e il numero non compare. */
  viewBankRequests: {
    viewBank: true, appCurrent: "bank",
    _con: ['data-action="bankPayRequest"', 'data-action="bankIgnoreRequest"',
           "Affitto del garage", "300 eb", "???"],
    _forbidden: ["555-0099"],
    eddies: 4000, eddiesKnown: true, holder: "Zero", bankForm: "requests", bankRequests: true,
    requests: { count: 2, empty: false, rows: [
      { id: "r1", name: "Rogue", initial: "R", amount: 300, reason: "Affitto del garage", when: "21:04" },
      { id: "r2", name: "???", initial: "?", amount: 50, reason: "Senza causale", when: "12 ago" }
    ] },
    week: [], filtersBank: [], empty: true, days: []
  },
  viewBankRequestsEmpty: {
    viewBank: true, appCurrent: "bank",
    _con: ["Nessuno ti ha chiesto soldi"],
    _without: ['data-action="bankPayRequest"', "agent-account-button-count"],
    eddies: 4000, eddiesKnown: true, bankForm: "requests", bankRequests: true,
    requests: { count: 0, empty: true, rows: [] },
    week: [], filtersBank: [], empty: true, days: []
  },
  /* Le scadenze: casa, un abbonamento, Elflines compreso nel vitto, i soldi
     che non bastano e un arretrato, col tasto che porta a House. */
  viewBankDueDates: {
    viewBank: true, appCurrent: "bank",
    _con: ["Casa e vitto", "Brainwasher", "Compreso nel vitto", "Mancano {howMuch} eb",
           'data-app="housing"', 'data-app="brainwasher"', "Sei indietro di"],
    _without: ["Non sei nel tavolo", "riscuote il mese a mano"],
    eddies: 1000, eddiesKnown: true, bankForm: "dueDates", bankDueDates: true,
    requests: { count: 0, empty: true, rows: [] },
    dueDates: {
      data: "1 settembre 2075", days: 24,
      rows: [
        { name: "Casa e vitto", under: "Conapt · Generico", amount: 1100, free: false, app: "housing" },
        { name: "Brainwasher", under: "Abbonamento mensile", amount: 50, free: false, app: "brainwasher" },
        { name: "Elflines Online", under: "Compreso nel vitto", amount: 0, free: true, app: "elflines" }
      ],
      total: 1150, after: -150, missing: 150, arrears: 2, arrearAmount: 2200,
      auto: true, inTable: true
    },
    week: [], filtersBank: [], empty: true, days: []
  },
  viewBankDueDatesOutside: {
    viewBank: true, appCurrent: "bank",
    _con: ["Non sei nel tavolo", "Li paga l", "primo del mese è domani"],
    _without: ["Mancano", "Salda da House", "−0"],
    eddies: 1000, eddiesKnown: true, bankForm: "dueDates", bankDueDates: true,
    requests: { count: 0, empty: true, rows: [] },
    dueDates: {
      data: "1 settembre 2075", days: 1, tomorrow: true,
      rows: [{ name: "Casa e vitto", under: "Li paga l'azienda", amount: 0, free: true, app: "housing" }],
      total: 0, after: 1000, missing: 0, arrears: 0, arrearAmount: 0,
      auto: false, inTable: false
    },
    week: [], filtersBank: [], empty: true, days: []
  },

  viewBankEmpty: {
    viewBank: true, eddies: "\u2014", eddiesKnown: false, holder: "Zero",
    numberMy: "555-0142", target: "", numberCard: "0000 \u00b7\u00b7 \u00b7\u00b7 0000",
    expiryCard: "01/79", serial: "CR-000-000", bankForm: "", bankSend: false,
    bankRequest: false, bankRequests: false,
    week: [], netWeek: 0, incomeMonth: 0, outgoingMonth: 0,
    filtersBank: [], empty: true, days: []
  },
  /* Corp Link. La schermata di scelta e le quattro linguette: tre non
     leggono niente di archiviato, e infatti nei casi qui sotto arrivano
     senza nessuna sorgente dietro. */
  /* Senza badge non c'e' niente da mostrare e niente da premere: la
     Corporazione la assegna il master dalla console. */
  viewCorpWithoutBadge: {
    viewCorp: true, appCurrent: "corp", corpWithoutBadge: true, eGm: true,
    _con: ["app-corp", "agent-corp-badge"],
    _without: ['data-action="corpSheet"', 'data-action="corpChoose"']
  },
  viewCorpBoard: {
    viewCorp: true, appCurrent: "corp", corpSetup: false,
    _con: ['data-action="corpSheet"', "agent-corp-badge", "agent-tag"],
    corp: {
      choice: true, key: "arasaka", homebrew: false, name: "Arasaka",
      glyph: "亜", color: "#e03b3b", sector: "Sicurezza corporativa",
      hq: "Tokyo, Giappone", offices: "Ovunque", notes: "Tre fazioni interne.",
      executive: "Hanako Arasaka", employees: "1 000 000",
      level: 2, badge: "774-A", enabled: true
    },
    corpStatus: "Valido", corpHaSheet: true,
    corpSheets: [
      { key: "board", label: "Bacheca", active: true },
      { key: "accesses", label: "Accessi", active: false }
    ],
    corpBoardOpen: true,
    notices: [{ id: "a1", title: "Protocollo di sicurezza", text: "Badge a ogni varco.",
               tag: "OBBLIGO", when: "12/08" }],
    haNotices: true, accesses: [], gigs: [], haGigs: false, benefit: []
  },
  /* Badge sospeso: nessuna area aperta, e la scheda della Corporazione non
     c'e' perche' e' una inventata al tavolo. */
  viewCorpAccesses: {
    viewCorp: true, appCurrent: "corp", corpSetup: false,
    _con: ["agent-corp-access"],
    corp: {
      choice: true, key: "", homebrew: true, name: "Kang Tao",
      glyph: "K", color: "#8fa8c8", sector: "Corporazione indipendente",
      hq: "", offices: "", notes: "", executive: "", employees: "",
      level: 1, badge: "112-C", enabled: false
    },
    corpStatus: "Sospeso", corpHaSheet: false,
    corpSheets: [{ key: "accesses", label: "Accessi", active: true }],
    corpAccessesOpen: true,
    accesses: [
      { key: "lobby", name: "Atrio", note: "Orari d'ufficio.", level: 1, open: false },
      { key: "helipad", name: "Eliporto", note: "Solo dirigenza.", level: 5, open: false }
    ],
    notices: [], haNotices: false, gigs: [], haGigs: false, benefit: []
  },
  viewCorpGigs: {
    viewCorp: true, appCurrent: "corp", corpSetup: false,
    // Gli incarichi li mette l'azienda: si leggono, non si aprono.
    _con: ["agent-entry-figure", "agent-corp-gig"],
    _without: [`data-action="edit"`],
    corp: {
      choice: true, key: "militech", homebrew: false, name: "Militech International",
      glyph: "▼", color: "#4a7fe0", sector: "Armi", hq: "Washington D.C.",
      offices: "Roma, Zurigo", notes: "Nazionalizzata e poi no.",
      executive: "Donald Lundee", employees: "350 000", level: 3, badge: "301-F", enabled: true
    },
    labelApp: "Militech International",
    corpStatus: "Valido", corpHaSheet: true,
    corpSheets: [{ key: "gigs", label: "Incarichi", active: true }],
    corpGigsOpen: true,
    gigs: [{ id: "l1", title: "Scorta a un dirigente",
                  text: "Trasferimento notturno da Japantown a Northside.",
                  tag: "SICUREZZA", amount: 6500 }],
    haGigs: true, notices: [], haNotices: false, accesses: [], benefit: []
  },
  viewCorpBenefit: {
    viewCorp: true, appCurrent: "corp", corpSetup: false,
    _con: ["agent-corp-benefit"],
    corp: {
      choice: true, key: "traumateam", homebrew: false, name: "Trauma Team",
      glyph: "✚", color: "#ff2e6e", sector: "Paramedici", hq: "Seattle",
      offices: "Nord America", notes: "Neutrale durante la Guerra.",
      executive: "Bob Jones", employees: "15 000", level: 4, badge: "550-B", enabled: true
    },
    corpStatus: "Valido", corpHaSheet: true,
    corpSheets: [{ key: "benefit", label: "Benefit", active: true }],
    corpBenefitOpen: true,
    benefit: [
      { key: "medical", name: "Copertura medica", note: "A carico dell'azienda.", enabled: true },
      { key: "severance", name: "Buonuscita", note: "Gradi alti.", enabled: false }
    ],
    notices: [], haNotices: false, accesses: [], gigs: [], haGigs: false
  },
  viewHousing: {
    appCurrent: "housing",
    // Il QG non sta piu' qui: ha un'App sua.
    _con: ["app-housing", 'data-action="homeChoose"', 'data-action="homePay"'],
    _without: ["housingUpgrade", "PMQG", "agent-hq"],
    lodging: "conapt", food: "generic", corporate: false,
    fee: 1000, foodCost: 500, total: 1500, arrears: 0, discount: 0, haDiscount: false,
    labelLodging: "Conapt", labelFood: "Cibo generico",
    lodgings: [{ key: "conapt", label: "Conapt", fee: 1000, chosen: true }],
    foods: [{ key: "generic", label: "Cibo generico", cost: 500, chosen: true }],
    eddies: 9000, eddiesKnown: true, uncovered: false, haArrears: false,
    canPay: true,
    history: [], haHistory: false,
    lastText: "08/08/2077"
  },
  /* Con una miglioria che sconta, il totale non torna con le tabelle: la
     riga che lo dice deve esserci, altrimenti sembra un errore. */
  viewHousingDiscounted: {
    viewHousing: true, lodging: "conapt", food: "generic", corporate: false,
    _con: ["agent-row-status"],
    fee: 670, foodCost: 400, total: 1070, arrears: 0, discount: 430, haDiscount: true,
    labelLodging: "Conapt", labelFood: "Cibo generico",
    lodgings: [], foods: [], eddies: 9000, eddiesKnown: true, uncovered: false,
    haArrears: false, canPay: true,
    history: [{ when: "01/08", amount: -1070, counterpart: "Padrone di casa" }],
    haHistory: true, lastText: "01/08/2077"
  },
  viewHousingCorporate: {
    viewHousing: true, lodging: "conaptCorp", food: "good", corporate: true,
    fee: 0, foodCost: 0, total: 0, arrears: 0,
    labelLodging: "Conapt corporativo", labelFood: "Cibo buono",
    lodgings: [{ key: "conaptCorp", label: "Conapt corporativo", fee: 2000, chosen: true }],
    foods: [{ key: "good", label: "Cibo buono", cost: 1000, chosen: true }],
    eddies: 500, eddiesKnown: true, uncovered: false, haArrears: false,
    // Un Corporativo non sceglie dove vive e non paga: casa e vitto glieli
    // da' l'azienda.
    _without: ['data-action="homeChoose"', 'data-action="homePay"'],
    canPay: false,
    history: [], haHistory: false,
    lastText: "mai"
  },
  viewHousingOverdue: {
    viewHousing: true, lodging: "cubicle", food: "kibble", corporate: false,
    fee: 200, foodCost: 100, total: 300, arrears: 3,
    labelLodging: "Cubicolo", labelFood: "Kibble",
    lodgings: [], foods: [], eddies: 12, eddiesKnown: true,
    uncovered: true, haArrears: true, lastText: "mai"
  },
  /* Affitto non automatico: la riga che lo dice, e un alloggio homebrew
     nell'elenco (arriva col suo nome, non con una chiave di lingua). */
  viewHousingToHand: {
    viewHousing: true, lodging: "x-capsule", food: "generic", corporate: false,
    monthsAuto: false,
    fee: 80, foodCost: 500, total: 580, arrears: 0,
    labelLodging: "Hotel capsula", labelFood: "Cibo generico",
    lodgings: [{ key: "x-capsule", label: "Hotel capsula", fee: 80, chosen: true }],
    foods: [{ key: "generic", label: "Cibo generico", cost: 500, chosen: true }],
    eddies: 900, eddiesKnown: true, uncovered: false, haArrears: false,
    lastText: "mai"
  },
  /* Il calendario. La griglia si prova piena: un mese che comincia di
     giovedi' ha caselle fuori mese in testa e in coda, ed e' li' che una
     griglia storta si vede. */
  /* Il Quartier Generale: il conto della squadra, una proposta di un altro
     e una mia, una miglioria costruita col Sostegno Morale a tre (il
     terzo livello acceso), e le altre da proporre. Nessun tasto che compra:
     da un telefono si propone, compra il master. */
  viewHq: {
    appCurrent: "hq", canWrite: true,
    _con: ["app-hq", 'data-action="hqPropose"', 'data-type="buy"', 'data-type="upgrade"',
           'data-action="hqWithdraw"', 'data-action="hqLiveIn"', "Vivo nel QG", "proposta da {who}",
           "agent-hq-morale", "FORTUNA +1", "Mighty Manor", "120"],
    _without: ['data-action="hqBuy"', 'data-action="hqRemove"', 'data-action="hqPoints"',
             "agent-arena-notice"],
    labelApp: "QG", iconApp: "i", hqEnabled: true, hqAccess: true,
    hqName: "Mighty Manor", hqPlace: "Santo Domingo", hqDescription: "Garage", hqNotes: "",
    pmqg: 120, howManyBuilt: 1, cost: 40, workstationMissed: false, inHq: true,
    haReduction: false, tooManyProposals: false,
    built: [{ key: "morale", name: "Sostegno Morale", note: "50 eb in meno", boost: "Fino a dieci",
      built: true, level: 3, max: 10, multiple: true, complete: false, type: "upgrade",
      proposalOf: "", proposalMy: "", affordable: true,
      morale: [{ n: 2, text: "Si guarisce" }, { n: 3, text: "FORTUNA +1 a tutti" }] }],
    available: [
      { key: "studio", name: "Studio", note: "Rocker +2", boost: "Progetto", built: false,
        level: 0, max: 1, type: "buy", proposalOf: "Kiwi", proposalMy: "", affordable: true, morale: [] },
      { key: "laboratory", name: "Laboratorio", note: "Due progetti", boost: "Tre", built: false,
        level: 0, max: 1, type: "buy", proposalOf: "Zero", proposalMy: "pm1", affordable: true, morale: [] },
      { key: "prison", name: "Prigione", note: "Un prigioniero", boost: "Tre celle", built: false,
        level: 0, max: 1, type: "buy", proposalOf: "", proposalMy: "", affordable: true, morale: [] }
    ],
    proposals: [{ id: "pk", who: "Kiwi", mine: false, what: "Costruire: Studio" },
               { id: "pm1", who: "Zero", mine: true, what: "Costruire: Laboratorio" }],
    haProposals: true,
    log: [{ text: "+40 PMQG", when: "01/08" }], haLog: true
  },
  /* Senza accesso e con la Postazione persa: i due avvisi. Senza punti i
     tasti per proporre sono spenti. */
  viewHqWithoutAccess: {
    viewHq: true, appCurrent: "hq", canWrite: true,
    _con: ["agent-arena-notice", "non ha accesso al QG", "Postazione di Lavoro è andata persa", "disabled",
           "Non vivo nel QG"],
    labelApp: "QG", iconApp: "i", hqEnabled: true, hqAccess: false, hqName: "QG",
    pmqg: 0, howManyBuilt: 0, cost: 40, workstationMissed: true, inHq: false,
    built: [], available: [{ key: "studio", name: "Studio", note: "n", boost: "p",
      type: "buy", proposalOf: "", proposalMy: "", affordable: false, morale: [] }],
    proposals: [], haProposals: false, log: [], haLog: false
  },
  /* Il tavolo non usa il QG: se ci si arriva lo stesso, lo dice e basta. */
  viewHqOff: {
    viewHq: true, appCurrent: "hq", hqEnabled: false, labelApp: "QG", iconApp: "i",
    _con: ["non usa il Quartier Generale"],
    _without: ['data-action="hqPropose"', "agent-account-figure"]
  },
  viewCalendar: {
    labelApp: "Calendario", iconApp: "i", canWrite: true,
    todayLong: "lunedi' 3 gennaio 2045", todayTime: "08:00", weekNumber: 1,
    headerMonth: "GENNAIO 2045",
    initials: ["L", "M", "M", "G", "V", "S", "D"],
    cells: [
      { key: "2044-12-29", number: 29, outside: true },
      { key: "2045-01-01", number: 1, today: false, chosen: false, dot: true },
      { key: "2045-01-03", number: 3, today: true, chosen: true, dot: false },
      { key: "2045-02-01", number: 1, outside: true }
    ],
    following: 1, previous: -1, backToday: false,
    dayChosen: "2045-01-03", dayLong: "martedi' 3 gennaio",
    events: [{ id: "1", title: "Consegna a Watson", text: "Al molo, mezzanotte." }],
    haEvents: true,
    next: [{ id: "1", title: "Consegna a Watson", when: "3 gen", today: true }],
    haNext: true,
    // Le scadenze non sono archiviate: il canone lo sa Casa, l'abbonamento
    // l'App che ce l'ha.
    dueDates: [
      { key: "housing", title: "Affitto e stile di vita", note: "Conapt",
        when: "1 feb", amount: -1500 },
      { key: "brainwasher", title: "Brainwasher", note: "Abbonamento mensile",
        when: "1 feb", amount: -50 }
    ],
    haDueDates: true,
    dtWeek: 1, dtForm: false, dtActivity: [],
    dtEntry: { label: "Officina", icon: "i", note: "ripara la moto",
              closed: false, outcome: "" },
    dtEditable: true, dtHistory: [], dtHaHistory: false,
    _con: ['data-action="calDay"', 'data-action="dtOpen"', 'data-action="dtWithdraw"',
           "agent-cal-expiry", "app-calendar"],
    appCurrent: "calendar"
  },
  viewCalendarForm: {
    viewCalendar: true, labelApp: "Calendario", iconApp: "i", canWrite: true,
    todayLong: "d", todayTime: "08:00", weekNumber: 2, headerMonth: "M",
    initials: ["L"], cells: [], following: 1, previous: -1, backToday: true,
    dayChosen: "2045-01-08", dayLong: "g", events: [], haEvents: false,
    next: [], haNext: false,
    dtWeek: 2, dtForm: true,
    dtActivity: [{ key: "rest", label: "Riposo", icon: "i", choice: true }],
    dtEntry: null, dtEditable: true, dtHistory: [], dtHaHistory: false,
    _con: ['name="dtActivity"', 'name="dtNote"', 'data-action="dtSave"']
  },
  /* Chiusa dal master: niente tasti per cambiarla, e l'esito si legge. */
  viewCalendarClosed: {
    viewCalendar: true, labelApp: "Calendario", iconApp: "i", canWrite: true,
    todayLong: "d", todayTime: "08:00", weekNumber: 3, headerMonth: "M",
    initials: [], cells: [], following: 1, previous: -1, backToday: false,
    dayChosen: "2045-01-15", dayLong: "g", events: [], haEvents: false,
    next: [], haNext: false,
    dtWeek: 3, dtForm: false, dtActivity: [],
    dtEntry: { label: "Allenamento", icon: "i", note: "",
              closed: true, outcome: "Due giorni persi, un contatto in piu'." },
    dtEditable: false,
    dtHistory: [{ week: 2, label: "Riposo", icon: "i", outcome: "", closed: true }],
    dtHaHistory: true,
    _without: ['data-action="dtOpen"', 'data-action="dtWithdraw"']
  },
  viewHome: {
    scanlines: true,
    page: 0, pageDashboard: true, track: "translateX(-0%)",
    pages: [{ index: 0, active: true }, { index: 1, active: false }, { index: 2, active: false }],
    dateLong: "VEN 08 AGO", handle: "Zero", nameUnder: "Anastasia Laskowska",
    templateAgent: "AGENT · POCKET",
    specifiche: [
      { label: "Numero collegato", value: "555-0142", on: true },
      { label: "Numero di serie", value: "CR-A1B-2C3" },
      { label: "Lavori aperti", value: 3 }
    ],
    haNotifications: true,
    notifications: [
      { genre: "missed", icon: "i", title: "Rogue", text: "Chiamata persa",
        ora: "01:52", app: "messages", number: "555-0001",
        action: "openConversation", new: true },
      { genre: "income", icon: "i", title: "Accreditati 2400 eb",
        text: "Lavoro Watson", ora: "00:41", app: "bank", action: "openApp" },
      { genre: "master", icon: "i", title: "Recupero dati", text: "Lavori",
        ora: "IERI", app: "jobs", action: "openApp" }
    ],
    notRead: 3, howManyApp: 8,
    app: [{ key: "contacts", icon: "i", label: "Contatti", count: 2 }],
    installed: [{ key: "ncpd", icon: "i", label: "NCPD" }],
    numberSystem: "555-0142", agentInternal: true,
    archive: 42, archiveLimit: 300, archivePercent: 14,
    log: [{ ora: "02:04", alarm: false, text: "messaggio in entrata" }], haLog: true
  },
  viewHomeApp: {
    viewHome: true, scanlines: false,
    page: 1, pageApp: true, track: "translateX(-33.3333%)",
    pages: [{ index: 0, active: false }, { index: 1, active: true }, { index: 2, active: false }],
    specifiche: [], notRead: 0, howManyApp: 2,
    app: [{ key: "messages", icon: "i", label: "Messaggi", count: 0 }],
    installed: [{ key: "ziggurat", icon: "i", label: "Ziggurat" }],
    log: [], haLog: false, notifications: [], haNotifications: false
  },
  viewHomeSystem: {
    viewHome: true, scanlines: true,
    page: 2, pageSystem: true, track: "translateX(-66.6666%)",
    pages: [{ index: 0, active: false }, { index: 1, active: false }, { index: 2, active: true }],
    specifiche: [], notRead: 0, howManyApp: 0, app: [], installed: [],
    numberSystem: "555-0142", agentInternal: false, gps: true,
    archive: 300, archiveLimit: 300, archivePercent: 100,
    log: [
      { ora: "02:04", alarm: false, text: "messaggio in entrata" },
      { ora: "01:31", alarm: true, text: "chiamata in uscita" }
    ],
    haLog: true, notifications: [], haNotifications: false
  },
  viewDestroyed: { priceAgent: 100, eddies: 500, canRepair: true },
  viewCall: {
    _con: ['data-action="answerCall"', 'agent-call-round'],
    call: {
      name: "Rogue", number: "555-0001", labelNumber: "555-0001",
      initials: "RO", inProgress: false, fromReply: true,
      labelStatus: "In arrivo", labelClose: "Rifiuta", durationText: "00:00"
    }
  },
  viewCallHidden: {
    _forbidden: ["555-0001"],
    viewCall: true,
    call: {
      name: "???", number: "555-0001", labelNumber: "",
      initials: "??", hidden: true, inProgress: true, fromReply: false,
      labelStatus: "In linea", labelClose: "Riaggancia", durationText: "01:12"
    },
    // A chiamata aperta si puo' aggiungere gente e mandarla in secondo piano.
    canAdd: true,
    _con: ['data-action="callToBackground"', 'data-action="callAdd"']
  },
  /* Una chiamata a piu' capi: chi c'e' dentro e chi sta ancora squillando. */
  viewCallGroup: {
    viewCall: true,
    _con: ['agent-call-people', 'data-action="callInvite"', 'name="invite-555-0003"'],
    call: {
      name: "La banda", group: true, labelNumber: "", initials: "LA",
      inProgress: true, fromReply: false,
      labelStatus: "In linea", labelClose: "Riaggancia", durationText: "02:41",
      participants: [
        { number: "555-0001", name: "Rogue", inLine: true, ring: false },
        { number: "555-0002", name: "Kiwi", inLine: false, ring: true }
      ]
    },
    canAdd: true,
    invite: true, haInvitable: true,
    invitable: [{ number: "555-0003", name: "Falco" }]
  },
  /* La chiamata in secondo piano: la striscia in cima e il telefono usabile. */
  viewHomeWithCall: {
    viewHome: true,
    _con: ['data-action="callOpen"', "agent-call-banner"],
    callBar: { name: "Rogue", group: false, howMany: 2, durationText: "01:04" },
    page: 0, pageDashboard: true, pageApp: false, pageSystem: false,
    track: "translateX(-0%)", pages: [{ index: 0, active: true }],
    dateLong: "VEN 08 AGO", handle: "Zero", nameUnder: "Anastasia",
    device: [], notifications: [], haNotifications: false, notRead: 0,
    app: [], installed: [], howManyApp: 0,
    numberSystem: "555-0142", agentInternal: false, archive: 0,
    archiveLimit: 300, archivePercent: 0, log: [], haLog: false
  },
  viewMessages: {
    // Il campo del numero nuovo e' chiuso: si apre col tasto in fondo.
    _con: ['data-action="composer"', "agent-search", 'data-action="filterMsg"', "agent-dot"],
    _without: ['data-action="groupNew"'],
    empty: false,
    search: "",
    composer: false,
    filtersMsg: [
      { key: "all", label: "Tutte", active: true },
      { key: "new", label: "Non lette", active: false }
    ],
    conversations: [
      { number: "555-0001", name: "Rogue", initial: "R", notRead: 2, preview: "hello",
        outgoing: false, when: "21:04" },
      { number: "g:abc123", group: true, name: "La banda", initial: "LB", notRead: 1,
        preview: "Rogue: si parte", outgoing: false, when: "12/03" }
    ]
  },
  viewMessagesComposer: {
    _con: ['data-action="groupNew"', 'name="composto"'],
    viewMessages: true,
    empty: true,
    search: "",
    composer: true,
    filtersMsg: [{ key: "all", label: "Tutte", active: true }],
    conversations: []
  },
  viewConversation: {
    numberOther: "555-0001", keyThread: "555-0001",
    reachable: true, inContacts: false, empty: false, hidden: false,
    entries: [{ outgoing: true, call: false, text: "hello", ora: "21:04" }]
  },
  /* Una richiesta di soldi nel filo: aperta porta «Paga», chiusa lo dice. */
  viewConversationRequest: {
    _con: ['data-action="bankPayRequest"', "Paga {howMuch} eb", "Richiesta chiusa"],
    viewConversation: true,
    numberOther: "555-0001", keyThread: "555-0001",
    reachable: true, inContacts: true, empty: false, hidden: false,
    entries: [
      { outgoing: false, call: false, text: "Ti chiedo 50 eb — birra", ora: "20:00",
        request: { id: "r0", amount: 50, open: false } },
      { outgoing: false, call: false, text: "Ti chiedo 300 eb — garage", ora: "21:04",
        request: { id: "r1", amount: 300, open: true } }
    ]
  },
  viewConversationHidden: {
    _forbidden: ["555-0001"],
    _without: ['data-action="saveContact"'],
    viewConversation: true,
    numberOther: "555-0001", keyThread: "555-0001",
    reachable: true, inContacts: false, empty: false, hidden: true,
    entries: [{ outgoing: false, call: true, text: "??? sta chiamando Zero.", ora: "03:12" }]
  },
  // In un gruppo non c'e' niente da chiamare e niente da salvare in rubrica:
  // c'e' l'uscita. Le bolle degli altri portano il nome di chi ha parlato.
  viewConversationGroup: {
    _con: ['data-action="groupLeave"', 'agent-bubble-sender', 'agent-group-members'],
    _without: ['data-action="call"', 'data-action="saveContact"'],
    viewConversation: true,
    group: true, keyThread: "g:abc123", numberOther: "",
    labelApp: "La banda", reachable: true, empty: false, hidden: false,
    membersText: "Tu, Rogue, Kiwi", howManyMembers: 3,
    members: [
      { number: "555-0142", io: true, name: "Tu" },
      { number: "555-0001", io: false, name: "Rogue" }
    ],
    entries: [
      { outgoing: false, call: false, sender: "Rogue", text: "si parte", ora: "21:04" },
      { outgoing: true, call: false, sender: "", text: "incoming", ora: "21:05" }
    ]
  },
  viewNewGroup: {
    _con: ['data-action="groupCreate"', 'name="groupM-555-0001"'],
    candidates: [
      { number: "555-0001", name: "Rogue", concealed: false },
      { number: "555-0003", name: "Kiwi", concealed: false }
    ],
    haCandidates: true,
    excluded: ["Fixer"], haExcluded: true
  },
  viewNewGroupWithoutContacts: {
    viewNewGroup: true,
    candidates: [], haCandidates: false, excluded: [], haExcluded: false
  },
  /* Phone: una sola App, tre linguette. Il tastierino e' quello che si apre
     per primo, e le lettere sotto le cifre ci devono essere. */
  viewPhone: {
    _con: ['data-action="digit"', "agent-button-letters", 'data-action="phoneSheet"'],
    sheetKeypad: true, sheetRecent: false, sheetContacts: false,
    phoneSheet: "keypad",
    phoneSheets: [
      { key: "keypad", icon: "i", label: "Tastierino", active: true },
      { key: "recent", icon: "i", label: "Recenti", active: false, count: 2 },
      { key: "contacts", icon: "i", label: "Contatti", active: false }
    ],
    composto: "5550001",
    buttons: [{ figure: "1", letters: "" }, { figure: "2", letters: "ABC" }]
  },
  /* Nei recenti un numero coperto non si scrive, come in ogni altra vista. */
  viewPhoneRecent: {
    viewPhone: true,
    _forbidden: ["555-0002"],
    _without: ["agent-keypad"],
    sheetKeypad: false, sheetRecent: true, sheetContacts: false,
    phoneSheet: "recent", phoneSheets: [],
    recent: [
      { idCall: "a", number: "555-0001", name: "Rogue", labelNumber: "555-0001",
        outcome: "done", missed: false, group: false, icon: "i", when: "08/08 · 21:04" },
      { idCall: "b", number: "555-0002", name: "???", labelNumber: "",
        hidden: true, outcome: "missed", missed: true, group: false, icon: "i", when: "08/08 · 03:12" }
    ],
    haRecent: true
  },
  viewPhoneRecentEmpty: {
    viewPhone: true,
    sheetKeypad: false, sheetRecent: true, sheetContacts: false,
    phoneSheet: "recent", phoneSheets: [], recent: [], haRecent: false
  },
  /* La rubrica dentro Phone: la ricerca, il tasto per aggiungere, e un
     numero coperto che non compare da nessuna parte. */
  viewPhoneContacts: {
    viewPhone: true,
    _forbidden: ["555-0002"],
    _con: ['data-action="new"', 'data-app="contacts"', "agent-search", 'data-action="openContact"'],
    sheetKeypad: false, sheetRecent: false, sheetContacts: true,
    phoneSheet: "contacts", phoneSheets: [], showContacts: true,
    onlyFavorites: false, search: "", emptyContacts: "Rubrica vuota.",
    contacts: [
      { id: "1", name: "Rogue", initial: "R", number: "555-0001", under: "555-0001", callable: true, hidden: false },
      { id: "2", name: "???", initial: "?", number: "555-0002", under: "", callable: true, hidden: true }
    ],
    haContacts: true
  },
  /* I preferiti sono la stessa lista filtrata: niente ricerca, niente
     tasto per aggiungere — un preferito si marca da una scheda. */
  viewPhoneFavorites: {
    viewPhone: true,
    _without: ["agent-search", 'data-action="new"'],
    sheetKeypad: false, sheetRecent: false, sheetContacts: false,
    sheetFavorites: true, phoneSheet: "favorites", phoneSheets: [],
    showContacts: true, onlyFavorites: true, search: "",
    emptyContacts: "Nessun preferito.",
    contacts: [
      { id: "1", name: "Rogue", initial: "R", number: "555-0001", under: "555-0001",
        callable: true, hidden: false, favorite: true }
    ],
    haContacts: true
  },
  viewPhoneFavoritesEmpty: {
    viewPhone: true,
    sheetFavorites: true, phoneSheet: "favorites", phoneSheets: [],
    showContacts: true, onlyFavorites: true, search: "",
    emptyContacts: "Nessun preferito.", contacts: [], haContacts: false
  },
  /* La scheda di un contatto: i tre comandi tondi, i dati, la cronologia.
     Su un contatto gia' in rubrica il tasto e' «modifica», non «salva». */
  viewPhoneSheet: {
    viewPhone: true,
    _con: ['data-action="closeContact"', 'data-action="contactFavorite"',
           'data-action="edit"', "agent-contact-controls"],
    sheetContact: true, phoneSheet: "contacts", phoneSheets: [],
    contact: {
      number: "555-0001", hidden: false, name: "Rogue", initial: "R",
      under: "Fixer", notes: "Non chiamare di giorno.", id: "1",
      inContacts: true, favorite: true,
      rows: [{ label: "Numero", value: "555-0001" }],
      history: [{ outcome: "missed", missed: true, icon: "i", label: "Chiamata persa", when: "08/08 · 03:12" }],
      haHistory: true
    }
  },
  /* Su un numero coperto la scheda non scrive la cifra, non offre di
     salvarlo in rubrica e non ha la stella. */
  viewPhoneSheetHidden: {
    viewPhone: true,
    _forbidden: ["555-0002"],
    _without: ['data-action="saveContact"', 'data-action="contactFavorite"'],
    sheetContact: true, phoneSheet: "recent", phoneSheets: [],
    contact: {
      number: "555-0002", hidden: true, name: "???", initial: "?",
      under: "", notes: "", id: "", inContacts: false, favorite: false,
      rows: [], history: [], haHistory: false
    }
  },
  viewGladiator: {
    appCurrent: "gladiator", _con: ["app-gladiator"],
    composto: "", stake: "", agentInternal: true,
    gladiator: null, candidates: [], haCandidates: false,
    balance: { duels: 0, won: 0, lost: 0 }, haHistory: false, history: [],
    challenge: { inIncoming: true, name: "Rogue", friendly: false,
             labelMode: "Classificata", stake: "" }
  },
  viewGladiatorWithoutChallenge: {
    viewGladiator: true, composto: "", stake: "", agentInternal: false, challenge: null,
    _con: ['data-action="gladiatorChange"', 'data-action="challenge"', 'name="stake"', "agent-step done"],
    _without: ['name="gladiator"'],
    gladiator: { id: "g", name: "Ronin", image: "r.png",
                  wounds: 40, armor: 11, ref: 8, body: 8 },
    candidates: [{ id: "g", name: "Ronin", chosen: true }], haCandidates: true, glChoose: false,
    transfer: { recipients: [], empty: false, chosen: { name: "Kiwi", initial: "K" } },
    balance: { duels: 4, won: 3, lost: 1 }, haHistory: true,
    history: [{ id: "1", opponent: "Kiwi", won: true, round: 5,
                labelMode: "Classificata", when: "08/08" }]
  },
  // Gladiatore collegato, nessuno scelto da sfidare: niente tasti di sfida.
  viewGladiatorWho: {
    viewGladiator: true, composto: "", stake: "", agentInternal: false, challenge: null,
    _con: ['data-action="transferTo"', "agent-step off"],
    _without: ['data-action="challenge"'],
    gladiator: { id: "g", name: "Ronin", image: "r.png", wounds: 40, armor: 11, ref: 8 },
    candidates: [], glChoose: false,
    transfer: { recipients: [{ number: "555-0001", name: "Rogue", initial: "R", under: "555-0001" }],
             empty: false, chosen: null },
    balance: { duels: 0, won: 0, lost: 0 }, haHistory: false, history: []
  },

  viewGladiatorWithoutSheet: {
    viewGladiator: true, composto: "", stake: "", agentInternal: false, challenge: null,
    gladiator: null, candidates: [{ id: "g", name: "Ronin", chosen: false }], glChoose: true,
    haCandidates: true, balance: { duels: 0, won: 0, lost: 0 },
    haHistory: false, history: [],
    _without: ['data-action="challenge"']
  },
  viewFortify: {
    appCurrent: "fortify", _con: ["app-fortify", "agent-fortify-hp", 'data-action="fortifyUse"'],
    _without: ['data-action="fortifyCover"'],
    target: "", marking: { target: "Portiera d'auto", hp: "25", when: "21:04" },
    covers: [], fortifyHistory: [
      { target: "Portiera d'auto", hp: "25", when: "08/08 21:04", outcome: "marcata, dado pronto" },
      { target: "lowWall", hp: null, when: "07/08 20:00", outcome: "dado speso: 4" }
    ]
  },
  /* Senza marcatura: le coperture del manuale coi loro PF, da toccare. */
  viewFortifyCovers: {
    appCurrent: "fortify", viewFortify: true,
    _con: ['data-action="fortifyCover"', 'data-cover="engine"', "agent-fortify-cover choice",
           'data-action="fortifyScan"'],
    target: "Blocco motore", marking: null, fortifyHistory: [],
    covers: [
      { key: "engine", name: "Blocco motore", hp: "50", choice: true },
      { key: "carWindow", name: "Finestrino blindato", hp: "15/30", choice: false }
    ]
  },

  /* --- le App del DLC «Tutto sugli Agent» -------------------------- */

  viewAlex: {
    appCurrent: "alex", _con: ["app-alex", "agent-search", 'data-action="alexRoll"', "agent-alex-source",
      'data-action="alexClear"'],
    viewAlex: true, search: "watson", alexBonus: 3, alexBig: true,
    alexHaDb: true, alexSearched: true, alexHowMany: 3, alexSources: "Database Urbano · Garden",
    alexResults: [
      { source: "Database Urbano", icon: "i", name: "Afterlife", row: "Locali · Watson", text: "Il bar dei solitari." },
      { source: "Database Urbano", icon: "i", name: "Watson", row: "Zone", text: "Distretto nord." },
      { source: "Garden", icon: "i", name: "@zero", row: "08/08 21:04", text: "Watson stanotte e' blindata." }
    ],
    alexTooMany: false, alexCategories: [], alexRecent: [], alexLast: null
  },
  /* Prima di cercare: le categorie che hanno voci, le ricerche recenti e
     l'ultimo tiro con la scala dei VD. */
  viewAlexOpening: {
    appCurrent: "alex", viewAlex: true, search: "",
    _con: ['data-action="alexShortcut"', 'data-category="venues"', 'data-text="afterlife"',
           "agent-alex-threshold passed", 'data-action="home"'],
    _without: ['data-action="alexClear"'],
    alexBonus: 2, alexHaDb: true, alexSearched: false, alexHowMany: 0, alexSources: "",
    alexResults: [], alexTooMany: false,
    alexCategories: [{ key: "venues", name: "Locali", account: 4, active: false }],
    alexRecent: [{ text: "afterlife" }],
    alexLast: { total: 16, detail: "7 + 9", search: "afterlife", when: "08/08 21:04",
      thresholds: [{ dv: 13, name: "Quotidiano", passed: true }, { dv: 17, name: "Professionale", passed: false }] }
  },
  viewAlexWithoutDb: {
    appCurrent: "alex", viewAlex: true, search: "",
    alexBonus: 2, alexHaDb: false, alexSearched: false,
    alexHowMany: 0, alexSources: "", alexResults: [], alexTooMany: false
  },
  viewZpost: {
    // L'elenco non porta piu' il modulo: scrivere ha una schermata sua.
    appCurrent: "zpost", _con: ["app-zpost", 'data-action="zpostOpen"', 'data-action="zpostNew"',
      "agent-dot"],
    _without: ['data-action="zpostSend"', 'name="subject"'],
    viewZpost: true, zpostWritten: false, composto: "",
    zpostTabs: [
      { key: "received", label: "In arrivo", active: true },
      { key: "sent", label: "Inviate", active: false }
    ],
    zpostEmpty: false,
    zpostList: [
      { idEntry: "a", who: "Wakako", initial: "W", subject: "Contratto",
        preview: "Allegato il percorso.", when: "08/08 01:12", new: true }
    ]
  },
  // Scrivere: la rubrica fra cui scegliere, il numero, oggetto e testo.
  viewZpostWrite: {
    appCurrent: "zpost", viewZpost: true, zpostWrite: true,
    _con: ['data-action="zpostSend"', 'name="zpostContacts"', 'name="composto"', "Wakako",
      'value="Fwd: Contratto"', "testo inoltrato"],
    _without: ['data-action="zpostOpen"', "agent-zpost-to"],
    zpostAnswer: null, haContacts: true,
    zpostContacts: [{ number: "555-0001", name: "Wakako" }],
    zpostSubject: "Fwd: Contratto", zpostText: "testo inoltrato"
  },
  // Rispondere a un mittente coperto: il destinatario e' `???`, e il
  // numero non compare da nessuna parte — prima finiva nel campo.
  viewZpostAnswerHidden: {
    appCurrent: "zpost", viewZpost: true, zpostWrite: true,
    _con: ['data-action="zpostSend"', "agent-zpost-to", "???", 'value="Re: Lavoro"'],
    _without: ['name="composto"', 'name="zpostContacts"'],
    _forbidden: ["555-0666"],
    zpostAnswer: { name: "???" }, haContacts: true,
    zpostContacts: [{ number: "555-0001", name: "Wakako" }],
    zpostSubject: "Re: Lavoro", zpostText: ""
  },
  /* Una email aperta: si legge, si risponde, e il numero non ci va scritto. */
  viewZpostOpen: {
    appCurrent: "zpost",
    _con: ['data-action="zpostAnswer"', 'data-action="zpostForward"', 'data-action="zpostDelete"'],
    _without: ['data-action="zpostOpen"'],
    _forbidden: ["555-0001"],
    viewZpost: true,
    zpostOpen: {
      idEntry: "a", subject: "Contratto", text: "Ci vediamo alle due.",
      sender: "Wakako", recipient: "Io", hidden: false,
      outgoing: false, when: "08/08 01:12"
    }
  },
  viewZpostEmpty: {
    appCurrent: "zpost", viewZpost: true, zpostWritten: true, composto: "",
    zpostTabs: [], zpostEmpty: true, zpostList: []
  },
  // Il proprio post ha il cestino, quello di un altro no; il proprio
  // commento ha la x. Il campo del commento compare solo sul post aperto.
  /* Garden ha la forma di un social: feed con le linguette «Per te» e «I
     tuoi post», il testo che apre il post, il tasto per scrivere che
     galleggia. Il numero non compare mai: l'autore e' un @handle. */
  viewGarden: {
    appCurrent: "garden",
    _con: ["app-garden", 'data-action="gardenHeart"', 'data-action="gardenFeed"',
           'data-action="gardenOpen"', 'data-action="gardenWrite"', 'data-action="gardenDelete"',
           "agent-x-post", "@ez_8", "Stasera all", "fa-solid fa-heart"],
    _without: ['name="text"', 'name="gardenComment"'],
    _forbidden: ["555-0142"],
    viewGarden: true, gardenFeed: true, gardenCanWrite: true, gardenEmpty: false,
    gardenSheets: [{ key: "all", label: "Per te", active: true },
                   { key: "mine", label: "I tuoi post", active: false }],
    gardenEntries: [
      { id: "1", author: "EZ-8", handle: "@ez_8", initial: "E", tint: "hsl(10 65% 62%)",
        text: "Stasera all'Atlantis.", when: "01:12", hearts: 3, on: true, mine: true, replies: 1 }
    ]
  },
  // Il post di un altro: niente cestino, cuore spento.
  viewGardenOthers: {
    appCurrent: "garden", viewGarden: true, gardenFeed: true, gardenCanWrite: true, gardenEmpty: false,
    _con: ['data-action="gardenOpen"', "fa-regular fa-heart"],
    _without: ['data-action="gardenDelete"'],
    gardenSheets: [],
    gardenEntries: [
      { id: "2", author: "Rogue", handle: "@rogue", initial: "R", text: "Lavoro pulito.", when: "—",
        hearts: 0, on: false, mine: false, replies: 0 }
    ]
  },
  // Il post aperto: le risposte sotto, la x solo sulla propria, e il campo
  // per rispondere in fondo.
  viewGardenOpen: {
    appCurrent: "garden", viewGarden: true, gardenOpen: true, gardenCanWrite: true,
    _con: ['data-action="gardenComment"', 'name="gardenComment"', 'data-comment="c1"',
           "In risposta a", "Ci vediamo dentro.", 'data-action="gardenOpen" data-id=""'],
    _without: ['data-comment="c2"', 'data-action="gardenWrite"'],
    gardenChars: 280,
    gardenPost: { id: "1", author: "EZ-8", handle: "@ez_8", initial: "E", text: "Stasera all'Atlantis.",
                  hearts: 3, on: false, mine: false, replies: 2, data: "08/08 01:12" },
    gardenHaReplies: true,
    gardenReplies: [
      { id: "c1", author: "Zero", handle: "@zero", initial: "Z", text: "Ci vediamo dentro.", when: "01:20", mine: true },
      { id: "c2", author: "Nix", handle: "@nix", initial: "N", text: "Quanto paga?", when: "01:22", mine: false }
    ]
  },
  // Scrivere: una schermata sua col contatore, e il tasto parte spento.
  viewGardenWrite: {
    appCurrent: "garden", viewGarden: true, gardenWrite: true, gardenCanWrite: true,
    _con: ['name="text"', 'maxlength="280"', 'data-counter="garden"', 'data-needs-text="garden" disabled',
           'data-action="gardenPublish"', "@zero"],
    _without: ['data-action="gardenFeed"'],
    gardenChars: 280,
    gardenMe: { initial: "Z", tint: "red", handle: "@zero", name: "Zero" }
  },
  viewGardenEmpty: {
    appCurrent: "garden", viewGarden: true, gardenFeed: true, gardenCanWrite: false,
    _without: ['data-action="gardenWrite"'],
    gardenEmpty: true, gardenEmptyText: "La Patch è vuota.", gardenEntries: [], gardenSheets: []
  },
  viewBangme: {
    appCurrent: "bangme",
    _con: ["app-bangme", 'data-action="transferAmount"', 'data-action="bangSend"', "Invia 200 eb a Rogue",
           "data-transfer-amount", "agent-step done", "Sul conto ti restano", 'data-balance="4000"'],
    _without: ['data-action="transferNumber"'],
    viewBangme: true, eddies: 4000, eddiesKnown: true,
    transfer: { ask: false, recipients: [], empty: false,
      chosen: { name: "Rogue", initial: "R" }, amount: 200,
      amounts: [{ value: 50, label: "50", chosen: false }, { value: 200, label: "200", chosen: true }],
      ready: true, who: "Rogue", format: "CPRX.TransferSend", label: "Invia 200 eb a Rogue",
      left: 3800, balance: 4000, under: false }
  },
  // Primo passo: la rubrica da toccare, «quanto» spento, nessun tasto
  // d'invio. Il numero coperto resta solo in data-numero.
  viewBangmeToWho: {
    viewBangme: true, appCurrent: "bangme", eddies: 4000, eddiesKnown: true,
    _con: ['data-action="transferTo"', 'data-action="transferNumber"', "agent-step off"],
    _without: ['data-action="bangSend"', 'data-action="transferAmount"'],
    _forbidden: ["555-0666"],
    transfer: { ask: false, recipients: [
        { number: "555-0001", name: "Rogue", initial: "R", under: "555-0001" },
        { number: "555-0666", name: "???", initial: "?", under: "" }
      ], empty: false, chosen: null, amount: "", amounts: [], ready: false,
      who: "", format: "CPRX.TransferSend", label: "Scegli quanto", left: null, balance: 4000, under: false }
  },

  viewHustool: {
    appCurrent: "hustool", _con: ["app-hustool", 'data-action="husJob"', 'data-work="row"',
      "agent-hus-outcome", "agent-hus-phrase"],
    viewHustool: true, husPay: 10, husMinutes: 30, husEmpty: false, husTotal: 20,
    husOffers: [
      { key: "row", name: "Fare la fila all'ufficio permessi" },
      { key: "dog", name: "Portare fuori un cane cyber" },
      { key: "expense", name: "Fare la spesa per un anziano" }
    ],
    husLast: { name: "Portare fuori un cane cyber", outcome: "Lavoretto concluso",
      phrase: "Fatto e pagato.", payText: "+10 eb", bad: false, trouble: false, when: "08/08 11:04" },
    husHistory: [
      { title: "Portare fuori un cane cyber", under: "Lavoretto concluso", when: "08/08 11:04", payText: "+10", bad: false, trouble: false },
      { title: "Lavoretto andato male", under: "", when: "07/08 09:00", payText: "0", bad: true, trouble: false }
    ]
  },
  /* I guai: l'esito tinge il riquadro, e il master lo vede in console. */
  viewHustoolTrouble: {
    appCurrent: "hustool", viewHustool: true, husPay: 10, husMinutes: 30,
    _con: ["agent-hus-outcome  trouble"],
    husEmpty: false, husTotal: 10, husOffers: [],
    husLast: { name: "Consegnare un pacco", outcome: "Concluso, con dei guai", phrase: "Pagato, ma...",
      payText: "+10 eb", bad: false, trouble: true, when: "08/08 11:04" },
    husHistory: []
  },
  viewHustoolEmpty: {
    appCurrent: "hustool", viewHustool: true, husPay: 10, husMinutes: 30,
    _con: ['data-action="husJob"'], _without: ["agent-hus-outcome"],
    husEmpty: true, husTotal: 0, husHistory: [], husLast: null,
    husOffers: [{ key: "row", name: "Fila" }]
  },
  viewRoachWaiting: {
    appCurrent: "roachrace", _con: ["app-roachrace", 'data-action="roachBet"', "data-roach-account", 'data-roach-how-many="0"', "data-roach-tot"],
    _without: ['data-action="roachOpen"', "disabled"],
    viewRoach: true, roachWaiting: true, roachCanBet: true, roachSeconds: 42,
    roachOpenFrom: "Zero", roachRows: [
      { index: 0, name: "Blattarella", color: "#ff5f9e", howMany: 7, mine: true, spot: 2, pos: "0.420" },
      { index: 1, name: "Glitch", color: "#ff7a1a", howMany: 4, mine: false, spot: 1, pos: "0.610" }
    ],
    roachTot: 4, roachPlayers: 1, roachHaveBetOn: true, roachMy: "Blattarella",
    roachRaces: 3, roachWon: 1, roachHaRanking: true,
    roachRanking: [{ name: "Zero", races: 3, won: 1, io: true }]
  },
  viewRoachClosed: {
    appCurrent: "roachrace", _con: ["disabled"],
    viewRoach: true, roachWaiting: true, roachCanBet: false, roachSeconds: 3,
    roachOpenFrom: "Zero", roachRows: [
      { index: 0, name: "Blattarella", color: "#ff5f9e", howMany: 7, mine: true, spot: 2, pos: "0.420" },
      { index: 1, name: "Glitch", color: "#ff7a1a", howMany: 4, mine: false, spot: 1, pos: "0.610" }
    ],
    roachTot: 4, roachPlayers: 1, roachHaveBetOn: false,
    roachRaces: 0, roachWon: 0, roachHaRanking: false, roachRanking: []
  },
  viewRoachRace: {
    appCurrent: "roachrace", _con: ['data-lane="0"', "--roach-pos: 0.420"],
    _without: ['data-action="roachOpen"', 'data-action="roachBet"'],
    viewRoach: true, roachRace: true, roachRows: [
      { index: 0, name: "Blattarella", color: "#ff5f9e", howMany: 7, mine: true, spot: 2, pos: "0.420" },
      { index: 1, name: "Glitch", color: "#ff7a1a", howMany: 4, mine: false, spot: 1, pos: "0.610" }
    ],
    roachHaveBetOn: true, roachMy: "Blattarella",
    roachRaces: 3, roachWon: 1, roachHaRanking: false, roachRanking: []
  },
  viewRoachFinished: {
    appCurrent: "roachrace", _con: ['data-action="roachOpen"', "agent-roach-incoming"],
    viewRoach: true, roachFinished: true, roachRows: [
      { index: 0, name: "Blattarella", color: "#ff5f9e", howMany: 7, mine: true, spot: 2, pos: "0.420" },
      { index: 1, name: "Glitch", color: "#ff7a1a", howMany: 4, mine: false, spot: 1, pos: "0.610" }
    ],
    roachArrivals: [
      { index: 0, name: "Blattarella", color: "#ff5f9e", howMany: 7, mine: true, spot: 2, pos: "0.420" },
      { index: 1, name: "Glitch", color: "#ff7a1a", howMany: 4, mine: false, spot: 1, pos: "0.610" }
    ], roachPodium: [], roachFirst: "Glitch",
    roachTot: 4, roachPlayers: 1, roachHaveBetOn: true, roachHaveWon: false,
    roachMy: "Blattarella", roachMySpot: 2,
    roachRaces: 3, roachWon: 1, roachHaRanking: false, roachRanking: []
  },
  viewRoachBlank: {
    appCurrent: "roachrace", _con: ['data-action="roachOpen"'],
    _without: ["data-roach-account", "data-lane"],
    viewRoach: true, roachNo: true, roachRaces: 0, roachWon: 0,
    roachHaRanking: false, roachRanking: []
  },
  viewWatchbox: {
    appCurrent: "watchbox", _con: ["app-watchbox", 'data-action="watchStart"'],
    viewWatchbox: true, watchInternal: false, watchSide: 20, watchDv: 13,
    watchMinutes: 5, watchRoom: "", watchEnabled: false, watch: null
  },
  viewWatchboxActive: {
    appCurrent: "watchbox", _con: ['data-action="watchTurnOff"', "agent-watch-map", "agent-watch-cell on",
      "agent-watch-alarm", "Passi nel corridoio"],
    _without: ['data-action="watchStart"'],
    viewWatchbox: true, watchInternal: false, watchSide: 20, watchDv: 13,
    watchMinutes: 5, watchRoom: "", watchEnabled: true,
    watch: { room: "Retro del bar", when: "08/08 01:12" },
    watchAlarms: [{ when: "08/08 03:40", note: "Passi nel corridoio" }],
    watchCells: Array.from({ length: 36 }, (_, i) => ({ on: i === 14 }))
  },
  /* Accesa e senza allarmi: la stanza e' tranquilla, e lo dice. */
  viewWatchboxQuiet: {
    appCurrent: "watchbox", _without: ["agent-watch-alarm", "agent-watch-cell on"],
    viewWatchbox: true, watchInternal: false, watchSide: 20, watchDv: 13,
    watchMinutes: 5, watchRoom: "", watchEnabled: true,
    watch: { room: "Retro del bar", when: "08/08 01:12" },
    watchAlarms: [], watchCells: [{ on: false }, { on: false }]
  },
  /* Con un Agent interno WatchBox non parte: il tasto non c'e' proprio. */
  viewWatchboxInternal: {
    appCurrent: "watchbox", _without: ['data-action="watchStart"'],
    viewWatchbox: true, watchInternal: true, watchSide: 20, watchDv: 13,
    watchMinutes: 5, watchRoom: "", watchEnabled: false, watch: null
  },
  viewBrainwasher: {
    appCurrent: "brainwasher", _con: ["app-brainwasher", 'data-action="bwSession"'],
    viewBrainwasher: true, bwDays: 7, bwDone: 4, bwPercent: 57,
    bwComplete: false, bwTodayDone: false, bwOutcome: null, bwFirst: false,
    bwSessions: [
      { number: 1, done: true, today: false },
      { number: 5, done: false, today: true },
      { number: 6, done: false, today: false }
    ]
  },
  viewBrainwasherComplete: {
    appCurrent: "brainwasher", _con: ['data-action="bwClose"'],
    _without: ['data-action="bwSession"'],
    viewBrainwasher: true, bwDays: 7, bwDone: 7, bwPercent: 100,
    bwComplete: true, bwTodayDone: true, bwOutcome: "first", bwFirst: true,
    bwSessions: [{ number: 1, done: true, today: false }]
  },
  /* Elflines con le regole del manuale. La creazione: nove STAT a tendina
     da 3 a 8 (niente FORTUNA), le abilita' da 0 a 6 con la Magia spenta
     finche' non si compra la pietra, i due contatori dal vivo. La scheda:
     quattro linguette, e nessuna traccia della versione inventata. */
  viewElflinesCreate: {
    appCurrent: "elflines",
    _con: ["data-elo-create", 'data-action="eloCreate"', 'name="eloName"', 'name="eloStat-int"',
           'name="eloStat-emp"', '<option value="3" >3</option>', '<option value="8" >8</option>',
           'data-elo-count="stat"', 'data-elo-count="skill"', 'name="eloStone"',
           'name="eloSkill-elvish"', 'name="eloSkill-magic" disabled', "data-elo-hp", 'data-action="eloCancel"'],
    _without: ['name="eloStat-luck"', 'name="elfKind"', 'name="elfLevel"', 'type="text" name="eloStat'],
    viewElflines: true, eloCreate: true, eloName: "", eloElfline: "",
    eloRules: "rules", eloPointsStat: 50, eloPointsSkill: 60, eloStonePrice: 10,
    eloTitles: [{ value: "", label: "Nessuno", chosen: true }, { value: "ref", label: "Bowmaster", chosen: false }],
    eloStatForm: [
      { key: "int", code: "INT", options: [{ value: 3, chosen: false }, { value: 6, chosen: true }, { value: 8, chosen: false }] },
      { key: "emp", code: "EMP", options: [{ value: 5, chosen: true }] }
    ],
    eloSkillForm: [
      { key: "elvish", name: "Lingua (Elfico)", stat: "INT", language: true, options: [{ value: 4, chosen: true }, { value: 6, chosen: false }] },
      { key: "bow", name: "Tiro con l'Arco", stat: "RIF", x2: true, options: [{ value: 0, chosen: true }] },
      { key: "magic", name: "Magia", stat: "INT", magic: true, options: [{ value: 0, chosen: true }] }
    ]
  },
  /* Un account della versione inventata: niente scheda, l'avviso e il tasto
     per ricrearlo. */
  viewElflinesOld: {
    appCurrent: "elflines", _con: ['data-action="eloNew"', "Account da rifare"],
    _without: ["agent-elo-stat", 'data-action="eloSheet"'],
    viewElflines: true, eloLinked: false, eloOld: true, eloRequirements: "visor"
  },
  viewElflinesEmpty: {
    appCurrent: "elflines", _con: ['data-action="eloNew"', "visor"],
    viewElflines: true, eloLinked: false, eloOld: false, eloRequirements: "visor"
  },
  viewElflines: {
    appCurrent: "elflines",
    _con: ["app-elflines", 'data-action="eloSheet"', 'data-sheet="magic"', "agent-elo-stat-entry",
           'data-action="eloRankUpOpen"', 'data-action="eloDeath"', 'data-action="eloHp"',
           "Daeric", "Bowmaster", "&#123;Nature", "Night City Airgap", "Razorfire Caverns",
           'data-action="eloRankDown"', 'data-action="eloSubscription"'],
    _without: ['data-action="elfCount"', "agent-elf-attr", 'name="eloName"', "Revive"],
    viewElflines: true, eloLinked: true, eloInElf: true, canWrite: true,
    eloSheets: [{ key: "elf", label: "Elfo", active: true }, { key: "magic", label: "Magia", active: false }],
    elo: { name: "Daeric Sylar", initial: "DS", elfline: "Nature_Thorns", server: "Night City Airgap",
           field: "Razorfire Caverns", rank: 4, rankMax: 10, rankPct: 40, title: "Bowmaster", gold: "1.250" },
    eloHp: { current: 32, max: 40, serious: 20, death: 5, pct: 80 },
    eloStat: [{ key: "int", code: "INT", value: 5 }, { key: "ref", code: "RIF", value: 10, grown: true }],
    eloSubscription: { included: false, enabled: true, text: "Attivo · 20 eb al mese" },
    eloCanRankUp: true, eloCanDescend: true
  },
  /* Salire dal Rango 3 in giu': una STAT, le altre spente se gia' a 10. */
  viewElflinesRankUpStat: {
    appCurrent: "elflines",
    _con: ['data-action="eloRankUp" data-stat="ref"', "disabled", "Al Rango 3"],
    _without: ['data-action="eloRankUpOpen">\n        <i class="fa-solid fa-arrow-up">', "data-elo-two"],
    viewElflines: true, eloLinked: true, eloInElf: true, canWrite: true,
    elo: { name: "Nyx", rank: 2, rankMax: 10, title: "", aims: "Bladedancer" },
    eloHp: { current: 40, max: 40 }, eloStat: [], eloSubscription: { included: true, text: "Compreso" },
    eloRankUp: { next: 3, stat: true, note: "note", titleInIncoming: true,
               entries: [{ key: "ref", code: "RIF", value: 8, possible: true },
                      { key: "dex", code: "DES", value: 10, possible: false }] }
  },
  /* Dal Rango 4: un'abilita' x2, o due normali spuntate. */
  viewElflinesRankUpSkill: {
    appCurrent: "elflines",
    _con: ['data-action="eloRankUp" data-skill="bow"', "data-elo-two", 'name="eloTwo" value="perception"', "6→8"],
    _without: ["data-stat="],
    viewElflines: true, eloLinked: true, eloInElf: true, canWrite: true,
    elo: { name: "Nyx", rank: 4, rankMax: 10, title: "Bladedancer" },
    eloHp: { current: 40, max: 40 }, eloStat: [], eloSubscription: { included: true, text: "Compreso" },
    eloRankUp: { next: 5, stat: false, note: "note",
               double: [{ key: "bow", name: "Tiro con l'Arco", level: 6, after: 8 }],
               single: [{ key: "perception", name: "Percezione", level: 2, after: 4 }] }
  },
  viewElflinesSick: {
    appCurrent: "elflines", _con: ['data-action="eloHeal"', "sick", "Revive"],
    viewElflines: true, eloLinked: true, eloInElf: true, canWrite: true,
    elo: { name: "Bur", rank: 2, rankMax: 10, sickness: true },
    eloTax: "2.000",
    eloHp: { current: 25, max: 25 },
    eloStat: [{ key: "move", code: "MOV", value: 1, sick: true }],
    eloSubscription: { included: true, text: "Compreso" }
  },
  viewElflinesSkill: {
    appCurrent: "elflines", _con: ["agent-elo-skill-base", "Tiro con l", "×2", "agent-elo-fold"],
    viewElflines: true, eloLinked: true, eloInSkill: true, canWrite: true,
    elo: { name: "Daeric", rank: 4, rankMax: 10 },
    eloSkillUsed: [{ key: "bow", name: "Tiro con l'Arco", stat: "RIF", level: 8, base: 18, x2: true, grown: true }],
    eloSkillEmpty: [{ key: "navigation", name: "Pilotare", stat: "RIF", level: 0, base: 10 }]
  },
  viewElflinesBackpack: {
    appCurrent: "elflines",
    _con: ['data-action="eloBuy" data-key="bow"', 'data-action="eloTakeOff" data-key="arrow"',
           'data-action="eloBuyGp" data-eb="20"', 'name="eloGoldAmount"', "/10", "Speedheal"],
    viewElflines: true, eloLinked: true, eloInBackpack: true, canWrite: true,
    elo: { name: "Daeric", rank: 4, rankMax: 10, gold: "180" },
    eloParcels: [{ eb: 20, gp: "2.000" }],
    eloArmory: [
      { key: "bow", name: "Arco", cpr: "Arco", price: "100", howMany: 0, canBuy: true },
      { key: "arrow", name: "Frecce", cpr: "Freccia base", price: "10", lot: 10, howMany: 20, canBuy: true },
      { key: "herbs", name: "Erbe Sacre", cpr: "Speedheal", price: "50", howMany: 0, canBuy: false }
    ]
  },
  /* La magia sintonizzata, in modo «evolvi»: un «tieni» per incantesimo. */
  viewElflinesMagic: {
    appCurrent: "elflines",
    _con: ["Zazzowavinfizz", 'data-action="eloEvolve" data-key="miasmaWave"', "upgraded",
           'data-action="eloStones" data-parcel="10"', 'data-action="eloBreach"', 'data-action="eloCorrupted"'],
    _without: ['data-action="eloAttune"', 'data-action="eloUpgrade"'],
    viewElflines: true, eloLinked: true, eloInMagic: true, canWrite: true,
    elo: { name: "ElfYou", rank: 1, rankMax: 10 },
    eloMagic: { stones: 2, attunement: true, nameStone: "Zazzowavinfizz", level: 2, base: 10,
                canChange: true, price: 10, parcel: { howMany: 10, price: 80 },
                spells: [{ key: "miasmaWave", name: "Onda di Miasma", syllable: "wavin", upgraded: true }] },
    eloMagicEvolve: true
  },
  viewElflinesMagicWithout: {
    appCurrent: "elflines", _con: ['data-action="eloAttune"', "Nessuna Pietra"],
    _without: ['data-action="eloEvolve"', 'data-action="eloCorrupted"'],
    viewElflines: true, eloLinked: true, eloInMagic: true, canWrite: true,
    elo: { name: "ElfYou", rank: 0, rankMax: 10 },
    eloMagic: { stones: 1, attunement: false, canAttune: true, price: 10, parcel: { howMany: 10, price: 80 } }
  },
  viewElflinesForm: {
    appCurrent: "elflines",
    _con: ['data-action="eloSave"', 'name="eloField"', 'value="Autumn Palace" selected', 'data-action="eloRemove"'],
    _without: ['name="eloStat-', 'name="eloAims"'],
    viewElflines: true, eloLinked: true, eloForm: true, eloHaTitle: true,
    eloName: "Daeric", eloElfline: "",
    eloFields: [{ value: "Elfhold", label: "Elfhold" }, { value: "Autumn Palace", label: "Autumn Palace", chosen: true }]
  },
  viewBigIaaa: {
    appCurrent: "bigiaaa", _con: ["app-bigiaaa", 'data-action="iaaaToggle"'],
    viewBigIaaa: true, iaaaOn: true, iaaaBonus: 3, iaaaBase: 2, iaaaBig: 3,
    _con: ["agent-iaaa-log", "Ricerca «afterlife»", "agent-entry off"],
    iaaaTelemetry: [
      { icon: "i", text: "Ricerca «afterlife»", when: "08/08 21:04", off: false },
      { icon: "i", text: "Rubrica sincronizzata · 4 contatti", when: "", off: false },
      { icon: "i", text: "Posizione GPS · spenta", when: "", off: true }
    ]
  },
  /* Sentinel: i due VD del manuale, i nodi, il riavvio. */
  viewSentinel: {
    appCurrent: "sentinel",
    _con: ["app-sentinel", 'data-action="sentScan"', 'data-action="sentReboot"',
           'data-action="sentQuality"'],
    viewSentinel: true, sentQuality: "standard", sentQualityName: "Qualita' standard",
    sentDvRemote: 21, sentDvDirect: 17,
    sentQualityChoices: [
      { key: "low", label: "Bassa", choice: false },
      { key: "standard", label: "Standard", choice: true }
    ],
    sentNodes: [
      { name: "Questo Agent", meta: "Un Breacher a 20 m lo apre con VD 21", safe: false, status: "Esposto" },
      { name: "Big IAAA", meta: "Trasmissione continua", safe: false, status: "Esposto" }
    ],
    sentClean: false, sentExposed: 2, sentReboot: "08/08 01:12", sentMinutes: 5,
    sentLog: [{ when: "08/08 01:12", text: "controscansione: 19", good: false }],
    sentHaLog: true
  },
  /* Un Agent interno non si hackera col Breacher: il perimetro e' pulito e
     il registro non c'e' ancora. */
  viewSentinelClean: {
    appCurrent: "sentinel", viewSentinel: true,
    sentQuality: "high", sentQualityName: "Alta qualita'",
    sentDvRemote: 24, sentDvDirect: 21, sentQualityChoices: [],
    sentNodes: [{ name: "Questo Agent", meta: "Interno", safe: true, status: "Sicuro" }],
    sentClean: true, sentExposed: 0, sentReboot: "", sentMinutes: 5,
    sentLog: [], sentHaLog: false
  },
  /* Patch Pro: le bozze hanno i tasti pubblica ed elimina, le altre no. */
  /* Patch Pro: lo studio. Cruscotto con i quattro numeri, il grafico a
     due serie, l'editor col contatore e le bozze con modifica, cestino e
     pubblica. */
  viewPatchpro: {
    appCurrent: "patchpro",
    _con: ["app-patchpro", 'data-action="patchSheet"', 'data-action="patchDraft"',
           'data-action="patchPublish"', 'data-action="patchEdit"', 'data-action="patchRemove"',
           'name="patchText"', 'data-counter="patch"', "agent-studio-number", "agent-studio-stack",
           "Convoglio a Watson", "@zero"],
    viewPatchpro: true, patchSheet: "drafts", patchInDrafts: true, patchCanWrite: true,
    patchMe: { name: "Zero", handle: "@zero", initial: "Z", tint: "red" },
    patchSheets: [
      { key: "drafts", label: "Bozze", count: 1, active: true },
      { key: "published", label: "Pubblicati", count: 3, active: false }
    ],
    patchNumbers: [{ value: 3, label: "Post", icon: "i" }, { value: 7, label: "Cuori", icon: "i" }],
    patchWeek: [{ label: "L", post: 2, replies: 1, total: 3, heightPost: 66, heightReplies: 33 },
                     { label: "M", post: 0, replies: 0, total: 0, heightPost: 0, heightReplies: 0, today: true }],
    patchChars: 280, patchTextEditor: "", patchInEdit: false,
    patchList: [{ id: "1", text: "Convoglio a Watson. Sei ore.", when: "01:12", chars: 28 }],
    patchEmpty: false
  },
  // Riprendere una bozza: l'editor la porta dentro e il tasto dice «Aggiorna».
  viewPatchproEdit: {
    appCurrent: "patchpro", viewPatchpro: true, patchInDrafts: true, patchCanWrite: true,
    _con: ["Stai modificando una bozza", "Aggiorna", "Convoglio a Watson", "agent-studio-draft open"],
    patchSheets: [], patchNumbers: [], patchWeek: [], patchChars: 280,
    patchTextEditor: "Convoglio a Watson.", patchInEdit: true,
    patchList: [{ id: "1", text: "Convoglio a Watson.", when: "01:12", chars: 19, open: true }]
  },
  // Pubblicati, migliori e risposte aprono il post in Garden.
  viewPatchproPublished: {
    appCurrent: "patchpro", viewPatchpro: true, patchInPublished: true, patchCanWrite: true,
    _con: ['data-action="patchOpenGarden" data-id="p1"', "agent-studio-stat"],
    _without: ['name="patchText"'],
    patchSheets: [], patchNumbers: [], patchWeek: [],
    patchList: [{ id: "p1", text: "Stasera.", when: "01:12", hearts: 4, replies: 2 }]
  },
  viewPatchproTop: {
    appCurrent: "patchpro", viewPatchpro: true, patchInTop: true, patchCanWrite: true,
    _con: ["agent-studio-seat", 'data-id="p1"', "width: 100%"],
    patchSheets: [], patchNumbers: [], patchWeek: [],
    patchList: [{ id: "p1", spot: 1, text: "Stasera.", hearts: 4, replies: 2, points: 6, pct: 100 }]
  },
  viewPatchproReplies: {
    appCurrent: "patchpro", viewPatchpro: true, patchInReplies: true, patchCanWrite: true,
    _con: ["Sul tuo post", "@rogue", 'data-action="patchOpenGarden"'],
    patchSheets: [], patchNumbers: [], patchWeek: [],
    patchList: [{ id: "p1", author: "Rogue", handle: "@rogue", initial: "R", tint: "red",
                    text: "Ci sto.", when: "01:30", onPost: "Stasera." }]
  },
  viewPatchproEmpty: {
    appCurrent: "patchpro", viewPatchpro: true, patchInReplies: true, patchCanWrite: true,
    _con: ["Nessuno ti ha ancora risposto."],
    _without: ['data-action="patchDraft"', 'data-action="patchPublish"'],
    patchSheets: [], patchNumbers: [], patchWeek: [], patchList: [], patchEmpty: true,
    patchEmptyText: "Nessuno ti ha ancora risposto."
  },
  /* Braindance: la libreria e' l'archivio condiviso, e nell'App non c'e' un
     solo tasto di scrittura — come nell'NCPD. Il VD compare solo quando lo
     shard ne ha uno. */
  viewBraindance: {
    appCurrent: "braindance",
    _con: ["app-braindance", 'data-action="bdPlay"', 'data-action="bdFilter"',
           'data-action="bdSkip"', 'data-action="bdChoose"', "agent-bd-wave"],
    _without: ['data-action="fileNew"', 'data-action="bdSave"', 'name="bdTitle"'],
    viewBraindance: true, bdEmpty: false, bdHaShard: true, bdCanWrite: true,
    bdTitle: "Notte all'Atlantis", bdAuthor: "EZ-8 · CONCERTO",
    bdHalf: "REGISTRAZIONE AUTORIZZATA", bdGenre: "Legale", bdGenreKey: "legal",
    bdIllegal: false, bdDuration: "4:00", bdWave: [40, 72, 55], bdDv: 0,
    bdNotice: "Registrazione autorizzata.", bdSeen: true,
    bdFilters: [{ key: "view", label: "Vista", on: true },
               { key: "emotions", label: "Emozioni", on: false }],
    bdLibrary: [
      { id: "1", title: "Notte all'Atlantis", author: "EZ-8", meta: "Legale · 4′",
        genre: "legal", current: true, seen: true }
    ]
  },
  /* Uno shard con una soglia: la riga della prova c'e', e il filo rosso
     della riga marca il BD nero. */
  viewBraindanceBlack: {
    appCurrent: "braindance", viewBraindance: true,
    _con: ["VD 15", "agent-bd-notice illegal", "agent-dot"],
    bdEmpty: false, bdHaShard: true, bdCanWrite: true,
    bdTitle: "Ultimo respiro", bdAuthor: "SCROLLER · BD NERO", bdHalf: "SNUFF",
    bdGenre: "Illegale", bdGenreKey: "illegal", bdIllegal: true,
    bdDuration: "2:00", bdWave: [30, 90], bdDv: 15,
    bdNotice: "BD nero: rischio di danno neurale permanente.", bdSeen: false,
    bdFilters: [{ key: "touch", label: "Tatto", on: true }],
    bdLibrary: [
      { id: "2", title: "Ultimo respiro", author: "SCROLLER", meta: "Illegale · 2′",
        genre: "illegal", current: true, seen: false }
    ]
  },
  /* Libreria vuota: niente lettore, e la nota che dice chi mette in circolo
     gli shard. Il tasto per riprodurre non deve comparire. */
  viewBraindanceEmpty: {
    appCurrent: "braindance", viewBraindance: true,
    _without: ['data-action="bdPlay"', 'data-action="bdFilter"'],
    bdEmpty: true, bdHaShard: false, bdCanWrite: true,
    bdWave: [], bdFilters: [], bdLibrary: []
  },
  /* La striscia di notifica. Si rende fuori dalle viste, come il dock e la
     barra di stato: qualunque contesto la accende, e il numero coperto qui
     resta coperto come ovunque. */
  viewBanner: {
    viewFortify: true, target: "", marking: null,
    _con: ['data-action="bannerOpen"', 'data-action="bannerClose"',
           'data-number="555-0199"'],
    banner: {
      title: "Regina", text: "Chiamami appena puoi.", app: "Messaggi",
      icon: "fa-solid fa-comment-sms", genre: "sms",
      number: "555-0199", when: 1700000000000
    }
  },
  viewBannerHidden: {
    viewFortify: true, target: "", marking: null,
    _forbidden: ["555-0177"],
    banner: {
      title: "???", text: "Chiamata persa", app: "Telefono",
      icon: "fa-solid fa-phone-slash", genre: "missed",
      number: "", when: 1700000000000
    }
  },
  viewFortifyWithout: { viewFortify: true, target: "x", marking: null },
  // L'App NCPD non scrive piu': nessun tasto di scrittura, in nessun caso,
  // nemmeno per un GM. Si scheda dalla console del master.
  viewNcpd: {
    appCurrent: "ncpd", _con: ['app-ncpd'],
    _without: ['data-action="fileNew"', 'data-action="fileSave"',
             'data-action="fileRemove"', 'name="sheetName"'],
    empty: false,
    entries: [{ id: "1", name: "Rogue", row: "R · 5000 eb" }]
  },
  viewNcpdFile: {
    viewNcpd: true, empty: false, entries: [],
    _without: ['data-action="fileSave"', 'name="sheetName"'],
    sheet: { id: "1", name: "Rogue", alias: "R",
              cut: "5000", sent: "M", previous: "P" }
  },
  viewNcpdEmpty: { viewNcpd: true, empty: true, entries: [], sheet: null },
  viewMedscan: {
    appCurrent: "medscan", _con: ["app-medscan", 'data-action="medscanLevel"', "agent-step off"],
    _without: ['data-action="medscanRequest"'],
    composto: "", eddies: 900, eddiesKnown: true, subscriber: false,
    levels: [
      { key: "ready", label: "Pronto soccorso", uses: "+1 a Pronto Soccorso.",
        price: 100, bonus: 1, hours: 1, tooMuchExpensive: false },
      { key: "surgery", label: "Chirurgia", uses: "+1 a Chirurgia.",
        price: 500, bonus: 1, hours: 4, tooMuchExpensive: true }
    ],
    consult: { label: "Pronto soccorso", uses: "+1 a Pronto Soccorso.",
                bonus: 1, for: "Zero", left: 45 }
  },
  // Livello scelto, per un altro Agent non ancora scelto: la rubrica compare
  // sotto le due pillole, il tasto c'e' ma e' scarico.
  viewMedscanForOther: {
    viewMedscan: true, appCurrent: "medscan", eddies: 900, eddiesKnown: true, subscriber: false,
    _con: ['data-action="medscanFor"', 'data-action="transferTo"', 'data-action="medscanRequest"',
           "agent-pricelist-entry chosen", "agent-cta download"],
    levels: [{ key: "ready", label: "Pronto soccorso", uses: "+1.", price: 100,
                bonus: 1, hours: 1, chosen: true, tooMuchExpensive: false }],
    medChoice: "ready", medForOther: true, medReady: false,
    medLabel: "Collega per … · Pronto soccorso · 100 eb",
    transfer: { recipients: [{ number: "555-0001", name: "Rogue", initial: "R", under: "555-0001" }],
             empty: false, chosen: null },
    consult: null
  },

  viewMedscanSubscriber: {
    viewMedscan: true, composto: "", eddies: 0, eddiesKnown: true, subscriber: true,
    levels: [{ key: "ready", label: "Pronto soccorso", uses: "+1.",
                price: 0, bonus: 1, hours: 1, tooMuchExpensive: false }],
    consult: null
  },
  viewZiggurat: {
    appCurrent: "ziggurat", _con: ["app-ziggurat"],
    city: "Night City", bonus: 2, active: true, search: "", filterEnabled: false,
    categories: [{ key: "venues", label: "Locali", active: false, count: 2 }],
    entries: [{ id: "1", name: "Afterlife", category: "Locali", zone: "Watson",
             text: "Il bar dei Solo." }],
    empty: false, dbEmpty: false
  },
  viewZigguratEmpty: {
    viewZiggurat: true, city: "", bonus: 2, active: false, search: "",
    filterEnabled: false, categories: [], entries: [], empty: true, dbEmpty: true
  },
  viewReputation: {
    appCurrent: "reputation", labelApp: "StreetWire", iconApp: "i",
    repNote: true, repValue: 6, repLevel: "Ti conoscono in citta'",
    repPublish: true, repRange: "Il tuo nome gira da solo.",
    repScale: [
      { label: "Nessuno in particolare", from: 0, qui: false },
      { label: "Ti conoscono in citta'", from: 5, qui: true }
    ],
    repLog: [
      { text: "Reputation increased by 2 to 6", reason: "Ha tenuto testa a un Solo dei Maelstrom." }
    ],
    repHaLog: true,
    _con: ['app-reputation', 'agent-rep-step qui']
  },
  /* Una scheda che la reputazione non ce l'ha: un avviso, e nient'altro. */
  viewReputationMute: {
    viewReputation: true, appCurrent: "reputation",
    labelApp: "StreetWire", iconApp: "i",
    repNote: false, repValue: null, repLevel: "", repPublish: false,
    repRange: "", repScale: [], repLog: [], repHaLog: false,
    _without: ['agent-rep-scale', 'agent-account-figure']
  },
  // Il catalogo non e' ancora pronto: niente banco, niente merce, la barra.
  viewShopWaiting: {
    viewShop: true, appCurrent: "shop", eddiesKnown: true, eddies: 900,
    loading: { done: 12, totals: 60 },
    _con: ["data-catalog-bar", "data-catalog-done", "agent-shop-waiting"],
    _without: ['data-action="affordable"']
  },
  viewShopBench: {
    viewShop: true, appCurrent: "shop",
    _con: ['data-action="chooseCategory"'],
    _without: ['data-action="chooseSubcategory"'],
    categories: [
      { type: "gear", label: "Equipaggiamento", count: 120, active: false },
      { type: "cyberware", label: "Cyberware", count: 88, active: false }
    ],
    subcategories: [], haUnder: false, categoryOpen: null, atCounter: true,
    underOpen: null, search: "", onlyAffordable: false,
    eddies: 100, eddiesKnown: true, howManyShown: 0, total: 0,
    articles: [], truncated: false, empty: false
  },
  viewShop: {
    appCurrent: "shop", _con: ["app-shop", "agent-crumb", "agent-article-photo", "agent-article-stock"],
    categories: [{ type: "gear", label: "Equip", count: 3, active: true }],
    subcategories: [{ value: "v", label: "V", count: 1, active: false }],
    haUnder: true, categoryOpen: "Equip", atCounter: false, underOpen: "V",
    search: "", howManyShown: 1, total: 1,
    onlyAffordable: false, eddies: 100, eddiesKnown: true,
    articles: [{ uuid: "u", name: "N", image: "i.png", labelType: "T", source: "F",
                 availability: "D", priceText: "10 eb", tooMuchExpensive: false, purchasable: true }],
    truncated: true, empty: false
  },
  viewAppStore: {
    search: "", empty: false,
    bands: [{ key: "all", label: "Tutte", active: true }],
    appCurrent: "appstore", _con: ['app-appstore', "agent-store-default"],
    // Due righe senza tasto per due ragioni diverse: di serie e fornita
    // dall'azienda. Il tasto d'acquisto resta solo sulla terza.
    _without: ['data-key="corp"'],
    eddies: 100, eddiesKnown: true,
    catalog: [{ key: "ncpd", name: "NCPD", maker: "P", icon: "i", price: 500,
                 availability: "D", description: "d", owned: true, installed: false, tooMuchExpensive: false },
               { key: "garden", name: "Garden", maker: "Ziggurat", icon: "i", price: 0,
                 availability: "D", description: "d", owned: true, installed: true,
                 ofDefault: true, free: true, tooMuchExpensive: false },
               // Corp Link resta in catalogo — e' li' che si legge cosa fa —
               // ma il tasto per scaricarla ce l'ha solo il master.
               { key: "corp", name: "Corp Link", maker: "Corporate", icon: "i", price: 0,
                 availability: "D", description: "d", owned: false, installed: false,
                 onlyMaster: true, free: true, tooMuchExpensive: false }]
  },
  viewInstalled: {},
  /* Le impostazioni sono un elenco di sezioni: la scheda del profilo in
     cima, tre gruppi, il blocco in fondo. Nessun campo e nessun selettore
     di file: quelli stanno dentro le sezioni. */
  viewSettings: {
    _con: ['data-action="settingsSection"', 'data-section="profile"', 'data-section="look"',
           'data-section="backup"', 'data-action="lock"', "agent-set-tile", "agent-identity-sheet"],
    _without: ['name="wallpaperPath"', "FilePicker", 'type="file"', 'data-action="wallpaper"', 'name="handle"'],
    ...setBase(),
    setList: true, setSection: null, set_list: true, setTitle: "Impostazioni",
    setGroups: [
      { name: "Personalizza", entries: [
        { key: "look", icon: "i", name: "Aspetto", value: "Notte" },
        { key: "sounds", icon: "i", name: "Suoni e notifiche", value: "Accesi" }] },
      { name: "Dispositivo", entries: [
        { key: "backup", icon: "i", name: "Backup e ripristino", value: "" }] }
    ]
  },
  viewSetProfile: {
    _con: ['name="handle"', 'name="nameReal"', 'name="greeting"', 'data-action="savePreferences"',
           'data-section=""'],
    _without: ['data-action="home"'],
    ...setBase(), setSection: "profile", set_profile: true, setTitle: "Profilo"
  },
  /* Lo sfondo si sceglie da una lista chiusa: nessun campo dove scrivere
     un percorso, nessun selettore di file. */
  viewSetLook: {
    _con: ['data-action="wallpaper"', 'data-wallpaper="arasaka"', 'data-action="chooseTheme"',
           'data-key="scanlines"', 'name="accent"'],
    _without: ['name="wallpaperPath"', "FilePicker", 'type="file"'],
    ...setBase(), setSection: "look", set_look: true, setTitle: "Aspetto"
  },
  viewSetSounds: {
    _con: ['data-action="settingsToggle"', 'data-key="sounds"', 'data-key="openOnCall"', "agent-set-toggle-note"],
    ...setBase(), setSection: "sounds", set_sounds: true, setTitle: "Suoni e notifiche"
  },
  /* Privacy: verso chi il numero esce coperto, tutto insieme. */
  viewSetPrivacy: {
    _con: ['data-action="settingsHide"', 'data-id="c1"', 'data-flag="gps"', 'data-action="regenerateNumber"'],
    ...setBase(), setSection: "privacy", set_privacy: true, setTitle: "Numero e privacy"
  },
  viewSetPrivacyEmpty: {
    _without: ['data-action="settingsHide"'],
    ...setBase(), setContacts: [], setHidden: 0,
    setSection: "privacy", set_privacy: true, setTitle: "Numero e privacy"
  },
  viewSetApp: {
    _con: ['data-action="uninstallApp"', 'data-key="medscan"', 'data-app="appstore"'],
    // Corp Link la mette il datore di lavoro: il dipendente non la toglie.
    _without: ['data-key="corp"'],
    ...setBase(), setSection: "app", set_app: true, setTitle: "App installate"
  },
  viewSetDevice: {
    _con: ["CR-0A1-B2C", 'data-flag="agentInternal"', "agent-set-bar"],
    ...setBase(), setSection: "device", set_device: true, setTitle: "Info dispositivo"
  },
  viewSetBackup: {
    _con: ['data-action="reset"', 'data-action="agentExport"', 'data-action="agentImport"'],
    _without: ['type="file"'],
    ...setBase(), setSection: "backup", set_backup: true, setTitle: "Backup e ripristino"
  },
  /* Senza sfondo scelto il velo non si rende: e' quello che tiene in piedi
     la home dei tavoli che lo sfondo non lo vogliono. */
  viewHomeWithoutWallpaper: {
    viewHome: true, wallpaper: "", wallpaperVisible: false,
    _without: ["agent-wallpaper-veil"],
    dateLong: "MER 08 AGO", handle: "Zero", nameUnder: "Anastasia",
    counts: [], notifications: [], haNotifications: false, notRead: 0,
    page: 0, pageDashboard: true, track: "translateX(0%)",
    pages: [{ index: 0, active: true }], app: [], installed: [], howManyApp: 0,
    numberSystem: "555-0142", archive: 0, archiveLimit: 300, archivePercent: 0,
    log: [], haLog: false, device: []
  },
  /* Incarichi: una scheda per lavoro, coi filtri e lo stato che tinge. */
  viewJobs: {
    _con: ['data-action="filterGig"', "agent-gig-sheet", "status-progress"],
    labelApp: "Lavori", iconApp: "i", empty: false,
    filtersGig: [
      { key: "open", label: "Attivi", active: true },
      { key: "closed", label: "Completati", active: false }
    ],
    jobs: [{
      id: "1", title: "Recupero dati", client: "Regina Jones \u00b7 Watson",
      initial: "R", details: "Estrarre uno shard dai server di Corpo Plaza.",
      reward: "12000 eb", status: "progress", labelStatus: "In corso",
      progress: 55, fromMaster: true
    }]
  },
  /* Un incarico dato dal master: dice a chi e' dato e non ha i tasti per
     modificarlo — lo stato lo cambia lui dalla console. */
  viewJobsOfMaster: {
    _con: ["agent-gig-for team", "Per tutta la squadra", "agent-gig-for ", "Solo per te",
           'data-id="mine"'],
    _without: ['data-id="tav1"', 'data-id="tav2"'],
    viewJobs: true, labelApp: "Lavori", iconApp: "i", empty: false, filtersGig: [],
    jobs: [
      { id: "tav1", title: "La retata", status: "progress", labelStatus: "In corso", progress: 55,
        fromMaster: true, ofMaster: true, forTeam: true, labelFor: "Per tutta la squadra" },
      { id: "tav2", title: "Il debito", status: "proposed", labelStatus: "Proposto", progress: 5,
        fromMaster: true, ofMaster: true, forTeam: false, labelFor: "Solo per te" },
      { id: "mine", title: "Appunto mio", status: "proposed", labelStatus: "Proposto", progress: 5 }
    ]
  },
  viewJobsEmpty: {
    viewJobs: true, labelApp: "Lavori", iconApp: "i", empty: true,
    filtersGig: [], jobs: []
  },
  viewList: {
    _forbidden: ["555-0002"],
    _con: ['data-action="new"'],
    labelNew: "+ Nuova nota",
    _without: ['data-action="edit" data-id="2"'],
    empty: false,
    entries: [
      { id: "1", title: "T", subtitle: "s", body: "corpo lungo", when: "08 AGO",
        status: "progress", fromMaster: true, number: "555-0001", hidden: false },
      { id: "2", title: "???", subtitle: "", number: "555-0002", hidden: true }
    ]
  },
  // Le note: l'elenco si apre toccando la scheda e porta il conto delle
  // caselle; aperta, la nota e' formattata e le caselle si spuntano.
  viewListNotes: {
    viewList: true, formatted: true, labelNew: "+ Nuova nota", empty: false,
    _con: ['data-action="notesOpen" data-id="n1"', "agent-note-account", "1/3", "openable"],
    entries: [{ id: "n1", title: "Spesa", body: "☐ kibble\n☑ munizioni", when: "08 AGO",
      checks: { done: 1, totals: 3 } }]
  },
  viewNote: {
    _con: ['data-action="notesClose"', 'data-action="notesCheck"', "<strong>due</strong>",
      'data-action="edit" data-id="n1"', 'data-action="remove" data-id="n1"'],
    note: { id: "n1", title: "Il colpo", when: "12/08 21:04", checks: { done: 0, totals: 1 },
      html: '<p>Prendi <strong>due</strong> pistole</p><ul class="agent-note-checks"><li class=""><button type="button" class="agent-note-check" data-action="notesCheck" data-id="n1" data-row="1" aria-pressed="false"><i class="fa-regular fa-square"></i></button><span>granata</span></li></ul>' }
  },
  viewNoteOnlyReading: {
    viewNote: true, canWrite: false,
    _without: ['data-action="edit"', 'data-action="remove"'],
    note: { id: "n1", title: "Del master", when: "—", fromMaster: true, html: "<p>x</p>" }
  },
  viewNoteEmpty: {
    viewNote: true, _con: ["agent-empty"],
    note: { id: "n2", title: "Vuota", when: "—", empty: true, html: "" }
  },
  viewFormNote: {
    viewForm: true, new: false,
    _con: ['rows="10"', "agent-field-help"],
    fields: [
      { key: "title", label: "Titolo", requested: true, value: "x", eText: true, options: [] },
      { key: "text", label: "Testo", eArea: true, rows: 10, help: "**grassetto**", value: "", options: [] }
    ]
  },
  viewForm: {
    new: true,
    fields: [
      { key: "name", label: "Nome", requested: true, value: "x", eText: true, options: [] },
      { key: "concealed", label: "Nascondi", eCheck: true, on: true, options: [] },
      { key: "status", label: "Stato", eSelect: true,
        options: [{ value: "a", label: "A", selected: true }] }
    ]
  }
};

/**
 * Un numero coperto puo' stare in un `data-numero` — serve a instradare — ma
 * mai in qualcosa che l'utente legge. Si toglie l'attributo dalla resa e si
 * cerca il numero in quello che resta: se salta fuori, e' un testo.
 */
function withoutRouting(html) {
  return html.replace(/data-number="[^"]*"/g, "");
}

/* La console del master ha un template suo: stesse regole, stesso giro. */
const templateMaster = Handlebars.compile(
  fs.readFileSync(path.join(ROOT, "templates/console.hbs"), "utf8"));

const SESSION = ["table", "mail", "gigs", "bank", "hq", "time", "states", "arena", "session"];
const ARCHIVES = ["ncpd", "ziggurat", "corp", "braindance", "garden"];
const entries = (list, a) => list.map(c => ({ key: c, label: c, icon: "i", active: c === a }));
const sheets = (a) => [
  { title: "Al tavolo", sheets: entries(SESSION, a) },
  { title: "Archivi", sheets: entries(ARCHIVES, a) }
];

/* Quello che sta fuori dalle viste — scocca, barra di stato, testata — legge
   solo da qui, come sull'Agent. Se manca, la console si rende senza marca. */
const baseMaster = {
  appCurrent: "console",
  titleSheet: "Titolo della scheda",
  guideSheet: "A cosa serve questa linguetta."
};

// I PNG del master: uno attivo, e un altro a cui e' arrivato qualcosa
// mentre si parlava come il primo.
const PNG = [
  { id: "p1", name: "Fixer", initial: "FI", number: "555-9000", active: true, new: 0, ring: false },
  { id: "p2", name: "Sgt. Ortega", initial: "SO", number: "555-9001", active: false, new: 2, ring: false }
];

const viewsMaster = {
  // Il riepilogo della sessione: uno che ha fatto qualcosa e uno no, la
  // posta arrivata ai PNG, e le cose da sistemare col tasto per andarci.
  viewMasterSession: {
    groups: sheets("session"),
    _con: ['data-action="sessionCopy"', 'data-action="sessionNew"', 'data-row-id="s-1"',
           'data-sheet="bank"', "+400 eb", "agent-session-down", "REP +1", "Fixer"],
    start: "mar 15 dic, 20:31", duration: "2 h 05 min", gameFrom: "3 mar 2045", gameTo: "5 mar 2045",
    timePast: "2 giorni passati", newGigs: 1, post: 3, active: 1,
    people: [
      { id: "1", name: "Zero", enabled: true, open: true, deltaEddies: "+400", eddiesOn: true, deltaRep: "+1",
        income: 600, outgoing: 200, sms: { sent: 3, received: 4 }, mail: { sent: 0, received: 1 }, calls: 2,
        movements: [{ amount: "+600", income: true, reason: "Paga del lavoro" },
                    { amount: "-200", income: false, reason: "Medkit" }], othersMovements: 0 },
      { id: "2", name: "Kiwi", enabled: false, deltaEddies: null, sms: { sent: 0, received: 0 },
        mail: { sent: 0, received: 0 }, calls: 0, movements: [] }
    ],
    npc: [{ name: "Fixer", messages: 2, mail: 0, calls: 1 }], haNpc: true,
    fromDo: [{ sheet: "bank", icon: "i", text: "1 richieste di soldi ai PNG" }], haFromDo: true
  },
  viewMasterSessionEmpty: {
    viewMasterSession: true, withoutSession: true, groups: sheets("session"),
    _con: ['data-action="sessionNew"'], _without: ['data-action="sessionCopy"']
  },
  viewMasterBank: {
    // Un colore solo: la scocca della console resta `app-console` anche
    // sulla banca, e la testata di marca non c'e' piu'.
    // Non e' un telefono: niente barra di stato, niente orologio, niente GM.
    _con: ['agent-console-guide', 'app-console', 'agent-console-side',
           'agent-console-entry active', 'data-sheet="garden"', 'Archivi',
           '<h2>Titolo della scheda</h2>',
           'data-mark="piu"', 'data-mark="less"',
           'data-row-id="1"', 'data-housing="lodging"', 'data-housing="food"',
           'value="cubicle" selected', 'Cubicolo · 500 eb/mese'],
    _without: ['agent-console-notice', 'agent-console-header', 'agent-sweep',
             'data-action="requestPay"', 'agent-console-count',
             'data-clock', 'agent-status', '>GM<',
             'agent-battery', 'app-bank', 'qualunque cosa scegli qui',
             'agent-sheets', 'agent-sheet-button', 'housingPmqg', 'PMQG'],
    groups: sheets("bank"), empty: false,
    players: [{
      id: "1", name: "Zero", number: "555-0142", eddies: 999280, eddiesKnown: true,
      housingRow: "Cubicolo · 500 eb/mese", corporate: false, open: true,
      lodgings: [{ key: "cubicle", name: "Cubicolo", cost: 500, chosen: true },
                { key: "conapt", name: "Conapt", cost: 1000, chosen: false }],
      foods: [{ key: "kibble", name: "Kibble", cost: 100, chosen: true }]
    }, {
      id: "2", name: "Kiwi", number: "555-0200", eddies: 100, eddiesKnown: true,
      housingRow: "Conapt · 1500 eb/mese", corporate: false, open: false,
      lodgings: [], foods: []
    }]
  },
  /* Il QG dal banco: punti, una proposta che passa e una che non passa
     (col perche'), una miglioria potenziabile e una al massimo, chi ci vive. */
  viewMasterHq: {
    groups: sheets("hq"),
    _con: ['data-action="hqActivate"', 'data-action="hqPoints"', 'name="hqAmount"', 'data-amount="40"',
           'data-action="hqApprove"', 'data-action="hqDecline"', 'data-actor="a1"',
           'data-action="hqBuy" data-type="upgrade" data-key="morale"',
           'data-action="hqDowngrade"', 'data-action="hqRemove"', 'data-type="buy" data-key="studio"',
           'data-action="hqInHqMaster"', 'data-action="hqAccess"', 'data-action="hqSaveDate"',
           'name="hqBeds"', 'value="Mighty Manor"', "agent-overdue", "Alla squadra non bastano",
           "Postazione di Lavoro è andata persa", 'data-action="hqLeave"'],
    _without: ['data-type="upgrade" data-key="garage"'],
    hqEnabled: true, hqAccess: true, pmqg: 80, cost: 40,
    hqName: "Mighty Manor", hqPlace: "Santo Domingo", hqDescription: "", hqNotes: "", hqBeds: 2,
    workstationMissed: true,
    proposals: [
      { id: "p1", actor: "a1", who: "Kiwi", what: "Costruire: Studio", lock: "" },
      { id: "p2", actor: "a2", who: "Zero", what: "Potenziare: Sostegno Morale", lock: "Alla squadra non bastano i PMQG." }
    ],
    haProposals: true,
    built: [
      { key: "morale", name: "Sostegno Morale", note: "n", built: true, level: 3, max: 10,
        upgradable: true, haBoosts: true, affordable: true },
      { key: "garage", name: "Autorimessa", note: "n", built: true, level: 1, max: 1,
        upgradable: false, haBoosts: true, affordable: true }
    ],
    available: [{ key: "studio", name: "Studio", note: "n", built: false, affordable: true }],
    players: [{ id: "a1", name: "Kiwi", inHq: true, discount: 850 }, { id: "a2", name: "Zero", inHq: false, discount: 0 }],
    tableEmpty: false,
    log: [{ text: "+40 PMQG · prima missione", when: "01/08" }]
  },
  /* Spento: c'e' solo l'interruttore e la riga che dice cosa succede. */
  viewMasterHqOff: {
    viewMasterHq: true, groups: sheets("hq"), hqEnabled: false,
    _con: ['data-action="hqActivate"', "il QG compare come App"],
    _without: ['data-action="hqPoints"', 'data-action="hqBuy"']
  },
  // Garden dal banco: ogni post e ogni commento si cancella, e la firma
  // e' quella scelta dal master.
  viewMasterGarden: {
    groups: sheets("garden"), gardenEmpty: false, gardenSignature: "Redazione Garden",
    _con: ['data-action="gardenMPublish"', 'name="gardenSignature"', 'value="Redazione Garden"',
           'data-action="gardenMDelete"', 'data-action="gardenMDeleteComment"',
           'data-action="gardenMCommentOpen"', 'agent-console-your', 'name="gardenComment"',
           'data-action="gardenMComment"'],
    gardenEntries: [
      { id: "1", author: "EZ-8", text: "Stasera all'Atlantis.", when: "—", master: false, hearts: 2,
        comments: [{ id: "c1", author: "Fixer", text: "Occhi aperti.", when: "—", master: true }],
        haComments: true, commentOpen: true },
      { id: "2", author: "Fixer", text: "Cerco un netrunner.", when: "—", master: true, hearts: 0,
        comments: [], haComments: false, commentOpen: false }
    ]
  },
  viewMasterGardenEmpty: {
    viewMasterGarden: true, groups: sheets("garden"), gardenEmpty: true, gardenEntries: [],
    gardenSignature: "Fixer",
    _con: ['data-action="gardenMPublish"'],
    _without: ['data-action="gardenMDelete"']
  },
  // Un Corporativo: la casa la sceglie il master, ma la paga l'azienda.
  viewMasterBankCorp: {
    viewMasterBank: true, groups: sheets("bank"), empty: false,
    _con: ['qualunque cosa scegli qui', 'agent-account-fold', 'value="conaptCorp" selected'],
    players: [{
      id: "2", name: "Suit", eddies: 10, eddiesKnown: true,
      housingRow: "Conapt corporativo · pagata dall'azienda", corporate: true,
      lodgings: [{ key: "conaptCorp", name: "Conapt corporativo", cost: 0, chosen: true }],
      foods: []
    }]
  },
  // Le richieste di soldi al numero libero: in cima alla Banca, col numero
  // accanto alla voce. Chi non ha piu' una scheda si puo' solo rifiutare.
  viewMasterBankRequests: {
    viewMasterBank: true, empty: true, players: [],
    groups: sheets("bank").map(g => ({ ...g, sheets: g.sheets.map(v =>
      v.key === "bank" ? { ...v, count: 2 } : v) })),
    requests: [
      { id: "r1", name: "Zero", amount: 300, reason: "Munizioni", when: "21:04", payable: true,
        npc: "Sgt. Ortega" },
      { id: "r2", name: "555-0777", amount: 50, reason: "Senza causale", when: "12 ago", payable: false }
    ],
    _con: ['agent-console-count', 'data-action="requestPay" data-request="r1"',
           'data-action="requestDecline" data-request="r2"', "Munizioni", "agent-console-npc"],
    _without: ['data-action="requestPay" data-request="r2"']
  },
  // Il tavolo vuoto: l'avviso in cima, con il tasto che porta a riempirlo.
  viewMasterBankTableEmpty: {
    viewMasterBank: true, groups: sheets("bank"), empty: true, players: [],
    noticeTable: true,
    _con: ['agent-console-notice', 'data-sheet="table"']
  },
  /* Alloggi e vitto: una riga del manuale riprezzata (col prezzo di serie
     accanto) e una homebrew, che si modifica nel nome e si toglie. */
  viewMasterBankHousing: {
    viewMasterBank: true, groups: sheets("bank"), empty: true, players: [],
    _con: ['data-action="homeSaveEntry"', 'data-action="homeAdd"', 'name="nameNew"'],
    housingGroups: [
      {
        key: "lodgings", title: "Alloggio", placeholder: "Nuovo alloggio",
        entries: [
          { key: "conapt", name: "Conapt", cost: 1200, base: 1000,
            changed: true, homebrew: false, removable: true },
          { key: "x-capsule", name: "Hotel capsula", cost: 80,
            changed: false, homebrew: true, removable: true }
        ]
      },
      {
        key: "foods", title: "Vitto", placeholder: "Nuovo vitto",
        entries: [
          { key: "kibble", name: "Kibble", cost: 100, base: 100,
            changed: false, homebrew: false, removable: false }
        ]
      }
    ]
  },
  viewMasterBankEmpty: {
    viewMasterBank: true, groups: sheets("bank"), empty: true, players: []
  },
  viewMasterNcpd: {
    groups: sheets("ncpd"), empty: false, sheet: null,
    entries: [{ id: "1", name: "Rogue", row: "R · 5000 eb" }]
  },
  viewMasterNcpdEdit: {
    viewMasterNcpd: true, groups: sheets("ncpd"), empty: false, entries: [],
    sheet: { new: false, id: "1", name: "Rogue", alias: "R",
              cut: "5000", sent: "M", previous: "P" }
  },
  viewMasterNcpdNew: {
    viewMasterNcpd: true, groups: sheets("ncpd"), empty: true, entries: [],
    _without: ['data-action="fileRemove"'],
    sheet: { new: true, id: "", name: "", alias: "", cut: "", sent: "", previous: "" }
  },
  // La posta del master, schermata 1: l'elenco delle conversazioni col
  // tasto per un messaggio nuovo in cima. Niente modulo, niente spunte.
  viewMasterMail: {
    _con: ['data-action="consoleMailNew"', 'data-action="openThread"', 'data-action="consoleMailDelete"',
           'data-action="identityOpen"', "Parli come", "Messaggi · 1", "agent-dot", "Tu: ok"],
    _without: ['data-action="consoleMailSend"', 'name="textFree"', 'name="mdest-555-0142"',
             'name="nameFree"', 'data-action="mailSend"'],
    groups: sheets("mail"), name: "Fixer", number: "555-9000", configured: true,
    haNpc: true, pngs: PNG, modeMail: false, mailUnread: 0, smsNew: 1,
    mailListView: true, mailComposeView: false, mailThread: false,
    haRecipients: true, recipients: [{ number: "555-0142", name: "Zero" }],
    haThreads: true,
    threads: [{ key: "555-0142", group: false, name: "Zero", initial: "Z",
             preview: "Tu: ok", when: "21:04", new: true }],
    conversation: null
  },
  // Schermata 2: il messaggio nuovo, in tre passi scritti.
  viewMasterMailNew: {
    viewMasterMail: true,
    _con: ['name="mdest-555-0142"', 'name="target"', 'name="mailHowSend"',
           'value="group"', 'name="groupNameMaster"', 'name="textFree"',
           'data-action="mailNewSend"', 'data-action="mailList"', "agent-mail-step"],
    _without: ['data-action="openThread"', 'data-action="consoleMailSend"'],
    groups: sheets("mail"), name: "Fixer", number: "555-9000", configured: true,
    haNpc: true, pngs: PNG, modeMail: false, mailListView: false, mailComposeView: true, mailThread: false,
    haRecipients: true, recipients: [{ number: "555-0142", name: "Zero" }],
    image: "photo.png", threads: [], haThreads: false, conversation: null
  },
  // Schermata 3: una conversazione aperta — bolle, risposta, chiama.
  viewMasterMailThread: {
    viewMasterMail: true,
    _con: ['data-action="consoleMailSend"', 'data-action="mailList"', 'data-action="masterCall"',
           'data-thread-open="555-0142"', "ci sei?", "Chiamata ricevuta", "agent-bubble-call",
           'data-action="consoleMailDelete"', "Rispondi a Zero"],
    _without: ['name="mdest-555-0142"', 'name="mailHowSend"', 'data-action="openThread"',
             'name="target"'],
    groups: sheets("mail"), name: "Fixer", number: "555-9000", configured: true,
    haNpc: true, pngs: PNG, modeMail: false, mailListView: false, mailComposeView: false, mailThread: true,
    haRecipients: true, recipients: [], image: "", threads: [], haThreads: true,
    conversation: {
      key: "555-0142", group: false, name: "Zero", number: "555-0142", callable: true,
      membersText: "", empty: false,
      entries: [{ outgoing: false, call: true, sender: "", text: "Chiamata ricevuta", ora: "21:00" },
             { outgoing: true, call: false, sender: "", text: "ci sei?", ora: "21:04" }]
    }
  },
  // Una richiesta di soldi nel filo del master: aperta Paga e Rifiuta,
  // chiusa una riga che lo dice.
  viewMasterMailRequest: {
    viewMasterMail: true,
    _con: ['data-action="requestPay" data-request="r1"', 'data-action="requestDecline"',
           "Richiesta chiusa"],
    groups: sheets("mail"), name: "Fixer", number: "555-9000", configured: true,
    haNpc: true, pngs: PNG, modeMail: false, mailListView: false, mailComposeView: false, mailThread: true,
    haRecipients: true, recipients: [], image: "", threads: [], haThreads: true,
    conversation: {
      key: "555-0142", group: false, name: "Zero", number: "555-0142", callable: true,
      membersText: "", empty: false,
      entries: [{ outgoing: false, call: false, sender: "", text: "Ti chiedo 50 eb — birra", ora: "20:00",
               request: { id: "r0", amount: 50, open: false } },
             { outgoing: false, call: false, sender: "", text: "Ti chiedo 300 eb — munizioni", ora: "21:04",
               request: { id: "r1", amount: 300, open: true } }]
    }
  },
  // Il filo di gruppo del master: la riga dei membri, chi parla, e niente
  // tasto per chiamare — si chiama una persona, non sei.
  viewMasterMailGroup: {
    _con: ['agent-group-members', 'agent-bubble-sender', 'data-thread-open="g:abc123"'],
    _without: ['data-action="masterCall"'],
    viewMasterMail: true,
    groups: sheets("mail"), name: "Fixer", number: "555-9000", configured: true,
    haNpc: true, pngs: PNG, modeMail: false, mailListView: false, mailComposeView: false, mailThread: true,
    haRecipients: true, recipients: [], image: "", threads: [], haThreads: true,
    conversation: {
      key: "g:abc123", group: true, name: "La banda", number: "", callable: false,
      membersText: "Fixer, Zero, Rogue", empty: false,
      entries: [{ outgoing: false, sender: "Rogue", text: "si parte", ora: "21:04" }]
    }
  },
  // Senza numero libero: solo il modulo per sceglierlo, e nient'altro.
  viewMasterMailOff: {
    viewMasterMail: true, groups: sheets("mail"), name: "", number: "",
    configured: false, haNpc: false, pngs: [], threads: [], haThreads: false, conversation: null,
    identityForm: { new: true, name: "", number: "555-4321", cancelable: false },
    recipients: [], haRecipients: false,
    _con: ['name="nameFree"', 'data-action="saveIdentity"', 'data-action="regenerateIdentity"',
           'value="555-4321"', "Nuovo PNG"],
    _without: ['data-action="mailMode"', 'data-action="consoleMailNew"', 'data-action="identityOpen"',
             'data-action="identityRemove"', 'data-action="identityChoose"', "Annulla"]
  },
  // Piu' PNG: una pillola per uno, l'attivo acceso, il pallino su quello a
  // cui e' arrivato qualcosa, e la cornetta su quello che squilla.
  viewMasterMailNpc: {
    viewMasterMail: true, groups: sheets("mail"), name: "Fixer", number: "555-9000",
    configured: true, haNpc: true, modeMail: false, smsNew: 0, mailUnread: 0,
    pngs: [PNG[0], { ...PNG[1], ring: true }],
    mailListView: true, threads: [], haThreads: false, conversation: null,
    recipients: [], haRecipients: false,
    _con: ['data-action="identityChoose" data-id="p1"', 'data-action="identityChoose" data-id="p2"',
           "Sgt. Ortega", "agent-npc-entry choice", "agent-dot", "fa-phone-volume",
           'data-action="identityNew"', 'data-action="identityOpen"', "Parli come"],
    _without: ['name="nameFree"']
  },
  // Il modulo di un PNG che c'e' gia': nome e numero suoi, e si elimina.
  viewMasterMailNpcEdit: {
    viewMasterMail: true, groups: sheets("mail"), name: "Fixer", number: "555-9000",
    configured: true, haNpc: true, pngs: PNG, modeMail: false,
    identityForm: { new: false, name: "Fixer", number: "555-9000", cancelable: true },
    mailListView: true, threads: [], haThreads: false, conversation: null,
    recipients: [], haRecipients: false,
    _con: ['name="nameFree" value="Fixer"', 'value="555-9000"', 'data-action="identityRemove"',
           "Nome e numero del PNG", 'data-action="identityOpen">Annulla'],
    _without: ["agent-npc-edit"]
  },
  // La linguetta Mail: la mail nuova ha una schermata sua.
  viewMasterMailWrite: {
    viewMasterMail: true, modeMail: true, mailUnread: 1,
    _con: ['data-action="mailSend"', 'name="mailSignature"', 'name="mailSubject"', 'name="mailText"',
           'name="mdest-555-0142"', "Mail · 1", 'data-action="mailClose"'],
    _without: ['data-action="consoleMailSend"', 'data-action="mailNewSend"', 'name="textFree"',
             'data-action="mailOpen"'],
    groups: sheets("mail"), name: "Fixer", number: "555-9000", configured: true,
    haRecipients: true, recipients: [{ number: "555-0142", name: "Zero" }],
    mailOpen: null, mailWrite: true, mailAnswer: null,
    mailSubject: "", mailSignature: "Arasaka · Risorse Umane",
    mailList: [{ idEntry: "m1", outgoing: false, who: "Zero", subject: "Offerta",
                   when: "08/08 01:12", new: true, open: false }],
    haMail: true
  },
  viewMasterMailList: {
    viewMasterMail: true, modeMail: true, mailUnread: 1,
    _con: ['data-action="mailNew"', 'data-action="mailOpen"', "agent-dot", "Offerta"],
    _without: ['data-action="mailSend"'],
    groups: sheets("mail"), name: "Fixer", number: "555-9000", configured: true,
    mailOpen: null, mailWrite: false,
    mailList: [{ idEntry: "m1", outgoing: false, who: "Zero", subject: "Offerta",
                   when: "08/08 01:12", new: true }],
    haMail: true
  },
  // Una mail aperta nella console: chi, a chi, testo e i tasti.
  viewMasterMailOpen: {
    viewMasterMail: true, modeMail: true, mailUnread: 0,
    _con: ['data-action="mailAnswer"', 'data-action="mailDelete"', 'data-action="mailClose"',
           "Ci sto."],
    _without: ['data-action="mailSend"', 'data-action="mailOpen"'],
    groups: sheets("mail"), name: "Fixer", number: "555-9000", configured: true,
    mailOpen: { idEntry: "m1", outgoing: false, subject: "Offerta", from: "Zero", to: "Fixer",
                  text: "Ci sto.", when: "08/08 01:12" },
    mailWrite: false, mailList: [], haMail: true
  },
  viewMasterMailEmpty: {
    viewMasterMail: true, modeMail: true, mailUnread: 0,
    _con: ['data-action="mailNew"', "Nessuna mail."],
    groups: sheets("mail"), name: "Fixer", number: "555-9000", configured: true,
    mailOpen: null, mailWrite: false, mailList: [], haMail: false
  },
  // La chiamata al numero libero: la striscia sta sopra qualunque scheda.
  viewMasterCallInIncoming: {
    viewMasterGarden: true, groups: sheets("garden"), entries: [], empty: true, gardenSignature: "F",
    call: { inIncoming: true, inLine: false, calling: false, name: "Zero", duration: "00:00",
                npc: "Sgt. Ortega" },
    _con: ['data-action="masterAnswer"', 'data-action="masterHangUp"', "Ti sta chiamando", "Zero",
           "agent-console-call-npc"],
    _without: ["data-duration-master"]
  },
  viewMasterCallInLine: {
    viewMasterGarden: true, groups: sheets("garden"), entries: [], empty: true, gardenSignature: "F",
    call: { inIncoming: false, inLine: true, calling: false, name: "Zero", duration: "01:12", npc: "" },
    _con: ['data-action="masterHangUp"', "data-duration-master", "01:12", "Riaggancia"],
    _without: ['data-action="masterAnswer"', "agent-console-call-npc"]
  },
  viewMasterZiggurat: {
    groups: sheets("ziggurat"), empty: false, sheet: null,
    entries: [{ id: "1", name: "Afterlife", row: "Locali · Night City · Watson" }]
  },
  viewMasterZigguratEdit: {
    viewMasterZiggurat: true, groups: sheets("ziggurat"), empty: false, entries: [],
    sheet: {
      new: false, id: "1", name: "Afterlife", city: "Night City",
      zone: "Watson", text: "Il bar dei Solo.",
      categories: [{ key: "venues", label: "Locali", choice: true },
                  { key: "events", label: "Eventi", choice: false }]
    }
  },
  /* La bacheca aziendale: elenco degli avvisi e badge del tavolo. */
  /* Il badge si assegna da qui, e da qui si installa l'App: nel telefono
     del giocatore non c'e' un tasto che faccia nessuna delle due cose. */
  viewMasterCorp: {
    groups: sheets("corp"), empty: false, sheet: null,
    _con: ['data-action="corpSuspend"', 'data-action="corpNoticeRemove"',
           'data-action="corpAssign"', 'data-action="corpApp"', 'name="corpWhich"'],
    entries: [{ id: "1", title: "Protocollo di sicurezza", row: "Bacheca · Arasaka · OBBLIGO · 12/08" }],
    badge: [{
      actor: "a1", name: "Zero", corp: "Arasaka", haCorp: true, number: "774-A",
      enabled: true, haApp: true, nameFree: "",
      corporations: [{ key: "", name: "Nessuna Corporazione", choice: false },
                     { key: "arasaka", name: "Arasaka", choice: true }],
      levels: [{ value: 1, chosen: false }, { value: 2, chosen: true }]
    }],
    haBadge: true
  },
  /* Chi non ha un badge sta in elenco lo stesso: e' li' che glielo si da'.
     Senza Corporazione non c'e' niente da sospendere. */
  viewMasterCorpWithoutBadge: {
    viewMasterCorp: true, groups: sheets("corp"), empty: true, entries: [], sheet: null,
    _con: ['data-action="corpAssign"', 'data-action="corpApp"'],
    _without: ['data-action="corpSuspend"'],
    badge: [{
      actor: "a2", name: "Riffstorm", corp: "", haCorp: false, number: "112-C",
      enabled: true, haApp: false, nameFree: "",
      corporations: [{ key: "", name: "Nessuna Corporazione", choice: true }],
      levels: [{ value: 2, chosen: false }]
    }],
    haBadge: true
  },
  viewMasterCorpEdit: {
    viewMasterCorp: true, groups: sheets("corp"), empty: false, entries: [],
    badge: [], haBadge: false,
    _con: ['name="corpTitle"', 'name="corpRecipient"', 'name="corpType"',
           'name="corpLevelArea"', 'name="corpAmount"'],
    sheet: {
      new: false, id: "1", title: "Archivio dati riservati",
      text: "Serve l'autorizzazione del responsabile.", tag: "", level: 4, amount: 0,
      types: [{ key: "notice", label: "Bacheca", chosen: false },
             { key: "access", label: "Accessi", chosen: true }],
      corporations: [{ key: "*", name: "Tutte le Corporazioni", choice: false },
                     { key: "arasaka", name: "Arasaka", choice: true }]
    }
  },
  /* La libreria degli shard: si scrive solo da qui, come il casellario e il
     Database Urbano. */
  viewMasterBd: {
    groups: sheets("braindance"), empty: false, sheet: null,
    _con: ['data-action="fileNew"', 'data-action="bdRemove"',
           'data-action="fileOpen"'],
    _without: ['name="bdTitle"'],
    entries: [{ id: "1", title: "Ultimo respiro", row: "Illegale · 2′ · VD 15 · A chiunque · SCROLLER" }]
  },
  viewMasterBdEdit: {
    viewMasterBd: true, groups: sheets("braindance"), empty: false, entries: [],
    _con: ['name="bdTitle"', 'name="bdAuthor"', 'name="bdGenre"',
           'name="bdRecipient"', 'name="bdDuration"', 'name="bdDv"',
           'name="bdHalf"', 'name="bdText"', 'data-action="bdSave"'],
    sheet: {
      new: false, id: "1", title: "Ultimo respiro", author: "SCROLLER · BD NERO",
      meta: "SNUFF", text: "L'ultimo minuto di un corriere.", duration: 2, dv: 15,
      genres: [{ key: "legal", label: "Legale", chosen: false },
               { key: "illegal", label: "Illegale", chosen: true }],
      recipients: [{ key: "*", name: "A chiunque", choice: false },
                    { key: "555-0142", name: "Zero · 555-0142", choice: true }]
    }
  },
  viewMasterBdEmpty: {
    viewMasterBd: true, groups: sheets("braindance"), empty: true, entries: [], sheet: null,
    _con: ['data-action="fileNew"'],
    _without: ['data-action="bdRemove"']
  },
  viewMasterArena: {
    groups: sheets("arena"), empty: false, damage: "2d6",
    rows: [
      { id: "1", name: "Zero", gladiator: "Ronin", haGladiator: true,
        destroyed: true, duels: 4, won: 3, lost: 1 },
      { id: "2", name: "Rogue", gladiator: "", haGladiator: false,
        destroyed: false, duels: 0, won: 0, lost: 0 }
    ]
  },
  // Il calendario: la griglia del mese, il giorno toccato e i suoi eventi.
  viewMasterTime: {
    groups: sheets("time"), dateLong: "lunedi' 1 gennaio 2045", timeOfWorld: "00:00",
    weekNumber: 1, monthsAuto: true, contactsEmpty: false, sheet: null,
    dayTime: "2045-01-01", hourTime: "00:00",
    jumps: [{ key: "day", seconds: 86400, label: "1 giorno" }],
    headerMonth: "GENNAIO 2045", initials: ["L", "M", "M", "G", "V", "S", "D"],
    cells: [{ key: "2044-12-31", number: 31, outside: true },
            { key: "2045-01-01", number: 1, today: true },
            { key: "2045-01-03", number: 3, chosen: true, dot: true }],
    previous: -1, following: 1, backToday: false,
    dayLong: "martedi' 3 gennaio", haEventsDay: true,
    eventsDay: [{ id: "1", title: "Consegna a Watson", text: "il furgone" },
                   { id: "2", title: "Retata", text: "", private: true }],
    queue: [{ actor: "a1", id: "d1", name: "Zero", week: 1,
             label: "Officina", icon: "i", note: "ripara la moto" }],
    queueEmpty: false,
    _con: ['data-action="timeAdvance"', 'data-action="timeMonth"',
           'data-action="timeSet"', 'name="timeDay"', 'name="timeHour"',
           'data-action="dtClose"', 'name="dtOutcome-d1"',
           'data-action="calDay" data-day="2045-01-03"', 'agent-cal-dot',
           'data-action="calMonth"', 'Consegna a Watson', 'data-action="fileNew"',
           'fa-lock', 'Solo tu', 'Visibile al tavolo'],
    _without: ['name="calTitle"']
  },
  // Un giorno senza eventi: lo dice, e il tasto per aggiungerne resta.
  viewMasterTimeDayEmpty: {
    viewMasterTime: true, groups: sheets("time"), dateLong: "d", timeOfWorld: "00:00",
    weekNumber: 1, monthsAuto: true, dayTime: "2045-01-01", hourTime: "00:00",
    jumps: [], queue: [], queueEmpty: true, cells: [], initials: [], backToday: true,
    haEventsDay: false, eventsDay: [], dayLong: "g",
    _con: ['data-action="fileNew"', 'data-month="0"']
  },
  viewMasterTimeEvent: {
    viewMasterTime: true, groups: sheets("time"), dateLong: "d", timeOfWorld: "00:00",
    weekNumber: 1, monthsAuto: false, contactsEmpty: true,
    dayTime: "2045-01-01", hourTime: "00:00",
    jumps: [], queue: [], queueEmpty: true, cells: [], initials: [],
    sheet: { new: true, id: "", title: "", day: "2045-01-03", text: "", private: true },
    // Un evento nuovo nasce privato: la tendina parte su «Solo io».
    _con: ['name="calTitle"', 'value="2045-01-03"', 'data-action="calSave"',
           'name="calVisibility"', 'value="private" selected'],
    _without: ['data-action="calRemove"', 'data-action="fileNew"']
  },
  /* Gli incarichi del master: elenco con la tendina dello stato su ogni
     riga, e il modulo in tre passi con «per chi» in testa. */
  viewMasterGigs: {
    viewMasterGigs: true, groups: sheets("gigs"),
    _con: ['data-action="fileNew"', 'data-gig-status="g1"', 'data-action="gigFilter"',
           "Tutto il tavolo", "Kiwi", "status-progress"],
    _without: ['name="gigTitle"'],
    gigFilters: [{ key: "open", label: "Attivi", active: true }],
    haGigs: true,
    gigs: [
      { id: "g1", title: "La retata", status: "progress", forAll: true, forName: "Tutto il tavolo",
        client: "Rogue", reward: "500 eb",
        states: [{ value: "proposed", label: "Proposto" }, { value: "progress", label: "In corso", chosen: true }] },
      { id: "g2", title: "Il debito", status: "proposed", forAll: false, forName: "Kiwi", states: [] }
    ]
  },
  viewMasterGigsEmpty: {
    viewMasterGigs: true, groups: sheets("gigs"), tableEmpty: true,
    _con: ['data-action="fileNew"', "Il tavolo è vuoto"],
    gigFilters: [], gigs: [], haGigs: false
  },
  viewMasterGigsForm: {
    viewMasterGigs: true, groups: sheets("gigs"),
    _con: ['name="gigFor"', '<option value="*" selected>', 'value="a1"', 'name="gigTitle"',
           'name="gigReward"', 'name="gigStatus"', 'data-action="gigSave"', "Assegna"],
    _without: ['data-action="gigRemove"', 'data-gig-status='],
    sheet: { new: true, forAll: true, title: "", client: "", details: "", reward: "",
              people: [{ value: "a1", name: "Kiwi", chosen: false }],
              states: [{ value: "proposed", label: "Proposto", chosen: true }] }
  },
  viewMasterGigsEdit: {
    viewMasterGigs: true, groups: sheets("gigs"),
    _con: ['value="a1" selected', 'data-action="gigRemove"', 'value="Il debito"'],
    sheet: { new: false, id: "g2", forAll: false, title: "Il debito", client: "", details: "",
              reward: 200, people: [{ value: "a1", name: "Kiwi", chosen: true }], states: [] }
  },
  viewMasterStates: {
    groups: sheets("states"), empty: false,
    _con: ['data-action="revokeStatus"', 'data-flag="medscan"', 'data-id="1"'],
    rows: [{
      id: "1", name: "Zero",
      states: [
        { flag: "medscan", name: "MedScan", text: "Pronto soccorso",
          expired: false, note: "restano 45 min" },
        { flag: "fortify", name: "4Tify", text: "lowWall",
          note: "dado di danno in piu' non ancora speso" },
        { flag: "ziggurat", name: "Ziggurat", text: "Night City", note: "non scade", fixed: true }
      ]
    }]
  },
  /* WatchBox si fa scattare da qui, e i guai di HusTool si chiudono. */
  viewMasterStatesDlc: {
    viewMasterStates: true, groups: sheets("states"), empty: false,
    _con: ['data-action="watchTrigger"', 'name="watchNote-3"', 'data-action="husHandled"', 'data-entry="v1"'],
    rows: [{
      id: "3", name: "Kiwi",
      states: [
        { flag: "watchbox", name: "WatchBox", text: "Retro del bar", note: "VD 13", trigger: true },
        { flag: "hustool", entry: "v1", name: "HusTool", text: "Consegnare un pacco",
          note: "trouble", handle: true, expired: true }
      ]
    }]
  },
  viewMasterStatesExpired: {
    viewMasterStates: true, groups: sheets("states"), empty: false,
    rows: [{
      id: "2", name: "Rogue",
      states: [{ flag: "medscan", name: "MedScan", text: "Chirurgia",
                expired: true, note: "gia' scaduto" }]
    }]
  },
  viewMasterStatesEmpty: {
    viewMasterStates: true, groups: sheets("states"), empty: true, rows: []
  },
  viewMasterTable: {
    groups: sheets("table"), empty: false,
    players: [
      { id: "1", name: "Zero", number: "555-0142",
        repNote: true, rep: 6, repLevel: "Ti conoscono in citta'" },
      // Una scheda senza reputazione leggibile: niente tasti, solo l'avviso.
      { id: "2", name: "Rogue", number: "555-0001", repNote: false, rep: null, repLevel: "" }
    ],
    candidates: [{ id: "3", name: "Kiwi", number: "555-0002" }],
    _con: ['data-action="repMove"', 'data-how-much="-1"', 'name="repReason-1"'],
    _without: ['name="repReason-2"']
  }
};

let errors = 0;

/*
 * Le fotografie: l'HTML di ogni caso, salvato in test/istantanee/. Sono il
 * riferimento del refactor — uno spostamento giusto non cambia una virgola
 * della resa. `node verifica.cjs --fotografa` le riscrive; senza, ogni caso
 * si confronta con la sua e una differenza fa fallire la prova.
 * I fine riga non contano: Foundry non li vede, e su Windows un editor li
 * cambia senza chiedere.
 */
const SNAPSHOTS = path.join(ROOT, "test/istantanee");
const SNAPSHOT = process.argv.includes("--snapshot");
if (SNAPSHOT) fs.mkdirSync(SNAPSHOTS, { recursive: true });

function compareSnapshot(name, html) {
  const file = path.join(SNAPSHOTS, `${name}.html`);
  if (SNAPSHOT) {
    fs.writeFileSync(file, html);
    return;
  }
  if (!fs.existsSync(file)) {
    throw new Error("manca la fotografia: lancia `node verifica.cjs --fotografa`");
  }
  const waiting = fs.readFileSync(file, "utf8").replace(/\r\n/g, "\n");
  if (waiting === html.replace(/\r\n/g, "\n")) return;
  const a = waiting.split("\n"), b = html.split("\n");
  let row = 0;
  while (row < a.length && a[row] === b[row]) row += 1;
  throw new Error(`diversa dalla fotografia alla riga ${row + 1}:\n` +
    `      prima: ${(a[row] ?? "<end>").trim().slice(0, 120)}\n` +
    `      ora:   ${(b[row] ?? "<end>").trim().slice(0, 120)}`);
}

for (const [name, data] of Object.entries(viewsMaster)) {
  try {
    const { _without = [], _con = [], ...context } = data;
    const html = templateMaster({ ...baseMaster, [name]: true, ...context });
    if (!html.includes("agent-console")) throw new Error("resa vuota");
    // La marca sta sulla scocca: se qualcuno toglie `app-{{appCorrente}}`
    // dalla console, saltano tutti i casi insieme.
    if (!/agent-console app-\w+/.test(html)) throw new Error("scocca senza marca");
    for (const piece of _without) {
      if (html.includes(piece)) throw new Error(`presente ma non dovrebbe: ${piece}`);
    }
    for (const piece of _con) {
      if (!html.includes(piece)) throw new Error(`manca dalla resa: ${piece}`);
    }
    compareSnapshot(name, html);
    console.log(`ok   ${name}`);
  } catch (error) {
    errors += 1;
    console.log(`ROTTA ${name}: ${error.message}`);
  }
}

for (const [name, data] of Object.entries(views)) {
  try {
    const { _forbidden = [], _without = [], _con = [], ...context } = data;
    const html = template({ ...base, [name]: true, ...context });
    if (!html.includes("agent-shell")) throw new Error("resa vuota");

    const readable = withoutRouting(html);
    for (const number of _forbidden) {
      if (readable.includes(number)) throw new Error(`numero coperto reso: ${number}`);
    }
    for (const piece of _without) {
      if (html.includes(piece)) throw new Error(`presente ma non dovrebbe: ${piece}`);
    }
    for (const piece of _con) {
      if (!html.includes(piece)) throw new Error(`manca dalla resa: ${piece}`);
    }

    compareSnapshot(name, html);
    console.log(`ok   ${name}`);
  } catch (error) {
    errors += 1;
    console.log(`ROTTA ${name}: ${error.message}`);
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
const SHEETS = JSON.parse(fs.readFileSync(path.join(ROOT, "module.json"), "utf8")).styles;
{
  const onDisk = fs.readdirSync(path.join(ROOT, "styles"))
    .filter(f => f.endsWith(".css")).sort().map(f => `styles/${f}`);
  if (JSON.stringify(SHEETS) !== JSON.stringify(onDisk)) {
    errors += 1;
    console.log(`ROTTI i fogli di stile del manifest: ${JSON.stringify(SHEETS)} contro ${JSON.stringify(onDisk)}`);
  }
}
const sheetInteger = () => SHEETS.map(f => fs.readFileSync(path.join(ROOT, f), "utf8")).join("");

{
  const sheet = sheetInteger();
  const EXCEPTIONS = [".agent-button-letters"];
  for (const m of sheet.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const dim = /font-size:\s*([0-9.]+)rem/.exec(m[2]);
    if (!dim || Number(dim[1]) >= 0.625) continue;
    if (EXCEPTIONS.some(e => m[1].includes(e))) continue;
    errors += 1;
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
  const sheet = sheetInteger()
    .replace(/\/\*[\s\S]*?\*\//g, "");
  // Anche le sottocartelle: le viste delle finestre stanno in scripts/finestra/.
  const all = (folder, extension) => fs.readdirSync(path.join(ROOT, folder), { recursive: true })
    .filter(f => f.endsWith(extension)).map(f => path.join(ROOT, folder, f));
  const sources = [...all("templates", ".hbs"), ...all("scripts", ".js")]
    .map(f => fs.readFileSync(f, "utf8")).join("\n");
  const classes = new Set([...sheet.matchAll(/\.(agent-[\w-]+)/g)].map(m => m[1]));
  for (const kind of [...classes].sort()) {
    if (sources.includes(kind)) continue;
    errors += 1;
    console.log(`ROTTA classe mai usata: .${kind}`);
  }
}

// Every name a template reads must be produced by some script. The cases
// above are written by hand, so a context key the JavaScript builds under
// another name passes them: in 1b the settings sections were turned on as
// `imp_<section>` while the template asked for `set_<section>`, and every
// section opened empty. The test is loose (a name produced anywhere counts),
// which is enough to catch a rename that missed one side.
{
  const all = (folder, extension) => fs.readdirSync(path.join(ROOT, folder), { recursive: true })
    .filter(f => f.endsWith(extension)).map(f => fs.readFileSync(path.join(ROOT, folder, f), "utf8")).join("\n");
  const markup = all("templates", ".hbs").replace(/\{\{!--[\s\S]*?--\}\}/g, "");
  const code = all("scripts", ".js");
  const keywords = new Set(["this", "else", "if", "unless", "each", "with", "localize", "lookup"]);
  // Dead before 1b: the gladiator header has never had these. Phase 1c.
  const known = new Set(["myStat"]);
  const names = new Set();
  for (const m of markup.matchAll(/\{\{\{?[#/^]?(?:if|unless|each|with)?\s*([^}]*)\}\}/g)) {
    for (const t of m[1].split(/\s+/)) {
      if (!t || /^["'(@]|^\d|=/.test(t)) continue;
      const head = t.replace(/^(\.\.\/)+/, "").replace(/^this\./, "").split(".")[0];
      if (/^[a-zA-Z_]\w*$/.test(head) && !keywords.has(head)) names.add(head);
    }
  }
  // A key built as `set_${section}` produces every name with that prefix.
  const prefixes = [...new Set([...code.matchAll(/`([A-Za-z]\w*_)\$\{/g)].map(m => m[1]))];
  for (const name of [...names].sort()) {
    if (known.has(name) || prefixes.some(p => name.startsWith(p))) continue;
    const made = new RegExp(`(^|[^\\w$])${name}\\s*[:,}]|\\b${name}\\s*\\(|["'\`]${name}["'\`]|\\.${name}\\s*=[^=]`);
    if (made.test(code)) continue;
    errors += 1;
    console.log(`ROTTA il template legge ${name}, che nessuno script produce`);
  }
}

if (absent.size) {
  console.log("\nchiavi di lingua mancanti:");
  for (const key of [...absent].sort()) console.log("  " + key);
  errors += absent.size;
}

process.exit(errors || partialsWrong ? 1 : 0);
