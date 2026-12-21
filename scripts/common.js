/**
 * Agent — Cyberpunk RED
 * Foundry VTT v12, cyberpunk-red-core system.
 *
 * Data on the actor (flags["cprx-agent"]):
 *   contacts, jobs, notes    -> arrays of entries
 *   handle                   -> what the Agent calls its owner
 *   number                   -> the Agent's network number, "555-0142"
 *   readMarks                -> { numberOther: when } for the dots
 *   appOwned                 -> [key] Apps bought, forever
 *   appInstalled             -> [key] Apps currently on the screen
 *   agentDestroyed           -> true after a lost duel
 *   agentInternal            -> the Agent is implanted, not pocket-sized
 *   fortify, medscan, ziggurat -> state of the matching Apps
 *
 * Apps are NOT inventory items: they are the Agent's software. They are
 * bought once from the App Store and installed or uninstalled at will
 * without buying them again.
 *
 * Traffic between Agents (messages, calls, challenges, requests) does not
 * live in the flags: see the "Network" section for why.
 */

export const MODULE = "cprx-agent";

export const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;

/* ------------------------------------------------------------------ */
/* Built-in Apps                                                        */
/* ------------------------------------------------------------------ */

export const APP = {
  contacts: {
    label: "CPRX.AppContacts",
    icon: "fa-solid fa-address-book",
    // The contacts have no icon of their own: they live inside Phone, as on
    // a real phone. `inside` removes them from the home grid and says where
    // to go back after saving an entry.
    inside: "phone",
    new: "CPRX.NewContact",
    fields: [
      { key: "name", label: "CPRX.FieldName", type: "text", requested: true },
      { key: "number", label: "CPRX.FieldNumber", type: "text", number: true },
      { key: "role", label: "CPRX.FieldRole", type: "text" },
      { key: "handle", label: "CPRX.FieldHandle", type: "text" },
      { key: "favorite", label: "CPRX.FieldFavorite", type: "check" },
      // The number is hidden per contact: towards this person, and that is all.
      { key: "concealed", label: "CPRX.FieldHideNumber", type: "check" },
      { key: "notes", label: "CPRX.FieldNotes", type: "textarea" }
    ],
    title: (v) => v.name || "—",
    subtitle: (v) => [v.number, v.role, v.handle].filter(Boolean).join(" · "),
    // Contacts with a number can be called and messaged from the list.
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
    // The text is written with the marks of `formatNote()` and read
    // formatted: tapping a note opens it, the pencil edits it.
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
  // The Headquarters has an App of its own and does not live inside House: a
  // table that does not use it turns it off from the console, and the icon goes.
  hq: { label: "CPRX.AppHq", icon: "fa-solid fa-warehouse", special: "hq" },
  shop: { label: "CPRX.AppShop", icon: "fa-solid fa-cart-shopping", special: "shop" },
  appstore: { label: "CPRX.AppStore", icon: "fa-solid fa-cloud-arrow-down", special: "appstore" },
  // The settings are an App like the others: the gear in the status bar
  // was a command hidden in a corner, and that is not how it is done on a
  // phone.
  settings: { label: "CPRX.Settings", icon: "fa-solid fa-gear", special: "settings" }
};

/* ------------------------------------------------------------------ */
/* Purchasable Apps                                                     */
/* The Agent's software, not items. Price and Availability follow       */
/* Black Chrome; the descriptions summarize the game effect.             */
/*                                                                       */
/* `view` is the name of the template block the App turns on when you   */
/* open it: that is where the real function lives. An App without      */
/* `view` shows only its card.                                          */
/* Adding one means adding an entry here.                                */
/* ------------------------------------------------------------------ */

export const APP_PURCHASABLE = {
  gladiator: {
    maker: "Segotari",
    price: 20,
    availability: "CPRX.AvailCommon",
    icon: "fa-solid fa-gamepad",
    description: "CPRX.DescGladiator",
    view: "gladiator",
    twoPeople: true
  },
  fortify: {
    maker: "SecSystems",
    price: 100,
    availability: "CPRX.AvailPremium",
    icon: "fa-solid fa-shield-halved",
    description: "CPRX.DescFortify",
    view: "fortify"
  },
  ncpd: {
    maker: "NCPD",
    price: 500,
    availability: "CPRX.AvailCostly",
    icon: "fa-solid fa-fingerprint",
    description: "CPRX.DescNcpd",
    view: "ncpd",
    twoPeople: true
  },
  medscan: {
    maker: "Trauma Team",
    price: 20,
    availability: "CPRX.AvailCommon",
    icon: "fa-solid fa-kit-medical",
    description: "CPRX.DescMedscan",
    view: "medscan",
    twoPeople: true
  },
  ziggurat: {
    maker: "Ziggurat",
    price: 100,
    availability: "CPRX.AvailPremium",
    icon: "fa-solid fa-city",
    description: "CPRX.DescZiggurat",
    view: "ziggurat"
  },
  reputation: {
    maker: "Night City Wire",
    price: 50,
    availability: "CPRX.AvailCommon",
    icon: "fa-solid fa-tower-broadcast",
    description: "CPRX.DescReputation",
    view: "reputation"
  },

  /* --- the Apps of the DLC "All about Agents" ------------------------ */
  /* Price and availability are those of the rulebook's table.           */
  /* There is no BabelChat: it is the Messages App, which the Agent has. */

  alex: {
    maker: "Ziggurat",
    price: 0,
    availability: "CPRX.AvailFree",
    icon: "fa-solid fa-magnifying-glass-chart",
    description: "CPRX.DescAlex",
    view: "alex",
    builtIn: true
  },
  zpost: {
    maker: "Ziggurat",
    price: 0,
    availability: "CPRX.AvailFree",
    icon: "fa-solid fa-envelope",
    description: "CPRX.DescZpost",
    view: "zpost",
    twoPeople: true,
    builtIn: true
  },
  garden: {
    maker: "Ziggurat",
    price: 0,
    availability: "CPRX.AvailFree",
    icon: "fa-solid fa-seedling",
    description: "CPRX.DescGarden",
    view: "garden",
    twoPeople: true,
    builtIn: true
  },
  bangme: {
    maker: "Eurobank",
    price: 10,
    availability: "CPRX.AvailCheap",
    icon: "fa-solid fa-money-bill-transfer",
    description: "CPRX.DescBangme",
    view: "bangme",
    twoPeople: true
  },
  hustool: {
    maker: "No/Brainer",
    price: 20,
    availability: "CPRX.AvailCommon",
    icon: "fa-solid fa-hand-holding-dollar",
    description: "CPRX.DescHustool",
    view: "hustool"
  },
  roachrace: {
    maker: "CD Projekt",
    price: 20,
    availability: "CPRX.AvailCommon",
    icon: "fa-solid fa-horse",
    description: "CPRX.DescRoach",
    view: "roachrace"
  },
  watchbox: {
    maker: "No/Brainer",
    price: 50,
    availability: "CPRX.AvailExpensive",
    icon: "fa-solid fa-video",
    description: "CPRX.DescWatchbox",
    view: "watchbox"
  },
  brainwasher: {
    maker: "No/Brainer",
    price: 50,
    availability: "CPRX.AvailExpensive",
    icon: "fa-solid fa-head-side-virus",
    description: "CPRX.DescBrainwasher",
    // 50 E$ a month, not once: it renews with the housing rent.
    monthly: true,
    view: "brainwasher"
  },
  elflines: {
    maker: "Segotari",
    price: 50,
    availability: "CPRX.AvailExpensive",
    icon: "fa-solid fa-dungeon",
    description: "CPRX.DescElflines",
    view: "elflines"
  },
  bigiaaa: {
    maker: "Ziggurat",
    price: 100,
    availability: "CPRX.AvailPremium",
    icon: "fa-solid fa-brain",
    description: "CPRX.DescBigIaaa",
    view: "bigiaaa"
  },

  /* --- three Apps the rulebook does not have ----------------------- */
  /* They come from the prototype, not from the DLC. The rules for      */
  /* Sentinel do exist though: they are those for hacking an Agent,     */
  /* seen from the side of whoever suffers it. Patch Pro instead lives  */
  /* entirely inside Garden, and the Braindance Player rests on the     */
  /* only rule the rulebook really gives about a BD: whoever puts raw   */
  /* stuff on their head rolls Resist Torture/Drugs.                    */

  sentinel: {
    maker: "Netwatch",
    price: 500,
    availability: "CPRX.AvailCostly",
    icon: "fa-solid fa-shield-virus",
    description: "CPRX.DescSentinel",
    view: "sentinel"
  },
  patchpro: {
    maker: "Ziggurat",
    price: 100,
    availability: "CPRX.AvailPremium",
    icon: "fa-solid fa-clapperboard",
    description: "CPRX.DescPatchpro",
    view: "patchpro"
  },
  braindance: {
    maker: "Zetatech",
    price: 100,
    availability: "CPRX.AvailPremium",
    icon: "fa-solid fa-vr-cardboard",
    description: "CPRX.DescBraindance",
    view: "braindance"
  },

  /* Corp Link is not bought: your employer installs it. It costs nothing,
     it is not built in, and `onlyMaster` says only the master has the
     download button — at the table the employer is the master. A player
     does not hire themselves at Arasaka. */
  corp: {
    maker: "Corporate",
    price: 0,
    availability: "CPRX.AvailCompany",
    icon: "fa-solid fa-id-badge",
    description: "CPRX.DescCorp",
    view: "corp",
    onlyMaster: true
  }
};

/* The App names live in the language files (`CPRX.AppName_<key>`), read
   when asked: two of them were Italian words inside the English screens. */
for (const key of Object.keys(APP_PURCHASABLE)) {
  Object.defineProperty(APP_PURCHASABLE[key], "name", {
    enumerable: true,
    get: () => game.i18n.localize(`CPRX.AppName_${key}`)
  });
}

/** The apps with a brand line under the header title (`CPRX.Brand_<key>`). */
export const APP_BRANDS = ["bank", "phone", "messages", "jobs", "notes", "settings", "contacts", "ncpd", "medscan", "gladiator", "fortify", "ziggurat", "shop", "housing", "appstore", "reputation", "braindance", "alex", "zpost", "garden", "bangme", "hustool", "roachrace", "watchbox", "brainwasher", "elflines", "bigiaaa", "sentinel", "patchpro", "calendar", "corp", "hq"];

/**
 * The brand of an app as a CSS string, for the shell's `--app-brand`: the
 * header shows it in generated content. Empty for an app without one.
 */
export function brandCss(key) {
  return APP_BRANDS.includes(key) ? JSON.stringify(game.i18n.localize(`CPRX.Brand_${key}`)) : "";
}

/* ------------------------------------------------------------------ */
/* Wallpapers                                                           */
/*                                                                      */
/* A **closed** list, shipped with the module. It is not a `FilePicker`  */
/* and will not become one: nothing is uploaded into the world from the */
/* Agent, and the rule that keeps photos out of the NCPD still holds.   */
/* Here you choose from a list, which is another thing.                 */
/*                                                                      */
/* Adding one: the file in `assets/wallpapers/`, and one row here.      */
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
 * The wallpaper belongs to the character, not to whoever looks: it lives in
 * a flag, like the number and the contacts. The theme instead stays a
 * client setting — that is the taste of whoever sits at the monitor, this
 * is someone's phone.
 */
export function wallpaperOf(actor) {
  const chosen = actor?.getFlag(MODULE, "wallpaper");
  if (chosen === "") return "";
  return WALLPAPERS.some(s => s.key === chosen) ? chosen : WALLPAPER_DEFAULT;
}

/** Themes. The key becomes a CSS class: theme-night, theme-blood, ... */
export const THEMES = {
  night: "CPRX.ThemeNight",
  blood: "CPRX.ThemeBlood",
  militech: "CPRX.ThemeMilitech",
  netrunner: "CPRX.ThemeNetrunner",
  light: "CPRX.ThemeLight",
  acid: "CPRX.ThemeAcid"
};

/** The three pages of the home screen, in the order they scroll. */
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
/* Time and the queue                                                   */
/* ------------------------------------------------------------------ */

/**
 * How far the anchored clock may sit from this computer's before it is not
 * believed: an anchor left by a previous server run is hours off.
 */
const CLOCK_TOLERANCE = 5 * 60000;

/** How far a stored anchor may drift before the GM writes it again. */
const CLOCK_REANCHOR = 60000;

/** The GM's anchor: the date the server's clock counts from (`anchorClock()`). */
function clockBase() {
  try {
    return Number(globalThis.game?.settings?.get(MODULE, "clockBase")) || 0;
  } catch {
    // Not registered yet: before `init` there is no anchor to read.
    return 0;
  }
}

/**
 * The real time, in milliseconds, **the same on every client**. Deadlines —
 * a 45-second ring, the duel invitation, the Roach Race start — compare the
 * time written by one client with another's: with `Date.now()` alone a
 * computer whose clock was a minute behind received calls already expired.
 *
 * `game.time.serverTime` is shared but **is not a date**: in v12 it counts
 * the milliseconds since the server started, and it starts again from zero
 * at every restart (trap 59). So it is read on top of an anchor the GM
 * writes once per server run (`anchorClock()`). Without an anchor, or with
 * one from a previous run, the computer's time.
 */
export function now() {
  const computer = Date.now();
  const server = Number(globalThis.game?.time?.serverTime);
  const base = clockBase();
  if (!base || !Number.isFinite(server) || server <= 0) return computer;
  const time = base + server;
  return Math.abs(time - computer) < CLOCK_TOLERANCE ? time : computer;
}

/**
 * The GM writes the date the server's clock counts from: his computer's
 * time minus `serverTime`. Every client then reads the same clock. Written
 * again only when it is missing or off by more than a minute — a server
 * restart moves it by the whole previous run — so two GMs whose computers
 * disagree by a few seconds do not take turns rewriting it.
 */
export async function anchorClock() {
  if (!globalThis.game?.user?.isGM) return false;
  const server = Number(game.time?.serverTime);
  if (!Number.isFinite(server) || server <= 0) return false;
  const base = Date.now() - server;
  if (Math.abs(base - clockBase()) <= CLOCK_REANCHOR) return false;
  await game.settings.set(MODULE, "clockBase", base);
  return true;
}

/**
 * The queues: one job at a time per key. Reading an archive, changing it
 * and writing it back are three steps, and two overlapping rounds both read
 * the version from before — the last to write wiped out the other. Two
 * Roach Race bets arriving together left one. Queued, the second round
 * reads what the first wrote.
 *
 * Never a queued job that waits for another job **of the same key**: they
 * would wait for each other forever. Different keys can be nested.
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
 * How long a redraw asked from outside waits before starting.
 *
 * An arriving envelope fires four hooks in a row — the envelope itself,
 * the copy on the sender's sheet, the recipient's, the NPC's archive — and
 * each asked for its own redraw: the console redid the whole template four
 * times for one message. The requests that fall into this window become a
 * single redraw.
 */
export const DELAY_REFRESH = 60;

/**
 * A window's redraw from outside, batched (see `DELAY_REFRESH`). Requests
 * that arrive while one is already waiting get the same promise. The
 * redraw keeps the text fields (trap 41): it is the reason `refresh()`
 * exists.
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

/** Which listeners each element already carries, by key (`bindOnce()`). */
const BOUND = new WeakMap();

/**
 * Adds a listener once per element and key. Since Phase 2 the Agent's
 * frame, status bar, banner and dock survive renders: a listener added in
 * `_onRender` on one of them would pile up, and one click would fire N
 * times. The mark lives in a `WeakMap`, not on the element, so the DOM
 * stays clean and a replaced element starts over.
 *
 * Returns whether it bound.
 */
export function bindOnce(element, key, type, handler, options) {
  if (!element) return false;
  const keys = BOUND.get(element) ?? new Set();
  if (keys.has(key)) return false;
  keys.add(key);
  BOUND.set(element, keys);
  element.addEventListener(type, handler, options);
  return true;
}

/**
 * One button, one action at a time. ApplicationV2 does not disable a
 * button while its action waits for the server, and a double click on "Send
 * 200 eb" ran it twice: both rounds read the same balance, the money left
 * the sender once and reached the recipient twice. The same for HusTool,
 * the App Store and the console.
 *
 * Every action of the window is wrapped: until one that waits for something
 * has finished, clicks on the same window fall into the void. An action
 * that waits for nothing returns at once and keeps nobody busy.
 *
 * `free` are the actions that wait for a system window — the browser's
 * file picker, the FilePicker — which can close without saying anything:
 * under the guard, the Agent would stay locked forever.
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
 * Takes an amount from the eurodollars. Returns false if it cannot.
 * It sets the sign itself, so it **is not for giving back**: a refund goes
 * through `credit()` with a plus sign.
 */
export async function pay(actor, amount, reason = "") {
  return credit(actor, -Math.abs(amount), reason);
}

/**
 * Moves the eurodollars on the sheet: positive credits, negative debits.
 * A debit cannot go below zero — the Bank gives no credit. Returns false
 * if the path cannot be written or the money is not enough, so the caller
 * can stop before writing the log.
 *
 * On the system's path (`system.wealth.value`) it goes through the system's
 * API, `deltaLedgerProperty()`, as for reputation: it writes the value **and**
 * the row in the sheet's eurodollar history. Writing the value by hand left
 * the sheet with no trace of where the money went.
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
      console.warn("cprx-agent | eurodollar history not writable, writing the value only:", error);
    }
  }

  const keyPath = eddies.origin.slice("system.".length);
  await actor.update({ [`system.${keyPath}`]: fresh });
  return true;
}

/* ------------------------------------------------------------------ */
/* Network                                                              */
/*                                                                      */
/* Every Agent has a number. Messages, calls and services live in the   */
/* actor's `mail` flag, with the rest of its data: nothing must appear  */
/* in chat and nothing must stay there.                                 */
/*                                                                      */
/* But a player cannot write on someone else's sheet, so the message    */
/* needs a vehicle to cross the table. That vehicle is a hidden         */
/* ChatMessage, which lives as long as it takes to be delivered: a GM's */
/* client collects it, writes a copy into the archive of both Agents —  */
/* the GM owns every sheet — and then deletes it. It is a post office,  */
/* not an archive.                                                      */
/*                                                                      */
/* If no GM is connected the envelope stays in storage, invisible,      */
/* until one arrives. Meanwhile the Agent reads the archive and the     */
/* stored envelopes together, so the round works all the same: the only */
/* difference is that the mail has not been archived yet.               */
/*                                                                      */
/* TRAP: never attach `rolls` to these envelopes. ChatMessage's         */
/* `visible` getter lets rolls through even when they are whispered,    */
/* and an envelope in storage would end up in front of everyone.        */
/* Public rolls go through `announce()`, which is another thing.        */
/* ------------------------------------------------------------------ */

export const TYPE = {
  SMS: "sms",
  CALL: "call",
  CHALLENGE: "challenge",
  // ZPost mail: correspondence like SMS, but with a subject and a long
  // text. It lives in the same archive and goes through the same post office.
  EMAIL: "email",
  // Service orders: they carry a consequence, are consumed and disappear.
  OUTCOME: "outcome",
  SERVICE: "service",
  // A Garden post: not correspondence and it has no recipient, it is a row
  // to pin to the table's board. It is consumed too.
  GARDEN: "garden",
  // Roach Race: an open race or a bet. It goes to the table's race archive,
  // as a post goes to the Garden board.
  ROACH: "roach"
};

/**
 * What is worth keeping on the sheet: correspondence, not service orders.
 * A MedScan consultation leaves its mark in the `medscan` flag, it does not
 * need the receipt in the archive too.
 */
export const TYPES_TO_ARCHIVE = new Set([TYPE.SMS, TYPE.CALL, TYPE.CHALLENGE, TYPE.EMAIL]);

/** An unanswered ring goes out by itself after this time. */
export const DURATION_RING = 45000;

/**
 * A cap on a call in progress. It is needed because hanging up is a
 * message: whoever closes the browser mid-call never sends it, and without
 * a limit the call screen would stay stuck on the Agent forever.
 */
export const DURATION_MAX_CALL = 30 * 60000;

/** A duel invitation expires if it hangs too long. */
export const DURATION_INVITE = 10 * 60000;

export const SOUND_MESSAGE = "sounds/notify.wav";
export const SOUND_CALL = "sounds/drums.wav";

/* ------------------------------------------------------------------ */
/* Formatted notes                                                      */
/*                                                                      */
/* A note stays plain text on the sheet: the formatting is a handful    */
/* of marks written by hand that read fine raw too —                    */
/* `**bold**`, `- list`, `- [ ] to do`. A real editor                   */
/* (ProseMirror) tripled the code, and a note written with it would     */
/* have been unreadable HTML outside the Agent.                         */
/*                                                                      */
/* The rule nobody touches: **escape first** and format after.          */
/* No mark made up by the player reaches the DOM as markup.             */
/* ------------------------------------------------------------------ */

const NOTE_CHECK = /^(\s*[-*]\s+)\[( |x|X)\](\s+|$)/;
const NOTE_DOT = /^\s*[-*]\s+(.*)$/;
const NOTE_NUMBER = /^\s*\d+[.)]\s+(.*)$/;
const NOTE_TITLE = /^\s*#{1,3}\s+(.*)$/;
const NOTE_ROW = /^\s*(-{3,}|_{3,}|\*{3,})\s*$/;

