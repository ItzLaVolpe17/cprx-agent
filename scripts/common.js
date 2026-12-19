/**
 * Agent — Cyberpunk RED
 * Foundry VTT v12, sistema cyberpunk-red-core.
 *
 * Dati sull'attore (flags["cprx-agent"]):
 *   contatti, lavori, note   -> array di voci
 *   handle                   -> come l'Agent chiama il proprietario
 *   numero                   -> numero di rete dell'Agent, "555-0142"
 *   letti                    -> { numeroAltro: quando } per i pallini
 *   appPossedute             -> [chiave] App comprate, per sempre
 *   appInstallate            -> [chiave] App attualmente sulla schermata
 *   agentDistrutto           -> true dopo un duello perso
 *   agentInterno             -> l'Agent e' impiantato, non tascabile
 *   fortify, medscan, ziggurat -> stato delle App corrispondenti
 *
 * Le App NON sono oggetti dell'inventario: sono software dell'Agent.
 * Si comprano una volta sola dall'App Store e si installano o disinstallano
 * a piacere senza riacquistarle.
 *
 * Il traffico fra Agent (messaggi, chiamate, sfide, richieste) non sta nei
 * flag: vedi la sezione "Rete" per il perche'.
 */

export const MODULE = "cprx-agent";

export const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;

/* ------------------------------------------------------------------ */
/* App di serie                                                         */
/* ------------------------------------------------------------------ */

export const APP = {
  contacts: {
    label: "CPRX.AppContacts",
    icon: "fa-solid fa-address-book",
    // La rubrica non ha un'icona sua: sta dentro Phone, come su un telefono
    // vero. `dentro` la toglie dalla griglia della home e dice dove tornare
    // dopo aver salvato una voce.
    inside: "phone",
    new: "CPRX.NewContact",
    fields: [
      { key: "name", label: "CPRX.FieldName", type: "text", requested: true },
      { key: "number", label: "CPRX.FieldNumber", type: "text", number: true },
      { key: "role", label: "CPRX.FieldRole", type: "text" },
      { key: "handle", label: "CPRX.FieldHandle", type: "text" },
      { key: "favorite", label: "CPRX.FieldFavorite", type: "check" },
      // Il numero si nasconde per contatto: verso questa persona, e basta.
      { key: "concealed", label: "CPRX.FieldHideNumber", type: "check" },
      { key: "notes", label: "CPRX.FieldNotes", type: "textarea" }
    ],
    title: (v) => v.name || "—",
    subtitle: (v) => [v.number, v.role, v.handle].filter(Boolean).join(" · "),
    // I contatti con un numero si possono chiamare e messaggiare dall'elenco.
    contactable: (v) => !!v.number
  },

  jobs: {
    label: "CPRX.AppJobs",
    icon: "fa-solid fa-briefcase",
    fields: [
      { key: "title", label: "CPRX.FieldTitle", type: "text", requested: true },
      { key: "client", label: "CPRX.FieldClient", type: "text" },
      { key: "reward", label: "CPRX.FieldReward", type: "number" },
      {
        key: "status",
        label: "CPRX.FieldStatus",
        type: "select",
        options: [
          { value: "proposed", label: "CPRX.StatusProposed" },
          { value: "progress", label: "CPRX.StatusProgress" },
          { value: "done", label: "CPRX.StatusDone" },
          { value: "failed", label: "CPRX.StatusFailed" }
        ],
        default: "proposed"
      },
      { key: "details", label: "CPRX.FieldDetails", type: "textarea" }
    ],
    title: (v) => v.title || "—",
    subtitle: (v) => {
      const parts = [];
      if (v.client) parts.push(v.client);
      if (v.reward) parts.push(`${v.reward} eb`);
      return parts.join(" · ");
    }
  },

  notes: {
    label: "CPRX.AppNotes",
    icon: "fa-solid fa-note-sticky",
    new: "CPRX.NewNote",
    // Il testo si scrive coi segni di `formattaNota()` e si legge
    // formattato: toccare una nota la apre, la matita la modifica.
    format: true,
    fields: [
      { key: "title", label: "CPRX.FieldTitle", type: "text", requested: true },
      { key: "text", label: "CPRX.FieldText", type: "textarea", rows: 10, help: "CPRX.NoteHelp" }
    ],
    title: (v) => v.title || "—",
    subtitle: (v) => (v.text ?? "").slice(0, 60)
  },

  messages: { label: "CPRX.AppMessages", icon: "fa-solid fa-comment-sms", special: "messages" },
  calendar: { label: "CPRX.AppCalendar", icon: "fa-solid fa-calendar-days", special: "calendar" },
  phone: { label: "CPRX.AppPhone", icon: "fa-solid fa-phone", special: "phone" },
  bank: { label: "CPRX.AppBank", icon: "fa-solid fa-building-columns", special: "bank" },
  housing: { label: "CPRX.AppHome", icon: "fa-solid fa-house-chimney", special: "housing" },
  // Il Quartier Generale ha un'App sua e non sta dentro House: un tavolo
  // che non lo usa lo spegne dalla console, e l'icona sparisce.
  hq: { label: "CPRX.AppHq", icon: "fa-solid fa-warehouse", special: "hq" },
  shop: { label: "CPRX.AppShop", icon: "fa-solid fa-cart-shopping", special: "shop" },
  appstore: { label: "CPRX.AppStore", icon: "fa-solid fa-cloud-arrow-down", special: "appstore" },
  // Le impostazioni sono un'App come le altre: l'ingranaggio nella barra di
  // stato era un comando nascosto in un angolo, e non e' cosi' che si fa
  // su un telefono.
  settings: { label: "CPRX.Settings", icon: "fa-solid fa-gear", special: "settings" }
};

