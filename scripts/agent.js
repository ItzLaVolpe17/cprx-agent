/**
 * Agent — Cyberpunk RED
 * Foundry VTT v12, sistema cyberpunk-red-core.
 *
 * Il punto d'ingresso del modulo, l'unico file nel manifest: impostazioni,
 * hook, il tasto, l'API. Il resto sta nei pezzi che importa, vedi
 * «Struttura» in CLAUDE.md.
 */

import {
  APP, APP_PURCHASABLE, MODULE, SOUND_CALL, SOUND_MESSAGE, THEMES, TYPE,
  credit, now, loadPartials, inQueue, play, findEddies
} from "./common.js";
import {
  applicantOf, assignNumber, actorForNumber, listPlayers,
  normalizeNumber, numberOf, writeListPlayers, touchToMe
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
  numbersHidden, seeInLight
} from "./hiding.js";
import {
  thread, migrateThread
} from "./archive.js";
import {
  applyCredit, applyRemote, deliver, deliverArrears,
  outcomeAuthentic, saveEnvelopeDeleted, amThePostman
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
  NAMES_AGENT, agentDestroyed, haAgentInternal, haSubjectAgent, canHaveAgent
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
  messageRendered, buttonBar, buttonSheet, entryContactsActors
} from "./compat.js";
/* ------------------------------------------------------------------ */
/* Impostazioni                                                         */
/* ------------------------------------------------------------------ */

export function redrawAll() {
  for (const win of Agent.instances.values()) win.refresh();
  AgentMaster.instance?.refresh();
}

