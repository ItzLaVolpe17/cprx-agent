/**
 * Elflines Online, con le regole dei manuali di R. Talsorian.
 * Fino alla 0.20 stava in meccaniche.js.
 */

import {
  MODULO
} from "./common.js";
import {
  VITTO, statoCasa, vitti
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
