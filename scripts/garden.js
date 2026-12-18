/**
 * Garden, il Data Pool locale, e Patch Pro, lo studio dietro.
 * Fino alla 0.20 stava in meccaniche.js.
 */

import {
  APP_ACQUISTABILI, MODULO, TIPO, inCoda
} from "./common.js";
import {
  attorePerNumero, normalizzaNumero, numeroDi
} from "./network.js";
import {
  invia
} from "./traffic.js";
import {
  segnaAvviso
} from "./time.js";

/**
 * Garden: il Data Pool locale. E' l'unico archivio condiviso su cui scrivono
 * **anche i giocatori**, e per questo i post non ci finiscono dritti — un
 * giocatore non puo' scrivere in un'impostazione di mondo. Passano dalla
 * stessa strada della posta: una busta, e il postino la deposita qui.
 */
const GARDEN_MASSIMO = 120;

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
