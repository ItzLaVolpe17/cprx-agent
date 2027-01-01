/**
 * cprx Agent, for use with Cyberpunk RED
 * Foundry VTT v12 and v13, cyberpunk-red-core system.
 *
 * The module's entry point, the only file in the manifest: settings,
 * hooks, the button, the API. The rest lives in the pieces it imports, see
 * "Structure" in CLAUDE.md.
 */

import {
  APP, APP_PURCHASABLE, MODULE, SOUND_CALL, SOUND_MESSAGE, THEMES, TYPE,
  anchorClock, credit, now, loadPartials, inQueue, play, findEddies
} from "./common.js";
import {
  applicantOf, assignNumber, actorForNumber, listPlayers,
  normalizeNumber, numberOf, writeListPlayers, fallsToMe
} from "./network.js";
import {
  addIdentityMaster, activeIdentityMaster, removeIdentityMaster,
  identityMaster, identityMasterAll, identityForNumber,
  writeIdentityMaster, entryOfIdentity
} from "./npcs.js";
import {
  movements
} from "./bank.js";
import {
  numbersHidden, seeInClear
} from "./hiding.js";
import {
  thread, migrateThread
} from "./archive.js";
import {
  applyCredit, applyRemote, deliver, deliverArrears,
  markDuel, outcomeAuthentic, saveEnvelopeDeleted, amThePostman
} from "./postman.js";
import {
  announce, conversations, pending, send, messagesNotRead, traffic
} from "./traffic.js";
import {
  records, writeRecords
} from "./ncpd.js";
import {
  identity
} from "./character.js";
import {
  NAMES_AGENT, agentDestroyed, hasAgentInternal, hasItemAgent, canHaveAgent
} from "./item.js";
import {
  migrateHqOld
} from "./hq.js";
import {
  moveReputation, findReputation
} from "./reputation.js";
import {
  noticesOf, timeAdvanced
} from "./time.js";
import {
  sessionAutomatic
} from "./session.js";
import {
  burnAgent
} from "./effects.js";
import {
  troubleHustool
} from "./dlc.js";
import {
  notifyRaceRoach
} from "./roach.js";
import {
  preloadCatalog, emptyCatalog
} from "./catalog.js";
import {
  appInstalled, appOwned, readEntries, writeEntries
} from "./data.js";
import {
  Agent
} from "./phone.js";
import {
  AgentMaster
} from "./console.js";
import {
  messageRendered, silenceNotices, buttonBar, buttonSheet, entryContactsActors
} from "./compat.js";
/* ------------------------------------------------------------------ */
/* Settings                                                         */
/* ------------------------------------------------------------------ */

export function redrawAll() {
  for (const win of Agent.instances.values()) win.refresh();
  AgentMaster.instance?.refresh();
}

