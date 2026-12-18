/**
 * Roach Race: la corsa, decisa tutta dal seme, e dove stanno le corse.
 * Fino alla 0.20 stava in meccaniche.js.
 */

import {
  MODULO, SUONO_MESSAGGIO, TIPO, adesso, inCoda, suona
} from "./common.js";
import {
  oraMondo
} from "./clock.js";
import {
  cartaChat
} from "./cards.js";
import {
  agentDistrutto
} from "./item.js";
import {
  appInstallate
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
    content: `<div class="cprx-envelope">${cartaChat(carico)}</div>`,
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
  ui.notifications.info(game.i18n.format("CPRX.RoachNotice", {
    nome: f.corsa?.apertoDa?.nome || "—",
    secondi: Math.round(ROACH_ATTESA / 1000)
  }));
}
