/**
 * The master's mail: NPCs, threads, mails, sending to several people.
 *
 * Methods of the `AgentMaster` class: they are mounted on the class in
 * `console.js` with `mix()`, so `this` is the window as if they were
 * written inside it. `actions` are the static methods (the `data-action`
 * handlers), `methods` the instance ones.
 */
import {
  TYPE, now
} from "../common.js";
import {
  actorForNumber, listPlayers, normalizeNumber, numberOf
} from "../network.js";
import {
  addIdentityMaster, activeIdentityMaster, removeIdentityMaster,
  identityMaster, identityMasterAll, numbersMaster, numberMasterAvailable,
  numberMasterProposed, writeIdentityMaster
} from "../npcs.js";
import {
  isRequest
} from "../bank.js";
import {
  initials
} from "../hiding.js";
import {
  labelWhen, moment, momentText
} from "../clock.js";
import {
  keyGroup, isKeyGroup, idGroupFrom, membersOf, nameGroupDefault
} from "../groups.js";
import {
  send, sendToGroup
} from "../traffic.js";
import {
  subjectAnswer
} from "../zpost.js";
import {
  callMaster, durationFrom, unreadMaster, sendCall, trafficMaster
} from "../calls.js";
import {
  identity
} from "../character.js";
import {
  AgentMaster
} from "../console.js";