Hooks.once("init", () => {
  // I parziali delle viste: si caricano subito, le finestre li aspettano.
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
    // Di serie il tasto e' una bolla che si trascina dove da' meno
    // fastidio: una barra di scene piena o uno schermo piccolo non sono
    // posti dove decidere noi dove metterlo.
    choices: {
      floating: "CPRX.PositionFloating",
      navigation: "CPRX.PositionNavigation",
      nobody: "CPRX.PositionNobody"
    },
    default: "floating", onChange: () => insertButton()
  });

  // Dove l'utente ha lasciato la bolla, in frazioni dello schermo e non in
  // pixel: chi passa dal portatile al monitor grande la ritrova nello
  // stesso angolo, non fuori dai bordi.
  game.settings.register(MODULE, "dotButton", {
    scope: "client", config: false, type: Object, default: {}
  });

  game.settings.register(MODULE, "buttonBar", {
    name: "CPRX.SettingButtonBar", hint: "CPRX.SettingButtonBarNote",
    scope: "client", config: true, type: Boolean, default: false
  });

  // La Vetrina legge sessanta compendi la prima volta che si apre: con la
  // precarica lo fa in sottofondo poco dopo l'avvio. Chi ha una macchina
  // lenta, o la Vetrina non la usa mai, la spegne.
  game.settings.register(MODULE, "preloadShop", {
    name: "CPRX.SettingPreload", hint: "CPRX.SettingPreloadNote",
    scope: "client", config: true, type: Boolean, default: true
  });

  // Le righe di scansione e la spazzata luminosa sul vetro. Chi le trova
  // fastidiose le spegne; con `prefers-reduced-motion` la spazzata si ferma
  // da sola, senza toccare niente.
  game.settings.register(MODULE, "scanlines", {
    name: "CPRX.SettingScanlines", hint: "CPRX.SettingScanlinesNote",
    scope: "client", config: true, type: Boolean, default: true,
    onChange: () => redrawAll()
  });

  // L'Agent e' un oggetto: di serie serve averlo in inventario per aprirlo.
  // Chi lo da' per scontato a tutti spegne questa e il vincolo sparisce.
  game.settings.register(MODULE, "requestSubject", {
    name: "CPRX.SettingRequestSubject", hint: "CPRX.SettingRequestSubjectNote",
    scope: "world", config: true, type: Boolean, default: true,
    onChange: () => { insertButton(); redrawAll(); }
  });

  game.settings.register(MODULE, "notifyChanges", {
    name: "CPRX.SettingNotify", hint: "CPRX.SettingNotifyNote",
    scope: "client", config: true, type: Boolean, default: true
  });

  /* --- rete --- */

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

  // Di serie spenta: coperto vuol dire coperto per tutti, GM compreso. Chi
  // vuole tenere il tavolo sotto controllo la accende e vede i numeri veri.
  game.settings.register(MODULE, "gmSeesHidden", {
    name: "CPRX.SettingGmHidden", hint: "CPRX.SettingGmHiddenNote",
    scope: "world", config: true, type: Boolean, default: false,
    onChange: () => redrawAll()
  });

  game.settings.register(MODULE, "limitThread", {
    name: "CPRX.SettingLimitThread", hint: "CPRX.SettingLimitThreadNote",
    scope: "world", config: true, type: Number, default: 300
  });

  // Il casellario dell'NCPD. Scrive solo il GM, dall'App stessa.
  game.settings.register(MODULE, "ncpdRecords", {
    scope: "world", config: false, type: Object, default: { entries: [] },
    onChange: () => redrawAll()
  });

  // Oltre questa reputazione il nome gira da solo: non serve conoscerti
  // per sapere chi sei. La tabella dei livelli sta in codice — e' il
  // manuale — ma dove cade il confine della fama lo decide il tavolo.
  game.settings.register(MODULE, "repPublish", {
    name: "CPRX.SettingRepPublish", hint: "CPRX.SettingRepPublishNote",
    scope: "world", config: true, type: Number, default: 5,
    onChange: () => redrawAll()
  });

  // Il giorno su cui cade `worldTime` zero: da qui il modulo ricava la data
  // vera. Di serie il 2045, l'anno in cui comincia Cyberpunk RED.
  game.settings.register(MODULE, "dateZero", {
    name: "CPRX.SettingDateZero", hint: "CPRX.SettingDateZeroNote",
    scope: "world", config: true, type: String, default: "2045-01-01",
    onChange: () => redrawAll()
  });

  // L'archivio aziendale di Corp Link: avvisi, accessi e incarichi. Terzo
  // archivio condiviso dopo il casellario NCPD e il Database Urbano, e per
  // la stessa ragione: quello che dice una Corporazione non e' di nessun
  // personaggio.
  game.settings.register(MODULE, "corpArchive", {
    scope: "world", config: false, type: Array, default: [],
    onChange: () => redrawAll()
  });

  // La libreria degli shard braindance. Quarto archivio condiviso: quello
  // che c'e' dentro una registrazione lo decide il master, non il telefono
  // di chi se la mette in testa.
  game.settings.register(MODULE, "bdArchive", {
    scope: "world", config: false, type: Array, default: [],
    onChange: () => redrawAll()
  });

  // Gli incarichi del master: per tutto il tavolo o per un personaggio.
  // Li scrive solo la console; l'App Incarichi li legge accanto a quelli
  // che ogni giocatore si scrive da solo.
  // Il Quartier Generale della squadra: PMQG, migliorie, chi lo ha. Lo
  // scrive solo il master; i giocatori propongono dalle loro schede.
  game.settings.register(MODULE, "hq", {
    scope: "world", config: false, type: Object, default: {},
    onChange: () => redrawAll()
  });

  game.settings.register(MODULE, "gigs", {
    scope: "world", config: false, type: Array, default: [],
    onChange: () => redrawAll()
  });

  // Il calendario condiviso: lo compila il master dalla console.
  game.settings.register(MODULE, "calendar", {
    scope: "world", config: false, type: Object, default: { entries: [] },
    onChange: () => redrawAll()
  });

  // Il canone che scatta col calendario. Prima il mese lo faceva partire
  // solo il tasto del master, di proposito: un automatismo appeso
  // all'orologio del mondo non succede mai, se il tempo non avanza. Adesso
  // il tempo lo fa avanzare la console, quindi l'automatismo ha senso — ma
  // il tasto resta, e questo interruttore lo spegne.
  game.settings.register(MODULE, "monthsAuto", {
    name: "CPRX.SettingMonthsAuto", hint: "CPRX.SettingMonthsAutoNote",
    scope: "world", config: true, type: Boolean, default: true,
    onChange: () => redrawAll()
  });

  // Alloggi e vitto homebrew, piu' i canoni del manuale cambiati dal master.
  game.settings.register(MODULE, "housingExtra", {
    scope: "world", config: false, type: Object,
    default: { lodgings: [], foods: [], fees: {} },
    onChange: () => redrawAll()
  });

  // Il Corporativo ha casa e vitto pagati dall'azienda: si riconosce dal
  // ruolo sulla scheda. Chi non vuole l'automatismo la spegne e assegna la
  // casa a mano dalla spunta sull'Agent.
  game.settings.register(MODULE, "corpFree", {
    name: "CPRX.SettingCorpFree", hint: "CPRX.SettingCorpFreeNote",
    scope: "world", config: true, type: Boolean, default: true,
    onChange: () => redrawAll()
  });

  // Il danno di un colpo in arena. Non e' l'arma vera del gladiatore: e'
  // la taratura dello scontro, e si cambia se i duelli durano troppo.
  game.settings.register(MODULE, "damageArena", {
    name: "CPRX.SettingDamageArena", hint: "CPRX.SettingDamageArenaNote",
    scope: "world", config: true, type: String, default: "2d6"
  });

  // Il Database Urbano di Ziggurat. Ci scrive il master, dalla console.
  game.settings.register(MODULE, "zigguratDb", {
    scope: "world", config: false, type: Object, default: { entries: [] },
    onChange: () => redrawAll()
  });

  // La bacheca di Garden: il Data Pool locale del tavolo. E' l'unico
  // archivio condiviso su cui scrivono anche i giocatori — ma non
  // direttamente: i post passano dalla busta e li deposita il postino.
  game.settings.register(MODULE, "gardenPatch", {
    scope: "world", config: false, type: Object, default: { entries: [] },
    onChange: () => redrawAll()
  });

  // Le corse di Roach Race: aperte, puntate e corse. Le scrive il postino,
  // come la bacheca di Garden, e ne tiene poche — servono l'ultima e quella
  // in corso, il resto e' storia che sta gia' nelle statistiche di ognuno.
  game.settings.register(MODULE, "roachRaces", {
    scope: "world", config: false, type: Object, default: { races: [] },
    onChange: () => redrawAll()
  });

  // La rubrica di lavoro del master: gli attori che gestisce sempre.
  game.settings.register(MODULE, "listPlayers", {
    scope: "world", config: false, type: Object, default: { ids: [] },
    onChange: () => redrawAll()
  });

  // La sessione: quando e' cominciata, e soldi e REP del tavolo in quel
  // momento. La legge solo il riepilogo della console.
  game.settings.register(MODULE, "session", {
    scope: "world", config: false, type: Object, default: {},
    onChange: () => AgentMaster.instance?.refresh()
  });

  // L'identita' libera del master, per scrivere da un numero senza scheda.
  // I PNG del master: nomi e numeri senza scheda dietro, ognuno col suo
  // archivio. `{ identita: [...], attiva }` — vedi `datiMaster()`.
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
    // La bolla persa da qualche parte torna nel suo angolo di serie.
    restoreButton: async () => {
      await game.settings.set(MODULE, "dotButton", {});
      insertButton();
    }
  };
});

