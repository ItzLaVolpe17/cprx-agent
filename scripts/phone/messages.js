/**
 * Messaggi: l'elenco, il filo, i gruppi.
 *
 * Metodi della classe `Agent`: si montano sulla classe in
 * `finestra.js` con `mescola()`, quindi `this` e' la finestra come se
 * fossero scritti dentro. `azioni` sono i metodi statici (i gestori di
 * `data-action`), `metodi` quelli dell'istanza.
 */
import {
  APP, TYPE, now
} from "../common.js";
import {
  assignNumber, actorForNumber, nameForNumber, normalizeNumber, numberOf
} from "../network.js";
import {
  identityForNumber
} from "../npcs.js";
import {
  eRequest, requestsClosed
} from "../bank.js";
import {
  labelHidden, initials, nascondoWith
} from "../hiding.js";
import {
  labelWhen, moment, timeOf, timeWorld
} from "../clock.js";
import {
  keyGroup, eKeyGroup, idGroupFrom
} from "../groups.js";
import {
  removeFromThread
} from "../archive.js";
import {
  conversations, conversationsSms, send, markRead, sendToGroup
} from "../traffic.js";
import {
  identity
} from "../character.js";
import {
  readEntries, writeEntries
} from "../data.js";
import {
  Agent
} from "../phone.js";

