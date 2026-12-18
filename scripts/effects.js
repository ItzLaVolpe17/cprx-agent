/**
 * Le meccaniche delle App: effetti sulla scheda, arena, 4Tify, MedScan,
 * Ziggurat, le App del DLC, Roach Race, Sentinel, Patch Pro, Braindance, il
 * catalogo della Vetrina e le App possedute e installate.
 *
 * Uno dei pezzi di `agent.js`: vedi «Struttura» in CLAUDE.md.
 */

import {
  MODULO
} from "./common.js";
import {
  applicaCommozione, haAgentInterno
} from "./item.js";
import {
  ZIGGURAT_BONUS
} from "./blackchrome.js";
import {
  IAAA_BONUS_BASE, IAAA_BONUS_GRANDE
} from "./dlc.js";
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
    etichetta: "CPRX.EffectMedscan",
    revocabile: true,
    // I changes veri li mette il livello del consulto, non l'App.
    modifiche: () => []
  },
  ziggurat: {
    icona: "icons/svg/city.svg",
    etichetta: "CPRX.EffectZiggurat",
    // La guida della citta' ce l'hai o non ce l'hai: non e' un buff a
    // tempo che qualcuno ti toglie, e' l'App che hai comprato.
    revocabile: false,
    modifiche: () => [
      { key: "bonuses.localExpert", mode: SOMMA, value: String(ZIGGURAT_BONUS), priority: null }
    ]
  },
  bigiaaa: {
    icona: "icons/svg/book.svg",
    etichetta: "CPRX.EffectBigIaaa",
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
    conseguenze.push(game.i18n.format("CPRX.OutcomeAgentDestroyed", { nome: attore.name }));
  } catch (errore) {
    console.error("cprx-agent | Agent non marcabile come distrutto:", errore);
    return conseguenze;
  }

  if (!haAgentInterno(attore)) return conseguenze;

  const ferita = await applicaCommozione(attore);
  conseguenze.push(ferita
    ? game.i18n.format("CPRX.OutcomeConcussion", { nome: attore.name, ferita })
    : game.i18n.format("CPRX.OutcomeConcussionByHand", { nome: attore.name }));
  return conseguenze;
}
