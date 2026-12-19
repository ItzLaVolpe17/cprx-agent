/**
 * ZPost, the mail.
 *
 * Methods of the `Agent` class: they are mounted on the class in
 * `phone.js` with `mix()`, so `this` is the window as if they
 * were written inside it. `actions` are the static methods (the
 * `data-action` handlers), `methods` the instance ones.
 */
import {
  TYPE
} from "../common.js";
import {
  normalizeNumber
} from "../network.js";
import {
  labelHidden, initials, numbersHidden
} from "../hiding.js";
import {
  moment, momentText
} from "../clock.js";
import {
  send, traffic
} from "../traffic.js";
import {
  deleteMail, subjectAnswer, mailRead, markMailRead
} from "../zpost.js";
import {
  readEntries
} from "../data.js";
import {
  Agent
} from "../phone.js";

export const methods = {

  /**
   * Who signs a mail. Hidden stays `???`; a mail from the GM carries the
   * signature the GM chose — «Arasaka · Human Resources» — and not the name
   * the player gave the free number in their contacts: on a mail the
   * sender is what is written there, and the GM is the one writing it.
   */
  _senderMail(v) {
    if (this._hidden(v.from, !!v.anonymous)) return labelHidden();
    if (v.fromMaster && v.fromName) return v.fromName;
    return this._nameFromNumber(v.from, v.fromName);
  },

  /**
   * ZPost: the mail. It is correspondence like SMS — same thread, same
   * post office — but with a subject and a long text, and that is why it does not
   * mix with messages: `TYPE.EMAIL` keeps it separate in both
   * directions.
   */
  _contextZpost() {
    // `traffic()` returns the raw entries: `outgoing` is computed by whoever uses them —
    // `conversations()` for SMS, this function for mail.
    const entries = traffic(this.actor)
      .filter(v => v.type === TYPE.EMAIL)
      .map(v => ({ ...v, outgoing: v.fromActor === this.actor.id }));
    const read = mailRead(this.actor);
    const withoutSubject = game.i18n.localize("CPRX.ZpostWithoutSubject");
    const when = (entry) => momentText(moment(entry));
    const recipientOf = (v) => this._nameFromNumber(v.to, v.toName);

    // Writing has a screen of its own: at the bottom of a mail list a form
    // always open was the same row too many that Messages used to have.
    if (this.status.zpostWrite) {
      const hiddenNumbers = numbersHidden(this.actor);
      const answer = this.status.zpostTo ?? null;
      const contacts = readEntries(this.actor, "contacts")
        .filter(c => c.number && !hiddenNumbers.has(normalizeNumber(c.number)))
        .map(c => ({ number: normalizeNumber(c.number), name: c.name || normalizeNumber(c.number) }))
        .sort((a, b) => a.name.localeCompare(b.name));
      return {
        viewZpost: true,
        zpostWrite: true,
        // Whoever replies does not choose the recipient, and does not see it written
        // in a field: of a hidden number only `???` is shown, and the
        // real number stays in `status.zpostA`, which is not rendered.
        zpostAnswer: answer ? { name: answer.name } : null,
        zpostContacts: contacts,
        hasContacts: contacts.length > 0,
        zpostSubject: this.status.zpostSubject ?? "",
        zpostText: this.status.zpostText ?? ""
      };
    }

    const open = this.status.email
      ? entries.find(v => v.idEntry === this.status.email) ?? null
      : null;

    if (open) {
      const hidden = this._hidden(open.from, open.anonymous);
      return {
        viewZpost: true,
        zpostOpen: {
          idEntry: open.idEntry,
          subject: open.subject || withoutSubject,
          text: open.text ?? "",
          sender: open.outgoing
            ? game.i18n.localize("CPRX.ZpostMe")
            : this._senderMail(open),
          recipient: open.outgoing ? recipientOf(open) : game.i18n.localize("CPRX.ZpostMe"),
          hidden,
          outgoing: !!open.outgoing,
          when: when(open)
        }
      };
    }

    const written = this.status.zpostWritten === true;
    const added = entries.filter(v => !v.outgoing && !read.has(v.idEntry)).length;
    const list = entries
      .filter(v => (written ? v.outgoing : !v.outgoing))
      .slice()
      .reverse()
      .map(v => {
        const who = v.outgoing ? recipientOf(v) : this._senderMail(v);
        return {
          idEntry: v.idEntry,
          who: who,
          initial: initials(who),
          subject: v.subject || withoutSubject,
          preview: (v.text ?? "").slice(0, 80),
          when: when(v),
          new: !v.outgoing && !read.has(v.idEntry)
        };
      });

    return {
      viewZpost: true,
      zpostWritten: written,
      zpostTabs: [
        { key: "received", active: !written,
          label: game.i18n.localize("CPRX.ZpostReceived") + (added ? ` · ${added}` : "") },
        { key: "sent", label: game.i18n.localize("CPRX.ZpostSent"), active: written }
      ],
      zpostEmpty: list.length === 0,
      zpostList: list
    };
  },

  /** The open mail, for whoever replies or forwards. */
  _mailOpen() {
    return traffic(this.actor)
      .find(v => v.type === TYPE.EMAIL && v.idEntry === this.status.email) ?? null;
  },
};

