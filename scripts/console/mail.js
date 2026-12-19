/**
 * La posta del master: numero libero, PNG, fili, mail, invii a piu' persone.
 *
 * Metodi della classe `AgentMaster`: si montano sulla classe in
 * `master.js` con `mescola()`, quindi `this` e' la finestra come se
 * fossero scritti dentro. `azioni` sono i metodi statici (i gestori di
 * `data-action`), `metodi` quelli dell'istanza.
 */
import {
  TYPE, now
} from "../common.js";
import {
  actorForNumber, listPlayers, normalizeNumber, numberOf
} from "../network.js";
import {
  addIdentityMaster, activeIdentityMaster, removeIdentityMaster,
  identityMaster, identityMasterAll, numbersMaster, numberMasterFree,
  numberMasterProposed, writeIdentityMaster
} from "../npcs.js";
import {
  eRequest
} from "../bank.js";
import {
  initials
} from "../hiding.js";
import {
  labelWhen, moment, momentText
} from "../clock.js";
import {
  keyGroup, eKeyGroup, idGroupFrom, membersOf, nameGroupDefault
} from "../groups.js";
import {
  send, sendToGroup
} from "../traffic.js";
import {
  subjectAnswer
} from "../zpost.js";
import {
  callMaster, durationFrom, newMaster, sendCall, trafficMaster
} from "../calls.js";
import {
  identity
} from "../character.js";
import {
  AgentMaster
} from "../console.js";

