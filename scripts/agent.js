/**
 * Agent — Cyberpunk RED
 * Foundry VTT v12, sistema cyberpunk-red-core.
 *
 * Il punto d'ingresso del modulo, l'unico file nel manifest: impostazioni,
 * hook, il tasto, l'API. Il resto sta nei pezzi che importa, vedi
 * «Struttura» in CLAUDE.md.
 */

import {
  APP, APP_ACQUISTABILI, MODULO, SUONO_CHIAMATA, SUONO_MESSAGGIO, TEMI, TIPO,
  accredita, adesso, caricaParziali, inCoda, suona, trovaEddies
} from "./comune.js";
import {
  applicanteDi, assegnaNumero, attorePerNumero, elencoGiocatori,
  normalizzaNumero, numeroDi, scriviElencoGiocatori, toccaAMe
} from "./rete.js";
import {
  aggiungiIdentitaMaster, attivaIdentitaMaster, eliminaIdentitaMaster,
  identitaMaster, identitaMasterTutte, identitaPerNumero,
  scriviIdentitaMaster, voceDiIdentita
} from "./png.js";
import {
  movimenti
} from "./banca.js";
import {
  numeriCoperti, vedoInChiaro
} from "./copertura.js";
import {
  filo, migraFilo
} from "./archivio.js";
import {
  applicaAccredito, applicaRemoto, consegna, consegnaArretrati,
  esitoAutentico, salvaBustaCancellata, sonoIlPostino
} from "./postino.js";
import {
  annuncia, conversazioni, giacenza, invia, messaggiNonLetti, traffico
} from "./traffico.js";
import {
  schedario, scriviSchedario
} from "./ncpd.js";
import {
  identita
} from "./personaggio.js";
import {
  NOMI_AGENT, agentDistrutto, haAgentInterno, haOggettoAgent, puoAvereAgent
} from "./oggetto.js";
import {
  migraQgVecchio
} from "./qg.js";
import {
  muoviReputazione, trovaReputazione
} from "./reputazione.js";
import {
  avvisiDi, tempoAvanzato
} from "./tempo.js";
import {
  sessioneAutomatica
} from "./sessione.js";
import {
  bruciaAgent
} from "./effetti.js";
import {
  guaiHustool
} from "./dlc.js";
import {
  avvisaCorsaRoach
} from "./roach.js";
import {
  precaricaCatalogo, svuotaCatalogo
} from "./catalogo.js";
import {
  appInstallate, appPossedute, leggiVoci, scriviVoci
} from "./dati.js";
import {
  Agent
} from "./finestra.js";
import {
  AgentMaster
} from "./master.js";
import {
  messaggioReso, tastoBarra, tastoScheda, voceRubricaAttori
} from "./compat.js";
/* ------------------------------------------------------------------ */
/* Impostazioni                                                         */
/* ------------------------------------------------------------------ */

export function ridisegnaTutte() {
  for (const finestra of Agent.istanze.values()) finestra.aggiorna();
  AgentMaster.istanza?.aggiorna();
}