/* ------------------------------------------------------------------ */
/* App acquistabili                                                     */
/* Software dell'Agent, non oggetti. Prezzo e Disponibilita' seguono     */
/* Black Chrome; le descrizioni sono riassunti dell'effetto di gioco.     */
/*                                                                       */
/* `vista` e' il nome del blocco del template che l'App accende quando   */
/* la apri: e' li' che sta la funzione vera. Un'App senza `vista` mostra */
/* solo la sua scheda.                                                   */
/* Aggiungerne una significa aggiungere una voce qui.                    */
/* ------------------------------------------------------------------ */

export const APP_PURCHASABLE = {
  gladiator: {
    name: "Digital Gladiator",
    maker: "Segotari",
    price: 20,
    availability: "CPRX.AvailCommon",
    icon: "fa-solid fa-gamepad",
    description: "CPRX.DescGladiator",
    view: "gladiator",
    twoPeople: true
  },
  fortify: {
    name: "4Tify",
    maker: "SecSystems",
    price: 100,
    availability: "CPRX.AvailPremium",
    icon: "fa-solid fa-shield-halved",
    description: "CPRX.DescFortify",
    view: "fortify"
  },
  ncpd: {
    name: "NCPD Database Criminale",
    maker: "NCPD",
    price: 500,
    availability: "CPRX.AvailCostly",
    icon: "fa-solid fa-fingerprint",
    description: "CPRX.DescNcpd",
    view: "ncpd",
    twoPeople: true
  },
  medscan: {
    name: "Trauma Team MedScan",
    maker: "Trauma Team",
    price: 20,
    availability: "CPRX.AvailCommon",
    icon: "fa-solid fa-kit-medical",
    description: "CPRX.DescMedscan",
    view: "medscan",
    twoPeople: true
  },
  ziggurat: {
    name: "Ziggurat Database Urbano",
    maker: "Ziggurat",
    price: 100,
    availability: "CPRX.AvailPremium",
    icon: "fa-solid fa-city",
    description: "CPRX.DescZiggurat",
    view: "ziggurat"
  },
  reputation: {
    name: "StreetWire",
    maker: "Night City Wire",
    price: 50,
    availability: "CPRX.AvailCommon",
    icon: "fa-solid fa-tower-broadcast",
    description: "CPRX.DescReputazione",
    view: "reputation"
  },

  /* --- le App del DLC «Tutto sugli Agent» --------------------------- */
  /* Prezzo e disponibilita' sono quelli della tabella del manuale.      */
  /* BabelChat non c'e': e' l'App Messaggi, che l'Agent ha gia'.         */

  alex: {
    name: "Ask Alex Anything",
    maker: "Ziggurat",
    price: 0,
    availability: "CPRX.AvailFree",
    icon: "fa-solid fa-magnifying-glass-chart",
    description: "CPRX.DescAlex",
    view: "alex",
    ofDefault: true
  },
  zpost: {
    name: "ZPost",
    maker: "Ziggurat",
    price: 0,
    availability: "CPRX.AvailFree",
    icon: "fa-solid fa-envelope",
    description: "CPRX.DescZpost",
    view: "zpost",
    twoPeople: true,
    ofDefault: true
  },
  garden: {
    name: "Garden",
    maker: "Ziggurat",
    price: 0,
    availability: "CPRX.AvailFree",
    icon: "fa-solid fa-seedling",
    description: "CPRX.DescGarden",
    view: "garden",
    twoPeople: true,
    ofDefault: true
  },
  bangme: {
    name: "BangMe!",
    maker: "Eurobank",
    price: 10,
    availability: "CPRX.AvailCheap",
    icon: "fa-solid fa-money-bill-transfer",
    description: "CPRX.DescBangme",
    view: "bangme",
    twoPeople: true
  },
  hustool: {
    name: "HusTool",
    maker: "No/Brainer",
    price: 20,
    availability: "CPRX.AvailCommon",
    icon: "fa-solid fa-hand-holding-dollar",
    description: "CPRX.DescHustool",
    view: "hustool"
  },
  roachrace: {
    name: "Roach Race",
    maker: "CD Projekt",
    price: 20,
    availability: "CPRX.AvailCommon",
    icon: "fa-solid fa-horse",
    description: "CPRX.DescRoach",
    view: "roachrace"
  },
  watchbox: {
    name: "WatchBox",
    maker: "No/Brainer",
    price: 50,
    availability: "CPRX.AvailExpensive",
    icon: "fa-solid fa-video",
    description: "CPRX.DescWatchbox",
    view: "watchbox"
  },
  brainwasher: {
    name: "Brainwasher",
    maker: "No/Brainer",
    price: 50,
    availability: "CPRX.AvailExpensive",
    icon: "fa-solid fa-head-side-virus",
    description: "CPRX.DescBrainwasher",
    // 50 E$ al mese, non una volta sola: si rinnova col canone di casa.
    monthly: true,
    view: "brainwasher"
  },
  elflines: {
    name: "Elflines Online Elftracker",
    maker: "Segotari",
    price: 50,
    availability: "CPRX.AvailExpensive",
    icon: "fa-solid fa-dungeon",
    description: "CPRX.DescElflines",
    view: "elflines"
  },
  bigiaaa: {
    name: "Big IAAA",
    maker: "Ziggurat",
    price: 100,
    availability: "CPRX.AvailPremium",
    icon: "fa-solid fa-brain",
    description: "CPRX.DescBigIaaa",
    view: "bigiaaa"
  },

  /* --- tre App che il manuale non ha ------------------------------- */
  /* Vengono dal prototipo, non dal DLC. Le regole per Sentinel pero'   */
  /* ci sono: sono quelle dell'hacking di un Agent, viste dalla parte   */
  /* di chi lo subisce. Patch Pro invece sta tutta dentro Garden, e il  */
  /* Braindance Player appoggia sull'unica regola che il manuale da'    */
  /* davvero su un BD: chi si mette in testa roba grezza tira           */
  /* Resistere a Torture/Droghe.                                        */

  sentinel: {
    name: "Netwatch Sentinel",
    maker: "Netwatch",
    price: 500,
    availability: "CPRX.AvailCostly",
    icon: "fa-solid fa-shield-virus",
    description: "CPRX.DescSentinel",
    view: "sentinel"
  },
  patchpro: {
    name: "Ziggurat Patch Pro",
    maker: "Ziggurat",
    price: 100,
    availability: "CPRX.AvailPremium",
    icon: "fa-solid fa-clapperboard",
    description: "CPRX.DescPatchpro",
    view: "patchpro"
  },
  braindance: {
    name: "Braindance Player",
    maker: "Zetatech",
    price: 100,
    availability: "CPRX.AvailPremium",
    icon: "fa-solid fa-vr-cardboard",
    description: "CPRX.DescBraindance",
    view: "braindance"
  },

  /* Corp Link non si compra: te la installa il datore di lavoro. Costa
     zero, non e' di serie, e `soloMaster` dice che il tasto di scarico ce
     l'ha solo il master — al tavolo il datore di lavoro e' lui. Un
     giocatore non si assume in Arasaka da solo. */
  corp: {
    name: "Corp Link",
    maker: "Corporate",
    price: 0,
    availability: "CPRX.AvailCompany",
    icon: "fa-solid fa-id-badge",
    description: "CPRX.DescCorp",
    view: "corp",
    onlyMaster: true
  }
};

