/**
 * Le scene del banco: un tavolo finto con dati che somigliano a una partita
 * vera, e per ogni schermata principale lo stato in cui mettere la finestra.
 *
 * I dati sono **voluti**: una rubrica di otto voci, un filo con bolle mie e
 * altrui, chiamate perse e rifiutate, notifiche di ogni genere. Con i dati
 * minimi di `verifica.cjs` le schermate escono vuote, e una schermata vuota
 * non dice niente su come sta il CSS.
 */
import { NOW, ActorFinto } from "./foundry-finto.mjs";

const MINUTO = 60_000;
const ORA = 60 * MINUTO;
const DAY = 24 * ORA;

/** Gli altri capi della rete: hanno un numero, quindi un nome a schermo. */
const OTHERS = [
  { id: "actorRogue", name: "Rogue", number: "555-0001" },
  { id: "actorKiwi", name: "Kiwi", number: "555-0002" },
  { id: "actorCacciatore", name: "Il Cacciatore", number: "555-7629" },
  { id: "actorBlue", name: "Mr. Blue", number: "555-1006" },
  { id: "actorJudy", name: "Judy Alvarez", number: "555-3310" },
  { id: "actorRiver", name: "River Ward", number: "555-4471" },
  { id: "actorWakako", name: "Wakako Okada", number: "555-8800" },
  { id: "actorDex", name: "Dexter DeShawn", number: "555-6120" }
];

const MIO = "555-2467";

let progressivo = 0;
const id = (prefix) => `${prefix}${String(++progressivo).padStart(4, "0")}`;

/** Una riga di SMS fra me e un altro capo. */
function sms(other, text, minutesFa, { mine: mio = false } = {}) {
  return {
    type: "sms", idEntry: id("v"), when: NOW - minutesFa * MINUTO,
    from: mio ? MIO : other.number, to: mio ? other.number : MIO,
    fromActor: mio ? "actorZero" : other.id, toActor: mio ? other.id : "actorZero",
    fromName: mio ? "Zero" : other.name, toName: mio ? other.name : "Zero",
    text, anonymous: false, toActors: []
  };
}

/** Una catena di chiamata: squillo, poi l'esito. */
function call(other, minutesFa, outcome, { outgoing = false } = {}) {
  const idCall = id("c");
  const da = outgoing ? MIO : other.number;
  const a = outgoing ? other.number : MIO;
  const base = {
    type: "call", idCall, members: [da, a], toActors: [], anonymous: false,
    fromActor: outgoing ? "actorZero" : other.id, toActor: outgoing ? other.id : "actorZero"
  };
  const entries = [{
    ...base, idEntry: id("v"), status: "ring", from: da, to: a,
    fromName: outgoing ? "Zero" : other.name, when: NOW - minutesFa * MINUTO
  }];
  if (outcome === "missed") {
    entries.push({ ...base, idEntry: id("v"), status: "missed", from: da, to: a, when: NOW - minutesFa * MINUTO + 40_000 });
  } else if (outcome === "declined") {
    entries.push({ ...base, idEntry: id("v"), status: "declined", from: a, to: da, when: NOW - minutesFa * MINUTO + 8_000 });
  } else if (outcome === "conclusa") {
    entries.push({ ...base, idEntry: id("v"), status: "answer", from: a, to: da, when: NOW - minutesFa * MINUTO + 6_000 });
    entries.push({ ...base, idEntry: id("v"), status: "closed", from: a, to: da, when: NOW - minutesFa * MINUTO + 4 * MINUTO });
  }
  return entries;
}

const [rogue, kiwi, cacciatore, blue, judy, river, wakako, dex] = OTHERS;

/**
 * Il filo. I tempi sono scelti perche' le otto notifiche del quadro
 * contengano un genere di ognuno: SMS, chiamata persa, soldi in entrata e in
 * uscita, voce del master, avviso del calendario. Il filo con Rogue e' lungo
 * apposta: piu' di uno schermo, cosi' lo scorrimento si vede.
 */