Hooks.once("init", () => {
  // The view partials: they load right away, the windows wait for them.
  loadPartials();
  game.settings.register(MODULE, "theme", {
    name: "CPRX.SettingTheme", hint: "CPRX.SettingThemeNote",
    scope: "client", config: true, type: String, choices: THEMES,
    default: "night", onChange: () => redrawAll()
  });

  game.settings.register(MODULE, "accent", {
    name: "CPRX.SettingAccent", hint: "CPRX.SettingAccentNote",
    scope: "client", config: true, type: String, default: "",
    onChange: () => redrawAll()
  });

  game.settings.register(MODULE, "pathEddies", {
    name: "CPRX.SettingPathEddies", hint: "CPRX.SettingPathEddiesNote",
    scope: "world", config: true, type: String, default: "",
    onChange: () => redrawAll()
  });

  game.settings.register(MODULE, "compendiumsShop", {
    name: "CPRX.SettingCompendiums", hint: "CPRX.SettingCompendiumsNote",
    scope: "world", config: true, type: String, default: "",
    onChange: () => { emptyCatalog(); redrawAll(); }
  });

  game.settings.register(MODULE, "positionButton", {
    name: "CPRX.SettingPosition", hint: "CPRX.SettingPositionNote",
    scope: "client", config: true, type: String,
    // By default the button is a bubble you drag where it bothers least:
    // a full scene bar or a small screen are not places where we should
    // decide where it goes.
    choices: {
      floating: "CPRX.PositionFloating",
      navigation: "CPRX.PositionNavigation",
      none: "CPRX.PositionNone"
    },
    default: "floating", onChange: () => insertButton()
  });

  // Where the user left the bubble, in fractions of the screen and not in
  // pixels: whoever moves from the laptop to the big monitor finds it in
  // the same corner, not off the edges.
  game.settings.register(MODULE, "buttonSpot", {
    scope: "client", config: false, type: Object, default: {}
  });

  game.settings.register(MODULE, "buttonBar", {
    name: "CPRX.SettingButtonBar", hint: "CPRX.SettingButtonBarNote",
    scope: "client", config: true, type: Boolean, default: false
  });

  // The Shop reads sixty compendia the first time it opens: with preloading
  // it does so in the background shortly after startup. Whoever has a slow
  // machine, or never uses the Shop, turns it off.
  game.settings.register(MODULE, "preloadShop", {
    name: "CPRX.SettingPreload", hint: "CPRX.SettingPreloadNote",
    scope: "client", config: true, type: Boolean, default: true
  });

  // The scan lines and the bright sweep on the glass. Whoever finds them
  // annoying turns them off; with `prefers-reduced-motion` the sweep stops
  // by itself, without touching anything.
  game.settings.register(MODULE, "scanlines", {
    name: "CPRX.SettingScanlines", hint: "CPRX.SettingScanlinesNote",
    scope: "client", config: true, type: Boolean, default: true,
    onChange: () => redrawAll()
  });

  // How much the Agent moves (Phase 2): what the OS asks, the catalogue in
  // full, short fades only, or nothing. A choice made here wins over the OS
  // (`motionMode()`); the mode lands as a class on the window's root
  // (`applyMotionTo()`), and every rule in the stylesheet follows it.
  game.settings.register(MODULE, "animations", {
    name: "CPRX.SettingAnimations", hint: "CPRX.SettingAnimationsNote",
    scope: "client", config: true, type: String, default: "system",
    choices: {
      system: "CPRX.AnimationsSystem",
      full: "CPRX.AnimationsFull",
      reduced: "CPRX.AnimationsReduced",
      off: "CPRX.AnimationsOff"
    },
    onChange: () => redrawAll()
  });

  // The Agent is an item: by default you need it in your inventory to open it.
  // Tables that take it for granted for everyone turn this off and the constraint goes.
  // The date the server's clock counts from, written by the GM at every
  // server run (`anchorClock()`): `serverTime` alone restarts from zero.
  game.settings.register(MODULE, "clockBase", {
    scope: "world", config: false, type: Number, default: 0
  });

  game.settings.register(MODULE, "requireItem", {
    name: "CPRX.SettingRequireItem", hint: "CPRX.SettingRequireItemNote",
    scope: "world", config: true, type: Boolean, default: true,
    onChange: () => { insertButton(); redrawAll(); }
  });

  game.settings.register(MODULE, "notifyChanges", {
    name: "CPRX.SettingNotify", hint: "CPRX.SettingNotifyNote",
    scope: "client", config: true, type: Boolean, default: true
  });

  /* --- network --- */

  game.settings.register(MODULE, "prefixNumbers", {
    name: "CPRX.SettingPrefix", hint: "CPRX.SettingPrefixNote",
    scope: "world", config: true, type: String, default: "555"
  });

  game.settings.register(MODULE, "priceAgent", {
    name: "CPRX.SettingPriceAgent", hint: "CPRX.SettingPriceAgentNote",
    scope: "world", config: true, type: Number, default: 100
  });

  game.settings.register(MODULE, "advanceTime", {
    name: "CPRX.SettingAdvanceTime", hint: "CPRX.SettingAdvanceTimeNote",
    scope: "world", config: true, type: Boolean, default: true
  });

  game.settings.register(MODULE, "sounds", {
    name: "CPRX.SettingSounds", hint: "CPRX.SettingSoundsNote",
    scope: "client", config: true, type: Boolean, default: true
  });

  game.settings.register(MODULE, "openOnCall", {
    name: "CPRX.SettingOpenOnCall", hint: "CPRX.SettingOpenOnCallNote",
    scope: "client", config: true, type: Boolean, default: true
  });

  // Off by default: hidden means hidden for everyone, GM included. Whoever
  // wants to keep the table under control turns it on and sees the real numbers.
  game.settings.register(MODULE, "gmSeesHidden", {
    name: "CPRX.SettingGmHidden", hint: "CPRX.SettingGmHiddenNote",
    scope: "world", config: true, type: Boolean, default: false,
    onChange: () => redrawAll()
  });

  game.settings.register(MODULE, "limitThread", {
    name: "CPRX.SettingLimitThread", hint: "CPRX.SettingLimitThreadNote",
    scope: "world", config: true, type: Number, default: 300
  });

  // The NCPD records. Only the GM writes them, from the console.
  game.settings.register(MODULE, "ncpdRecords", {
    scope: "world", config: false, type: Object, default: { entries: [] },
    onChange: () => redrawAll()
  });

  // Beyond this reputation the name travels by itself: nobody needs to know
  // you to know who you are. The level table lives in code — it is the
  // rulebook — but where the edge of fame falls is the table's call.
  game.settings.register(MODULE, "repPublic", {
    name: "CPRX.SettingRepPublic", hint: "CPRX.SettingRepPublicNote",
    scope: "world", config: true, type: Number, default: 5,
    onChange: () => redrawAll()
  });

  // The day `worldTime` zero falls on: from here the module works out the
  // real date. By default 2045, the year Cyberpunk RED begins.
  game.settings.register(MODULE, "dateZero", {
    name: "CPRX.SettingDateZero", hint: "CPRX.SettingDateZeroNote",
    scope: "world", config: true, type: String, default: "2045-01-01",
    onChange: () => redrawAll()
  });

  // The Corp Link company archive: notices, accesses and assignments. The
  // third shared archive after the NCPD records and the City Database, and
  // for the same reason: what a Corporation says belongs to no
  // character.
  game.settings.register(MODULE, "corpArchive", {
    scope: "world", config: false, type: Array, default: [],
    onChange: () => redrawAll()
  });

  // The braindance shard library. The fourth shared archive: what is inside
  // a recording is the master's call, not the phone of whoever puts it on
  // their head.
  game.settings.register(MODULE, "bdArchive", {
    scope: "world", config: false, type: Array, default: [],
    onChange: () => redrawAll()
  });

  // The master's gigs: for the whole table or for one character.
  // Only the console writes them; the Gigs App reads them next to the ones
  // each player writes for themselves.
  // The team's Headquarters: HQ points, upgrades, who has it. Only the
  // master writes it; the players propose from their sheets.
  game.settings.register(MODULE, "hq", {
    scope: "world", config: false, type: Object, default: {},
    onChange: () => redrawAll()
  });

  game.settings.register(MODULE, "gigs", {
    scope: "world", config: false, type: Array, default: [],
    onChange: () => redrawAll()
  });

  // The shared calendar: the master fills it in from the console.
  game.settings.register(MODULE, "calendar", {
    scope: "world", config: false, type: Object, default: { entries: [] },
    onChange: () => redrawAll()
  });

  // The rent that triggers with the calendar. The month used to start only
  // from the master's button, on purpose: an automation hung on the world
  // clock never happens if time does not move. Now the console moves time,
  // so the automation makes sense — but the button stays, and this switch
  // turns the automation off.
  game.settings.register(MODULE, "monthsAuto", {
    name: "CPRX.SettingMonthsAuto", hint: "CPRX.SettingMonthsAutoNote",
    scope: "world", config: true, type: Boolean, default: true,
    onChange: () => redrawAll()
  });

  // Homebrew housing and food, plus the rulebook rents changed by the master.
  game.settings.register(MODULE, "housingExtra", {
    scope: "world", config: false, type: Object,
    default: { lodgings: [], foods: [], fees: {} },
    onChange: () => redrawAll()
  });

  // The Corporate has housing and food paid by the company: recognized by the
  // role on the sheet. Whoever does not want the automation turns it off and
  // assigns housing by hand from the tick on the Agent.
  game.settings.register(MODULE, "corpFree", {
    name: "CPRX.SettingCorpFree", hint: "CPRX.SettingCorpFreeNote",
    scope: "world", config: true, type: Boolean, default: true,
    onChange: () => redrawAll()
  });

  // The damage of one hit in the arena. It is not the gladiator's real weapon:
  // it is the tuning of the fight, and it is changed if duels last too long.
  game.settings.register(MODULE, "damageArena", {
    name: "CPRX.SettingDamageArena", hint: "CPRX.SettingDamageArenaNote",
    scope: "world", config: true, type: String, default: "2d6"
  });

  // Ziggurat's City Database. The master writes it, from the console.
  game.settings.register(MODULE, "zigguratDb", {
    scope: "world", config: false, type: Object, default: { entries: [] },
    onChange: () => redrawAll()
  });

  // The Garden board: the table's local Data Pool. It is the only shared
  // archive the players write too — but not directly: the posts travel in
  // an envelope and the postman files them.
  game.settings.register(MODULE, "gardenPatch", {
    scope: "world", config: false, type: Object, default: { entries: [] },
    onChange: () => redrawAll()
  });

  // The Roach Race races: open, bets and runs. The postman writes them, like
  // the Garden board, and keeps few — the last one and the one running are
  // needed, the rest is history already in everyone's statistics.
  game.settings.register(MODULE, "roachRaces", {
    scope: "world", config: false, type: Object, default: { races: [] },
    onChange: () => redrawAll()
  });

  // The master's working list: the actors at the table.
  game.settings.register(MODULE, "listPlayers", {
    scope: "world", config: false, type: Object, default: { ids: [] },
    onChange: () => redrawAll()
  });

  // The session: when it started, and the table's money and REP at that
  // moment. Only the console summary reads it.
  game.settings.register(MODULE, "session", {
    scope: "world", config: false, type: Object, default: {},
    onChange: () => AgentMaster.instance?.refresh()
  });

  // The master's free identity, to write from a number with no sheet.
  // The master's NPCs: names and numbers with no sheet behind them, each with
  // its own archive. `{ identity: [...], active }` — see `dataMaster()`.
  game.settings.register(MODULE, "identityMaster", {
    scope: "world", config: false, type: Object,
    default: { identity: [], active: null },
    onChange: () => redrawAll()
  });

  game.modules.get(MODULE).api = {
    Agent, AgentMaster, APP, APP_PURCHASABLE, THEMES, TYPE,
    listPlayers, writeListPlayers, identityMaster, writeIdentityMaster,
    identityMasterAll, addIdentityMaster, activeIdentityMaster, removeIdentityMaster,
    movements, credit,
    readEntries, writeEntries, findEddies, emptyCatalog, diagnostics,
    findReputation, moveReputation,
    numberOf, assignNumber, assignNumbers, actorForNumber, normalizeNumber,
    send, traffic, conversations, thread,
    records, writeRecords, deliverArrears,
    // A bubble lost somewhere goes back to its default corner.
    restoreButton: async () => {
      await game.settings.set(MODULE, "buttonSpot", {});
      insertButton();
    }
  };
});

