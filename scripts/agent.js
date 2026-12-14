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

const MODULO = "cprx-agent";

const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;

/* ------------------------------------------------------------------ */
/* App di serie                                                         */
/* ------------------------------------------------------------------ */

const APP = {
  contatti: {
    etichetta: "CPRX.AppContatti",
    icona: "fa-solid fa-address-book",
    // La rubrica non ha un'icona sua: sta dentro Phone, come su un telefono
    // vero. `dentro` la toglie dalla griglia della home e dice dove tornare
    // dopo aver salvato una voce.
    dentro: "telefono",
    nuovo: "CPRX.NuovoContatto",
    campi: [
      { chiave: "nome", etichetta: "CPRX.CampoNome", tipo: "text", richiesto: true },
      { chiave: "numero", etichetta: "CPRX.CampoNumero", tipo: "text", numero: true },
      { chiave: "ruolo", etichetta: "CPRX.CampoRuolo", tipo: "text" },
      { chiave: "handle", etichetta: "CPRX.CampoHandle", tipo: "text" },
      { chiave: "preferito", etichetta: "CPRX.CampoPreferito", tipo: "check" },
      // Il numero si nasconde per contatto: verso questa persona, e basta.
      { chiave: "nascosto", etichetta: "CPRX.CampoNascondiNumero", tipo: "check" },
      { chiave: "note", etichetta: "CPRX.CampoNote", tipo: "textarea" }
    ],
    titolo: (v) => v.nome || "—",
    sottotitolo: (v) => [v.numero, v.ruolo, v.handle].filter(Boolean).join(" · "),
    // I contatti con un numero si possono chiamare e messaggiare dall'elenco.
    contattabile: (v) => !!v.numero
  },

  lavori: {
    etichetta: "CPRX.AppLavori",
    icona: "fa-solid fa-briefcase",
    campi: [
      { chiave: "titolo", etichetta: "CPRX.CampoTitolo", tipo: "text", richiesto: true },
      { chiave: "committente", etichetta: "CPRX.CampoCommittente", tipo: "text" },
      { chiave: "ricompensa", etichetta: "CPRX.CampoRicompensa", tipo: "number" },
      {
        chiave: "stato",
        etichetta: "CPRX.CampoStato",
        tipo: "select",
        opzioni: [
          { valore: "proposto", etichetta: "CPRX.StatoProposto" },
          { valore: "corso", etichetta: "CPRX.StatoCorso" },
          { valore: "concluso", etichetta: "CPRX.StatoConcluso" },
          { valore: "fallito", etichetta: "CPRX.StatoFallito" }
        ],
        predefinito: "proposto"
      },
      { chiave: "dettagli", etichetta: "CPRX.CampoDettagli", tipo: "textarea" }
    ],
    titolo: (v) => v.titolo || "—",
    sottotitolo: (v) => {
      const parti = [];
      if (v.committente) parti.push(v.committente);
      if (v.ricompensa) parti.push(`${v.ricompensa} eb`);
      return parti.join(" · ");
    }
  },

  note: {
    etichetta: "CPRX.AppNote",
    icona: "fa-solid fa-note-sticky",
    nuovo: "CPRX.NuovaNota",
    campi: [
      { chiave: "titolo", etichetta: "CPRX.CampoTitolo", tipo: "text", richiesto: true },
      { chiave: "testo", etichetta: "CPRX.CampoTesto", tipo: "textarea" }
    ],
    titolo: (v) => v.titolo || "—",
    sottotitolo: (v) => (v.testo ?? "").slice(0, 60)
  },

  messaggi: { etichetta: "CPRX.AppMessaggi", icona: "fa-solid fa-comment-sms", speciale: "messaggi" },
  calendario: { etichetta: "CPRX.AppCalendario", icona: "fa-solid fa-calendar-days", speciale: "calendario" },
  telefono: { etichetta: "CPRX.AppTelefono", icona: "fa-solid fa-phone", speciale: "telefono" },
  banca: { etichetta: "CPRX.AppBanca", icona: "fa-solid fa-building-columns", speciale: "banca" },
  casa: { etichetta: "CPRX.AppCasa", icona: "fa-solid fa-house-chimney", speciale: "casa" },
  // Il Quartier Generale ha un'App sua e non sta dentro House: un tavolo
  // che non lo usa lo spegne dalla console, e l'icona sparisce.
  qg: { etichetta: "CPRX.AppQg", icona: "fa-solid fa-warehouse", speciale: "qg" },
  negozio: { etichetta: "CPRX.AppNegozio", icona: "fa-solid fa-cart-shopping", speciale: "negozio" },
  appstore: { etichetta: "CPRX.AppStore", icona: "fa-solid fa-cloud-arrow-down", speciale: "appstore" },
  // Le impostazioni sono un'App come le altre: l'ingranaggio nella barra di
  // stato era un comando nascosto in un angolo, e non e' cosi' che si fa
  // su un telefono.
  impostazioni: { etichetta: "CPRX.Impostazioni", icona: "fa-solid fa-gear", speciale: "impostazioni" }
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

const APP_ACQUISTABILI = {
  gladiator: {
    nome: "Digital Gladiator",
    produttore: "Segotari",
    prezzo: 20,
    disponibilita: "CPRX.DispComune",
    icona: "fa-solid fa-gamepad",
    descrizione: "CPRX.DescGladiator",
    vista: "gladiator",
    duePersone: true
  },
  fortify: {
    nome: "4Tify",
    produttore: "SecSystems",
    prezzo: 100,
    disponibilita: "CPRX.DispPremium",
    icona: "fa-solid fa-shield-halved",
    descrizione: "CPRX.DescFortify",
    vista: "fortify"
  },
  ncpd: {
    nome: "NCPD Database Criminale",
    produttore: "NCPD",
    prezzo: 500,
    disponibilita: "CPRX.DispOnerosa",
    icona: "fa-solid fa-fingerprint",
    descrizione: "CPRX.DescNcpd",
    vista: "ncpd",
    duePersone: true
  },
  medscan: {
    nome: "Trauma Team MedScan",
    produttore: "Trauma Team",
    prezzo: 20,
    disponibilita: "CPRX.DispComune",
    icona: "fa-solid fa-kit-medical",
    descrizione: "CPRX.DescMedscan",
    vista: "medscan",
    duePersone: true
  },
  ziggurat: {
    nome: "Ziggurat Database Urbano",
    produttore: "Ziggurat",
    prezzo: 100,
    disponibilita: "CPRX.DispPremium",
    icona: "fa-solid fa-city",
    descrizione: "CPRX.DescZiggurat",
    vista: "ziggurat"
  },
  reputazione: {
    nome: "StreetWire",
    produttore: "Night City Wire",
    prezzo: 50,
    disponibilita: "CPRX.DispComune",
    icona: "fa-solid fa-tower-broadcast",
    descrizione: "CPRX.DescReputazione",
    vista: "reputazione"
  },

  /* --- le App del DLC «Tutto sugli Agent» --------------------------- */
  /* Prezzo e disponibilita' sono quelli della tabella del manuale.      */
  /* BabelChat non c'e': e' l'App Messaggi, che l'Agent ha gia'.         */

  alex: {
    nome: "Ask Alex Anything",
    produttore: "Ziggurat",
    prezzo: 0,
    disponibilita: "CPRX.DispGratuita",
    icona: "fa-solid fa-magnifying-glass-chart",
    descrizione: "CPRX.DescAlex",
    vista: "alex",
    diSerie: true
  },
  zpost: {
    nome: "ZPost",
    produttore: "Ziggurat",
    prezzo: 0,
    disponibilita: "CPRX.DispGratuita",
    icona: "fa-solid fa-envelope",
    descrizione: "CPRX.DescZpost",
    vista: "zpost",
    duePersone: true,
    diSerie: true
  },
  garden: {
    nome: "Garden",
    produttore: "Ziggurat",
    prezzo: 0,
    disponibilita: "CPRX.DispGratuita",
    icona: "fa-solid fa-seedling",
    descrizione: "CPRX.DescGarden",
    vista: "garden",
    duePersone: true,
    diSerie: true
  },
  bangme: {
    nome: "BangMe!",
    produttore: "Eurobank",
    prezzo: 10,
    disponibilita: "CPRX.DispEconomica",
    icona: "fa-solid fa-money-bill-transfer",
    descrizione: "CPRX.DescBangme",
    vista: "bangme",
    duePersone: true
  },
  hustool: {
    nome: "HusTool",
    produttore: "No/Brainer",
    prezzo: 20,
    disponibilita: "CPRX.DispComune",
    icona: "fa-solid fa-hand-holding-dollar",
    descrizione: "CPRX.DescHustool",
    vista: "hustool"
  },
  roachrace: {
    nome: "Roach Race",
    produttore: "CD Projekt",
    prezzo: 20,
    disponibilita: "CPRX.DispComune",
    icona: "fa-solid fa-horse",
    descrizione: "CPRX.DescRoach",
    vista: "roachrace"
  },
  watchbox: {
    nome: "WatchBox",
    produttore: "No/Brainer",
    prezzo: 50,
    disponibilita: "CPRX.DispCostosa",
    icona: "fa-solid fa-video",
    descrizione: "CPRX.DescWatchbox",
    vista: "watchbox"
  },
  brainwasher: {
    nome: "Brainwasher",
    produttore: "No/Brainer",
    prezzo: 50,
    disponibilita: "CPRX.DispCostosa",
    icona: "fa-solid fa-head-side-virus",
    descrizione: "CPRX.DescBrainwasher",
    // 50 E$ al mese, non una volta sola: si rinnova col canone di casa.
    mensile: true,
    vista: "brainwasher"
  },
  elflines: {
    nome: "Elflines Online Elftracker",
    produttore: "Segotari",
    prezzo: 50,
    disponibilita: "CPRX.DispCostosa",
    icona: "fa-solid fa-dungeon",
    descrizione: "CPRX.DescElflines",
    vista: "elflines"
  },
  bigiaaa: {
    nome: "Big IAAA",
    produttore: "Ziggurat",
    prezzo: 100,
    disponibilita: "CPRX.DispPremium",
    icona: "fa-solid fa-brain",
    descrizione: "CPRX.DescBigIaaa",
    vista: "bigiaaa"
  },

  /* --- tre App che il manuale non ha ------------------------------- */
  /* Vengono dal prototipo, non dal DLC. Le regole per Sentinel pero'   */
  /* ci sono: sono quelle dell'hacking di un Agent, viste dalla parte   */
  /* di chi lo subisce. Patch Pro invece sta tutta dentro Garden, e il  */
  /* Braindance Player appoggia sull'unica regola che il manuale da'    */
  /* davvero su un BD: chi si mette in testa roba grezza tira           */
  /* Resistere a Torture/Droghe.                                        */

  sentinel: {
    nome: "Netwatch Sentinel",
    produttore: "Netwatch",
    prezzo: 500,
    disponibilita: "CPRX.DispOnerosa",
    icona: "fa-solid fa-shield-virus",
    descrizione: "CPRX.DescSentinel",
    vista: "sentinel"
  },
  patchpro: {
    nome: "Ziggurat Patch Pro",
    produttore: "Ziggurat",
    prezzo: 100,
    disponibilita: "CPRX.DispPremium",
    icona: "fa-solid fa-clapperboard",
    descrizione: "CPRX.DescPatchpro",
    vista: "patchpro"
  },
  braindance: {
    nome: "Braindance Player",
    produttore: "Zetatech",
    prezzo: 100,
    disponibilita: "CPRX.DispPremium",
    icona: "fa-solid fa-vr-cardboard",
    descrizione: "CPRX.DescBraindance",
    vista: "braindance"
  },

  /* Corp Link non si compra: te la installa il datore di lavoro. Costa
     zero, non e' di serie, e `soloMaster` dice che il tasto di scarico ce
     l'ha solo il master — al tavolo il datore di lavoro e' lui. Un
     giocatore non si assume in Arasaka da solo. */
  corp: {
    nome: "Corp Link",
    produttore: "Corporate",
    prezzo: 0,
    disponibilita: "CPRX.DispAziendale",
    icona: "fa-solid fa-id-badge",
    descrizione: "CPRX.DescCorp",
    vista: "corp",
    soloMaster: true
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

const SFONDI = [
  { chiave: "nightcity", etichetta: "NIGHT CITY", file: "nightcity.jpg" },
  { chiave: "edgerunner", etichetta: "EDGERUNNER", file: "edgerunner.jpg" },
  { chiave: "combatzone", etichetta: "COMBAT ZONE", file: "combat-zone.jpg" },
  { chiave: "netrunner", etichetta: "NETRUNNER", file: "netrunner.jpg" },
  { chiave: "fixer", etichetta: "FIXER", file: "fixer.jpg" },
  { chiave: "dangergal", etichetta: "DANGER GAL", file: "dangergal.jpg" },
  { chiave: "arasaka", etichetta: "ARASAKA", file: "arasaka.jpg" },
  { chiave: "arasakaTorre", etichetta: "ARASAKA TOWER", file: "arasaka-tower.jpg" },
  { chiave: "arasakaArma", etichetta: "ARASAKA M-10AF", file: "arasaka-gun.jpg" },
  { chiave: "militech", etichetta: "MILITECH", file: "militech.jpg" },
  { chiave: "militechArma", etichetta: "MILITECH ARMS", file: "militech-gun.jpg" },
  { chiave: "traumateam", etichetta: "TRAUMA TEAM", file: "traumateam.jpg" }
];

const SFONDO_PREDEFINITO = "nightcity";

function percorsoSfondo(chiave) {
  const voce = SFONDI.find(s => s.chiave === chiave);
  return voce ? `modules/${MODULO}/assets/sfondi/${voce.file}` : "";
}

/**
 * Lo sfondo e' del personaggio, non di chi guarda: sta in un flag, come il
 * numero e la rubrica. Il tema invece resta un'impostazione client — quello
 * e' il gusto di chi ha il monitor davanti, questo e' il telefono di
 * qualcuno.
 */
function sfondoDi(attore) {
  const scelto = attore?.getFlag(MODULO, "sfondo");
  if (scelto === "") return "";
  return SFONDI.some(s => s.chiave === scelto) ? scelto : SFONDO_PREDEFINITO;
}

/** Temi. La chiave diventa una classe CSS: tema-notte, tema-sangue, ... */
const TEMI = {
  notte: "CPRX.TemaNotte",
  sangue: "CPRX.TemaSangue",
  militech: "CPRX.TemaMilitech",
  netrunner: "CPRX.TemaNetrunner",
  chiaro: "CPRX.TemaChiaro",
  acido: "CPRX.TemaAcido"
};

/** Le tre pagine della schermata principale, nell'ordine in cui scorrono. */
const PAGINE_HOME = 3;

/* ------------------------------------------------------------------ */
/* Eurodollari                                                          */
/* ------------------------------------------------------------------ */

const PERCORSI_EDDIES = [
  "wealth.value", "wealth", "currency.eb",
  "eddies.value", "money.value", "resources.eddies.value"
];

function trovaEddies(attore) {
  const sistema = attore?.system ?? {};

  const personale = (game.settings.get(MODULO, "percorsoEddies") ?? "").trim();
  if (personale) {
    const v = Number(foundry.utils.getProperty(sistema, personale));
    if (Number.isFinite(v)) return { valore: v, origine: `system.${personale}` };
  }

  for (const percorso of PERCORSI_EDDIES) {
    const grezzo = foundry.utils.getProperty(sistema, percorso);
    const v = Number(grezzo);
    if (grezzo !== null && grezzo !== undefined && grezzo !== "" && Number.isFinite(v)) {
      return { valore: v, origine: `system.${percorso}` };
    }
  }

  const contanti = (attore?.items ?? []).filter(i =>
    i.type === "cash" || /eurodollar|eurobuck|eddie|contant/i.test(i.name ?? ""));
  if (contanti.length) {
    const somma = contanti.reduce((tot, i) =>
      tot + (Number(i.system?.amount ?? i.system?.quantity ?? 0) || 0), 0);
    return { valore: somma, origine: "oggetti di tipo contante" };
  }

  return { valore: null, origine: null };
}

/**
 * Scala una somma dagli eurodollari. Restituisce false se non e' possibile.
 * Il segno lo mette lei, quindi **non serve per restituire**: un rimborso
 * passa da `accredita()` col segno piu'.
 */
async function paga(attore, importo, motivo = "") {
  return accredita(attore, -Math.abs(importo), motivo);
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
async function accredita(attore, importo, motivo = "") {
  const eddies = trovaEddies(attore);
  if (eddies.valore === null || !eddies.origine?.startsWith("system.")) return false;

  const delta = Math.trunc(Number(importo));
  if (!Number.isFinite(delta)) return false;
  const nuovo = eddies.valore + delta;
  if (nuovo < 0) return false;
  if (delta === 0) return true;

  if (eddies.origine === "system.wealth.value" && typeof attore.deltaLedgerProperty === "function") {
    try {
      await attore.deltaLedgerProperty("wealth", delta,
        motivo || game.i18n.localize("CPRX.BancaSenzaCausale"));
      return true;
    } catch (errore) {
      console.warn("cprx-agent | storico eurodollari non scrivibile, scrivo solo il valore:", errore);
    }
  }

  const percorso = eddies.origine.slice("system.".length);
  await attore.update({ [`system.${percorso}`]: nuovo });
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

const TIPO = {
  SMS: "sms",
  CHIAMATA: "chiamata",
  SFIDA: "sfida",
  // La posta di ZPost: corrispondenza come gli SMS, ma con un oggetto e un
  // testo lungo. Sta nello stesso filo e passa dallo stesso ufficio postale.
  EMAIL: "email",
  // Ordini di servizio: portano una conseguenza, si consumano e spariscono.
  ESITO: "esito",
  SERVIZIO: "servizio",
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
const TIPI_DA_ARCHIVIARE = new Set([TIPO.SMS, TIPO.CHIAMATA, TIPO.SFIDA, TIPO.EMAIL]);

/** Uno squillo senza risposta si spegne da solo dopo questo tempo. */
const DURATA_SQUILLO = 45000;

/**
 * Tetto a una chiamata in corso. Serve perche' la chiusura e' un messaggio:
 * chi chiude il browser a meta' telefonata non lo manda mai, e senza un
 * limite la schermata di chiamata resterebbe incollata sull'Agent per sempre.
 */
const DURATA_MASSIMA_CHIAMATA = 30 * 60000;

/** Un invito a duello scade se resta appeso troppo a lungo. */
const DURATA_INVITO = 10 * 60000;

const SUONO_MESSAGGIO = "sounds/notify.wav";
const SUONO_CHIAMATA = "sounds/drums.wav";

function esc(testo) {
  return String(testo ?? "").replace(/[&<>"']/g, c =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}

function suona(percorso) {
  if (!game.settings.get(MODULO, "suoni")) return;
  const aiuto = foundry.audio?.AudioHelper ?? globalThis.AudioHelper;
  try {
    aiuto?.play({ src: percorso, volume: 0.5, autoplay: true, loop: false }, false);
  } catch (errore) {
    console.warn("cprx-agent | suono non riproducibile:", errore);
  }
}

/* --- numeri --------------------------------------------------------- */

function prefissoNumeri() {
  const grezzo = (game.settings.get(MODULO, "prefissoNumeri") ?? "").replace(/\D/g, "");
  return grezzo || "555";
}

/** "5550142", "555 0142", "0142" diventano tutti "555-0142". */
function normalizzaNumero(grezzo) {
  const cifre = String(grezzo ?? "").replace(/\D/g, "");
  if (!cifre) return "";
  if (cifre.length <= 4) return `${prefissoNumeri()}-${cifre.padStart(4, "0")}`;
  return `${cifre.slice(0, -4)}-${cifre.slice(-4)}`;
}

function numeroDi(attore) {
  return attore?.getFlag(MODULO, "numero") ?? "";
}

function rubricaNumeri() {
  const mappa = new Map();
  for (const attore of game.actors) {
    const numero = attore.getFlag(MODULO, "numero");
    if (numero) mappa.set(numero, attore);
  }
  return mappa;
}

function attorePerNumero(grezzo) {
  const numero = normalizzaNumero(grezzo);
  return numero ? (rubricaNumeri().get(numero) ?? null) : null;
}

/** Il nome da mostrare accanto a un numero: prima la rubrica, poi il mondo. */
function nomePerNumero(attore, numero) {
  const contatto = leggiVoci(attore, "contatti")
    .find(v => v.numero && normalizzaNumero(v.numero) === numero);
  if (contatto?.nome) return contatto.nome;
  return attorePerNumero(numero)?.name ?? "";
}

/**
 * Il numero nasce dall'id dell'attore: cancellarlo e riassegnarlo restituisce
 * lo stesso, a meno che nel frattempo qualcuno non se lo sia preso. Con
 * `forza` si pesca a caso, per cambiare numero dopo che ti hanno scoperto.
 */
async function assegnaNumero(attore, { forza = false } = {}) {
  if (!attore?.isOwner) return numeroDi(attore);
  if (!forza && numeroDi(attore)) return numeroDi(attore);

  const usati = rubricaNumeri();
  usati.delete(numeroDi(attore));
  // I numeri dei PNG del master non hanno una scheda, ma sono presi lo
  // stesso: due capi con un numero solo vorrebbero dire posta a caso.
  for (const n of numeriMaster()) usati.set(n, null);

  let seme = 0;
  for (const carattere of attore.id) seme = (seme * 31 + carattere.charCodeAt(0)) % 10000;
  if (forza) seme = Math.floor(Math.random() * 10000);

  const prefisso = prefissoNumeri();
  for (let passo = 0; passo < 10000; passo++) {
    const candidato = `${prefisso}-${String((seme + passo) % 10000).padStart(4, "0")}`;
    if (usati.has(candidato)) continue;
    await attore.setFlag(MODULO, "numero", candidato);
    return candidato;
  }

  ui.notifications.error(game.i18n.localize("CPRX.NumeriEsauriti"));
  return "";
}

/* --- chi riceve, chi applica ---------------------------------------- */

/**
 * Tema e accento sulla radice della finestra. Le classi dei temi valgono
 * **solo** sull'elemento radice, quindi qui e non su un figlio.
 *
 * La usano tutte e due le finestre: la console e' un Agent anche in questo,
 * e un banco del master col tema di serie mentre il tavolo gioca in verde
 * acido si vedeva subito che era un'altra cosa.
 */
function applicaTemaA(elemento) {
  if (!elemento) return;

  for (const classe of [...elemento.classList]) {
    if (classe.startsWith("tema-")) elemento.classList.remove(classe);
  }
  const tema = game.settings.get(MODULO, "tema");
  elemento.classList.add(`tema-${TEMI[tema] ? tema : "notte"}`);

  const accento = (game.settings.get(MODULO, "accento") ?? "").trim();
  if (/^#[0-9a-fA-F]{6}$/.test(accento)) elemento.style.setProperty("--agent-accento", accento);
  else elemento.style.removeProperty("--agent-accento");
}

/** Utenti che devono vedere il messaggio: i GM piu' i proprietari coinvolti. */
function ascoltatori(...attori) {
  const ids = new Set();
  for (const utente of game.users) {
    if (utente.isGM) { ids.add(utente.id); continue; }
    if (attori.some(a => a?.testUserPermission(utente, "OWNER"))) ids.add(utente.id);
  }
  return [...ids];
}

/**
 * Le conseguenze di un'App si scrivono sulla scheda di chi le subisce, e solo
 * un suo proprietario puo' farlo. Il messaggio arriva a tutti i client, quindi
 * serve eleggerne uno: il primo giocatore collegato, altrimenti il primo GM.
 */
function applicanteDi(attore) {
  if (!attore) return null;
  const attivi = game.users.filter(u => u.active && attore.testUserPermission(u, "OWNER"));
  const giocatori = attivi.filter(u => !u.isGM).sort((a, b) => a.id.localeCompare(b.id));
  if (giocatori.length) return giocatori[0].id;
  const master = attivi.filter(u => u.isGM).sort((a, b) => a.id.localeCompare(b.id));
  return master[0]?.id ?? null;
}

function toccaAMe(attore) {
  return applicanteDi(attore) === game.user.id;
}

/* --- la rubrica di lavoro del master ---------------------------------- */

/**
 * Gli attori che il master gestisce sempre: bersagli dei pagamenti,
 * destinatari degli avvisi. E' un'impostazione di mondo perche' non
 * appartiene a nessun personaggio — la compila il master una volta.
 */
function elencoGiocatori() {
  const dati = game.settings.get(MODULO, "elencoGiocatori");
  const ids = Array.isArray(dati?.ids) ? dati.ids : [];
  return ids.map(id => game.actors.get(id)).filter(Boolean);
}

async function scriviElencoGiocatori(ids) {
  return game.settings.set(MODULO, "elencoGiocatori", { ids });
}

/* --- le identita' del master ------------------------------------------ */

/**
 * Il master gioca piu' PNG, e molti non hanno una scheda: il fixer, la
 * centralinista di Arasaka, il ricettatore. Ognuno e' un'**identita'** —
 * un nome e un numero — con il **suo** archivio: messaggi, chiamate, mail,
 * i letti e le richieste di soldi chiuse. Due PNG non si leggono la posta a
 * vicenda, come due telefoni.
 *
 * L'impostazione `identitaMaster` tiene `{ identita: [...], attiva }`. La
 * forma vecchia — un oggetto solo con `nome`, `numero` e `filo` — si legge
 * come una lista di un'identita' con l'id fisso `libero`, cosi' chi
 * aggiorna non perde niente, e la prima scrittura la riscrive nuova.
 *
 * `identitaMaster()` torna **quella attiva**: e' il PNG con cui la console
 * sta scrivendo, e quasi tutti i chiamanti vogliono quello. Chi instrada —
 * il postino, `#rotta()`, gli avvisi — guarda invece **tutte**, con
 * `identitaPerNumero()`: un giocatore scrive al fixer anche mentre il
 * master sta parlando come la poliziotta.
 */
function pulisciIdentita(dati, id) {
  return {
    id: dati?.id || id || foundry.utils.randomID(),
    nome: dati?.nome ?? "",
    numero: normalizzaNumero(dati?.numero ?? "") || "",
    filo: Array.isArray(dati?.filo) ? dati.filo : [],
    // Le mail gia' aperte dalla console: la stessa regola di `zpostLette`,
    // una per una e non per filo.
    mailLette: Array.isArray(dati?.mailLette) ? dati.mailLette : [],
    // Le richieste di soldi a questo numero gia' pagate o rifiutate.
    richiesteChiuse: Array.isArray(dati?.richiesteChiuse) ? dati.richiesteChiuse : [],
    // I messaggi letti dalla console, per filo: la stessa forma di `letti`
    // su un Agent — `{ chiave: quando }`, numero o `g:<id>`.
    letti: (dati?.letti && typeof dati.letti === "object") ? dati.letti : {}
  };
}

/** Tutta l'impostazione, gia' nella forma nuova. */
function datiMaster() {
  const grezzi = game.settings.get(MODULO, "identitaMaster") ?? {};
  if (Array.isArray(grezzi.identita)) {
    const identita = grezzi.identita.map(d => pulisciIdentita(d));
    const attiva = identita.some(i => i.id === grezzi.attiva) ? grezzi.attiva : (identita[0]?.id ?? null);
    return { identita, attiva };
  }
  // La forma di prima: un numero libero solo. Diventa la prima identita'.
  const vecchia = (grezzi.nome || grezzi.numero || grezzi.filo?.length)
    ? [pulisciIdentita(grezzi, "libero")]
    : [];
  return { identita: vecchia, attiva: vecchia[0]?.id ?? null };
}

async function scriviDatiMaster(dati) {
  return game.settings.set(MODULO, "identitaMaster", {
    identita: dati.identita, attiva: dati.attiva ?? null
  });
}

function identitaMasterTutte() {
  return datiMaster().identita;
}

/**
 * L'identita' attiva, o quella con questo id. Senza identita' torna un
 * guscio vuoto — `numero: ""` — cosi' chi la legge non deve controllare
 * `null` prima di chiedere il nome.
 */
function identitaMaster(id = null) {
  const dati = datiMaster();
  const cerca = id ?? dati.attiva;
  return dati.identita.find(i => i.id === cerca) ?? { ...pulisciIdentita({}, "guscio"), id: null };
}

/** L'identita' del master che ha questo numero, o `null`. */
function identitaPerNumero(grezzo) {
  const numero = normalizzaNumero(grezzo);
  if (!numero) return null;
  return identitaMasterTutte().find(i => i.numero === numero) ?? null;
}

/** I numeri di tutti i PNG del master. */
function numeriMaster() {
  return new Set(identitaMasterTutte().map(i => i.numero).filter(Boolean));
}

/**
 * Scrive su un'identita' — quella attiva se non si dice quale. Se quella
 * identita' non c'e', ne nasce una solo se la scrittura porta un numero:
 * segnare letto un filo quando non c'e' nessun PNG non deve lasciare un
 * PNG senza nome e senza numero nell'elenco.
 */
async function scriviIdentitaMaster(parziale, id = null) {
  const dati = datiMaster();
  const cerca = id ?? dati.attiva;
  const indice = dati.identita.findIndex(i => i.id === cerca);
  if (indice >= 0) {
    dati.identita[indice] = pulisciIdentita({ ...dati.identita[indice], ...parziale });
  } else {
    if (!normalizzaNumero(parziale?.numero)) return null;
    const nuova = pulisciIdentita({ ...parziale, id: cerca ?? undefined });
    dati.identita.push(nuova);
    if (!dati.attiva) dati.attiva = nuova.id;
  }
  return scriviDatiMaster(dati);
}

/** Un PNG nuovo: nasce attivo, perche' lo si crea per scriverci subito. */
async function aggiungiIdentitaMaster({ nome = "", numero = "" } = {}) {
  const dati = datiMaster();
  const nuova = pulisciIdentita({ nome, numero });
  dati.identita.push(nuova);
  dati.attiva = nuova.id;
  await scriviDatiMaster(dati);
  return nuova;
}

async function attivaIdentitaMaster(id) {
  const dati = datiMaster();
  if (!dati.identita.some(i => i.id === id) || dati.attiva === id) return;
  dati.attiva = id;
  await scriviDatiMaster(dati);
}

/**
 * Toglie un PNG e il suo archivio. Le copie sulle schede dei giocatori
 * restano — come cancellare una chat — ma da li' quel numero non risponde
 * piu': scrivergli torna «numero inesistente».
 */
async function eliminaIdentitaMaster(id) {
  const dati = datiMaster();
  dati.identita = dati.identita.filter(i => i.id !== id);
  if (dati.attiva === id) dati.attiva = dati.identita[0]?.id ?? null;
  await scriviDatiMaster(dati);
}

/**
 * Un numero e' libero per un PNG se non e' di un attore e non e' gia' di
 * un altro PNG. `tranne` e' l'identita' che si sta modificando: il suo
 * numero e' gia' suo.
 */
function numeroMasterLibero(numero, tranne = null) {
  const n = normalizzaNumero(numero);
  if (!n) return false;
  if (attorePerNumero(n)) return false;
  return !identitaMasterTutte().some(i => i.numero === n && i.id !== tranne);
}

/** Un numero a caso che non sia di nessuno, per un PNG nuovo. */
function numeroMasterProposto() {
  const prefisso = prefissoNumeri();
  for (let passo = 0; passo < 10000; passo++) {
    const candidato = `${prefisso}-${String(Math.floor(Math.random() * 10000)).padStart(4, "0")}`;
    if (numeroMasterLibero(candidato)) return candidato;
  }
  return "";
}

/**
 * La voce tocca questa identita'? Da lei, a lei, o lei fra i membri di un
 * gruppo. E' la regola con cui il postino sceglie in quale archivio
 * scrivere, e con cui `trafficoMaster()` sceglie le buste ancora in giro.
 */
function voceDiIdentita(voce, identita) {
  const mio = identita?.numero;
  if (!mio) return false;
  if (normalizzaNumero(voce.da) === mio || normalizzaNumero(voce.a) === mio) return true;
  return Array.isArray(voce.membri) && voce.membri.some(n => normalizzaNumero(n) === mio);
}

/* --- banca ------------------------------------------------------------ */

/**
 * I soldi restano dove sono sempre stati: `system.wealth.value` sulla scheda.
 * La Banca non tiene un secondo saldo — sarebbe una seconda verita' destinata
 * a divergere dalla prima. Tiene il **registro**: chi ha mosso quanto, quando
 * e perche'. Il saldo si legge sempre dalla scheda.
 */
function movimenti(attore) {
  const dati = attore?.getFlag(MODULO, "banca");
  return Array.isArray(dati) ? dati : [];
}

/**
 * Scrive un movimento sul registro di una scheda. Serve possederla: dal lato
 * di chi non la possiede il movimento viaggia come ordine di servizio e lo
 * scrive il client eletto, come per ogni altra conseguenza a distanza.
 */
async function segnaMovimento(attore, voce) {
  if (!attore?.isOwner) return false;

  const voci = movimenti(attore);
  if (voci.some(v => v.id === voce.id)) return true;

  voci.push(voce);
  const limite = limiteFilo();
  await attore.setFlag(MODULO, "banca", voci.length > limite ? voci.slice(-limite) : voci);
  return true;
}

/* --- le richieste di soldi ------------------------------------------- */

/**
 * «Richiedi» manda un SMS, e l'SMS porta anche `richiesta: { importo,
 * causale }`: chi lo riceve trova la richiesta nella Banca e la paga con un
 * tocco, invece di ricopiare a mano numero e cifra. Pagare non e' automatico
 * — chi riceve decide — e per questo una richiesta falsa non toglie niente a
 * nessuno: riempie un modulo che va confermato.
 *
 * Il segno di chiusura (pagata o ignorata) sta in `richiesteChiuse`, un
 * elenco di `idVoce` come `zpostLette`, potato su quello che l'archivio ha
 * ancora.
 */
function richiesteChiuse(attore) {
  return new Set(attore?.getFlag?.(MODULO, "richiesteChiuse") ?? []);
}

function eRichiesta(voce) {
  return voce?.tipo === TIPO.SMS && !voce.idGruppo
    && Number(voce.richiesta?.importo) > 0;
}

/** Le richieste ricevute e non ancora chiuse, dalla piu' recente. */
function richiesteAperte(attore) {
  if (!attore) return [];
  const chiuse = richiesteChiuse(attore);
  return traffico(attore)
    .filter(v => eRichiesta(v) && v.daAttore !== attore.id && !chiuse.has(v.idVoce))
    .sort((a, b) => (b.quando ?? 0) - (a.quando ?? 0));
}

async function chiudiRichiesta(attore, idVoce) {
  if (!attore?.isOwner || !idVoce) return;
  const chiuse = richiesteChiuse(attore);
  if (chiuse.has(idVoce)) return;
  const vive = new Set(traffico(attore).filter(eRichiesta).map(v => v.idVoce));
  const resta = [...chiuse].filter(id => vive.has(id));
  resta.push(idVoce);
  await attore.setFlag(MODULO, "richiesteChiuse", resta);
}

/**
 * Le richieste di soldi arrivate ai PNG del master. Un PNG non ha una
 * scheda e quindi un portafogli: «Paga» accredita direttamente chi ha
 * chiesto, come ogni pagamento del master, e il master possiede ogni
 * scheda. Senza `id` le guarda tutte, perche' la Banca della console
 * mostra le richieste di ogni PNG; ogni voce porta `_identita`, l'id del
 * PNG a cui e' arrivata.
 */
function richiesteAlMaster(id = null) {
  const elenco = id ? [identitaMaster(id)] : identitaMasterTutte();
  const voci = [];
  for (const identita of elenco) {
    const mio = identita.numero;
    if (!mio) continue;
    const chiuse = new Set(identita.richiesteChiuse);
    for (const v of trafficoMaster(identita.id)) {
      if (!eRichiesta(v) || normalizzaNumero(v.da) === mio || chiuse.has(v.idVoce)) continue;
      if (normalizzaNumero(v.a) !== mio) continue;
      voci.push({ ...v, _identita: identita.id });
    }
  }
  return voci.sort((a, b) => (b.quando ?? 0) - (a.quando ?? 0));
}

async function chiudiRichiestaMaster(idVoce, id = null) {
  const master = identitaMaster(id);
  if (!idVoce || !master.id || master.richiesteChiuse.includes(idVoce)) return;
  const vive = new Set(trafficoMaster(master.id).filter(eRichiesta).map(v => v.idVoce));
  await scriviIdentitaMaster({
    richiesteChiuse: [...master.richiesteChiuse.filter(i => vive.has(i)), idVoce]
  }, master.id);
}

/**
 * Cosa ti verra' addebitato il primo del mese: lo stesso conto di
 * `riscuotiMese()` e `rinnovaAbbonamenti()`, letto prima che succeda. Non
 * tiene niente di suo — se una di quelle due cambia, questa va cambiata con
 * loro.
 */
function scadenzeDelMese(attore) {
  const voci = [];
  const casa = statoCasa(attore);
  voci.push({ chiave: "casa", importo: casa.corporativo ? 0 : casa.totale, gratis: casa.corporativo });

  for (const chiave of appInstallate(attore)) {
    const def = APP_ACQUISTABILI[chiave];
    if (def?.mensile && def.prezzo > 0) voci.push({ chiave: `app:${chiave}`, nome: def.nome, importo: def.prezzo });
  }

  const elo = statoElflines(attore);
  if (elo && !elo.vecchio && elo.abbonamento) {
    const incluso = eloAbbonamentoIncluso(attore);
    voci.push({ chiave: "elflines", importo: incluso ? 0 : ELO_ABBONAMENTO, incluso });
  }

  return {
    voci,
    totale: voci.reduce((s, v) => s + v.importo, 0),
    arretrati: casa.arretrati,
    arretratoImporto: casa.corporativo ? 0 : casa.arretrati * casa.totale
  };
}

/* --- numero coperto --------------------------------------------------- */

/**
 * Il numero si nasconde per contatto, non in blocco: la spunta sta sulla
 * voce della rubrica, e vale solo verso quella persona. Chi non e' in
 * rubrica riceve il numero in chiaro.
 */
function nascondoCon(attore, numero) {
  const cercato = normalizzaNumero(numero);
  if (!cercato) return false;

  return leggiVoci(attore, "contatti").some(v =>
    v.nascosto && v.numero && normalizzaNumero(v.numero) === cercato);
}

/**
 * Il GM smista la posta, quindi i numeri coperti li ha comunque sotto mano:
 * l'impostazione decide solo se glieli mostra anche l'interfaccia. Di serie
 * e' spenta — coperto vuol dire coperto per tutti, GM compreso.
 *
 * ATTENZIONE: la copertura e' una convenzione da tavolo, non un lucchetto.
 * Il numero resta nei dati della voce, e la voce sta sulla scheda di chi la
 * riceve: chi apre la console lo trova. Serve a far giocare "numero
 * sconosciuto", non a reggere contro un giocatore che vuole barare.
 */
function vedoInChiaro() {
  if (!game.user?.isGM) return false;
  try {
    return game.settings.get(MODULO, "gmVedeCoperti") === true;
  } catch (errore) {
    return false;
  }
}

/**
 * Solo le voci che aprono un contatto dicono se il filo e' coperto: un SMS
 * o uno squillo. Risposta, chiusura e rifiuto sono contabilita' della
 * chiamata — arrivano anche da me, e comunque non sono qualcuno che si
 * presenta col suo numero.
 */
function vocePresenta(voce) {
  return voce.tipo === TIPO.SMS || (voce.tipo === TIPO.CHIAMATA && voce.stato === "squilla");
}

/**
 * Le iniziali di un nome: due lettere, per il tondo della chiamata.
 *
 * Le parentesi vanno tolte, non contate: «Riffstorm (Bradley Ortiz)» dava
 * `R(`, che non e' un'iniziale di niente.
 */
function iniziali(nome) {
  const parole = String(nome ?? "")
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean);

  if (!parole.length) return "?";
  if (parole.length === 1) return parole[0].slice(0, 2).toUpperCase();
  return (parole[0][0] + parole[1][0]).toUpperCase();
}

/**
 * Quando e' successa una cosa, scritto come lo scriverebbe un telefono:
 * l'orario se e' di oggi, la data corta se e' di prima. Un orario secco su
 * una riga di tre settimane fa non dice niente, e una data completa su una
 * riga di stamattina ruba lo spazio al nome.
 *
 * E' l'ora del mondo reale, come tutto quello che il telefono mostra fuori
 * dal calendario: l'orologio di gioco sta nella console.
 */
/* --- l'ora che si legge: quella del gioco ------------------------------
 *
 * Ogni voce porta due tempi. `quando` e' l'ora **reale** e regge le
 * meccaniche: uno squillo scade dopo 45 secondi veri, un invito dopo dieci
 * minuti, e l'ordine delle righe e' quello in cui sono successe. Se dipendesse
 * dall'orologio del gioco, con il tempo fermo una chiamata non scadrebbe mai.
 *
 * `mondo` e' il `worldTime` del momento in cui la voce e' nata, ed e' quello
 * che si **mostra**: sul telefono di Night City c'e' la data di Night City,
 * non quella del monitor. Le voci scritte prima che ci fosse non lo hanno, e
 * mostrano un trattino invece di inventarsi una data.
 */

/** Il momento di gioco di una voce, in millisecondi, o null se non lo sa. */
function momento(voce) {
  const s = Number(voce?.mondo);
  return voce?.mondo !== undefined && voce?.mondo !== null && Number.isFinite(s)
    ? dataZero() + s * 1000
    : null;
}

/** Il calendario e' in UTC (vedi `istante()`): ogni formato lo deve dire. */
function oraDi(ms) {
  if (ms === null || ms === undefined) return "—";
  return new Date(ms).toLocaleTimeString(game.i18n.lang,
    { hour: "2-digit", minute: "2-digit", timeZone: "UTC" });
}

function giornoDi(ms, opzioni = { day: "2-digit", month: "2-digit" }) {
  if (ms === null || ms === undefined) return "—";
  return new Date(ms).toLocaleDateString(game.i18n.lang, { ...opzioni, timeZone: "UTC" });
}

function momentoTesto(ms) {
  if (ms === null || ms === undefined) return "—";
  return new Date(ms).toLocaleString(game.i18n.lang,
    { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", timeZone: "UTC" });
}

/** Mezzanotte di oggi sul calendario del gioco, in millisecondi. */
function oggiGioco() {
  const d = istante();
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
}

/**
 * L'ora se la voce e' di oggi, la data corta se e' di prima — oggi e prima
 * sul calendario del gioco. Prende la voce, non un numero: e' lei che sa
 * quando e' successa in gioco.
 */
function etichettaQuando(voce) {
  const ms = momento(voce);
  if (ms === null) return voce?.quando ? "—" : "";
  const oggi = oggiGioco();
  return ms >= oggi && ms < oggi + 86400000 ? oraDi(ms) : giornoDi(ms);
}

/** Al posto del nome, e al posto di qualunque altra informazione. */
function etichettaCoperta() {
  return game.i18n.localize("CPRX.Sconosciuto");
}

/** I numeri che questo Agent non deve vedere: rubrica compresa. */
function numeriCoperti(attore) {
  return new Set(conversazioni(attore)
    .filter(c => c.coperto && c.numero)
    .map(c => c.numero));
}

/* --- i gruppi -------------------------------------------------------- */

/**
 * Un gruppo **non ha un registro**. Esiste nelle voci: ogni SMS di gruppo
 * porta `idGruppo`, `nomeGruppo` e `membri`, e il filo si ricava leggendoli —
 * la stessa strada degli stati di una chiamata. Nessuna impostazione da
 * tenere allineata, nessuna scheda da possedere per creare un gruppo, e chi
 * riceve il messaggio riceve anche l'elenco di chi altro lo ha ricevuto.
 *
 * Il prezzo e' che l'elenco dei membri e' quello dell'**ultima voce**: chi
 * esce dal gruppo lo fa mandando una riga con l'elenco accorciato.
 *
 * Nel filo un gruppo si indirizza con una chiave `g:<id>` invece che con un
 * numero. `stato.conversazione` e la mappa `letti` accettano tutte e due le
 * forme, perche' per loro sono solo stringhe.
 */
const PREFISSO_GRUPPO = "g:";

function chiaveGruppo(id) {
  return `${PREFISSO_GRUPPO}${id}`;
}

function eChiaveGruppo(chiave) {
  return typeof chiave === "string" && chiave.startsWith(PREFISSO_GRUPPO);
}

function idGruppoDa(chiave) {
  return eChiaveGruppo(chiave) ? chiave.slice(PREFISSO_GRUPPO.length) : null;
}

/** I numeri di un gruppo, normalizzati e senza doppioni. */
function membriDi(voce) {
  const numeri = Array.isArray(voce?.membri) ? voce.membri : [];
  return [...new Set(numeri.map(n => normalizzaNumero(n)).filter(Boolean))];
}

/**
 * Il nome che si mostra a un gruppo senza nome. Un gruppo puo' non averlo:
 * meglio "Gruppo · 4" che una riga vuota nell'elenco.
 */
function nomeGruppoPredefinito(membri) {
  return game.i18n.format("CPRX.GruppoSenzaNome", { quanti: membri.length });
}

/* --- archivio sulla scheda ------------------------------------------- */

function limiteFilo() {
  const valore = Number(game.settings.get(MODULO, "limiteFilo"));
  return Number.isFinite(valore) && valore > 0 ? valore : 300;
}

function filo(attore) {
  const dati = attore?.getFlag(MODULO, "filo");
  return Array.isArray(dati) ? dati : [];
}

/** Scrive una voce nel filo di un Agent. Serve possedere la scheda. */
async function archivia(attore, voce) {
  if (!attore?.isOwner) return false;

  const voci = filo(attore);
  if (voci.some(v => v.idVoce === voce.idVoce)) return true;

  voci.push(voce);
  voci.sort((a, b) => a.quando - b.quando);

  const limite = limiteFilo();
  await attore.setFlag(MODULO, "filo", voci.length > limite ? voci.slice(-limite) : voci);
  return true;
}

/* --- l'ufficio postale ----------------------------------------------- */

/**
 * Un GM solo fa il postino, sempre lo stesso: il primo collegato in ordine di
 * id. Se non ce n'e' nessuno la posta resta in giacenza e viene consegnata
 * quando ne arriva uno.
 */
function sonoIlPostino() {
  const master = game.users.filter(u => u.active && u.isGM).sort((a, b) => a.id.localeCompare(b.id));
  return master[0]?.id === game.user.id;
}

async function consegna(messaggio) {
  const f = messaggio.flags?.[MODULO];
  if (!f?.tipo) return;

  // Un post di Garden non ha un destinatario: va sulla bacheca del tavolo,
  // che e' un'impostazione di mondo e quindi la scrive solo il postino.
  if (f.tipo === TIPO.GARDEN && game.user.isGM) {
    await eseguiGarden({
      azione: "pubblica",
      id: f.idVoce,
      autore: f.daNome || f.da || "—",
      numero: f.da ?? "",
      testo: f.testo ?? "",
      quando: f.quando ?? Date.now(),
      mondo: f.mondo ?? oraMondo()
    });
  }

  // Gli altri ordini sulla bacheca — commenti, cancellazioni, cuori —
  // viaggiano su una busta di servizio. Il numero e' quello di chi l'ha
  // mandata, e `master` vale solo se a scriverla e' stato un GM: dalla
  // busta di un giocatore non si cancella il post di un altro.
  if (game.user.isGM && (f.garden?.azione || f.gardenCuore?.id)) {
    const autore = messaggio.author ?? messaggio.user;
    const op = f.garden?.azione
      ? { ...f.garden }
      // Le buste di prima portavano solo «inverti il cuore».
      : {
        azione: "cuore", id: f.gardenCuore.id,
        acceso: !(gardenPatch().find(v => v.id === f.gardenCuore.id)?.cuori ?? [])
          .includes(f.gardenCuore.numero)
      };
    await eseguiGarden({ ...op, numero: f.da ?? op.numero, master: !!op.master && !!autore?.isGM });
  }

  if (f.tipo === TIPO.ROACH && game.user.isGM) await depositaRoach(f);

  if (TIPI_DA_ARCHIVIARE.has(f.tipo)) {
    const voce = { ...f };
    delete voce.applica;
    delete voce.accredito;
    // Una sfida archiviata ricorda se l'ha scritta davvero chi la firma: e'
    // quello che `esitoAutentico()` controlla prima di bruciare un Agent.
    // Il valore lo mette il postino, mai la busta.
    delete voce.autentica;
    if (f.tipo === TIPO.SFIDA) voce.autentica = scrittaDa(messaggio, f.daAttore);

    // In un gruppo i capi sono piu' di due: `aAttori` porta tutti gli altri
    // destinatari, e la copia va scritta sulla scheda di ognuno.
    const coinvolti = [f.daAttore, f.aAttore, ...(Array.isArray(f.aAttori) ? f.aAttori : [])];
    for (const id of new Set(coinvolti.filter(Boolean))) {
      const attore = game.actors.get(id);
      if (attore) await archivia(attore, voce);
    }

    // I capi senza scheda: i PNG del master. Il loro archivio e'
    // un'impostazione di mondo, quindi lo scrive solo il postino — che e'
    // un GM, l'unico che possa scriverci. La copia va nell'archivio di ogni
    // PNG che la voce tocca, e solo in quello: due PNG non si leggono la
    // posta a vicenda.
    if ((f.aMaster || f.daMaster) && game.user.isGM) {
      const limite = limiteFilo();
      for (const master of identitaMasterTutte()) {
        if (!voceDiIdentita(voce, master)) continue;
        if (master.filo.some(v => v.idVoce === voce.idVoce)) continue;
        const filoNuovo = [...master.filo, voce].sort((a, b) => a.quando - b.quando);
        await scriviIdentitaMaster({
          filo: filoNuovo.length > limite ? filoNuovo.slice(-limite) : filoNuovo
        }, master.id);
      }
    }
  }

  try {
    await messaggio.delete();
  } catch (errore) {
    console.warn("cprx-agent | busta non cancellabile:", errore);
  }
}

/**
 * L'accredito che viaggia sulla busta. Il controllo sul registro viene
 * **prima** dei soldi: la riga porta l'id della busta, quindi se c'e' gia'
 * l'accredito e' gia' stato fatto — da chi era eletto quando la busta e'
 * nata, o da un giro di arretrati precedente — e rifarlo vorrebbe dire
 * pagare due volte.
 */
async function applicaAccredito(f) {
  const beneficiario = game.actors.get(f?.accredito?.su);
  if (!beneficiario?.isOwner) return false;
  // Un accredito porta soldi, non li toglie. La busta la puo' scrivere
  // chiunque con una macro, e con un importo negativo il client eletto
  // svuotava il conto di un altro: chi paga si addebita da solo, prima.
  const importo = Number(f.accredito.importo);
  if (!Number.isFinite(importo) || importo <= 0) return false;
  if (movimenti(beneficiario).some(v => v.id === f.idVoce)) return true;

  try {
    if (!(await accredita(beneficiario, f.accredito.importo, f.accredito.causale ?? ""))) {
      console.warn("cprx-agent | accredito non scrivibile su", beneficiario.name);
      return false;
    }
    await segnaMovimento(beneficiario, {
      id: f.idVoce,
      quando: f.quando ?? Date.now(),
      mondo: f.mondo ?? oraMondo(),
      importo: f.accredito.importo,
      causale: f.accredito.causale ?? "",
      controparte: f.accredito.controparte ?? ""
    });
    return true;
  } catch (errore) {
    console.error("cprx-agent | accredito fallito:", errore);
    return false;
  }
}

/**
 * Un flag (ed eventualmente il suo effetto) da scrivere su una scheda che il
 * mittente non possiede: un consulto MedScan comprato per un altro, per dire.
 * Rifarla e' innocuo — il flag prende lo stesso valore e `accendiEffetto()`
 * sostituisce quello che trova — ma se il valore c'e' gia' non si tocca
 * niente, cosi' un effetto gia' acceso non riparte da capo.
 */
async function applicaRemoto(f) {
  const bersaglio = game.actors.get(f?.applica?.su);
  if (!bersaglio?.isOwner) return false;
  const ammesso = remotoAmmesso(f.applica);
  if (!ammesso) return false;
  try {
    const attuale = bersaglio.getFlag(MODULO, f.applica.flag);
    if (foundry.utils.objectsEqual(attuale ?? {}, ammesso.valore)) return true;

    await bersaglio.setFlag(MODULO, f.applica.flag, ammesso.valore);
    await accendiEffetto(bersaglio, f.applica.flag, ammesso.effetto);
    return true;
  } catch (errore) {
    console.error("cprx-agent | conseguenza non applicabile:", errore);
    return false;
  }
}

/**
 * Le sole conseguenze che una busta puo' scrivere sulla scheda di un altro.
 * Oggi e' una: il consulto MedScan comprato per qualcun altro.
 *
 * Prima `applica` scriveva qualunque flag con qualunque valore, e accendeva
 * un effetto coi `changes` che portava la busta: una macro bastava a
 * cancellare il filo di un altro o a mettergli un -10 sulla scheda. Adesso
 * il nome del flag e' in un elenco chiuso, e flag ed effetto si ricostruiscono
 * qui dal livello — della busta si legge solo quale livello e fino a quando.
 */
function remotoAmmesso(applica) {
  if (applica?.flag !== "medscan") return null;
  const livello = applica.valore?.livello;
  const def = MEDSCAN_LIVELLI[livello];
  if (!def) return null;
  const ora = game.time?.worldTime ?? 0;
  const fino = Math.min(Number(applica.valore.fino) || 0, ora + def.ore * 3600);
  return {
    valore: { livello, fino, per: String(applica.valore.per ?? ""), gratis: !!applica.valore.gratis },
    effetto: {
      descrizione: game.i18n.localize(def.etichetta),
      secondi: def.ore * 3600,
      modifiche: def.modifiche
    }
  };
}

/** La busta l'ha scritta davvero un proprietario di quell'attore? */
function scrittaDa(messaggio, idAttore) {
  const autore = messaggio?.author ?? messaggio?.user;
  const attore = game.actors.get(idAttore);
  return !!(autore && attore?.testUserPermission(autore, "OWNER"));
}

/**
 * Un esito di duello brucia un Agent, quindi si controlla che il duello ci
 * sia stato. L'esito lo manda lo sfidato, che lo tira: deve averlo scritto
 * un suo proprietario. Se ha perso lui, lo dice lui e basta. Se ha perso lo
 * sfidante, serve la sua sfida **classificata** a quello sfidato, scritta
 * da un suo proprietario — ancora in giro come busta, o archiviata dal
 * postino col segno `autentica`.
 *
 * Senza questo controllo bastava una macro con `perdente: <id>` per
 * bruciare l'Agent di chiunque.
 */
function esitoAutentico(messaggio, f) {
  if (!f?.perdente || !scrittaDa(messaggio, f.daAttore)) return false;
  if (f.perdente === f.daAttore) return true;
  if (f.perdente !== f.aAttore || !f.idSfida) return false;

  const giusta = (v) => v?.tipo === TIPO.SFIDA && v.idSfida === f.idSfida
    && v.modo === "classificata" && v.daAttore === f.perdente && v.aAttore === f.daAttore;
  for (const m of game.messages) {
    if (giusta(m.flags?.[MODULO]) && scrittaDa(m, f.perdente)) return true;
  }
  return filo(game.actors.get(f.perdente)).some(v => giusta(v) && v.autentica === true);
}

/**
 * Le buste rimaste in giacenza mentre non c'era nessun GM collegato.
 *
 * Accrediti ed effetti li applica chi e' eletto **quando la busta nasce**. Se
 * in quel momento non c'era nessuno — nessun GM e nessun proprietario del
 * beneficiario — la busta resta qui con la conseguenza addosso, e il mittente
 * ha gia' pagato. `consegna()` la toglie dalla copia archiviata, quindi va
 * applicata adesso o non lo sara' mai: i soldi sparivano cosi'.
 */
async function consegnaArretrati() {
  if (!sonoIlPostino()) return 0;

  const giacenza = game.messages.filter(m => m.flags?.[MODULO]?.tipo);
  for (const messaggio of giacenza) {
    const f = messaggio.flags[MODULO];
    if (f.accredito?.su) await applicaAccredito(f);
    if (f.applica?.su) await applicaRemoto(f);
    await consegna(messaggio);
  }

  if (giacenza.length) console.log(`cprx-agent | consegnate ${giacenza.length} buste`);
  return giacenza.length;
}

/* --- invio e lettura ------------------------------------------------- */

async function invia(dati) {
  const daAttore = dati.daAttore ?? null;
  const aAttore = dati.aAttore ?? null;
  const aAttori = (Array.isArray(dati.aAttori) ? dati.aAttori : []).filter(Boolean);

  const carico = {
    ...dati,
    idVoce: foundry.utils.randomID(),
    daAttore: daAttore?.id ?? null,
    aAttore: aAttore?.id ?? null,
    aAttori: aAttori.map(a => a.id),
    daNome: dati.daNome ?? daAttore?.name ?? (dati.daMaster ? (identitaPerNumero(dati.da)?.nome ?? "") : ""),
    aNome: dati.aNome ?? aAttore?.name ?? (dati.aMaster ? (identitaPerNumero(dati.a)?.nome ?? "") : ""),
    // In un gruppo il numero non si copre: entrarci vuol dire mostrarlo a
    // tutti quelli che ci sono dentro, e un `???` in mezzo a sei persone
    // non sarebbe copertura, sarebbe un buco nell'elenco dei membri.
    anonimo: dati.idGruppo ? false : (dati.anonimo ?? nascondoCon(daAttore, dati.a)),
    quando: Date.now(), mondo: oraMondo()
  };

  // La classe sulla busta serve al foglio di stile: nasconde la riga in
  // chat senza aspettare l'hook, cosi' non lampeggia nemmeno per un frame.
  // Nell'intestazione il numero non ci va se e' coperto: la busta e'
  // nascosta e dura un istante, ma quell'istante arriva a tutti i client.
  return ChatMessage.create({
    speaker: { alias: carico.anonimo ? "AGENT" : `AGENT ${carico.da ?? ""}`.trim() },
    content: `<div class="cprx-busta">${cartaChat(carico)}</div>`,
    whisper: ascoltatori(daAttore, aAttore, ...aAttori),
    flags: { [MODULO]: carico }
  });
}

/**
 * Una riga dentro un gruppo: **una busta sola** per tutti i membri, e il
 * postino ne scrive una copia sulla scheda di ognuno.
 *
 * Chi manda non e' per forza un attore: dal numero libero del master il
 * mittente e' `daMaster`, e il numero del master fra i membri diventa
 * `aMaster` — cosi' il postino archivia anche nell'impostazione di mondo.
 *
 * Torna `false` (e avvisa) se non e' rimasto nessuno a cui consegnare.
 */
async function spedisciAlGruppo({
  idGruppo, nomeGruppo = "", membri = [], testo, immagine = "",
  da, daAttore = null, daNome = "", daMaster = false
} = {}) {
  const numeri = [...new Set(membri.map(n => normalizzaNumero(n)).filter(Boolean))];
  const mio = normalizzaNumero(da);
  const destinatari = numeri.filter(n => n !== mio);

  if (!destinatari.length) {
    ui.notifications.warn(game.i18n.localize("CPRX.GruppoPochiMembri"));
    return false;
  }

  const delMaster = numeriMaster();
  const attori = [];
  const spenti = [];
  let aMaster = false;

  for (const numero of destinatari) {
    if (delMaster.has(numero)) { aMaster = true; continue; }
    const attore = attorePerNumero(numero);
    if (attore) attori.push(attore);
    else spenti.push(numero);
  }

  if (!attori.length && !aMaster) {
    ui.notifications.warn(game.i18n.format("CPRX.NumeroInesistente",
      { numero: spenti.join(", ") || "—" }));
    return false;
  }

  // Un numero spento non ferma il gruppo: gli altri il messaggio lo devono
  // ricevere lo stesso, e chi scrive deve sapere chi e' rimasto fuori.
  if (spenti.length) {
    ui.notifications.warn(game.i18n.format("CPRX.GruppoNumeriSpenti",
      { numeri: spenti.join(", ") }));
  }

  await invia({
    tipo: TIPO.SMS,
    testo,
    immagine,
    da: mio,
    a: null,
    idGruppo,
    nomeGruppo,
    membri: numeri,
    daAttore,
    daNome,
    daMaster,
    aAttore: null,
    aAttori: attori,
    aMaster
  });
  return true;
}

/**
 * Carta pubblica: quello che l'App fa al tavolo lo vedono tutti. Serve per le
 * azioni che hanno un effetto sulla scena, non per la corrispondenza privata.
 */
async function annuncia(attore, icona, titolo, testo, tiri = []) {
  return ChatMessage.create({
    speaker: ChatMessage.getSpeaker({ actor: attore }),
    content: `<div class="cprx-carta">
      <header class="cprx-carta-testata">
        <i class="${icona}"></i>
        <span class="cprx-carta-titolo">${esc(titolo)}</span>
      </header>
      <p class="cprx-carta-testo">${esc(testo)}</p>
    </div>`,
    rolls: tiri
  });
}

/** Le buste ancora in giacenza che toccano questo Agent. */
function giacenza(attore) {
  const id = attore?.id;
  if (!id) return [];

  const voci = [];
  for (const messaggio of game.messages) {
    const f = messaggio.flags?.[MODULO];
    if (!f?.tipo || !TIPI_DA_ARCHIVIARE.has(f.tipo)) continue;
    const altri = Array.isArray(f.aAttori) ? f.aAttori : [];
    if (f.daAttore !== id && f.aAttore !== id && !altri.includes(id)) continue;
    voci.push({ ...f, quando: f.quando ?? messaggio.timestamp });
  }
  return voci;
}

/**
 * Tutto il traffico che tocca questo Agent, dal piu' vecchio al piu' nuovo:
 * quello gia' archiviato sulla scheda piu' quello ancora in giacenza, senza
 * doppioni. Cosi' il giro funziona anche mentre nessun GM e' collegato.
 */
function traffico(attore) {
  if (!attore) return [];

  const viste = new Set();
  const voci = [];

  for (const voce of [...filo(attore), ...giacenza(attore)]) {
    if (voce.idVoce) {
      if (viste.has(voce.idVoce)) continue;
      viste.add(voce.idVoce);
    }
    voci.push(voce);
  }

  return voci.sort((a, b) => a.quando - b.quando);
}

/**
 * I fili di questo Agent: uno per numero, piu' uno per ogni gruppo.
 *
 * La chiave e' il numero dell'altro capo, oppure `g:<id>` per un gruppo —
 * e' quella che finisce in `stato.conversazione` e nella mappa `letti`.
 */
function conversazioni(attore) {
  const letti = attore.getFlag(MODULO, "letti") ?? {};
  const gruppi = new Map();

  for (const voce of traffico(attore)) {
    if (voce.tipo !== TIPO.SMS && voce.tipo !== TIPO.CHIAMATA) continue;

    const uscente = voce.daAttore === attore.id;
    const diGruppo = !!voce.idGruppo;
    const numero = diGruppo ? null : (uscente ? voce.a : voce.da);
    if (!diGruppo && !numero) continue;

    const chiave = diGruppo ? chiaveGruppo(voce.idGruppo) : numero;

    const gruppo = gruppi.get(chiave)
      ?? { chiave, numero, gruppo: diGruppo, idGruppo: voce.idGruppo ?? null,
           membri: [], nomeGruppo: "",
           voci: [], ultimo: 0, nonLetti: 0, presentazioni: 0, inChiaro: 0 };

    // L'elenco dei membri e il nome sono quelli dell'ultima voce arrivata:
    // chi entra o esce lo fa scrivendo una riga nuova con l'elenco cambiato.
    if (diGruppo) {
      const membri = membriDi(voce);
      if (membri.length) gruppo.membri = membri;
      if (voce.nomeGruppo) gruppo.nomeGruppo = voce.nomeGruppo;
    }

    // La copertura si conta qui, sulle voci grezze, prima che le chiamate si
    // accorpino: una chiamata e' fatta di piu' messaggi e gli ultimi sono
    // spesso miei, quindi la riga accorpata direbbe "in chiaro" anche quando
    // a chiamare era un numero coperto.
    // Un gruppo non si copre: chi ci scrive dentro mostra il numero a tutti
    // quelli che ci sono, e il conto della copertura qui non si fa nemmeno.
    if (!diGruppo && !uscente && vocePresenta(voce)) {
      gruppo.presentazioni += 1;
      if (!voce.anonimo) gruppo.inChiaro += 1;
    }

    // Una chiamata e' fatta di piu' messaggi (squillo, risposta, chiusura) ma
    // nel filo deve restare una riga sola, quella con lo stato piu' recente.
    const precedente = voce.tipo === TIPO.CHIAMATA
      ? gruppo.voci.findIndex(v => v.idChiamata === voce.idChiamata)
      : -1;

    if (precedente >= 0) {
      gruppo.voci[precedente] = { ...voce, uscente: gruppo.voci[precedente].uscente };
    } else {
      gruppo.voci.push({ ...voce, uscente });
      if (!uscente && voce.quando > (letti[chiave] ?? 0)) gruppo.nonLetti += 1;
    }

    gruppo.ultimo = Math.max(gruppo.ultimo, voce.quando);
    gruppi.set(chiave, gruppo);
  }

  for (const gruppo of gruppi.values()) {
    if (gruppo.gruppo) {
      gruppo.coperto = false;
      gruppo.nome = gruppo.nomeGruppo || nomeGruppoPredefinito(gruppo.membri);
      gruppo.etichettaNumero = "";
      continue;
    }

    // Coperto finche' nessuno si e' presentato in chiaro: le proprie risposte
    // non scoprono niente, una riga in chiaro dell'altro si'.
    gruppo.coperto = gruppo.presentazioni > 0 && gruppo.inChiaro === 0 && !vedoInChiaro();
    gruppo.nome = gruppo.coperto
      ? etichettaCoperta()
      : (nomePerNumero(attore, gruppo.numero) || gruppo.numero);
    // Coperto vuol dire coperto: il numero non si mostra da nessuna parte.
    gruppo.etichettaNumero = gruppo.coperto ? "" : gruppo.numero;
  }
  return [...gruppi.values()].sort((a, b) => b.ultimo - a.ultimo);
}

/**
 * I fili da mostrare in Messaggi: quelli con almeno un SMS, e senza le voci
 * delle chiamate.
 *
 * **`conversazioni()` continua a leggere anche le chiamate**, e non e' una
 * dimenticanza: e' li' che si conta la copertura, e uno squillo anonimo e'
 * una presentazione a tutti gli effetti (`vocePresenta()`). Togliere le
 * chiamate da quella funzione aprirebbe un filo coperto. Si filtra qui, dove
 * si mostra.
 */
function conversazioniSms(attore) {
  return conversazioni(attore)
    .map(c => ({ ...c, voci: c.voci.filter(v => v.tipo === TIPO.SMS) }))
    .filter(c => c.voci.length > 0);
}

function messaggiNonLetti(attore) {
  return conversazioniSms(attore).reduce((totale, c) => {
    const letti = attore.getFlag(MODULO, "letti") ?? {};
    const soglia = letti[c.chiave] ?? 0;
    return totale + c.voci.filter(v => !v.uscente && v.quando > soglia).length;
  }, 0);
}

/** `chiave` e' un numero, oppure `g:<id>` per un gruppo. */
async function segnaLetta(attore, chiave) {
  if (!attore?.isOwner) return;
  const letti = { ...(attore.getFlag(MODULO, "letti") ?? {}) };
  letti[chiave] = Date.now();
  await attore.setFlag(MODULO, "letti", letti);
}

/* --- la posta di ZPost: cosa e' gia' stato letto ---------------------- */

/**
 * Una mail si legge una alla volta, non per filo: la posta non ha fili, e
 * aprire la casella non vuol dire aver letto tutto quello che c'e' dentro.
 * Per questo il segno non sta in `letti` (una soglia per filo) ma in un
 * elenco di identificativi, `zpostLette`, potato a ogni scrittura su
 * quelli che l'archivio ha ancora: una mail caduta oltre `limiteFilo` non
 * ha bisogno di restare segnata.
 */
function postaLette(attore) {
  return new Set(attore?.getFlag(MODULO, "zpostLette") ?? []);
}

/** Le mail in arrivo non ancora aperte, dalla piu' vecchia. */
function postaNonLetta(attore) {
  if (!attore) return [];
  const lette = postaLette(attore);
  return traffico(attore).filter(v =>
    v.tipo === TIPO.EMAIL && v.daAttore !== attore.id && !lette.has(v.idVoce));
}

async function segnaPostaLetta(attore, idVoce) {
  if (!attore?.isOwner || !idVoce) return;
  const lette = postaLette(attore);
  if (lette.has(idVoce)) return;
  const vive = new Set(traffico(attore)
    .filter(v => v.tipo === TIPO.EMAIL)
    .map(v => v.idVoce));
  const resta = [...lette].filter(id => vive.has(id));
  resta.push(idVoce);
  await attore.setFlag(MODULO, "zpostLette", resta);
}

/** Toglie una mail sola dalla propria scheda: la copia dell'altro resta. */
async function cancellaMail(attore, idVoce) {
  if (!attore?.isOwner || !idVoce) return;
  const resta = filo(attore).filter(v => v.idVoce !== idVoce);
  await attore.setFlag(MODULO, "filo", resta);
}

/** «Re: » una volta sola, anche dopo dieci risposte. */
function oggettoRisposta(oggetto) {
  const pulito = String(oggetto ?? "").replace(/^\s*((re|r|ri)\s*:\s*)+/i, "").trim();
  return pulito ? `Re: ${pulito}` : "";
}

/**
 * Lo stato della chiamata non e' scritto da nessuna parte: si ricava
 * dall'ultima catena di voci con lo stesso `idChiamata`. Cosi' uno squillo
 * senza risposta scade da solo, senza timer da fermare quando la finestra
 * si chiude.
 *
 * **I capi sono N.** Una chiamata di gruppo e' la stessa cosa con dentro
 * `membri` — gli stessi numeri che portano i messaggi di gruppo — e lo stato
 * di ognuno si legge dalle sue voci: chi ha risposto, chi ha rifiutato, chi
 * ha riagganciato. Chi non compare sta ancora squillando.
 *
 * La chiamata e' finita per me quando ho chiuso io, o quando non e' rimasto
 * nessun altro in linea.
 */
function chiamataCorrente(attore) {
  return statoChiamata(traffico(attore), numeroDi(attore), {
    coperti: numeriCoperti(attore),
    // Un PNG del master non ha una scheda: quando chiama, sul display va
    // il nome che il master gli ha dato, non dieci cifre.
    nomeDi: (n) => nomePerNumero(attore, n) || attorePerNumero(n)?.name
      || identitaPerNumero(n)?.nome || n
  });
}

/**
 * La chiamata di un PNG del master. Stessa macchina di un Agent — le voci
 * sono le stesse, cambia solo da dove si leggono — e nessuna copertura: la
 * console vede i nomi, come per i messaggi.
 *
 * Senza `id` cerca su **tutti** i PNG, prima quello attivo: il fixer
 * squilla anche mentre il master sta scrivendo come la poliziotta, e la
 * striscia deve dire a chi stanno telefonando. La chiamata porta
 * `identita`, l'id del PNG che risponde.
 */
function chiamataMaster(id = null) {
  const attiva = identitaMaster();
  const elenco = id
    ? [identitaMaster(id)]
    : [attiva, ...identitaMasterTutte().filter(i => i.id !== attiva.id)];
  for (const identita of elenco) {
    if (!identita.numero) continue;
    const c = statoChiamata(trafficoMaster(identita.id), identita.numero, {
      coperti: new Set(), copre: false,
      nomeDi: (n) => attorePerNumero(n)?.name || identitaPerNumero(n)?.nome || n
    });
    if (c) return { ...c, identita: identita.id, identitaNome: identita.nome || identita.numero };
  }
  return null;
}

/**
 * Il traffico di un PNG del master: il suo archivio nell'impostazione di
 * mondo piu' le buste ancora in giro che lo toccano, come `traffico()` per
 * un attore. Senza le buste uno squillo al master si vedrebbe solo dopo
 * che il postino l'ha archiviato — e dopo 45 secondi non squilla piu'.
 */
function trafficoMaster(id = null) {
  const master = identitaMaster(id);
  if (!master.numero && !master.filo.length) return [];
  const viste = new Set();
  const voci = [];
  const inGiro = [];
  for (const messaggio of game.messages) {
    const f = messaggio.flags?.[MODULO];
    if (!f?.tipo || !TIPI_DA_ARCHIVIARE.has(f.tipo)) continue;
    if (!f.aMaster && !f.daMaster) continue;
    if (!voceDiIdentita(f, master)) continue;
    inGiro.push({ ...f, quando: f.quando ?? messaggio.timestamp });
  }
  for (const voce of [...master.filo, ...inGiro]) {
    if (voce.idVoce) {
      if (viste.has(voce.idVoce)) continue;
      viste.add(voce.idVoce);
    }
    voci.push(voce);
  }
  return voci.sort((a, b) => a.quando - b.quando);
}

/**
 * Quanto c'e' di nuovo per un PNG: messaggi non letti (per filo, con la
 * mappa `letti`) e mail non aperte. E' il pallino accanto al suo nome nella
 * console, e la somma su tutti e' il numero accanto alla voce Posta: un
 * giocatore che scrive al fixer mentre il master parla come la poliziotta
 * deve vedersi lo stesso.
 */
function nuoviMaster(id = null) {
  const master = identitaMaster(id);
  const mio = master.numero;
  if (!mio) return { sms: 0, mail: 0, totale: 0 };
  const lette = new Set(master.mailLette);
  let sms = 0;
  let mail = 0;
  for (const v of trafficoMaster(master.id)) {
    if (normalizzaNumero(v.da) === mio) continue;
    if (v.tipo === TIPO.EMAIL) {
      if (!lette.has(v.idVoce)) mail += 1;
    } else if (v.tipo === TIPO.SMS) {
      const chiave = v.idGruppo ? chiaveGruppo(v.idGruppo) : normalizzaNumero(v.da);
      if ((v.quando ?? 0) > (master.letti[chiave] ?? 0)) sms += 1;
    }
  }
  return { sms, mail, totale: sms + mail };
}

/**
 * Lo stato di una chiamata letto da una lista di voci, dal punto di vista
 * del numero `mio`. Non sa di chi sia il telefono: `chiamataCorrente()` gli
 * passa un Agent, `chiamataMaster()` il numero libero.
 */
function statoChiamata(voci, mio, { coperti = new Set(), copre = true, nomeDi = (n) => n } = {}) {
  const chiamate = voci.filter(v => v.tipo === TIPO.CHIAMATA);
  if (!chiamate.length || !mio) return null;

  const idChiamata = chiamate[chiamate.length - 1].idChiamata;
  const eventi = chiamate.filter(v => v.idChiamata === idChiamata);
  const apertura = eventi[0];

  // I membri sono quelli dell'ultima voce che li porta: chi si aggiunge in
  // corsa manda una voce con l'elenco allargato.
  let membri = [];
  for (const v of eventi) {
    const elenco = membriDi(v);
    if (elenco.length) membri = elenco;
  }
  if (!membri.length) membri = [apertura.da, apertura.a].filter(Boolean);

  // `persa` la scrive chi annulla uno squillo a cui non ha risposto nessuno:
  // vale per tutta la chiamata, non per un capo solo.
  if (eventi.some(v => v.stato === "persa")) return null;

  const statoDi = (numero) => {
    const suoi = eventi.filter(v => normalizzaNumero(v.da) === numero);
    for (let i = suoi.length - 1; i >= 0; i -= 1) {
      if (["risposta", "rifiuto", "chiusa"].includes(suoi[i].stato)) return suoi[i].stato;
    }
    // Chi ha aperto la chiamata e' in linea dal primo squillo.
    return normalizzaNumero(apertura.da) === numero ? "risposta" : "squilla";
  };

  const mioStato = statoDi(mio);
  if (["rifiuto", "chiusa"].includes(mioStato)) return null;

  const altri = membri.filter(n => n !== mio).map(n => ({ numero: n, stato: statoDi(n) }));
  const inLinea = altri.filter(a => a.stato === "risposta");
  const squillano = altri.filter(a => a.stato === "squilla");

  // Nessuno in linea e nessuno che squilla piu': la chiamata e' finita.
  if (!inLinea.length && !squillano.length) return null;

  const risposta = eventi.find(v => v.stato === "risposta");
  const scaduta = !inLinea.length && Date.now() - apertura.quando > DURATA_SQUILLO;
  if (scaduta) return null;
  if (risposta && Date.now() - risposta.quando > DURATA_MASSIMA_CHIAMATA) return null;

  const uscente = normalizzaNumero(apertura.da) === mio;
  const inArrivo = !uscente && mioStato === "squilla";
  const gruppo = membri.length > 2;

  // Il capo di una chiamata a due: e' quello che finisce sul display.
  const numero = uscente ? (altri[0]?.numero ?? apertura.a) : apertura.da;

  // Coperta se squilla anonima, ma anche se sto richiamando un filo coperto:
  // il numero non lo conosco, e il display non deve insegnarmelo. In un
  // gruppo non si copre niente: entrarci vuol dire mostrarsi.
  const coperto = copre && !gruppo && !vedoInChiaro()
    && ((!uscente && !!apertura.anonimo) || coperti.has(numero));

  return {
    idChiamata,
    // «In linea» vuol dire che c'e' qualcun altro dall'altra parte: chi ha
    // chiamato e' in linea per definizione, ma finche' non risponde nessuno
    // la sua schermata deve dire «sto chiamando».
    stato: inLinea.length ? "risposta" : "squilla",
    connesso: inLinea.length > 0 && mioStato === "risposta",
    mioStato,
    inArrivo,
    uscente,
    gruppo,
    coperto,
    numero,
    membri,
    // Chi ha riagganciato sparisce dall'elenco: e' uscito dalla stanza, e
    // lasciarlo scritto farebbe sembrare che ci sia ancora.
    partecipanti: altri.filter(a => a.stato !== "chiusa" && a.stato !== "rifiuto").map(a => ({
      numero: a.numero,
      stato: a.stato,
      inLinea: a.stato === "risposta",
      squilla: a.stato === "squilla",
      nome: (!gruppo && coperto) ? etichettaCoperta() : nomeDi(a.numero),
      etichettaNumero: (!gruppo && coperto) ? "" : a.numero
    })),
    etichettaNumero: coperto ? "" : (gruppo ? "" : numero),
    // Il nome di una chiamata di gruppo conta chi c'e' adesso, non chi c'era
    // all'inizio: se due se ne vanno, «Gruppo · 5» sarebbe una bugia.
    nome: gruppo
      ? (apertura.nomeGruppo
          || nomeGruppoPredefinito([mio, ...inLinea.map(a => a.numero), ...squillano.map(a => a.numero)]))
      : (coperto ? etichettaCoperta() : (nomeDi(numero) || (uscente ? apertura.aNome : apertura.daNome))),
    idGruppo: apertura.idGruppo ?? null,
    nomeGruppo: apertura.nomeGruppo ?? "",
    daQuando: apertura.quando,
    rispostaQuando: risposta?.quando ?? null,
    scadeFra: inLinea.length ? 0 : Math.max(0, DURATA_SQUILLO - (Date.now() - apertura.quando))
  };
}

/**
 * Manda una voce di chiamata a tutti i capi: una busta sola, come per i
 * messaggi di gruppo. Vale anche per la telefonata a due — li' `membri` ha
 * due numeri e cambia solo quello.
 */
async function spedisciChiamata({
  idChiamata, stato, membri = [], da, daAttore = null, daNome = "", daMaster = false,
  idGruppo = null, nomeGruppo = "", durata = null, anonimo = undefined
} = {}) {
  const numeri = [...new Set(membri.map(n => normalizzaNumero(n)).filter(Boolean))];
  const mio = normalizzaNumero(da);
  const destinatari = numeri.filter(n => n !== mio);
  if (!destinatari.length) return false;

  const delMaster = numeriMaster();
  const attori = [];
  let aMaster = false;

  for (const numero of destinatari) {
    if (delMaster.has(numero)) { aMaster = true; continue; }
    const attore = attorePerNumero(numero);
    if (attore) attori.push(attore);
  }
  if (!attori.length && !aMaster) return false;

  const gruppo = numeri.length > 2;

  await invia({
    tipo: TIPO.CHIAMATA,
    stato,
    idChiamata,
    da: mio,
    // A due capi il destinatario resta scritto: e' quello che leggono le
    // viste vecchie e il registro di sistema.
    a: gruppo ? null : destinatari[0],
    membri: numeri,
    idGruppo,
    nomeGruppo,
    durata,
    daAttore,
    daNome,
    daMaster,
    aAttore: gruppo ? null : attori[0] ?? null,
    aAttori: gruppo ? attori : attori.slice(1),
    aMaster,
    // In un gruppo il numero non si copre, come per i messaggi.
    anonimo: gruppo ? false : anonimo
  });
  return true;
}

/** «mm:ss» da un istante in millisecondi veri: il cronometro di una telefonata. */
function durataDa(da) {
  if (!da) return "00:00";
  const secondi = Math.max(0, Math.round((Date.now() - da) / 1000));
  return `${String(Math.floor(secondi / 60)).padStart(2, "0")}:${String(secondi % 60).padStart(2, "0")}`;
}

/** Come si chiama, a schermo, l'esito di una telefonata. */
const ESITO_CHIAMATA = {
  fatta: "CPRX.ChiamataFatta",
  ricevuta: "CPRX.ChiamataRicevuta",
  persa: "CPRX.ChiamataPersa"
};

/**
 * Lo storico delle chiamate, dalla piu' recente. Una telefonata e' fatta di
 * piu' voci con lo stesso `idChiamata`: qui diventano una riga sola, con
 * l'esito ricavato dalla catena — persa se non c'e' mai stata una risposta.
 *
 * Sta qui e non nei messaggi: su un telefono le chiamate stanno nel telefono.
 * La copertura la applica chi rende (`#coperto()`), come ovunque.
 */
function chiamateRecenti(attore, quante = 40) {
  const righe = new Map();

  for (const voce of traffico(attore)) {
    if (voce.tipo !== TIPO.CHIAMATA) continue;
    const id = voce.idChiamata;
    if (!id) continue;

    const uscente = voce.daAttore === attore.id;
    const riga = righe.get(id) ?? {
      idChiamata: id,
      quando: voce.quando,
      mondo: voce.mondo,
      uscente,
      numero: uscente ? voce.a : voce.da,
      nome: uscente ? voce.aNome : voce.daNome,
      anonimo: !uscente && !!voce.anonimo,
      membri: [],
      nomeGruppo: voce.nomeGruppo ?? "",
      risposta: false
    };

    if (Array.isArray(voce.membri) && voce.membri.length) riga.membri = membriDi(voce);
    if (voce.nomeGruppo) riga.nomeGruppo = voce.nomeGruppo;
    if (voce.stato === "risposta") riga.risposta = true;
    if (voce.quando >= riga.quando) {
      riga.quando = voce.quando;
      riga.mondo = voce.mondo;
    }

    righe.set(id, riga);
  }

  return [...righe.values()]
    .sort((a, b) => b.quando - a.quando)
    .slice(0, quante)
    .map(r => ({
      ...r,
      gruppo: r.membri.length > 2,
      // Tre esiti, come su un telefono: fatta, ricevuta, persa.
      esito: r.uscente ? "fatta" : (r.risposta ? "ricevuta" : "persa")
    }));
}

/** Quante chiamate perse non ancora guardate: il pallino sull'icona Phone. */
function chiamatePerse(attore) {
  const visto = Number(attore?.getFlag(MODULO, "chiamateViste")) || 0;
  return chiamateRecenti(attore)
    .filter(r => r.esito === "persa" && r.quando > visto)
    .length;
}

function sfidaAperta(attore) {
  const sfide = traffico(attore).filter(v => v.tipo === TIPO.SFIDA);
  if (!sfide.length) return null;

  const eventi = sfide.filter(v => v.idSfida === sfide[sfide.length - 1].idSfida);
  if (eventi[eventi.length - 1].stato !== "invito") return null;

  const apertura = eventi[0];
  if (Date.now() - apertura.quando > DURATA_INVITO) return null;

  return { ...apertura, inArrivo: apertura.aAttore === attore.id };
}

/* --- NCPD: lo schedario del GM ---------------------------------------- */

/**
 * Il casellario e' un'impostazione di mondo, non un compendio: ci scrive solo
 * il GM, lo legge chiunque abbia l'App. Chi non e' schedato non risulta —
 * l'App non inventa niente, e' il GM a decidere chi ci finisce dentro.
 */
function schedario() {
  const dati = game.settings.get(MODULO, "ncpdSchedario");
  return Array.isArray(dati?.voci) ? dati.voci : [];
}

async function scriviSchedario(voci) {
  return game.settings.set(MODULO, "ncpdSchedario", { voci });
}


/* --- la carta che finisce in chat ------------------------------------ */

function cartaChat(f) {
  const T = (chiave, dati = {}) => game.i18n.format(chiave, dati);

  const testata = (icona, titolo, riga) => `
    <header class="cprx-carta-testata">
      <i class="${icona}"></i>
      <span class="cprx-carta-titolo">${esc(titolo)}</span>
      ${riga ? `<span class="cprx-carta-riga">${esc(riga)}</span>` : ""}
    </header>`;

  // Il mittente coperto resta coperto anche qui dentro: la busta e' nascosta
  // e viene cancellata, ma finche' esiste il suo contenuto sta sui client di
  // tutti, e scriverci il numero sarebbe stato darlo via.
  const mittente = f.anonimo ? T("CPRX.Sconosciuto") : (f.daNome || f.da);
  // In un gruppo il capo dall'altra parte non e' un numero ma un elenco: la
  // scia dice il nome del gruppo e quanti sono.
  const capo = f.idGruppo
    ? `${f.nomeGruppo || T("CPRX.GruppoTitolo")} (${(f.membri ?? []).length})`
    : (f.a ?? T("CPRX.Servizio"));
  const scia = `${f.anonimo ? T("CPRX.Sconosciuto") : (f.da ?? "?")} → ${capo}`;

  switch (f.tipo) {
    case TIPO.SMS:
      return `<div class="cprx-carta cprx-carta--sms">
        ${testata(f.idGruppo ? "fa-solid fa-users" : "fa-solid fa-comment-sms", mittente, scia)}
        <p class="cprx-carta-testo">${esc(f.testo)}</p>
      </div>`;

    case TIPO.CHIAMATA: {
      const chiavi = {
        squilla: "CPRX.CartaChiamataSquilla",
        risposta: "CPRX.CartaChiamataRisposta",
        rifiuto: "CPRX.CartaChiamataRifiuto",
        chiusa: "CPRX.CartaChiamataChiusa",
        persa: "CPRX.CartaChiamataPersa"
      };
      const testo = T(chiavi[f.stato] ?? chiavi.squilla, {
        da: mittente, a: f.aNome || f.a, durata: f.durata ?? "—"
      });
      return `<div class="cprx-carta cprx-carta--chiamata">
        ${testata("fa-solid fa-phone", mittente, scia)}
        <p class="cprx-carta-testo">${esc(testo)}</p>
      </div>`;
    }

    case TIPO.EMAIL:
      return `<div class="cprx-carta cprx-carta--email">
        ${testata("fa-solid fa-envelope", mittente, scia)}
        <p class="cprx-carta-riga">${esc(f.oggetto || T("CPRX.ZpostSenzaOggetto"))}</p>
        <p class="cprx-carta-testo">${esc(f.testo)}</p>
      </div>`;

    case TIPO.GARDEN:
      return `<div class="cprx-carta cprx-carta--garden">
        ${testata("fa-solid fa-seedling", T("CPRX.AppGardenTitolo"), mittente)}
        <p class="cprx-carta-testo">${esc(f.testo)}</p>
      </div>`;

    case TIPO.SFIDA:
      return `<div class="cprx-carta cprx-carta--sfida">
        ${testata("fa-solid fa-gamepad", T("CPRX.CartaSfidaTitolo"), scia)}
        <p class="cprx-carta-testo">${esc(T(
          f.stato === "invito" ? "CPRX.CartaSfidaInvito" : "CPRX.CartaSfidaRifiuto",
          { da: mittente, a: f.aNome || f.a }))}</p>
      </div>`;

    case TIPO.ESITO:
      return `<div class="cprx-carta cprx-carta--esito">
        ${testata("fa-solid fa-gamepad", T("CPRX.CartaDuelloTitolo"), scia)}
        <p class="cprx-carta-testo">${esc(f.riassunto)}</p>
        ${f.conseguenza ? `<p class="cprx-carta-nota">${esc(f.conseguenza)}</p>` : ""}
      </div>`;

    case TIPO.SERVIZIO:
      return `<div class="cprx-carta cprx-carta--servizio">
        ${testata("fa-solid fa-tower-broadcast", f.titolo ?? T("CPRX.Servizio"), scia)}
        <p class="cprx-carta-testo">${esc(f.testo)}</p>
      </div>`;

    default:
      return `<div class="cprx-carta"><p class="cprx-carta-testo">${esc(f.testo ?? "")}</p></div>`;
  }
}

/* ------------------------------------------------------------------ */
/* Meccaniche delle App                                                 */
/*                                                                      */
/* Le conseguenze si applicano da sole. Ogni scrittura sulla scheda      */
/* passa da un percorso cercato a runtime e sta dentro un try: se il     */
/* sistema cambia nomi, l'App degrada a carta in chat invece di          */
/* rompersi.                                                             */
/* ------------------------------------------------------------------ */

const PERCORSI_STATISTICA = ["stats.%.value", "stats.%.max", "%.value", "%"];

function statistica(attore, nome) {
  for (const modello of PERCORSI_STATISTICA) {
    const valore = Number(foundry.utils.getProperty(attore?.system ?? {}, modello.replace("%", nome)));
    if (Number.isFinite(valore)) return valore;
  }
  return 0;
}

/** Tiro da Cyberpunk RED: 1d10, il 10 esplode e l'1 morde. */
async function tiroCpr(modificatore = 0) {
  const primo = await new Roll("1d10").evaluate();
  let dado = primo.total;
  let nota = "";

  if (primo.total === 10) {
    const extra = await new Roll("1d10").evaluate();
    dado += extra.total;
    nota = "critico";
  } else if (primo.total === 1) {
    const extra = await new Roll("1d10").evaluate();
    dado -= extra.total;
    nota = "fumble";
  }

  return { totale: dado + modificatore, dado, modificatore, nota };
}

/**
 * Con che nome l'Agent si rivolge al proprietario: "handle" o "nome". Sono
 * le uniche due possibilita' — il campo libero dove scrivevi un terzo nome
 * qualsiasi non c'e' piu'.
 */
function salutoCon(attore) {
  return attore?.getFlag(MODULO, "saluto") === "nome" ? "nome" : "handle";
}

/** Handle e nome vero, con i ripieghi: senza handle vale il nome dell'attore. */
function identita(attore) {
  const handle = (attore?.getFlag(MODULO, "handle") ?? "").trim();
  const nome = (attore?.getFlag(MODULO, "nomeVero") ?? "").trim();
  return {
    handle: handle || attore?.name || "",
    nome: nome || attore?.name || ""
  };
}

/**
 * Numero di serie: e' flavor, ma nasce dall'id dell'attore e quindi resta
 * lo stesso per sempre. Un dato finto che cambia a ogni apertura si nota
 * subito e fa sembrare rotto tutto il resto.
 */
/**
 * Il numero della carta e la sua scadenza. Non sono dati: sono cifre di
 * facciata, ricavate dall'identificativo dell'attore come il seriale, e
 * quindi stabili — la stessa carta a ogni apertura. Il mezzo numero coperto
 * (`4471 ·· ·· 8820`) e' quello che una banca stampa davvero.
 */
function numeroCarta(attore) {
  const id = attore?.id ?? "";
  let a = 0, b = 0;
  for (let i = 0; i < id.length; i++) {
    a = (a * 41 + id.charCodeAt(i)) % 10000;
    b = (b * 43 + id.charCodeAt(i)) % 10000;
  }
  const q = (n) => String(n).padStart(4, "0");
  return `${q(a)} ·· ·· ${q(b)}`;
}

function scadenzaCarta(attore) {
  const id = attore?.id ?? "";
  let m = 0;
  for (let i = 0; i < id.length; i++) m = (m * 17 + id.charCodeAt(i)) % 12;
  const anno = istante().getUTCFullYear() + 3;
  return `${String(m + 1).padStart(2, "0")}/${String(anno % 100).padStart(2, "0")}`;
}

function serialeDi(attore) {
  const id = attore?.id ?? "";
  let a = 0, b = 0;
  for (let i = 0; i < id.length; i++) {
    a = (a * 31 + id.charCodeAt(i)) % 46656;
    b = (b * 37 + id.charCodeAt(i)) % 46656;
  }
  const base36 = (n) => n.toString(36).toUpperCase().padStart(3, "0");
  return `CR-${base36(a)}-${base36(b)}`;
}

/* --- la prima accensione ---------------------------------------------- */

/**
 * Un Agent appena tirato fuori dalla scatola non e' il telefono di nessuno:
 * non sa come ti chiami, che sfondo vuoi, dove abiti. Prima di lasciarti
 * entrare fa la stessa cosa che fa un telefono vero — chiede.
 *
 * Il segno che l'ha gia' fatto e' il flag `setup`. E' una sola chiave e non
 * un conto dei passi: mezzo setup non esiste, o l'hai finito o lo rifai.
 *
 * Le domande sono quelle a cui il modulo sa gia' rispondere da solo se non
 * gliele fai — handle, saluto, tema, sfondo, alloggio, vitto, Agent interno.
 * Nessuna e' una meccanica nuova: e' la stessa roba delle Impostazioni e di
 * Casa, chiesta una volta invece che cercata in due schermate.
 */
const SETUP_PASSI = ["avvio", "identita", "aspetto", "casa", "dispositivo"];

/**
 * Nomi di strada da cui pescare, per chi al passo dell'identita' resta a
 * guardare il campo vuoto. Sono un suggerimento, non una scelta: il campo
 * resta scrivibile e la pillola lo riempie e basta.
 *
 * Sono un **elenco chiuso** spedito col modulo, come gli sfondi, e non si
 * traducono: un nome di strada e' un nome proprio.
 */
const HANDLE_SUGGERITI = [
  "Nomad", "Static", "Vixen", "Crash", "Halo", "Fuse", "Nyx", "Rook",
  "Ghost", "Sable", "Wire", "Cinder", "Vega", "Ronin", "Echo", "Kestrel",
  "Molotov", "Zenit", "Bishop", "Onyx", "Rasp", "Vetro", "Quarzo", "Lupo"
];

/** Quanti suggerimenti si mostrano. */
const HANDLE_QUANTI = 6;

/**
 * Sei nomi, sempre gli stessi per quel personaggio: nascono dal suo
 * identificativo, come il seriale e come l'onda del braindance. Sei nomi che
 * cambiano a ogni ridisegno sarebbero una slot machine, non un suggerimento.
 */
function handleSuggeriti(attore) {
  const testo = String(attore?.id ?? "");
  let seme = 7;
  for (let i = 0; i < testo.length; i++) seme = (seme * 31 + testo.charCodeAt(i)) % 2147483647;

  const rimasti = HANDLE_SUGGERITI.slice();
  const scelti = [];
  while (scelti.length < HANDLE_QUANTI && rimasti.length) {
    seme = (seme * 1103515245 + 12345) % 2147483648;
    scelti.push(rimasti.splice(seme % rimasti.length, 1)[0]);
  }
  return scelti;
}

function setupFatto(attore) {
  // Una volta che il setup e' cominciato decide solo il flag. Senza questo
  // ramo il primo passo si sabotava da solo: scrivi l'handle, l'euristica
  // qui sotto vede un Agent «gia' usato» e ti butta fuori a meta' giro.
  const segno = attore?.getFlag(MODULO, "setup");
  if (segno) return segno.fatto === true;

  // Un Agent gia' usato non si fa riconfigurare: il setup e' arrivato dopo,
  // e senza questo controllo il primo aggiornamento avrebbe messo la
  // schermata di benvenuto davanti a chi gioca con quel telefono da mesi.
  // Basta un segno di vita — un handle scritto, una voce in rubrica, un
  // messaggio in archivio.
  const dati = attore?.flags?.[MODULO] ?? {};
  return !!(dati.handle || dati.nomeVero
    || (Array.isArray(dati.contatti) && dati.contatti.length)
    || (Array.isArray(dati.filo) && dati.filo.length));
}

/**
 * Il ripristino: il telefono torna come appena comprato e riparte dal setup.
 *
 * Cancella quello che sta **sul dispositivo** — identita', preferenze,
 * rubrica, note, lavori, archivio, registro della banca. Non tocca la scheda
 * del personaggio (eddies e reputazione sono suoi, non del telefono) e non
 * tocca le App comprate: quelle sono pagate, e un ripristino non ti
 * ripresenta il conto. Si riscaricano da sole, come dopo un Agent bruciato.
 */
const CHIAVI_RIPRISTINO = [
  "setup", "handle", "nomeVero", "saluto", "gps", "agentInterno", "sfondo",
  "contatti", "note", "lavori", "banca", "filo", "letti", "chiamateViste", "zpostLette",
  "richiesteChiuse", "casa", "corp", "calendario", "downtime",
  "fortify", "medscan", "ziggurat", "watchbox", "brainwasher", "bigiaaa",
  "hustool", "roachrace", "elflines", "sentinel", "patchpro", "braindance",
  "gladiatore", "bannerVisto"
];

async function ripristinaAgent(attore) {
  if (!attore?.isOwner) return false;
  const cancella = {};
  for (const chiave of CHIAVI_RIPRISTINO) cancella[`flags.${MODULO}.-=${chiave}`] = null;
  await attore.update(cancella);
  return true;
}

/**
 * L'Agent e' un oggetto: senza quello in inventario il telefono non ce
 * l'hai, e il tasto per aprirlo non deve nemmeno comparire.
 *
 * Il nome e' l'unico appiglio: nel sistema l'Agent e' gear come tutto il
 * resto, e non porta niente che lo distingua a livello di dati.
 *
 * Il confronto e' volutamente largo. Il sistema traduce i compendi con
 * babele, e nelle sue tabelle l'oggetto si chiama "Agent", "Agente",
 * "Agent Interno", "Agente interno", "Internal Agent", "Interner Agent",
 * "Agent wewnetrzny": un `\bagent\b` avrebbe fatto sparire il tasto a
 * tutti i tavoli che giocano in italiano. Vale anche per l'Agent interno,
 * che e' un Agent a tutti gli effetti.
 */
const NOMI_AGENT = /agent/i;
// Oggetti che hanno "Agent" nel nome ma non sono un Agent: il «Gioco
// Segotari Agent» dei Compendi Extra e' una cartuccia da 20 E$, e con la sola
// regola larga bastava averla in tasca per avere il telefono.
const NOMI_NON_AGENT = /\b(gioc[oh]i?|games?)\b/i;

function eOggettoAgent(nome) {
  return NOMI_AGENT.test(nome ?? "") && !NOMI_NON_AGENT.test(nome ?? "");
}

function haOggettoAgent(attore) {
  return (attore?.items ?? []).some(i => eOggettoAgent(i.name));
}

/**
 * Chi puo' aprire l'Agent di questo attore. Il master passa sempre: gli
 * serve poter guardare dentro il telefono di chiunque, anche di un NPC a
 * cui non ha mai messo l'oggetto in tasca. L'impostazione di mondo
 * `richiediOggetto` toglie del tutto il vincolo per i tavoli che l'Agent
 * lo danno per scontato.
 */
function puoAvereAgent(attore) {
  if (!attore) return false;
  if (game.user.isGM) return true;
  if (!game.settings.get(MODULO, "richiediOggetto")) return true;
  return haOggettoAgent(attore);
}

function haAgentInterno(attore) {
  if (attore.getFlag(MODULO, "agentInterno")) return true;
  return (attore.items ?? []).some(i =>
    NOMI_AGENT.test(i.name ?? "") && /intern|impiant|wewn/i.test(i.name ?? ""));
}

function agentDistrutto(attore) {
  return attore?.getFlag(MODULO, "agentDistrutto") === true;
}

const NOMI_COMMOZIONE = /commozione|concussion/i;

/** Pesca la ferita critica dai compendi. Se non c'e', restituisce null. */
async function applicaCommozione(attore) {
  for (const pacchetto of game.packs.filter(p => p.documentName === "Item")) {
    let indice;
    try {
      indice = await pacchetto.getIndex();
    } catch (errore) {
      continue;
    }
    const voce = indice.contents.find(v =>
      /critical/i.test(v.type ?? "") && NOMI_COMMOZIONE.test(v.name ?? ""));
    if (!voce) continue;

    try {
      const documento = await pacchetto.getDocument(voce._id);
      await attore.createEmbeddedDocuments("Item", [documento.toObject()]);
      return documento.name;
    } catch (errore) {
      console.warn("cprx-agent | ferita critica non applicabile:", errore);
      return null;
    }
  }
  return null;
}

/* --- casa e vitto ----------------------------------------------------- */

/**
 * Gli alloggi del manuale, col canone mensile. Il Corporativo non paga: la
 * casa gliela da' l'azienda, ed e' anche il guinzaglio — se perde il posto
 * perde pure il tetto, ma quello e' un fatto da giocare, non da automatizzare.
 */
const ALLOGGI = {
  cubicolo: { etichetta: "CPRX.CasaCubicolo", canone: 200 },
  conapt: { etichetta: "CPRX.CasaConapt", canone: 1000 },
  conaptCorp: { etichetta: "CPRX.CasaConaptCorp", canone: 2000, corporativo: true },
  villa: { etichetta: "CPRX.CasaVilla", canone: 5000, corporativo: true },
  strada: { etichetta: "CPRX.CasaStrada", canone: 0 }
};

/** I livelli di vitto: quanto spendi al mese per mangiare. */
const VITTO = {
  kibble: { etichetta: "CPRX.VittoKibble", costo: 100 },
  generico: { etichetta: "CPRX.VittoGenerico", costo: 500 },
  buono: { etichetta: "CPRX.VittoBuono", costo: 1000 }
};

/**
 * Le tabelle qui sopra sono quelle del manuale, e restano dove sono: sono la
 * regola scritta. Ma non sono l'unica verita' — il master puo' aggiungere
 * alloggi e vitti suoi e cambiare i canoni di serie, e quello sta
 * nell'impostazione di mondo `casaExtra`:
 *
 *   { alloggi: [{ chiave, nome, canone }], vitti: [...], canoni: { chiave: n } }
 *
 * Una voce del manuale porta `etichetta` (chiave di lingua), una homebrew
 * porta `nome` (testo scritto dal master): `etichettaCasa()` risolve tutti e
 * due i casi, e nessun chiamante deve sapere quale dei due ha in mano.
 *
 * **Nessuno legge piu' `ALLOGGI` e `VITTO` direttamente.** Si passa da
 * `alloggi()` e `vitti()`, altrimenti un canone cambiato dal master vale in
 * una schermata e non nell'altra.
 */
function casaExtra() {
  const dati = game.settings.get(MODULO, "casaExtra") ?? {};
  return {
    alloggi: Array.isArray(dati.alloggi) ? dati.alloggi : [],
    vitti: Array.isArray(dati.vitti) ? dati.vitti : [],
    canoni: (dati.canoni && typeof dati.canoni === "object") ? dati.canoni : {}
  };
}

async function scriviCasaExtra(dati) {
  return game.settings.set(MODULO, "casaExtra", { ...casaExtra(), ...dati });
}

/** Il nome da mostrare: chiave di lingua per il manuale, testo per l'homebrew. */
function etichettaCasa(def) {
  if (!def) return "";
  return def.etichetta ? game.i18n.localize(def.etichetta) : (def.nome || "—");
}

function tabellaCasa(base, chiaveCosto, elenco) {
  const extra = casaExtra();
  const fuse = {};

  for (const [chiave, def] of Object.entries(base)) {
    const scostamento = Number(extra.canoni?.[chiave]);
    fuse[chiave] = {
      ...def,
      [chiaveCosto]: Number.isFinite(scostamento) ? Math.max(0, scostamento) : def[chiaveCosto],
      // Il canone di serie serve alla console, per dire cosa e' stato cambiato.
      base: def[chiaveCosto]
    };
  }

  for (const voce of extra[elenco]) {
    if (!voce?.chiave) continue;
    const costo = Math.max(0, Math.floor(Number(voce[chiaveCosto] ?? voce.canone ?? voce.costo) || 0));
    fuse[voce.chiave] = { nome: voce.nome || voce.chiave, [chiaveCosto]: costo, homebrew: true };
  }

  return fuse;
}

function alloggi() {
  return tabellaCasa(ALLOGGI, "canone", "alloggi");
}

function vitti() {
  return tabellaCasa(VITTO, "costo", "vitti");
}

/** Il Corporativo ha casa e vitto pagati dall'azienda. */
const NOMI_CORPORATIVO = /corporate|corporativo|corpo\b/i;

function eCorporativo(attore) {
  if (attore?.getFlag(MODULO, "corporativo")) return true;
  if (!game.settings.get(MODULO, "corpGratis")) return false;
  return (attore?.items ?? []).some(i =>
    i.type === "role" && NOMI_CORPORATIVO.test(i.name ?? ""));
}

/**
 * Il Quartier Generale, dal DLC «Non c'e' Posto Come Casa».
 *
 * La prima versione era inventata: punti per personaggio, quattro migliorie
 * di cui una (l'orto) che il manuale non ha, e uno sconto d'affitto di un
 * terzo che il manuale non dice. Adesso segue il DLC:
 *
 * - i **PMQG sono della squadra**, non di un personaggio: il GM li assegna
 *   insieme ai PM della colonna Gruppo, e si spendono con una decisione
 *   collettiva — nel modulo un giocatore **propone**, il master **approva**;
 * - le **migliorie sono dodici**, 40 PMQG l'una, ognuna si compra una volta
 *   e prende **un potenziamento** da 40. Due fanno eccezione: la Riduzione
 *   dell'Affitto prende un potenziamento per letto fino a raddoppiare i letti
 *   del QG, il Sostegno Morale fino a dieci;
 * - **i punti non tornano**: il manuale non prevede di smontare, e
 *   un'Autorimessa distrutta li perde per scritto. Togliere una miglioria
 *   dalla console e' una distruzione, non un rimborso;
 * - senza **accesso** al QG i benefici non valgono.
 *
 * Del modulo fanno conti solo due migliorie, perche' sono le due che
 * toccano i soldi che il modulo tiene gia': la Riduzione dell'Affitto (per
 * chi vive nel QG, una categoria piu' in basso nella tabella degli alloggi)
 * e il Sostegno Morale (50 eb in meno di vitto a testa). Il resto sono
 * bonus a prove, guarigione, progetti: stanno scritti nell'App, e li
 * applica il tavolo — la stessa scelta del tempo morto.
 */
const QG_COSTO = 40;

const QG_MIGLIORIE = {
  autorimessa: { potenziamenti: 1 },
  addestramento: { potenziamenti: 1 },
  infermeria: { potenziamenti: 1 },
  laboratorio: { potenziamenti: 1 },
  lavagna: { potenziamenti: 1 },
  postazione: { potenziamenti: 1 },
  prigione: { potenziamenti: 1 },
  riduzione: { potenziamenti: "letti" },
  server: { potenziamenti: 1 },
  salotto: { potenziamenti: 1 },
  sostegno: { potenziamenti: 10 },
  studio: { potenziamenti: 1 }
};

/** Quali livelli del Sostegno Morale rimpiazzano un livello piu' basso. */
const QG_SOSTEGNO_SOSTITUISCE = { 4: 1, 8: 6, 9: 4 };
const QG_SCONTO_SOSTEGNO = 50;
const QG_CAPSULA = 100;
const QG_REGISTRO_MASSIMO = 40;
const QG_PROPOSTE_MASSIME = 5;

/**
 * Il QG come sta nell'impostazione di mondo `qg`, ripulito: chiavi che non
 * esistono fuori, potenziamenti tagliati al massimo, numeri interi.
 */
function pulisciQg(dati) {
  const d = (dati && typeof dati === "object") ? dati : {};
  const letti = Math.max(1, Math.floor(Number(d.letti) || 1));
  const migliorie = {};
  for (const [chiave, valore] of Object.entries(d.migliorie ?? {})) {
    if (!QG_MIGLIORIE[chiave]) continue;
    const massimo = QG_MIGLIORIE[chiave].potenziamenti === "letti" ? letti : QG_MIGLIORIE[chiave].potenziamenti;
    migliorie[chiave] = Math.min(massimo, Math.max(0, Math.floor(Number(valore) || 0)));
  }
  return {
    versione: 1,
    attivo: d.attivo !== false,
    accesso: d.accesso !== false,
    nome: String(d.nome ?? ""),
    luogo: String(d.luogo ?? ""),
    descrizione: String(d.descrizione ?? ""),
    note: String(d.note ?? ""),
    letti,
    pmqg: Math.max(0, Math.floor(Number(d.pmqg) || 0)),
    migliorie,
    postazionePersa: !!d.postazionePersa,
    registro: Array.isArray(d.registro) ? d.registro.slice(-QG_REGISTRO_MASSIMO) : []
  };
}

/** Quanti potenziamenti prende una miglioria in questo QG. */
function potenziamentiMassimi(qg, chiave) {
  const def = QG_MIGLIORIE[chiave];
  if (!def) return 0;
  return def.potenziamenti === "letti" ? qg.letti : def.potenziamenti;
}

/**
 * I bonus del Sostegno Morale accesi con `n` potenziamenti. Alcuni livelli
 * rimpiazzano uno piu' basso (il 4 il primo, il 9 il quarto, l'8 il sesto):
 * restano solo quelli che nessuno ha rimpiazzato.
 */
function bonusSostegno(n) {
  const fino = Math.max(0, Math.min(10, Math.floor(Number(n) || 0)));
  const livelli = Array.from({ length: fino }, (_, i) => i + 1);
  const spenti = new Set(livelli.map(l => QG_SOSTEGNO_SOSTITUISCE[l]).filter(Boolean));
  return livelli.filter(l => !spenti.has(l));
}

/**
 * L'affitto «una categoria piu' in basso»: il canone piu' alto fra quelli
 * piu' bassi del tuo, saltando gli alloggi forniti dalla Corp e quelli a
 * zero. Chi sta gia' nel piu' economico paga quanto un Hotel a Capsule
 * ridotto, cioe' 100 eb, se pagava di piu'.
 */
function canoneRidotto(canone, tabella) {
  if (!(canone > 0)) return canone;
  const piuBassi = Object.values(tabella ?? {})
    .filter(d => !d.corporativo && d.canone > 0 && d.canone < canone)
    .map(d => d.canone);
  return piuBassi.length ? Math.max(...piuBassi) : Math.min(canone, QG_CAPSULA);
}

/**
 * Ogni cambiamento del QG e' un ordine, e passa da qui. Torna `{ qg }` con
 * il QG nuovo, o `{ errore }` con il motivo per cui non si puo'. Pura:
 * l'ora del registro arriva nell'ordine (`ora: { quando, mondo }`).
 *
 * La Postazione di Lavoro ha una regola sua: se va persa, spendere PMQG in
 * altro prima di ricostruirla fa andare via il membro della squadra. Non
 * blocca — il manuale da' la scelta — ma l'ordine torna `avviso` e il
 * registro lo scrive.
 */
function opQg(qgDati, ordine) {
  const qg = pulisciQg(qgDati);
  const o = ordine ?? {};
  const riga = (extra) => ({ id: o.id ?? `${o.ora?.quando ?? 0}-${qg.registro.length}`,
    quando: o.ora?.quando ?? null, mondo: o.ora?.mondo ?? null, chi: o.chi ?? "", ...extra });
  const scrivi = (extra) => { qg.registro = [...qg.registro, riga(extra)].slice(-QG_REGISTRO_MASSIMO); };

  switch (o.azione) {
    case "punti": {
      const delta = Math.trunc(Number(o.delta) || 0);
      const pmqg = Math.max(0, qg.pmqg + delta);
      if (pmqg === qg.pmqg) return { errore: "niente" };
      scrivi({ tipo: "punti", delta: pmqg - qg.pmqg, motivo: String(o.motivo ?? "") });
      qg.pmqg = pmqg;
      return { qg };
    }
    case "compra":
    case "potenzia": {
      const chiave = o.chiave;
      if (!QG_MIGLIORIE[chiave]) return { errore: "chiave" };
      const ha = chiave in qg.migliorie;
      if (o.azione === "compra" && ha) return { errore: "gia" };
      if (o.azione === "potenzia" && !ha) return { errore: "nonCostruita" };
      if (o.azione === "potenzia" && qg.migliorie[chiave] >= potenziamentiMassimi(qg, chiave)) {
        return { errore: "massimo" };
      }
      if (qg.pmqg < QG_COSTO) return { errore: "punti" };

      let avviso = null;
      if (qg.postazionePersa) {
        if (chiave === "postazione") {
          qg.postazionePersa = false;
        } else {
          qg.postazionePersa = false;
          avviso = "postazione";
          scrivi({ tipo: "postazioneVia" });
        }
      }
      qg.pmqg -= QG_COSTO;
      qg.migliorie[chiave] = o.azione === "compra" ? 0 : qg.migliorie[chiave] + 1;
      scrivi({ tipo: o.azione, chiave, livello: qg.migliorie[chiave] });
      return { qg, avviso };
    }
    case "togli": {
      if (!(o.chiave in qg.migliorie)) return { errore: "nonCostruita" };
      delete qg.migliorie[o.chiave];
      if (o.chiave === "postazione") qg.postazionePersa = true;
      scrivi({ tipo: "togli", chiave: o.chiave });
      return { qg };
    }
    case "depotenzia": {
      if (!(qg.migliorie[o.chiave] > 0)) return { errore: "niente" };
      qg.migliorie[o.chiave] -= 1;
      scrivi({ tipo: "depotenzia", chiave: o.chiave, livello: qg.migliorie[o.chiave] });
      return { qg };
    }
    case "lascia": {
      // La squadra rinuncia alla Postazione per sempre: il membro se ne va
      // e la regola smette di pesare.
      if (!qg.postazionePersa) return { errore: "niente" };
      qg.postazionePersa = false;
      scrivi({ tipo: "postazioneVia" });
      return { qg };
    }
    case "dati": {
      for (const campo of ["nome", "luogo", "descrizione", "note"]) {
        if (campo in o) qg[campo] = String(o[campo] ?? "");
      }
      if ("letti" in o) {
        qg.letti = Math.max(1, Math.floor(Number(o.letti) || 1));
        if ("riduzione" in qg.migliorie) qg.migliorie.riduzione = Math.min(qg.migliorie.riduzione, qg.letti);
      }
      return { qg };
    }
    case "accesso":
    case "attivo": {
      qg[o.azione] = !!o.valore;
      if (o.azione === "accesso") scrivi({ tipo: o.valore ? "accessoTorna" : "accessoPerso" });
      return { qg };
    }
  }
  return { errore: "azione" };
}

/** Un'App di serie sta sulla griglia se non vive dentro un'altra — e il QG solo se il tavolo lo usa. */
function appDiSerieVisibile(chiave, def) {
  if (def?.dentro) return false;
  if (chiave === "qg") return statoQg().attivo;
  return true;
}

function statoQg() {
  return pulisciQg(game.settings.get(MODULO, "qg"));
}

/** I benefici valgono solo se il tavolo usa il QG e la squadra ci puo' entrare. */
function qgInVigore(qg = statoQg()) {
  return qg.attivo && qg.accesso;
}

async function scriviQg(qg) {
  return game.settings.set(MODULO, "qg", pulisciQg(qg));
}

/** Le proposte aperte di tutti i personaggi, le piu' vecchie prima. */
function proposteQg() {
  return game.actors.contents.flatMap(a => {
    const elenco = a.getFlag(MODULO, "qgProposte");
    return (Array.isArray(elenco) ? elenco : [])
      .filter(p => p && QG_MIGLIORIE[p.chiave])
      .map(p => ({ ...p, attoreId: a.id, chi: identita(a).handle }));
  }).sort((a, b) => (a.quando ?? 0) - (b.quando ?? 0));
}

/** Una riga del registro del QG, scritta per chi la legge. */
function testoRegistroQg(r) {
  const nome = r.chiave ? game.i18n.localize(`CPRX.Qg_${r.chiave}`) : "";
  const chi = r.chi ? ` · ${r.chi}` : "";
  switch (r.tipo) {
    case "punti":
      return game.i18n.format(r.delta > 0 ? "CPRX.QgRegPiu" : "CPRX.QgRegMeno",
        { n: Math.abs(r.delta), motivo: r.motivo ? ` · ${r.motivo}` : "" });
    case "compra": return game.i18n.format("CPRX.QgRegCompra", { nome }) + chi;
    case "potenzia": return game.i18n.format("CPRX.QgRegPotenzia", { nome, n: r.livello }) + chi;
    case "togli": return game.i18n.format("CPRX.QgRegTogli", { nome });
    case "depotenzia": return game.i18n.format("CPRX.QgRegDepotenzia", { nome });
    case "postazioneVia": return game.i18n.localize("CPRX.QgRegPostazioneVia");
    case "accessoPerso": return game.i18n.localize("CPRX.QgRegAccessoPerso");
    case "accessoTorna": return game.i18n.localize("CPRX.QgRegAccessoTorna");
  }
  return "—";
}

/**
 * Il QG della prima versione stava sulle schede: punti e migliorie di ogni
 * personaggio. Alla prima apertura dopo l'aggiornamento il postino li
 * raccoglie nel conto della squadra — le migliorie che esistono anche nel
 * manuale restano costruite, quelle doppie e l'orto (che il manuale non ha)
 * tornano in punti, e chi aveva la riduzione risulta vivere nel QG.
 */
async function migraQgVecchio() {
  if (game.settings.get(MODULO, "qg")?.versione) return;
  const vecchie = { riduzione: "riduzione", infermeria: "infermeria", salotto: "salotto" };
  const qg = pulisciQg({});
  let trovato = false;
  for (const attore of game.actors.contents) {
    const casa = attore.getFlag(MODULO, "casa");
    if (!casa) continue;
    const punti = Math.max(0, Math.floor(Number(casa.pmqg) || 0));
    const fatte = Array.isArray(casa.migliorie) ? casa.migliorie : [];
    if (!punti && !fatte.length) continue;
    trovato = true;
    qg.pmqg += punti;
    for (const m of fatte) {
      const nuova = vecchie[m];
      if (nuova && !(nuova in qg.migliorie)) qg.migliorie[nuova] = 0;
      else qg.pmqg += QG_COSTO;
    }
    if (fatte.includes("riduzione")) {
      await attore.setFlag(MODULO, "casa", { ...casa, nelQg: true });
    }
  }
  if (trovato) await scriviQg(qg);
  else await game.settings.set(MODULO, "qg", { ...game.settings.get(MODULO, "qg"), versione: 1 });
}

function statoCasa(attore) {
  const stato = attore?.getFlag(MODULO, "casa") ?? {};
  const corp = eCorporativo(attore);
  const tabellaAlloggi = alloggi();
  const tabellaVitti = vitti();

  const alloggio = tabellaAlloggi[stato.alloggio] ? stato.alloggio
    : (corp ? "conaptCorp" : "conapt");
  const vitto = tabellaVitti[stato.vitto] ? stato.vitto : "generico";

  const canonePieno = corp ? 0 : tabellaAlloggi[alloggio].canone;
  const ciboPieno = corp ? 0 : tabellaVitti[vitto].costo;

  // Il QG della squadra: la Riduzione vale per chi ci vive, il Sostegno
  // Morale per tutti. Senza accesso al QG, nessuno dei due.
  const qg = statoQg();
  const vigore = qgInVigore(qg);
  const nelQg = !!stato.nelQg;
  const canone = vigore && nelQg && "riduzione" in qg.migliorie
    ? canoneRidotto(canonePieno, tabellaAlloggi) : canonePieno;
  const cibo = vigore && "sostegno" in qg.migliorie
    ? Math.max(0, ciboPieno - QG_SCONTO_SOSTEGNO) : ciboPieno;

  return {
    alloggio,
    vitto,
    corporativo: corp,
    canone,
    cibo,
    canonePieno,
    ciboPieno,
    nelQg,
    sconto: (canonePieno - canone) + (ciboPieno - cibo),
    totale: canone + cibo,
    // Quanti mesi il master ha segnato come non pagati.
    arretrati: Number(stato.arretrati) || 0,
    ultimoPagamento: stato.ultimoPagamento ?? null
  };
}

/**
 * Riscuote il mese su tutti quelli in rubrica: canone e vitto. Chi non ha i
 * soldi **non va sotto zero** — gli si segna un mese di arretrato, e cosa
 * succede a chi non paga l'affitto a Night City lo decide il master.
 *
 * Sta fuori dalla console perche' adesso ha due chiamanti: il tasto del
 * master e il calendario, quando il tempo del mondo scavalca il primo del
 * mese. Il conto e' lo stesso in tutti e due i casi.
 */
async function riscuotiMese({ causale = null } = {}) {
  let pagati = 0;
  let morosi = 0;

  for (const attore of elencoGiocatori()) {
    // Prima degli abbonamenti, e prima del `continue`: un Corporativo la casa
    // non la paga, ma Brainwasher si'.
    await rinnovaAbbonamenti(attore);

    const stato = statoCasa(attore);
    if (stato.totale <= 0) continue;

    const eddies = trovaEddies(attore);
    const puoPagare = eddies.valore !== null && eddies.valore >= stato.totale;
    const attuale = attore.getFlag(MODULO, "casa") ?? {};

    if (puoPagare && await accredita(attore, -stato.totale, causale ?? game.i18n.localize("CPRX.CasaCausale"))) {
      await segnaMovimento(attore, {
        id: foundry.utils.randomID(),
        quando: Date.now(), mondo: oraMondo(),
        importo: -stato.totale,
        causale: causale ?? game.i18n.localize("CPRX.CasaCausale"),
        controparte: game.i18n.localize("CPRX.CasaPadrone")
      });
      await attore.setFlag(MODULO, "casa", { ...attuale, ultimoPagamento: Date.now(), ultimoPagamentoMondo: oraMondo() });
      pagati += 1;
    } else {
      await attore.setFlag(MODULO, "casa", {
        ...attuale,
        arretrati: (Number(attuale.arretrati) || 0) + 1
      });
      morosi += 1;
    }

    Agent.istanze.get(attore.id)?.aggiorna();
  }

  return { pagati, morosi };
}

/**
 * Le App a canone (`mensile: true` in `APP_ACQUISTABILI`) si pagano ogni primo
 * del mese finche' sono installate. Il Calendario la scadenza la mostrava gia',
 * ma nessuno la riscuoteva. Chi non ha i soldi non va sotto zero, come per
 * l'affitto: l'abbonamento decade e l'App si disinstalla. Resta comprata —
 * reinstallarla paga il mese, ed e' cosi' che si riattiva.
 */
async function rinnovaAbbonamenti(attore) {
  const installate = appInstallate(attore);
  for (const chiave of installate) {
    const def = APP_ACQUISTABILI[chiave];
    if (!def?.mensile || !(def.prezzo > 0)) continue;

    const causale = game.i18n.format("CPRX.AbbonamentoCausale", { app: def.nome });
    if (await accredita(attore, -def.prezzo, causale)) {
      await segnaMovimento(attore, {
        id: foundry.utils.randomID(),
        quando: Date.now(), mondo: oraMondo(),
        importo: -def.prezzo,
        causale,
        controparte: def.produttore ?? ""
      });
      continue;
    }

    await attore.setFlag(MODULO, "appInstallate",
      appInstallate(attore).filter(c => c !== chiave));
    await segnaAvviso(attore, {
      genere: "mese",
      titolo: game.i18n.format("CPRX.AbbonamentoScaduto", { app: def.nome }),
      testo: game.i18n.format("CPRX.AbbonamentoScadutoTesto", { app: def.nome, prezzo: def.prezzo })
    });
  }

  // L'abbonamento a Elflines Online non e' l'App: l'Elftracker si compra una
  // volta, il gioco si paga ogni mese. Solo se l'account e' attivo, e solo
  // se il vitto non lo comprende gia'.
  const elo = statoElflines(attore);
  if (!elo || elo.vecchio || !elo.abbonamento || eloAbbonamentoIncluso(attore)) return;
  const causale = game.i18n.localize("CPRX.EloAbbonamentoCausale");
  if (await accredita(attore, -ELO_ABBONAMENTO, causale)) {
    await segnaMovimento(attore, {
      id: foundry.utils.randomID(),
      quando: Date.now(), mondo: oraMondo(),
      importo: -ELO_ABBONAMENTO,
      causale,
      controparte: "Segotari"
    });
    return;
  }
  // L'oggetto intero, non solo la chiave: non conta che `setFlag` fonda.
  await attore.setFlag(MODULO, "elflines", { ...attore.getFlag(MODULO, "elflines"), abbonamento: false });
  await segnaAvviso(attore, {
    genere: "mese",
    app: "elflines",
    icona: "fa-solid fa-dungeon",
    titolo: game.i18n.localize("CPRX.EloAbbonamentoScaduto"),
    testo: game.i18n.format("CPRX.EloAbbonamentoScadutoTesto", { prezzo: ELO_ABBONAMENTO })
  });
}

/* --- Corp Link -------------------------------------------------------- */

/**
 * Le Corporazioni del manuale. Quello che sta qui e' la loro scheda —
 * quartier generale, chi comanda, quanta gente ci lavora — e sono dati di
 * ambientazione, non meccaniche: nessuno ci fa un conto sopra.
 *
 * I nomi propri e le cifre stanno in chiaro perche' non si traducono. Quello
 * che e' una frase — settore, uffici, note — passa da una chiave di lingua,
 * altrimenti un tavolo inglese si ritrova «SICUREZZA CORPORATIVA» sullo
 * schermo.
 *
 * Il colore non e' arbitrario: e' quello con cui la Corporazione compare nel
 * prototipo, e diventa la tinta della testata quando l'App e' aperta.
 */
const CORPORAZIONI = {
  arasaka: {
    nome: "Arasaka", glifo: "亜", colore: "#e03b3b",
    dirigente: "Hanako Arasaka", impiegati: "1 000 000"
  },
  militech: {
    nome: "Militech International", glifo: "▼", colore: "#4a7fe0",
    dirigente: "Donald Lundee", impiegati: "350 000 + 700 000"
  },
  biotechnica: {
    nome: "Biotechnica", glifo: "❦", colore: "#6ee7a8",
    dirigente: "Nicolò Loggagia", impiegati: "36 256"
  },
  traumateam: {
    nome: "Trauma Team", glifo: "✚", colore: "#ff2e6e",
    dirigente: "Carrie Lachanan · Bob Jones", impiegati: "15 000"
  },
  petrochem: {
    nome: "Petrochem", glifo: "◆", colore: "#ffb02e",
    dirigente: "Angus Youngblood", impiegati: "338 000"
  },
  sovoil: {
    nome: "SovOil", glifo: "★", colore: "#d8564f",
    dirigente: "Comitato Centrale", impiegati: "245 000"
  },
  continental: {
    nome: "Continental Brands", glifo: "◗", colore: "#e07a3b",
    dirigente: "Olivia Forsythe", impiegati: "147 000"
  },
  dangergal: {
    nome: "Danger Gal", glifo: "◈", colore: "#c98cff",
    dirigente: "Michiko Sanderson", impiegati: "1 800"
  },
  rocklin: {
    nome: "Rocklin Augmentics", glifo: "R", colore: "#8ec5ff",
    dirigente: "Jacinda Hidalgo", impiegati: "125 000"
  },
  network54: {
    nome: "Network 54", glifo: "◉", colore: "#b06ee7",
    dirigente: "Michelle Dreyer", impiegati: "62 000"
  }
};

/** I colori fra cui sceglie chi si inventa una Corporazione sua. */
const COLORI_CORP = ["#e03b3b", "#4a7fe0", "#6ee7a8", "#ffb02e", "#c98cff", "#8fa8c8"];

/**
 * Le cinque aree di serie. **Non sono l'archivio**: sono quello che si vede
 * finche' il master non ha scritto un accesso suo per quella Corporazione.
 * Un'App che si apre vuota non dice cos'e', e un master che deve scrivere
 * cinque righe prima di far vedere qualcosa non la usa.
 *
 * Il livello e' la soglia: un'area e' aperta se il badge ci arriva. Vale
 * anche per le aree scritte dal master — lui decide quali sono e a che
 * livello, il confronto lo fa il modulo.
 */
const AREE_CORP = [
  { chiave: "atrio", livello: 1 },
  { chiave: "uffici", livello: 2 },
  { chiave: "operativi", livello: 3 },
  { chiave: "archivio", livello: 4 },
  { chiave: "eliporto", livello: 5 }
];

/**
 * Cosa puo' scrivere il master nell'archivio di Corp Link. Tre generi, un
 * archivio solo: sono tutte cose che l'azienda dice ai dipendenti, e tenerle
 * in tre impostazioni diverse voleva dire tre volte lo stesso codice.
 */
const CORP_TIPI = {
  avviso: { etichetta: "CPRX.CorpBacheca" },
  accesso: { etichetta: "CPRX.CorpAccessi" },
  incarico: { etichetta: "CPRX.CorpIncarichi" }
};

const LIVELLO_CORP_MASSIMO = 5;

/** Il numero di badge: finto come il seriale, e stabile per la stessa ragione. */
function badgeCorp(attore) {
  const id = attore?.id ?? "";
  let n = 0;
  for (let i = 0; i < id.length; i++) n = (n * 29 + id.charCodeAt(i)) % 1000;
  const lettera = String.fromCharCode(65 + (n % 26));
  return `${String(n).padStart(3, "0")}-${lettera}`;
}

/**
 * A che Corporazione rispondi. Sta nel flag `corp`, e puo' essere una del
 * manuale (`chiave`) o una inventata al tavolo (`nome` e `colore` scritti a
 * mano): `statoCorp()` risolve i due casi, e nessun chiamante deve sapere
 * quale dei due ha in mano — la stessa regola di alloggi e vitti.
 *
 * `attivo` non lo scrive il giocatore: un badge lo sospende l'azienda, e al
 * tavolo l'azienda e' il master. Si spegne dalla console.
 */
function statoCorp(attore) {
  const dati = attore?.getFlag(MODULO, "corp") ?? {};
  const def = CORPORAZIONI[dati.chiave] ?? null;
  const livello = Math.min(LIVELLO_CORP_MASSIMO,
    Math.max(1, Math.floor(Number(dati.livello) || 2)));

  return {
    scelta: !!(def || (dati.nome ?? "").trim()),
    chiave: def ? dati.chiave : "",
    homebrew: !def && !!(dati.nome ?? "").trim(),
    nome: def ? def.nome : (dati.nome ?? "").trim(),
    glifo: def ? def.glifo : ((dati.nome ?? "").trim().charAt(0).toUpperCase() || "?"),
    colore: def ? def.colore : (dati.colore || COLORI_CORP[0]),
    settore: def ? game.i18n.localize(`CPRX.Corp_${dati.chiave}_Settore`)
      : game.i18n.localize("CPRX.CorpIndipendente"),
    qg: def ? game.i18n.localize(`CPRX.Corp_${dati.chiave}_Qg`) : "",
    uffici: def ? game.i18n.localize(`CPRX.Corp_${dati.chiave}_Uffici`) : "",
    note: def ? game.i18n.localize(`CPRX.Corp_${dati.chiave}_Note`) : "",
    dirigente: def ? def.dirigente : "",
    impiegati: def ? def.impiegati : "",
    livello,
    badge: badgeCorp(attore),
    attivo: dati.attivo !== false
  };
}

/**
 * L'archivio aziendale: avvisi, accessi e incarichi che l'azienda mette
 * davanti ai dipendenti.
 *
 * E' un'impostazione di mondo e non un flag, per la stessa ragione del
 * casellario NCPD e del Database Urbano: non appartiene a nessun
 * personaggio. **Ci scrive solo il master**, dalla console; l'App legge e
 * basta, e infatti li' dentro non c'e' un solo tasto di scrittura.
 *
 * Una voce con `corp: "*"` vale per tutte le Corporazioni — un avviso della
 * NET che riguarda chiunque abbia un badge.
 *
 *   { id, corp, tipo, titolo, testo, tag, livello, importo, quando }
 *
 * `livello` lo legge solo un accesso (e' la soglia del badge), `importo`
 * solo un incarico. Una chiave in piu' su una voce che non la usa costa
 * meno di tre archivi da tenere allineati.
 */
function corpArchivio(chiave = null, tipo = null) {
  const dati = game.settings.get(MODULO, "corpArchivio");
  let voci = Array.isArray(dati) ? dati : [];

  if (chiave !== null) voci = voci.filter(v => v.corp === "*" || v.corp === chiave);
  if (tipo !== null) voci = voci.filter(v => (v.tipo ?? "avviso") === tipo);

  return voci.slice().sort((a, b) => (b.quando ?? 0) - (a.quando ?? 0));
}

async function scriviCorpArchivio(voci) {
  return game.settings.set(MODULO, "corpArchivio", voci);
}

/**
 * Come si chiama un'App **su quel telefono**. Per tutte e' il nome del
 * prodotto; per Corp Link e' la Corporazione per cui lavori, perche' sul
 * telefono di un dipendente Arasaka l'icona dice «Arasaka».
 *
 * Sta in un posto solo: griglia, testata e App Store passano di qui, e
 * l'unico che resta al nome del prodotto e' il catalogo — li' stai
 * guardando cosa scarichi, non cosa hai.
 */
function nomeAppPer(attore, chiave) {
  const def = APP_ACQUISTABILI[chiave];
  if (!def) return "";
  if (chiave !== "corp") return def.nome;

  const corp = statoCorp(attore);
  return corp.scelta ? corp.nome : def.nome;
}

/* --- reputazione ------------------------------------------------------ */

/**
 * La reputazione sta sulla scheda, e il sistema la tiene **gia' fatta**:
 * `system.reputation` e' un ledger — `value` piu' `transactions`, coppie
 * `[cosa e' cambiato, perche']` — con la stessa forma di `wealth`.
 *
 * Quindi qui non si tiene niente. Nessun secondo numero, nessun secondo
 * registro: sarebbero due verita' destinate a divergere, la stessa ragione
 * per cui la Banca non tiene un saldo suo. L'Agent legge e basta, e quando
 * scrive passa da `deltaLedgerProperty()`, che e' l'API del sistema e
 * aggiorna valore e registro insieme.
 *
 * Il percorso non e' indovinato: sta in
 * `modules/datamodels/actor/mixins/common-schema.js` e lo usa
 * `_createFacedownRoll()` per tirare COOL + REP.
 */
function trovaReputazione(attore) {
  const rep = attore?.system?.reputation;
  if (!rep || typeof rep !== "object") return { valore: null, registro: [] };

  const valore = Number(rep.value);
  return {
    valore: Number.isFinite(valore) ? valore : null,
    // Le transazioni del sistema sono array di stringhe: `[frase, motivo]`.
    registro: Array.isArray(rep.transactions) ? rep.transactions : []
  };
}

/**
 * I livelli della tabella del manuale: quanto lontano arriva il tuo nome.
 * `da` e' il valore minimo del livello, e l'ultimo prende tutto il resto.
 *
 * Le soglie sono qui e non in un'impostazione perche' sono la tabella, non
 * una preferenza: chi gioca con numeri diversi cambia questa riga. Il
 * confine oltre il quale «ti conoscono in citta'» invece e' un'impostazione
 * (`repPubblica`), perche' quello e' il punto in cui un tavolo decide
 * quanto pesa la fama, e cambia da campagna a campagna.
 */
const LIVELLI_REP = [
  { da: 9, etichetta: "CPRX.RepLeggenda" },
  { da: 7, etichetta: "CPRX.RepRegione" },
  { da: 5, etichetta: "CPRX.RepCitta" },
  { da: 3, etichetta: "CPRX.RepQuartiere" },
  { da: 1, etichetta: "CPRX.RepGiro" },
  { da: -99, etichetta: "CPRX.RepNessuno" }
];

function livelloRep(valore) {
  const n = Number(valore);
  if (!Number.isFinite(n)) return LIVELLI_REP[LIVELLI_REP.length - 1];
  return LIVELLI_REP.find(l => n >= l.da) ?? LIVELLI_REP[LIVELLI_REP.length - 1];
}

/** Sopra questa soglia il nome gira da solo: non serve conoscerti. */
function repPubblica(valore) {
  const soglia = Number(game.settings.get(MODULO, "repPubblica"));
  const n = Number(valore);
  return Number.isFinite(n) && Number.isFinite(soglia) && n >= soglia;
}

/**
 * Muove la reputazione passando dal sistema: `deltaLedgerProperty` scrive
 * il valore **e** la riga nel registro, con la frase gia' tradotta nella
 * lingua del tavolo. Farlo a mano vorrebbe dire scrivere due campi e
 * inventarsi la frase, cioe' rifare peggio una cosa che c'e'.
 */
async function muoviReputazione(attore, quanto, motivo) {
  const delta = Math.trunc(Number(quanto));
  if (!attore?.isOwner || !Number.isFinite(delta) || delta === 0) return false;

  if (typeof attore.deltaLedgerProperty !== "function") {
    console.warn("cprx-agent | il sistema non espone deltaLedgerProperty");
    return false;
  }

  try {
    await attore.deltaLedgerProperty("reputation", delta,
      motivo || game.i18n.localize("CPRX.RepSenzaMotivo"));
    return true;
  } catch (errore) {
    console.warn("cprx-agent | reputazione non scrivibile:", errore);
    return false;
  }
}

/* --- calendario e downtime -------------------------------------------- */

const ORA = 3600;
const GIORNO = 24 * ORA;
const SETTIMANA = 7 * GIORNO;

/**
 * Foundry conta il tempo in secondi da uno zero senza data: `worldTime` e'
 * un contatore, non un calendario. La data la fa questo blocco, mettendo
 * quello zero su un giorno vero — l'impostazione `dataZero`, di serie il
 * primo gennaio 2045, che e' l'anno in cui comincia Cyberpunk RED.
 *
 * I conti si fanno **in UTC**, e non e' pignoleria: con l'ora locale un
 * mondo giocato a cavallo del cambio dell'ora legale sposta la mezzanotte
 * di sessanta minuti, e i giorni cominciano a scivolare. `Date.UTC` piu' i
 * `getUTC*` tengono i giorni larghi esattamente 86400 secondi.
 *
 * Il resto — quanti giorni ha febbraio, i bisestili, che giorno della
 * settimana era — lo sa gia' `Date`. Non c'e' nessuna aritmetica di
 * calendario scritta a mano qui, ed e' voluto: e' il genere di codice che
 * sembra giusto per anni e poi sbaglia un anno su quattro.
 */
function dataZero() {
  const scritta = String(game.settings.get(MODULO, "dataZero") ?? "").trim();
  const pezzi = /^(\d{1,5})-(\d{1,2})-(\d{1,2})$/.exec(scritta);
  if (!pezzi) return Date.UTC(2045, 0, 1);
  return Date.UTC(Number(pezzi[1]), Number(pezzi[2]) - 1, Number(pezzi[3]));
}

/** La data del mondo, come oggetto `Date` da leggere con i `getUTC*`. */
function istante(secondi = null) {
  const t = secondi === null ? (game.time?.worldTime ?? 0) : secondi;
  return new Date(dataZero() + t * 1000);
}

/** `YYYY-MM-DD`: la chiave con cui un evento si aggancia a un giorno. */
function chiaveGiorno(data) {
  const m = String(data.getUTCMonth() + 1).padStart(2, "0");
  const g = String(data.getUTCDate()).padStart(2, "0");
  return `${data.getUTCFullYear()}-${m}-${g}`;
}

function daChiaveGiorno(chiave) {
  const pezzi = /^(\d{1,5})-(\d{1,2})-(\d{1,2})$/.exec(String(chiave ?? ""));
  if (!pezzi) return null;
  return new Date(Date.UTC(Number(pezzi[1]), Number(pezzi[2]) - 1, Number(pezzi[3])));
}

/**
 * L'identificativo della settimana: quante settimane sono passate dallo
 * zero dell'orologio. Serve al downtime, che si dichiara "a settimana" e ha
 * bisogno di una chiave stabile su cui appoggiarsi.
 *
 * **Non e' un numero da mostrare.** In un mondo dove qualcuno ha gia'
 * spostato `worldTime` — e capita, basta un modulo di calendario passato di
 * li' una volta — questo vale cinquemila, e «settimana 5492» non dice
 * niente a nessuno. Per l'utente c'e' `settimanaDellAnno()`.
 */
function settimanaDiGioco(secondi = null) {
  const t = secondi === null ? (game.time?.worldTime ?? 0) : secondi;
  return Math.floor(t / SETTIMANA) + 1;
}

/**
 * La settimana dell'anno, contata come ISO 8601: la settimana 1 e' quella
 * che contiene il primo giovedi' dell'anno. E' il numero che si mostra —
 * sta sempre fra 1 e 53, e non dipende da dove qualcuno ha lasciato
 * l'orologio del mondo.
 *
 * Si conta sul giovedi' della settimana proprio per questo: il giovedi' e'
 * l'unico giorno che cade sempre nell'anno a cui la settimana appartiene,
 * anche quando la settimana sta a cavallo di due anni.
 */
function settimanaDellAnno(data = null) {
  const d = data ?? istante();
  const g = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));

  // Al giovedi' della stessa settimana, con la settimana che parte lunedi'.
  g.setUTCDate(g.getUTCDate() - ((g.getUTCDay() + 6) % 7) + 3);

  const primoGiovedi = new Date(Date.UTC(g.getUTCFullYear(), 0, 4));
  primoGiovedi.setUTCDate(
    primoGiovedi.getUTCDate() - ((primoGiovedi.getUTCDay() + 6) % 7) + 3);

  return 1 + Math.round((g - primoGiovedi) / (7 * 86400000));
}

/**
 * Il numero da mostrare per una chiave di settimana gia' archiviata: si
 * torna al suo primo istante e si legge che settimana dell'anno era. Cosi'
 * lo storico del downtime non mostra chiavi a cinque cifre.
 */
function etichettaSettimana(chiave) {
  return settimanaDellAnno(istante((Number(chiave) - 1) * SETTIMANA));
}

function formattaData(data, opzioni = { weekday: "long", day: "numeric", month: "long", year: "numeric" }) {
  return data.toLocaleDateString(game.i18n.lang, { ...opzioni, timeZone: "UTC" });
}

/**
 * Le attivita' di downtime. Sono **etichette, non meccaniche**: il modulo
 * non tira niente e non tocca la scheda. Il giocatore dichiara cosa fa
 * nella settimana, il master legge, decide e scrive l'esito.
 *
 * E' deliberato. Automatizzare la cura, gli IP o la paga voleva dire
 * indovinare dove stanno sulla scheda, che e' la trappola gia' pagata con
 * gli effetti: quando il sistema rinomina un campo, l'automatismo smette di
 * funzionare senza dirlo. Qui non c'e' niente che possa rompersi in
 * silenzio, perche' non c'e' niente di automatico.
 */
const ATTIVITA = {
  riposo: { etichetta: "CPRX.DtRiposo", icona: "fa-solid fa-bed" },
  cura: { etichetta: "CPRX.DtCura", icona: "fa-solid fa-kit-medical" },
  allenamento: { etichetta: "CPRX.DtAllenamento", icona: "fa-solid fa-dumbbell" },
  lavoro: { etichetta: "CPRX.DtLavoro", icona: "fa-solid fa-hammer" },
  contatti: { etichetta: "CPRX.DtContatti", icona: "fa-solid fa-handshake" },
  officina: { etichetta: "CPRX.DtOfficina", icona: "fa-solid fa-screwdriver-wrench" },
  rete: { etichetta: "CPRX.DtRete", icona: "fa-solid fa-network-wired" },
  strada: { etichetta: "CPRX.DtStrada", icona: "fa-solid fa-masks-theater" },
  affari: { etichetta: "CPRX.DtAffari", icona: "fa-solid fa-ellipsis" }
};

/**
 * La griglia di un mese: sette colonne, la settimana che comincia di
 * lunedi' come in Europa, e i giorni che sporgono dal mese resi lo stesso —
 * spenti — perche' una griglia con dei buchi si legge peggio di una piena.
 *
 * `scarto` e' in mesi da adesso, non una data: sfogliare avanti e indietro
 * non deve sapere quanti giorni ha il mese in cui sei. `Date.UTC`
 * normalizza da solo, quindi mese 12 diventa gennaio dell'anno dopo e mese
 * -1 dicembre di quello prima, senza un `if` in vista.
 *
 * Sta fuori dalla finestra perche' e' una funzione pura, e una funzione
 * pura si puo' provare: `verifica-tempo.cjs` la esegue davvero, questa,
 * non una sua copia.
 */
function grigliaMese(scarto = 0, riferimento = null) {
  const oggi = riferimento ?? istante();
  const primo = new Date(Date.UTC(oggi.getUTCFullYear(), oggi.getUTCMonth() + scarto, 1));

  // Il giorno zero del mese seguente e' l'ultimo di questo: e' cosi' che si
  // chiede a `Date` quanti giorni ha un mese senza saperlo.
  const giorniNelMese = new Date(Date.UTC(
    primo.getUTCFullYear(), primo.getUTCMonth() + 1, 0)).getUTCDate();

  // `getUTCDay()` mette la domenica a 0: qui la settimana comincia di
  // lunedi', quindi si ruota.
  const primaCasella = (primo.getUTCDay() + 6) % 7;
  const celle = [];

  const cella = (indice) => new Date(Date.UTC(
    primo.getUTCFullYear(), primo.getUTCMonth(), indice - primaCasella + 1));

  for (let i = 0; i < primaCasella; i += 1) {
    const data = cella(i);
    celle.push({ chiave: chiaveGiorno(data), numero: data.getUTCDate(), fuori: true });
  }

  for (let g = 1; g <= giorniNelMese; g += 1) {
    const data = new Date(Date.UTC(primo.getUTCFullYear(), primo.getUTCMonth(), g));
    celle.push({ chiave: chiaveGiorno(data), numero: g });
  }

  // La coda si riempie fino a chiudere l'ultima riga, cosi' la griglia
  // resta rettangolare invece di finire a scaletta.
  while (celle.length % 7 !== 0) {
    const data = cella(celle.length);
    celle.push({ chiave: chiaveGiorno(data), numero: data.getUTCDate(), fuori: true });
  }

  return { primo, giorniNelMese, primaCasella, celle };
}

/**
 * Il `worldTime` che corrisponde a una data e un'ora scritte a mano.
 * L'inverso di `istante()`: la data e' quella che si legge nel calendario,
 * il numero e' quello che Foundry tiene.
 *
 * Torna `null` se la data non sta in piedi, invece di ripiegare su
 * qualcosa: qui un ripiego silenzioso vorrebbe dire spostare la campagna a
 * un anno che nessuno ha chiesto.
 */
function tempoDaData(giorno, orario = "00:00") {
  const data = daChiaveGiorno(giorno);
  if (!data) return null;

  const pezzi = /^(\d{1,2}):(\d{2})$/.exec(String(orario ?? "").trim());
  const ore = pezzi ? Number(pezzi[1]) : 0;
  const minuti = pezzi ? Number(pezzi[2]) : 0;
  if (ore > 23 || minuti > 59) return null;

  return Math.round((data.getTime() - dataZero()) / 1000) + ore * ORA + minuti * 60;
}

/**
 * Quanti secondi mancano al primo del mese prossimo. Un mese **non e'** un
 * numero fisso di secondi: saltare "trenta giorni" fa scivolare la data di
 * qualche giorno all'anno, e dopo un po' il primo del mese non cade piu' il
 * primo del mese.
 */
function secondiAlMeseProssimo(riferimento = null) {
  const ora = riferimento ?? istante();
  const prossimo = Date.UTC(ora.getUTCFullYear(), ora.getUTCMonth() + 1, 1);
  return Math.round((prossimo - ora.getTime()) / 1000);
}

/**
 * Le iniziali sopra la griglia. Sono chiavi di lingua e non
 * `toLocaleDateString`: una lettera sola va scelta a mano lingua per lingua
 * — in italiano M vale per martedi' e mercoledi', e vanno distinte.
 */
const GIORNI_INIZIALI = [
  "CPRX.GiornoLun", "CPRX.GiornoMar", "CPRX.GiornoMer",
  "CPRX.GiornoGio", "CPRX.GiornoVen", "CPRX.GiornoSab", "CPRX.GiornoDom"
];

/** Il calendario condiviso: lo compila il master, lo legge il tavolo. */
function calendarioVoci() {
  const dati = game.settings.get(MODULO, "calendario");
  return Array.isArray(dati?.voci) ? dati.voci : [];
}

/**
 * Quello che il tavolo vede. Un evento `privato` e' un appunto del master —
 * «qui arriva la retata», «scade il debito con Rogue» — e dal telefono di un
 * giocatore non si legge. Gli eventi scritti prima che la scelta esistesse
 * non hanno la chiave, ed erano pubblici: restano pubblici.
 */
function calendarioPubblico() {
  return calendarioVoci().filter(v => !v.privato);
}

async function scriviCalendario(voci) {
  return game.settings.set(MODULO, "calendario", { voci });
}

/**
 * Gli incarichi del master. Stanno in un archivio di mondo e non sulle
 * schede, come il calendario: un incarico «per tutti» e' uno, e quando il
 * master lo chiude si chiude sul telefono di tutti — copiato su sei schede
 * sarebbero sei incarichi da tenere allineati. `per` vale `"*"` (tutto il
 * tavolo) o l'id di un attore (un incarico personale).
 *
 * Gli incarichi che un giocatore si scrive da solo restano nel flag
 * `lavori` della sua scheda: sono appunti suoi, e il master non li tocca.
 */
const INCARICO_STATI = ["proposto", "corso", "concluso", "fallito"];

function incarichiVoci() {
  const dati = game.settings.get(MODULO, "incarichi");
  return Array.isArray(dati) ? dati : [];
}

function incarichiPer(attore) {
  if (!attore) return [];
  return incarichiVoci().filter(v => v.per === "*" || v.per === attore.id);
}

async function scriviIncarichi(voci) {
  return game.settings.set(MODULO, "incarichi", voci);
}

/** A chi arriva un incarico: tutto il tavolo, o la scheda a cui e' dato. */
function destinatariIncarico(voce) {
  if (voce.per === "*") return elencoGiocatori();
  const attore = game.actors.get(voce.per);
  return attore ? [attore] : [];
}

function etichettaStatoIncarico(stato) {
  const s = INCARICO_STATI.includes(stato) ? stato : "proposto";
  return game.i18n.localize(`CPRX.Stato${s.charAt(0).toUpperCase()}${s.slice(1)}`);
}

/** Le dichiarazioni di downtime di un personaggio, dalla piu' recente. */
function downtimeDi(attore) {
  const voci = attore?.getFlag(MODULO, "downtime");
  return Array.isArray(voci) ? [...voci].sort((a, b) => b.settimana - a.settimana) : [];
}

async function scriviDowntime(attore, voci) {
  return attore.setFlag(MODULO, "downtime", voci);
}

/**
 * Gli avvisi del calendario: «nuova settimana», «nuovo mese, canone
 * addebitato». Non passano dal filo — non sono corrispondenza, non hanno un
 * mittente e non si risponde — quindi hanno un flag loro, che le notifiche
 * della home leggono come quarta sorgente.
 */
const AVVISI_MASSIMI = 20;

/**
 * Un avviso puo' venire anche da fuori del calendario — un commento sotto
 * il tuo post di Garden, un evento che il master ha reso pubblico — e
 * allora porta `app` e `icona` suoi. Con `squilla: true` chi possiede la
 * scheda lo sente anche: la riga nel quadro da sola non la vede nessuno
 * finche' non torna alla home (vedi l'hook `updateActor`).
 */
async function segnaAvviso(attore, avviso) {
  const attuali = attore.getFlag(MODULO, "calendario")?.avvisi ?? [];
  const avvisi = [...(Array.isArray(attuali) ? attuali : []), {
    id: foundry.utils.randomID(),
    quando: Date.now(), mondo: oraMondo(),
    ...avviso
  }].slice(-AVVISI_MASSIMI);

  return attore.setFlag(MODULO, "calendario", { avvisi });
}

function avvisiDi(attore) {
  const avvisi = attore?.getFlag(MODULO, "calendario")?.avvisi;
  return Array.isArray(avvisi) ? avvisi : [];
}

/**
 * Quante volte, andando da `prima` a `dopo`, si e' scavalcato il primo del
 * mese. Serve a sapere quanti canoni addebitare quando il master salta un
 * trimestre in un colpo solo.
 */
function mesiScavalcati(prima, dopo) {
  const a = istante(prima);
  const b = istante(dopo);
  return (b.getUTCFullYear() - a.getUTCFullYear()) * 12 + (b.getUTCMonth() - a.getUTCMonth());
}

/**
 * Il tempo e' avanzato: si guarda cosa e' stato scavalcato e si tirano le
 * conseguenze. Gira su **un GM solo** — lo stesso eletto che fa il postino —
 * altrimenti con tre GM collegati l'affitto si pagherebbe tre volte.
 *
 * Solo in avanti: se il master riporta indietro l'orologio non succede
 * niente, e riavanzando il mese **riscatta**. Rimettere indietro il tempo e'
 * una correzione, e correggere non deve svuotare i portafogli.
 */
const MESI_MASSIMI_IN_UN_COLPO = 12;

/**
 * La marca che dice «questo non e' tempo che passa, e' la data che viene
 * messa a mano». Viaggia nelle opzioni di `game.time.advance()`, che
 * Foundry porta fino all'hook su tutti i client (`GameTime.onUpdateWorldTime`
 * gliele passa come terzo argomento).
 *
 * Serve perche' spostare la campagna dal 2075 al 2045 sono trent'anni di
 * scarto: senza la marca, l'hook conterebbe trecentosessanta primi del mese
 * e scalerebbe dodici canoni a gente che non ha ancora giocato un turno.
 * Impostare la data e' configurazione, non tempo che passa.
 */
const SALTO_MANUALE = "cprxSalto";

async function tempoAvanzato(nuovo, delta, opzioni = {}) {
  if (opzioni?.[SALTO_MANUALE]) return;
  if (!sonoIlPostino()) return;
  if (!(delta > 0)) return;

  const prima = nuovo - delta;
  const settimane = settimanaDiGioco(nuovo) - settimanaDiGioco(prima);
  const mesi = Math.min(mesiScavalcati(prima, nuovo), MESI_MASSIMI_IN_UN_COLPO);
  const automatico = game.settings.get(MODULO, "mesiAuto") !== false;

  for (let i = 0; i < mesi && automatico; i += 1) {
    const esito = await riscuotiMese({ causale: game.i18n.localize("CPRX.CasaCausale") });
    ui.notifications.info(game.i18n.format("CPRX.CasaRiscosso", esito));
  }

  if (settimane <= 0 && !(mesi > 0 && automatico)) return;

  const data = formattaData(istante(nuovo));
  for (const attore of elencoGiocatori()) {
    if (mesi > 0 && automatico) {
      await segnaAvviso(attore, {
        genere: "mese",
        titolo: game.i18n.localize("CPRX.AvvisoMese"),
        testo: game.i18n.format("CPRX.AvvisoMeseTesto", { data })
      });
    } else if (settimane > 0) {
      await segnaAvviso(attore, {
        genere: "settimana",
        titolo: game.i18n.localize("CPRX.AvvisoSettimana"),
        testo: game.i18n.format("CPRX.AvvisoSettimanaTesto", {
          numero: settimanaDellAnno(istante(nuovo)), data
        })
      });
    }
  }
}

/* --- effetti sulla scheda -------------------------------------------- */

/**
 * Gli effetti delle App diventano ActiveEffect veri: si vedono sul token e
 * nella lista effetti del personaggio, con la loro durata.
 *
 * I bonus si scrivono davvero sulla scheda, e i percorsi **non sono
 * indovinati**: `cyberpunk-red-core` espone le abilita' come
 * `bonuses.<abilita'>` negli ActiveEffect, e i nomi qui sotto sono presi
 * dal sistema stesso (`grep bonuses\.` sui suoi sorgenti). `mode: 2` e'
 * ADD nella scala di Foundry.
 *
 * L'effetto si costruisce **qui**, sempre: niente Item-modello da cui
 * copiare, niente compendio. Se un aggiornamento del sistema rinominasse
 * una chiave l'effetto smetterebbe di sommare senza dirlo, e la riparazione
 * e' cambiare le chiavi in questo file.
 */
const SOMMA = 2;

/**
 * `cyberpunk-red-core` pretende un flag suo accanto ai `changes`, e non e'
 * facoltativo: `CPRMod` legge
 *
 *   effect.flags[game.system.id].changes.cats?.[i]
 *
 * con l'optional chaining su `.cats`, **non** su `flags[...]`. Un effetto
 * con dei changes ma senza quel flag lancia un TypeError dentro
 * `getAllModifiers()`, che porta giu' l'intera lista degli effetti della
 * scheda: l'effetto non "appare sbagliato", sparisce tutto.
 *
 * Anche `situational` va riempito per **ogni** indice, perche' li' il
 * chaining si ferma prima di `.isSituational`.
 *
 * La forma e' quella degli effetti veri scritti a mano nel mondo:
 *   {"cats":{"0":"skill"},"situational":{"0":{"isSituational":false,"onByDefault":false}}}
 */
function flagCambiamentiCpr(cambiamenti, categoria = "skill") {
  const cats = {};
  const situational = {};

  cambiamenti.forEach((_, i) => {
    cats[i] = categoria;
    situational[i] = { isSituational: false, onByDefault: false };
  });

  return { [game.system.id]: { changes: { cats, situational } } };
}

const EFFETTI = {
  medscan: {
    icona: "icons/svg/regen.svg",
    etichetta: "CPRX.EffettoMedscan",
    revocabile: true,
    // I changes veri li mette il livello del consulto, non l'App.
    modifiche: () => []
  },
  ziggurat: {
    icona: "icons/svg/city.svg",
    etichetta: "CPRX.EffettoZiggurat",
    // La guida della citta' ce l'hai o non ce l'hai: non e' un buff a
    // tempo che qualcuno ti toglie, e' l'App che hai comprato.
    revocabile: false,
    modifiche: () => [
      { key: "bonuses.localExpert", mode: SOMMA, value: String(ZIGGURAT_BONUS), priority: null }
    ]
  },
  bigiaaa: {
    icona: "icons/svg/book.svg",
    etichetta: "CPRX.EffettoBigIaaa",
    // Come Ziggurat: e' l'App che hai comprato, non un buff a tempo.
    revocabile: false,
    // Scrive la **differenza**, non il totale: il +2 di serie ce l'ha gia'
    // chi ha un Agent in mano, e non lo mette questo modulo. Sommare 3
    // qui vorrebbe dire +5 al tavolo.
    modifiche: () => [
      {
        key: "bonuses.librarySearch",
        mode: SOMMA,
        value: String(IAAA_BONUS_GRANDE - IAAA_BONUS_BASE),
        priority: null
      }
    ]
  }
};

/** Marca gli effetti nostri, per ritrovarli senza confonderli con altri. */
function effettoNostro(attore, chiave) {
  return (attore?.effects ?? []).find(e => e.getFlag(MODULO, "origine") === chiave) ?? null;
}

/**
 * Accende un effetto sulla scheda. Serve possederla: quando il bersaglio
 * non e' mio, ci pensa il client eletto dallo stesso giro delle altre
 * conseguenze a distanza.
 */
async function accendiEffetto(attore, chiave, {
  descrizione = "", secondi = null, modifiche = null
} = {}) {
  const def = EFFETTI[chiave];
  if (!def || !attore?.isOwner) return false;

  await spegniEffetto(attore, chiave, { forza: true });

  const dati = {
    img: def.icona,
    name: `${game.i18n.localize(def.etichetta)}${descrizione ? ` — ${descrizione}` : ""}`,
    origin: attore.uuid,
    disabled: false,
    flags: { [MODULO]: { origine: chiave } }
  };

  // I modificatori: quelli passati da chi accende (il livello del consulto),
  // altrimenti quelli fissi dell'App.
  dati.changes = modifiche ?? def.modifiche?.() ?? [];

  // Senza il flag del sistema, un effetto con changes fa esplodere la
  // scheda invece di comparirci.
  if (dati.changes.length) {
    dati.flags = { ...dati.flags, ...flagCambiamentiCpr(dati.changes) };
  }

  // La durata si conta sull'orologio del mondo, come tutto il resto in
  // Foundry. Se al tavolo il tempo non avanza l'effetto resta acceso: per
  // quello c'e' il tasto nella console.
  if (secondi) dati.duration = { seconds: secondi, startTime: game.time?.worldTime ?? 0 };

  try {
    await attore.createEmbeddedDocuments("ActiveEffect", [dati]);
    return true;
  } catch (errore) {
    console.warn("cprx-agent | effetto non applicabile:", errore);
    return false;
  }
}

async function spegniEffetto(attore, chiave, { forza = false } = {}) {
  if (!forza && EFFETTI[chiave]?.revocabile === false) return false;
  const effetto = effettoNostro(attore, chiave);
  if (!effetto || !attore?.isOwner) return false;

  try {
    await effetto.delete();
    return true;
  } catch (errore) {
    console.warn("cprx-agent | effetto non cancellabile:", errore);
    return false;
  }
}

/** Conseguenza di un duello perso. La chiama solo il client eletto. */
async function bruciaAgent(attore) {
  const conseguenze = [];
  try {
    await attore.setFlag(MODULO, "agentDistrutto", true);
    await attore.setFlag(MODULO, "appInstallate", []);
    conseguenze.push(game.i18n.format("CPRX.EsitoAgentDistrutto", { nome: attore.name }));
  } catch (errore) {
    console.error("cprx-agent | Agent non marcabile come distrutto:", errore);
    return conseguenze;
  }

  if (!haAgentInterno(attore)) return conseguenze;

  const ferita = await applicaCommozione(attore);
  conseguenze.push(ferita
    ? game.i18n.format("CPRX.EsitoCommozione", { nome: attore.name, ferita })
    : game.i18n.format("CPRX.EsitoCommozioneAMano", { nome: attore.name }));
  return conseguenze;
}

/* --- Digital Gladiator: la scheda e l'arena --------------------------- */

/**
 * Il gladiatore e' un attore vero del mondo — un Solitario di Grado 4 fatto
 * col Pacchetto Completo: 62 punti STAT, 86 di Abilita', 2.550 E$ di
 * equipaggiamento, esplosivi esclusi. L'App non lo costruisce e non lo
 * valida: quelli sono conti da scheda, e la scheda del sistema li fa gia'.
 * Qui si tiene solo il collegamento.
 */
function gladiatoreDi(attore) {
  const id = attore?.getFlag(MODULO, "gladiatore");
  return id ? (game.actors.get(id) ?? null) : null;
}

/** Il curriculum del gladiatore: una riga per duello, vinto o perso. */
function arenaStorico(attore) {
  const dati = attore?.getFlag(MODULO, "arena");
  return Array.isArray(dati) ? dati : [];
}

function arenaBilancio(attore) {
  const voci = arenaStorico(attore);
  return {
    duelli: voci.length,
    vinti: voci.filter(v => v.vinto).length,
    persi: voci.filter(v => !v.vinto).length
  };
}

/**
 * Numeri che stanno sulla scheda ma il cui percorso il sistema decide in
 * codice: si prova un elenco di candidati e si ripiega. Stessa idea di
 * `trovaEddies()`, e stesso motivo — `template.json` non li dichiara.
 */
function trovaNumero(attore, percorsi, ripiego) {
  for (const percorso of percorsi) {
    const valore = Number(foundry.utils.getProperty(attore?.system ?? {}, percorso));
    if (Number.isFinite(valore) && valore > 0) return valore;
  }
  return ripiego;
}

const PERCORSI_FERITE = [
  "derivedStats.hp.max", "derivedStats.hp.value", "hp.max", "health.max"
];
const PERCORSI_ARMATURA = [
  "externalData.currentArmorBody.value", "armor.body.sp", "derivedStats.armor.body", "armor.sp"
];

function schedaArena(attore) {
  return {
    attore,
    nome: attore.name,
    ferite: trovaNumero(attore, PERCORSI_FERITE, 40),
    armatura: trovaNumero(attore, PERCORSI_ARMATURA, 11),
    ref: statistica(attore, "ref"),
    corpo: statistica(attore, "body") || 8
  };
}

/**
 * Un duello e' uno scontro all'ultimo sangue fra due Solitari, e non si puo'
 * interrompere. Qui gira per round: iniziativa, poi ognuno tira addosso
 * all'altro finche' uno resta a zero.
 *
 * ATTENZIONE: questo NON e' il combattimento di Cyberpunk RED. Le armi e le
 * abilita' vere stanno sulla scheda in posti che il sistema decide in
 * codice, e leggerle a tentativi sarebbe un modo elaborato di sbagliare.
 * Qui si tira sulle STAT — REF per colpire e schivare, un danno fisso
 * configurabile, l'armatura che assorbe — e il risultato e' una scazzottata
 * verosimile, non una simulazione. Chi vuole il combattimento vero fa
 * combattere i due gladiatori al tavolo e usa la modalita' arbitrata.
 */
const ARENA_ROUND_MASSIMI = 20;

async function risolviDuello(sfidante, sfidato, { danno = "2d6" } = {}) {
  const uno = schedaArena(sfidante);
  const due = schedaArena(sfidato);

  const iniziativa = [
    { g: uno, tiro: (await tiroCpr(uno.ref)).totale },
    { g: due, tiro: (await tiroCpr(due.ref)).totale }
  ].sort((a, b) => b.tiro - a.tiro);

  const vite = new Map([[uno.attore.id, uno.ferite], [due.attore.id, due.ferite]]);
  const righe = [];
  righe.push(game.i18n.format("CPRX.ArenaIniziativa", {
    primo: iniziativa[0].g.nome, secondo: iniziativa[1].g.nome
  }));

  let round = 0;
  let caduto = null;

  while (!caduto && round < ARENA_ROUND_MASSIMI) {
    round += 1;
    for (const { g } of iniziativa) {
      const bersaglio = g === uno ? due : uno;
      if (vite.get(g.attore.id) <= 0) continue;

      const colpo = await tiroCpr(g.ref);
      const scarto = await tiroCpr(bersaglio.ref);

      if (colpo.totale <= scarto.totale) {
        righe.push(game.i18n.format("CPRX.ArenaMancato", {
          round, chi: g.nome, altro: bersaglio.nome,
          colpo: colpo.totale, schivata: scarto.totale
        }));
        continue;
      }

      const tiro = await new Roll(danno).evaluate();
      const passa = Math.max(1, tiro.total - bersaglio.armatura);
      const restano = Math.max(0, vite.get(bersaglio.attore.id) - passa);
      vite.set(bersaglio.attore.id, restano);

      righe.push(game.i18n.format("CPRX.ArenaColpo", {
        round, chi: g.nome, altro: bersaglio.nome,
        danno: passa, restano
      }));

      if (restano <= 0) { caduto = bersaglio; break; }
    }
  }

  // Nessuno a terra entro il tetto: vince chi sta meglio. Il tetto c'e'
  // perche' due gladiatori corazzati e sfortunati girerebbero all'infinito.
  if (!caduto) {
    const a = vite.get(uno.attore.id);
    const b = vite.get(due.attore.id);
    caduto = a === b ? (Math.random() < 0.5 ? uno : due) : (a < b ? uno : due);
    righe.push(game.i18n.format("CPRX.ArenaTempoScaduto", { round }));
  }

  const perdente = caduto.attore;
  const vincitore = perdente === sfidante ? sfidato : sfidante;

  return {
    vincitore,
    perdente,
    round,
    resoconto: righe,
    riassunto: game.i18n.format("CPRX.EsitoDuelloArena", {
      vincitore: vincitore.name, perdente: perdente.name, round
    })
  };
}

/** Fa avanzare il tempo del mondo, ma solo se chi agisce e' un GM. */
async function avanzaTempo(secondi) {
  if (!game.user.isGM) return false;
  if (!game.settings.get(MODULO, "avanzaTempo")) return false;
  try {
    await game.time.advance(secondi);
    return true;
  } catch (errore) {
    console.warn("cprx-agent | tempo non avanzabile:", errore);
    return false;
  }
}

/* --- 4Tify ----------------------------------------------------------- */

const FORTIFY_SCANSIONE = 300;

function statoFortify(attore) {
  const stato = attore.getFlag(MODULO, "fortify");
  return stato?.bersaglio ? stato : null;
}

/* --- MedScan --------------------------------------------------------- */

/**
 * MedScan, dal manuale: 100 E$ per un'ora di specialista in linea, +1 alle
 * prove di Pronto Soccorso e Paramedico per Stabilizzare o fare un
 * Trattamento Rapido; 500 E$ per quattro ore, +1 a Chirurgia o Tecnologia
 * Medica — il tempo che serve a un trattamento, un'installazione, una
 * bioscultura o un intervento.
 *
 * `abilita` sono i nomi da cercare sulla scheda: il consulto vale per
 * quelle e per nessun'altra, ed e' quello che l'App deve dire in chiaro
 * invece di limitarsi a un timer.
 */
const MEDSCAN_LIVELLI = {
  pronto: {
    prezzo: 100, ore: 1, bonus: 1,
    etichetta: "CPRX.MedscanPronto",
    usi: "CPRX.MedscanUsiPronto",
    // Le chiavi vengono dal sistema, non da un'ipotesi: vedi EFFETTI.
    modifiche: [
      { key: "bonuses.firstAid", mode: 2, value: "1", priority: null },
      { key: "bonuses.paramedic", mode: 2, value: "1", priority: null }
    ]
  },
  chirurgia: {
    prezzo: 500, ore: 4, bonus: 1,
    etichetta: "CPRX.MedscanChirurgia",
    usi: "CPRX.MedscanUsiChirurgia",
    modifiche: [
      { key: "bonuses.surgery", mode: 2, value: "1", priority: null },
      { key: "bonuses.medicalTechSkill", mode: 2, value: "1", priority: null }
    ]
  }
};

function statoMedscan(attore) {
  const stato = attore.getFlag(MODULO, "medscan");
  if (!stato?.fino) return null;
  return { ...stato, scaduto: (game.time?.worldTime ?? 0) >= stato.fino };
}

/**
 * Un abbonato Trauma Team Executive usa l'App senza pagare. Il manuale
 * avverte che abusarne puo' costare l'abbonamento: quella e' una faccenda
 * da tavolo, non da codice — l'App si limita a non chiedere soldi.
 */
function abbonatoTrauma(attore) {
  if (attore?.getFlag(MODULO, "traumaExec")) return true;
  return (attore?.items ?? []).some(i =>
    /trauma team/i.test(i.name ?? "") && /exec/i.test(i.name ?? ""));
}

/* --- Ziggurat -------------------------------------------------------- */

const NOMI_ESPERTO_LOCALE = /local expert|esperto locale|conoscenza locale/i;
// Black Chrome, p. 14: +1 alle Prove di Conoscenza della Zona sui quartieri e
// le comunita' della citta' coperta. Era +2, che non sta nel manuale.
const ZIGGURAT_BONUS = 1;

function statoZiggurat(attore) {
  const stato = attore.getFlag(MODULO, "ziggurat");
  return stato?.citta ? stato : null;
}

/**
 * Il Database Urbano del manuale: "uno sportello unico per informazioni su
 * una citta', dai ristoranti ai concerti al sex working". Quindi non un
 * bonus e basta — un elenco vero, che il master compila dalla sua console e
 * chi ha l'App consulta.
 *
 * E' un'impostazione di mondo per la stessa ragione del casellario NCPD:
 * non appartiene a nessun personaggio, e vale per tutto il tavolo.
 */
const ZIGGURAT_CATEGORIE = {
  locali: "CPRX.ZigCatLocali",
  eventi: "CPRX.ZigCatEventi",
  servizi: "CPRX.ZigCatServizi",
  persone: "CPRX.ZigCatPersone",
  zone: "CPRX.ZigCatZone"
};

function zigguratDb() {
  const dati = game.settings.get(MODULO, "zigguratDb");
  return Array.isArray(dati?.voci) ? dati.voci : [];
}

async function scriviZigguratDb(voci) {
  return game.settings.set(MODULO, "zigguratDb", { voci });
}

/* ------------------------------------------------------------------ */
/* Le App del DLC «Tutto sugli Agent»                                   */
/*                                                                      */
/* Le regole vengono dal manuale e sono tutte qui in cima, dove si       */
/* leggono insieme. Dove il manuale tace — Roach Race non ha numeri —  */
/* non c'e' una regola finta: c'e' una corsa da bar e basta.             */
/* ------------------------------------------------------------------ */

/**
 * Il bonus che un Agent da' alle Prove di Archivistica: +2 di serie, +3 con
 * Big IAAA installata. L'effetto scrive la **differenza**, perche' il +2 di
 * base ce l'ha gia' chi ha un Agent in mano e non lo mette questo modulo.
 */
const IAAA_BONUS_BASE = 2;
const IAAA_BONUS_GRANDE = 3;

/**
 * Come si chiama Archivistica sulla scheda. Il confronto e' sul nome perche'
 * i compendi passano da babele — in inglese e' «Library Search», in italiano
 * «Archivistica», e le due parole non si somigliano nemmeno. La stessa
 * ragione per cui `NOMI_ESPERTO_LOCALE` esiste.
 */
const NOMI_ARCHIVISTICA = /library search|archivistica|bibliotheks|recherche|biblioteca/i;

/** Quanto ci mette WatchBox a mappare la stanza, e quanto e' grande. */
const WATCHBOX_MAPPATURA = 300;
const WATCHBOX_LATO = 20;
const WATCHBOX_VD_FURTIVITA = 13;

/** Un lavoretto di HusTool: mezz'ora, dieci eurodollari. */
const HUSTOOL_DURATA = 1800;
const HUSTOOL_PAGA = 10;

/** Il ciclo preparatorio di Brainwasher: un'ora al giorno per una settimana. */
const BRAINWASHER_GIORNI = 7;

/** L'orologio del mondo, con lo zero di ripiego. */
function oraMondo() { return game.time?.worldTime ?? 0; }

function statoBigIaaa(attore) {
  return !!attore.getFlag(MODULO, "bigiaaa")?.acceso;
}

/** Il bonus ad Archivistica che l'Agent sta dando adesso. */
function bonusArchivistica(attore) {
  return statoBigIaaa(attore) ? IAAA_BONUS_GRANDE : IAAA_BONUS_BASE;
}

function statoWatchbox(attore) {
  const stato = attore.getFlag(MODULO, "watchbox");
  return stato?.quando ? stato : null;
}

function statoBrainwasher(attore) {
  const stato = attore.getFlag(MODULO, "brainwasher");
  return {
    sessioni: Number(stato?.sessioni) || 0,
    ultima: Number(stato?.ultima) || null,
    esito: stato?.esito ?? null
  };
}

/**
 * Una sessione di Brainwasher al giorno, e il giorno e' quello del mondo:
 * senza questo controllo si preme il tasto sette volte di fila e il ciclo
 * di una settimana si chiude in tre secondi.
 */
function brainwasherOggiFatta(attore) {
  const { ultima } = statoBrainwasher(attore);
  if (ultima === null) return false;
  return Math.floor(oraMondo() / GIORNO) === Math.floor(ultima / GIORNO);
}

/* --- Roach Race: la corsa -------------------------------------------- */

/**
 * Roach Race era un platform, e un platform non ci sta dentro un Agent di
 * Foundry: si tirava un punteggio e lo si annunciava in chat, una carta per
 * partita. Il tavolo ne veniva sommerso. Adesso e' una **corsa di
 * scarafaggi** su cui si punta: chi apre la corsa da' un minuto a tutti per
 * scegliere, poi i sei corrono e chi arriva primo fa vincere chi l'ha
 * scelto. In chat non va niente.
 *
 * La corsa si decide **tutta dal seme**: stalla, bot, gara intera. Ogni
 * client la ricalcola da se' e vede la stessa cosa senza che nessuno debba
 * trasmettere la gara passo per passo — e senza un client «arbitro» che,
 * chiudendo il browser a meta', lascerebbe la corsa appesa.
 *
 * I nomi non si traducono: sono nomi propri, come quelli di strada.
 */
const ROACH_STALLA = [
  { nome: "Blattarella", colore: "#ff5f9e" },
  { nome: "Chitin Express", colore: "#5ad1ff" },
  { nome: "Kibble Kid", colore: "#ffc93a" },
  { nome: "Neon Nymph", colore: "#b06cff" },
  { nome: "Sewer King", colore: "#6ee7a8" },
  { nome: "Glitch", colore: "#ff7a1a" },
  { nome: "Mama Cucaracha", colore: "#e0e6f0" },
  { nome: "Cromo", colore: "#8fa8c8" },
  { nome: "Lil' Choom", colore: "#ffe45e" },
  { nome: "Rust Bucket", colore: "#ff6b6b" },
  { nome: "Zero-G", colore: "#4ad9b5" },
  { nome: "Night Crawler", colore: "#9b6cff" }
];

/** Quanti scarafaggi corrono. */
const ROACH_IN_PISTA = 6;
/** Quanto resta aperta la corsa per scegliere, in millisecondi. */
const ROACH_ATTESA = 60000;
/** Quanto dura un passo della gara, in millisecondi. */
const ROACH_PASSO = 500;
const ROACH_TRAGUARDO = 100;
/** Un tetto ai passi: una gara che non finisce non deve esistere. */
const ROACH_PASSI_MASSIMI = 240;
/**
 * La rete: chi punta senza essere al tavolo. Su ogni scarafaggio ce ne sono
 * almeno quattro fin dall'apertura — una corsa con la stalla vuota sembra
 * morta — e fino a dodici al via, perche' gli altri arrivano durante
 * l'attesa. Il numero cambia di proposito: con i giocatori sopra, due corse
 * con gli stessi partecipanti devono essere un caso, non la regola.
 */
const ROACH_RETE_MIN = 4;
const ROACH_RETE_MAX = 12;
/** Quante corse tiene l'archivio del tavolo. */
const ROACH_CORSE_TENUTE = 6;
/**
 * Gli orologi dei client non sono allineati al millisecondo: una scelta
 * fatta all'ultimo secondo su un client un po' avanti non va buttata.
 */
const ROACH_TOLLERANZA = 3000;

/** Un numero da una stringa (FNV-1a): lo stesso seme da' sempre la stessa corsa. */
function semeRoach(testo) {
  let h = 2166136261;
  const s = String(testo ?? "");
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** Un generatore deterministico (mulberry32): da 0 a 1, sempre la stessa fila. */
function casualeRoach(seme) {
  let a = seme >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const PISTE_ROACH = new Map();

/**
 * La corsa intera, dal seme: chi corre, chi sono i bot e su chi puntano, e
 * la gara passo per passo con l'ordine d'arrivo. Si ricalcola spesso (il
 * timer della finestra la interroga cinque volte al secondo), quindi resta
 * in memoria per seme.
 */
function pistaRoach(seme) {
  const chiave = String(seme ?? "");
  if (PISTE_ROACH.has(chiave)) return PISTE_ROACH.get(chiave);

  const r = casualeRoach(semeRoach(chiave));

  // La stalla: sei su dodici, ogni corsa una formazione diversa.
  const rimasti = ROACH_STALLA.map((s, i) => ({ ...s, origine: i }));
  const scarafaggi = [];
  while (scarafaggi.length < ROACH_IN_PISTA && rimasti.length) {
    scarafaggi.push(rimasti.splice(Math.floor(r() * rimasti.length), 1)[0]);
  }

  // La rete: i primi quattro su ognuno ci sono gia' all'apertura, gli altri
  // entrano durante l'attesa (`entra` e' la frazione dell'attesa), cosi' i
  // numeri salgono mentre il tavolo sceglie.
  const bot = [];
  for (let k = 0; k < scarafaggi.length; k++) {
    const quanti = ROACH_RETE_MIN + Math.floor(r() * (ROACH_RETE_MAX - ROACH_RETE_MIN + 1));
    for (let j = 0; j < quanti; j++) {
      bot.push({ roach: k, entra: j < ROACH_RETE_MIN ? 0 : 0.05 + r() * 0.9 });
    }
  }

  // La gara: ognuno ha un passo suo, e a ogni passo un po' di fortuna —
  // ogni tanto si pianta, ogni tanto lo scatto glitchato.
  const passo = scarafaggi.map(() => 2.2 + r() * 0.8);
  const posizioni = scarafaggi.map(() => 0);
  const arrivo = scarafaggi.map(() => null);
  const quadri = [posizioni.slice()];

  for (let p = 1; p <= ROACH_PASSI_MASSIMI && arrivo.some(a => a === null); p++) {
    for (let i = 0; i < scarafaggi.length; i++) {
      if (arrivo[i] !== null) continue;
      const sorte = r();
      let avanza = passo[i] * (0.4 + r() * 1.2);
      if (sorte < 0.06) avanza = 0;
      else if (sorte > 0.95) avanza += 6;
      const prima = posizioni[i];
      posizioni[i] = Math.min(ROACH_TRAGUARDO, prima + avanza);
      if (posizioni[i] >= ROACH_TRAGUARDO) {
        // Il momento esatto dentro il passo: due arrivi nello stesso passo
        // si separano qui, non con l'ordine dell'elenco.
        arrivo[i] = p - 1 + (ROACH_TRAGUARDO - prima) / Math.max(avanza, 1e-6);
      }
    }
    quadri.push(posizioni.map(x => Math.round(x * 10) / 10));
  }
  for (let i = 0; i < arrivo.length; i++) if (arrivo[i] === null) arrivo[i] = ROACH_PASSI_MASSIMI;

  const arrivi = scarafaggi.map((_, i) => i).sort((a, b) => (arrivo[a] - arrivo[b]) || (a - b));
  const pista = { scarafaggi, bot, quadri, arrivo, arrivi, passi: quadri.length - 1 };

  if (PISTE_ROACH.size > 20) PISTE_ROACH.clear();
  PISTE_ROACH.set(chiave, pista);
  return pista;
}

/** Quando finisce la gara: all'ultimo arrivato. */
function fineCorsaRoach(corsa) {
  return corsa.partenza + pistaRoach(corsa.seme).passi * ROACH_PASSO;
}

/** «attesa», «gara» o «finita», all'ora data. */
function faseCorsaRoach(corsa, ora) {
  if (ora < corsa.partenza) return "attesa";
  if (ora < fineCorsaRoach(corsa)) return "gara";
  return "finita";
}

/**
 * Dove sta ogni scarafaggio, in percentuale della pista, a un certo momento
 * della gara. Fra un passo e l'altro si interpola: a cinque disegni al
 * secondo e due passi al secondo, senza, si vedrebbero i salti.
 */
function posizioniRoach(corsa, ora) {
  const pista = pistaRoach(corsa.seme);
  const t = Math.max(0, (ora - corsa.partenza) / ROACH_PASSO);
  const i = Math.min(pista.passi, Math.floor(t));
  const j = Math.min(pista.passi, i + 1);
  const f = t - Math.floor(t);
  return pista.quadri[i].map((x, k) => x + (pista.quadri[j][k] - x) * (i === j ? 0 : f));
}

/**
 * Le scelte dei giocatori: una per attore, l'ultima fatta prima del via.
 * Si puo' cambiare idea finche' la corsa e' aperta, e una scelta arrivata
 * dopo il via (con la tolleranza degli orologi) non conta.
 */
function puntateRoach(corsa, puntate) {
  const ultime = new Map();
  for (const p of puntate ?? []) {
    if (!p?.attoreId) continue;
    if (Number(p.quando) >= corsa.partenza + ROACH_TOLLERANZA) continue;
    const prima = ultime.get(p.attoreId);
    if (!prima || Number(p.quando) >= Number(prima.quando)) ultime.set(p.attoreId, p);
  }
  return [...ultime.values()].sort((a, b) => a.quando - b.quando);
}

/**
 * Quante puntate ha ogni scarafaggio a un certo momento: la rete entrata
 * fin li' piu' i giocatori. I nomi non si mostrano — conta quanti sono.
 */
function contaPuntateRoach(corsa, puntate, ora) {
  const pista = pistaRoach(corsa.seme);
  const durata = Math.max(1, corsa.partenza - corsa.creata);
  const trascorso = Math.min(1, Math.max(0, (ora - corsa.creata) / durata));
  const conti = pista.scarafaggi.map(() => 0);
  for (const b of pista.bot) if (b.entra <= trascorso) conti[b.roach] += 1;
  for (const p of puntate ?? []) if (conti[p.roach] !== undefined) conti[p.roach] += 1;
  return conti;
}

/** La corsa da mostrare: la prima aperta ancora in corso, se ce n'e' una. */
function corsaRoachAttiva(corse, ora) {
  return [...corse].sort((a, b) => a.creata - b.creata)
    .find(c => faseCorsaRoach(c, ora) !== "finita") ?? null;
}

/** L'ultima corsa arrivata in fondo. */
function ultimaCorsaRoach(corse, ora) {
  return [...corse].sort((a, b) => b.partenza - a.partenza)
    .find(c => faseCorsaRoach(c, ora) === "finita") ?? null;
}

/**
 * Le statistiche sono di chi ha puntato, e le scrive il suo client la prima
 * volta che vede la corsa finita: `contate` dice quali ha gia' contato, cosi'
 * aprire e chiudere l'App non conta la stessa corsa due volte.
 */
function statoRoach(attore) {
  const stato = attore.getFlag(MODULO, "roachrace") ?? {};
  return {
    corse: Number(stato.corse) || 0,
    vinte: Number(stato.vinte) || 0,
    contate: Array.isArray(stato.contate) ? stato.contate : []
  };
}

/**
 * Elflines Online, con le regole dei DLC gratuiti di R. Talsorian
 * («Elflines Online», «Expansion Pack 1», «Daeric Sylar's Guide»,
 * «Magic Returns»). La versione di prima era inventata — stirpi, classi,
 * sei attributi da 1 a 10 e un livello fino a 60 — e il manuale dice tutta
 * un'altra cosa: un elfo di ELO e' un personaggio di Cyberpunk RED senza
 * Ruolo, con le sue STAT, le sue abilita' e un Rango da 0 a 10.
 *
 * Creazione (ELO p. 2-3): 50 punti STAT su nove STAT — **niente FORTUNA** —
 * ognuna fra 3 e 8; 60 punti abilita' su un elenco ridotto, nessuna oltre 6,
 * le abilita' (x2) costano il doppio; Lingua (Elfico) e' gratis a 4. Poi un
 * Elfname e 200 gp di equipaggiamento dall'armeria, e il resto lo tieni.
 *
 * Progressione (ELO p. 4): ai Ranghi 1-3 si alza una STAT di uno, ed e'
 * obbligatorio; dal 4 al 10 o un'abilita' (x2) di due, o due abilita'
 * normali diverse di due. Niente sale oltre 10. Al Rango 3 arriva il titolo,
 * dalla STAT alzata di piu' — Wayfarer se le tre sono diverse.
 *
 * Quello che resta al tavolo: i combattimenti si tirano con le regole di
 * Cyberpunk RED, e il modulo qui non tira niente. Tiene il conto.
 */
const ELO_STAT = ["int", "ref", "dex", "tech", "cool", "will", "move", "body", "emp"];
const ELO_CREAZIONE = { puntiStat: 50, statMin: 3, statMax: 8, puntiAbilita: 60, abilitaMax: 6, lingua: 4, oro: 200 };
const ELO_RANGO_MAX = 10;
const ELO_RANGHI_STAT = 3;
const ELO_TETTO = 10;
const ELO_TASSA_MORTE = 2000;
const ELO_GP_PER_EB = 100;
const ELO_ABBONAMENTO = 20;
const ELO_VALORE_RANGO_10 = 500;
const ELO_SERVER = "Night City Airgap";

/**
 * L'elenco delle abilita' di ELO, con la STAT da cui partono. Due cambiano
 * STAT rispetto a Cyberpunk RED (Animali e Cavalcare vanno su EMP), molte
 * sono accorpate. Magia (INT) arriva da «Magic Returns» e si prende alla
 * creazione solo comprando una Pietra incantata.
 */
const ELO_ABILITA = [
  { chiave: "animali", stat: "emp" },
  { chiave: "arco", stat: "ref", x2: true },
  { chiave: "atletica", stat: "dex" },
  { chiave: "tecnica", stat: "tech" },
  { chiave: "rissa", stat: "dex" },
  { chiave: "nascondere", stat: "int" },
  { chiave: "composizione", stat: "int" },
  { chiave: "concentrazione", stat: "will" },
  { chiave: "resistenza", stat: "will" },
  { chiave: "evasione", stat: "dex", x2: true },
  { chiave: "medicina", stat: "tech", x2: true },
  { chiave: "elfico", stat: "int", lingua: true },
  { chiave: "mischia", stat: "dex", x2: true },
  { chiave: "percezione", stat: "int" },
  { chiave: "persuasione", stat: "cool" },
  { chiave: "scasso", stat: "tech" },
  { chiave: "navigare", stat: "ref" },
  { chiave: "strumento", stat: "tech" },
  { chiave: "cavalcare", stat: "emp" },
  { chiave: "furtivita", stat: "dex" },
  { chiave: "tracce", stat: "int" },
  { chiave: "sopravvivenza", stat: "int" },
  { chiave: "magia", stat: "int", magia: true }
];

/** I titoli del Rango 3. Sono nomi del gioco e non si traducono. */
const ELO_TITOLI = {
  int: "Sage", ref: "Bowmaster", dex: "Bladedancer", tech: "Quickhand", cool: "Warmheart",
  will: "Wildblood", move: "Windkin", body: "Barkshield", emp: "Druid", pari: "Wayfarer"
};

/** L'armeria di ELO (p. 3), in gp. Le frecce si comprano a dieci per volta. */
const ELO_ARMERIA = [
  { chiave: "cuoio", prezzo: 20 },
  { chiave: "borchie", prezzo: 50 },
  { chiave: "maglia", prezzo: 100 },
  { chiave: "piastre", prezzo: 500 },
  { chiave: "pugnale", prezzo: 50 },
  { chiave: "spadaCorta", prezzo: 50 },
  { chiave: "spadaLunga", prezzo: 100 },
  { chiave: "ascia", prezzo: 500 },
  { chiave: "scudo", prezzo: 100 },
  { chiave: "arco", prezzo: 100 },
  { chiave: "freccia", prezzo: 1, lotto: 10 },
  { chiave: "frecciaVeleno", prezzo: 10, lotto: 10 },
  { chiave: "veleno", prezzo: 100 },
  { chiave: "erbe", prezzo: 50 }
];

/** I pacchi di gp col cambio del manuale: un eurodollaro, cento gp. */
const ELO_PACCHI_GP = [5, 10, 20, 50];

/**
 * «Magic Returns». Una Pietra incantata costa 10 eb nel negozio del gioco,
 * 80 eb le dieci; una a settimana arriva da una Breccia chiusa. Sintonizzarsi
 * consuma una pietra e da' tre incantesimi a caso; potenziarne uno o far
 * evolvere la pietra ne consuma un'altra.
 *
 * La tabella e' quella del d20 con la moneta: venti con croce, venti con
 * testa. Il secondo campo e' il nome inglese, che **serve**: il nome della
 * pietra si compone in ordine alfabetico inverso del nome inglese, anche a
 * un tavolo che gioca in italiano. Poi la sillaba in Elfglish antico, normale
 * e potenziata.
 */
const ELO_PIETRA_PREZZO = 10;
const ELO_PIETRE_PACCO = { quante: 10, prezzo: 80 };
const ELO_INCANTESIMI_NOTI = 3;
const ELO_INCANTESIMI = [
  ["blessingArvish", "Blessing of Arvish", "arva", "arvish"],
  ["blessingEnthenox", "Blessing of Enthenox", "entha", "enthenox"],
  ["corruptMotes", "Corrupt Motes", "mia", "miasax"],
  ["curseArvish", "Curse of Arvish", "arvo", "arvixi"],
  ["curseEnthenox", "Curse of Enthenox", "entho", "enthish"],
  ["dazzlingStars", "Dazzling Stars", "fizz", "fizzizzi"],
  ["dragonbreath", "Dragonbreath", "draca", "dracara"],
  ["dragonstrike", "Dragonstrike", "draci", "drascio"],
  ["elementalAura", "Elemental Aura", "aur", "auros"],
  ["elementalBarrage", "Elemental Barrage", "daka", "dakas"],
  ["elementalBolt", "Elemental Bolt", "sliv", "silvara"],
  ["elementalSphere", "Elemental Sphere", "orba", "orboros"],
  ["elfWind", "Elf Wind", "aera", "aerasi"],
  ["empowerHerbs", "Empower Herbs", "herba", "herbala"],
  ["eraseInjury", "Erase Injury", "me", "medi"],
  ["floatingShield", "Floating Shield", "sto", "stopdis"],
  ["frozenTouch", "Frozen Touch", "froza", "frozara"],
  ["golemFist", "Golem Fist", "fista", "fisticuf"],
  ["goostrike", "Goostrike", "goo", "gooba"],
  ["hateshock", "Hateshock", "detes", "detesto"],
  ["hidePresence", "Hide Presence", "sho", "shoshi"],
  ["livingLightning", "Living Lightning", "zap", "zapa"],
  ["magicDance", "Magic Dance", "vis", "vista"],
  ["magicEye", "Magic Eye", "eya", "eyas"],
  ["magicWard", "Magic Ward", "noh", "nohno"],
  ["magnifySpell", "Magnify Spell", "maxa", "maxam"],
  ["miasmaWave", "Miasma Wave", "wavi", "wavin"],
  ["motestorm", "Motestorm", "mote", "motez"],
  ["powerPrism", "Power Prism", "pri", "prisma"],
  ["purifyMotes", "Purify Motes", "puro", "puros"],
  ["repairMotes", "Repair Motes", "moto", "motori"],
  ["shareSpell", "Share Spell", "felis", "felisaga"],
  ["siphonStone", "Siphon Stone", "moza", "mozasax"],
  ["spellsight", "Spellsight", "zi", "ziti"],
  ["stealSpell", "Steal Spell", "tris", "tristaga"],
  ["transmuteSpell", "Transmute Spell", "tran", "transa"],
  ["trueflight", "Trueflight", "tru", "trutru"],
  ["walkElfline", "Walk Elfline", "elgo", "elgowo"],
  ["zazzolifFriend", "Zazzolif Friend", "zoom", "zoomba"],
  ["zazzoliteAura", "Zazzolite Aura", "zazzo", "zazzoli"]
];

/**
 * I luoghi della guida di Daeric Sylar, dalla A alla Z: il percorso dal
 * Rango 0 al 10. Servono a dire dove l'elfo ha piantato l'ultimo campo —
 * e' li' che torna quando muore. Sono nomi propri del gioco.
 */
const ELO_LUOGHI = [
  "Elfhold", "Hero's Point", "Black Mountain Pass", "Autumn Palace", "Old Hero's Point",
  "Empty Vein", "Dripping Cove", "Port Treasure", "Deepgrave", "Point of No Return",
  "Firsthold", "Scorched Pass", "Valley of Cinders", "Charred Grove", "Whispering Cave",
  "Rotten Grotto", "Temple of Slime", "Razorfire Caverns", "Altar of Fire", "Port Forsaken",
  "Bog of Shadows", "Twisted Eldertree", "Flood Palace", "Pit of Dragons", "Warlock's Tower",
  "Heart of Miasma"
];

/** Un intero dentro i limiti, o il ripiego se il valore non e' un numero. */
function interoFra(valore, min, max, ripiego) {
  const n = Number.parseInt(valore, 10);
  if (!Number.isFinite(n)) return ripiego;
  return Math.min(max, Math.max(min, n));
}

function maiuscolaIniziale(testo) {
  return testo.charAt(0).toUpperCase() + testo.slice(1);
}

/** Il Rango e' quante volte l'elfo e' salito: non si scrive, si conta. */
function eloRango(dati) {
  return Math.min(ELO_RANGO_MAX, Array.isArray(dati?.progressi) ? dati.progressi.length : 0);
}

/** Le STAT di adesso: quelle della creazione piu' i Ranghi 1-3. */
function eloStatAttuali(dati) {
  const stat = {};
  for (const k of ELO_STAT) stat[k] = Number(dati?.stat?.[k]) || 0;
  for (const p of dati?.progressi ?? []) {
    if (p?.stat && p.stat in stat) stat[p.stat] = Math.min(ELO_TETTO, stat[p.stat] + 1);
  }
  return stat;
}

/** Le abilita' di adesso: quelle della creazione piu' i Ranghi 4-10. */
function eloAbilitaAttuali(dati) {
  const abilita = {};
  for (const a of ELO_ABILITA) abilita[a.chiave] = Number(dati?.abilita?.[a.chiave]) || 0;
  for (const p of dati?.progressi ?? []) {
    for (const k of p?.abilita ?? []) {
      if (k in abilita) abilita[k] = Math.min(ELO_TETTO, abilita[k] + 2);
    }
  }
  return abilita;
}

/**
 * Il titolo, dal Rango 3 in poi: la STAT alzata di piu' nei primi tre
 * Ranghi. Con tre STAT diverse e' Wayfarer. Prima del Rango 3 non c'e'.
 */
function eloTitolo(dati) {
  const primi = (dati?.progressi ?? []).slice(0, ELO_RANGHI_STAT).map(p => p?.stat).filter(Boolean);
  if (primi.length < ELO_RANGHI_STAT) return null;
  const conta = {};
  for (const s of primi) conta[s] = (conta[s] ?? 0) + 1;
  const [stat, volte] = Object.entries(conta).sort((a, b) => b[1] - a[1])[0];
  return volte > 1 ? stat : "pari";
}

/** Punti ferita, soglia di Gravemente Ferito e Tiro Salvezza contro la Morte, come in Cyberpunk RED. */
function eloPf(stat) {
  const max = 10 + 5 * Math.ceil(((Number(stat?.body) || 0) + (Number(stat?.will) || 0)) / 2);
  return { max, grave: Math.ceil(max / 2), morte: Number(stat?.body) || 0 };
}

/** Quanto costa alla creazione un insieme di abilita'. Lingua (Elfico) e' gratis fino a 4. */
function eloCostoAbilita(abilita) {
  let punti = 0;
  for (const a of ELO_ABILITA) {
    const livello = Number(abilita?.[a.chiave]) || 0;
    const gratis = a.lingua ? ELO_CREAZIONE.lingua : 0;
    punti += Math.max(0, livello - gratis) * (a.x2 ? 2 : 1);
  }
  return punti;
}

/**
 * Le regole della creazione, in un posto solo: la usano il modulo (per
 * accendere il tasto) e il salvataggio (per rifiutare). Le STAT vanno spese
 * **tutte**; i punti abilita' non devono superare 60 — il Wayfarer di
 * Expansion Pack 1 ne lascia due, e il manuale non dice che sia un errore.
 */
function eloValidaCreazione({ stat, abilita, pietra }) {
  const errori = [];
  let puntiStat = 0;
  for (const k of ELO_STAT) {
    const v = Number(stat?.[k]);
    if (!Number.isInteger(v) || v < ELO_CREAZIONE.statMin || v > ELO_CREAZIONE.statMax) errori.push("stat");
    puntiStat += Number.isFinite(v) ? v : 0;
  }
  if (puntiStat !== ELO_CREAZIONE.puntiStat) errori.push("puntiStat");

  for (const a of ELO_ABILITA) {
    const v = Number(abilita?.[a.chiave] ?? (a.lingua ? ELO_CREAZIONE.lingua : 0));
    const min = a.lingua ? ELO_CREAZIONE.lingua : 0;
    if (!Number.isInteger(v) || v < min || v > ELO_CREAZIONE.abilitaMax) errori.push("abilita");
    if (a.magia && v > 0 && !pietra) errori.push("magia");
  }
  const puntiAbilita = eloCostoAbilita(abilita);
  if (puntiAbilita > ELO_CREAZIONE.puntiAbilita) errori.push("puntiAbilita");

  return { ok: errori.length === 0, errori: [...new Set(errori)], puntiStat, puntiAbilita };
}

/** L'elfo ha la magia se e' sintonizzato su una pietra, o se ha gia' l'abilita'. */
function eloHaMagia(dati) {
  return !!dati?.magia?.sintonia || (Number(dati?.abilita?.magia) || 0) > 0;
}

/**
 * Cosa si puo' scegliere salendo di Rango. Dal 4 in poi la Magia si alza
 * solo se l'elfo ce l'ha: «una nuova abilita' (x1) … che possono alzare
 * normalmente» vale da quando si sintonizzano.
 */
function eloScelteSalita(dati) {
  const rango = eloRango(dati);
  if (rango >= ELO_RANGO_MAX) return null;
  const prossimo = rango + 1;
  if (prossimo <= ELO_RANGHI_STAT) {
    const stat = eloStatAttuali(dati);
    return { prossimo, tipo: "stat", stat: ELO_STAT.filter(k => stat[k] + 1 <= ELO_TETTO) };
  }
  const abilita = eloAbilitaAttuali(dati);
  const magia = eloHaMagia(dati);
  const possibili = ELO_ABILITA.filter(a => (!a.magia || magia) && abilita[a.chiave] + 2 <= ELO_TETTO);
  return {
    prossimo, tipo: "abilita",
    doppie: possibili.filter(a => a.x2).map(a => a.chiave),
    singole: possibili.filter(a => !a.x2).map(a => a.chiave)
  };
}

/**
 * Sale di un Rango. Restituisce i progressi nuovi, o `null` se la scelta
 * non e' ammessa: una STAT dopo il Rango 3, una sola abilita' normale, due
 * abilita' uguali, qualunque cosa che vada oltre 10.
 */
function eloSali(dati, scelta) {
  const opzioni = eloScelteSalita(dati);
  if (!opzioni) return null;
  const progressi = Array.isArray(dati?.progressi) ? dati.progressi : [];
  if (opzioni.tipo === "stat") {
    if (!scelta?.stat || !opzioni.stat.includes(scelta.stat)) return null;
    return [...progressi, { rango: opzioni.prossimo, stat: scelta.stat }];
  }
  const scelte = Array.isArray(scelta?.abilita) ? scelta.abilita : [];
  if (scelte.length === 1 && opzioni.doppie.includes(scelte[0])) {
    return [...progressi, { rango: opzioni.prossimo, abilita: [scelte[0]] }];
  }
  if (scelte.length === 2 && scelte[0] !== scelte[1]
      && scelte.every(k => opzioni.singole.includes(k))) {
    return [...progressi, { rango: opzioni.prossimo, abilita: [scelte[0], scelte[1]] }];
  }
  return null;
}

/**
 * Il nome della Pietra: le sillabe dei tre incantesimi messe in fila, in
 * ordine alfabetico **inverso** del nome inglese, con la sillaba potenziata
 * per quello potenziato. L'esempio del manuale: Zazzolite Aura, Miasma Wave
 * e Dazzling Stars fanno «Zazzowavifizz».
 */
function eloNomePietra(incantesimi, potenziato = null) {
  const voci = (incantesimi ?? [])
    .map(k => ELO_INCANTESIMI.find(i => i[0] === k))
    .filter(Boolean)
    .sort((a, b) => {
      const x = a[1].toLowerCase();
      const y = b[1].toLowerCase();
      return x < y ? 1 : (x > y ? -1 : 0);
    });
  const nome = voci.map(v => (v[0] === potenziato ? v[3] : v[2])).join("");
  return nome ? nome.charAt(0).toUpperCase() + nome.slice(1) : "";
}

/**
 * Tira incantesimi diversi fra loro e da quelli esclusi: moneta, poi d20,
 * come nel manuale. `caso` si puo' passare per provarla.
 */
function eloTiraIncantesimi(quanti, esclusi = [], caso = Math.random) {
  const vietati = new Set(esclusi);
  const scelti = [];
  for (let giri = 0; scelti.length < quanti && giri < 2000; giri++) {
    const moneta = caso() < 0.5 ? 0 : 20;
    const d20 = Math.min(19, Math.floor(caso() * 20));
    const chiave = ELO_INCANTESIMI[moneta + d20][0];
    if (vietati.has(chiave)) continue;
    vietati.add(chiave);
    scelti.push(chiave);
  }
  return scelti;
}

/**
 * Far evolvere la pietra: se ne tiene uno, gli altri due si ritirano e non
 * possono essere ne' quello tenuto ne' quelli che c'erano. Il
 * potenziamento resta solo se resta l'incantesimo potenziato.
 */
function eloEvolvi(sintonia, tieni, caso = Math.random) {
  const attuali = sintonia?.incantesimi ?? [];
  if (!attuali.includes(tieni)) return null;
  const nuovi = eloTiraIncantesimi(ELO_INCANTESIMI_NOTI - 1, attuali, caso);
  return {
    incantesimi: [tieni, ...nuovi],
    potenziato: sintonia.potenziato === tieni ? tieni : null
  };
}

/**
 * L'account come sta sulla scheda. Quello della versione inventata
 * (`stirpe`, `classe`, `attr`) non si converte: non c'e' un modo onesto di
 * ricavare nove STAT da sei attributi che non esistevano. Torna `vecchio`,
 * col nome e la gilda per ripartire dalla creazione.
 */
function statoElflines(attore) {
  const dati = attore?.getFlag?.(MODULO, "elflines");
  if (!dati?.nome) return null;
  if (dati.versione !== 2) {
    return { vecchio: true, nome: String(dati.nome), elfline: String(dati.elfline ?? dati.gilda ?? "") };
  }
  const zaino = {};
  for (const voce of ELO_ARMERIA) zaino[voce.chiave] = interoFra(dati.zaino?.[voce.chiave], 0, 99999, 0);
  const magia = dati.magia ?? {};
  const sintonia = Array.isArray(magia.sintonia?.incantesimi)
    ? {
      incantesimi: magia.sintonia.incantesimi.filter(k => ELO_INCANTESIMI.some(i => i[0] === k)),
      potenziato: magia.sintonia.potenziato ?? null
    }
    : null;
  return {
    versione: 2,
    nome: String(dati.nome),
    elfline: String(dati.elfline ?? ""),
    aspira: ELO_TITOLI[dati.aspira] ? dati.aspira : "",
    campo: ELO_LUOGHI.includes(dati.campo) ? dati.campo : ELO_LUOGHI[0],
    stat: Object.fromEntries(ELO_STAT.map(k => [k, interoFra(dati.stat?.[k], 0, ELO_TETTO, ELO_CREAZIONE.statMin)])),
    abilita: Object.fromEntries(ELO_ABILITA.map(a => [a.chiave, interoFra(dati.abilita?.[a.chiave], 0, ELO_TETTO, 0)])),
    progressi: (Array.isArray(dati.progressi) ? dati.progressi : []).slice(0, ELO_RANGO_MAX),
    oro: interoFra(dati.oro, 0, 999999999, 0),
    pf: dati.pf === null || dati.pf === undefined ? null : interoFra(dati.pf, 0, 999, 0),
    malattia: !!dati.malattia,
    zaino,
    abbonamento: dati.abbonamento !== false,
    magia: {
      pietre: interoFra(magia.pietre, 0, 9999, 0),
      sintonia,
      corrotta: !!magia.corrotta,
      breccia: Number.isFinite(Number(magia.breccia)) ? Number(magia.breccia) : null
    }
  };
}

/**
 * L'abbonamento a ELO: 20 eb al mese per un personaggio, ma **incluso in ogni
 * stile di vita da Prepak Generico in su** (ELO p. 5). Lo stile di vita qui e'
 * il vitto di House, e la soglia non e' una chiave scritta: e' il costo del
 * Prepak Generico. Cosi' un vitto homebrew del master conta per quello che
 * costa, non per come si chiama.
 */
function eloAbbonamentoIncluso(attore) {
  const tabella = vitti();
  const soglia = tabella.generico?.costo ?? VITTO.generico.costo;
  const vitto = statoCasa(attore).vitto;
  return (tabella[vitto]?.costo ?? 0) >= soglia;
}

/**
 * Garden: il Data Pool locale. E' l'unico archivio condiviso su cui scrivono
 * **anche i giocatori**, e per questo i post non ci finiscono dritti — un
 * giocatore non puo' scrivere in un'impostazione di mondo. Passano dalla
 * stessa strada della posta: una busta, e il postino la deposita qui.
 */
const GARDEN_MASSIMO = 120;

/* --- Netwatch Sentinel ----------------------------------------------- */

/**
 * I VD per hackerare un Agent, dal DLC. Cambiano con la qualita' del
 * dispositivo, e cambiano ancora se l'hacker ce l'ha in mano invece che a
 * venti metri: l'accesso diretto non ha bisogno del Breacher.
 */
const QUALITA_AGENT = {
  bassa: { etichetta: "CPRX.QualitaBassa", vdRemoto: 17, vdDiretto: 15 },
  standard: { etichetta: "CPRX.QualitaStandard", vdRemoto: 21, vdDiretto: 17 },
  alta: { etichetta: "CPRX.QualitaAlta", vdRemoto: 24, vdDiretto: 21 }
};

/** Il riavvio del manuale: cinque minuti, e ogni comando installato salta. */
const SENTINEL_RIAVVIO = 300;

/** Come si chiama Elettronica e Sicurezza sulla scheda, in ogni lingua. */
const NOMI_ELETTRONICA = /electronics|security tech|elettronica|sicurezza|elektronik/i;

function statoSentinel(attore) {
  const stato = attore.getFlag(MODULO, "sentinel") ?? {};
  return {
    qualita: QUALITA_AGENT[stato.qualita] ? stato.qualita : "standard",
    riavvio: Number(stato.riavvio) || null,
    registro: Array.isArray(stato.registro) ? stato.registro : []
  };
}

/* --- Ziggurat Patch Pro ---------------------------------------------- */

/** Le quattro linguette dello studio. */
const PATCHPRO_SCHEDE = ["bozze", "pubblicate", "top", "risposte"];

function bozzePatch(attore) {
  const dati = attore.getFlag(MODULO, "patchpro")?.bozze;
  return Array.isArray(dati) ? dati : [];
}

function gardenPatch() {
  const dati = game.settings.get(MODULO, "gardenPatch");
  return Array.isArray(dati?.voci) ? dati.voci : [];
}

async function scriviGardenPatch(voci) {
  return game.settings.set(MODULO, "gardenPatch",
    { voci: voci.slice(-GARDEN_MASSIMO) });
}

/** Quanti commenti tiene un post: oltre, cadono i piu' vecchi. */
const GARDEN_COMMENTI_MASSIMO = 40;

/**
 * Tutto quello che cambia la bacheca passa da qui: pubblicare, commentare,
 * cancellare, il cuore. E' una funzione pura — prende le voci e un ordine,
 * torna le voci nuove, o `null` se non cambia niente — e la chiama solo chi
 * puo' scrivere l'impostazione di mondo: il postino per le buste dei
 * giocatori, il master direttamente dalla console.
 *
 * Il permesso sta qui e non nei tasti, perche' alla busta si arriva anche
 * da macro: un giocatore cancella **solo quello che porta il suo numero**,
 * il master (`master: true`, che `consegna()` concede solo a una busta
 * scritta da un GM) cancella tutto.
 *
 * Ogni ordine e' idempotente — rifarlo non cambia niente — perche' una
 * busta in giacenza puo' passare due volte: dal postino che la trova
 * arrivando e dall'hook. Per questo il cuore porta lo stato voluto
 * (`acceso`) e non «inverti».
 */
function opGarden(voci, op) {
  if (!Array.isArray(voci) || !op?.azione) return null;
  const trova = () => voci.find(v => v.id === op.id);
  const puo = (numero) => !!op.master || (!!op.numero && numero === op.numero);

  switch (op.azione) {
    case "pubblica": {
      const testo = String(op.testo ?? "").trim();
      if (!op.id || !testo || trova()) return null;
      return [...voci, {
        id: op.id,
        autore: op.autore || "—",
        numero: op.numero ?? "",
        testo,
        quando: op.quando ?? 0,
        mondo: op.mondo ?? null,
        master: !!op.master,
        cuori: [],
        commenti: []
      }];
    }

    case "commenta": {
      const voce = trova();
      const testo = String(op.testo ?? "").trim();
      if (!voce || !testo || !op.idCommento) return null;
      const commenti = Array.isArray(voce.commenti) ? voce.commenti : [];
      if (commenti.some(c => c.id === op.idCommento)) return null;
      const nuovi = [...commenti, {
        id: op.idCommento,
        autore: op.autore || "—",
        numero: op.numero ?? "",
        testo,
        quando: op.quando ?? 0,
        mondo: op.mondo ?? null,
        master: !!op.master
      }].slice(-GARDEN_COMMENTI_MASSIMO);
      return voci.map(v => (v.id === voce.id ? { ...v, commenti: nuovi } : v));
    }

    case "cancella": {
      const voce = trova();
      if (!voce || !puo(voce.numero)) return null;
      return voci.filter(v => v.id !== voce.id);
    }

    case "cancellaCommento": {
      const voce = trova();
      const commenti = Array.isArray(voce?.commenti) ? voce.commenti : [];
      const commento = commenti.find(c => c.id === op.idCommento);
      if (!commento || !puo(commento.numero)) return null;
      return voci.map(v => (v.id === voce.id
        ? { ...v, commenti: commenti.filter(c => c.id !== commento.id) }
        : v));
    }

    case "cuore": {
      const voce = trova();
      if (!voce || !op.numero) return null;
      const cuori = Array.isArray(voce.cuori) ? voce.cuori : [];
      const presente = cuori.includes(op.numero);
      if (!!op.acceso === presente) return null;
      const nuovi = op.acceso ? [...cuori, op.numero] : cuori.filter(n => n !== op.numero);
      return voci.map(v => (v.id === voce.id ? { ...v, cuori: nuovi } : v));
    }

    default:
      return null;
  }
}

/** Quanti caratteri ha un post, come su un social vero. */
const GARDEN_CARATTERI = 280;

/**
 * Il nome di strada scritto come un @handle: minuscole, niente spazi. E'
 * solo il modo di scriverlo — il numero non c'entra e non si mostra.
 */
function handleSocial(nome) {
  const pulito = String(nome ?? "")
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .toLowerCase().replace(/[^a-z0-9_]+/g, "_").replace(/^_+|_+$/g, "");
  return `@${pulito || "anon"}`;
}

/**
 * Il colore dell'avatar, dal nome: lo stesso autore ha sempre lo stesso
 * colore, e un feed di tondi tutti uguali non fa riconoscere nessuno.
 */
function tintaAvatar(nome) {
  let h = 0;
  for (const c of String(nome ?? "")) h = (h * 31 + c.codePointAt(0)) >>> 0;
  return `hsl(${h % 360} 65% 62%)`;
}

/** Esegue un ordine sulla bacheca. Solo un GM: l'impostazione e' di mondo. */
async function eseguiGarden(op) {
  if (!game.user.isGM) return false;
  const nuove = opGarden(gardenPatch(), op);
  if (!nuove) return false;
  await scriviGardenPatch(nuove);
  if (op.azione === "commenta") await avvisaAutoreGarden(nuove, op);
  return true;
}

/**
 * Chi ha scritto un post sa quando qualcuno gli risponde: un avviso sulla
 * sua scheda, che squilla. Lo scrive chi ha appena eseguito l'ordine — un
 * GM, il postino o il master dalla console — e un GM possiede ogni scheda.
 * Passa solo quando `opGarden()` ha cambiato qualcosa: un commento rifatto
 * due volte dalla giacenza non avvisa due volte. Non si avvisa chi commenta
 * il proprio post, ne' il master per i post firmati da lui: quelli li vede
 * nella console.
 */
async function avvisaAutoreGarden(voci, op) {
  const post = voci.find(v => v.id === op.id);
  if (!post || post.master || !post.numero) return;
  if (normalizzaNumero(post.numero) === normalizzaNumero(op.numero)) return;
  const autore = attorePerNumero(post.numero);
  if (!autore) return;
  await segnaAvviso(autore, {
    app: "garden", icona: APP_ACQUISTABILI.garden.icona, squilla: true,
    titolo: game.i18n.format("CPRX.GardenAvvisoCommento", { chi: op.autore || "—" }),
    testo: String(op.testo ?? "").slice(0, 70)
  });
}

/**
 * Un ordine sulla bacheca da un Agent. Un GM scrive e basta; un giocatore
 * manda una busta di servizio e la esegue il postino — la stessa strada
 * del post, per la stessa ragione.
 */
async function mandaGarden(attore, op) {
  const mio = numeroDi(attore);
  if (!mio) return false;
  const ordine = { ...op, numero: mio, master: false };
  if (game.user.isGM) return eseguiGarden(ordine);

  await invia({
    tipo: TIPO.SERVIZIO,
    app: "garden",
    titolo: APP_ACQUISTABILI.garden.nome,
    da: mio,
    daAttore: attore,
    anonimo: false,
    testo: game.i18n.localize("CPRX.AppGardenTitolo"),
    garden: ordine
  });
  return true;
}

/* --- Roach Race: dove stanno le corse --------------------------------- */

/** L'archivio delle corse del tavolo: un'impostazione di mondo, come Garden. */
function archivioRoach() {
  const dati = game.settings.get(MODULO, "roachCorse");
  return Array.isArray(dati?.corse) ? dati.corse : [];
}

/**
 * Le corse come le vede questo client: l'archivio piu' le buste ancora in
 * giro. Senza un GM collegato nessuno archivia, ma la corsa si apre, si
 * punta e si corre lo stesso — e' la stessa strada di `traffico()`.
 */
function corseRoach() {
  const corse = new Map(archivioRoach().map(c =>
    [c.id, { ...c, puntate: [...(c.puntate ?? [])] }]));
  const sospese = [];
  for (const messaggio of game.messages) {
    const f = messaggio.flags?.[MODULO];
    if (f?.tipo !== TIPO.ROACH) continue;
    if (f.corsa?.id && !corse.has(f.corsa.id)) corse.set(f.corsa.id, { ...f.corsa, puntate: [] });
    if (f.puntata?.idCorsa) sospese.push(f.puntata);
  }
  for (const puntata of sospese) corse.get(puntata.idCorsa)?.puntate.push(puntata);
  return [...corse.values()];
}

/** Il postino deposita la busta nell'archivio. Rifarlo e' innocuo. */
async function depositaRoach(f) {
  let corse = archivioRoach();
  if (f.corsa?.id && !corse.some(c => c.id === f.corsa.id)) {
    corse = [...corse, { ...f.corsa, puntate: [] }];
  }
  if (f.puntata?.idCorsa) {
    corse = corse.map(c => (c.id !== f.puntata.idCorsa ? c
      : { ...c, puntate: puntateRoach(c, [...(c.puntate ?? []), f.puntata]) }));
  }
  corse.sort((a, b) => a.creata - b.creata);
  return game.settings.set(MODULO, "roachCorse", { corse: corse.slice(-ROACH_CORSE_TENUTE) });
}

/**
 * La busta di una corsa va a **tutti**: chiunque abbia l'App deve poterla
 * vedere e puntarci, e non c'e' un destinatario da cui partire. Resta
 * nascosta come ogni busta, e in chat non compare niente — era il motivo
 * per cui Roach Race e' stata rifatta.
 */
async function inviaRoach(dati) {
  const carico = {
    tipo: TIPO.ROACH,
    idVoce: foundry.utils.randomID(),
    anonimo: false,
    quando: Date.now(), mondo: oraMondo(),
    ...dati
  };
  return ChatMessage.create({
    speaker: { alias: "AGENT" },
    content: `<div class="cprx-busta">${cartaChat(carico)}</div>`,
    whisper: game.users.map(u => u.id),
    flags: { [MODULO]: carico }
  });
}

/**
 * Chi ha l'App lo deve sapere quando qualcuno apre una corsa: ha un minuto,
 * e dentro un'altra App non lo vedrebbe. Il GM no — non punta, e con sei
 * giocatori si troverebbe sei avvisi per sera.
 */
function avvisaCorsaRoach(f) {
  if (game.user.isGM) return;
  const miei = game.actors.filter(a => a.isOwner && !agentDistrutto(a)
    && appInstallate(a).includes("roachrace"));
  if (!miei.length) return;
  suona(SUONO_MESSAGGIO);
  ui.notifications.info(game.i18n.format("CPRX.RoachAvviso", {
    nome: f.corsa?.apertoDa?.nome || "—",
    secondi: Math.round(ROACH_ATTESA / 1000)
  }));
}

/* --- Braindance Player ------------------------------------------------ */

/**
 * Uno shard non e' di nessun personaggio: e' una registrazione che gira per
 * Night City, e chi decide cosa c'e' dentro e' il master. Quindi la libreria
 * e' il **quarto archivio condiviso** dopo il casellario NCPD, il Database
 * Urbano e l'archivio aziendale, con la stessa regola: ci scrive solo il GM,
 * dalla console, e l'App non ha un tasto di scrittura.
 *
 *   { id, titolo, autore, genere, durata, meta, testo, vd, a, quando }
 *
 * `a` e' il numero a cui lo shard e' arrivato, oppure `"*"` se e' roba che
 * si trova in giro — la stessa forma di `corp: "*"` nell'archivio aziendale.
 * `durata` sono minuti, `vd` la soglia della prova (0 = nessuna prova).
 */
const BD_GENERI = {
  legale: { etichetta: "CPRX.BdLegale", avviso: "CPRX.BdAvvisoLegale", vd: 0 },
  grezza: { etichetta: "CPRX.BdGrezza", avviso: "CPRX.BdAvvisoGrezza", vd: 13 },
  illegale: { etichetta: "CPRX.BdIllegale", avviso: "CPRX.BdAvvisoIllegale", vd: 15 }
};

/**
 * I cinque filtri sensoriali. Sono **etichette, non meccaniche**, per la
 * stessa ragione delle attivita' del tempo morto: quanto pesa sentire il
 * dolore di chi ha registrato lo decide il master, non una tabella inventata
 * qui. Il modulo si limita a scrivere nella carta in chat quali sensi erano
 * accesi, che e' esattamente quello che serve al tavolo per giudicare.
 */
const BD_FILTRI = ["vista", "udito", "olfatto", "tatto", "emozioni"];

/** Come si chiama Resistere a Torture/Droghe sulla scheda, in ogni lingua. */
const NOMI_RESISTERE = /tortur|folter/i;

/** Quanti shard tiene la libreria condivisa: oltre, cadono i piu' vecchi. */
const BD_MASSIMO = 200;

function bdArchivio(numero = null) {
  const dati = game.settings.get(MODULO, "bdArchivio");
  let voci = Array.isArray(dati) ? dati : [];

  if (numero !== null) voci = voci.filter(v => (v.a ?? "*") === "*" || v.a === numero);

  return voci.slice().sort((a, b) => (b.quando ?? 0) - (a.quando ?? 0));
}

async function scriviBdArchivio(voci) {
  return game.settings.set(MODULO, "bdArchivio", voci.slice(-BD_MASSIMO));
}

/** Il genere di uno shard, con il ripiego: quello che non conosco e' legale. */
function genereBd(voce) {
  return BD_GENERI[voce?.genere] ? voce.genere : "legale";
}

/**
 * La soglia della prova. Sta sulla voce se il master l'ha scritta, altrimenti
 * e' quella del genere: cosi' un master che aggiunge un BD nero senza toccare
 * il campo ottiene comunque la prova, e uno che vuole un numero suo lo scrive.
 */
function vdBd(voce) {
  const scritto = Number(voce?.vd);
  return Number.isFinite(scritto) && scritto > 0 ? scritto : BD_GENERI[genereBd(voce)].vd;
}

function statoBraindance(attore) {
  const stato = attore?.getFlag(MODULO, "braindance") ?? {};
  const filtri = {};
  for (const chiave of BD_FILTRI) filtri[chiave] = stato.filtri?.[chiave] !== false;
  return {
    shard: stato.shard ?? null,
    filtri,
    visti: Array.isArray(stato.visti) ? stato.visti : []
  };
}

/**
 * L'onda del riproduttore. E' decorazione, ma **stabile**: nasce
 * dall'identificativo dello shard, quindi la stessa registrazione ha sempre
 * la stessa forma. Un'onda casuale che cambia a ogni ridisegno si nota
 * subito e fa sembrare rotto tutto il resto — la stessa ragione per cui il
 * seriale nasce dall'id dell'attore.
 */
function ondaBd(id, quante = 40) {
  const testo = String(id ?? "");
  const barre = [];
  let seme = 0;
  for (let i = 0; i < testo.length; i++) seme = (seme * 31 + testo.charCodeAt(i)) % 100000;
  for (let i = 0; i < quante; i++) {
    seme = (seme * 1103515245 + 12345) % 2147483648;
    barre.push(18 + (seme % 82));
  }
  return barre;
}

/* ------------------------------------------------------------------ */
/* Catalogo della Vetrina                                               */
/* Tutti i compendi di oggetti in un elenco solo. L'indicizzazione e'    */
/* lenta, quindi si fa una volta per sessione: api.svuotaCatalogo() la   */
/* rifa'.                                                                */
/* ------------------------------------------------------------------ */

const TIPI_ESCLUSI = new Set(["skill", "role", "criticalInjury", "critical-injury"]);

const ORDINE_TIPI = [
  "gear", "cyberware", "weapon", "ammo", "armor", "clothing",
  "cyberdeck", "program", "vehicle", "drug", "itemUpgrade"
];

/**
 * Possibili assi di sottocategoria. Non so quale usi il sistema per ogni
 * tipo, quindi si indicizzano tutti e si sceglie a posteriori quello che
 * produce piu' gruppi distinti dentro la categoria aperta.
 */
const CAMPI_SOTTOCATEGORIA = [
  "system.type", "system.category", "system.subtype",
  "system.slotType", "system.weaponType", "system.class", "system.gearType"
];

/**
 * Per i tipi che conosciamo l'asse giusto e' scritto qui, e non si tira a
 * indovinare. Serviva: un pugno di cyberware sono anche armi e portano un
 * `weaponType`, che da solo produce piu' valori distinti di `system.type` —
 * e l'euristica finiva per dividere il Cyberware in "Lanciagranate" e
 * "Corpo a corpo pesante".
 */
const CAMPI_PREFERITI = {
  weapon: "system.weaponType",
  cyberware: "system.type",
  program: "system.class",
  armor: "system.type",
  gear: "system.category",
  clothing: "system.type",
  vehicle: "system.category"
};

/**
 * L'asse su cui dividere una categoria. Si guarda prima la mappa, poi si
 * ripiega sul campo che **copre piu' articoli** — non su quello con piu'
 * valori distinti: un campo che vale per dieci pezzi su trecento puo'
 * avere dieci valori diversi e vincere lo stesso, ed e' esattamente come
 * le armi finivano dentro il cyberware.
 */
function assePerCategoria(categoria, articoli) {
  const copre = (campo) => articoli.filter(a => a.sotto?.[campo]).length;
  const distinti = (campo) => new Set(articoli.map(a => a.sotto?.[campo]).filter(Boolean)).size;

  const preferito = CAMPI_PREFERITI[categoria];
  if (preferito && distinti(preferito) > 1 && copre(preferito) >= articoli.length * 0.5) {
    return preferito;
  }

  let scelto = null;
  let miglioreCopertura = 0;
  let migliorGruppi = 0;

  for (const campo of CAMPI_SOTTOCATEGORIA) {
    const c = copre(campo);
    const g = distinti(campo);
    // Un asse che divide in un gruppo solo non divide niente, e uno che
    // lascia fuori piu' di meta' della categoria confonde e basta.
    if (g <= 1 || c < articoli.length * 0.5) continue;
    if (c > miglioreCopertura || (c === miglioreCopertura && g > migliorGruppi)) {
      miglioreCopertura = c;
      migliorGruppi = g;
      scelto = campo;
    }
  }
  return scelto;
}

const PERCORSI_PREZZO = ["system.price.market", "system.price.value", "system.price", "system.cost"];

function prezzoDi(voce) {
  for (const percorso of PERCORSI_PREZZO) {
    const v = Number(foundry.utils.getProperty(voce, percorso));
    if (Number.isFinite(v) && v > 0) return v;
  }
  return null;
}

/**
 * I Compendi Extra rifanno in italiano **tutti** gli oggetti del sistema: il
 * Manuale Base nei `cprx-base-*` (un clone per ogni voce dei `core_*`), i DLC
 * nei compendi per categoria. Con tutti e due attivi la Vetrina mostrava ogni
 * pistola due o tre volte, una in inglese tradotta da babele e una in
 * italiano. Se il modulo c'e', di serie si tengono i suoi e si lasciano fuori
 * quelli del sistema; chi vuole un altro giro scrive i compendi a mano
 * nell'impostazione, e quella vince sempre.
 */
const COMPENDI_EXTRA = "cprx-compendi";

function rifattoDaiCompendiExtra(pacchetto) {
  if (!game.modules.get(COMPENDI_EXTRA)?.active) return false;
  return pacchetto.metadata.packageType === "system"
    && pacchetto.metadata.packageName === game.system.id;
}

let CATALOGO = null;
let CATALOGO_IN_CORSO = null;

async function costruisciCatalogo() {
  const filtro = (game.settings.get(MODULO, "compendiNegozio") ?? "")
    .split(",").map(x => x.trim()).filter(Boolean);

  const pacchetti = game.packs.filter(p =>
    p.documentName === "Item" && (filtro.length === 0
      ? !rifattoDaiCompendiExtra(p)
      : filtro.includes(p.metadata.id)));

  const articoli = [];

  for (const pacchetto of pacchetti) {
    let indice;
    try {
      indice = await pacchetto.getIndex({
        fields: ["system.price", "system.cost", "type", ...CAMPI_SOTTOCATEGORIA]
      });
    } catch (errore) {
      console.warn(`cprx-agent | compendio non leggibile: ${pacchetto.metadata.id}`, errore);
      continue;
    }

    for (const voce of indice.contents) {
      const tipo = voce.type ?? "altro";
      if (TIPI_ESCLUSI.has(tipo)) continue;

      const sotto = {};
      for (const campo of CAMPI_SOTTOCATEGORIA) {
        const v = foundry.utils.getProperty(voce, campo);
        if (typeof v === "string" && v.trim()) sotto[campo] = v.trim();
      }

      articoli.push({
        uuid: `Compendium.${pacchetto.metadata.id}.${voce._id}`,
        nome: voce.name,
        immagine: voce.img,
        tipo,
        fonte: pacchetto.metadata.label ?? pacchetto.metadata.id,
        prezzo: prezzoDi(voce),
        disponibilita: foundry.utils.getProperty(voce, "system.price.category") ?? "",
        sotto
      });
    }
  }

  return articoli;
}

async function catalogo() {
  if (CATALOGO) return CATALOGO;
  if (!CATALOGO_IN_CORSO) {
    ui.notifications.info(game.i18n.localize("CPRX.IndicizzoCataloghi"));
    CATALOGO_IN_CORSO = costruisciCatalogo().then(a => {
      CATALOGO = a;
      CATALOGO_IN_CORSO = null;
      return a;
    });
  }
  return CATALOGO_IN_CORSO;
}

function svuotaCatalogo() {
  CATALOGO = null;
  CATALOGO_IN_CORSO = null;
}

function etichettaTipo(tipo) {
  const chiave = `CPRX.Tipo.${tipo}`;
  const tradotta = game.i18n.localize(chiave);
  return tradotta === chiave ? tipo : tradotta;
}

/** Rende leggibile un valore come "cyberEye" o "medium_pistol". */
function leggibile(grezzo) {
  return String(grezzo)
    .replace(/[_-]+/g, " ")
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^./, c => c.toUpperCase());
}

/* ------------------------------------------------------------------ */
/* Accesso ai dati sull'attore                                          */
/* ------------------------------------------------------------------ */

function leggiVoci(attore, app) {
  const dati = attore.getFlag(MODULO, app);
  return Array.isArray(dati) ? dati : [];
}

async function scriviVoci(attore, app, voci) {
  return attore.setFlag(MODULO, app, voci);
}

/**
 * Le tre App gratuite della Ziggurat sono di serie: ci sono su ogni Agent,
 * non si comprano e non si disinstallano. Non sono un elenco a parte —
 * stanno in `APP_ACQUISTABILI` come le altre, con `diSerie: true` — perche'
 * un'App definita in due posti e' un'App che prima o poi diverge.
 *
 * Il posto dove la regola vale davvero e' qui: possedute e installate le
 * riportano sempre, quindi la griglia della home, il dock e lo Store le
 * vedono senza sapere niente di tutto questo.
 */
const APP_DI_SERIE = Object.entries(APP_ACQUISTABILI)
  .filter(([, def]) => def.diSerie)
  .map(([chiave]) => chiave);

function appPossedute(attore) {
  const d = attore.getFlag(MODULO, "appPossedute");
  return [...new Set([...APP_DI_SERIE, ...(Array.isArray(d) ? d : [])])];
}

function appInstallate(attore) {
  const d = attore.getFlag(MODULO, "appInstallate");
  return [...new Set([...APP_DI_SERIE, ...(Array.isArray(d) ? d : [])])];
}

/* ------------------------------------------------------------------ */
/* La finestra                                                          */
/* ------------------------------------------------------------------ */

/** I campi che un ridisegno da fuori non deve toccare: non contengono testo. */
const CAMPI_NON_CONSERVATI = new Set(["checkbox", "radio", "hidden", "file", "button", "submit", "range", "color"]);

/** Quanto resta giu' la striscia prima di ritirarsi da sola. */
const STRISCIA_DURATA = 6000;

class Agent extends HandlebarsApplicationMixin(ApplicationV2) {

  constructor(attore, opzioni = {}) {
    super(opzioni);
    this.attore = attore;
    this.stato = { app: null, modifica: null };
    this._scorrimento = 0;
    // La pagina della home sta sull'istanza, non in `stato`: entrare in
    // un'App e tornare indietro deve riportarti dov'eri.
    this._pagina = 0;
    // A che punto sei della prima accensione. Anche questo e' dove sei
    // adesso, non un dato del personaggio: quello che scegli si salva subito.
    this._setupPasso = 0;
  }

  /**
   * **La finestra non ha cornice.** Il telefono e' disegnato dentro — scocca,
   * tacca, tasti laterali — e due cornici una dentro l'altra erano il motivo
   * per cui il corpo del telefono non era mai stato portato dal mockup.
   *
   * Il prezzo e' che trascinamento e chiusura non ce li da' piu' Foundry: il
   * manico e' la targhetta (`data-manico`, `#agganciaTrascinamento()`) e la
   * chiusura e' il suo tasto, che usa l'azione `close` di ApplicationV2 —
   * quella funziona anche senza cornice.
   *
   * Niente `resizable`: la maniglia sta sulla cornice, e comunque un telefono
   * ha la sua misura.
   */
  static DEFAULT_OPTIONS = {
    classes: ["cprx", "cprx-agent", "cprx-agent-telefono"],
    tag: "div",
    window: {
      frame: false,
      positioned: true,
      title: "CPRX.TitoloAgent",
      icon: "fa-solid fa-mobile-screen-button"
    },
    position: { width: 400, height: 720 },
    actions: {
      apriApp: Agent.#onApriApp,
      home: Agent.#onHome,
      pagina: Agent.#onPagina,
      nuovo: Agent.#onNuovo,
      modifica: Agent.#onModifica,
      elimina: Agent.#onElimina,
      salva: Agent.#onSalva,
      annulla: Agent.#onAnnulla,
      scegliTema: Agent.#onScegliTema,
      salvaPreferenze: Agent.#onSalvaPreferenze,
      // Prima accensione
      setupAvanti: Agent.#onSetupAvanti,
      setupHandle: Agent.#onSetupHandle,
      setupIndietro: Agent.#onSetupIndietro,
      ripristina: Agent.#onRipristina,
      // Corp Link
      corpScheda: Agent.#onCorpScheda,
      commuta: Agent.#onCommuta,
      sblocca: Agent.#onSblocca,
      blocca: Agent.#onBlocca,
      bancaInvia: Agent.#onBancaInvia,
      casaScegli: Agent.#onCasaScegli,
      casaPaga: Agent.#onCasaPaga,
      qgProponi: Agent.#onQgProponi,
      qgRitira: Agent.#onQgRitira,
      qgNelQg: Agent.#onQgNelQg,
      // Calendario e downtime
      calMese: Agent.#onCalMese,
      calGiorno: Agent.#onCalGiorno,
      dtApri: Agent.#onDtApri,
      dtSalva: Agent.#onDtSalva,
      dtAnnulla: Agent.#onDtAnnulla,
      dtRitira: Agent.#onDtRitira,
      // Vetrina
      scegliCategoria: Agent.#onScegliCategoria,
      scegliSotto: Agent.#onScegliSotto,
      cerca: Agent.#onCerca,
      abbordabili: Agent.#onAbbordabili,
      compra: Agent.#onCompra,
      // App Store
      compraApp: Agent.#onCompraApp,
      installaApp: Agent.#onInstallaApp,
      disinstallaApp: Agent.#onDisinstallaApp,
      // Rete
      apriConversazione: Agent.#onApriConversazione,
      inviaSms: Agent.#onInviaSms,
      cifra: Agent.#onCifra,
      cancellaCifra: Agent.#onCancellaCifra,
      chiama: Agent.#onChiama,
      gruppoChiama: Agent.#onGruppoChiama,
      rispondiChiamata: Agent.#onRispondiChiamata,
      chiudiChiamata: Agent.#onChiudiChiamata,
      chiamataAggiungi: Agent.#onChiamataAggiungi,
      chiamataInvita: Agent.#onChiamataInvita,
      chiamataSfondo: Agent.#onChiamataSfondo,
      chiamataApri: Agent.#onChiamataApri,
      salvaContatto: Agent.#onSalvaContatto,
      cancellaChat: Agent.#onCancellaChat,
      rigeneraNumero: Agent.#onRigeneraNumero,
      // Phone
      telefonoScheda: Agent.#onTelefonoScheda,
      filtroMsg: Agent.#onFiltroMsg,
      compositore: Agent.#onCompositore,
      filtroGig: Agent.#onFiltroGig,
      filtroBanca: Agent.#onFiltroBanca,
      fasciaStore: Agent.#onFasciaStore,
      bancaPannello: Agent.#onBancaPannello,
      bancaPagaRichiesta: Agent.#onBancaPagaRichiesta,
      bancaIgnoraRichiesta: Agent.#onBancaIgnoraRichiesta,
      bancaRichiedi: Agent.#onBancaRichiedi,
      sfondo: Agent.#onSfondo,
      apriContatto: Agent.#onApriContatto,
      chiudiContatto: Agent.#onChiudiContatto,
      contattoPreferito: Agent.#onPreferito,
      // Gruppi
      gruppoNuovo: Agent.#onGruppoNuovo,
      gruppoCrea: Agent.#onGruppoCrea,
      gruppoAnnulla: Agent.#onGruppoAnnulla,
      gruppoEsci: Agent.#onGruppoEsci,
      // Agent distrutto
      riparaAgent: Agent.#onRiparaAgent,
      // Digital Gladiator
      sfida: Agent.#onSfida,
      accettaSfida: Agent.#onAccettaSfida,
      rifiutaSfida: Agent.#onRifiutaSfida,
      gladiatoreScegli: Agent.#onGladiatoreScegli,
      gladiatoreApri: Agent.#onGladiatoreApri,
      // 4Tify
      fortifyScandisci: Agent.#onFortifyScandisci,
      fortifyUsa: Agent.#onFortifyUsa,
      fortifyScarta: Agent.#onFortifyScarta,
      // NCPD
      schedaApri: Agent.#onSchedaApri,
      schedaAnnulla: Agent.#onSchedaAnnulla,
      // MedScan
      medscanRichiedi: Agent.#onMedscanRichiedi,
      // Ziggurat
      zigguratSalva: Agent.#onZigguratSalva,
      zigguratConsulta: Agent.#onZigguratConsulta,
      zigguratCategoria: Agent.#onZigguratCategoria,
      zigguratCerca: Agent.#onZigguratCerca,
      // Le App del DLC «Tutto sugli Agent»
      alexCerca: Agent.#onAlexCerca,
      alexTira: Agent.#onAlexTira,
      zpostLinguetta: Agent.#onZpostLinguetta,
      zpostApri: Agent.#onZpostApri,
      zpostChiudi: Agent.#onZpostChiudi,
      zpostRispondi: Agent.#onZpostRispondi,
      zpostInvia: Agent.#onZpostInvia,
      zpostNuova: Agent.#onZpostNuova,
      zpostInoltra: Agent.#onZpostInoltra,
      zpostCancella: Agent.#onZpostCancella,
      gardenPubblica: Agent.#onGardenPubblica,
      gardenCuore: Agent.#onGardenCuore,
      gardenFeed: Agent.#onGardenFeed,
      gardenApri: Agent.#onGardenApri,
      gardenScrivi: Agent.#onGardenScrivi,
      gardenCommenta: Agent.#onGardenCommenta,
      gardenCancella: Agent.#onGardenCancella,
      gardenCancellaCommento: Agent.#onGardenCancellaCommento,
      trasfA: Agent.#onTrasfA,
      medscanLivello: Agent.#onMedscanLivello,
      gladiatoreCambia: Agent.#onGladiatoreCambia,
      medscanPer: Agent.#onMedscanPer,
      trasfNumero: Agent.#onTrasfNumero,
      trasfImporto: Agent.#onTrasfImporto,
      bangInvia: Agent.#onBangInvia,
      husLavoretto: Agent.#onHustoolLavoretto,
      roachApri: Agent.#onRoachApri,
      roachPunta: Agent.#onRoachPunta,
      watchAvvia: Agent.#onWatchboxAvvia,
      watchSpegni: Agent.#onWatchboxSpegni,
      bwSessione: Agent.#onBrainwasherSessione,
      bwChiudi: Agent.#onBrainwasherChiudi,
      eloScheda: Agent.#onEloScheda,
      eloNuovo: Agent.#onEloNuovo,
      eloModifica: Agent.#onEloModifica,
      eloAnnulla: Agent.#onEloAnnulla,
      eloCrea: Agent.#onEloCrea,
      eloSalva: Agent.#onEloSalva,
      eloElimina: Agent.#onEloElimina,
      eloSaliApri: Agent.#onEloSaliApri,
      eloSali: Agent.#onEloSali,
      eloScendi: Agent.#onEloScendi,
      eloPf: Agent.#onEloPf,
      eloMorte: Agent.#onEloMorte,
      eloGuarisci: Agent.#onEloGuarisci,
      eloOro: Agent.#onEloOro,
      eloCompraGp: Agent.#onEloCompraGp,
      eloCompra: Agent.#onEloCompra,
      eloTogli: Agent.#onEloTogli,
      eloAbbonamento: Agent.#onEloAbbonamento,
      eloPietre: Agent.#onEloPietre,
      eloBreccia: Agent.#onEloBreccia,
      eloSintonizza: Agent.#onEloSintonizza,
      eloMagiaModo: Agent.#onEloMagiaModo,
      eloPotenzia: Agent.#onEloPotenzia,
      eloEvolvi: Agent.#onEloEvolvi,
      eloCorrotta: Agent.#onEloCorrotta,
      iaaaCommuta: Agent.#onIaaaCommuta,
      sentQualita: Agent.#onSentQualita,
      sentScansiona: Agent.#onSentScansiona,
      sentRiavvia: Agent.#onSentRiavvia,
      patchScheda: Agent.#onPatchScheda,
      patchBozza: Agent.#onPatchBozza,
      patchElimina: Agent.#onPatchElimina,
      patchPubblica: Agent.#onPatchPubblica,
      patchModifica: Agent.#onPatchModifica,
      patchApriGarden: Agent.#onPatchApriGarden,
      bdScegli: Agent.#onBdScegli,
      bdSalta: Agent.#onBdSalta,
      bdFiltro: Agent.#onBdFiltro,
      bdRiproduci: Agent.#onBdRiproduci,
      bannerApri: Agent.#onBannerApri,
      bannerChiudi: Agent.#onBannerChiudi
    }
  };

  static PARTS = { schermo: { template: `modules/${MODULO}/templates/agent.hbs` } };

  static istanze = new Map();

  static apri(attore) {
    if (!attore) {
      ui.notifications.warn(game.i18n.localize("CPRX.NessunAttore"));
      return null;
    }

    // Ultima guardia: i tasti spariscono da soli, ma da macro o dal menu
    // contestuale si arriva comunque qui.
    if (!puoAvereAgent(attore)) {
      ui.notifications.warn(game.i18n.format("CPRX.SenzaAgent", { nome: attore.name }));
      return null;
    }
    let finestra = Agent.istanze.get(attore.id);
    if (!finestra) {
      finestra = new Agent(attore, { id: `cprx-agent-${attore.id}` });
      Agent.istanze.set(attore.id, finestra);
    }
    finestra.render(true);

    // Un Agent senza numero non e' raggiungibile: glielo si da' qui, alla
    // prima apertura, invece di scrivere su tutte le schede del mondo.
    if (attore.isOwner && !numeroDi(attore)) {
      assegnaNumero(attore).then(() => finestra.render());
    }
    return finestra;
  }

  get title() {
    return `${game.i18n.localize("CPRX.TitoloAgent")} — ${this.attore?.name ?? ""}`;
  }

  get puoScrivere() {
    return this.attore?.isOwner === true;
  }

  /** Come l'Agent chiama il proprietario nel messaggio di bentornato. */
  get appellativo() {
    const chi = identita(this.attore);
    return salutoCon(this.attore) === "nome" ? chi.nome : chi.handle;
  }

  /* ---------------------------------------------------------------- */
  /* Contesto                                                          */
  /* ---------------------------------------------------------------- */

  async _prepareContext(options) {
    const base = {
      nomeAttore: this.attore?.name ?? "",
      immagine: this.attore?.img ?? "",
      puoScrivere: this.puoScrivere,
      numeroMio: numeroDi(this.attore),
      eGm: game.user.isGM,
      scanlines: game.settings.get(MODULO, "scanlines") !== false,
      // Serve alla spia nella barra di stato, che sta fuori da ogni vista:
      // va in `base`, altrimenti l'interruttore risulta sempre spento.
      gps: !!this.attore?.getFlag(MODULO, "gps"),
      // Marca la scocca con l'App aperta: e' l'aggancio da cui ognuna
      // prende la propria tinta.
      appCorrente: this.stato.app ?? "home",
      bentornato: game.i18n.format("CPRX.Bentornato", { nome: this.appellativo }),
      // Sulla targhetta, dove la cornice di Foundry avrebbe messo il titolo.
      nomeAttore: this.attore?.name ?? "",
      // Lo sfondo si vede sulla home **e** sul vetro di blocco, che sono due
      // viste diverse: come la barra di stato, sta nel contesto comune.
      sfondo: percorsoSfondo(sfondoDi(this.attore)),
      ...this.#contestoDock()
    };

    // Un Agent bruciato non fa altro: la schermata di guasto copre tutto.
    if (agentDistrutto(this.attore)) return { ...base, ...this.#contestoDistrutto() };

    // Un telefono che squilla ha la precedenza su qualunque cosa tu stia
    // facendo, vetro di blocco compreso: si risponde senza sbloccare.
    //
    // A meno che la chiamata non sia stata mandata in secondo piano: allora
    // resta aperta, ma il telefono torna usabile e di lei resta la striscia
    // in cima. Il permesso vale **solo** per una chiamata gia' risposta —
    // uno squillo in arrivo prende sempre lo schermo.
    const chiamata = chiamataCorrente(this.attore);
    const inSfondo = !!chiamata
      && this._chiamataSfondo === chiamata.idChiamata
      && chiamata.connesso;

    if (chiamata && !inSfondo) return { ...base, ...this.#contestoChiamata(chiamata) };
    if (inSfondo) Object.assign(base, this.#contestoBarraChiamata(chiamata));
    // La chiamata e' finita: la striscia non deve sopravviverle.
    if (!chiamata && this._chiamataSfondo) this._chiamataSfondo = null;

    // Un Agent mai configurato non ha niente da mostrare: prima si accende.
    // Sta **dopo** la chiamata e prima del vetro di blocco — un telefono che
    // squilla si risponde comunque, ma un telefono nuovo non ha un vetro di
    // blocco da alzare finche' non sa di chi e'.
    //
    // Il vincolo e' `puoScrivere`: chi non possiede la scheda non puo'
    // rispondere alle domande, e gli si mostra il telefono com'e'.
    if (!setupFatto(this.attore) && this.puoScrivere) {
      return { ...base, ...this.#contestoSetup() };
    }

    // Il vetro di blocco copre tutto il resto finche' non arriva l'impronta.
    if (!this._sbloccato) return { ...base, ...this.#contestoBlocco() };

    // La striscia di notifica. Sta qui e non in `base` di proposito: le
    // quattro viste che coprono tutto lo schermo — guasto, chiamata, setup,
    // vetro di blocco — sono gia' uscite, e cosi' non serve spegnerla in
    // ognuna passando `banner: null`, che e' il trucco che il dock deve
    // usare perche' lui in `base` ci sta davvero.
    Object.assign(base, this.#contestoBanner());

    switch (this.stato.app) {
      case null:
      case undefined:
        return { ...base, ...this.#contestoHome() };
      case "impostazioni":
        return { ...base, ...this.#contestoImpostazioni() };
      case "negozio":
        return { ...base, ...(await this.#contestoNegozio()) };
      case "appstore":
        return { ...base, ...this.#contestoAppStore() };
      case "messaggi":
        if (this.stato.nuovoGruppo) return { ...base, ...this.#contestoNuovoGruppo() };
        return this.stato.conversazione
          ? { ...base, ...this.#contestoConversazione(this.stato.conversazione) }
          : { ...base, ...this.#contestoMessaggi() };
      case "telefono":
        return { ...base, ...this.#contestoTelefono() };
      case "banca":
        return { ...base, ...this.#contestoBanca() };
      case "casa":
        return { ...base, ...this.#contestoCasa() };
      case "qg":
        return { ...base, ...this.#contestoQg() };
      case "calendario":
        return { ...base, ...this.#contestoCalendario() };
    }

    // App acquistata e installata.
    if (APP_ACQUISTABILI[this.stato.app]) {
      const vista = APP_ACQUISTABILI[this.stato.app].vista;
      const costruttori = {
        gladiator: () => this.#contestoGladiator(),
        fortify: () => this.#contestoFortify(),
        ncpd: () => this.#contestoNcpd(),
        medscan: () => this.#contestoMedscan(),
        ziggurat: () => this.#contestoZiggurat(),
        reputazione: () => this.#contestoReputazione(),
        alex: () => this.#contestoAlex(),
        zpost: () => this.#contestoZpost(),
        garden: () => this.#contestoGarden(),
        bangme: () => this.#contestoBangme(),
        hustool: () => this.#contestoHustool(),
        roachrace: () => this.#contestoRoach(),
        watchbox: () => this.#contestoWatchbox(),
        brainwasher: () => this.#contestoBrainwasher(),
        elflines: () => this.#contestoElflines(),
        bigiaaa: () => this.#contestoBigIaaa(),
        sentinel: () => this.#contestoSentinel(),
        patchpro: () => this.#contestoPatchpro(),
        braindance: () => this.#contestoBraindance(),
        corp: () => this.#contestoCorp()
      };
      if (costruttori[vista]) {
        return { ...base, ...this.#intestazioneApp(this.stato.app), ...costruttori[vista]() };
      }
      return { ...base, ...this.#contestoAppInstallata(this.stato.app) };
    }

    const def = APP[this.stato.app];
    if (!def) return { ...base, ...this.#contestoHome() };

    const voci = leggiVoci(this.attore, this.stato.app);
    if (this.stato.modifica) return { ...base, ...this.#contestoModulo(def, voci) };
    // I lavori hanno una schermata loro: committente, avanzamento e paga
    // sono tre cose che l'elenco generico appiattirebbe in una riga sola.
    if (this.stato.app === "lavori") return { ...base, ...this.#contestoLavori(def, voci) };
    return { ...base, ...this.#contestoElenco(def, voci) };
  }

  /**
   * Il dock: quattro tessere fisse sotto lo schermo. E' l'ultimo pezzo del
   * mockup che mancava, e su un telefono e' la cosa che si usa di piu'.
   *
   * Sta nel contesto comune perche' si rende fuori da ogni vista: la stessa
   * regola della barra di stato.
   */
  #contestoDock() {
    const app = this.stato.app;
    const scheda = this.stato.telefonoScheda;

    return {
      // Il dock e' la scrivania del telefono: sul vetro di blocco e dentro
      // una chiamata non c'e', perche' li' non c'e' niente da aprire.
      dock: [
        {
          app: "telefono", icona: APP.telefono.icona,
          etichetta: game.i18n.localize("CPRX.AppTelefono"),
          attiva: app === "telefono" && scheda !== "contatti",
          conteggio: chiamatePerse(this.attore)
        },
        {
          app: "messaggi", icona: APP.messaggi.icona,
          etichetta: game.i18n.localize("CPRX.AppMessaggi"),
          attiva: app === "messaggi",
          conteggio: messaggiNonLetti(this.attore)
        },
        {
          // La rubrica nel dock non ci sta: sta dentro Phone, a un tocco di
          // distanza. Qui ci va la Banca, che invece si apre di continuo.
          app: "banca", icona: APP.banca.icona,
          etichetta: game.i18n.localize("CPRX.AppBanca"),
          attiva: app === "banca",
          conteggio: richiesteAperte(this.attore).length
        },
        {
          app: "lavori", icona: APP.lavori.icona,
          etichetta: game.i18n.localize("CPRX.AppLavori"),
          attiva: app === "lavori"
        }
      ]
    };
  }

  #contestoHome() {
    // I lavori aperti sono i propri piu' quelli che il master ha dato a te
    // o a tutto il tavolo: per chi gioca sono tutti e due «cose da fare».
    const lavori = [...leggiVoci(this.attore, "lavori"), ...incarichiPer(this.attore)];
    const attivi = lavori.filter(l => (l.stato ?? "proposto") === "proposto" || l.stato === "corso");

    const installate = appInstallate(this.attore)
      .filter(chiave => APP_ACQUISTABILI[chiave])
      .map(chiave => ({
        chiave,
        icona: APP_ACQUISTABILI[chiave].icona,
        // Corp Link porta il nome della Corporazione: sulla griglia di un
        // dipendente Arasaka l'icona dice «Arasaka». Il nome del prodotto
        // resta in vetrina, che e' l'unico posto dove lo compri.
        etichetta: nomeAppPer(this.attore, chiave),
        // Le App comprate non contavano niente: una mail nuova non lasciava
        // traccia sull'icona di ZPost.
        conteggio: chiave === "zpost" ? postaNonLetta(this.attore).length : 0
      }));

    const pagina = Math.min(PAGINE_HOME - 1, Math.max(0, this._pagina ?? 0));
    const ora = (voce) => oraDi(momento(voce));

    return {
      vistaHome: true,
      // Lo sfondo si vede qui e sul vetro di blocco, e in nessun altro posto.
      sfondoVisibile: !!percorsoSfondo(sfondoDi(this.attore)),

      /* --- scorrimento delle tre pagine --- */
      pagina,
      paginaQuadro: pagina === 0,
      paginaApp: pagina === 1,
      paginaSistema: pagina === 2,
      pista: `translateX(-${pagina * (100 / PAGINE_HOME)}%)`,
      pagine: Array.from({ length: PAGINE_HOME }, (_, i) => ({ indice: i, attiva: i === pagina })),

      /* --- pagina 0: quadro e scheda del dispositivo --- */
      dataLunga: formattaData(istante(),
        { weekday: "short", day: "2-digit", month: "short" }).toUpperCase(),
      handle: this.appellativo,
      nomeSotto: salutoCon(this.attore) === "nome"
        ? identita(this.attore).handle
        : identita(this.attore).nome,
      ...this.#contestoDispositivo(attivi.length),
      ...this.#contestoNotifiche(ora),
      nonLetti: messaggiNonLetti(this.attore),

      /* --- pagina 1: applicazioni --- */
      // Un'App con `dentro` non ha una casella sua: ci si arriva da un'altra.
      app: Object.entries(APP).filter(([chiave, def]) => appDiSerieVisibile(chiave, def)).map(([chiave, def]) => ({
        chiave,
        icona: def.icona,
        etichetta: game.i18n.localize(def.etichetta),
        conteggio: chiave === "messaggi"
          ? messaggiNonLetti(this.attore)
          : (chiave === "telefono"
              ? chiamatePerse(this.attore)
              : (chiave === "banca"
                  ? richiesteAperte(this.attore).length
                  : (chiave === "qg"
                      ? proposteQg().length
                      : (def.speciale ? 0 : leggiVoci(this.attore, chiave).length))))
      })),
      installate,
      quanteApp: Object.keys(APP).filter(c => appDiSerieVisibile(c, APP[c])).length + installate.length,

      /* --- pagina 2: rete e sistema --- */
      ...this.#contestoSistema(ora)
    };
  }

  /**
   * Le tre cifre sotto l'identita', nel quadro della home: quante persone
   * hai in rubrica, quanti lavori hai aperti, quanto vale il tuo nome.
   *
   * Prima qui c'era la scheda del dispositivo — modello, numero, seriale.
   * Sono dati che non cambiano mai e che si leggono comunque nella pagina
   * di sistema: nel quadro rubavano righe alle notifiche, che sono la cosa
   * che si guarda davvero. La reputazione non e' una copia: la legge dal
   * ledger del sistema, come StreetWire.
   */
  #modelloAgent() {
    return haAgentInterno(this.attore) ? "KIROSHI · IN-LINE" : "AGENT · POCKET";
  }

  #contestoDispositivo(quantiLavori) {
    const rep = trovaReputazione(this.attore);

    return {
      modelloAgent: this.#modelloAgent(),
      conteggi: [
        {
          valore: leggiVoci(this.attore, "contatti").length,
          etichetta: game.i18n.localize("CPRX.AppContatti")
        },
        {
          valore: quantiLavori,
          etichetta: game.i18n.localize("CPRX.RiepilogoAttivi")
        },
        {
          valore: rep.valore === null ? "—" : rep.valore,
          etichetta: game.i18n.localize("CPRX.StreetCred")
        }
      ]
    };
  }

  /**
   * Le notifiche: cosa e' successo sull'Agent, non cosa c'e' scritto dentro.
   * Tre sorgenti — il filo (messaggi, chiamate, sfide), il registro della
   * banca, e le voci messe dal master su contatti, lavori e note.
   *
   * Un numero coperto resta coperto anche qui: la notifica passa da
   * `#coperto()` come tutto il resto.
   */
  #contestoNotifiche(ora) {
    const mio = this.attore.id;
    const letti = this.attore.getFlag(MODULO, "letti") ?? {};
    const lette = postaLette(this.attore);
    const avvisi = [];

    for (const v of traffico(this.attore)) {
      const uscente = v.daAttore === mio;
      if (uscente) continue;

      const numero = v.da;
      // Un messaggio di gruppo non si apre col numero di chi l'ha scritto:
      // la chiave del filo e' quella del gruppo, e il titolo e' il suo nome.
      const chiave = v.idGruppo ? chiaveGruppo(v.idGruppo) : numero;
      const coperto = !v.idGruppo && this.#coperto(numero, !!v.anonimo);
      const chi = coperto
        ? etichettaCoperta()
        : (nomePerNumero(this.attore, numero) || v.daNome || numero || "—");

      if (v.tipo === TIPO.SMS) {
        avvisi.push({
          genere: v.idGruppo ? "gruppo" : "sms",
          icona: v.idGruppo ? "fa-solid fa-users" : "fa-solid fa-comment-sms",
          titolo: v.idGruppo
            ? (v.nomeGruppo || nomeGruppoPredefinito(membriDi(v)))
            : chi,
          testo: v.idGruppo
            ? `${chi}: ${(v.testo ?? "").slice(0, 60)}`
            : (v.testo ?? "").slice(0, 70),
          mondo: v.mondo, quando: v.quando, app: "messaggi", numero: chiave,
          nuovo: v.quando > (letti[chiave] ?? 0)
        });
      } else if (v.tipo === TIPO.CHIAMATA && v.stato === "squilla") {
        // Persa se nella catena non c'e' mai stata una risposta.
        const catena = traffico(this.attore).filter(x => x.idChiamata === v.idChiamata);
        const risposta = catena.some(x => x.stato === "risposta");
        avvisi.push({
          genere: risposta ? "chiamata" : "persa",
          icona: risposta ? "fa-solid fa-phone" : "fa-solid fa-phone-slash",
          titolo: chi,
          testo: game.i18n.localize(risposta ? "CPRX.AvvisoChiamataFatta" : "CPRX.AvvisoChiamataPersa"),
          quando: v.quando, mondo: v.mondo,
          // Una chiamata si apre nel telefono, sotto «recenti»: nei messaggi
          // non c'e' piu' niente da vedere.
          app: "telefono", scheda: "recenti",
          nuovo: !risposta && v.quando > (Number(this.attore.getFlag(MODULO, "chiamateViste")) || 0)
        });
      } else if (v.tipo === TIPO.EMAIL) {
        // Una mail si apre lei, non la casella: la notifica porta l'oggetto,
        // perche' e' l'oggetto che dice di cosa si tratta.
        avvisi.push({
          genere: "posta", icona: APP_ACQUISTABILI.zpost.icona,
          titolo: this.#mittenteMail(v),
          testo: v.oggetto || game.i18n.localize("CPRX.ZpostSenzaOggetto"),
          mondo: v.mondo, quando: v.quando, app: "zpost", email: v.idVoce,
          nuovo: !lette.has(v.idVoce)
        });
      } else if (v.tipo === TIPO.SFIDA && v.stato === "invito") {
        avvisi.push({
          genere: "sfida", icona: APP_ACQUISTABILI.gladiator.icona,
          titolo: chi, testo: game.i18n.localize("CPRX.AvvisoSfidaBreve"),
          mondo: v.mondo, quando: v.quando, app: "gladiator"
        });
      }
    }

    for (const m of movimenti(this.attore)) {
      avvisi.push({
        genere: m.importo > 0 ? "entrata" : "uscita",
        icona: APP.banca.icona,
        titolo: game.i18n.format(m.importo > 0 ? "CPRX.AvvisoAccredito" : "CPRX.AvvisoAddebito",
          { quanto: Math.abs(m.importo) }),
        testo: m.causale || m.controparte || game.i18n.localize("CPRX.BancaSenzaCausale"),
        mondo: m.mondo, quando: m.quando, app: "banca"
      });
    }

    // Il calendario: settimane e mesi che passano. Non sono corrispondenza
    // e non hanno un mittente, per questo hanno un flag loro.
    // Il genere e' sempre `master`: l'addebito del canone la sua riga rossa
    // ce l'ha gia' dal registro della banca, e ripeterla qui la
    // raddoppierebbe.
    for (const a of avvisiDi(this.attore)) {
      avvisi.push({
        genere: "master",
        icona: a.icona || APP.calendario.icona,
        titolo: a.titolo, testo: a.testo,
        mondo: a.mondo, quando: a.quando, app: a.app || "calendario"
      });
    }

    // Quello che il master ha messo sulla scheda: un incarico, un contatto.
    for (const [chiave, def] of Object.entries(APP)) {
      if (def.speciale) continue;
      for (const v of leggiVoci(this.attore, chiave)) {
        if (!v.daMaster || !v.creato) continue;
        avvisi.push({
          genere: "master", icona: def.icona,
          titolo: def.titolo(v),
          testo: game.i18n.localize(def.etichetta),
          mondo: v.mondo, quando: v.creato, app: chiave
        });
      }
    }

    // Una notifica con un numero apre quel filo, non l'elenco: toccarla
    // deve portarti dove e' successa la cosa.
    const elenco = avvisi
      .sort((a, b) => b.quando - a.quando)
      .slice(0, 8)
      .map(a => ({
        ...a,
        ora: ora(a),
        azione: a.numero ? "apriConversazione" : "apriApp"
      }));

    return { notifiche: elenco, haNotifiche: elenco.length > 0 };
  }

  /**
   * La striscia che scende dall'alto quando arriva qualcosa. Viene dal
   * prototipo, e copre il buco che le notifiche del quadro lasciavano
   * aperto: dentro un'App non c'era **niente** che dicesse che ti hanno
   * scritto, e il quadro lo vedevi solo tornando indietro.
   *
   * Mostra una riga sola — la piu' recente non letta — e non e' un elenco:
   * un telefono che impila cinque strisce sopra lo schermo non fa leggere
   * niente. Le altre restano nelle notifiche del quadro, che e' il posto
   * dove si guarda cos'e' successo.
   *
   * Scende una volta sola per messaggio: resta qualche secondo, poi si
   * ritira da sola e viene segnata come vista (`#gestisciStriscia()`). Il
   * pallino del non letto resta, e il quadro continua a portare la riga.
   *
   * Non compare sul filo che stai gia' leggendo — ti direbbe una cosa che
   * hai sotto gli occhi — e un numero coperto resta `???` qui come ovunque.
   */
  #contestoBanner() {
    const mio = this.attore.id;
    const letti = this.attore.getFlag(MODULO, "letti") ?? {};
    const viste = Number(this.attore.getFlag(MODULO, "chiamateViste")) || 0;
    // Una striscia gia' vista non torna: ne' riaprendo l'Agent, ne' a ogni
    // ridisegno. Il segno sta sulla scheda (`bannerVisto`) — sull'istanza
    // moriva con la finestra, e la stessa notifica ricadeva a ogni apertura.
    const chiuso = Math.max(Number(this.attore.getFlag(MODULO, "bannerVisto")) || 0,
      Number(this._bannerChiuso) || 0);

    const lette = postaLette(this.attore);
    let ultima = null;
    for (const v of traffico(this.attore)) {
      if (v.daAttore === mio) continue;
      if (v.tipo !== TIPO.SMS && v.tipo !== TIPO.EMAIL
        && !(v.tipo === TIPO.CHIAMATA && v.stato === "squilla")) continue;

      const chiave = v.idGruppo ? chiaveGruppo(v.idGruppo) : v.da;
      const nuovo = v.tipo === TIPO.SMS
        ? v.quando > (letti[chiave] ?? 0)
        : (v.tipo === TIPO.EMAIL ? !lette.has(v.idVoce) : v.quando > viste);
      if (!nuovo || v.quando <= chiuso) continue;
      if (!ultima || v.quando > ultima.quando) ultima = { ...v, chiave };
    }

    if (!ultima) return {};

    // Il filo che stai leggendo non ha bisogno di una striscia che te lo
    // annunci.
    if (this.stato.app === "messaggi" && this.stato.conversazione === ultima.chiave) return {};

    // Una mail ha la sua striscia: chi, l'oggetto, e toccarla la apre.
    if (ultima.tipo === TIPO.EMAIL) {
      if (this.stato.app === "zpost" && this.stato.email === ultima.idVoce) return {};
      return {
        banner: {
          titolo: this.#mittenteMail(ultima),
          testo: ultima.oggetto || game.i18n.localize("CPRX.ZpostSenzaOggetto"),
          app: APP_ACQUISTABILI.zpost.nome,
          icona: APP_ACQUISTABILI.zpost.icona,
          genere: "sms",
          numero: "",
          email: ultima.idVoce,
          quando: ultima.quando
        }
      };
    }

    const coperto = !ultima.idGruppo && this.#coperto(ultima.da, !!ultima.anonimo);
    const chi = coperto
      ? etichettaCoperta()
      : (nomePerNumero(this.attore, ultima.da) || ultima.daNome || ultima.da || "—");

    const gruppo = !!ultima.idGruppo;
    const chiamata = ultima.tipo === TIPO.CHIAMATA;

    return {
      banner: {
        titolo: gruppo ? (ultima.nomeGruppo || nomeGruppoPredefinito(membriDi(ultima))) : chi,
        testo: chiamata
          ? game.i18n.localize("CPRX.AvvisoChiamataPersa")
          : (gruppo ? `${chi}: ` : "") + (ultima.testo ?? "").slice(0, 70),
        app: game.i18n.localize(chiamata ? "CPRX.AppTelefono" : "CPRX.AppMessaggi"),
        icona: chiamata ? "fa-solid fa-phone-slash"
          : (gruppo ? "fa-solid fa-users" : "fa-solid fa-comment-sms"),
        genere: chiamata ? "persa" : "sms",
        numero: chiamata ? "" : ultima.chiave,
        quando: ultima.quando
      }
    };
  }

  /**
   * La pagina di sistema. Il mockup qui mostrava segnale, batteria e tre
   * interruttori inventati: al loro posto stanno le uniche cose che l'Agent
   * sa davvero di se stesso — il numero, quanto e' pieno l'archivio, se il
   * dispositivo e' impiantato — e il registro e' il filo vero.
   */
  #contestoSistema(ora) {
    const voci = filo(this.attore);
    const limite = limiteFilo();

    const registro = traffico(this.attore)
      .slice(-4)
      .reverse()
      .map(v => ({
        ora: ora(v),
        allarme: v.tipo === TIPO.CHIAMATA && ["persa", "rifiuto"].includes(v.stato),
        testo: this.#rigaRegistro(v)
      }));

    return {
      numeroSistema: numeroDi(this.attore) || "—",
      agentInterno: haAgentInterno(this.attore),
      archivio: voci.length,
      archivioLimite: limite,
      archivioPercento: Math.min(100, Math.round((voci.length / limite) * 100)),
      registro,
      haRegistro: registro.length > 0,

      /* La scheda del dispositivo sta qui, non piu' nel quadro: sono dati
         che non cambiano mai, e questa e' la pagina dove si vanno a
         cercare. */
      dispositivo: [
        { etichetta: game.i18n.localize("CPRX.Dispositivo"), valore: this.#modelloAgent() },
        { etichetta: game.i18n.localize("CPRX.NumeroSerie"), valore: serialeDi(this.attore) }
      ]
    };
  }

  /** Una riga di registro: cosa e' successo, non con chi. */
  #rigaRegistro(voce) {
    const chiave = {
      [TIPO.SMS]: "CPRX.RegistroSms",
      [TIPO.CHIAMATA]: "CPRX.RegistroChiamata",
      [TIPO.SFIDA]: "CPRX.RegistroSfida",
      [TIPO.EMAIL]: "CPRX.RegistroMail"
    }[voce.tipo] ?? "CPRX.RegistroTraffico";

    const uscente = voce.daAttore === this.attore.id;
    return game.i18n.format(chiave, {
      verso: game.i18n.localize(uscente ? "CPRX.RegistroUscita" : "CPRX.RegistroEntrata")
    });
  }

  /* ---------------------------------------------------------------- */
  /* Rete: messaggi, chiamate, guasto                                  */
  /* ---------------------------------------------------------------- */

  /**
   * La prima accensione. Cinque passi, uno per schermata, e alla fine il
   * telefono e' tuo: come ti chiami, che faccia ha, dove abiti, com'e' fatto
   * il dispositivo.
   *
   * **Non chiede niente di nuovo.** Ogni passo e' un pezzo di una schermata
   * che gia' esiste — Impostazioni e Casa — chiesto una volta invece che
   * lasciato da cercare. Per questo i tasti dei temi e degli sfondi sono
   * quelli veri (`scegliTema`, `sfondo`): scrivono subito, e il setup li
   * mostra e basta.
   *
   * Il passo sta su `this._setupPasso`, sull'istanza come `_pagina`: e' dove
   * sei arrivato adesso, non un dato del personaggio. Quello che si salva a
   * ogni passo, invece, va sulla scheda: chi chiude la finestra a meta' non
   * deve ricominciare da capo, e ritrova il setup dove l'aveva lasciato.
   */
  #contestoSetup() {
    const passo = SETUP_PASSI[this._setupPasso] ?? SETUP_PASSI[0];
    const indice = SETUP_PASSI.indexOf(passo);
    const chi = identita(this.attore);
    const stato = statoCasa(this.attore);
    const temaAttuale = game.settings.get(MODULO, "tema");

    return {
      vistaSetup: true,
      appCorrente: "setup",
      // Come il vetro di blocco: il setup copre tutto, dock compreso.
      dock: null,
      sfondoVisibile: passo === "aspetto" && !!percorsoSfondo(sfondoDi(this.attore)),

      setupPasso: passo,
      setupAvvio: passo === "avvio",
      setupIdentita: passo === "identita",
      setupAspetto: passo === "aspetto",
      setupCasa: passo === "casa",
      setupDispositivo: passo === "dispositivo",
      setupUltimo: indice === SETUP_PASSI.length - 1,
      setupPrimo: indice === 0,
      setupNumero: indice + 1,
      setupTotale: SETUP_PASSI.length,
      setupPunti: SETUP_PASSI.map((chiave, i) => ({ chiave, fatto: i <= indice })),

      /* --- avvio: cos'e' questo aggeggio --- */
      modello: this.#modelloAgent(),
      seriale: serialeDi(this.attore),
      numero: numeroDi(this.attore),
      nomeAttore: this.attore?.name ?? "",

      /* --- identita' --- */
      handleScelte: handleSuggeriti(this.attore),
      handle: this.attore.getFlag(MODULO, "handle") ?? "",
      nomeVero: this.attore.getFlag(MODULO, "nomeVero") ?? "",
      salutoHandle: salutoCon(this.attore) === "handle",
      // L'anteprima del saluto: e' la frase che vedra' all'accensione, e
      // vederla mentre scegli e' l'unico modo per capire cosa stai scegliendo.
      salutoAnteprima: game.i18n.format("CPRX.Bentornato", { nome: this.appellativo }),

      /* --- aspetto --- */
      temi: Object.entries(TEMI).map(([chiave, etichetta]) => ({
        chiave,
        etichetta: game.i18n.localize(etichetta),
        attivo: chiave === temaAttuale
      })),
      sfondi: [
        {
          chiave: "",
          etichetta: game.i18n.localize("CPRX.SfondoNessuno"),
          url: "",
          scelto: sfondoDi(this.attore) === ""
        },
        ...SFONDI.map(s => ({
          chiave: s.chiave,
          etichetta: s.etichetta,
          url: percorsoSfondo(s.chiave),
          scelto: s.chiave === sfondoDi(this.attore)
        }))
      ],

      /* --- casa --- */
      corporativo: stato.corporativo,
      alloggi: Object.entries(alloggi()).map(([chiave, def]) => ({
        chiave,
        etichetta: etichettaCasa(def),
        canone: def.canone,
        scelto: chiave === stato.alloggio
      })),
      vitti: Object.entries(vitti()).map(([chiave, def]) => ({
        chiave,
        etichetta: etichettaCasa(def),
        costo: def.costo,
        scelto: chiave === stato.vitto
      })),
      totale: stato.totale,

      /* --- dispositivo --- */
      agentInterno: !!this.attore.getFlag(MODULO, "agentInterno"),
      gps: !!this.attore.getFlag(MODULO, "gps")
    };
  }

  /**
   * La schermata di blocco: ora, data, chi sei, e l'impronta in basso.
   * Non e' una password — l'Agent e' gia' protetto dai permessi di Foundry.
   * E' il gesto: apri la finestra e il telefono e' spento come lo avevi
   * lasciato.
   */
  #contestoBlocco() {
    const chi = identita(this.attore);
    return {
      vistaBlocco: true,
      appCorrente: "blocco",
      // Il vetro di blocco copre tutto: dock compreso.
      dock: null,
      // Lo sfondo e' la prima cosa che si vede aprendo il telefono.
      sfondoVisibile: !!percorsoSfondo(sfondoDi(this.attore)),
      dataLunga: formattaData(istante(),
        { weekday: "long", day: "2-digit", month: "long" }),
      nomeBlocco: salutoCon(this.attore) === "nome" ? chi.nome : chi.handle,
      nonLetti: messaggiNonLetti(this.attore),
      numeroMio: numeroDi(this.attore)
    };
  }

  #contestoDistrutto() {
    return {
      vistaDistrutto: true,
      appCorrente: "guasto",
      dock: null,
      prezzoAgent: game.settings.get(MODULO, "prezzoAgent"),
      eddies: trovaEddies(this.attore).valore,
      puoRiparare: game.user.isGM
        || (this.puoScrivere && (trovaEddies(this.attore).valore ?? 0) >= game.settings.get(MODULO, "prezzoAgent"))
    };
  }

  /** mm:ss da un istante di partenza. */
  static #durataTesto(da) {
    const secondi = da ? Math.max(0, Math.floor((Date.now() - da) / 1000)) : 0;
    return `${String(Math.floor(secondi / 60)).padStart(2, "0")}:${String(secondi % 60).padStart(2, "0")}`;
  }

  #contestoChiamata(chiamata) {
    const durata = chiamata.rispostaQuando
      ? Math.floor((Date.now() - chiamata.rispostaQuando) / 1000)
      : 0;

    const inCorso = chiamata.connesso;
    const daRispondere = chiamata.inArrivo;

    // Le tre etichette si decidono qui: nel template diventerebbero tre
    // {{#if}} annidati per una parola.
    const etichettaStato = inCorso ? "CPRX.ChiamataConnessa"
      : (daRispondere ? "CPRX.ChiamataInArrivo" : "CPRX.ChiamataInUscita");
    const etichettaChiudi = inCorso ? "CPRX.Riaggancia"
      : (daRispondere ? "CPRX.Rifiuta" : "CPRX.Annulla");

    return {
      vistaChiamata: true,
      // Dentro una chiamata il dock non serve: si riaggancia, o si manda in
      // secondo piano e il dock torna con tutto il resto.
      dock: null,
      // Una chiamata e' il telefono, da qualunque App ti abbia sorpreso.
      appCorrente: "telefono",
      etichettaApp: game.i18n.localize("CPRX.AppTelefono"),
      iconaApp: APP.telefono.icona,
      chiamata: {
        ...chiamata,
        nome: chiamata.nome || chiamata.numero,
        inCorso,
        daRispondere,
        // Le iniziali al posto della faccia: qui non ci sono immagini, e un
        // cerchio vuoto sarebbe peggio di due lettere.
        iniziali: iniziali(chiamata.nome || chiamata.numero),
        etichettaStato: game.i18n.localize(etichettaStato),
        etichettaChiudi: game.i18n.localize(etichettaChiudi),
        durataTesto: `${String(Math.floor(durata / 60)).padStart(2, "0")}:${String(durata % 60).padStart(2, "0")}`
      },
      // Si aggiunge gente solo a chiamata aperta: invitare qualcuno a uno
      // squillo che non hai ancora risposto non vuol dire niente.
      puoAggiungere: inCorso && this.puoScrivere,
      ...(this.stato.chiamataAggiungi && inCorso ? this.#contestoInvito(chiamata) : {})
    };
  }

  /** Chi si puo' tirare dentro a una chiamata in corso. */
  #contestoInvito(chiamata) {
    const mio = numeroDi(this.attore);
    const dentro = new Set([...chiamata.membri, mio]);

    const candidati = leggiVoci(this.attore, "contatti")
      .filter(v => v.numero)
      .map(v => ({ numero: normalizzaNumero(v.numero), nome: v.nome || v.numero }))
      .filter(v => v.numero && !dentro.has(v.numero) && !this.#coperto(v.numero)
        && !nascondoCon(this.attore, v.numero));

    return {
      invito: true,
      invitabili: candidati,
      haInvitabili: candidati.length > 0
    };
  }

  /**
   * La striscia della chiamata in secondo piano. Sta in `base` perche' si
   * rende fuori da ogni vista, come la barra di stato.
   */
  #contestoBarraChiamata(chiamata) {
    return {
      chiamataBarra: {
        nome: chiamata.nome || chiamata.numero,
        gruppo: chiamata.gruppo,
        quanti: chiamata.partecipanti.filter(p => p.inLinea).length + 1,
        durataTesto: Agent.#durataTesto(chiamata.rispostaQuando)
      }
    };
  }

  #contestoMessaggi() {
    // Solo SMS: lo storico delle chiamate sta in Phone, sotto «recenti».
    const soloNuovi = this.stato.filtroMsg === "nuovi";
    const cerca = (this.stato.ricerca ?? "").trim().toLowerCase();

    const elenco = conversazioniSms(this.attore)
      .filter(c => !soloNuovi || c.nonLetti)
      // Si cerca nel nome del filo, non nel numero: un numero coperto non
      // si scrive, e cercarlo lo farebbe emergere da chi resta in elenco.
      .filter(c => !cerca || (c.nome ?? "").toLowerCase().includes(cerca));

    return {
      vistaMessaggi: true,
      etichettaApp: game.i18n.localize("CPRX.AppMessaggi"),
      iconaApp: APP.messaggi.icona,
      vuoto: elenco.length === 0,
      // Il campo per il numero nuovo si apre col tasto in fondo, e sta
      // sull'istanza come `_pagina`: entrare in un filo e tornare indietro
      // non deve lasciarlo aperto.
      compositore: !!this._compositore,
      ricerca: this.stato.ricerca ?? "",
      filtriMsg: [
        { chiave: "tutti", etichetta: game.i18n.localize("CPRX.FiltroTutte"), attiva: !soloNuovi },
        { chiave: "nuovi", etichetta: game.i18n.localize("CPRX.FiltroNonLette"), attiva: soloNuovi }
      ],
      conversazioni: elenco.map(c => {
        const ultima = c.voci[c.voci.length - 1];
        const testo = (ultima.testo ?? "").slice(0, 60);
        return {
          // `numero` resta il nome del campo che il template usa per
          // instradare: per un gruppo ci va la sua chiave.
          numero: c.chiave,
          gruppo: !!c.gruppo,
          nome: c.nome,
          iniziale: iniziali(c.nome),
          // Le iniziali di un numero sono due cifre a caso: chi non e' in
          // rubrica prende la sagoma, non «50».
          senzaNome: !c.gruppo && !/\p{L}/u.test(c.nome ?? ""),
          nonLetti: c.nonLetti,
          // In un gruppo l'anteprima dice anche chi ha parlato, altrimenti
          // sei nel filo di sei persone e non sai chi ti ha scritto.
          anteprima: c.gruppo && !ultima.uscente
            ? `${this.#nomeDaNumero(ultima.da, ultima.daNome)}: ${testo}`
            : testo,
          uscente: ultima.uscente,
          // L'ora dell'ultima riga sta a destra del nome, come su un
          // telefono: oggi l'orario, prima di oggi la data corta.
          quando: etichettaQuando(ultima)
        };
      })
    };
  }

  /** Come si chiama, per me, il numero che ha scritto questa riga. */
  #nomeDaNumero(numero, ripiego = "") {
    return nomePerNumero(this.attore, numero) || ripiego || numero || "—";
  }

  /**
   * Chi firma una mail. Coperto resta `???`; una mail del master porta la
   * firma che ha scelto lui — «Arasaka · Risorse Umane» — e non il nome
   * che il giocatore ha dato in rubrica al numero libero: su una mail il
   * mittente e' quello che c'e' scritto, ed e' il master a scriverlo.
   */
  #mittenteMail(v) {
    if (this.#coperto(v.da, !!v.anonimo)) return etichettaCoperta();
    if (v.daMaster && v.daNome) return v.daNome;
    return this.#nomeDaNumero(v.da, v.daNome);
  }

  #contestoConversazione(chiave) {
    if (eChiaveGruppo(chiave)) return this.#contestoGruppo(chiave);

    const numero = chiave;
    const conversazione = conversazioni(this.attore).find(c => c.chiave === numero);
    // Il numero libero del master risponde anche se non e' un attore.
    const png = identitaPerNumero(numero);
    const attore = attorePerNumero(numero) ?? (png ? { name: png.nome || png.numero } : null);
    const coperto = !!conversazione?.coperto;
    const chiuse = richiesteChiuse(this.attore);

    return {
      vistaConversazione: true,
      etichettaApp: conversazione?.nome ?? (nomePerNumero(this.attore, numero) || numero),
      iconaApp: APP.messaggi.icona,
      numeroAltro: numero,
      chiaveFilo: numero,
      coperto,
      raggiungibile: !!attore,
      inRubrica: leggiVoci(this.attore, "contatti")
        .some(v => v.numero && normalizzaNumero(v.numero) === numero),
      vuoto: !conversazione,
      voci: (conversazione?.voci ?? []).map(v => ({
        uscente: v.uscente,
        chiamata: v.tipo === TIPO.CHIAMATA,
        immagine: v.tipo === TIPO.SMS ? (v.immagine ?? "") : "",
        testo: v.tipo === TIPO.CHIAMATA ? this.#testoChiamata(v, numero, coperto) : v.testo,
        ora: oraDi(momento(v)),
        // Una richiesta di soldi ricevuta porta il suo tasto «Paga» finche'
        // e' aperta; chiusa, una riga che lo dice.
        richiesta: !v.uscente && eRichiesta(v)
          ? { id: v.idVoce, importo: Math.floor(Number(v.richiesta.importo)), aperta: !chiuse.has(v.idVoce) }
          : null
      }))
    };
  }

  /**
   * Il filo di un gruppo. Niente tasto chiama e niente salva-contatto: si
   * chiama una persona, non sei persone, e in rubrica ci va un numero, non
   * un elenco. Ogni bolla porta il nome di chi ha parlato — senza, un filo
   * a sei voci e' illeggibile.
   */
  #contestoGruppo(chiave) {
    const conversazione = conversazioni(this.attore).find(c => c.chiave === chiave);
    const mio = numeroDi(this.attore);
    const membri = conversazione?.membri ?? [];

    return {
      vistaConversazione: true,
      gruppo: true,
      etichettaApp: conversazione?.nome ?? game.i18n.localize("CPRX.GruppoTitolo"),
      iconaApp: "fa-solid fa-users",
      chiaveFilo: chiave,
      coperto: false,
      raggiungibile: membri.some(n => n !== mio && !!attorePerNumero(n)),
      vuoto: !conversazione,
      membri: membri.map(n => ({
        numero: n,
        io: n === mio,
        nome: n === mio ? game.i18n.localize("CPRX.GruppoIo") : this.#nomeDaNumero(n)
      })),
      membriTesto: membri
        .map(n => (n === mio ? game.i18n.localize("CPRX.GruppoIo") : this.#nomeDaNumero(n)))
        .join(", "),
      quantiMembri: membri.length,
      voci: (conversazione?.voci ?? []).map(v => ({
        uscente: v.uscente,
        chiamata: false,
        mittente: v.uscente ? "" : this.#nomeDaNumero(v.da, v.daNome),
        immagine: v.immagine ?? "",
        testo: v.testo,
        ora: oraDi(momento(v))
      }))
    };
  }

  /**
   * Il modulo per fare un gruppo. I candidati sono la rubrica: un gruppo si
   * fa con gente che hai in rubrica, e un numero coperto in rubrica non ci
   * puo' stare — quindi il problema di mostrarlo qui non si pone.
   *
   * Chi nasconde il proprio numero verso qualcuno non lo puo' mettere nel
   * gruppo: dentro, il numero si vede. Meglio dirlo prima che scoprirlo
   * dopo averlo mandato.
   */
  #contestoNuovoGruppo() {
    const mio = numeroDi(this.attore);
    const candidati = leggiVoci(this.attore, "contatti")
      .filter(v => v.numero && normalizzaNumero(v.numero) !== mio)
      .map(v => ({
        numero: normalizzaNumero(v.numero),
        nome: v.nome || normalizzaNumero(v.numero),
        nascosto: !!v.nascosto
      }))
      .filter(v => !this.#coperto(v.numero));

    return {
      vistaNuovoGruppo: true,
      etichettaApp: game.i18n.localize("CPRX.GruppoNuovo"),
      iconaApp: "fa-solid fa-users",
      candidati: candidati.filter(v => !v.nascosto),
      haCandidati: candidati.some(v => !v.nascosto),
      // Verso questi il numero lo nascondo: nel gruppo non ci possono stare.
      esclusi: candidati.filter(v => v.nascosto).map(v => v.nome),
      haEsclusi: candidati.some(v => v.nascosto)
    };
  }

  /**
   * La riga di una chiamata dentro il filo. I capi non si leggono dalla voce
   * accorpata — quella porta il mittente dell'ultimo evento, che spesso sono
   * io — ma dal numero del filo: cosi' con la copertura accesa non ci finisce
   * ne' il nome ne' il numero dell'altro.
   */
  #testoChiamata(voce, numero, coperto) {
    const chiavi = {
      squilla: "CPRX.CartaChiamataSquilla",
      risposta: "CPRX.CartaChiamataRisposta",
      rifiuto: "CPRX.CartaChiamataRifiuto",
      chiusa: "CPRX.CartaChiamataChiusa",
      persa: "CPRX.CartaChiamataPersa"
    };

    const io = this.attore.name || numeroDi(this.attore);
    const altro = coperto
      ? etichettaCoperta()
      : (nomePerNumero(this.attore, numero) || numero);

    return game.i18n.format(chiavi[voce.stato] ?? chiavi.squilla, {
      da: voce.uscente ? io : altro,
      a: voce.uscente ? altro : io,
      durata: voce.durata ?? "—"
    });
  }

  /**
   * La Banca. Il saldo si legge dalla scheda, sempre: qui non c'e' un
   * secondo saldo da tenere allineato. Quello che la Banca possiede e' il
   * registro dei movimenti.
   */
  /**
   * La Banca: una carta di credito in cima, il flusso della settimana, e i
   * movimenti raggruppati per giorno.
   *
   * I numeri sono **tutti veri** e vengono dal registro: il flusso dei sette
   * giorni, i totali di trenta, i totali di giornata. Non c'e' niente di
   * riempitivo — se il registro e' vuoto, il grafico e' piatto e lo dice.
   */
  #contestoBanca() {
    const eddies = trovaEddies(this.attore);
    const tutti = [...movimenti(this.attore)].sort((a, b) => b.quando - a.quando);

    const filtro = ["entrate", "uscite"].includes(this.stato.filtroBanca)
      ? this.stato.filtroBanca
      : "tutti";

    const giorno = 86400000;
    const oggi = oggiGioco();

    // Sette colonne, dalla piu' vecchia, sui giorni del gioco. Entrate sopra e uscite sotto sulla
    // stessa colonna, come nel progetto: la scala e' il giorno piu' grosso,
    // altrimenti un solo movimento riempie il grafico.
    const settimana = Array.from({ length: 7 }, (_, i) => {
      const inizio = oggi - (6 - i) * giorno;
      const delGiorno = tutti.filter(v => {
        const ms = momento(v);
        return ms !== null && ms >= inizio && ms < inizio + giorno;
      });
      return {
        etichetta: giornoDi(inizio, { weekday: "short" }).toUpperCase(),
        dentro: delGiorno.filter(v => v.importo > 0).reduce((s, v) => s + v.importo, 0),
        fuori: delGiorno.filter(v => v.importo < 0).reduce((s, v) => s - v.importo, 0)
      };
    });
    const piu = Math.max(1, ...settimana.map(g => Math.max(g.dentro, g.fuori)));

    const daMese = tutti.filter(v => (momento(v) ?? -Infinity) >= oggi - 30 * giorno);
    const entrateMese = daMese.filter(v => v.importo > 0).reduce((s, v) => s + v.importo, 0);
    const usciteMese = daMese.filter(v => v.importo < 0).reduce((s, v) => s - v.importo, 0);

    // Raggruppati per giorno, col totale della giornata in testa: e' come
    // si legge un estratto conto, non come si legge una lista.
    const gruppi = [];
    for (const v of tutti.slice(0, 60)) {
      if (filtro === "entrate" && v.importo <= 0) continue;
      if (filtro === "uscite" && v.importo >= 0) continue;

      const chiave = giornoDi(momento(v),
        { weekday: "short", day: "2-digit", month: "short" }).toUpperCase();
      let gruppo = gruppi.find(g => g.giorno === chiave);
      if (!gruppo) {
        gruppo = { giorno: chiave, saldo: 0, righe: [] };
        gruppi.push(gruppo);
      }
      gruppo.saldo += v.importo;
      gruppo.righe.push({
        entrata: v.importo > 0,
        importo: `${v.importo > 0 ? "+" : "−"}${Math.abs(v.importo)}`,
        segno: v.importo > 0 ? "fa-solid fa-arrow-down" : "fa-solid fa-arrow-up",
        causale: v.causale || game.i18n.localize("CPRX.BancaSenzaCausale"),
        controparte: v.controparte || "",
        ora: oraDi(momento(v))
      });
    }
    for (const g of gruppi) {
      g.saldoTesto = `${g.saldo > 0 ? "+" : g.saldo < 0 ? "−" : ""}${Math.abs(g.saldo)}`;
      g.positivo = g.saldo >= 0;
    }

    return {
      vistaBanca: true,
      etichettaApp: game.i18n.localize("CPRX.AppBanca"),
      iconaApp: APP.banca.icona,
      eddies: eddies.valore === null ? "—" : eddies.valore,
      eddiesNoti: eddies.valore !== null,
      eddiesOrigine: eddies.origine ?? game.i18n.localize("CPRX.EddiesNonTrovati"),
      intestatario: identita(this.attore).handle,
      numeroMio: numeroDi(this.attore),
      // Il numero della carta non e' un dato: e' cifratura di facciata,
      // ricavata dall'identificativo dell'attore come il seriale. Stabile,
      // e uguale a ogni apertura.
      numeroCarta: numeroCarta(this.attore),
      scadenzaCarta: scadenzaCarta(this.attore),
      bersaglio: this.stato.bersaglio ?? "",

      // Il pannello del bonifico si apre da un tasto: la Banca si apre per
      // guardare il saldo, non per mandare soldi.
      bancaModulo: this.stato.bancaModulo ?? "",
      bancaInvio: this.stato.bancaModulo === "invia",
      bancaRichiesta: this.stato.bancaModulo === "richiedi",
      bancaRichieste: this.stato.bancaModulo === "richieste",
      bancaScadenze: this.stato.bancaModulo === "scadenze",
      richieste: this.#contestoRichieste(),
      scadenze: this.stato.bancaModulo === "scadenze" ? this.#contestoScadenze(eddies) : null,
      // Mandare e chiedere hanno una schermata loro: carta, grafico e
      // movimenti spariscono finche' non hai finito o annullato.
      bancaPassi: ["invia", "richiedi"].includes(this.stato.bancaModulo),
      trasf: ["invia", "richiedi"].includes(this.stato.bancaModulo)
        ? this.#contestoTrasferimento(this.stato.bancaModulo === "richiedi" ? "chiedi" : "invia")
        : null,
      settimana: settimana.map(g => ({
        etichetta: g.etichetta,
        dentro: Math.round((g.dentro / piu) * 100),
        fuori: Math.round((g.fuori / piu) * 100)
      })),
      nettoSettimana: settimana.reduce((s, g) => s + g.dentro - g.fuori, 0),
      entrateMese,
      usciteMese,

      filtriBanca: [
        { chiave: "tutti", etichetta: game.i18n.localize("CPRX.FiltroTutti"), attiva: filtro === "tutti" },
        { chiave: "entrate", etichetta: game.i18n.localize("CPRX.FiltroEntrate"), attiva: filtro === "entrate" },
        { chiave: "uscite", etichetta: game.i18n.localize("CPRX.FiltroUscite"), attiva: filtro === "uscite" }
      ],
      vuoto: gruppi.length === 0,
      giorni: gruppi
    };
  }

  /**
   * House: dove vivi, quanto ti costa starci, e com'e' messo il Quartier
   * Generale.
   *
   * Il canone scatta col calendario (`mesiAuto`), lo riscuote il master dalla
   * console, e da qui lo si puo' pagare a mano: con l'automatismo spento e'
   * l'unico modo, e con l'automatismo acceso serve a saldare un arretrato.
   *
   * Lo storico dei pagamenti **non e' archiviato qui**: sono le righe della
   * banca con la causale del canone. Un secondo registro sarebbe una seconda
   * verita', ed e' la stessa ragione per cui la Banca non tiene un saldo suo.
   */
  /**
   * Il Quartier Generale della squadra. Il conto dei PMQG e le migliorie
   * stanno in un'impostazione di mondo e li scrive solo il master: da qui un
   * giocatore **propone** — la spesa e' una decisione della squadra — e
   * dice se ci vive, che e' l'unica cosa sua.
   */
  #contestoQg() {
    const qg = statoQg();
    const proposte = proposteQg();
    const mie = proposte.filter(p => p.attoreId === this.attore.id);
    const proposta = (chiave, tipo) => proposte.find(p => p.chiave === chiave && p.tipo === tipo);

    const voci = Object.keys(QG_MIGLIORIE).map(chiave => {
      const costruita = chiave in qg.migliorie;
      const livello = qg.migliorie[chiave] ?? 0;
      const massimo = potenziamentiMassimi(qg, chiave);
      const tipo = costruita ? "potenzia" : "compra";
      const aperta = costruita && livello >= massimo ? null : proposta(chiave, tipo);
      return {
        chiave,
        nome: game.i18n.localize(`CPRX.Qg_${chiave}`),
        nota: game.i18n.localize(`CPRX.Qg_${chiave}_Nota`),
        pot: game.i18n.localize(`CPRX.Qg_${chiave}_Pot`),
        costruita,
        livello,
        massimo,
        multiplo: massimo > 1,
        completa: costruita && livello >= massimo,
        tipo,
        // Il tasto dice cosa fai: proporre di costruire, di potenziare, o
        // che la proposta c'e' gia' (di chi).
        propostaDi: aperta?.chi ?? "",
        propostaMia: aperta?.attoreId === this.attore.id ? aperta.id : "",
        abbordabile: qg.pmqg >= QG_COSTO,
        sostegno: chiave === "sostegno" && costruita
          ? bonusSostegno(livello).map(n => ({ n, testo: game.i18n.localize(`CPRX.QgSostegno_${n}`) }))
          : []
      };
    });

    const registro = qg.registro.slice(-6).reverse().map(r => ({
      testo: testoRegistroQg(r),
      quando: etichettaQuando(r)
    }));

    return {
      vistaQg: true,
      etichettaApp: game.i18n.localize("CPRX.AppQg"),
      iconaApp: APP.qg.icona,
      qgAttivo: qg.attivo,
      qgAccesso: qg.accesso,
      qgNome: qg.nome || game.i18n.localize("CPRX.QgSenzaNome"),
      qgLuogo: qg.luogo,
      qgDescrizione: qg.descrizione,
      qgNote: qg.note,
      pmqg: qg.pmqg,
      quanteCostruite: voci.filter(v => v.costruita).length,
      costruite: voci.filter(v => v.costruita),
      disponibili: voci.filter(v => !v.costruita),
      costo: QG_COSTO,
      postazionePersa: qg.postazionePersa,
      nelQg: statoCasa(this.attore).nelQg,
      haRiduzione: "riduzione" in qg.migliorie,
      proposte: proposte.map(p => ({
        id: p.id, chi: p.chi, mia: p.attoreId === this.attore.id,
        cosa: game.i18n.format(p.tipo === "potenzia" ? "CPRX.QgPropostaPotenzia" : "CPRX.QgPropostaCompra",
          { nome: game.i18n.localize(`CPRX.Qg_${p.chiave}`) })
      })),
      haProposte: proposte.length > 0,
      troppeProposte: mie.length >= QG_PROPOSTE_MASSIME,
      registro,
      haRegistro: registro.length > 0
    };
  }

  #contestoCasa() {
    const stato = statoCasa(this.attore);
    const eddies = trovaEddies(this.attore);

    // Lo storico non e' un secondo registro: sono le righe della banca che
    // portano la causale del canone. Tenerne una copia qui darebbe due
    // verita' destinate a divergere — la stessa ragione per cui la Banca non
    // tiene un saldo suo.
    const causale = game.i18n.localize("CPRX.CasaCausale");
    const storico = movimenti(this.attore)
      .filter(m => m.causale === causale)
      .slice()
      .sort((a, b) => (b.quando ?? 0) - (a.quando ?? 0))
      .slice(0, 6)
      .map(m => ({
        quando: etichettaQuando(m),
        importo: m.importo,
        controparte: m.controparte ?? ""
      }));

    return {
      vistaCasa: true,
      etichettaApp: game.i18n.localize("CPRX.AppCasa"),
      iconaApp: APP.casa.icona,
      ...stato,

      haSconto: stato.sconto > 0,

      /* --- lo storico, che viene dalla banca --- */
      storico,
      haStorico: storico.length > 0,

      // Il mese si paga anche a mano: con l'automatismo spento e' l'unico
      // modo, e con l'automatismo acceso serve a saldare un arretrato.
      puoPagare: this.puoScrivere && !stato.corporativo && stato.totale > 0
        && (eddies.valore ?? 0) >= stato.totale,
      // Il canone puo' non scattare da solo: se il tavolo ha spento
      // l'automatismo va detto qui, altrimenti uno guarda il totale e si
      // aspetta di vederselo sparire dal conto il primo del mese.
      mesiAuto: game.settings.get(MODULO, "mesiAuto") !== false,
      etichettaAlloggio: etichettaCasa(alloggi()[stato.alloggio]),
      etichettaVitto: etichettaCasa(vitti()[stato.vitto]),
      alloggi: Object.entries(alloggi()).map(([chiave, def]) => ({
        chiave,
        etichetta: etichettaCasa(def),
        canone: def.canone,
        scelto: chiave === stato.alloggio
      })),
      vitti: Object.entries(vitti()).map(([chiave, def]) => ({
        chiave,
        etichetta: etichettaCasa(def),
        costo: def.costo,
        scelto: chiave === stato.vitto
      })),
      eddies: eddies.valore,
      eddiesNoti: eddies.valore !== null,
      scoperto: eddies.valore !== null && stato.totale > eddies.valore,
      haArretrati: stato.arretrati > 0,
      ultimoTesto: stato.ultimoPagamento
        ? giornoDi(momento({ mondo: stato.ultimoPagamentoMondo }),
            { day: "2-digit", month: "2-digit", year: "numeric" })
        : game.i18n.localize("CPRX.CasaMaiPagato")
    };
  }

  /**
   * Corp Link: il portale dipendenti. Il badge, cosa ti fa aprire, cosa
   * l'azienda ti manda a dire e cosa ti passa.
   *
   * **Qui dentro non si scrive niente.** Non c'e' un tasto: la Corporazione
   * e il livello del badge li assegna il master dalla console, e avvisi,
   * accessi e incarichi stanno nell'archivio aziendale, che e'
   * un'impostazione di mondo. E' la stessa regola dell'NCPD — da un telefono
   * non ti dai un badge di Arasaka, come non ti metti nel casellario della
   * polizia.
   *
   * L'unica linguetta che non legge l'archivio e' quella dei benefit: quelli
   * si ricavano da dove stanno gia' — casa corporativa, abbonamento Trauma
   * Team, livello del badge — e una lista scritta a mano sarebbe stata una
   * seconda verita'.
   */
  #contestoCorp() {
    const corp = statoCorp(this.attore);
    const scheda = this.stato.corpScheda ?? "bacheca";

    // Senza badge non c'e' niente da mostrare, e non c'e' niente da fare:
    // il tasto per scegliere non esiste piu' nemmeno per il master, che la
    // Corporazione la assegna dalla console.
    if (!corp.scelta) {
      return { vistaCorp: true, corpSenzaBadge: true, eGm: game.user.isGM };
    }

    const schede = [
      { chiave: "bacheca", etichetta: game.i18n.localize("CPRX.CorpBacheca") },
      { chiave: "accessi", etichetta: game.i18n.localize("CPRX.CorpAccessi") },
      { chiave: "incarichi", etichetta: game.i18n.localize("CPRX.CorpIncarichi") },
      { chiave: "benefit", etichetta: game.i18n.localize("CPRX.CorpBenefit") }
    ].map(s => ({ ...s, attiva: s.chiave === scheda }));

    const mio = corp.chiave || "*";

    /* --- bacheca --- */
    const avvisi = corpArchivio(mio, "avviso").map(v => ({
      id: v.id,
      titolo: v.titolo || "—",
      testo: v.testo ?? "",
      tag: v.tag ?? "",
      quando: etichettaQuando(v)
    }));

    /* --- accessi: le aree le scrive il master, il confronto lo fa il badge.
       Finche' non ne ha scritta nessuna valgono le cinque di serie: un'App
       che si apre vuota non dice cos'e'. --}} */
    const scritti = corpArchivio(mio, "accesso");
    const aree = scritti.length ? scritti.map(v => ({
      chiave: v.id,
      nome: v.titolo || "—",
      nota: v.testo ?? "",
      livello: Math.max(1, Math.min(LIVELLO_CORP_MASSIMO, Number(v.livello) || 1))
    })) : AREE_CORP.map(a => ({
      chiave: a.chiave,
      nome: game.i18n.localize(`CPRX.CorpArea_${a.chiave}`),
      nota: game.i18n.localize(`CPRX.CorpArea_${a.chiave}_Nota`),
      livello: a.livello
    }));

    const accessi = aree
      .slice()
      .sort((a, b) => a.livello - b.livello)
      .map(a => ({
        ...a,
        // Un badge sospeso non apre piu' niente: e' il senso di sospenderlo.
        aperto: corp.attivo && corp.livello >= a.livello
      }));

    /* --- incarichi: li mette il master, come gli avvisi --- */
    const incarichi = corpArchivio(mio, "incarico").map(v => ({
      id: v.id,
      titolo: v.titolo || "—",
      testo: v.testo ?? "",
      tag: v.tag ?? "",
      importo: Number(v.importo) || 0
    }));

    /* --- benefit: si leggono da dove stanno gia' --- */
    const casa = statoCasa(this.attore);
    const benefit = [
      {
        chiave: "alloggio",
        nome: game.i18n.localize("CPRX.CorpBenefitAlloggio"),
        nota: etichettaCasa(alloggi()[casa.alloggio]),
        attivo: casa.corporativo
      },
      {
        chiave: "medica",
        nome: game.i18n.localize("CPRX.CorpBenefitMedica"),
        nota: game.i18n.localize("CPRX.CorpBenefitMedicaNota"),
        attivo: abbonatoTrauma(this.attore)
      },
      {
        chiave: "mensa",
        nome: game.i18n.localize("CPRX.CorpBenefitMensa"),
        nota: game.i18n.localize("CPRX.CorpBenefitMensaNota"),
        attivo: corp.attivo && corp.livello >= 2
      },
      {
        chiave: "buonuscita",
        nome: game.i18n.localize("CPRX.CorpBenefitBuonuscita"),
        nota: game.i18n.localize("CPRX.CorpBenefitBuonuscitaNota"),
        attivo: corp.attivo && corp.livello >= 4
      }
    ];

    return {
      vistaCorp: true,
      corpSetup: false,
      corp,
      // L'App si chiama come la Corporazione: sul telefono di un dipendente
      // Arasaka l'icona dice «Arasaka», non «Corp Link». Il nome del
      // prodotto resta in vetrina, dove sei tu a comprarlo.
      etichettaApp: corp.nome,
      corpSchede: schede,
      corpScheda: scheda,
      corpBachecaAperta: scheda === "bacheca",
      corpAccessiAperta: scheda === "accessi",
      corpIncarichiAperta: scheda === "incarichi",
      corpBenefitAperta: scheda === "benefit",
      avvisi,
      haAvvisi: avvisi.length > 0,
      accessi,
      incarichi,
      haIncarichi: incarichi.length > 0,
      benefit,
      corpStato: game.i18n.localize(corp.attivo ? "CPRX.CorpValido" : "CPRX.CorpSospeso"),
      corpHaScheda: !!corp.qg
    };
  }

  /**
   * StreetWire: il tuo nome sulla strada. Numero, livello, e il registro di
   * come ci sei arrivato.
   *
   * **Non tiene niente.** Il valore e' `system.reputation.value` e il
   * registro e' `system.reputation.transactions`: tutti e due del sistema,
   * tutti e due visibili anche sulla scheda. L'App e' una lente, non un
   * archivio — se il master cambia la REP dalla scheda, qui si vede
   * subito, e viceversa.
   *
   * Il registro si legge **dal fondo**: l'ultima cosa che si dice di te e'
   * quella che conta.
   */
  #contestoReputazione() {
    const { valore, registro } = trovaReputazione(this.attore);
    const noto = valore === null ? null : livelloRep(valore);

    return {
      vistaReputazione: true,
      repNota: valore !== null,
      repValore: valore,
      repLivello: noto ? game.i18n.localize(noto.etichetta) : "",
      // Quanto lontano arriva il nome: sopra la soglia gira da solo.
      repPubblica: repPubblica(valore),
      repPortata: game.i18n.localize(
        repPubblica(valore) ? "CPRX.RepPortataAperta" : "CPRX.RepPortataChiusa"),

      // La scala intera, per far vedere dove sei e quanto manca al gradino
      // dopo. Si legge dal basso, come una tacca di segnale.
      repScala: [...LIVELLI_REP].reverse().map(l => ({
        etichetta: game.i18n.localize(l.etichetta),
        da: l.da > -99 ? l.da : 0,
        qui: noto === l
      })),

      // Ogni transazione del sistema e' `[frase, motivo]`. La frase e' gia'
      // tradotta da lui: non si tocca, si mostra.
      repRegistro: [...registro].reverse().slice(0, 20).map(v => ({
        testo: Array.isArray(v) ? (v[0] ?? "") : String(v ?? ""),
        motivo: Array.isArray(v) ? (v[1] ?? "") : ""
      })),
      repHaRegistro: registro.length > 0
    };
  }

  /* ---------------------------------------------------------------- */
  /* Le App del DLC «Tutto sugli Agent»                                */
  /* ---------------------------------------------------------------- */

  /**
   * Ask Alex Anything: «permette di cercare ed esaminare informazioni sulla
   * CitiNet locale». La CitiNet locale, qui, e' il **Database Urbano** —
   * l'archivio che il master compila dalla console. Alex non inventa un
   * secondo archivio: cerca in quello, ed e' il motivo per cui e' gratis e
   * utile solo a un tavolo che il database lo riempie.
   *
   * Il riassunto e' il conto delle fonti, non un testo generato: quello che
   * l'App sa dire e' quante voci ha trovato e in quali categorie.
   */
  #contestoAlex() {
    const cerca = (this.stato.ricerca ?? "").trim().toLowerCase();
    const db = zigguratDb();

    const trovate = !cerca ? [] : db.filter(v =>
      [v.nome, v.testo, v.zona, v.citta].filter(Boolean).join(" ").toLowerCase().includes(cerca));

    // Le categorie che hanno prodotto qualcosa: e' tutto quello che si puo'
    // dire onestamente sulla «confidenza» di una ricerca.
    const fonti = [...new Set(trovate.map(v => v.categoria).filter(Boolean))]
      .map(c => game.i18n.localize(ZIGGURAT_CATEGORIE[c] ?? c));

    return {
      vistaAlex: true,
      ricerca: this.stato.ricerca ?? "",
      alexBonus: bonusArchivistica(this.attore),
      alexGrande: statoBigIaaa(this.attore),
      alexHaDb: db.length > 0,
      alexCercato: !!cerca,
      alexQuante: trovate.length,
      alexFonti: fonti.join(" · "),
      alexRisultati: trovate.slice(0, 30).map(v => ({
        nome: v.nome ?? "—",
        testo: v.testo ?? "",
        riga: [
          game.i18n.localize(ZIGGURAT_CATEGORIE[v.categoria] ?? v.categoria ?? ""),
          v.zona, v.citta
        ].filter(Boolean).join(" · ")
      })),
      alexTroppi: trovate.length > 30
    };
  }

  /**
   * ZPost: la posta. E' corrispondenza come gli SMS — stesso filo, stesso
   * ufficio postale — ma con un oggetto e un testo lungo, e per questo non
   * si mescola ai messaggi: `TIPO.EMAIL` la tiene separata in tutte e due
   * le direzioni.
   */
  #contestoZpost() {
    // `traffico()` torna le voci grezze: `uscente` lo calcola chi le usa —
    // `conversazioni()` per gli SMS, questa funzione per la posta.
    const voci = traffico(this.attore)
      .filter(v => v.tipo === TIPO.EMAIL)
      .map(v => ({ ...v, uscente: v.daAttore === this.attore.id }));
    const lette = postaLette(this.attore);
    const senzaOggetto = game.i18n.localize("CPRX.ZpostSenzaOggetto");
    const quando = (voce) => momentoTesto(momento(voce));
    const destinatarioDi = (v) => this.#nomeDaNumero(v.a, v.aNome);

    // Scrivere ha una schermata sua: in fondo a un elenco di mail un modulo
    // sempre aperto era la stessa riga di troppo che c'era nei Messaggi.
    if (this.stato.zpostScrivi) {
      const coperti = numeriCoperti(this.attore);
      const risposta = this.stato.zpostA ?? null;
      const rubrica = leggiVoci(this.attore, "contatti")
        .filter(c => c.numero && !coperti.has(normalizzaNumero(c.numero)))
        .map(c => ({ numero: normalizzaNumero(c.numero), nome: c.nome || normalizzaNumero(c.numero) }))
        .sort((a, b) => a.nome.localeCompare(b.nome));
      return {
        vistaZpost: true,
        zpostScrivi: true,
        // Chi risponde non sceglie il destinatario, e non lo vede scritto
        // in un campo: di un numero coperto si mostra solo `???`, e il
        // numero vero resta in `stato.zpostA`, che non si rende.
        zpostRisposta: risposta ? { nome: risposta.nome } : null,
        zpostRubrica: rubrica,
        haRubrica: rubrica.length > 0,
        zpostOggetto: this.stato.zpostOggetto ?? "",
        zpostTesto: this.stato.zpostTesto ?? ""
      };
    }

    const aperta = this.stato.email
      ? voci.find(v => v.idVoce === this.stato.email) ?? null
      : null;

    if (aperta) {
      const coperto = this.#coperto(aperta.da, aperta.anonimo);
      return {
        vistaZpost: true,
        zpostAperta: {
          idVoce: aperta.idVoce,
          oggetto: aperta.oggetto || senzaOggetto,
          testo: aperta.testo ?? "",
          mittente: aperta.uscente
            ? game.i18n.localize("CPRX.ZpostIo")
            : this.#mittenteMail(aperta),
          destinatario: aperta.uscente ? destinatarioDi(aperta) : game.i18n.localize("CPRX.ZpostIo"),
          coperto,
          uscente: !!aperta.uscente,
          quando: quando(aperta)
        }
      };
    }

    const scritte = this.stato.zpostScritte === true;
    const nuove = voci.filter(v => !v.uscente && !lette.has(v.idVoce)).length;
    const elenco = voci
      .filter(v => (scritte ? v.uscente : !v.uscente))
      .slice()
      .reverse()
      .map(v => {
        const chi = v.uscente ? destinatarioDi(v) : this.#mittenteMail(v);
        return {
          idVoce: v.idVoce,
          chi,
          iniziale: iniziali(chi),
          oggetto: v.oggetto || senzaOggetto,
          anteprima: (v.testo ?? "").slice(0, 80),
          quando: quando(v),
          nuovo: !v.uscente && !lette.has(v.idVoce)
        };
      });

    return {
      vistaZpost: true,
      zpostScritte: scritte,
      zpostLinguette: [
        { chiave: "ricevute", attiva: !scritte,
          etichetta: game.i18n.localize("CPRX.ZpostRicevute") + (nuove ? ` · ${nuove}` : "") },
        { chiave: "inviate", etichetta: game.i18n.localize("CPRX.ZpostInviate"), attiva: scritte }
      ],
      zpostVuoto: elenco.length === 0,
      zpostElenco: elenco
    };
  }

  /**
   * Garden: il Data Pool locale. E' l'unico archivio condiviso su cui
   * scrivono anche i giocatori, quindi i post viaggiano come buste e li
   * deposita il postino — la stessa strada dei messaggi, per lo stesso
   * motivo (sulle impostazioni di mondo scrive solo un GM).
   */
  #contestoGarden() {
    const mio = numeroDi(this.attore);
    const tutte = gardenPatch();
    const apertoId = this.stato.gardenPost ?? null;
    const miei = this.stato.gardenFeed === "miei";
    const puo = this.puoScrivere && !!mio;

    const autore = (voce) => ({
      autore: voce.autore || "—",
      handle: handleSocial(voce.autore),
      iniziale: iniziali(voce.autore || "—"),
      tinta: tintaAvatar(voce.autore),
      quando: etichettaQuando(voce)
    });
    const post = (v) => {
      const commenti = Array.isArray(v.commenti) ? v.commenti : [];
      const cuori = Array.isArray(v.cuori) ? v.cuori : [];
      return {
        id: v.id,
        ...autore(v),
        testo: v.testo ?? "",
        cuori: cuori.length,
        // Un cuore per numero: il conto sta nell'elenco di chi l'ha messo,
        // non in un contatore che chiunque puo' far salire premendo due volte.
        acceso: !!mio && cuori.includes(mio),
        mio: !!mio && v.numero === mio,
        risposte: commenti.length
      };
    };

    // Il post aperto: una schermata sua, con le risposte sotto e il campo
    // per rispondere in fondo, come su un social vero. Se nel frattempo e'
    // stato cancellato si torna al feed.
    const aperto = apertoId ? tutte.find(v => v.id === apertoId) : null;
    if (aperto) {
      const principale = post(aperto);
      const risposte = (Array.isArray(aperto.commenti) ? aperto.commenti : []).map(c => ({
        id: c.id,
        ...autore(c),
        testo: c.testo ?? "",
        // Si cancella solo quello che porta il proprio numero.
        mio: !!mio && c.numero === mio
      }));
      return {
        vistaGarden: true,
        gardenAperto: true,
        gardenPost: { ...principale, data: momentoTesto(momento(aperto)) },
        gardenRisposte: risposte,
        gardenHaRisposte: risposte.length > 0,
        gardenPuoScrivere: puo,
        gardenCaratteri: GARDEN_CARATTERI
      };
    }

    if (this.stato.gardenScrivi && puo) {
      const io = identita(this.attore).handle;
      return {
        vistaGarden: true,
        gardenScrivi: true,
        gardenIo: { iniziale: iniziali(io), tinta: tintaAvatar(io), handle: handleSocial(io), nome: io },
        gardenCaratteri: GARDEN_CARATTERI,
        gardenPuoScrivere: puo
      };
    }

    const voci = [...tutte].reverse()
      .filter(v => !miei || (!!mio && v.numero === mio))
      .slice(0, 60)
      .map(post);

    return {
      vistaGarden: true,
      gardenFeed: true,
      gardenSchede: [
        { chiave: "tutti", etichetta: game.i18n.localize("CPRX.GardenPerTe"), attiva: !miei },
        { chiave: "miei", etichetta: game.i18n.localize("CPRX.GardenITuoi"), attiva: miei }
      ],
      gardenVuoto: voci.length === 0,
      gardenVuotoTesto: game.i18n.localize(miei ? "CPRX.GardenVuotoMiei" : "CPRX.GardenVuoto"),
      gardenVoci: voci,
      gardenPuoScrivere: puo
    };
  }

  /**
   * BangMe!: «trasferire denaro tra due Agent con l'app installata». I soldi
   * sono quelli della scheda e la strada e' quella della Banca — `accredita()`
   * da una parte, la busta con `accredito` dall'altra. Qui cambia solo il
   * gesto: importi pronti e i destinatari presi dalla rubrica.
   */
  #contestoBangme() {
    const eddies = trovaEddies(this.attore);
    return {
      vistaBangme: true,
      eddies: eddies.valore,
      eddiesNoti: eddies.valore !== null,
      trasf: this.#contestoTrasferimento("invia")
    };
  }

  /**
   * Mandare o chiedere soldi, in tre passi: a chi, quanto, conferma. Lo usano
   * BangMe e i due pannelli della Banca, che prima erano tre moduli diversi
   * per la stessa cosa — e quello della Banca erano tre campi senza nome.
   *
   * Un passo alla volta: finche' non hai scelto a chi, «quanto» non c'e'.
   * Il tasto in fondo dice tutta la frase — «Invia 200 eb a Rogue» — cosi'
   * prima di premerlo si legge cosa succedera'.
   *
   * Il destinatario si sceglie toccando la rubrica, o scrivendo un numero.
   * Un numero coperto resta `???`: il numero va solo in `data-numero`.
   */
  #contestoTrasferimento(modo) {
    const coperti = numeriCoperti(this.attore);
    const scelto = normalizzaNumero(this.stato.bersaglio ?? "");
    const importo = Math.max(0, Math.floor(Number(this.stato.importo) || 0));
    const eddies = trovaEddies(this.attore);

    const nomeDi = (numero) => coperti.has(numero)
      ? etichettaCoperta()
      : (nomePerNumero(this.attore, numero) || numero);

    const destinatari = leggiVoci(this.attore, "contatti")
      .filter(v => v.numero)
      .map(v => {
        const numero = normalizzaNumero(v.numero);
        const coperto = coperti.has(numero);
        const nome = coperto ? etichettaCoperta() : (v.nome || numero);
        return { numero, nome, iniziale: iniziali(nome), sotto: coperto ? "" : numero };
      });

    const chi = scelto ? nomeDi(scelto) : "";
    const formato = modo === "chiedi" ? "CPRX.TrasfChiedi" : "CPRX.TrasfInvia";
    const restano = eddies.valore === null ? null : eddies.valore - importo;

    return {
      chiedi: modo === "chiedi",
      destinatari,
      vuoto: destinatari.length === 0,
      scelto: scelto ? { nome: chi, iniziale: iniziali(chi) } : null,
      importo: importo || "",
      importi: [50, 200, 1000, 5000].map(v => ({
        valore: v,
        etichetta: v >= 1000 ? `${v / 1000}K` : String(v),
        scelto: importo === v
      })),
      pronto: !!scelto && importo > 0,
      // Pagando una richiesta la causale arriva gia' scritta.
      causale: this.stato.causale ?? "",
      chi,
      formato,
      etichetta: importo > 0
        ? game.i18n.format(formato, { quanto: importo, chi })
        : game.i18n.localize("CPRX.TrasfMettiImporto"),
      // Quanto ti resta dopo: chi chiede non spende niente.
      restano: modo === "chiedi" || restano === null ? null : restano,
      saldo: eddies.valore,
      sotto: modo !== "chiedi" && restano !== null && restano < 0
    };
  }

  /**
   * HusTool: «schiaccia VOGLIO IL CASH e trova qualcosa». Mezz'ora, dieci
   * eurodollari, e un 1d10 che decide se e' andata storta (1), bene (2-9) o
   * bene ma con dei guai (10).
   *
   * Lo storico sta nel flag: senza, il tasto sarebbe un accredito e basta e
   * non resterebbe traccia di quante ore hai passato a portare divani.
   */
  #contestoHustool() {
    const voci = leggiVoci(this.attore, "hustool");
    const quando = (voce) => momentoTesto(momento(voce));

    return {
      vistaHustool: true,
      husPaga: HUSTOOL_PAGA,
      husMinuti: HUSTOOL_DURATA / 60,
      husVuoto: voci.length === 0,
      husStorico: [...voci].reverse().slice(0, 12).map(v => ({
        titolo: game.i18n.localize(v.esito === "male"
          ? "CPRX.HusAndataMale"
          : (v.esito === "guai" ? "CPRX.HusConGuai" : "CPRX.HusAndataBene")),
        quando: quando(v),
        // Un lavoretto andato male non paga «+0»: paga zero.
        pagaTesto: v.paga > 0 ? `+${v.paga}` : "0",
        male: v.esito === "male",
        guai: v.esito === "guai"
      })),
      husTotale: voci.reduce((somma, v) => somma + (Number(v.paga) || 0), 0)
    };
  }

  /**
   * Roach Race: la corsa del tavolo. Quattro facce — nessuna corsa, corsa
   * aperta, gara in corso, ultima corsa arrivata — e tutte si ricavano
   * dall'archivio e dall'ora: non c'e' uno stato da tenere allineato.
   */
  #contestoRoach() {
    const ora = Date.now();
    const corse = corseRoach();
    const attiva = corsaRoachAttiva(corse, ora);
    const corsa = attiva ?? ultimaCorsaRoach(corse, ora);
    const fase = corsa ? faseCorsaRoach(corsa, ora) : "nessuna";

    // Il timer della finestra legge da qui: conto alla rovescia e corsie.
    this._roach = attiva ? {
      id: attiva.id, seme: attiva.seme, creata: attiva.creata, partenza: attiva.partenza,
      puntate: puntateRoach(attiva, attiva.puntate)
    } : null;
    this.#contaCorseRoach(corse, ora);

    const contesto = {
      vistaRoach: true,
      roachNessuna: fase === "nessuna",
      roachAttesa: fase === "attesa",
      roachGara: fase === "gara",
      roachFinita: fase === "finita",
      roachPuoPuntare: fase === "attesa" && this.puoScrivere
    };

    if (corsa) {
      const pista = pistaRoach(corsa.seme);
      const puntate = puntateRoach(corsa, corsa.puntate);
      const mia = puntate.find(p => p.attoreId === this.attore.id) ?? null;
      const posizioni = fase === "gara" ? posizioniRoach(corsa, ora) : null;
      const posto = new Map(pista.arrivi.map((indice, k) => [indice, k + 1]));

      const conti = contaPuntateRoach(corsa, puntate, ora);

      const righe = pista.scarafaggi.map((s, i) => ({
        indice: i,
        nome: s.nome,
        colore: s.colore,
        quanti: conti[i],
        mio: mia?.roach === i,
        posto: posto.get(i),
        // Una frazione e non una percentuale: il CSS la moltiplica per la
        // pista meno l'insetto, cosi' al traguardo non sborda.
        pos: posizioni ? (posizioni[i] / ROACH_TRAGUARDO).toFixed(3) : (fase === "finita" ? 1 : 0)
      }));

      const primo = righe[pista.arrivi[0]];
      Object.assign(contesto, {
        roachSecondi: Math.max(0, Math.ceil((corsa.partenza - ora) / 1000)),
        roachApertoDa: corsa.apertoDa?.nome || "—",
        roachRighe: righe,
        roachPodio: pista.arrivi.slice(0, 3).map(i => righe[i]),
        roachArrivi: pista.arrivi.map(i => righe[i]),
        roachTot: conti.reduce((somma, n) => somma + n, 0),
        roachGiocatori: puntate.length,
        roachHoPuntato: !!mia,
        roachMia: mia ? righe[mia.roach]?.nome ?? "" : "",
        roachMioPosto: mia ? posto.get(mia.roach) : null,
        roachHoVinto: !!mia && mia.roach === pista.arrivi[0],
        roachPrimo: primo?.nome ?? ""
      });
    }

    // Le statistiche e la classifica del tavolo: chi ha l'App e ha corso.
    const stato = statoRoach(this.attore);
    const classifica = game.actors
      .filter(a => appInstallate(a).includes("roachrace"))
      .map(a => ({ nome: identita(a).handle || a.name, ...statoRoach(a), io: a.id === this.attore.id }))
      .filter(r => r.corse > 0)
      .sort((x, y) => (y.vinte - x.vinte) || (x.corse - y.corse))
      .slice(0, 8);

    return Object.assign(contesto, {
      roachCorse: stato.corse,
      roachVinte: stato.vinte,
      roachClassifica: classifica,
      roachHaClassifica: classifica.length > 0
    });
  }

  /**
   * Conta le corse finite su cui questo Agent aveva puntato. Le scrive il
   * client di chi gioca, una volta sola per corsa (`contate`), e mai il GM
   * che guarda dentro il telefono di un giocatore: lo conterebbe lui al
   * posto suo, e poi il giocatore non avrebbe piu' niente da contare.
   */
  async #contaCorseRoach(corse, ora) {
    if (this._roachContando || !this.attore.isOwner) return;
    if (game.user.isGM && this.attore.hasPlayerOwner) return;

    const stato = statoRoach(this.attore);
    let { corse: totale, vinte, contate } = stato;
    let cambiato = false;
    for (const corsa of corse) {
      if (contate.includes(corsa.id) || faseCorsaRoach(corsa, ora) !== "finita") continue;
      const mia = puntateRoach(corsa, corsa.puntate).find(p => p.attoreId === this.attore.id);
      if (!mia) continue;
      totale += 1;
      if (pistaRoach(corsa.seme).arrivi[0] === mia.roach) vinte += 1;
      contate = [...contate, corsa.id].slice(-30);
      cambiato = true;
    }
    if (!cambiato) return;

    // Un ridisegno arrivato mentre la scrittura e' in volo conterebbe la
    // stessa corsa una seconda volta.
    this._roachContando = true;
    try {
      await this.attore.setFlag(MODULO, "roachrace", { corse: totale, vinte, contate });
    } finally {
      this._roachContando = false;
    }
  }

  /**
   * WatchBox: cinque minuti per mappare la stanza, poi l'Agent resta li' e
   * suona se qualcuno entra. Due limiti del manuale che valgono davvero:
   * non funziona con un Agent Interno, e si elude con Furtivita' VD 13.
   */
  #contestoWatchbox() {
    const stato = statoWatchbox(this.attore);
    const interno = haAgentInterno(this.attore);

    return {
      vistaWatchbox: true,
      watchInterno: interno,
      watchLato: WATCHBOX_LATO,
      watchVd: WATCHBOX_VD_FURTIVITA,
      watchMinuti: WATCHBOX_MAPPATURA / 60,
      watchStanza: this.stato.bersaglio ?? "",
      watchAttivo: !!stato,
      watch: stato ? {
        stanza: stato.stanza,
        quando: momentoTesto(momento(stato))
      } : null
    };
  }

  /**
   * Brainwasher: un'ora al giorno per una settimana prima di cominciare la
   * terapia, poi 1d10 — pari, la terapia dura un giorno di meno; dispari,
   * uno di piu'. Il conto e' di giorni **di mondo**: due sessioni nello
   * stesso giorno non contano due volte.
   */
  #contestoBrainwasher() {
    const stato = statoBrainwasher(this.attore);
    const fatte = Math.min(BRAINWASHER_GIORNI, stato.sessioni);
    const oggiFatta = brainwasherOggiFatta(this.attore);

    return {
      vistaBrainwasher: true,
      bwGiorni: BRAINWASHER_GIORNI,
      bwFatte: fatte,
      bwPercento: Math.round((fatte / BRAINWASHER_GIORNI) * 100),
      bwCompleto: fatte >= BRAINWASHER_GIORNI,
      bwOggiFatta: oggiFatta,
      bwEsito: stato.esito,
      bwPrima: stato.esito === "prima",
      bwSessioni: Array.from({ length: BRAINWASHER_GIORNI }, (_, i) => ({
        numero: i + 1,
        fatta: i < fatte,
        oggi: i === fatte && !oggiFatta
      }))
    };
  }

  /**
   * Elflines Online Elftracker. Tre facce: la creazione dell'elfo secondo il
   * manuale (quando non c'e' un account, o quello che c'e' e' della versione
   * inventata), il modulo per cambiare nome, Elfline e campo, e la scheda —
   * quattro linguette: elfo, abilita', zaino e magia.
   */
  #contestoElflines() {
    const stato = statoElflines(this.attore);
    const t = (chiave) => game.i18n.localize(chiave);
    const sigla = (k) => t(`CPRX.EloStat_${k}`);
    const nomeAbilita = (k) => t(`CPRX.EloAbil_${k}`);
    const nomeTitolo = (k) => (k ? ELO_TITOLI[k] : "");
    const valido = stato && !stato.vecchio;

    const base = {
      vistaElflines: true,
      eloCollegato: !!valido,
      eloVecchio: !!stato?.vecchio,
      eloRequisiti: t("CPRX.EloRequisiti")
    };

    // ---- creazione -------------------------------------------------------
    if (!valido) {
      if (!this.stato.eloCrea) return base;
      // Di serie le STAT sono gia' spese tutte (6 6 6 6 6 5 5 5 5 = 50): chi
      // crea sposta punti, non riempie nove caselle vuote.
      const statSerie = { int: 6, ref: 6, dex: 6, tech: 6, cool: 6, will: 5, move: 5, body: 5, emp: 5 };
      const opzioni = (da, a, attuale) => Array.from({ length: a - da + 1 }, (_, i) => ({
        valore: da + i, scelto: da + i === attuale
      }));
      return {
        ...base,
        eloCrea: true,
        eloNome: stato?.nome ?? "",
        eloElfline: stato?.elfline ?? "",
        eloTitoli: [{ valore: "", etichetta: t("CPRX.EloNessunTitolo"), scelto: true },
          ...Object.keys(ELO_TITOLI).map(k => ({ valore: k, etichetta: ELO_TITOLI[k], scelto: false }))],
        eloRegole: game.i18n.format("CPRX.EloRegoleCreazione", {
          stat: ELO_CREAZIONE.puntiStat, min: ELO_CREAZIONE.statMin, max: ELO_CREAZIONE.statMax,
          abilita: ELO_CREAZIONE.puntiAbilita, tetto: ELO_CREAZIONE.abilitaMax
        }),
        eloPuntiStat: ELO_CREAZIONE.puntiStat,
        eloPuntiAbilita: ELO_CREAZIONE.puntiAbilita,
        eloStatModulo: ELO_STAT.map(k => ({
          chiave: k, sigla: sigla(k),
          opzioni: opzioni(ELO_CREAZIONE.statMin, ELO_CREAZIONE.statMax, statSerie[k])
        })),
        eloAbilitaModulo: ELO_ABILITA.map(a => {
          const min = a.lingua ? ELO_CREAZIONE.lingua : 0;
          return {
            chiave: a.chiave, nome: nomeAbilita(a.chiave), stat: sigla(a.stat),
            x2: !!a.x2, lingua: !!a.lingua, magia: !!a.magia,
            costo: a.x2 ? 2 : 1, gratis: min,
            opzioni: opzioni(min, ELO_CREAZIONE.abilitaMax, min)
          };
        }),
        eloPietraPrezzo: ELO_PIETRA_PREZZO
      };
    }

    // ---- modulo dell'identita' ------------------------------------------
    if (this.stato.modifica === "elflines") {
      return {
        ...base,
        eloModulo: true,
        eloNome: stato.nome,
        eloElfline: stato.elfline,
        eloCampi: ELO_LUOGHI.map(v => ({ valore: v, etichetta: v, scelto: v === stato.campo })),
        eloTitoli: [{ valore: "", etichetta: t("CPRX.EloNessunTitolo"), scelto: !stato.aspira },
          ...Object.keys(ELO_TITOLI).map(k => ({ valore: k, etichetta: ELO_TITOLI[k], scelto: k === stato.aspira }))],
        eloHaTitolo: !!eloTitolo(stato)
      };
    }

    // ---- la scheda ------------------------------------------------------
    const rango = eloRango(stato);
    const statOra = eloStatAttuali(stato);
    const abilitaOra = eloAbilitaAttuali(stato);
    const titolo = eloTitolo(stato);
    const pf = eloPf(statOra);
    const pfAttuali = stato.pf === null ? pf.max : Math.min(stato.pf, pf.max);
    const scheda = ["elfo", "abilita", "zaino", "magia"].includes(this.stato.eloScheda) ? this.stato.eloScheda : "elfo";
    const numero = (n) => Number(n).toLocaleString(game.i18n.lang);

    const contesto = {
      ...base,
      eloSchede: ["elfo", "abilita", "zaino", "magia"].map(k => ({
        chiave: k, etichetta: t(`CPRX.EloScheda_${k}`), attiva: k === scheda
      })),
      eloInElfo: scheda === "elfo",
      eloInAbilita: scheda === "abilita",
      eloInZaino: scheda === "zaino",
      eloInMagia: scheda === "magia",
      elo: {
        nome: stato.nome,
        iniziale: iniziali(stato.nome),
        elfline: stato.elfline,
        server: ELO_SERVER,
        campo: stato.campo,
        rango,
        rangoMax: ELO_RANGO_MAX,
        rangoPct: Math.round(rango / ELO_RANGO_MAX * 100),
        titolo: nomeTitolo(titolo),
        aspira: !titolo && stato.aspira ? ELO_TITOLI[stato.aspira] : "",
        oro: numero(stato.oro),
        malattia: stato.malattia,
        valoreAccount: rango >= ELO_RANGO_MAX ? ELO_VALORE_RANGO_10 : 0
      }
    };

    if (scheda === "elfo") {
      const malato = stato.malattia;
      contesto.eloPf = {
        attuali: pfAttuali, max: pf.max, grave: pf.grave, morte: pf.morte,
        pct: pf.max ? Math.round(pfAttuali / pf.max * 100) : 0,
        ferito: pfAttuali > 0 && pfAttuali <= pf.grave,
        zero: pfAttuali <= 0
      };
      contesto.eloStat = ELO_STAT.map(k => ({
        chiave: k, sigla: sigla(k),
        valore: k === "move" && malato ? 1 : statOra[k],
        cresciuta: statOra[k] > stato.stat[k],
        malata: k === "move" && malato
      }));
      const incluso = eloAbbonamentoIncluso(this.attore);
      contesto.eloAbbonamento = {
        incluso, attivo: stato.abbonamento, prezzo: ELO_ABBONAMENTO,
        testo: incluso ? t("CPRX.EloAbbonamentoIncluso")
          : game.i18n.format(stato.abbonamento ? "CPRX.EloAbbonamentoAttivo" : "CPRX.EloAbbonamentoSospeso",
            { prezzo: ELO_ABBONAMENTO })
      };
      contesto.eloTassa = numero(ELO_TASSA_MORTE);

      const scelte = eloScelteSalita(stato);
      contesto.eloPuoSalire = !!scelte;
      contesto.eloPuoScendere = stato.progressi.length > 0;
      if (scelte && this.stato.eloSali) {
        contesto.eloSali = {
          prossimo: scelte.prossimo,
          stat: scelte.tipo === "stat",
          nota: game.i18n.format(scelte.tipo === "stat" ? "CPRX.EloSaliStatNota" : "CPRX.EloSaliAbilitaNota",
            { rango: scelte.prossimo }),
          titoloInArrivo: scelte.prossimo === ELO_RANGHI_STAT,
          voci: scelte.tipo === "stat"
            ? ELO_STAT.map(k => ({
              chiave: k, sigla: sigla(k), valore: statOra[k], possibile: scelte.stat.includes(k)
            }))
            : [],
          doppie: (scelte.doppie ?? []).map(k => ({ chiave: k, nome: nomeAbilita(k), livello: abilitaOra[k], dopo: abilitaOra[k] + 2 })),
          singole: (scelte.singole ?? []).map(k => ({ chiave: k, nome: nomeAbilita(k), livello: abilitaOra[k], dopo: abilitaOra[k] + 2 }))
        };
      }
    }

    if (scheda === "abilita") {
      const righe = ELO_ABILITA
        .filter(a => !a.magia || eloHaMagia(stato))
        .map(a => ({
          chiave: a.chiave, nome: nomeAbilita(a.chiave), stat: sigla(a.stat),
          livello: abilitaOra[a.chiave],
          base: statOra[a.stat] + abilitaOra[a.chiave],
          x2: !!a.x2, cresciuta: abilitaOra[a.chiave] > stato.abilita[a.chiave]
        }));
      contesto.eloAbilitaUsate = righe.filter(r => r.livello > 0);
      contesto.eloAbilitaVuote = righe.filter(r => r.livello === 0);
    }

    if (scheda === "zaino") {
      contesto.eloArmeria = ELO_ARMERIA.map(v => {
        const lotto = v.lotto ?? 1;
        return {
          chiave: v.chiave,
          nome: t(`CPRX.EloArm_${v.chiave}`),
          cpr: t(`CPRX.EloArmCpr_${v.chiave}`),
          prezzo: numero(v.prezzo * lotto),
          lotto: lotto > 1 ? lotto : 0,
          quanti: stato.zaino[v.chiave],
          puoComprare: stato.oro >= v.prezzo * lotto
        };
      });
      contesto.eloPacchi = ELO_PACCHI_GP.map(eb => ({ eb, gp: numero(eb * ELO_GP_PER_EB) }));
      contesto.eloInZainoQualcosa = ELO_ARMERIA.some(v => stato.zaino[v.chiave] > 0);
    }

    if (scheda === "magia") {
      const magia = stato.magia;
      const sintonia = magia.sintonia;
      const settimana = settimanaDiGioco();
      contesto.eloMagia = {
        pietre: magia.pietre,
        sintonia: !!sintonia,
        nomePietra: sintonia ? eloNomePietra(sintonia.incantesimi, sintonia.potenziato) : "",
        corrotta: magia.corrotta,
        livello: abilitaOra.magia,
        base: statOra.int + abilitaOra.magia,
        incantesimi: (sintonia?.incantesimi ?? []).map(k => {
          const voce = ELO_INCANTESIMI.find(i => i[0] === k);
          const potenziato = sintonia.potenziato === k;
          return {
            chiave: k,
            nome: t(`CPRX.EloInc_${k}`),
            sillaba: potenziato ? voce[3] : voce[2],
            potenziato
          };
        }),
        modo: sintonia && magia.pietre > 0 ? (this.stato.eloMagiaModo ?? null) : null,
        puoSintonizzare: !sintonia && magia.pietre > 0,
        puoCambiare: !!sintonia && magia.pietre > 0,
        brecciaPresa: magia.breccia === settimana,
        prezzo: ELO_PIETRA_PREZZO,
        pacco: ELO_PIETRE_PACCO
      };
      contesto.eloMagiaPotenzia = contesto.eloMagia.modo === "potenzia";
      contesto.eloMagiaEvolvi = contesto.eloMagia.modo === "evolvi";
    }

    return contesto;
  }

  /**
   * Netwatch Sentinel. Nel manuale non c'e' un'App che difende un Agent —
   * c'e' il giro per **hackerarlo**: Breacher a venti metri con linea di
   * vista, prova di Elettronica e Sicurezza contro un VD che dipende dalla
   * qualita' del dispositivo, e il proprietario che puo' accorgersene
   * tirando lui, o riavviare e buttare fuori tutti.
   *
   * Sentinel e' quella pagina vista dall'altra parte. I numeri sono quelli
   * del manuale; la controscansione e' una prova vera; i nodi non sono
   * inventati — sono le cose dell'Agent che parlano davvero verso fuori.
   */
  #contestoSentinel() {
    const stato = statoSentinel(this.attore);
    const def = QUALITA_AGENT[stato.qualita];
    const interno = haAgentInterno(this.attore);
    const installate = appInstallate(this.attore);

    const nodo = (nome, meta, sicuro) => ({
      nome,
      meta,
      sicuro,
      stato: game.i18n.localize(sicuro ? "CPRX.NodoSicuro" : "CPRX.NodoEsposto")
    });

    const nodi = [
      // Un Agent Interno non si hackera col Breacher: lo dice il manuale.
      interno
        ? nodo(game.i18n.localize("CPRX.NodoAgent"), game.i18n.localize("CPRX.NodoInterno"), true)
        : nodo(game.i18n.localize("CPRX.NodoAgent"),
            game.i18n.format("CPRX.NodoVd", { vd: def.vdRemoto }), false)
    ];

    if (this.attore.getFlag(MODULO, "gps")) {
      nodi.push(nodo(game.i18n.localize("CPRX.TracciamentoGps"),
        game.i18n.localize("CPRX.NodoGps"), false));
    }
    // Big IAAA trasmette in continuazione, e non si puo' spegnere: e' un
    // nodo esposto per definizione, non per una scelta di questo modulo.
    if (statoBigIaaa(this.attore)) {
      nodi.push(nodo(APP_ACQUISTABILI.bigiaaa.nome,
        game.i18n.localize("CPRX.NodoTelemetria"), false));
    }
    if (installate.includes("watchbox") && statoWatchbox(this.attore)) {
      nodi.push(nodo(APP_ACQUISTABILI.watchbox.nome,
        game.i18n.localize("CPRX.NodoWatchbox"), false));
    }

    const quando = (voce) => momentoTesto(momento(voce));

    return {
      vistaSentinel: true,
      sentQualita: stato.qualita,
      sentQualitaNome: game.i18n.localize(def.etichetta),
      sentVdRemoto: def.vdRemoto,
      sentVdDiretto: def.vdDiretto,
      sentQualitaScelte: Object.entries(QUALITA_AGENT).map(([chiave, q]) => ({
        chiave,
        etichetta: game.i18n.localize(q.etichetta),
        scelta: chiave === stato.qualita
      })),
      sentNodi: nodi,
      // Il perimetro e' pulito se non c'e' niente di esposto. Non e' un
      // punteggio: e' il conto delle righe rosse qui sopra.
      sentPulito: nodi.every(n => n.sicuro),
      sentEsposti: nodi.filter(n => !n.sicuro).length,
      sentRiavvio: stato.riavvio ? quando(stato.riavvio) : "",
      sentMinuti: SENTINEL_RIAVVIO / 60,
      sentRegistro: [...stato.registro].reverse().slice(0, 8).map(v => ({
        quando: quando(v),
        testo: game.i18n.format("CPRX.SentTiroRiga", { totale: v.totale }),
        buono: v.totale >= def.vdRemoto
      })),
      sentHaRegistro: stato.registro.length > 0
    };
  }

  /**
   * Ziggurat Patch Pro: lo studio dietro la Patch. Non tiene un secondo
   * archivio — bozze a parte, tutto quello che mostra lo legge da Garden.
   * Gli iscritti del prototipo non ci sono: al loro posto ci sono i post e
   * i cuori veri, che sono numeri che al tavolo esistono.
   */
  #contestoPatchpro() {
    const scheda = PATCHPRO_SCHEDE.includes(this.stato.patchScheda)
      ? this.stato.patchScheda
      : "bozze";

    const mio = numeroDi(this.attore);
    const miei = gardenPatch().filter(v => !!mio && v.numero === mio);
    const bozze = bozzePatch(this.attore);

    const quando = (voce) => etichettaQuando(voce);
    const cuoriDi = (v) => (Array.isArray(v.cuori) ? v.cuori.length : 0);
    // Le risposte che contano sono quelle degli altri: rispondersi da soli
    // non e' pubblico.
    const risposteDi = (v) => (Array.isArray(v.commenti) ? v.commenti : [])
      .filter(c => c.numero !== mio);
    const coinvolgimento = (v) => cuoriDi(v) + risposteDi(v).length;

    const cuoriTotali = miei.reduce((somma, v) => somma + cuoriDi(v), 0);
    const risposteTotali = miei.reduce((somma, v) => somma + risposteDi(v).length, 0);
    const media = miei.length ? (cuoriTotali + risposteTotali) / miei.length : 0;

    // Sette giorni, due serie vere: i post che hai pubblicato e le risposte
    // che ti sono arrivate. La colonna piu' alta fa da scala: con due post
    // la prima riempirebbe il grafico e sembrerebbe un record.
    const giorno = 86400000;
    const oggi = oggiGioco();
    const dentro = (voce, inizio) => {
      const ms = momento(voce);
      return ms !== null && ms >= inizio && ms < inizio + giorno;
    };
    const tutteRisposte = miei.flatMap(v => risposteDi(v).map(c => ({ ...c, post: v })));
    const settimana = Array.from({ length: 7 }, (_, i) => {
      const inizio = oggi - (6 - i) * giorno;
      return {
        etichetta: giornoDi(inizio, { weekday: "narrow" }).toUpperCase(),
        oggi: i === 6,
        post: miei.filter(v => dentro(v, inizio)).length,
        risposte: tutteRisposte.filter(c => dentro(c, inizio)).length
      };
    });
    const massimo = Math.max(1, ...settimana.map(g => g.post + g.risposte));

    const anteprima = (testo, n = 90) => {
      const t = String(testo ?? "");
      return t.length > n ? `${t.slice(0, n - 1)}…` : t;
    };
    const pubblicato = (v) => ({
      id: v.id,
      testo: v.testo ?? "",
      quando: quando(v),
      cuori: cuoriDi(v),
      risposte: risposteDi(v).length
    });

    const classifica = [...miei].sort((a, b) => coinvolgimento(b) - coinvolgimento(a)).slice(0, 10);
    const migliore = Math.max(1, ...classifica.map(coinvolgimento));

    const elenchi = {
      bozze: [...bozze].reverse().map(v => ({
        id: v.id,
        testo: v.testo ?? "",
        quando: quando(v),
        caratteri: String(v.testo ?? "").length,
        aperta: this.stato.patchBozza === v.id
      })),
      pubblicate: [...miei].reverse().map(pubblicato),
      top: classifica.map((v, i) => ({
        ...pubblicato(v),
        posto: i + 1,
        testo: anteprima(v.testo),
        punti: coinvolgimento(v),
        pct: Math.round(coinvolgimento(v) / migliore * 100)
      })),
      risposte: [...tutteRisposte]
        .sort((a, b) => (momento(b) ?? b.quando ?? 0) - (momento(a) ?? a.quando ?? 0))
        .slice(0, 30)
        .map(c => ({
          id: c.post.id,
          autore: c.autore || "—",
          handle: handleSocial(c.autore),
          iniziale: iniziali(c.autore || "—"),
          tinta: tintaAvatar(c.autore),
          testo: c.testo ?? "",
          quando: quando(c),
          suPost: anteprima(c.post.testo, 50)
        }))
    };

    // L'editor: vuoto per una bozza nuova, pieno se ne stai riprendendo una.
    const inModifica = bozze.find(v => v.id === this.stato.patchBozza) ?? null;
    const io = identita(this.attore).handle;

    return {
      vistaPatchpro: true,
      patchScheda: scheda,
      patchSchede: PATCHPRO_SCHEDE.map(chiave => ({
        chiave,
        etichetta: game.i18n.localize(`CPRX.Patch${chiave.charAt(0).toUpperCase()}${chiave.slice(1)}`),
        conta: { bozze: bozze.length, pubblicate: miei.length, top: 0, risposte: risposteTotali }[chiave] || "",
        attiva: chiave === scheda
      })),
      patchIo: { nome: io, handle: handleSocial(io), iniziale: iniziali(io), tinta: tintaAvatar(io) },
      patchNumeri: [
        { valore: miei.length, etichetta: game.i18n.localize("CPRX.PatchKpiPost"), icona: "fa-solid fa-feather-pointed" },
        { valore: cuoriTotali, etichetta: game.i18n.localize("CPRX.PatchKpiCuori"), icona: "fa-solid fa-heart" },
        { valore: risposteTotali, etichetta: game.i18n.localize("CPRX.PatchKpiRisposte"), icona: "fa-solid fa-comment" },
        { valore: media.toFixed(1), etichetta: game.i18n.localize("CPRX.PatchKpiMedia"), icona: "fa-solid fa-chart-line" }
      ],
      patchSettimana: settimana.map(g => ({
        ...g,
        // 85 e non 100: sopra la barra piu' alta ci sta la sua cifra.
        altezzaPost: Math.round((g.post / massimo) * 85),
        altezzaRisposte: Math.round((g.risposte / massimo) * 85),
        totale: g.post + g.risposte
      })),
      patchCaratteri: GARDEN_CARATTERI,
      patchTestoEditor: inModifica?.testo ?? "",
      patchInModifica: !!inModifica,
      patchElenco: elenchi[scheda],
      patchVuoto: elenchi[scheda].length === 0,
      patchVuotoTesto: game.i18n.localize(`CPRX.PatchVuoto${scheda.charAt(0).toUpperCase()}${scheda.slice(1)}`),
      patchInBozze: scheda === "bozze",
      patchInPubblicate: scheda === "pubblicate",
      patchInTop: scheda === "top",
      patchInRisposte: scheda === "risposte",
      patchPuoScrivere: this.puoScrivere && !!mio
    };
  }

  /* --- Braindance Player -------------------------------------------- */

  /**
   * Il riproduttore. La libreria e' l'archivio condiviso filtrato sul proprio
   * numero: gli shard che girano per la citta' (`a: "*"`) piu' quelli
   * arrivati a te. Nell'App non c'e' un tasto di scrittura, per la stessa
   * ragione per cui non ce n'e' uno nell'NCPD — cosa c'e' dentro una
   * registrazione non lo decide chi la guarda.
   *
   * I cinque filtri sensoriali stanno sul flag e non fanno di per se' niente:
   * finiscono scritti nella carta in chat, e a quel punto e' il tavolo a
   * decidere cosa vuol dire aver guardato un BD nero a sensi aperti. E' la
   * stessa scelta del tempo morto — etichette, non meccaniche.
   */
  #contestoBraindance() {
    const mio = numeroDi(this.attore);
    const stato = statoBraindance(this.attore);
    const libreria = bdArchivio(mio);

    // Lo shard scelto, con il ripiego sul primo della libreria: aprire il
    // riproduttore su un lettore vuoto quando hai quattro registrazioni in
    // tasca non dice niente a nessuno.
    const corrente = libreria.find(v => v.id === stato.shard) ?? libreria[0] ?? null;
    const genere = corrente ? genereBd(corrente) : null;

    const minuti = (v) => Math.max(1, Math.floor(Number(v?.durata) || 1));
    const durata = (v) => `${minuti(v)}:00`;

    return {
      vistaBraindance: true,
      bdVuota: libreria.length === 0,
      bdHaShard: !!corrente,
      bdPuoScrivere: this.puoScrivere,
      bdTitolo: corrente?.titolo ?? "",
      bdAutore: corrente?.autore ?? "",
      bdMeta: corrente?.meta ?? "",
      bdGenere: genere ? game.i18n.localize(BD_GENERI[genere].etichetta) : "",
      bdGenereChiave: genere,
      bdIllegale: genere === "illegale",
      bdDurata: corrente ? durata(corrente) : "0:00",
      bdOnda: corrente ? ondaBd(corrente.id) : [],
      bdVd: corrente ? vdBd(corrente) : 0,
      bdAvviso: corrente ? game.i18n.localize(BD_GENERI[genere].avviso) : "",
      bdVisto: !!corrente && stato.visti.includes(corrente.id),
      bdFiltri: BD_FILTRI.map(chiave => ({
        chiave,
        etichetta: game.i18n.localize(`CPRX.BdFiltro${chiave.charAt(0).toUpperCase()}${chiave.slice(1)}`),
        acceso: stato.filtri[chiave]
      })),
      bdLibreria: libreria.map(v => ({
        id: v.id,
        titolo: v.titolo || "—",
        autore: v.autore || "",
        meta: [game.i18n.localize(BD_GENERI[genereBd(v)].etichetta),
               `${minuti(v)}′`, v.meta].filter(Boolean).join(" · "),
        genere: genereBd(v),
        corrente: v.id === corrente?.id,
        visto: stato.visti.includes(v.id)
      }))
    };
  }

  /**
   * Big IAAA: da +2 a +3 alle Prove di Archivistica, e i dati di utilizzo
   * alla Ziggurat. La seconda meta' non e' una battuta: e' scritta nel
   * manuale, sta nella schermata, e non si puo' spegnere.
   */
  #contestoBigIaaa() {
    const acceso = statoBigIaaa(this.attore);

    return {
      vistaBigIaaa: true,
      iaaaAcceso: acceso,
      iaaaBonus: acceso ? IAAA_BONUS_GRANDE : IAAA_BONUS_BASE,
      iaaaBase: IAAA_BONUS_BASE,
      iaaaGrande: IAAA_BONUS_GRANDE
    };
  }

  /**
   * Il calendario: che giorno e' nel mondo, cosa c'e' in programma, e cosa
   * fai della settimana.
   *
   * La griglia del mese e' una griglia vera — sette colonne, la settimana
   * che comincia di lunedi' come in Europa — e i giorni che sporgono dal
   * mese sono resi lo stesso, spenti, perche' una griglia con dei buchi si
   * legge peggio di una piena.
   *
   * Il giorno scelto sta in `stato.giorno`, il mese sfogliato in
   * `stato.mese` (uno scarto in mesi da oggi, non una data). La griglia la
   * costruisce `grigliaMese()`: qui si aggiunge solo quello che il
   * calendario non sa da solo — qual e' oggi, qual e' aperto, dove c'e'
   * qualcosa in programma.
   */
  #contestoCalendario() {
    const oggi = istante();
    const chiaveOggi = chiaveGiorno(oggi);
    const scarto = Number(this.stato.mese) || 0;
    const scelto = this.stato.giorno ?? chiaveOggi;

    const conEventi = new Set(calendarioPubblico().map(v => v.giorno));
    const { primo, celle } = grigliaMese(scarto, oggi);

    for (const c of celle) {
      if (c.fuori) continue;
      c.oggi = c.chiave === chiaveOggi;
      c.scelto = c.chiave === scelto;
      c.punto = conEventi.has(c.chiave);
    }

    const dataScelta = daChiaveGiorno(scelto);
    const eventi = calendarioPubblico()
      .filter(v => v.giorno === scelto)
      .map(v => ({ id: v.id, titolo: v.titolo || "—", testo: v.testo ?? "" }));

    // Il prossimo che arriva, da oggi in avanti: un calendario che non dice
    // cosa sta per succedere non serve a niente.
    const prossimi = calendarioPubblico()
      .filter(v => v.giorno >= chiaveOggi)
      .sort((a, b) => a.giorno.localeCompare(b.giorno))
      .slice(0, 4)
      .map(v => ({
        id: v.id,
        titolo: v.titolo || "—",
        quando: formattaData(daChiaveGiorno(v.giorno) ?? oggi,
          { day: "numeric", month: "short" }),
        oggi: v.giorno === chiaveOggi
      }));

    // Le scadenze: quello che ti verra' addebitato, e quando. Non e' un
    // elenco archiviato — si ricava da dove i numeri stanno gia': il canone
    // dalla Casa, l'abbonamento dall'App che ce l'ha. Chi aggiunge una spesa
    // ricorrente la aggiunga qui, non in un secondo registro.
    const casa = statoCasa(this.attore);
    // Il primo del mese che viene. Passa da `istante()` e non da una data
    // costruita a mano: la data del mondo e' il contatore piu' `dataZero`,
    // e un `new Date(worldTime * 1000)` finirebbe nel 1970.
    const primoProssimo = istante(oraMondo() + secondiAlMeseProssimo(oggi));
    const scadenze = [];

    if (casa.totale > 0) {
      scadenze.push({
        chiave: "casa",
        titolo: game.i18n.localize("CPRX.CasaCausale"),
        nota: etichettaCasa(alloggi()[casa.alloggio]),
        quando: formattaData(primoProssimo, { day: "numeric", month: "short" }),
        importo: -casa.totale
      });
    }

    if (appInstallate(this.attore).includes("brainwasher")) {
      scadenze.push({
        chiave: "brainwasher",
        titolo: APP_ACQUISTABILI.brainwasher.nome,
        nota: game.i18n.localize("CPRX.CalMensile"),
        quando: formattaData(primoProssimo, { day: "numeric", month: "short" }),
        importo: -APP_ACQUISTABILI.brainwasher.prezzo
      });
    }

    return {
      vistaCalendario: true,
      etichettaApp: game.i18n.localize("CPRX.AppCalendario"),
      iconaApp: APP.calendario.icona,
      scadenze,
      haScadenze: scadenze.length > 0,

      /* --- oggi --- */
      oggiLungo: formattaData(oggi),
      oggiOra: istante().toLocaleTimeString(game.i18n.lang,
        { hour: "2-digit", minute: "2-digit", timeZone: "UTC" }),
      settimanaNumero: settimanaDellAnno(),

      /* --- la griglia --- */
      intestazioneMese: formattaData(primo, { month: "long", year: "numeric" }).toUpperCase(),
      iniziali: GIORNI_INIZIALI.map(k => game.i18n.localize(k)),
      celle,
      seguente: scarto + 1,
      precedente: scarto - 1,
      tornaOggi: scarto !== 0,

      /* --- il giorno aperto --- */
      giornoScelto: scelto,
      giornoLungo: formattaData(dataScelta ?? oggi, { weekday: "long", day: "numeric", month: "long" }),
      eventi,
      haEventi: eventi.length > 0,
      prossimi,
      haProssimi: prossimi.length > 0,

      /* --- il downtime della settimana --- */
      ...this.#contestoDowntime()
    };
  }

  /**
   * La settimana corrente: cosa hai dichiarato di fare, e cosa ne ha detto
   * il master. Una dichiarazione per settimana — il downtime e' la
   * settimana, non un elenco di cose da fare dentro la settimana — e
   * finche' il master non la chiude resta modificabile.
   */
  #contestoDowntime() {
    const settimana = settimanaDiGioco();
    const voci = downtimeDi(this.attore);
    const questa = voci.find(v => v.settimana === settimana) ?? null;
    const chiuso = questa?.stato === "chiuso";

    const attivita = Object.entries(ATTIVITA).map(([chiave, def]) => ({
      chiave,
      etichetta: game.i18n.localize(def.etichetta),
      icona: def.icona,
      scelta: chiave === (questa?.attivita ?? "riposo")
    }));

    return {
      // Il numero mostrato e' quello dell'anno; `settimana` resta la chiave.
      dtSettimana: settimanaDellAnno(),
      dtModulo: this.stato.dichiara === true && !chiuso,
      dtAttivita: attivita,
      dtVoce: questa ? {
        etichetta: game.i18n.localize(ATTIVITA[questa.attivita]?.etichetta ?? "CPRX.DtAffari"),
        icona: ATTIVITA[questa.attivita]?.icona ?? ATTIVITA.affari.icona,
        nota: questa.nota ?? "",
        chiuso,
        esito: questa.esito ?? ""
      } : null,
      // Chiusa dal master non si tocca piu': l'esito e' scritto.
      dtModificabile: !chiuso,
      // Le settimane passate, per ricordarsi cosa si e' fatto.
      dtStorico: voci
        .filter(v => v.settimana !== settimana)
        .slice(0, 6)
        .map(v => ({
          settimana: etichettaSettimana(v.settimana),
          etichetta: game.i18n.localize(ATTIVITA[v.attivita]?.etichetta ?? "CPRX.DtAffari"),
          icona: ATTIVITA[v.attivita]?.icona ?? ATTIVITA.affari.icona,
          esito: v.esito ?? "",
          chiuso: v.stato === "chiuso"
        })),
      dtHaStorico: voci.some(v => v.settimana !== settimana)
    };
  }

  /**
   * Phone: una sola App, quattro linguette in basso — preferiti, recenti,
   * contatti, tastierino. Su un telefono la rubrica non e' un'applicazione
   * a parte, ed era l'unica ragione per cui qui ce n'erano due.
   *
   * La linguetta sta in `stato.telefonoScheda`, di serie il tastierino:
   * aprire il telefono vuol dire poter comporre un numero.
   *
   * Sopra le quattro linguette ce n'e' una quinta che non e' una linguetta:
   * la **scheda di un contatto**, in `stato.contattoNumero`. Prende tutto
   * lo schermo e nasconde le liste, come su un telefono vero — la barra
   * delle linguette resta, e toccarne una chiude la scheda.
   */
  #contestoTelefono() {
    const scheda = ["preferiti", "recenti", "contatti"].includes(this.stato.telefonoScheda)
      ? this.stato.telefonoScheda
      : "tastierino";

    const apertoContatto = !!this.stato.contattoNumero;

    const base = {
      vistaTelefono: true,
      etichettaApp: game.i18n.localize("CPRX.AppTelefono"),
      iconaApp: APP.telefono.icona,
      telefonoScheda: scheda,
      schedaContatto: apertoContatto,
      schedaTastierino: !apertoContatto && scheda === "tastierino",
      schedaRecenti: !apertoContatto && scheda === "recenti",
      schedaContatti: !apertoContatto && scheda === "contatti",
      schedaPreferiti: !apertoContatto && scheda === "preferiti",
      telefonoSchede: [
        { chiave: "preferiti", icona: "fa-solid fa-star", etichetta: game.i18n.localize("CPRX.TelefonoPreferiti"), attiva: !apertoContatto && scheda === "preferiti" },
        { chiave: "recenti", icona: "fa-solid fa-clock-rotate-left", etichetta: game.i18n.localize("CPRX.Recenti"), attiva: !apertoContatto && scheda === "recenti", conteggio: chiamatePerse(this.attore) },
        { chiave: "contatti", icona: APP.contatti.icona, etichetta: game.i18n.localize("CPRX.AppContatti"), attiva: !apertoContatto && scheda === "contatti" },
        { chiave: "tastierino", icona: "fa-solid fa-grip", etichetta: game.i18n.localize("CPRX.TelefonoTastierino"), attiva: !apertoContatto && scheda === "tastierino" }
      ]
    };

    if (apertoContatto) return { ...base, ...this.#contestoContatto() };
    if (scheda === "recenti") return { ...base, ...this.#contestoRecenti() };
    if (scheda === "contatti" || scheda === "preferiti") {
      return { ...base, ...this.#contestoRubrica(scheda === "preferiti") };
    }

    const composto = this.stato.composto ?? "";

    return {
      ...base,
      composto,
      // La riga sotto il display dice a che punto sei: e' la sola cosa che
      // il telefono sa di un numero mentre lo stai ancora scrivendo.
      numeroInfo: game.i18n.localize(composto
        ? (attorePerNumero(normalizzaNumero(composto))
            ? "CPRX.NumeroRaggiungibile"
            : "CPRX.NumeroInComposizione")
        : "CPRX.ComponiNumero"),
      // Le lettere sotto le cifre: su un tastierino ci sono, e senza si vede
      // subito che non e' un telefono.
      tasti: [
        { cifra: "1", lettere: "" }, { cifra: "2", lettere: "ABC" }, { cifra: "3", lettere: "DEF" },
        { cifra: "4", lettere: "GHI" }, { cifra: "5", lettere: "JKL" }, { cifra: "6", lettere: "MNO" },
        { cifra: "7", lettere: "PQRS" }, { cifra: "8", lettere: "TUV" }, { cifra: "9", lettere: "WXYZ" },
        { cifra: "*", lettere: "" }, { cifra: "0", lettere: "+" }, { cifra: "#", lettere: "" }
      ]
    };
  }

  /** Lo storico: una riga per telefonata, con l'esito e l'ora. */
  #contestoRecenti() {
    const ora = (voce) => oraDi(momento(voce));
    const giorno = (voce) => giornoDi(momento(voce));

    const righe = chiamateRecenti(this.attore).map(r => {
      const coperto = this.#coperto(r.numero, r.anonimo);
      return {
        idChiamata: r.idChiamata,
        numero: r.numero,
        coperto,
        gruppo: r.gruppo,
        nome: r.gruppo
          ? (r.nomeGruppo || nomeGruppoPredefinito(r.membri))
          : (coperto ? etichettaCoperta() : (nomePerNumero(this.attore, r.numero) || r.nome || r.numero)),
        // Coperto vuol dire coperto anche qui: nei recenti il numero non si
        // scrive, e il tasto richiama lo stesso perche' passa da `data-numero`.
        // In un gruppo il numero non ce n'e' uno solo, quindi non se ne
        // scrive nessuno.
        etichettaNumero: (coperto || r.gruppo) ? "" : r.numero,
        esito: r.esito,
        persa: r.esito === "persa",
        icona: r.esito === "persa" ? "fa-solid fa-phone-slash"
          : (r.esito === "fatta" ? "fa-solid fa-phone-arrow-up-right" : "fa-solid fa-phone"),
        quando: `${giorno(r)} · ${ora(r)}`
      };
    });

    return { recenti: righe, haRecenti: righe.length > 0 };
  }

  /**
   * La rubrica dentro Phone: chiama, scrivi, apri la scheda. Con
   * `soloPreferiti` e' la stessa lista filtrata — una linguetta in meno da
   * mantenere, e i preferiti sono contatti, non un'altra cosa.
   */
  #contestoRubrica(soloPreferiti = false) {
    const coperti = numeriCoperti(this.attore);
    const cerca = soloPreferiti ? "" : (this.stato.ricerca ?? "").trim().toLowerCase();

    const rubrica = leggiVoci(this.attore, "contatti")
      .filter(v => !soloPreferiti || v.preferito)
      // La ricerca non guarda il numero: un numero coperto non si scrive,
      // e cercarlo lo farebbe emergere da quale riga resta in elenco.
      .filter(v => !cerca || [v.nome, v.ruolo, v.handle]
        .filter(Boolean).join(" ").toLowerCase().includes(cerca))
      .map(v => {
        const numero = v.numero ? normalizzaNumero(v.numero) : "";
        const coperto = !!numero && coperti.has(numero);
        return {
          id: v.id,
          numero,
          coperto,
          preferito: !!v.preferito,
          chiamabile: !!numero,
          iniziale: iniziali(coperto ? etichettaCoperta() : (v.nome || numero || "—")),
          nome: coperto ? etichettaCoperta() : (v.nome || numero || "—"),
          sotto: coperto ? "" : [numero, v.ruolo, v.handle].filter(Boolean).join(" · ")
        };
      });

    return {
      rubrica,
      haRubrica: rubrica.length > 0,
      mostraRubrica: true,
      soloPreferiti,
      ricerca: cerca ? (this.stato.ricerca ?? "") : "",
      // Due elenchi vuoti diversi: «non hai contatti» e «non ne hai messo
      // nessuno fra i preferiti» non sono lo stesso problema.
      vuotoRubrica: game.i18n.localize(
        soloPreferiti ? "CPRX.NessunPreferito" : "CPRX.NessunContatto")
    };
  }

  /**
   * La scheda di un contatto. Si apre da un numero, non da un identificativo
   * di rubrica: cosi' funziona anche per chi in rubrica non c'e' — e per
   * quello che c'e' si trova la voce e si prendono ruolo, handle e note.
   *
   * La copertura vale qui come ovunque: di un numero coperto non si scrive
   * la cifra, non si offre di salvarlo in rubrica e non si apre in modifica.
   */
  #contestoContatto() {
    const numero = normalizzaNumero(this.stato.contattoNumero ?? "");
    const voce = leggiVoci(this.attore, "contatti")
      .find(v => v.numero && normalizzaNumero(v.numero) === numero) ?? null;

    const coperto = this.#coperto(numero, false);
    const nome = coperto
      ? etichettaCoperta()
      : (voce?.nome || nomePerNumero(this.attore, numero) || numero);

    const ora = (voce) => oraDi(momento(voce));
    const giorno = (voce) => giornoDi(momento(voce));

    const storico = chiamateRecenti(this.attore)
      .filter(r => !r.gruppo && r.numero === numero)
      .slice(0, 6)
      .map(r => ({
        esito: r.esito,
        persa: r.esito === "persa",
        icona: r.esito === "persa" ? "fa-solid fa-phone-slash"
          : (r.esito === "fatta" ? "fa-solid fa-phone-arrow-up-right" : "fa-solid fa-phone"),
        etichetta: game.i18n.localize(ESITO_CHIAMATA[r.esito] ?? ESITO_CHIAMATA.fatta),
        quando: `${giorno(r)} · ${ora(r)}`
      }));

    const righe = [];
    if (!coperto) righe.push({ etichetta: game.i18n.localize("CPRX.CampoNumero"), valore: numero });
    if (voce?.ruolo) righe.push({ etichetta: game.i18n.localize("CPRX.CampoRuolo"), valore: voce.ruolo });
    if (voce?.handle) righe.push({ etichetta: game.i18n.localize("CPRX.CampoHandle"), valore: voce.handle });

    return {
      contatto: {
        numero,
        coperto,
        nome,
        iniziale: iniziali(nome),
        sotto: voce?.ruolo || "",
        note: coperto ? "" : (voce?.note || ""),
        id: voce?.id ?? "",
        inRubrica: !!voce,
        preferito: !!voce?.preferito,
        righe,
        storico,
        haStorico: storico.length > 0
      }
    };
  }

  /* ---------------------------------------------------------------- */
  /* App acquistabili con una funzione                                 */
  /* ---------------------------------------------------------------- */

  #intestazioneApp(chiave) {
    const def = APP_ACQUISTABILI[chiave];
    return {
      etichettaApp: def.nome,
      iconaApp: def.icona,
      produttore: def.produttore,
      descrizione: game.i18n.localize(def.descrizione),
      chiaveApp: chiave
    };
  }

  #contestoGladiator() {
    const sfida = sfidaAperta(this.attore);
    const glad = gladiatoreDi(this.attore);
    const bilancio = arenaBilancio(this.attore);

    // Candidati a gladiatore: gli attori che possiedo, meno me stesso — il
    // gladiatore e' una scheda a parte, non il personaggio che lo pilota.
    const candidati = game.actors
      .filter(a => a.isOwner && a.id !== this.attore.id)
      .map(a => ({ id: a.id, nome: a.name, scelto: a.id === glad?.id }))
      .sort((a, b) => a.nome.localeCompare(b.nome));

    return {
      vistaGladiator: true,
      // Tre passi: il tuo gladiatore, chi sfidi, come. Il secondo usa la
      // stessa scelta dalla rubrica dei soldi.
      glScegli: !glad || !!this.stato.glCambia,
      trasf: glad ? this.#contestoTrasferimento("invia") : null,
      composto: this.stato.composto ?? "",
      posta: this.stato.posta ?? "",
      agentInterno: haAgentInterno(this.attore),

      /* --- la scheda del gladiatore --- */
      gladiatore: glad ? {
        id: glad.id,
        nome: glad.name,
        immagine: glad.img,
        ...schedaArena(glad),
        attore: undefined
      } : null,
      candidati,
      haCandidati: candidati.length > 0,

      /* --- classifica --- */
      bilancio,
      haStorico: bilancio.duelli > 0,
      storico: [...arenaStorico(this.attore)].reverse().slice(0, 6).map(v => ({
        ...v,
        etichettaModo: game.i18n.localize(
          v.modo === "amichevole" ? "CPRX.ArenaAmichevole" : "CPRX.ArenaClassificata"),
        quando: giornoDi(momento(v))
      })),

      sfida: sfida ? {
        ...sfida,
        nome: this.#nomeAltro(sfida, sfida.inArrivo),
        amichevole: sfida.modo === "amichevole",
        etichettaModo: game.i18n.localize(
          sfida.modo === "amichevole" ? "CPRX.ArenaAmichevole" : "CPRX.ArenaClassificata")
      } : null
    };
  }

  /**
   * Un numero e' coperto se lo e' il suo filo, o se la voce che lo porta
   * arriva anonima. Un solo posto da chiamare, cosi' nessuna vista si
   * dimentica un pezzo.
   */
  #coperto(numero, anonimo = false) {
    if (vedoInChiaro()) return false;
    if (anonimo) return true;
    const cercato = normalizzaNumero(numero);
    return !!cercato && numeriCoperti(this.attore).has(cercato);
  }

  /** Il nome dell'altro capo di una voce, coperto se ha nascosto il numero. */
  #nomeAltro(voce, inArrivo) {
    const numero = inArrivo ? voce.da : voce.a;
    if (this.#coperto(numero, inArrivo && !!voce.anonimo)) return etichettaCoperta();
    return nomePerNumero(this.attore, numero) || (inArrivo ? voce.daNome : voce.aNome) || numero;
  }

  #contestoFortify() {
    const stato = statoFortify(this.attore);
    return {
      vistaFortify: true,
      bersaglio: this.stato.bersaglio ?? "",
      marcatura: stato ? {
        bersaglio: stato.bersaglio,
        quando: oraDi(momento(stato))
      } : null
    };
  }

  /**
   * NCPD: l'elenco degli schedati e nient'altro. Lo compila il master dalla
   * sua console, lo consulta chi ha l'App. Niente ricerche, niente foto: se
   * una faccia non e' in elenco, non e' schedata.
   *
   * Qui dentro non si scrive, e non c'e' un ramo per il GM: un Agent e' il
   * telefono di un personaggio, e da un telefono non si mette gente nel
   * casellario della polizia.
   */
  #contestoNcpd() {
    const voci = schedario();
    const aperta = this.stato.scheda
      ? voci.find(v => v.id === this.stato.scheda) ?? null
      : null;

    return {
      vistaNcpd: true,
      vuoto: voci.length === 0,
      voci: voci.map(v => ({
        id: v.id,
        nome: v.nome,
        riga: [v.alias, v.taglia ? `${v.taglia} eb` : ""].filter(Boolean).join(" · ")
      })),
      scheda: aperta ? {
        id: aperta.id ?? "",
        nome: aperta.nome ?? "",
        alias: aperta.alias ?? "",
        taglia: aperta.taglia ?? "",
        mandati: aperta.mandati ?? "",
        precedenti: aperta.precedenti ?? ""
      } : null
    };
  }

  #contestoMedscan() {
    const stato = statoMedscan(this.attore);
    const eddies = trovaEddies(this.attore);
    const abbonato = abbonatoTrauma(this.attore);
    const def = stato ? MEDSCAN_LIVELLI[stato.livello] : null;

    // Due passi: cosa ti serve, per chi. Il secondo compare solo dopo il
    // primo, e il tasto in fondo dice tutta la frase. Prima c'era un campo
    // «per quale Agent» sopra il listino, e un tasto «Collega» su ogni
    // voce: non si capiva che il campo andava riempito prima.
    const scelta = MEDSCAN_LIVELLI[this.stato.medLivello] ? this.stato.medLivello : "";
    const perAltro = this.stato.medPer === "altro";
    const trasf = perAltro ? this.#contestoTrasferimento("invia") : null;
    const defScelta = scelta ? MEDSCAN_LIVELLI[scelta] : null;
    const prezzoScelta = defScelta ? (abbonato ? 0 : defScelta.prezzo) : 0;
    const perChi = perAltro ? (trasf?.scelto?.nome ?? "") : "";

    return {
      vistaMedscan: true,
      composto: this.stato.composto ?? "",
      eddies: eddies.valore,
      eddiesNoti: eddies.valore !== null,
      abbonato,
      livelli: Object.entries(MEDSCAN_LIVELLI).map(([chiave, l]) => ({
        chiave,
        etichetta: game.i18n.localize(l.etichetta),
        usi: game.i18n.localize(l.usi),
        prezzo: abbonato ? 0 : l.prezzo,
        bonus: l.bonus,
        ore: l.ore,
        scelto: chiave === scelta,
        // L'abbonato non paga: il prezzo non puo' fermarlo.
        troppoCaro: !abbonato && eddies.valore !== null && l.prezzo > eddies.valore
      })),
      medScelta: scelta,
      medPerAltro: perAltro,
      trasf,
      // Pronto: un livello, e — se e' per un altro — a chi.
      medPronto: !!scelta && (!perAltro || !!trasf?.scelto),
      medEtichetta: !scelta ? "" : game.i18n.format(
        perAltro ? "CPRX.MedscanCollegaPer" : "CPRX.MedscanCollegaMe", {
          cosa: game.i18n.localize(defScelta.etichetta),
          chi: perChi || "…",
          prezzo: prezzoScelta ? `${prezzoScelta} eb` : game.i18n.localize("CPRX.MedscanGratis")
        }),
      consulto: stato && !stato.scaduto ? {
        etichetta: game.i18n.localize(def?.etichetta ?? "CPRX.MedscanPronto"),
        usi: game.i18n.localize(def?.usi ?? "CPRX.MedscanUsiPronto"),
        bonus: def?.bonus ?? 1,
        per: stato.per ?? "",
        restano: Math.max(0, Math.round((stato.fino - (game.time?.worldTime ?? 0)) / 60))
      } : null
    };
  }

  #contestoZiggurat() {
    const stato = statoZiggurat(this.attore);
    const citta = stato?.citta ?? "";
    const filtro = (this.stato.categoria ?? "").trim();
    const cerca = (this.stato.ricerca ?? "").trim().toLowerCase();

    // Lo sportello mostra la citta' impostata; se non ne hai impostata
    // nessuna, mostra tutto — meglio troppo che niente.
    const tutte = zigguratDb().filter(v => !citta || !v.citta || v.citta === citta);

    const voci = tutte
      .filter(v => !filtro || v.categoria === filtro)
      .filter(v => !cerca || `${v.nome} ${v.zona} ${v.testo}`.toLowerCase().includes(cerca))
      .map(v => ({
        id: v.id,
        nome: v.nome || "—",
        categoria: game.i18n.localize(ZIGGURAT_CATEGORIE[v.categoria] ?? "CPRX.ZigCatServizi"),
        zona: v.zona ?? "",
        testo: v.testo ?? "",
        aperta: v.id === this.stato.scheda
      }));

    return {
      vistaZiggurat: true,
      citta,
      bonus: ZIGGURAT_BONUS,
      attiva: !!stato,
      ricerca: this.stato.ricerca ?? "",
      categorie: Object.entries(ZIGGURAT_CATEGORIE).map(([chiave, etichetta]) => ({
        chiave,
        etichetta: game.i18n.localize(etichetta),
        attiva: chiave === filtro,
        conteggio: tutte.filter(v => v.categoria === chiave).length
      })),
      filtroAttivo: !!filtro,
      voci,
      vuoto: voci.length === 0,
      dbVuoto: tutte.length === 0
    };
  }

  #contestoElenco(def, voci) {
    // Un contatto che tiene il numero coperto non mostra niente: ne' nome,
    // ne' recapito, ne' numero. Resta la riga, e resta il collegamento.
    const coperti = def.contattabile ? numeriCoperti(this.attore) : new Set();
    const cerca = (this.stato.ricerca ?? "").trim().toLowerCase();

    const righe = voci.map(v => {
      // I contatti con un numero si chiamano e si messaggiano dall'elenco.
      const numero = def.contattabile?.(v) ? normalizzaNumero(v.numero) : null;
      const coperto = !!numero && coperti.has(numero);

      return {
        id: v.id,
        titolo: coperto ? etichettaCoperta() : def.titolo(v),
        sottotitolo: coperto ? "" : def.sottotitolo(v),
        // Il corpo per intero, non la scia: una nota si legge dall'elenco,
        // e tre righe dicono molto piu' di sessanta caratteri.
        corpo: coperto ? "" : (v.testo ?? ""),
        quando: v.creato
          ? giornoDi(momento(v), { day: "2-digit", month: "short" }).toUpperCase()
          : "",
        stato: v.stato ?? null,
        daMaster: !!v.daMaster,
        numero,
        coperto
      };
    })
      // La ricerca gira su quello che si vede gia': una riga coperta porta
      // `???` e una stringa vuota, quindi non c'e' niente da far emergere.
      .filter(r => !cerca || `${r.titolo} ${r.sottotitolo}`.toLowerCase().includes(cerca));

    return {
      vistaLista: true,
      etichettaApp: game.i18n.localize(def.etichetta),
      iconaApp: def.icona,
      // Il tasto in fondo dice cosa aggiunge, non «nuova voce»: in Note e'
      // una nota, in rubrica un contatto.
      etichettaNuovo: game.i18n.localize(def.nuovo ?? "CPRX.NuovaVoce"),
      ricerca: this.stato.ricerca ?? "",
      vuoto: righe.length === 0,
      voci: righe
    };
  }

  /**
   * Gli Incarichi. Una scheda per lavoro invece di una riga: committente,
   * descrizione, avanzamento e paga stanno tutti sul lavoro, e in un elenco
   * a righe l'unica cosa che si leggeva era il titolo.
   *
   * L'avanzamento non e' un campo — nessuno lo terrebbe aggiornato: viene
   * dallo stato, che e' l'unica cosa che al tavolo si cambia davvero.
   */
  #contestoLavori(def, voci) {
    const AVANZAMENTO = { proposto: 5, corso: 55, concluso: 100, fallito: 100 };
    const chiusi = this.stato.filtroGig === "chiusi";

    // Prima quelli del master, poi i propri. Un incarico del master non si
    // modifica da qui: lo stato lo cambia lui dalla console, e la riga lo
    // dice — «per tutta la squadra» o «solo per te».
    const delMaster = incarichiPer(this.attore)
      .slice()
      .sort((a, b) => (b.creato ?? 0) - (a.creato ?? 0))
      .map(v => ({ ...v, _master: true }));

    const righe = [...delMaster, ...voci]
      .filter(v => {
        const finito = v.stato === "concluso" || v.stato === "fallito";
        return chiusi ? finito : !finito;
      })
      .map(v => ({
        id: v.id,
        titolo: def.titolo(v),
        committente: v.committente ?? "",
        iniziale: iniziali(v.committente || def.titolo(v)),
        dettagli: v.dettagli ?? "",
        ricompensa: v.ricompensa ? `${v.ricompensa} eb` : "",
        stato: v.stato ?? "proposto",
        etichettaStato: etichettaStatoIncarico(v.stato),
        avanzamento: AVANZAMENTO[v.stato] ?? 5,
        daMaster: !!v.daMaster || !!v._master,
        delMaster: !!v._master,
        etichettaPer: v._master
          ? game.i18n.localize(v.per === "*" ? "CPRX.GigPerSquadra" : "CPRX.GigPerTe")
          : "",
        perSquadra: v._master && v.per === "*"
      }));

    return {
      vistaLavori: true,
      etichettaApp: game.i18n.localize(def.etichetta),
      iconaApp: def.icona,
      vuoto: righe.length === 0,
      lavori: righe,
      filtriGig: [
        { chiave: "aperti", etichetta: game.i18n.localize("CPRX.GigAttivi"), attiva: !chiusi },
        { chiave: "chiusi", etichetta: game.i18n.localize("CPRX.GigCompletati"), attiva: chiusi }
      ]
    };
  }

  #contestoModulo(def, voci) {
    const esistente = this.stato.modifica === "nuovo"
      ? {}
      : voci.find(v => v.id === this.stato.modifica) ?? {};

    return {
      vistaForm: true,
      etichettaApp: game.i18n.localize(def.etichetta),
      nuovo: this.stato.modifica === "nuovo",
      campi: def.campi.map(c => ({
        chiave: c.chiave,
        etichetta: game.i18n.localize(c.etichetta),
        richiesto: !!c.richiesto,
        valore: esistente[c.chiave] ?? c.predefinito ?? "",
        eTesto: c.tipo === "text",
        eNumero: c.tipo === "number",
        eArea: c.tipo === "textarea",
        eSelect: c.tipo === "select",
        eCheck: c.tipo === "check",
        acceso: c.tipo === "check" && !!esistente[c.chiave],
        opzioni: (c.opzioni ?? []).map(o => ({
          valore: o.valore,
          etichetta: game.i18n.localize(o.etichetta),
          selezionato: (esistente[c.chiave] ?? c.predefinito) === o.valore
        }))
      }))
    };
  }

  /** App Store: si compra una volta, poi si installa e disinstalla a piacere. */
  #contestoAppStore() {
    const eddies = trovaEddies(this.attore);
    const possedute = appPossedute(this.attore);
    const installate = appInstallate(this.attore);

    const fascia = ["gratis", "pagamento"].includes(this.stato.fascia)
      ? this.stato.fascia
      : "tutte";
    const cerca = (this.stato.ricerca ?? "").trim().toLowerCase();

    const catalogo = Object.entries(APP_ACQUISTABILI)
      .filter(([, def]) => fascia === "tutte"
        || (fascia === "gratis" ? def.prezzo === 0 : def.prezzo > 0))
      .filter(([, def]) => !cerca
        || `${def.nome} ${def.produttore}`.toLowerCase().includes(cerca))
      .map(([chiave, def]) => ({
        chiave,
        nome: def.nome,
        produttore: def.produttore,
        icona: def.icona,
        prezzo: def.prezzo,
        gratuita: def.prezzo === 0,
        disponibilita: game.i18n.localize(def.disponibilita),
        descrizione: game.i18n.localize(def.descrizione),
        posseduta: possedute.includes(chiave),
        installata: installate.includes(chiave),
        // Un'App di serie sta in catalogo — e' li' che si legge cosa fa —
        // ma non ha tasti: non c'e' niente da comprare e niente da togliere.
        diSerie: !!def.diSerie,
        // Un'App che la mette il master resta in catalogo per la stessa
        // ragione, ma i tasti li vede solo lui.
        soloMaster: !!def.soloMaster && !game.user.isGM,
        troppoCara: eddies.valore !== null && def.prezzo > eddies.valore
      }));

    return {
      vistaAppStore: true,
      etichettaApp: game.i18n.localize("CPRX.AppStore"),
      iconaApp: APP.appstore.icona,
      eddies: eddies.valore,
      eddiesNoti: eddies.valore !== null,
      ricerca: this.stato.ricerca ?? "",
      fasce: [
        { chiave: "tutte", etichetta: game.i18n.localize("CPRX.FiltroTutte"), attiva: fascia === "tutte" },
        { chiave: "gratis", etichetta: game.i18n.localize("CPRX.StoreGratuite"), attiva: fascia === "gratis" },
        { chiave: "pagamento", etichetta: game.i18n.localize("CPRX.StoreAPagamento"), attiva: fascia === "pagamento" }
      ],
      vuoto: catalogo.length === 0,
      catalogo
    };
  }

  #contestoAppInstallata(chiave) {
    const def = APP_ACQUISTABILI[chiave];
    return {
      vistaInstallata: true,
      etichettaApp: def.nome,
      iconaApp: def.icona,
      produttore: def.produttore,
      descrizione: game.i18n.localize(def.descrizione),
      chiaveApp: chiave
    };
  }

  /**
   * Vetrina. Due schermate, non una sola piena di filtri: finche' non hai
   * scelto vedi il banco delle categorie, appena scegli vedi la merce con
   * una briciola in cima per tornare indietro. La ricerca sta sempre in
   * alto e funziona anche senza aver scelto niente — prima bisognava
   * aprire un menu a scomparsa per fare qualunque cosa.
   */
  async #contestoNegozio() {
    const eddies = trovaEddies(this.attore);
    const tutti = await catalogo();
    const cerca = (this.stato.ricerca ?? "").trim().toLowerCase();
    const categoria = this.stato.categoria ?? null;

    const conteggi = new Map();
    for (const a of tutti) conteggi.set(a.tipo, (conteggi.get(a.tipo) ?? 0) + 1);

    const categorie = [...conteggi.keys()].sort((a, b) => {
      const ia = ORDINE_TIPI.indexOf(a), ib = ORDINE_TIPI.indexOf(b);
      return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
    }).map(tipo => ({
      tipo,
      etichetta: etichettaTipo(tipo),
      conteggio: conteggi.get(tipo),
      attiva: categoria === tipo
    }));

    let articoli = categoria
      ? tutti.filter(a => a.tipo === categoria)
      : (cerca ? tutti : []);

    // Sottocategorie: si sceglie l'asse che divide meglio la categoria aperta.
    let sottocategorie = [];
    let campoSotto = null;

    if (categoria) {
      campoSotto = assePerCategoria(categoria, articoli);

      if (campoSotto) {
        const gruppi = new Map();
        for (const a of articoli) {
          const v = a.sotto?.[campoSotto];
          if (v) gruppi.set(v, (gruppi.get(v) ?? 0) + 1);
        }
        sottocategorie = [...gruppi.entries()]
          .sort((a, b) => a[0].localeCompare(b[0]))
          .map(([valore, conteggio]) => ({
            valore,
            etichetta: leggibile(valore),
            conteggio,
            attiva: this.stato.sotto === valore
          }));
      }
    }

    if (campoSotto && this.stato.sotto) {
      articoli = articoli.filter(a => a.sotto?.[campoSotto] === this.stato.sotto);
    }

    if (cerca) articoli = articoli.filter(a => a.nome.toLowerCase().includes(cerca));
    if (this.stato.soloAbbordabili && eddies.valore !== null) {
      articoli = articoli.filter(a => a.prezzo !== null && a.prezzo <= eddies.valore);
    }

    articoli = articoli.slice().sort((a, b) => (a.prezzo ?? Infinity) - (b.prezzo ?? Infinity));

    const totale = articoli.length;
    const limite = 80;

    return {
      vistaNegozio: true,
      etichettaApp: game.i18n.localize("CPRX.AppNegozio"),
      iconaApp: APP.negozio.icona,
      categorie,
      sottocategorie,
      haSotto: sottocategorie.length > 0,
      categoriaAperta: categoria ? etichettaTipo(categoria) : null,
      // Due schermate: il banco delle categorie, oppure la merce.
      alBanco: !categoria && !cerca,
      sottoAperta: this.stato.sotto ? leggibile(this.stato.sotto) : null,
      ricerca: this.stato.ricerca ?? "",
      soloAbbordabili: !!this.stato.soloAbbordabili,
      eddies: eddies.valore,
      eddiesNoti: eddies.valore !== null,
      quantiMostrati: Math.min(totale, limite),
      totale,
      articoli: articoli.slice(0, limite).map(a => ({
        ...a,
        etichettaTipo: etichettaTipo(a.tipo),
        prezzoTesto: a.prezzo === null ? "—" : `${a.prezzo} eb`,
        troppoCaro: eddies.valore !== null && a.prezzo !== null && a.prezzo > eddies.valore,
        acquistabile: a.prezzo !== null
      })),
      troncato: totale > limite,
      vuoto: totale === 0 && (!!categoria || !!cerca)
    };
  }

  #contestoImpostazioni() {
    const temaAttuale = game.settings.get(MODULO, "tema");
    return {
      vistaImpostazioni: true,
      temi: Object.entries(TEMI).map(([chiave, etichetta]) => ({
        chiave,
        etichetta: game.i18n.localize(etichetta),
        attivo: chiave === temaAttuale
      })),
      accento: game.settings.get(MODULO, "accento") ?? "",
      handle: this.attore.getFlag(MODULO, "handle") ?? "",
      nomeVero: this.attore.getFlag(MODULO, "nomeVero") ?? "",
      // Due caselle e un interruttore: l'Agent ti chiama con l'una o con
      // l'altra. Non c'e' piu' un terzo nome da inventare.
      salutoHandle: salutoCon(this.attore) === "handle",
      numero: numeroDi(this.attore),
      // La scheda d'identita' in cima: chi sei e su che linea, come sul
      // telefono vero. Non e' un dato nuovo — e' quello che gia' si legge
      // sparso fra il quadro e la pagina di sistema, messo dove si va a
      // cercarlo.
      iniziale: iniziali(this.appellativo),
      identitaNome: this.appellativo,
      identitaRiga: `${this.#modelloAgent()} · ${numeroDi(this.attore)}`,
      agentInterno: !!this.attore.getFlag(MODULO, "agentInterno"),
      gps: !!this.attore.getFlag(MODULO, "gps"),

      // Lo sfondo. La prima tessera e' «nessuno»: senza, l'unico modo di
      // tornare al fondo del tema sarebbe non averne mai scelto uno.
      sfondoScelto: sfondoDi(this.attore),
      sfondoNome: SFONDI.find(s => s.chiave === sfondoDi(this.attore))?.etichetta
        ?? game.i18n.localize("CPRX.SfondoNessuno"),
      sfondi: [
        {
          chiave: "",
          etichetta: game.i18n.localize("CPRX.SfondoNessuno"),
          url: "",
          scelto: sfondoDi(this.attore) === ""
        },
        ...SFONDI.map(s => ({
          chiave: s.chiave,
          etichetta: s.etichetta,
          url: percorsoSfondo(s.chiave),
          scelto: s.chiave === sfondoDi(this.attore)
        }))
      ]
    };
  }

  /* ---------------------------------------------------------------- */
  /* Presentazione                                                     */
  /* ---------------------------------------------------------------- */

  /**
   * Il ridisegno che arriva **da fuori**: il postino che archivia, un altro
   * che ti scrive, l'orologio che avanza, il master che tocca la scheda.
   *
   * Un ridisegno ricostruisce il DOM, quindi senza questo quello che stavi
   * scrivendo spariva appena qualcun altro mandava un messaggio. Qui i campi
   * si fotografano prima e si rimettono dopo, se la schermata e' la stessa.
   *
   * I ridisegni delle tue azioni restano `render()` e **non** conservano
   * niente, di proposito: dopo «invia» il campo deve tornare vuoto, e
   * conservarlo rimetterebbe sotto le dita il messaggio appena mandato.
   */
  aggiorna() {
    if (!this.rendered) return;
    this._conservaCampi = true;
    return this.render();
  }

  async _preRender(context, options) {
    await super._preRender?.(context, options);
    this._campiSalvati = null;
    if (!this._conservaCampi) return;
    this._conservaCampi = false;
    if (!this.element) return;

    const valori = {};
    for (const campo of this.element.querySelectorAll("input[name], textarea[name]")) {
      if (CAMPI_NON_CONSERVATI.has(campo.type)) continue;
      if (!(campo.name in valori)) valori[campo.name] = campo.value;
    }
    const attivo = document.activeElement;
    const fuoco = attivo?.name && this.element.contains(attivo)
      ? { nome: attivo.name, inizio: attivo.selectionStart, fine: attivo.selectionEnd }
      : null;
    this._campiSalvati = { chiave: this._chiaveVista, valori, fuoco };
  }

  /** Rimette i campi fotografati da `_preRender`, solo sulla stessa schermata. */
  #rimettiCampi() {
    const salvati = this._campiSalvati;
    this._campiSalvati = null;
    if (!salvati || salvati.chiave !== this._chiaveVista) return;

    for (const [nome, valore] of Object.entries(salvati.valori)) {
      const campo = this.element.querySelector(`[name="${CSS.escape(nome)}"]`);
      if (!campo || CAMPI_NON_CONSERVATI.has(campo.type)) continue;
      campo.value = valore;
    }
    if (salvati.fuoco) {
      const campo = this.element.querySelector(`[name="${CSS.escape(salvati.fuoco.nome)}"]`);
      if (campo) {
        campo.focus({ preventScroll: true });
        try { campo.setSelectionRange(salvati.fuoco.inizio, salvati.fuoco.fine); } catch { /* non e' un campo di testo */ }
      }
    }
  }

  _onRender(context, options) {
    super._onRender?.(context, options);
    this.#applicaTema();

    // La schermata e' la navigazione piu' la pagina della home: se resta la
    // stessa, i campi fotografati prima del ridisegno tornano al loro posto.
    this._chiaveVista = JSON.stringify([this.stato, this._pagina ?? 0]);
    this.#rimettiCampi();
    this.#gestisciStriscia(context.banner);

    if (!this._avviato) {
      this._avviato = true;
      this.element.classList.add("in-avvio");
      window.setTimeout(() => this.element?.classList.remove("in-avvio"), 800);
    }

    this.#avviaOrologio();
    this.#avviaRoach();
    this.#agganciaTrascinamento();

    // ZPost: scegliere dalla rubrica riempie il campo del numero, senza
    // ridisegnare — un `render()` qui butterebbe via oggetto e testo. Una
    // tendina si ascolta al cambio: le azioni di ApplicationV2 sono clic.
    this.element.querySelector('select[name="zpostRubrica"]')
      ?.addEventListener("change", (evento) => {
        const campo = this.element.querySelector('[name="composto"]');
        if (campo) campo.value = evento.currentTarget.value ?? "";
      });

    // Soldi, passo «quanto»: scrivere l'importo aggiorna la frase del tasto
    // — «Invia 340 eb a Rogue» — senza ridisegnare, che toglierebbe il
    // fuoco dal campo a ogni cifra.
    const campoImporto = this.element.querySelector("[data-trasf-importo]");
    campoImporto?.addEventListener("input", () => this.#scriviImporto(campoImporto.value));

    // Garden e Patch Pro: il contatore dei caratteri si aggiorna scrivendo
    // sul DOM, non ridisegnando — un render a ogni lettera toglie il fuoco.
    for (const campo of this.element.querySelectorAll("[data-conta-caratteri]")) {
      const chiave = campo.dataset.contaCaratteri;
      const contatore = this.element.querySelector(`[data-contatore="${chiave}"]`);
      const massimo = Number(campo.getAttribute("maxlength")) || GARDEN_CARATTERI;
      const aggiorna = () => {
        const restano = massimo - campo.value.length;
        if (contatore) {
          contatore.textContent = String(restano);
          contatore.classList.toggle("poco", restano <= 20);
          contatore.style.setProperty("--pieno", `${Math.min(100, campo.value.length / massimo * 100)}%`);
        }
        for (const tasto of this.element.querySelectorAll(`[data-serve-testo="${chiave}"]`)) {
          tasto.disabled = !campo.value.trim();
        }
      };
      campo.addEventListener("input", aggiorna);
      aggiorna();
    }

    // La creazione di un elfo tiene il conto mentre scegli, scrivendo sul
    // DOM: un ridisegno a ogni tendina riporterebbe tutto ai valori di serie.
    // La regola e' la stessa del salvataggio, `eloValidaCreazione()`.
    const creaElfo = this.element.querySelector("[data-elo-crea]");
    if (creaElfo) {
      const aggiorna = () => {
        const valore = (nome) => Number.parseInt(creaElfo.querySelector(`[name="${nome}"]`)?.value, 10) || 0;
        const pietra = !!creaElfo.querySelector('[name="eloPietra"]')?.checked;
        const magia = creaElfo.querySelector('[name="eloAbil-magia"]');
        if (magia) {
          magia.disabled = !pietra;
          if (!pietra) magia.value = "0";
        }
        const stat = Object.fromEntries(ELO_STAT.map(k => [k, valore(`eloStat-${k}`)]));
        const abilita = Object.fromEntries(ELO_ABILITA.map(a => [a.chiave, valore(`eloAbil-${a.chiave}`)]));
        const esito = eloValidaCreazione({ stat, abilita, pietra });
        const scrivi = (chiave, usati, totale, giusto) => {
          const elemento = creaElfo.querySelector(`[data-elo-conta="${chiave}"]`);
          if (!elemento) return;
          elemento.textContent = `${usati} / ${totale}`;
          elemento.classList.toggle("giusto", giusto);
          elemento.classList.toggle("troppo", usati > totale);
        };
        scrivi("stat", esito.puntiStat, ELO_CREAZIONE.puntiStat, esito.puntiStat === ELO_CREAZIONE.puntiStat);
        scrivi("abilita", esito.puntiAbilita, ELO_CREAZIONE.puntiAbilita, esito.puntiAbilita === ELO_CREAZIONE.puntiAbilita);
        const pf = creaElfo.querySelector("[data-elo-pf]");
        if (pf) pf.textContent = String(eloPf(stat).max);
        const nome = creaElfo.querySelector('[name="eloNome"]')?.value.trim();
        for (const tasto of creaElfo.querySelectorAll('[data-action="eloCrea"]')) tasto.disabled = !esito.ok || !nome;
      };
      creaElfo.addEventListener("change", aggiorna);
      creaElfo.addEventListener("input", aggiorna);
      aggiorna();
    }

    // Salendo di Rango dal 4 in poi, le abilita' normali si scelgono a due a
    // due: il tasto si accende con due spunte, e una terza non si mette.
    const dueAbilita = this.element.querySelector("[data-elo-due]");
    if (dueAbilita) {
      const aggiorna = () => {
        const spuntate = dueAbilita.querySelectorAll('[name="eloDue"]:checked').length;
        for (const casella of dueAbilita.querySelectorAll('[name="eloDue"]')) {
          casella.disabled = !casella.checked && spuntate >= 2;
        }
        for (const tasto of dueAbilita.querySelectorAll('[data-action="eloSali"]')) tasto.disabled = spuntate !== 2;
      };
      dueAbilita.addEventListener("change", aggiorna);
      aggiorna();
    }

    // Scorrimento conservato: dopo un acquisto la lista deve restare dov'era.
    // Sulla home scorre la pagina attiva, non il contenitore che le tiene
    // affiancate — quello si muove in orizzontale e non scorre mai.
    const schermo = this.element.querySelector(".agent-pagina.attiva")
      ?? this.element.querySelector(".agent-schermo");
    if (schermo) {
      schermo.scrollTop = this._scorrimento ?? 0;
      schermo.addEventListener("scroll", () => { this._scorrimento = schermo.scrollTop; });
    }

    // Le frecce cambiano pagina solo mentre la home e' aperta: dentro un'App
    // non devono fare niente, nemmeno un ridisegno a vuoto.
    if (context.vistaHome) this.#agganciaScorrimentoPagine();
    else this.#staccaTasti();

    const ricerca = this.element.querySelector('[name="ricerca"]');
    if (ricerca) {
      ricerca.addEventListener("keydown", (evento) => {
        if (evento.key !== "Enter") return;
        evento.preventDefault();
        this.stato.ricerca = ricerca.value;
        this._scorrimento = 0;
        this.render();
      });
    }

    // Filo dei messaggi: Invio manda, Maiusc+Invio va a capo, e il filo si
    // apre gia' in fondo, sull'ultimo messaggio arrivato.
    const testo = this.element.querySelector('[name="testo"]');
    if (testo && context.vistaConversazione) {
      testo.addEventListener("keydown", (evento) => {
        if (evento.key !== "Enter" || evento.shiftKey) return;
        evento.preventDefault();
        Agent.#onInviaSms.call(this);
      });
      if (schermo) {
        schermo.scrollTop = schermo.scrollHeight;
        this._scorrimento = schermo.scrollTop;
      }
    }

    // Il cronometro serve anche alla striscia del secondo piano: li' la
    // chiamata e' aperta per definizione, quindi `inCorso` e' vero.
    this.#avviaCronometro(
      context.vistaChiamata ? context.chiamata
        : (context.chiamataBarra ? { inCorso: true, rispostaQuando: chiamataCorrente(this.attore)?.rispostaQuando, scadeFra: 0 } : null));
  }

  _onClose(options) {
    this.#fermaOrologio();
    this.#fermaCronometro();
    this.#fermaRoach();
    this.#staccaTasti();
    this.#staccaTrascinamento();
    this._avviato = false;
    // Chiudere la finestra e' mettere via il telefono: si riblocca.
    this._sbloccato = false;
    window.clearTimeout(this._timerStriscia);
    this._timerStriscia = null;
    super._onClose?.(options);
  }

  /**
   * Senza cornice, il manico lo fa la targhetta. Il movimento si scrive con
   * `setPosition()`, che funziona anche a finestra senza cornice, e gli
   * ascoltatori stanno su `window` — quindi vanno staccati, altrimenti
   * restano appesi come quelli delle frecce (trappola 19).
   *
   * Il tasto di chiusura sta dentro la targhetta e non deve trascinare: un
   * `closest("button")` lo esclude.
   */
  #agganciaTrascinamento() {
    this.#staccaTrascinamento();

    const manico = this.element?.querySelector("[data-manico]");
    if (!manico) return;

    const parti = (evento) => {
      if (evento.button !== 0 || evento.target.closest("button")) return;
      evento.preventDefault();
      this.bringToFront();

      const inizio = {
        x: evento.clientX,
        y: evento.clientY,
        left: this.position.left,
        top: this.position.top
      };

      const muovi = (e) => this.setPosition({
        left: inizio.left + (e.clientX - inizio.x),
        top: inizio.top + (e.clientY - inizio.y)
      });

      const molla = () => {
        window.removeEventListener("pointermove", muovi);
        window.removeEventListener("pointerup", molla);
      };

      window.addEventListener("pointermove", muovi);
      window.addEventListener("pointerup", molla);
    };

    // Cliccare in un punto qualunque del telefono lo porta davanti: senza
    // cornice non lo fa piu' Foundry.
    const davanti = () => this.bringToFront();

    manico.addEventListener("pointerdown", parti);
    this.element.addEventListener("pointerdown", davanti);

    this._staccaTrascinamento = () => {
      manico.removeEventListener("pointerdown", parti);
      this.element?.removeEventListener("pointerdown", davanti);
    };
  }

  #staccaTrascinamento() {
    this._staccaTrascinamento?.();
    this._staccaTrascinamento = null;
  }

  /**
   * La home scorre di lato: frecce da tastiera e trascinamento.
   *
   * Durante il trascinamento la trasformazione si scrive direttamente sul
   * nodo, senza ridisegnare: un render per movimento del dito rileggerebbe
   * tutto il filo, e comunque perderebbe il gesto a meta'. Il ridisegno
   * arriva una volta sola, quando si lascia.
   */
  #agganciaScorrimentoPagine() {
    const pista = this.element.querySelector("[data-pista]");
    if (!pista) return;

    const passo = 100 / PAGINE_HOME;
    const posa = (px) => {
      pista.style.transition = px === null ? "" : "none";
      pista.style.transform = px === null
        ? `translateX(-${this._pagina * passo}%)`
        : `translateX(calc(-${this._pagina * passo}% + ${px}px))`;
    };

    let x0 = 0, y0 = 0, asse = null, dx = 0, preso = false;

    pista.addEventListener("pointerdown", (e) => {
      // Solo il tasto sinistro, e mai partendo da un comando: il tocco su
      // un'icona deve restare un clic.
      if (e.button !== 0 || e.target.closest("button, input, textarea, select, a")) return;
      x0 = e.clientX; y0 = e.clientY; asse = null; dx = 0; preso = true;
      try { pista.setPointerCapture(e.pointerId); } catch (errore) { /* senza cattura va uguale */ }
    });

    pista.addEventListener("pointermove", (e) => {
      if (!preso) return;
      const ddx = e.clientX - x0;
      const ddy = e.clientY - y0;

      // Finche' non e' chiaro se il gesto e' orizzontale o verticale non si
      // muove niente: altrimenti si ruba lo scorrimento dell'elenco.
      if (!asse && (Math.abs(ddx) > 6 || Math.abs(ddy) > 6)) {
        asse = Math.abs(ddx) > Math.abs(ddy) ? "x" : "y";
      }
      if (asse !== "x") return;

      // Ai due capi il trascinamento fa resistenza invece di staccarsi.
      const capo = (this._pagina === 0 && ddx > 0) || (this._pagina === PAGINE_HOME - 1 && ddx < 0);
      dx = capo ? ddx * 0.28 : ddx;
      posa(dx);
    });

    const lascia = () => {
      if (!preso) return;
      preso = false;
      const scelta = dx < -60 ? this._pagina + 1 : (dx > 60 ? this._pagina - 1 : this._pagina);
      posa(null);
      dx = 0;
      this.#vaiPagina(scelta);
    };

    pista.addEventListener("pointerup", lascia);
    pista.addEventListener("pointercancel", lascia);

    this.#staccaTasti();
    this._tasti = (e) => {
      if (ui.activeWindow !== this) return;
      if (e.target?.closest?.("input, textarea, select")) return;
      if (e.key === "ArrowRight") this.#vaiPagina(this._pagina + 1);
      else if (e.key === "ArrowLeft") this.#vaiPagina(this._pagina - 1);
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", this._tasti);
  }

  #staccaTasti() {
    if (this._tasti) window.removeEventListener("keydown", this._tasti);
    this._tasti = null;
  }

  /**
   * Durante una chiamata il secondo scorre nel DOM, senza ridisegnare: un
   * render al secondo rileggerebbe tutto il registro dei messaggi. Uno
   * squillo, invece, si spegne da solo, quindi basta un ridisegno a scadenza.
   */
  #avviaCronometro(chiamata) {
    this.#fermaCronometro();
    if (!chiamata) return;

    if (chiamata.inCorso && chiamata.rispostaQuando) {
      // I punti da scrivere sono due — la schermata di chiamata e la
      // striscia del secondo piano — e non ci sono mai tutti e due insieme.
      // `querySelectorAll` come per gli orologi: con `querySelector` la
      // striscia resterebbe ferma sul primo valore.
      const scrivi = () => {
        const campi = this.element?.querySelectorAll("[data-durata]");
        if (!campi?.length) return;
        const secondi = Math.floor((Date.now() - chiamata.rispostaQuando) / 1000);
        const testo =
          `${String(Math.floor(secondi / 60)).padStart(2, "0")}:${String(secondi % 60).padStart(2, "0")}`;
        for (const campo of campi) campo.textContent = testo;
      };
      scrivi();
      this._cronometro = window.setInterval(scrivi, 1000);
      return;
    }

    if (chiamata.scadeFra > 0) {
      this._cronometro = window.setTimeout(() => this.aggiorna(), chiamata.scadeFra + 250);
    }
  }

  #fermaCronometro() {
    if (this._cronometro) {
      window.clearInterval(this._cronometro);
      window.clearTimeout(this._cronometro);
    }
    this._cronometro = null;
  }

  #applicaTema() {
    applicaTemaA(this.element);
  }

  /**
   * Gli orologi sono due — quello della barra di stato e quello grande del
   * quadro — e vanno scritti tutti e due: con `querySelector` il secondo
   * restava fermo su `--:--` per sempre.
   */
  #avviaOrologio() {
    this.#fermaOrologio();
    const scrivi = () => {
      const campi = this.element?.querySelectorAll("[data-orologio]");
      if (!campi?.length) return;
      // L'ora del gioco, non quella del monitor: se il master non fa
      // avanzare il tempo, l'orologio resta fermo, ed e' giusto cosi'.
      const ora = istante();
      const testo =
        `${String(ora.getUTCHours()).padStart(2, "0")}:${String(ora.getUTCMinutes()).padStart(2, "0")}`;
      for (const campo of campi) campo.textContent = testo;
    };
    scrivi();
    this._orologio = window.setInterval(scrivi, 15000);
  }

  #fermaOrologio() {
    if (this._orologio) window.clearInterval(this._orologio);
    this._orologio = null;
  }

  /* ---------------------------------------------------------------- */
  /* Navigazione                                                       */
  /* ---------------------------------------------------------------- */

  #vai(app, extra = {}) {
    this.stato = { app, modifica: null, ...extra };
    this._scorrimento = 0;
    this._compositore = false;
    this.render();
  }

  // `data-scheda` porta dritto a una linguetta di Phone: serve alle notifiche
  // delle chiamate perse e alle tessere del dock.
  static #onApriApp(event, target) {
    const extra = target.dataset.scheda ? { telefonoScheda: target.dataset.scheda } : {};
    // Una notifica di posta apre la mail, non la casella.
    if (target.dataset.email) extra.email = target.dataset.email;
    this.#vai(target.dataset.app, extra);
    if (extra.telefonoScheda === "recenti") this.#segnaChiamateViste();
    if (extra.email) segnaPostaLetta(this.attore, extra.email);
  }

  static #onHome() { this.#vai(null); }

  static #onTelefonoScheda(event, target) {
    this.stato.telefonoScheda = target.dataset.scheda;
    // Toccare una linguetta chiude la scheda di un contatto: la scheda sta
    // *sopra* le liste, non accanto, e restare aperti su un contatto mentre
    // in fondo si accende «recenti» non vorrebbe dire niente.
    this.stato.contattoNumero = null;
    this._scorrimento = 0;
    if (this.stato.telefonoScheda === "recenti") this.#segnaChiamateViste();
    this.render();
  }

  /** La scheda di un contatto: si apre da un numero, e da qualunque lista. */
  /** Le tre pillole dell'App Store: tutte, gratuite, a pagamento. */
  static #onFasciaStore(event, target) {
    this.stato = { ...this.stato, fascia: target.dataset.fascia };
    this._scorrimento = 0;
    this.render();
  }

  /** Le tre pillole sopra i movimenti: tutti, solo entrate, solo uscite. */
  static #onFiltroBanca(event, target) {
    this.stato = { ...this.stato, filtroBanca: target.dataset.filtro };
    this._scorrimento = 0;
    this.render();
  }

  /**
   * I quattro tasti sotto la carta. Ognuno apre un pannello e nessuno e'
   * finto: mandare, chiedere, le richieste che ti sono arrivate, e quello
   * che ti verra' addebitato il primo del mese. Premuto due volte richiude
   * — sono interruttori, non pagine.
   *
   * Prima il terzo era «Carta», che mostrava intestatario, numero e seriale
   * gia' scritti altrove, e il quarto «Componi», che apriva il tastierino
   * del telefono: due tasti che in una banca non volevano dire niente.
   */
  static #onBancaPannello(event, target) {
    const quale = target.dataset.pannello;
    this.stato = {
      ...this.stato,
      bancaModulo: this.stato.bancaModulo === quale ? "" : quale,
      bersaglio: "",
      importo: 0,
      causale: "",
      richiestaId: null,
      richiestaDa: null
    };
    this.render();
  }

  /**
   * «Paga» su una richiesta: si apre il bonifico gia' compilato — a chi,
   * quanto e perche' — e resta da confermare. Funziona dalla Banca e dalla
   * bolla del messaggio, che porta lo stesso tasto.
   */
  static #onBancaPagaRichiesta(event, target) {
    const voce = richiesteAperte(this.attore).find(v => v.idVoce === target.dataset.richiesta);
    if (!voce) return;
    this.#vai("banca", {
      bancaModulo: "invia",
      bersaglio: normalizzaNumero(voce.da),
      importo: Math.floor(Number(voce.richiesta.importo)),
      causale: String(voce.richiesta.causale ?? ""),
      richiestaId: voce.idVoce,
      richiestaDa: normalizzaNumero(voce.da)
    });
  }

  /** «Ignora»: la richiesta esce dall'elenco. Non parte niente. */
  static async #onBancaIgnoraRichiesta(event, target) {
    if (!this.puoScrivere) return;
    await chiudiRichiesta(this.attore, target.dataset.richiesta);
    this.render();
  }

  /** Le richieste aperte, pronte per il pannello e per il tasto. */
  #contestoRichieste() {
    const coperti = numeriCoperti(this.attore);
    const aperte = richiesteAperte(this.attore);
    return {
      conta: aperte.length,
      vuoto: aperte.length === 0,
      righe: aperte.slice(0, 20).map(v => {
        const numero = normalizzaNumero(v.da);
        const nome = (coperti.has(numero) || v.anonimo)
          ? etichettaCoperta()
          : (nomePerNumero(this.attore, numero) || v.daNome || numero);
        return {
          id: v.idVoce,
          nome,
          iniziale: iniziali(nome),
          importo: Math.floor(Number(v.richiesta.importo)),
          causale: v.richiesta.causale || game.i18n.localize("CPRX.BancaSenzaCausale"),
          quando: etichettaQuando(v)
        };
      })
    };
  }

  /**
   * Il pannello delle scadenze: cosa parte il primo del mese, quando, e se
   * ci stai dentro. I conti sono quelli di `scadenzeDelMese()`.
   */
  #contestoScadenze(eddies) {
    const sc = scadenzeDelMese(this.attore);
    const casa = statoCasa(this.attore);
    const ora = istante();
    const primo = Date.UTC(ora.getUTCFullYear(), ora.getUTCMonth() + 1, 1);
    const giorni = Math.max(1, Math.ceil(secondiAlMeseProssimo(ora) / 86400));

    const righe = sc.voci.map(v => {
      if (v.chiave === "casa") {
        return {
          nome: game.i18n.localize("CPRX.ScadCasa"),
          sotto: v.gratis
            ? game.i18n.localize("CPRX.ScadPagaAzienda")
            : `${etichettaCasa(alloggi()[casa.alloggio])} · ${etichettaCasa(vitti()[casa.vitto])}`,
          importo: v.importo,
          gratis: v.importo === 0,
          app: "casa"
        };
      }
      if (v.chiave === "elflines") {
        return {
          nome: game.i18n.localize("CPRX.ScadElflines"),
          sotto: v.incluso ? game.i18n.localize("CPRX.ScadIncluso") : game.i18n.localize("CPRX.ScadAbbonamento"),
          importo: v.importo,
          gratis: v.importo === 0,
          app: "elflines"
        };
      }
      return {
        nome: v.nome,
        sotto: game.i18n.localize("CPRX.ScadAbbonamento"),
        importo: v.importo,
        gratis: false,
        app: v.chiave.slice(4)
      };
    });

    const saldo = eddies.valore;
    const dopo = saldo === null ? null : saldo - sc.totale;
    return {
      data: giornoDi(primo, { day: "numeric", month: "long", year: "numeric" }),
      giorni,
      domani: giorni === 1,
      righe,
      totale: sc.totale,
      dopo,
      manca: dopo !== null && dopo < 0 ? -dopo : 0,
      arretrati: sc.arretrati,
      arretratoImporto: sc.arretratoImporto,
      // Chi non e' nel tavolo del master non lo tocca nessuno, e
      // `mesiAuto` spento vuol dire che il mese lo riscuote il master.
      auto: game.settings.get(MODULO, "mesiAuto") !== false,
      nelTavolo: elencoGiocatori().some(a => a.id === this.attore.id)
    };
  }

  /**
   * «Richiedi»: non muove soldi, manda un messaggio. E' l'unico modo
   * onesto — chiedere dei soldi a qualcuno non e' una transazione, e'
   * una richiesta, e chi la riceve decide.
   */
  static async #onBancaRichiedi() {
    if (!this.puoScrivere) return;

    const quanto = this.#importoScritto();
    const numero = this.stato.bersaglio ?? "";
    const causale = (this.element.querySelector('[name="causale"]')?.value ?? "").trim();

    if (!Number.isFinite(quanto) || quanto <= 0) {
      ui.notifications.warn(game.i18n.localize("CPRX.BancaImportoNonValido"));
      return;
    }

    const rotta = await this.#rotta(numero);
    if (!rotta) return;

    await invia({
      tipo: TIPO.SMS,
      da: rotta.mio,
      a: rotta.altro,
      daAttore: this.attore,
      aAttore: rotta.attoreAltro,
      aMaster: !!rotta.aMaster,
      testo: game.i18n.format("CPRX.BancaRichiestaTesto", {
        quanto,
        causale: causale || game.i18n.localize("CPRX.BancaSenzaCausale")
      }),
      richiesta: { importo: quanto, causale }
    });

    this.stato = { ...this.stato, bancaModulo: "", bersaglio: "", importo: 0 };
    ui.notifications.info(game.i18n.format("CPRX.BancaRichiestaMandata", { quanto }));
    this.render();
  }

  /** Le due pillole sopra gli incarichi: aperti, o gia' chiusi. */
  static #onFiltroGig(event, target) {
    this.stato = { ...this.stato, filtroGig: target.dataset.filtro };
    this._scorrimento = 0;
    this.render();
  }

  /** Le due pillole sopra l'elenco dei messaggi: tutte, o solo le nuove. */
  static #onFiltroMsg(event, target) {
    this.stato = { ...this.stato, filtroMsg: target.dataset.filtro };
    this._scorrimento = 0;
    this.render();
  }

  /** Il tasto in fondo ai messaggi: apre e chiude il campo del numero nuovo. */
  static #onCompositore() {
    this._compositore = !this._compositore;
    this.render();
  }

  /**
   * Lo sfondo. Sta sull'attore e non nelle impostazioni client: il tema e'
   * il gusto di chi ha il monitor davanti, lo sfondo e' il telefono di un
   * personaggio — e due personaggi dello stesso giocatore ne hanno due.
   */
  static async #onSfondo(event, target) {
    if (!this.puoScrivere) return;
    await this.attore.setFlag(MODULO, "sfondo", target.dataset.sfondo ?? "");
    this.render();
  }

  static #onApriContatto(event, target) {
    const numero = normalizzaNumero(target.dataset.numero ?? "");
    if (!numero) return;
    this.stato = { ...this.stato, app: "telefono", contattoNumero: numero };
    this._scorrimento = 0;
    this.render();
  }

  static #onChiudiContatto() {
    this.stato = { ...this.stato, contattoNumero: null };
    this._scorrimento = 0;
    this.render();
  }

  /**
   * La stella. Vale solo su chi e' gia' in rubrica: un preferito e' un
   * contatto marcato, non una seconda lista con dentro dei numeri.
   */
  static async #onPreferito(event, target) {
    if (!this.attore?.isOwner) return;

    const numero = normalizzaNumero(target.dataset.numero ?? "");
    const voci = leggiVoci(this.attore, "contatti");
    const voce = voci.find(v => v.numero && normalizzaNumero(v.numero) === numero);
    if (!voce) return;

    await scriviVoci(this.attore, "contatti",
      voci.map(v => (v === voce ? { ...v, preferito: !v.preferito } : v)));
    this.render();
  }

  /** Aprire i recenti spegne il pallino delle perse. */
  async #segnaChiamateViste() {
    if (!this.attore?.isOwner) return;
    await this.attore.setFlag(MODULO, "chiamateViste", Date.now());
  }

  /** L'impronta. Il blocco torna da solo alla chiusura della finestra. */
  static #onSblocca() {
    this._sbloccato = true;
    this.element?.classList.add("in-sblocco");
    window.setTimeout(() => this.element?.classList.remove("in-sblocco"), 420);
    this.render();
  }

  /**
   * Rimettere il telefono in tasca senza chiudere la finestra. Riporta
   * anche alla prima pagina: riaprendolo si riparte dal quadro, come su un
   * telefono vero.
   */
  static #onBlocca() {
    this._sbloccato = false;
    this._pagina = 0;
    this.stato = { ...this.stato, app: null };
    this.render();
  }

  /** I pallini e le frecce: la home scorre, non cambia vista. */
  static #onPagina(event, target) { this.#vaiPagina(Number(target.dataset.pagina)); }

  #vaiPagina(indice) {
    const p = Math.min(PAGINE_HOME - 1, Math.max(0, Number.isFinite(indice) ? indice : 0));
    if (p === this._pagina) return;
    this._pagina = p;
    this._scorrimento = 0;
    this.render();
  }

  // `data-app` apre il modulo di un'altra App: serve alla rubrica, che vive
  // dentro Phone e non ha un elenco suo da cui partire.
  static #onNuovo(event, target) {
    if (!this.puoScrivere) return;
    const app = target?.dataset?.app;
    if (app && app !== this.stato.app) this.stato = { app, modifica: "nuovo" };
    else this.stato.modifica = "nuovo";
    this.render();
  }

  /**
   * Il modulo mostra i campi per esteso, numero compreso: un contatto coperto
   * — quelli salvati prima che la copertura tenesse — non si apre.
   */
  static #onModifica(event, target) {
    const app = target.dataset.app || this.stato.app;
    const voce = leggiVoci(this.attore, app).find(v => v.id === target.dataset.id);
    if (app === "contatti" && this.#coperto(voce?.numero)) {
      ui.notifications.warn(game.i18n.localize("CPRX.ContattoCoperto"));
      return;
    }

    if (app !== this.stato.app) this.stato = { app, modifica: target.dataset.id };
    else this.stato.modifica = target.dataset.id;
    this.render();
  }

  static #onAnnulla() {
    if (this.#tornaDentro()) return;
    this.stato.modifica = null;
    this.render();
  }

  /**
   * Chiudere il modulo di un'App che vive dentro un'altra riporta li', non a
   * un elenco che non esiste: la rubrica sta dentro Phone.
   */
  #tornaDentro() {
    const dentro = APP[this.stato.app]?.dentro;
    if (!dentro) return false;
    this.#vai(dentro, { telefonoScheda: "contatti" });
    return true;
  }

  /* ---------------------------------------------------------------- */
  /* Vetrina                                                           */
  /* ---------------------------------------------------------------- */

  /**
   * Un `data-tipo` vuoto e' il tasto "torna al banco": svuota anche la
   * ricerca, altrimenti resteresti in vetrina senza capire perche'.
   */
  static #onScegliCategoria(event, target) {
    const tipo = target.dataset.tipo || "";
    if (!tipo) {
      this.stato.categoria = null;
      this.stato.sotto = null;
      this.stato.ricerca = "";
    } else {
      this.stato.categoria = this.stato.categoria === tipo ? null : tipo;
      this.stato.sotto = null;
    }
    this._scorrimento = 0;
    this.render();
  }

  static #onScegliSotto(event, target) {
    const valore = target.dataset.sotto || "";
    this.stato.sotto = (!valore || this.stato.sotto === valore) ? null : valore;
    this._scorrimento = 0;
    this.render();
  }

  static #onCerca() {
    const campo = this.element.querySelector('[name="ricerca"]');
    this.stato.ricerca = campo?.value ?? "";
    this._scorrimento = 0;
    this.render();
  }

  static #onAbbordabili(event, target) {
    // Due pillole, non un interruttore: `data-tutti` e' quella che spegne.
    this.stato.soloAbbordabili = !target.dataset.tutti;
    this.render();
  }

  /**
   * Acquisto di un oggetto. Soldi e oggetto non sono un'operazione atomica:
   * se la creazione fallisce, i soldi tornano indietro.
   */
  static async #onCompra(event, target) {
    if (!this.puoScrivere) return;

    const documento = await fromUuid(target.dataset.uuid);
    if (!documento) {
      ui.notifications.error(game.i18n.localize("CPRX.OggettoIntrovabile"));
      return;
    }

    const prezzo = prezzoDi(documento) ?? 0;
    const eddies = trovaEddies(this.attore);

    if (eddies.valore === null) {
      ui.notifications.error(game.i18n.localize("CPRX.EddiesNonTrovati"));
      return;
    }
    if (prezzo > eddies.valore) {
      ui.notifications.warn(game.i18n.localize("CPRX.SoldiInsufficienti"));
      return;
    }

    const conferma = await Agent.#chiediConferma(
      game.i18n.localize("CPRX.ConfermaAcquistoTitolo"),
      game.i18n.format("CPRX.ConfermaAcquistoTesto", {
        oggetto: documento.name, prezzo, residuo: eddies.valore - prezzo
      })
    );
    if (!conferma) return;

    if (!(await paga(this.attore, prezzo, documento.name))) {
      ui.notifications.error(game.i18n.localize("CPRX.EddiesNonScrivibili"));
      return;
    }

    try {
      await this.attore.createEmbeddedDocuments("Item", [documento.toObject()]);
    } catch (errore) {
      // `accredita` col segno piu': `paga()` il segno lo mette lei, e con
      // `paga(-prezzo)` il "rimborso" addebitava il prezzo una seconda volta.
      await accredita(this.attore, prezzo, game.i18n.format("CPRX.Rimborso", { oggetto: documento.name }));
      console.error("cprx-agent | acquisto fallito, soldi restituiti:", errore);
      ui.notifications.error(game.i18n.localize("CPRX.AcquistoFallito"));
      return;
    }

    if (prezzo > 0) {
      await segnaMovimento(this.attore, {
        id: foundry.utils.randomID(),
        quando: Date.now(), mondo: oraMondo(),
        importo: -prezzo,
        causale: documento.name,
        controparte: game.i18n.localize("CPRX.AppNegozio")
      });
    }

    ui.notifications.info(game.i18n.format("CPRX.Acquistato", { oggetto: documento.name }));
    this.render();
  }

  /* ---------------------------------------------------------------- */
  /* App Store                                                         */
  /* ---------------------------------------------------------------- */

  static async #onCompraApp(event, target) {
    if (!this.puoScrivere) return;

    const chiave = target.dataset.chiave;
    const def = APP_ACQUISTABILI[chiave];
    if (!def) return;

    // Un'App fornita dall'azienda la scarica il datore di lavoro, e al
    // tavolo il datore di lavoro e' il master. Il tasto non c'e' nemmeno,
    // ma da macro ci si arriva.
    if (def.soloMaster && !game.user.isGM) {
      ui.notifications.warn(game.i18n.localize("CPRX.StoreSoloMaster"));
      return;
    }

    const possedute = appPossedute(this.attore);
    if (possedute.includes(chiave)) {
      ui.notifications.info(game.i18n.localize("CPRX.AppGiaPosseduta"));
      return;
    }

    const eddies = trovaEddies(this.attore);
    if (eddies.valore === null) {
      ui.notifications.error(game.i18n.localize("CPRX.EddiesNonTrovati"));
      return;
    }
    if (def.prezzo > eddies.valore) {
      ui.notifications.warn(game.i18n.localize("CPRX.SoldiInsufficienti"));
      return;
    }

    const conferma = await Agent.#chiediConferma(
      game.i18n.localize("CPRX.ConfermaAcquistoTitolo"),
      game.i18n.format("CPRX.ConfermaAcquistoTesto", {
        oggetto: def.nome, prezzo: def.prezzo, residuo: eddies.valore - def.prezzo
      })
    );
    if (!conferma) return;

    if (!(await paga(this.attore, def.prezzo, def.nome))) {
      ui.notifications.error(game.i18n.localize("CPRX.EddiesNonScrivibili"));
      return;
    }

    if (def.prezzo > 0) {
      await segnaMovimento(this.attore, {
        id: foundry.utils.randomID(),
        quando: Date.now(), mondo: oraMondo(),
        importo: -def.prezzo,
        causale: def.nome,
        controparte: def.produttore ?? game.i18n.localize("CPRX.AppStore")
      });
    }

    // Comprata una volta: resta di proprieta' anche se poi la disinstalli.
    await this.attore.setFlag(MODULO, "appPossedute", [...possedute, chiave]);
    await this.attore.setFlag(MODULO, "appInstallate",
      [...new Set([...appInstallate(this.attore), chiave])]);

    ui.notifications.info(game.i18n.format("CPRX.Acquistato", { oggetto: def.nome }));
    this.render();
  }

  static async #onInstallaApp(event, target) {
    if (!this.puoScrivere) return;
    const chiave = target.dataset.chiave;
    if (!appPossedute(this.attore).includes(chiave)) return;

    // Un'App a canone si riattiva pagando il mese: altrimenti la si toglie il
    // giorno prima del rinnovo e la si rimette il giorno dopo, gratis.
    const def = APP_ACQUISTABILI[chiave];
    if (def?.mensile && def.prezzo > 0 && !game.user.isGM) {
      const eddies = trovaEddies(this.attore);
      if (eddies.valore === null || eddies.valore < def.prezzo) {
        ui.notifications.warn(game.i18n.localize("CPRX.SoldiInsufficienti"));
        return;
      }
      const conferma = await Agent.#chiediConferma(
        game.i18n.localize("CPRX.ConfermaAcquistoTitolo"),
        game.i18n.format("CPRX.ConfermaAcquistoTesto", {
          oggetto: def.nome, prezzo: def.prezzo, residuo: eddies.valore - def.prezzo
        })
      );
      if (!conferma) return;

      const causale = game.i18n.format("CPRX.AbbonamentoCausale", { app: def.nome });
      if (!(await paga(this.attore, def.prezzo, causale))) {
        ui.notifications.error(game.i18n.localize("CPRX.EddiesNonScrivibili"));
        return;
      }
      await segnaMovimento(this.attore, {
        id: foundry.utils.randomID(),
        quando: Date.now(), mondo: oraMondo(),
        importo: -def.prezzo,
        causale,
        controparte: def.produttore ?? ""
      });
    }

    await this.attore.setFlag(MODULO, "appInstallate",
      [...new Set([...appInstallate(this.attore), chiave])]);
    this.render();
  }

  static async #onDisinstallaApp(event, target) {
    if (!this.puoScrivere) return;
    const chiave = target.dataset.chiave;
    // Un'App di serie non si toglie: il tasto non c'e', ma da macro ci si
    // arriva comunque, e il flag ripulito non cambierebbe niente.
    if (APP_DI_SERIE.includes(chiave)) return;
    // E quella che mette il datore di lavoro non se la toglie il dipendente.
    if (APP_ACQUISTABILI[chiave]?.soloMaster && !game.user.isGM) return;

    await this.attore.setFlag(MODULO, "appInstallate",
      appInstallate(this.attore).filter(c => c !== chiave));

    if (this.stato.app === chiave) this.#vai(null);
    else this.render();
  }

  /* ---------------------------------------------------------------- */
  /* Rete: messaggi e chiamate                                         */
  /* ---------------------------------------------------------------- */

  /**
   * Controlli comuni a tutto cio' che esce dall'Agent: chi scrive, da quale
   * numero, verso quale numero. Restituisce null e avvisa se qualcosa manca.
   */
  async #rotta(numeroAltro) {
    if (!this.puoScrivere) return null;

    const mio = await assegnaNumero(this.attore);
    if (!mio) return null;

    const altro = normalizzaNumero(numeroAltro);
    if (!altro) {
      ui.notifications.warn(game.i18n.localize("CPRX.NumeroNonValido"));
      return null;
    }
    if (altro === mio) {
      ui.notifications.warn(game.i18n.localize("CPRX.NumeroTuo"));
      return null;
    }

    // Il numero libero del master non ha una scheda dietro: la sua posta la
    // archivia il postino nell'impostazione di mondo, non su un attore.
    if (identitaPerNumero(altro)) {
      return { mio, altro, attoreAltro: null, aMaster: true };
    }

    const attoreAltro = attorePerNumero(altro);
    if (!attoreAltro) {
      ui.notifications.warn(game.i18n.format("CPRX.NumeroInesistente", { numero: altro }));
      return null;
    }

    return { mio, altro, attoreAltro };
  }

  static async #onApriConversazione(event, target) {
    const grezzo = target.dataset.numero || "";

    // Un gruppo si indirizza con la sua chiave, che numero non e' e da
    // normalizzare non c'e' niente.
    if (eChiaveGruppo(grezzo)) {
      this.stato = { app: "messaggi", modifica: null, conversazione: grezzo };
      this._scorrimento = 0;
      await segnaLetta(this.attore, grezzo);
      this.render();
      return;
    }

    const digitato = this.element.querySelector('[name="composto"]')?.value;
    const numero = normalizzaNumero(grezzo || digitato || "");
    if (!numero) {
      ui.notifications.warn(game.i18n.localize("CPRX.NumeroNonValido"));
      return;
    }

    this.stato = { app: "messaggi", modifica: null, conversazione: numero };
    this._scorrimento = 0;
    await segnaLetta(this.attore, numero);
    this.render();
  }

  static async #onInviaSms() {
    const campo = this.element.querySelector('[name="testo"]');
    const testo = (campo?.value ?? "").trim();
    if (!testo) return;

    if (eChiaveGruppo(this.stato.conversazione)) {
      if (!(await this.#scriviAlGruppo(this.stato.conversazione, testo))) return;
      campo.value = "";
      this.render();
      return;
    }

    const rotta = await this.#rotta(this.stato.conversazione);
    if (!rotta) return;

    campo.value = "";
    await invia({
      tipo: TIPO.SMS,
      testo,
      da: rotta.mio,
      a: rotta.altro,
      daAttore: this.attore,
      aAttore: rotta.attoreAltro,
      aMaster: !!rotta.aMaster
    });
    this.render();
  }

  /* ---------------------------------------------------------------- */
  /* Gruppi                                                            */
  /* ---------------------------------------------------------------- */

  /**
   * Una busta sola per tutto il gruppo: il postino ne scrive una copia sulla
   * scheda di ognuno. Mandare N buste separate avrebbe fatto N fili, che e'
   * l'altra cosa — quella la fa il master con «manda a ognuno».
   */
  async #scriviAlGruppo(chiave, testo) {
    if (!this.puoScrivere) return false;

    const conversazione = conversazioni(this.attore).find(c => c.chiave === chiave);
    if (!conversazione?.gruppo) return false;

    const mio = await assegnaNumero(this.attore);
    if (!mio) return false;

    return spedisciAlGruppo({
      idGruppo: conversazione.idGruppo,
      nomeGruppo: conversazione.nomeGruppo,
      membri: conversazione.membri,
      testo,
      da: mio,
      daAttore: this.attore
    });
  }

  static #onGruppoNuovo() {
    if (!this.puoScrivere) return;
    this.stato = { app: "messaggi", modifica: null, conversazione: null, nuovoGruppo: true };
    this._scorrimento = 0;
    this.render();
  }

  static #onGruppoAnnulla() {
    this.stato = { app: "messaggi", modifica: null, conversazione: null };
    this._scorrimento = 0;
    this.render();
  }

  /**
   * Crea il gruppo e ci manda dentro la prima riga. Le due cose stanno
   * insieme perche' un gruppo senza messaggi non esiste: non c'e' nessun
   * registro dei gruppi, ci sono le voci che li nominano.
   */
  static async #onGruppoCrea() {
    if (!this.puoScrivere) return;

    const nome = (this.element.querySelector('[name="gruppoNome"]')?.value ?? "").trim();
    const testo = (this.element.querySelector('[name="gruppoTesto"]')?.value ?? "").trim();
    if (!testo) {
      ui.notifications.warn(game.i18n.localize("CPRX.GruppoSenzaTesto"));
      return;
    }

    const mio = await assegnaNumero(this.attore);
    if (!mio) return;

    const scelti = [...this.element.querySelectorAll('[name^="gruppoM-"]')]
      .filter(c => c.checked)
      .map(c => normalizzaNumero(c.name.slice("gruppoM-".length)));

    const sciolti = (this.element.querySelector('[name="gruppoNumeri"]')?.value ?? "")
      .split(/[,;\s]+/)
      .map(n => normalizzaNumero(n))
      .filter(Boolean);

    const altri = [...new Set([...scelti, ...sciolti])].filter(n => n && n !== mio);
    if (altri.length < 2) {
      ui.notifications.warn(game.i18n.localize("CPRX.GruppoPochiMembri"));
      return;
    }

    // Verso qualcuno di questi nascondo il numero: nel gruppo si vedrebbe.
    const nascosti = altri.filter(n => nascondoCon(this.attore, n));
    if (nascosti.length) {
      ui.notifications.warn(game.i18n.localize("CPRX.GruppoNienteCoperti"));
      return;
    }

    const idGruppo = foundry.utils.randomID();
    const fatto = await spedisciAlGruppo({
      idGruppo,
      nomeGruppo: nome,
      membri: [mio, ...altri],
      testo,
      da: mio,
      daAttore: this.attore
    });
    if (!fatto) return;

    this.stato = { app: "messaggi", modifica: null, conversazione: chiaveGruppo(idGruppo) };
    this._scorrimento = 0;
    this.render();
  }

  /**
   * Uscire da un gruppo e' mandare una riga con l'elenco accorciato: da li'
   * in poi le voci nuove non ti nominano piu' e non ti arrivano. Quelle
   * vecchie restano sulla tua scheda, come in un telefono vero — per
   * toglierle c'e' «cancella chat».
   */
  static async #onGruppoEsci() {
    if (!this.puoScrivere) return;

    const chiave = this.stato.conversazione;
    const conversazione = conversazioni(this.attore).find(c => c.chiave === chiave);
    if (!conversazione?.gruppo) return;

    const conferma = await Agent.#chiediConferma(
      game.i18n.localize("CPRX.GruppoEsci"),
      game.i18n.localize("CPRX.GruppoEsciTesto")
    );
    if (!conferma) return;

    const mio = numeroDi(this.attore);
    const restano = conversazione.membri.filter(n => n !== mio);

    await spedisciAlGruppo({
      idGruppo: conversazione.idGruppo,
      nomeGruppo: conversazione.nomeGruppo,
      membri: restano,
      testo: game.i18n.format("CPRX.GruppoUscito", { nome: identita(this.attore).handle }),
      da: mio,
      daAttore: this.attore
    });

    this.#vai("messaggi");
  }

  /**
   * Tastierino: le cifre si accumulano in `composto`, senza toccare i flag.
   * Si rilegge sempre il campo prima, altrimenti un numero scritto a mano
   * verrebbe cancellato dal primo tasto premuto.
   */
  static #onCifra(event, target) {
    const attuale = this.element.querySelector('[name="composto"]')?.value ?? this.stato.composto ?? "";
    this.stato.composto = `${attuale}${target.dataset.cifra}`.slice(0, 12);
    this.render();
  }

  static #onCancellaCifra() {
    const attuale = this.element.querySelector('[name="composto"]')?.value ?? this.stato.composto ?? "";
    this.stato.composto = attuale.slice(0, -1);
    this.render();
  }

  static async #onChiama(event, target) {
    const digitato = this.element.querySelector('[name="composto"]')?.value;
    const rotta = await this.#rotta(target.dataset.numero ?? digitato ?? this.stato.composto ?? "");
    if (!rotta) return;

    await spedisciChiamata({
      idChiamata: foundry.utils.randomID(),
      stato: "squilla",
      membri: [rotta.mio, rotta.altro],
      da: rotta.mio,
      daAttore: this.attore
    });

    this.stato.composto = "";
    this._chiamataSfondo = null;
    this.render();
  }

  /** Chiama tutti quelli di una chat di gruppo, in un colpo solo. */
  static async #onGruppoChiama() {
    if (!this.puoScrivere) return;

    const conversazione = conversazioni(this.attore)
      .find(c => c.chiave === this.stato.conversazione);
    if (!conversazione?.gruppo) return;

    const mio = await assegnaNumero(this.attore);
    if (!mio) return;

    const fatto = await spedisciChiamata({
      idChiamata: foundry.utils.randomID(),
      stato: "squilla",
      membri: conversazione.membri,
      da: mio,
      daAttore: this.attore,
      idGruppo: conversazione.idGruppo,
      nomeGruppo: conversazione.nomeGruppo
    });
    if (!fatto) {
      ui.notifications.warn(game.i18n.localize("CPRX.GruppoPochiMembri"));
      return;
    }

    this._chiamataSfondo = null;
    this.render();
  }

  static async #onRispondiChiamata() {
    const chiamata = chiamataCorrente(this.attore);
    if (!chiamata?.inArrivo) return;

    const mio = await assegnaNumero(this.attore);
    if (!mio) return;

    await spedisciChiamata({
      idChiamata: chiamata.idChiamata,
      stato: "risposta",
      membri: chiamata.membri,
      da: mio,
      daAttore: this.attore,
      idGruppo: chiamata.idGruppo,
      nomeGruppo: chiamata.nomeGruppo
    });
    this._chiamataSfondo = null;
    this.render();
  }

  /**
   * Riaggancia, rifiuta o annulla: dipende da dove sta la chiamata. In un
   * gruppo chiude **solo per me** — gli altri restano in linea, e la
   * chiamata finisce quando non ne resta nessuno.
   */
  static async #onChiudiChiamata() {
    const chiamata = chiamataCorrente(this.attore);
    if (!chiamata) return;

    const mio = await assegnaNumero(this.attore);
    if (!mio) return;

    const secondi = chiamata.rispostaQuando
      ? Math.round((Date.now() - chiamata.rispostaQuando) / 1000)
      : 0;

    await spedisciChiamata({
      idChiamata: chiamata.idChiamata,
      stato: chiamata.mioStato === "squilla"
        ? (chiamata.inArrivo ? "rifiuto" : "persa")
        : "chiusa",
      membri: chiamata.membri,
      da: mio,
      daAttore: this.attore,
      idGruppo: chiamata.idGruppo,
      nomeGruppo: chiamata.nomeGruppo,
      durata: `${String(Math.floor(secondi / 60)).padStart(2, "0")}:${String(secondi % 60).padStart(2, "0")}`
    });

    this._chiamataSfondo = null;
    this.stato.chiamataAggiungi = false;
    this.render();
  }

  /* --- chiamate: aggiungere gente e mandarle in secondo piano --- */

  static #onChiamataAggiungi() {
    this.stato.chiamataAggiungi = !this.stato.chiamataAggiungi;
    this.render();
  }

  /**
   * Aggiunge qualcuno a una chiamata gia' aperta: parte una voce con
   * l'elenco dei membri allargato, e da li' in poi e' quello che vale.
   */
  static async #onChiamataInvita() {
    const chiamata = chiamataCorrente(this.attore);
    if (!chiamata) return;

    const mio = await assegnaNumero(this.attore);
    if (!mio) return;

    const spuntati = [...this.element.querySelectorAll('[name^="invita-"]')]
      .filter(c => c.checked)
      .map(c => normalizzaNumero(c.name.slice("invita-".length)));

    const scritti = (this.element.querySelector('[name="invitaNumeri"]')?.value ?? "")
      .split(/[,;\s]+/)
      .map(n => normalizzaNumero(n))
      .filter(Boolean);

    const nuovi = [...new Set([...spuntati, ...scritti])]
      .filter(n => n && !chiamata.membri.includes(n));

    if (!nuovi.length) {
      ui.notifications.warn(game.i18n.localize("CPRX.ChiamataNessunInvitato"));
      return;
    }

    // Chi nasconde il numero verso qualcuno non se lo puo' portare in
    // chiamata di gruppo: li' dentro il numero si vede, come nei gruppi.
    if (nuovi.some(n => nascondoCon(this.attore, n))) {
      ui.notifications.warn(game.i18n.localize("CPRX.GruppoNienteCoperti"));
      return;
    }

    await spedisciChiamata({
      idChiamata: chiamata.idChiamata,
      stato: "squilla",
      membri: [...chiamata.membri, ...nuovi],
      da: mio,
      daAttore: this.attore,
      idGruppo: chiamata.idGruppo,
      nomeGruppo: chiamata.nomeGruppo
    });

    this.stato.chiamataAggiungi = false;
    this.render();
  }

  /**
   * La chiamata va in secondo piano: resta aperta, ma il telefono torna
   * usabile. Sta sull'istanza e non in `stato` perche' `#vai()` azzera
   * `stato`, e girare fra le App non deve far ripartire la schermata a
   * schermo intero.
   *
   * Ci va **solo una chiamata a cui hai gia' risposto**: uno squillo in
   * arrivo prende sempre lo schermo, come su un telefono.
   */
  static #onChiamataSfondo() {
    const chiamata = chiamataCorrente(this.attore);
    if (!chiamata?.connesso) return;

    this._chiamataSfondo = chiamata.idChiamata;
    this.stato.chiamataAggiungi = false;
    this.render();
  }

  static #onChiamataApri() {
    this._chiamataSfondo = null;
    this.render();
  }

  /* ---------------------------------------------------------------- */
  /* Banca                                                             */
  /* ---------------------------------------------------------------- */

  /**
   * Bonifico da giocatore a giocatore. Il mittente possiede la propria
   * scheda e si addebita da solo; l'accredito sulla scheda dell'altro non
   * puo' scriverlo lui, quindi viaggia come ordine di servizio e lo applica
   * il client eletto — la stessa strada di MedScan.
   *
   * L'addebito viene prima: se fallisce non parte niente. Il buco possibile
   * e' quello gia' noto degli acquisti — soldi tolti e messaggio mai
   * partito — e Foundry non ha transazioni per chiuderlo.
   */
  static async #onBancaInvia() {
    await this.#eseguiTrasferimento("banca");
  }


  /**
   * Alloggio e vitto si premono, non si salvano: sono pillole, e una pillola
   * che chiede conferma non e' una pillola. La stessa strada dei temi.
   */
  static async #onCasaScegli(event, target) {
    if (!this.puoScrivere || eCorporativo(this.attore)) return;

    const campo = target.dataset.campo;
    const valore = target.dataset.valore;
    const tabella = campo === "alloggio" ? alloggi() : vitti();
    if (!["alloggio", "vitto"].includes(campo) || !tabella[valore]) return;

    const attuale = this.attore.getFlag(MODULO, "casa") ?? {};
    await this.attore.setFlag(MODULO, "casa", { ...attuale, [campo]: valore });
    this.render();
  }

  /**
   * Paga il mese di tasca propria. La strada e' quella della Banca —
   * `accredita()` col segno meno piu' la riga nel registro — perche' i soldi
   * sono quelli della scheda e il registro e' uno solo.
   *
   * Se c'e' un arretrato, si salda quello: chi deve un mese non sta pagando
   * in anticipo il prossimo.
   */
  /**
   * Propone di costruire o potenziare una miglioria. La proposta sta sulla
   * scheda di chi la fa — e' l'unica cosa che un giocatore puo' scrivere —
   * e la vede tutto il tavolo; il master la approva dalla console.
   */
  static async #onQgProponi(event, target) {
    if (!this.puoScrivere) return;
    const chiave = target.dataset.chiave;
    const tipo = target.dataset.tipo === "potenzia" ? "potenzia" : "compra";
    const qg = statoQg();
    if (!qg.attivo) return;

    // La prova a secco: una proposta che il master non potrebbe approvare
    // non parte, e il giocatore sa subito perche'.
    const prova = opQg(qg, { azione: tipo, chiave });
    if (prova.errore) {
      ui.notifications.warn(game.i18n.localize(`CPRX.QgErrore_${prova.errore}`));
      return;
    }
    if (proposteQg().some(p => p.chiave === chiave && p.tipo === tipo)) return;

    const attuali = this.attore.getFlag(MODULO, "qgProposte") ?? [];
    if (attuali.length >= QG_PROPOSTE_MASSIME) {
      ui.notifications.warn(game.i18n.localize("CPRX.QgTroppeProposte"));
      return;
    }
    await this.attore.setFlag(MODULO, "qgProposte", [...attuali, {
      id: foundry.utils.randomID(), chiave, tipo, quando: Date.now(), mondo: oraMondo()
    }]);
    ui.notifications.info(game.i18n.localize("CPRX.QgPropostaInviata"));
    this.render();
  }

  static async #onQgRitira(event, target) {
    if (!this.puoScrivere) return;
    const attuali = this.attore.getFlag(MODULO, "qgProposte") ?? [];
    await this.attore.setFlag(MODULO, "qgProposte", attuali.filter(p => p.id !== target.dataset.id));
    this.render();
  }

  /** Vivere nel QG: e' cio' che fa valere la Riduzione dell'Affitto. */
  static async #onQgNelQg() {
    if (!this.puoScrivere) return;
    const attuale = this.attore.getFlag(MODULO, "casa") ?? {};
    await this.attore.setFlag(MODULO, "casa", { ...attuale, nelQg: !attuale.nelQg });
    this.render();
  }

  static async #onCasaPaga() {
    if (!this.puoScrivere) return;

    const stato = statoCasa(this.attore);
    if (stato.corporativo || stato.totale <= 0) return;

    const eddies = trovaEddies(this.attore);
    if ((eddies.valore ?? 0) < stato.totale) {
      ui.notifications.warn(game.i18n.localize("CPRX.SoldiInsufficienti"));
      return;
    }

    if (!await accredita(this.attore, -stato.totale, game.i18n.localize("CPRX.CasaCausale"))) return;

    await segnaMovimento(this.attore, {
      id: foundry.utils.randomID(),
      quando: Date.now(), mondo: oraMondo(),
      importo: -stato.totale,
      causale: game.i18n.localize("CPRX.CasaCausale"),
      controparte: game.i18n.localize("CPRX.CasaPadrone")
    });

    const attuale = this.attore.getFlag(MODULO, "casa") ?? {};
    await this.attore.setFlag(MODULO, "casa", {
      ...attuale,
      arretrati: Math.max(0, (Number(attuale.arretrati) || 0) - 1),
      ultimoPagamento: Date.now(),
      ultimoPagamentoMondo: oraMondo()
    });

    ui.notifications.info(game.i18n.localize("CPRX.CasaPagato"));
    this.render();
  }

  /* --- calendario e downtime --- */

  /**
   * Sfoglia i mesi. Lo scarto sta in `stato`, non una data: vedi il contesto.
   *
   * Sfogliando si sposta anche il giorno aperto, al primo del mese che si
   * apre — o a oggi, se si torna al mese corrente. Lasciarlo dov'era voleva
   * dire aprire febbraio e leggerci sotto gli eventi del 3 gennaio.
   */
  static #onCalMese(event, target) {
    const scarto = Number(target.dataset.mese) || 0;
    this.stato.mese = scarto;

    const oggi = istante();
    this.stato.giorno = scarto === 0
      ? chiaveGiorno(oggi)
      : chiaveGiorno(new Date(Date.UTC(oggi.getUTCFullYear(), oggi.getUTCMonth() + scarto, 1)));

    this.render();
  }

  static #onCalGiorno(event, target) {
    this.stato.giorno = target.dataset.giorno;
    this.render();
  }

  static #onDtApri() {
    this.stato.dichiara = true;
    this.render();
  }

  static #onDtAnnulla() {
    this.stato.dichiara = false;
    this.render();
  }

  /**
   * Dichiara — o corregge — cosa fai della settimana. Una voce per
   * settimana: se c'e' gia' si riscrive, e finche' il master non l'ha
   * chiusa resta tua.
   */
  static async #onDtSalva() {
    if (!this.puoScrivere) return;

    const attivita = this.element.querySelector('[name="dtAttivita"]')?.value;
    if (!ATTIVITA[attivita]) return;

    const nota = (this.element.querySelector('[name="dtNota"]')?.value ?? "").trim();
    const settimana = settimanaDiGioco();
    const voci = downtimeDi(this.attore);
    const questa = voci.find(v => v.settimana === settimana);

    // Chiusa dal master non si tocca: l'esito e' gia' scritto.
    if (questa?.stato === "chiuso") return;

    const aggiornate = [
      ...voci.filter(v => v.settimana !== settimana),
      {
        id: questa?.id ?? foundry.utils.randomID(),
        creato: questa?.creato ?? Date.now(),
        mondo: questa?.mondo ?? oraMondo(),
        settimana,
        attivita,
        nota,
        stato: "attesa",
        esito: ""
      }
    ];

    await scriviDowntime(this.attore, aggiornate);
    this.stato.dichiara = false;
    this.render();
  }

  /** Ci ho ripensato: la settimana torna libera. Solo se non e' chiusa. */
  static async #onDtRitira() {
    if (!this.puoScrivere) return;

    const settimana = settimanaDiGioco();
    const voci = downtimeDi(this.attore);
    if (voci.find(v => v.settimana === settimana)?.stato === "chiuso") return;

    await scriviDowntime(this.attore, voci.filter(v => v.settimana !== settimana));
    this.stato.dichiara = false;
    this.render();
  }

  static async #onSalvaContatto(event, target) {
    if (!this.puoScrivere) return;

    const numero = normalizzaNumero(target.dataset.numero);
    if (!numero) return;

    // Un numero che non hai mai letto non lo puoi salvare: in rubrica
    // finirebbe scritto per esteso, ed e' esattamente quello che la
    // copertura deve impedire.
    if (this.#coperto(numero)) {
      ui.notifications.warn(game.i18n.localize("CPRX.ContattoCoperto"));
      return;
    }

    const voci = leggiVoci(this.attore, "contatti");
    if (voci.some(v => v.numero && normalizzaNumero(v.numero) === numero)) return;

    voci.push({
      id: foundry.utils.randomID(),
      creato: Date.now(), mondo: oraMondo(),
      nome: attorePerNumero(numero)?.name || numero,
      numero
    });
    await scriviVoci(this.attore, "contatti", voci);
    this.render();
  }

  /**
   * Cancella un filo. Sparisce solo dalla propria scheda: la copia dell'altro
   * resta dov'e', come in un telefono vero.
   */
  static async #onCancellaChat(event, target) {
    if (!this.puoScrivere) return;

    const chiave = target.dataset.numero || this.stato.conversazione;
    if (!chiave) return;

    const conferma = await Agent.#chiediConferma(
      game.i18n.localize("CPRX.CancellaChat"),
      game.i18n.localize("CPRX.CancellaChatTesto")
    );
    if (!conferma) return;

    const idGruppo = idGruppoDa(chiave);
    const restano = filo(this.attore).filter(voce => {
      if (voce.tipo !== TIPO.SMS && voce.tipo !== TIPO.CHIAMATA) return true;
      if (idGruppo) return voce.idGruppo !== idGruppo;
      if (voce.idGruppo) return true;
      const altro = voce.daAttore === this.attore.id ? voce.a : voce.da;
      return altro !== chiave;
    });

    await this.attore.setFlag(MODULO, "filo", restano);

    if (this.stato.conversazione === chiave) this.#vai("messaggi");
    else this.render();
  }

  static async #onRigeneraNumero() {
    if (!this.puoScrivere) return;

    const conferma = await Agent.#chiediConferma(
      game.i18n.localize("CPRX.RigeneraNumero"),
      game.i18n.localize("CPRX.RigeneraNumeroTesto")
    );
    if (!conferma) return;

    await assegnaNumero(this.attore, { forza: true });
    this.render();
  }

  /* ---------------------------------------------------------------- */
  /* Agent bruciato                                                    */
  /* ---------------------------------------------------------------- */

  static async #onRiparaAgent() {
    const prezzo = game.settings.get(MODULO, "prezzoAgent");

    // Il GM rimette in piedi l'Agent gratis; il giocatore ne compra uno nuovo.
    if (!game.user.isGM) {
      if (!this.puoScrivere) return;

      const eddies = trovaEddies(this.attore);
      if (eddies.valore === null || eddies.valore < prezzo) {
        ui.notifications.warn(game.i18n.localize("CPRX.SoldiInsufficienti"));
        return;
      }

      const conferma = await Agent.#chiediConferma(
        game.i18n.localize("CPRX.SostituisciAgent"),
        game.i18n.format("CPRX.SostituisciAgentTesto", { prezzo, residuo: eddies.valore - prezzo })
      );
      if (!conferma) return;

      const causale = game.i18n.localize("CPRX.SostituisciAgent");
      if (!(await paga(this.attore, prezzo, causale))) {
        ui.notifications.error(game.i18n.localize("CPRX.EddiesNonScrivibili"));
        return;
      }
      if (prezzo > 0) {
        await segnaMovimento(this.attore, {
          id: foundry.utils.randomID(),
          quando: Date.now(), mondo: oraMondo(),
          importo: -prezzo,
          causale,
          controparte: game.i18n.localize("CPRX.AppNegozio")
        });
      }
    }

    await this.attore.unsetFlag(MODULO, "agentDistrutto");
    // Le App restano di proprieta': un Agent nuovo se le riscarica tutte.
    await this.attore.setFlag(MODULO, "appInstallate", appPossedute(this.attore));
    this.#vai(null);
  }

  /* ---------------------------------------------------------------- */
  /* Digital Gladiator                                                 */
  /* ---------------------------------------------------------------- */

  static async #onSfida(event, target) {
    const digitato = this.element.querySelector('[name="composto"]')?.value;
    const numero = target.dataset.numero || this.stato.bersaglio || digitato || this.stato.composto || "";
    if (!numero) {
      ui.notifications.warn(game.i18n.localize("CPRX.ArenaScegliChi"));
      return;
    }
    const rotta = await this.#rotta(numero);
    if (!rotta) return;

    if (!appInstallate(rotta.attoreAltro).includes("gladiator")) {
      ui.notifications.warn(game.i18n.format("CPRX.AppMancanteAltrove", {
        nome: rotta.attoreAltro.name, app: APP_ACQUISTABILI.gladiator.nome
      }));
      return;
    }

    // Senza gladiatore non si scende in arena: il duello e' fra due Solitari
    // di Grado 4, non fra due Agent.
    if (!gladiatoreDi(this.attore)) {
      ui.notifications.warn(game.i18n.localize("CPRX.GladiatoreMancante"));
      return;
    }

    const amichevole = target.dataset.modo === "amichevole";
    const posta = amichevole
      ? (this.element.querySelector('[name="posta"]')?.value ?? "").trim()
      : "";

    await invia({
      tipo: TIPO.SFIDA,
      stato: "invito",
      idSfida: foundry.utils.randomID(),
      modo: amichevole ? "amichevole" : "classificata",
      posta,
      da: rotta.mio,
      a: rotta.altro,
      daAttore: this.attore,
      aAttore: rotta.attoreAltro
    });

    this.stato.composto = "";
    this.render();
  }

  /**
   * Il duello lo tira il client di chi accetta. Il perdente non viene toccato
   * da qui: il messaggio di esito porta il suo id, e sara' un suo proprietario
   * ad applicarsi le conseguenze.
   */
  static async #onAccettaSfida() {
    const sfida = sfidaAperta(this.attore);
    if (!sfida?.inArrivo) return;

    const sfidante = game.actors.get(sfida.daAttore);
    if (!sfidante) {
      ui.notifications.warn(game.i18n.localize("CPRX.SfidanteSparito"));
      return;
    }

    const mio = gladiatoreDi(this.attore);
    if (!mio) {
      ui.notifications.warn(game.i18n.localize("CPRX.GladiatoreMancante"));
      return;
    }

    // In arena scendono i gladiatori, non i loro proprietari. Se lo
    // sfidante non ne ha piu' uno collegato, combatte lui.
    const suo = gladiatoreDi(sfidante) ?? sfidante;
    const amichevole = sfida.modo === "amichevole";

    const esito = await risolviDuello(suo, mio, {
      danno: game.settings.get(MODULO, "dannoArena") || "2d6"
    });

    // Il vincitore fra i gladiatori dice chi ha vinto fra i proprietari.
    const vinceSfidante = esito.vincitore === suo;
    const perdente = vinceSfidante ? this.attore : sfidante;

    // Un duello con conseguenze meccaniche e' un fatto del tavolo, non
    // corrispondenza privata: il risultato va in chiaro, in chat.
    await annuncia(this.attore, APP_ACQUISTABILI.gladiator.icona,
      `${APP_ACQUISTABILI.gladiator.nome} — ${game.i18n.localize(
        amichevole ? "CPRX.ArenaAmichevole" : "CPRX.ArenaClassificata")}`,
      [esito.riassunto, ...esito.resoconto].join("\n"));

    await this.#segnaArena(esito, amichevole);

    if (amichevole) {
      // Un'amichevole non brucia niente. La posta resta un accordo fra i
      // due: la applica il master, l'App non muove soldi ne' oggetti.
      if (sfida.posta) {
        await annuncia(this.attore, APP_ACQUISTABILI.gladiator.icona,
          game.i18n.localize("CPRX.ArenaPosta"),
          game.i18n.format("CPRX.ArenaPostaTesto", {
            vincitore: (vinceSfidante ? sfidante : this.attore).name,
            posta: sfida.posta
          }));
      }
      this.render();
      return;
    }

    // Questa invece e' una busta di servizio: dice a chi ha perso di
    // bruciarsi l'Agent, e sparisce appena consegnata.
    await invia({
      tipo: TIPO.ESITO,
      idSfida: sfida.idSfida,
      perdente: perdente.id,
      da: sfida.a,
      a: sfida.da,
      daAttore: this.attore,
      aAttore: sfidante
    });
    this.render();
  }

  /** Una riga di classifica per parte, sulla scheda di ciascuno. */
  async #segnaArena(esito, amichevole) {
    const vinceMio = esito.vincitore === gladiatoreDi(this.attore);
    const voce = {
      id: foundry.utils.randomID(),
      quando: Date.now(), mondo: oraMondo(),
      modo: amichevole ? "amichevole" : "classificata",
      avversario: (vinceMio ? esito.perdente : esito.vincitore).name,
      vinto: vinceMio,
      round: esito.round
    };

    const storia = [...arenaStorico(this.attore), voce].slice(-40);
    try {
      await this.attore.setFlag(MODULO, "arena", storia);
    } catch (errore) {
      console.warn("cprx-agent | classifica non scrivibile:", errore);
    }
  }

  /** Collega la scheda del gladiatore, o la stacca scegliendo il vuoto. */
  static async #onGladiatoreScegli() {
    if (!this.puoScrivere) return;
    const id = this.element.querySelector('[name="gladiatore"]')?.value ?? "";
    if (id) await this.attore.setFlag(MODULO, "gladiatore", id);
    else await this.attore.unsetFlag(MODULO, "gladiatore");
    this.stato = { ...this.stato, glCambia: false };
    this.render();
  }

  /** Arena, passo «il tuo gladiatore»: riapre la tendina per cambiarlo. */
  static #onGladiatoreCambia() {
    this.stato = { ...this.stato, glCambia: !this.stato.glCambia };
    this.render();
  }

  /** La scheda vera si apre nel foglio del sistema, non qui dentro. */
  static #onGladiatoreApri() {
    gladiatoreDi(this.attore)?.sheet?.render(true);
  }

  static async #onRifiutaSfida() {
    const sfida = sfidaAperta(this.attore);
    if (!sfida) return;

    const altro = game.actors.get(sfida.inArrivo ? sfida.daAttore : sfida.aAttore);
    await invia({
      tipo: TIPO.SFIDA,
      stato: "rifiuto",
      idSfida: sfida.idSfida,
      da: numeroDi(this.attore),
      a: sfida.inArrivo ? sfida.da : sfida.a,
      daAttore: this.attore,
      aAttore: altro
    });
    this.render();
  }

  /* ---------------------------------------------------------------- */
  /* 4Tify                                                             */
  /* ---------------------------------------------------------------- */

  static async #onFortifyScandisci() {
    if (!this.puoScrivere) return;

    const bersaglio = (this.element.querySelector('[name="bersaglio"]')?.value ?? "").trim();
    if (!bersaglio) {
      ui.notifications.warn(game.i18n.localize("CPRX.CampoObbligatorio"));
      return;
    }

    await this.attore.setFlag(MODULO, "fortify", { bersaglio, quando: Date.now(), mondo: oraMondo() });
    const avanzato = await avanzaTempo(FORTIFY_SCANSIONE);

    await annuncia(this.attore, "fa-solid fa-shield-halved", APP_ACQUISTABILI.fortify.nome,
      game.i18n.format(avanzato ? "CPRX.FortifyScansioneTempo" : "CPRX.FortifyScansione",
        { bersaglio, minuti: FORTIFY_SCANSIONE / 60 }));

    this.stato.bersaglio = "";
    this.render();
  }

  static async #onFortifyUsa() {
    const stato = statoFortify(this.attore);
    if (!stato || !this.puoScrivere) return;

    const tiro = await new Roll("1d6").evaluate();
    await this.attore.unsetFlag(MODULO, "fortify");

    await annuncia(this.attore, "fa-solid fa-shield-halved", APP_ACQUISTABILI.fortify.nome,
      game.i18n.format("CPRX.FortifyDado", { bersaglio: stato.bersaglio, valore: tiro.total }),
      [tiro]);

    this.render();
  }

  static async #onFortifyScarta() {
    if (!this.puoScrivere) return;
    await this.attore.unsetFlag(MODULO, "fortify");
    this.render();
  }

  /* ---------------------------------------------------------------- */
  /* NCPD                                                              */
  /* ---------------------------------------------------------------- */

  /* --- NCPD: il casellario ------------------------------------------ */

  /**
   * L'App NCPD e' un terminale di consultazione: apre un fascicolo e lo
   * chiude, niente altro. Chi scheda qualcuno lo fa dalla console del
   * master — anche quando a tenere in mano l'Agent e' il master stesso.
   */
  static #onSchedaApri(event, target) {
    this.stato.scheda = target.dataset.id;
    this._scorrimento = 0;
    this.render();
  }

  static #onSchedaAnnulla() {
    this.stato.scheda = null;
    this.render();
  }


  /* ---------------------------------------------------------------- */
  /* MedScan                                                          */
  /* ---------------------------------------------------------------- */

  static async #onMedscanRichiedi(event, target) {
    if (!this.puoScrivere) return;

    const livello = target.dataset.livello || this.stato.medLivello;
    const def = MEDSCAN_LIVELLI[livello];
    if (!def) return;

    // Il consulto si puo' pagare per se' o per un altro Agent.
    const grezzo = this.stato.medPer === "altro" ? (this.stato.bersaglio ?? "").trim() : "";
    if (this.stato.medPer === "altro" && !grezzo) {
      ui.notifications.warn(game.i18n.localize("CPRX.MedscanScegliChi"));
      return;
    }
    let beneficiario = this.attore;
    if (grezzo) {
      beneficiario = attorePerNumero(grezzo);
      if (!beneficiario) {
        ui.notifications.warn(game.i18n.format("CPRX.NumeroInesistente",
          { numero: normalizzaNumero(grezzo) }));
        return;
      }
    }

    // Un abbonato Trauma Team Executive non paga: niente conto, niente
    // conferma di spesa, si collega e basta.
    const abbonato = abbonatoTrauma(this.attore);
    const eddies = trovaEddies(this.attore);

    if (!abbonato) {
      if (eddies.valore === null || eddies.valore < def.prezzo) {
        ui.notifications.warn(game.i18n.localize("CPRX.SoldiInsufficienti"));
        return;
      }

      const conferma = await Agent.#chiediConferma(
        game.i18n.localize("CPRX.ConfermaAcquistoTitolo"),
        game.i18n.format("CPRX.ConfermaAcquistoTesto", {
          oggetto: game.i18n.localize(def.etichetta),
          prezzo: def.prezzo,
          residuo: eddies.valore - def.prezzo
        })
      );
      if (!conferma) return;

      if (!(await paga(this.attore, def.prezzo, game.i18n.localize(def.etichetta)))) {
        ui.notifications.error(game.i18n.localize("CPRX.EddiesNonScrivibili"));
        return;
      }

      await segnaMovimento(this.attore, {
        id: foundry.utils.randomID(),
        quando: Date.now(), mondo: oraMondo(),
        importo: -def.prezzo,
        causale: game.i18n.localize(def.etichetta),
        controparte: APP_ACQUISTABILI.medscan.produttore
      });
    }

    const valore = {
      livello,
      fino: (game.time?.worldTime ?? 0) + def.ore * 3600,
      per: this.attore.name,
      gratis: abbonato
    };

    await invia({
      tipo: TIPO.SERVIZIO,
      app: "medscan",
      titolo: APP_ACQUISTABILI.medscan.nome,
      da: numeroDi(this.attore),
      a: numeroDi(beneficiario) || null,
      daAttore: this.attore,
      aAttore: beneficiario === this.attore ? null : beneficiario,
      testo: game.i18n.format("CPRX.MedscanAttivo", {
        livello: game.i18n.localize(def.etichetta),
        ore: def.ore,
        nome: beneficiario.name
      }),
      // Se il beneficiario non e' mio, glielo scrive un suo proprietario —
      // flag e ActiveEffect insieme, dallo stesso client.
      applica: {
        su: beneficiario.id,
        flag: "medscan",
        valore,
        effetto: {
          descrizione: game.i18n.localize(def.etichetta),
          secondi: def.ore * 3600,
          // Il +1 va alle abilita' di questo livello, non a quelle dell'altro.
          modifiche: def.modifiche
        }
      }
    });

    this.stato = { ...this.stato, medLivello: "", medPer: "", bersaglio: "" };
    this.render();
  }

  /** MedScan, passo «cosa ti serve». Toccato due volte si toglie. */
  static #onMedscanLivello(event, target) {
    const livello = target.dataset.livello;
    this.stato = { ...this.stato, medLivello: this.stato.medLivello === livello ? "" : livello };
    this.render();
  }

  /** MedScan, passo «per chi»: io, o un altro Agent. */
  static #onMedscanPer(event, target) {
    this.stato = { ...this.stato, medPer: target.dataset.per === "altro" ? "altro" : "", bersaglio: "" };
    this.render();
  }

  /* ---------------------------------------------------------------- */
  /* Ziggurat                                                          */
  /* ---------------------------------------------------------------- */

  static #onZigguratCategoria(event, target) {
    this.stato.categoria = target.dataset.categoria ?? "";
    this._scorrimento = 0;
    this.render();
  }

  static #onZigguratCerca() {
    this.stato.ricerca = this.element.querySelector('[name="ricerca"]')?.value ?? "";
    this._scorrimento = 0;
    this.render();
  }

  static async #onZigguratSalva() {
    if (!this.puoScrivere) return;

    const citta = (this.element.querySelector('[name="citta"]')?.value ?? "").trim();
    if (citta) {
      await this.attore.setFlag(MODULO, "ziggurat", { citta });
      // La guida della citta' non scade: effetto senza durata, e nessuno
      // te la toglie dalla console.
      await accendiEffetto(this.attore, "ziggurat", { descrizione: citta });
    } else {
      await this.attore.unsetFlag(MODULO, "ziggurat");
      await spegniEffetto(this.attore, "ziggurat", { forza: true });
    }
    this.render();
  }

  static async #onZigguratConsulta() {
    const stato = statoZiggurat(this.attore);
    if (!stato) return;

    // Se sulla scheda c'e' un'abilita' di conoscenza locale la si usa,
    // altrimenti resta il solo bonus della guida.
    const abilita = (this.attore.items ?? []).find(i =>
      /skill/i.test(i.type ?? "") && NOMI_ESPERTO_LOCALE.test(i.name ?? ""));
    const livello = Number(abilita?.system?.level ?? 0) || 0;
    const base = statistica(this.attore, abilita?.system?.stat ?? "int");

    const tiro = await tiroCpr(base + livello + ZIGGURAT_BONUS);

    await annuncia(this.attore, "fa-solid fa-city", APP_ACQUISTABILI.ziggurat.nome,
      game.i18n.format("CPRX.ZigguratTiro", {
        citta: stato.citta,
        totale: tiro.totale,
        dado: tiro.dado,
        modificatore: tiro.modificatore,
        bonus: ZIGGURAT_BONUS
      }));

    this.render();
  }

  /* ---------------------------------------------------------------- */
  /* Le App del DLC «Tutto sugli Agent»                                */
  /* ---------------------------------------------------------------- */

  /**
   * Alex cerca nel Database Urbano e tira Archivistica. Il tiro e' vero —
   * STAT + abilita' + il bonus dell'Agent — e il bonus e' +2, o +3 con Big
   * IAAA installata.
   */
  static async #onAlexCerca() {
    this.stato.ricerca = this.element.querySelector('[name="ricerca"]')?.value ?? "";
    this._scorrimento = 0;
    this.render();
  }

  static async #onAlexTira() {
    const abilita = (this.attore.items ?? []).find(i =>
      /skill/i.test(i.type ?? "") && NOMI_ARCHIVISTICA.test(i.name ?? ""));
    const livello = Number(abilita?.system?.level ?? 0) || 0;
    const base = statistica(this.attore, abilita?.system?.stat ?? "int");
    const bonus = bonusArchivistica(this.attore);

    const tiro = await tiroCpr(base + livello + bonus);

    await annuncia(this.attore, "fa-solid fa-magnifying-glass-chart",
      APP_ACQUISTABILI.alex.nome,
      game.i18n.format("CPRX.AlexTiro", {
        cerca: (this.stato.ricerca ?? "").trim() || game.i18n.localize("CPRX.AlexSenzaChiave"),
        totale: tiro.totale,
        dado: tiro.dado,
        modificatore: tiro.modificatore,
        bonus
      }));

    this.render();
  }

  /* --- ZPost -------------------------------------------------------- */

  static #onZpostLinguetta(event, target) {
    this.stato = { ...this.stato, zpostScritte: target.dataset.scheda === "inviate", email: null };
    this._scorrimento = 0;
    this.render();
  }

  static #onZpostApri(event, target) {
    this.stato = { ...this.stato, email: target.dataset.id };
    this._scorrimento = 0;
    segnaPostaLetta(this.attore, target.dataset.id);
    this.render();
  }

  static #onZpostChiudi() {
    this.stato = { ...this.stato, email: null, zpostScrivi: false,
      zpostA: null, zpostOggetto: "", zpostTesto: "" };
    this._scorrimento = 0;
    this.render();
  }

  /** La mail aperta, per chi risponde o inoltra. */
  #mailAperta() {
    return traffico(this.attore)
      .find(v => v.tipo === TIPO.EMAIL && v.idVoce === this.stato.email) ?? null;
  }

  static #onZpostNuova() {
    this.stato = { ...this.stato, email: null, zpostScrivi: true,
      zpostA: null, zpostOggetto: "", zpostTesto: "" };
    this._scorrimento = 0;
    this.render();
  }

  /**
   * Rispondere: il destinatario e' chi ti ha scritto, e l'oggetto prende
   * «Re: » una volta sola. Il numero sta in `stato.zpostA` e non in un
   * campo: un numero coperto non deve finire scritto nel modulo — prima ci
   * finiva, ed era l'unico posto dell'Agent dove la copertura cadeva.
   */
  static #onZpostRispondi() {
    const mail = this.#mailAperta();
    if (!mail || mail.daAttore === this.attore.id) return;
    this.stato = {
      ...this.stato, email: null, zpostScrivi: true, zpostScritte: false,
      zpostA: { numero: mail.da, nome: this.#mittenteMail({ ...mail }) },
      zpostOggetto: oggettoRisposta(mail.oggetto),
      zpostTesto: ""
    };
    this._scorrimento = 0;
    this.render();
  }

  /**
   * Inoltrare: il testo viaggia con la sua intestazione, il destinatario lo
   * scegli tu. Un mittente coperto resta `???` anche dentro l'inoltro.
   */
  static #onZpostInoltra() {
    const mail = this.#mailAperta();
    if (!mail) return;
    const uscente = mail.daAttore === this.attore.id;
    const da = uscente ? game.i18n.localize("CPRX.ZpostIo") : this.#mittenteMail(mail);
    const oggetto = String(mail.oggetto ?? "").replace(/^\s*(fwd?|i)\s*:\s*/i, "").trim();
    const intestazione = game.i18n.format("CPRX.ZpostInoltroTesta",
      { da, quando: momentoTesto(momento(mail)) });
    this.stato = {
      ...this.stato, email: null, zpostScrivi: true,
      zpostA: null,
      zpostOggetto: oggetto ? `Fwd: ${oggetto}` : "",
      zpostTesto: `\n\n${intestazione}\n${mail.testo ?? ""}`
    };
    this._scorrimento = 0;
    this.render();
  }

  static async #onZpostCancella() {
    const id = this.stato.email;
    if (!id || !this.puoScrivere) return;
    const conferma = await Agent.#chiediConferma(
      game.i18n.localize("CPRX.ZpostCancella"),
      game.i18n.localize("CPRX.ZpostCancellaTesto"));
    if (!conferma) return;
    await cancellaMail(this.attore, id);
    this.stato = { ...this.stato, email: null };
    this._scorrimento = 0;
    this.render();
  }

  static async #onZpostInvia() {
    if (!this.puoScrivere) return;

    const numero = this.stato.zpostA?.numero
      || this.element.querySelector('[name="composto"]')?.value
      || "";
    const oggetto = (this.element.querySelector('[name="oggetto"]')?.value ?? "").trim();
    const testo = (this.element.querySelector('[name="testo"]')?.value ?? "").trim();

    if (!testo) {
      ui.notifications.warn(game.i18n.localize("CPRX.CampoObbligatorio"));
      return;
    }

    const rotta = await this.#rotta(numero);
    if (!rotta) return;

    await invia({
      tipo: TIPO.EMAIL,
      da: rotta.mio,
      a: rotta.altro,
      daAttore: this.attore,
      aAttore: rotta.attoreAltro,
      aMaster: !!rotta.aMaster,
      oggetto,
      testo
    });

    ui.notifications.info(game.i18n.localize("CPRX.ZpostInviata"));
    // Dopo l'invio si torna alle inviate: e' li' che la mail compare.
    this.stato = { ...this.stato, email: null, zpostScrivi: false, zpostScritte: true,
      zpostA: null, zpostOggetto: "", zpostTesto: "" };
    this._scorrimento = 0;
    this.render();
  }

  /* --- Garden ------------------------------------------------------- */

  /**
   * Un post viaggia come una busta: sulla bacheca — che e' un'impostazione
   * di mondo — scrive solo il postino. Senza un GM collegato il post resta
   * in giacenza e compare quando ne arriva uno.
   */
  static async #onGardenPubblica() {
    if (!this.puoScrivere) return;

    const testo = (this.element.querySelector('[name="testo"]')?.value ?? "").trim()
      .slice(0, GARDEN_CARATTERI);
    if (!testo) return;

    const mio = await assegnaNumero(this.attore);
    if (!mio) return;

    await invia({
      tipo: TIPO.GARDEN,
      da: mio,
      daAttore: this.attore,
      // Sulla Patch si firma con l'handle, non col nome della scheda: su
      // una bacheca pubblica ci va il nome di strada, che e' anche quello
      // che l'Agent usa dappertutto.
      daNome: identita(this.attore).handle,
      // Su Garden si firma: e' una bacheca pubblica, non corrispondenza.
      // Chi vuole restare coperto non pubblica.
      anonimo: false,
      testo
    });

    // Pubblicato, si torna al feed: il post compare appena il postino lo
    // deposita.
    this.stato = { ...this.stato, gardenScrivi: false, gardenPost: null, gardenFeed: "tutti" };
    ui.notifications.info(game.i18n.localize("CPRX.GardenPubblicato"));
    this.render();
  }

  /** Il feed: tutti i post, o solo i tuoi. */
  static #onGardenFeed(event, target) {
    this.stato = { ...this.stato, gardenFeed: target.dataset.feed, gardenPost: null };
    this._scorrimento = 0;
    this.render();
  }

  /** Apre un post nella sua schermata, con le risposte. Senza id, torna. */
  static #onGardenApri(event, target) {
    this.stato = { ...this.stato, gardenPost: target.dataset.id || null, gardenScrivi: false };
    this._scorrimento = 0;
    this.render();
  }

  /** Il compositore: una schermata sua, come sul telefono. */
  static #onGardenScrivi(event, target) {
    this.stato = { ...this.stato, gardenScrivi: !target.dataset.chiudi, gardenPost: null };
    this.render();
  }

  /**
   * Il cuore. La bacheca e' un'impostazione di mondo, quindi lo scrive un
   * GM: da un client giocatore passa dalla busta, come il post. L'ordine
   * porta lo stato voluto, non «inverti»: rifatto due volte non cambia.
   */
  static async #onGardenCuore(event, target) {
    if (!this.puoScrivere) return;
    const mio = numeroDi(this.attore);
    const voce = gardenPatch().find(v => v.id === target.dataset.id);
    if (!mio || !voce) return;

    const acceso = !(Array.isArray(voce.cuori) && voce.cuori.includes(mio));
    await mandaGarden(this.attore, { azione: "cuore", id: voce.id, acceso });
    this.render();
  }

  static async #onGardenCommenta(event, target) {
    if (!this.puoScrivere) return;
    const campo = this.element.querySelector('[name="gardenCommento"]');
    const testo = (campo?.value ?? "").trim().slice(0, GARDEN_CARATTERI);
    if (!testo) return;

    const mio = await assegnaNumero(this.attore);
    if (!mio) return;

    await mandaGarden(this.attore, {
      azione: "commenta",
      id: target.dataset.id,
      idCommento: foundry.utils.randomID(),
      // Si firma con l'handle, come il post.
      autore: identita(this.attore).handle,
      testo,
      quando: Date.now(),
      mondo: oraMondo()
    });

    if (campo) campo.value = "";
    this.render();
  }

  /** Il proprio post, e con lui i commenti che aveva sotto. */
  static async #onGardenCancella(event, target) {
    if (!this.puoScrivere) return;
    const conferma = await Agent.#chiediConferma(
      game.i18n.localize("CPRX.GardenCancella"),
      game.i18n.localize("CPRX.GardenCancellaTesto"));
    if (!conferma) return;

    await mandaGarden(this.attore, { azione: "cancella", id: target.dataset.id });
    this.render();
  }

  static async #onGardenCancellaCommento(event, target) {
    if (!this.puoScrivere) return;
    await mandaGarden(this.attore, {
      azione: "cancellaCommento",
      id: target.dataset.id,
      idCommento: target.dataset.commento
    });
    this.render();
  }

  /* --- BangMe! ------------------------------------------------------ */

  /** Passo «a chi»: tocchi una riga della rubrica. Vuoto vuol dire «cambia». */
  static #onTrasfA(event, target) {
    this.stato = { ...this.stato, bersaglio: target.dataset.numero ?? "" };
    this.render();
  }

  /** Passo «a chi», col numero scritto a mano invece che preso dalla rubrica. */
  static #onTrasfNumero() {
    const numero = normalizzaNumero(this.element.querySelector('[name="trasfNumero"]')?.value ?? "");
    if (!numero) {
      ui.notifications.warn(game.i18n.localize("CPRX.NumeroNonValido"));
      return;
    }
    this.stato = { ...this.stato, bersaglio: numero };
    this.render();
  }

  /** Passo «quanto»: le pillole degli importi pronti. */
  static #onTrasfImporto(event, target) {
    this.stato = { ...this.stato, importo: Number(target.dataset.importo) || 0 };
    this.render();
  }

  /**
   * Il trasferimento e' quello della Banca: mi addebito da solo, e
   * l'accredito viaggia sulla busta perche' sulla scheda di un altro non
   * posso scrivere. L'addebito viene prima: se fallisce non parte niente.
   */
  static async #onBangInvia() {
    await this.#eseguiTrasferimento("bangme");
  }

  /**
   * Il trasferimento e' uno solo, per BangMe e per la Banca: mi addebito da
   * solo, e l'accredito viaggia sulla busta perche' sulla scheda di un altro
   * non posso scrivere — lo applica il client eletto, la stessa strada di
   * MedScan. L'addebito viene prima: se fallisce non parte niente. Il buco
   * possibile e' quello gia' noto degli acquisti — soldi tolti e messaggio
   * mai partito — e Foundry non ha transazioni per chiuderlo.
   */
  async #eseguiTrasferimento(app) {
    if (!this.puoScrivere) return;

    const quanto = this.#importoScritto();
    if (!Number.isFinite(quanto) || quanto <= 0) {
      ui.notifications.warn(game.i18n.localize("CPRX.BancaImportoNonValido"));
      return;
    }

    const rotta = await this.#rotta(this.stato.bersaglio ?? "");
    if (!rotta) return;
    // Il numero libero del master non ha una scheda: non c'e' dove
    // accreditare. Prima la Banca ci provava e si rompeva a meta'.
    if (!rotta.attoreAltro) {
      ui.notifications.warn(game.i18n.localize("CPRX.TrasfNessunConto"));
      return;
    }

    const eddies = trovaEddies(this.attore);
    if (eddies.valore === null || eddies.valore < quanto) {
      ui.notifications.warn(game.i18n.localize("CPRX.SoldiInsufficienti"));
      return;
    }

    const scritta = (this.element.querySelector('[name="causale"]')?.value ?? "").trim();
    const causale = scritta || (app === "bangme"
      ? game.i18n.localize("CPRX.BangCausale")
      : game.i18n.localize("CPRX.BancaSenzaCausale"));

    if (!(await accredita(this.attore, -quanto, causale))) {
      ui.notifications.error(game.i18n.localize("CPRX.EddiesNonScrivibili"));
      return;
    }

    await segnaMovimento(this.attore, {
      id: foundry.utils.randomID(),
      quando: Date.now(), mondo: oraMondo(),
      importo: -quanto,
      causale,
      controparte: identita(rotta.attoreAltro).handle
    });

    await invia({
      tipo: TIPO.SERVIZIO,
      app,
      titolo: app === "bangme"
        ? APP_ACQUISTABILI.bangme.nome
        : game.i18n.localize("CPRX.AppBanca"),
      da: rotta.mio,
      a: rotta.altro,
      daAttore: this.attore,
      aAttore: rotta.attoreAltro,
      testo: game.i18n.format("CPRX.BancaRicevuto", { quanto, da: identita(this.attore).handle }),
      accredito: {
        su: rotta.attoreAltro.id,
        importo: quanto,
        causale,
        controparte: identita(this.attore).handle
      }
    });

    // Se il bonifico paga una richiesta, e va a chi l'ha fatta, la
    // richiesta si chiude. Cambiato il destinatario, resta aperta.
    if (this.stato.richiestaId && normalizzaNumero(rotta.altro) === this.stato.richiestaDa) {
      await chiudiRichiesta(this.attore, this.stato.richiestaId);
    }

    // Fatto: si torna al primo passo, e la Banca torna al conto.
    this.stato = {
      ...this.stato, importo: 0, bersaglio: "", bancaModulo: "",
      causale: "", richiestaId: null, richiestaDa: null
    };
    ui.notifications.info(game.i18n.format("CPRX.BancaInviato", { quanto }));
    this.render();
  }

  /** Il campo dell'importo cambia: stato, pillole, tasto e saldo che resta. */
  #scriviImporto(valore) {
    const quanto = Math.max(0, Math.floor(Number(valore) || 0));
    this.stato.importo = quanto;
    for (const p of this.element.querySelectorAll("[data-action='trasfImporto']")) {
      p.classList.toggle("attiva", Number(p.dataset.importo) === quanto);
    }
    const cta = this.element.querySelector("[data-trasf-cta]");
    if (cta) {
      cta.textContent = quanto > 0
        ? game.i18n.format(cta.dataset.formato, { quanto, chi: cta.dataset.chi })
        : game.i18n.localize("CPRX.TrasfMettiImporto");
      cta.classList.toggle("scarica", quanto <= 0);
    }
    const resto = this.element.querySelector("[data-trasf-restano]");
    if (resto) {
      const dopo = Number(resto.dataset.saldo) - quanto;
      resto.textContent = game.i18n.format("CPRX.TrasfRestano", { quanto: dopo });
      resto.classList.toggle("critico", dopo < 0);
    }
  }

  /** L'importo del passo «quanto»: il campo vince sulla pillola. */
  #importoScritto() {
    const campo = this.element.querySelector('[name="importo"]')?.value;
    return Math.floor(Number(campo || this.stato.importo || 0));
  }


  /* --- HusTool ------------------------------------------------------ */

  /**
   * «VOGLIO IL CASH»: mezz'ora, dieci eurodollari, e un 1d10. Con 1 il
   * lavoretto va male e non prendi niente; con 10 lo concludi ma ci sono
   * guai, e il master tira sulla tabella degli incontri. I soldi si
   * accreditano davvero, e il tempo avanza se a premere e' un GM.
   */
  static async #onHustoolLavoretto() {
    if (!this.puoScrivere) return;

    const dado = await new Roll("1d10").evaluate();
    const risultato = dado.total;
    const esito = risultato === 1 ? "male" : (risultato === 10 ? "guai" : "bene");
    const paga = esito === "male" ? 0 : HUSTOOL_PAGA;

    if (paga > 0) {
      if (!(await accredita(this.attore, paga, game.i18n.localize("CPRX.HusCausale")))) {
        ui.notifications.error(game.i18n.localize("CPRX.EddiesNonScrivibili"));
        return;
      }
      await segnaMovimento(this.attore, {
        id: foundry.utils.randomID(),
        quando: Date.now(), mondo: oraMondo(),
        importo: paga,
        causale: game.i18n.localize("CPRX.HusCausale"),
        controparte: APP_ACQUISTABILI.hustool.produttore
      });
    }

    const voci = leggiVoci(this.attore, "hustool");
    await scriviVoci(this.attore, "hustool",
      [...voci, { id: foundry.utils.randomID(), quando: Date.now(), mondo: oraMondo(), esito, paga }].slice(-60));

    const avanzato = await avanzaTempo(HUSTOOL_DURATA);

    await annuncia(this.attore, "fa-solid fa-hand-holding-dollar",
      APP_ACQUISTABILI.hustool.nome,
      game.i18n.format(`CPRX.HusEsito${esito.charAt(0).toUpperCase()}${esito.slice(1)}`, {
        paga, minuti: HUSTOOL_DURATA / 60
      }) + (avanzato ? ` ${game.i18n.localize("CPRX.TempoAvanzato")}` : ""),
      [dado]);

    this.render();
  }

  /* --- Roach Race --------------------------------------------------- */

  /**
   * Apre una corsa. Se ce n'e' gia' una aperta non se ne apre una seconda:
   * le puntate si dividerebbero su due piste e nessuna delle due avrebbe
   * senso.
   */
  static async #onRoachApri() {
    if (!this.puoScrivere) return;
    const ora = Date.now();
    if (corsaRoachAttiva(corseRoach(), ora)) return this.aggiorna();

    await inviaRoach({
      daAttore: this.attore.id,
      daNome: identita(this.attore).handle,
      corsa: {
        id: foundry.utils.randomID(),
        seme: foundry.utils.randomID(),
        creata: ora,
        partenza: ora + ROACH_ATTESA,
        apertoDa: { nome: identita(this.attore).handle, attoreId: this.attore.id }
      }
    });
  }

  /** Punta su uno scarafaggio. Si puo' cambiare idea fino al via. */
  static async #onRoachPunta(event, target) {
    if (!this.puoScrivere) return;
    const ora = Date.now();
    const corsa = corsaRoachAttiva(corseRoach(), ora);
    if (!corsa || faseCorsaRoach(corsa, ora) !== "attesa") {
      ui.notifications.warn(game.i18n.localize("CPRX.RoachChiusa"));
      return this.aggiorna();
    }

    const indice = Number(target.dataset.indice);
    if (!Number.isInteger(indice) || !pistaRoach(corsa.seme).scarafaggi[indice]) return;

    await inviaRoach({
      daAttore: this.attore.id,
      daNome: identita(this.attore).handle,
      puntata: {
        idCorsa: corsa.id,
        attoreId: this.attore.id,
        nome: identita(this.attore).handle,
        roach: indice,
        quando: ora
      }
    });
  }

  /**
   * Il conto alla rovescia e le corsie si muovono scrivendo sul DOM, non
   * ridisegnando: cinque render al secondo rileggerebbero tutto il filo. Si
   * ridisegna una volta sola quando la fase cambia — al via e all'arrivo.
   */
  #avviaRoach() {
    this.#fermaRoach();
    const corsa = this._roach;
    if (!corsa || this.stato.app !== "roachrace") return;

    const fasePartenza = faseCorsaRoach(corsa, Date.now());
    const batti = () => {
      if (!this.rendered || !this.element) return this.#fermaRoach();
      const ora = Date.now();
      if (faseCorsaRoach(corsa, ora) !== fasePartenza) {
        this.#fermaRoach();
        this.aggiorna();
        return;
      }
      if (fasePartenza === "attesa") {
        const secondi = String(Math.max(0, Math.ceil((corsa.partenza - ora) / 1000)));
        for (const nodo of this.element.querySelectorAll("[data-roach-conto]")) nodo.textContent = secondi;
        // Intanto la rete punta: i numeri salgono senza ridisegnare.
        const conti = contaPuntateRoach(corsa, corsa.puntate, ora);
        for (const nodo of this.element.querySelectorAll("[data-roach-quanti]")) {
          nodo.textContent = String(conti[Number(nodo.dataset.roachQuanti)] ?? 0);
        }
        for (const nodo of this.element.querySelectorAll("[data-roach-tot]")) {
          nodo.textContent = String(conti.reduce((somma, n) => somma + n, 0));
        }
        return;
      }
      const posizioni = posizioniRoach(corsa, ora);
      for (const nodo of this.element.querySelectorAll("[data-corsia]")) {
        const k = Number(nodo.dataset.corsia);
        nodo.style.setProperty("--roach-pos", ((posizioni[k] ?? 0) / ROACH_TRAGUARDO).toFixed(3));
      }
    };
    batti();
    this._timerRoach = window.setInterval(batti, 200);
  }

  #fermaRoach() {
    window.clearInterval(this._timerRoach);
    this._timerRoach = null;
  }

  /* --- WatchBox ----------------------------------------------------- */

  /**
   * Cinque minuti per mappare la stanza. Un Agent Interno non puo' farlo —
   * e' scritto nel manuale, e il motivo e' che l'Agent va **lasciato** in
   * mezzo alla stanza.
   */
  static async #onWatchboxAvvia() {
    if (!this.puoScrivere) return;

    if (haAgentInterno(this.attore)) {
      ui.notifications.warn(game.i18n.localize("CPRX.WatchInterno"));
      return;
    }

    const stanza = (this.element.querySelector('[name="bersaglio"]')?.value ?? "").trim();
    if (!stanza) {
      ui.notifications.warn(game.i18n.localize("CPRX.CampoObbligatorio"));
      return;
    }

    await this.attore.setFlag(MODULO, "watchbox", { stanza, quando: Date.now(), mondo: oraMondo() });
    const avanzato = await avanzaTempo(WATCHBOX_MAPPATURA);

    await annuncia(this.attore, "fa-solid fa-video", APP_ACQUISTABILI.watchbox.nome,
      game.i18n.format("CPRX.WatchAvviata", {
        stanza, lato: WATCHBOX_LATO, vd: WATCHBOX_VD_FURTIVITA
      }) + (avanzato ? ` ${game.i18n.localize("CPRX.TempoAvanzato")}` : ""));

    this.render();
  }

  static async #onWatchboxSpegni() {
    if (!this.puoScrivere) return;
    await this.attore.unsetFlag(MODULO, "watchbox");
    this.render();
  }

  /* --- Brainwasher -------------------------------------------------- */

  /**
   * Una sessione al giorno, e il giorno e' quello del mondo: senza quel
   * controllo si preme sette volte di fila e il ciclo di una settimana si
   * chiude in tre secondi.
   */
  static async #onBrainwasherSessione() {
    if (!this.puoScrivere) return;

    if (brainwasherOggiFatta(this.attore)) {
      ui.notifications.warn(game.i18n.localize("CPRX.BwGiaOggi"));
      return;
    }

    const stato = statoBrainwasher(this.attore);
    const sessioni = Math.min(BRAINWASHER_GIORNI, stato.sessioni + 1);

    await this.attore.setFlag(MODULO, "brainwasher",
      { sessioni, ultima: oraMondo(), esito: stato.esito });

    await annuncia(this.attore, "fa-solid fa-head-side-virus",
      APP_ACQUISTABILI.brainwasher.nome,
      game.i18n.format("CPRX.BwSessione", { fatte: sessioni, totale: BRAINWASHER_GIORNI }));

    this.render();
  }

  /**
   * Il ciclo completo: 1d10. Pari, la terapia dura un giorno di meno;
   * dispari, uno di piu' per via dei «blocchi» prodotti dall'app. E' tutto
   * quello che il manuale dice, e il modulo non tocca la terapia — la
   * gestisce il master, come ogni altra cosa del tempo morto.
   */
  static async #onBrainwasherChiudi() {
    if (!this.puoScrivere) return;

    const stato = statoBrainwasher(this.attore);
    if (stato.sessioni < BRAINWASHER_GIORNI) return;

    const dado = await new Roll("1d10").evaluate();
    const pari = dado.total % 2 === 0;
    const esito = pari ? "prima" : "dopo";

    await this.attore.setFlag(MODULO, "brainwasher",
      { sessioni: 0, ultima: null, esito });

    await annuncia(this.attore, "fa-solid fa-head-side-virus",
      APP_ACQUISTABILI.brainwasher.nome,
      game.i18n.format(pari ? "CPRX.BwEsitoPrima" : "CPRX.BwEsitoDopo", { dado: dado.total }),
      [dado]);

    this.render();
  }

  /* --- Elftracker --------------------------------------------------- */

  /** Scrive l'account per intero, nella forma nuova. */
  async #scriviElflines(dati) {
    await this.attore.unsetFlag(MODULO, "elflines");
    await this.attore.setFlag(MODULO, "elflines", { ...dati, versione: 2 });
  }

  /**
   * Gli eurodollari veri che entrano nel gioco: gp, pietre, l'abbonamento.
   * Passano dalla Banca come tutto il resto, con la riga nel registro.
   */
  async #spendiEb(importo, causale) {
    if (!(await paga(this.attore, importo, causale))) {
      ui.notifications.warn(game.i18n.localize("CPRX.SoldiInsufficienti"));
      return false;
    }
    await segnaMovimento(this.attore, {
      id: foundry.utils.randomID(),
      quando: Date.now(), mondo: oraMondo(),
      importo: -Math.abs(importo),
      causale,
      controparte: "Segotari"
    });
    return true;
  }

  static #onEloScheda(event, target) {
    this.stato = { ...this.stato, eloScheda: target.dataset.scheda, eloSali: false, eloMagiaModo: null };
    this.render();
  }

  static #onEloNuovo() {
    this.stato = { ...this.stato, eloCrea: true };
    this.render();
  }

  static #onEloModifica() {
    this.stato = { ...this.stato, modifica: "elflines" };
    this.render();
  }

  static #onEloAnnulla() {
    this.stato = { ...this.stato, modifica: null, eloCrea: false };
    this.render();
  }

  /**
   * La creazione. Il modulo tiene il conto mentre scegli, ma la regola la
   * controlla qui `eloValidaCreazione()`: a un tasto acceso si arriva anche
   * togliendo `disabled` dal DOM.
   */
  static async #onEloCrea() {
    if (!this.puoScrivere) return;
    const radice = this.element;
    const leggi = (nome) => (radice.querySelector(`[name="${nome}"]`)?.value ?? "").trim();
    const nome = leggi("eloNome");
    if (!nome) {
      ui.notifications.warn(game.i18n.localize("CPRX.CampoObbligatorio"));
      return;
    }
    const stat = Object.fromEntries(ELO_STAT.map(k => [k, Number.parseInt(leggi(`eloStat-${k}`), 10)]));
    const abilita = Object.fromEntries(ELO_ABILITA.map(a => [a.chiave, Number.parseInt(leggi(`eloAbil-${a.chiave}`), 10) || 0]));
    const pietra = !!radice.querySelector('[name="eloPietra"]')?.checked;
    if (!pietra) abilita.magia = 0;

    const esito = eloValidaCreazione({ stat, abilita, pietra });
    if (!esito.ok) {
      ui.notifications.warn(game.i18n.format("CPRX.EloCreaNonValida", {
        stat: esito.puntiStat, maxStat: ELO_CREAZIONE.puntiStat,
        abilita: esito.puntiAbilita, maxAbilita: ELO_CREAZIONE.puntiAbilita
      }));
      return;
    }
    if (pietra && !(await this.#spendiEb(ELO_PIETRA_PREZZO, game.i18n.localize("CPRX.EloCausalePietre")))) return;

    const aspira = leggi("eloAspira");
    await this.#scriviElflines({
      nome,
      elfline: leggi("eloElfline"),
      aspira: ELO_TITOLI[aspira] ? aspira : "",
      campo: ELO_LUOGHI[0],
      stat, abilita,
      progressi: [],
      oro: ELO_CREAZIONE.oro,
      pf: null,
      malattia: false,
      zaino: {},
      abbonamento: true,
      magia: { pietre: pietra ? 1 : 0, sintonia: null, corrotta: false, breccia: null },
      creato: Date.now()
    });
    this.stato = { ...this.stato, eloCrea: false, eloScheda: "zaino" };
    this.render();
  }

  /** Nome, Elfline, campo e titolo a cui aspira: il resto non si scrive a mano. */
  static async #onEloSalva() {
    if (!this.puoScrivere) return;
    const stato = statoElflines(this.attore);
    if (!stato || stato.vecchio) return;
    const leggi = (nome) => (this.element.querySelector(`[name="${nome}"]`)?.value ?? "").trim();
    const nome = leggi("eloNome");
    if (!nome) {
      ui.notifications.warn(game.i18n.localize("CPRX.CampoObbligatorio"));
      return;
    }
    const aspira = leggi("eloAspira");
    const campo = leggi("eloCampo");
    await this.attore.setFlag(MODULO, "elflines", {
      nome,
      elfline: leggi("eloElfline"),
      aspira: ELO_TITOLI[aspira] ? aspira : "",
      campo: ELO_LUOGHI.includes(campo) ? campo : stato.campo
    });
    this.stato = { ...this.stato, modifica: null };
    this.render();
  }

  /** Cancella l'account. Le pietre e i gp comprati con eurodollari veri non tornano. */
  static async #onEloElimina() {
    if (!this.puoScrivere) return;
    const ok = await Agent.#chiediConferma(
      game.i18n.localize("CPRX.EloElimina"),
      game.i18n.localize("CPRX.EloEliminaConferma"));
    if (!ok) return;
    await this.attore.unsetFlag(MODULO, "elflines");
    this.stato = { ...this.stato, modifica: null, eloCrea: false, eloScheda: "elfo" };
    this.render();
  }

  static #onEloSaliApri() {
    this.stato = { ...this.stato, eloSali: !this.stato.eloSali };
    this.render();
  }

  /**
   * Sale di un Rango. La scelta arriva da tre posti: una STAT
   * (`data-stat`), un'abilita' (x2) (`data-abilita`), o le due abilita'
   * spuntate. Se `eloSali()` dice no, non si scrive niente.
   */
  static async #onEloSali(event, target) {
    if (!this.puoScrivere) return;
    const stato = statoElflines(this.attore);
    if (!stato || stato.vecchio) return;

    let scelta;
    if (target.dataset.stat) scelta = { stat: target.dataset.stat };
    else if (target.dataset.abilita) scelta = { abilita: [target.dataset.abilita] };
    else {
      const spuntate = [...this.element.querySelectorAll('[name="eloDue"]:checked')].map(c => c.value);
      scelta = { abilita: spuntate };
    }
    const progressi = eloSali(stato, scelta);
    if (!progressi) {
      ui.notifications.warn(game.i18n.localize("CPRX.EloSaliNonValida"));
      return;
    }
    await this.attore.setFlag(MODULO, "elflines", { progressi });
    this.stato = { ...this.stato, eloSali: false };
    this.render();
  }

  /** Toglie l'ultimo Rango: serve a correggere un tasto premuto per sbaglio. */
  static async #onEloScendi() {
    if (!this.puoScrivere) return;
    const stato = statoElflines(this.attore);
    if (!stato || stato.vecchio || !stato.progressi.length) return;
    const ok = await Agent.#chiediConferma(
      game.i18n.localize("CPRX.EloScendi"),
      game.i18n.format("CPRX.EloScendiConferma", { rango: stato.progressi.length }));
    if (!ok) return;
    await this.attore.setFlag(MODULO, "elflines", { progressi: stato.progressi.slice(0, -1) });
    this.render();
  }

  /**
   * I punti ferita. Fuori dal Miasma e fuori combattimento un elfo
   * stabilizzato torna al massimo in un minuto: «pieno» e' quel minuto.
   */
  static async #onEloPf(event, target) {
    if (!this.puoScrivere) return;
    const stato = statoElflines(this.attore);
    if (!stato || stato.vecchio) return;
    const max = eloPf(eloStatAttuali(stato)).max;
    const ora = stato.pf === null ? max : Math.min(stato.pf, max);
    const nuovo = target.dataset.pieno ? max
      : interoFra(ora + (Number.parseInt(target.dataset.delta, 10) || 0), 0, max, ora);
    if (nuovo === ora) return;
    await this.attore.setFlag(MODULO, "elflines", { pf: nuovo >= max ? null : nuovo });
    this.render();
  }

  /**
   * La morte di ELO: si torna all'ultimo campo e si paga la tassa di 2000 gp.
   * Chi non li ha si prende la Revive Sickness — MOVE a 1 — finche' non li
   * paga. I punti ferita tornano pieni: si rinasce.
   */
  static async #onEloMorte() {
    if (!this.puoScrivere) return;
    const stato = statoElflines(this.attore);
    if (!stato || stato.vecchio) return;
    const ok = await Agent.#chiediConferma(
      game.i18n.localize("CPRX.EloMorte"),
      game.i18n.format("CPRX.EloMorteConferma", { tassa: ELO_TASSA_MORTE, campo: stato.campo }));
    if (!ok) return;
    const paga = stato.oro >= ELO_TASSA_MORTE;
    await this.attore.setFlag(MODULO, "elflines", {
      pf: null,
      oro: paga ? stato.oro - ELO_TASSA_MORTE : stato.oro,
      malattia: paga ? stato.malattia : true
    });
    ui.notifications.info(game.i18n.format(paga ? "CPRX.EloMortePagata" : "CPRX.EloMorteMalattia",
      { tassa: ELO_TASSA_MORTE }));
    this.render();
  }

  static async #onEloGuarisci() {
    if (!this.puoScrivere) return;
    const stato = statoElflines(this.attore);
    if (!stato || stato.vecchio || !stato.malattia) return;
    if (stato.oro < ELO_TASSA_MORTE) {
      ui.notifications.warn(game.i18n.format("CPRX.EloOroNonBasta", { gp: ELO_TASSA_MORTE }));
      return;
    }
    await this.attore.setFlag(MODULO, "elflines", { oro: stato.oro - ELO_TASSA_MORTE, malattia: false });
    this.render();
  }

  /** I gp che entrano ed escono a mano: il bottino, la ricompensa, la parte di un PK. */
  static async #onEloOro(event, target) {
    if (!this.puoScrivere) return;
    const stato = statoElflines(this.attore);
    if (!stato || stato.vecchio) return;
    const campo = this.element.querySelector('[name="eloOroImporto"]');
    const importo = interoFra(campo?.value, 0, 999999999, 0);
    if (!importo) return;
    const segno = target.dataset.segno === "-" ? -1 : 1;
    if (segno < 0 && importo > stato.oro) {
      ui.notifications.warn(game.i18n.format("CPRX.EloOroNonBasta", { gp: importo }));
      return;
    }
    await this.attore.setFlag(MODULO, "elflines", { oro: stato.oro + segno * importo });
    this.render();
  }

  /** «Paying to Win»: un eurodollaro, cento gp, quando vuoi. */
  static async #onEloCompraGp(event, target) {
    if (!this.puoScrivere) return;
    const stato = statoElflines(this.attore);
    const eb = Number.parseInt(target.dataset.eb, 10);
    if (!stato || stato.vecchio || !ELO_PACCHI_GP.includes(eb)) return;
    const causale = game.i18n.format("CPRX.EloCausaleGp", { gp: eb * ELO_GP_PER_EB });
    if (!(await this.#spendiEb(eb, causale))) return;
    const dopo = statoElflines(this.attore);
    await this.attore.setFlag(MODULO, "elflines", { oro: dopo.oro + eb * ELO_GP_PER_EB });
    this.render();
  }

  /** L'armeria: si compra coi gp del gioco, non con gli eurodollari. */
  static async #onEloCompra(event, target) {
    if (!this.puoScrivere) return;
    const stato = statoElflines(this.attore);
    const voce = ELO_ARMERIA.find(v => v.chiave === target.dataset.chiave);
    if (!stato || stato.vecchio || !voce) return;
    const lotto = voce.lotto ?? 1;
    const costo = voce.prezzo * lotto;
    if (stato.oro < costo) {
      ui.notifications.warn(game.i18n.format("CPRX.EloOroNonBasta", { gp: costo }));
      return;
    }
    await this.attore.setFlag(MODULO, "elflines", {
      oro: stato.oro - costo,
      zaino: { ...stato.zaino, [voce.chiave]: stato.zaino[voce.chiave] + lotto }
    });
    this.render();
  }

  /** Togliere dallo zaino: una freccia tirata, un'erba mangiata, un'arma persa. Non rende gp. */
  static async #onEloTogli(event, target) {
    if (!this.puoScrivere) return;
    const stato = statoElflines(this.attore);
    const voce = ELO_ARMERIA.find(v => v.chiave === target.dataset.chiave);
    if (!stato || stato.vecchio || !voce || stato.zaino[voce.chiave] <= 0) return;
    await this.attore.setFlag(MODULO, "elflines", {
      zaino: { ...stato.zaino, [voce.chiave]: stato.zaino[voce.chiave] - 1 }
    });
    this.render();
  }

  /**
   * Attivare o sospendere l'abbonamento. Riattivarlo, se il vitto non lo
   * comprende, paga il mese subito: e' cosi' che si torna a giocare.
   */
  static async #onEloAbbonamento() {
    if (!this.puoScrivere) return;
    const stato = statoElflines(this.attore);
    if (!stato || stato.vecchio) return;
    if (!stato.abbonamento && !eloAbbonamentoIncluso(this.attore)) {
      if (!(await this.#spendiEb(ELO_ABBONAMENTO, game.i18n.localize("CPRX.EloAbbonamentoCausale")))) return;
    }
    await this.attore.setFlag(MODULO, "elflines", { abbonamento: !stato.abbonamento });
    this.render();
  }

  /** Le Pietre incantate dal negozio del gioco: 10 eb l'una, 80 le dieci. */
  static async #onEloPietre(event, target) {
    if (!this.puoScrivere) return;
    const stato = statoElflines(this.attore);
    if (!stato || stato.vecchio) return;
    const pacco = target.dataset.pacco === "10";
    const quante = pacco ? ELO_PIETRE_PACCO.quante : 1;
    const prezzo = pacco ? ELO_PIETRE_PACCO.prezzo : ELO_PIETRA_PREZZO;
    if (!(await this.#spendiEb(prezzo, game.i18n.localize("CPRX.EloCausalePietre")))) return;
    const dopo = statoElflines(this.attore);
    await this.attore.setFlag(MODULO, "elflines", { magia: { ...dopo.magia, pietre: dopo.magia.pietre + quante } });
    this.render();
  }

  /**
   * La pietra della Breccia: chi danneggia il Nucleo di una Breccia ne
   * riceve una, **una a settimana**. La settimana e' quella del calendario
   * di gioco.
   */
  static async #onEloBreccia() {
    if (!this.puoScrivere) return;
    const stato = statoElflines(this.attore);
    if (!stato || stato.vecchio) return;
    const settimana = settimanaDiGioco();
    if (stato.magia.breccia === settimana) return;
    await this.attore.setFlag(MODULO, "elflines", {
      magia: { ...stato.magia, pietre: stato.magia.pietre + 1, breccia: settimana }
    });
    this.render();
  }

  /** La prima pietra: tre incantesimi a caso, e l'abilita' Magia. */
  static async #onEloSintonizza() {
    if (!this.puoScrivere) return;
    const stato = statoElflines(this.attore);
    if (!stato || stato.vecchio || stato.magia.sintonia || stato.magia.pietre < 1) return;
    const incantesimi = eloTiraIncantesimi(ELO_INCANTESIMI_NOTI);
    await this.attore.setFlag(MODULO, "elflines", {
      magia: { ...stato.magia, pietre: stato.magia.pietre - 1, sintonia: { incantesimi, potenziato: null } }
    });
    this.render();
  }

  static #onEloMagiaModo(event, target) {
    const modo = target.dataset.modo;
    this.stato = { ...this.stato, eloMagiaModo: this.stato.eloMagiaModo === modo ? null : modo };
    this.render();
  }

  /**
   * Potenziare costa una pietra e vale per un incantesimo solo: potenziarne
   * un altro toglie il potenziamento al primo. Toccare quello gia'
   * potenziato lo riporta normale — anche quello costa una pietra.
   */
  static async #onEloPotenzia(event, target) {
    if (!this.puoScrivere) return;
    const stato = statoElflines(this.attore);
    const sintonia = stato?.magia?.sintonia;
    const chiave = target.dataset.chiave;
    if (!sintonia || stato.magia.pietre < 1 || !sintonia.incantesimi.includes(chiave)) return;
    await this.attore.setFlag(MODULO, "elflines", {
      magia: {
        ...stato.magia,
        pietre: stato.magia.pietre - 1,
        sintonia: { ...sintonia, potenziato: sintonia.potenziato === chiave ? null : chiave }
      }
    });
    this.stato = { ...this.stato, eloMagiaModo: null };
    this.render();
  }

  static async #onEloEvolvi(event, target) {
    if (!this.puoScrivere) return;
    const stato = statoElflines(this.attore);
    const sintonia = stato?.magia?.sintonia;
    if (!sintonia || stato.magia.pietre < 1) return;
    const nuova = eloEvolvi(sintonia, target.dataset.chiave);
    if (!nuova) return;
    await this.attore.setFlag(MODULO, "elflines", {
      magia: { ...stato.magia, pietre: stato.magia.pietre - 1, sintonia: nuova }
    });
    this.stato = { ...this.stato, eloMagiaModo: null };
    this.render();
  }

  /** La corruzione si prende in combattimento e si purifica in una zona sicura: lo dice il tavolo. */
  static async #onEloCorrotta() {
    if (!this.puoScrivere) return;
    const stato = statoElflines(this.attore);
    if (!stato?.magia?.sintonia) return;
    await this.attore.setFlag(MODULO, "elflines", { magia: { ...stato.magia, corrotta: !stato.magia.corrotta } });
    this.render();
  }

  /* --- Big IAAA ----------------------------------------------------- */

  /**
   * L'unico interruttore dell'App, e accende un ActiveEffect vero: il
   * bonus ad Archivistica si somma sulla scheda, non solo qui dentro.
   */
  static async #onIaaaCommuta() {
    if (!this.puoScrivere) return;

    const acceso = !statoBigIaaa(this.attore);
    await this.attore.setFlag(MODULO, "bigiaaa", { acceso });

    if (acceso) await accendiEffetto(this.attore, "bigiaaa");
    else await spegniEffetto(this.attore, "bigiaaa", { forza: true });

    this.render();
  }

  /* --- Netwatch Sentinel -------------------------------------------- */

  static async #onSentQualita(event, target) {
    if (!this.puoScrivere) return;
    const qualita = target.dataset.qualita;
    if (!QUALITA_AGENT[qualita]) return;

    const stato = statoSentinel(this.attore);
    await this.attore.setFlag(MODULO, "sentinel", { ...stato, qualita });
    this.render();
  }

  /**
   * La controscansione. Il manuale dice che chi sospetta di essere stato
   * hackerato tira **Elettronica e Sicurezza** contro il risultato della
   * prova dell'hacker. Quel numero il modulo non ce l'ha — lo sa il master —
   * quindi qui si tira e si mette il totale in chat, che e' esattamente
   * quello che serve al tavolo per confrontarlo.
   */
  static async #onSentScansiona() {
    if (!this.puoScrivere) return;

    const abilita = (this.attore.items ?? []).find(i =>
      /skill/i.test(i.type ?? "") && NOMI_ELETTRONICA.test(i.name ?? ""));
    const livello = Number(abilita?.system?.level ?? 0) || 0;
    const base = statistica(this.attore, abilita?.system?.stat ?? "tech");

    const tiro = await tiroCpr(base + livello);
    const stato = statoSentinel(this.attore);

    await this.attore.setFlag(MODULO, "sentinel", {
      ...stato,
      registro: [...stato.registro, { quando: Date.now(), mondo: oraMondo(), totale: tiro.totale }].slice(-30)
    });

    await annuncia(this.attore, "fa-solid fa-shield-virus", APP_ACQUISTABILI.sentinel.nome,
      game.i18n.format("CPRX.SentTiro", {
        totale: tiro.totale, dado: tiro.dado, modificatore: tiro.modificatore
      }));

    this.render();
  }

  /**
   * Il riavvio del manuale: cinque minuti, il Breacher si stacca e ogni
   * comando installato sparisce. Non tocca la scheda — quello che pulisce
   * sta nella finzione, e il tavolo ne prende atto dalla carta in chat.
   */
  static async #onSentRiavvia() {
    if (!this.puoScrivere) return;

    const stato = statoSentinel(this.attore);
    await this.attore.setFlag(MODULO, "sentinel", { ...stato, riavvio: Date.now() });
    const avanzato = await avanzaTempo(SENTINEL_RIAVVIO);

    await annuncia(this.attore, "fa-solid fa-shield-virus", APP_ACQUISTABILI.sentinel.nome,
      game.i18n.format("CPRX.SentRiavviato", { minuti: SENTINEL_RIAVVIO / 60 })
      + (avanzato ? ` ${game.i18n.localize("CPRX.TempoAvanzato")}` : ""));

    this.render();
  }

  /* --- la striscia di notifica --------------------------------------- */

  /**
   * Toccare la striscia porta dove e' successa la cosa: un filo se c'e' un
   * numero, i recenti del telefono se era una chiamata persa. E' la stessa
   * regola delle notifiche del quadro, e passa dagli stessi due handler.
   */
  static async #onBannerApri(event, target) {
    await this.#segnaStrisciaVista(Number(target.dataset.quando) || Date.now(), { ridisegna: false });

    if (target.dataset.email) {
      this.#vai("zpost", { email: target.dataset.email });
      await segnaPostaLetta(this.attore, target.dataset.email);
      return;
    }

    const numero = target.dataset.numero || "";
    if (numero) {
      this.stato = { app: "messaggi", modifica: null, conversazione: numero };
      this._scorrimento = 0;
      await segnaLetta(this.attore, numero);
      this.render();
      return;
    }

    this.#vai("telefono", { telefonoScheda: "recenti" });
    this.#segnaChiamateViste();
  }

  /**
   * Chiudere la striscia non segna niente per letto: il pallino nell'elenco
   * resta, e il quadro continua a portare la riga. Segna solo che quella
   * striscia l'hai vista, e non ricade piu'.
   */
  static async #onBannerChiudi(event, target) {
    event.stopPropagation();
    await this.#segnaStrisciaVista(Number(target.dataset.quando) || Date.now());
  }

  /**
   * La striscia appena comparsa: scende con l'animazione **solo la prima
   * volta** — un ridisegno a ogni riga archiviata dal postino la faceva
   * ricadere di continuo — e dopo qualche secondo si ritira da sola.
   */
  #gestisciStriscia(banner) {
    if (!banner) return;
    const nodo = this.element.querySelector(".agent-banner");
    if (this._strisciaAnimata === banner.quando) nodo?.classList.add("ferma");
    this._strisciaAnimata = banner.quando;

    if (this._timerStriscia && this._timerStrisciaPer === banner.quando) return;
    window.clearTimeout(this._timerStriscia);
    this._timerStrisciaPer = banner.quando;
    this._timerStriscia = window.setTimeout(() => {
      this._timerStriscia = null;
      this.#segnaStrisciaVista(banner.quando);
    }, STRISCIA_DURATA);
  }

  async #segnaStrisciaVista(quando, { ridisegna = true } = {}) {
    this._bannerChiuso = Math.max(Number(this._bannerChiuso) || 0, quando);
    const gia = Number(this.attore.getFlag(MODULO, "bannerVisto")) || 0;
    // La scrive chi possiede la scheda. Il master che guarda dentro il
    // telefono di un giocatore se la tiene sull'istanza: altrimenti, solo
    // aprendolo, la striscia sparirebbe al giocatore prima che la veda.
    const delGiocatore = game.user.isGM && this.attore.hasPlayerOwner;
    if (this.attore.isOwner && !delGiocatore && quando > gia) {
      await this.attore.setFlag(MODULO, "bannerVisto", quando);
    } else if (ridisegna) {
      this.aggiorna();
    }
  }

  /* --- Braindance Player -------------------------------------------- */

  static async #onBdScegli(event, target) {
    if (!this.puoScrivere) return;
    const stato = statoBraindance(this.attore);
    await this.attore.setFlag(MODULO, "braindance", { ...stato, shard: target.dataset.id });
    this.render();
  }

  /**
   * Avanti e indietro nella libreria. Il riproduttore ha i tre tasti del
   * prototipo, ma qui non c'e' niente da mandare avanti dentro una
   * registrazione: quello che si cambia e' lo shard.
   */
  static async #onBdSalta(event, target) {
    if (!this.puoScrivere) return;

    const libreria = bdArchivio(numeroDi(this.attore));
    if (!libreria.length) return;

    const stato = statoBraindance(this.attore);
    const dove = Math.max(0, libreria.findIndex(v => v.id === stato.shard));
    const passo = target.dataset.verso === "indietro" ? -1 : 1;
    const prossimo = libreria[(dove + passo + libreria.length) % libreria.length];

    await this.attore.setFlag(MODULO, "braindance", { ...stato, shard: prossimo.id });
    this.render();
  }

  static async #onBdFiltro(event, target) {
    if (!this.puoScrivere) return;

    const chiave = target.dataset.filtro;
    if (!BD_FILTRI.includes(chiave)) return;

    const stato = statoBraindance(this.attore);
    await this.attore.setFlag(MODULO, "braindance", {
      ...stato,
      filtri: { ...stato.filtri, [chiave]: !stato.filtri[chiave] }
    });
    this.render();
  }

  /**
   * Riprodurre uno shard. Tre cose, in quest'ordine:
   *
   * 1. il tempo del mondo avanza della durata della registrazione, con la
   *    solita regola — solo se a premere e' un GM, come 4Tify e HusTool;
   * 2. se lo shard ha una soglia si tira **VOL + Resistere a Torture/Droghe**,
   *    che e' l'unica prova che il manuale mette davvero in mano a chi si
   *    infila in testa roba grezza;
   * 3. la carta in chat dice cosa hai visto e a quali sensi eri aperto.
   *
   * Il tiro non decide niente da solo: mette il totale accanto al VD e li
   * lascia al tavolo, esattamente come la controscansione di Sentinel.
   */
  static async #onBdRiproduci() {
    if (!this.puoScrivere) return;

    const stato = statoBraindance(this.attore);
    const libreria = bdArchivio(numeroDi(this.attore));
    const shard = libreria.find(v => v.id === stato.shard) ?? libreria[0];
    if (!shard) return;

    const minuti = Math.max(1, Math.floor(Number(shard.durata) || 1));
    const avanzato = await avanzaTempo(minuti * 60);

    const accesi = BD_FILTRI.filter(c => stato.filtri[c])
      .map(c => game.i18n.localize(`CPRX.BdFiltro${c.charAt(0).toUpperCase()}${c.slice(1)}`));

    const righe = [
      shard.testo || game.i18n.localize("CPRX.BdSenzaTesto"),
      game.i18n.format("CPRX.BdSensi", {
        sensi: accesi.length ? accesi.join(", ") : game.i18n.localize("CPRX.BdNessunSenso")
      })
    ];

    const vd = vdBd(shard);
    if (vd > 0) {
      const abilita = (this.attore.items ?? []).find(i =>
        /skill/i.test(i.type ?? "") && NOMI_RESISTERE.test(i.name ?? ""));
      const livello = Number(abilita?.system?.level ?? 0) || 0;
      const base = statistica(this.attore, abilita?.system?.stat ?? "will");

      const tiro = await tiroCpr(base + livello);
      righe.push(game.i18n.format("CPRX.BdProva", {
        totale: tiro.totale, dado: tiro.dado, modificatore: tiro.modificatore, vd
      }));
      righe.push(game.i18n.localize(tiro.totale >= vd ? "CPRX.BdRetto" : "CPRX.BdCeduto"));
    }

    if (avanzato) righe.push(game.i18n.localize("CPRX.TempoAvanzato"));

    await this.attore.setFlag(MODULO, "braindance", {
      ...stato,
      shard: shard.id,
      visti: [...new Set([...stato.visti, shard.id])].slice(-100)
    });

    await annuncia(this.attore, APP_ACQUISTABILI.braindance.icona,
      `${APP_ACQUISTABILI.braindance.nome} · ${shard.titolo}`, righe.join(" "));

    this.render();
  }

  /* --- Ziggurat Patch Pro ------------------------------------------- */

  static #onPatchScheda(event, target) {
    this.stato = { ...this.stato, patchScheda: target.dataset.scheda };
    this._scorrimento = 0;
    this.render();
  }

  /**
   * Salva l'editor nelle bozze. Se stavi riprendendo una bozza, la
   * aggiorna invece di farne una seconda.
   */
  static async #onPatchBozza() {
    if (!this.puoScrivere) return;

    const campo = this.element.querySelector('[name="patchTesto"]');
    const testo = (campo?.value ?? "").trim().slice(0, GARDEN_CARATTERI);
    if (!testo) return;

    const bozze = bozzePatch(this.attore);
    const indice = bozze.findIndex(v => v.id === this.stato.patchBozza);
    const nuove = indice >= 0
      ? bozze.map((v, i) => (i === indice ? { ...v, testo, mondo: oraMondo() } : v))
      : [...bozze, { id: foundry.utils.randomID(), creato: Date.now(), mondo: oraMondo(), testo }].slice(-40);
    await this.attore.setFlag(MODULO, "patchpro", { bozze: nuove });

    if (campo) campo.value = "";
    this.stato = { ...this.stato, patchBozza: null, patchScheda: "bozze" };
    this.render();
  }

  /** Riprende una bozza nell'editor; toccandola di nuovo la lascia. */
  static #onPatchModifica(event, target) {
    const id = target.dataset.id;
    this.stato = { ...this.stato, patchBozza: this.stato.patchBozza === id ? null : id, patchScheda: "bozze" };
    this._scorrimento = 0;
    this.render();
  }

  static async #onPatchElimina(event, target) {
    if (!this.puoScrivere) return;
    await this.attore.setFlag(MODULO, "patchpro", {
      bozze: bozzePatch(this.attore).filter(v => v.id !== target.dataset.id)
    });
    if (this.stato.patchBozza === target.dataset.id) this.stato.patchBozza = null;
    this.render();
  }

  /**
   * Pubblicare e' pubblicare su Garden: stessa busta, stesso postino. Patch
   * Pro non ha una bacheca sua — sarebbe la seconda verita' che questo
   * modulo evita ovunque. Si pubblica una bozza dall'elenco (`data-id`) o
   * quello che c'e' nell'editor; in tutti e due i casi la bozza se ne va.
   */
  static async #onPatchPubblica(event, target) {
    if (!this.puoScrivere) return;

    const bozze = bozzePatch(this.attore);
    const daElenco = target.dataset.id ? bozze.find(v => v.id === target.dataset.id) : null;
    const campo = this.element.querySelector('[name="patchTesto"]');
    const testo = (daElenco ? daElenco.testo : (campo?.value ?? "")).trim().slice(0, GARDEN_CARATTERI);
    if (!testo) return;
    const via = daElenco?.id ?? this.stato.patchBozza ?? null;

    const mio = await assegnaNumero(this.attore);
    if (!mio) return;

    await invia({
      tipo: TIPO.GARDEN,
      da: mio,
      daAttore: this.attore,
      daNome: identita(this.attore).handle,
      anonimo: false,
      testo
    });

    if (via) {
      await this.attore.setFlag(MODULO, "patchpro", { bozze: bozze.filter(v => v.id !== via) });
    }

    ui.notifications.info(game.i18n.localize("CPRX.GardenPubblicato"));
    this.stato = { ...this.stato, patchScheda: "pubblicate", patchBozza: null };
    this.render();
  }

  /** Un post o una risposta si apre in Garden, dov'e' la conversazione. */
  static #onPatchApriGarden(event, target) {
    this.#vai("garden", { gardenPost: target.dataset.id || null });
  }

  /* ---------------------------------------------------------------- */
  /* Voci di contatti, lavori, note                                    */
  /* ---------------------------------------------------------------- */

  static async #onElimina(event, target) {
    if (!this.puoScrivere) return;
    const id = target.dataset.id;

    const conferma = await Agent.#chiediConferma(
      game.i18n.localize("CPRX.ConfermaEliminaTitolo"),
      game.i18n.localize("CPRX.ConfermaEliminaTesto")
    );
    if (!conferma) return;

    const voci = leggiVoci(this.attore, this.stato.app).filter(v => v.id !== id);
    await scriviVoci(this.attore, this.stato.app, voci);
    if (this.#tornaDentro()) return;
    this.render();
  }

  static async #onSalva() {
    if (!this.puoScrivere) return;

    const def = APP[this.stato.app];
    const voci = leggiVoci(this.attore, this.stato.app);
    const nuovo = this.stato.modifica === "nuovo";

    const dati = {};
    for (const c of def.campi) {
      const campo = this.element.querySelector(`[name="${c.chiave}"]`);
      if (!campo) continue;
      if (c.tipo === "check") dati[c.chiave] = campo.checked;
      else if (c.tipo === "number") dati[c.chiave] = Number(campo.value) || 0;
      else if (c.numero) dati[c.chiave] = normalizzaNumero(campo.value);
      else dati[c.chiave] = campo.value.trim();
    }

    const obbligatorio = def.campi.find(c => c.richiesto);
    if (obbligatorio && !dati[obbligatorio.chiave]) {
      ui.notifications.warn(game.i18n.localize("CPRX.CampoObbligatorio"));
      return;
    }

    if (nuovo) {
      voci.push({
        id: foundry.utils.randomID(),
        creato: Date.now(), mondo: oraMondo(),
        daMaster: game.user.isGM && !this.attore.testUserPermission(game.user, "OWNER", { exact: true }),
        ...dati
      });
    } else {
      const indice = voci.findIndex(v => v.id === this.stato.modifica);
      if (indice >= 0) voci[indice] = { ...voci[indice], ...dati };
    }

    await scriviVoci(this.attore, this.stato.app, voci);
    if (this.#tornaDentro()) return;
    this.stato.modifica = null;
    this.render();
  }

  /* ---------------------------------------------------------------- */
  /* Aspetto e preferenze                                              */
  /* ---------------------------------------------------------------- */

  static async #onScegliTema(event, target) {
    await game.settings.set(MODULO, "tema", target.dataset.tema);
    this.render();
  }

  /* --- Corp Link ----------------------------------------------------- */

  /**
   * L'unica cosa che si preme in Corp Link: cambiare linguetta. Non c'e'
   * nient'altro, ed e' voluto — la Corporazione e il livello del badge li
   * assegna il master dalla console, avvisi, accessi e incarichi li scrive
   * lui nell'archivio aziendale. Da un telefono non ti dai un badge di
   * Arasaka, come non ti metti nel casellario della polizia.
   */
  static #onCorpScheda(event, target) {
    this.stato.corpScheda = target.dataset.scheda;
    this._scorrimento = 0;
    this.render();
  }

  /* --- prima accensione --------------------------------------------- */

  /**
   * Ogni passo si salva prima di passare al successivo. Non e' una comodita':
   * il setup vive su `this._setupPasso`, che muore con la finestra, mentre le
   * risposte stanno sulla scheda — chi chiude a meta' ritrova quello che
   * aveva gia' scritto.
   *
   * Tema e sfondo non passano di qui: hanno i loro tasti, che scrivono
   * subito. Qui ci sono solo i campi di modulo, che vanno letti dal DOM.
   */
  async #salvaPassoSetup(passo) {
    if (!this.puoScrivere) return;
    const leggi = (nome) => this.element.querySelector(`[name="${nome}"]`);

    if (passo === "identita") {
      await this.attore.setFlag(MODULO, "handle", (leggi("handle")?.value ?? "").trim());
      await this.attore.setFlag(MODULO, "nomeVero", (leggi("nomeVero")?.value ?? "").trim());
      await this.attore.setFlag(MODULO, "saluto", leggi("saluto")?.checked ? "nome" : "handle");
    }

    if (passo === "casa" && !eCorporativo(this.attore)) {
      const attuale = this.attore.getFlag(MODULO, "casa") ?? {};
      await this.attore.setFlag(MODULO, "casa", {
        ...attuale,
        alloggio: leggi("alloggio")?.value ?? attuale.alloggio,
        vitto: leggi("vitto")?.value ?? attuale.vitto
      });
    }

    if (passo === "dispositivo") {
      await this.attore.setFlag(MODULO, "agentInterno", !!leggi("agentInterno")?.checked);
      await this.attore.setFlag(MODULO, "gps", !!leggi("gps")?.checked);
    }
  }

  /**
   * Un nome di strada suggerito. Riempie il campo e non salva niente: a
   * salvare ci pensa il passo, come per quello che scrivi a mano. Per questo
   * non ridisegna — un `render()` qui butterebbe via proprio il valore
   * appena messo.
   */
  static #onSetupHandle(event, target) {
    const campo = this.element.querySelector('[name="handle"]');
    if (!campo) return;
    campo.value = target.dataset.handle ?? "";
    campo.focus();
  }

  static async #onSetupAvanti() {
    const passo = SETUP_PASSI[this._setupPasso] ?? SETUP_PASSI[0];

    // Il setup e' cominciato: da qui in poi decide il flag, non l'euristica
    // sul telefono gia' usato. Va scritto **prima** di salvare il passo,
    // altrimenti il primo handle scritto chiude il giro a meta'.
    if (!this.attore.getFlag(MODULO, "setup")) {
      await this.attore.setFlag(MODULO, "setup", { fatto: false, iniziato: Date.now() });
    }

    await this.#salvaPassoSetup(passo);

    if (this._setupPasso < SETUP_PASSI.length - 1) {
      this._setupPasso += 1;
      this.render();
      return;
    }

    // Ultimo passo: il telefono e' configurato. Si apre gia' sbloccato —
    // hai appena finito di averlo in mano, farti rifare l'impronta subito
    // sarebbe stato solo un tasto in piu'.
    await this.attore.setFlag(MODULO, "setup", { fatto: true, quando: Date.now(), mondo: oraMondo() });
    this._setupPasso = 0;
    this._sbloccato = true;
    this.render();
  }

  static #onSetupIndietro() {
    if (this._setupPasso > 0) this._setupPasso -= 1;
    this.render();
  }

  /**
   * Ripristino: il telefono torna come appena comprato e riparte dal setup.
   * Cancella quello che sta sul dispositivo e **non** le App comprate ne' i
   * soldi, che stanno sulla scheda.
   *
   * La conferma non e' cerimonia: qui si perdono rubrica, note, lavori e
   * archivio, e non c'e' modo di rimetterli.
   */
  static async #onRipristina() {
    if (!this.puoScrivere) return;

    const ok = await Agent.#chiediConferma(
      game.i18n.localize("CPRX.Ripristina"),
      game.i18n.localize("CPRX.RipristinaConferma"));
    if (!ok) return;

    await ripristinaAgent(this.attore);
    this.stato = { app: null, modifica: null };
    this._setupPasso = 0;
    this._sbloccato = false;
    this._pagina = 0;
    this.render();
    ui.notifications.info(game.i18n.localize("CPRX.RipristinoFatto"));
  }

  static async #onSalvaPreferenze() {
    const leggi = (nome) => this.element.querySelector(`[name="${nome}"]`);

    await game.settings.set(MODULO, "accento", (leggi("accento")?.value ?? "").trim());
    if (this.puoScrivere) {
      await this.attore.setFlag(MODULO, "handle", (leggi("handle")?.value ?? "").trim());
      await this.attore.setFlag(MODULO, "nomeVero", (leggi("nomeVero")?.value ?? "").trim());
      await this.attore.setFlag(MODULO, "saluto", leggi("saluto")?.checked ? "nome" : "handle");
      await this.attore.setFlag(MODULO, "agentInterno", !!leggi("agentInterno")?.checked);
      await this.attore.setFlag(MODULO, "gps", !!leggi("gps")?.checked);
    }
    this.render();
  }

  /**
   * Gli interruttori della pagina di sistema si premono e basta: niente
   * tasto di conferma, come su un telefono vero. Il proprietario e' l'unico
   * che puo' scrivere sulla propria scheda.
   */
  static async #onCommuta(event, target) {
    if (!this.puoScrivere) return;
    const flag = target.dataset.flag;
    if (!["agentInterno", "gps"].includes(flag)) return;

    await this.attore.setFlag(MODULO, flag, !this.attore.getFlag(MODULO, flag));
    this.render();
  }

  static async #chiediConferma(titolo, contenuto) {
    try {
      return await foundry.applications.api.DialogV2.confirm({
        window: { title: titolo },
        content: `<p>${contenuto}</p>`,
        rejectClose: false,
        modal: true
      });
    } catch (errore) {
      return window.confirm(`${titolo}\n\n${contenuto}`);
    }
  }
}

/* ------------------------------------------------------------------ */
/* La console del master                                                */
/*                                                                      */
/* Si apre quando un GM chiede l'Agent senza avere un token selezionato: */
/* non e' il telefono di nessuno, e' il banco da cui il master gestisce  */
/* il tavolo. Tre cose: la banca, il casellario NCPD e la posta.         */
/*                                                                      */
/* Per scrivere, il master ha due strade — impersonare un attore del     */
/* mondo (e allora e' il suo Agent, con il suo numero, senza niente di   */
/* nuovo sotto) oppure il numero libero, che non ha una scheda dietro e  */
/* il cui archivio e' un'impostazione di mondo.                          */
/* ------------------------------------------------------------------ */

class AgentMaster extends HandlebarsApplicationMixin(ApplicationV2) {

  constructor(opzioni = {}) {
    super(opzioni);
    // `scheda` e' la linguetta aperta, `fascicolo` la scheda NCPD in
    // lavorazione: due cose diverse, due chiavi diverse.
    // La linguetta di partenza si sceglie alla prima resa: con il tavolo
    // vuoto si apre «Tavolo», perche' quasi tutto il resto lavora sui
    // personaggi che ci sono dentro.
    this.stato = {
      scheda: null, bersaglio: "", conversazione: null, fascicolo: null,
      gruppoNome: ""
    };
  }

  static DEFAULT_OPTIONS = {
    id: "cprx-agent-master",
    classes: ["cprx", "cprx-agent", "cprx-agent-master"],
    tag: "div",
    window: {
      title: "CPRX.ConsoleMaster",
      icon: "fa-solid fa-tower-broadcast",
      resizable: true,
      minimizable: true
    },
    // Larga quanto serve a due colonne: le voci scritte a sinistra, e a
    // destra righe con tre campi e due tasti.
    position: { width: 720, height: 720 },
    actions: {
      scheda: AgentMaster.#onScheda,
      fascicoloNuovo: AgentMaster.#onFascicoloNuovo,
      fascicoloApri: AgentMaster.#onFascicoloApri,
      fascicoloSalva: AgentMaster.#onFascicoloSalva,
      fascicoloElimina: AgentMaster.#onFascicoloElimina,
      fascicoloAnnulla: AgentMaster.#onFascicoloAnnulla,
      zigSalva: AgentMaster.#onZigSalva,
      zigElimina: AgentMaster.#onZigElimina,
      // Corp Link
      corpAvvisoSalva: AgentMaster.#onCorpAvvisoSalva,
      corpAvvisoElimina: AgentMaster.#onCorpAvvisoElimina,
      corpAssegna: AgentMaster.#onCorpAssegna,
      corpSospendi: AgentMaster.#onCorpSospendi,
      corpApp: AgentMaster.#onCorpApp,
      // Braindance: la libreria degli shard
      bdSalva: AgentMaster.#onBdSalva,
      bdElimina: AgentMaster.#onBdElimina,
      // Garden: la bacheca, con il cestino del moderatore
      gardenMPubblica: AgentMaster.#onGardenMPubblica,
      gardenMCommentaApri: AgentMaster.#onGardenMCommentaApri,
      gardenMCommenta: AgentMaster.#onGardenMCommenta,
      gardenMCancella: AgentMaster.#onGardenMCancella,
      gardenMCancellaCommento: AgentMaster.#onGardenMCancellaCommento,
      // Tempo, calendario e downtime
      tempoAvanza: AgentMaster.#onTempoAvanza,
      tempoMese: AgentMaster.#onTempoMese,
      tempoImposta: AgentMaster.#onTempoImposta,
      tempoAuto: AgentMaster.#onTempoAuto,
      gigSalva: AgentMaster.#onGigSalva,
      gigElimina: AgentMaster.#onGigElimina,
      gigFiltro: AgentMaster.#onGigFiltro,
      calSalva: AgentMaster.#onCalSalva,
      calElimina: AgentMaster.#onCalElimina,
      calMese: AgentMaster.#onCalMese,
      calGiorno: AgentMaster.#onCalGiorno,
      dtChiudi: AgentMaster.#onDtChiudi,
      riparaDaConsole: AgentMaster.#onRiparaDaConsole,
      revocaStato: AgentMaster.#onRevocaStato,
      riscuotiMese: AgentMaster.#onRiscuotiMese,
      condona: AgentMaster.#onCondona,
      casaSalvaVoce: AgentMaster.#onCasaSalvaVoce,
      casaEliminaVoce: AgentMaster.#onCasaEliminaVoce,
      casaAggiungi: AgentMaster.#onCasaAggiungi,
      mandaImmagine: AgentMaster.#onMandaImmagine,
      togliImmagine: AgentMaster.#onTogliImmagine,
      paga: AgentMaster.#onPaga,
      qgAttiva: AgentMaster.#onQgAttiva,
      qgAccesso: AgentMaster.#onQgAccesso,
      qgPunti: AgentMaster.#onQgPunti,
      qgApprova: AgentMaster.#onQgApprova,
      qgRifiuta: AgentMaster.#onQgRifiuta,
      qgCompra: AgentMaster.#onQgCompra,
      qgTogli: AgentMaster.#onQgTogli,
      qgDepotenzia: AgentMaster.#onQgDepotenzia,
      qgLascia: AgentMaster.#onQgLascia,
      qgSalvaDati: AgentMaster.#onQgSalvaDati,
      qgNelQgMaster: AgentMaster.#onQgNelQgMaster,
      repMuovi: AgentMaster.#onRepMuovi,
      aggiungiGiocatore: AgentMaster.#onAggiungiGiocatore,
      togliGiocatore: AgentMaster.#onTogliGiocatore,
      salvaIdentita: AgentMaster.#onSalvaIdentita,
      rigeneraIdentita: AgentMaster.#onRigeneraIdentita,
      impersona: AgentMaster.#onImpersona,
      postaInvia: AgentMaster.#onPostaInvia,
      richiestaPaga: AgentMaster.#onRichiestaPaga,
      richiestaRifiuta: AgentMaster.#onRichiestaRifiuta,
      postaNuovo: AgentMaster.#onPostaNuovo,
      postaNuovoInvia: AgentMaster.#onPostaNuovoInvia,
      postaElenco: AgentMaster.#onPostaElenco,
      identitaApri: AgentMaster.#onIdentitaApri,
      identitaNuova: AgentMaster.#onIdentitaNuova,
      identitaScegli: AgentMaster.#onIdentitaScegli,
      identitaElimina: AgentMaster.#onIdentitaElimina,
      postaCancella: AgentMaster.#onPostaCancella,
      apriFilo: AgentMaster.#onApriFilo,
      // Le chiamate del numero libero
      masterRispondi: AgentMaster.#onMasterRispondi,
      masterRiaggancia: AgentMaster.#onMasterRiaggancia,
      masterChiama: AgentMaster.#onMasterChiama,
      // La posta di ZPost dal numero libero
      postaModo: AgentMaster.#onPostaModo,
      mailApri: AgentMaster.#onMailApri,
      mailChiudi: AgentMaster.#onMailChiudi,
      mailNuova: AgentMaster.#onMailNuova,
      mailRispondi: AgentMaster.#onMailRispondi,
      mailInvia: AgentMaster.#onMailInvia,
      mailCancella: AgentMaster.#onMailCancella
    }
  };

  static PARTS = { schermo: { template: `modules/${MODULO}/templates/master.hbs` } };

  static istanza = null;

  static apri() {
    if (!game.user.isGM) {
      ui.notifications.warn(game.i18n.localize("CPRX.SoloMaster"));
      return null;
    }
    AgentMaster.istanza ??= new AgentMaster();
    AgentMaster.istanza.render(true);
    return AgentMaster.istanza;
  }

  // Il titolo dice cos'e' e basta: non e' un Agent, e «Agent — Console GM»
  // accanto ad «Agent — Zero» faceva pensare al telefono di qualcuno.
  get title() {
    return game.i18n.localize("CPRX.ConsoleMaster");
  }

  _onRender(context, options) {
    super._onRender?.(context, options);
    applicaTemaA(this.element);

    // Lo scorrimento si conserva: chiudere un fascicolo o pagare qualcuno
    // non deve riportare la lista in cima.
    const schermo = this.element.querySelector(".agent-schermo");
    if (schermo) {
      schermo.scrollTop = this._scorrimento ?? 0;
      schermo.addEventListener("scroll", () => { this._scorrimento = schermo.scrollTop; });
    }

    // Le righe della banca aperte restano aperte dopo un pagamento: il
    // ridisegno rifa' il DOM, e una riga che si richiude da sola a ogni
    // tasto costringe a riaprirla ogni volta.
    this.stato.contiAperti ??= new Set();
    for (const piega of this.element.querySelectorAll("details[data-riga-id]")) {
      piega.addEventListener("toggle", () => {
        if (piega.open) this.stato.contiAperti.add(piega.dataset.rigaId);
        else this.stato.contiAperti.delete(piega.dataset.rigaId);
      });
    }

    // Alloggio e vitto si scrivono appena cambiano: sono due tendine, e un
    // tasto «salva» accanto a ognuna sarebbe un passo che si dimentica.
    for (const tendina of this.element.querySelectorAll("select[data-casa]")) {
      tendina.addEventListener("change", () => AgentMaster.#casaCambia.call(this, tendina));
    }
    // Lo stato di un incarico, dalla riga: stessa idea di casa e vitto.
    for (const tendina of this.element.querySelectorAll("select[data-gig-stato]")) {
      tendina.addEventListener("change", () => AgentMaster.#gigStato.call(this, tendina));
    }

    // Una conversazione appena aperta parte dal fondo: l'ultima riga e'
    // quella a cui si risponde.
    const filoAperto = this.element.querySelector("[data-filo-aperto]")?.dataset.filoAperto ?? null;
    if (schermo && filoAperto && filoAperto !== this._filoScorso) {
      schermo.scrollTop = schermo.scrollHeight;
      this._scorrimento = schermo.scrollTop;
    }
    this._filoScorso = filoAperto;

    this._chiaveVista = JSON.stringify([this.stato.scheda, this.stato.conversazione,
      this.stato.postaVista, this.stato.postaModo, this.stato.mailAperta, this.stato.fascicolo]);
    this.#rimettiCampi();
    this.#avviaSquillo(context.chiamata);
  }

  /**
   * Un ridisegno che non nasce da un gesto del master — un messaggio in
   * arrivo, il postino che archivia, il tempo che passa — non deve buttare
   * via quello che sta scrivendo. E' la trappola 41 dell'Agent, e la console
   * ci cadeva uguale: adesso che ci arrivano chiamate e risposte, ci cadeva
   * di continuo.
   */
  aggiorna() {
    if (!this.rendered) return;
    this._conservaCampi = true;
    return this.render();
  }

  async _preRender(context, options) {
    await super._preRender?.(context, options);
    this._campiSalvati = null;
    if (!this._conservaCampi) return;
    this._conservaCampi = false;
    if (!this.element) return;

    const valori = {};
    const spunte = {};
    for (const campo of this.element.querySelectorAll("input[name], textarea[name], select[name]")) {
      if (campo.type === "checkbox") { spunte[campo.name] = campo.checked; continue; }
      if (CAMPI_NON_CONSERVATI.has(campo.type)) continue;
      if (!(campo.name in valori)) valori[campo.name] = campo.value;
    }
    const attivo = document.activeElement;
    const fuoco = attivo?.name && this.element.contains(attivo)
      ? { nome: attivo.name, inizio: attivo.selectionStart, fine: attivo.selectionEnd }
      : null;
    this._campiSalvati = { chiave: this._chiaveVista, valori, spunte, fuoco };
  }

  #rimettiCampi() {
    const salvati = this._campiSalvati;
    this._campiSalvati = null;
    if (!salvati || salvati.chiave !== this._chiaveVista) return;
    const trova = (nome) => this.element.querySelector(`[name="${CSS.escape(nome)}"]`);
    for (const [nome, valore] of Object.entries(salvati.valori)) {
      const campo = trova(nome);
      if (campo && !CAMPI_NON_CONSERVATI.has(campo.type)) campo.value = valore;
    }
    for (const [nome, acceso] of Object.entries(salvati.spunte)) {
      const campo = trova(nome);
      if (campo?.type === "checkbox") campo.checked = acceso;
    }
    if (salvati.fuoco) {
      const campo = trova(salvati.fuoco.nome);
      if (campo) {
        campo.focus({ preventScroll: true });
        try { campo.setSelectionRange(salvati.fuoco.inizio, salvati.fuoco.fine); } catch { /* non e' testo */ }
      }
    }
  }

  /**
   * La chiamata del numero libero vive nel tempo: uno squillo scade dopo
   * 45 secondi, una telefonata conta i suoi minuti. Un intervallo solo, che
   * scrive il cronometro sul DOM e ridisegna soltanto quando la chiamata
   * cambia faccia — arriva, risponde qualcuno, finisce.
   */
  #avviaSquillo(chiamata) {
    this._facciaChiamata = AgentMaster.#facciaChiamata(chiamata);
    if (!chiamata) {
      window.clearInterval(this._intervalloSquillo);
      this._intervalloSquillo = null;
      return;
    }
    if (this._intervalloSquillo) return;
    this._intervalloSquillo = window.setInterval(() => {
      if (!this.rendered) return;
      const adesso = chiamataMaster();
      if (AgentMaster.#facciaChiamata(adesso) !== this._facciaChiamata) {
        this.aggiorna();
        return;
      }
      for (const nodo of this.element.querySelectorAll("[data-durata-master]")) {
        nodo.textContent = durataDa(adesso?.rispostaQuando);
      }
    }, 1000);
  }

  static #facciaChiamata(c) {
    return c ? `${c.idChiamata}|${c.stato}|${c.connesso}|${c.inArrivo}|${c.partecipanti.length}` : "";
  }

  _onClose(options) {
    window.clearInterval(this._intervalloSquillo);
    this._intervalloSquillo = null;
    super._onClose?.(options);
  }

  /** La striscia della chiamata: sopra a tutte le schede, perche' squilla adesso. */
  #contestoChiamata() {
    const c = chiamataMaster();
    if (!c) return null;
    return {
      inArrivo: c.inArrivo,
      inLinea: c.connesso,
      chiamo: c.uscente && !c.connesso,
      nome: c.nome,
      // Con piu' PNG la striscia dice chi stanno chiamando: il master deve
      // sapere con che voce rispondere prima di premere.
      png: identitaMasterTutte().length > 1 ? c.identitaNome : "",
      durata: durataDa(c.rispostaQuando)
    };
  }

  /**
   * Il master trasloca un personaggio o gli cambia il vitto. Scrive diretto:
   * possiede ogni scheda. Vale anche per un Corporativo — e' il master a
   * decidere dove l'azienda lo mette — e il canone resta zero finche' resta
   * Corporativo.
   */
  static async #casaCambia(tendina) {
    const attore = game.actors.get(tendina.dataset.id);
    const campo = tendina.dataset.casa;
    const tabella = campo === "alloggio" ? alloggi() : vitti();
    if (!attore || !["alloggio", "vitto"].includes(campo) || !tabella[tendina.value]) return;

    const attuale = attore.getFlag(MODULO, "casa") ?? {};
    await attore.setFlag(MODULO, "casa", { ...attuale, [campo]: tendina.value });
    this.render();
  }

  /**
   * Le linguette che lavorano sui personaggi del tavolo: con il tavolo
   * vuoto, in cima a queste compare l'avviso con il tasto per riempirlo.
   */
  static SERVE_TAVOLO = new Set(["banca", "posta", "arena", "stati", "corp"]);

  async _prepareContext() {
    const tavoloVuoto = elencoGiocatori().length === 0;
    this.stato.scheda ??= tavoloVuoto ? "tavolo" : "banca";
    const scheda = this.stato.scheda;

    // L'ordine e' quello dell'uso: prima chi c'e' al tavolo e le cose che
    // si fanno a ogni sessione (scrivere, pagare, far passare il tempo),
    // poi quello che si controlla, poi gli archivi che si compilano una
    // volta e si toccano di rado.
    const voce = (chiave, etichetta, icona, conta = 0) => ({
      chiave, etichetta, icona, conta, attiva: scheda === chiave
    });
    const gruppi = [
      { titolo: game.i18n.localize("CPRX.ConsoleGruppoSessione"), schede: [
        voce("tavolo", game.i18n.localize("CPRX.Tavolo"), "fa-solid fa-users"),
        voce("posta", game.i18n.localize("CPRX.AppMessaggi"), APP.messaggi.icona,
          identitaMasterTutte().reduce((somma, i) => somma + nuoviMaster(i.id).totale, 0)),
        voce("incarichi", game.i18n.localize("CPRX.AppLavori"), APP.lavori.icona),
        voce("banca", game.i18n.localize("CPRX.AppBanca"), APP.banca.icona, richiesteAlMaster().length),
        voce("qg", game.i18n.localize("CPRX.AppQg"), APP.qg.icona, proposteQg().length),
        voce("tempo", game.i18n.localize("CPRX.TempoTitolo"), APP.calendario.icona),
        voce("stati", game.i18n.localize("CPRX.StatiTitolo"), "fa-solid fa-wand-magic-sparkles"),
        voce("arena", game.i18n.localize("CPRX.ArenaTitolo"), APP_ACQUISTABILI.gladiator.icona)
      ] },
      { titolo: game.i18n.localize("CPRX.ConsoleGruppoArchivi"), schede: [
        voce("ncpd", "NCPD", APP_ACQUISTABILI.ncpd.icona),
        voce("ziggurat", game.i18n.localize("CPRX.ConsoleZiggurat"), APP_ACQUISTABILI.ziggurat.icona),
        voce("corp", APP_ACQUISTABILI.corp.nome, APP_ACQUISTABILI.corp.icona),
        voce("braindance", game.i18n.localize("CPRX.BdShard"), APP_ACQUISTABILI.braindance.icona),
        voce("garden", APP_ACQUISTABILI.garden.nome, APP_ACQUISTABILI.garden.icona)
      ] }
    ];
    const aperta = gruppi.flatMap(g => g.schede).find(v => v.attiva);

    const base = {
      gruppi,
      chiamata: this.#contestoChiamata(),
      titoloScheda: aperta?.etichetta ?? "",
      // Una riga sotto le linguette che dice a cosa serve quella aperta:
      // dieci linguette con un'icona e una parola non bastano a capirlo.
      guidaScheda: game.i18n.localize(`CPRX.Guida.${scheda}`),
      avvisoTavolo: tavoloVuoto && AgentMaster.SERVE_TAVOLO.has(scheda)
    };

    // Un colore solo per tutte le linguette: la banca verde, l'NCPD blu e
    // l'arena arancione facevano dieci schermate di dieci colori.
    base.appCorrente = "console";

    switch (scheda) {
      case "ncpd": return { ...base, ...this.#contestoNcpd() };
      case "posta": return { ...base, ...this.#contestoPosta() };
      case "tavolo": return { ...base, ...this.#contestoTavolo() };
      case "ziggurat": return { ...base, ...this.#contestoZiggurat() };
      case "arena": return { ...base, ...this.#contestoArena() };
      case "tempo": return { ...base, ...this.#contestoTempo() };
      case "stati": return { ...base, ...this.#contestoStati() };
      case "corp": return { ...base, ...this.#contestoCorp() };
      case "braindance": return { ...base, ...this.#contestoBraindance() };
      case "garden": return { ...base, ...this.#contestoGarden() };
      case "incarichi": return { ...base, ...this.#contestoIncarichi() };
      case "qg": return { ...base, ...this.#contestoQg() };
      default: return { ...base, ...this.#contestoBanca() };
    }
  }

  /**
   * Gli incarichi del tavolo. Elenco (aperti o chiusi), e il modulo a tre
   * passi: per chi, cosa, paga e stato. Lo stato si cambia anche dalla riga,
   * con una tendina che scrive appena cambia — e' la cosa che il master
   * tocca a ogni sessione, e aprire il modulo per quello era un giro.
   */
  #contestoIncarichi() {
    const chiusi = this.stato.gigFiltro === "chiusi";
    const nomePer = (per) => per === "*"
      ? game.i18n.localize("CPRX.GigPerTutti")
      : (game.actors.get(per)?.name ?? game.i18n.localize("CPRX.GigPerNessuno"));
    const opzioniStato = (stato) => INCARICO_STATI.map(s => ({
      valore: s, etichetta: etichettaStatoIncarico(s), scelto: s === (stato ?? "proposto")
    }));

    const righe = incarichiVoci()
      .filter(v => {
        const finito = v.stato === "concluso" || v.stato === "fallito";
        return chiusi ? finito : !finito;
      })
      .sort((a, b) => (b.creato ?? 0) - (a.creato ?? 0))
      .map(v => ({
        id: v.id,
        titolo: v.titolo || "—",
        committente: v.committente ?? "",
        ricompensa: v.ricompensa ? `${v.ricompensa} eb` : "",
        dettagli: v.dettagli ?? "",
        stato: v.stato ?? "proposto",
        perTutti: v.per === "*",
        perNome: nomePer(v.per),
        stati: opzioniStato(v.stato)
      }));

    let scheda = null;
    if (this.stato.fascicolo) {
      const nuova = this.stato.fascicolo === "nuovo";
      const voce = nuova ? {} : incarichiVoci().find(v => v.id === this.stato.fascicolo) ?? {};
      const per = voce.per ?? "*";
      // Per chi: tutto il tavolo, o uno dei personaggi del tavolo. Se
      // l'incarico e' di qualcuno che dal tavolo e' stato tolto, la sua
      // voce resta nella tendina: aprire il modulo non deve riassegnarlo.
      const persone = elencoGiocatori().map(a => ({ valore: a.id, nome: a.name }));
      if (per !== "*" && !persone.some(p => p.valore === per) && game.actors.get(per)) {
        persone.push({ valore: per, nome: game.actors.get(per).name });
      }
      scheda = {
        nuova,
        id: voce.id ?? "",
        titolo: voce.titolo ?? "",
        committente: voce.committente ?? "",
        ricompensa: voce.ricompensa || "",
        dettagli: voce.dettagli ?? "",
        perTutti: per === "*",
        persone: persone.map(p => ({ ...p, scelto: p.valore === per })),
        stati: opzioniStato(voce.stato)
      };
    }

    return {
      vistaMasterIncarichi: true,
      scheda,
      gigFiltri: [
        { chiave: "aperti", etichetta: game.i18n.localize("CPRX.GigAttivi"), attiva: !chiusi },
        { chiave: "chiusi", etichetta: game.i18n.localize("CPRX.GigCompletati"), attiva: chiusi }
      ],
      incarichi: righe,
      haIncarichi: righe.length > 0,
      tavoloVuoto: elencoGiocatori().length === 0
    };
  }

  /**
   * Il banco del tempo: che giorno e' nel mondo, i tasti per farlo passare,
   * il calendario da riempire e la coda del downtime da smaltire.
   *
   * L'orologio si muove **solo in avanti**, e i tasti lo dicono. Riportare
   * indietro `worldTime` e' un'operazione legittima di Foundry ma qui non
   * c'e': le conseguenze del tempo che passa — il canone — sono gia' state
   * pagate, e riavanzando si ripagherebbero.
   */
  #contestoTempo() {
    const ora = istante();
    const voci = calendarioVoci()
      .slice()
      .sort((a, b) => String(a.giorno).localeCompare(String(b.giorno)));

    // La griglia del mese, la stessa dell'App Calendario: `grigliaMese()` e'
    // una funzione pura e non sa niente di chi la mostra.
    const chiaveOggi = chiaveGiorno(ora);
    const scarto = Number(this.stato.mese) || 0;
    const scelto = this.stato.giorno ?? chiaveOggi;
    const conEventi = new Set(voci.map(v => v.giorno));
    const { primo, celle } = grigliaMese(scarto, ora);
    for (const c of celle) {
      if (c.fuori) continue;
      c.oggi = c.chiave === chiaveOggi;
      c.scelto = c.chiave === scelto;
      c.punto = conEventi.has(c.chiave);
    }
    const eventiGiorno = voci
      .filter(v => v.giorno === scelto)
      .map(v => ({ id: v.id, titolo: v.titolo || "—", testo: v.testo ?? "", privato: !!v.privato }));

    const aperta = this.stato.fascicolo
      ? (this.stato.fascicolo === "nuovo" ? {} : voci.find(v => v.id === this.stato.fascicolo) ?? {})
      : null;

    // La coda: ogni dichiarazione ancora aperta, di chiunque. Non solo la
    // rubrica — chi ha dichiarato ha diritto a una risposta anche se dal
    // tavolo l'hanno tolto.
    const coda = [];
    for (const attore of game.actors) {
      for (const v of downtimeDi(attore)) {
        if (v.stato === "chiuso") continue;
        coda.push({
          attore: attore.id,
          id: v.id,
          nome: identita(attore).handle,
          // La chiave ordina, il numero dell'anno si mostra: due settimane
          // di anni diversi hanno lo stesso numero mostrato.
          chiave: v.settimana,
          settimana: etichettaSettimana(v.settimana),
          etichetta: game.i18n.localize(ATTIVITA[v.attivita]?.etichetta ?? "CPRX.DtAffari"),
          icona: ATTIVITA[v.attivita]?.icona ?? ATTIVITA.affari.icona,
          nota: v.nota ?? ""
        });
      }
    }
    coda.sort((a, b) => a.chiave - b.chiave || a.nome.localeCompare(b.nome));

    return {
      vistaMasterTempo: true,
      dataLunga: formattaData(ora),
      oraDelMondo: ora.toLocaleTimeString(game.i18n.lang,
        { hour: "2-digit", minute: "2-digit", timeZone: "UTC" }),
      settimanaNumero: settimanaDellAnno(),
      mesiAuto: game.settings.get(MODULO, "mesiAuto") !== false,
      // Senza nessuno in rubrica il canone non tocca nessuno e gli avvisi
      // non arrivano da nessuna parte: meglio dirlo che lasciarlo scoprire.
      rubricaVuota: elencoGiocatori().length === 0,

      // I campi partono da dove si e' adesso: chi vuole spostare solo
      // l'anno cambia quattro cifre invece di riscrivere tutto.
      giornoOra: chiaveGiorno(ora),
      orarioOra: `${String(ora.getUTCHours()).padStart(2, "0")}:${
        String(ora.getUTCMinutes()).padStart(2, "0")}`,

      salti: [
        { chiave: "ora", secondi: ORA, etichetta: game.i18n.localize("CPRX.TempoUnOra") },
        { chiave: "giorno", secondi: GIORNO, etichetta: game.i18n.localize("CPRX.TempoUnGiorno") },
        { chiave: "settimana", secondi: SETTIMANA, etichetta: game.i18n.localize("CPRX.TempoUnaSettimana") }
      ],

      intestazioneMese: formattaData(primo, { month: "long", year: "numeric" }).toUpperCase(),
      iniziali: GIORNI_INIZIALI.map(k => game.i18n.localize(k)),
      celle,
      seguente: scarto + 1,
      precedente: scarto - 1,
      tornaOggi: scarto !== 0,
      giornoLungo: formattaData(daChiaveGiorno(scelto) ?? ora,
        { weekday: "long", day: "numeric", month: "long" }),
      eventiGiorno,
      haEventiGiorno: eventiGiorno.length > 0,

      // Un evento nuovo nasce sul giorno toccato nella griglia.
      scheda: aperta ? {
        nuova: this.stato.fascicolo === "nuovo",
        id: aperta.id ?? "",
        titolo: aperta.titolo ?? "",
        giorno: aperta.giorno ?? scelto,
        testo: aperta.testo ?? "",
        // Nuovo: privato. Uno scritto prima che la scelta esistesse: pubblico,
        // perche' i giocatori lo vedevano gia'.
        privato: this.stato.fascicolo === "nuovo" ? true : !!aperta.privato
      } : null,

      coda,
      codaVuota: coda.length === 0
    };
  }

  /** Il Database Urbano: lo sportello unico che consultano i giocatori. */
  #contestoZiggurat() {
    const voci = zigguratDb();
    const aperta = this.stato.fascicolo
      ? (this.stato.fascicolo === "nuovo" ? {} : voci.find(v => v.id === this.stato.fascicolo) ?? {})
      : null;

    return {
      vistaMasterZiggurat: true,
      vuoto: voci.length === 0,
      voci: voci.map(v => ({
        id: v.id,
        nome: v.nome || "—",
        riga: [game.i18n.localize(ZIGGURAT_CATEGORIE[v.categoria] ?? "CPRX.ZigCatServizi"),
               v.citta, v.zona].filter(Boolean).join(" · ")
      })),
      scheda: aperta ? {
        nuova: this.stato.fascicolo === "nuovo",
        id: aperta.id ?? "",
        nome: aperta.nome ?? "",
        citta: aperta.citta ?? "",
        zona: aperta.zona ?? "",
        testo: aperta.testo ?? "",
        categorie: Object.entries(ZIGGURAT_CATEGORIE).map(([chiave, etichetta]) => ({
          chiave,
          etichetta: game.i18n.localize(etichetta),
          scelta: chiave === (aperta.categoria ?? "locali")
        }))
      } : null
    };
  }

  /**
   * L'archivio aziendale e i badge del tavolo. **Corp Link si governa tutta
   * da qui**: nell'App non c'e' un solo tasto di scrittura.
   *
   * Terzo archivio condiviso dopo il casellario NCPD e il Database Urbano, e
   * per la stessa ragione: un avviso di Arasaka non e' di nessun
   * personaggio. Ci scrive solo il master — un giocatore che chiamasse
   * `scriviCorpArchivio()` fallirebbe in silenzio.
   *
   * Tre generi in un archivio solo: avvisi in bacheca, aree con la loro
   * soglia di livello, incarichi con la loro paga. Tenerli in tre
   * impostazioni voleva dire tre volte lo stesso codice.
   *
   * Sotto, chi ha un badge — e li' si assegna: Corporazione, livello,
   * sospensione. Un giocatore non si assume in Arasaka da solo.
   */
  #contestoCorp() {
    const voci = corpArchivio();
    const aperta = this.stato.fascicolo
      ? (this.stato.fascicolo === "nuovo" ? {} : voci.find(v => v.id === this.stato.fascicolo) ?? {})
      : null;

    const nomeCorp = (chiave) =>
      chiave === "*" ? game.i18n.localize("CPRX.CorpTutte")
        : (CORPORAZIONI[chiave]?.nome ?? chiave);

    // L'elenco delle Corporazioni serve due volte — nel modulo dell'archivio
    // e su ogni riga di badge — e in tutte e due i casi con la voce vuota in
    // cima: li' vuol dire «nessuna», qui «a tutte».
    const elencoCorp = (scelta, primo) => [
      primo,
      ...Object.entries(CORPORAZIONI).map(([chiave, def]) => ({
        chiave, nome: def.nome, scelta: chiave === scelta
      }))
    ];

    const badge = [];
    for (const attore of elencoGiocatori()) {
      const corp = statoCorp(attore);
      badge.push({
        attore: attore.id,
        nome: identita(attore).handle,
        corp: corp.scelta ? corp.nome : "",
        haCorp: corp.scelta,
        numero: corp.badge,
        attivo: corp.attivo,
        // Chi ha l'App installata: senza, il badge non lo vede nessuno.
        haApp: appInstallate(attore).includes("corp"),
        corporazioni: elencoCorp(corp.chiave, {
          chiave: "",
          nome: game.i18n.localize("CPRX.CorpNessuna"),
          scelta: !corp.scelta || corp.homebrew
        }),
        nomeLibero: corp.homebrew ? corp.nome : "",
        livelli: Array.from({ length: LIVELLO_CORP_MASSIMO }, (_, i) => ({
          valore: i + 1,
          scelto: corp.scelta && i + 1 === corp.livello
        }))
      });
    }

    return {
      vistaMasterCorp: true,
      vuoto: voci.length === 0,
      voci: voci.map(v => ({
        id: v.id,
        titolo: v.titolo || "—",
        riga: [game.i18n.localize(CORP_TIPI[v.tipo ?? "avviso"]?.etichetta ?? "CPRX.CorpBacheca"),
               nomeCorp(v.corp), v.tag, etichettaQuando(v)].filter(Boolean).join(" · ")
      })),
      badge,
      haBadge: badge.length > 0,
      scheda: aperta ? {
        nuova: this.stato.fascicolo === "nuovo",
        id: aperta.id ?? "",
        titolo: aperta.titolo ?? "",
        testo: aperta.testo ?? "",
        tag: aperta.tag ?? "",
        livello: Number(aperta.livello) || 1,
        importo: Number(aperta.importo) || 0,
        tipi: Object.entries(CORP_TIPI).map(([chiave, def]) => ({
          chiave,
          etichetta: game.i18n.localize(def.etichetta),
          scelto: chiave === (aperta.tipo ?? "avviso")
        })),
        // «Tutte» in cima: un avviso che riguarda chiunque abbia un badge e'
        // il caso piu' frequente, non un'eccezione.
        corporazioni: elencoCorp(aperta.corp, {
          chiave: "*",
          nome: game.i18n.localize("CPRX.CorpTutte"),
          scelta: (aperta.corp ?? "*") === "*"
        })
      } : null
    };
  }

  /**
   * Garden visto dal banco: la bacheca intera, con il cestino su ogni post
   * e su ogni commento. Il master ci scrive diretto — l'impostazione e' di
   * mondo — e firma col nome che sceglie: su una bacheca pubblica parla un
   * PNG, non «il master».
   */
  #contestoGarden() {
    const quando = (voce) => momentoTesto(momento(voce));
    const aperto = this.stato.gardenCommenta ?? null;
    const voci = [...gardenPatch()].reverse().map(v => {
      const commenti = (Array.isArray(v.commenti) ? v.commenti : []).map(c => ({
        id: c.id, autore: c.autore || "—", testo: c.testo ?? "",
        quando: quando(c), master: !!c.master
      }));
      return {
        id: v.id,
        autore: v.autore || "—",
        testo: v.testo ?? "",
        quando: quando(v),
        master: !!v.master,
        cuori: Array.isArray(v.cuori) ? v.cuori.length : 0,
        commenti,
        haCommenti: commenti.length > 0,
        commentaAperto: aperto === v.id
      };
    });
    return {
      vistaMasterGarden: true,
      gardenVuoto: voci.length === 0,
      gardenVoci: voci,
      gardenFirma: this.#firmaGarden()
    };
  }

  /** La firma del master su Garden: quella usata l'ultima volta, o il numero libero. */
  #firmaGarden() {
    return this.stato.gardenFirma
      || identitaMaster().nome
      || game.i18n.localize("CPRX.GardenRedazione");
  }

  /**
   * La libreria degli shard braindance. Quarto archivio condiviso, e vale la
   * stessa regola degli altri tre: cosa c'e' dentro una registrazione lo
   * scrive il master, e nell'App non c'e' un tasto per aggiungerne.
   *
   * Uno shard puo' girare per la citta' (`a: "*"`) oppure essere arrivato a
   * un numero solo — la stessa forma dell'archivio aziendale, dove una voce
   * con `corp: "*"` vale per chiunque abbia un badge.
   *
   * Il VD e' facoltativo: lasciato a zero vale quello del genere, e un BD
   * nero aggiunto di fretta chiede comunque la prova.
   */
  #contestoBraindance() {
    const voci = bdArchivio();
    const aperta = this.stato.fascicolo
      ? (this.stato.fascicolo === "nuovo" ? {} : voci.find(v => v.id === this.stato.fascicolo) ?? {})
      : null;

    // I numeri del tavolo, piu' «a chiunque» in cima: uno shard che gira per
    // la citta' e' il caso normale, non l'eccezione.
    const destinatari = [
      { chiave: "*", nome: game.i18n.localize("CPRX.BdChiunque"), scelta: (aperta?.a ?? "*") === "*" }
    ];
    for (const attore of elencoGiocatori()) {
      const numero = numeroDi(attore);
      if (!numero) continue;
      destinatari.push({
        chiave: numero,
        nome: `${identita(attore).handle} · ${numero}`,
        scelta: aperta?.a === numero
      });
    }

    const nomeA = (a) => a && a !== "*"
      ? (identita(attorePerNumero(a)).handle || a)
      : game.i18n.localize("CPRX.BdChiunque");

    return {
      vistaMasterBd: true,
      vuoto: voci.length === 0,
      voci: voci.map(v => ({
        id: v.id,
        titolo: v.titolo || "—",
        // «VD 0» su una registrazione legale non e' un dato, e' rumore: la
        // soglia si scrive solo quando c'e'.
        riga: [game.i18n.localize(BD_GENERI[genereBd(v)].etichetta),
               `${Math.max(1, Math.floor(Number(v.durata) || 1))}′`,
               vdBd(v) ? `VD ${vdBd(v)}` : null,
               nomeA(v.a), v.autore].filter(Boolean).join(" · ")
      })),
      scheda: aperta ? {
        nuova: this.stato.fascicolo === "nuovo",
        id: aperta.id ?? "",
        titolo: aperta.titolo ?? "",
        autore: aperta.autore ?? "",
        meta: aperta.meta ?? "",
        testo: aperta.testo ?? "",
        durata: Math.max(1, Math.floor(Number(aperta.durata) || 5)),
        vd: Number(aperta.vd) || 0,
        generi: Object.entries(BD_GENERI).map(([chiave, def]) => ({
          chiave,
          etichetta: game.i18n.localize(def.etichetta),
          scelto: chiave === genereBd(aperta)
        })),
        destinatari
      } : null
    };
  }

  /**
   * Gli effetti accesi sui personaggi del tavolo, e il tasto per spegnerli.
   *
   * Serve perche' nessuno di questi scade da solo in modo affidabile: il
   * consulto MedScan muore quando l'orologio del mondo passa la sua ora, e
   * se il tavolo non fa avanzare il tempo non ci arriva mai; la marcatura
   * 4Tify resta finche' non si spende il dado; la citta' di Ziggurat non
   * scade affatto. Senza questa scheda l'unico modo era la console.
   *
   * Gira su **tutti** gli attori, non sulla rubrica del tavolo: un effetto
   * si accende dall'App e non chiede il permesso a nessun elenco, quindi
   * puo' benissimo stare su un attore che in rubrica non c'e' — un NPC, un
   * personaggio appena creato, uno tolto dall'elenco dopo. Legarlo alla
   * rubrica voleva dire non poterlo piu' spegnere, che e' esattamente cio'
   * che questa scheda esiste per evitare. La rubrica decide solo l'ordine,
   * cosi' i personaggi del tavolo restano in cima.
   */
  #contestoStati() {
    const righe = [];
    const inRubrica = elencoGiocatori();
    const primi = new Set(inRubrica.map(a => a.id));
    const tutti = [...inRubrica, ...game.actors.filter(a => !primi.has(a.id))];

    for (const attore of tutti) {
      const medscan = statoMedscan(attore);
      const fortify = statoFortify(attore);
      const ziggurat = statoZiggurat(attore);
      const stati = [];

      if (medscan) {
        const def = MEDSCAN_LIVELLI[medscan.livello];
        stati.push({
          flag: "medscan",
          nome: APP_ACQUISTABILI.medscan.nome,
          testo: game.i18n.localize(def?.etichetta ?? "CPRX.MedscanPronto"),
          // Un consulto gia' scaduto resta scritto sulla scheda finche'
          // qualcuno non lo toglie: qui si vede, e si toglie.
          scaduto: medscan.scaduto,
          nota: medscan.scaduto
            ? game.i18n.localize("CPRX.StatiScaduto")
            : game.i18n.format("CPRX.StatiRestano", {
                minuti: Math.max(0, Math.round((medscan.fino - (game.time?.worldTime ?? 0)) / 60))
              })
        });
      }

      if (fortify) {
        stati.push({
          flag: "fortify",
          nome: APP_ACQUISTABILI.fortify.nome,
          testo: fortify.bersaglio,
          nota: game.i18n.localize("CPRX.StatiDadoInPiu")
        });
      }

      if (ziggurat) {
        stati.push({
          flag: "ziggurat",
          nome: APP_ACQUISTABILI.ziggurat.nome,
          testo: ziggurat.citta,
          nota: game.i18n.localize("CPRX.StatiNonScade"),
          // Si vede, ma non si spegne: e' l'App comprata, non un buff.
          fisso: true
        });
      }

      // Le App del DLC che lasciano uno stato scritto sulla scheda. Due si
      // spengono da qui, una no: Big IAAA e' l'App comprata, come Ziggurat.
      if (statoWatchbox(attore)) {
        stati.push({
          flag: "watchbox",
          nome: APP_ACQUISTABILI.watchbox.nome,
          testo: statoWatchbox(attore).stanza,
          nota: game.i18n.format("CPRX.StatiWatch", { vd: WATCHBOX_VD_FURTIVITA })
        });
      }

      const bw = statoBrainwasher(attore);
      if (bw.sessioni > 0) {
        stati.push({
          flag: "brainwasher",
          nome: APP_ACQUISTABILI.brainwasher.nome,
          testo: game.i18n.format("CPRX.BwSessione",
            { fatte: bw.sessioni, totale: BRAINWASHER_GIORNI }),
          nota: game.i18n.localize("CPRX.StatiNonScade")
        });
      }

      if (statoBigIaaa(attore)) {
        stati.push({
          flag: "bigiaaa",
          nome: APP_ACQUISTABILI.bigiaaa.nome,
          testo: `+${IAAA_BONUS_GRANDE}`,
          nota: game.i18n.localize("CPRX.StatiNonScade"),
          fisso: true
        });
      }

      if (stati.length) righe.push({ id: attore.id, nome: identita(attore).handle, stati });
    }

    return {
      vistaMasterStati: true,
      vuoto: righe.length === 0,
      righe
    };
  }

  /**
   * L'arena vista dal banco: chi ha un gladiatore, come sta andando, e la
   * possibilita' di staccare la spina a un Agent bruciato per sbaglio.
   */
  #contestoArena() {
    const righe = elencoGiocatori().map(a => {
      const glad = gladiatoreDi(a);
      const bilancio = arenaBilancio(a);
      return {
        id: a.id,
        nome: identita(a).handle,
        gladiatore: glad?.name ?? "",
        haGladiatore: !!glad,
        distrutto: agentDistrutto(a),
        ...bilancio
      };
    });

    return {
      vistaMasterArena: true,
      vuoto: righe.length === 0,
      righe,
      danno: game.settings.get(MODULO, "dannoArena") || "2d6"
    };
  }

  /** La banca del master: paga o addebita chiunque sia in rubrica. */
  #contestoBanca() {
    const giocatori = elencoGiocatori();
    const spese = giocatori.map(a => statoCasa(a));
    const tabAlloggi = alloggi();
    const tabVitti = vitti();

    return {
      vistaMasterBanca: true,
      richieste: richiesteAlMaster().map(v => {
        const chi = game.actors.get(v.daAttore) ?? attorePerNumero(v.da);
        return {
          id: v.idVoce,
          nome: chi ? identita(chi).handle : (v.daNome || v.da),
          // A quale PNG l'hanno chiesta: con un PNG solo non serve dirlo.
          png: identitaMasterTutte().length > 1
            ? (identitaMaster(v._identita).nome || identitaMaster(v._identita).numero)
            : "",
          importo: Math.floor(Number(v.richiesta.importo)),
          causale: v.richiesta.causale || game.i18n.localize("CPRX.BancaSenzaCausale"),
          quando: etichettaQuando(v),
          pagabile: !!chi
        };
      }),
      giocatori: giocatori.map((a, i) => {
        const eddies = trovaEddies(a);
        return {
          id: a.id,
          nome: identita(a).handle,
          numero: numeroDi(a) || "—",
          eddies: eddies.valore === null ? "—" : eddies.valore,
          eddiesNoti: eddies.valore !== null,
          mensile: spese[i].totale,
          // Dove vive e quanto costa, in una riga che si legge a riga chiusa.
          casaRiga: spese[i].corporativo
            ? `${etichettaCasa(tabAlloggi[spese[i].alloggio])} · ${game.i18n.localize("CPRX.ConsoleCasaPagata")}`
            : `${etichettaCasa(tabAlloggi[spese[i].alloggio])} · ${spese[i].totale} eb/${game.i18n.localize("CPRX.ConsoleMese")}`,
          corporativo: spese[i].corporativo,
          alloggi: Object.entries(tabAlloggi).map(([chiave, def]) => ({
            chiave, nome: etichettaCasa(def), costo: def.canone,
            scelto: chiave === spese[i].alloggio
          })),
          vitti: Object.entries(tabVitti).map(([chiave, def]) => ({
            chiave, nome: etichettaCasa(def), costo: def.costo,
            scelto: chiave === spese[i].vitto
          })),
          aperta: this.stato.contiAperti?.has(a.id) ?? false,
          arretrati: spese[i].arretrati
        };
      }),
      // Il canone di tutti insieme: e' il numero che serve per decidere se
      // far scattare il mese.
      canoneTavolo: spese.reduce((t, s) => t + s.totale, 0),
      vuoto: giocatori.length === 0,
      mesiAuto: game.settings.get(MODULO, "mesiAuto") !== false,
      ...this.#contestoTabelleCasa()
    };
  }

  /**
   * Alloggi e vitto: le righe del manuale col canone modificabile, piu' le
   * voci homebrew. Sta nella Banca perche' e' li' che si riscuote il mese.
   *
   * Il canone di serie resta scritto accanto a quello in vigore: chi cambia
   * un prezzo deve poter vedere da cosa e' partito, e rimetterlo a posto.
   */
  #contestoTabelleCasa() {
    const riga = (chiave, def, costo) => {
      const cambiato = def.base !== undefined && def.base !== costo;
      return {
        chiave,
        nome: etichettaCasa(def),
        costo,
        base: def.base ?? null,
        cambiato,
        homebrew: !!def.homebrew,
        // Il tasto toglie una voce homebrew o rimette il prezzo di serie:
        // su una riga del manuale mai toccata non c'e' niente da fare.
        rimovibile: !!def.homebrew || cambiato
      };
    };

    return {
      casaGruppi: [
        {
          chiave: "alloggi",
          titolo: game.i18n.localize("CPRX.CasaAlloggio"),
          segnaposto: game.i18n.localize("CPRX.CasaNuovoAlloggio"),
          voci: Object.entries(alloggi()).map(([c, d]) => riga(c, d, d.canone))
        },
        {
          chiave: "vitti",
          titolo: game.i18n.localize("CPRX.CasaVitto"),
          segnaposto: game.i18n.localize("CPRX.CasaNuovoVitto"),
          voci: Object.entries(vitti()).map(([c, d]) => riga(c, d, d.costo))
        }
      ]
    };
  }

  /**
   * Il casellario si compila qui e solo qui. Dall'Agent di un personaggio si
   * legge e basta: un telefono non mette gente nel casellario della polizia.
   */
  #contestoNcpd() {
    const voci = schedario();
    const aperta = this.stato.fascicolo
      ? (this.stato.fascicolo === "nuovo" ? {} : voci.find(v => v.id === this.stato.fascicolo) ?? {})
      : null;

    return {
      vistaMasterNcpd: true,
      vuoto: voci.length === 0,
      voci: voci.map(v => ({
        id: v.id,
        nome: v.nome || "—",
        riga: [v.alias, v.taglia ? `${v.taglia} eb` : ""].filter(Boolean).join(" · ")
      })),
      scheda: aperta ? {
        nuova: this.stato.fascicolo === "nuovo",
        id: aperta.id ?? "",
        nome: aperta.nome ?? "",
        alias: aperta.alias ?? "",
        taglia: aperta.taglia ?? "",
        mandati: aperta.mandati ?? "",
        precedenti: aperta.precedenti ?? ""
      } : null
    };
  }

  /**
   * La posta del numero libero, rifatta perche' non si capiva. Prima era
   * una colonna sola con dentro tutto insieme — identita', elenco, filo,
   * spunte, campo, tre modi di mandare — e quale di quelle cose fosse
   * attiva dipendeva da uno stato che sullo schermo non si vedeva.
   *
   * Adesso le schermate sono tre, una alla volta, come su un telefono:
   *
   * | `postaVista` | cosa c'e' |
   * |---|---|
   * | `elenco` (di serie) | le conversazioni, e il tasto «Nuovo messaggio» |
   * | un filo aperto (`conversazione`) | le bolle e la risposta, nient'altro |
   * | `nuovo` | a chi, come lo ricevono, cosa |
   *
   * «Come lo ricevono» e' una tendina che dice per esteso le due cose —
   * ognuno in privato, oppure tutti in una chat di gruppo — e compare solo
   * quando i destinatari sono piu' di uno: prima erano due tasti uno
   * accanto all'altro, e nessuno sapeva quale premere.
   */
  #contestoPosta() {
    const master = identitaMaster();
    const mioNumero = normalizzaNumero(master.numero);
    const fili = new Map();

    for (const voce of trafficoMaster()) {
      if (voce.tipo !== TIPO.SMS && voce.tipo !== TIPO.CHIAMATA) continue;
      const uscente = normalizzaNumero(voce.da) === mioNumero;
      const diGruppo = !!voce.idGruppo;
      const numero = diGruppo ? null : (uscente ? voce.a : voce.da);
      if (!diGruppo && !numero) continue;

      const chiave = diGruppo ? chiaveGruppo(voce.idGruppo) : numero;
      const filo = fili.get(chiave)
        ?? { chiave, numero, gruppo: diGruppo, membri: [], nomeGruppo: "", voci: [], ultimo: 0, nonLetti: 0 };

      if (diGruppo) {
        const membri = membriDi(voce);
        if (membri.length) filo.membri = membri;
        if (voce.nomeGruppo) filo.nomeGruppo = voce.nomeGruppo;
      }

      // Di una telefonata resta una riga sola: lo squillo. Le altre voci
      // della catena — risposta, chiusura — sono contabilita'.
      if (voce.tipo === TIPO.CHIAMATA && voce.stato !== "squilla") continue;

      filo.voci.push({ ...voce, uscente });
      filo.ultimo = Math.max(filo.ultimo, voce.quando);
      if (!uscente && voce.tipo === TIPO.SMS && voce.quando > (master.letti[chiave] ?? 0)) filo.nonLetti += 1;
      fili.set(chiave, filo);
    }

    const nomeFilo = (f) => f.gruppo
      ? (f.nomeGruppo || nomeGruppoPredefinito(f.membri))
      : (attorePerNumero(f.numero)?.name || f.numero);

    const testoVoce = (v) => {
      if (v.tipo === TIPO.CHIAMATA) {
        return game.i18n.localize(v.uscente ? "CPRX.MasterChiamataFatta" : "CPRX.MasterChiamataRicevuta");
      }
      return v.testo || (v.immagine ? game.i18n.localize("CPRX.ImmagineAnteprima") : "");
    };

    const elenco = [...fili.values()]
      .filter(f => f.voci.length)
      .sort((a, b) => b.ultimo - a.ultimo)
      .map(f => {
        const ultima = f.voci[f.voci.length - 1];
        const nome = nomeFilo(f);
        return {
          chiave: f.chiave,
          gruppo: f.gruppo,
          nome,
          iniziale: iniziali(nome),
          anteprima: (ultima.uscente ? `${game.i18n.localize("CPRX.MasterTu")}: ` : "")
            + testoVoce(ultima).slice(0, 70),
          quando: etichettaQuando(ultima),
          nuovo: f.nonLetti > 0
        };
      });

    const destinatari = elencoGiocatori()
      .filter(a => numeroDi(a))
      .map(a => ({ numero: numeroDi(a), nome: identita(a).handle }));

    const chiave = this.stato.conversazione;
    const aperto = chiave ? fili.get(chiave) : null;
    const vista = chiave ? "filo" : (this.stato.postaVista === "nuovo" ? "nuovo" : "elenco");

    const filoNome = aperto ? nomeFilo(aperto)
      : (eChiaveGruppo(chiave) ? "" : (attorePerNumero(chiave)?.name || chiave || ""));

    return {
      vistaMasterPosta: true,
      ...this.#contestoMail(master, mioNumero),
      nome: master.nome,
      numero: master.numero,
      configurata: !!master.numero,
      ...this.#contestoPng(master),
      immagine: this.stato.immagine ?? "",
      destinatari,
      haDestinatari: destinatari.length > 0,
      smsNuovi: elenco.filter(f => f.nuovo).length,

      postaElenco: vista === "elenco",
      postaNuovo: vista === "nuovo",
      postaFilo: vista === "filo",

      fili: elenco,
      haFili: elenco.length > 0,

      // Il filo aperto, anche quando non ha ancora righe archiviate: subito
      // dopo il primo messaggio la copia arriva quando la deposita il
      // postino, e nel frattempo la schermata deve gia' essere quella della
      // conversazione, non tornare al modulo vuoto.
      conversazione: vista === "filo" ? {
        chiave,
        gruppo: eChiaveGruppo(chiave),
        nome: filoNome || chiave,
        numero: eChiaveGruppo(chiave) ? "" : chiave,
        // Si chiama una persona, non sei: in un gruppo il tasto non c'e'.
        chiamabile: !eChiaveGruppo(chiave) && !!attorePerNumero(chiave),
        membriTesto: aperto?.gruppo
          ? aperto.membri
              .map(n => (n === mioNumero
                ? master.nome || game.i18n.localize("CPRX.GruppoIo")
                : (attorePerNumero(n)?.name || n)))
              .join(", ")
          : "",
        voci: (aperto?.voci ?? []).map(v => ({
          uscente: v.uscente,
          chiamata: v.tipo === TIPO.CHIAMATA,
          mittente: aperto.gruppo && !v.uscente
            ? (attorePerNumero(v.da)?.name || v.daNome || v.da)
            : "",
          testo: testoVoce(v),
          immagine: v.tipo === TIPO.SMS ? (v.immagine ?? "") : "",
          ora: etichettaQuando(v),
          // Una richiesta di soldi al numero libero: Paga e Rifiuta finche'
          // e' aperta, poi una riga che lo dice.
          richiesta: !v.uscente && eRichiesta(v)
            ? { id: v.idVoce, importo: Math.floor(Number(v.richiesta.importo)),
                aperta: !master.richiesteChiuse.includes(v.idVoce) }
            : null
        })),
        vuoto: !aperto?.voci.length
      } : null
    };
  }

  /**
   * I PNG del master: chi parla dalla console. Una fila di pillole — una
   * per PNG, col pallino se gli e' arrivato qualcosa — e il modulo per
   * crearne uno o cambiarne nome e numero. Senza PNG il modulo e' l'unica
   * cosa sulla scheda: non c'e' niente da cui scrivere.
   */
  #contestoPng(master) {
    const tutte = identitaMasterTutte();
    const modo = !tutte.length ? "nuova" : (this.stato.identitaModulo ?? null);
    const squilla = chiamataMaster();
    return {
      pngs: tutte.map(i => ({
        id: i.id,
        nome: i.nome || i.numero || "—",
        iniziale: iniziali(i.nome || i.numero || "?"),
        numero: i.numero,
        attiva: i.id === master.id,
        nuovi: nuoviMaster(i.id).totale,
        squilla: squilla?.identita === i.id && squilla.inArrivo
      })),
      haPng: tutte.length > 0,
      piuPng: tutte.length > 1,
      identitaModulo: modo ? {
        nuova: modo === "nuova",
        nome: modo === "nuova" ? "" : master.nome,
        numero: modo === "nuova" ? (this.stato.identitaProposto ?? "") : master.numero,
        annullabile: tutte.length > 0
      } : null
    };
  }

  /**
   * La posta di ZPost dal numero libero. Le mail stanno nello stesso
   * archivio dei messaggi (`identitaMaster().filo`) ma non si mescolano:
   * sul telefono di chi riceve finiscono in ZPost e non in Messaggi, e qui
   * hanno la loro linguetta. Prima la console le scartava del tutto — una
   * mail di un giocatore al numero libero veniva archiviata e non la
   * vedeva nessuno.
   */
  #contestoMail(master, mioNumero) {
    const lette = new Set(master.mailLette);
    const nomeDi = (numero, ripiego = "") =>
      attorePerNumero(numero)?.name || ripiego || numero || "—";
    const senzaOggetto = game.i18n.localize("CPRX.ZpostSenzaOggetto");

    const mail = trafficoMaster()
      .filter(v => v.tipo === TIPO.EMAIL)
      .map(v => ({ ...v, uscente: normalizzaNumero(v.da) === mioNumero }));
    const nuove = mail.filter(v => !v.uscente && !lette.has(v.idVoce)).length;

    const modoMail = this.stato.postaModo === "mail";
    if (!modoMail) return { modoMail: false, mailNuove: nuove };

    const aperta = mail.find(v => v.idVoce === this.stato.mailAperta) ?? null;
    const risposta = this.stato.mailA ?? null;

    return {
      modoMail: true,
      mailNuove: nuove,
      mailAperta: aperta ? {
        idVoce: aperta.idVoce,
        uscente: aperta.uscente,
        oggetto: aperta.oggetto || senzaOggetto,
        da: aperta.uscente ? (aperta.daNome || master.nome) : nomeDi(aperta.da, aperta.daNome),
        a: aperta.uscente ? nomeDi(aperta.a, aperta.aNome) : master.nome,
        testo: aperta.testo ?? "",
        quando: momentoTesto(momento(aperta))
      } : null,
      mailScrivi: !aperta && !!this.stato.mailScrivi,
      mailRisposta: risposta ? { nome: risposta.nome } : null,
      mailOggetto: this.stato.mailOggetto ?? "",
      mailFirma: this.stato.mailFirma ?? master.nome,
      mailElenco: mail.slice().reverse().map(v => ({
        idVoce: v.idVoce,
        uscente: v.uscente,
        chi: v.uscente ? nomeDi(v.a, v.aNome) : nomeDi(v.da, v.daNome),
        oggetto: v.oggetto || senzaOggetto,
        quando: momentoTesto(momento(v)),
        nuova: !v.uscente && !lette.has(v.idVoce),
        aperta: aperta?.idVoce === v.idVoce
      })),
      haMail: mail.length > 0
    };
  }

  /**
   * Chi sono i giocatori, con quale scheda il master vuole parlare, e la
   * loro reputazione.
   *
   * La REP sta qui e non in una scheda sua perche' e' una riga per persona,
   * come il numero: una linguetta intera per un `+1` con un motivo sarebbe
   * stata una linguetta per niente.
   */
  #contestoTavolo() {
    const dentro = new Set(elencoGiocatori().map(a => a.id));
    return {
      vistaMasterTavolo: true,
      giocatori: elencoGiocatori().map(a => {
        const { valore } = trovaReputazione(a);
        return {
          id: a.id, nome: a.name, numero: numeroDi(a) || "—",
          repNota: valore !== null,
          rep: valore,
          repLivello: valore === null ? "" : game.i18n.localize(livelloRep(valore).etichetta)
        };
      }),
      vuoto: dentro.size === 0,
      // Candidati: ogni attore con un numero che non e' gia' in rubrica.
      candidati: game.actors
        .filter(a => !dentro.has(a.id))
        .map(a => ({ id: a.id, nome: a.name, numero: numeroDi(a) || "—" }))
        .sort((a, b) => a.nome.localeCompare(b.nome))
    };
  }

  /**
   * Muove la reputazione di uno. Il motivo si scrive, e non e' un
   * optional: nel registro del sistema la colonna c'e', e una riga senza
   * motivo fra sei mesi non dice niente a nessuno.
   *
   * Il master possiede ogni scheda, quindi scrive diretto — e passa da
   * `deltaLedgerProperty()`, che aggiorna valore e registro insieme.
   */
  static async #onRepMuovi(event, target) {
    const attore = game.actors.get(target.dataset.id);
    if (!attore) return;

    const quanto = Number(target.dataset.quanto);
    const motivo = (this.element.querySelector(
      `[name="repMotivo-${target.dataset.id}"]`)?.value ?? "").trim();

    if (!(await muoviReputazione(attore, quanto, motivo))) {
      ui.notifications.warn(game.i18n.localize("CPRX.RepNonScrivibile"));
      return;
    }

    const campo = this.element.querySelector(`[name="repMotivo-${target.dataset.id}"]`);
    if (campo) campo.value = "";

    Agent.istanze.get(attore.id)?.aggiorna();
    this.render();
  }

  static #onScheda(event, target) {
    this.stato.scheda = target.dataset.scheda;
    this.stato.conversazione = null;
    this.stato.fascicolo = null;
    this.render();
  }

  /* --- casellario NCPD --------------------------------------------- */

  static #onFascicoloNuovo() {
    this.stato.fascicolo = "nuovo";
    this.render();
  }

  static #onFascicoloApri(event, target) {
    this.stato.fascicolo = target.dataset.id;
    this.render();
  }

  static #onFascicoloAnnulla() {
    this.stato.fascicolo = null;
    this.render();
  }

  /* --- Database Urbano e arena ------------------------------------- */

  static async #onZigSalva() {
    const leggi = (nome) => (this.element.querySelector(`[name="${nome}"]`)?.value ?? "").trim();
    const nome = leggi("zigNome");
    if (!nome) {
      ui.notifications.warn(game.i18n.localize("CPRX.CampoObbligatorio"));
      return;
    }

    const dati = {
      nome,
      citta: leggi("zigCitta"),
      zona: leggi("zigZona"),
      categoria: leggi("zigCategoria") || "locali",
      testo: leggi("zigTesto")
    };

    const voci = zigguratDb();
    if (this.stato.fascicolo === "nuovo") {
      voci.push({ id: foundry.utils.randomID(), ...dati });
    } else {
      const indice = voci.findIndex(v => v.id === this.stato.fascicolo);
      if (indice >= 0) voci[indice] = { ...voci[indice], ...dati };
    }

    await scriviZigguratDb(voci);
    this.stato.fascicolo = null;
    this.render();
  }

  /**
   * Il Quartier Generale dal banco. Qui si fa tutto quello che il telefono
   * di un giocatore non fa: dare i PMQG alla squadra, approvare le proposte,
   * comprare e togliere migliorie, dire chi ci vive, scrivere com'e' fatto.
   * Spento, la scheda ha solo l'interruttore: un tavolo che non usa il QG
   * non deve vedersi dodici migliorie davanti.
   */
  #contestoQg() {
    const qg = statoQg();
    const proposte = proposteQg().map(p => {
      const prova = opQg(qg, { azione: p.tipo, chiave: p.chiave });
      return {
        id: p.id, attore: p.attoreId, chi: p.chi,
        cosa: game.i18n.format(p.tipo === "potenzia" ? "CPRX.QgPropostaPotenzia" : "CPRX.QgPropostaCompra",
          { nome: game.i18n.localize(`CPRX.Qg_${p.chiave}`) }),
        // Una proposta che adesso non passa resta in elenco, col perche':
        // i punti possono arrivare dopo.
        blocco: prova.errore ? game.i18n.localize(`CPRX.QgErrore_${prova.errore}`) : ""
      };
    });

    const migliorie = Object.keys(QG_MIGLIORIE).map(chiave => {
      const costruita = chiave in qg.migliorie;
      const livello = qg.migliorie[chiave] ?? 0;
      const massimo = potenziamentiMassimi(qg, chiave);
      return {
        chiave,
        nome: game.i18n.localize(`CPRX.Qg_${chiave}`),
        nota: game.i18n.localize(`CPRX.Qg_${chiave}_Nota`),
        costruita, livello, massimo,
        potenziabile: costruita && livello < massimo,
        haPotenziamenti: livello > 0,
        abbordabile: qg.pmqg >= QG_COSTO
      };
    });

    const giocatori = elencoGiocatori().map(a => {
      const casa = statoCasa(a);
      return { id: a.id, nome: identita(a).handle, nelQg: casa.nelQg, sconto: casa.sconto };
    });

    return {
      vistaMasterQg: true,
      qgAttivo: qg.attivo,
      qgAccesso: qg.accesso,
      pmqg: qg.pmqg,
      costo: QG_COSTO,
      qgNome: qg.nome, qgLuogo: qg.luogo, qgDescrizione: qg.descrizione,
      qgNote: qg.note, qgLetti: qg.letti,
      postazionePersa: qg.postazionePersa,
      proposte, haProposte: proposte.length > 0,
      costruite: migliorie.filter(m => m.costruita),
      disponibili: migliorie.filter(m => !m.costruita),
      giocatori, tavoloVuoto: giocatori.length === 0,
      registro: qg.registro.slice(-10).reverse().map(r => ({
        testo: testoRegistroQg(r), quando: etichettaQuando(r)
      }))
    };
  }

  /**
   * Esegue un ordine sul QG, lo scrive e avvisa il tavolo quando c'e' da
   * avvisare: punti arrivati, una miglioria nuova. Torna il risultato di
   * `opQg()`, cosi' chi chiama sa se e' andata.
   */
  async #eseguiQg(ordine, { chi = "" } = {}) {
    const esito = opQg(statoQg(), { ...ordine, chi, ora: { quando: Date.now(), mondo: oraMondo() } });
    if (esito.errore) {
      if (esito.errore !== "niente") ui.notifications.warn(game.i18n.localize(`CPRX.QgErrore_${esito.errore}`));
      return esito;
    }
    await scriviQg(esito.qg);
    if (esito.avviso === "postazione") ui.notifications.warn(game.i18n.localize("CPRX.QgRegPostazioneVia"));

    let titolo = null;
    if (ordine.azione === "punti" && ordine.delta > 0) {
      titolo = game.i18n.format("CPRX.QgAvvisoPunti", { n: ordine.delta });
    } else if (ordine.azione === "compra" || ordine.azione === "potenzia") {
      const nome = game.i18n.localize(`CPRX.Qg_${ordine.chiave}`);
      titolo = game.i18n.format(ordine.azione === "compra" ? "CPRX.QgAvvisoCompra" : "CPRX.QgAvvisoPotenzia", { nome });
    }
    if (titolo) {
      const testo = game.i18n.format("CPRX.QgAvvisoTesto", { n: esito.qg.pmqg });
      for (const attore of elencoGiocatori()) {
        await segnaAvviso(attore, { app: "qg", icona: APP.qg.icona, squilla: true, titolo, testo });
      }
    }
    return esito;
  }

  static async #onQgAttiva() {
    await this.#eseguiQg({ azione: "attivo", valore: !statoQg().attivo });
    this.render();
  }

  static async #onQgAccesso() {
    await this.#eseguiQg({ azione: "accesso", valore: !statoQg().accesso });
    this.render();
  }

  /** Dare o togliere PMQG: l'importo dal campo, o quello scritto sul tasto. */
  static async #onQgPunti(event, target) {
    const campo = this.element.querySelector('[name="qgImporto"]');
    const importo = Math.abs(Math.floor(Number(target.dataset.importo ?? campo?.value) || 0));
    if (!importo) {
      ui.notifications.warn(game.i18n.localize("CPRX.QgImportoMancante"));
      return;
    }
    const motivo = this.element.querySelector('[name="qgMotivo"]')?.value?.trim() ?? "";
    const esito = await this.#eseguiQg({
      azione: "punti", delta: target.dataset.segno === "meno" ? -importo : importo, motivo
    });
    if (!esito.errore && campo) campo.value = "";
    this.render();
  }

  /** Approvare una proposta e' comprarla a nome di chi l'ha fatta, e chiuderla. */
  static async #onQgApprova(event, target) {
    const attore = game.actors.get(target.dataset.attore);
    const elenco = attore?.getFlag(MODULO, "qgProposte") ?? [];
    const proposta = elenco.find(p => p.id === target.dataset.id);
    if (!proposta) return;
    const esito = await this.#eseguiQg({ azione: proposta.tipo, chiave: proposta.chiave },
      { chi: identita(attore).handle });
    if (esito.errore) return;
    await attore.setFlag(MODULO, "qgProposte", elenco.filter(p => p.id !== proposta.id));
    this.render();
  }

  static async #onQgRifiuta(event, target) {
    const attore = game.actors.get(target.dataset.attore);
    const elenco = attore?.getFlag(MODULO, "qgProposte") ?? [];
    const proposta = elenco.find(p => p.id === target.dataset.id);
    if (!proposta) return;
    await attore.setFlag(MODULO, "qgProposte", elenco.filter(p => p.id !== proposta.id));
    await segnaAvviso(attore, {
      app: "qg", icona: APP.qg.icona,
      titolo: game.i18n.format("CPRX.QgAvvisoRifiutata", { nome: game.i18n.localize(`CPRX.Qg_${proposta.chiave}`) }),
      testo: ""
    });
    this.render();
  }

  /** Il master compra o potenzia da se': la squadra ha deciso al tavolo. */
  static async #onQgCompra(event, target) {
    const tipo = target.dataset.tipo === "potenzia" ? "potenzia" : "compra";
    await this.#eseguiQg({ azione: tipo, chiave: target.dataset.chiave });
    this.render();
  }

  /**
   * Togliere una miglioria e' perderla: distrutta, sgomberata, rubata. I
   * punti non tornano, ed e' il manuale — per questo chiede conferma.
   */
  static async #onQgTogli(event, target) {
    const nome = game.i18n.localize(`CPRX.Qg_${target.dataset.chiave}`);
    const si = await AgentMaster.#chiediConferma(
      game.i18n.format("CPRX.QgTogliTitolo", { nome }), game.i18n.localize("CPRX.QgTogliTesto"));
    if (!si) return;
    await this.#eseguiQg({ azione: "togli", chiave: target.dataset.chiave });
    this.render();
  }

  static async #onQgDepotenzia(event, target) {
    await this.#eseguiQg({ azione: "depotenzia", chiave: target.dataset.chiave });
    this.render();
  }

  static async #onQgLascia() {
    await this.#eseguiQg({ azione: "lascia" });
    this.render();
  }

  static async #onQgSalvaDati() {
    const leggi = (nome) => this.element.querySelector(`[name="${nome}"]`)?.value ?? "";
    await this.#eseguiQg({
      azione: "dati", nome: leggi("qgNome").trim(), luogo: leggi("qgLuogo").trim(),
      descrizione: leggi("qgDescrizione"), note: leggi("qgNote"), letti: leggi("qgLetti")
    });
    this.render();
  }

  /** Chi vive nel QG: lo dice il giocatore dall'App, o il master da qui. */
  static async #onQgNelQgMaster(event, target) {
    const attore = game.actors.get(target.dataset.id);
    if (!attore) return;
    const attuale = attore.getFlag(MODULO, "casa") ?? {};
    await attore.setFlag(MODULO, "casa", { ...attuale, nelQg: !attuale.nelQg });
    Agent.istanze.get(attore.id)?.aggiorna();
    this.render();
  }

  /* --- Corp Link: archivio aziendale e badge --- */

  static async #onCorpAvvisoSalva() {
    const leggi = (nome) => (this.element.querySelector(`[name="${nome}"]`)?.value ?? "").trim();
    const titolo = leggi("corpTitolo");
    if (!titolo) {
      ui.notifications.warn(game.i18n.localize("CPRX.CampoObbligatorio"));
      return;
    }

    const tipo = CORP_TIPI[leggi("corpTipo")] ? leggi("corpTipo") : "avviso";
    const dati = {
      tipo,
      titolo,
      testo: leggi("corpTesto"),
      tag: leggi("corpTag"),
      corp: leggi("corpDestinataria") || "*",
      // Un accesso porta la soglia, un incarico la paga: le due chiavi
      // restano sulla voce anche quando non le legge nessuno, e costano
      // meno di tre archivi da tenere allineati.
      livello: Math.max(1, Math.min(LIVELLO_CORP_MASSIMO, Number(leggi("corpLivelloArea")) || 1)),
      importo: Math.max(0, Math.floor(Number(leggi("corpImporto")) || 0))
    };

    const voci = corpArchivio();
    if (this.stato.fascicolo === "nuovo") {
      voci.push({ id: foundry.utils.randomID(), quando: Date.now(), mondo: oraMondo(), ...dati });
    } else {
      const indice = voci.findIndex(v => v.id === this.stato.fascicolo);
      if (indice >= 0) voci[indice] = { ...voci[indice], ...dati };
    }

    await scriviCorpArchivio(voci);
    this.stato.fascicolo = null;
    this.render();
  }

  static async #onCorpAvvisoElimina(event, target) {
    const id = target.dataset.id;
    await scriviCorpArchivio(corpArchivio().filter(v => v.id !== id));
    if (this.stato.fascicolo === id) this.stato.fascicolo = null;
    this.render();
  }

  /* --- Braindance: la libreria degli shard --- */

  static async #onBdSalva() {
    const leggi = (nome) => (this.element.querySelector(`[name="${nome}"]`)?.value ?? "").trim();
    const titolo = leggi("bdTitolo");
    if (!titolo) {
      ui.notifications.warn(game.i18n.localize("CPRX.CampoObbligatorio"));
      return;
    }

    const dati = {
      titolo,
      autore: leggi("bdAutore"),
      meta: leggi("bdMeta"),
      testo: leggi("bdTesto"),
      genere: BD_GENERI[leggi("bdGenere")] ? leggi("bdGenere") : "legale",
      durata: Math.max(1, Math.floor(Number(leggi("bdDurata")) || 5)),
      // Zero vuol dire «quello del genere»: `vdBd()` ci pensa, e un BD nero
      // aggiunto senza toccare il campo chiede comunque la prova.
      vd: Math.max(0, Math.floor(Number(leggi("bdVd")) || 0)),
      a: leggi("bdDestinatario") || "*"
    };

    const voci = bdArchivio();
    if (this.stato.fascicolo === "nuovo") {
      voci.push({ id: foundry.utils.randomID(), quando: Date.now(), mondo: oraMondo(), ...dati });
    } else {
      const indice = voci.findIndex(v => v.id === this.stato.fascicolo);
      if (indice >= 0) voci[indice] = { ...voci[indice], ...dati };
    }

    await scriviBdArchivio(voci);
    this.stato.fascicolo = null;
    this.render();
  }

  static async #onBdElimina(event, target) {
    const id = target.dataset.id;
    await scriviBdArchivio(bdArchivio().filter(v => v.id !== id));
    if (this.stato.fascicolo === id) this.stato.fascicolo = null;
    this.render();
  }

  /* --- Garden ------------------------------------------------------- */

  /** La firma si rilegge dal campo a ogni gesto, e resta per il prossimo. */
  #leggiFirma() {
    const campo = this.element.querySelector('[name="gardenFirma"]');
    const firma = (campo?.value ?? "").trim();
    if (firma) this.stato.gardenFirma = firma;
    return this.#firmaGarden();
  }

  static async #onGardenMPubblica() {
    const campo = this.element.querySelector('[name="gardenTesto"]');
    const testo = (campo?.value ?? "").trim();
    if (!testo) return;
    await eseguiGarden({
      azione: "pubblica",
      id: foundry.utils.randomID(),
      autore: this.#leggiFirma(),
      numero: identitaMaster().numero,
      testo,
      quando: Date.now(),
      mondo: oraMondo(),
      master: true
    });
    this.render();
  }

  static #onGardenMCommentaApri(event, target) {
    this.#leggiFirma();
    const id = target.dataset.id;
    this.stato.gardenCommenta = this.stato.gardenCommenta === id ? null : id;
    this.render();
  }

  static async #onGardenMCommenta(event, target) {
    const campo = this.element.querySelector('[name="gardenCommento"]');
    const testo = (campo?.value ?? "").trim();
    if (!testo) return;
    await eseguiGarden({
      azione: "commenta",
      id: target.dataset.id,
      idCommento: foundry.utils.randomID(),
      autore: this.#leggiFirma(),
      numero: identitaMaster().numero,
      testo,
      quando: Date.now(),
      mondo: oraMondo(),
      master: true
    });
    this.stato.gardenCommenta = null;
    this.render();
  }

  static async #onGardenMCancella(event, target) {
    const conferma = await AgentMaster.#chiediConferma(
      game.i18n.localize("CPRX.GardenCancella"),
      game.i18n.localize("CPRX.GardenCancellaTesto"));
    if (!conferma) return;
    await eseguiGarden({ azione: "cancella", id: target.dataset.id, master: true });
    this.render();
  }

  static async #onGardenMCancellaCommento(event, target) {
    await eseguiGarden({
      azione: "cancellaCommento", id: target.dataset.id,
      idCommento: target.dataset.commento, master: true
    });
    this.render();
  }


  /**
   * Assegna il badge: Corporazione e livello. Il master possiede ogni
   * scheda, quindi scrive diretto — nessuna busta, come per l'accredito
   * della banca.
   *
   * Il nome scritto a mano vince sull'elenco: se hai preso la penna, e'
   * quello che volevi. Con l'elenco su «nessuna» e il campo vuoto il badge
   * si toglie del tutto.
   */
  static async #onCorpAssegna(event, target) {
    const attore = game.actors.get(target.dataset.attore);
    if (!attore) return;

    const riga = target.closest("[data-riga]") ?? this.element;
    const leggi = (nome) => (riga.querySelector(`[name="${nome}"]`)?.value ?? "").trim();

    const chiave = CORPORAZIONI[leggi("corpQuale")] ? leggi("corpQuale") : "";
    const nome = leggi("corpNomeLibero");
    const attuale = attore.getFlag(MODULO, "corp") ?? {};

    await attore.setFlag(MODULO, "corp", {
      ...attuale,
      chiave: nome ? "" : chiave,
      nome: nome || "",
      colore: nome ? (attuale.colore || COLORI_CORP[0]) : "",
      livello: Math.max(1, Math.min(LIVELLO_CORP_MASSIMO, Number(leggi("corpLivelloBadge")) || 2))
    });

    Agent.istanze.get(attore.id)?.aggiorna();
    this.render();
  }

  /**
   * Sospende o riattiva un badge. Un badge sospeso non apre piu' niente: e'
   * il senso di sospenderlo, e lo fa l'azienda — che al tavolo e' il master.
   */
  static async #onCorpSospendi(event, target) {
    const attore = game.actors.get(target.dataset.attore);
    if (!attore) return;

    const attuale = attore.getFlag(MODULO, "corp") ?? {};
    await attore.setFlag(MODULO, "corp", { ...attuale, attivo: attuale.attivo === false });
    Agent.istanze.get(attore.id)?.aggiorna();
    this.render();
  }

  /**
   * Installa o toglie Corp Link sull'Agent di qualcuno. E' l'App che mette
   * il datore di lavoro, quindi il tasto sta qui e non nello Store del
   * giocatore. Resta comprata per sempre, come tutte: toglierla e' toglierla
   * dalla schermata.
   */
  static async #onCorpApp(event, target) {
    const attore = game.actors.get(target.dataset.attore);
    if (!attore) return;

    const installate = appInstallate(attore);
    const ce = installate.includes("corp");

    if (ce) {
      await attore.setFlag(MODULO, "appInstallate", installate.filter(c => c !== "corp"));
    } else {
      await attore.setFlag(MODULO, "appPossedute",
        [...new Set([...appPossedute(attore), "corp"])]);
      await attore.setFlag(MODULO, "appInstallate", [...installate, "corp"]);
    }

    Agent.istanze.get(attore.id)?.aggiorna();
    this.render();
  }

  /* --- tempo, calendario, downtime --- */

  /**
   * Fa passare il tempo del mondo. Chiama `game.time.advance` e basta: le
   * conseguenze — canone, avvisi — non stanno qui ma nell'hook
   * `updateWorldTime`, cosi' scattano anche quando l'orologio lo muove
   * qualcun altro (un modulo di calendario, una macro, la barra di Foundry).
   */
  static async #onTempoAvanza(event, target) {
    const secondi = Number(target.dataset.secondi);
    if (!Number.isFinite(secondi) || secondi <= 0) return;

    try {
      await game.time.advance(secondi);
    } catch (errore) {
      console.warn("cprx-agent | tempo non avanzabile:", errore);
      return;
    }
    this.render();
  }

  /** Salta al primo del mese prossimo. Il conto sta in `secondiAlMeseProssimo()`. */
  static async #onTempoMese() {
    const secondi = secondiAlMeseProssimo();
    if (secondi <= 0) return;

    try {
      await game.time.advance(secondi);
    } catch (errore) {
      console.warn("cprx-agent | tempo non avanzabile:", errore);
      return;
    }
    this.render();
  }

  /**
   * Mette la data a mano. Chi ambienta nel 2045 e chi nel 2074 non deve
   * arrivarci a colpi di «+1 mese»: si scrive dove si vuole stare e ci si
   * va, avanti o indietro che sia.
   *
   * Il salto e' marcato con `SALTO_MANUALE`, quindi **non fa scattare
   * niente**: nessun canone, nessun avviso. Spostare l'ambientazione di
   * trent'anni non e' trent'anni di affitto non pagato.
   */
  static async #onTempoImposta() {
    const leggi = (nome) => (this.element.querySelector(`[name="${nome}"]`)?.value ?? "").trim();
    const quando = tempoDaData(leggi("tempoGiorno"), leggi("tempoOrario") || "00:00");

    if (quando === null) {
      ui.notifications.warn(game.i18n.localize("CPRX.TempoDataStorta"));
      return;
    }

    const delta = quando - (game.time?.worldTime ?? 0);
    if (delta === 0) return;

    // Indietro si torna, ma vale la pena dirlo: quello che e' gia' successo
    // resta successo, e riavanzando il mese riscatta.
    if (delta < 0) {
      const conferma = await AgentMaster.#chiediConferma(
        game.i18n.localize("CPRX.TempoImposta"),
        game.i18n.localize("CPRX.TempoIndietroTesto")
      );
      if (!conferma) return;
    }

    try {
      await game.time.advance(delta, { [SALTO_MANUALE]: true });
    } catch (errore) {
      console.warn("cprx-agent | data non impostabile:", errore);
      return;
    }

    ui.notifications.info(game.i18n.format("CPRX.TempoImpostata", {
      data: formattaData(istante())
    }));
    this.render();
  }

  /** L'interruttore del canone automatico, dalla console invece che dalle impostazioni. */
  static async #onTempoAuto() {
    await game.settings.set(MODULO, "mesiAuto",
      !(game.settings.get(MODULO, "mesiAuto") !== false));
    this.render();
  }

  /** Sfoglia i mesi: `data-mese` e' lo scarto da adesso, come nell'App. */
  static #onCalMese(event, target) {
    this.stato.mese = Number(target.dataset.mese) || 0;
    if (this.stato.mese === 0) this.stato.giorno = null;
    this.stato.fascicolo = null;
    this.render();
  }

  /** Tocca un giorno: sotto la griglia compaiono i suoi eventi. */
  static #onCalGiorno(event, target) {
    this.stato.giorno = target.dataset.giorno;
    this.stato.fascicolo = null;
    this.render();
  }

  static async #onCalSalva() {
    const leggi = (nome) => (this.element.querySelector(`[name="${nome}"]`)?.value ?? "").trim();
    const titolo = leggi("calTitolo");
    if (!titolo) {
      ui.notifications.warn(game.i18n.localize("CPRX.CampoObbligatorio"));
      return;
    }

    // Il campo e' un `input type="date"`, che parla gia' in `YYYY-MM-DD`:
    // e' la stessa chiave con cui gli eventi si agganciano ai giorni.
    const giorno = leggi("calGiorno");
    if (!daChiaveGiorno(giorno)) {
      ui.notifications.warn(game.i18n.localize("CPRX.TempoDataStorta"));
      return;
    }

    // Chi lo vede: la tendina dice le due cose per esteso. Un evento nuovo
    // nasce privato — un appunto che finisce per sbaglio sul telefono di
    // tutti e' peggio di un evento che il master deve ancora pubblicare.
    const privato = leggi("calVisibilita") !== "tavolo";
    const dati = { titolo, giorno, testo: leggi("calTesto"), privato };
    const voci = calendarioVoci();
    let eraPrivato = true;

    if (this.stato.fascicolo === "nuovo") {
      voci.push({ id: foundry.utils.randomID(), ...dati });
    } else {
      const indice = voci.findIndex(v => v.id === this.stato.fascicolo);
      if (indice >= 0) {
        eraPrivato = !!voci[indice].privato;
        voci[indice] = { ...voci[indice], ...dati };
      }
    }

    await scriviCalendario(voci);

    // Il tavolo lo sa quando un evento diventa suo: appena creato pubblico,
    // o quando un appunto viene reso pubblico. Una correzione a un evento
    // gia' pubblico non squilla di nuovo.
    if (!privato && eraPrivato) {
      const quando = formattaData(daChiaveGiorno(giorno) ?? istante(),
        { weekday: "short", day: "numeric", month: "short" });
      for (const attore of elencoGiocatori()) {
        await segnaAvviso(attore, {
          app: "calendario", icona: APP.calendario.icona, squilla: true,
          titolo: game.i18n.format("CPRX.CalAvvisoNuovo", { titolo }),
          testo: quando
        });
      }
    }
    this.stato.fascicolo = null;
    // La griglia va dove sta l'evento appena salvato: chi lo ha spostato a
    // un altro mese lo deve vedere li', non cercarlo.
    const data = daChiaveGiorno(giorno);
    const ora = istante();
    this.stato.giorno = giorno;
    this.stato.mese = (data.getUTCFullYear() - ora.getUTCFullYear()) * 12
      + (data.getUTCMonth() - ora.getUTCMonth());
    this.render();
  }

  /* --- Incarichi ---------------------------------------------------- */

  /**
   * Avvisa chi ha l'incarico: tutto il tavolo o la scheda a cui e' dato.
   * Un incarico nuovo squilla; un cambio di stato lascia solo la riga nel
   * quadro — chi gioca lo deve sapere, ma non serve suonargli il telefono.
   */
  static async #avvisaIncarico(voce, chiave, { squilla = false, persone = null } = {}) {
    const titolo = game.i18n.format(chiave, {
      titolo: voce.titolo, stato: etichettaStatoIncarico(voce.stato)
    });
    for (const attore of persone ?? destinatariIncarico(voce)) {
      await segnaAvviso(attore, {
        app: "lavori", icona: APP.lavori.icona, squilla,
        titolo, testo: voce.committente ?? ""
      });
    }
  }

  static async #onGigSalva() {
    const leggi = (nome) => (this.element.querySelector(`[name="${nome}"]`)?.value ?? "").trim();
    const titolo = leggi("gigTitolo");
    if (!titolo) {
      ui.notifications.warn(game.i18n.localize("CPRX.CampoObbligatorio"));
      return;
    }
    const per = leggi("gigPer") || "*";
    const stato = INCARICO_STATI.includes(leggi("gigStato")) ? leggi("gigStato") : "proposto";
    const dati = {
      titolo, per, stato,
      committente: leggi("gigCommittente"),
      ricompensa: Math.max(0, Number(leggi("gigRicompensa")) || 0),
      dettagli: leggi("gigDettagli")
    };

    const voci = incarichiVoci();
    if (this.stato.fascicolo === "nuovo") {
      const voce = { id: foundry.utils.randomID(), creato: Date.now(), mondo: oraMondo(), ...dati };
      voci.push(voce);
      await scriviIncarichi(voci);
      await AgentMaster.#avvisaIncarico(voce, "CPRX.GigAvvisoNuovo", { squilla: true });
    } else {
      const indice = voci.findIndex(v => v.id === this.stato.fascicolo);
      if (indice < 0) return;
      const prima = voci[indice];
      const voce = { ...prima, ...dati };
      voci[indice] = voce;
      await scriviIncarichi(voci);

      // Chi lo riceve adesso e prima non l'aveva lo sente come nuovo; chi
      // l'aveva gia' sente solo il cambio di stato, se c'e' stato.
      const primaIds = new Set(destinatariIncarico(prima).map(a => a.id));
      const nuovi = destinatariIncarico(voce).filter(a => !primaIds.has(a.id));
      if (nuovi.length) {
        await AgentMaster.#avvisaIncarico(voce, "CPRX.GigAvvisoNuovo", { squilla: true, persone: nuovi });
      }
      if ((prima.stato ?? "proposto") !== stato) {
        const vecchi = destinatariIncarico(voce).filter(a => primaIds.has(a.id));
        await AgentMaster.#avvisaIncarico(voce, "CPRX.GigAvvisoStato", { persone: vecchi });
      }
    }
    this.stato.fascicolo = null;
    this.render();
  }

  /** La tendina dello stato su una riga: scrive appena cambia. */
  static async #gigStato(tendina) {
    const stato = tendina.value;
    if (!INCARICO_STATI.includes(stato)) return;
    const voci = incarichiVoci();
    const indice = voci.findIndex(v => v.id === tendina.dataset.gigStato);
    if (indice < 0 || (voci[indice].stato ?? "proposto") === stato) return;
    voci[indice] = { ...voci[indice], stato };
    await scriviIncarichi(voci);
    await AgentMaster.#avvisaIncarico(voci[indice], "CPRX.GigAvvisoStato");
    this.render();
  }

  static async #onGigElimina(event, target) {
    const conferma = await AgentMaster.#chiediConferma(
      game.i18n.localize("CPRX.Elimina"),
      game.i18n.localize("CPRX.ConfermaEliminaTesto")
    );
    if (!conferma) return;
    await scriviIncarichi(incarichiVoci().filter(v => v.id !== target.dataset.id));
    this.stato.fascicolo = null;
    this.render();
  }

  static #onGigFiltro(event, target) {
    this.stato.gigFiltro = target.dataset.filtro;
    this.stato.fascicolo = null;
    this.render();
  }

  static async #onCalElimina(event, target) {
    const conferma = await AgentMaster.#chiediConferma(
      game.i18n.localize("CPRX.Elimina"),
      game.i18n.localize("CPRX.ConfermaEliminaTesto")
    );
    if (!conferma) return;

    await scriviCalendario(calendarioVoci().filter(v => v.id !== target.dataset.id));
    this.stato.fascicolo = null;
    this.render();
  }

  /**
   * Chiude una settimana di downtime: il master scrive l'esito e la voce
   * smette di essere modificabile dal giocatore. Scrive diretto sulla sua
   * scheda — il master la possiede — senza buste ne' client eletti.
   */
  static async #onDtChiudi(event, target) {
    const attore = game.actors.get(target.dataset.attore);
    if (!attore) return;

    const esito = (this.element.querySelector(
      `[name="dtEsito-${target.dataset.id}"]`)?.value ?? "").trim();

    const voci = downtimeDi(attore).map(v => v.id === target.dataset.id
      ? { ...v, stato: "chiuso", esito, chiuso: Date.now() }
      : v);

    await scriviDowntime(attore, voci);
    await segnaAvviso(attore, {
      genere: "downtime",
      titolo: game.i18n.localize("CPRX.AvvisoDowntime"),
      testo: esito || game.i18n.localize("CPRX.DtChiusaSenzaEsito")
    });

    Agent.istanze.get(attore.id)?.aggiorna();
    this.render();
  }

  static async #onZigElimina(event, target) {
    const conferma = await AgentMaster.#chiediConferma(
      game.i18n.localize("CPRX.ConfermaEliminaTitolo"),
      game.i18n.localize("CPRX.ConfermaEliminaTesto")
    );
    if (!conferma) return;

    await scriviZigguratDb(zigguratDb().filter(v => v.id !== target.dataset.id));
    this.stato.fascicolo = null;
    this.render();
  }

  /**
   * Spegne un effetto. Il master possiede ogni scheda, quindi scrive
   * diretto — nessuna busta, nessun client eletto.
   */
  static async #onRevocaStato(event, target) {
    const attore = game.actors.get(target.dataset.id);
    const flag = target.dataset.flag;

    // Ziggurat e Big IAAA non sono in elenco di proposito: sono le App
    // comprate, non buff che qualcuno ti stacca.
    if (!attore || !["medscan", "fortify", "watchbox", "brainwasher"].includes(flag)) return;

    try {
      await attore.unsetFlag(MODULO, flag);
      await spegniEffetto(attore, flag);
    } catch (errore) {
      console.error("cprx-agent | stato non revocabile:", errore);
      return;
    }

    ui.notifications.info(game.i18n.format("CPRX.StatiRevocato", { nome: attore.name }));
    Agent.istanze.get(attore.id)?.aggiorna();
    this.render();
  }

  /**
   * Fa scattare il mese a mano. Il conto sta in `riscuotiMese()`, che ha
   * due chiamanti: questo tasto e il calendario. Il tasto resta anche col
   * canone automatico acceso — un mese si puo' sempre voler far pagare
   * fuori tempo.
   */
  static async #onRiscuotiMese() {
    const conferma = await AgentMaster.#chiediConferma(
      game.i18n.localize("CPRX.CasaRiscuoti"),
      game.i18n.localize("CPRX.CasaRiscuotiTesto")
    );
    if (!conferma) return;

    const esito = await riscuotiMese();
    ui.notifications.info(game.i18n.format("CPRX.CasaRiscosso", esito));
    this.render();
  }

  /** Azzera gli arretrati di uno: ha saldato, o il master ha condonato. */
  static async #onCondona(event, target) {
    const attore = game.actors.get(target.dataset.id);
    if (!attore) return;

    const attuale = attore.getFlag(MODULO, "casa") ?? {};
    await attore.setFlag(MODULO, "casa", { ...attuale, arretrati: 0 });
    Agent.istanze.get(attore.id)?.aggiorna();
    this.render();
  }

  /* --- alloggi e vitto: manuale e homebrew --- */

  /**
   * Cambia il prezzo di una riga. Per una voce del manuale scrive uno
   * scostamento in `canoni` — la tabella in codice non si tocca, cosi'
   * rimettere il prezzo di serie e' togliere una chiave; per una homebrew
   * riscrive nome e costo.
   */
  static async #onCasaSalvaVoce(event, target) {
    const chiave = target.dataset.chiave;
    const elenco = target.dataset.elenco === "vitti" ? "vitti" : "alloggi";
    const riga = target.closest("[data-riga]");
    if (!chiave || !riga) return;

    const costo = Math.max(0, Math.floor(Number(riga.querySelector('[name="costo"]')?.value)));
    if (!Number.isFinite(costo)) {
      ui.notifications.warn(game.i18n.localize("CPRX.BancaImportoNonValido"));
      return;
    }

    const dati = casaExtra();
    const homebrew = dati[elenco].find(v => v.chiave === chiave);

    if (homebrew) {
      const nome = (riga.querySelector('[name="nome"]')?.value ?? "").trim();
      homebrew.nome = nome || homebrew.nome;
      homebrew[elenco === "vitti" ? "costo" : "canone"] = costo;
      await scriviCasaExtra({ [elenco]: dati[elenco] });
    } else {
      await scriviCasaExtra({ canoni: { ...dati.canoni, [chiave]: costo } });
    }

    ridisegnaTutte();
  }

  static async #onCasaEliminaVoce(event, target) {
    const chiave = target.dataset.chiave;
    const elenco = target.dataset.elenco === "vitti" ? "vitti" : "alloggi";
    const dati = casaExtra();

    // Una voce del manuale non si cancella: si rimette il prezzo di serie.
    if (dati[elenco].some(v => v.chiave === chiave)) {
      await scriviCasaExtra({ [elenco]: dati[elenco].filter(v => v.chiave !== chiave) });
    } else {
      const canoni = { ...dati.canoni };
      delete canoni[chiave];
      await scriviCasaExtra({ canoni });
    }

    ridisegnaTutte();
  }

  static async #onCasaAggiungi(event, target) {
    const elenco = target.dataset.elenco === "vitti" ? "vitti" : "alloggi";
    const riga = target.closest("[data-riga]");
    const nome = (riga?.querySelector('[name="nomeNuovo"]')?.value ?? "").trim();
    const costo = Math.max(0, Math.floor(Number(riga?.querySelector('[name="costoNuovo"]')?.value) || 0));

    if (!nome) {
      ui.notifications.warn(game.i18n.localize("CPRX.CasaSenzaNome"));
      return;
    }

    const dati = casaExtra();
    await scriviCasaExtra({
      [elenco]: [...dati[elenco], {
        chiave: `x-${foundry.utils.randomID(8)}`,
        nome,
        [elenco === "vitti" ? "costo" : "canone"]: costo
      }]
    });

    ridisegnaTutte();
  }

  /** Rimette in piedi un Agent bruciato: il master non paga il prezzo. */
  static async #onRiparaDaConsole(event, target) {
    const attore = game.actors.get(target.dataset.id);
    if (!attore) return;

    await attore.unsetFlag(MODULO, "agentDistrutto");
    await attore.setFlag(MODULO, "appInstallate", appPossedute(attore));
    Agent.istanze.get(attore.id)?.aggiorna();
    this.render();
  }

  static async #onFascicoloSalva() {
    const leggi = (nome) => (this.element.querySelector(`[name="${nome}"]`)?.value ?? "").trim();
    const nome = leggi("schedaNome");
    if (!nome) {
      ui.notifications.warn(game.i18n.localize("CPRX.CampoObbligatorio"));
      return;
    }

    const dati = {
      nome,
      alias: leggi("schedaAlias"),
      taglia: leggi("schedaTaglia"),
      mandati: leggi("schedaMandati"),
      precedenti: leggi("schedaPrecedenti")
    };

    const voci = schedario();
    if (this.stato.fascicolo === "nuovo") {
      voci.push({ id: foundry.utils.randomID(), ...dati });
    } else {
      const indice = voci.findIndex(v => v.id === this.stato.fascicolo);
      if (indice >= 0) voci[indice] = { ...voci[indice], ...dati };
    }

    await scriviSchedario(voci);
    this.stato.fascicolo = null;
    this.render();
  }

  static async #onFascicoloElimina(event, target) {
    const conferma = await AgentMaster.#chiediConferma(
      game.i18n.localize("CPRX.ConfermaEliminaTitolo"),
      game.i18n.localize("CPRX.ConfermaEliminaTesto")
    );
    if (!conferma) return;

    await scriviSchedario(schedario().filter(v => v.id !== target.dataset.id));
    this.stato.fascicolo = null;
    this.render();
  }

  static async #chiediConferma(titolo, contenuto) {
    try {
      return await foundry.applications.api.DialogV2.confirm({
        window: { title: titolo },
        content: `<p>${contenuto}</p>`,
        rejectClose: false,
        modal: true
      });
    } catch (errore) {
      return window.confirm(`${titolo}\n\n${contenuto}`);
    }
  }

  /**
   * Il master accredita o addebita direttamente: possiede ogni scheda,
   * quindi non serve nessuna busta — scrive e basta, e segna il registro.
   */
  static async #onPaga(event, target) {
    const attore = game.actors.get(target.dataset.id);
    if (!attore) return;

    const riga = target.closest("[data-riga]");
    const importo = Math.floor(Number(riga?.querySelector('[name="importo"]')?.value ?? 0));
    const causale = (riga?.querySelector('[name="causale"]')?.value ?? "").trim();
    const segno = target.dataset.segno === "meno" ? -1 : 1;

    if (!Number.isFinite(importo) || importo <= 0) {
      ui.notifications.warn(game.i18n.localize("CPRX.BancaImportoNonValido"));
      return;
    }

    if (!(await accredita(attore, segno * importo, causale))) {
      ui.notifications.warn(game.i18n.localize("CPRX.BancaNonApplicabile"));
      return;
    }

    await segnaMovimento(attore, {
      id: foundry.utils.randomID(),
      quando: Date.now(), mondo: oraMondo(),
      importo: segno * importo,
      causale,
      controparte: game.i18n.localize("CPRX.BancaFixer")
    });

    ui.notifications.info(game.i18n.format("CPRX.BancaFatto", {
      quanto: segno * importo, nome: attore.name
    }));

    Agent.istanze.get(attore.id)?.aggiorna();
    this.render();
  }

  /**
   * «Paga» su una richiesta arrivata al numero libero. Il numero libero
   * non ha soldi suoi: il master accredita chi ha chiesto, scrive la riga
   * nel suo registro e gli risponde nel filo, cosi' il giocatore sa che e'
   * arrivato e da chi.
   */
  static async #onRichiestaPaga(event, target) {
    const voce = richiesteAlMaster().find(v => v.idVoce === target.dataset.richiesta);
    if (!voce) return;
    const attore = game.actors.get(voce.daAttore) ?? attorePerNumero(voce.da);
    const quanto = Math.floor(Number(voce.richiesta.importo));
    if (!attore || !(quanto > 0)) return;

    // Paga e risponde il PNG a cui l'hanno chiesta, non quello attivo.
    const master = identitaMaster(voce._identita);
    const causale = voce.richiesta.causale || game.i18n.localize("CPRX.BancaSenzaCausale");
    if (!(await accredita(attore, quanto, causale))) {
      ui.notifications.warn(game.i18n.localize("CPRX.BancaNonApplicabile"));
      return;
    }
    await segnaMovimento(attore, {
      id: foundry.utils.randomID(),
      quando: Date.now(), mondo: oraMondo(),
      importo: quanto,
      causale,
      controparte: master.nome || game.i18n.localize("CPRX.BancaFixer")
    });
    await chiudiRichiestaMaster(voce.idVoce, master.id);

    if (master.numero) {
      await invia({
        tipo: TIPO.SMS,
        testo: game.i18n.format("CPRX.RichiestaPagataTesto", { quanto, causale }),
        da: master.numero,
        a: normalizzaNumero(voce.da),
        daNome: master.nome,
        daAttore: null,
        aAttore: attore,
        daMaster: true,
        anonimo: false
      });
    }

    ui.notifications.info(game.i18n.format("CPRX.BancaFatto", { quanto, nome: attore.name }));
    Agent.istanze.get(attore.id)?.aggiorna();
    this.render();
  }

  /** «Rifiuta»: la richiesta si chiude e non si muove niente. */
  static async #onRichiestaRifiuta(event, target) {
    const voce = richiesteAlMaster().find(v => v.idVoce === target.dataset.richiesta);
    if (voce) await chiudiRichiestaMaster(voce.idVoce, voce._identita);
    this.render();
  }

  static async #onAggiungiGiocatore(event, target) {
    const scelto = this.element.querySelector('[name="candidato"]')?.value || target.dataset.id;
    if (!scelto) return;
    const ids = [...new Set([...elencoGiocatori().map(a => a.id), scelto])];
    await scriviElencoGiocatori(ids);
    this.render();
  }

  static async #onTogliGiocatore(event, target) {
    await scriviElencoGiocatori(elencoGiocatori().map(a => a.id).filter(id => id !== target.dataset.id));
    this.render();
  }

  /**
   * Salva il modulo del PNG: uno nuovo, o nome e numero di quello attivo.
   * Il numero non puo' essere di un personaggio ne' di un altro PNG: due
   * capi con lo stesso numero vorrebbero dire posta consegnata a caso.
   */
  static async #onSalvaIdentita() {
    const nome = (this.element.querySelector('[name="nomeLibero"]')?.value ?? "").trim();
    const numero = normalizzaNumero(this.element.querySelector('[name="numeroLibero"]')?.value ?? "");
    const nuova = !identitaMasterTutte().length || this.stato.identitaModulo === "nuova";
    const attiva = identitaMaster();

    if (!numero) {
      ui.notifications.warn(game.i18n.localize("CPRX.NumeroNonValido"));
      return;
    }
    if (!numeroMasterLibero(numero, nuova ? null : attiva.id)) {
      ui.notifications.warn(game.i18n.localize("CPRX.NumeroGiaPreso"));
      return;
    }

    if (nuova) await aggiungiIdentitaMaster({ nome, numero });
    else await scriviIdentitaMaster({ nome, numero }, attiva.id);

    this.stato.identitaModulo = null;
    AgentMaster.#azzeraPosta(this);
    this.render();
  }

  /**
   * Un numero pescato a caso, che non sia gia' di qualcuno. Riempie il
   * campo e basta: salvare e' il tasto accanto, e un numero cambiato per
   * sbaglio su un PNG in uso vorrebbe dire che i giocatori non lo trovano
   * piu'.
   */
  static #onRigeneraIdentita() {
    const candidato = numeroMasterProposto();
    if (!candidato) {
      ui.notifications.error(game.i18n.localize("CPRX.NumeriEsauriti"));
      return;
    }
    const campo = this.element.querySelector('[name="numeroLibero"]');
    if (campo) campo.value = candidato;
  }

  /** «Nuovo PNG»: il modulo vuoto, con un numero gia' pescato. */
  static #onIdentitaNuova() {
    const apri = this.stato.identitaModulo !== "nuova";
    this.stato.identitaModulo = apri ? "nuova" : null;
    this.stato.identitaProposto = apri ? numeroMasterProposto() : "";
    this.render();
  }

  /** Cambiare PNG chiude tutto quello che era aperto: era la posta di un altro. */
  static async #onIdentitaScegli(event, target) {
    const id = target.dataset.id;
    if (!id) return;
    this.stato.identitaModulo = null;
    AgentMaster.#azzeraPosta(this);
    await attivaIdentitaMaster(id);
    this.render();
  }

  /**
   * Toglie il PNG attivo, con il suo archivio. Le conversazioni sulle
   * schede dei giocatori restano, ma da quel momento il numero non
   * risponde piu'.
   */
  static async #onIdentitaElimina() {
    const master = identitaMaster();
    if (!master.id) return;
    const conferma = await AgentMaster.#chiediConferma(
      game.i18n.localize("CPRX.PngElimina"),
      game.i18n.format("CPRX.PngEliminaTesto", { nome: master.nome || master.numero }));
    if (!conferma) return;
    await eliminaIdentitaMaster(master.id);
    this.stato.identitaModulo = null;
    AgentMaster.#azzeraPosta(this);
    this.render();
  }

  /** La posta aperta appartiene a un PNG: cambiandolo, si torna all'elenco. */
  static #azzeraPosta(finestra) {
    Object.assign(finestra.stato, {
      conversazione: null, postaVista: null, immagine: "",
      mailAperta: null, mailScrivi: false, mailA: null, mailOggetto: "", mailFirma: null
    });
    finestra._scorrimento = 0;
  }

  /** Apre l'Agent vero di un attore: da li' il master scrive come lui. */
  static #onImpersona(event, target) {
    const attore = game.actors.get(target.dataset.id);
    if (attore) Agent.apri(attore);
  }

  /**
   * Il tasto «Invia» della posta, che fa la cosa ovvia. Con un filo aperto
   * risponde li' dentro. Senza, manda a chi e' spuntato (piu' i numeri
   * scritti a mano): a uno solo apre il filo con lui, a piu' persone manda
   * la stessa riga a ognuno in fili separati. Il gruppo, dove si vedono
   * tutti, e' l'altro tasto — e' una scelta, non il comportamento di serie.
   */
  /** Rispondere dentro il filo aperto: e' l'unica cosa che fa questo tasto. */
  static async #onPostaInvia() {
    if (!this.stato.conversazione) return;
    await AgentMaster.#onScriviLibero.call(this);
    await AgentMaster.#segnaFiloLetto(this.stato.conversazione);
  }

  /**
   * Il messaggio nuovo. Uno spuntato: diventa il filo aperto. Piu' d'uno:
   * decide la tendina «come lo ricevono» — ognuno in privato (fili
   * separati, nessuno sa degli altri) o tutti in una chat di gruppo.
   */
  static async #onPostaNuovoInvia() {
    const numeri = this.#destinatariSpuntati();
    if (!numeri.length) {
      ui.notifications.warn(game.i18n.localize("CPRX.PostaNessunSpuntato"));
      return;
    }
    const testo = (this.element.querySelector('[name="testoLibero"]')?.value ?? "").trim();
    if (!testo && !this.stato.immagine) {
      ui.notifications.warn(game.i18n.localize("CPRX.CampoObbligatorio"));
      return;
    }

    if (numeri.length === 1) {
      if (!attorePerNumero(numeri[0])) {
        ui.notifications.warn(game.i18n.format("CPRX.NumeroInesistente", { numero: numeri[0] }));
        return;
      }
      this.stato.conversazione = numeri[0];
      this.stato.postaVista = null;
      return AgentMaster.#onScriviLibero.call(this);
    }

    const modo = this.element.querySelector('[name="postaComeInvio"]')?.value;
    if (modo === "gruppo") return AgentMaster.#onScriviGruppo.call(this);

    await AgentMaster.#onScriviTutti.call(this);
    this.stato.postaVista = null;
    this.render();
  }

  static #onPostaElenco() {
    this.stato.conversazione = null;
    this.stato.postaVista = null;
    this.stato.immagine = "";
    this._scorrimento = 0;
    this.render();
  }

  /** «Modifica»: nome e numero del PNG attivo. */
  static #onIdentitaApri() {
    this.stato.identitaModulo = this.stato.identitaModulo === "modifica" ? null : "modifica";
    this.render();
  }

  /** I messaggi di un filo letti dalla console: spegne il pallino nell'elenco. */
  static async #segnaFiloLetto(chiave) {
    if (!chiave) return;
    const master = identitaMaster();
    await scriviIdentitaMaster({ letti: { ...master.letti, [chiave]: Date.now() } });
  }

  /* --- le chiamate del numero libero --- */

  static async #onMasterRispondi() {
    const c = chiamataMaster();
    if (!c?.inArrivo) return;
    // Risponde il PNG che stanno chiamando, anche se non e' quello attivo.
    const master = identitaMaster(c.identita);
    await spedisciChiamata({
      idChiamata: c.idChiamata, stato: "risposta", membri: c.membri,
      da: master.numero, daMaster: true, daNome: master.nome,
      idGruppo: c.idGruppo, nomeGruppo: c.nomeGruppo
    });
    this.aggiorna();
  }

  /** Rifiuta, annulla o riaggancia: dipende da dove sta la chiamata. */
  static async #onMasterRiaggancia() {
    const c = chiamataMaster();
    if (!c) return;
    const master = identitaMaster(c.identita);
    await spedisciChiamata({
      idChiamata: c.idChiamata,
      stato: c.mioStato === "squilla"
        ? (c.inArrivo ? "rifiuto" : "persa")
        : (c.uscente && !c.connesso ? "persa" : "chiusa"),
      membri: c.membri,
      da: master.numero, daMaster: true, daNome: master.nome,
      idGruppo: c.idGruppo, nomeGruppo: c.nomeGruppo,
      durata: durataDa(c.rispostaQuando)
    });
    this.aggiorna();
  }

  /** Il master chiama un giocatore dal numero libero. */
  static async #onMasterChiama(event, target) {
    const master = identitaMaster();
    const numero = normalizzaNumero(target.dataset.numero ?? "");
    if (!master.numero || !numero) return;
    if (chiamataMaster()) {
      ui.notifications.warn(game.i18n.localize("CPRX.MasterGiaInLinea"));
      return;
    }
    if (!attorePerNumero(numero)) {
      ui.notifications.warn(game.i18n.format("CPRX.NumeroInesistente", { numero }));
      return;
    }
    await spedisciChiamata({
      idChiamata: foundry.utils.randomID(), stato: "squilla",
      membri: [master.numero, numero],
      da: master.numero, daMaster: true, daNome: master.nome
    });
    this.aggiorna();
  }

  /* --- la posta di ZPost dal numero libero --- */

  static #onPostaModo(event, target) {
    this.stato.postaModo = target.dataset.modo === "mail" ? "mail" : "sms";
    this._scorrimento = 0;
    this.render();
  }

  static async #onMailApri(event, target) {
    const id = target.dataset.id;
    this.stato.mailAperta = id;
    this.stato.mailScrivi = false;
    this.stato.mailA = null;
    const master = identitaMaster();
    if (id && !master.mailLette.includes(id)) {
      const vive = new Set(master.filo.filter(v => v.tipo === TIPO.EMAIL).map(v => v.idVoce));
      await scriviIdentitaMaster({ mailLette: [...master.mailLette.filter(x => vive.has(x)), id] });
    }
    this.render();
  }

  static #onMailChiudi() {
    Object.assign(this.stato, { mailAperta: null, mailScrivi: false, mailA: null, mailOggetto: "" });
    this.render();
  }

  static #onMailNuova() {
    Object.assign(this.stato, { mailAperta: null, mailScrivi: true, mailA: null, mailOggetto: "" });
    this.render();
  }

  static #onMailRispondi() {
    const mail = identitaMaster().filo
      .find(v => v.tipo === TIPO.EMAIL && v.idVoce === this.stato.mailAperta);
    if (!mail) return;
    Object.assign(this.stato, {
      mailAperta: null, mailScrivi: true,
      mailA: { numero: mail.da, nome: attorePerNumero(mail.da)?.name || mail.daNome || mail.da },
      mailOggetto: oggettoRisposta(mail.oggetto)
    });
    this.render();
  }

  /**
   * Una mail a ognuno degli spuntati, come «Invia» dei messaggi: copie
   * separate, nessuno sa degli altri. La firma e' quella scritta nel campo
   * — «Arasaka · Risorse Umane», «Night City Trust» — ed e' quella che il
   * giocatore legge come mittente; rispondendo, la risposta torna comunque
   * al numero libero.
   */
  static async #onMailInvia() {
    const master = identitaMaster();
    if (!master.numero) {
      ui.notifications.warn(game.i18n.localize("CPRX.IdentitaMancante"));
      return;
    }

    const leggi = (nome) => (this.element.querySelector(`[name="${nome}"]`)?.value ?? "").trim();
    const testo = leggi("mailTesto");
    const oggetto = leggi("mailOggetto");
    const firma = leggi("mailFirma") || master.nome;
    if (!testo) {
      ui.notifications.warn(game.i18n.localize("CPRX.CampoObbligatorio"));
      return;
    }
    this.stato.mailFirma = firma;

    const numeri = this.stato.mailA?.numero
      ? [normalizzaNumero(this.stato.mailA.numero)]
      : this.#destinatariSpuntati();
    if (!numeri.length) {
      ui.notifications.warn(game.i18n.localize("CPRX.PostaNessunSpuntato"));
      return;
    }

    let mandate = 0;
    const spenti = [];
    for (const numero of numeri) {
      const destinatario = attorePerNumero(numero);
      if (!destinatario) { spenti.push(numero); continue; }
      await invia({
        tipo: TIPO.EMAIL,
        da: master.numero,
        a: numero,
        daNome: firma,
        daAttore: null,
        aAttore: destinatario,
        daMaster: true,
        anonimo: false,
        oggetto,
        testo
      });
      mandate += 1;
    }

    if (spenti.length) {
      ui.notifications.warn(game.i18n.format("CPRX.GruppoNumeriSpenti", { numeri: spenti.join(", ") }));
    }
    if (!mandate) return;
    ui.notifications.info(game.i18n.format("CPRX.MailMandate", { quante: mandate }));
    Object.assign(this.stato, { mailScrivi: false, mailA: null, mailOggetto: "" });
    this.render();
  }

  /** Come sul telefono: sparisce dalla console, la copia di chi la riceve resta. */
  static async #onMailCancella(event, target) {
    const id = target.dataset.id;
    if (!id) return;
    const conferma = await AgentMaster.#chiediConferma(
      game.i18n.localize("CPRX.ZpostCancella"),
      game.i18n.localize("CPRX.ZpostCancellaTesto"));
    if (!conferma) return;
    const master = identitaMaster();
    await scriviIdentitaMaster({
      filo: master.filo.filter(v => v.idVoce !== id),
      mailLette: master.mailLette.filter(x => x !== id)
    });
    if (this.stato.mailAperta === id) this.stato.mailAperta = null;
    this.render();
  }

  /** Chiude il filo aperto e torna al modulo per un messaggio nuovo. */
  /**
   * Cancella una conversazione del numero libero. Come sul telefono, sparisce
   * solo da qui: la copia sulla scheda dell'altro resta dov'e'. La chiave e'
   * un numero o `g:<id>` per un gruppo, la stessa forma di `stato.conversazione`.
   */
  static async #onPostaCancella(event, target) {
    const chiave = target.dataset.chiave;
    if (!chiave) return;

    const conferma = await AgentMaster.#chiediConferma(
      game.i18n.localize("CPRX.PostaCancella"),
      game.i18n.localize("CPRX.PostaCancellaTesto")
    );
    if (!conferma) return;

    const master = identitaMaster();
    const mio = normalizzaNumero(master.numero);
    const gruppo = eChiaveGruppo(chiave) ? idGruppoDa(chiave) : null;
    const numero = gruppo ? null : normalizzaNumero(chiave);

    const resta = master.filo.filter(voce => {
      // Cancellare una chat non si porta via la posta con quel numero: le
      // mail stanno nella scheda Mail, e si cancellano da li'.
      if (voce.tipo !== TIPO.SMS && voce.tipo !== TIPO.CHIAMATA) return true;
      if (gruppo) return voce.idGruppo !== gruppo;
      if (voce.idGruppo) return true;
      const altro = normalizzaNumero(voce.da) === mio ? voce.a : voce.da;
      return normalizzaNumero(altro) !== numero;
    });

    await scriviIdentitaMaster({ filo: resta });
    if (this.stato.conversazione === chiave) this.stato.conversazione = null;
    this.render();
  }

  static #onPostaNuovo() {
    this.stato.conversazione = null;
    this.stato.postaVista = "nuovo";
    this.stato.immagine = "";
    this._scorrimento = 0;
    this.render();
  }

  static async #onApriFilo(event, target) {
    // La chiave e' un numero, oppure `g:<id>` se il filo e' un gruppo.
    this.stato.conversazione = target.dataset.chiave ?? target.dataset.numero;
    this.stato.postaVista = null;
    this.stato.immagine = "";
    this.render();
    await AgentMaster.#segnaFiloLetto(this.stato.conversazione);
  }

  /**
   * Manda un'immagine nel filo. Il selettore di file c'e' **solo qui**: il
   * master puo' gia' caricare file ovunque in Foundry, quindi non gli si
   * sta dando niente di nuovo. Dall'Agent di un giocatore non si carica
   * niente, e la regola del progetto resta in piedi dove conta.
   *
   * `FilePicker` e' dichiarata con `class` e vive nell'ambiente lessicale
   * globale: va referenziata nuda e protetta da `typeof`, perche'
   * `globalThis.FilePicker` restituisce `undefined`.
   */
  static async #onMandaImmagine() {
    if (typeof FilePicker === "undefined") {
      ui.notifications.warn(game.i18n.localize("CPRX.ImmagineNonDisponibile"));
      return;
    }

    const scelta = await new Promise((risolvi) => {
      const selettore = new FilePicker({
        type: "image",
        callback: (percorso) => risolvi(percorso),
        close: () => risolvi(null)
      });
      selettore.render(true);
    });
    if (!scelta) return;

    this.stato.immagine = scelta;
    this.render();
  }

  static #onTogliImmagine() {
    this.stato.immagine = "";
    this.render();
  }

  /**
   * Scrive dal numero libero. Non c'e' nessuna scheda dalla parte del
   * mittente: la busta parte con `daMaster`, e il postino ne archivia una
   * copia nell'impostazione di mondo oltre che sulla scheda di chi riceve.
   */
  static async #onScriviLibero() {
    const master = identitaMaster();
    if (!master.numero) {
      ui.notifications.warn(game.i18n.localize("CPRX.IdentitaMancante"));
      return;
    }

    const testo = (this.element.querySelector('[name="testoLibero"]')?.value ?? "").trim();
    const immagine = this.stato.immagine ?? "";
    if (!testo && !immagine) return;

    // Se il filo aperto e' un gruppo, il tasto d'invio scrive li' dentro:
    // e' quello che ci si aspetta da una finestra di conversazione aperta.
    const aperto = this.stato.conversazione;
    if (eChiaveGruppo(aperto)) {
      if (!(await this.#scriviAlGruppoAperto(aperto, testo, immagine))) return;
      this.stato.immagine = "";
      this.render();
      return;
    }

    // L'elenco del tavolo ha la precedenza; il campo libero serve a chi nel
    // tavolo non c'e'; il filo aperto e' l'ultimo ripiego.
    const numero = normalizzaNumero(
      this.element.querySelector('[name="destinatario"]')?.value
      || this.element.querySelector('[name="bersaglio"]')?.value
      || aperto
      || "");
    const destinatario = attorePerNumero(numero);
    if (!destinatario) {
      ui.notifications.warn(game.i18n.format("CPRX.NumeroInesistente", { numero: numero || "—" }));
      return;
    }

    await invia({
      tipo: TIPO.SMS,
      testo,
      immagine,
      da: master.numero,
      a: numero,
      daNome: master.nome,
      daAttore: null,
      aAttore: destinatario,
      daMaster: true,
      // Un numero senza scheda non ha una rubrica dove nascondersi.
      anonimo: false
    });

    this.stato.conversazione = numero;
    this.stato.immagine = "";
    this.render();
  }

  /** I numeri spuntati nell'elenco del tavolo, piu' quelli scritti a mano. */
  #destinatariSpuntati() {
    // Nessun PNG scrive a un altro PNG: sarebbe il master che parla da solo.
    const delMaster = numeriMaster();

    const spuntati = [...this.element.querySelectorAll('[name^="mdest-"]')]
      .filter(c => c.checked)
      .map(c => normalizzaNumero(c.name.slice("mdest-".length)));

    const sciolti = (this.element.querySelector('[name="bersaglio"]')?.value ?? "")
      .split(/[,;\s]+/)
      .map(n => normalizzaNumero(n))
      .filter(Boolean);

    return [...new Set([...spuntati, ...sciolti])].filter(n => n && !delMaster.has(n));
  }

  /**
   * La stessa riga a ognuno, in fili separati: nessuno dei destinatari sa
   * degli altri. E' l'opposto del gruppo, ed e' il motivo per cui sono due
   * tasti e non un'opzione dentro allo stesso.
   */
  static async #onScriviTutti() {
    const master = identitaMaster();
    if (!master.numero) {
      ui.notifications.warn(game.i18n.localize("CPRX.IdentitaMancante"));
      return;
    }

    const testo = (this.element.querySelector('[name="testoLibero"]')?.value ?? "").trim();
    const immagine = this.stato.immagine ?? "";
    if (!testo && !immagine) return;

    const numeri = this.#destinatariSpuntati();
    if (!numeri.length) {
      ui.notifications.warn(game.i18n.localize("CPRX.PostaNessunSpuntato"));
      return;
    }

    let mandati = 0;
    const spenti = [];

    for (const numero of numeri) {
      const destinatario = attorePerNumero(numero);
      if (!destinatario) { spenti.push(numero); continue; }

      await invia({
        tipo: TIPO.SMS,
        testo,
        immagine,
        da: master.numero,
        a: numero,
        daNome: master.nome,
        daAttore: null,
        aAttore: destinatario,
        daMaster: true,
        anonimo: false
      });
      mandati += 1;
    }

    if (spenti.length) {
      ui.notifications.warn(game.i18n.format("CPRX.GruppoNumeriSpenti",
        { numeri: spenti.join(", ") }));
    }
    if (mandati) {
      ui.notifications.info(game.i18n.format("CPRX.PostaMandatiSeparati", { quanti: mandati }));
    }

    this.stato.immagine = "";
    this.render();
  }

  /**
   * Un filo solo con dentro tutti, il master compreso: si vedono fra loro e
   * rispondono a tutti. Il gruppo nasce con la prima riga — non c'e' nessun
   * registro dei gruppi da creare prima.
   */
  static async #onScriviGruppo() {
    const master = identitaMaster();
    if (!master.numero) {
      ui.notifications.warn(game.i18n.localize("CPRX.IdentitaMancante"));
      return;
    }

    const testo = (this.element.querySelector('[name="testoLibero"]')?.value ?? "").trim();
    const immagine = this.stato.immagine ?? "";
    if (!testo && !immagine) return;

    const numeri = this.#destinatariSpuntati();
    if (numeri.length < 2) {
      ui.notifications.warn(game.i18n.localize("CPRX.GruppoPochiMembri"));
      return;
    }

    const nome = (this.element.querySelector('[name="gruppoNomeMaster"]')?.value ?? "").trim();
    const idGruppo = foundry.utils.randomID();
    const mio = normalizzaNumero(master.numero);

    const fatto = await spedisciAlGruppo({
      idGruppo,
      nomeGruppo: nome,
      membri: [mio, ...numeri],
      testo,
      immagine,
      da: mio,
      daNome: master.nome,
      daMaster: true
    });
    if (!fatto) return;

    this.stato.conversazione = chiaveGruppo(idGruppo);
    this.stato.postaVista = null;
    this.stato.gruppoNome = "";
    this.stato.immagine = "";
    this.render();
  }

  /** Scrive dentro un gruppo gia' aperto nella colonna dei fili. */
  async #scriviAlGruppoAperto(chiave, testo, immagine) {
    const master = identitaMaster();
    const idGruppo = idGruppoDa(chiave);

    // I membri sono quelli dell'ultima voce del gruppo nell'archivio del
    // numero libero: e' li' che il postino tiene la copia del master.
    const voci = master.filo.filter(v => v.idGruppo === idGruppo);
    const ultima = voci[voci.length - 1];
    if (!ultima) return false;

    return spedisciAlGruppo({
      idGruppo,
      nomeGruppo: ultima.nomeGruppo ?? "",
      membri: membriDi(ultima),
      testo,
      immagine,
      da: normalizzaNumero(master.numero),
      daNome: master.nome,
      daMaster: true
    });
  }
}

/* ------------------------------------------------------------------ */
/* Impostazioni                                                         */
/* ------------------------------------------------------------------ */

function ridisegnaTutte() {
  for (const finestra of Agent.istanze.values()) finestra.aggiorna();
  AgentMaster.istanza?.aggiorna();
}

Hooks.once("init", () => {
  game.settings.register(MODULO, "tema", {
    name: "CPRX.ImpostazioneTema", hint: "CPRX.ImpostazioneTemaNota",
    scope: "client", config: true, type: String, choices: TEMI,
    default: "notte", onChange: () => ridisegnaTutte()
  });

  game.settings.register(MODULO, "accento", {
    name: "CPRX.ImpostazioneAccento", hint: "CPRX.ImpostazioneAccentoNota",
    scope: "client", config: true, type: String, default: "",
    onChange: () => ridisegnaTutte()
  });

  game.settings.register(MODULO, "percorsoEddies", {
    name: "CPRX.ImpostazionePercorsoEddies", hint: "CPRX.ImpostazionePercorsoEddiesNota",
    scope: "world", config: true, type: String, default: "",
    onChange: () => ridisegnaTutte()
  });

  game.settings.register(MODULO, "compendiNegozio", {
    name: "CPRX.ImpostazioneCompendi", hint: "CPRX.ImpostazioneCompendiNota",
    scope: "world", config: true, type: String, default: "",
    onChange: () => { svuotaCatalogo(); ridisegnaTutte(); }
  });

  game.settings.register(MODULO, "posizioneTasto", {
    name: "CPRX.ImpostazionePosizione", hint: "CPRX.ImpostazionePosizioneNota",
    scope: "client", config: true, type: String,
    // Di serie il tasto e' una bolla che si trascina dove da' meno
    // fastidio: una barra di scene piena o uno schermo piccolo non sono
    // posti dove decidere noi dove metterlo.
    choices: {
      flottante: "CPRX.PosizioneFlottante",
      navigazione: "CPRX.PosizioneNavigazione",
      nessuno: "CPRX.PosizioneNessuno"
    },
    default: "flottante", onChange: () => inserisciTasto()
  });

  // Dove l'utente ha lasciato la bolla, in frazioni dello schermo e non in
  // pixel: chi passa dal portatile al monitor grande la ritrova nello
  // stesso angolo, non fuori dai bordi.
  game.settings.register(MODULO, "puntoTasto", {
    scope: "client", config: false, type: Object, default: {}
  });

  game.settings.register(MODULO, "tastoBarra", {
    name: "CPRX.ImpostazioneTastoBarra", hint: "CPRX.ImpostazioneTastoBarraNota",
    scope: "client", config: true, type: Boolean, default: false
  });

  // Le righe di scansione e la spazzata luminosa sul vetro. Chi le trova
  // fastidiose le spegne; con `prefers-reduced-motion` la spazzata si ferma
  // da sola, senza toccare niente.
  game.settings.register(MODULO, "scanlines", {
    name: "CPRX.ImpostazioneScanlines", hint: "CPRX.ImpostazioneScanlinesNota",
    scope: "client", config: true, type: Boolean, default: true,
    onChange: () => ridisegnaTutte()
  });

  // L'Agent e' un oggetto: di serie serve averlo in inventario per aprirlo.
  // Chi lo da' per scontato a tutti spegne questa e il vincolo sparisce.
  game.settings.register(MODULO, "richiediOggetto", {
    name: "CPRX.ImpostazioneRichiediOggetto", hint: "CPRX.ImpostazioneRichiediOggettoNota",
    scope: "world", config: true, type: Boolean, default: true,
    onChange: () => { inserisciTasto(); ridisegnaTutte(); }
  });

  game.settings.register(MODULO, "avvisaModifiche", {
    name: "CPRX.ImpostazioneAvvisa", hint: "CPRX.ImpostazioneAvvisaNota",
    scope: "client", config: true, type: Boolean, default: true
  });

  /* --- rete --- */

  game.settings.register(MODULO, "prefissoNumeri", {
    name: "CPRX.ImpostazionePrefisso", hint: "CPRX.ImpostazionePrefissoNota",
    scope: "world", config: true, type: String, default: "555"
  });

  game.settings.register(MODULO, "prezzoAgent", {
    name: "CPRX.ImpostazionePrezzoAgent", hint: "CPRX.ImpostazionePrezzoAgentNota",
    scope: "world", config: true, type: Number, default: 100
  });

  game.settings.register(MODULO, "avanzaTempo", {
    name: "CPRX.ImpostazioneAvanzaTempo", hint: "CPRX.ImpostazioneAvanzaTempoNota",
    scope: "world", config: true, type: Boolean, default: true
  });

  game.settings.register(MODULO, "suoni", {
    name: "CPRX.ImpostazioneSuoni", hint: "CPRX.ImpostazioneSuoniNota",
    scope: "client", config: true, type: Boolean, default: true
  });

  game.settings.register(MODULO, "apriSuChiamata", {
    name: "CPRX.ImpostazioneApriSuChiamata", hint: "CPRX.ImpostazioneApriSuChiamataNota",
    scope: "client", config: true, type: Boolean, default: true
  });

  // Di serie spenta: coperto vuol dire coperto per tutti, GM compreso. Chi
  // vuole tenere il tavolo sotto controllo la accende e vede i numeri veri.
  game.settings.register(MODULO, "gmVedeCoperti", {
    name: "CPRX.ImpostazioneGmCoperti", hint: "CPRX.ImpostazioneGmCopertiNota",
    scope: "world", config: true, type: Boolean, default: false,
    onChange: () => ridisegnaTutte()
  });

  game.settings.register(MODULO, "limiteFilo", {
    name: "CPRX.ImpostazioneLimiteFilo", hint: "CPRX.ImpostazioneLimiteFiloNota",
    scope: "world", config: true, type: Number, default: 300
  });

  // Il casellario dell'NCPD. Scrive solo il GM, dall'App stessa.
  game.settings.register(MODULO, "ncpdSchedario", {
    scope: "world", config: false, type: Object, default: { voci: [] },
    onChange: () => ridisegnaTutte()
  });

  // Oltre questa reputazione il nome gira da solo: non serve conoscerti
  // per sapere chi sei. La tabella dei livelli sta in codice — e' il
  // manuale — ma dove cade il confine della fama lo decide il tavolo.
  game.settings.register(MODULO, "repPubblica", {
    name: "CPRX.ImpostazioneRepPubblica", hint: "CPRX.ImpostazioneRepPubblicaNota",
    scope: "world", config: true, type: Number, default: 5,
    onChange: () => ridisegnaTutte()
  });

  // Il giorno su cui cade `worldTime` zero: da qui il modulo ricava la data
  // vera. Di serie il 2045, l'anno in cui comincia Cyberpunk RED.
  game.settings.register(MODULO, "dataZero", {
    name: "CPRX.ImpostazioneDataZero", hint: "CPRX.ImpostazioneDataZeroNota",
    scope: "world", config: true, type: String, default: "2045-01-01",
    onChange: () => ridisegnaTutte()
  });

  // L'archivio aziendale di Corp Link: avvisi, accessi e incarichi. Terzo
  // archivio condiviso dopo il casellario NCPD e il Database Urbano, e per
  // la stessa ragione: quello che dice una Corporazione non e' di nessun
  // personaggio.
  game.settings.register(MODULO, "corpArchivio", {
    scope: "world", config: false, type: Array, default: [],
    onChange: () => ridisegnaTutte()
  });

  // La libreria degli shard braindance. Quarto archivio condiviso: quello
  // che c'e' dentro una registrazione lo decide il master, non il telefono
  // di chi se la mette in testa.
  game.settings.register(MODULO, "bdArchivio", {
    scope: "world", config: false, type: Array, default: [],
    onChange: () => ridisegnaTutte()
  });

  // Gli incarichi del master: per tutto il tavolo o per un personaggio.
  // Li scrive solo la console; l'App Incarichi li legge accanto a quelli
  // che ogni giocatore si scrive da solo.
  // Il Quartier Generale della squadra: PMQG, migliorie, chi lo ha. Lo
  // scrive solo il master; i giocatori propongono dalle loro schede.
  game.settings.register(MODULO, "qg", {
    scope: "world", config: false, type: Object, default: {},
    onChange: () => ridisegnaTutte()
  });

  game.settings.register(MODULO, "incarichi", {
    scope: "world", config: false, type: Array, default: [],
    onChange: () => ridisegnaTutte()
  });

  // Il calendario condiviso: lo compila il master dalla console.
  game.settings.register(MODULO, "calendario", {
    scope: "world", config: false, type: Object, default: { voci: [] },
    onChange: () => ridisegnaTutte()
  });

  // Il canone che scatta col calendario. Prima il mese lo faceva partire
  // solo il tasto del master, di proposito: un automatismo appeso
  // all'orologio del mondo non succede mai, se il tempo non avanza. Adesso
  // il tempo lo fa avanzare la console, quindi l'automatismo ha senso — ma
  // il tasto resta, e questo interruttore lo spegne.
  game.settings.register(MODULO, "mesiAuto", {
    name: "CPRX.ImpostazioneMesiAuto", hint: "CPRX.ImpostazioneMesiAutoNota",
    scope: "world", config: true, type: Boolean, default: true,
    onChange: () => ridisegnaTutte()
  });

  // Alloggi e vitto homebrew, piu' i canoni del manuale cambiati dal master.
  game.settings.register(MODULO, "casaExtra", {
    scope: "world", config: false, type: Object,
    default: { alloggi: [], vitti: [], canoni: {} },
    onChange: () => ridisegnaTutte()
  });

  // Il Corporativo ha casa e vitto pagati dall'azienda: si riconosce dal
  // ruolo sulla scheda. Chi non vuole l'automatismo la spegne e assegna la
  // casa a mano dalla spunta sull'Agent.
  game.settings.register(MODULO, "corpGratis", {
    name: "CPRX.ImpostazioneCorpGratis", hint: "CPRX.ImpostazioneCorpGratisNota",
    scope: "world", config: true, type: Boolean, default: true,
    onChange: () => ridisegnaTutte()
  });

  // Il danno di un colpo in arena. Non e' l'arma vera del gladiatore: e'
  // la taratura dello scontro, e si cambia se i duelli durano troppo.
  game.settings.register(MODULO, "dannoArena", {
    name: "CPRX.ImpostazioneDannoArena", hint: "CPRX.ImpostazioneDannoArenaNota",
    scope: "world", config: true, type: String, default: "2d6"
  });

  // Il Database Urbano di Ziggurat. Ci scrive il master, dalla console.
  game.settings.register(MODULO, "zigguratDb", {
    scope: "world", config: false, type: Object, default: { voci: [] },
    onChange: () => ridisegnaTutte()
  });

  // La bacheca di Garden: il Data Pool locale del tavolo. E' l'unico
  // archivio condiviso su cui scrivono anche i giocatori — ma non
  // direttamente: i post passano dalla busta e li deposita il postino.
  game.settings.register(MODULO, "gardenPatch", {
    scope: "world", config: false, type: Object, default: { voci: [] },
    onChange: () => ridisegnaTutte()
  });

  // Le corse di Roach Race: aperte, puntate e corse. Le scrive il postino,
  // come la bacheca di Garden, e ne tiene poche — servono l'ultima e quella
  // in corso, il resto e' storia che sta gia' nelle statistiche di ognuno.
  game.settings.register(MODULO, "roachCorse", {
    scope: "world", config: false, type: Object, default: { corse: [] },
    onChange: () => ridisegnaTutte()
  });

  // La rubrica di lavoro del master: gli attori che gestisce sempre.
  game.settings.register(MODULO, "elencoGiocatori", {
    scope: "world", config: false, type: Object, default: { ids: [] },
    onChange: () => ridisegnaTutte()
  });

  // L'identita' libera del master, per scrivere da un numero senza scheda.
  // I PNG del master: nomi e numeri senza scheda dietro, ognuno col suo
  // archivio. `{ identita: [...], attiva }` — vedi `datiMaster()`.
  game.settings.register(MODULO, "identitaMaster", {
    scope: "world", config: false, type: Object,
    default: { identita: [], attiva: null },
    onChange: () => ridisegnaTutte()
  });

  game.modules.get(MODULO).api = {
    Agent, AgentMaster, APP, APP_ACQUISTABILI, TEMI, TIPO,
    elencoGiocatori, scriviElencoGiocatori, identitaMaster, scriviIdentitaMaster,
    identitaMasterTutte, aggiungiIdentitaMaster, attivaIdentitaMaster, eliminaIdentitaMaster,
    movimenti, accredita,
    leggiVoci, scriviVoci, trovaEddies, svuotaCatalogo, diagnostica,
    trovaReputazione, muoviReputazione,
    numeroDi, assegnaNumero, assegnaNumeri, attorePerNumero, normalizzaNumero,
    invia, traffico, conversazioni, filo,
    schedario, scriviSchedario, consegnaArretrati,
    // La bolla persa da qualche parte torna nel suo angolo di serie.
    rimettiTasto: async () => {
      await game.settings.set(MODULO, "puntoTasto", {});
      inserisciTasto();
    }
  };
});

/** Da macro, per dare un numero a tutti gli attori che non ce l'hanno. */
async function assegnaNumeri({ soloPersonaggi = false } = {}) {
  const assegnati = [];
  for (const attore of game.actors) {
    if (numeroDi(attore)) continue;
    if (!attore.isOwner) continue;
    if (soloPersonaggi && attore.type !== "character") continue;
    const numero = await assegnaNumero(attore);
    if (numero) assegnati.push(`${attore.name}: ${numero}`);
  }
  console.log("cprx-agent | numeri assegnati:", assegnati);
  ui.notifications.info(game.i18n.format("CPRX.NumeriAssegnati", { quanti: assegnati.length }));
  return assegnati;
}


/** Da lanciare in console quando qualcosa non torna. */
function diagnostica(attore) {
  attore = attore ?? attoreCorrente();
  if (!attore) return console.warn("Nessun attore selezionato.");
  const esito = trovaEddies(attore);
  console.log("--- Agent, diagnostica ---");
  console.log("Attore:", attore.name);
  console.log("Eddies:", esito.valore, "| origine:", esito.origine ?? "nessuna");
  console.log("Numero:", numeroDi(attore) || "nessuno");
  console.log("App possedute:", appPossedute(attore));
  console.log("App installate:", appInstallate(attore));
  console.log("Agent distrutto:", agentDistrutto(attore), "| interno:", haAgentInterno(attore));
  console.log("Agent in inventario:", haOggettoAgent(attore),
    "| puo' aprirlo:", puoAvereAgent(attore));
  console.log("Numeri coperti:", [...numeriCoperti(attore)].length);
  console.log("Voci archiviate:", filo(attore).length,
    "| in giacenza:", giacenza(attore).length,
    "| non letti:", messaggiNonLetti(attore));
  console.log("Applicante eletto:", game.users.get(applicanteDi(attore))?.name ?? "nessuno");
  console.log("Sono il postino:", sonoIlPostino());
  console.log("Schedario NCPD:", schedario().length, "voci");
  return esito;
}

/* ------------------------------------------------------------------ */
/* Punti di accesso                                                     */
/* ------------------------------------------------------------------ */

function attoreCorrente() {
  return canvas?.tokens?.controlled?.[0]?.actor ?? game.user?.character ?? null;
}

/**
 * Il master senza token selezionato non ha un Agent personale da aprire:
 * gli si apre la console. Un giocatore in quella condizione riceve l'avviso
 * di sempre, perche' per lui non c'e' niente da aprire.
 */
function apriAgentGiusto() {
  const attore = attoreCorrente();
  if (attore) return Agent.apri(attore);
  if (game.user.isGM) return AgentMaster.apri();
  return Agent.apri(null);
}

function inserisciTasto() {
  document.getElementById("cprx-agent-tasto")?.remove();

  const modo = game.settings.get(MODULO, "posizioneTasto");
  if (modo === "nessuno") return;

  // Niente Agent in tasca, niente tasto. Il master lo vede sempre: senza
  // token selezionato gli apre la console, che non e' di nessun attore.
  if (!game.user.isGM && !puoAvereAgent(attoreCorrente())) return;

  const tasto = document.createElement("button");
  tasto.id = "cprx-agent-tasto";
  tasto.type = "button";
  tasto.className = `cprx-tasto cprx-tasto--${modo}`;

  if (modo === "navigazione") {
    tasto.title = game.i18n.localize("CPRX.ApriAgent");
    tasto.innerHTML = `<i class="fa-solid fa-mobile-screen-button"></i><span>AGENT</span>`;
    tasto.addEventListener("click", () => apriAgentGiusto());
    const alto = document.getElementById("ui-top");
    (alto ?? document.body).appendChild(tasto);
    return;
  }

  // La bolla. Il titolo dice anche che si sposta: un tasto che si trascina
  // e non lo dice, non lo trascina nessuno.
  tasto.title = `${game.i18n.localize("CPRX.ApriAgent")} — ${game.i18n.localize("CPRX.TastoSposta")}`;
  tasto.setAttribute("aria-label", game.i18n.localize("CPRX.ApriAgent"));
  tasto.innerHTML = `<i class="fa-solid fa-mobile-screen-button"></i>`;
  document.body.appendChild(tasto);
  piazzaTasto(tasto);
  agganciaBolla(tasto);
}

/** Dove va la bolla: quella salvata, o in basso a destra accanto alla chat. */
function piazzaTasto(tasto, punto = game.settings.get(MODULO, "puntoTasto")) {
  const lato = tasto.offsetWidth || 48;
  const largo = window.innerWidth;
  const alto = window.innerHeight;
  const x = Number.isFinite(punto?.x) ? punto.x * largo : largo - 330 - lato;
  const y = Number.isFinite(punto?.y) ? punto.y * alto : alto - 110 - lato;
  // Mai fuori dallo schermo: una finestra rimpicciolita non deve perdere
  // la bolla oltre il bordo, dove non la ritrova piu' nessuno.
  tasto.style.left = `${Math.round(Math.min(Math.max(4, x), largo - lato - 4))}px`;
  tasto.style.top = `${Math.round(Math.min(Math.max(4, y), alto - lato - 4))}px`;
}

/**
 * Trascinare e premere sono lo stesso gesto fino a quando il dito non si
 * sposta: sotto i cinque pixel e' un clic e apre l'Agent, oltre e' uno
 * spostamento e non apre niente. Il punto si salva al rilascio, non a ogni
 * movimento — un'impostazione scritta sessanta volte al secondo e' un
 * rumore che nessuno vuole.
 */
function agganciaBolla(tasto) {
  let partenza = null;
  let spostato = false;

  tasto.addEventListener("pointerdown", (evento) => {
    if (evento.button !== 0) return;
    partenza = {
      x: evento.clientX, y: evento.clientY,
      left: tasto.offsetLeft, top: tasto.offsetTop
    };
    spostato = false;
    tasto.setPointerCapture(evento.pointerId);
  });

  tasto.addEventListener("pointermove", (evento) => {
    if (!partenza) return;
    const dx = evento.clientX - partenza.x;
    const dy = evento.clientY - partenza.y;
    if (!spostato && Math.hypot(dx, dy) < 5) return;
    spostato = true;
    tasto.classList.add("in-trascinamento");
    const lato = tasto.offsetWidth;
    tasto.style.left = `${Math.min(Math.max(4, partenza.left + dx), window.innerWidth - lato - 4)}px`;
    tasto.style.top = `${Math.min(Math.max(4, partenza.top + dy), window.innerHeight - lato - 4)}px`;
  });

  tasto.addEventListener("pointerup", async () => {
    if (!partenza) return;
    partenza = null;
    tasto.classList.remove("in-trascinamento");
    if (!spostato) {
      apriAgentGiusto();
      return;
    }
    await game.settings.set(MODULO, "puntoTasto", {
      x: tasto.offsetLeft / window.innerWidth,
      y: tasto.offsetTop / window.innerHeight
    });
  });

  tasto.addEventListener("pointercancel", () => {
    partenza = null;
    tasto.classList.remove("in-trascinamento");
  });

  // Da tastiera si apre e basta: il trascinamento e' un gesto del mouse.
  tasto.addEventListener("keydown", (evento) => {
    if (evento.key === "Enter" || evento.key === " ") {
      evento.preventDefault();
      apriAgentGiusto();
    }
  });
}

// Lo schermo cambia misura: la bolla resta nel suo angolo e dentro i bordi.
window.addEventListener("resize", () => {
  const tasto = document.getElementById("cprx-agent-tasto");
  if (tasto?.classList.contains("cprx-tasto--flottante")) piazzaTasto(tasto);
});

Hooks.once("ready", async () => {
  inserisciTasto();

  // Il personaggio assegnato all'utente deve essere raggiungibile anche se
  // non ha ancora aperto l'Agent. Gli altri prendono il numero all'apertura.
  const mio = game.user?.character;
  if (mio?.isOwner && !numeroDi(mio)) await assegnaNumero(mio);

  // Il QG della prima versione stava sulle schede: un GM solo lo raccoglie
  // nel conto della squadra, una volta.
  if (game.user.isGM && sonoIlPostino()) await migraQgVecchio();

  // Chi apre per primo fra i GM svuota la giacenza: la posta arrivata mentre
  // non c'era nessun postino viene archiviata adesso.
  await consegnaArretrati();
});

/** Se il postino si scollega, il prossimo GM eredita la giacenza. */
Hooks.on("userConnected", () => {
  if (game.user.isGM) consegnaArretrati();
});
Hooks.on("renderSceneNavigation", () => inserisciTasto());

Hooks.on("getSceneControlButtons", (controls) => {
  if (!game.settings.get(MODULO, "tastoBarra")) return;
  const gruppo = controls.find(c => c.name === "token");
  if (!gruppo) return;

  gruppo.tools.push({
    name: "cprx-agent", title: "CPRX.ApriAgent",
    icon: "fa-solid fa-mobile-screen-button", button: true,
    onClick: () => apriAgentGiusto()
  });
});

/**
 * Il tasto dipende da chi hai selezionato e da cosa ha in tasca: va
 * rifatto quando cambia l'uno o l'altro. Senza questo resta appeso allo
 * stato di quando e' comparso — visibile su un personaggio che l'Agent non
 * ce l'ha, o assente su uno che l'ha appena comprato.
 */
Hooks.on("controlToken", () => inserisciTasto());

for (const evento of ["createItem", "deleteItem"]) {
  Hooks.on(evento, (oggetto) => {
    if (!NOMI_AGENT.test(oggetto?.name ?? "")) return;
    if (oggetto.parent?.id !== attoreCorrente()?.id) return;
    inserisciTasto();
  });
}

Hooks.on("getActorSheetHeaderButtons", (scheda, bottoni) => {
  const attore = scheda.document ?? scheda.actor;
  if (!attore?.isOwner) return;
  if (!puoAvereAgent(attore)) return;

  bottoni.unshift({
    label: "Agent", class: "cprx-agent-scheda",
    icon: "fa-solid fa-mobile-screen-button",
    onclick: () => Agent.apri(attore)
  });
});

/**
 * Quali avvisi ha gia' suonato questo client. Parte dall'ora di avvio: chi
 * apre Foundry non deve sentire venti avvisi vecchi tutti insieme, quelli
 * li trova scritti nel quadro.
 */
const AVVIO_CLIENT = Date.now();
const avvisiSuonati = new Map();

function suonaAvvisi(attore) {
  const dopo = avvisiSuonati.get(attore.id) ?? AVVIO_CLIENT;
  const nuovi = avvisiDi(attore).filter(a => a.squilla && a.quando > dopo);
  if (!nuovi.length) return;
  avvisiSuonati.set(attore.id, Math.max(...nuovi.map(a => a.quando)));
  suona(SUONO_MESSAGGIO);
  for (const a of nuovi) {
    ui.notifications.info(a.testo ? `${a.titolo} — ${a.testo}` : a.titolo);
  }
}

/** Quante proposte per il QG aveva ogni scheda l'ultima volta che l'abbiamo vista. */
const PROPOSTE_VISTE = new Map();

Hooks.on("updateActor", (attore, cambi, opzioni, idUtente) => {
  const nostri = foundry.utils.getProperty(cambi, `flags.${MODULO}`);
  if (!nostri) {
    // Soldi e reputazione stanno sulla scheda, non nei flag: il master che
    // li cambia a mano dalla scheda deve vederli anche nella Banca, in
    // StreetWire e nella console, senza riaprire niente.
    if (foundry.utils.hasProperty(cambi, "system.wealth") || foundry.utils.hasProperty(cambi, "system.reputation")) {
      Agent.istanze.get(attore.id)?.aggiorna();
      AgentMaster.istanza?.aggiorna();
    }
    return;
  }

  Agent.istanze.get(attore.id)?.aggiorna();
  // Il saldo di un giocatore cambia sotto gli occhi del master.
  AgentMaster.istanza?.aggiorna();

  // Una proposta per il QG la vede tutto il tavolo, non solo chi l'ha fatta;
  // e al master arriva un avviso, perche' tocca a lui approvarla.
  if ("qgProposte" in nostri) {
    for (const finestra of Agent.istanze.values()) finestra.aggiorna();
    // Solo quando crescono: ritirare una proposta non e' una notizia.
    const nuove = (nostri.qgProposte ?? []).length;
    const prima = PROPOSTE_VISTE.get(attore.id) ?? 0;
    PROPOSTE_VISTE.set(attore.id, nuove);
    if (game.user.isGM && idUtente !== game.user.id && nuove > prima && sonoIlPostino()) {
      ui.notifications.info(game.i18n.format("CPRX.QgAvvisoMaster", { chi: identita(attore).handle }));
    }
  }

  if (idUtente === game.user.id) return;
  if (!attore.isOwner) return;

  // Gli avvisi che squillano: suono e finestrella per chi gioca quella
  // scheda — non per il GM, che li ha scritti o li vede dalla console.
  if (nostri.calendario?.avvisi && !game.user.isGM) suonaAvvisi(attore);

  if (!game.settings.get(MODULO, "avvisaModifiche")) return;

  // Il postino riscrive il filo a ogni messaggio: per quello l'avviso c'e'
  // gia', ed e' quello del messaggio. La banca ha il suo avviso quando
  // arrivano i soldi. Qui interessano solo le modifiche a mano, tipo un
  // lavoro aggiunto dal master.
  //
  // `calendario` e `casa` sono zitte per lo stesso motivo: quando il tempo
  // avanza il modulo scrive su tutte le schede del tavolo in un colpo, e
  // l'avviso lo dava gia' la notifica dentro l'Agent. Senza, un mese che
  // scatta seppellisce il tavolo di finestrelle.
  const zitte = new Set(["filo", "letti", "zpostLette", "richiesteChiuse", "banca", "calendario", "casa", "bannerVisto", "roachrace", "qgProposte"]);
  const chiavi = Object.keys(nostri);
  if (chiavi.length && chiavi.every(c => zitte.has(c))) return;

  ui.notifications.info(game.i18n.format("CPRX.AvvisoAggiornamento", { nome: attore.name }));
});

/**
 * L'orologio del mondo si e' mosso. Le conseguenze stanno qui e non nei
 * tasti della console di proposito: cosi' scattano anche se a muovere il
 * tempo e' qualcos'altro — la barra di Foundry, una macro, un altro modulo
 * di calendario. `tempoAvanzato()` fa passare un GM solo.
 */
Hooks.on("updateWorldTime", async (nuovo, delta, opzioni) => {
  try {
    await tempoAvanzato(nuovo, delta, opzioni);
  } catch (errore) {
    console.error("cprx-agent | conseguenze del tempo non applicate:", errore);
  }
  AgentMaster.istanza?.aggiorna();
  for (const finestra of Agent.istanze.values()) finestra.aggiorna();
});

/**
 * La busta arriva a tutti i client. Ognuno fa la sua parte e una sola:
 * il postino la archivia e la cancella, l'applicante scrive le conseguenze
 * sulla scheda che le subisce, il destinatario suona e avvisa.
 */
Hooks.on("createChatMessage", async (messaggio) => {
  const f = messaggio.flags?.[MODULO];
  if (!f?.tipo) return;

  // Duello perso: il perdente si brucia l'Agent da solo.
  if (f.perdente) {
    const perdente = game.actors.get(f.perdente);
    if (perdente && toccaAMe(perdente) && esitoAutentico(messaggio, f)) {
      const conseguenze = await bruciaAgent(perdente);
      if (conseguenze.length) {
        await annuncia(perdente, APP_ACQUISTABILI.gladiator.icona,
          APP_ACQUISTABILI.gladiator.nome, conseguenze.join(" "));
      }
    }
  }

  // Accredito in banca: soldi sulla scheda piu' una riga di registro, e
  // tutti e due li scrive il client eletto per quella scheda.
  if (f.accredito?.su) {
    const beneficiario = game.actors.get(f.accredito.su);
    if (beneficiario && toccaAMe(beneficiario)) await applicaAccredito(f);
  }

  // Effetti che vanno scritti su una scheda che il mittente non possiede.
  if (f.applica?.su) {
    const bersaglio = game.actors.get(f.applica.su);
    if (bersaglio && toccaAMe(bersaglio)) await applicaRemoto(f);
  }

  // Gli ordini su Garden (cuori, commenti, cancellazioni) li esegue
  // `consegna()`, che chiama solo il postino: un GM solo, e anche per le
  // buste rimaste in giacenza.

  const autore = messaggio.author?.id ?? messaggio.user?.id;

  if (f.tipo === TIPO.ROACH) {
    if (f.corsa && autore !== game.user.id) avvisaCorsaRoach(f);
    for (const finestra of Agent.istanze.values()) {
      if (finestra.stato?.app === "roachrace") finestra.aggiorna();
    }
  }

  if (autore !== game.user.id) avvisaDestinatario(f);

  // Il numero libero del master: la console si aggiorna subito, senza
  // aspettare che il postino archivi, e il GM sente arrivare la posta.
  if (f.aMaster || f.daMaster) {
    if (autore !== game.user.id) avvisaMaster(f);
    AgentMaster.istanza?.aggiorna();
  }

  // Per ultimo, cosi' chi doveva leggerla l'ha gia' letta.
  if (sonoIlPostino()) await consegna(messaggio);
  else for (const id of [f.daAttore, f.aAttore]) {
    if (id) Agent.istanze.get(id)?.aggiorna();
  }
});

/**
 * Quello che arriva al numero libero. Prima non suonava niente: un
 * giocatore scriveva al «fixer» e il master se ne accorgeva solo aprendo la
 * console. Una chiamata apre la console da sola — squilla adesso, e fra 45
 * secondi non squilla piu'.
 */
function avvisaMaster(f) {
  if (!game.user.isGM || !f.aMaster) return;
  // Un PNG che scrive a un altro PNG non e' posta in arrivo: e' il master
  // che parla da solo.
  if (identitaPerNumero(f.da)) return;
  const nome = attorePerNumero(f.da)?.name || f.daNome || f.da || "—";
  // A quale PNG: con piu' identita' «messaggio da Kiwi» non dice chi deve
  // rispondere.
  const destinatario = identitaMasterTutte().find(i => voceDiIdentita(f, i));
  const png = destinatario?.nome || destinatario?.numero || "—";
  switch (f.tipo) {
    case TIPO.SMS:
      suona(SUONO_MESSAGGIO);
      ui.notifications.info(game.i18n.format("CPRX.MasterAvvisoMessaggio", { nome, png }));
      break;
    case TIPO.EMAIL:
      suona(SUONO_MESSAGGIO);
      ui.notifications.info(game.i18n.format("CPRX.MasterAvvisoMail",
        { nome, png, oggetto: f.oggetto || game.i18n.localize("CPRX.ZpostSenzaOggetto") }));
      break;
    case TIPO.CHIAMATA:
      if (f.stato !== "squilla") break;
      suona(SUONO_CHIAMATA);
      ui.notifications.info(game.i18n.format("CPRX.MasterAvvisoChiamata", { nome, png }));
      AgentMaster.apri();
      break;
  }
}

/** Suono e notifica per chi riceve, con il numero coperto se e' coperto. */
function avvisaDestinatario(f) {
  const destinatario = f.aAttore ? game.actors.get(f.aAttore) : null;
  if (!destinatario || !toccaAMe(destinatario)) return;
  if (agentDistrutto(destinatario)) return;

  const nome = (f.anonimo && !vedoInChiaro())
    ? game.i18n.localize("CPRX.Sconosciuto")
    : (f.daNome || f.da);

  switch (f.tipo) {
    case TIPO.SMS:
      suona(SUONO_MESSAGGIO);
      ui.notifications.info(game.i18n.format("CPRX.AvvisoMessaggio", { nome }));
      break;

    // Una mail arriva come un messaggio: stesso suono, e l'avviso dice
    // l'oggetto, che e' la cosa che fa decidere se aprirla adesso.
    case TIPO.EMAIL:
      suona(SUONO_MESSAGGIO);
      ui.notifications.info(game.i18n.format("CPRX.AvvisoMail",
        { nome, oggetto: f.oggetto || game.i18n.localize("CPRX.ZpostSenzaOggetto") }));
      break;

    case TIPO.CHIAMATA:
      if (f.stato !== "squilla") break;
      suona(SUONO_CHIAMATA);
      ui.notifications.info(game.i18n.format("CPRX.AvvisoChiamata", { nome }));
      if (game.settings.get(MODULO, "apriSuChiamata")) Agent.apri(destinatario);
      break;

    case TIPO.SFIDA:
      if (f.stato !== "invito") break;
      suona(SUONO_MESSAGGIO);
      ui.notifications.info(game.i18n.format("CPRX.AvvisoSfida", { nome }));
      break;

    case TIPO.SERVIZIO:
      suona(SUONO_MESSAGGIO);
      ui.notifications.info(game.i18n.format("CPRX.AvvisoRisposta", { titolo: f.titolo ?? "" }));
      break;
  }
}

/**
 * Le buste non si vedono mai in chat, nemmeno per un istante e nemmeno dal
 * GM: la corrispondenza sta nell'Agent. Quelle che restano in giacenza sono
 * comunque nascoste, quindi il log resta pulito anche senza un postino.
 */
Hooks.on("renderChatMessage", (messaggio, html) => {
  if (!messaggio.flags?.[MODULO]?.tipo) return;

  const elemento = html?.[0] ?? html;
  if (!elemento?.style) return;

  elemento.style.display = "none";
});

Hooks.on("getActorDirectoryEntryContext", (html, voci) => {
  voci.push({
    name: game.i18n.localize("CPRX.ApriAgent"),
    icon: '<i class="fa-solid fa-mobile-screen-button"></i>',
    condition: (li) => {
      const attore = game.actors.get(li.data("documentId"));
      return !!attore?.isOwner && puoAvereAgent(attore);
    },
    callback: (li) => Agent.apri(game.actors.get(li.data("documentId")))
  });
});

/* ------------------------------------------------------------------ */
/* Uso da macro                                                        */
/*                                                                     */
/*   const api = game.modules.get("cprx-agent").api;                   */
/*   api.Agent.apri(game.actors.getName("Zero"));                      */
/*                                                                     */
/* Regalare un'App senza farla pagare:                                 */
/*   const a = game.actors.getName("Zero");                            */
/*   await a.setFlag("cprx-agent", "appPossedute", ["ncpd"]);          */
/*   await a.setFlag("cprx-agent", "appInstallate", ["ncpd"]);         */
/* ------------------------------------------------------------------ */
