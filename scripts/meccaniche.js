/**
 * Le meccaniche delle App: effetti sulla scheda, arena, 4Tify, MedScan,
 * Ziggurat, le App del DLC, Roach Race, Sentinel, Patch Pro, Braindance, il
 * catalogo della Vetrina e le App possedute e installate.
 *
 * Uno dei pezzi di `agent.js`: vedi «Struttura» in CLAUDE.md.
 */

import {
  APP_ACQUISTABILI, MODULO, SUONO_MESSAGGIO, TIPO, suona, adesso, inCoda
} from "./comune.js";
import {
  attorePerNumero, cartaChat, invia, normalizzaNumero, numeroDi
} from "./rete.js";
import {
  GIORNO, VITTO, agentDistrutto, applicaCommozione, haAgentInterno,
  segnaAvviso, statistica, statoCasa, tiroCpr, vitti
} from "./personaggio.js";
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
export async function accendiEffetto(attore, chiave, {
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

export async function spegniEffetto(attore, chiave, { forza = false } = {}) {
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
export async function bruciaAgent(attore) {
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
export function gladiatoreDi(attore) {
  const id = attore?.getFlag(MODULO, "gladiatore");
  return id ? (game.actors.get(id) ?? null) : null;
}

/** Il curriculum del gladiatore: una riga per duello, vinto o perso. */
export function arenaStorico(attore) {
  const dati = attore?.getFlag(MODULO, "arena");
  return Array.isArray(dati) ? dati : [];
}

export function arenaBilancio(attore) {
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

export function schedaArena(attore) {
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

export async function risolviDuello(sfidante, sfidato, { danno = "2d6" } = {}) {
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
export async function avanzaTempo(secondi) {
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

export const FORTIFY_SCANSIONE = 300;

export function statoFortify(attore) {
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
export const MEDSCAN_LIVELLI = {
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

export function statoMedscan(attore) {
  const stato = attore.getFlag(MODULO, "medscan");
  if (!stato?.fino) return null;
  return { ...stato, scaduto: (game.time?.worldTime ?? 0) >= stato.fino };
}

/**
 * Un abbonato Trauma Team Executive usa l'App senza pagare. Il manuale
 * avverte che abusarne puo' costare l'abbonamento: quella e' una faccenda
 * da tavolo, non da codice — l'App si limita a non chiedere soldi.
 */
export function abbonatoTrauma(attore) {
  if (attore?.getFlag(MODULO, "traumaExec")) return true;
  return (attore?.items ?? []).some(i =>
    /trauma team/i.test(i.name ?? "") && /exec/i.test(i.name ?? ""));
}

/* --- Ziggurat -------------------------------------------------------- */

export const NOMI_ESPERTO_LOCALE = /local expert|esperto locale|conoscenza locale/i;
// Black Chrome, p. 14: +1 alle Prove di Conoscenza della Zona sui quartieri e
// le comunita' della citta' coperta. Era +2, che non sta nel manuale.
export const ZIGGURAT_BONUS = 1;

export function statoZiggurat(attore) {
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
export const ZIGGURAT_CATEGORIE = {
  locali: "CPRX.ZigCatLocali",
  eventi: "CPRX.ZigCatEventi",
  servizi: "CPRX.ZigCatServizi",
  persone: "CPRX.ZigCatPersone",
  zone: "CPRX.ZigCatZone"
};

export function zigguratDb() {
  const dati = game.settings.get(MODULO, "zigguratDb");
  return Array.isArray(dati?.voci) ? dati.voci : [];
}

export async function scriviZigguratDb(voci) {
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
export const IAAA_BONUS_BASE = 2;
export const IAAA_BONUS_GRANDE = 3;

/**
 * Come si chiama Archivistica sulla scheda. Il confronto e' sul nome perche'
 * i compendi passano da babele — in inglese e' «Library Search», in italiano
 * «Archivistica», e le due parole non si somigliano nemmeno. La stessa
 * ragione per cui `NOMI_ESPERTO_LOCALE` esiste.
 */
export const NOMI_ARCHIVISTICA = /library search|archivistica|bibliotheks|recherche|biblioteca/i;

/** Quanto ci mette WatchBox a mappare la stanza, e quanto e' grande. */
export const WATCHBOX_MAPPATURA = 300;
export const WATCHBOX_LATO = 20;
export const WATCHBOX_VD_FURTIVITA = 13;

/** Un lavoretto di HusTool: mezz'ora, dieci eurodollari. */
export const HUSTOOL_DURATA = 1800;
export const HUSTOOL_PAGA = 10;

/**
 * Cosa ti propone HusTool. Sono **titoli e basta**: ogni lavoretto dura
 * mezz'ora, paga dieci e si decide col d10 del manuale, qualunque cosa ci
 * sia scritto sopra. Il manuale dice «trova qualcosa» e non dice cosa —
 * l'elenco serve a far leggere un lavoretto invece di un tasto, non a
 * cambiarne il conto. Chiavi di lingua `CPRX.HusLav_<chiave>`.
 */
export const HUSTOOL_LAVORETTI = [
  "fila", "trasloco", "pacco", "cane", "volantini", "vetrina",
  "coda", "pulizie", "mobili", "spesa", "ripetizioni", "autista",
  "piante", "inventario", "comparsa", "sondaggio"
];
export const HUSTOOL_OFFERTE = 3;

/**
 * Le tre offerte del momento. Nascono da chi sei e dal giro dello storico
 * (`giroHustool()`): restano le stesse a ogni ridisegno, cambiano quando ne
 * prendi uno. Tre offerte che girano a ogni clic sarebbero una slot machine.
 */
export function offerteHustool(seme, fatti) {
  let h = 2166136261;
  for (const c of `${seme}:${fatti}`) h = Math.imul(h ^ c.codePointAt(0), 16777619) >>> 0;
  const restanti = [...HUSTOOL_LAVORETTI];
  const scelte = [];
  while (scelte.length < HUSTOOL_OFFERTE && restanti.length) {
    h = Math.imul(h ^ (h >>> 15), 2246822507) >>> 0;
    scelte.push(restanti.splice(h % restanti.length, 1)[0]);
  }
  return scelte;
}

/**
 * Il giro delle offerte: cambia a ogni lavoretto preso. Prima era il numero
 * di lavoretti nello storico, e lo storico si ferma a `HUSTOOL_STORICO`:
 * al sessantesimo le offerte restavano le stesse per sempre. L'id
 * dell'ultimo lavoretto cambia ogni volta, anche a storico pieno.
 */
export function giroHustool(voci) {
  return Array.isArray(voci) && voci.length ? `${voci.length}:${voci.at(-1)?.id ?? ""}` : 0;
}

/** Quanti lavoretti tiene lo storico. */
export const HUSTOOL_STORICO = 60;

/**
 * Lo storico con un lavoretto in piu', tagliato a `HUSTOOL_STORICO` — ma
 * senza buttare i guai che il master non ha ancora segnato «Fatto»:
 * stanno nella sua console finche' non li sistema, e un giocatore che
 * insiste con HusTool non deve farli sparire.
 */
export function aggiungiHustool(voci, nuova) {
  const tutte = [...(Array.isArray(voci) ? voci : []), nuova];
  if (tutte.length <= HUSTOOL_STORICO) return tutte;
  const tenute = tutte.slice(-HUSTOOL_STORICO);
  const aperti = tutte.slice(0, -HUSTOOL_STORICO).filter(v => v?.esito === "guai" && !v.gestito);
  return [...aperti, ...tenute];
}

/** I guai di HusTool che il master non ha ancora sistemato. */
export function guaiHustool(attore) {
  return leggiVoci(attore, "hustool").filter(v => v.esito === "guai" && !v.gestito);
}

/**
 * Le coperture del Manuale Base, con i loro Punti Ferita: la tabella degli
 * esempi del capitolo sul combattimento. Sono **solo i numeri** — i nomi
 * stanno nelle chiavi `CPRX.Cop_<chiave>` — e mancano le due voci a zero
 * (il cubicolo e il parabrezza), che il manuale dice non essere coperture:
 * 4Tify su una cosa che non ferma un proiettile non ha niente da scandire.
 * Il finestrino blindato vale 15 o 30 secondo lo spessore, e lo dice.
 */
export const COPERTURE = [
  { chiave: "albero", pf: "20" },
  { chiave: "bancone", pf: "20" },
  { chiave: "motore", pf: "50" },
  { chiave: "container", pf: "25" },
  { chiave: "dataterm", pf: "25" },
  { chiave: "divano", pf: "15" },
  { chiave: "finestrino", pf: "15/30" },
  { chiave: "frigorifero", pf: "25" },
  { chiave: "guardaroba", pf: "5" },
  { chiave: "idrante", pf: "50" },
  { chiave: "macigno", pf: "40" },
  { chiave: "muro", pf: "15" },
  { chiave: "lampione", pf: "25" },
  { chiave: "capanna", pf: "20" },
  { chiave: "caveau", pf: "50" },
  { chiave: "portalegno", pf: "5" },
  { chiave: "portametallo", pf: "20" },
  { chiave: "portiera", pf: "25" },
  { chiave: "statua", pf: "20" },
  { chiave: "tavolo", pf: "5" },
  { chiave: "vetrata", pf: "30" },
  { chiave: "parlatorio", pf: "15" }
];

/** Le marcature passate di 4Tify, dalla piu' vecchia. */
export const FORTIFY_STORICO_MASSIMO = 20;

/** Quanti allarmi di WatchBox restano nel registro della stanza. */
export const WATCHBOX_ALLARMI_MASSIMI = 20;

/**
 * Fa scattare WatchBox. La chiama il master dalla console — e' lui a sapere
 * se qualcuno e' entrato nella stanza, e se ha superato Furtivita' VD 13 —
 * e scrive diretto perche' possiede la scheda. Il proprietario sente
 * squillare il telefono: un antifurto che non suona non e' un antifurto.
 */
export async function scattaWatchbox(attore, nota = "") {
  const stato = statoWatchbox(attore);
  if (!stato) return false;
  const allarmi = [...(Array.isArray(stato.allarmi) ? stato.allarmi : []), {
    id: foundry.utils.randomID(), quando: adesso(), mondo: oraMondo(), nota: String(nota ?? "").trim()
  }].slice(-WATCHBOX_ALLARMI_MASSIMI);
  await attore.setFlag(MODULO, "watchbox", { ...stato, allarmi });
  await segnaAvviso(attore, {
    app: "watchbox", icona: APP_ACQUISTABILI.watchbox.icona, squilla: true,
    titolo: game.i18n.format("CPRX.WatchAllarme", { stanza: stato.stanza }),
    testo: String(nota ?? "").trim()
  });
  return true;
}

/**
 * La CitiNet locale di Alex: il Database Urbano, i post di Garden e gli
 * eventi pubblici del calendario. Tre archivi che il modulo ha gia', e tutti
 * pubblici — niente casellario NCPD, niente posta, niente note del master.
 * Pura: riceve gli archivi e torna i risultati con la loro fonte.
 *
 * `categoria` filtra solo il Database Urbano, che e' l'unico ad averne.
 */
export function cercaCitinet({ testo = "", categoria = "", db = [], garden = [], calendario = [] }) {
  const cerca = String(testo ?? "").trim().toLowerCase();
  const tocca = (...campi) => !cerca || campi.filter(Boolean).join(" ").toLowerCase().includes(cerca);
  if (!cerca && !categoria) return [];

  const urbano = db
    .filter(v => !categoria || v.categoria === categoria)
    .filter(v => tocca(v.nome, v.testo, v.zona, v.citta))
    .map(v => ({ fonte: "db", voce: v }));
  if (categoria) return urbano;

  return [
    ...urbano,
    ...garden.filter(v => tocca(v.testo, v.autore)).map(v => ({ fonte: "garden", voce: v })),
    ...calendario.filter(v => tocca(v.titolo, v.testo)).map(v => ({ fonte: "calendario", voce: v }))
  ];
}

/** Le ricerche recenti di Alex: le ultime sei, senza doppioni. */
export const ALEX_RECENTI = 6;
export function aggiungiRecente(recenti, testo, mondo) {
  const pulito = String(testo ?? "").trim();
  if (!pulito) return Array.isArray(recenti) ? recenti : [];
  const altre = (Array.isArray(recenti) ? recenti : [])
    .filter(r => String(r.testo).toLowerCase() !== pulito.toLowerCase());
  return [{ testo: pulito, mondo }, ...altre].slice(0, ALEX_RECENTI);
}

/**
 * La tabella dei Valori di Difficolta' del Manuale Base. Alex la usa per
 * dire quali soglie supera il tiro appena fatto: il VD lo sceglie il
 * master, l'App mostra solo dove arriva il numero.
 */
export const VD_LIVELLI = [
  { vd: 9, chiave: "CPRX.Vd_semplice" },
  { vd: 13, chiave: "CPRX.Vd_quotidiano" },
  { vd: 15, chiave: "CPRX.Vd_difficile" },
  { vd: 17, chiave: "CPRX.Vd_professionale" },
  { vd: 21, chiave: "CPRX.Vd_eroico" },
  { vd: 24, chiave: "CPRX.Vd_incredibile" },
  { vd: 29, chiave: "CPRX.Vd_leggendario" }
];

/**
 * Il registro di Big IAAA: quello che l'App «manda alla Ziggurat». Non e'
 * inventato — ogni riga e' un dato che l'Agent ha davvero: le ricerche di
 * Alex, la rubrica, la posta uscita, i post su Garden, il GPS. Pura: riceve
 * i conti e torna le righe; i testi li mette chi la chiama.
 */
export function telemetriaIaaa({ ricerche = [], contatti = 0, mail = 0, post = 0, gps = false }) {
  const righe = ricerche.map(r => ({ tipo: "ricerca", testo: r.testo, mondo: r.mondo ?? null }));
  righe.push({ tipo: "rubrica", n: contatti });
  righe.push({ tipo: "posta", n: mail });
  righe.push({ tipo: "garden", n: post });
  righe.push({ tipo: gps ? "gps" : "gpsSpento" });
  return righe;
}

/** Il ciclo preparatorio di Brainwasher: un'ora al giorno per una settimana. */
export const BRAINWASHER_GIORNI = 7;

/** L'orologio del mondo, con lo zero di ripiego. */
export function oraMondo() { return game.time?.worldTime ?? 0; }

export function statoBigIaaa(attore) {
  return !!attore.getFlag(MODULO, "bigiaaa")?.acceso;
}

/** Il bonus ad Archivistica che l'Agent sta dando adesso. */
export function bonusArchivistica(attore) {
  return statoBigIaaa(attore) ? IAAA_BONUS_GRANDE : IAAA_BONUS_BASE;
}

export function statoWatchbox(attore) {
  const stato = attore.getFlag(MODULO, "watchbox");
  return stato?.quando ? stato : null;
}

export function statoBrainwasher(attore) {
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
export function brainwasherOggiFatta(attore) {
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
export const ROACH_ATTESA = 60000;
/** Quanto dura un passo della gara, in millisecondi. */
const ROACH_PASSO = 500;
export const ROACH_TRAGUARDO = 100;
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
export function pistaRoach(seme) {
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
export function faseCorsaRoach(corsa, ora) {
  if (ora < corsa.partenza) return "attesa";
  if (ora < fineCorsaRoach(corsa)) return "gara";
  return "finita";
}

/**
 * Dove sta ogni scarafaggio, in percentuale della pista, a un certo momento
 * della gara. Fra un passo e l'altro si interpola: a cinque disegni al
 * secondo e due passi al secondo, senza, si vedrebbero i salti.
 */
export function posizioniRoach(corsa, ora) {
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
export function puntateRoach(corsa, puntate) {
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
export function contaPuntateRoach(corsa, puntate, ora) {
  const pista = pistaRoach(corsa.seme);
  const durata = Math.max(1, corsa.partenza - corsa.creata);
  const trascorso = Math.min(1, Math.max(0, (ora - corsa.creata) / durata));
  const conti = pista.scarafaggi.map(() => 0);
  for (const b of pista.bot) if (b.entra <= trascorso) conti[b.roach] += 1;
  for (const p of puntate ?? []) if (conti[p.roach] !== undefined) conti[p.roach] += 1;
  return conti;
}

/** La corsa da mostrare: la prima aperta ancora in corso, se ce n'e' una. */
export function corsaRoachAttiva(corse, ora) {
  return [...corse].sort((a, b) => a.creata - b.creata)
    .find(c => faseCorsaRoach(c, ora) !== "finita") ?? null;
}

/** L'ultima corsa arrivata in fondo. */
export function ultimaCorsaRoach(corse, ora) {
  return [...corse].sort((a, b) => b.partenza - a.partenza)
    .find(c => faseCorsaRoach(c, ora) === "finita") ?? null;
}

/**
 * Le statistiche sono di chi ha puntato, e le scrive il suo client la prima
 * volta che vede la corsa finita: `contate` dice quali ha gia' contato, cosi'
 * aprire e chiudere l'App non conta la stessa corsa due volte.
 */
export function statoRoach(attore) {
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
export const ELO_STAT = ["int", "ref", "dex", "tech", "cool", "will", "move", "body", "emp"];
export const ELO_CREAZIONE = { puntiStat: 50, statMin: 3, statMax: 8, puntiAbilita: 60, abilitaMax: 6, lingua: 4, oro: 200 };
export const ELO_RANGO_MAX = 10;
export const ELO_RANGHI_STAT = 3;
const ELO_TETTO = 10;
export const ELO_TASSA_MORTE = 2000;
export const ELO_GP_PER_EB = 100;
export const ELO_ABBONAMENTO = 20;
export const ELO_VALORE_RANGO_10 = 500;
export const ELO_SERVER = "Night City Airgap";

/**
 * L'elenco delle abilita' di ELO, con la STAT da cui partono. Due cambiano
 * STAT rispetto a Cyberpunk RED (Animali e Cavalcare vanno su EMP), molte
 * sono accorpate. Magia (INT) arriva da «Magic Returns» e si prende alla
 * creazione solo comprando una Pietra incantata.
 */
export const ELO_ABILITA = [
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
export const ELO_TITOLI = {
  int: "Sage", ref: "Bowmaster", dex: "Bladedancer", tech: "Quickhand", cool: "Warmheart",
  will: "Wildblood", move: "Windkin", body: "Barkshield", emp: "Druid", pari: "Wayfarer"
};

/** L'armeria di ELO (p. 3), in gp. Le frecce si comprano a dieci per volta. */
export const ELO_ARMERIA = [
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
export const ELO_PACCHI_GP = [5, 10, 20, 50];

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
export const ELO_PIETRA_PREZZO = 10;
export const ELO_PIETRE_PACCO = { quante: 10, prezzo: 80 };
export const ELO_INCANTESIMI_NOTI = 3;
export const ELO_INCANTESIMI = [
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
export const ELO_LUOGHI = [
  "Elfhold", "Hero's Point", "Black Mountain Pass", "Autumn Palace", "Old Hero's Point",
  "Empty Vein", "Dripping Cove", "Port Treasure", "Deepgrave", "Point of No Return",
  "Firsthold", "Scorched Pass", "Valley of Cinders", "Charred Grove", "Whispering Cave",
  "Rotten Grotto", "Temple of Slime", "Razorfire Caverns", "Altar of Fire", "Port Forsaken",
  "Bog of Shadows", "Twisted Eldertree", "Flood Palace", "Pit of Dragons", "Warlock's Tower",
  "Heart of Miasma"
];

/** Un intero dentro i limiti, o il ripiego se il valore non e' un numero. */
export function interoFra(valore, min, max, ripiego) {
  const n = Number.parseInt(valore, 10);
  if (!Number.isFinite(n)) return ripiego;
  return Math.min(max, Math.max(min, n));
}

function maiuscolaIniziale(testo) {
  return testo.charAt(0).toUpperCase() + testo.slice(1);
}

/** Il Rango e' quante volte l'elfo e' salito: non si scrive, si conta. */
export function eloRango(dati) {
  return Math.min(ELO_RANGO_MAX, Array.isArray(dati?.progressi) ? dati.progressi.length : 0);
}

/** Le STAT di adesso: quelle della creazione piu' i Ranghi 1-3. */
export function eloStatAttuali(dati) {
  const stat = {};
  for (const k of ELO_STAT) stat[k] = Number(dati?.stat?.[k]) || 0;
  for (const p of dati?.progressi ?? []) {
    if (p?.stat && p.stat in stat) stat[p.stat] = Math.min(ELO_TETTO, stat[p.stat] + 1);
  }
  return stat;
}

/** Le abilita' di adesso: quelle della creazione piu' i Ranghi 4-10. */
export function eloAbilitaAttuali(dati) {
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
export function eloTitolo(dati) {
  const primi = (dati?.progressi ?? []).slice(0, ELO_RANGHI_STAT).map(p => p?.stat).filter(Boolean);
  if (primi.length < ELO_RANGHI_STAT) return null;
  const conta = {};
  for (const s of primi) conta[s] = (conta[s] ?? 0) + 1;
  const [stat, volte] = Object.entries(conta).sort((a, b) => b[1] - a[1])[0];
  return volte > 1 ? stat : "pari";
}

/** Punti ferita, soglia di Gravemente Ferito e Tiro Salvezza contro la Morte, come in Cyberpunk RED. */
export function eloPf(stat) {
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
export function eloValidaCreazione({ stat, abilita, pietra }) {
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
export function eloHaMagia(dati) {
  return !!dati?.magia?.sintonia || (Number(dati?.abilita?.magia) || 0) > 0;
}

/**
 * Cosa si puo' scegliere salendo di Rango. Dal 4 in poi la Magia si alza
 * solo se l'elfo ce l'ha: «una nuova abilita' (x1) … che possono alzare
 * normalmente» vale da quando si sintonizzano.
 */
export function eloScelteSalita(dati) {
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
export function eloSali(dati, scelta) {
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
export function eloNomePietra(incantesimi, potenziato = null) {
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
export function eloTiraIncantesimi(quanti, esclusi = [], caso = Math.random) {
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
export function eloEvolvi(sintonia, tieni, caso = Math.random) {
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
export function statoElflines(attore) {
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
export function eloAbbonamentoIncluso(attore) {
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
export const QUALITA_AGENT = {
  bassa: { etichetta: "CPRX.QualitaBassa", vdRemoto: 17, vdDiretto: 15 },
  standard: { etichetta: "CPRX.QualitaStandard", vdRemoto: 21, vdDiretto: 17 },
  alta: { etichetta: "CPRX.QualitaAlta", vdRemoto: 24, vdDiretto: 21 }
};

/** Il riavvio del manuale: cinque minuti, e ogni comando installato salta. */
export const SENTINEL_RIAVVIO = 300;

/** Come si chiama Elettronica e Sicurezza sulla scheda, in ogni lingua. */
export const NOMI_ELETTRONICA = /electronics|security tech|elettronica|sicurezza|elektronik/i;

export function statoSentinel(attore) {
  const stato = attore.getFlag(MODULO, "sentinel") ?? {};
  return {
    qualita: QUALITA_AGENT[stato.qualita] ? stato.qualita : "standard",
    riavvio: Number(stato.riavvio) || null,
    registro: Array.isArray(stato.registro) ? stato.registro : []
  };
}

/* --- Ziggurat Patch Pro ---------------------------------------------- */

/** Le quattro linguette dello studio. */
export const PATCHPRO_SCHEDE = ["bozze", "pubblicate", "top", "risposte"];

export function bozzePatch(attore) {
  const dati = attore.getFlag(MODULO, "patchpro")?.bozze;
  return Array.isArray(dati) ? dati : [];
}

export function gardenPatch() {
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
export const GARDEN_CARATTERI = 280;

/**
 * Il nome di strada scritto come un @handle: minuscole, niente spazi. E'
 * solo il modo di scriverlo — il numero non c'entra e non si mostra.
 */
export function handleSocial(nome) {
  const pulito = String(nome ?? "")
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .toLowerCase().replace(/[^a-z0-9_]+/g, "_").replace(/^_+|_+$/g, "");
  return `@${pulito || "anon"}`;
}

/**
 * Il colore dell'avatar, dal nome: lo stesso autore ha sempre lo stesso
 * colore, e un feed di tondi tutti uguali non fa riconoscere nessuno.
 */
export function tintaAvatar(nome) {
  let h = 0;
  for (const c of String(nome ?? "")) h = (h * 31 + c.codePointAt(0)) >>> 0;
  return `hsl(${h % 360} 65% 62%)`;
}

/** Esegue un ordine sulla bacheca. Solo un GM: l'impostazione e' di mondo. */
export function eseguiGarden(op) {
  if (!game.user.isGM) return Promise.resolve(false);
  // In coda: il postino e il master dalla console scrivono sulla stessa
  // bacheca, e un ordine che legge prima che l'altro abbia scritto lo
  // cancellerebbe.
  return inCoda("garden", async () => {
    const nuove = opGarden(gardenPatch(), op);
    if (!nuove) return false;
    await scriviGardenPatch(nuove);
    if (op.azione === "commenta") await avvisaAutoreGarden(nuove, op);
    return true;
  });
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
export async function mandaGarden(attore, op) {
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
export function corseRoach() {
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
export function depositaRoach(f) {
  // In coda anche se oggi la chiama solo il postino, che e' gia' in fila:
  // due puntate arrivate insieme ne lasciavano una.
  return inCoda("roach", () => depositaRoachOra(f));
}

async function depositaRoachOra(f) {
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
export async function inviaRoach(dati) {
  const carico = {
    tipo: TIPO.ROACH,
    idVoce: foundry.utils.randomID(),
    anonimo: false,
    quando: adesso(), mondo: oraMondo(),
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
export function avvisaCorsaRoach(f) {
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
export const BD_GENERI = {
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
export const BD_FILTRI = ["vista", "udito", "olfatto", "tatto", "emozioni"];

/** Come si chiama Resistere a Torture/Droghe sulla scheda, in ogni lingua. */
export const NOMI_RESISTERE = /tortur|folter/i;

/** Quanti shard tiene la libreria condivisa: oltre, cadono i piu' vecchi. */
const BD_MASSIMO = 200;

export function bdArchivio(numero = null) {
  const dati = game.settings.get(MODULO, "bdArchivio");
  let voci = Array.isArray(dati) ? dati : [];

  if (numero !== null) voci = voci.filter(v => (v.a ?? "*") === "*" || v.a === numero);

  return voci.slice().sort((a, b) => (b.quando ?? 0) - (a.quando ?? 0));
}

export async function scriviBdArchivio(voci) {
  return game.settings.set(MODULO, "bdArchivio", voci.slice(-BD_MASSIMO));
}

/** Il genere di uno shard, con il ripiego: quello che non conosco e' legale. */
export function genereBd(voce) {
  return BD_GENERI[voce?.genere] ? voce.genere : "legale";
}

/**
 * La soglia della prova. Sta sulla voce se il master l'ha scritta, altrimenti
 * e' quella del genere: cosi' un master che aggiunge un BD nero senza toccare
 * il campo ottiene comunque la prova, e uno che vuole un numero suo lo scrive.
 */
export function vdBd(voce) {
  const scritto = Number(voce?.vd);
  return Number.isFinite(scritto) && scritto > 0 ? scritto : BD_GENERI[genereBd(voce)].vd;
}

export function statoBraindance(attore) {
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
export function ondaBd(id, quante = 40) {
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

export const ORDINE_TIPI = [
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
export function assePerCategoria(categoria, articoli) {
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

export function prezzoDi(voce) {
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
// Quanti compendi sono gia' stati letti: la Vetrina lo mostra mentre aspetta,
// e sessanta compendi senza un numero che si muove sembrano un telefono
// piantato.
let CATALOGO_AVANZAMENTO = { fatti: 0, totali: 0 };

async function costruisciCatalogo() {
  const filtro = (game.settings.get(MODULO, "compendiNegozio") ?? "")
    .split(",").map(x => x.trim()).filter(Boolean);

  const pacchetti = game.packs.filter(p =>
    p.documentName === "Item" && (filtro.length === 0
      ? !rifattoDaiCompendiExtra(p)
      : filtro.includes(p.metadata.id)));

  const articoli = [];
  CATALOGO_AVANZAMENTO = { fatti: 0, totali: pacchetti.length };

  for (const pacchetto of pacchetti) {
    CATALOGO_AVANZAMENTO.fatti += 1;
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

/**
 * Il catalogo, costruito una volta sola. Chi lo chiede mentre si sta
 * costruendo riceve la stessa promessa: la precarica e la Vetrina aperta
 * nello stesso momento non indicizzano due volte.
 *
 * Se la costruzione fallisce tutta (non un compendio: quelli si saltano)
 * si torna a niente, e la prossima richiesta riprova — una promessa
 * rifiutata tenuta in memoria avrebbe chiuso la Vetrina per la sessione.
 */
export async function catalogo() {
  if (CATALOGO) return CATALOGO;
  if (!CATALOGO_IN_CORSO) {
    const giro = costruisciCatalogo()
      .then(a => {
        if (CATALOGO_IN_CORSO === giro) CATALOGO = a;
        return a;
      })
      .catch(errore => {
        console.error("cprx-agent | catalogo della Vetrina non costruito:", errore);
        return [];
      })
      .finally(() => {
        if (CATALOGO_IN_CORSO === giro) CATALOGO_IN_CORSO = null;
      });
    CATALOGO_IN_CORSO = giro;
  }
  return CATALOGO_IN_CORSO;
}

/** Il catalogo se e' gia' pronto, altrimenti `null`: non aspetta niente. */
export function catalogoPronto() {
  return CATALOGO;
}

/** A che punto e' la costruzione: `{ fatti, totali }` compendi. */
export function avanzamentoCatalogo() {
  return { ...CATALOGO_AVANZAMENTO };
}

/**
 * La precarica: il catalogo si costruisce in sottofondo poco dopo
 * l'avvio, cosi' la prima apertura della Vetrina non aspetta. Gira solo
 * per chi la Vetrina la puo' aprire — un GM, o un giocatore con un Agent
 * in tasca — e mai due volte.
 */
export function precaricaCatalogo() {
  if (CATALOGO || CATALOGO_IN_CORSO) return;
  catalogo();
}

export function svuotaCatalogo() {
  CATALOGO = null;
  CATALOGO_IN_CORSO = null;
  CATALOGO_AVANZAMENTO = { fatti: 0, totali: 0 };
}

export function etichettaTipo(tipo) {
  const chiave = `CPRX.Tipo.${tipo}`;
  const tradotta = game.i18n.localize(chiave);
  return tradotta === chiave ? tipo : tradotta;
}

/** Rende leggibile un valore come "cyberEye" o "medium_pistol". */
export function leggibile(grezzo) {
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

export function leggiVoci(attore, app) {
  const dati = attore.getFlag(MODULO, app);
  return Array.isArray(dati) ? dati : [];
}

export async function scriviVoci(attore, app, voci) {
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
export const APP_DI_SERIE = Object.entries(APP_ACQUISTABILI)
  .filter(([, def]) => def.diSerie)
  .map(([chiave]) => chiave);

export function appPossedute(attore) {
  const d = attore.getFlag(MODULO, "appPossedute");
  return [...new Set([...APP_DI_SERIE, ...(Array.isArray(d) ? d : [])])];
}

export function appInstallate(attore) {
  const d = attore.getFlag(MODULO, "appInstallate");
  return [...new Set([...APP_DI_SERIE, ...(Array.isArray(d) ? d : [])])];
}