function threadFull() {
  const long = [
    "Sei sveglio?", "Ho un problema col fixer di Kabuki.", "Quale dei tre?",
    "Quello che ti deve ancora 800.", "Ah. Quello.", "Dice che ha pagato Kiwi.",
    "Kiwi non ha visto un eddie.", "Lo immaginavo.", "Ci passo domani mattina.",
    "Vengo con te. Porto la Malorian.", "Niente Malorian, è un incontro civile.",
    "Civile come l'ultima volta?", "L'ultima volta non è stata colpa mia.",
    "Il bar è ancora chiuso per i danni.", "Dettagli.", "Domani alle nove, allora.",
    "Alle nove. Non fare tardi."
  ];
  return [
    ...call(blue, 3 * DAY / MINUTO, "conclusa", { outgoing: true }),
    sms(blue, "Il lavoro a Watson è confermato. Ti mando i dettagli stasera.", 3 * DAY / MINUTO - 30),
    sms(blue, "Ricevuto. Porto Kiwi.", 3 * DAY / MINUTO - 25, { mine: true }),
    sms(judy, "Hai ancora quel BD che ti avevo prestato?", 2 * DAY / MINUTO),
    sms(judy, "Sì, te lo riporto domani al Lizzie's.", 2 * DAY / MINUTO - 12, { mine: true }),
    ...call(rogue, 31 * 60, "declined"),
    ...long.map((text, i) => sms(rogue, text, 30 * 60 - i * 7, { mine: i % 3 === 1 })),
    sms(kiwi, "Il netrunner dell'Arasaka si è scollegato. Abbiamo dieci minuti.", 18 * 60),
    sms(kiwi, "Arrivo.", 18 * 60 - 2, { mine: true }),
    ...call(cacciatore, 50, "missed"),
    sms(rogue, "Afterlife alle dieci. Non fare tardi stavolta.", 12),
    sms(rogue, "E porta i soldi.", 11)
  ];
}

function contacts() {
  const ruoli = ["Fixer", "Netrunner", "Solo", "Fixer", "Techie", "Lawman", "Fixer", "Fixer"];
  return OTHERS.map((a, i) => ({
    id: id("k"), created: NOW - (30 - i) * DAY,
    name: a.name, number: a.number, role: ruoli[i], handle: "",
    favorite: i < 3, concealed: false, notes: ""
  }));
}

function logBank() {
  const rows = [
    [1500, "BangMe!", "Kiwi", 20 * MINUTO],
    [-100, "First aid", "Trauma Team", 2 * ORA],
    [-100, "First aid", "Trauma Team", 2 * ORA + 4 * MINUTO],
    [-100, "First aid", "Trauma Team", 2 * ORA + 9 * MINUTO],
    [2400, "Lavoro Watson", "Mr. Blue", 26 * ORA],
    [-500, "Surgery and medical tech", "Trauma Team", 2 * DAY],
    [-1200, "Affitto", "Padrone di casa", 4 * DAY],
    [350, "Rimborso", "Kiwi", 5 * DAY],
    [-80, "Kibble", "Kiroshi Mart", 6 * DAY]
  ];
  return rows.map(([amount, reason, counterpart, fa]) => ({
    id: id("b"), when: NOW - fa, amount, reason, counterpart
  }));
}

function jobs() {
  return [
    { id: id("l"), created: NOW - 3 * DAY, title: "Recupero dati", client: "Mr. Blue", reward: 2400, status: "progress", details: "" },
    // Messo dal master sulla scheda: e' la voce `daMaster` delle notifiche.
    { id: id("l"), created: NOW - 40 * MINUTO, fromMaster: true, title: "Scorta al porto", client: "Wakako Okada", reward: 1800, status: "proposed", details: "" },
    { id: id("l"), created: NOW - 9 * DAY, title: "Furto alla Militech", client: "Dexter DeShawn", reward: 5000, status: "done", details: "" }
  ];
}

const APP_COMPRATE = ["gladiator", "fortify", "medscan", "ziggurat", "reputation", "watchbox", "brainwasher"];

