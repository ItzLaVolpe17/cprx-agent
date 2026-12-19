/**
 * Garden, il Data Pool locale, e Patch Pro, lo studio dietro.
 * Fino alla 0.20 stava in meccaniche.js.
 */

import {
  APP_PURCHASABLE, MODULE, TYPE, inQueue
} from "./common.js";
import {
  actorForNumber, normalizeNumber, numberOf
} from "./network.js";
import {
  send
} from "./traffic.js";
import {
  markNotice
} from "./time.js";

/**
 * Garden: il Data Pool locale. E' l'unico archivio condiviso su cui scrivono
 * **anche i giocatori**, e per questo i post non ci finiscono dritti — un
 * giocatore non puo' scrivere in un'impostazione di mondo. Passano dalla
 * stessa strada della posta: una busta, e il postino la deposita qui.
 */
const GARDEN_MAX = 120;

/* --- Ziggurat Patch Pro ---------------------------------------------- */

/** Le quattro linguette dello studio. */
export const PATCHPRO_SHEETS = ["drafts", "published", "top", "replies"];

export function draftsPatch(actor) {
  const data = actor.getFlag(MODULE, "patchpro")?.drafts;
  return Array.isArray(data) ? data : [];
}

export function gardenPatch() {
  const data = game.settings.get(MODULE, "gardenPatch");
  return Array.isArray(data?.entries) ? data.entries : [];
}

async function writeGardenPatch(entries) {
  return game.settings.set(MODULE, "gardenPatch",
    { entries: entries.slice(-GARDEN_MAX) });
}

/** Quanti commenti tiene un post: oltre, cadono i piu' vecchi. */
const GARDEN_COMMENTS_MAX = 40;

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
function opGarden(entries, op) {
  if (!Array.isArray(entries) || !op?.action) return null;
  const find = () => entries.find(v => v.id === op.id);
  const puo = (number) => !!op.master || (!!op.number && number === op.number);

  switch (op.action) {
    case "publish": {
      const text = String(op.text ?? "").trim();
      if (!op.id || !text || find()) return null;
      return [...entries, {
        id: op.id,
        author: op.author || "—",
        number: op.number ?? "",
        text,
        when: op.when ?? 0,
        world: op.world ?? null,
        master: !!op.master,
        hearts: [],
        comments: []
      }];
    }

    case "comment": {
      const entry = find();
      const text = String(op.text ?? "").trim();
      if (!entry || !text || !op.idComment) return null;
      const comments = Array.isArray(entry.comments) ? entry.comments : [];
      if (comments.some(c => c.id === op.idComment)) return null;
      const added = [...comments, {
        id: op.idComment,
        author: op.author || "—",
        number: op.number ?? "",
        text,
        when: op.when ?? 0,
        world: op.world ?? null,
        master: !!op.master
      }].slice(-GARDEN_COMMENTS_MAX);
      return entries.map(v => (v.id === entry.id ? { ...v, comments: added } : v));
    }

    case "delete": {
      const entry = find();
      if (!entry || !puo(entry.number)) return null;
      return entries.filter(v => v.id !== entry.id);
    }

    case "deleteComment": {
      const entry = find();
      const comments = Array.isArray(entry?.comments) ? entry.comments : [];
      const comment = comments.find(c => c.id === op.idComment);
      if (!comment || !puo(comment.number)) return null;
      return entries.map(v => (v.id === entry.id
        ? { ...v, comments: comments.filter(c => c.id !== comment.id) }
        : v));
    }

    case "heart": {
      const entry = find();
      if (!entry || !op.number) return null;
      const hearts = Array.isArray(entry.hearts) ? entry.hearts : [];
      const presente = hearts.includes(op.number);
      if (!!op.on === presente) return null;
      const added = op.on ? [...hearts, op.number] : hearts.filter(n => n !== op.number);
      return entries.map(v => (v.id === entry.id ? { ...v, hearts: added } : v));
    }

    default:
      return null;
  }
}

/** Quanti caratteri ha un post, come su un social vero. */
export const GARDEN_CHARS = 280;

/**
 * Il nome di strada scritto come un @handle: minuscole, niente spazi. E'
 * solo il modo di scriverlo — il numero non c'entra e non si mostra.
 */
export function handleSocial(name) {
  const clean = String(name ?? "")
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .toLowerCase().replace(/[^a-z0-9_]+/g, "_").replace(/^_+|_+$/g, "");
  return `@${clean || "anon"}`;
}

/**
 * Il colore dell'avatar, dal nome: lo stesso autore ha sempre lo stesso
 * colore, e un feed di tondi tutti uguali non fa riconoscere nessuno.
 */
export function tintAvatar(name) {
  let h = 0;
  for (const c of String(name ?? "")) h = (h * 31 + c.codePointAt(0)) >>> 0;
  return `hsl(${h % 360} 65% 62%)`;
}

/** Esegue un ordine sulla bacheca. Solo un GM: l'impostazione e' di mondo. */
export function runGarden(op) {
  if (!game.user.isGm) return Promise.resolve(false);
  // In coda: il postino e il master dalla console scrivono sulla stessa
  // bacheca, e un ordine che legge prima che l'altro abbia scritto lo
  // cancellerebbe.
  return inQueue("garden", async () => {
    const added = opGarden(gardenPatch(), op);
    if (!added) return false;
    await writeGardenPatch(added);
    if (op.action === "comment") await notifyAuthorGarden(added, op);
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
async function notifyAuthorGarden(entries, op) {
  const post = entries.find(v => v.id === op.id);
  if (!post || post.master || !post.number) return;
  if (normalizeNumber(post.number) === normalizeNumber(op.number)) return;
  const author = actorForNumber(post.number);
  if (!author) return;
  await markNotice(author, {
    app: "garden", icon: APP_PURCHASABLE.garden.icon, ring: true,
    title: game.i18n.format("CPRX.GardenNoticeComment", { who: op.author || "—" }),
    text: String(op.text ?? "").slice(0, 70)
  });
}

/**
 * Un ordine sulla bacheca da un Agent. Un GM scrive e basta; un giocatore
 * manda una busta di servizio e la esegue il postino — la stessa strada
 * del post, per la stessa ragione.
 */
export async function sendGarden(actor, op) {
  const mio = numberOf(actor);
  if (!mio) return false;
  const order = { ...op, number: mio, master: false };
  if (game.user.isGm) return runGarden(order);

  await send({
    type: TYPE.SERVICE,
    app: "garden",
    title: APP_PURCHASABLE.garden.name,
    from: mio,
    fromActor: actor,
    anonymous: false,
    text: game.i18n.localize("CPRX.AppGardenTitle"),
    garden: order
  });
  return true;
}