export const actions = {

  /* --- ZPost -------------------------------------------------------- */

  _onZpostTab(event, target) {
    this.status = { ...this.status, zpostWritten: target.dataset.sheet === "sent", email: null };
    this._scroll = 0;
    this.render();
  },

  _onZpostOpen(event, target) {
    this.status = { ...this.status, email: target.dataset.id };
    this._scroll = 0;
    markMailRead(this.actor, target.dataset.id);
    this.render();
  },

  _onZpostClose() {
    this.status = { ...this.status, email: null, zpostWrite: false,
      zpostTo: null, zpostSubject: "", zpostText: "" };
    this._scroll = 0;
    this.render();
  },

  _onZpostNew() {
    this.status = { ...this.status, email: null, zpostWrite: true,
      zpostTo: null, zpostSubject: "", zpostText: "" };
    this._scroll = 0;
    this.render();
  },

  /**
   * Replying: the recipient is whoever wrote to you, and the subject gets
   * «Re: » only once. The number lives in `status.zpostA` and not in a
   * field: a hidden number must not end up written in the form — it used to
   * end up there, and it was the only place in the Agent where hiding broke.
   */
  _onZpostAnswer() {
    const mail = this._mailOpen();
    if (!mail || mail.fromActor === this.actor.id) return;
    this.status = {
      ...this.status, email: null, zpostWrite: true, zpostWritten: false,
      zpostTo: { number: mail.from, name: this._senderMail({ ...mail }) },
      zpostSubject: subjectAnswer(mail.subject),
      zpostText: ""
    };
    this._scroll = 0;
    this.render();
  },

  /**
   * Forwarding: the text travels with its header, you choose the
   * recipient. A hidden sender stays `???` inside the forward too.
   */
  _onZpostForward() {
    const mail = this._mailOpen();
    if (!mail) return;
    const outgoing = mail.fromActor === this.actor.id;
    const sender = outgoing ? game.i18n.localize("CPRX.ZpostMe") : this._senderMail(mail);
    const subject = String(mail.subject ?? "").replace(/^\s*(fwd?|i)\s*:\s*/i, "").trim();
    const header = game.i18n.format("CPRX.ZpostForwardHead",
      { from: sender, when: momentText(moment(mail)) });
    this.status = {
      ...this.status, email: null, zpostWrite: true,
      zpostTo: null,
      zpostSubject: subject ? `Fwd: ${subject}` : "",
      zpostText: `\n\n${header}\n${mail.text ?? ""}`
    };
    this._scroll = 0;
    this.render();
  },

  async _onZpostDelete() {
    const id = this.status.email;
    if (!id || !this.canWrite) return;
    const confirm = await Agent._askConfirm(
      game.i18n.localize("CPRX.ZpostDelete"),
      game.i18n.localize("CPRX.ZpostDeleteText"));
    if (!confirm) return;
    await deleteMail(this.actor, id);
    this.status = { ...this.status, email: null };
    this._scroll = 0;
    this.render();
  },

  async _onZpostSend() {
    if (!this.canWrite) return;

    const number = this.status.zpostTo?.number
      || this.element.querySelector('[name="composto"]')?.value
      || "";
    const subject = (this.element.querySelector('[name="subject"]')?.value ?? "").trim();
    const text = (this.element.querySelector('[name="text"]')?.value ?? "").trim();

    if (!text) {
      ui.notifications.warn(game.i18n.localize("CPRX.FieldRequired"));
      return;
    }

    const route = await this._route(number);
    if (!route) return;

    await send({
      type: TYPE.EMAIL,
      from: route.mine,
      to: route.other,
      fromActor: this.actor,
      toActor: route.actorOther,
      toMaster: !!route.toMaster,
      subject,
      text
    });

    ui.notifications.info(game.i18n.localize("CPRX.ZpostSentOne"));
    // After sending you go back to the sent folder: that is where the mail shows up.
    this.status = { ...this.status, email: null, zpostWrite: false, zpostWritten: true,
      zpostTo: null, zpostSubject: "", zpostText: "" };
    this._scroll = 0;
    this.render();
  },
};
