/**
 * ZPost, la posta.
 *
 * Metodi della classe `Agent`: si montano sulla classe in
 * `finestra.js` con `mescola()`, quindi `this` e' la finestra come se
 * fossero scritti dentro. `azioni` sono i metodi statici (i gestori di
 * `data-action`), `metodi` quelli dell'istanza.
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
   * Chi firma una mail. Coperto resta `???`; una mail del master porta la
   * firma che ha scelto lui — «Arasaka · Risorse Umane» — e non il nome
   * che il giocatore ha dato in rubrica al numero libero: su una mail il
   * mittente e' quello che c'e' scritto, ed e' il master a scriverlo.
   */
  _senderMail(v) {
    if (this._hidden(v.from, !!v.anonymous)) return labelHidden();
    if (v.fromMaster && v.fromName) return v.fromName;
    return this._nameFromNumber(v.from, v.fromName);
  },

  /**
   * ZPost: la posta. E' corrispondenza come gli SMS — stesso filo, stesso
   * ufficio postale — ma con un oggetto e un testo lungo, e per questo non
   * si mescola ai messaggi: `TIPO.EMAIL` la tiene separata in tutte e due
   * le direzioni.
   */
  _contextZpost() {
    // `traffico()` torna le voci grezze: `uscente` lo calcola chi le usa —
    // `conversazioni()` per gli SMS, questa funzione per la posta.
    const entries = traffic(this.actor)
      .filter(v => v.type === TYPE.EMAIL)
      .map(v => ({ ...v, outgoing: v.fromActor === this.actor.id }));
    const read = mailRead(this.actor);
    const withoutSubject = game.i18n.localize("CPRX.ZpostWithoutSubject");
    const when = (entry) => momentText(moment(entry));
    const recipientOf = (v) => this._nameFromNumber(v.to, v.toName);

    // Scrivere ha una schermata sua: in fondo a un elenco di mail un modulo
    // sempre aperto era la stessa riga di troppo che c'era nei Messaggi.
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
        // Chi risponde non sceglie il destinatario, e non lo vede scritto
        // in un campo: di un numero coperto si mostra solo `???`, e il
        // numero vero resta in `stato.zpostA`, che non si rende.
        zpostAnswer: answer ? { name: answer.name } : null,
        zpostContacts: contacts,
        haContacts: contacts.length > 0,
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
        const chi = v.outgoing ? recipientOf(v) : this._senderMail(v);
        return {
          idEntry: v.idEntry,
          who: chi,
          initial: initials(chi),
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

  /** La mail aperta, per chi risponde o inoltra. */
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
   * Rispondere: il destinatario e' chi ti ha scritto, e l'oggetto prende
   * «Re: » una volta sola. Il numero sta in `stato.zpostA` e non in un
   * campo: un numero coperto non deve finire scritto nel modulo — prima ci
   * finiva, ed era l'unico posto dell'Agent dove la copertura cadeva.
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
   * Inoltrare: il testo viaggia con la sua intestazione, il destinatario lo
   * scegli tu. Un mittente coperto resta `???` anche dentro l'inoltro.
   */
  _onZpostForward() {
    const mail = this._mailOpen();
    if (!mail) return;
    const outgoing = mail.fromActor === this.actor.id;
    const da = outgoing ? game.i18n.localize("CPRX.ZpostMe") : this._senderMail(mail);
    const subject = String(mail.subject ?? "").replace(/^\s*(fwd?|i)\s*:\s*/i, "").trim();
    const header = game.i18n.format("CPRX.ZpostForwardHead",
      { from: da, when: momentText(moment(mail)) });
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
    // Dopo l'invio si torna alle inviate: e' li' che la mail compare.
    this.status = { ...this.status, email: null, zpostWrite: false, zpostWritten: true,
      zpostTo: null, zpostSubject: "", zpostText: "" };
    this._scroll = 0;
    this.render();
  },
};
