/**
 * Le scene del banco: un tavolo finto con dati che somigliano a una partita
 * vera, e per ogni schermata principale lo stato in cui mettere la finestra.
 *
 * I dati sono **voluti**: una rubrica di otto voci, un filo con bolle mie e
 * altrui, chiamate perse e rifiutate, notifiche di ogni genere. Con i dati
 * minimi di `verifica.cjs` le schermate escono vuote, e una schermata vuota
 * non dice niente su come sta il CSS.
 */
import { ADESSO, AttoreFinto } from "./foundry-finto.mjs";

const MINUTO = 60_000;
const ORA = 60 * MINUTO;
const GIORNO = 24 * ORA;

/** Gli altri capi della rete: hanno un numero, quindi un nome a schermo. */
const ALTRI = [
  { id: "attoreRogue", name: "Rogue", numero: "555-0001" },
  { id: "attoreKiwi", name: "Kiwi", numero: "555-0002" },
  { id: "attoreCacciatore", name: "Il Cacciatore", numero: "555-7629" },
  { id: "attoreBlue", name: "Mr. Blue", numero: "555-1006" },
  { id: "attoreJudy", name: "Judy Alvarez", numero: "555-3310" },
  { id: "attoreRiver", name: "River Ward", numero: "555-4471" },
  { id: "attoreWakako", name: "Wakako Okada", numero: "555-8800" },
  { id: "attoreDex", name: "Dexter DeShawn", numero: "555-6120" }
];

const MIO = "555-2467";

let progressivo = 0;
const id = (prefisso) => `${prefisso}${String(++progressivo).padStart(4, "0")}`;

/** Una riga di SMS fra me e un altro capo. */
function sms(altro, testo, minutiFa, { mio = false } = {}) {
  return {
    tipo: "sms", idVoce: id("v"), quando: ADESSO - minutiFa * MINUTO,
    da: mio ? MIO : altro.numero, a: mio ? altro.numero : MIO,
    daAttore: mio ? "attoreZero" : altro.id, aAttore: mio ? altro.id : "attoreZero",
    daNome: mio ? "Zero" : altro.name, aNome: mio ? altro.name : "Zero",
    testo, anonimo: false, aAttori: []
  };
}

/** Una catena di chiamata: squillo, poi l'esito. */
function chiamata(altro, minutiFa, esito, { uscente = false } = {}) {
  const idChiamata = id("c");
  const da = uscente ? MIO : altro.numero;
  const a = uscente ? altro.numero : MIO;
  const base = {
    tipo: "chiamata", idChiamata, membri: [da, a], aAttori: [], anonimo: false,
    daAttore: uscente ? "attoreZero" : altro.id, aAttore: uscente ? altro.id : "attoreZero"
  };
  const voci = [{
    ...base, idVoce: id("v"), stato: "squilla", da, a,
    daNome: uscente ? "Zero" : altro.name, quando: ADESSO - minutiFa * MINUTO
  }];
  if (esito === "persa") {
    voci.push({ ...base, idVoce: id("v"), stato: "persa", da, a, quando: ADESSO - minutiFa * MINUTO + 40_000 });
  } else if (esito === "rifiuto") {
    voci.push({ ...base, idVoce: id("v"), stato: "rifiuto", da: a, a: da, quando: ADESSO - minutiFa * MINUTO + 8_000 });
  } else if (esito === "conclusa") {
    voci.push({ ...base, idVoce: id("v"), stato: "risposta", da: a, a: da, quando: ADESSO - minutiFa * MINUTO + 6_000 });
    voci.push({ ...base, idVoce: id("v"), stato: "chiusa", da: a, a: da, quando: ADESSO - minutiFa * MINUTO + 4 * MINUTO });
  }
  return voci;
}

const [rogue, kiwi, cacciatore, blue, judy, river, wakako, dex] = ALTRI;

/**
 * Il filo. I tempi sono scelti perche' le otto notifiche del quadro
 * contengano un genere di ognuno: SMS, chiamata persa, soldi in entrata e in
 * uscita, voce del master, avviso del calendario. Il filo con Rogue e' lungo
 * apposta: piu' di uno schermo, cosi' lo scorrimento si vede.
 */
