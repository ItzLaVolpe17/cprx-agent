/**
 * Compiles the templates and renders them once per view, with a `localize`
 * helper that flags the keys missing from the language file.
 *
 * Unclosed blocks ({{#unless}} closed with {{/if}}) and forgotten language
 * keys are not seen otherwise until runtime.
 *
 *   node check.cjs
 *
 * Handlebars comes from `npm install` (4.7.8, the one in Foundry v12), so
 * the test runs on any machine. HANDLEBARS=<path> points at another copy —
 * the one inside Foundry, say — and the Windows path stays as the last
 * fallback for whoever has never run npm.
 */
const fs = require("fs");
const path = require("path");

function loadHandlebars() {
  // A path asked for by hand does not fall back: if it is wrong, we must know.
  // FOUNDRY_HANDLEBARS is the name the test used before npm.
  const asked = process.env.HANDLEBARS || process.env.FOUNDRY_HANDLEBARS;
  if (asked) return require(asked);
  // "handlebars" is found through NODE_PATH too, as the release workflow does.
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
  throw new Error("Handlebars not found: run `npm install`, or set HANDLEBARS=<path>.");
}

const Handlebars = loadHandlebars();

const ROOT = __dirname;
const it = JSON.parse(fs.readFileSync(path.join(ROOT, "lang/it.json"), "utf8"));

const absent = new Set();
Handlebars.registerHelper("localize", (key) => {
  if (typeof key !== "string") return "";
  if (!(key in it)) absent.add(key);
  return it[key] ?? key;
});

// The views are partials (templates/phone/, templates/console/): they are
// registered under the name they have in Foundry, and must be the ones the
// module loads (PARTIALS in common.js).
let partialsWrong = false;
const partialsOnDisk = require("./test/partials.cjs").registerPartials(Handlebars, ROOT);
{
  const text = fs.readFileSync(path.join(ROOT, "scripts/common.js"), "utf8");
  const list = /export const PARTIALS = \[([\s\S]*?)\]\.map/.exec(text);
  const declared = list ? [...list[1].matchAll(/"([^"]+)"/g)].map(m => m[1]) : [];
  const paths = declared.map(p => p.startsWith("modules/") ? p : `modules/cprx-agent/templates/${p}`);
  const missing = partialsOnDisk.filter(p => !paths.includes(p));
  const inMore = paths.filter(p => !partialsOnDisk.includes(p));
  if (missing.length || inMore.length) {
    console.log(`BROKEN PARTIALS in common.js does not match templates/: missing ${missing.join(", ") || "-"}; extra ${inMore.join(", ") || "-"}`);
    partialsWrong = true;
  }
}

// Names the translation must not touch: files on disk and other packages'
// ids. A wallpaper whose file was renamed is a 404 in Foundry, and a
// module id that was translated never matches the real module.
{
  const text = fs.readFileSync(path.join(ROOT, "scripts/common.js"), "utf8");
  const list = /export const WALLPAPERS = \[([\s\S]*?)\];/.exec(text);
  const files = list ? [...list[1].matchAll(/file: "([^"]+)"/g)].map(m => m[1]) : [];
  if (!files.length) {
    console.log("BROKEN WALLPAPERS cannot be read in common.js");
    partialsWrong = true;
  }
  for (const f of files) {
    if (!fs.existsSync(path.join(ROOT, "assets/wallpapers", f))) {
      console.log(`BROKEN the wallpaper ${f} is not in assets/wallpapers/`);
      partialsWrong = true;
    }
  }
  const catalog = fs.readFileSync(path.join(ROOT, "scripts/catalog.js"), "utf8");
  if (!/const COMPENDIUMS_EXTRA = "cprx-compendi";/.test(catalog)) {
    console.log("BROKEN the Compendi Extra module id is no longer \"cprx-compendi\"");
    partialsWrong = true;
  }
}

const template = require("./test/partials.cjs").assembleAgent(Handlebars, ROOT);

const base = {
  nameActor: "Zero", image: "a.png", canWrite: true, userIsGm: true,
  // The dock lives outside the views: like the status bar, it reads from here.
  dock: [
    { app: "phone", icon: "i", label: "Phone", active: true, count: 1 },
    { app: "messages", icon: "i", label: "Messaggi", active: false },
    { app: "phone", sheet: "contacts", icon: "i", label: "Contatti", active: false },
    { app: "jobs", icon: "i", label: "Incarichi", active: false }
  ],
  numberMy: "555-0142", welcomeBack: "Bentornato, Zero",
  // The wallpaper renders outside the views, like the status bar.
  wallpaper: "modules/cprx-agent/assets/wallpapers/nightcity.jpg", wallpaperVisible: true,
  labelApp: "App", iconApp: "fa-solid fa-x", description: "description",
  maker: "Segotari", keyApp: "gladiator", appCurrent: "home"
};