/* ------------------------------------------------------------------ */
/* Sfondi                                                               */
/*                                                                      */
/* Un elenco **chiuso**, spedito col modulo. Non e' un `FilePicker` e    */
/* non lo diventera': dall'Agent non si carica niente nel mondo, e la    */
/* regola per cui l'NCPD non ha le foto vale ancora. Qui si sceglie da   */
/* una lista, che e' un'altra cosa.                                      */
/*                                                                      */
/* Aggiungerne uno: il file in `assets/sfondi/`, e una riga qui.         */
/* ------------------------------------------------------------------ */

export const WALLPAPERS = [
  { key: "nightcity", label: "NIGHT CITY", file: "nightcity.jpg" },
  { key: "edgerunner", label: "EDGERUNNER", file: "edgerunner.jpg" },
  { key: "combatzone", label: "COMBAT ZONE", file: "combat-zone.jpg" },
  { key: "netrunner", label: "NETRUNNER", file: "netrunner.jpg" },
  { key: "fixer", label: "FIXER", file: "fixer.jpg" },
  { key: "dangergal", label: "DANGER GAL", file: "dangergal.jpg" },
  { key: "arasaka", label: "ARASAKA", file: "arasaka.jpg" },
  { key: "arasakaTower", label: "ARASAKA TOWER", file: "arasaka-tower.jpg" },
  { key: "arasakaWeapon", label: "ARASAKA M-10AF", file: "arasaka-gun.jpg" },
  { key: "militech", label: "MILITECH", file: "militech.jpg" },
  { key: "militechWeapon", label: "MILITECH ARMS", file: "militech-gun.jpg" },
  { key: "traumateam", label: "TRAUMA TEAM", file: "traumateam.jpg" }
];