/** Bold, italic, strikethrough and code inside an already escaped row. */
function formatInLine(escaped) {
  return escaped
    .replace(/`([^`]+)`/g, "<code>$1</code>")
    .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
    .replace(/~~(.+?)~~/g, "<s>$1</s>")
    .replace(/(^|[^*\w])\*([^*\s][^*]*?)\*(?!\w)/g, "$1<em>$2</em>")
    .replace(/(^|[^_\w])_([^_\s][^_]*?)_(?!\w)/g, "$1<em>$2</em>");
}

/**
 * A note's text as HTML. The checkboxes carry their row number
 * (`data-row`), which is the only way to know which one to tick: two equal
 * items on a shopping list are two different rows.
 *
 * With `checkable` the boxes are buttons with `data-action="notesCheck"`;
 * without, they are just icons — whoever cannot write the note reads it.
 */
export function formatNote(text, { checkable = false, id = "" } = {}) {
  const rows = String(text ?? "").replace(/\r\n?/g, "\n").split("\n");
  const pieces = [];
  let list = null;        // "ul" | "ol" | "checks"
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
 * The same note without marks, for the list preview and for search: three
 * rows cut in the middle of a `**` read worse than the raw text.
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

/** How many checkboxes a note has and how many are ticked. */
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
 * Ticks or unticks the checkbox on a row. If that row is not a checkbox it
 * returns the text as it was: a note changed elsewhere in the meantime must
 * not get an `[x]` in the wrong place.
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
 * Brings a window in front of the others as soon as it has finished
 * drawing. `render(true)` does not: a window opened from a character's
 * sheet stayed under the sheet, and one already open stayed where it was.
 * If it was minimized, it restores it.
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
    console.warn("cprx-agent | sound not playable:", error);
  }
}


/**
 * Mounts an object's methods on a class (or on its prototype), as if they
 * were written inside the class: non-enumerable, getters included. The two
 * windows need it, as they keep each view's methods in a file of its own
 * (`scripts/phone/`, `scripts/console/`).
 *
 * Two views carrying the same name are an error, not an inheritance: the
 * last one mounted would win, silently. The same for a name the class
 * already has, its own or inherited from Foundry: whoever replaces an
 * ApplicationV2 method writes it in the class, where it shows.
 */
export function mix(target, source = {}) {
  for (const [name, descriptor] of Object.entries(Object.getOwnPropertyDescriptors(source))) {
    // `in` and not `Object.hasOwn`: a name inherited from Foundry (`_onRender`,
    // `_prepareContext`) would replace Foundry's silently.
    if (name in target) throw new Error(`mix: ${name} already exists`);
    Object.defineProperty(target, name, { ...descriptor, enumerable: false });
  }
}

/**
 * The partials of the two templates: one view per file, in templates/phone/
 * and templates/console/. phone.hbs and console.hbs call them with
 * `{{> "..."}}`, and Foundry must have them registered before the first
 * redraw. Foundry cannot read a folder (a player has no FilePicker), so the
 * list is written here; check.cjs checks it matches the files.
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
 * Loads the partials once. `init` calls it, and the two windows wait for
 * it in `_preRender`: whoever opens the Agent before the files have arrived
 * waits instead of finding a partial that is not there.
 * `loadTemplates` in v13 lives in `foundry.applications.handlebars`.
 */
export function loadPartials() {
  const load = foundry.applications.handlebars?.loadTemplates ?? globalThis.loadTemplates;
  // A failed load does not stay in memory: it would lock the two windows
  // until the next page reload. Next time it retries.
  partialsLoaded ??= load(PARTIALS).catch((error) => {
    partialsLoaded = null;
    throw error;
  });
  return partialsLoaded;
}