/* What every Settings section carries along. */
const setBase = () => ({
  viewSettings: true,
  themes: [{ key: "night", label: "Notte", enabled: true }],
  accent: "#fff", handle: "Zero", nameReal: "Mara Kessler", greetingHandle: true,
  initial: "ZE", identityName: "Zero", identityRow: "AGENT · POCKET · 555-0142",
  number: "555-0142", agentInternal: true, gps: false, scanlines: true,
  setToggles: [
    { key: "sounds", on: true, name: "Suoni", note: "Messaggi, chiamate e avvisi" },
    { key: "openOnCall", on: false, name: "Apri", note: "Una chiamata" }
  ],
  setContacts: [{ id: "c1", name: "Rogue", concealed: true }, { id: "c2", name: "Nix", concealed: false }],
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
  // First start: five steps, and each one turns on a different block.
  // No dock — as on the lock glass, there is nothing to open.
  viewSetupBoot: {
    viewSetup: true, appCurrent: "setup", dock: null,
    _with: ['data-action="setupNext"', "agent-setup-dot"],
    _without: ["agent-dock", 'data-action="setupBack"'],
    setupBoot: true, setupFirst: true, setupLast: false,
    setupPoints: [{ key: "boot", done: true }, { key: "identity", done: false }],
    template: "Agent · Pocket", serial: "CR-I77-ZRV", number: "555-0142"
  },
  viewSetupIdentity: {
    viewSetup: true, appCurrent: "setup", dock: null,
    _with: ['data-action="setupBack"', 'name="handle"', "agent-setup-preview",
           'data-action="setupHandle"', 'data-handle="Ronin"'],
    setupIdentity: true, setupFirst: false, setupLast: false,
    setupPoints: [{ key: "boot", done: true }, { key: "identity", done: true }],
    handleChoices: ["Ronin", "Static", "Vixen"],
    handle: "Zero", nameReal: "Anna Vega", greetingHandle: true,
    greetingPreview: "Bentornato, Zero"
  },
  viewSetupLook: {
    viewSetup: true, appCurrent: "setup", dock: null,
    _with: ['data-action="chooseTheme"', 'data-action="wallpaper"'],
    setupLook: true, setupFirst: false, setupLast: false,
    setupPoints: [{ key: "boot", done: true }],
    themes: [{ key: "night", label: "Notte", enabled: true }],
    wallpapers: [
      { key: "", label: "Nessuno", url: "", chosen: false },
      { key: "nightcity", label: "Night City", url: "a.jpg", chosen: true }
    ]
  },
  // A Corporate does not choose where they live: the company provides it.
  viewSetupHousing: {
    viewSetup: true, appCurrent: "setup", dock: null,
    _with: ['name="lodging"', 'name="food"'],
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
    _with: ['name="agentInternal"', 'name="gps"'],
    setupDevice: true, setupFirst: false, setupLast: true,
    setupPoints: [{ key: "boot", done: true }],
    agentInternal: false, gps: true
  },
  viewLock: {
    dateLong: "venerdi' 08 agosto", nameLock: "Zero", notRead: 3, numberMy: "555-0142"
  },
  // On the lock glass there is no dock: there is nothing to open.
  viewLockWithoutDock: {
    viewLock: true, dock: null,
    _without: ["agent-dock"],
    dateLong: "venerdi' 08 agosto", nameLock: "Zero", notRead: 0, numberMy: "555-0142"
  },
  viewLockAllRead: {
    viewLock: true,
    dateLong: "venerdi' 08 agosto", nameLock: "Zero", notRead: 0, numberMy: "555-0142"
  },
  viewBank: {
    appCurrent: "bank",
    _with: ["app-bank", "agent-card-chip", "agent-flow", 'data-action="filterBank"',
           'data-action="bankPanel"', 'data-panel="requests"', 'data-panel="dueDates"',
           "agent-card-name", "agent-account-button-count"],
    // "Card" and "Dial" are gone: the first showed data already written
    // elsewhere, the second opened the phone's keypad.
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
        { income: true, amount: "+2400", mark: "i", reason: "Lavoro Watson", counterpart: "Fixer", time: "01:52" },
        { income: false, amount: "\u2212500", mark: "i", reason: "MedScan", counterpart: "", time: "22:10" }
      ]
    }]
  },
  /* The transfer panel opens from a button: closed, it is not there. */
  viewBankSend: {
    viewBank: true, appCurrent: "bank",
    // Sending has a screen of its own: the card and the movements are not there.
    _with: ['data-action="bankSend"', 'name="reason"', "agent-step-head"],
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
    _with: ['data-action="bankRequest"', "Chiedi a Rogue"],
    _without: ["Sul conto ti restano", "agent-account-buttons"],
    eddies: 4000, eddiesKnown: true, bankForm: "request", bankRequest: true, bankSteps: true,
    transfer: { ask: true, recipients: [], empty: false, chosen: { name: "Rogue", initial: "R" },
      amount: "", amounts: [], ready: false, who: "Rogue", format: "CPRX.TransferAsk",
      label: "Chiedi a Rogue", left: null, balance: 4000, under: false },
    week: [], filtersBank: [], empty: true, days: []
  },

  /* The requests received: who, how much, why, and the two buttons. A
     hidden request stays ??? and the number does not appear. */
  viewBankRequests: {
    viewBank: true, appCurrent: "bank",
    _with: ['data-action="bankPayRequest"', 'data-action="bankIgnoreRequest"',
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
    _with: ["Nessuno ti ha chiesto soldi"],
    _without: ['data-action="bankPayRequest"', "agent-account-button-count"],
    eddies: 4000, eddiesKnown: true, bankForm: "requests", bankRequests: true,
    requests: { count: 0, empty: true, rows: [] },
    week: [], filtersBank: [], empty: true, days: []
  },
  /* The due dates: housing, one subscription, Elflines included in the food,
     money that is not enough and an arrear, with the button to House. */
  viewBankDueDates: {
    viewBank: true, appCurrent: "bank",
    _with: ["Casa e vitto", "Brainwasher", "Compreso nel vitto", "Mancano {howMuch} eb",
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
    _with: ["Non sei nel tavolo", "Li paga l", "primo del mese è domani"],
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
  /* Corp Link. The choice screen and the four tabs: three read nothing
     archived, and indeed in the cases below they arrive with no source
     behind them. */
  /* Without a badge there is nothing to show and nothing to press: the
     master assigns the Corporation from the console. */
  viewCorpWithoutBadge: {
    viewCorp: true, appCurrent: "corp", corpWithoutBadge: true, userIsGm: true,
    _with: ["app-corp", "agent-corp-badge"],
    _without: ['data-action="corpSheet"', 'data-action="corpChoose"']
  },
  viewCorpBoard: {
    viewCorp: true, appCurrent: "corp", corpSetup: false,
    _with: ['data-action="corpSheet"', "agent-corp-badge", "agent-tag"],
    corp: {
      choice: true, key: "arasaka", homebrew: false, name: "Arasaka",
      glyph: "亜", color: "#e03b3b", sector: "Sicurezza corporativa",
      hq: "Tokyo, Giappone", offices: "Ovunque", notes: "Tre fazioni interne.",
      executive: "Hanako Arasaka", employees: "1 000 000",
      level: 2, badge: "774-A", enabled: true
    },
    corpStatus: "Valido", corpHasSheet: true,
    corpSheets: [
      { key: "board", label: "Bacheca", active: true },
      { key: "accesses", label: "Accessi", active: false }
    ],
    corpBoardOpen: true,
    notices: [{ id: "a1", title: "Protocollo di sicurezza", text: "Badge a ogni varco.",
               tag: "OBBLIGO", when: "12/08" }],
    hasNotices: true, accesses: [], gigs: [], hasGigs: false, benefit: []
  },
  /* Suspended badge: no area open, and the Corporation sheet is missing
     because it is one made up at the table. */
  viewCorpAccesses: {
    viewCorp: true, appCurrent: "corp", corpSetup: false,
    _with: ["agent-corp-access"],
    corp: {
      choice: true, key: "", homebrew: true, name: "Kang Tao",
      glyph: "K", color: "#8fa8c8", sector: "Corporazione indipendente",
      hq: "", offices: "", notes: "", executive: "", employees: "",
      level: 1, badge: "112-C", enabled: false
    },
    corpStatus: "Sospeso", corpHasSheet: false,
    corpSheets: [{ key: "accesses", label: "Accessi", active: true }],
    corpAccessesOpen: true,
    accesses: [
      { key: "lobby", name: "Atrio", note: "Orari d'ufficio.", level: 1, open: false },
      { key: "helipad", name: "Eliporto", note: "Solo dirigenza.", level: 5, open: false }
    ],
    notices: [], hasNotices: false, gigs: [], hasGigs: false, benefit: []
  },
  viewCorpGigs: {
    viewCorp: true, appCurrent: "corp", corpSetup: false,
    // The company sets the assignments: they are read, not opened.
    _with: ["agent-entry-figure", "agent-corp-gig"],
    _without: [`data-action="edit"`],
    corp: {
      choice: true, key: "militech", homebrew: false, name: "Militech International",
      glyph: "▼", color: "#4a7fe0", sector: "Armi", hq: "Washington D.C.",
      offices: "Roma, Zurigo", notes: "Nazionalizzata e poi no.",
      executive: "Donald Lundee", employees: "350 000", level: 3, badge: "301-F", enabled: true
    },
    labelApp: "Militech International",
    corpStatus: "Valido", corpHasSheet: true,
    corpSheets: [{ key: "gigs", label: "Incarichi", active: true }],
    corpGigsOpen: true,
    gigs: [{ id: "l1", title: "Scorta a un dirigente",
                  text: "Trasferimento notturno da Japantown a Northside.",
                  tag: "SICUREZZA", amount: 6500 }],
    hasGigs: true, notices: [], hasNotices: false, accesses: [], benefit: []
  },
  viewCorpBenefit: {
    viewCorp: true, appCurrent: "corp", corpSetup: false,
    _with: ["agent-corp-benefit"],
    corp: {
      choice: true, key: "traumateam", homebrew: false, name: "Trauma Team",
      glyph: "✚", color: "#ff2e6e", sector: "Paramedici", hq: "Seattle",
      offices: "Nord America", notes: "Neutrale durante la Guerra.",
      executive: "Bob Jones", employees: "15 000", level: 4, badge: "550-B", enabled: true
    },
    corpStatus: "Valido", corpHasSheet: true,
    corpSheets: [{ key: "benefit", label: "Benefit", active: true }],
    corpBenefitOpen: true,
    benefit: [
      { key: "medical", name: "Copertura medica", note: "A carico dell'azienda.", enabled: true },
      { key: "severance", name: "Buonuscita", note: "Gradi alti.", enabled: false }
    ],
    notices: [], hasNotices: false, accesses: [], gigs: [], hasGigs: false
  },
  viewHousing: {
    appCurrent: "housing",
    // The HQ is no longer here: it has an App of its own.
    _with: ["app-housing", 'data-action="homeChoose"', 'data-action="homePay"'],
    _without: ["housingUpgrade", "PMQG", "agent-hq"],
    lodging: "conapt", food: "generic", corporate: false,
    fee: 1000, foodCost: 500, total: 1500, arrears: 0, discount: 0, hasDiscount: false,
    labelLodging: "Conapt", labelFood: "Cibo generico",
    lodgings: [{ key: "conapt", label: "Conapt", fee: 1000, chosen: true }],
    foods: [{ key: "generic", label: "Cibo generico", cost: 500, chosen: true }],
    eddies: 9000, eddiesKnown: true, uncovered: false, hasArrears: false,
    canPay: true,
    history: [], hasHistory: false,
    lastText: "08/08/2077"
  },
  /* With an upgrade that discounts, the total does not match the tables: the
     row that says so must be there, or it looks like a mistake. */
  viewHousingDiscounted: {
    viewHousing: true, lodging: "conapt", food: "generic", corporate: false,
    _with: ["agent-row-status"],
    fee: 670, foodCost: 400, total: 1070, arrears: 0, discount: 430, hasDiscount: true,
    labelLodging: "Conapt", labelFood: "Cibo generico",
    lodgings: [], foods: [], eddies: 9000, eddiesKnown: true, uncovered: false,
    hasArrears: false, canPay: true,
    history: [{ when: "01/08", amount: -1070, counterpart: "Padrone di casa" }],
    hasHistory: true, lastText: "01/08/2077"
  },
  viewHousingCorporate: {
    viewHousing: true, lodging: "conaptCorp", food: "good", corporate: true,
    fee: 0, foodCost: 0, total: 0, arrears: 0,
    labelLodging: "Conapt corporativo", labelFood: "Cibo buono",
    lodgings: [{ key: "conaptCorp", label: "Conapt corporativo", fee: 2000, chosen: true }],
    foods: [{ key: "good", label: "Cibo buono", cost: 1000, chosen: true }],
    eddies: 500, eddiesKnown: true, uncovered: false, hasArrears: false,
    // A Corporate does not choose where they live and does not pay: the
    // company provides housing and food.
    _without: ['data-action="homeChoose"', 'data-action="homePay"'],
    canPay: false,
    history: [], hasHistory: false,
    lastText: "mai"
  },
  viewHousingOverdue: {
    viewHousing: true, lodging: "cubicle", food: "kibble", corporate: false,
    fee: 200, foodCost: 100, total: 300, arrears: 3,
    labelLodging: "Cubicolo", labelFood: "Kibble",
    lodgings: [], foods: [], eddies: 12, eddiesKnown: true,
    uncovered: true, hasArrears: true, lastText: "mai"
  },
  /* Rent not automatic: the row that says so, and a homebrew dwelling in
     the list (it arrives with its name, not a language key). */
  viewHousingToHand: {
    viewHousing: true, lodging: "x-capsule", food: "generic", corporate: false,
    monthsAuto: false,
    fee: 80, foodCost: 500, total: 580, arrears: 0,
    labelLodging: "Hotel capsula", labelFood: "Cibo generico",
    lodgings: [{ key: "x-capsule", label: "Hotel capsula", fee: 80, chosen: true }],
    foods: [{ key: "generic", label: "Cibo generico", cost: 500, chosen: true }],
    eddies: 900, eddiesKnown: true, uncovered: false, hasArrears: false,
    lastText: "mai"
  },
  /* The calendar. The grid is tested full: a month that starts on a
     Thursday has out-of-month cells at the head and the tail, and that is
     where a crooked grid shows. */
  /* The Headquarters: the team's account, a proposal by someone else and
     one of mine, an upgrade built with Morale Support at three (the third
     level lit), and the others to propose. No button that buys: from a
     phone you propose, the master buys. */
  viewHq: {
    appCurrent: "hq", canWrite: true,
    _with: ["app-hq", 'data-action="hqPropose"', 'data-type="buy"', 'data-type="upgrade"',
           'data-action="hqWithdraw"', 'data-action="hqLiveIn"', "Vivo nel QG", "proposta da {who}",
           "agent-hq-morale", "FORTUNA +1", "Mighty Manor", "120"],
    _without: ['data-action="hqBuy"', 'data-action="hqRemove"', 'data-action="hqPoints"',
             "agent-arena-notice"],
    labelApp: "QG", iconApp: "i", hqEnabled: true, hqAccess: true,
    hqName: "Mighty Manor", hqPlace: "Santo Domingo", hqDescription: "Garage", hqNotes: "",
    hqPoints: 120, howManyBuilt: 1, cost: 40, workstationMissed: false, inHq: true,
    hasReduction: false, tooManyProposals: false,
    built: [{ key: "morale", name: "Sostegno Morale", note: "50 eb in meno", boost: "Fino a dieci",
      built: true, level: 3, max: 10, multiple: true, complete: false, type: "upgrade",
      proposalOf: "", proposalMy: "", affordable: true,
      morale: [{ n: 2, text: "Si guarisce" }, { n: 3, text: "FORTUNA +1 a tutti" }] }],
    available: [
      { key: "studio", name: "Studio", note: "Rocker +2", boost: "Progetto", built: false,
        level: 0, max: 1, type: "buy", proposalOf: "Nix", proposalMy: "", affordable: true, morale: [] },
      { key: "laboratory", name: "Laboratorio", note: "Due progetti", boost: "Tre", built: false,
        level: 0, max: 1, type: "buy", proposalOf: "Zero", proposalMy: "pm1", affordable: true, morale: [] },
      { key: "prison", name: "Prigione", note: "Un prigioniero", boost: "Tre celle", built: false,
        level: 0, max: 1, type: "buy", proposalOf: "", proposalMy: "", affordable: true, morale: [] }
    ],
    proposals: [{ id: "pk", who: "Nix", mine: false, what: "Costruire: Studio" },
               { id: "pm1", who: "Zero", mine: true, what: "Costruire: Laboratorio" }],
    hasProposals: true,
    log: [{ text: "+40 PMQG", when: "01/08" }], hasLog: true
  },
  /* Without access and with the upgraded Workstation lost: the two notices. Without
     points the buttons to propose are off. */
  viewHqWithoutAccess: {
    viewHq: true, appCurrent: "hq", canWrite: true,
    _with: ["agent-arena-notice", "non ha accesso al QG", "Postazione di Lavoro potenziata è andata persa", "disabled",
           "Non vivo nel QG"],
    labelApp: "QG", iconApp: "i", hqEnabled: true, hqAccess: false, hqName: "QG",
    hqPoints: 0, howManyBuilt: 0, cost: 40, workstationMissed: true, inHq: false,
    built: [], available: [{ key: "studio", name: "Studio", note: "n", boost: "p",
      type: "buy", proposalOf: "", proposalMy: "", affordable: false, morale: [] }],
    proposals: [], hasProposals: false, log: [], hasLog: false
  },
  /* The table does not use the HQ: if you get there anyway, it says so. */
  viewHqOff: {
    viewHq: true, appCurrent: "hq", hqEnabled: false, labelApp: "QG", iconApp: "i",
    _with: ["non usa il Quartier Generale"],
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
    hasEvents: true,
    next: [{ id: "1", title: "Consegna a Watson", when: "3 gen", today: true }],
    hasNext: true,
    // The due dates are not archived: House knows the rent, the App that has
    // the subscription knows that.
    dueDates: [
      { key: "housing", title: "Affitto e stile di vita", note: "Conapt",
        when: "1 feb", amount: -1500 },
      { key: "brainwasher", title: "Brainwasher", note: "Abbonamento mensile",
        when: "1 feb", amount: -50 }
    ],
    hasDueDates: true,
    dtWeek: 1, dtForm: false, dtActivity: [],
    dtEntry: { label: "Officina", icon: "i", note: "ripara la moto",
              closed: false, outcome: "" },
    dtEditable: true, dtHistory: [], dtHasHistory: false,
    _with: ['data-action="calDay"', 'data-action="dtOpen"', 'data-action="dtWithdraw"',
           "agent-cal-expiry", "app-calendar"],
    appCurrent: "calendar"
  },
  viewCalendarForm: {
    viewCalendar: true, labelApp: "Calendario", iconApp: "i", canWrite: true,
    todayLong: "d", todayTime: "08:00", weekNumber: 2, headerMonth: "M",
    initials: ["L"], cells: [], following: 1, previous: -1, backToday: true,
    dayChosen: "2045-01-08", dayLong: "g", events: [], hasEvents: false,
    next: [], hasNext: false,
    dtWeek: 2, dtForm: true,
    dtActivity: [{ key: "rest", label: "Riposo", icon: "i", choice: true }],
    dtEntry: null, dtEditable: true, dtHistory: [], dtHasHistory: false,
    _with: ['name="dtActivity"', 'name="dtNote"', 'data-action="dtSave"']
  },
  /* Closed by the master: no buttons to change it, and the outcome is read. */
  viewCalendarClosed: {
    viewCalendar: true, labelApp: "Calendario", iconApp: "i", canWrite: true,
    todayLong: "d", todayTime: "08:00", weekNumber: 3, headerMonth: "M",
    initials: [], cells: [], following: 1, previous: -1, backToday: false,
    dayChosen: "2045-01-15", dayLong: "g", events: [], hasEvents: false,
    next: [], hasNext: false,
    dtWeek: 3, dtForm: false, dtActivity: [],
    dtEntry: { label: "Allenamento", icon: "i", note: "",
              closed: true, outcome: "Due giorni persi, un contatto in piu'." },
    dtEditable: false,
    dtHistory: [{ week: 2, label: "Riposo", icon: "i", outcome: "", closed: true }],
    dtHasHistory: true,
    _without: ['data-action="dtOpen"', 'data-action="dtWithdraw"']
  },
  viewHome: {
    scanlines: true,
    page: 0, pageDashboard: true, track: "translateX(-0%)",
    pages: [{ index: 0, active: true }, { index: 1, active: false }, { index: 2, active: false }],
    dateLong: "VEN 08 AGO", handle: "Zero", nameUnder: "Mara Kessler",
    templateAgent: "AGENT · POCKET",
    specifiche: [
      { label: "Numero collegato", value: "555-0142", on: true },
      { label: "Numero di serie", value: "CR-A1B-2C3" },
      { label: "Lavori aperti", value: 3 }
    ],
    hasNotifications: true,
    notifications: [
      { genre: "missed", icon: "i", title: "Rogue", text: "Chiamata persa",
        time: "01:52", app: "messages", number: "555-0001",
        action: "openConversation", new: true },
      { genre: "income", icon: "i", title: "Accreditati 2400 eb",
        text: "Lavoro Watson", time: "00:41", app: "bank", action: "openApp" },
      { genre: "master", icon: "i", title: "Recupero dati", text: "Lavori",
        time: "IERI", app: "jobs", action: "openApp" }
    ],
    notRead: 3, howManyApp: 8,
    app: [{ key: "contacts", icon: "i", label: "Contatti", count: 2 }],
    installed: [{ key: "ncpd", icon: "i", label: "NCPD" }],
    numberSystem: "555-0142", agentInternal: true,
    archive: 42, archiveLimit: 300, archivePercent: 14,
    log: [{ time: "02:04", alarm: false, text: "messaggio in entrata" }], hasLog: true
  },
  viewHomeApp: {
    viewHome: true, scanlines: false,
    page: 1, pageApp: true, track: "translateX(-33.3333%)",
    pages: [{ index: 0, active: false }, { index: 1, active: true }, { index: 2, active: false }],
    specifiche: [], notRead: 0, howManyApp: 2,
    app: [{ key: "messages", icon: "i", label: "Messaggi", count: 0 }],
    installed: [{ key: "ziggurat", icon: "i", label: "Ziggurat" }],
    log: [], hasLog: false, notifications: [], hasNotifications: false
  },
  viewHomeSystem: {
    viewHome: true, scanlines: true,
    page: 2, pageSystem: true, track: "translateX(-66.6666%)",
    pages: [{ index: 0, active: false }, { index: 1, active: false }, { index: 2, active: true }],
    specifiche: [], notRead: 0, howManyApp: 0, app: [], installed: [],
    numberSystem: "555-0142", agentInternal: false, gps: true,
    archive: 300, archiveLimit: 300, archivePercent: 100,
    log: [
      { time: "02:04", alarm: false, text: "messaggio in entrata" },
      { time: "01:31", alarm: true, text: "chiamata in uscita" }
    ],
    hasLog: true, notifications: [], hasNotifications: false
  },
  viewDestroyed: { priceAgent: 100, eddies: 500, canRepair: true },
  viewCall: {
    _with: ['data-action="answerCall"', 'agent-call-round'],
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
    // During a call you can add people and send it to the background.
    canAdd: true,
    _with: ['data-action="callToBackground"', 'data-action="callAdd"']
  },
  /* A call with several parties: who is in and who is still ringing. */
  viewCallGroup: {
    viewCall: true,
    _with: ['agent-call-people', 'data-action="callInvite"', 'name="invite-555-0003"'],
    call: {
      name: "La banda", group: true, labelNumber: "", initials: "LA",
      inProgress: true, fromReply: false,
      labelStatus: "In linea", labelClose: "Riaggancia", durationText: "02:41",
      participants: [
        { number: "555-0001", name: "Rogue", inLine: true, ring: false },
        { number: "555-0002", name: "Nix", inLine: false, ring: true }
      ]
    },
    canAdd: true,
    invite: true, hasInvitable: true,
    invitable: [{ number: "555-0003", name: "Falco" }]
  },
  /* The call in the background: the strip at the top and the phone usable. */
  viewHomeWithCall: {
    viewHome: true,
    _with: ['data-action="callOpen"', "agent-call-banner"],
    callBar: { name: "Rogue", group: false, howMany: 2, durationText: "01:04" },
    page: 0, pageDashboard: true, pageApp: false, pageSystem: false,
    track: "translateX(-0%)", pages: [{ index: 0, active: true }],
    dateLong: "VEN 08 AGO", handle: "Zero", nameUnder: "Mara",
    device: [], notifications: [], hasNotifications: false, notRead: 0,
    app: [], installed: [], howManyApp: 0,
    numberSystem: "555-0142", agentInternal: false, archive: 0,
    archiveLimit: 300, archivePercent: 0, log: [], hasLog: false
  },
  viewMessages: {
    // The new-number field is closed: it opens with the button at the bottom.
    _with: ['data-action="composer"', "agent-search", 'data-action="filterMsg"', "agent-dot"],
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
    _with: ['data-action="groupNew"', 'name="dialled"'],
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
    entries: [{ id: "e1", outgoing: true, call: false, text: "hello", time: "21:04" }]
  },
  /* A money request in the thread: open it carries "Pay", closed it says so. */
  viewConversationRequest: {
    _with: ['data-action="bankPayRequest"', "Paga {howMuch} eb", "Richiesta chiusa"],
    viewConversation: true,
    numberOther: "555-0001", keyThread: "555-0001",
    reachable: true, inContacts: true, empty: false, hidden: false,
    entries: [
      { outgoing: false, call: false, text: "Ti chiedo 50 eb — birra", time: "20:00",
        request: { id: "r0", amount: 50, open: false } },
      { outgoing: false, call: false, text: "Ti chiedo 300 eb — garage", time: "21:04",
        request: { id: "r1", amount: 300, open: true } }
    ]
  },
  viewConversationHidden: {
    _forbidden: ["555-0001"],
    _without: ['data-action="saveContact"'],
    viewConversation: true,
    numberOther: "555-0001", keyThread: "555-0001",
    reachable: true, inContacts: false, empty: false, hidden: true,
    entries: [{ outgoing: false, call: true, text: "??? sta chiamando Zero.", time: "03:12" }]
  },
  // In a group there is nothing to call and nothing to save to contacts:
  // there is the exit. The others' bubbles carry the name of who spoke.
  viewConversationGroup: {
    _with: ['data-action="groupLeave"', 'agent-bubble-sender', 'agent-group-members'],
    _without: ['data-action="call"', 'data-action="saveContact"'],
    viewConversation: true,
    group: true, keyThread: "g:abc123", numberOther: "",
    labelApp: "La banda", reachable: true, empty: false, hidden: false,
    membersText: "Tu, Rogue, Nix", howManyMembers: 3,
    members: [
      { number: "555-0142", me: true, name: "Tu" },
      { number: "555-0001", me: false, name: "Rogue" }
    ],
    entries: [
      { outgoing: false, call: false, sender: "Rogue", text: "si parte", time: "21:04" },
      { outgoing: true, call: false, sender: "", text: "incoming", time: "21:05" }
    ]
  },
  viewNewGroup: {
    _with: ['data-action="groupCreate"', 'name="groupM-555-0001"'],
    candidates: [
      { number: "555-0001", name: "Rogue", concealed: false },
      { number: "555-0003", name: "Nix", concealed: false }
    ],
    hasCandidates: true,
    excluded: ["Fixer"], hasExcluded: true
  },
  viewNewGroupWithoutContacts: {
    viewNewGroup: true,
    candidates: [], hasCandidates: false, excluded: [], hasExcluded: false
  },
  /* Phone: one App, three tabs. The keypad is the one that opens first,
     and the letters under the digits must be there. */
  viewPhone: {
    _with: ['data-action="digit"', "agent-button-letters", 'data-action="phoneSheet"'],
    sheetKeypad: true, sheetRecent: false, sheetContacts: false,
    phoneSheet: "keypad",
    phoneSheets: [
      { key: "keypad", icon: "i", label: "Tastierino", active: true },
      { key: "recent", icon: "i", label: "Recenti", active: false, count: 2 },
      { key: "contacts", icon: "i", label: "Contatti", active: false }
    ],
    dialled: "5550001",
    buttons: [{ figure: "1", letters: "" }, { figure: "2", letters: "ABC" }]
  },
  /* In the recents a hidden number is not written, as in every other view. */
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
    hasRecent: true
  },
  viewPhoneRecentEmpty: {
    viewPhone: true,
    sheetKeypad: false, sheetRecent: true, sheetContacts: false,
    phoneSheet: "recent", phoneSheets: [], recent: [], hasRecent: false
  },
  /* The contacts inside Phone: the search, the add button, and a hidden
     number that appears nowhere. */
  viewPhoneContacts: {
    viewPhone: true,
    _forbidden: ["555-0002"],
    _with: ['data-action="new"', 'data-app="contacts"', "agent-search", 'data-action="openContact"'],
    sheetKeypad: false, sheetRecent: false, sheetContacts: true,
    phoneSheet: "contacts", phoneSheets: [], showContacts: true,
    onlyFavorites: false, search: "", emptyContacts: "Rubrica vuota.",
    contacts: [
      { id: "1", name: "Rogue", initial: "R", number: "555-0001", under: "555-0001", callable: true, hidden: false },
      { id: "2", name: "???", initial: "?", number: "555-0002", under: "", callable: true, hidden: true }
    ],
    hasContacts: true
  },
  /* The favorites are the same list filtered: no search, no add button —
     a favorite is marked from a contact sheet. */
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
    hasContacts: true
  },
  viewPhoneFavoritesEmpty: {
    viewPhone: true,
    sheetFavorites: true, phoneSheet: "favorites", phoneSheets: [],
    showContacts: true, onlyFavorites: true, search: "",
    emptyContacts: "Nessun preferito.", contacts: [], hasContacts: false
  },
  /* A contact sheet: the three round commands, the data, the history. On a
     contact already saved the button is "edit", not "save". */
  viewPhoneSheet: {
    viewPhone: true,
    _with: ['data-action="closeContact"', 'data-action="contactFavorite"',
           'data-action="edit"', "agent-contact-controls"],
    sheetContact: true, phoneSheet: "contacts", phoneSheets: [],
    contact: {
      number: "555-0001", hidden: false, name: "Rogue", initial: "R",
      under: "Fixer", notes: "Non chiamare di giorno.", id: "1",
      inContacts: true, favorite: true,
      rows: [{ label: "Numero", value: "555-0001" }],
      history: [{ outcome: "missed", missed: true, icon: "i", label: "Chiamata persa", when: "08/08 · 03:12" }],
      hasHistory: true
    }
  },
  /* On a hidden number the sheet does not write the digits, does not offer
     to save it to contacts and has no star. */
  viewPhoneSheetHidden: {
    viewPhone: true,
    _forbidden: ["555-0002"],
    _without: ['data-action="saveContact"', 'data-action="contactFavorite"'],
    sheetContact: true, phoneSheet: "recent", phoneSheets: [],
    contact: {
      number: "555-0002", hidden: true, name: "???", initial: "?",
      under: "", notes: "", id: "", inContacts: false, favorite: false,
      rows: [], history: [], hasHistory: false
    }
  },
  viewGladiator: {
    appCurrent: "gladiator", _with: ["app-gladiator"],
    dialled: "", stake: "", agentInternal: true,
    gladiator: null, candidates: [], hasCandidates: false,
    balance: { duels: 0, won: 0, lost: 0 }, hasHistory: false, history: [],
    challenge: { inIncoming: true, name: "Rogue", friendly: false,
             labelMode: "Classificata", stake: "" }
  },
  viewGladiatorWithoutChallenge: {
    viewGladiator: true, dialled: "", stake: "", agentInternal: false, challenge: null,
    _with: ['data-action="gladiatorChange"', 'data-action="challenge"', 'name="stake"', "agent-step done"],
    _without: ['name="gladiator"'],
    gladiator: { id: "g", name: "Ronin", image: "r.png",
                  wounds: 40, armor: 11, ref: 8, body: 8 },
    candidates: [{ id: "g", name: "Ronin", chosen: true }], hasCandidates: true, glChoose: false,
    transfer: { recipients: [], empty: false, chosen: { name: "Nix", initial: "N" } },
    balance: { duels: 4, won: 3, lost: 1 }, hasHistory: true,
    history: [{ id: "1", opponent: "Nix", won: true, round: 5,
                labelMode: "Classificata", when: "08/08" }]
  },
  // Gladiator linked, nobody chosen to challenge: no challenge buttons.
  viewGladiatorWho: {
    viewGladiator: true, dialled: "", stake: "", agentInternal: false, challenge: null,
    _with: ['data-action="transferTo"', "agent-step off"],
    _without: ['data-action="challenge"'],
    gladiator: { id: "g", name: "Ronin", image: "r.png", wounds: 40, armor: 11, ref: 8 },
    candidates: [], glChoose: false,
    transfer: { recipients: [{ number: "555-0001", name: "Rogue", initial: "R", under: "555-0001" }],
             empty: false, chosen: null },
    balance: { duels: 0, won: 0, lost: 0 }, hasHistory: false, history: []
  },

  viewGladiatorWithoutSheet: {
    viewGladiator: true, dialled: "", stake: "", agentInternal: false, challenge: null,
    gladiator: null, candidates: [{ id: "g", name: "Ronin", chosen: false }], glChoose: true,
    hasCandidates: true, balance: { duels: 0, won: 0, lost: 0 },
    hasHistory: false, history: [],
    _without: ['data-action="challenge"']
  },
  viewFortify: {
    appCurrent: "fortify", _with: ["app-fortify", "agent-fortify-hp", 'data-action="fortifyUse"'],
    _without: ['data-action="fortifyCover"'],
    target: "", marking: { target: "Portiera d'auto", hp: "25", when: "21:04" },
    covers: [], fortifyHistory: [
      { target: "Portiera d'auto", hp: "25", when: "08/08 21:04", outcome: "marcata, dado pronto" },
      { target: "lowWall", hp: null, when: "07/08 20:00", outcome: "dado speso: 4" }
    ]
  },
  /* No mark: the rulebook covers with their HP, to tap. */
  viewFortifyCovers: {
    appCurrent: "fortify", viewFortify: true,
    _with: ['data-action="fortifyCover"', 'data-cover="engine"', "agent-fortify-cover choice",
           'data-action="fortifyScan"'],
    target: "Blocco motore", marking: null, fortifyHistory: [],
    covers: [
      { key: "engine", name: "Blocco motore", hp: "50", choice: true },
      { key: "carWindow", name: "Finestrino blindato", hp: "15/30", choice: false }
    ]
  },

  /* --- the Apps of the DLC "All about Agents" ---------------------- */

  viewAlex: {
    appCurrent: "alex", _with: ["app-alex", "agent-search", 'data-action="alexRoll"', "agent-alex-source",
      'data-action="alexClear"'],
    viewAlex: true, search: "watson", alexBonus: 3, alexBig: true,
    alexHasDb: true, alexSearched: true, alexHowMany: 3, alexSources: "Database Urbano · Garden",
    alexResults: [
      { source: "Database Urbano", icon: "i", name: "Afterlife", row: "Locali · Watson", text: "Il bar dei solitari." },
      { source: "Database Urbano", icon: "i", name: "Watson", row: "Zone", text: "Distretto nord." },
      { source: "Garden", icon: "i", name: "@zero", row: "08/08 21:04", text: "Watson stanotte e' blindata." }
    ],
    alexTooMany: false, alexCategories: [], alexRecent: [], alexLast: null
  },
  /* Before searching: the categories that have entries, the recent searches
     and the last roll with the DV scale. */
  viewAlexOpening: {
    appCurrent: "alex", viewAlex: true, search: "",
    _with: ['data-action="alexShortcut"', 'data-category="venues"', 'data-text="afterlife"',
           "agent-alex-threshold passed", 'data-action="home"'],
    _without: ['data-action="alexClear"'],
    alexBonus: 2, alexHasDb: true, alexSearched: false, alexHowMany: 0, alexSources: "",
    alexResults: [], alexTooMany: false,
    alexCategories: [{ key: "venues", name: "Locali", account: 4, active: false }],
    alexRecent: [{ text: "afterlife" }],
    alexLast: { total: 16, detail: "7 + 9", search: "afterlife", when: "08/08 21:04",
      thresholds: [{ dv: 13, name: "Quotidiano", passed: true }, { dv: 17, name: "Professionale", passed: false }] }
  },
  viewAlexWithoutDb: {
    appCurrent: "alex", viewAlex: true, search: "",
    alexBonus: 2, alexHasDb: false, alexSearched: false,
    alexHowMany: 0, alexSources: "", alexResults: [], alexTooMany: false
  },
  viewZpost: {
    // The list no longer carries the form: writing has a screen of its own.
    appCurrent: "zpost", _with: ["app-zpost", 'data-action="zpostOpen"', 'data-action="zpostNew"',
      "agent-dot"],
    _without: ['data-action="zpostSend"', 'name="subject"'],
    viewZpost: true, zpostWritten: false, dialled: "",
    zpostTabs: [
      { key: "received", label: "In arrivo", active: true },
      { key: "sent", label: "Inviate", active: false }
    ],
    zpostEmpty: false,
    zpostList: [
      { idEntry: "a", who: "Emi", initial: "E", subject: "Contratto",
        preview: "Allegato il percorso.", when: "08/08 01:12", new: true }
    ]
  },
  // Writing: the contacts to choose from, the number, subject and text.
  viewZpostWrite: {
    appCurrent: "zpost", viewZpost: true, zpostWrite: true,
    _with: ['data-action="zpostSend"', 'name="zpostContacts"', 'name="dialled"', "Emi",
      'value="Fwd: Contratto"', "testo inoltrato"],
    _without: ['data-action="zpostOpen"', "agent-zpost-to"],
    zpostAnswer: null, hasContacts: true,
    zpostContacts: [{ number: "555-0001", name: "Emi" }],
    zpostSubject: "Fwd: Contratto", zpostText: "testo inoltrato"
  },
  // Replying to a hidden sender: the recipient is `???`, and the number
  // appears nowhere — it used to end up in the field.
  viewZpostAnswerHidden: {
    appCurrent: "zpost", viewZpost: true, zpostWrite: true,
    _with: ['data-action="zpostSend"', "agent-zpost-to", "???", 'value="Re: Lavoro"'],
    _without: ['name="dialled"', 'name="zpostContacts"'],
    _forbidden: ["555-0666"],
    zpostAnswer: { name: "???" }, hasContacts: true,
    zpostContacts: [{ number: "555-0001", name: "Emi" }],
    zpostSubject: "Re: Lavoro", zpostText: ""
  },
  /* An open email: you read it, reply, and the number is not written in it. */
  viewZpostOpen: {
    appCurrent: "zpost",
    _with: ['data-action="zpostAnswer"', 'data-action="zpostForward"', 'data-action="zpostDelete"'],
    _without: ['data-action="zpostOpen"'],
    _forbidden: ["555-0001"],
    viewZpost: true,
    zpostOpen: {
      idEntry: "a", subject: "Contratto", text: "Ci vediamo alle due.",
      sender: "Emi", recipient: "Io", hidden: false,
      outgoing: false, when: "08/08 01:12"
    }
  },
  viewZpostEmpty: {
    appCurrent: "zpost", viewZpost: true, zpostWritten: true, dialled: "",
    zpostTabs: [], zpostEmpty: true, zpostList: []
  },
  // Your own post has the bin, someone else's does not; your own comment
  // has the x. The comment field appears only on the open post.
  /* Garden has the shape of a social network: a feed with the "For you"
     and "Your posts" tabs, the text that opens the post, the floating
     button to write. The number never appears: the author is an @handle. */
  viewGarden: {
    appCurrent: "garden",
    _with: ["app-garden", 'data-action="gardenHeart"', 'data-action="gardenFeed"',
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
  // Someone else's post: no bin, heart off.
  viewGardenOthers: {
    appCurrent: "garden", viewGarden: true, gardenFeed: true, gardenCanWrite: true, gardenEmpty: false,
    _with: ['data-action="gardenOpen"', "fa-regular fa-heart"],
    _without: ['data-action="gardenDelete"'],
    gardenSheets: [],
    gardenEntries: [
      { id: "2", author: "Rogue", handle: "@rogue", initial: "R", text: "Lavoro pulito.", when: "—",
        hearts: 0, on: false, mine: false, replies: 0 }
    ]
  },
  // The open post: the replies below, the x only on your own, and the field
  // to reply at the bottom.
  viewGardenOpen: {
    appCurrent: "garden", viewGarden: true, gardenOpen: true, gardenCanWrite: true,
    _with: ['data-action="gardenComment"', 'name="gardenComment"', 'data-comment="c1"',
           "In risposta a", "Ci vediamo dentro.", 'data-action="gardenOpen" data-id=""'],
    _without: ['data-comment="c2"', 'data-action="gardenWrite"'],
    gardenChars: 280,
    gardenPost: { id: "1", author: "EZ-8", handle: "@ez_8", initial: "E", text: "Stasera all'Atlantis.",
                  hearts: 3, on: false, mine: false, replies: 2, data: "08/08 01:12" },
    gardenHasReplies: true,
    gardenReplies: [
      { id: "c1", author: "Zero", handle: "@zero", initial: "Z", text: "Ci vediamo dentro.", when: "01:20", mine: true },
      { id: "c2", author: "Nix", handle: "@nix", initial: "N", text: "Quanto paga?", when: "01:22", mine: false }
    ]
  },
  // Writing: a screen of its own with the counter, and the button starts off.
  viewGardenWrite: {
    appCurrent: "garden", viewGarden: true, gardenWrite: true, gardenCanWrite: true,
    _with: ['name="text"', 'maxlength="280"', 'data-counter="garden"', 'data-needs-text="garden" disabled',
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
    _with: ["app-bangme", 'data-action="transferAmount"', 'data-action="bangSend"', "Invia 200 eb a Rogue",
           "data-transfer-amount", "agent-step done", "Sul conto ti restano", 'data-balance="4000"'],
    _without: ['data-action="transferNumber"'],
    viewBangme: true, eddies: 4000, eddiesKnown: true,
    transfer: { ask: false, recipients: [], empty: false,
      chosen: { name: "Rogue", initial: "R" }, amount: 200,
      amounts: [{ value: 50, label: "50", chosen: false }, { value: 200, label: "200", chosen: true }],
      ready: true, who: "Rogue", format: "CPRX.TransferSend", label: "Invia 200 eb a Rogue",
      left: 3800, balance: 4000, under: false }
  },
  // First step: the contacts to tap, "how much" off, no send button. The
  // hidden number stays only in data-number.
  viewBangmeToWho: {
    viewBangme: true, appCurrent: "bangme", eddies: 4000, eddiesKnown: true,
    _with: ['data-action="transferTo"', 'data-action="transferNumber"', "agent-step off"],
    _without: ['data-action="bangSend"', 'data-action="transferAmount"'],
    _forbidden: ["555-0666"],
    transfer: { ask: false, recipients: [
        { number: "555-0001", name: "Rogue", initial: "R", under: "555-0001" },
        { number: "555-0666", name: "???", initial: "?", under: "" }
      ], empty: false, chosen: null, amount: "", amounts: [], ready: false,
      who: "", format: "CPRX.TransferSend", label: "Scegli quanto", left: null, balance: 4000, under: false }
  },

  viewHustool: {
    appCurrent: "hustool", _with: ["app-hustool", 'data-action="husJob"', 'data-work="permitLine"',
      "agent-hus-outcome", "agent-hus-phrase"],
    viewHustool: true, husPay: 10, husMinutes: 30, husEmpty: false, husTotal: 20,
    husOffers: [
      { key: "permitLine", name: "Fare la fila all'ufficio permessi" },
      { key: "dog", name: "Portare fuori un cane cyber" },
      { key: "groceries", name: "Fare la spesa per un anziano" }
    ],
    husLast: { name: "Portare fuori un cane cyber", outcome: "Lavoretto concluso",
      phrase: "Fatto e pagato.", payText: "+10 eb", bad: false, trouble: false, when: "08/08 11:04" },
    husHistory: [
      { title: "Portare fuori un cane cyber", under: "Lavoretto concluso", when: "08/08 11:04", payText: "+10", bad: false, trouble: false },
      { title: "Lavoretto andato male", under: "", when: "07/08 09:00", payText: "0", bad: true, trouble: false }
    ]
  },
  /* Trouble: the outcome tints the box, and the master sees it in the console. */
  viewHustoolTrouble: {
    appCurrent: "hustool", viewHustool: true, husPay: 10, husMinutes: 30,
    _with: ["agent-hus-outcome  trouble"],
    husEmpty: false, husTotal: 10, husOffers: [],
    husLast: { name: "Consegnare un pacco", outcome: "Concluso, con dei guai", phrase: "Pagato, ma...",
      payText: "+10 eb", bad: false, trouble: true, when: "08/08 11:04" },
    husHistory: []
  },
  viewHustoolEmpty: {
    appCurrent: "hustool", viewHustool: true, husPay: 10, husMinutes: 30,
    _with: ['data-action="husJob"'], _without: ["agent-hus-outcome"],
    husEmpty: true, husTotal: 0, husHistory: [], husLast: null,
    husOffers: [{ key: "permitLine", name: "Fila" }]
  },
  viewRoachWaiting: {
    appCurrent: "roachrace", _with: ["app-roachrace", 'data-action="roachBet"', "data-roach-account", 'data-roach-how-many="0"', "data-roach-tot"],
    _without: ['data-action="roachOpen"', "disabled"],
    viewRoach: true, roachWaiting: true, roachCanBet: true, roachSeconds: 42,
    roachOpenFrom: "Zero", roachRows: [
      { index: 0, name: "Blattarella", color: "#ff5f9e", howMany: 7, mine: true, spot: 2, pos: "0.420" },
      { index: 1, name: "Glitch", color: "#ff7a1a", howMany: 4, mine: false, spot: 1, pos: "0.610" }
    ],
    roachTot: 4, roachPlayers: 1, roachHaveBetOn: true, roachMy: "Blattarella",
    roachRaces: 3, roachWon: 1, roachHasRanking: true,
    roachRanking: [{ name: "Zero", races: 3, won: 1, me: true }]
  },
  viewRoachClosed: {
    appCurrent: "roachrace", _with: ["disabled"],
    viewRoach: true, roachWaiting: true, roachCanBet: false, roachSeconds: 3,
    roachOpenFrom: "Zero", roachRows: [
      { index: 0, name: "Blattarella", color: "#ff5f9e", howMany: 7, mine: true, spot: 2, pos: "0.420" },
      { index: 1, name: "Glitch", color: "#ff7a1a", howMany: 4, mine: false, spot: 1, pos: "0.610" }
    ],
    roachTot: 4, roachPlayers: 1, roachHaveBetOn: false,
    roachRaces: 0, roachWon: 0, roachHasRanking: false, roachRanking: []
  },
  viewRoachRace: {
    appCurrent: "roachrace", _with: ['data-lane="0"', "--roach-pos: 0.420"],
    _without: ['data-action="roachOpen"', 'data-action="roachBet"'],
    viewRoach: true, roachRace: true, roachRows: [
      { index: 0, name: "Blattarella", color: "#ff5f9e", howMany: 7, mine: true, spot: 2, pos: "0.420" },
      { index: 1, name: "Glitch", color: "#ff7a1a", howMany: 4, mine: false, spot: 1, pos: "0.610" }
    ],
    roachHaveBetOn: true, roachMy: "Blattarella",
    roachRaces: 3, roachWon: 1, roachHasRanking: false, roachRanking: []
  },
  viewRoachFinished: {
    appCurrent: "roachrace", _with: ['data-action="roachOpen"', "agent-roach-incoming"],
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
    roachRaces: 3, roachWon: 1, roachHasRanking: false, roachRanking: []
  },
  viewRoachBlank: {
    appCurrent: "roachrace", _with: ['data-action="roachOpen"'],
    _without: ["data-roach-account", "data-lane"],
    viewRoach: true, roachNo: true, roachRaces: 0, roachWon: 0,
    roachHasRanking: false, roachRanking: []
  },
  viewWatchbox: {
    appCurrent: "watchbox", _with: ["app-watchbox", 'data-action="watchStart"'],
    viewWatchbox: true, watchInternal: false, watchSide: 20, watchDv: 13,
    watchMinutes: 5, watchRoom: "", watchEnabled: false, watch: null
  },
  viewWatchboxActive: {
    appCurrent: "watchbox", _with: ['data-action="watchTurnOff"', "agent-watch-map", "agent-watch-cell on",
      "agent-watch-alarm", "Passi nel corridoio"],
    _without: ['data-action="watchStart"'],
    viewWatchbox: true, watchInternal: false, watchSide: 20, watchDv: 13,
    watchMinutes: 5, watchRoom: "", watchEnabled: true,
    watch: { room: "Retro del bar", when: "08/08 01:12" },
    watchAlarms: [{ when: "08/08 03:40", note: "Passi nel corridoio" }],
    watchCells: Array.from({ length: 36 }, (_, i) => ({ on: i === 14 }))
  },
  /* On and with no alarms: the room is quiet, and it says so. */
  viewWatchboxQuiet: {
    appCurrent: "watchbox", _without: ["agent-watch-alarm", "agent-watch-cell on"],
    viewWatchbox: true, watchInternal: false, watchSide: 20, watchDv: 13,
    watchMinutes: 5, watchRoom: "", watchEnabled: true,
    watch: { room: "Retro del bar", when: "08/08 01:12" },
    watchAlarms: [], watchCells: [{ on: false }, { on: false }]
  },
  /* With an internal Agent WatchBox does not start: the button is not there at all. */
  viewWatchboxInternal: {
    appCurrent: "watchbox", _without: ['data-action="watchStart"'],
    viewWatchbox: true, watchInternal: true, watchSide: 20, watchDv: 13,
    watchMinutes: 5, watchRoom: "", watchEnabled: false, watch: null
  },
  viewBrainwasher: {
    appCurrent: "brainwasher", _with: ["app-brainwasher", 'data-action="bwSession"'],
    viewBrainwasher: true, bwDays: 7, bwDone: 4, bwPercent: 57,
    bwComplete: false, bwTodayDone: false, bwOutcome: null, bwFirst: false,
    bwSessions: [
      { number: 1, done: true, today: false },
      { number: 5, done: false, today: true },
      { number: 6, done: false, today: false }
    ]
  },
  viewBrainwasherComplete: {
    appCurrent: "brainwasher", _with: ['data-action="bwClose"'],
    _without: ['data-action="bwSession"'],
    viewBrainwasher: true, bwDays: 7, bwDone: 7, bwPercent: 100,
    bwComplete: true, bwTodayDone: true, bwOutcome: "first", bwFirst: true,
    bwSessions: [{ number: 1, done: true, today: false }]
  },
  /* Elflines with the rulebook's rules. Creation: nine STATs as dropdowns
     from 3 to 8 (no LUCK), skills from 0 to 6 with Magic off until the
     stone is bought, the two live counters. The sheet: four tabs, and no
     trace of the made-up version. */
  viewElflinesCreate: {
    appCurrent: "elflines",
    _with: ["data-elo-create", 'data-action="eloCreate"', 'name="eloName"', 'name="eloStat-int"',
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
  /* An account of the made-up version: no sheet, the notice and the button
     to recreate it. */
  viewElflinesOld: {
    appCurrent: "elflines", _with: ['data-action="eloNew"', "Account da rifare"],
    _without: ["agent-elo-stat", 'data-action="eloSheet"'],
    viewElflines: true, eloLinked: false, eloOld: true, eloRequirements: "visor"
  },
  viewElflinesEmpty: {
    appCurrent: "elflines", _with: ['data-action="eloNew"', "visor"],
    viewElflines: true, eloLinked: false, eloOld: false, eloRequirements: "visor"
  },
  viewElflines: {
    appCurrent: "elflines",
    _with: ["app-elflines", 'data-action="eloSheet"', 'data-sheet="magic"', "agent-elo-stat-entry",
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
  /* Going up at Rank 3 and below: one STAT, the others off if already at 10. */
  viewElflinesRankUpStat: {
    appCurrent: "elflines",
    _with: ['data-action="eloRankUp" data-stat="ref"', "disabled", "Al Rango 3"],
    _without: ['data-action="eloRankUpOpen">\n        <i class="fa-solid fa-arrow-up">', "data-elo-two"],
    viewElflines: true, eloLinked: true, eloInElf: true, canWrite: true,
    elo: { name: "Nyx", rank: 2, rankMax: 10, title: "", aims: "Bladedancer" },
    eloHp: { current: 40, max: 40 }, eloStat: [], eloSubscription: { included: true, text: "Compreso" },
    eloRankUp: { next: 3, stat: true, note: "note", titleInIncoming: true,
               entries: [{ key: "ref", code: "RIF", value: 8, possible: true },
                      { key: "dex", code: "DES", value: 10, possible: false }] }
  },
  /* From Rank 4: one x2 skill, or two normal ones ticked. */
  viewElflinesRankUpSkill: {
    appCurrent: "elflines",
    _with: ['data-action="eloRankUp" data-skill="bow"', "data-elo-two", 'name="eloTwo" value="perception"', "6→8"],
    _without: ["data-stat="],
    viewElflines: true, eloLinked: true, eloInElf: true, canWrite: true,
    elo: { name: "Nyx", rank: 4, rankMax: 10, title: "Bladedancer" },
    eloHp: { current: 40, max: 40 }, eloStat: [], eloSubscription: { included: true, text: "Compreso" },
    eloRankUp: { next: 5, stat: false, note: "note",
               double: [{ key: "bow", name: "Tiro con l'Arco", level: 6, after: 8 }],
               single: [{ key: "perception", name: "Percezione", level: 2, after: 4 }] }
  },
  viewElflinesSick: {
    appCurrent: "elflines", _with: ['data-action="eloHeal"', "sick", "Revive"],
    viewElflines: true, eloLinked: true, eloInElf: true, canWrite: true,
    elo: { name: "Bur", rank: 2, rankMax: 10, sickness: true },
    eloTax: "2.000",
    eloHp: { current: 25, max: 25 },
    eloStat: [{ key: "move", code: "MOV", value: 1, sick: true }],
    eloSubscription: { included: true, text: "Compreso" }
  },
  viewElflinesSkill: {
    appCurrent: "elflines", _with: ["agent-elo-skill-base", "Tiro con l", "×2", "agent-elo-fold"],
    viewElflines: true, eloLinked: true, eloInSkill: true, canWrite: true,
    elo: { name: "Daeric", rank: 4, rankMax: 10 },
    eloSkillUsed: [{ key: "bow", name: "Tiro con l'Arco", stat: "RIF", level: 8, base: 18, x2: true, grown: true }],
    eloSkillEmpty: [{ key: "navigation", name: "Pilotare", stat: "RIF", level: 0, base: 10 }]
  },
  viewElflinesBackpack: {
    appCurrent: "elflines",
    _with: ['data-action="eloBuy" data-key="bow"', 'data-action="eloTakeOff" data-key="arrow"',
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
  /* Attuned magic, in «evolve» mode: one «keep» per spell. */
  viewElflinesMagic: {
    appCurrent: "elflines",
    _with: ["Zazzowavinfizz", 'data-action="eloEvolve" data-key="miasmaWave"', "upgraded",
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
    appCurrent: "elflines", _with: ['data-action="eloAttune"', "Nessuna Pietra"],
    _without: ['data-action="eloEvolve"', 'data-action="eloCorrupted"'],
    viewElflines: true, eloLinked: true, eloInMagic: true, canWrite: true,
    elo: { name: "ElfYou", rank: 0, rankMax: 10 },
    eloMagic: { stones: 1, attunement: false, canAttune: true, price: 10, parcel: { howMany: 10, price: 80 } }
  },
  viewElflinesForm: {
    appCurrent: "elflines",
    _with: ['data-action="eloSave"', 'name="eloField"', 'value="Autumn Palace" selected', 'data-action="eloRemove"'],
    _without: ['name="eloStat-', 'name="eloAims"'],
    viewElflines: true, eloLinked: true, eloForm: true, eloHasTitle: true,
    eloName: "Daeric", eloElfline: "",
    eloFields: [{ value: "Elfhold", label: "Elfhold" }, { value: "Autumn Palace", label: "Autumn Palace", chosen: true }]
  },
  viewBigIaaa: {
    appCurrent: "bigiaaa",
    _with: ["app-bigiaaa", 'data-action="iaaaToggle"', "agent-iaaa-log", "Ricerca «afterlife»", "agent-entry off"],
    viewBigIaaa: true, iaaaOn: true, iaaaBonus: 3, iaaaBase: 2, iaaaBig: 3,
    iaaaTelemetry: [
      { icon: "i", text: "Ricerca «afterlife»", when: "08/08 21:04", off: false },
      { icon: "i", text: "Rubrica sincronizzata · 4 contatti", when: "", off: false },
      { icon: "i", text: "Posizione GPS · spenta", when: "", off: true }
    ]
  },
  /* Sentinel: the rulebook's two DVs, the nodes, the restart. */
  viewSentinel: {
    appCurrent: "sentinel",
    _with: ["app-sentinel", 'data-action="sentScan"', 'data-action="sentReboot"',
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
    sentHasLog: true
  },
  /* An internal Agent cannot be hacked with a Breacher: the perimeter is
     clean and there is no log yet. */
  viewSentinelClean: {
    appCurrent: "sentinel", viewSentinel: true,
    sentQuality: "high", sentQualityName: "Alta qualita'",
    sentDvRemote: 24, sentDvDirect: 21, sentQualityChoices: [],
    sentNodes: [{ name: "Questo Agent", meta: "Interno", safe: true, status: "Sicuro" }],
    sentClean: true, sentExposed: 0, sentReboot: "", sentMinutes: 5,
    sentLog: [], sentHasLog: false
  },
  /* Patch Pro: the drafts have the publish and delete buttons, the others do not. */
  /* Patch Pro: the studio. Dashboard with the four numbers, the two-series
     chart, the editor with the counter and the drafts with edit, bin and
     publish. */
  viewPatchpro: {
    appCurrent: "patchpro",
    _with: ["app-patchpro", 'data-action="patchSheet"', 'data-action="patchDraft"',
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
  // Resuming a draft: the editor brings it in and the button says "Update".
  viewPatchproEdit: {
    appCurrent: "patchpro", viewPatchpro: true, patchInDrafts: true, patchCanWrite: true,
    _with: ["Stai modificando una bozza", "Aggiorna", "Convoglio a Watson", "agent-studio-draft open"],
    patchSheets: [], patchNumbers: [], patchWeek: [], patchChars: 280,
    patchTextEditor: "Convoglio a Watson.", patchInEdit: true,
    patchList: [{ id: "1", text: "Convoglio a Watson.", when: "01:12", chars: 19, open: true }]
  },
  // Published, best and replies open the post in Garden.
  viewPatchproPublished: {
    appCurrent: "patchpro", viewPatchpro: true, patchInPublished: true, patchCanWrite: true,
    _with: ['data-action="patchOpenGarden" data-id="p1"', "agent-studio-stat"],
    _without: ['name="patchText"'],
    patchSheets: [], patchNumbers: [], patchWeek: [],
    patchList: [{ id: "p1", text: "Stasera.", when: "01:12", hearts: 4, replies: 2 }]
  },
  viewPatchproTop: {
    appCurrent: "patchpro", viewPatchpro: true, patchInTop: true, patchCanWrite: true,
    _with: ["agent-studio-seat", 'data-id="p1"', "width: 100%"],
    patchSheets: [], patchNumbers: [], patchWeek: [],
    patchList: [{ id: "p1", spot: 1, text: "Stasera.", hearts: 4, replies: 2, points: 6, pct: 100 }]
  },
  viewPatchproReplies: {
    appCurrent: "patchpro", viewPatchpro: true, patchInReplies: true, patchCanWrite: true,
    _with: ["Sul tuo post", "@rogue", 'data-action="patchOpenGarden"'],
    patchSheets: [], patchNumbers: [], patchWeek: [],
    patchList: [{ id: "p1", author: "Rogue", handle: "@rogue", initial: "R", tint: "red",
                    text: "Ci sto.", when: "01:30", onPost: "Stasera." }]
  },
  viewPatchproEmpty: {
    appCurrent: "patchpro", viewPatchpro: true, patchInReplies: true, patchCanWrite: true,
    _with: ["Nessuno ti ha ancora risposto."],
    _without: ['data-action="patchDraft"', 'data-action="patchPublish"'],
    patchSheets: [], patchNumbers: [], patchWeek: [], patchList: [], patchEmpty: true,
    patchEmptyText: "Nessuno ti ha ancora risposto."
  },
  /* Braindance: the library is the shared archive, and the App has not a
     single write button — as in the NCPD. The DV appears only when the
     shard has one. */
  viewBraindance: {
    appCurrent: "braindance",
    _with: ["app-braindance", 'data-action="bdPlay"', 'data-action="bdFilter"',
           'data-action="bdSkip"', 'data-action="bdChoose"', "agent-bd-wave"],
    _without: ['data-action="fileNew"', 'data-action="bdSave"', 'name="bdTitle"'],
    viewBraindance: true, bdEmpty: false, bdHasShard: true, bdCanWrite: true,
    bdTitle: "Notte all'Atlantis", bdAuthor: "EZ-8 · CONCERTO",
    bdCaption: "REGISTRAZIONE AUTORIZZATA", bdGenre: "Legale", bdGenreKey: "legal",
    bdIllegal: false, bdDuration: "4:00", bdWave: [40, 72, 55], bdDv: 0,
    bdNotice: "Registrazione autorizzata.", bdSeen: true,
    bdFilters: [{ key: "sight", label: "Vista", on: true },
               { key: "emotions", label: "Emozioni", on: false }],
    bdLibrary: [
      { id: "1", title: "Notte all'Atlantis", author: "EZ-8", meta: "Legale · 4′",
        genre: "legal", current: true, seen: true }
    ]
  },
  /* A shard with a threshold: the test row is there, and the row's red
     thread marks the black BD. */
  viewBraindanceBlack: {
    appCurrent: "braindance", viewBraindance: true,
    _with: ["VD 15", "agent-bd-notice illegal", "agent-dot"],
    bdEmpty: false, bdHasShard: true, bdCanWrite: true,
    bdTitle: "Ultimo respiro", bdAuthor: "SCROLLER · BD NERO", bdCaption: "SNUFF",
    bdGenre: "Illegale", bdGenreKey: "illegal", bdIllegal: true,
    bdDuration: "2:00", bdWave: [30, 90], bdDv: 15,
    bdNotice: "BD nero: rischio di danno neurale permanente.", bdSeen: false,
    bdFilters: [{ key: "touch", label: "Tatto", on: true }],
    bdLibrary: [
      { id: "2", title: "Ultimo respiro", author: "SCROLLER", meta: "Illegale · 2′",
        genre: "illegal", current: true, seen: false }
    ]
  },
  /* Empty library: no player, and the note that says who puts shards into
     circulation. The play button must not appear. */
  viewBraindanceEmpty: {
    appCurrent: "braindance", viewBraindance: true,
    _without: ['data-action="bdPlay"', 'data-action="bdFilter"'],
    bdEmpty: true, bdHasShard: false, bdCanWrite: true,
    bdWave: [], bdFilters: [], bdLibrary: []
  },
  /* The notification strip. It renders outside the views, like the dock and
     the status bar: any context turns it on, and a hidden number stays
     hidden here as everywhere. */
  viewBanner: {
    viewFortify: true, target: "", marking: null,
    _with: ['data-action="bannerOpen"', 'data-action="bannerClose"',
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
  // The NCPD App no longer writes: no write button, in no case, not even
  // for a GM. People are filed from the master's console.
  viewNcpd: {
    appCurrent: "ncpd", _with: ['app-ncpd'],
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
    appCurrent: "medscan", _with: ["app-medscan", 'data-action="medscanLevel"', "agent-step off"],
    _without: ['data-action="medscanRequest"'],
    dialled: "", eddies: 900, eddiesKnown: true, subscriber: false,
    levels: [
      { key: "ready", label: "Pronto soccorso", uses: "+1 a Pronto Soccorso.",
        price: 100, bonus: 1, hours: 1, tooMuchExpensive: false },
      { key: "surgery", label: "Chirurgia", uses: "+1 a Chirurgia.",
        price: 500, bonus: 1, hours: 4, tooMuchExpensive: true }
    ],
    consult: { label: "Pronto soccorso", uses: "+1 a Pronto Soccorso.",
                bonus: 1, for: "Zero", left: 45 }
  },
  // Level chosen, for another Agent not chosen yet: the contacts appear
  // under the two pills, the button is there but inactive.
  viewMedscanForOther: {
    viewMedscan: true, appCurrent: "medscan", eddies: 900, eddiesKnown: true, subscriber: false,
    _with: ['data-action="medscanFor"', 'data-action="transferTo"', 'data-action="medscanRequest"',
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
    viewMedscan: true, dialled: "", eddies: 0, eddiesKnown: true, subscriber: true,
    levels: [{ key: "ready", label: "Pronto soccorso", uses: "+1.",
                price: 0, bonus: 1, hours: 1, tooMuchExpensive: false }],
    consult: null
  },
  viewZiggurat: {
    appCurrent: "ziggurat", _with: ["app-ziggurat"],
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
    repPublic: true, repRange: "Il tuo nome gira da solo.",
    repScale: [
      { label: "Nessuno in particolare", from: 0, here: false },
      { label: "Ti conoscono in citta'", from: 5, here: true }
    ],
    repLog: [
      { text: "Reputation increased by 2 to 6", reason: "Ha tenuto testa a un Solo dei Maelstrom." }
    ],
    repHasLog: true,
    _with: ['app-reputation', 'agent-rep-step here']
  },
  /* A sheet without reputation: a notice, and nothing else. */
  viewReputationMute: {
    viewReputation: true, appCurrent: "reputation",
    labelApp: "StreetWire", iconApp: "i",
    repNote: false, repValue: null, repLevel: "", repPublic: false,
    repRange: "", repScale: [], repLog: [], repHasLog: false,
    _without: ['agent-rep-scale', 'agent-account-figure']
  },
  // The catalog is not ready yet: no counter, no goods, the bar.
  viewShopWaiting: {
    viewShop: true, appCurrent: "shop", eddiesKnown: true, eddies: 900,
    loading: { done: 12, totals: 60 },
    _with: ["data-catalog-bar", "data-catalog-done", "agent-shop-waiting"],
    _without: ['data-action="affordable"']
  },
  viewShopBench: {
    viewShop: true, appCurrent: "shop",
    _with: ['data-action="chooseCategory"'],
    _without: ['data-action="chooseSubcategory"'],
    categories: [
      { type: "gear", label: "Equipaggiamento", count: 120, active: false },
      { type: "cyberware", label: "Cyberware", count: 88, active: false }
    ],
    subcategories: [], hasUnder: false, categoryOpen: null, atCounter: true,
    underOpen: null, search: "", onlyAffordable: false,
    eddies: 100, eddiesKnown: true, howManyShown: 0, total: 0,
    articles: [], truncated: false, empty: false
  },
  viewShop: {
    appCurrent: "shop", _with: ["app-shop", "agent-crumb", "agent-article-photo", "agent-article-stock"],
    categories: [{ type: "gear", label: "Equip", count: 3, active: true }],
    subcategories: [{ value: "v", label: "V", count: 1, active: false }],
    hasUnder: true, categoryOpen: "Equip", atCounter: false, underOpen: "V",
    search: "", howManyShown: 1, total: 1,
    onlyAffordable: false, eddies: 100, eddiesKnown: true,
    articles: [{ uuid: "u", name: "N", image: "i.png", labelType: "T", source: "F",
                 availability: "D", priceText: "10 eb", tooMuchExpensive: false, purchasable: true }],
    truncated: true, empty: false
  },
  viewAppStore: {
    search: "", empty: false,
    bands: [{ key: "all", label: "Tutte", active: true }],
    appCurrent: "appstore", _with: ['app-appstore', "agent-store-default"],
    // Two rows without a button for two different reasons: built in and
    // provided by the company. The buy button stays only on the third.
    _without: ['data-key="corp"'],
    eddies: 100, eddiesKnown: true,
    catalog: [{ key: "ncpd", name: "NCPD", maker: "P", icon: "i", price: 500,
                 availability: "D", description: "d", owned: true, installed: false, tooMuchExpensive: false },
               { key: "garden", name: "Garden", maker: "Ziggurat", icon: "i", price: 0,
                 availability: "D", description: "d", owned: true, installed: true,
                 builtIn: true, free: true, tooMuchExpensive: false },
               // Corp Link stays in the catalog — that is where you read what it does —
               // but only the master has the button to download it.
               { key: "corp", name: "Corp Link", maker: "Corporate", icon: "i", price: 0,
                 availability: "D", description: "d", owned: false, installed: false,
                 onlyMaster: true, free: true, tooMuchExpensive: false }]
  },
  viewInstalled: {},
  /* The settings are a list of sections: the profile card at the top,
     three groups, the lock at the bottom. No field and no file picker:
     those live inside the sections. */
  viewSettings: {
    _with: ['data-action="settingsSection"', 'data-section="profile"', 'data-section="look"',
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
    _with: ['name="handle"', 'name="nameReal"', 'name="greeting"', 'data-action="savePreferences"',
           'data-section=""'],
    _without: ['data-action="home"'],
    ...setBase(), setSection: "profile", set_profile: true, setTitle: "Profilo"
  },
  /* The wallpaper is chosen from a closed list: no field to write a path
     in, no file picker. */
  viewSetLook: {
    _with: ['data-action="wallpaper"', 'data-wallpaper="arasaka"', 'data-action="chooseTheme"',
           'data-key="scanlines"', 'name="accent"'],
    _without: ['name="wallpaperPath"', "FilePicker", 'type="file"'],
    ...setBase(), setSection: "look", set_look: true, setTitle: "Aspetto"
  },
  viewSetSounds: {
    _with: ['data-action="settingsToggle"', 'data-key="sounds"', 'data-key="openOnCall"', "agent-set-toggle-note"],
    ...setBase(), setSection: "sounds", set_sounds: true, setTitle: "Suoni e notifiche"
  },
  /* Privacy: towards whom the number goes out hidden, all together. */
  viewSetPrivacy: {
    _with: ['data-action="settingsHide"', 'data-id="c1"', 'data-flag="gps"', 'data-action="regenerateNumber"'],
    ...setBase(), setSection: "privacy", set_privacy: true, setTitle: "Numero e privacy"
  },
  viewSetPrivacyEmpty: {
    _without: ['data-action="settingsHide"'],
    ...setBase(), setContacts: [], setHidden: 0,
    setSection: "privacy", set_privacy: true, setTitle: "Numero e privacy"
  },
  viewSetApp: {
    _with: ['data-action="uninstallApp"', 'data-key="medscan"', 'data-app="appstore"'],
    // The employer installs Corp Link: the employee does not remove it.
    _without: ['data-key="corp"'],
    ...setBase(), setSection: "app", set_app: true, setTitle: "App installate"
  },
  viewSetDevice: {
    _with: ["CR-0A1-B2C", 'data-flag="agentInternal"', "agent-set-bar"],
    ...setBase(), setSection: "device", set_device: true, setTitle: "Info dispositivo"
  },
  viewSetBackup: {
    _with: ['data-action="reset"', 'data-action="agentExport"', 'data-action="agentImport"'],
    _without: ['type="file"'],
    ...setBase(), setSection: "backup", set_backup: true, setTitle: "Backup e ripristino"
  },
  /* Without a chosen wallpaper the veil does not render: it is what keeps
     the home standing for tables that do not want a wallpaper. */
  viewHomeWithoutWallpaper: {
    viewHome: true, wallpaper: "", wallpaperVisible: false,
    _without: ["agent-wallpaper-veil"],
    dateLong: "MER 08 AGO", handle: "Zero", nameUnder: "Mara",
    counts: [], notifications: [], hasNotifications: false, notRead: 0,
    page: 0, pageDashboard: true, track: "translateX(0%)",
    pages: [{ index: 0, active: true }], app: [], installed: [], howManyApp: 0,
    numberSystem: "555-0142", archive: 0, archiveLimit: 300, archivePercent: 0,
    log: [], hasLog: false, device: []
  },
  /* Gigs: one card per job, with the filters and the status that tints. */
  viewJobs: {
    _with: ['data-action="filterGig"', "agent-gig-sheet", "status-progress"],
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
  /* A gig given by the master: it says who it is for and has no buttons to
     edit it — the master changes the status from the console. */
  viewJobsOfMaster: {
    _with: ["agent-gig-for team", "Per tutta la squadra", "agent-gig-for ", "Solo per te",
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
    _with: ['data-action="new"'],
    labelNew: "+ Nuova nota",
    _without: ['data-action="edit" data-id="2"'],
    empty: false,
    entries: [
      { id: "1", title: "T", subtitle: "s", body: "corpo lungo", when: "08 AGO",
        status: "progress", fromMaster: true, number: "555-0001", hidden: false },
      { id: "2", title: "???", subtitle: "", number: "555-0002", hidden: true }
    ]
  },
  // The notes: the list opens by tapping the card and carries the checkbox
  // count; open, the note is formatted and the boxes can be ticked.
  viewListNotes: {
    viewList: true, formatted: true, labelNew: "+ Nuova nota", empty: false,
    _with: ['data-action="notesOpen" data-id="n1"', "agent-note-account", "1/3", "openable"],
    entries: [{ id: "n1", title: "Spesa", body: "☐ kibble\n☑ munizioni", when: "08 AGO",
      checks: { done: 1, totals: 3 } }]
  },
  viewNote: {
    _with: ['data-action="notesClose"', 'data-action="notesCheck"', "<strong>due</strong>",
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
    viewNote: true, _with: ["agent-empty"],
    note: { id: "n2", title: "Vuota", when: "—", empty: true, html: "" }
  },
  viewFormNote: {
    viewForm: true, new: false,
    _with: ['rows="10"', "agent-field-help"],
    fields: [
      { key: "title", label: "Titolo", requested: true, value: "x", isText: true, options: [] },
      { key: "text", label: "Testo", isArea: true, rows: 10, help: "**grassetto**", value: "", options: [] }
    ]
  },
  viewForm: {
    new: true,
    fields: [
      { key: "name", label: "Nome", requested: true, value: "x", isText: true, options: [] },
      { key: "concealed", label: "Nascondi", isCheck: true, on: true, options: [] },
      { key: "status", label: "Stato", isSelect: true,
        options: [{ value: "a", label: "A", selected: true }] }
    ]
  }
};

/**
 * A hidden number may sit in a `data-number` — it is needed for routing —
 * but never in something the user reads. The attribute is removed from the
 * render and the number searched in what is left: if it turns up, it is text.
 */
function withoutRouting(html) {
  return html.replace(/data-number="[^"]*"/g, "");
}

/* The master's console has its own template: same rules, same round. */
const templateMaster = Handlebars.compile(
  fs.readFileSync(path.join(ROOT, "templates/console.hbs"), "utf8"));

const SESSION = ["table", "mail", "gigs", "bank", "hq", "time", "states", "arena", "session"];
const ARCHIVES = ["ncpd", "ziggurat", "corp", "braindance", "garden"];
const entries = (list, a) => list.map(c => ({ key: c, label: c, icon: "i", active: c === a }));
const sheets = (a) => [
  { title: "Al tavolo", sheets: entries(SESSION, a) },
  { title: "Archivi", sheets: entries(ARCHIVES, a) }
];

/* What lives outside the views — shell, status bar, header — reads only
   from here, as on the Agent. If it is missing, the console renders unbranded. */
const baseMaster = {
  appCurrent: "console",
  titleSheet: "Titolo della scheda",
  guideSheet: "A cosa serve questa linguetta."
};

// The master's NPCs: one active, and another that received something
// while the master was speaking as the first.
const NPCS = [
  { id: "p1", name: "Fixer", initial: "FI", number: "555-9000", active: true, new: 0, ring: false },
  { id: "p2", name: "Sgt. Ortega", initial: "SO", number: "555-9001", active: false, new: 2, ring: false }
];

const viewsMaster = {
  // The session summary: one who did something and one who did not, the
  // mail that reached the NPCs, and the things to settle with the button there.
  viewMasterSession: {
    groups: sheets("session"),
    _with: ['data-action="sessionCopy"', 'data-action="sessionNew"', 'data-row-id="s-1"',
           'data-sheet="bank"', "+400 eb", "agent-session-down", "REP +1", "Fixer"],
    start: "mar 15 dic, 20:31", duration: "2 h 05 min", gameFrom: "3 mar 2045", gameTo: "5 mar 2045",
    timePast: "2 giorni passati", newGigs: 1, post: 3, active: 1,
    people: [
      { id: "1", name: "Zero", enabled: true, open: true, deltaEddies: "+400", eddiesOn: true, deltaRep: "+1",
        income: 600, outgoing: 200, sms: { sent: 3, received: 4 }, mail: { sent: 0, received: 1 }, calls: 2,
        movements: [{ amount: "+600", income: true, reason: "Paga del lavoro" },
                    { amount: "-200", income: false, reason: "Medkit" }], othersMovements: 0 },
      { id: "2", name: "Nix", enabled: false, deltaEddies: null, sms: { sent: 0, received: 0 },
        mail: { sent: 0, received: 0 }, calls: 0, movements: [] }
    ],
    npc: [{ name: "Fixer", messages: 2, mail: 0, calls: 1 }], hasNpc: true,
    toDo: [{ sheet: "bank", icon: "i", text: "1 richieste di soldi ai PNG" }], hasToDo: true
  },
  viewMasterSessionEmpty: {
    viewMasterSession: true, withoutSession: true, groups: sheets("session"),
    _with: ['data-action="sessionNew"'], _without: ['data-action="sessionCopy"']
  },
  viewMasterBank: {
    // One colour only: the console shell stays `app-console` on the bank
    // too, and the branded header is gone.
    // It is not a phone: no status bar, no clock, no GM.
    _with: ['agent-console-guide', 'app-console', 'agent-console-side',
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
      id: "2", name: "Nix", number: "555-0200", eddies: 100, eddiesKnown: true,
      housingRow: "Conapt · 1500 eb/mese", corporate: false, open: false,
      lodgings: [], foods: []
    }]
  },
  /* The HQ from the console: points, one proposal that passes and one that
     does not (with why), one upgrade that can be boosted and one at max, who lives there. */
  viewMasterHq: {
    groups: sheets("hq"),
    _with: ['data-action="hqActivate"', 'data-action="hqPoints"', 'name="hqAmount"', 'data-amount="40"',
           'data-action="hqApprove"', 'data-action="hqDecline"', 'data-actor="a1"',
           'data-action="hqBuy" data-type="upgrade" data-key="morale"',
           'data-action="hqDowngrade"', 'data-action="hqRemove"', 'data-type="buy" data-key="studio"',
           'data-action="hqInHqMaster"', 'data-action="hqAccess"', 'data-action="hqSaveDate"',
           'name="hqBeds"', 'value="Mighty Manor"', "agent-overdue", "Alla squadra non bastano",
           "Postazione di Lavoro potenziata è andata persa", 'data-action="hqLeave"'],
    _without: ['data-type="upgrade" data-key="garage"'],
    hqEnabled: true, hqAccess: true, hqPoints: 80, cost: 40,
    hqName: "Mighty Manor", hqPlace: "Santo Domingo", hqDescription: "", hqNotes: "", hqBeds: 2,
    workstationMissed: true,
    proposals: [
      { id: "p1", actor: "a1", who: "Nix", what: "Costruire: Studio", lock: "" },
      { id: "p2", actor: "a2", who: "Zero", what: "Potenziare: Sostegno Morale", lock: "Alla squadra non bastano i PMQG." }
    ],
    hasProposals: true,
    built: [
      { key: "morale", name: "Sostegno Morale", note: "n", built: true, level: 3, max: 10,
        upgradable: true, hasBoosts: true, affordable: true },
      { key: "garage", name: "Autorimessa", note: "n", built: true, level: 1, max: 1,
        upgradable: false, hasBoosts: true, affordable: true }
    ],
    available: [{ key: "studio", name: "Studio", note: "n", built: false, affordable: true }],
    players: [{ id: "a1", name: "Nix", inHq: true, discount: 850 }, { id: "a2", name: "Zero", inHq: false, discount: 0 }],
    tableEmpty: false,
    log: [{ text: "+40 PMQG · prima missione", when: "01/08" }]
  },
  /* Off: only the switch and the row that says what happens. */
  viewMasterHqOff: {
    viewMasterHq: true, groups: sheets("hq"), hqEnabled: false,
    _with: ['data-action="hqActivate"', "il QG compare come App"],
    _without: ['data-action="hqPoints"', 'data-action="hqBuy"']
  },
  // Garden from the console: every post and every comment can be deleted,
  // and the signature is the one the master chose.
  viewMasterGarden: {
    groups: sheets("garden"), gardenEmpty: false, gardenSignature: "Redazione Garden",
    _with: ['data-action="gardenMPublish"', 'name="gardenSignature"', 'value="Redazione Garden"',
           'data-action="gardenMDelete"', 'data-action="gardenMDeleteComment"',
           'data-action="gardenMCommentOpen"', 'agent-console-your', 'name="gardenComment"',
           'data-action="gardenMComment"'],
    gardenEntries: [
      { id: "1", author: "EZ-8", text: "Stasera all'Atlantis.", when: "—", master: false, hearts: 2,
        comments: [{ id: "c1", author: "Fixer", text: "Occhi aperti.", when: "—", master: true }],
        hasComments: true, commentOpen: true },
      { id: "2", author: "Fixer", text: "Cerco un netrunner.", when: "—", master: true, hearts: 0,
        comments: [], hasComments: false, commentOpen: false }
    ]
  },
  viewMasterGardenEmpty: {
    viewMasterGarden: true, groups: sheets("garden"), gardenEmpty: true, gardenEntries: [],
    gardenSignature: "Fixer",
    _with: ['data-action="gardenMPublish"'],
    _without: ['data-action="gardenMDelete"']
  },
  // A Corporate: the master chooses the housing, but the company pays.
  viewMasterBankCorp: {
    viewMasterBank: true, groups: sheets("bank"), empty: false,
    _with: ['qualunque cosa scegli qui', 'agent-account-fold', 'value="conaptCorp" selected'],
    players: [{
      id: "2", name: "Suit", eddies: 10, eddiesKnown: true,
      housingRow: "Conapt corporativo · pagata dall'azienda", corporate: true,
      lodgings: [{ key: "conaptCorp", name: "Conapt corporativo", cost: 0, chosen: true }],
      foods: []
    }]
  },
  // Money requests to the master's NPCs: at the top of the Bank, with the
  // count next to the entry. Whoever no longer has a sheet can only be refused.
  viewMasterBankRequests: {
    viewMasterBank: true, empty: true, players: [],
    groups: sheets("bank").map(g => ({ ...g, sheets: g.sheets.map(v =>
      v.key === "bank" ? { ...v, count: 2 } : v) })),
    requests: [
      { id: "r1", name: "Zero", amount: 300, reason: "Munizioni", when: "21:04", payable: true,
        npc: "Sgt. Ortega" },
      { id: "r2", name: "555-0777", amount: 50, reason: "Senza causale", when: "12 ago", payable: false }
    ],
    _with: ['agent-console-count', 'data-action="requestPay" data-request="r1"',
           'data-action="requestDecline" data-request="r2"', "Munizioni", "agent-console-npc"],
    _without: ['data-action="requestPay" data-request="r2"']
  },
  // The empty table: the notice at the top, with the button to fill it.
  viewMasterBankTableEmpty: {
    viewMasterBank: true, groups: sheets("bank"), empty: true, players: [],
    noticeTable: true,
    _with: ['agent-console-notice', 'data-sheet="table"']
  },
  /* Housing and food: a rulebook row repriced (with the default price next
     to it) and a homebrew one, whose name can be edited and which can be removed. */
  viewMasterBankHousing: {
    viewMasterBank: true, groups: sheets("bank"), empty: true, players: [],
    _with: ['data-action="homeSaveEntry"', 'data-action="homeAdd"', 'name="nameNew"'],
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
  // The master's mail, screen 1: the list of conversations with the
  // new-message button at the top. No form, no ticks.
  viewMasterMail: {
    _with: ['data-action="consoleMailNew"', 'data-action="openThread"', 'data-action="consoleMailDelete"',
           'data-action="identityOpen"', "Parli come", "Messaggi · 1", "agent-dot", "Tu: ok"],
    _without: ['data-action="consoleMailSend"', 'name="textFree"', 'name="mdest-555-0142"',
             'name="nameFree"', 'data-action="mailSend"'],
    groups: sheets("mail"), name: "Fixer", number: "555-9000", configured: true,
    hasNpc: true, npcs: NPCS, modeMail: false, mailUnread: 0, smsNew: 1,
    mailListView: true, mailComposeView: false, mailThread: false,
    hasRecipients: true, recipients: [{ number: "555-0142", name: "Zero" }],
    hasThreads: true,
    threads: [{ key: "555-0142", group: false, name: "Zero", initial: "Z",
             preview: "Tu: ok", when: "21:04", new: true }],
    conversation: null
  },
  // Screen 2: the new message, in three written steps.
  viewMasterMailNew: {
    viewMasterMail: true,
    _with: ['name="mdest-555-0142"', 'name="target"', 'name="mailHowSend"',
           'value="group"', 'name="groupNameMaster"', 'name="textFree"',
           'data-action="mailNewSend"', 'data-action="mailList"', "agent-mail-step"],
    _without: ['data-action="openThread"', 'data-action="consoleMailSend"'],
    groups: sheets("mail"), name: "Fixer", number: "555-9000", configured: true,
    hasNpc: true, npcs: NPCS, modeMail: false, mailListView: false, mailComposeView: true, mailThread: false,
    hasRecipients: true, recipients: [{ number: "555-0142", name: "Zero" }],
    image: "photo.png", threads: [], hasThreads: false, conversation: null
  },
  // Screen 3: an open conversation — bubbles, reply, call.
  viewMasterMailThread: {
    viewMasterMail: true,
    _with: ['data-action="consoleMailSend"', 'data-action="mailList"', 'data-action="masterCall"',
           'data-thread-open="555-0142"', "ci sei?", "Chiamata ricevuta", "agent-bubble-call",
           'data-action="consoleMailDelete"', "Rispondi a Zero"],
    _without: ['name="mdest-555-0142"', 'name="mailHowSend"', 'data-action="openThread"',
             'name="target"'],
    groups: sheets("mail"), name: "Fixer", number: "555-9000", configured: true,
    hasNpc: true, npcs: NPCS, modeMail: false, mailListView: false, mailComposeView: false, mailThread: true,
    hasRecipients: true, recipients: [], image: "", threads: [], hasThreads: true,
    conversation: {
      key: "555-0142", group: false, name: "Zero", number: "555-0142", callable: true,
      membersText: "", empty: false,
      entries: [{ outgoing: false, call: true, sender: "", text: "Chiamata ricevuta", time: "21:00" },
             { outgoing: true, call: false, sender: "", text: "ci sei?", time: "21:04" }]
    }
  },
  // A money request in the master's thread: open, Pay and Refuse; closed,
  // a row that says so.
  viewMasterMailRequest: {
    viewMasterMail: true,
    _with: ['data-action="requestPay" data-request="r1"', 'data-action="requestDecline"',
           "Richiesta chiusa"],
    groups: sheets("mail"), name: "Fixer", number: "555-9000", configured: true,
    hasNpc: true, npcs: NPCS, modeMail: false, mailListView: false, mailComposeView: false, mailThread: true,
    hasRecipients: true, recipients: [], image: "", threads: [], hasThreads: true,
    conversation: {
      key: "555-0142", group: false, name: "Zero", number: "555-0142", callable: true,
      membersText: "", empty: false,
      entries: [{ outgoing: false, call: false, sender: "", text: "Ti chiedo 50 eb — birra", time: "20:00",
               request: { id: "r0", amount: 50, open: false } },
             { outgoing: false, call: false, sender: "", text: "Ti chiedo 300 eb — munizioni", time: "21:04",
               request: { id: "r1", amount: 300, open: true } }]
    }
  },
  // The master's group thread: the members row, who speaks, and no button
  // to call — you call one person, not six.
  viewMasterMailGroup: {
    _with: ['agent-group-members', 'agent-bubble-sender', 'data-thread-open="g:abc123"'],
    _without: ['data-action="masterCall"'],
    viewMasterMail: true,
    groups: sheets("mail"), name: "Fixer", number: "555-9000", configured: true,
    hasNpc: true, npcs: NPCS, modeMail: false, mailListView: false, mailComposeView: false, mailThread: true,
    hasRecipients: true, recipients: [], image: "", threads: [], hasThreads: true,
    conversation: {
      key: "g:abc123", group: true, name: "La banda", number: "", callable: false,
      membersText: "Fixer, Zero, Rogue", empty: false,
      entries: [{ outgoing: false, sender: "Rogue", text: "si parte", time: "21:04" }]
    }
  },
  // Without an NPC: only the form to create one, and nothing else.
  viewMasterMailOff: {
    viewMasterMail: true, groups: sheets("mail"), name: "", number: "",
    configured: false, hasNpc: false, npcs: [], threads: [], hasThreads: false, conversation: null,
    identityForm: { new: true, name: "", number: "555-4321", cancelable: false },
    recipients: [], hasRecipients: false,
    _with: ['name="nameFree"', 'data-action="saveIdentity"', 'data-action="regenerateIdentity"',
           'value="555-4321"', "Nuovo PNG"],
    _without: ['data-action="mailMode"', 'data-action="consoleMailNew"', 'data-action="identityOpen"',
             'data-action="identityRemove"', 'data-action="identityChoose"', "Annulla"]
  },
  // Several NPCs: one card each, the active one lit, the dot on the one
  // that received something, and the handset on the one ringing.
  viewMasterMailNpc: {
    viewMasterMail: true, groups: sheets("mail"), name: "Fixer", number: "555-9000",
    configured: true, hasNpc: true, modeMail: false, smsNew: 0, mailUnread: 0,
    npcs: [NPCS[0], { ...NPCS[1], ring: true }],
    mailListView: true, threads: [], hasThreads: false, conversation: null,
    recipients: [], hasRecipients: false,
    _with: ['data-action="identityChoose" data-id="p1"', 'data-action="identityChoose" data-id="p2"',
           "Sgt. Ortega", "agent-npc-entry choice", "agent-dot", "fa-phone-volume",
           'data-action="identityNew"', 'data-action="identityOpen"', "Parli come"],
    _without: ['name="nameFree"']
  },
  // The form of an NPC that already exists: its own name and number, and it can be deleted.
  viewMasterMailNpcEdit: {
    viewMasterMail: true, groups: sheets("mail"), name: "Fixer", number: "555-9000",
    configured: true, hasNpc: true, npcs: NPCS, modeMail: false,
    identityForm: { new: false, name: "Fixer", number: "555-9000", cancelable: true },
    mailListView: true, threads: [], hasThreads: false, conversation: null,
    recipients: [], hasRecipients: false,
    _with: ['name="nameFree" value="Fixer"', 'value="555-9000"', 'data-action="identityRemove"',
           "Nome e numero del PNG", 'data-action="identityOpen">Annulla'],
    _without: ["agent-npc-edit"]
  },
  // The Mail tab: the new mail has a screen of its own.
  viewMasterMailWrite: {
    viewMasterMail: true, modeMail: true, mailUnread: 1,
    _with: ['data-action="mailSend"', 'name="mailSignature"', 'name="mailSubject"', 'name="mailText"',
           'name="mdest-555-0142"', "Mail · 1", 'data-action="mailClose"'],
    _without: ['data-action="consoleMailSend"', 'data-action="mailNewSend"', 'name="textFree"',
             'data-action="mailOpen"'],
    groups: sheets("mail"), name: "Fixer", number: "555-9000", configured: true,
    hasRecipients: true, recipients: [{ number: "555-0142", name: "Zero" }],
    mailOpen: null, mailWrite: true, mailAnswer: null,
    mailSubject: "", mailSignature: "Arasaka · Risorse Umane",
    mailList: [{ idEntry: "m1", outgoing: false, who: "Zero", subject: "Offerta",
                   when: "08/08 01:12", new: true, open: false }],
    hasMail: true
  },
  viewMasterMailList: {
    viewMasterMail: true, modeMail: true, mailUnread: 1,
    _with: ['data-action="mailNew"', 'data-action="mailOpen"', "agent-dot", "Offerta"],
    _without: ['data-action="mailSend"'],
    groups: sheets("mail"), name: "Fixer", number: "555-9000", configured: true,
    mailOpen: null, mailWrite: false,
    mailList: [{ idEntry: "m1", outgoing: false, who: "Zero", subject: "Offerta",
                   when: "08/08 01:12", new: true }],
    hasMail: true
  },
  // An open mail in the console: who, to whom, text and the buttons.
  viewMasterMailOpen: {
    viewMasterMail: true, modeMail: true, mailUnread: 0,
    _with: ['data-action="mailAnswer"', 'data-action="mailDelete"', 'data-action="mailClose"',
           "Ci sto."],
    _without: ['data-action="mailSend"', 'data-action="mailOpen"'],
    groups: sheets("mail"), name: "Fixer", number: "555-9000", configured: true,
    mailOpen: { idEntry: "m1", outgoing: false, subject: "Offerta", from: "Zero", to: "Fixer",
                  text: "Ci sto.", when: "08/08 01:12" },
    mailWrite: false, mailList: [], hasMail: true
  },
  viewMasterMailEmpty: {
    viewMasterMail: true, modeMail: true, mailUnread: 0,
    _with: ['data-action="mailNew"', "Nessuna mail."],
    groups: sheets("mail"), name: "Fixer", number: "555-9000", configured: true,
    mailOpen: null, mailWrite: false, mailList: [], hasMail: false
  },
  // The call to an NPC: the strip sits above any tab.
  viewMasterCallInIncoming: {
    viewMasterGarden: true, groups: sheets("garden"), entries: [], empty: true, gardenSignature: "F",
    call: { inIncoming: true, inLine: false, calling: false, name: "Zero", duration: "00:00",
                npc: "Sgt. Ortega" },
    _with: ['data-action="masterAnswer"', 'data-action="masterHangUp"', "Ti sta chiamando", "Zero",
           "agent-console-call-npc"],
    _without: ["data-duration-master"]
  },
  viewMasterCallInLine: {
    viewMasterGarden: true, groups: sheets("garden"), entries: [], empty: true, gardenSignature: "F",
    call: { inIncoming: false, inLine: true, calling: false, name: "Zero", duration: "01:12", npc: "" },
    _with: ['data-action="masterHangUp"', "data-duration-master", "01:12", "Riaggancia"],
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
  /* The company board: list of notices and the table's badges. */
  /* The badge is assigned from here, and the App installed from here: the
     player's phone has no button that does either. */
  viewMasterCorp: {
    groups: sheets("corp"), empty: false, sheet: null,
    _with: ['data-action="corpSuspend"', 'data-action="corpNoticeRemove"',
           'data-action="corpAssign"', 'data-action="corpApp"', 'name="corpWhich"'],
    entries: [{ id: "1", title: "Protocollo di sicurezza", row: "Bacheca · Arasaka · OBBLIGO · 12/08" }],
    badge: [{
      actor: "a1", name: "Zero", corp: "Arasaka", hasCorp: true, number: "774-A",
      enabled: true, hasApp: true, nameFree: "",
      corporations: [{ key: "", name: "Nessuna Corporazione", choice: false },
                     { key: "arasaka", name: "Arasaka", choice: true }],
      levels: [{ value: 1, chosen: false }, { value: 2, chosen: true }]
    }],
    hasBadge: true
  },
  /* Whoever has no badge is listed all the same: that is where they get it.
     Without a Corporation there is nothing to suspend. */
  viewMasterCorpWithoutBadge: {
    viewMasterCorp: true, groups: sheets("corp"), empty: true, entries: [], sheet: null,
    _with: ['data-action="corpAssign"', 'data-action="corpApp"'],
    _without: ['data-action="corpSuspend"'],
    badge: [{
      actor: "a2", name: "Riffstorm", corp: "", hasCorp: false, number: "112-C",
      enabled: true, hasApp: false, nameFree: "",
      corporations: [{ key: "", name: "Nessuna Corporazione", choice: true }],
      levels: [{ value: 2, chosen: false }]
    }],
    hasBadge: true
  },
  viewMasterCorpEdit: {
    viewMasterCorp: true, groups: sheets("corp"), empty: false, entries: [],
    badge: [], hasBadge: false,
    _with: ['name="corpTitle"', 'name="corpRecipient"', 'name="corpType"',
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
  /* The shard library: written only from here, like the records and the
     City Database. */
  viewMasterBd: {
    groups: sheets("braindance"), empty: false, sheet: null,
    _with: ['data-action="fileNew"', 'data-action="bdRemove"',
           'data-action="fileOpen"'],
    _without: ['name="bdTitle"'],
    entries: [{ id: "1", title: "Ultimo respiro", row: "Illegale · 2′ · VD 15 · A chiunque · SCROLLER" }]
  },
  viewMasterBdEdit: {
    viewMasterBd: true, groups: sheets("braindance"), empty: false, entries: [],
    _with: ['name="bdTitle"', 'name="bdAuthor"', 'name="bdGenre"',
           'name="bdRecipient"', 'name="bdDuration"', 'name="bdDv"',
           'name="bdCaption"', 'name="bdText"', 'data-action="bdSave"'],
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
    _with: ['data-action="fileNew"'],
    _without: ['data-action="bdRemove"']
  },
  viewMasterArena: {
    groups: sheets("arena"), empty: false, damage: "2d6",
    rows: [
      { id: "1", name: "Zero", gladiator: "Ronin", hasGladiator: true,
        destroyed: true, duels: 4, won: 3, lost: 1 },
      { id: "2", name: "Rogue", gladiator: "", hasGladiator: false,
        destroyed: false, duels: 0, won: 0, lost: 0 }
    ]
  },
  // The calendar: the month grid, the day tapped and its events.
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
    dayLong: "martedi' 3 gennaio", hasEventsDay: true,
    eventsDay: [{ id: "1", title: "Consegna a Watson", text: "il furgone" },
                   { id: "2", title: "Retata", text: "", private: true }],
    queue: [{ actor: "a1", id: "d1", name: "Zero", week: 1,
             label: "Officina", icon: "i", note: "ripara la moto" }],
    queueEmpty: false,
    _with: ['data-action="timeAdvance"', 'data-action="timeMonth"',
           'data-action="timeSet"', 'name="timeDay"', 'name="timeHour"',
           'data-action="dtClose"', 'name="dtOutcome-d1"',
           'data-action="calDay" data-day="2045-01-03"', 'agent-cal-dot',
           'data-action="calMonth"', 'Consegna a Watson', 'data-action="fileNew"',
           'fa-lock', 'Solo tu', 'Visibile al tavolo'],
    _without: ['name="calTitle"']
  },
  // A day without events: it says so, and the button to add one stays.
  viewMasterTimeDayEmpty: {
    viewMasterTime: true, groups: sheets("time"), dateLong: "d", timeOfWorld: "00:00",
    weekNumber: 1, monthsAuto: true, dayTime: "2045-01-01", hourTime: "00:00",
    jumps: [], queue: [], queueEmpty: true, cells: [], initials: [], backToday: true,
    hasEventsDay: false, eventsDay: [], dayLong: "g",
    _with: ['data-action="fileNew"', 'data-month="0"']
  },
  viewMasterTimeEvent: {
    viewMasterTime: true, groups: sheets("time"), dateLong: "d", timeOfWorld: "00:00",
    weekNumber: 1, monthsAuto: false, contactsEmpty: true,
    dayTime: "2045-01-01", hourTime: "00:00",
    jumps: [], queue: [], queueEmpty: true, cells: [], initials: [],
    sheet: { new: true, id: "", title: "", day: "2045-01-03", text: "", private: true },
    // A new event is born private: the dropdown starts on "Only me".
    _with: ['name="calTitle"', 'value="2045-01-03"', 'data-action="calSave"',
           'name="calVisibility"', 'value="private" selected'],
    _without: ['data-action="calRemove"', 'data-action="fileNew"']
  },
  /* The master's gigs: a list with the status dropdown on every row, and
     the form in three steps with "for whom" first. */
  viewMasterGigs: {
    viewMasterGigs: true, groups: sheets("gigs"),
    _with: ['data-action="fileNew"', 'data-gig-status="g1"', 'data-action="gigFilter"',
           "Tutto il tavolo", "Nix", "status-progress"],
    _without: ['name="gigTitle"'],
    gigFilters: [{ key: "open", label: "Attivi", active: true }],
    hasGigs: true,
    gigs: [
      { id: "g1", title: "La retata", status: "progress", forAll: true, forName: "Tutto il tavolo",
        client: "Rogue", reward: "500 eb",
        states: [{ value: "proposed", label: "Proposto" }, { value: "progress", label: "In corso", chosen: true }] },
      { id: "g2", title: "Il debito", status: "proposed", forAll: false, forName: "Nix", states: [] }
    ]
  },
  viewMasterGigsEmpty: {
    viewMasterGigs: true, groups: sheets("gigs"), tableEmpty: true,
    _with: ['data-action="fileNew"', "Il tavolo è vuoto"],
    gigFilters: [], gigs: [], hasGigs: false
  },
  viewMasterGigsForm: {
    viewMasterGigs: true, groups: sheets("gigs"),
    _with: ['name="gigFor"', '<option value="*" selected>', 'value="a1"', 'name="gigTitle"',
           'name="gigReward"', 'name="gigStatus"', 'data-action="gigSave"', "Assegna"],
    _without: ['data-action="gigRemove"', 'data-gig-status='],
    sheet: { new: true, forAll: true, title: "", client: "", details: "", reward: "",
              people: [{ value: "a1", name: "Nix", chosen: false }],
              states: [{ value: "proposed", label: "Proposto", chosen: true }] }
  },
  viewMasterGigsEdit: {
    viewMasterGigs: true, groups: sheets("gigs"),
    _with: ['value="a1" selected', 'data-action="gigRemove"', 'value="Il debito"'],
    sheet: { new: false, id: "g2", forAll: false, title: "Il debito", client: "", details: "",
              reward: 200, people: [{ value: "a1", name: "Nix", chosen: true }], states: [] }
  },
  viewMasterStates: {
    groups: sheets("states"), empty: false,
    _with: ['data-action="revokeStatus"', 'data-flag="medscan"', 'data-id="1"'],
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
  /* WatchBox is triggered from here, and HusTool trouble is closed. */
  viewMasterStatesDlc: {
    viewMasterStates: true, groups: sheets("states"), empty: false,
    _with: ['data-action="watchTrigger"', 'name="watchNote-3"', 'data-action="husHandled"', 'data-entry="v1"'],
    rows: [{
      id: "3", name: "Nix",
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
      // A sheet without readable reputation: no buttons, only the notice.
      { id: "2", name: "Rogue", number: "555-0001", repNote: false, rep: null, repLevel: "" }
    ],
    candidates: [{ id: "3", name: "Nix", number: "555-0002" }],
    _with: ['data-action="repMove"', 'data-how-much="-1"', 'name="repReason-1"'],
    _without: ['name="repReason-2"']
  }
};

let errors = 0;

/*
 * The snapshots: the HTML of every case, saved in test/snapshots/. They are
 * the refactor's reference — a correct move does not change a comma of the
 * render. `node check.cjs --snapshot` rewrites them; without it, every case
 * is compared with its own and a difference fails the test.
 * Line endings do not count: Foundry does not see them, and on Windows an
 * editor changes them without asking.
 */
const SNAPSHOTS = path.join(ROOT, "test/snapshots");
const SNAPSHOT = process.argv.includes("--snapshot");
if (SNAPSHOT) fs.mkdirSync(SNAPSHOTS, { recursive: true });

function compareSnapshot(name, html) {
  const file = path.join(SNAPSHOTS, `${name}.html`);
  if (SNAPSHOT) {
    fs.writeFileSync(file, html);
    return;
  }
  if (!fs.existsSync(file)) {
    throw new Error("missing snapshot: run `node check.cjs --snapshot`");
  }
  const waiting = fs.readFileSync(file, "utf8").replace(/\r\n/g, "\n");
  if (waiting === html.replace(/\r\n/g, "\n")) return;
  const a = waiting.split("\n"), b = html.split("\n");
  let row = 0;
  while (row < a.length && a[row] === b[row]) row += 1;
  throw new Error(`differs from the snapshot at line ${row + 1}:\n` +
    `      before: ${(a[row] ?? "<end>").trim().slice(0, 120)}\n` +
    `      now:    ${(b[row] ?? "<end>").trim().slice(0, 120)}`);
}

for (const [name, data] of Object.entries(viewsMaster)) {
  try {
    const { _without = [], _with = [], ...context } = data;
    const html = templateMaster({ ...baseMaster, [name]: true, ...context });
    if (!html.includes("agent-console")) throw new Error("empty render");
    // The brand sits on the shell: if someone removes `app-{{appCurrent}}`
    // from the console, every case breaks at once.
    if (!/agent-console app-\w+/.test(html)) throw new Error("shell without brand");
    for (const piece of _without) {
      if (html.includes(piece)) throw new Error(`present but should not be: ${piece}`);
    }
    for (const piece of _with) {
      if (!html.includes(piece)) throw new Error(`missing from the render: ${piece}`);
    }
    compareSnapshot(name, html);
    console.log(`ok   ${name}`);
  } catch (error) {
    errors += 1;
    console.log(`BROKEN ${name}: ${error.message}`);
  }
}

for (const [name, data] of Object.entries(views)) {
  try {
    const { _forbidden = [], _without = [], _with = [], ...context } = data;
    const html = template({ ...base, [name]: true, ...context });
    if (!html.includes("agent-shell")) throw new Error("empty render");

    const readable = withoutRouting(html);
    for (const number of _forbidden) {
      if (readable.includes(number)) throw new Error(`hidden number rendered: ${number}`);
    }
    for (const piece of _without) {
      if (html.includes(piece)) throw new Error(`present but should not be: ${piece}`);
    }
    for (const piece of _with) {
      if (!html.includes(piece)) throw new Error(`missing from the render: ${piece}`);
    }

    compareSnapshot(name, html);
    console.log(`ok   ${name}`);
  } catch (error) {
    errors += 1;
    console.log(`BROKEN ${name}: ${error.message}`);
  }
}

// The smallest text in the style sheet. Below 10 pixels (0.625rem) it
// cannot be read on a normal monitor, and on a Mac's Retina screen it
// looks sharp all the same: that is why it is checked here and not by eye.
// The letters under the keypad digits are decoration and stay smaller on
// purpose.
// The style sheet is split into several files, and Foundry loads them in
// manifest order: the order is the cascade. The names carry a number in
// front for this reason, and the manifest must list them all, in that order.
const SHEETS = JSON.parse(fs.readFileSync(path.join(ROOT, "module.json"), "utf8")).styles;
{
  const onDisk = fs.readdirSync(path.join(ROOT, "styles"))
    .filter(f => f.endsWith(".css")).sort().map(f => `styles/${f}`);
  if (JSON.stringify(SHEETS) !== JSON.stringify(onDisk)) {
    errors += 1;
    console.log(`BROKEN the manifest's stylesheets: ${JSON.stringify(SHEETS)} against ${JSON.stringify(onDisk)}`);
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
    console.log(`BROKEN tiny text: ${dim[1]}rem in ${m[1].trim().split("\n").pop()}`);
  }
}

// What publishing asks of the module (README, "Legal"). R. Talsorian's
// Homebrew Content Policy wants its disclaimer wherever the module is
// offered, and the game's name only in a descriptive subtitle, never as the
// title. The fonts are shipped, not fetched: a call to Google Fonts from
// every player's browser was the module's only network request, and in the
// EU it is a privacy problem of its own.
{
  const DISCLAIMER = "is unofficial content provided under the Homebrew Content Policy of R. Talsorian Games and is not approved or endorsed by RTG. This content references materials that are the property of R. Talsorian Games and its licensees.";
  const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, "module.json"), "utf8"));
  const readme = fs.readFileSync(path.join(ROOT, "README.md"), "utf8").replace(/\s+/g, " ");
  if (!manifest.description.includes(DISCLAIMER)) {
    errors += 1;
    console.log("BROKEN module.json's description lacks R. Talsorian's disclaimer");
  }
  if (!readme.includes(DISCLAIMER)) {
    errors += 1;
    console.log("BROKEN README.md lacks R. Talsorian's disclaimer");
  }
  if (!/^[^:]+: .* for use with Cyberpunk RED$/.test(manifest.title) || /cyberpunk/i.test(manifest.title.split(":")[0])) {
    errors += 1;
    console.log(`BROKEN module.json's title uses the game's name outside a descriptive subtitle: ${manifest.title}`);
  }
  if (!fs.existsSync(path.join(ROOT, "LICENSE"))) {
    errors += 1;
    console.log("BROKEN there is no LICENSE");
  }
  for (const f of SHEETS) {
    const text = fs.readFileSync(path.join(ROOT, f), "utf8");
    if (/@import|url\(\s*["']?(https?:)?\/\//i.test(text)) {
      errors += 1;
      console.log(`BROKEN ${f} loads something from the network`);
    }
    for (const m of text.matchAll(/url\(\s*["']?(\.\.\/[^"')]+)/g)) {
      if (!fs.existsSync(path.join(ROOT, "styles", m[1]))) {
        errors += 1;
        console.log(`BROKEN ${f} points at ${m[1]}, which is not there`);
      }
    }
  }
}

// The style sheet classes nobody uses any more. In 0.19.1 there were
// thirty-eight, left over from redone screens: they carried rules nobody
// read and that confused whoever looked for the right one. It counts only
// the `agent-` classes, which are never built from pieces: `app-`, `theme-`,
// `genre-` and the others are born from a name (`app-{{key}}`) and cannot
// be searched this way.
{
  const sheet = sheetInteger()
    .replace(/\/\*[\s\S]*?\*\//g, "");
  // Subfolders too: the window views live in scripts/phone/ and scripts/console/.
  const all = (folder, extension) => fs.readdirSync(path.join(ROOT, folder), { recursive: true })
    .filter(f => f.endsWith(extension)).map(f => path.join(ROOT, folder, f));
  const sources = [...all("templates", ".hbs"), ...all("scripts", ".js")]
    .map(f => fs.readFileSync(f, "utf8")).join("\n");
  const classes = new Set([...sheet.matchAll(/\.(agent-[\w-]+)/g)].map(m => m[1]));
  for (const kind of [...classes].sort()) {
    if (sources.includes(kind)) continue;
    errors += 1;
    console.log(`BROKEN class never used: .${kind}`);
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
    console.log(`BROKEN the template reads ${name}, which no script produces`);
  }
}

// Phase 2: the motion setting. Every animation obeys one class on the
// window's root (`motion-full`, `motion-reduced`, `motion-off`), set from
// the client setting and the OS preference: the stylesheet has no
// `prefers-reduced-motion` block of its own for the window any more.
{
  for (const lang of ["it", "en"]) {
    const texts = JSON.parse(fs.readFileSync(path.join(ROOT, `lang/${lang}.json`), "utf8"));
    for (const key of ["SettingAnimations", "SettingAnimationsNote", "AnimationsFull", "AnimationsReduced", "AnimationsOff"]) {
      if (!texts[`CPRX.${key}`]) {
        errors += 1;
        console.log(`BROKEN lang/${lang}.json lacks CPRX.${key}`);
      }
    }
  }
  const access = fs.readFileSync(path.join(ROOT, "styles/10-accessibility.css"), "utf8");
  const off = /\.cprx-agent\.motion-off[^{]*\{[^}]*animation:\s*none\s*!important;[^}]*transition:\s*none\s*!important;/;
  if (!off.test(access)) {
    errors += 1;
    console.log("BROKEN 10-accessibility.css: .cprx-agent.motion-off does not stop every animation and transition");
  }
  // The window's root keeps Foundry's own transitions: `close()` and
  // `minimize()` wait for them, and without them they wait a second.
  if (/\.cprx-agent\.motion-off\s*[,{]/.test(access)) {
    errors += 1;
    console.log("BROKEN 10-accessibility.css: the off rule hits the window's root, and Foundry's close and minimize wait for its transitions");
  }
  // Without its animation the unlock flash is a solid accent layer: in
  // reduced and off it must not show at all.
  if (!/\.cprx-agent:is\(\.motion-reduced, \.motion-off\)\.in-unlock \.agent-shell::after\s*\{\s*display:\s*none;/.test(access)) {
    errors += 1;
    console.log("BROKEN 10-accessibility.css: in reduced and off the unlock flash still covers the screen");
  }
  if (!/\.cprx-agent\.motion-reduced[^{]*\{[^}]*animation:\s*none\s*!important;/.test(access)) {
    errors += 1;
    console.log("BROKEN 10-accessibility.css: .cprx-agent.motion-reduced does not stop the animations");
  }
  for (const m of access.matchAll(/@media\s*\(prefers-reduced-motion[^{]*\{([\s\S]*?)\n\}/g)) {
    if (/(^|[\s,])\.cprx-agent/.test(m[1])) {
      errors += 1;
      console.log("BROKEN 10-accessibility.css: the window still has a prefers-reduced-motion block; the motion classes decide");
    }
  }
  const boot = fs.readFileSync(path.join(ROOT, "scripts/agent.js"), "utf8");
  if (!/register\(MODULE, "animations", \{[\s\S]*?default: "system"/.test(boot)) {
    errors += 1;
    console.log("BROKEN agent.js does not register the \"animations\" setting with default \"system\"");
  }
  for (const file of ["scripts/phone.js", "scripts/console.js"]) {
    if (!/applyMotionTo\(this\.element\)/.test(fs.readFileSync(path.join(ROOT, file), "utf8"))) {
      errors += 1;
      console.log(`BROKEN ${file} does not apply the motion class in _onRender`);
    }
  }
}

// Phase 2: what may move. Only `transform` and `opacity` animate; a
// transition may also ease a colour (the plan allows colour changes on
// hover). Nothing lasts more than 300 ms, except the ambient loops and the
// boot splash, which obey the motion setting. No hover lifts: a hover is a
// colour change.
{
  const AMBIENT = ["agent-pulse", "agent-sweep", "agent-leave", "agent-charge",
    "cprx-watch-flash", "cprx-ring-console", "agent-call-pulse"];
  const TRANSITIONABLE = new Set(["transform", "opacity", "color", "background", "background-color",
    "border-color", "box-shadow", "filter", "none"]);
  const ms = (text) => [...text.matchAll(/(\d*\.?\d+)(ms|s)\b/g)]
    .map(m => Number(m[1]) * (m[2] === "s" ? 1000 : 1));
  const styleSheets = SHEETS.map(file => ({
    file, text: fs.readFileSync(path.join(ROOT, file), "utf8").replace(/\/\*[\s\S]*?\*\//g, c => c.replace(/[^\n]/g, " "))
  }));
  const lineOf = (text, index) => text.slice(0, index).split("\n").length;
  const broken = (file, line, what) => { errors += 1; console.log(`BROKEN ${file}:${line} ${what}`); };
  const frames = new Set();
  for (const { file, text } of styleSheets) {
    for (const m of text.matchAll(/@keyframes\s+([\w-]+)\s*\{([\s\S]*?\})\s*\}/g)) {
      frames.add(m[1]);
      if (AMBIENT.includes(m[1])) continue;
      for (const d of m[2].matchAll(/([\w-]+)\s*:/g)) {
        if (!["transform", "opacity"].includes(d[1])) broken(file, lineOf(text, m.index), `@keyframes ${m[1]} animates ${d[1]}`);
      }
    }
  }
  for (const { file, text } of styleSheets) {
    const flat = text.replace(/@keyframes\s+[\w-]+\s*\{[\s\S]*?\}\s*\}/g, k => k.replace(/[^\n]/g, " "));
    for (const m of flat.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
      const selector = m[1].trim();
      const line = lineOf(flat, m.index + m[1].length);
      for (const d of m[2].matchAll(/(transition-property|transition|animation)\s*:\s*([^;]+)/g)) {
        const value = d[2].replace(/!important/, "").trim();
        if (d[1] === "animation") {
          if (value === "none") continue;
          const name = value.split(/\s+/).find(t => frames.has(t));
          if (AMBIENT.includes(name)) continue;
          if (ms(value).some(n => n > 300)) broken(file, line, `animation: ${value} lasts more than 300 ms`);
          continue;
        }
        for (const part of value.split(/,(?![^(]*\))/)) {
          const property = part.trim().split(/\s+/)[0];
          if (!TRANSITIONABLE.has(property)) broken(file, line, `${d[1]}: ${value} moves ${property}`);
        }
        if (d[1] === "transition" && ms(value).some(n => n > 300)) broken(file, line, `transition: ${value} lasts more than 300 ms`);
      }
      if (/:hover/.test(selector) && /(^|[;\s])transform\s*:/.test(m[2])) broken(file, line, `${selector.replace(/\s+/g, " ")} moves on hover`);
    }
  }
  if (!/\.agent-call\.incoming \.agent-call-round\s*\{[^}]*animation:\s*agent-call-pulse/.test(styleSheets.map(s => s.text).join(""))) {
    errors += 1;
    console.log("BROKEN the incoming call's circle does not pulse (.agent-call.incoming .agent-call-round)");
  }
}

// Phase 2: the Agent window is a frame with four parts. The frame holds
// one empty place per part and no view; each part renders a single root
// (Foundry refuses a part with more); the screen part calls every view.
{
  const frameText = fs.readFileSync(path.join(ROOT, "templates/phone.hbs"), "utf8");
  for (const id of ["status", "banner", "screen", "dock"]) {
    const count = frameText.split(`<div data-application-part="${id}"></div>`).length - 1;
    if (count !== 1) {
      errors += 1;
      console.log(`BROKEN templates/phone.hbs has ${count} places for the part ${id}, not one`);
    }
  }
  if (/\{\{>\s*"modules\/cprx-agent\/templates\/phone\//.test(frameText)) {
    errors += 1;
    console.log("BROKEN templates/phone.hbs still calls views: they live in templates/parts/screen.hbs");
  }
  const VOID = new Set(["area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "source", "track", "wbr"]);
  const roots = (html) => {
    let depth = 0;
    let count = 0;
    for (const m of html.replace(/<!--[\s\S]*?-->/g, "").matchAll(/<(\/?)([a-zA-Z][\w-]*)[^>]*?(\/?)>/g)) {
      if (m[1]) { depth -= 1; continue; }
      if (depth === 0) count += 1;
      if (!VOID.has(m[2].toLowerCase()) && !m[3]) depth += 1;
    }
    return count;
  };
  for (const id of ["status", "banner", "screen", "dock"]) {
    const part = Handlebars.compile(fs.readFileSync(path.join(ROOT, `templates/parts/${id}.hbs`), "utf8"));
    for (const [label, context] of [["empty", {}], ["base", base], ["home", { ...base, viewHome: true }]]) {
      const n = roots(part(context));
      if (n !== 1) {
        errors += 1;
        console.log(`BROKEN templates/parts/${id}.hbs renders ${n} roots with the ${label} context, not one`);
      }
    }
  }
  const screenText = fs.readFileSync(path.join(ROOT, "templates/parts/screen.hbs"), "utf8");
  const called = [...screenText.matchAll(/^\{\{> "modules\/cprx-agent\/templates\/(phone\/[\w-]+\.hbs)"\}\}$/gm)].map(m => m[1]);
  const nested = new Set(partialsOnDisk.filter(p => p.includes("/templates/phone/"))
    .flatMap(p => [...fs.readFileSync(path.join(ROOT, p.replace("modules/cprx-agent/", "")), "utf8")
      .matchAll(/\{\{> "modules\/cprx-agent\/templates\/(phone\/[\w-]+\.hbs)"/g)].map(m => m[1])));
  for (const p of partialsOnDisk.filter(q => q.includes("/templates/phone/"))) {
    const short = p.replace("modules/cprx-agent/templates/", "");
    const times = called.filter(c => c === short).length;
    if (times !== 1 && !nested.has(short)) {
      errors += 1;
      console.log(`BROKEN templates/parts/screen.hbs calls ${short} ${times} times, not once`);
    }
  }
}

// Phase 2: what the transitions hold on to. A bubble carries its entry's
// id, so only a new one rises; each App with tabs marks its tab bar once,
// so the slide knows its direction and which blocks are the panel.
{
  const render = (name) => {
    const { _forbidden, _without, _with, ...context } = views[name];
    return template({ ...base, [name]: true, ...context });
  };
  if (!render("viewConversation").includes('data-entry="e1"')) {
    errors += 1;
    console.log("BROKEN the conversation's bubbles do not carry data-entry");
  }
  for (const name of ["viewPhone", "viewPhoneRecent", "viewCorpBoard", "viewCorpGigs", "viewPatchpro", "viewPatchproPublished"]) {
    const count = render(name).split("data-motion-tabs").length - 1;
    if (count !== 1) {
      errors += 1;
      console.log(`BROKEN ${name} marks ${count} tab bars with data-motion-tabs, not one`);
    }
  }
  if (render("viewBank").includes("data-motion-tabs")) {
    errors += 1;
    console.log("BROKEN viewBank has a tab bar for the slide, but the Bank has no tabs");
  }
}

if (absent.size) {
  console.log("\nmissing lang keys:");
  for (const key of [...absent].sort()) console.log("  " + key);
  errors += absent.size;
}

process.exit(errors || partialsWrong ? 1 : 0);