/** From a macro, to give a number to every actor that has none. */
async function assignNumbers({ onlyCharacters = false } = {}) {
  const assigned = [];
  for (const actor of game.actors) {
    if (numberOf(actor)) continue;
    if (!actor.isOwner) continue;
    if (onlyCharacters && actor.type !== "character") continue;
    const number = await assignNumber(actor);
    if (number) assigned.push(`${actor.name}: ${number}`);
  }
  console.log("cprx-agent | numbers assigned:", assigned);
  ui.notifications.info(game.i18n.format("CPRX.NumbersAssigned", { howMany: assigned.length }));
  return assigned;
}


/** To run in the console when something does not add up. */
function diagnostics(actor) {
  actor = actor ?? actorCurrent();
  if (!actor) return console.warn("No actor selected.");
  const outcome = findEddies(actor);
  console.log("--- Agent, diagnostics ---");
  console.log("Actor:", actor.name);
  console.log("Eddies:", outcome.value, "| source:", outcome.origin ?? "no");
  console.log("Number:", numberOf(actor) || "none");
  console.log("Apps owned:", appOwned(actor));
  console.log("Apps installed:", appInstalled(actor));
  console.log("Agent destroyed:", agentDestroyed(actor), "| internal:", hasAgentInternal(actor));
  console.log("Agent in inventory:", hasItemAgent(actor),
    "| may open it:", canHaveAgent(actor));
  console.log("Hidden numbers:", [...numbersHidden(actor)].length);
  console.log("Archived entries:", thread(actor).length,
    "| pending:", pending(actor).length,
    "| unread:", messagesNotRead(actor));
  console.log("Elected applicant:", game.users.get(applicantOf(actor))?.name ?? "none");
  console.log("I am the postman:", amThePostman());
  console.log("NCPD records:", records().length, "entries");
  return outcome;
}

