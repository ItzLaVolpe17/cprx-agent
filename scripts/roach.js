/**
 * Roach Race: la corsa, decisa tutta dal seme, e dove stanno le corse.
 * Fino alla 0.20 stava in meccaniche.js.
 */

import {
  MODULE, SOUND_MESSAGE, TYPE, now, inQueue, play
} from "./common.js";
import {
  timeWorld
} from "./clock.js";
import {
  cardChat
} from "./cards.js";
import {
  agentDestroyed
} from "./item.js";
import {
  appInstalled
} from "./data.js";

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
const ROACH_STABLE = [
  { name: "Blattarella", color: "#ff5f9e" },
  { name: "Chitin Express", color: "#5ad1ff" },
  { name: "Kibble Kid", color: "#ffc93a" },
  { name: "Neon Nymph", color: "#b06cff" },
  { name: "Sewer King", color: "#6ee7a8" },
  { name: "Glitch", color: "#ff7a1a" },
  { name: "Mama Cucaracha", color: "#e0e6f0" },
  { name: "Cromo", color: "#8fa8c8" },
  { name: "Lil' Choom", color: "#ffe45e" },
  { name: "Rust Bucket", color: "#ff6b6b" },
  { name: "Zero-G", color: "#4ad9b5" },
  { name: "Night Crawler", color: "#9b6cff" }
];

/** Quanti scarafaggi corrono. */
const ROACH_IN_TRACK = 6;
/** Quanto resta aperta la corsa per scegliere, in millisecondi. */
export const ROACH_WAITING = 60000;
/** Quanto dura un passo della gara, in millisecondi. */
const ROACH_STEP = 500;
export const ROACH_TRAGUARDO = 100;
/** Un tetto ai passi: una gara che non finisce non deve esistere. */
const ROACH_STEPS_MAX = 240;
/**
 * La rete: chi punta senza essere al tavolo. Su ogni scarafaggio ce ne sono
 * almeno quattro fin dall'apertura — una corsa con la stalla vuota sembra
 * morta — e fino a dodici al via, perche' gli altri arrivano durante
 * l'attesa. Il numero cambia di proposito: con i giocatori sopra, due corse
 * con gli stessi partecipanti devono essere un caso, non la regola.
 */
const ROACH_NETWORK_MIN = 4;
const ROACH_NETWORK_MAX = 12;
/** Quante corse tiene l'archivio del tavolo. */
const ROACH_RACES_KEPT = 6;
/**
 * Gli orologi dei client non sono allineati al millisecondo: una scelta
 * fatta all'ultimo secondo su un client un po' avanti non va buttata.
 */
const ROACH_TOLLERANZA = 3000;