const WALLPAPER_DEFAULT = "nightcity";

export function pathWallpaper(key) {
  const entry = WALLPAPERS.find(s => s.key === key);
  return entry ? `modules/${MODULE}/assets/wallpapers/${entry.file}` : "";
}

/**
 * Lo sfondo e' del personaggio, non di chi guarda: sta in un flag, come il
 * numero e la rubrica. Il tema invece resta un'impostazione client — quello
 * e' il gusto di chi ha il monitor davanti, questo e' il telefono di
 * qualcuno.
 */
export function wallpaperOf(actor) {
  const chosen = actor?.getFlag(MODULE, "wallpaper");
  if (chosen === "") return "";
  return WALLPAPERS.some(s => s.key === chosen) ? chosen : WALLPAPER_DEFAULT;
}

/** Temi. La chiave diventa una classe CSS: tema-notte, tema-sangue, ... */
export const THEMES = {
  night: "CPRX.ThemeNight",
  blood: "CPRX.ThemeBlood",
  militech: "CPRX.ThemeMilitech",
  netrunner: "CPRX.ThemeNetrunner",
  light: "CPRX.ThemeLight",
  acid: "CPRX.ThemeAcid"
};

/** Le tre pagine della schermata principale, nell'ordine in cui scorrono. */
export const PAGES_HOME = 3;

/* ------------------------------------------------------------------ */
/* Eurodollari                                                          */
/* ------------------------------------------------------------------ */

const PATHS_EDDIES = [
  "wealth.value", "wealth", "currency.eb",
  "eddies.value", "money.value", "resources.eddies.value"
];

export function findEddies(actor) {
  const system = actor?.system ?? {};

  const personal = (game.settings.get(MODULE, "pathEddies") ?? "").trim();
  if (personal) {
    const v = Number(foundry.utils.getProperty(system, personal));
    if (Number.isFinite(v)) return { value: v, origin: `system.${personal}` };
  }

  for (const keyPath of PATHS_EDDIES) {
    const raw = foundry.utils.getProperty(system, keyPath);
    const v = Number(raw);
    if (raw !== null && raw !== undefined && raw !== "" && Number.isFinite(v)) {
      return { value: v, origin: `system.${keyPath}` };
    }
  }

  const cash = (actor?.items ?? []).filter(i =>
    i.type === "cash" || /eurodollar|eurobuck|eddie|contant/i.test(i.name ?? ""));
  if (cash.length) {
    const sum = cash.reduce((tot, i) =>
      tot + (Number(i.system?.amount ?? i.system?.quantity ?? 0) || 0), 0);
    return { value: sum, origin: "oggetti di tipo contante" };
  }

  return { value: null, origin: null };
}

/* ------------------------------------------------------------------ */
/* L'ora e la coda                                                      */
/* ------------------------------------------------------------------ */

/**
 * L'ora vera, in millisecondi, **del server**. Le scadenze — uno squillo
 * di 45 secondi, l'invito a duello, la partenza di Roach Race — si
 * misurano confrontando l'ora scritta da un client con quella di un altro:
 * con `Date.now()` un computer con l'orologio indietro di un minuto
 * riceveva le chiamate gia' scadute, e non squillavano mai. Foundry tiene
 * lo scarto fra client e server in `game.time.serverTime`; prima che sia
 * pronto si ripiega sull'ora del computer.
 */
export function now() {
  const server = Number(globalThis.game?.time?.serverTime);
  return Number.isFinite(server) && server > 0 ? server : Date.now();
}

/**
 * Le code: un lavoro per volta per ogni chiave. Leggere un archivio,
 * cambiarlo e riscriverlo sono tre passi, e due giri sovrapposti leggevano
 * tutti e due la versione di prima — l'ultimo a scrivere cancellava
 * l'altro. Due puntate di Roach Race arrivate insieme ne lasciavano una.
 * In coda il secondo giro legge quello che il primo ha scritto.
 *
 * Mai un lavoro in coda che aspetti un altro lavoro **della stessa
 * chiave**: si aspetterebbero a vicenda per sempre. Chiavi diverse si
 * possono annidare.
 */
const CODE_JOBS = new Map();

export function inQueue(key, work) {
  const first = CODE_JOBS.get(key) ?? Promise.resolve();
  const after = first.then(work, work);
  const end = after.catch(() => {});
  CODE_JOBS.set(key, end);
  end.then(() => { if (CODE_JOBS.get(key) === end) CODE_JOBS.delete(key); });
  return after;
}

/**
 * Quanto aspetta un ridisegno chiesto da fuori prima di partire.
 *
 * Una busta che arriva fa scattare quattro hook in fila — la busta stessa,
 * la copia sulla scheda di chi scrive, quella di chi riceve, l'archivio
 * del PNG — e ognuno chiedeva il suo ridisegno: la console rifaceva tutto
 * il template quattro volte per un messaggio. Le richieste che cadono in
 * questa finestra diventano un ridisegno solo.
 */