Hooks.once("init", () => {
  // I parziali delle viste: si caricano subito, le finestre li aspettano.
  caricaParziali();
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

  // La Vetrina legge sessanta compendi la prima volta che si apre: con la
  // precarica lo fa in sottofondo poco dopo l'avvio. Chi ha una macchina
  // lenta, o la Vetrina non la usa mai, la spegne.
  game.settings.register(MODULO, "precaricaVetrina", {
    name: "CPRX.ImpostazionePrecarica", hint: "CPRX.ImpostazionePrecaricaNota",
    scope: "client", config: true, type: Boolean, default: true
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

  // La sessione: quando e' cominciata, e soldi e REP del tavolo in quel
  // momento. La legge solo il riepilogo della console.
  game.settings.register(MODULO, "sessione", {
    scope: "world", config: false, type: Object, default: {},
    onChange: () => AgentMaster.istanza?.aggiorna()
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

  // L'archivio della posta prima della 0.19.3 era un elenco: il postino lo
  // converte su tutte le schede, una volta (vedi `migraFilo()`).
  if (game.user.isGM && sonoIlPostino()) {
    for (const attore of game.actors) {
      try { await migraFilo(attore); } catch (errore) { console.warn("cprx-agent | archivio non convertito:", attore.name, errore); }
    }
  }

  // Una sessione nuova, se l'ultima e' di un'altra sera.
  await sessioneAutomatica();

  // Chi apre per primo fra i GM svuota la giacenza: la posta arrivata mentre
  // non c'era nessun postino viene archiviata adesso.
  await consegnaArretrati();

  // La Vetrina si prepara in sottofondo, dopo che il mondo ha finito di
  // caricare: nei primi secondi Foundry ha di meglio da fare. Solo per chi
  // la Vetrina la puo' aprire.
  if (game.settings.get(MODULO, "precaricaVetrina")) {
    const serve = game.user.isGM || game.actors.some(a => a.isOwner && puoAvereAgent(a));
    if (serve) window.setTimeout(() => precaricaCatalogo(), 5000);
  }
});

/** Se il postino si scollega, il prossimo GM eredita la giacenza. */
Hooks.on("userConnected", () => {
  if (game.user.isGM) consegnaArretrati();
});
Hooks.on("renderSceneNavigation", () => inserisciTasto());

tastoBarra(() => {
  if (!game.settings.get(MODULO, "tastoBarra")) return null;
  return {
    name: "cprx-agent", title: "CPRX.ApriAgent",
    icon: "fa-solid fa-mobile-screen-button", button: true,
    onClick: () => apriAgentGiusto()
  };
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

tastoScheda((attore) => {
  if (!attore?.isOwner) return null;
  if (!puoAvereAgent(attore)) return null;
  return {
    label: "Agent", class: "cprx-agent-scheda",
    icon: "fa-solid fa-mobile-screen-button",
    azione: () => Agent.apri(attore)
  };
});

/**
 * Quali avvisi ha gia' suonato questo client. Parte dall'ora di avvio: chi
 * apre Foundry non deve sentire venti avvisi vecchi tutti insieme, quelli
 * li trova scritti nel quadro.
 */
const AVVIO_CLIENT = adesso();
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

/**
 * I guai di HusTool gia' annunciati al master, per id. Si parte da quelli
 * che ci sono all'avvio: un guaio di ieri non e' una notizia, sta nella
 * scheda «effetti attivi» finche' il master non lo segna fatto.
 */
const GUAI_VISTI = new Set();
Hooks.once("ready", () => {
  for (const attore of game.actors) for (const v of guaiHustool(attore)) GUAI_VISTI.add(v.id);
});

/** Le chiavi che la console non mostra: cambiarle non la ridisegna. */
const SOLO_TELEFONO = new Set(["bannerVisto", "chiamateViste", "zpostLette", "letti", "sfondo"]);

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
  // Il saldo di un giocatore cambia sotto gli occhi del master. I segni di
  // «gia' visto» e lo sfondo invece stanno solo dentro il telefono, e la
  // console non ne mostra nessuno: ridisegnarla per quelli era lavoro a vuoto.
  if (Object.keys(nostri).some(chiave => !SOLO_TELEFONO.has(chiave))) AgentMaster.istanza?.aggiorna();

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

  // Un lavoretto di HusTool finito nei guai: con un 10 il manuale manda il
  // master alla tabella degli incontri, e la carta in chat da sola si perde.
  if ("hustool" in nostri && game.user.isGM && sonoIlPostino()) {
    for (const v of guaiHustool(attore)) {
      if (GUAI_VISTI.has(v.id)) continue;
      GUAI_VISTI.add(v.id);
      ui.notifications.warn(game.i18n.format("CPRX.HusGuaiMaster", { chi: identita(attore).handle }));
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
  const zitte = new Set(["filo", "posta", "letti", "zpostLette", "richiesteChiuse", "banca", "calendario", "casa", "bannerVisto", "roachrace", "qgProposte",
    "hustool", "watchbox", "alex", "fortifyStorico"]);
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

  // Per ultimo, cosi' chi doveva leggerla l'ha gia' letta. Una busta per
  // volta: due consegne sovrapposte leggevano tutte e due l'archivio di
  // prima, e l'ultima a scrivere cancellava l'altra.
  if (sonoIlPostino()) await inCoda("postino", () => consegna(messaggio));
  else for (const id of [f.daAttore, f.aAttore]) {
    if (id) Agent.istanze.get(id)?.aggiorna();
  }
});

/**
 * Una busta cancellata prima della consegna — «Svuota chat», un modulo che
 * pota la chat — la consegna lo stesso il postino. Vedi
 * `salvaBustaCancellata()`.
 */
Hooks.on("deleteChatMessage", (messaggio) => {
  if (messaggio.flags?.[MODULO]?.tipo) salvaBustaCancellata(messaggio);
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
messaggioReso((messaggio, elemento) => {
  if (!messaggio.flags?.[MODULO]?.tipo) return;
  if (!elemento?.style) return;

  elemento.style.display = "none";
});

voceRubricaAttori({
  nome: () => game.i18n.localize("CPRX.ApriAgent"),
  icona: '<i class="fa-solid fa-mobile-screen-button"></i>',
  condizione: (attore) => !!attore?.isOwner && puoAvereAgent(attore),
  azione: (attore) => Agent.apri(attore)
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
