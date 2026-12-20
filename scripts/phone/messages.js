/**
 * Messages: the list, the thread, the groups.
 *
 * Methods of the `Agent` class: they are mounted on the class in
 * `phone.js` with `mix()`, so `this` is the window as if they
 * were written inside it. `actions` are the static methods (the
 * `data-action` handlers), `methods` the instance ones.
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
  isRequest, requestsClosed
} from "../bank.js";
import {
  labelHidden, initials, hideWith
} from "../hiding.js";
import {
  labelWhen, moment, timeOf, timeWorld
} from "../clock.js";
import {
  keyGroup, isKeyGroup, idGroupFrom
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
    // SMS only: the call history lives in Phone, under «recents».
    const onlyNew = this.status.filterMsg === "new";
    const search = (this.status.search ?? "").trim().toLowerCase();

    const list = conversationsSms(this.actor)
      .filter(c => !onlyNew || c.notRead)
      // The search looks at the thread name, not the number: a hidden number is not
      // written, and searching for it would bring it up from whoever stays in the list.
      .filter(c => !search || (c.name ?? "").toLowerCase().includes(search));

    return {
      viewMessages: true,
      labelApp: game.i18n.localize("CPRX.AppMessages"),
      iconApp: APP.messages.icon,
      empty: list.length === 0,
      // The new-number field opens with the button at the bottom, and lives
      // on the instance like `_page`: going into a thread and coming back
      // must not leave it open.
      composer: !!this._composer,
      search: this.status.search ?? "",
      filtersMsg: [
        { key: "all", label: game.i18n.localize("CPRX.FilterAll"), active: !onlyNew },
        { key: "new", label: game.i18n.localize("CPRX.FilterNotRead"), active: onlyNew }
      ],
      conversations: list.map(c => {
        const last = c.entries[c.entries.length - 1];
        const text = (last.text ?? "").slice(0, 60);
        return {
          // `number` stays the name of the field the template uses to
          // route: for a group it holds the group's key.
          number: c.key,
          group: !!c.group,
          name: c.name,
          initial: initials(c.name),
          // A number's initials are two random digits: whoever is not in the
          // contacts gets the silhouette, not «50».
          withoutName: !c.group && !/\p{L}/u.test(c.name ?? ""),
          notRead: c.notRead,
          // In a group the preview also says who spoke, otherwise
          // you are in a six-person thread and do not know who wrote to you.
          preview: c.group && !last.outgoing
            ? `${this._nameFromNumber(last.from, last.fromName)}: ${text}`
            : text,
          outgoing: last.outgoing,
          // The time of the last row sits to the right of the name, as on a
          // phone: today the time, before today the short date.
          when: labelWhen(last)
        };
      })
    };
  },

  /** What I call the number that wrote this row. */
  _nameFromNumber(number, fallback = "") {
    return nameForNumber(this.actor, number) || fallback || number || "—";
  },

  _contextConversation(key) {
    if (isKeyGroup(key)) return this._contextGroup(key);

    const number = key;
    const conversation = conversations(this.actor).find(c => c.key === number);
    // The GM's free number answers even though it is not an actor.
    const npc = identityForNumber(number);
    const actor = actorForNumber(number) ?? (npc ? { name: npc.name || npc.number } : null);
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
        // The id lets the window tell a new bubble from one already shown:
        // only the new one rises (`newEntries()`).
        id: v.idEntry,
        outgoing: v.outgoing,
        call: v.type === TYPE.CALL,
        image: v.type === TYPE.SMS ? (v.image ?? "") : "",
        text: v.type === TYPE.CALL ? this._textCall(v, number, hidden) : v.text,
        time: timeOf(moment(v)),
        // A money request received carries its «Pay» button while
        // it is open; closed, a line that says so.
        request: !v.outgoing && isRequest(v)
          ? { id: v.idEntry, amount: Math.floor(Number(v.request.amount)), open: !closed.has(v.idEntry) }
          : null
      }))
    };
  },

  /**
   * A group's thread. No call button and no save-contact: you call
   * one person, not six, and the contacts hold a number, not
   * a list. Every bubble carries the name of whoever spoke — without it, a
   * six-voice thread is unreadable.
   */
  _contextGroup(key) {
    const conversation = conversations(this.actor).find(c => c.key === key);
    const myNumber = numberOf(this.actor);
    const members = conversation?.members ?? [];

    return {
      viewConversation: true,
      group: true,
      labelApp: conversation?.name ?? game.i18n.localize("CPRX.GroupTitle"),
      iconApp: "fa-solid fa-users",
      keyThread: key,
      hidden: false,
      reachable: members.some(n => n !== myNumber && !!actorForNumber(n)),
      empty: !conversation,
      members: members.map(n => ({
        number: n,
        me: n === myNumber,
        name: n === myNumber ? game.i18n.localize("CPRX.GroupMe") : this._nameFromNumber(n)
      })),
      membersText: members
        .map(n => (n === myNumber ? game.i18n.localize("CPRX.GroupMe") : this._nameFromNumber(n)))
        .join(", "),
      howManyMembers: members.length,
      entries: (conversation?.entries ?? []).map(v => ({
        // The id lets the window tell a new bubble from one already shown:
        // only the new one rises (`newEntries()`).
        id: v.idEntry,
        outgoing: v.outgoing,
        call: false,
        sender: v.outgoing ? "" : this._nameFromNumber(v.from, v.fromName),
        image: v.image ?? "",
        text: v.text,
        time: timeOf(moment(v))
      }))
    };
  },

  /**
   * The form to make a group. The candidates are the contacts: a group is
   * made with people you have in your contacts, and a hidden number cannot be
   * in the contacts — so the problem of showing it here does not arise.
   *
   * Whoever hides their own number from someone cannot put them in the
   * group: inside, the number shows. Better to say so before than to find
   * out after sending.
   */
  _contextNewGroup() {
    const myNumber = numberOf(this.actor);
    const candidates = readEntries(this.actor, "contacts")
      .filter(v => v.number && normalizeNumber(v.number) !== myNumber)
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
      hasCandidates: candidates.some(v => !v.concealed),
      // I hide my number from these: they cannot be in the group.
      excluded: candidates.filter(v => v.concealed).map(v => v.name),
      hasExcluded: candidates.some(v => v.concealed)
    };
  },

  /**
   * A call's row inside the thread. The ends are not read from the merged
   * entry — that one carries the sender of the last event, which is often
   * me — but from the thread's number: so with hiding on neither the other's
   * name nor number ends up in it.
   */
  _textCall(entry, number, hidden) {
    const keys = {
      ring: "CPRX.CardCallRing",
      answer: "CPRX.CardCallAnswer",
      declined: "CPRX.CardCallDeclined",
      closed: "CPRX.CardCallClosed",
      missed: "CPRX.CardCallMissed"
    };

    const me = this.actor.name || numberOf(this.actor);
    const other = hidden
      ? labelHidden()
      : (nameForNumber(this.actor, number) || number);

    return game.i18n.format(keys[entry.status] ?? keys.ring, {
      from: entry.outgoing ? me : other,
      to: entry.outgoing ? other : me,
      duration: entry.duration ?? "—"
    });
  },

  /* ---------------------------------------------------------------- */
  /* Network: messages and calls                                         */
  /* ---------------------------------------------------------------- */

  /**
   * Checks shared by everything that leaves the Agent: who writes, from which
   * number, to which number. Returns null and warns if something is missing.
   */
  async _route(numberOther) {
    if (!this.canWrite) return null;

    const myNumber = await assignNumber(this.actor);
    if (!myNumber) return null;

    const other = normalizeNumber(numberOther);
    if (!other) {
      ui.notifications.warn(game.i18n.localize("CPRX.NumberNotValid"));
      return null;
    }
    if (other === myNumber) {
      ui.notifications.warn(game.i18n.localize("CPRX.NumberYour"));
      return null;
    }

    // The GM's free number has no sheet behind it: the postman archives its mail
    // in the world setting, not on an actor.
    if (identityForNumber(other)) {
      return { mine: myNumber, other, actorOther: null, toMaster: true };
    }

    const actorOther = actorForNumber(other);
    if (!actorOther) {
      ui.notifications.warn(game.i18n.format("CPRX.NumberNonexistent", { number: other }));
      return null;
    }

    return { mine: myNumber, other, actorOther };
  },

  /* ---------------------------------------------------------------- */
  /* Groups                                                            */
  /* ---------------------------------------------------------------- */

  /**
   * One envelope for the whole group: the postman writes a copy on each
   * member's sheet. Sending N separate envelopes would have made N threads, which is
   * the other thing — the GM does that with «send to each».
   */
  async _writeToGroup(key, text) {
    if (!this.canWrite) return false;

    const conversation = conversations(this.actor).find(c => c.key === key);
    if (!conversation?.group) return false;

    const myNumber = await assignNumber(this.actor);
    if (!myNumber) return false;

    return sendToGroup({
      idGroup: conversation.idGroup,
      nameGroup: conversation.nameGroup,
      members: conversation.members,
      text,
      from: myNumber,
      fromActor: this.actor
    });
  },
};

