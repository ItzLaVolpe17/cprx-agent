/**
 * Sending and reading: sending an envelope, reading the traffic, the
 * conversations and the unread ones.
 * Until 0.20 it lived in rete.js.
 */

import {
  MODULE, TYPES_FROM_ARCHIVE, TYPE, now, esc
} from "./common.js";
import {
  listeners, actorForNumber, nameForNumber, normalizeNumber
} from "./network.js";
import {
  identityForNumber, numbersMaster
} from "./npcs.js";
import {
  labelHidden, hideWith, seeInClear, entryPresents
} from "./hiding.js";
import {
  timeWorld
} from "./clock.js";
import {
  keyGroup, membersOf, nameGroupDefault
} from "./groups.js";
import {
  thread
} from "./archive.js";
import {
  cardChat
} from "./cards.js";

/* --- sending and reading --------------------------------------------- */

export async function send(data) {
  const fromActor = data.fromActor ?? null;
  const toActor = data.toActor ?? null;
  const toActors = (Array.isArray(data.toActors) ? data.toActors : []).filter(Boolean);

  const payload = {
    ...data,
    idEntry: foundry.utils.randomID(),
    fromActor: fromActor?.id ?? null,
    toActor: toActor?.id ?? null,
    toActors: toActors.map(a => a.id),
    fromName: data.fromName ?? fromActor?.name ?? (data.fromMaster ? (identityForNumber(data.from)?.name ?? "") : ""),
    toName: data.toName ?? toActor?.name ?? (data.toMaster ? (identityForNumber(data.to)?.name ?? "") : ""),
    // In a group the number is not hidden: joining means showing it to
    // everyone inside, and a `???` among six people
    // would not be hiding, it would be a hole in the member list.
    anonymous: data.idGroup ? false : (data.anonymous ?? hideWith(fromActor, data.to)),
    when: now(), world: timeWorld()
  };

  // The class on the envelope is for the stylesheet: it hides the row in
  // chat without waiting for the hook, so it does not flash even for one frame.
  // The number does not go in the header if it is hidden: the envelope is
  // hidden and lasts an instant, but that instant reaches every client.
  return ChatMessage.create({
    speaker: { alias: payload.anonymous ? "AGENT" : `AGENT ${payload.from ?? ""}`.trim() },
    content: `<div class="cprx-envelope">${cardChat(payload)}</div>`,
    whisper: listeners(fromActor, toActor, ...toActors),
    flags: { [MODULE]: payload }
  });
}

/**
 * A line inside a group: **one envelope** for all the members, and the
 * postman writes a copy of it on each member's sheet.
 *
 * Whoever sends is not necessarily an actor: from the GM's free number the
 * sender is `fromMaster`, and the GM's number among the members becomes
 * `toMaster` — so the postman also archives into the world setting.
 *
 * Returns `false` (and warns) if nobody is left to deliver to.
 */
export async function sendToGroup({
  idGroup, nameGroup = "", members = [], text, image = "",
  from: fromNumber, fromActor = null, fromName = "", fromMaster = false
} = {}) {
  const numbers = [...new Set(members.map(n => normalizeNumber(n)).filter(Boolean))];
  const myNumber = normalizeNumber(fromNumber);
  const recipients = numbers.filter(n => n !== myNumber);

  if (!recipients.length) {
    ui.notifications.warn(game.i18n.localize("CPRX.GroupFewMembers"));
    return false;
  }

  const ofMaster = numbersMaster();
  const actors = [];
  const off = [];
  let toMaster = false;

  for (const number of recipients) {
    if (ofMaster.has(number)) { toMaster = true; continue; }
    const actor = actorForNumber(number);
    if (actor) actors.push(actor);
    else off.push(number);
  }

  if (!actors.length && !toMaster) {
    ui.notifications.warn(game.i18n.format("CPRX.NumberNonexistent",
      { number: off.join(", ") || "—" }));
    return false;
  }

  // A number that is off does not stop the group: the others must
  // receive the message all the same, and whoever writes must know who was left out.
  if (off.length) {
    ui.notifications.warn(game.i18n.format("CPRX.GroupNumbersOff",
      { numbers: off.join(", ") }));
  }

  await send({
    type: TYPE.SMS,
    text,
    image,
    from: myNumber,
    to: null,
    idGroup,
    nameGroup,
    members: numbers,
    fromActor,
    fromName,
    fromMaster,
    toActor: null,
    toActors: actors,
    toMaster
  });
  return true;
}

/**
 * Public card: what the App does at the table is seen by everyone. It is for
 * actions that have an effect on the scene, not for private correspondence.
 */
export async function announce(actor, icon, title, text, rolls = []) {
  return ChatMessage.create({
    speaker: ChatMessage.getSpeaker({ actor: actor }),
    content: `<div class="cprx-card">
      <header class="cprx-card-header">
        <i class="${icon}"></i>
        <span class="cprx-card-title">${esc(title)}</span>
      </header>
      <p class="cprx-card-text">${esc(text)}</p>
    </div>`,
    rolls: rolls
  });
}

/** The envelopes still in storage that touch this Agent. */
export function pending(actor) {
  const id = actor?.id;
  if (!id) return [];

  const entries = [];
  for (const message of game.messages) {
    const f = message.flags?.[MODULE];
    if (!f?.type || !TYPES_FROM_ARCHIVE.has(f.type)) continue;
    const others = Array.isArray(f.toActors) ? f.toActors : [];
    if (f.fromActor !== id && f.toActor !== id && !others.includes(id)) continue;
    entries.push({ ...f, when: f.when ?? message.timestamp });
  }
  return entries;
}

