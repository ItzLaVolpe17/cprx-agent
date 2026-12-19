/**
 * Invio e lettura: spedire una busta, leggere il traffico, le
 * conversazioni e i non letti.
 * Fino alla 0.20 stava in rete.js.
 */

import {
  MODULE, TYPES_FROM_ARCHIVE, TYPE, now, esc
} from "./common.js";
import {
  ascoltatori, actorForNumber, nameForNumber, normalizeNumber
} from "./network.js";
import {
  identityForNumber, numbersMaster
} from "./npcs.js";
import {
  labelHidden, nascondoWith, seeInLight, entryPresenta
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

/* --- invio e lettura ------------------------------------------------- */

export async function send(data) {
  const fromActor = data.fromActor ?? null;
  const toActor = data.toActor ?? null;
  const toActors = (Array.isArray(data.toActors) ? data.toActors : []).filter(Boolean);

  const carico = {
    ...data,
    idEntry: foundry.utils.randomID(),
    fromActor: fromActor?.id ?? null,
    toActor: toActor?.id ?? null,
    toActors: toActors.map(a => a.id),
    fromName: data.fromName ?? fromActor?.name ?? (data.fromMaster ? (identityForNumber(data.from)?.name ?? "") : ""),
    toName: data.toName ?? toActor?.name ?? (data.toMaster ? (identityForNumber(data.to)?.name ?? "") : ""),
    // In un gruppo il numero non si copre: entrarci vuol dire mostrarlo a
    // tutti quelli che ci sono dentro, e un `???` in mezzo a sei persone
    // non sarebbe copertura, sarebbe un buco nell'elenco dei membri.
    anonymous: data.idGroup ? false : (data.anonymous ?? nascondoWith(fromActor, data.to)),
    when: now(), world: timeWorld()
  };

  // La classe sulla busta serve al foglio di stile: nasconde la riga in
  // chat senza aspettare l'hook, cosi' non lampeggia nemmeno per un frame.
  // Nell'intestazione il numero non ci va se e' coperto: la busta e'
  // nascosta e dura un istante, ma quell'istante arriva a tutti i client.
  return ChatMessage.create({
    speaker: { alias: carico.anonymous ? "AGENT" : `AGENT ${carico.from ?? ""}`.trim() },
    content: `<div class="cprx-envelope">${cardChat(carico)}</div>`,
    whisper: ascoltatori(fromActor, toActor, ...toActors),
    flags: { [MODULE]: carico }
  });
}

/**
 * Una riga dentro un gruppo: **una busta sola** per tutti i membri, e il
 * postino ne scrive una copia sulla scheda di ognuno.
 *
 * Chi manda non e' per forza un attore: dal numero libero del master il
 * mittente e' `daMaster`, e il numero del master fra i membri diventa
 * `aMaster` — cosi' il postino archivia anche nell'impostazione di mondo.
 *
 * Torna `false` (e avvisa) se non e' rimasto nessuno a cui consegnare.
 */
export async function sendToGroup({
  idGroup, nameGroup = "", members = [], text, image = "",
  from: da, fromActor = null, fromName = "", fromMaster = false
} = {}) {
  const numbers = [...new Set(members.map(n => normalizeNumber(n)).filter(Boolean))];
  const mio = normalizeNumber(da);
  const recipients = numbers.filter(n => n !== mio);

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

  // Un numero spento non ferma il gruppo: gli altri il messaggio lo devono
  // ricevere lo stesso, e chi scrive deve sapere chi e' rimasto fuori.
  if (off.length) {
    ui.notifications.warn(game.i18n.format("CPRX.GroupNumbersOff",
      { numbers: off.join(", ") }));
  }

  await send({
    type: TYPE.SMS,
    text,
    image,
    from: mio,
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
 * Carta pubblica: quello che l'App fa al tavolo lo vedono tutti. Serve per le
 * azioni che hanno un effetto sulla scena, non per la corrispondenza privata.
 */
export async function announce(actor, icon, title, text, tiri = []) {
  return ChatMessage.create({
    speaker: ChatMessage.getSpeaker({ actor: actor }),
    content: `<div class="cprx-card">
      <header class="cprx-card-header">
        <i class="${icon}"></i>
        <span class="cprx-card-title">${esc(title)}</span>
      </header>
      <p class="cprx-card-text">${esc(text)}</p>
    </div>`,
    rolls: tiri
  });
}

/** Le buste ancora in giacenza che toccano questo Agent. */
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
 * Tutto il traffico che tocca questo Agent, dal piu' vecchio al piu' nuovo:
 * quello gia' archiviato sulla scheda piu' quello ancora in giacenza, senza
 * doppioni. Cosi' il giro funziona anche mentre nessun GM e' collegato.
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
 * I fili di questo Agent: uno per numero, piu' uno per ogni gruppo.
 *
 * La chiave e' il numero dell'altro capo, oppure `g:<id>` per un gruppo —
 * e' quella che finisce in `stato.conversazione` e nella mappa `letti`.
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
           entries: [], last: 0, notRead: 0, presentazioni: 0, inLight: 0 };

    // L'elenco dei membri e il nome sono quelli dell'ultima voce arrivata:
    // chi entra o esce lo fa scrivendo una riga nuova con l'elenco cambiato.
    if (ofGroup) {
      const members = membersOf(entry);
      if (members.length) group.members = members;
      if (entry.nameGroup) group.nameGroup = entry.nameGroup;
    }

    // La copertura si conta qui, sulle voci grezze, prima che le chiamate si
    // accorpino: una chiamata e' fatta di piu' messaggi e gli ultimi sono
    // spesso miei, quindi la riga accorpata direbbe "in chiaro" anche quando
    // a chiamare era un numero coperto.
    // Un gruppo non si copre: chi ci scrive dentro mostra il numero a tutti
    // quelli che ci sono, e il conto della copertura qui non si fa nemmeno.
    if (!ofGroup && !outgoing && entryPresenta(entry)) {
      group.presentazioni += 1;
      if (!entry.anonymous) group.inLight += 1;
    }

    // Una chiamata e' fatta di piu' messaggi (squillo, risposta, chiusura) ma
    // nel filo deve restare una riga sola, quella con lo stato piu' recente.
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

    // Coperto finche' nessuno si e' presentato in chiaro: le proprie risposte
    // non scoprono niente, una riga in chiaro dell'altro si'.
    group.hidden = group.presentazioni > 0 && group.inLight === 0 && !seeInLight();
    group.name = group.hidden
      ? labelHidden()
      : (nameForNumber(actor, group.number) || group.number);
    // Coperto vuol dire coperto: il numero non si mostra da nessuna parte.
    group.labelNumber = group.hidden ? "" : group.number;
  }
  return [...groups.values()].sort((a, b) => b.last - a.last);
}

/**
 * I fili da mostrare in Messaggi: quelli con almeno un SMS, e senza le voci
 * delle chiamate.
 *
 * **`conversazioni()` continua a leggere anche le chiamate**, e non e' una
 * dimenticanza: e' li' che si conta la copertura, e uno squillo anonimo e'
 * una presentazione a tutti gli effetti (`vocePresenta()`). Togliere le
 * chiamate da quella funzione aprirebbe un filo coperto. Si filtra qui, dove
 * si mostra.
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

/** `chiave` e' un numero, oppure `g:<id>` per un gruppo. */
/**
 * I segni di «gia' visto» — letti, mail aperte, chiamate perse guardate,
 * la striscia — sono di chi ha il telefono in mano. Il GM possiede ogni
 * scheda, e prima bastava che curiosasse nell'Agent di un giocatore per
 * spegnergli i pallini del non letto. Il GM li scrive solo sugli Agent che
 * nessun giocatore possiede: i suoi PNG con una scheda.
 */
export function markForAccount(actor) {
  return !!actor?.isOwner && !(game.user?.isGm && actor.hasPlayerOwner);
}

export async function markRead(actor, key) {
  if (!markForAccount(actor)) return;
  const readMarks = { ...(actor.getFlag(MODULE, "readMarks") ?? {}) };
  readMarks[key] = now();
  await actor.setFlag(MODULE, "readMarks", readMarks);
}
