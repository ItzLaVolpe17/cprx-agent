/**
 * Le meccaniche delle App: effetti sulla scheda, arena, 4Tify, MedScan,
 * Ziggurat, le App del DLC, Roach Race, Sentinel, Patch Pro, Braindance, il
 * catalogo della Vetrina e le App possedute e installate.
 *
 * Uno dei pezzi di `agent.js`: vedi «Struttura» in CLAUDE.md.
 */

import {
  MODULE
} from "./common.js";
import {
  applyConcussion, haAgentInternal
} from "./item.js";
import {
  ZIGGURAT_BONUS
} from "./blackchrome.js";
import {
  IAAA_BONUS_BASE, IAAA_BONUS_BIG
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
const SUM = 2;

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
function flagChangesCpr(changes, category = "skill") {
  const cats = {};
  const situational = {};

  changes.forEach((_, i) => {
    cats[i] = category;
    situational[i] = { isSituational: false, onByDefault: false };
  });

  return { [game.system.id]: { changes: { cats, situational } } };
}

const EFFECTS = {
  medscan: {
    icon: "icons/svg/regen.svg",
    label: "CPRX.EffectMedscan",
    revocable: true,
    // I changes veri li mette il livello del consulto, non l'App.
    changes: () => []
  },
  ziggurat: {
    icon: "icons/svg/city.svg",
    label: "CPRX.EffectZiggurat",
    // La guida della citta' ce l'hai o non ce l'hai: non e' un buff a
    // tempo che qualcuno ti toglie, e' l'App che hai comprato.
    revocable: false,
    changes: () => [
      { key: "bonuses.localExpert", mode: SUM, value: String(ZIGGURAT_BONUS), priority: null }
    ]
  },
  bigiaaa: {
    icon: "icons/svg/book.svg",
    label: "CPRX.EffectBigIaaa",
    // Come Ziggurat: e' l'App che hai comprato, non un buff a tempo.
    revocable: false,
    // Scrive la **differenza**, non il totale: il +2 di serie ce l'ha gia'
    // chi ha un Agent in mano, e non lo mette questo modulo. Sommare 3
    // qui vorrebbe dire +5 al tavolo.
    changes: () => [
      {
        key: "bonuses.librarySearch",
        mode: SUM,
        value: String(IAAA_BONUS_BIG - IAAA_BONUS_BASE),
        priority: null
      }
    ]
  }
};

/** Marca gli effetti nostri, per ritrovarli senza confonderli con altri. */
function effectNostro(actor, key) {
  return (actor?.effects ?? []).find(e => e.getFlag(MODULE, "origin") === key) ?? null;
}

/**
 * Accende un effetto sulla scheda. Serve possederla: quando il bersaglio
 * non e' mio, ci pensa il client eletto dallo stesso giro delle altre
 * conseguenze a distanza.
 */
export async function turnOnEffect(actor, key, {
  description = "", seconds = null, changes = null
} = {}) {
  const def = EFFECTS[key];
  if (!def || !actor?.isOwner) return false;

  await turnOffEffect(actor, key, { strength: true });

  const data = {
    img: def.icon,
    name: `${game.i18n.localize(def.label)}${description ? ` — ${description}` : ""}`,
    origin: actor.uuid,
    disabled: false,
    flags: { [MODULE]: { origin: key } }
  };

  // I modificatori: quelli passati da chi accende (il livello del consulto),
  // altrimenti quelli fissi dell'App.
  data.changes = changes ?? def.changes?.() ?? [];

  // Senza il flag del sistema, un effetto con changes fa esplodere la
  // scheda invece di comparirci.
  if (data.changes.length) {
    data.flags = { ...data.flags, ...flagChangesCpr(data.changes) };
  }

  // La durata si conta sull'orologio del mondo, come tutto il resto in
  // Foundry. Se al tavolo il tempo non avanza l'effetto resta acceso: per
  // quello c'e' il tasto nella console.
  if (seconds) data.duration = { seconds: seconds, startTime: game.time?.worldTime ?? 0 };

  try {
    await actor.createEmbeddedDocuments("ActiveEffect", [data]);
    return true;
  } catch (error) {
    console.warn("cprx-agent | effetto non applicabile:", error);
    return false;
  }
}

export async function turnOffEffect(actor, key, { strength = false } = {}) {
  if (!strength && EFFECTS[key]?.revocable === false) return false;
  const effect = effectNostro(actor, key);
  if (!effect || !actor?.isOwner) return false;

  try {
    await effect.delete();
    return true;
  } catch (error) {
    console.warn("cprx-agent | effetto non cancellabile:", error);
    return false;
  }
}

/** Conseguenza di un duello perso. La chiama solo il client eletto. */
export async function burnAgent(actor) {
  const consequences = [];
  try {
    await actor.setFlag(MODULE, "agentDestroyed", true);
    await actor.setFlag(MODULE, "appInstalled", []);
    consequences.push(game.i18n.format("CPRX.OutcomeAgentDestroyed", { name: actor.name }));
  } catch (error) {
    console.error("cprx-agent | Agent non marcabile come distrutto:", error);
    return consequences;
  }

  if (!haAgentInternal(actor)) return consequences;

  const wound = await applyConcussion(actor);
  consequences.push(wound
    ? game.i18n.format("CPRX.OutcomeConcussion", { name: actor.name, wound })
    : game.i18n.format("CPRX.OutcomeConcussionByHand", { name: actor.name }));
  return consequences;
}