/* ------------------------------------------------------------------ */
/* Entry points                                                         */
/* ------------------------------------------------------------------ */

function actorCurrent() {
  return canvas?.tokens?.controlled?.[0]?.actor ?? game.user?.character ?? null;
}

/**
 * The master with no token selected has no personal Agent to open: the
 * console opens instead. A player in the same situation gets the usual
 * notice, because for them there is nothing to open.
 */
function openProperAgent() {
  const actor = actorCurrent();
  if (actor) return Agent.open(actor);
  if (game.user.isGM) return AgentMaster.open();
  return Agent.open(null);
}

function insertButton() {
  document.getElementById("cprx-agent-button")?.remove();

  const mode = game.settings.get(MODULE, "positionButton");
  if (mode === "none") return;

  // No Agent in the pocket, no button. The master always sees it: with no
  // token selected it opens the console, which belongs to no actor.
  if (!game.user.isGM && !canHaveAgent(actorCurrent())) return;

  const button = document.createElement("button");
  button.id = "cprx-agent-button";
  button.type = "button";
  button.className = `cprx-button cprx-button--${mode}`;

  if (mode === "navigation") {
    button.title = game.i18n.localize("CPRX.OpenAgent");
    button.innerHTML = `<i class="fa-solid fa-mobile-screen-button"></i><span>AGENT</span>`;
    button.addEventListener("click", () => openProperAgent());
    const top = document.getElementById("ui-top");
    (top ?? document.body).appendChild(button);
    return;
  }

  // The bubble. The title also says it moves: a button that can be dragged
  // and does not say so, nobody drags.
  button.title = `${game.i18n.localize("CPRX.OpenAgent")} — ${game.i18n.localize("CPRX.ButtonMove")}`;
  button.setAttribute("aria-label", game.i18n.localize("CPRX.OpenAgent"));
  button.innerHTML = `<i class="fa-solid fa-mobile-screen-button"></i>`;
  document.body.appendChild(button);
  placeButton(button);
  hookBubble(button);
}