export const methods = {

  /**
   * La posta del numero libero, rifatta perche' non si capiva. Prima era
   * una colonna sola con dentro tutto insieme — identita', elenco, filo,
   * spunte, campo, tre modi di mandare — e quale di quelle cose fosse
   * attiva dipendeva da uno stato che sullo schermo non si vedeva.
   *
   * Adesso le schermate sono tre, una alla volta, come su un telefono:
   *
   * | `postaVista` | cosa c'e' |
   * |---|---|
   * | `elenco` (di serie) | le conversazioni, e il tasto «Nuovo messaggio» |
   * | un filo aperto (`conversazione`) | le bolle e la risposta, nient'altro |
   * | `nuovo` | a chi, come lo ricevono, cosa |
   *
   * «Come lo ricevono» e' una tendina che dice per esteso le due cose —
   * ognuno in privato, oppure tutti in una chat di gruppo — e compare solo
   * quando i destinatari sono piu' di uno: prima erano due tasti uno
   * accanto all'altro, e nessuno sapeva quale premere.
   */
  _contextInbox() {
    const master = identityMaster();
    const myNumber = normalizeNumber(master.number);
    const threads = new Map();

    for (const entry of trafficMaster()) {
      if (entry.type !== TYPE.SMS && entry.type !== TYPE.CALL) continue;
      const outgoing = normalizeNumber(entry.from) === myNumber;
      const ofGroup = !!entry.idGroup;
      const number = ofGroup ? null : (outgoing ? entry.to : entry.from);
      if (!ofGroup && !number) continue;

      const key = ofGroup ? keyGroup(entry.idGroup) : number;
      const thread = threads.get(key)
        ?? { key, number, group: ofGroup, members: [], nameGroup: "", entries: [], last: 0, notRead: 0 };

      if (ofGroup) {
        const members = membersOf(entry);
        if (members.length) thread.members = members;
        if (entry.nameGroup) thread.nameGroup = entry.nameGroup;
      }

      // Di una telefonata resta una riga sola: lo squillo. Le altre voci
      // della catena — risposta, chiusura — sono contabilita'.
      if (entry.type === TYPE.CALL && entry.status !== "ring") continue;

      thread.entries.push({ ...entry, outgoing });
      thread.last = Math.max(thread.last, entry.when);
      if (!outgoing && entry.type === TYPE.SMS && entry.when > (master.readMarks[key] ?? 0)) thread.notRead += 1;
      threads.set(key, thread);
    }

    const nameThread = (f) => f.group
      ? (f.nameGroup || nameGroupDefault(f.members))
      : (actorForNumber(f.number)?.name || f.number);

    const textEntry = (v) => {
      if (v.type === TYPE.CALL) {
        return game.i18n.localize(v.outgoing ? "CPRX.MasterCallDone" : "CPRX.MasterCallReceived");
      }
      return v.text || (v.image ? game.i18n.localize("CPRX.ImagePreview") : "");
    };

    const list = [...threads.values()]
      .filter(f => f.entries.length)
      .sort((a, b) => b.last - a.last)
      .map(f => {
        const last = f.entries[f.entries.length - 1];
        const name = nameThread(f);
        return {
          key: f.key,
          group: f.group,
          name,
          initial: initials(name),
          preview: (last.outgoing ? `${game.i18n.localize("CPRX.MasterYou")}: ` : "")
            + textEntry(last).slice(0, 70),
          when: labelWhen(last),
          new: f.notRead > 0
        };
      });

    const recipients = listPlayers()
      .filter(a => numberOf(a))
      .map(a => ({ number: numberOf(a), name: identity(a).handle }));

    const key = this.status.conversation;
    const open = key ? threads.get(key) : null;
    const view = key ? "thread" : (this.status.mailView === "new" ? "new" : "list");

    const threadName = open ? nameThread(open)
      : (eKeyGroup(key) ? "" : (actorForNumber(key)?.name || key || ""));

    return {
      viewMasterMail: true,
      ...this._contextMail(master, myNumber),
      name: master.name,
      number: master.number,
      configured: !!master.number,
      ...this._contextNpc(master),
      image: this.status.image ?? "",
      recipients,
      haRecipients: recipients.length > 0,
      smsNew: list.filter(f => f.new).length,

      mailListView: view === "list",
      mailComposeView: view === "new",
      mailThread: view === "thread",

      threads: list,
      haThreads: list.length > 0,

      // Il filo aperto, anche quando non ha ancora righe archiviate: subito
      // dopo il primo messaggio la copia arriva quando la deposita il
      // postino, e nel frattempo la schermata deve gia' essere quella della
      // conversazione, non tornare al modulo vuoto.
      conversation: view === "thread" ? {
        key,
        group: eKeyGroup(key),
        name: threadName || key,
        number: eKeyGroup(key) ? "" : key,
        // Si chiama una persona, non sei: in un gruppo il tasto non c'e'.
        callable: !eKeyGroup(key) && !!actorForNumber(key),
        membersText: open?.group
          ? open.members
              .map(n => (n === myNumber
                ? master.name || game.i18n.localize("CPRX.GroupMe")
                : (actorForNumber(n)?.name || n)))
              .join(", ")
          : "",
        entries: (open?.entries ?? []).map(v => ({
          outgoing: v.outgoing,
          call: v.type === TYPE.CALL,
          sender: open.group && !v.outgoing
            ? (actorForNumber(v.from)?.name || v.fromName || v.from)
            : "",
          text: textEntry(v),
          image: v.type === TYPE.SMS ? (v.image ?? "") : "",
          ora: labelWhen(v),
          // Una richiesta di soldi al numero libero: Paga e Rifiuta finche'
          // e' aperta, poi una riga che lo dice.
          request: !v.outgoing && eRequest(v)
            ? { id: v.idEntry, amount: Math.floor(Number(v.request.amount)),
                open: !master.requestsClosed.includes(v.idEntry) }
            : null
        })),
        empty: !open?.entries.length
      } : null
    };
  },

  /**
   * I PNG del master: chi parla dalla console. Una fila di pillole — una
   * per PNG, col pallino se gli e' arrivato qualcosa — e il modulo per
   * crearne uno o cambiarne nome e numero. Senza PNG il modulo e' l'unica
   * cosa sulla scheda: non c'e' niente da cui scrivere.
   */
  _contextNpc(master) {
    const all = identityMasterAll();
    const mode = !all.length ? "new" : (this.status.identityForm ?? null);
    const ring = callMaster();
    return {
      pngs: all.map(i => ({
        id: i.id,
        name: i.name || i.number || "—",
        initial: initials(i.name || i.number || "?"),
        number: i.number,
        active: i.id === master.id,
        new: newMaster(i.id).total,
        ring: ring?.identity === i.id && ring.inIncoming
      })),
      haNpc: all.length > 0,
      moreNpc: all.length > 1,
      identityForm: mode ? {
        new: mode === "new",
        name: mode === "new" ? "" : master.name,
        number: mode === "new" ? (this.status.identityProposed ?? "") : master.number,
        cancelable: all.length > 0
      } : null
    };
  },

  /**
   * La posta di ZPost dal numero libero. Le mail stanno nello stesso
   * archivio dei messaggi (`identitaMaster().filo`) ma non si mescolano:
   * sul telefono di chi riceve finiscono in ZPost e non in Messaggi, e qui
   * hanno la loro linguetta. Prima la console le scartava del tutto — una
   * mail di un giocatore al numero libero veniva archiviata e non la
   * vedeva nessuno.
   */
  _contextMail(master, myNumber) {
    const read = new Set(master.mailRead);
    const nameOf = (number, fallback = "") =>
      actorForNumber(number)?.name || fallback || number || "—";
    const withoutSubject = game.i18n.localize("CPRX.ZpostWithoutSubject");

    const mail = trafficMaster()
      .filter(v => v.type === TYPE.EMAIL)
      .map(v => ({ ...v, outgoing: normalizeNumber(v.from) === myNumber }));
    const added = mail.filter(v => !v.outgoing && !read.has(v.idEntry)).length;

    const modeMail = this.status.mailMode === "mail";
    if (!modeMail) return { modeMail: false, mailUnread: added };

    const open = mail.find(v => v.idEntry === this.status.mailOpen) ?? null;
    const answer = this.status.mailTo ?? null;

    return {
      modeMail: true,
      mailUnread: added,
      mailOpen: open ? {
        idEntry: open.idEntry,
        outgoing: open.outgoing,
        subject: open.subject || withoutSubject,
        from: open.outgoing ? (open.fromName || master.name) : nameOf(open.from, open.fromName),
        to: open.outgoing ? nameOf(open.to, open.toName) : master.name,
        text: open.text ?? "",
        when: momentText(moment(open))
      } : null,
      mailWrite: !open && !!this.status.mailWrite,
      mailAnswer: answer ? { name: answer.name } : null,
      mailSubject: this.status.mailSubject ?? "",
      mailSignature: this.status.mailSignature ?? master.name,
      mailList: mail.slice().reverse().map(v => ({
        idEntry: v.idEntry,
        outgoing: v.outgoing,
        who: v.outgoing ? nameOf(v.to, v.toName) : nameOf(v.from, v.fromName),
        subject: v.subject || withoutSubject,
        when: momentText(moment(v)),
        new: !v.outgoing && !read.has(v.idEntry),
        open: open?.idEntry === v.idEntry
      })),
      haMail: mail.length > 0
    };
  },

  /** I numeri spuntati nell'elenco del tavolo, piu' quelli scritti a mano. */
  _recipientsChecked() {
    // Nessun PNG scrive a un altro PNG: sarebbe il master che parla da solo.
    const ofMaster = numbersMaster();

    const checked = [...this.element.querySelectorAll('[name^="mdest-"]')]
      .filter(c => c.checked)
      .map(c => normalizeNumber(c.name.slice("mdest-".length)));

    const loose = (this.element.querySelector('[name="target"]')?.value ?? "")
      .split(/[,;\s]+/)
      .map(n => normalizeNumber(n))
      .filter(Boolean);

    return [...new Set([...checked, ...loose])].filter(n => n && !ofMaster.has(n));
  },

  /** Scrive dentro un gruppo gia' aperto nella colonna dei fili. */
  async _writeToGroupOpen(key, text, image) {
    const master = identityMaster();
    const idGroup = idGroupFrom(key);

    // I membri sono quelli dell'ultima voce del gruppo nell'archivio del
    // numero libero: e' li' che il postino tiene la copia del master.
    const entries = master.thread.filter(v => v.idGroup === idGroup);
    const last = entries[entries.length - 1];
    if (!last) return false;

    return sendToGroup({
      idGroup,
      nameGroup: last.nameGroup ?? "",
      members: membersOf(last),
      text,
      image,
      from: normalizeNumber(master.number),
      fromName: master.name,
      fromMaster: true
    });
  },
};