/**
 * All the traffic that touches this Agent, oldest to newest:
 * what is already archived on the sheet plus what is still in storage, without
 * duplicates. So the round works even while no GM is connected.
 */
export function traffic(actor) {
  if (!actor) return [];

  const views = new Set();
  const entries = [];

  for (const entry of [...thread(actor), ...pending(actor)]) {
    if (entry.idEntry) {
      if (views.has(entry.idEntry)) continue;
      views.add(entry.idEntry);
    }
    entries.push(entry);
  }

  return entries.sort((a, b) => a.when - b.when);
}

/**
 * This Agent's threads: one per number, plus one for each group.
 *
 * The key is the other end's number, or `g:<id>` for a group —
 * it is the one that ends up in `status.conversation` and in the `readMarks` map.
 */
export function conversations(actor) {
  const readMarks = actor.getFlag(MODULE, "readMarks") ?? {};
  const groups = new Map();

  for (const entry of traffic(actor)) {
    if (entry.type !== TYPE.SMS && entry.type !== TYPE.CALL) continue;

    const outgoing = entry.fromActor === actor.id;
    const ofGroup = !!entry.idGroup;
    const number = ofGroup ? null : (outgoing ? entry.to : entry.from);
    if (!ofGroup && !number) continue;

    const key = ofGroup ? keyGroup(entry.idGroup) : number;

    const group = groups.get(key)
      ?? { key, number, group: ofGroup, idGroup: entry.idGroup ?? null,
           members: [], nameGroup: "",
           entries: [], last: 0, notRead: 0, presentations: 0, inClear: 0 };

    // The member list and the name are those of the last entry that arrived:
    // whoever joins or leaves does so by writing a new line with the changed list.
    if (ofGroup) {
      const members = membersOf(entry);
      if (members.length) group.members = members;
      if (entry.nameGroup) group.nameGroup = entry.nameGroup;
    }

    // Hiding is counted here, on the raw entries, before calls are
    // merged: a call is made of several messages and the last ones are
    // often mine, so the merged row would say "in clear" even when
    // the caller was a hidden number.
    // A group is not hidden: whoever writes in it shows the number to everyone
    // inside, and the hiding count is not even done here.
    if (!ofGroup && !outgoing && entryPresents(entry)) {
      group.presentations += 1;
      if (!entry.anonymous) group.inClear += 1;
    }

    // A call is made of several messages (ring, answer, hang-up) but
    // in the thread it must stay a single row, the one with the most recent state.
    const previous = entry.type === TYPE.CALL
      ? group.entries.findIndex(v => v.idCall === entry.idCall)
      : -1;

    if (previous >= 0) {
      group.entries[previous] = { ...entry, outgoing: group.entries[previous].outgoing };
    } else {
      group.entries.push({ ...entry, outgoing });
      if (!outgoing && entry.when > (readMarks[key] ?? 0)) group.notRead += 1;
    }

    group.last = Math.max(group.last, entry.when);
    groups.set(key, group);
  }

  for (const group of groups.values()) {
    if (group.group) {
      group.hidden = false;
      group.name = group.nameGroup || nameGroupDefault(group.members);
      group.labelNumber = "";
      continue;
    }

    // Hidden until someone has introduced themselves in clear: one's own answers
    // reveal nothing, a line in clear from the other does.
    group.hidden = group.presentations > 0 && group.inClear === 0 && !seeInClear();
    group.name = group.hidden
      ? labelHidden()
      : (nameForNumber(actor, group.number) || group.number);
    // Hidden means hidden: the number is shown nowhere.
    group.labelNumber = group.hidden ? "" : group.number;
  }
  return [...groups.values()].sort((a, b) => b.last - a.last);
}

/**
 * The threads to show in Messages: those with at least one SMS, and without the
 * call entries.
 *
 * **`conversations()` keeps reading the calls too**, and it is not an
 * oversight: that is where hiding is counted, and an anonymous ring is
 * an introduction in every respect (`entryPresents()`). Removing the
 * calls from that function would open a hidden thread. The filter is here, where
 * things are shown.
 */
export function conversationsSms(actor) {
  return conversations(actor)
    .map(c => ({ ...c, entries: c.entries.filter(v => v.type === TYPE.SMS) }))
    .filter(c => c.entries.length > 0);
}

export function messagesNotRead(actor) {
  return conversationsSms(actor).reduce((total, c) => {
    const readMarks = actor.getFlag(MODULE, "readMarks") ?? {};
    const threshold = readMarks[c.key] ?? 0;
    return total + c.entries.filter(v => !v.outgoing && v.when > threshold).length;
  }, 0);
}

/** `key` is a number, or `g:<id>` for a group. */
/**
 * The «already seen» marks — read marks, opened mail, missed calls looked at,
 * the banner — belong to whoever holds the phone. The GM owns every
 * sheet, and it used to be enough for them to peek into a player's Agent to
 * switch off that player's unread dots. The GM writes them only on Agents that
 * no player owns: their NPCs with a sheet.
 */
export function markForAccount(actor) {
  return !!actor?.isOwner && !(game.user?.isGM && actor.hasPlayerOwner);
}

export async function markRead(actor, key) {
  if (!markForAccount(actor)) return;
  const readMarks = { ...(actor.getFlag(MODULE, "readMarks") ?? {}) };
  readMarks[key] = now();
  await actor.setFlag(MODULE, "readMarks", readMarks);
}
