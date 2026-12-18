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

export const MODULO = "cprx-agent";

export const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;

/* ------------------------------------------------------------------ */
/* App di serie                                                         */
/* ------------------------------------------------------------------ */

export const APP = {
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
    // Il testo si scrive coi segni di `formattaNota()` e si legge
    // formattato: toccare una nota la apre, la matita la modifica.
    formatta: true,
    campi: [
      { chiave: "titolo", etichetta: "CPRX.CampoTitolo", tipo: "text", richiesto: true },
      { chiave: "testo", etichetta: "CPRX.CampoTesto", tipo: "textarea", righe: 10, aiuto: "CPRX.NotaAiuto" }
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

export const APP_ACQUISTABILI = {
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

export const SFONDI = [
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

export function percorsoSfondo(chiave) {
  const voce = SFONDI.find(s => s.chiave === chiave);
  return voce ? `modules/${MODULO}/assets/sfondi/${voce.file}` : "";
}

/**
 * Lo sfondo e' del personaggio, non di chi guarda: sta in un flag, come il
 * numero e la rubrica. Il tema invece resta un'impostazione client — quello
 * e' il gusto di chi ha il monitor davanti, questo e' il telefono di
 * qualcuno.
 */
export function sfondoDi(attore) {
  const scelto = attore?.getFlag(MODULO, "sfondo");
  if (scelto === "") return "";
  return SFONDI.some(s => s.chiave === scelto) ? scelto : SFONDO_PREDEFINITO;
}

/** Temi. La chiave diventa una classe CSS: tema-notte, tema-sangue, ... */
export const TEMI = {
  notte: "CPRX.TemaNotte",
  sangue: "CPRX.TemaSangue",
  militech: "CPRX.TemaMilitech",
  netrunner: "CPRX.TemaNetrunner",
  chiaro: "CPRX.TemaChiaro",
  acido: "CPRX.TemaAcido"
};

/** Le tre pagine della schermata principale, nell'ordine in cui scorrono. */
export const PAGINE_HOME = 3;

/* ------------------------------------------------------------------ */
/* Eurodollari                                                          */
/* ------------------------------------------------------------------ */

const PERCORSI_EDDIES = [
  "wealth.value", "wealth", "currency.eb",
  "eddies.value", "money.value", "resources.eddies.value"
];

export function trovaEddies(attore) {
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
export function adesso() {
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
const CODE_LAVORI = new Map();

export function inCoda(chiave, lavoro) {
  const prima = CODE_LAVORI.get(chiave) ?? Promise.resolve();
  const dopo = prima.then(lavoro, lavoro);
  const fine = dopo.catch(() => {});
  CODE_LAVORI.set(chiave, fine);
  fine.then(() => { if (CODE_LAVORI.get(chiave) === fine) CODE_LAVORI.delete(chiave); });
  return dopo;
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
export const RITARDO_AGGIORNA = 60;

/**
 * Il ridisegno da fuori di una finestra, raccolto (vedi `RITARDO_AGGIORNA`).
 * Le richieste che arrivano mentre uno e' gia' in attesa ricevono la stessa
 * promessa. Il ridisegno conserva i campi di testo (trappola 41): e' il
 * motivo per cui `aggiorna()` esiste.
 */
export function ridisegnoRaccolto(finestra) {
  if (!finestra.rendered) return undefined;
  if (finestra._ridisegnoInAttesa) return finestra._ridisegnoInAttesa;
  finestra._ridisegnoInAttesa = new Promise((risolvi) => {
    globalThis.setTimeout(() => {
      finestra._ridisegnoInAttesa = null;
      if (!finestra.rendered) return risolvi(undefined);
      finestra._conservaCampi = true;
      risolvi(finestra.render());
    }, RITARDO_AGGIORNA);
  });
  return finestra._ridisegnoInAttesa;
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
export function proteggiAzioni(azioni, { libere = [] } = {}) {
  for (const [nome, voce] of Object.entries(azioni)) {
    if (typeof voce === "function" && !libere.includes(nome)) azioni[nome] = unaAllaVolta(voce);
  }
  return azioni;
}

function unaAllaVolta(gestore) {
  return function (event, target) {
    if (this._azioneInCorso) return undefined;
    const esito = gestore.call(this, event, target);
    if (!(esito instanceof Promise)) return esito;
    this._azioneInCorso = true;
    return esito.finally(() => { this._azioneInCorso = false; });
  };
}

/**
 * Scala una somma dagli eurodollari. Restituisce false se non e' possibile.
 * Il segno lo mette lei, quindi **non serve per restituire**: un rimborso
 * passa da `accredita()` col segno piu'.
 */
export async function paga(attore, importo, motivo = "") {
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
export async function accredita(attore, importo, motivo = "") {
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

export const TIPO = {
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
export const TIPI_DA_ARCHIVIARE = new Set([TIPO.SMS, TIPO.CHIAMATA, TIPO.SFIDA, TIPO.EMAIL]);

/** Uno squillo senza risposta si spegne da solo dopo questo tempo. */
export const DURATA_SQUILLO = 45000;

/**
 * Tetto a una chiamata in corso. Serve perche' la chiusura e' un messaggio:
 * chi chiude il browser a meta' telefonata non lo manda mai, e senza un
 * limite la schermata di chiamata resterebbe incollata sull'Agent per sempre.
 */
export const DURATA_MASSIMA_CHIAMATA = 30 * 60000;

/** Un invito a duello scade se resta appeso troppo a lungo. */
export const DURATA_INVITO = 10 * 60000;

export const SUONO_MESSAGGIO = "sounds/notify.wav";
export const SUONO_CHIAMATA = "sounds/drums.wav";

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

const NOTA_SPUNTA = /^(\s*[-*]\s+)\[( |x|X)\](\s+|$)/;
const NOTA_PUNTO = /^\s*[-*]\s+(.*)$/;
const NOTA_NUMERO = /^\s*\d+[.)]\s+(.*)$/;
const NOTA_TITOLO = /^\s*#{1,3}\s+(.*)$/;
const NOTA_RIGA = /^\s*(-{3,}|_{3,}|\*{3,})\s*$/;

/** Grassetto, corsivo, barrato e codice dentro una riga già sfuggita. */
function formattaInLinea(sfuggito) {
  return sfuggito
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
 * Con `spuntabile` le caselle sono bottoni con `data-action="notaSpunta"`;
 * senza, sono icone e basta — chi non puo' scrivere la nota la legge.
 */
export function formattaNota(testo, { spuntabile = false, id = "" } = {}) {
  const righe = String(testo ?? "").replace(/\r\n?/g, "\n").split("\n");
  const pezzi = [];
  let lista = null;        // "ul" | "ol" | "spunte"
  let paragrafo = [];

  const chiudiParagrafo = () => {
    if (paragrafo.length) pezzi.push(`<p>${paragrafo.join("<br>")}</p>`);
    paragrafo = [];
  };
  const chiudiLista = () => {
    if (lista) pezzi.push(lista === "ol" ? "</ol>" : "</ul>");
    lista = null;
  };
  const apriLista = (tipo) => {
    if (lista === tipo) return;
    chiudiLista();
    chiudiParagrafo();
    pezzi.push(tipo === "ol" ? "<ol>" : `<ul${tipo === "spunte" ? ' class="agent-nota-spunte"' : ""}>`);
    lista = tipo;
  };

  righe.forEach((riga, indice) => {
    const spunta = riga.match(NOTA_SPUNTA);
    if (spunta) {
      apriLista("spunte");
      const fatta = spunta[2] !== " ";
      const resto = formattaInLinea(esc(riga.slice(spunta[0].length)));
      const icona = `<i class="${fatta ? "fa-solid fa-square-check" : "fa-regular fa-square"}"></i>`;
      const casella = spuntabile
        ? `<button type="button" class="agent-nota-spunta" data-action="notaSpunta" data-id="${esc(id)}" data-riga="${indice}" aria-pressed="${fatta}">${icona}</button>`
        : `<span class="agent-nota-spunta">${icona}</span>`;
      pezzi.push(`<li class="${fatta ? "fatta" : ""}">${casella}<span>${resto}</span></li>`);
      return;
    }
    const punto = riga.match(NOTA_PUNTO);
    if (punto && !NOTA_RIGA.test(riga)) {
      apriLista("ul");
      pezzi.push(`<li>${formattaInLinea(esc(punto[1]))}</li>`);
      return;
    }
    const numero = riga.match(NOTA_NUMERO);
    if (numero) {
      apriLista("ol");
      pezzi.push(`<li>${formattaInLinea(esc(numero[1]))}</li>`);
      return;
    }

    chiudiLista();
    if (!riga.trim()) { chiudiParagrafo(); return; }
    if (NOTA_RIGA.test(riga)) { chiudiParagrafo(); pezzi.push("<hr>"); return; }
    const titolo = riga.match(NOTA_TITOLO);
    if (titolo) {
      chiudiParagrafo();
      pezzi.push(`<h4>${formattaInLinea(esc(titolo[1]))}</h4>`);
      return;
    }
    paragrafo.push(formattaInLinea(esc(riga)));
  });
  chiudiLista();
  chiudiParagrafo();
  return pezzi.join("");
}

/**
 * La stessa nota senza segni, per l'anteprima dell'elenco e per la
 * ricerca: tre righe tagliate a meta' di un `**` si leggono peggio del
 * testo crudo.
 */
export function testoNota(testo) {
  return String(testo ?? "").replace(/\r\n?/g, "\n").split("\n")
    .map(riga => {
      if (NOTA_RIGA.test(riga)) return "";
      const spunta = riga.match(NOTA_SPUNTA);
      if (spunta) return `${spunta[2] === " " ? "☐" : "☑"} ${riga.slice(spunta[0].length)}`;
      const titolo = riga.match(NOTA_TITOLO);
      if (titolo) return titolo[1];
      const punto = riga.match(NOTA_PUNTO);
      if (punto) return `· ${punto[1]}`;
      return riga;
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
export function spunteNota(testo) {
  let fatte = 0;
  let totali = 0;
  for (const riga of String(testo ?? "").split(/\r\n?|\n/)) {
    const spunta = riga.match(NOTA_SPUNTA);
    if (!spunta) continue;
    totali += 1;
    if (spunta[2] !== " ") fatte += 1;
  }
  return { fatte, totali };
}

/**
 * Spunta o toglie la spunta alla casella di una riga. Se quella riga non
 * e' una casella torna il testo com'era: una nota cambiata da un'altra
 * parte nel frattempo non deve prendersi una `[x]` nel posto sbagliato.
 */
export function spuntaNota(testo, indice) {
  const righe = String(testo ?? "").replace(/\r\n?/g, "\n").split("\n");
  const riga = righe[indice];
  const spunta = riga?.match(NOTA_SPUNTA);
  if (!spunta) return testo;
  const segno = spunta[2] === " " ? "x" : " ";
  righe[indice] = `${spunta[1]}[${segno}]${spunta[3]}${riga.slice(spunta[0].length)}`;
  return righe.join("\n");
}

export function esc(testo) {
  return String(testo ?? "").replace(/[&<>"']/g, c =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}

/**
 * Porta una finestra davanti alle altre appena ha finito di disegnarsi.
 * `render(true)` non lo fa: una finestra aperta dalla scheda di un
 * personaggio restava sotto la scheda, e una gia' aperta restava dov'era.
 * Se era ridotta a icona, la riapre.
 */
export function davanti(resa, finestra) {
  Promise.resolve(resa).then(() => {
    if (finestra?.minimized) finestra.maximize?.();
    finestra?.bringToFront?.();
  }).catch(() => {});
}

export function suona(percorso) {
  if (!game.settings.get(MODULO, "suoni")) return;
  const aiuto = foundry.audio?.AudioHelper ?? globalThis.AudioHelper;
  try {
    aiuto?.play({ src: percorso, volume: 0.5, autoplay: true, loop: false }, false);
  } catch (errore) {
    console.warn("cprx-agent | suono non riproducibile:", errore);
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
export function mescola(destinazione, sorgente = {}) {
  for (const [nome, descrittore] of Object.entries(Object.getOwnPropertyDescriptors(sorgente))) {
    // `in` e non `Object.hasOwn`: un nome ereditato da Foundry (`_onRender`,
    // `_prepareContext`) sostituirebbe il suo in silenzio.
    if (nome in destinazione) throw new Error(`mescola: ${nome} c'e' gia'`);
    Object.defineProperty(destinazione, nome, { ...descrittore, enumerable: false });
  }
}

/**
 * I parziali dei due template: una vista per file, in templates/agent/ e
 * templates/master/. agent.hbs e master.hbs li chiamano con `{{> "..."}}`,
 * e Foundry li deve avere registrati prima del primo ridisegno. Foundry non
 * puo' leggere una cartella (un giocatore non ha il FilePicker), quindi
 * l'elenco e' scritto qui; verifica.cjs controlla che sia uguale ai file.
 */
export const PARZIALI = [
  "agent/alex.hbs", "agent/appStore.hbs", "agent/banca.hbs",
  "agent/bangme.hbs", "agent/bigIaaa.hbs", "agent/blocco.hbs",
  "agent/braindance.hbs", "agent/brainwasher.hbs", "agent/calendario.hbs",
  "agent/casa.hbs", "agent/chiamata.hbs", "agent/conversazione.hbs",
  "agent/corp.hbs", "agent/distrutto.hbs", "agent/elflines.hbs",
  "agent/form.hbs", "agent/fortify.hbs", "agent/garden.hbs",
  "agent/gladiator.hbs", "agent/home.hbs", "agent/hustool.hbs",
  "agent/impostazioni.hbs", "agent/installata.hbs", "agent/lavori.hbs",
  "agent/lista.hbs", "agent/medscan.hbs", "agent/messaggi.hbs",
  "agent/ncpd.hbs", "agent/negozio.hbs", "agent/nota.hbs",
  "agent/nuovoGruppo.hbs", "agent/patchpro.hbs", "agent/qg.hbs",
  "agent/reputazione.hbs", "agent/roach.hbs", "agent/sentinel.hbs",
  "agent/setup.hbs", "agent/telefono.hbs", "agent/watchbox.hbs",
  "agent/ziggurat.hbs", "agent/zpost.hbs",
  "master/arena.hbs", "master/banca.hbs", "master/braindance.hbs",
  "master/corp.hbs", "master/garden.hbs", "master/incarichi.hbs",
  "master/ncpd.hbs", "master/posta.hbs", "master/qg.hbs",
  "master/sessione.hbs", "master/stati.hbs", "master/tavolo.hbs",
  "master/tempo.hbs", "master/ziggurat.hbs"
].map(p => `modules/${MODULO}/templates/${p}`);

let parzialiCaricati = null;

/**
 * Carica i parziali una volta sola. La chiama `init`, e le due finestre la
 * aspettano in `_preRender`: chi apre l'Agent prima che i file siano
 * arrivati aspetta invece di trovarsi un parziale che non c'e'.
 * `loadTemplates` in v13 sta in `foundry.applications.handlebars`.
 */
export function caricaParziali() {
  const carica = foundry.applications.handlebars?.loadTemplates ?? globalThis.loadTemplates;
  // Un caricamento fallito non resta in memoria: chiuderebbe le due finestre
  // fino al prossimo ricaricamento della pagina. La prossima volta riprova.
  parzialiCaricati ??= carica(PARZIALI).catch((errore) => {
    parzialiCaricati = null;
    throw errore;
  });
  return parzialiCaricati;
}