export const actions = {

  /**
   * Salva il modulo del PNG: uno nuovo, o nome e numero di quello attivo.
   * Il numero non puo' essere di un personaggio ne' di un altro PNG: due
   * capi con lo stesso numero vorrebbero dire posta consegnata a caso.
   */
  async _onSaveIdentity() {
    const name = (this.element.querySelector('[name="nameFree"]')?.value ?? "").trim();
    const number = normalizeNumber(this.element.querySelector('[name="numberFree"]')?.value ?? "");
    const fresh = !identityMasterAll().length || this.status.identityForm === "new";
    const active = identityMaster();

    if (!number) {
      ui.notifications.warn(game.i18n.localize("CPRX.NumberNotValid"));
      return;
    }
    if (!numberMasterFree(number, fresh ? null : active.id)) {
      ui.notifications.warn(game.i18n.localize("CPRX.NumberAlreadyTaken"));
      return;
    }

    if (fresh) await addIdentityMaster({ name, number });
    else await writeIdentityMaster({ name, number }, active.id);

    this.status.identityForm = null;
    AgentMaster._clearMail(this);
    this.render();
  },

  /**
   * Un numero pescato a caso, che non sia gia' di qualcuno. Riempie il
   * campo e basta: salvare e' il tasto accanto, e un numero cambiato per
   * sbaglio su un PNG in uso vorrebbe dire che i giocatori non lo trovano
   * piu'.
   */
  _onRegenerateIdentity() {
    const candidate = numberMasterProposed();
    if (!candidate) {
      ui.notifications.error(game.i18n.localize("CPRX.NumbersExhausted"));
      return;
    }
    const field = this.element.querySelector('[name="numberFree"]');
    if (field) field.value = candidate;
  },

  /** «Nuovo PNG»: il modulo vuoto, con un numero gia' pescato. */
  _onIdentityNew() {
    const open = this.status.identityForm !== "new";
    this.status.identityForm = open ? "new" : null;
    this.status.identityProposed = open ? numberMasterProposed() : "";
    this.render();
  },

  /** Cambiare PNG chiude tutto quello che era aperto: era la posta di un altro. */
  async _onIdentityChoose(event, target) {
    const id = target.dataset.id;
    if (!id) return;
    this.status.identityForm = null;
    AgentMaster._clearMail(this);
    await activeIdentityMaster(id);
    this.render();
  },

  /**
   * Toglie il PNG attivo, con il suo archivio. Le conversazioni sulle
   * schede dei giocatori restano, ma da quel momento il numero non
   * risponde piu'.
   */
  async _onIdentityRemove() {
    const master = identityMaster();
    if (!master.id) return;
    const confirm = await AgentMaster._askConfirm(
      game.i18n.localize("CPRX.NpcRemove"),
      game.i18n.format("CPRX.NpcRemoveText", { name: master.name || master.number }));
    if (!confirm) return;
    await removeIdentityMaster(master.id);
    this.status.identityForm = null;
    AgentMaster._clearMail(this);
    this.render();
  },

  /** La posta aperta appartiene a un PNG: cambiandolo, si torna all'elenco. */
  _clearMail(win) {
    Object.assign(win.status, {
      conversation: null, mailView: null, image: "",
      mailOpen: null, mailWrite: false, mailTo: null, mailSubject: "", mailSignature: null
    });
    win._scroll = 0;
  },

  /**
   * Il tasto «Invia» della posta, che fa la cosa ovvia. Con un filo aperto
   * risponde li' dentro. Senza, manda a chi e' spuntato (piu' i numeri
   * scritti a mano): a uno solo apre il filo con lui, a piu' persone manda
   * la stessa riga a ognuno in fili separati. Il gruppo, dove si vedono
   * tutti, e' l'altro tasto — e' una scelta, non il comportamento di serie.
   */
  /** Rispondere dentro il filo aperto: e' l'unica cosa che fa questo tasto. */
  async _onConsoleMailSend() {
    if (!this.status.conversation) return;
    await AgentMaster._onWriteFree.call(this);
    await AgentMaster._markThreadBed(this.status.conversation);
  },

  /**
   * Il messaggio nuovo. Uno spuntato: diventa il filo aperto. Piu' d'uno:
   * decide la tendina «come lo ricevono» — ognuno in privato (fili
   * separati, nessuno sa degli altri) o tutti in una chat di gruppo.
   */
  async _onMailNewSend() {
    const numbers = this._recipientsChecked();
    if (!numbers.length) {
      ui.notifications.warn(game.i18n.localize("CPRX.MailNoChecked"));
      return;
    }
    const text = (this.element.querySelector('[name="textFree"]')?.value ?? "").trim();
    if (!text && !this.status.image) {
      ui.notifications.warn(game.i18n.localize("CPRX.FieldRequired"));
      return;
    }

    if (numbers.length === 1) {
      if (!actorForNumber(numbers[0])) {
        ui.notifications.warn(game.i18n.format("CPRX.NumberNonexistent", { number: numbers[0] }));
        return;
      }
      this.status.conversation = numbers[0];
      this.status.mailView = null;
      return AgentMaster._onWriteFree.call(this);
    }

    const mode = this.element.querySelector('[name="mailHowSend"]')?.value;
    if (mode === "group") return AgentMaster._onWriteGroup.call(this);

    await AgentMaster._onWriteAll.call(this);
    this.status.mailView = null;
    this.render();
  },

  _onMailList() {
    this.status.conversation = null;
    this.status.mailView = null;
    this.status.image = "";
    this._scroll = 0;
    this.render();
  },

  /** «Modifica»: nome e numero del PNG attivo. */
  _onIdentityOpen() {
    this.status.identityForm = this.status.identityForm === "edit" ? null : "edit";
    this.render();
  },

  /** I messaggi di un filo letti dalla console: spegne il pallino nell'elenco. */
  async _markThreadBed(key) {
    if (!key) return;
    const master = identityMaster();
    await writeIdentityMaster({ readMarks: { ...master.readMarks, [key]: now() } });
  },

  /* --- le chiamate del numero libero --- */

  async _onMasterAnswer() {
    const c = callMaster();
    if (!c?.inIncoming) return;
    // Risponde il PNG che stanno chiamando, anche se non e' quello attivo.
    const master = identityMaster(c.identity);
    await sendCall({
      idCall: c.idCall, status: "answer", members: c.members,
      from: master.number, fromMaster: true, fromName: master.name,
      idGroup: c.idGroup, nameGroup: c.nameGroup
    });
    this.refresh();
  },

  /** Rifiuta, annulla o riaggancia: dipende da dove sta la chiamata. */
  async _onMasterHangUp() {
    const c = callMaster();
    if (!c) return;
    const master = identityMaster(c.identity);
    await sendCall({
      idCall: c.idCall,
      status: c.myStatus === "ring"
        ? (c.inIncoming ? "declined" : "missed")
        : (c.outgoing && !c.connected ? "missed" : "closed"),
      members: c.members,
      from: master.number, fromMaster: true, fromName: master.name,
      idGroup: c.idGroup, nameGroup: c.nameGroup,
      duration: durationFrom(c.answerWhen)
    });
    this.refresh();
  },

  /** Il master chiama un giocatore dal numero libero. */
  async _onMasterCall(event, target) {
    const master = identityMaster();
    const number = normalizeNumber(target.dataset.number ?? "");
    if (!master.number || !number) return;
    if (callMaster()) {
      ui.notifications.warn(game.i18n.localize("CPRX.MasterAlreadyInLine"));
      return;
    }
    if (!actorForNumber(number)) {
      ui.notifications.warn(game.i18n.format("CPRX.NumberNonexistent", { number }));
      return;
    }
    await sendCall({
      idCall: foundry.utils.randomID(), status: "ring",
      members: [master.number, number],
      from: master.number, fromMaster: true, fromName: master.name
    });
    this.refresh();
  },

  /* --- la posta di ZPost dal numero libero --- */

  _onMailMode(event, target) {
    this.status.mailMode = target.dataset.mode === "mail" ? "mail" : "sms";
    this._scroll = 0;
    this.render();
  },

  async _onMailOpen(event, target) {
    const id = target.dataset.id;
    this.status.mailOpen = id;
    this.status.mailWrite = false;
    this.status.mailTo = null;
    const master = identityMaster();
    if (id && !master.mailRead.includes(id)) {
      const lives = new Set(master.thread.filter(v => v.type === TYPE.EMAIL).map(v => v.idEntry));
      await writeIdentityMaster({ mailRead: [...master.mailRead.filter(x => lives.has(x)), id] });
    }
    this.render();
  },

  _onMailClose() {
    Object.assign(this.status, { mailOpen: null, mailWrite: false, mailTo: null, mailSubject: "" });
    this.render();
  },

  _onMailNew() {
    Object.assign(this.status, { mailOpen: null, mailWrite: true, mailTo: null, mailSubject: "" });
    this.render();
  },

  _onMailAnswer() {
    const mail = identityMaster().thread
      .find(v => v.type === TYPE.EMAIL && v.idEntry === this.status.mailOpen);
    if (!mail) return;
    Object.assign(this.status, {
      mailOpen: null, mailWrite: true,
      mailTo: { number: mail.from, name: actorForNumber(mail.from)?.name || mail.fromName || mail.from },
      mailSubject: subjectAnswer(mail.subject)
    });
    this.render();
  },

  /**
   * Una mail a ognuno degli spuntati, come «Invia» dei messaggi: copie
   * separate, nessuno sa degli altri. La firma e' quella scritta nel campo
   * — «Arasaka · Risorse Umane», «Night City Trust» — ed e' quella che il
   * giocatore legge come mittente; rispondendo, la risposta torna comunque
   * al numero libero.
   */
  async _onMailSend() {
    const master = identityMaster();
    if (!master.number) {
      ui.notifications.warn(game.i18n.localize("CPRX.IdentityMissing"));
      return;
    }

    const read = (name) => (this.element.querySelector(`[name="${name}"]`)?.value ?? "").trim();
    const text = read("mailText");
    const subject = read("mailSubject");
    const signature = read("mailSignature") || master.name;
    if (!text) {
      ui.notifications.warn(game.i18n.localize("CPRX.FieldRequired"));
      return;
    }
    this.status.mailSignature = signature;

    const numbers = this.status.mailTo?.number
      ? [normalizeNumber(this.status.mailTo.number)]
      : this._recipientsChecked();
    if (!numbers.length) {
      ui.notifications.warn(game.i18n.localize("CPRX.MailNoChecked"));
      return;
    }

    let sent = 0;
    const off = [];
    for (const number of numbers) {
      const recipient = actorForNumber(number);
      if (!recipient) { off.push(number); continue; }
      await send({
        type: TYPE.EMAIL,
        from: master.number,
        to: number,
        fromName: signature,
        fromActor: null,
        toActor: recipient,
        fromMaster: true,
        anonymous: false,
        subject,
        text
      });
      sent += 1;
    }

    if (off.length) {
      ui.notifications.warn(game.i18n.format("CPRX.GroupNumbersOff", { numbers: off.join(", ") }));
    }
    if (!sent) return;
    ui.notifications.info(game.i18n.format("CPRX.MailSent", { howMany: sent }));
    Object.assign(this.status, { mailWrite: false, mailTo: null, mailSubject: "" });
    this.render();
  },

  /** Come sul telefono: sparisce dalla console, la copia di chi la riceve resta. */
  async _onMailDelete(event, target) {
    const id = target.dataset.id;
    if (!id) return;
    const confirm = await AgentMaster._askConfirm(
      game.i18n.localize("CPRX.ZpostDelete"),
      game.i18n.localize("CPRX.ZpostDeleteText"));
    if (!confirm) return;
    const master = identityMaster();
    await writeIdentityMaster({
      thread: master.thread.filter(v => v.idEntry !== id),
      mailRead: master.mailRead.filter(x => x !== id)
    });
    if (this.status.mailOpen === id) this.status.mailOpen = null;
    this.render();
  },

  /** Chiude il filo aperto e torna al modulo per un messaggio nuovo. */
  /**
   * Cancella una conversazione del numero libero. Come sul telefono, sparisce
   * solo da qui: la copia sulla scheda dell'altro resta dov'e'. La chiave e'
   * un numero o `g:<id>` per un gruppo, la stessa forma di `stato.conversazione`.
   */
  async _onConsoleMailDelete(event, target) {
    const key = target.dataset.key;
    if (!key) return;

    const confirm = await AgentMaster._askConfirm(
      game.i18n.localize("CPRX.MailDelete"),
      game.i18n.localize("CPRX.MailDeleteText")
    );
    if (!confirm) return;

    const master = identityMaster();
    const mio = normalizeNumber(master.number);
    const group = eKeyGroup(key) ? idGroupFrom(key) : null;
    const number = group ? null : normalizeNumber(key);

    const stays = master.thread.filter(entry => {
      // Cancellare una chat non si porta via la posta con quel numero: le
      // mail stanno nella scheda Mail, e si cancellano da li'.
      if (entry.type !== TYPE.SMS && entry.type !== TYPE.CALL) return true;
      if (group) return entry.idGroup !== group;
      if (entry.idGroup) return true;
      const other = normalizeNumber(entry.from) === mio ? entry.to : entry.from;
      return normalizeNumber(other) !== number;
    });

    await writeIdentityMaster({ thread: stays });
    if (this.status.conversation === key) this.status.conversation = null;
    this.render();
  },

  _onConsoleMailNew() {
    this.status.conversation = null;
    this.status.mailView = "new";
    this.status.image = "";
    this._scroll = 0;
    this.render();
  },

  async _onOpenThread(event, target) {
    // La chiave e' un numero, oppure `g:<id>` se il filo e' un gruppo.
    this.status.conversation = target.dataset.key ?? target.dataset.number;
    this.status.mailView = null;
    this.status.image = "";
    this.render();
    await AgentMaster._markThreadBed(this.status.conversation);
  },

  /**
   * Manda un'immagine nel filo. Il selettore di file c'e' **solo qui**: il
   * master puo' gia' caricare file ovunque in Foundry, quindi non gli si
   * sta dando niente di nuovo. Dall'Agent di un giocatore non si carica
   * niente, e la regola del progetto resta in piedi dove conta.
   *
   * `FilePicker` e' dichiarata con `class` e vive nell'ambiente lessicale
   * globale: va referenziata nuda e protetta da `typeof`, perche'
   * `globalThis.FilePicker` restituisce `undefined`.
   */
  async _onSendImage() {
    if (typeof FilePicker === "undefined") {
      ui.notifications.warn(game.i18n.localize("CPRX.ImageNotAvailable"));
      return;
    }

    const choice = await new Promise((resolve) => {
      const picker = new FilePicker({
        type: "image",
        callback: (keyPath) => resolve(keyPath),
        close: () => resolve(null)
      });
      picker.render(true);
    });
    if (!choice) return;

    this.status.image = choice;
    this.render();
  },

  _onRemoveImage() {
    this.status.image = "";
    this.render();
  },

  /**
   * Scrive dal numero libero. Non c'e' nessuna scheda dalla parte del
   * mittente: la busta parte con `daMaster`, e il postino ne archivia una
   * copia nell'impostazione di mondo oltre che sulla scheda di chi riceve.
   */
  async _onWriteFree() {
    const master = identityMaster();
    if (!master.number) {
      ui.notifications.warn(game.i18n.localize("CPRX.IdentityMissing"));
      return;
    }

    const text = (this.element.querySelector('[name="textFree"]')?.value ?? "").trim();
    const image = this.status.image ?? "";
    if (!text && !image) return;

    // Se il filo aperto e' un gruppo, il tasto d'invio scrive li' dentro:
    // e' quello che ci si aspetta da una finestra di conversazione aperta.
    const open = this.status.conversation;
    if (eKeyGroup(open)) {
      if (!(await this._writeToGroupOpen(open, text, image))) return;
      this.status.image = "";
      this.render();
      return;
    }

    // L'elenco del tavolo ha la precedenza; il campo libero serve a chi nel
    // tavolo non c'e'; il filo aperto e' l'ultimo ripiego.
    const number = normalizeNumber(
      this.element.querySelector('[name="recipient"]')?.value
      || this.element.querySelector('[name="target"]')?.value
      || open
      || "");
    const recipient = actorForNumber(number);
    if (!recipient) {
      ui.notifications.warn(game.i18n.format("CPRX.NumberNonexistent", { number: number || "—" }));
      return;
    }

    await send({
      type: TYPE.SMS,
      text,
      image,
      from: master.number,
      to: number,
      fromName: master.name,
      fromActor: null,
      toActor: recipient,
      fromMaster: true,
      // Un numero senza scheda non ha una rubrica dove nascondersi.
      anonymous: false
    });

    this.status.conversation = number;
    this.status.image = "";
    this.render();
  },

  /**
   * La stessa riga a ognuno, in fili separati: nessuno dei destinatari sa
   * degli altri. E' l'opposto del gruppo, ed e' il motivo per cui sono due
   * tasti e non un'opzione dentro allo stesso.
   */
  async _onWriteAll() {
    const master = identityMaster();
    if (!master.number) {
      ui.notifications.warn(game.i18n.localize("CPRX.IdentityMissing"));
      return;
    }

    const text = (this.element.querySelector('[name="textFree"]')?.value ?? "").trim();
    const image = this.status.image ?? "";
    if (!text && !image) return;

    const numbers = this._recipientsChecked();
    if (!numbers.length) {
      ui.notifications.warn(game.i18n.localize("CPRX.MailNoChecked"));
      return;
    }

    let sent = 0;
    const off = [];

    for (const number of numbers) {
      const recipient = actorForNumber(number);
      if (!recipient) { off.push(number); continue; }

      await send({
        type: TYPE.SMS,
        text,
        image,
        from: master.number,
        to: number,
        fromName: master.name,
        fromActor: null,
        toActor: recipient,
        fromMaster: true,
        anonymous: false
      });
      sent += 1;
    }

    if (off.length) {
      ui.notifications.warn(game.i18n.format("CPRX.GroupNumbersOff",
        { numbers: off.join(", ") }));
    }
    if (sent) {
      ui.notifications.info(game.i18n.format("CPRX.MailSentSeparate", { howMany: sent }));
    }

    this.status.image = "";
    this.render();
  },

  /**
   * Un filo solo con dentro tutti, il master compreso: si vedono fra loro e
   * rispondono a tutti. Il gruppo nasce con la prima riga — non c'e' nessun
   * registro dei gruppi da creare prima.
   */
  async _onWriteGroup() {
    const master = identityMaster();
    if (!master.number) {
      ui.notifications.warn(game.i18n.localize("CPRX.IdentityMissing"));
      return;
    }

    const text = (this.element.querySelector('[name="textFree"]')?.value ?? "").trim();
    const image = this.status.image ?? "";
    if (!text && !image) return;

    const numbers = this._recipientsChecked();
    if (numbers.length < 2) {
      ui.notifications.warn(game.i18n.localize("CPRX.GroupFewMembers"));
      return;
    }

    const name = (this.element.querySelector('[name="groupNameMaster"]')?.value ?? "").trim();
    const idGroup = foundry.utils.randomID();
    const mio = normalizeNumber(master.number);

    const done = await sendToGroup({
      idGroup,
      nameGroup: name,
      members: [mio, ...numbers],
      text,
      image,
      from: mio,
      fromName: master.name,
      fromMaster: true
    });
    if (!done) return;

    this.status.conversation = keyGroup(idGroup);
    this.status.mailView = null;
    this.status.groupName = "";
    this.status.image = "";
    this.render();
  },
};
