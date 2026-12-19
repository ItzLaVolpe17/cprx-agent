/**
 * L'ufficio postale: chi consegna, la consegna, gli accrediti e gli
 * effetti che viaggiano sulla busta, la giacenza.
 * Fino alla 0.20 stava in rete.js.
 */

import {
  MODULE, TYPES_FROM_ARCHIVE, TYPE, credit, now, inQueue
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
  runGarden, gardenPatch
} from "./garden.js";

/* --- l'ufficio postale ----------------------------------------------- */

/**
 * Un GM solo fa il postino, sempre lo stesso: il primo collegato in ordine di
 * id. Se non ce n'e' nessuno la posta resta in giacenza e viene consegnata
 * quando ne arriva uno.
 */
export function amThePostman() {
  const master = game.users.filter(u => u.active && u.isGm).sort((a, b) => a.id.localeCompare(b.id));
  return master[0]?.id === game.user.id;
}

/** Le buste che ha cancellato il postino, dopo averle consegnate. */
const CONSEGNATE = new Set();

/**
 * Una busta cancellata da qualcun altro prima che il postino la consegnasse.
 *
 * Succede con «Svuota chat» del master, con un modulo che pota la chat,
 * con una macro: tutte cose che non sanno niente delle buste. Prima quella
 * posta spariva — un messaggio, un bonifico gia' addebitato a chi lo
 * mandava. L'hook `deleteChatMessage` porta ancora il documento con i suoi
 * flag, quindi il postino la consegna lo stesso. Accredito ed effetto
 * guardano se sono gia' fatti, e `archivia()` non scrive due volte la
 * stessa voce: se la busta era gia' passata non cambia niente.
 */