function filoPieno() {
  const lungo = [
    "Sei sveglio?", "Ho un problema col fixer di Kabuki.", "Quale dei tre?",
    "Quello che ti deve ancora 800.", "Ah. Quello.", "Dice che ha pagato Kiwi.",
    "Kiwi non ha visto un eddie.", "Lo immaginavo.", "Ci passo domani mattina.",
    "Vengo con te. Porto la Malorian.", "Niente Malorian, è un incontro civile.",
    "Civile come l'ultima volta?", "L'ultima volta non è stata colpa mia.",
    "Il bar è ancora chiuso per i danni.", "Dettagli.", "Domani alle nove, allora.",
    "Alle nove. Non fare tardi."
  ];
  return [
    ...chiamata(blue, 3 * GIORNO / MINUTO, "conclusa", { uscente: true }),
    sms(blue, "Il lavoro a Watson è confermato. Ti mando i dettagli stasera.", 3 * GIORNO / MINUTO - 30),
    sms(blue, "Ricevuto. Porto Kiwi.", 3 * GIORNO / MINUTO - 25, { mio: true }),
    sms(judy, "Hai ancora quel BD che ti avevo prestato?", 2 * GIORNO / MINUTO),
    sms(judy, "Sì, te lo riporto domani al Lizzie's.", 2 * GIORNO / MINUTO - 12, { mio: true }),
    ...chiamata(rogue, 31 * 60, "rifiuto"),
    ...lungo.map((testo, i) => sms(rogue, testo, 30 * 60 - i * 7, { mio: i % 3 === 1 })),
    sms(kiwi, "Il netrunner dell'Arasaka si è scollegato. Abbiamo dieci minuti.", 18 * 60),
    sms(kiwi, "Arrivo.", 18 * 60 - 2, { mio: true }),
    ...chiamata(cacciatore, 50, "persa"),
    sms(rogue, "Afterlife alle dieci. Non fare tardi stavolta.", 12),
    sms(rogue, "E porta i soldi.", 11)
  ];
}

function rubrica() {
  const ruoli = ["Fixer", "Netrunner", "Solo", "Fixer", "Techie", "Lawman", "Fixer", "Fixer"];
  return ALTRI.map((a, i) => ({
    id: id("k"), creato: ADESSO - (30 - i) * GIORNO,
    nome: a.name, numero: a.numero, ruolo: ruoli[i], handle: "",
    preferito: i < 3, nascosto: false, note: ""
  }));
}

function registroBanca() {
  const righe = [
    [1500, "BangMe!", "Kiwi", 20 * MINUTO],
    [-100, "First aid", "Trauma Team", 2 * ORA],
    [-100, "First aid", "Trauma Team", 2 * ORA + 4 * MINUTO],
    [-100, "First aid", "Trauma Team", 2 * ORA + 9 * MINUTO],
    [2400, "Lavoro Watson", "Mr. Blue", 26 * ORA],
    [-500, "Surgery and medical tech", "Trauma Team", 2 * GIORNO],
    [-1200, "Affitto", "Padrone di casa", 4 * GIORNO],
    [350, "Rimborso", "Kiwi", 5 * GIORNO],
    [-80, "Kibble", "Kiroshi Mart", 6 * GIORNO]
  ];
  return righe.map(([importo, causale, controparte, fa]) => ({
    id: id("b"), quando: ADESSO - fa, importo, causale, controparte
  }));
}

function lavori() {
  return [
    { id: id("l"), creato: ADESSO - 3 * GIORNO, titolo: "Recupero dati", committente: "Mr. Blue", ricompensa: 2400, stato: "corso", dettagli: "" },
    // Messo dal master sulla scheda: e' la voce `daMaster` delle notifiche.
    { id: id("l"), creato: ADESSO - 40 * MINUTO, daMaster: true, titolo: "Scorta al porto", committente: "Wakako Okada", ricompensa: 1800, stato: "proposto", dettagli: "" },
    { id: id("l"), creato: ADESSO - 9 * GIORNO, titolo: "Furto alla Militech", committente: "Dexter DeShawn", ricompensa: 5000, stato: "concluso", dettagli: "" }
  ];
}

const APP_COMPRATE = ["gladiator", "fortify", "medscan", "ziggurat", "reputazione", "watchbox", "brainwasher"];

/** Il personaggio di cui si guarda il telefono, nello stato voluto. */
export function creaZero({ vuoto = false, chiamataInArrivo = false, chiamataInCorso = false } = {}) {
  progressivo = 0;
  let filo = vuoto ? [] : filoPieno();

  if (chiamataInArrivo || chiamataInCorso) {
    const idChiamata = "cBanco";
    const base = {
      tipo: "chiamata", idChiamata, membri: [cacciatore.numero, MIO], aAttori: [],
      anonimo: false, daAttore: cacciatore.id, aAttore: "attoreZero"
    };
    filo = [...filo, { ...base, idVoce: "vSquillo", stato: "squilla", da: cacciatore.numero, a: MIO,
      daNome: cacciatore.name, quando: ADESSO - 5_000 }];
    if (chiamataInCorso) {
      filo.push({ ...base, idVoce: "vRisposta", stato: "risposta", da: MIO, a: cacciatore.numero,
        daAttore: "attoreZero", aAttore: cacciatore.id, quando: ADESSO - 2_000 });
    }
  }

  return new AttoreFinto({
    id: "attoreZero",
    name: "Zero",
    img: "modules/cprx-agent/assets/sfondi/fixer.jpg",
    system: {
      wealth: { value: 997040 },
      reputation: { value: 4, transactions: [] }
    },
    items: [{ id: "oggettoAgent", name: "Agent", type: "gear" }],
    flags: conOraDelMondo({
      numero: MIO,
      handle: "Zero",
      nomeVero: "Anastasia Laskowska",
      setup: { fatto: true, quando: ADESSO - 40 * GIORNO },
      sfondo: "dangergal",
      contatti: vuoto ? [] : rubrica(),
      lavori: vuoto ? [] : lavori(),
      note: [],
      banca: vuoto ? [] : registroBanca(),
      filo,
      letti: vuoto ? {} : { [blue.numero]: ADESSO, [judy.numero]: ADESSO, [kiwi.numero]: ADESSO },
      // Un avviso del calendario: la sesta sorgente delle notifiche.
      calendario: vuoto ? {} : { avvisi: [{
        id: "avvisoSettimana", quando: ADESSO - 100 * MINUTO, genere: "settimana",
        titolo: "New week", testo: "Week 13 begins: Monday, March 29"
      }] },
      appPossedute: APP_COMPRATE,
      appInstallate: APP_COMPRATE
    })
  });
}