export const DELAY_REFRESH = 60;

/**
 * Il ridisegno da fuori di una finestra, raccolto (vedi `RITARDO_AGGIORNA`).
 * Le richieste che arrivano mentre uno e' gia' in attesa ricevono la stessa
 * promessa. Il ridisegno conserva i campi di testo (trappola 41): e' il
 * motivo per cui `aggiorna()` esiste.
 */
export function redrawBatched(win) {
  if (!win.rendered) return undefined;
  if (win._redrawInWaiting) return win._redrawInWaiting;
  win._redrawInWaiting = new Promise((resolve) => {
    globalThis.setTimeout(() => {
      win._redrawInWaiting = null;
      if (!win.rendered) return resolve(undefined);
      win._keepFields = true;
      resolve(win.render());
    }, DELAY_REFRESH);
  });
  return win._redrawInWaiting;
}

/**
 * Un tasto, un'azione alla volta. ApplicationV2 non spegne un bottone
 * mentre la sua azione aspetta il server, e un doppio clic su «Invia 200
 * eb» la faceva partire due volte: tutti e due i giri leggevano lo stesso
 * saldo, a chi mandava i soldi uscivano una volta sola e a chi li riceveva
 * arrivavano due. Lo stesso per HusTool, l'App Store e la console.
 *
 * Si avvolge ogni azione della finestra: finche' una che aspetta qualcosa
 * non ha finito, i clic sulla stessa finestra cadono nel vuoto. Un'azione
 * che non aspetta niente torna subito e non tiene occupato nessuno.
 *
 * `libere` sono le azioni che aspettano una finestra del sistema — il
 * selettore di file del browser, il FilePicker — che puo' chiudersi senza
 * dire niente: in guardia, l'Agent resterebbe bloccato per sempre.
 */
export function protectActions(actions, { free = [] } = {}) {
  for (const [name, entry] of Object.entries(actions)) {
    if (typeof entry === "function" && !free.includes(name)) actions[name] = aToTime(entry);
  }
  return actions;
}

function aToTime(handler) {
  return function (event, target) {
    if (this._actionInProgress) return undefined;
    const outcome = handler.call(this, event, target);
    if (!(outcome instanceof Promise)) return outcome;
    this._actionInProgress = true;
    return outcome.finally(() => { this._actionInProgress = false; });
  };
}

/**
 * Scala una somma dagli eurodollari. Restituisce false se non e' possibile.
 * Il segno lo mette lei, quindi **non serve per restituire**: un rimborso
 * passa da `accredita()` col segno piu'.
 */
export async function pay(actor, amount, reason = "") {
  return credit(actor, -Math.abs(amount), reason);
}

/**
 * Muove gli eurodollari sulla scheda: positivo accredita, negativo addebita.
 * Un addebito non puo' scendere sotto zero — la Banca non fa credito.
 * Restituisce false se il percorso non e' scrivibile o i soldi non bastano,
 * cosi' chi chiama puo' fermarsi prima di scrivere il registro.
 *
 * Sul percorso del sistema (`system.wealth.value`) si passa dalla sua API,
 * `deltaLedgerProperty()`, come per la reputazione: scrive il valore **e** la
 * riga nello storico degli eurodollari della scheda. Scrivere il valore a mano
 * lasciava la scheda senza traccia di dove fossero finiti i soldi.
 */
export async function credit(actor, amount, reason = "") {
  const eddies = findEddies(actor);
  if (eddies.value === null || !eddies.origin?.startsWith("system.")) return false;

  const delta = Math.trunc(Number(amount));
  if (!Number.isFinite(delta)) return false;
  const fresh = eddies.value + delta;
  if (fresh < 0) return false;
  if (delta === 0) return true;

  if (eddies.origin === "system.wealth.value" && typeof actor.deltaLedgerProperty === "function") {
    try {
      await actor.deltaLedgerProperty("wealth", delta,
        reason || game.i18n.localize("CPRX.BankWithoutReason"));
      return true;
    } catch (error) {
      console.warn("cprx-agent | storico eurodollari non scrivibile, scrivo solo il valore:", error);
    }
  }

  const keyPath = eddies.origin.slice("system.".length);
  await actor.update({ [`system.${keyPath}`]: fresh });
  return true;
}