/** Where the bubble goes: the saved spot, or bottom right next to the chat. */
function placeButton(button, dot = game.settings.get(MODULE, "buttonSpot")) {
  const side = button.offsetWidth || 48;
  const wide = window.innerWidth;
  const top = window.innerHeight;
  // The sidebar is 300 pixels in v12, wider in v13 with its column of tabs.
  const sidebar = Math.max(310, document.getElementById("sidebar")?.offsetWidth ?? 0);
  const x = Number.isFinite(dot?.x) ? dot.x * wide : wide - sidebar - 20 - side;
  const y = Number.isFinite(dot?.y) ? dot.y * top : top - 110 - side;
  // Never off screen: a shrunken window must not lose the bubble past the
  // edge, where nobody finds it again.
  button.style.left = `${Math.round(Math.min(Math.max(4, x), wide - side - 4))}px`;
  button.style.top = `${Math.round(Math.min(Math.max(4, y), top - side - 4))}px`;
}

/**
 * Dragging and pressing are the same gesture until the pointer moves:
 * under five pixels it is a click and opens the Agent, beyond that it is a
 * move and opens nothing. The point is saved on release, not on every
 * movement — a setting written sixty times a second is noise nobody
 * wants.
 */
function hookBubble(button) {
  let start = null;
  let moved = false;

  button.addEventListener("pointerdown", (event) => {
    if (event.button !== 0) return;
    start = {
      x: event.clientX, y: event.clientY,
      left: button.offsetLeft, top: button.offsetTop
    };
    moved = false;
    button.setPointerCapture(event.pointerId);
  });

  button.addEventListener("pointermove", (event) => {
    if (!start) return;
    const dx = event.clientX - start.x;
    const dy = event.clientY - start.y;
    if (!moved && Math.hypot(dx, dy) < 5) return;
    moved = true;
    button.classList.add("in-drag");
    const side = button.offsetWidth;
    button.style.left = `${Math.min(Math.max(4, start.left + dx), window.innerWidth - side - 4)}px`;
    button.style.top = `${Math.min(Math.max(4, start.top + dy), window.innerHeight - side - 4)}px`;
  });

  button.addEventListener("pointerup", async () => {
    if (!start) return;
    start = null;
    button.classList.remove("in-drag");
    if (!moved) {
      openProperAgent();
      return;
    }
    await game.settings.set(MODULE, "buttonSpot", {
      x: button.offsetLeft / window.innerWidth,
      y: button.offsetTop / window.innerHeight
    });
  });

  button.addEventListener("pointercancel", () => {
    start = null;
    button.classList.remove("in-drag");
  });

  // From the keyboard it just opens: dragging is a mouse gesture.
  button.addEventListener("keydown", (event) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      openProperAgent();
    }
  });
}

// The screen changes size: the bubble stays in its corner and inside the edges.
window.addEventListener("resize", () => {
  const button = document.getElementById("cprx-agent-button");
  if (button?.classList.contains("cprx-button--floating")) placeButton(button);
});

Hooks.once("ready", async () => {
  // First, before anything writes a time: the GM anchors the server's
  // clock to a date (`anchorClock()`, trap 59).
  await anchorClock();

  insertButton();

  // The character assigned to the user must be reachable even if they have
  // not opened the Agent yet. The others get their number on opening.
  const myNumber = game.user?.character;
  if (myNumber?.isOwner && !numberOf(myNumber)) await assignNumber(myNumber);

  // The first version's HQ lived on the sheets: one GM gathers it into the
  // team's account, once.
  if (game.user.isGM && amThePostman()) await migrateHqOld();

  // Before 0.19.3 the mail archive was a list: the postman converts it on
  // every sheet, once (see `migrateThread()`).
  if (game.user.isGM && amThePostman()) {
    for (const actor of game.actors) {
      try { await migrateThread(actor); } catch (error) { console.warn("cprx-agent | archive not converted:", actor.name, error); }
    }
  }

  // A new session, if the last one belongs to another evening.
  await sessionAutomatic();

  // The first GM to open empties the held mail: what arrived while there
  // was no postman gets archived now.
  await deliverArrears();

  // The Shop gets ready in the background, after the world has finished
  // loading: in the first seconds Foundry has better things to do. Only for
  // whoever can open the Shop.
  if (game.settings.get(MODULE, "preloadShop")) {
    const needs = game.user.isGM || game.actors.some(a => a.isOwner && canHaveAgent(a));
    if (needs) window.setTimeout(() => preloadCatalog(), 5000);
  }
});