export const methods = {

  _contextMessages() {
    // Solo SMS: lo storico delle chiamate sta in Phone, sotto «recenti».
    const onlyNew = this.status.filterMsg === "new";
    const search = (this.status.ricerca ?? "").trim().toLowerCase();

    const list = conversationsSms(this.actor)
      .filter(c => !onlyNew || c.notRead)
      // Si cerca nel nome del filo, non nel numero: un numero coperto non
      // si scrive, e cercarlo lo farebbe emergere da chi resta in elenco.
      .filter(c => !search || (c.name ?? "").toLowerCase().includes(search));

    return {
      viewMessages: true,
      labelApp: game.i18n.localize("CPRX.AppMessages"),
      iconApp: APP.messages.icon,
      empty: list.length === 0,
      // Il campo per il numero nuovo si apre col tasto in fondo, e sta
      // sull'istanza come `_pagina`: entrare in un filo e tornare indietro
      // non deve lasciarlo aperto.
      composer: !!this._composer,
      ricerca: this.status.ricerca ?? "",
      filtersMsg: [
        { key: "all", label: game.i18n.localize("CPRX.FilterAll"), active: !onlyNew },
        { key: "new", label: game.i18n.localize("CPRX.FilterNotRead"), active: onlyNew }
      ],
      conversations: list.map(c => {
        const last = c.entries[c.entries.length - 1];
        const text = (last.text ?? "").slice(0, 60);
        return {
          // `numero` resta il nome del campo che il template usa per
          // instradare: per un gruppo ci va la sua chiave.
          number: c.key,
          group: !!c.group,
          name: c.name,
          initial: initials(c.name),
          // Le iniziali di un numero sono due cifre a caso: chi non e' in
          // rubrica prende la sagoma, non «50».
          withoutName: !c.group && !/\p{L}/u.test(c.name ?? ""),
          notRead: c.notRead,
          // In un gruppo l'anteprima dice anche chi ha parlato, altrimenti
          // sei nel filo di sei persone e non sai chi ti ha scritto.
          preview: c.group && !last.outgoing
            ? `${this._nameFromNumber(last.from, last.fromName)}: ${text}`
            : text,
          outgoing: last.outgoing,
          // L'ora dell'ultima riga sta a destra del nome, come su un
          // telefono: oggi l'orario, prima di oggi la data corta.
          when: labelWhen(last)
        };
      })
    };
  },

  /** Come si chiama, per me, il numero che ha scritto questa riga. */
  _nameFromNumber(number, fallback = "") {
    return nameForNumber(this.actor, number) || fallback || number || "—";
  },

  _contextConversation(key) {
    if (eKeyGroup(key)) return this._contextGroup(key);

    const number = key;
    const conversation = conversations(this.actor).find(c => c.key === number);
    // Il numero libero del master risponde anche se non e' un attore.
    const png = identityForNumber(number);
    const actor = actorForNumber(number) ?? (png ? { name: png.name || png.number } : null);
    const hidden = !!conversation?.hidden;
    const closed = requestsClosed(this.actor);

    return {
      viewConversation: true,
      labelApp: conversation?.name ?? (nameForNumber(this.actor, number) || number),
      iconApp: APP.messages.icon,
      numberOther: number,
      keyThread: number,
      hidden,
      reachable: !!actor,
      inContacts: readEntries(this.actor, "contacts")
        .some(v => v.number && normalizeNumber(v.number) === number),
      empty: !conversation,
      entries: (conversation?.entries ?? []).map(v => ({
        outgoing: v.outgoing,
        call: v.type === TYPE.CALL,
        image: v.type === TYPE.SMS ? (v.image ?? "") : "",
        text: v.type === TYPE.CALL ? this._textCall(v, number, hidden) : v.text,
        ora: timeOf(moment(v)),
        // Una richiesta di soldi ricevuta porta il suo tasto «Paga» finche'
        // e' aperta; chiusa, una riga che lo dice.
        request: !v.outgoing && eRequest(v)
          ? { id: v.idEntry, amount: Math.floor(Number(v.request.amount)), open: !closed.has(v.idEntry) }
          : null
      }))
    };
  },

  /**
   * Il filo di un gruppo. Niente tasto chiama e niente salva-contatto: si
   * chiama una persona, non sei persone, e in rubrica ci va un numero, non
   * un elenco. Ogni bolla porta il nome di chi ha parlato — senza, un filo
   * a sei voci e' illeggibile.
   */
  _contextGroup(key) {
    const conversation = conversations(this.actor).find(c => c.key === key);
    const mio = numberOf(this.actor);
    const members = conversation?.members ?? [];

    return {
      viewConversation: true,
      group: true,
      labelApp: conversation?.name ?? game.i18n.localize("CPRX.GroupTitle"),
      iconApp: "fa-solid fa-users",
      keyThread: key,
      hidden: false,
      reachable: members.some(n => n !== mio && !!actorForNumber(n)),
      empty: !conversation,
      members: members.map(n => ({
        number: n,
        io: n === mio,
        name: n === mio ? game.i18n.localize("CPRX.GroupMe") : this._nameFromNumber(n)
      })),
      membersText: members
        .map(n => (n === mio ? game.i18n.localize("CPRX.GroupMe") : this._nameFromNumber(n)))
        .join(", "),
      howManyMembers: members.length,
      entries: (conversation?.entries ?? []).map(v => ({
        outgoing: v.outgoing,
        call: false,
        sender: v.outgoing ? "" : this._nameFromNumber(v.from, v.fromName),
        image: v.image ?? "",
        text: v.text,
        ora: timeOf(moment(v))
      }))
    };
  },

  /**
   * Il modulo per fare un gruppo. I candidati sono la rubrica: un gruppo si
   * fa con gente che hai in rubrica, e un numero coperto in rubrica non ci
   * puo' stare — quindi il problema di mostrarlo qui non si pone.
   *
   * Chi nasconde il proprio numero verso qualcuno non lo puo' mettere nel
   * gruppo: dentro, il numero si vede. Meglio dirlo prima che scoprirlo
   * dopo averlo mandato.
   */
  _contextNewGroup() {
    const mio = numberOf(this.actor);
    const candidates = readEntries(this.actor, "contacts")
      .filter(v => v.number && normalizeNumber(v.number) !== mio)
      .map(v => ({
        number: normalizeNumber(v.number),
        name: v.name || normalizeNumber(v.number),
        concealed: !!v.concealed
      }))
      .filter(v => !this._hidden(v.number));

    return {
      viewNewGroup: true,
      labelApp: game.i18n.localize("CPRX.GroupNew"),
      iconApp: "fa-solid fa-users",
      candidates: candidates.filter(v => !v.concealed),
      haCandidates: candidates.some(v => !v.concealed),
      // Verso questi il numero lo nascondo: nel gruppo non ci possono stare.
      excluded: candidates.filter(v => v.concealed).map(v => v.name),
      haExcluded: candidates.some(v => v.concealed)
    };
  },

  /**
   * La riga di una chiamata dentro il filo. I capi non si leggono dalla voce
   * accorpata — quella porta il mittente dell'ultimo evento, che spesso sono
   * io — ma dal numero del filo: cosi' con la copertura accesa non ci finisce
   * ne' il nome ne' il numero dell'altro.
   */
  _textCall(entry, number, hidden) {
    const keys = {
      ring: "CPRX.CardCallRing",
      answer: "CPRX.CardCallAnswer",
      declined: "CPRX.CardCallDeclined",
      closed: "CPRX.CardCallClosed",
      missed: "CPRX.CardCallMissed"
    };

    const io = this.actor.name || numberOf(this.actor);
    const other = hidden
      ? labelHidden()
      : (nameForNumber(this.actor, number) || number);

    return game.i18n.format(keys[entry.status] ?? keys.ring, {
      from: entry.outgoing ? io : other,
      to: entry.outgoing ? other : io,
      duration: entry.duration ?? "—"
    });
  },

  /* ---------------------------------------------------------------- */
  /* Rete: messaggi e chiamate                                         */
  /* ---------------------------------------------------------------- */

  /**
   * Controlli comuni a tutto cio' che esce dall'Agent: chi scrive, da quale
   * numero, verso quale numero. Restituisce null e avvisa se qualcosa manca.
   */
  async _route(numberOther) {
    if (!this.canWrite) return null;

    const mio = await assignNumber(this.actor);
    if (!mio) return null;

    const other = normalizeNumber(numberOther);
    if (!other) {
      ui.notifications.warn(game.i18n.localize("CPRX.NumberNotValid"));
      return null;
    }
    if (other === mio) {
      ui.notifications.warn(game.i18n.localize("CPRX.NumberYour"));
      return null;
    }

    // Il numero libero del master non ha una scheda dietro: la sua posta la
    // archivia il postino nell'impostazione di mondo, non su un attore.
    if (identityForNumber(other)) {
      return { mine: mio, other, actorOther: null, toMaster: true };
    }

    const actorOther = actorForNumber(other);
    if (!actorOther) {
      ui.notifications.warn(game.i18n.format("CPRX.NumberNonexistent", { number: other }));
      return null;
    }

    return { mine: mio, other, actorOther };
  },

  /* ---------------------------------------------------------------- */
  /* Gruppi                                                            */
  /* ---------------------------------------------------------------- */

  /**
   * Una busta sola per tutto il gruppo: il postino ne scrive una copia sulla
   * scheda di ognuno. Mandare N buste separate avrebbe fatto N fili, che e'
   * l'altra cosa — quella la fa il master con «manda a ognuno».
   */
  async _writeToGroup(key, text) {
    if (!this.canWrite) return false;

    const conversation = conversations(this.actor).find(c => c.key === key);
    if (!conversation?.group) return false;

    const mio = await assignNumber(this.actor);
    if (!mio) return false;

    return sendToGroup({
      idGroup: conversation.idGroup,
      nameGroup: conversation.nameGroup,
      members: conversation.members,
      text,
      from: mio,
      fromActor: this.actor
    });
  },
};