/** Il personaggio di cui si guarda il telefono, nello stato voluto. */
export function createZero({ empty = false, callInIncoming = false, callInProgress = false } = {}) {
  progressivo = 0;
  let thread = empty ? [] : threadFull();

  if (callInIncoming || callInProgress) {
    const idCall = "cBench";
    const base = {
      type: "call", idCall, members: [cacciatore.number, MIO], toActors: [],
      anonymous: false, fromActor: cacciatore.id, toActor: "actorZero"
    };
    thread = [...thread, { ...base, idEntry: "vRing", status: "ring", from: cacciatore.number, to: MIO,
      fromName: cacciatore.name, when: NOW - 5_000 }];
    if (callInProgress) {
      thread.push({ ...base, idEntry: "vAnswer", status: "answer", from: MIO, to: cacciatore.number,
        fromActor: "actorZero", toActor: cacciatore.id, when: NOW - 2_000 });
    }
  }

  return new ActorFinto({
    id: "actorZero",
    name: "Zero",
    img: "modules/cprx-agent/assets/wallpapers/fixer.jpg",
    system: {
      wealth: { value: 997040 },
      reputation: { value: 4, transactions: [] }
    },
    items: [{ id: "subjectAgent", name: "Agent", type: "gear" }],
    flags: withTimeOfWorld({
      number: MIO,
      handle: "Zero",
      nameReal: "Anastasia Laskowska",
      setup: { done: true, when: NOW - 40 * DAY },
      wallpaper: "dangergal",
      contacts: empty ? [] : contacts(),
      jobs: empty ? [] : jobs(),
      notes: [],
      bank: empty ? [] : logBank(),
      thread,
      readMarks: empty ? {} : { [blue.number]: NOW, [judy.number]: NOW, [kiwi.number]: NOW },
      // Un avviso del calendario: la sesta sorgente delle notifiche.
      calendar: empty ? {} : { notices: [{
        id: "noticeWeek", when: NOW - 100 * MINUTO, genre: "week",
        title: "New week", text: "Week 13 begins: Monday, March 29"
      }] },
      appOwned: APP_COMPRATE,
      appInstalled: APP_COMPRATE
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
function withTimeOfWorld(value) {
  if (Array.isArray(value)) return value.map(withTimeOfWorld);
  if (!value || typeof value !== "object") return value;
  const copy = Object.fromEntries(Object.entries(value).map(([k, v]) => [k, withTimeOfWorld(v)]));
  const real = typeof copy.when === "number" ? copy.when
    : typeof copy.created === "number" ? copy.created : null;
  if (real !== null && copy.world === undefined) copy.world = Math.floor(real / 1000);
  return copy;
}

/** Gli altri attori del mondo: servono a risolvere un numero in un nome. */
export function createOthers() {
  return OTHERS.map(a => new ActorFinto({
    id: a.id, name: a.name,
    items: [{ id: `ogg-${a.id}`, name: "Agent", type: "gear" }],
    flags: { number: a.number, setup: { done: true } }
  }));
}

/**
 * Le scene: il personaggio da usare e cosa fare alla finestra prima di
 * chiederle il contesto. `chiave` diventa il nome del file.
 */
export const SCENE = [
  // La striscia ha la sua scena; nelle altre e' chiusa, come dopo averla
  // scartata col dito: coprirebbe la testata di ogni App.
  { key: "banner", banner: true, prepare: (w) => { w.status.app = "bank"; } },
  { key: "lock", prepare: (w) => { w._unlocked = false; } },
  // `contiene`: pezzi che la resa deve avere. Se i dati si impoveriscono,
  // il banco lo dice invece di fotografare una schermata piu' povera.
  { key: "home-dashboard", prepare: (w) => { w._page = 0; },
    contiene: ["genre-sms", "genre-missed", "genre-income", "genre-outgoing", "genre-master"] },
  { key: "home-app", prepare: (w) => { w._page = 1; } },
  { key: "home-system", prepare: (w) => { w._page = 2; } },
  { key: "messages", prepare: (w) => { w.status.app = "messages"; } },
  { key: "messages-empty", actor: { empty: true }, prepare: (w) => { w.status.app = "messages"; } },
  { key: "conversation", prepare: (w) => { w.status.app = "messages"; w.status.conversation = rogue.number; },
    almeno: { 'class="agent-bubble-text"': 20 } },
  { key: "phone-keypad", prepare: (w) => { w.status.app = "phone"; w.status.phoneSheet = "keypad"; } },
  { key: "phone-recent", prepare: (w) => { w.status.app = "phone"; w.status.phoneSheet = "recent"; } },
  { key: "call-in-incoming", actor: { callInIncoming: true }, prepare: () => {} },
  { key: "call-in-progress", actor: { callInProgress: true }, prepare: () => {} },
  { key: "bank", prepare: (w) => { w.status.app = "bank"; } },
  { key: "appstore", prepare: (w) => { w.status.app = "appstore"; } }
];

/** Le scene che si fotografano anche negli altri cinque temi. */
export const SCENE_IN_EACH_THEME = ["home-dashboard", "conversation", "bank"];