/** Da macro, per dare un numero a tutti gli attori che non ce l'hanno. */
async function assignNumbers({ onlyCharacters = false } = {}) {
  const assigned = [];
  for (const actor of game.actors) {
    if (numberOf(actor)) continue;
    if (!actor.isOwner) continue;
    if (onlyCharacters && actor.type !== "character") continue;
    const number = await assignNumber(actor);
    if (number) assigned.push(`${actor.name}: ${number}`);
  }
  console.log("cprx-agent | numeri assegnati:", assigned);
  ui.notifications.info(game.i18n.format("CPRX.NumbersAssigned", { howMany: assigned.length }));
  return assigned;
}


/** Da lanciare in console quando qualcosa non torna. */
function diagnostics(actor) {
  actor = actor ?? actorCurrent();
  if (!actor) return console.warn("Nessun attore selezionato.");
  const outcome = findEddies(actor);
  console.log("--- Agent, diagnostica ---");
  console.log("Attore:", actor.name);
  console.log("Eddies:", outcome.value, "| origine:", outcome.origin ?? "no");
  console.log("Numero:", numberOf(actor) || "nobody");
  console.log("App possedute:", appOwned(actor));
  console.log("App installate:", appInstalled(actor));
  console.log("Agent distrutto:", agentDestroyed(actor), "| interno:", haAgentInternal(actor));
  console.log("Agent in inventario:", haSubjectAgent(actor),
    "| puo' aprirlo:", canHaveAgent(actor));
  console.log("Numeri coperti:", [...numbersHidden(actor)].length);
  console.log("Voci archiviate:", thread(actor).length,
    "| in giacenza:", pending(actor).length,
    "| non letti:", messagesNotRead(actor));
  console.log("Applicante eletto:", game.users.get(applicantOf(actor))?.name ?? "nobody");
  console.log("Sono il postino:", amThePostman());
  console.log("Schedario NCPD:", records().length, "entries");
  return outcome;
}