/* ------------------------------------------------------------------ */
/* Rete                                                                 */
/*                                                                      */
/* Ogni Agent ha un numero. Messaggi, chiamate e servizi stanno nel      */
/* flag `filo` dell'attore, insieme a tutto il resto dei suoi dati: in   */
/* chat non deve comparire niente e niente deve restarci.                */
/*                                                                      */
/* Ma un giocatore non puo' scrivere sulla scheda di un altro, quindi il */
/* messaggio ha bisogno di un mezzo per attraversare il tavolo. Quel     */
/* mezzo e' un ChatMessage nascosto, che vive il tempo di essere         */
/* consegnato: il client di un GM lo raccoglie, ne scrive una copia nel  */
/* filo di tutti e due gli Agent — il GM possiede ogni scheda — e poi lo */
/* cancella. E' un ufficio postale, non un archivio.                     */
/*                                                                      */
/* Se nessun GM e' collegato la busta resta in giacenza, invisibile,     */
/* finche' non ne arriva uno. Nel frattempo l'Agent legge il filo e le   */
/* buste in giacenza insieme, quindi il giro funziona lo stesso: cambia  */
/* solo che la posta non e' ancora stata archiviata.                     */
/*                                                                      */
/* TRAPPOLA: non attaccare mai `rolls` a queste buste. Il getter         */
/* `visible` di ChatMessage lascia passare i tiri anche quando sono      */
/* sussurrati, e una busta in giacenza finirebbe sotto gli occhi di      */
/* tutti. I tiri pubblici passano da `annuncia()`, che e' un'altra cosa. */
/* ------------------------------------------------------------------ */

export const TYPE = {
  SMS: "sms",
  CALL: "call",
  CHALLENGE: "challenge",
  // La posta di ZPost: corrispondenza come gli SMS, ma con un oggetto e un
  // testo lungo. Sta nello stesso filo e passa dallo stesso ufficio postale.
  EMAIL: "email",
  // Ordini di servizio: portano una conseguenza, si consumano e spariscono.
  OUTCOME: "outcome",
  SERVICE: "service",
  // Un post su Garden: non e' corrispondenza e non ha un destinatario, e'
  // una riga da appendere alla bacheca del tavolo. Si consuma anche lui.
  GARDEN: "garden",
  // Roach Race: una corsa aperta o una puntata. Va all'archivio delle corse
  // del tavolo, come un post va alla bacheca di Garden.
  ROACH: "roach"
};

/**
 * Cosa vale la pena tenere sulla scheda: la corrispondenza, non gli ordini
 * di servizio. Un consulto MedScan lascia il suo segno nel flag `medscan`,
 * non serve anche la ricevuta nel filo.
 */
export const TYPES_FROM_ARCHIVE = new Set([TYPE.SMS, TYPE.CALL, TYPE.CHALLENGE, TYPE.EMAIL]);

/** Uno squillo senza risposta si spegne da solo dopo questo tempo. */
export const DURATION_RING = 45000;

/**
 * Tetto a una chiamata in corso. Serve perche' la chiusura e' un messaggio:
 * chi chiude il browser a meta' telefonata non lo manda mai, e senza un
 * limite la schermata di chiamata resterebbe incollata sull'Agent per sempre.
 */
export const DURATION_MAX_CALL = 30 * 60000;

/** Un invito a duello scade se resta appeso troppo a lungo. */
export const DURATION_INVITE = 10 * 60000;

export const SOUND_MESSAGE = "sounds/notify.wav";
export const SOUND_CALL = "sounds/drums.wav";

/* ------------------------------------------------------------------ */
/* Le note formattate                                                   */
/*                                                                      */
/* Una nota resta testo semplice sulla scheda: la formattazione e' una   */
/* manciata di segni che si scrivono a mano e si leggono anche crudi —   */
/* `**grassetto**`, `- elenco`, `- [ ] da fare`. Un editor vero         */
/* (ProseMirror) triplicava il codice, e una nota scritta con quello     */
/* fuori dall'Agent sarebbe stata HTML illeggibile.                      */
/*                                                                      */
/* La regola che non si tocca: si **sfugge prima** e si formatta dopo.  */
/* Nessun segno inventato dal giocatore arriva al DOM come marcatura.   */
/* ------------------------------------------------------------------ */

const NOTE_CHECK = /^(\s*[-*]\s+)\[( |x|X)\](\s+|$)/;
const NOTE_DOT = /^\s*[-*]\s+(.*)$/;
const NOTE_NUMBER = /^\s*\d+[.)]\s+(.*)$/;
const NOTE_TITLE = /^\s*#{1,3}\s+(.*)$/;
const NOTE_ROW = /^\s*(-{3,}|_{3,}|\*{3,})\s*$/;

