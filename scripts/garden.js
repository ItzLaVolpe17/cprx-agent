/**
 * Garden, the local Data Pool, and Patch Pro, the studio behind it.
 * Until 0.20 it lived in meccaniche.js.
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
 * Garden: the local Data Pool. It is the only shared archive that **players
 * write to as well**, and that is why posts do not land in it directly — a
 * player cannot write a world setting. They take the same road as the
 * mail: an envelope, and the postman drops it here.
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

/** How many comments a post keeps: beyond that, the oldest drop. */
const GARDEN_COMMENTS_MAX = 40;

/**
 * Everything that changes the board goes through here: posting, commenting,
 * deleting, the heart. It is a pure function — it takes the entries and an
 * order, returns the new entries, or `null` if nothing changes — and only
 * those who can write the world setting call it: the postman for the
 * players' envelopes, the GM directly from the console.
 *
 * The permission lives here and not in the buttons, because the envelope
 * can be reached from a macro too: a player deletes **only what carries
 * their number**, the GM (`master: true`, which `deliver()` grants only to
 * an envelope written by a GM) deletes everything.
 *
 * Every order is idempotent — redoing it changes nothing — because an
 * envelope in storage can go through twice: from the postman who finds it
 * on arrival and from the hook. That is why the heart carries the wanted
 * state (`on`) and not «toggle».
 */
function opGarden(entries, op) {
  if (!Array.isArray(entries) || !op?.action) return null;
  const find = () => entries.find(v => v.id === op.id);
  const mayTouch = (number) => !!op.master || (!!op.number && number === op.number);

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
      if (!entry || !mayTouch(entry.number)) return null;
      return entries.filter(v => v.id !== entry.id);
    }

    case "deleteComment": {
      const entry = find();
      const comments = Array.isArray(entry?.comments) ? entry.comments : [];
      const comment = comments.find(c => c.id === op.idComment);
      if (!comment || !mayTouch(comment.number)) return null;
      return entries.map(v => (v.id === entry.id
        ? { ...v, comments: comments.filter(c => c.id !== comment.id) }
        : v));
    }

    case "heart": {
      const entry = find();
      if (!entry || !op.number) return null;
      const hearts = Array.isArray(entry.hearts) ? entry.hearts : [];
      const present = hearts.includes(op.number);
      if (!!op.on === present) return null;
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
 * The street name written as an @handle: lower case, no spaces. It is
 * only the way of writing it — the number has nothing to do with it and is
 * not shown.
 */
export function handleSocial(name) {
  const clean = String(name ?? "")
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .toLowerCase().replace(/[^a-z0-9_]+/g, "_").replace(/^_+|_+$/g, "");
  return `@${clean || "anon"}`;
}

/**
 * The avatar color, from the name: the same author always has the same
 * color, and a feed of identical circles lets nobody recognise anyone.
 */
export function tintAvatar(name) {
  let h = 0;
  for (const c of String(name ?? "")) h = (h * 31 + c.codePointAt(0)) >>> 0;
  return `hsl(${h % 360} 65% 62%)`;
}

/** Runs an order on the board. GM only: the setting is a world one. */
export function runGarden(op) {
  if (!game.user.isGM) return Promise.resolve(false);
  // Queued: the postman and the GM from the console write to the same
  // board, and an order that reads before the other has written would
  // erase it.
  return inQueue("garden", async () => {
    const added = opGarden(gardenPatch(), op);
    if (!added) return false;
    await writeGardenPatch(added);
    if (op.action === "comment") await notifyAuthorGarden(added, op);
    return true;
  });
}

/**
 * Whoever wrote a post learns when someone replies: a notice on their
 * sheet, which rings. It is written by whoever just ran the order — a GM,
 * the postman or the GM from the console — and a GM owns every sheet.
 * It goes through only when `opGarden()` changed something: a comment run
 * twice from storage does not notify twice. Nobody is notified for
 * commenting on their own post, nor the GM for posts signed by the GM:
 * those show in the console.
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
 * An order on the board from an Agent. A GM simply writes; a player sends
 * a service envelope and the postman runs it — the same road as the post,
 * for the same reason.
 */
export async function sendGarden(actor, op) {
  const myNumber = numberOf(actor);
  if (!myNumber) return false;
  const order = { ...op, number: myNumber, master: false };
  if (game.user.isGM) return runGarden(order);

  await send({
    type: TYPE.SERVICE,
    app: "garden",
    title: APP_PURCHASABLE.garden.name,
    from: myNumber,
    fromActor: actor,
    anonymous: false,
    text: game.i18n.localize("CPRX.AppGardenTitle"),
    garden: order
  });
  return true;
}