export const actions = {

  /** Le due pillole sopra l'elenco dei messaggi: tutte, o solo le nuove. */
  _onFilterMsg(event, target) {
    this.status = { ...this.status, filterMsg: target.dataset.filter };
    this._scroll = 0;
    this.render();
  },

  /** Il tasto in fondo ai messaggi: apre e chiude il campo del numero nuovo. */
  _onComposer() {
    this._composer = !this._composer;
    this.render();
  },

  async _onOpenConversation(event, target) {
    const raw = target.dataset.number || "";

    // Un gruppo si indirizza con la sua chiave, che numero non e' e da
    // normalizzare non c'e' niente.
    if (eKeyGroup(raw)) {
      this.status = { app: "messages", edit: null, conversation: raw };
      this._scroll = 0;
      await markRead(this.actor, raw);
      this.render();
      return;
    }

    const digitato = this.element.querySelector('[name="composto"]')?.value;
    const number = normalizeNumber(raw || digitato || "");
    if (!number) {
      ui.notifications.warn(game.i18n.localize("CPRX.NumberNotValid"));
      return;
    }

    this.status = { app: "messages", edit: null, conversation: number };
    this._scroll = 0;
    await markRead(this.actor, number);
    this.render();
  },

  async _onSendSms() {
    const field = this.element.querySelector('[name="text"]');
    const text = (field?.value ?? "").trim();
    if (!text) return;

    if (eKeyGroup(this.status.conversation)) {
      if (!(await this._writeToGroup(this.status.conversation, text))) return;
      field.value = "";
      this.render();
      return;
    }

    const route = await this._route(this.status.conversation);
    if (!route) return;

    field.value = "";
    await send({
      type: TYPE.SMS,
      text,
      from: route.mine,
      to: route.other,
      fromActor: this.actor,
      toActor: route.actorOther,
      toMaster: !!route.toMaster
    });
    this.render();
  },

  _onGroupNew() {
    if (!this.canWrite) return;
    this.status = { app: "messages", edit: null, conversation: null, newGroup: true };
    this._scroll = 0;
    this.render();
  },

  _onGroupCancel() {
    this.status = { app: "messages", edit: null, conversation: null };
    this._scroll = 0;
    this.render();
  },

  /**
   * Crea il gruppo e ci manda dentro la prima riga. Le due cose stanno
   * insieme perche' un gruppo senza messaggi non esiste: non c'e' nessun
   * registro dei gruppi, ci sono le voci che li nominano.
   */
  async _onGroupCreate() {
    if (!this.canWrite) return;

    const name = (this.element.querySelector('[name="groupName"]')?.value ?? "").trim();
    const text = (this.element.querySelector('[name="groupText"]')?.value ?? "").trim();
    if (!text) {
      ui.notifications.warn(game.i18n.localize("CPRX.GroupWithoutText"));
      return;
    }

    const mio = await assignNumber(this.actor);
    if (!mio) return;

    const scelti = [...this.element.querySelectorAll('[name^="groupM-"]')]
      .filter(c => c.checked)
      .map(c => normalizeNumber(c.name.slice("groupM-".length)));

    const loose = (this.element.querySelector('[name="groupNumbers"]')?.value ?? "")
      .split(/[,;\s]+/)
      .map(n => normalizeNumber(n))
      .filter(Boolean);

    const others = [...new Set([...scelti, ...loose])].filter(n => n && n !== mio);
    if (others.length < 2) {
      ui.notifications.warn(game.i18n.localize("CPRX.GroupFewMembers"));
      return;
    }

    // Verso qualcuno di questi nascondo il numero: nel gruppo si vedrebbe.
    const nascosti = others.filter(n => nascondoWith(this.actor, n));
    if (nascosti.length) {
      ui.notifications.warn(game.i18n.localize("CPRX.GroupNothingHidden"));
      return;
    }

    const idGroup = foundry.utils.randomID();
    const done = await sendToGroup({
      idGroup,
      nameGroup: name,
      members: [mio, ...others],
      text,
      from: mio,
      fromActor: this.actor
    });
    if (!done) return;

    this.status = { app: "messages", edit: null, conversation: keyGroup(idGroup) };
    this._scroll = 0;
    this.render();
  },

  /**
   * Uscire da un gruppo e' mandare una riga con l'elenco accorciato: da li'
   * in poi le voci nuove non ti nominano piu' e non ti arrivano. Quelle
   * vecchie restano sulla tua scheda, come in un telefono vero — per
   * toglierle c'e' «cancella chat».
   */
  async _onGroupLeave() {
    if (!this.canWrite) return;

    const key = this.status.conversation;
    const conversation = conversations(this.actor).find(c => c.key === key);
    if (!conversation?.group) return;

    const confirm = await Agent._askConfirm(
      game.i18n.localize("CPRX.GroupLeave"),
      game.i18n.localize("CPRX.GroupLeaveText")
    );
    if (!confirm) return;

    const mio = numberOf(this.actor);
    const left = conversation.members.filter(n => n !== mio);

    await sendToGroup({
      idGroup: conversation.idGroup,
      nameGroup: conversation.nameGroup,
      members: left,
      text: game.i18n.format("CPRX.GroupLeft", { name: identity(this.actor).handle }),
      from: mio,
      fromActor: this.actor
    });

    this._vai("messages");
  },

  async _onSaveContact(event, target) {
    if (!this.canWrite) return;

    const number = normalizeNumber(target.dataset.number);
    if (!number) return;

    // Un numero che non hai mai letto non lo puoi salvare: in rubrica
    // finirebbe scritto per esteso, ed e' esattamente quello che la
    // copertura deve impedire.
    if (this._hidden(number)) {
      ui.notifications.warn(game.i18n.localize("CPRX.ContactHidden"));
      return;
    }

    const entries = readEntries(this.actor, "contacts");
    if (entries.some(v => v.number && normalizeNumber(v.number) === number)) return;

    entries.push({
      id: foundry.utils.randomID(),
      created: now(), world: timeWorld(),
      name: actorForNumber(number)?.name || number,
      number
    });
    await writeEntries(this.actor, "contacts", entries);
    this.render();
  },

  /**
   * Cancella un filo. Sparisce solo dalla propria scheda: la copia dell'altro
   * resta dov'e', come in un telefono vero.
   */
  async _onDeleteChat(event, target) {
    if (!this.canWrite) return;

    const key = target.dataset.number || this.status.conversation;
    if (!key) return;

    const confirm = await Agent._askConfirm(
      game.i18n.localize("CPRX.DeleteChat"),
      game.i18n.localize("CPRX.DeleteChatText")
    );
    if (!confirm) return;

    const idGroup = idGroupFrom(key);
    await removeFromThread(this.actor, (entry) => {
      if (entry.type !== TYPE.SMS && entry.type !== TYPE.CALL) return false;
      if (idGroup) return entry.idGroup === idGroup;
      if (entry.idGroup) return false;
      const other = entry.fromActor === this.actor.id ? entry.to : entry.from;
      return other === key;
    });

    if (this.status.conversation === key) this._vai("messages");
    else this.render();
  },
};