export const actions = {

  /** The two pills above the message list: all, or only new ones. */
  _onFilterMsg(event, target) {
    this.status = { ...this.status, filterMsg: target.dataset.filter };
    this._scroll = 0;
    this.render();
  },

  /** The button at the bottom of messages: opens and closes the new-number field. */
  _onComposer() {
    this._composer = !this._composer;
    this.render();
  },

  async _onOpenConversation(event, target) {
    const raw = target.dataset.number || "";

    // A group is addressed by its key, which is not a number and has
    // nothing to normalize.
    if (isKeyGroup(raw)) {
      this.status = { app: "messages", edit: null, conversation: raw };
      this._scroll = 0;
      await markRead(this.actor, raw);
      this.render();
      return;
    }

    const typed = this.element.querySelector('[name="dialled"]')?.value;
    const number = normalizeNumber(raw || typed || "");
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

    if (isKeyGroup(this.status.conversation)) {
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
   * Creates the group and sends the first line into it. The two go
   * together because a group without messages does not exist: there is no
   * group register, there are the entries that name groups.
   */
  async _onGroupCreate() {
    if (!this.canWrite) return;

    const name = (this.element.querySelector('[name="groupName"]')?.value ?? "").trim();
    const text = (this.element.querySelector('[name="groupText"]')?.value ?? "").trim();
    if (!text) {
      ui.notifications.warn(game.i18n.localize("CPRX.GroupWithoutText"));
      return;
    }

    const myNumber = await assignNumber(this.actor);
    if (!myNumber) return;

    const chosen = [...this.element.querySelectorAll('[name^="groupM-"]')]
      .filter(c => c.checked)
      .map(c => normalizeNumber(c.name.slice("groupM-".length)));

    const loose = (this.element.querySelector('[name="groupNumbers"]')?.value ?? "")
      .split(/[,;\s]+/)
      .map(n => normalizeNumber(n))
      .filter(Boolean);

    const others = [...new Set([...chosen, ...loose])].filter(n => n && n !== myNumber);
    if (others.length < 2) {
      ui.notifications.warn(game.i18n.localize("CPRX.GroupFewMembers"));
      return;
    }

    // I hide my number from someone among these: in the group it would show.
    const concealed = others.filter(n => hideWith(this.actor, n));
    if (concealed.length) {
      ui.notifications.warn(game.i18n.localize("CPRX.GroupNothingHidden"));
      return;
    }

    const idGroup = foundry.utils.randomID();
    const done = await sendToGroup({
      idGroup,
      nameGroup: name,
      members: [myNumber, ...others],
      text,
      from: myNumber,
      fromActor: this.actor
    });
    if (!done) return;

    this.status = { app: "messages", edit: null, conversation: keyGroup(idGroup) };
    this._scroll = 0;
    this.render();
  },

  /**
   * Leaving a group means sending a line with the shortened list: from then
   * on new entries no longer name you and no longer reach you. The
   * old ones stay on your sheet, as on a real phone — to
   * remove them there is «delete chat».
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

    const myNumber = numberOf(this.actor);
    const left = conversation.members.filter(n => n !== myNumber);

    await sendToGroup({
      idGroup: conversation.idGroup,
      nameGroup: conversation.nameGroup,
      members: left,
      text: game.i18n.format("CPRX.GroupLeft", { name: identity(this.actor).handle }),
      from: myNumber,
      fromActor: this.actor
    });

    this._go("messages");
  },

  async _onSaveContact(event, target) {
    if (!this.canWrite) return;

    const number = normalizeNumber(target.dataset.number);
    if (!number) return;

    // A number you have never read cannot be saved: in the contacts it
    // would end up written in full, and that is exactly what
    // hiding must prevent.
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
   * Deletes a thread. It disappears only from one's own sheet: the other's
   * copy stays where it is, as on a real phone.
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

    if (this.status.conversation === key) this._go("messages");
    else this.render();
  },
};