/* ------------------------------------------------------------------ */
/* Punti di accesso                                                     */
/* ------------------------------------------------------------------ */

function actorCurrent() {
  return canvas?.tokens?.controlled?.[0]?.actor ?? game.user?.character ?? null;
}

/**
 * Il master senza token selezionato non ha un Agent personale da aprire:
 * gli si apre la console. Un giocatore in quella condizione riceve l'avviso
 * di sempre, perche' per lui non c'e' niente da aprire.
 */
function openAgentRight() {
  const actor = actorCurrent();
  if (actor) return Agent.open(actor);
  if (game.user.isGm) return AgentMaster.open();
  return Agent.open(null);
}

function insertButton() {
  document.getElementById("cprx-agent-button")?.remove();

  const mode = game.settings.get(MODULE, "positionButton");
  if (mode === "nobody") return;

  // Niente Agent in tasca, niente tasto. Il master lo vede sempre: senza
  // token selezionato gli apre la console, che non e' di nessun attore.
  if (!game.user.isGm && !canHaveAgent(actorCurrent())) return;

  const button = document.createElement("button");
  button.id = "cprx-agent-button";
  button.type = "button";
  button.className = `cprx-button cprx-button--${mode}`;

  if (mode === "navigation") {
    button.title = game.i18n.localize("CPRX.OpenAgent");
    button.innerHTML = `<i class="fa-solid fa-mobile-screen-button"></i><span>AGENT</span>`;
    button.addEventListener("click", () => openAgentRight());
    const top = document.getElementById("ui-top");
    (top ?? document.body).appendChild(button);
    return;
  }

  // La bolla. Il titolo dice anche che si sposta: un tasto che si trascina
  // e non lo dice, non lo trascina nessuno.
  button.title = `${game.i18n.localize("CPRX.OpenAgent")} — ${game.i18n.localize("CPRX.ButtonMove")}`;
  button.setAttribute("aria-label", game.i18n.localize("CPRX.OpenAgent"));
  button.innerHTML = `<i class="fa-solid fa-mobile-screen-button"></i>`;
  document.body.appendChild(button);
  placeButton(button);
  hookBubble(button);
}

