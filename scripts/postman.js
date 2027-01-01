/**
 * The post office: who delivers, the delivery, the credits and the
 * effects that travel on the envelope, storage.
 * Until 0.20 it lived in rete.js.
 */

import {
  MODULE, TYPES_TO_ARCHIVE, TYPE, credit, now, inQueue
} from "./common.js";
import {
  NOT_WRITE, editDataMaster, cleanIdentity, entryOfIdentity
} from "./npcs.js";
import {
  movements, markMovement
} from "./bank.js";
import {
  timeWorld
} from "./clock.js";
import {
  archive, thread, limitThread
} from "./archive.js";
import {
  turnOnEffect
} from "./effects.js";
import {
  MEDSCAN_LEVELS
} from "./blackchrome.js";
import {
  depositRoach
} from "./roach.js";
import {
  arenaHistory
} from "./arena.js";
import {
  runGarden, gardenPatch
} from "./garden.js";

/* --- l'ufficio postale ----------------------------------------------- */

/**
 * Only one GM acts as postman, always the same: the first connected in order of
 * id. If there is none the mail stays in storage and is delivered
 * when one arrives.
 */
export function amThePostman() {
  const master = game.users.filter(u => u.active && u.isGM).sort((a, b) => a.id.localeCompare(b.id));
  return master[0]?.id === game.user.id;
}

/** The envelopes the postman deleted, after delivering them. */
const DELIVERED = new Set();

/**
 * An envelope deleted by someone else before the postman delivered it.
 *
 * It happens with the GM's «Clear chat», with a module that prunes the chat,
 * with a macro: all things that know nothing about envelopes. That
 * mail used to vanish — a message, a transfer already debited to whoever
 * sent it. The `deleteChatMessage` hook still carries the document with its
 * flags, so the postman delivers it anyway. Credit and effect
 * check whether they are already done, and `archive()` does not write the same
 * entry twice: if the envelope had already gone through nothing changes.
 */
export async function saveEnvelopeDeleted(message) {
  const f = message.flags?.[MODULE];
  if (!f?.type || !amThePostman()) return false;
  if (DELIVERED.delete(message.id)) return false;
  await inQueue("postman", async () => {
    if (f.credit?.target) await applyCredit(f);
    if (f.apply?.target) await applyRemote(f);
    await deliver(message);
  });
  return true;
}

export async function deliver(message) {
  const f = message.flags?.[MODULE];
  if (!f?.type) return;

  // A Garden post has no recipient: it goes on the table's board,
  // which is a world setting and so only the postman writes it.
  if (f.type === TYPE.GARDEN && game.user.isGM) {
    await runGarden({
      action: "publish",
      id: f.idEntry,
      author: f.fromName || f.from || "—",
      number: f.from ?? "",
      text: f.text ?? "",
      when: f.when ?? now(),
      world: f.world ?? timeWorld()
    });
  }

  // The other board orders — comments, deletions, hearts —
  // travel on a service envelope. The number is that of whoever
  // sent it, and `master` holds only if a GM wrote it: from a
  // player's envelope someone else's post cannot be deleted.
  if (game.user.isGM && (f.garden?.action || f.gardenHeart?.id)) {
    const author = message.author ?? message.user;
    const op = f.garden?.action
      ? { ...f.garden }
      // Older envelopes carried only «toggle the heart».
      : {
        action: "heart", id: f.gardenHeart.id,
        on: !(gardenPatch().find(v => v.id === f.gardenHeart.id)?.hearts ?? [])
          .includes(f.gardenHeart.number)
      };
    await runGarden({ ...op, number: f.from ?? op.number, master: !!op.master && !!author?.isGM });
  }

  if (f.type === TYPE.ROACH && game.user.isGM) await depositRoach(f);

  if (TYPES_TO_ARCHIVE.has(f.type)) {
    const entry = { ...f };
    delete entry.apply;
    delete entry.credit;
    // An archived challenge remembers whether whoever signs it really wrote it: that is
    // what `outcomeAuthentic()` checks before burning an Agent.
    // The postman sets the value, never the envelope.
    delete entry.authentic;
    if (f.type === TYPE.CHALLENGE) entry.authentic = writtenBy(message, f.fromActor);

    // In a group there are more than two ends: `toActors` carries all the other
    // recipients, and the copy must be written on each one's sheet.
    const involved = [f.fromActor, f.toActor, ...(Array.isArray(f.toActors) ? f.toActors : [])];
    for (const id of new Set(involved.filter(Boolean))) {
      const actor = game.actors.get(id);
      if (actor) await archive(actor, entry);
    }

    // The ends without a sheet: the GM's NPCs. Their archive is
    // a world setting, so only the postman writes it — who is
    // a GM, the only one who can write there. The copy goes into the archive of every
    // NPC the entry touches, and only there: two NPCs do not read each
    // other's mail.
    if ((f.toMaster || f.fromMaster) && game.user.isGM) {
      const limit = limitThread();
      await editDataMaster((data) => {
        let changed = false;
        data.identity = data.identity.map((master) => {
          if (!entryOfIdentity(entry, master)) return master;
          if (master.thread.some(v => v.idEntry === entry.idEntry)) return master;
          const threadNew = [...master.thread, entry].sort((a, b) => a.when - b.when);
          changed = true;
          return cleanIdentity({
            ...master, thread: threadNew.length > limit ? threadNew.slice(-limit) : threadNew
          });
        });
        return changed ? undefined : NOT_WRITE;
      });
    }
  }

  // An envelope saved after someone had already deleted it (see
  // `saveEnvelopeDeleted()`) is no longer there to delete.
  if (!game.messages.has(message.id)) return;
  DELIVERED.add(message.id);
  try {
    await message.delete();
  } catch (error) {
    DELIVERED.delete(message.id);
    console.warn("cprx-agent | envelope not deletable:", error);
  }
}