/**
 * Ogni voce porta due tempi: `quando` e' l'ora vera, `mondo` il `worldTime`
 * del momento in cui e' nata, ed e' quello che il telefono mostra. Senza,
 * l'Agent scrive un trattino al posto dell'ora. Nel banco il calendario parte
 * dal 1970 (`dataZero`) e `worldTime` vale `ADESSO`, quindi i due tempi
 * coincidono: qui si ricava `mondo` da `quando` (o da `creato`) su ogni voce
 * che non ce l'ha gia'.
 */
function conOraDelMondo(valore) {
  if (Array.isArray(valore)) return valore.map(conOraDelMondo);
  if (!valore || typeof valore !== "object") return valore;
  const copia = Object.fromEntries(Object.entries(valore).map(([k, v]) => [k, conOraDelMondo(v)]));
  const vero = typeof copia.quando === "number" ? copia.quando
    : typeof copia.creato === "number" ? copia.creato : null;
  if (vero !== null && copia.mondo === undefined) copia.mondo = Math.floor(vero / 1000);
  return copia;
}

/** Gli altri attori del mondo: servono a risolvere un numero in un nome. */
export function creaAltri() {
  return ALTRI.map(a => new AttoreFinto({
    id: a.id, name: a.name,
    items: [{ id: `ogg-${a.id}`, name: "Agent", type: "gear" }],
    flags: { numero: a.numero, setup: { fatto: true } }
  }));
}

/**
 * Le scene: il personaggio da usare e cosa fare alla finestra prima di
 * chiederle il contesto. `chiave` diventa il nome del file.
 */
export const SCENE = [
  // La striscia ha la sua scena; nelle altre e' chiusa, come dopo averla
  // scartata col dito: coprirebbe la testata di ogni App.
  { chiave: "striscia", striscia: true, prepara: (w) => { w.stato.app = "banca"; } },
  { chiave: "blocco", prepara: (w) => { w._sbloccato = false; } },
  // `contiene`: pezzi che la resa deve avere. Se i dati si impoveriscono,
  // il banco lo dice invece di fotografare una schermata piu' povera.
  { chiave: "home-quadro", prepara: (w) => { w._pagina = 0; },
    contiene: ["genere-sms", "genere-persa", "genere-entrata", "genere-uscita", "genere-master"] },
  { chiave: "home-app", prepara: (w) => { w._pagina = 1; } },
  { chiave: "home-sistema", prepara: (w) => { w._pagina = 2; } },
  { chiave: "messaggi", prepara: (w) => { w.stato.app = "messaggi"; } },
  { chiave: "messaggi-vuoto", attore: { vuoto: true }, prepara: (w) => { w.stato.app = "messaggi"; } },
  { chiave: "conversazione", prepara: (w) => { w.stato.app = "messaggi"; w.stato.conversazione = rogue.numero; },
    almeno: { 'class="agent-bolla-testo"': 20 } },
  { chiave: "telefono-tastierino", prepara: (w) => { w.stato.app = "telefono"; w.stato.telefonoScheda = "tastierino"; } },
  { chiave: "telefono-recenti", prepara: (w) => { w.stato.app = "telefono"; w.stato.telefonoScheda = "recenti"; } },
  { chiave: "chiamata-in-arrivo", attore: { chiamataInArrivo: true }, prepara: () => {} },
  { chiave: "chiamata-in-corso", attore: { chiamataInCorso: true }, prepara: () => {} },
  { chiave: "banca", prepara: (w) => { w.stato.app = "banca"; } },
  { chiave: "appstore", prepara: (w) => { w.stato.app = "appstore"; } }
];

/** Le scene che si fotografano anche negli altri cinque temi. */
export const SCENE_IN_OGNI_TEMA = ["home-quadro", "conversazione", "banca"];
