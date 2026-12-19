/**
 * Elflines Online, con le regole dei manuali di R. Talsorian.
 * Fino alla 0.20 stava in meccaniche.js.
 */

import {
  MODULE
} from "./common.js";
import {
  FOOD, statusHousing, foods
} from "./housing.js";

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
export const ELO_CREATION = { pointsStat: 50, statMin: 3, statMax: 8, pointsSkill: 60, skillMax: 6, language: 4, gold: 200 };
export const ELO_RANK_MAX = 10;
export const ELO_RANKS_STAT = 3;
const ELO_CAP = 10;
export const ELO_TAX_DEATH = 2000;
export const ELO_GP_FOR_EB = 100;
export const ELO_SUBSCRIPTION = 20;
export const ELO_VALUE_RANK_10 = 500;
export const ELO_SERVER = "Night City Airgap";

/**
 * L'elenco delle abilita' di ELO, con la STAT da cui partono. Due cambiano
 * STAT rispetto a Cyberpunk RED (Animali e Cavalcare vanno su EMP), molte
 * sono accorpate. Magia (INT) arriva da «Magic Returns» e si prende alla
 * creazione solo comprando una Pietra incantata.
 */
export const ELO_SKILL = [
  { key: "animals", stat: "emp" },
  { key: "bow", stat: "ref", x2: true },
  { key: "athletics", stat: "dex" },
  { key: "technique", stat: "tech" },
  { key: "brawling", stat: "dex" },
  { key: "hiding", stat: "int" },
  { key: "dialing", stat: "int" },
  { key: "concentration", stat: "will" },
  { key: "endurance", stat: "will" },
  { key: "evasion", stat: "dex", x2: true },
  { key: "medicine", stat: "tech", x2: true },
  { key: "elvish", stat: "int", language: true },
  { key: "melee", stat: "dex", x2: true },
  { key: "perception", stat: "int" },
  { key: "persuasion", stat: "cool" },
  { key: "lockpicking", stat: "tech" },
  { key: "navigation", stat: "ref" },
  { key: "instrument", stat: "tech" },
  { key: "riding", stat: "emp" },
  { key: "stealth", stat: "dex" },
  { key: "tracking", stat: "int" },
  { key: "survival", stat: "int" },
  { key: "magic", stat: "int", magic: true }
];

/** I titoli del Rango 3. Sono nomi del gioco e non si traducono. */
export const ELO_TITLES = {
  int: "Sage", ref: "Bowmaster", dex: "Bladedancer", tech: "Quickhand", cool: "Warmheart",
  will: "Wildblood", move: "Windkin", body: "Barkshield", emp: "Druid", even: "Wayfarer"
};

/** L'armeria di ELO (p. 3), in gp. Le frecce si comprano a dieci per volta. */
export const ELO_ARMORY = [
  { key: "leather", price: 20 },
  { key: "studded", price: 50 },
  { key: "chainmail", price: 100 },
  { key: "plate", price: 500 },
  { key: "dagger", price: 50 },
  { key: "swordShort", price: 50 },
  { key: "swordLong", price: 100 },
  { key: "axe", price: 500 },
  { key: "shield", price: 100 },
  { key: "bow", price: 100 },
  { key: "arrow", price: 1, lot: 10 },
  { key: "arrowPoison", price: 10, lot: 10 },
  { key: "poison", price: 100 },
  { key: "herbs", price: 50 }
];