/**
 * The credit that travels on the envelope. The log check comes
 * **before** the money: the row carries the envelope's id, so if it is already there
 * the credit has already been made — by whoever was elected when the envelope was
 * born, or by an earlier arrears round — and redoing it would mean
 * paying twice.
 */
export function applyCredit(f) {
  // Queued per beneficiary: the elected client and the postman can be the
  // same client, and two parallel rounds both read a log
  // without the row — the credit went through twice.
  return inQueue(`credit:${f?.credit?.target ?? ""}`, () => applyCreditTime(f));
}

async function applyCreditTime(f) {
  const beneficiary = game.actors.get(f?.credit?.target);
  if (!beneficiary?.isOwner) return false;
  // A credit brings money, it does not take it. Anyone can write the envelope
  // with a macro, and with a negative amount the elected client
  // emptied someone else's account: whoever pays debits themselves, first.
  const amount = Number(f.credit.amount);
  if (!Number.isFinite(amount) || amount <= 0) return false;
  if (movements(beneficiary).some(v => v.id === f.idEntry)) return true;

  try {
    if (!(await credit(beneficiary, f.credit.amount, f.credit.reason ?? ""))) {
      console.warn("cprx-agent | credit not writable on", beneficiary.name);
      return false;
    }
    await markMovement(beneficiary, {
      id: f.idEntry,
      when: f.when ?? now(),
      world: f.world ?? timeWorld(),
      amount: f.credit.amount,
      reason: f.credit.reason ?? "",
      counterpart: f.credit.counterpart ?? ""
    });
    return true;
  } catch (error) {
    console.error("cprx-agent | credit failed:", error);
    return false;
  }
}

/**
 * A flag (and possibly its effect) to write on a sheet the
 * sender does not own: a MedScan consult bought for someone else, for instance.
 * Redoing it is harmless — the flag takes the same value and `turnOnEffect()`
 * replaces whatever it finds — but if the value is already there nothing is
 * touched, so an effect already on does not restart from scratch.
 */
export async function applyRemote(f) {
  const target = game.actors.get(f?.apply?.target);
  if (!target?.isOwner) return false;
  const allowed = remoteAllowed(f.apply);
  if (!allowed) return false;
  try {
    const current = target.getFlag(MODULE, f.apply.flag);
    if (foundry.utils.objectsEqual(current ?? {}, allowed.value)) return true;

    await target.setFlag(MODULE, f.apply.flag, allowed.value);
    await turnOnEffect(target, f.apply.flag, allowed.effect);
    return true;
  } catch (error) {
    console.error("cprx-agent | consequence not applicable:", error);
    return false;
  }
}

/**
 * The only consequences an envelope can write on someone else's sheet.
 * Today there is one: the MedScan consult bought for someone else.
 *
 * `apply` used to write any flag with any value, and switched on
 * an effect with the `changes` the envelope carried: a macro was enough to
 * erase someone else's thread or put a -10 on their sheet. Now
 * the flag name is in a closed list, and flag and effect are rebuilt
 * here from the level — of the envelope only which level and until when are read.
 */
