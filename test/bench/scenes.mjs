/**
 * The bench scenes: a fake table with data that looks like a real game,
 * and for every main screen the state to put the window in.
 *
 * The data is **deliberate**: an eight-entry contact list, a thread with
 * my bubbles and others', missed and rejected calls, notifications of every
 * kind. With `check.cjs`'s minimal data the screens come out empty, and an
 * empty screen says nothing about the state of the CSS.
 */
import { NOW, ActorFake } from "./fake-foundry.mjs";

/**
 * The bench's portrait and wallpaper: a gradient, in the shape the flag has
 * once a player picked a file (`scripts/wallpaper.js`).
 */
const IMAGE = "data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/4gHYSUNDX1BST0ZJTEUAAQEAAAHIAAAAAAQwAABtbnRyUkdCIFhZWiAH4AABAAEAAAAAAABhY3NwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQAA9tYAAQAAAADTLQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAlkZXNjAAAA8AAAACRyWFlaAAABFAAAABRnWFlaAAABKAAAABRiWFlaAAABPAAAABR3dHB0AAABUAAAABRyVFJDAAABZAAAAChnVFJDAAABZAAAAChiVFJDAAABZAAAAChjcHJ0AAABjAAAADxtbHVjAAAAAAAAAAEAAAAMZW5VUwAAAAgAAAAcAHMAUgBHAEJYWVogAAAAAAAAb6IAADj1AAADkFhZWiAAAAAAAABimQAAt4UAABjaWFlaIAAAAAAAACSgAAAPhAAAts9YWVogAAAAAAAA9tYAAQAAAADTLXBhcmEAAAAAAAQAAAACZmYAAPKnAAANWQAAE9AAAApbAAAAAAAAAABtbHVjAAAAAAAAAAEAAAAMZW5VUwAAACAAAAAcAEcAbwBvAGcAbABlACAASQBuAGMALgAgADIAMAAxADb/2wBDAA0JCgsKCA0LCgsODg0PEyAVExISEyccHhcgLikxMC4pLSwzOko+MzZGNywtQFdBRkxOUlNSMj5aYVpQYEpRUk//2wBDAQ4ODhMREyYVFSZPNS01T09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT0//wAARCAAgABIDASIAAhEBAxEB/8QAGQAAAwADAAAAAAAAAAAAAAAAAAMEAQUG/8QAGxAAAgMAAwAAAAAAAAAAAAAAAAMCE2EBEUH/xAAWAQEBAQAAAAAAAAAAAAAAAAAEAgP/xAAZEQEAAwEBAAAAAAAAAAAAAAAAAQIDEhP/2gAMAwEAAhEDEQA/AOSisbFYyKx0F4KmW9MiawK6uQI6hr5swV34UrTg9acKlpwHpuRWiSnANjTgB/dfD//Z";

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/** The network's other ends: they have a number, so a name on screen. */
const OTHERS = [
  { id: "actorRogue", name: "Rogue", number: "555-0001" },
  { id: "actorNix", name: "Nix", number: "555-0002" },
  { id: "actorHunter", name: "Il Cacciatore", number: "555-7629" },
  { id: "actorBlue", name: "Mr. Blue", number: "555-1006" },
  { id: "actorLena", name: "Lena Moreau", number: "555-3310" },
  { id: "actorTomas", name: "Tomas Vrana", number: "555-4471" },
  { id: "actorEmi", name: "Emi Sato", number: "555-8800" },
  { id: "actorCal", name: "Cal Ruiz", number: "555-6120" }
];

const MY_NUMBER = "555-2467";

let progressive = 0;
const id = (prefix) => `${prefix}${String(++progressive).padStart(4, "0")}`;

/** An SMS line between me and another end. */
function sms(other, text, minutesAgo, { mine: myNumber = false } = {}) {
  return {
    type: "sms", idEntry: id("v"), when: NOW - minutesAgo * MINUTE,
    from: myNumber ? MY_NUMBER : other.number, to: myNumber ? other.number : MY_NUMBER,
    fromActor: myNumber ? "actorZero" : other.id, toActor: myNumber ? other.id : "actorZero",
    fromName: myNumber ? "Zero" : other.name, toName: myNumber ? other.name : "Zero",
    text, anonymous: false, toActors: []
  };
}