/** Dove va la bolla: quella salvata, o in basso a destra accanto alla chat. */
function placeButton(button, dot = game.settings.get(MODULE, "dotButton")) {
  const side = button.offsetWidth || 48;
  const wide = window.innerWidth;
  const top = window.innerHeight;
  const x = Number.isFinite(dot?.x) ? dot.x * wide : wide - 330 - side;
  const y = Number.isFinite(dot?.y) ? dot.y * top : top - 110 - side;
  // Mai fuori dallo schermo: una finestra rimpicciolita non deve perdere
  // la bolla oltre il bordo, dove non la ritrova piu' nessuno.
  button.style.left = `${Math.round(Math.min(Math.max(4, x), wide - side - 4))}px`;
  button.style.top = `${Math.round(Math.min(Math.max(4, y), top - side - 4))}px`;
}

/**
 * Trascinare e premere sono lo stesso gesto fino a quando il dito non si
 * sposta: sotto i cinque pixel e' un clic e apre l'Agent, oltre e' uno
 * spostamento e non apre niente. Il punto si salva al rilascio, non a ogni
 * movimento — un'impostazione scritta sessanta volte al secondo e' un
 * rumore che nessuno vuole.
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
      openAgentRight();
      return;
    }
    await game.settings.set(MODULE, "dotButton", {
      x: button.offsetLeft / window.innerWidth,
      y: button.offsetTop / window.innerHeight
    });
  });

  button.addEventListener("pointercancel", () => {
    start = null;
    button.classList.remove("in-drag");
  });

  // Da tastiera si apre e basta: il trascinamento e' un gesto del mouse.
  button.addEventListener("keydown", (event) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      openAgentRight();
    }
  });
}

// Lo schermo cambia misura: la bolla resta nel suo angolo e dentro i bordi.
window.addEventListener("resize", () => {
  const button = document.getElementById("cprx-agent-button");
  if (button?.classList.contains("cprx-button--floating")) placeButton(button);
});

Hooks.once("ready", async () => {
  insertButton();

  // Il personaggio assegnato all'utente deve essere raggiungibile anche se
  // non ha ancora aperto l'Agent. Gli altri prendono il numero all'apertura.
  const mio = game.user?.character;
  if (mio?.isOwner && !numberOf(mio)) await assignNumber(mio);

  // Il QG della prima versione stava sulle schede: un GM solo lo raccoglie
  // nel conto della squadra, una volta.
  if (game.user.isGm && amThePostman()) await migrateHqOld();

  // L'archivio della posta prima della 0.19.3 era un elenco: il postino lo
  // converte su tutte le schede, una volta (vedi `migraFilo()`).
  if (game.user.isGm && amThePostman()) {
    for (const actor of game.actors) {
      try { await migrateThread(actor); } catch (error) { console.warn("cprx-agent | archivio non convertito:", actor.name, error); }
    }
  }

  // Una sessione nuova, se l'ultima e' di un'altra sera.
  await sessionAutomatic();

  // Chi apre per primo fra i GM svuota la giacenza: la posta arrivata mentre
  // non c'era nessun postino viene archiviata adesso.
  await deliverArrears();

  // La Vetrina si prepara in sottofondo, dopo che il mondo ha finito di
  // caricare: nei primi secondi Foundry ha di meglio da fare. Solo per chi
  // la Vetrina la puo' aprire.
  if (game.settings.get(MODULE, "preloadShop")) {
    const needs = game.user.isGm || game.actors.some(a => a.isOwner && canHaveAgent(a));
    if (needs) window.setTimeout(() => preloadCatalog(), 5000);
  }
});

/** Se il postino si scollega, il prossimo GM eredita la giacenza. */
Hooks.on("userConnected", () => {
  if (game.user.isGm) deliverArrears();
});
Hooks.on("renderSceneNavigation", () => insertButton());