/** I pacchi di gp col cambio del manuale: un eurodollaro, cento gp. */
export const ELO_PARCELS_GP = [5, 10, 20, 50];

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
export const ELO_STONE_PRICE = 10;
export const ELO_STONES_PARCEL = { howMany: 10, price: 80 };
export const ELO_SPELLS_KNOWN = 3;
export const ELO_SPELLS = [
  ["blessingArvish", "Blessing of Arvish", "arva", "arvish"],
  ["blessingEnthenox", "Blessing of Enthenox", "entha", "enthenox"],
  ["corruptMotes", "Corrupt Motes", "mine", "miasax"],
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
  ["magicDance", "Magic Dance", "vis", "view"],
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
export const ELO_PLACES = [
  "Elfhold", "Hero's Point", "Black Mountain Pass", "Autumn Palace", "Old Hero's Point",
  "Empty Vein", "Dripping Cove", "Port Treasure", "Deepgrave", "Point of No Return",
  "Firsthold", "Scorched Pass", "Valley of Cinders", "Charred Grove", "Whispering Cave",
  "Rotten Grotto", "Temple of Slime", "Razorfire Caverns", "Altar of Fire", "Port Forsaken",
  "Bog of Shadows", "Twisted Eldertree", "Flood Palace", "Pit of Dragons", "Warlock's Tower",
  "Heart of Miasma"
];

/** Un intero dentro i limiti, o il ripiego se il valore non e' un numero. */
export function integerIn(value, min, max, fallback) {
  const n = Number.parseInt(value, 10);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

function capitalInitial(text) {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** Il Rango e' quante volte l'elfo e' salito: non si scrive, si conta. */
export function eloRank(data) {
  return Math.min(ELO_RANK_MAX, Array.isArray(data?.progress) ? data.progress.length : 0);
}

/** Le STAT di adesso: quelle della creazione piu' i Ranghi 1-3. */
export function eloStatCurrent(data) {
  const stat = {};
  for (const k of ELO_STAT) stat[k] = Number(data?.stat?.[k]) || 0;
  for (const p of data?.progress ?? []) {
    if (p?.stat && p.stat in stat) stat[p.stat] = Math.min(ELO_CAP, stat[p.stat] + 1);
  }
  return stat;
}

/** Le abilita' di adesso: quelle della creazione piu' i Ranghi 4-10. */
export function eloSkillCurrent(data) {
  const skill = {};
  for (const a of ELO_SKILL) skill[a.key] = Number(data?.skill?.[a.key]) || 0;
  for (const p of data?.progress ?? []) {
    for (const k of p?.skill ?? []) {
      if (k in skill) skill[k] = Math.min(ELO_CAP, skill[k] + 2);
    }
  }
  return skill;
}

/**
 * Il titolo, dal Rango 3 in poi: la STAT alzata di piu' nei primi tre
 * Ranghi. Con tre STAT diverse e' Wayfarer. Prima del Rango 3 non c'e'.
 */
export function eloTitle(data) {
  const first = (data?.progress ?? []).slice(0, ELO_RANKS_STAT).map(p => p?.stat).filter(Boolean);
  if (first.length < ELO_RANKS_STAT) return null;
  const count = {};
  for (const s of first) count[s] = (count[s] ?? 0) + 1;
  const [stat, times] = Object.entries(count).sort((a, b) => b[1] - a[1])[0];
  return times > 1 ? stat : "even";
}

/** Punti ferita, soglia di Gravemente Ferito e Tiro Salvezza contro la Morte, come in Cyberpunk RED. */
export function eloHp(stat) {
  const max = 10 + 5 * Math.ceil(((Number(stat?.body) || 0) + (Number(stat?.will) || 0)) / 2);
  return { max, serious: Math.ceil(max / 2), death: Number(stat?.body) || 0 };
}

/** Quanto costa alla creazione un insieme di abilita'. Lingua (Elfico) e' gratis fino a 4. */
function eloCostSkill(skill) {
  let points = 0;
  for (const a of ELO_SKILL) {
    const level = Number(skill?.[a.key]) || 0;
    const free = a.language ? ELO_CREATION.language : 0;
    points += Math.max(0, level - free) * (a.x2 ? 2 : 1);
  }
  return points;
}

/**
 * Le regole della creazione, in un posto solo: la usano il modulo (per
 * accendere il tasto) e il salvataggio (per rifiutare). Le STAT vanno spese
 * **tutte**; i punti abilita' non devono superare 60 — il Wayfarer di
 * Expansion Pack 1 ne lascia due, e il manuale non dice che sia un errore.
 */
export function eloValidCreation({ stat, skill, stone }) {
  const errors = [];
  let pointsStat = 0;
  for (const k of ELO_STAT) {
    const v = Number(stat?.[k]);
    if (!Number.isInteger(v) || v < ELO_CREATION.statMin || v > ELO_CREATION.statMax) errors.push("stat");
    pointsStat += Number.isFinite(v) ? v : 0;
  }
  if (pointsStat !== ELO_CREATION.pointsStat) errors.push("pointsStat");

  for (const a of ELO_SKILL) {
    const v = Number(skill?.[a.key] ?? (a.language ? ELO_CREATION.language : 0));
    const min = a.language ? ELO_CREATION.language : 0;
    if (!Number.isInteger(v) || v < min || v > ELO_CREATION.skillMax) errors.push("skill");
    if (a.magic && v > 0 && !stone) errors.push("magic");
  }
  const pointsSkill = eloCostSkill(skill);
  if (pointsSkill > ELO_CREATION.pointsSkill) errors.push("pointsSkill");

  return { ok: errors.length === 0, errors: [...new Set(errors)], pointsStat, pointsSkill };
}

/** L'elfo ha la magia se e' sintonizzato su una pietra, o se ha gia' l'abilita'. */
export function eloHaMagic(data) {
  return !!data?.magic?.attunement || (Number(data?.skill?.magic) || 0) > 0;
}

/**
 * Cosa si puo' scegliere salendo di Rango. Dal 4 in poi la Magia si alza
 * solo se l'elfo ce l'ha: «una nuova abilita' (x1) … che possono alzare
 * normalmente» vale da quando si sintonizzano.
 */
export function eloChoicesRankUp(data) {
  const rank = eloRank(data);
  if (rank >= ELO_RANK_MAX) return null;
  const next = rank + 1;
  if (next <= ELO_RANKS_STAT) {
    const stat = eloStatCurrent(data);
    return { next, type: "stat", stat: ELO_STAT.filter(k => stat[k] + 1 <= ELO_CAP) };
  }
  const skill = eloSkillCurrent(data);
  const magic = eloHaMagic(data);
  const possible = ELO_SKILL.filter(a => (!a.magic || magic) && skill[a.key] + 2 <= ELO_CAP);
  return {
    next, type: "skill",
    double: possible.filter(a => a.x2).map(a => a.key),
    single: possible.filter(a => !a.x2).map(a => a.key)
  };
}

/**
 * Sale di un Rango. Restituisce i progressi nuovi, o `null` se la scelta
 * non e' ammessa: una STAT dopo il Rango 3, una sola abilita' normale, due
 * abilita' uguali, qualunque cosa che vada oltre 10.
 */
export function eloRankUp(data, choice) {
  const options = eloChoicesRankUp(data);
  if (!options) return null;
  const progress = Array.isArray(data?.progress) ? data.progress : [];
  if (options.type === "stat") {
    if (!choice?.stat || !options.stat.includes(choice.stat)) return null;
    return [...progress, { rank: options.next, stat: choice.stat }];
  }
  const choices = Array.isArray(choice?.skill) ? choice.skill : [];
  if (choices.length === 1 && options.double.includes(choices[0])) {
    return [...progress, { rank: options.next, skill: [choices[0]] }];
  }
  if (choices.length === 2 && choices[0] !== choices[1]
      && choices.every(k => options.single.includes(k))) {
    return [...progress, { rank: options.next, skill: [choices[0], choices[1]] }];
  }
  return null;
}

/**
 * Il nome della Pietra: le sillabe dei tre incantesimi messe in fila, in
 * ordine alfabetico **inverso** del nome inglese, con la sillaba potenziata
 * per quello potenziato. L'esempio del manuale: Zazzolite Aura, Miasma Wave
 * e Dazzling Stars fanno «Zazzowavifizz».
 */
export function eloNameStone(spells, upgraded = null) {
  const entries = (spells ?? [])
    .map(k => ELO_SPELLS.find(i => i[0] === k))
    .filter(Boolean)
    .sort((a, b) => {
      const x = a[1].toLowerCase();
      const y = b[1].toLowerCase();
      return x < y ? 1 : (x > y ? -1 : 0);
    });
  const name = entries.map(v => (v[0] === upgraded ? v[3] : v[2])).join("");
  return name ? name.charAt(0).toUpperCase() + name.slice(1) : "";
}

/**
 * Tira incantesimi diversi fra loro e da quelli esclusi: moneta, poi d20,
 * come nel manuale. `caso` si puo' passare per provarla.
 */
export function eloRollSpells(howMany, excluded = [], scenario = Math.random) {
  const forbidden = new Set(excluded);
  const chosen = [];
  for (let rounds = 0; chosen.length < howMany && rounds < 2000; rounds++) {
    const coin = scenario() < 0.5 ? 0 : 20;
    const d20 = Math.min(19, Math.floor(scenario() * 20));
    const key = ELO_SPELLS[coin + d20][0];
    if (forbidden.has(key)) continue;
    forbidden.add(key);
    chosen.push(key);
  }
  return chosen;
}

/**
 * Far evolvere la pietra: se ne tiene uno, gli altri due si ritirano e non
 * possono essere ne' quello tenuto ne' quelli che c'erano. Il
 * potenziamento resta solo se resta l'incantesimo potenziato.
 */
export function eloEvolve(attunement, keep, scenario = Math.random) {
  const current = attunement?.spells ?? [];
  if (!current.includes(keep)) return null;
  const added = eloRollSpells(ELO_SPELLS_KNOWN - 1, current, scenario);
  return {
    spells: [keep, ...added],
    upgraded: attunement.upgraded === keep ? keep : null
  };
}

/**
 * L'account come sta sulla scheda. Quello della versione inventata
 * (`stirpe`, `classe`, `attr`) non si converte: non c'e' un modo onesto di
 * ricavare nove STAT da sei attributi che non esistevano. Torna `vecchio`,
 * col nome e la gilda per ripartire dalla creazione.
 */
export function statusElflines(actor) {
  const data = actor?.getFlag?.(MODULE, "elflines");
  if (!data?.name) return null;
  if (data.version !== 2) {
    return { old: true, name: String(data.name), elfline: String(data.elfline ?? data.guild ?? "") };
  }
  const backpack = {};
  for (const entry of ELO_ARMORY) backpack[entry.key] = integerIn(data.backpack?.[entry.key], 0, 99999, 0);
  const magic = data.magic ?? {};
  const attunement = Array.isArray(magic.attunement?.spells)
    ? {
      spells: magic.attunement.spells.filter(k => ELO_SPELLS.some(i => i[0] === k)),
      upgraded: magic.attunement.upgraded ?? null
    }
    : null;
  return {
    version: 2,
    name: String(data.name),
    elfline: String(data.elfline ?? ""),
    aims: ELO_TITLES[data.aims] ? data.aims : "",
    field: ELO_PLACES.includes(data.field) ? data.field : ELO_PLACES[0],
    stat: Object.fromEntries(ELO_STAT.map(k => [k, integerIn(data.stat?.[k], 0, ELO_CAP, ELO_CREATION.statMin)])),
    skill: Object.fromEntries(ELO_SKILL.map(a => [a.key, integerIn(data.skill?.[a.key], 0, ELO_CAP, 0)])),
    progress: (Array.isArray(data.progress) ? data.progress : []).slice(0, ELO_RANK_MAX),
    gold: integerIn(data.gold, 0, 999999999, 0),
    hp: data.hp === null || data.hp === undefined ? null : integerIn(data.hp, 0, 999, 0),
    sickness: !!data.sickness,
    backpack,
    subscription: data.subscription !== false,
    magic: {
      stones: integerIn(magic.stones, 0, 9999, 0),
      attunement,
      corrupted: !!magic.corrupted,
      breach: Number.isFinite(Number(magic.breach)) ? Number(magic.breach) : null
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
export function eloSubscriptionIncluded(actor) {
  const table = foods();
  const threshold = table.generic?.cost ?? FOOD.generic.cost;
  const food = statusHousing(actor).food;
  return (table[food]?.cost ?? 0) >= threshold;
}