/** If the postman disconnects, the next GM inherits the held mail. */
Hooks.on("userConnected", () => {
  if (game.user.isGM) deliverArrears();
});
Hooks.on("renderSceneNavigation", () => insertButton());

buttonBar(() => {
  if (!game.settings.get(MODULE, "buttonBar")) return null;
  return {
    name: "cprx-agent", title: "CPRX.OpenAgent",
    icon: "fa-solid fa-mobile-screen-button",
    action: () => openProperAgent()
  };
});

/**
 * The button depends on who you selected and what they carry: it must be
 * redone when either changes. Without this it stays stuck on the state of
 * when it appeared — visible on a character who has no Agent, or missing
 * on one who has just bought it.
 */
Hooks.on("controlToken", () => insertButton());

for (const event of ["createItem", "deleteItem"]) {
  Hooks.on(event, (subject) => {
    if (!NAMES_AGENT.test(subject?.name ?? "")) return;
    if (subject.parent?.id !== actorCurrent()?.id) return;
    insertButton();
  });
}

buttonSheet((actor) => {
  if (!actor?.isOwner) return null;
  if (!canHaveAgent(actor)) return null;
  return {
    label: "Agent", class: "cprx-agent-sheet",
    icon: "fa-solid fa-mobile-screen-button",
    action: () => Agent.open(actor)
  };
});

/**
 * Which notices this client has already rung. It starts from the start
 * time: whoever opens Foundry must not hear twenty old notices at once,
 * they find those written on the dashboard.
 */
const BOOT_CLIENT = now();
const noticesPlayed = new Map();

function playNotices(actor) {
  const after = noticesPlayed.get(actor.id) ?? BOOT_CLIENT;
  const added = noticesOf(actor).filter(a => a.ring && a.when > after);
  if (!added.length) return;
  noticesPlayed.set(actor.id, Math.max(...added.map(a => a.when)));
  play(SOUND_MESSAGE);
  for (const a of added) {
    ui.notifications.info(a.text ? `${a.title} — ${a.text}` : a.title);
  }
}

// The OS can ask for reduced motion while the table plays: the windows open
// redraw, and `applyMotionTo()` reads the preference again.
Hooks.once("ready", () => {
  window.matchMedia?.("(prefers-reduced-motion: reduce)")
    ?.addEventListener?.("change", () => redrawAll());
});

/** How many HQ proposals each sheet had the last time we saw it. */
const PROPOSALS_SEEN = new Map();

/**
 * The HusTool trouble already announced to the master, by id. It starts
 * from what exists at startup: yesterday's trouble is not news, it stays in
 * the "active effects" tab until the master marks it done.
 */
const TROUBLE_SEEN = new Set();
Hooks.once("ready", () => {
  for (const actor of game.actors) for (const v of troubleHustool(actor)) TROUBLE_SEEN.add(v.id);
});

/** The keys the console does not show: changing them does not redraw it. */
const ONLY_PHONE = new Set(["bannerSeen", "callsSeen", "zpostRead", "readMarks", "wallpaper"]);

Hooks.on("updateActor", (actor, changes, options, idUser) => {
  const our = foundry.utils.getProperty(changes, `flags.${MODULE}`);
  if (!our) {
    // Money and reputation live on the sheet, not in the flags: a master who
    // changes them by hand on the sheet must see them in the Bank, in
    // StreetWire and in the console too, without reopening anything.
    if (foundry.utils.hasProperty(changes, "system.wealth") || foundry.utils.hasProperty(changes, "system.reputation")) {
      Agent.instances.get(actor.id)?.refresh();
      AgentMaster.instance?.refresh();
    }
    return;
  }

  Agent.instances.get(actor.id)?.refresh();
  // A player's balance changes in front of the master. The "already seen"
  // marks and the wallpaper live only inside the phone, and the console
  // shows none of them: redrawing it for those was wasted work.
  if (Object.keys(our).some(key => !ONLY_PHONE.has(key))) AgentMaster.instance?.refresh();

  // An HQ proposal is seen by the whole table, not only by whoever made it;
  // and the master gets a notice, because it is theirs to approve.
  if ("hqProposals" in our) {
    for (const win of Agent.instances.values()) win.refresh();
    // Only when they grow: withdrawing a proposal is not news.
    const added = (our.hqProposals ?? []).length;
    const first = PROPOSALS_SEEN.get(actor.id) ?? 0;
    PROPOSALS_SEEN.set(actor.id, added);
    if (game.user.isGM && idUser !== game.user.id && added > first && amThePostman()) {
      ui.notifications.info(game.i18n.format("CPRX.HqNoticeMaster", { who: identity(actor).handle }));
    }
  }

  // A HusTool gig that ended in trouble: on a 10 the rulebook sends the
  // master to the encounter table, and the chat card alone gets lost.
  if ("hustool" in our && game.user.isGM && amThePostman()) {
    for (const v of troubleHustool(actor)) {
      if (TROUBLE_SEEN.has(v.id)) continue;
      TROUBLE_SEEN.add(v.id);
      ui.notifications.warn(game.i18n.format("CPRX.HusTroubleMaster", { who: identity(actor).handle }));
    }
  }

  if (idUser === game.user.id) return;
  if (!actor.isOwner) return;

  // The notices that ring: sound and popup for whoever plays that sheet —
  // not for the GM, who wrote them or sees them from the console.
  if (our.calendar?.notices && !game.user.isGM) playNotices(actor);

  if (!game.settings.get(MODULE, "notifyChanges")) return;

  // The postman rewrites the thread on every message: for that there is a
  // notice already, the message's own. The bank has its notice when the
  // money arrives. Here only the changes by hand matter, like a gig added
  // by the master.
  //
  // `calendar` and `housing` are quiet for the same reason: when time
  // moves the module writes on every sheet of the table at once, and the
  // notice inside the Agent already said it. Without this, a month that
  // ticks over buries the table in popups.
  const quiet = new Set(["thread", "mail", "readMarks", "zpostRead", "requestsClosed", "bank", "calendar", "housing", "bannerSeen", "roachrace", "hqProposals",
    "hustool", "watchbox", "alex", "fortifyHistory", "arena"]);
  const keys = Object.keys(our);
  if (keys.length && keys.every(c => quiet.has(c))) return;

  ui.notifications.info(game.i18n.format("CPRX.NoticeUpdate", { name: actor.name }));
});