/** Un numero da una stringa (FNV-1a): lo stesso seme da' sempre la stessa corsa. */
function seedRoach(text) {
  let h = 2166136261;
  const s = String(text ?? "");
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** Un generatore deterministico (mulberry32): da 0 a 1, sempre la stessa fila. */
function casualeRoach(seed) {
  let a = seed >>> 0;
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
export function trackRoach(seed) {
  const key = String(seed ?? "");
  if (PISTE_ROACH.has(key)) return PISTE_ROACH.get(key);

  const r = casualeRoach(seedRoach(key));

  // La stalla: sei su dodici, ogni corsa una formazione diversa.
  const rimasti = ROACH_STABLE.map((s, i) => ({ ...s, origin: i }));
  const scarafaggi = [];
  while (scarafaggi.length < ROACH_IN_TRACK && rimasti.length) {
    scarafaggi.push(rimasti.splice(Math.floor(r() * rimasti.length), 1)[0]);
  }

  // La rete: i primi quattro su ognuno ci sono gia' all'apertura, gli altri
  // entrano durante l'attesa (`entra` e' la frazione dell'attesa), cosi' i
  // numeri salgono mentre il tavolo sceglie.
  const bot = [];
  for (let k = 0; k < scarafaggi.length; k++) {
    const howMany = ROACH_NETWORK_MIN + Math.floor(r() * (ROACH_NETWORK_MAX - ROACH_NETWORK_MIN + 1));
    for (let j = 0; j < howMany; j++) {
      bot.push({ roach: k, entra: j < ROACH_NETWORK_MIN ? 0 : 0.05 + r() * 0.9 });
    }
  }

  // La gara: ognuno ha un passo suo, e a ogni passo un po' di fortuna —
  // ogni tanto si pianta, ogni tanto lo scatto glitchato.
  const step = scarafaggi.map(() => 2.2 + r() * 0.8);
  const positions = scarafaggi.map(() => 0);
  const incoming = scarafaggi.map(() => null);
  const quadri = [positions.slice()];

  for (let p = 1; p <= ROACH_STEPS_MAX && incoming.some(a => a === null); p++) {
    for (let i = 0; i < scarafaggi.length; i++) {
      if (incoming[i] !== null) continue;
      const sorte = r();
      let advance = step[i] * (0.4 + r() * 1.2);
      if (sorte < 0.06) advance = 0;
      else if (sorte > 0.95) advance += 6;
      const first = positions[i];
      positions[i] = Math.min(ROACH_TRAGUARDO, first + advance);
      if (positions[i] >= ROACH_TRAGUARDO) {
        // Il momento esatto dentro il passo: due arrivi nello stesso passo
        // si separano qui, non con l'ordine dell'elenco.
        incoming[i] = p - 1 + (ROACH_TRAGUARDO - first) / Math.max(advance, 1e-6);
      }
    }
    quadri.push(positions.map(x => Math.round(x * 10) / 10));
  }
  for (let i = 0; i < incoming.length; i++) if (incoming[i] === null) incoming[i] = ROACH_STEPS_MAX;

  const arrivals = scarafaggi.map((_, i) => i).sort((a, b) => (incoming[a] - incoming[b]) || (a - b));
  const track = { scarafaggi, bot, quadri, incoming, arrivals, steps: quadri.length - 1 };

  if (PISTE_ROACH.size > 20) PISTE_ROACH.clear();
  PISTE_ROACH.set(key, track);
  return track;
}

/** Quando finisce la gara: all'ultimo arrivato. */
function endRaceRoach(race) {
  return race.start + trackRoach(race.seed).steps * ROACH_STEP;
}

/** «attesa», «gara» o «finita», all'ora data. */
export function phaseRaceRoach(race, ora) {
  if (ora < race.start) return "waiting";
  if (ora < endRaceRoach(race)) return "race";
  return "finished";
}

/**
 * Dove sta ogni scarafaggio, in percentuale della pista, a un certo momento
 * della gara. Fra un passo e l'altro si interpola: a cinque disegni al
 * secondo e due passi al secondo, senza, si vedrebbero i salti.
 */
export function positionsRoach(race, ora) {
  const track = trackRoach(race.seed);
  const t = Math.max(0, (ora - race.start) / ROACH_STEP);
  const i = Math.min(track.steps, Math.floor(t));
  const j = Math.min(track.steps, i + 1);
  const f = t - Math.floor(t);
  return track.quadri[i].map((x, k) => x + (track.quadri[j][k] - x) * (i === j ? 0 : f));
}

/**
 * Le scelte dei giocatori: una per attore, l'ultima fatta prima del via.
 * Si puo' cambiare idea finche' la corsa e' aperta, e una scelta arrivata
 * dopo il via (con la tolleranza degli orologi) non conta.
 */
export function betsRoach(race, bets) {
  const ultime = new Map();
  for (const p of bets ?? []) {
    if (!p?.actorId) continue;
    if (Number(p.when) >= race.start + ROACH_TOLLERANZA) continue;
    const first = ultime.get(p.actorId);
    if (!first || Number(p.when) >= Number(first.when)) ultime.set(p.actorId, p);
  }
  return [...ultime.values()].sort((a, b) => a.when - b.when);
}

/**
 * Quante puntate ha ogni scarafaggio a un certo momento: la rete entrata
 * fin li' piu' i giocatori. I nomi non si mostrano — conta quanti sono.
 */
export function countBetsRoach(race, bets, ora) {
  const track = trackRoach(race.seed);
  const duration = Math.max(1, race.start - race.creata);
  const trascorso = Math.min(1, Math.max(0, (ora - race.creata) / duration));
  const accounts = track.scarafaggi.map(() => 0);
  for (const b of track.bot) if (b.entra <= trascorso) accounts[b.roach] += 1;
  for (const p of bets ?? []) if (accounts[p.roach] !== undefined) accounts[p.roach] += 1;
  return accounts;
}

/** La corsa da mostrare: la prima aperta ancora in corso, se ce n'e' una. */
export function raceRoachActive(races, ora) {
  return [...races].sort((a, b) => a.creata - b.creata)
    .find(c => phaseRaceRoach(c, ora) !== "finished") ?? null;
}

/** L'ultima corsa arrivata in fondo. */
export function lastRaceRoach(races, ora) {
  return [...races].sort((a, b) => b.start - a.start)
    .find(c => phaseRaceRoach(c, ora) === "finished") ?? null;
}

/**
 * Le statistiche sono di chi ha puntato, e le scrive il suo client la prima
 * volta che vede la corsa finita: `contate` dice quali ha gia' contato, cosi'
 * aprire e chiudere l'App non conta la stessa corsa due volte.
 */
export function statusRoach(actor) {
  const status = actor.getFlag(MODULE, "roachrace") ?? {};
  return {
    races: Number(status.races) || 0,
    won: Number(status.won) || 0,
    contate: Array.isArray(status.contate) ? status.contate : []
  };
}

/* --- Roach Race: dove stanno le corse --------------------------------- */

/** L'archivio delle corse del tavolo: un'impostazione di mondo, come Garden. */
function archiveRoach() {
  const data = game.settings.get(MODULE, "roachRaces");
  return Array.isArray(data?.races) ? data.races : [];
}

/**
 * Le corse come le vede questo client: l'archivio piu' le buste ancora in
 * giro. Senza un GM collegato nessuno archivia, ma la corsa si apre, si
 * punta e si corre lo stesso — e' la stessa strada di `traffico()`.
 */
export function racesRoach() {
  const races = new Map(archiveRoach().map(c =>
    [c.id, { ...c, bets: [...(c.bets ?? [])] }]));
  const sospese = [];
  for (const message of game.messages) {
    const f = message.flags?.[MODULE];
    if (f?.type !== TYPE.ROACH) continue;
    if (f.race?.id && !races.has(f.race.id)) races.set(f.race.id, { ...f.race, bets: [] });
    if (f.puntata?.idRace) sospese.push(f.puntata);
  }
  for (const puntata of sospese) races.get(puntata.idRace)?.bets.push(puntata);
  return [...races.values()];
}

/** Il postino deposita la busta nell'archivio. Rifarlo e' innocuo. */
export function depositRoach(f) {
  // In coda anche se oggi la chiama solo il postino, che e' gia' in fila:
  // due puntate arrivate insieme ne lasciavano una.
  return inQueue("roach", () => depositRoachTime(f));
}

async function depositRoachTime(f) {
  let races = archiveRoach();
  if (f.race?.id && !races.some(c => c.id === f.race.id)) {
    races = [...races, { ...f.race, bets: [] }];
  }
  if (f.puntata?.idRace) {
    races = races.map(c => (c.id !== f.puntata.idRace ? c
      : { ...c, bets: betsRoach(c, [...(c.bets ?? []), f.puntata]) }));
  }
  races.sort((a, b) => a.creata - b.creata);
  return game.settings.set(MODULE, "roachRaces", { races: races.slice(-ROACH_RACES_KEPT) });
}

/**
 * La busta di una corsa va a **tutti**: chiunque abbia l'App deve poterla
 * vedere e puntarci, e non c'e' un destinatario da cui partire. Resta
 * nascosta come ogni busta, e in chat non compare niente — era il motivo
 * per cui Roach Race e' stata rifatta.
 */
export async function sendRoach(data) {
  const carico = {
    type: TYPE.ROACH,
    idEntry: foundry.utils.randomID(),
    anonymous: false,
    when: now(), world: timeWorld(),
    ...data
  };
  return ChatMessage.create({
    speaker: { alias: "AGENT" },
    content: `<div class="cprx-envelope">${cardChat(carico)}</div>`,
    whisper: game.users.map(u => u.id),
    flags: { [MODULE]: carico }
  });
}

/**
 * Chi ha l'App lo deve sapere quando qualcuno apre una corsa: ha un minuto,
 * e dentro un'altra App non lo vedrebbe. Il GM no — non punta, e con sei
 * giocatori si troverebbe sei avvisi per sera.
 */
export function notifyRaceRoach(f) {
  if (game.user.isGm) return;
  const mine = game.actors.filter(a => a.isOwner && !agentDestroyed(a)
    && appInstalled(a).includes("roachrace"));
  if (!mine.length) return;
  play(SOUND_MESSAGE);
  ui.notifications.info(game.i18n.format("CPRX.RoachNotice", {
    name: f.race?.openFrom?.name || "—",
    seconds: Math.round(ROACH_WAITING / 1000)
  }));
}