/** A call chain: ring, then the outcome. */
function call(other, minutesAgo, outcome, { outgoing = false } = {}) {
  const idCall = id("c");
  const fromNumber = outgoing ? MY_NUMBER : other.number;
  const a = outgoing ? other.number : MY_NUMBER;
  const base = {
    type: "call", idCall, members: [fromNumber, a], toActors: [], anonymous: false,
    fromActor: outgoing ? "actorZero" : other.id, toActor: outgoing ? other.id : "actorZero"
  };
  const entries = [{
    ...base, idEntry: id("v"), status: "ring", from: fromNumber, to: a,
    fromName: outgoing ? "Zero" : other.name, when: NOW - minutesAgo * MINUTE
  }];
  if (outcome === "missed") {
    entries.push({ ...base, idEntry: id("v"), status: "missed", from: fromNumber, to: a, when: NOW - minutesAgo * MINUTE + 40_000 });
  } else if (outcome === "declined") {
    entries.push({ ...base, idEntry: id("v"), status: "declined", from: a, to: fromNumber, when: NOW - minutesAgo * MINUTE + 8_000 });
  } else if (outcome === "concluded") {
    entries.push({ ...base, idEntry: id("v"), status: "answer", from: a, to: fromNumber, when: NOW - minutesAgo * MINUTE + 6_000 });
    entries.push({ ...base, idEntry: id("v"), status: "closed", from: a, to: fromNumber, when: NOW - minutesAgo * MINUTE + 4 * MINUTE });
  }
  return entries;
}

const [rogue, kiwi, hunter, blue, lena] = OTHERS;

/**
 * The thread. The times are chosen so that the dashboard's eight
 * notifications hold one of each kind: SMS, missed call, money in and out,
 * master entry, calendar notice. The thread with Rogue is long on purpose:
 * more than a screen, so the scrolling shows.
 */
function threadFull() {
  const long = [
    "Sei sveglio?", "Ho un problema col fixer di Kabuki.", "Quale dei tre?",
    "Quello che ti deve ancora 800.", "Ah. Quello.", "Dice che ha pagato Nix.",
    "Nix non ha visto un eddie.", "Lo immaginavo.", "Ci passo domani mattina.",
    "Vengo con te. Porto la Malorian.", "Niente Malorian, è un incontro civile.",
    "Civile come l'ultima volta?", "L'ultima volta non è stata colpa mia.",
    "Il bar è ancora chiuso per i danni.", "Dettagli.", "Domani alle nove, allora.",
    "Alle nove. Non fare tardi."
  ];
  return [
    ...call(blue, 3 * DAY / MINUTE, "concluded", { outgoing: true }),
    sms(blue, "Il lavoro a Watson è confermato. Ti mando i dettagli stasera.", 3 * DAY / MINUTE - 30),
    sms(blue, "Ricevuto. Porto Nix.", 3 * DAY / MINUTE - 25, { mine: true }),
    sms(lena, "Hai ancora quel BD che ti avevo prestato?", 2 * DAY / MINUTE),
    sms(lena, "Sì, te lo riporto domani al solito bar.", 2 * DAY / MINUTE - 12, { mine: true }),
    ...call(rogue, 31 * 60, "declined"),
    ...long.map((text, i) => sms(rogue, text, 30 * 60 - i * 7, { mine: i % 3 === 1 })),
    sms(kiwi, "Il netrunner dell'Arasaka si è scollegato. Abbiamo dieci minuti.", 18 * 60),
    sms(kiwi, "Arrivo.", 18 * 60 - 2, { mine: true }),
    ...call(hunter, 50, "missed"),
    sms(rogue, "Afterlife alle dieci. Non fare tardi stavolta.", 12),
    sms(rogue, "E porta i soldi.", 11)
  ];
}

function contacts() {
  const roles = ["Fixer", "Netrunner", "Solo", "Fixer", "Techie", "Lawman", "Fixer", "Fixer"];
  return OTHERS.map((a, i) => ({
    id: id("k"), created: NOW - (30 - i) * DAY,
    name: a.name, number: a.number, role: roles[i], handle: "",
    favorite: i < 3, concealed: false, notes: ""
  }));
}

function logBank() {
  const rows = [
    [1500, "BangMe!", "Nix", 20 * MINUTE],
    [-100, "First aid", "Trauma Team", 2 * HOUR],
    [-100, "First aid", "Trauma Team", 2 * HOUR + 4 * MINUTE],
    [-100, "First aid", "Trauma Team", 2 * HOUR + 9 * MINUTE],
    [2400, "Lavoro Watson", "Mr. Blue", 26 * HOUR],
    [-500, "Surgery and medical tech", "Trauma Team", 2 * DAY],
    [-1200, "Affitto", "Padrone di casa", 4 * DAY],
    [350, "Rimborso", "Nix", 5 * DAY],
    [-80, "Kibble", "Kiroshi Mart", 6 * DAY]
  ];
  return rows.map(([amount, reason, counterpart, ago]) => ({
    id: id("b"), when: NOW - ago, amount, reason, counterpart
  }));
}

function jobs() {
  return [
    { id: id("l"), created: NOW - 3 * DAY, title: "Recupero dati", client: "Mr. Blue", reward: 2400, status: "progress", details: "" },
    // Put on the sheet by the master: it is the notifications' `fromMaster` entry.
    { id: id("l"), created: NOW - 40 * MINUTE, fromMaster: true, title: "Scorta al porto", client: "Emi Sato", reward: 1800, status: "proposed", details: "" },
    { id: id("l"), created: NOW - 9 * DAY, title: "Furto alla Militech", client: "Cal Ruiz", reward: 5000, status: "done", details: "" }
  ];
}