/**
 * The world clock moved. The consequences live here and not in the
 * console's buttons on purpose: so they trigger even if something else
 * moves time — Foundry's bar, a macro, another calendar module.
 * `timeAdvanced()` lets one GM only through.
 */
Hooks.on("updateWorldTime", async (fresh, delta, options) => {
  try {
    await timeAdvanced(fresh, delta, options);
  } catch (error) {
    console.error("cprx-agent | time consequences not applied:", error);
  }
  AgentMaster.instance?.refresh();
  for (const win of Agent.instances.values()) win.refresh();
});

/**
 * The envelope reaches every client. Each does its part, and one only:
 * the postman archives and deletes it, the applier writes the consequences
 * on the sheet that suffers them, the recipient rings and notifies.
 */
Hooks.on("createChatMessage", async (message) => {
  const f = message.flags?.[MODULE];
  if (!f?.type) return;

  // Duel lost: the loser burns their own Agent.
  if (f.loser) {
    const loser = game.actors.get(f.loser);
    if (loser && fallsToMe(loser) && outcomeAuthentic(message, f)) {
      const consequences = await burnAgent(loser);
      if (consequences.length) {
        await announce(loser, APP_PURCHASABLE.gladiator.icon,
          APP_PURCHASABLE.gladiator.name, consequences.join(" "));
      }
    }
  }

  // Bank credit: money on the sheet plus a log row, and the client elected
  // for that sheet writes both.
  if (f.credit?.target) {
    const beneficiary = game.actors.get(f.credit.target);
    if (beneficiary && fallsToMe(beneficiary)) await applyCredit(f);
  }

  // Effects that must be written on a sheet the sender does not own.
  if (f.apply?.target) {
    const target = game.actors.get(f.apply.target);
    if (target && fallsToMe(target)) await applyRemote(f);
  }

  // A duel accepted: the challenger's line in the record.
  if (f.duel) {
    const challenger = game.actors.get(f.toActor);
    if (challenger && fallsToMe(challenger)) await markDuel(message, f);
  }

  // Garden orders (hearts, comments, deletions) are run by `deliver()`,
  // which only the postman calls: one GM only, also for envelopes left
  // in storage.

  const author = message.author?.id ?? message.user?.id;

  if (f.type === TYPE.ROACH) {
    if (f.race && author !== game.user.id) notifyRaceRoach(f);
    for (const win of Agent.instances.values()) {
      if (win.status?.app === "roachrace") win.refresh();
    }
  }

  if (author !== game.user.id) notifyRecipient(f);

  // The master's NPC number: the console updates at once, without waiting
  // for the postman to archive, and the GM hears the mail arrive.
  if (f.toMaster || f.fromMaster) {
    if (author !== game.user.id) notifyMaster(f);
    AgentMaster.instance?.refresh();
  }

  // Last, so whoever had to read it has already read it. One envelope at a
  // time: two overlapping deliveries both read the archive from before,
  // and the last to write wiped out the other.
  if (amThePostman()) await inQueue("postman", () => deliver(message));
  else for (const id of [f.fromActor, f.toActor]) {
    if (id) Agent.instances.get(id)?.refresh();
  }
});

/**
 * An envelope deleted before delivery — "Clear chat", a module that prunes
 * the chat — is delivered by the postman all the same. See
 * `saveEnvelopeDeleted()`.
 */