buttonBar(() => {
  if (!game.settings.get(MODULE, "buttonBar")) return null;
  return {
    name: "cprx-agent", title: "CPRX.OpenAgent",
    icon: "fa-solid fa-mobile-screen-button", button: true,
    onClick: () => openAgentRight()
  };
});

/**
 * Il tasto dipende da chi hai selezionato e da cosa ha in tasca: va
 * rifatto quando cambia l'uno o l'altro. Senza questo resta appeso allo
 * stato di quando e' comparso — visibile su un personaggio che l'Agent non
 * ce l'ha, o assente su uno che l'ha appena comprato.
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
 * Quali avvisi ha gia' suonato questo client. Parte dall'ora di avvio: chi
 * apre Foundry non deve sentire venti avvisi vecchi tutti insieme, quelli
 * li trova scritti nel quadro.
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

/** Quante proposte per il QG aveva ogni scheda l'ultima volta che l'abbiamo vista. */
const PROPOSALS_VIEWS = new Map();

/**
 * I guai di HusTool gia' annunciati al master, per id. Si parte da quelli
 * che ci sono all'avvio: un guaio di ieri non e' una notizia, sta nella
 * scheda «effetti attivi» finche' il master non lo segna fatto.
 */
const TROUBLE_SEEN = new Set();
Hooks.once("ready", () => {
  for (const actor of game.actors) for (const v of troubleHustool(actor)) TROUBLE_SEEN.add(v.id);
});

/** Le chiavi che la console non mostra: cambiarle non la ridisegna. */
const ONLY_PHONE = new Set(["bannerSeen", "callsViews", "zpostRead", "readMarks", "wallpaper"]);

Hooks.on("updateActor", (actor, changes, options, idUser) => {
  const our = foundry.utils.getProperty(changes, `flags.${MODULE}`);
  if (!our) {
    // Soldi e reputazione stanno sulla scheda, non nei flag: il master che
    // li cambia a mano dalla scheda deve vederli anche nella Banca, in
    // StreetWire e nella console, senza riaprire niente.
    if (foundry.utils.hasProperty(changes, "system.wealth") || foundry.utils.hasProperty(changes, "system.reputation")) {
      Agent.instances.get(actor.id)?.refresh();
      AgentMaster.instance?.refresh();
    }
    return;
  }

  Agent.instances.get(actor.id)?.refresh();
  // Il saldo di un giocatore cambia sotto gli occhi del master. I segni di
  // «gia' visto» e lo sfondo invece stanno solo dentro il telefono, e la
  // console non ne mostra nessuno: ridisegnarla per quelli era lavoro a vuoto.
  if (Object.keys(our).some(key => !ONLY_PHONE.has(key))) AgentMaster.instance?.refresh();

  // Una proposta per il QG la vede tutto il tavolo, non solo chi l'ha fatta;
  // e al master arriva un avviso, perche' tocca a lui approvarla.
  if ("hqProposals" in our) {
    for (const win of Agent.instances.values()) win.refresh();
    // Solo quando crescono: ritirare una proposta non e' una notizia.
    const added = (our.hqProposals ?? []).length;
    const first = PROPOSALS_VIEWS.get(actor.id) ?? 0;
    PROPOSALS_VIEWS.set(actor.id, added);
    if (game.user.isGm && idUser !== game.user.id && added > first && amThePostman()) {
      ui.notifications.info(game.i18n.format("CPRX.HqNoticeMaster", { who: identity(actor).handle }));
    }
  }

  // Un lavoretto di HusTool finito nei guai: con un 10 il manuale manda il
  // master alla tabella degli incontri, e la carta in chat da sola si perde.
  if ("hustool" in our && game.user.isGm && amThePostman()) {
    for (const v of troubleHustool(actor)) {
      if (TROUBLE_SEEN.has(v.id)) continue;
      TROUBLE_SEEN.add(v.id);
      ui.notifications.warn(game.i18n.format("CPRX.HusTroubleMaster", { who: identity(actor).handle }));
    }
  }

  if (idUser === game.user.id) return;
  if (!actor.isOwner) return;

  // Gli avvisi che squillano: suono e finestrella per chi gioca quella
  // scheda — non per il GM, che li ha scritti o li vede dalla console.
  if (our.calendar?.notices && !game.user.isGm) playNotices(actor);

  if (!game.settings.get(MODULE, "notifyChanges")) return;

  // Il postino riscrive il filo a ogni messaggio: per quello l'avviso c'e'
  // gia', ed e' quello del messaggio. La banca ha il suo avviso quando
  // arrivano i soldi. Qui interessano solo le modifiche a mano, tipo un
  // lavoro aggiunto dal master.
  //
  // `calendario` e `casa` sono zitte per lo stesso motivo: quando il tempo
  // avanza il modulo scrive su tutte le schede del tavolo in un colpo, e
  // l'avviso lo dava gia' la notifica dentro l'Agent. Senza, un mese che
  // scatta seppellisce il tavolo di finestrelle.
  const quiet = new Set(["thread", "mail", "readMarks", "zpostRead", "requestsClosed", "bank", "calendar", "housing", "bannerSeen", "roachrace", "hqProposals",
    "hustool", "watchbox", "alex", "fortifyHistory"]);
  const keys = Object.keys(our);
  if (keys.length && keys.every(c => quiet.has(c))) return;

  ui.notifications.info(game.i18n.format("CPRX.NoticeUpdate", { name: actor.name }));
});