export async function saveEnvelopeDeleted(message) {
  const f = message.flags?.[MODULE];
  if (!f?.type || !amThePostman()) return false;
  if (CONSEGNATE.delete(message.id)) return false;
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

  // Un post di Garden non ha un destinatario: va sulla bacheca del tavolo,
  // che e' un'impostazione di mondo e quindi la scrive solo il postino.
  if (f.type === TYPE.GARDEN && game.user.isGm) {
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

  // Gli altri ordini sulla bacheca — commenti, cancellazioni, cuori —
  // viaggiano su una busta di servizio. Il numero e' quello di chi l'ha
  // mandata, e `master` vale solo se a scriverla e' stato un GM: dalla
  // busta di un giocatore non si cancella il post di un altro.
  if (game.user.isGm && (f.garden?.action || f.gardenHeart?.id)) {
    const author = message.author ?? message.user;
    const op = f.garden?.action
      ? { ...f.garden }
      // Le buste di prima portavano solo «inverti il cuore».
      : {
        action: "heart", id: f.gardenHeart.id,
        on: !(gardenPatch().find(v => v.id === f.gardenHeart.id)?.hearts ?? [])
          .includes(f.gardenHeart.number)
      };
    await runGarden({ ...op, number: f.from ?? op.number, master: !!op.master && !!author?.isGm });
  }

  if (f.type === TYPE.ROACH && game.user.isGm) await depositRoach(f);

  if (TYPES_FROM_ARCHIVE.has(f.type)) {
    const entry = { ...f };
    delete entry.apply;
    delete entry.credit;
    // Una sfida archiviata ricorda se l'ha scritta davvero chi la firma: e'
    // quello che `esitoAutentico()` controlla prima di bruciare un Agent.
    // Il valore lo mette il postino, mai la busta.
    delete entry.autentica;
    if (f.type === TYPE.CHALLENGE) entry.autentica = labelFrom(message, f.fromActor);

    // In un gruppo i capi sono piu' di due: `aAttori` porta tutti gli altri
    // destinatari, e la copia va scritta sulla scheda di ognuno.
    const coinvolti = [f.fromActor, f.toActor, ...(Array.isArray(f.toActors) ? f.toActors : [])];
    for (const id of new Set(coinvolti.filter(Boolean))) {
      const actor = game.actors.get(id);
      if (actor) await archive(actor, entry);
    }

    // I capi senza scheda: i PNG del master. Il loro archivio e'
    // un'impostazione di mondo, quindi lo scrive solo il postino — che e'
    // un GM, l'unico che possa scriverci. La copia va nell'archivio di ogni
    // PNG che la voce tocca, e solo in quello: due PNG non si leggono la
    // posta a vicenda.
    if ((f.toMaster || f.fromMaster) && game.user.isGm) {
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

  // Una busta salvata dopo che qualcuno l'aveva gia' cancellata (vedi
  // `salvaBustaCancellata()`) non c'e' piu' da cancellare.
  if (!game.messages.has(message.id)) return;
  CONSEGNATE.add(message.id);
  try {
    await message.delete();
  } catch (error) {
    CONSEGNATE.delete(message.id);
    console.warn("cprx-agent | busta non cancellabile:", error);
  }
}

/**
 * L'accredito che viaggia sulla busta. Il controllo sul registro viene
 * **prima** dei soldi: la riga porta l'id della busta, quindi se c'e' gia'
 * l'accredito e' gia' stato fatto — da chi era eletto quando la busta e'
 * nata, o da un giro di arretrati precedente — e rifarlo vorrebbe dire
 * pagare due volte.
 */
export function applyCredit(f) {
  // In coda per beneficiario: l'eletto e il postino possono essere lo
  // stesso client, e due giri paralleli leggevano tutti e due un registro
  // senza la riga — l'accredito passava due volte.
  return inQueue(`credit:${f?.credit?.target ?? ""}`, () => applyCreditTime(f));
}

async function applyCreditTime(f) {
  const beneficiary = game.actors.get(f?.credit?.target);
  if (!beneficiary?.isOwner) return false;
  // Un accredito porta soldi, non li toglie. La busta la puo' scrivere
  // chiunque con una macro, e con un importo negativo il client eletto
  // svuotava il conto di un altro: chi paga si addebita da solo, prima.
  const amount = Number(f.credit.amount);
  if (!Number.isFinite(amount) || amount <= 0) return false;
  if (movements(beneficiary).some(v => v.id === f.idEntry)) return true;

  try {
    if (!(await credit(beneficiary, f.credit.amount, f.credit.reason ?? ""))) {
      console.warn("cprx-agent | accredito non scrivibile su", beneficiary.name);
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
    console.error("cprx-agent | accredito fallito:", error);
    return false;
  }
}

/**
 * Un flag (ed eventualmente il suo effetto) da scrivere su una scheda che il
 * mittente non possiede: un consulto MedScan comprato per un altro, per dire.
 * Rifarla e' innocuo — il flag prende lo stesso valore e `accendiEffetto()`
 * sostituisce quello che trova — ma se il valore c'e' gia' non si tocca
 * niente, cosi' un effetto gia' acceso non riparte da capo.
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
    console.error("cprx-agent | conseguenza non applicabile:", error);
    return false;
  }
}

/**
 * Le sole conseguenze che una busta puo' scrivere sulla scheda di un altro.
 * Oggi e' una: il consulto MedScan comprato per qualcun altro.
 *
 * Prima `applica` scriveva qualunque flag con qualunque valore, e accendeva
 * un effetto coi `changes` che portava la busta: una macro bastava a
 * cancellare il filo di un altro o a mettergli un -10 sulla scheda. Adesso
 * il nome del flag e' in un elenco chiuso, e flag ed effetto si ricostruiscono
 * qui dal livello — della busta si legge solo quale livello e fino a quando.
 */
function remoteAllowed(apply) {
  if (apply?.flag !== "medscan") return null;
  const level = apply.value?.level;
  const def = MEDSCAN_LEVELS[level];
  if (!def) return null;
  const ora = game.time?.worldTime ?? 0;
  const until = Math.min(Number(apply.value.until) || 0, ora + def.hours * 3600);
  return {
    value: { level, until, for: String(apply.value.for ?? ""), free: !!apply.value.free },
    effect: {
      description: game.i18n.localize(def.label),
      seconds: def.hours * 3600,
      changes: def.changes
    }
  };
}

/** La busta l'ha scritta davvero un proprietario di quell'attore? */
function labelFrom(message, idActor) {
  const author = message?.author ?? message?.user;
  const actor = game.actors.get(idActor);
  return !!(author && actor?.testUserPermission(author, "OWNER"));
}

/**
 * Un esito di duello brucia un Agent, quindi si controlla che il duello ci
 * sia stato. L'esito lo manda lo sfidato, che lo tira: deve averlo scritto
 * un suo proprietario. Se ha perso lui, lo dice lui e basta. Se ha perso lo
 * sfidante, serve la sua sfida **classificata** a quello sfidato, scritta
 * da un suo proprietario — ancora in giro come busta, o archiviata dal
 * postino col segno `autentica`.
 *
 * Senza questo controllo bastava una macro con `perdente: <id>` per
 * bruciare l'Agent di chiunque.
 */
export function outcomeAuthentic(message, f) {
  if (!f?.loser || !labelFrom(message, f.fromActor)) return false;
  if (f.loser === f.fromActor) return true;
  if (f.loser !== f.toActor || !f.idChallenge) return false;

  const right = (v) => v?.type === TYPE.CHALLENGE && v.idChallenge === f.idChallenge
    && v.mode === "ranked" && v.fromActor === f.loser && v.toActor === f.fromActor;
  for (const m of game.messages) {
    if (right(m.flags?.[MODULE]) && labelFrom(m, f.loser)) return true;
  }
  return thread(game.actors.get(f.loser)).some(v => right(v) && v.autentica === true);
}

/**
 * Le buste rimaste in giacenza mentre non c'era nessun GM collegato.
 *
 * Accrediti ed effetti li applica chi e' eletto **quando la busta nasce**. Se
 * in quel momento non c'era nessuno — nessun GM e nessun proprietario del
 * beneficiario — la busta resta qui con la conseguenza addosso, e il mittente
 * ha gia' pagato. `consegna()` la toglie dalla copia archiviata, quindi va
 * applicata adesso o non lo sara' mai: i soldi sparivano cosi'.
 */
export async function deliverArrears() {
  if (!amThePostman()) return 0;

  // Nella stessa coda delle buste nuove: un GM che si collega mentre ne
  // arriva una non deve consegnarla due volte in parallelo.
  const pending = game.messages.filter(m => m.flags?.[MODULE]?.type);
  for (const message of pending) {
    await inQueue("postman", async () => {
      if (!game.messages.has(message.id)) return;
      const f = message.flags[MODULE];
      if (f.credit?.target) await applyCredit(f);
      if (f.apply?.target) await applyRemote(f);
      await deliver(message);
    });
  }

  if (pending.length) console.log(`cprx-agent | consegnate ${pending.length} buste`);
  return pending.length;
}