Hooks.on("deleteChatMessage", (message) => {
  if (message.flags?.[MODULE]?.type) saveEnvelopeDeleted(message);
});

/**
 * What reaches an NPC's number. It used to ring nothing: a player wrote to
 * the "fixer" and the master noticed only by opening the console. A call
 * opens the console by itself — it rings now, and in 45 seconds it no
 * longer rings.
 */
function notifyMaster(f) {
  if (!game.user.isGM || !f.toMaster) return;
  // An NPC writing to another NPC is not incoming mail: it is the master
  // talking to themselves.
  if (identityForNumber(f.from)) return;
  const name = actorForNumber(f.from)?.name || f.fromName || f.from || "—";
  // To which NPC: with several identities "message from Nix" does not say
  // who must answer.
  const recipient = identityMasterAll().find(i => entryOfIdentity(f, i));
  const npc = recipient?.name || recipient?.number || "—";
  switch (f.type) {
    case TYPE.SMS:
      play(SOUND_MESSAGE);
      ui.notifications.info(game.i18n.format("CPRX.MasterNoticeMessage", { name, npc: npc }));
      break;
    case TYPE.EMAIL:
      play(SOUND_MESSAGE);
      ui.notifications.info(game.i18n.format("CPRX.MasterNoticeMail",
        { name, npc: npc, subject: f.subject || game.i18n.localize("CPRX.ZpostWithoutSubject") }));
      break;
    case TYPE.CALL:
      if (f.status !== "ring") break;
      play(SOUND_CALL);
      ui.notifications.info(game.i18n.format("CPRX.MasterNoticeCall", { name, npc: npc }));
      AgentMaster.open();
      break;
  }
}

/** Sound and notification for the recipient, with the number hidden if it is hidden. */
function notifyRecipient(f) {
  const recipient = f.toActor ? game.actors.get(f.toActor) : null;
  if (!recipient || !fallsToMe(recipient)) return;
  if (agentDestroyed(recipient)) return;

  const name = (f.anonymous && !seeInClear())
    ? game.i18n.localize("CPRX.Unknown")
    : (f.fromName || f.from);

  switch (f.type) {
    case TYPE.SMS:
      play(SOUND_MESSAGE);
      ui.notifications.info(game.i18n.format("CPRX.NoticeMessage", { name }));
      break;

    // A mail arrives like a message: same sound, and the notice gives the
    // subject, which is what decides whether to open it now.
    case TYPE.EMAIL:
      play(SOUND_MESSAGE);
      ui.notifications.info(game.i18n.format("CPRX.NoticeMail",
        { name, subject: f.subject || game.i18n.localize("CPRX.ZpostWithoutSubject") }));
      break;

    case TYPE.CALL:
      if (f.status !== "ring") break;
      play(SOUND_CALL);
      ui.notifications.info(game.i18n.format("CPRX.NoticeCall", { name }));
      if (game.settings.get(MODULE, "openOnCall")) Agent.open(recipient);
      break;

    case TYPE.CHALLENGE:
      if (f.status !== "invite") break;
      play(SOUND_MESSAGE);
      ui.notifications.info(game.i18n.format("CPRX.NoticeChallenge", { name }));
      break;

    case TYPE.SERVICE:
      play(SOUND_MESSAGE);
      ui.notifications.info(game.i18n.format("CPRX.NoticeAnswer", { title: f.title ?? "" }));
      break;
  }
}

/**
 * Envelopes never show in chat, not even for an instant and not even to
 * the GM: correspondence lives in the Agent. Those left in storage are
 * hidden anyway, so the log stays clean even without a postman.
 */
silenceNotices((message) => !!message.flags?.[MODULE]?.type);
messageRendered((message, element) => {
  if (!message.flags?.[MODULE]?.type) return;
  if (!element?.style) return;

  element.style.display = "none";
});

entryContactsActors({
  name: () => game.i18n.localize("CPRX.OpenAgent"),
  icon: '<i class="fa-solid fa-mobile-screen-button"></i>',
  condition: (actor) => !!actor?.isOwner && canHaveAgent(actor),
  action: (actor) => Agent.open(actor)
});

/* ------------------------------------------------------------------ */
/* Use from a macro                                                    */
/*                                                                     */
/*   const api = game.modules.get("cprx-agent").api;                   */
/*   api.Agent.open(game.actors.getName("Zero"));                      */
/*                                                                     */
/* Giving an App without charging for it:                              */
/*   const a = game.actors.getName("Zero");                            */
/*   await a.setFlag("cprx-agent", "appPossedute", ["ncpd"]);          */
/*   await a.setFlag("cprx-agent", "appInstallate", ["ncpd"]);         */
/* ------------------------------------------------------------------ */