export const methods = {

  /**
   * The NPCs' mail, redone because nobody could follow it. It used to be a
   * single column with everything in it at once — identity, list, thread,
   * ticks, field, three ways of sending — and which of those things was
   * active depended on a state you could not see on screen.
   *
   * Now there are three screens, one at a time, as on a phone:
   *
   * | `mailView` | what is there |
   * |---|---|
   * | `list` (default) | the conversations, and the "New message" button |
   * | an open thread (`conversation`) | the bubbles and the reply, nothing else |
   * | `new` | to whom, how they receive it, what |
   *
   * "How they receive it" is a dropdown that spells out the two options —
   * each in private, or all in a group chat — and appears only when there
   * is more than one recipient: they used to be two buttons side by side,
   * and nobody knew which to press.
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

      // Of a phone call only one row stays: the ring. The other entries of the
      // chain — answer, hang-up — are bookkeeping.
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
      : (isKeyGroup(key) ? "" : (actorForNumber(key)?.name || key || ""));

    return {
      viewMasterMail: true,
      ...this._contextMail(master, myNumber),
      name: master.name,
      number: master.number,
      configured: !!master.number,
      ...this._contextNpc(master),
      image: this.status.image ?? "",
      recipients,
      hasRecipients: recipients.length > 0,
      smsNew: list.filter(f => f.new).length,

      mailListView: view === "list",
      mailComposeView: view === "new",
      mailThread: view === "thread",

      threads: list,
      hasThreads: list.length > 0,

      // The open thread, even when it has no archived rows yet: right after
      // the first message the copy arrives when the postman files it, and
      // meanwhile the screen must already be the conversation's, not go
      // back to the empty form.
      conversation: view === "thread" ? {
        key,
        group: isKeyGroup(key),
        name: threadName || key,
        number: isKeyGroup(key) ? "" : key,
        // You call one person, not six: in a group there is no button.
        callable: !isKeyGroup(key) && !!actorForNumber(key),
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
          time: labelWhen(v),
          // A money request to an NPC: Pay and Refuse while it is open, then
          // a row that says so.
          request: !v.outgoing && isRequest(v)
            ? { id: v.idEntry, amount: Math.floor(Number(v.request.amount)),
                open: !master.requestsClosed.includes(v.idEntry) }
            : null
        })),
        empty: !open?.entries.length
      } : null
    };
  },

  /**
   * The master's NPCs: who speaks from the console. A row of cards — one
   * per NPC, with the dot if something reached it — and the form to create
   * one or change its name and number. Without NPCs the form is the only
   * thing on the tab: there is nothing to write from.
   */
  _contextNpc(master) {
    const all = identityMasterAll();
    const mode = !all.length ? "new" : (this.status.identityForm ?? null);
    const ring = callMaster();
    return {
      npcs: all.map(i => ({
        id: i.id,
        name: i.name || i.number || "—",
        initial: initials(i.name || i.number || "?"),
        number: i.number,
        active: i.id === master.id,
        new: unreadMaster(i.id).total,
        ring: ring?.identity === i.id && ring.inIncoming
      })),
      hasNpc: all.length > 0,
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
   * ZPost mail from the NPCs. Mails live in the same archive as messages
   * (`identityMaster().thread`) but do not mix: on the recipient's phone
   * they end up in ZPost and not in Messages, and here they have their own
   * tab. The console used to throw them away entirely — a player's mail to
   * an NPC was archived and nobody saw it.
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
      hasMail: mail.length > 0
    };
  },

  /** The numbers ticked in the table list, plus those written by hand. */
  _recipientsChecked() {
    // No NPC writes to another NPC: it would be the master talking to themselves.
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

  /** Writes inside a group already open in the thread column. */
  async _writeToGroupOpen(key, text, image) {
    const master = identityMaster();
    const idGroup = idGroupFrom(key);

    // The members are those of the group's last entry in the NPC's
    // archive: that is where the postman keeps the master's copy.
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
   * Saves the NPC form: a new one, or the active one's name and number.
   * The number cannot belong to a character or to another NPC: two parties
   * with the same number would mean mail delivered at random.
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
    if (!numberMasterAvailable(number, fresh ? null : active.id)) {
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
   * A number picked at random, that is not already someone's. It just fills
   * the field: saving is the button next to it, and a number changed by
   * mistake on an NPC in use would mean the players cannot find it any
   * more.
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

  /** "New NPC": the empty form, with a number already picked. */
  _onIdentityNew() {
    const open = this.status.identityForm !== "new";
    this.status.identityForm = open ? "new" : null;
    this.status.identityProposed = open ? numberMasterProposed() : "";
    this.render();
  },

  /** Changing NPC closes everything that was open: it was someone else's mail. */
  async _onIdentityChoose(event, target) {
    const id = target.dataset.id;
    if (!id) return;
    this.status.identityForm = null;
    AgentMaster._clearMail(this);
    await activeIdentityMaster(id);
    this.render();
  },

  /**
   * Removes the active NPC, with its archive. The conversations on the
   * players' sheets stay, but from that moment the number no longer
   * answers.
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

  /** The open mail belongs to an NPC: changing it goes back to the list. */
  _clearMail(win) {
    Object.assign(win.status, {
      conversation: null, mailView: null, image: "",
      mailOpen: null, mailWrite: false, mailTo: null, mailSubject: "", mailSignature: null
    });
    win._scroll = 0;
  },

  /**
   * The mail's "Send" button, which does the obvious thing. With a thread
   * open it replies inside it. Without, it sends to whoever is ticked (plus
   * the numbers written by hand): to one person it opens the thread with
   * them, to several it sends the same row to each in separate threads. The
   * group, where everyone sees everyone, is the other button — it is a
   * choice, not the default behaviour.
   */
  /** Replying inside the open thread: it is the only thing this button does. */
  async _onConsoleMailSend() {
    if (!this.status.conversation) return;
    await AgentMaster._onWriteFree.call(this);
    await AgentMaster._markThreadRead(this.status.conversation);
  },

  /**
   * The new message. One ticked: it becomes the open thread. More than one:
   * the "how they receive it" dropdown decides — each in private (separate
   * threads, nobody knows about the others) or all in a group chat.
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

  /** "Edit": the active NPC's name and number. */
  _onIdentityOpen() {
    this.status.identityForm = this.status.identityForm === "edit" ? null : "edit";
    this.render();
  },

  /** A thread's messages read from the console: it turns off the dot in the list. */
  async _markThreadRead(key) {
    if (!key) return;
    const master = identityMaster();
    await writeIdentityMaster({ readMarks: { ...master.readMarks, [key]: now() } });
  },

  /* --- the NPCs' calls --- */

  async _onMasterAnswer() {
    const c = callMaster();
    if (!c?.inIncoming) return;
    // The NPC being called answers, even if it is not the active one.
    const master = identityMaster(c.identity);
    await sendCall({
      idCall: c.idCall, status: "answer", members: c.members,
      from: master.number, fromMaster: true, fromName: master.name,
      idGroup: c.idGroup, nameGroup: c.nameGroup
    });
    this.refresh();
  },

  /** Declines, cancels or hangs up: it depends on where the call is. */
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

  /** The master calls a player from an NPC's number. */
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

  /* --- ZPost mail from the NPCs --- */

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
   * One mail to each of the ticked, like the messages' "Send": separate
   * copies, nobody knows about the others. The signature is the one written
   * in the field — "Arasaka · Human Resources", "Night City Trust" — and it
   * is what the player reads as the sender; replying, the answer still goes
   * back to the NPC's number.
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

  /** As on the phone: it disappears from the console, the recipient's copy stays. */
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

  /** Closes the open thread and goes back to the form for a new message. */
  /**
   * Deletes an NPC's conversation. As on the phone, it disappears only from
   * here: the copy on the other party's sheet stays where it is. The key is
   * a number or `g:<id>` for a group, the same shape as `status.conversation`.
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
    const myNumber = normalizeNumber(master.number);
    const group = isKeyGroup(key) ? idGroupFrom(key) : null;
    const number = group ? null : normalizeNumber(key);

    const stays = master.thread.filter(entry => {
      // Deleting a chat does not take away the mail with that number: mails
      // live in the Mail tab, and are deleted from there.
      if (entry.type !== TYPE.SMS && entry.type !== TYPE.CALL) return true;
      if (group) return entry.idGroup !== group;
      if (entry.idGroup) return true;
      const other = normalizeNumber(entry.from) === myNumber ? entry.to : entry.from;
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
    // The key is a number, or `g:<id>` if the thread is a group.
    this.status.conversation = target.dataset.key ?? target.dataset.number;
    this.status.mailView = null;
    this.status.image = "";
    this.render();
    await AgentMaster._markThreadRead(this.status.conversation);
  },

  /**
   * Sends an image into the thread. The file picker exists **only here**:
   * the master can already upload files anywhere in Foundry, so nothing new
   * is being given. Nothing is uploaded from a player's Agent, and the
   * project's rule stands where it matters.
   *
   * `FilePicker` is declared with `class` and lives in the global lexical
   * environment: it must be referenced bare and guarded by `typeof`, because
   * `globalThis.FilePicker` returns `undefined`.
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
   * Writes from an NPC's number. There is no sheet on the sender's side:
   * the envelope leaves with `fromMaster`, and the postman archives a copy
   * in the world setting as well as on the recipient's sheet.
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

    // If the open thread is a group, the send button writes inside it:
    // it is what you expect from an open conversation window.
    const open = this.status.conversation;
    if (isKeyGroup(open)) {
      if (!(await this._writeToGroupOpen(open, text, image))) return;
      this.status.image = "";
      this.render();
      return;
    }

    // The table list comes first; the free field is for whoever is not at
    // the table; the open thread is the last fallback.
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
      // A number without a sheet has no contacts to hide in.
      anonymous: false
    });

    this.status.conversation = number;
    this.status.image = "";
    this.render();
  },

  /**
   * The same row to each, in separate threads: none of the recipients knows
   * about the others. It is the opposite of the group, and the reason they
   * are two buttons and not an option inside the same one.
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
   * One thread with everyone in it, the master included: they see each
   * other and reply to all. The group is born with the first row — there is
   * no group registry to create first.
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
    const myNumber = normalizeNumber(master.number);

    const done = await sendToGroup({
      idGroup,
      nameGroup: name,
      members: [myNumber, ...numbers],
      text,
      image,
      from: myNumber,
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
