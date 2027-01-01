/**
 * ZPost mail: what has already been read, deleting, replying.
 * Until 0.20 it lived in rete.js.
 */

import {
  MODULE, TYPE
} from "./common.js";
import {
  removeFromThread
} from "./archive.js";
import {
  markForAccount, traffic
} from "./traffic.js";

/* --- ZPost mail: what has already been read ---------------------------- */

/**
 * A mail is read one at a time, not per thread: mail has no threads, and
 * opening the inbox does not mean having read everything in it.
 * That is why the mark is not in `readMarks` (a threshold per thread) but in a
 * list of identifiers, `zpostRead`, pruned at every write to
 * those the archive still has: a mail that dropped beyond `limitThread` does not
 * need to stay marked.
 */
export function mailRead(actor) {
  return new Set(actor?.getFlag(MODULE, "zpostRead") ?? []);
}

/** Incoming mail not opened yet, oldest first. */
export function mailNotRead(actor) {
  if (!actor) return [];
  const read = mailRead(actor);
  return traffic(actor).filter(v =>
    v.type === TYPE.EMAIL && v.fromActor !== actor.id && !read.has(v.idEntry));
}

export async function markMailRead(actor, idEntry) {
  if (!markForAccount(actor) || !idEntry) return;
  const read = mailRead(actor);
  if (read.has(idEntry)) return;
  const lives = new Set(traffic(actor)
    .filter(v => v.type === TYPE.EMAIL)
    .map(v => v.idEntry));
  const stays = [...read].filter(id => lives.has(id));
  stays.push(idEntry);
  await actor.setFlag(MODULE, "zpostRead", stays);
}

/** Removes a single mail from one's own sheet: the other's copy stays. */
export async function deleteMail(actor, idEntry) {
  if (!actor?.isOwner || !idEntry) return;
  await removeFromThread(actor, v => v.idEntry === idEntry);
}

/** «Re: » only once, even after ten replies. */
export function subjectAnswer(subject) {
  const clean = String(subject ?? "").replace(/^\s*((re|r|ri)\s*:\s*)+/i, "").trim();
  return clean ? `Re: ${clean}` : "";
}