/**
 * L'orologio del mondo si e' mosso. Le conseguenze stanno qui e non nei
 * tasti della console di proposito: cosi' scattano anche se a muovere il
 * tempo e' qualcos'altro — la barra di Foundry, una macro, un altro modulo
 * di calendario. `tempoAvanzato()` fa passare un GM solo.
 */
Hooks.on("updateWorldTime", async (fresh, delta, options) => {
  try {
    await timeAdvanced(fresh, delta, options);
  } catch (error) {
    console.error("cprx-agent | conseguenze del tempo non applicate:", error);
  }
  AgentMaster.instance?.refresh();
  for (const win of Agent.instances.values()) win.refresh();
});

/**
 * La busta arriva a tutti i client. Ognuno fa la sua parte e una sola:
 * il postino la archivia e la cancella, l'applicante scrive le conseguenze
 * sulla scheda che le subisce, il destinatario suona e avvisa.
 */
Hooks.on("createChatMessage", async (message) => {
  const f = message.flags?.[MODULE];
  if (!f?.type) return;

  // Duello perso: il perdente si brucia l'Agent da solo.
  if (f.loser) {
    const loser = game.actors.get(f.loser);
    if (loser && touchToMe(loser) && outcomeAuthentic(message, f)) {
      const consequences = await burnAgent(loser);
      if (consequences.length) {
        await announce(loser, APP_PURCHASABLE.gladiator.icon,
          APP_PURCHASABLE.gladiator.name, consequences.join(" "));
      }
    }
  }

  // Accredito in banca: soldi sulla scheda piu' una riga di registro, e
  // tutti e due li scrive il client eletto per quella scheda.
  if (f.credit?.target) {
    const beneficiary = game.actors.get(f.credit.target);
    if (beneficiary && touchToMe(beneficiary)) await applyCredit(f);
  }

  // Effetti che vanno scritti su una scheda che il mittente non possiede.
  if (f.apply?.target) {
    const target = game.actors.get(f.apply.target);
    if (target && touchToMe(target)) await applyRemote(f);
  }

  // Gli ordini su Garden (cuori, commenti, cancellazioni) li esegue
  // `consegna()`, che chiama solo il postino: un GM solo, e anche per le
  // buste rimaste in giacenza.

  const author = message.author?.id ?? message.user?.id;

  if (f.type === TYPE.ROACH) {
    if (f.race && author !== game.user.id) notifyRaceRoach(f);
    for (const win of Agent.instances.values()) {
      if (win.status?.app === "roachrace") win.refresh();
    }
  }

  if (author !== game.user.id) notifyRecipient(f);

  // Il numero libero del master: la console si aggiorna subito, senza
  // aspettare che il postino archivi, e il GM sente arrivare la posta.
  if (f.toMaster || f.fromMaster) {
    if (author !== game.user.id) notifyMaster(f);
    AgentMaster.instance?.refresh();
  }

  // Per ultimo, cosi' chi doveva leggerla l'ha gia' letta. Una busta per
  // volta: due consegne sovrapposte leggevano tutte e due l'archivio di
  // prima, e l'ultima a scrivere cancellava l'altra.
  if (amThePostman()) await inQueue("postman", () => deliver(message));
  else for (const id of [f.fromActor, f.toActor]) {
    if (id) Agent.instances.get(id)?.refresh();
  }
});