/** Grassetto, corsivo, barrato e codice dentro una riga già sfuggita. */
function formatInLine(escaped) {
  return escaped
    .replace(/`([^`]+)`/g, "<code>$1</code>")
    .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
    .replace(/~~(.+?)~~/g, "<s>$1</s>")
    .replace(/(^|[^*\w])\*([^*\s][^*]*?)\*(?!\w)/g, "$1<em>$2</em>")
    .replace(/(^|[^_\w])_([^_\s][^_]*?)_(?!\w)/g, "$1<em>$2</em>");
}

/**
 * Il testo di una nota in HTML. Le caselle portano il numero della riga
 * (`data-riga`), che e' l'unico modo di sapere quale spuntare: due voci
 * uguali in una lista della spesa sono due righe diverse.
 *
 * Con `spuntabile` le caselle sono bottoni con `data-action="noteCheck"`;
 * senza, sono icone e basta — chi non puo' scrivere la nota la legge.
 */
export function formatNote(text, { checkable = false, id = "" } = {}) {
  const rows = String(text ?? "").replace(/\r\n?/g, "\n").split("\n");
  const pieces = [];
  let list = null;        // "ul" | "ol" | "spunte"
  let paragraph = [];

  const closeParagraph = () => {
    if (paragraph.length) pieces.push(`<p>${paragraph.join("<br>")}</p>`);
    paragraph = [];
  };
  const closeList = () => {
    if (list) pieces.push(list === "ol" ? "</ol>" : "</ul>");
    list = null;
  };
  const openList = (type) => {
    if (list === type) return;
    closeList();
    closeParagraph();
    pieces.push(type === "ol" ? "<ol>" : `<ul${type === "checks" ? ' class="agent-note-checks"' : ""}>`);
    list = type;
  };

  rows.forEach((row, index) => {
    const check = row.match(NOTE_CHECK);
    if (check) {
      openList("checks");
      const done = check[2] !== " ";
      const rest = formatInLine(esc(row.slice(check[0].length)));
      const icon = `<i class="${done ? "fa-solid fa-square-check" : "fa-regular fa-square"}"></i>`;
      const box = checkable
        ? `<button type="button" class="agent-note-check" data-action="notesCheck" data-id="${esc(id)}" data-row="${index}" aria-pressed="${done}">${icon}</button>`
        : `<span class="agent-note-check">${icon}</span>`;
      pieces.push(`<li class="${done ? "done" : ""}">${box}<span>${rest}</span></li>`);
      return;
    }
    const dot = row.match(NOTE_DOT);
    if (dot && !NOTE_ROW.test(row)) {
      openList("ul");
      pieces.push(`<li>${formatInLine(esc(dot[1]))}</li>`);
      return;
    }
    const number = row.match(NOTE_NUMBER);
    if (number) {
      openList("ol");
      pieces.push(`<li>${formatInLine(esc(number[1]))}</li>`);
      return;
    }

    closeList();
    if (!row.trim()) { closeParagraph(); return; }
    if (NOTE_ROW.test(row)) { closeParagraph(); pieces.push("<hr>"); return; }
    const title = row.match(NOTE_TITLE);
    if (title) {
      closeParagraph();
      pieces.push(`<h4>${formatInLine(esc(title[1]))}</h4>`);
      return;
    }
    paragraph.push(formatInLine(esc(row)));
  });
  closeList();
  closeParagraph();
  return pieces.join("");
}

/**
 * La stessa nota senza segni, per l'anteprima dell'elenco e per la
 * ricerca: tre righe tagliate a meta' di un `**` si leggono peggio del
 * testo crudo.
 */
export function textNote(text) {
  return String(text ?? "").replace(/\r\n?/g, "\n").split("\n")
    .map(row => {
      if (NOTE_ROW.test(row)) return "";
      const check = row.match(NOTE_CHECK);
      if (check) return `${check[2] === " " ? "☐" : "☑"} ${row.slice(check[0].length)}`;
      const title = row.match(NOTE_TITLE);
      if (title) return title[1];
      const dot = row.match(NOTE_DOT);
      if (dot) return `· ${dot[1]}`;
      return row;
    })
    .join("\n")
    .replace(/\*\*(.+?)\*\*/g, "$1")
    .replace(/~~(.+?)~~/g, "$1")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/(^|[^*\w])\*([^*\s][^*]*?)\*(?!\w)/g, "$1$2")
    .replace(/(^|[^_\w])_([^_\s][^_]*?)_(?!\w)/g, "$1$2")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** Quante caselle ha una nota e quante sono spuntate. */
export function checksNote(text) {
  let done = 0;
  let totals = 0;
  for (const row of String(text ?? "").split(/\r\n?|\n/)) {
    const check = row.match(NOTE_CHECK);
    if (!check) continue;
    totals += 1;
    if (check[2] !== " ") done += 1;
  }
  return { done, totals };
}

/**
 * Spunta o toglie la spunta alla casella di una riga. Se quella riga non
 * e' una casella torna il testo com'era: una nota cambiata da un'altra
 * parte nel frattempo non deve prendersi una `[x]` nel posto sbagliato.
 */
export function checkNote(text, index) {
  const rows = String(text ?? "").replace(/\r\n?/g, "\n").split("\n");
  const row = rows[index];
  const check = row?.match(NOTE_CHECK);
  if (!check) return text;
  const mark = check[2] === " " ? "x" : " ";
  rows[index] = `${check[1]}[${mark}]${check[3]}${row.slice(check[0].length)}`;
  return rows.join("\n");
}

export function esc(text) {
  return String(text ?? "").replace(/[&<>"']/g, c =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}

/**
 * Porta una finestra davanti alle altre appena ha finito di disegnarsi.
 * `render(true)` non lo fa: una finestra aperta dalla scheda di un
 * personaggio restava sotto la scheda, e una gia' aperta restava dov'era.
 * Se era ridotta a icona, la riapre.
 */
export function front(render, win) {
  Promise.resolve(render).then(() => {
    if (win?.minimized) win.maximize?.();
    win?.bringToFront?.();
  }).catch(() => {});
}

export function play(keyPath) {
  if (!game.settings.get(MODULE, "sounds")) return;
  const help = foundry.audio?.AudioHelper ?? globalThis.AudioHelper;
  try {
    help?.play({ src: keyPath, volume: 0.5, autoplay: true, loop: false }, false);
  } catch (error) {
    console.warn("cprx-agent | suono non riproducibile:", error);
  }
}


/**
 * Monta su una classe (o sul suo prototipo) i metodi di un oggetto, come se
 * fossero scritti dentro la classe: non enumerabili, getter compresi. Serve
 * alle due finestre, che tengono i metodi di ogni vista in un file suo
 * (`scripts/finestra/`, `scripts/master/`).
 *
 * Due viste che portano lo stesso nome sono un errore, non un'eredita':
 * vincerebbe l'ultima montata, in silenzio. Lo stesso un nome che la classe
 * ha gia', suo o ereditato da Foundry: chi sostituisce un metodo di
 * ApplicationV2 lo scrive nella classe, dove si vede.
 */
export function mix(target, source = {}) {
  for (const [name, descriptor] of Object.entries(Object.getOwnPropertyDescriptors(source))) {
    // `in` e non `Object.hasOwn`: un nome ereditato da Foundry (`_onRender`,
    // `_prepareContext`) sostituirebbe il suo in silenzio.
    if (name in target) throw new Error(`mescola: ${name} c'e' gia'`);
    Object.defineProperty(target, name, { ...descriptor, enumerable: false });
  }
}