const APP_BOUGHT = ["gladiator", "fortify", "medscan", "ziggurat", "reputation", "watchbox", "brainwasher"];

/** The character whose phone is being looked at, in the wanted state. */
export function createZero({ empty = false, callInIncoming = false, callInProgress = false } = {}) {
  progressive = 0;
  let thread = empty ? [] : threadFull();

  if (callInIncoming || callInProgress) {
    const idCall = "cBench";
    const base = {
      type: "call", idCall, members: [hunter.number, MY_NUMBER], toActors: [],
      anonymous: false, fromActor: hunter.id, toActor: "actorZero"
    };
    thread = [...thread, { ...base, idEntry: "vRing", status: "ring", from: hunter.number, to: MY_NUMBER,
      fromName: hunter.name, when: NOW - 5_000 }];
    if (callInProgress) {
      thread.push({ ...base, idEntry: "vAnswer", status: "answer", from: MY_NUMBER, to: hunter.number,
        fromActor: "actorZero", toActor: hunter.id, when: NOW - 2_000 });
    }
  }

  return new ActorFake({
    id: "actorZero",
    name: "Zero",
    img: IMAGE,
    system: {
      wealth: { value: 997040 },
      reputation: { value: 4, transactions: [] }
    },
    items: [{ id: "subjectAgent", name: "Agent", type: "gear" }],
    flags: withTimeOfWorld({
      number: MY_NUMBER,
      handle: "Zero",
      nameReal: "Mara Kessler",
      setup: { done: true, when: NOW - 40 * DAY },
      wallpaper: IMAGE,
      contacts: empty ? [] : contacts(),
      jobs: empty ? [] : jobs(),
      notes: [],
      bank: empty ? [] : logBank(),
      thread,
      readMarks: empty ? {} : { [blue.number]: NOW, [lena.number]: NOW, [kiwi.number]: NOW },
      // A calendar notice: the fourth source of notifications.
      calendar: empty ? {} : { notices: [{
        id: "noticeWeek", when: NOW - 100 * MINUTE, genre: "week",
        title: "New week", text: "Week 13 begins: Monday, March 29"
      }] },
      appOwned: APP_BOUGHT,
      appInstalled: APP_BOUGHT
    })
  });
}

/**
 * Every entry carries two times: `when` is the real time, `world` the
 * `worldTime` of the moment it was born, and it is what the phone shows.
 * Without it the Agent writes a dash in place of the time. In the bench the
 * calendar starts from 1970 (`dateZero`) and `worldTime` equals `NOW`, so
 * the two times coincide: here `world` is derived from `when` (or from
 * `created`) on every entry that does not have it already.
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

/** The world's other actors: they turn a number into a name. */
export function createOthers() {
  return OTHERS.map(a => new ActorFake({
    id: a.id, name: a.name,
    items: [{ id: `ogg-${a.id}`, name: "Agent", type: "gear" }],
    flags: { number: a.number, setup: { done: true } }
  }));
}

/**
 * The scenes: the character to use and what to do to the window before
 * asking it for the context. `key` becomes the file name.
 */
export const SCENE = [
  // The banner has its own scene; in the others it is closed, as after
  // swiping it away: it would cover every app's header.
  { key: "banner", banner: true, prepare: (w) => { w.status.app = "bank"; } },
  { key: "lock", prepare: (w) => { w._unlocked = false; } },
  // `contains`: pieces the render must have. If the data gets poorer,
  // the bench says so instead of snapshotting a poorer screen.
  { key: "home-dashboard", prepare: (w) => { w._page = 0; },
    contains: ["genre-sms", "genre-missed", "genre-income", "genre-outgoing", "genre-master"] },
  { key: "home-app", prepare: (w) => { w._page = 1; } },
  { key: "home-system", prepare: (w) => { w._page = 2; } },
  { key: "messages", prepare: (w) => { w.status.app = "messages"; } },
  { key: "messages-empty", actor: { empty: true }, prepare: (w) => { w.status.app = "messages"; } },
  { key: "conversation", prepare: (w) => { w.status.app = "messages"; w.status.conversation = rogue.number; },
    atLeast: { 'class="agent-bubble-text"': 20 } },
  { key: "phone-keypad", prepare: (w) => { w.status.app = "phone"; w.status.phoneSheet = "keypad"; } },
  { key: "phone-recent", prepare: (w) => { w.status.app = "phone"; w.status.phoneSheet = "recent"; } },
  { key: "call-in-incoming", actor: { callInIncoming: true }, prepare: () => {} },
  { key: "call-in-progress", actor: { callInProgress: true }, prepare: () => {} },
  { key: "bank", prepare: (w) => { w.status.app = "bank"; } },
  { key: "appstore", prepare: (w) => { w.status.app = "appstore"; } }
];

/** The scenes also snapshotted in the other five themes. */
export const SCENE_IN_EACH_THEME = ["home-dashboard", "conversation", "bank"];