function remoteAllowed(apply) {
  if (apply?.flag !== "medscan") return null;
  const level = apply.value?.level;
  const def = MEDSCAN_LEVELS[level];
  if (!def) return null;
  const time = game.time?.worldTime ?? 0;
  const until = Math.min(Number(apply.value.until) || 0, time + def.hours * 3600);
  return {
    value: { level, until, for: String(apply.value.for ?? ""), free: !!apply.value.free },
    effect: {
      description: game.i18n.localize(def.label),
      seconds: def.hours * 3600,
      changes: def.changes
    }
  };
}

/** Did an owner of that actor really write the envelope? */
function writtenBy(message, idActor) {
  const author = message?.author ?? message?.user;
  const actor = game.actors.get(idActor);
  return !!(author && actor?.testUserPermission(author, "OWNER"));
}

/**
 * A duel outcome burns an Agent, so it is checked that the duel
 * took place. The outcome is sent by the challenged, who rolls it: it must have been written by
 * one of their owners. If they lost, they say so and that is that. If the
 * challenger lost, their **ranked** challenge to the challenged is needed, written
 * by one of their owners — still around as an envelope, or archived by the
 * postman with the `authentic` mark.
 *
 * Without this check a macro with `loser: <id>` was enough to
 * burn anyone's Agent.
 */
export function outcomeAuthentic(message, f) {
  if (!f?.loser || !writtenBy(message, f.fromActor)) return false;
  if (f.loser === f.fromActor) return true;
  if (f.loser !== f.toActor || !f.idChallenge) return false;

  const right = (v) => v?.type === TYPE.CHALLENGE && v.idChallenge === f.idChallenge
    && v.mode === "ranked" && v.fromActor === f.loser && v.toActor === f.fromActor;
  for (const m of game.messages) {
    if (right(m.flags?.[MODULE]) && writtenBy(m, f.loser)) return true;
  }
  return thread(game.actors.get(f.loser)).some(v => right(v) && v.authentic === true);
}

/**
 * The challenger's line in the arena record.
 *
 * Whoever accepts rolls the duel and writes their own line; the
 * challenger's sheet is not theirs, so the result travels on the envelope
 * that closes the challenge. The envelope must be written by an owner of the
 * challenged, and answer a challenge the challenger really sent; the mode
 * is read from that challenge, not from the envelope. The line carries the
 * challenge's id: a second arrival writes nothing.
 */
export function markDuel(message, f) {
  return inQueue(`arena:${f?.toActor ?? ""}`, () => markDuelTime(message, f));
}

async function markDuelTime(message, f) {
  const challenger = game.actors.get(f?.toActor);
  if (!challenger?.isOwner || !f.duel || !f.idChallenge) return false;
  if (!writtenBy(message, f.fromActor)) return false;

  const right = (v) => v?.type === TYPE.CHALLENGE && v.status === "invite"
    && v.idChallenge === f.idChallenge
    && v.fromActor === f.toActor && v.toActor === f.fromActor;
  const challenge = thread(challenger).find(v => right(v) && v.authentic === true)
    ?? game.messages.find(m => right(m.flags?.[MODULE]) && writtenBy(m, f.toActor))?.flags[MODULE];
  if (!challenge) return false;

  const history = arenaHistory(challenger);
  if (history.some(v => v.id === f.idChallenge)) return true;
  await challenger.setFlag(MODULE, "arena", [...history, {
    id: f.idChallenge,
    when: f.when ?? now(), world: f.world ?? timeWorld(),
    mode: challenge.mode === "friendly" ? "friendly" : "ranked",
    opponent: String(f.duel.opponent ?? ""),
    won: f.duel.won === true,
    round: Math.max(0, Math.floor(Number(f.duel.round) || 0))
  }].slice(-40));
  return true;
}

/**
 * The envelopes left in storage while no GM was connected.
 *
 * Credits and effects are applied by whoever is elected **when the envelope is born**. If
 * at that moment there was nobody — no GM and no owner of the
 * beneficiary — the envelope stays here with the consequence on it, and the sender
 * has already paid. `deliver()` removes it from the archived copy, so it must be
 * applied now or it never will be: that is how money used to vanish.
 */
export async function deliverArrears() {
  if (!amThePostman()) return 0;

  // In the same queue as new envelopes: a GM who connects while one
  // arrives must not deliver it twice in parallel.
  const pending = game.messages.filter(m => m.flags?.[MODULE]?.type);
  for (const message of pending) {
    await inQueue("postman", async () => {
      if (!game.messages.has(message.id)) return;
      const f = message.flags[MODULE];
      if (f.credit?.target) await applyCredit(f);
      if (f.apply?.target) await applyRemote(f);
      if (f.duel) await markDuel(message, f);
      await deliver(message);
    });
  }

  if (pending.length) console.log(`cprx-agent | delivered ${pending.length} envelopes`);
  return pending.length;
}