/**
 * I parziali dei due template: una vista per file, in templates/agent/ e
 * templates/master/. agent.hbs e master.hbs li chiamano con `{{> "..."}}`,
 * e Foundry li deve avere registrati prima del primo ridisegno. Foundry non
 * puo' leggere una cartella (un giocatore non ha il FilePicker), quindi
 * l'elenco e' scritto qui; verifica.cjs controlla che sia uguale ai file.
 */
export const PARTIALS = [
  "phone/alex.hbs", "phone/appStore.hbs", "phone/bank.hbs",
  "phone/bangme.hbs", "phone/bigIaaa.hbs", "phone/lock.hbs",
  "phone/braindance.hbs", "phone/brainwasher.hbs", "phone/calendar.hbs",
  "phone/housing.hbs", "phone/call.hbs", "phone/conversation.hbs",
  "phone/corp.hbs", "phone/destroyed.hbs", "phone/elflines.hbs",
  "phone/form.hbs", "phone/fortify.hbs", "phone/garden.hbs",
  "phone/gladiator.hbs", "phone/home.hbs", "phone/hustool.hbs",
  "phone/settings.hbs", "phone/installed.hbs", "phone/jobs.hbs",
  "phone/list.hbs", "phone/medscan.hbs", "phone/messages.hbs",
  "phone/ncpd.hbs", "phone/shop.hbs", "phone/note.hbs",
  "phone/newGroup.hbs", "phone/patchpro.hbs", "phone/hq.hbs",
  "phone/reputation.hbs", "phone/roach.hbs", "phone/sentinel.hbs",
  "phone/setup.hbs", "phone/phone.hbs", "phone/watchbox.hbs",
  "phone/ziggurat.hbs", "phone/zpost.hbs",
  "console/arena.hbs", "console/bank.hbs", "console/braindance.hbs",
  "console/corp.hbs", "console/garden.hbs", "console/gigs.hbs",
  "console/ncpd.hbs", "console/mail.hbs", "console/hq.hbs",
  "console/session.hbs", "console/effects.hbs", "console/table.hbs",
  "console/time.hbs", "console/ziggurat.hbs"
].map(p => `modules/${MODULE}/templates/${p}`);

let partialsLoaded = null;

/**
 * Carica i parziali una volta sola. La chiama `init`, e le due finestre la
 * aspettano in `_preRender`: chi apre l'Agent prima che i file siano
 * arrivati aspetta invece di trovarsi un parziale che non c'e'.
 * `loadTemplates` in v13 sta in `foundry.applications.handlebars`.
 */
export function loadPartials() {
  const load = foundry.applications.handlebars?.loadTemplates ?? globalThis.loadTemplates;
  // Un caricamento fallito non resta in memoria: chiuderebbe le due finestre
  // fino al prossimo ricaricamento della pagina. La prossima volta riprova.
  partialsLoaded ??= load(PARTIALS).catch((error) => {
    partialsLoaded = null;
    throw error;
  });
  return partialsLoaded;
}