/**
 * Una busta cancellata prima della consegna — «Svuota chat», un modulo che
 * pota la chat — la consegna lo stesso il postino. Vedi
 * `salvaBustaCancellata()`.
 */
Hooks.on("deleteChatMessage", (message) => {
  if (message.flags?.[MODULE]?.type) saveEnvelopeDeleted(message);
});

/**
 * Quello che arriva al numero libero. Prima non suonava niente: un
 * giocatore scriveva al «fixer» e il master se ne accorgeva solo aprendo la
 * console. Una chiamata apre la console da sola — squilla adesso, e fra 45
 * secondi non squilla piu'.
 */
function notifyMaster(f) {
  if (!game.user.isGm || !f.toMaster) return;
  // Un PNG che scrive a un altro PNG non e' posta in arrivo: e' il master
  // che parla da solo.
  if (identityForNumber(f.from)) return;
  const name = actorForNumber(f.from)?.name || f.fromName || f.from || "—";
  // A quale PNG: con piu' identita' «messaggio da Kiwi» non dice chi deve
  // rispondere.
  const recipient = identityMasterAll().find(i => entryOfIdentity(f, i));
  const png = recipient?.name || recipient?.number || "—";
  switch (f.type) {
    case TYPE.SMS:
      play(SOUND_MESSAGE);
      ui.notifications.info(game.i18n.format("CPRX.MasterNoticeMessage", { name, npc: png }));
      break;
    case TYPE.EMAIL:
      play(SOUND_MESSAGE);
      ui.notifications.info(game.i18n.format("CPRX.MasterNoticeMail",
        { name, npc: png, subject: f.subject || game.i18n.localize("CPRX.ZpostWithoutSubject") }));
      break;
    case TYPE.CALL:
      if (f.status !== "ring") break;
      play(SOUND_CALL);
      ui.notifications.info(game.i18n.format("CPRX.MasterNoticeCall", { name, npc: png }));
      AgentMaster.open();
      break;
  }
}

/** Suono e notifica per chi riceve, con il numero coperto se e' coperto. */
function notifyRecipient(f) {
  const recipient = f.toActor ? game.actors.get(f.toActor) : null;
  if (!recipient || !touchToMe(recipient)) return;
  if (agentDestroyed(recipient)) return;

  const name = (f.anonymous && !seeInLight())
    ? game.i18n.localize("CPRX.Unknown")
    : (f.fromName || f.from);

  switch (f.type) {
    case TYPE.SMS:
      play(SOUND_MESSAGE);
      ui.notifications.info(game.i18n.format("CPRX.NoticeMessage", { name }));
      break;

    // Una mail arriva come un messaggio: stesso suono, e l'avviso dice
    // l'oggetto, che e' la cosa che fa decidere se aprirla adesso.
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
 * Le buste non si vedono mai in chat, nemmeno per un istante e nemmeno dal
 * GM: la corrispondenza sta nell'Agent. Quelle che restano in giacenza sono
 * comunque nascoste, quindi il log resta pulito anche senza un postino.
 */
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
