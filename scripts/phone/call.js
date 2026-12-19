/**
 * La chiamata: in arrivo, in linea, a piu' capi, in secondo piano.
 *
 * Metodi della classe `Agent`: si montano sulla classe in
 * `finestra.js` con `mescola()`, quindi `this` e' la finestra come se
 * fossero scritti dentro. `azioni` sono i metodi statici (i gestori di
 * `data-action`), `metodi` quelli dell'istanza.
 */
import {
  APP, now
} from "../common.js";
import {
  assignNumber, normalizeNumber, numberOf
} from "../network.js";
import {
  initials, nascondoWith
} from "../hiding.js";
import {
  conversations
} from "../traffic.js";
import {
  callCurrent, sendCall
} from "../calls.js";
import {
  readEntries
} from "../data.js";
import {
  Agent
} from "../phone.js";

export const methods = {

  _contextCall(call) {
    const duration = call.answerWhen
      ? Math.floor((now() - call.answerWhen) / 1000)
      : 0;

    const inProgress = call.connected;
    const fromRispondere = call.inIncoming;

    // Le tre etichette si decidono qui: nel template diventerebbero tre
    // {{#if}} annidati per una parola.
    const labelStatus = inProgress ? "CPRX.CallConnected"
      : (fromRispondere ? "CPRX.CallInIncoming" : "CPRX.CallInOutgoing");
    const labelClose = inProgress ? "CPRX.HangUp"
      : (fromRispondere ? "CPRX.Decline" : "CPRX.Cancel");

    return {
      viewCall: true,
      // Dentro una chiamata il dock non serve: si riaggancia, o si manda in
      // secondo piano e il dock torna con tutto il resto.
      dock: null,
      // Una chiamata e' il telefono, da qualunque App ti abbia sorpreso.
      appCurrent: "phone",
      labelApp: game.i18n.localize("CPRX.AppPhone"),
      iconApp: APP.phone.icon,
      call: {
        ...call,
        name: call.name || call.number,
        inProgress,
        fromRispondere,
        // Le iniziali al posto della faccia: qui non ci sono immagini, e un
        // cerchio vuoto sarebbe peggio di due lettere.
        initials: initials(call.name || call.number),
        labelStatus: game.i18n.localize(labelStatus),
        labelClose: game.i18n.localize(labelClose),
        durationText: `${String(Math.floor(duration / 60)).padStart(2, "0")}:${String(duration % 60).padStart(2, "0")}`
      },
      // Si aggiunge gente solo a chiamata aperta: invitare qualcuno a uno
      // squillo che non hai ancora risposto non vuol dire niente.
      canAdd: inProgress && this.canWrite,
      ...(this.status.callAdd && inProgress ? this._contextInvite(call) : {})
    };
  },

  /** Chi si puo' tirare dentro a una chiamata in corso. */
  _contextInvite(call) {
    const mio = numberOf(this.actor);
    const inside = new Set([...call.members, mio]);

    const candidates = readEntries(this.actor, "contacts")
      .filter(v => v.number)
      .map(v => ({ number: normalizeNumber(v.number), name: v.name || v.number }))
      .filter(v => v.number && !inside.has(v.number) && !this._hidden(v.number)
        && !nascondoWith(this.actor, v.number));

    return {
      invite: true,
      invitable: candidates,
      haInvitable: candidates.length > 0
    };
  },

  /**
   * La striscia della chiamata in secondo piano. Sta in `base` perche' si
   * rende fuori da ogni vista, come la barra di stato.
   */
  _contextBarCall(call) {
    return {
      callBar: {
        name: call.name || call.number,
        group: call.group,
        howMany: call.participants.filter(p => p.inLine).length + 1,
        durationText: Agent._durationText(call.answerWhen)
      }
    };
  },

  /**
   * Durante una chiamata il secondo scorre nel DOM, senza ridisegnare: un
   * render al secondo rileggerebbe tutto il registro dei messaggi. Uno
   * squillo, invece, si spegne da solo, quindi basta un ridisegno a scadenza.
   */
  _startStopwatch(call) {
    this._stopStopwatch();
    if (!call) return;

    if (call.inProgress && call.answerWhen) {
      // I punti da scrivere sono due — la schermata di chiamata e la
      // striscia del secondo piano — e non ci sono mai tutti e due insieme.
      // `querySelectorAll` come per gli orologi: con `querySelector` la
      // striscia resterebbe ferma sul primo valore.
      const write = () => {
        const fields = this.element?.querySelectorAll("[data-duration]");
        if (!fields?.length) return;
        const seconds = Math.floor((now() - call.answerWhen) / 1000);
        const text =
          `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;
        for (const field of fields) field.textContent = text;
      };
      write();
      this._stopwatch = window.setInterval(write, 1000);
      return;
    }

    if (call.expiresIn > 0) {
      this._stopwatch = window.setTimeout(() => this.refresh(), call.expiresIn + 250);
    }
  },

  _stopStopwatch() {
    if (this._stopwatch) {
      window.clearInterval(this._stopwatch);
      window.clearTimeout(this._stopwatch);
    }
    this._stopwatch = null;
  },
};

export const actions = {

  /** mm:ss da un istante di partenza. */
  _durationText(da) {
    const seconds = da ? Math.max(0, Math.floor((now() - da) / 1000)) : 0;
    return `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;
  },

  async _onCall(event, target) {
    const digitato = this.element.querySelector('[name="composto"]')?.value;
    const route = await this._route(target.dataset.number ?? digitato ?? this.status.composto ?? "");
    if (!route) return;

    await sendCall({
      idCall: foundry.utils.randomID(),
      status: "ring",
      members: [route.mine, route.other],
      from: route.mine,
      fromActor: this.actor
    });

    this.status.composto = "";
    this._callWallpaper = null;
    this.render();
  },

  /** Chiama tutti quelli di una chat di gruppo, in un colpo solo. */
  async _onGroupCall() {
    if (!this.canWrite) return;

    const conversation = conversations(this.actor)
      .find(c => c.key === this.status.conversation);
    if (!conversation?.group) return;

    const mio = await assignNumber(this.actor);
    if (!mio) return;

    const done = await sendCall({
      idCall: foundry.utils.randomID(),
      status: "ring",
      members: conversation.members,
      from: mio,
      fromActor: this.actor,
      idGroup: conversation.idGroup,
      nameGroup: conversation.nameGroup
    });
    if (!done) {
      ui.notifications.warn(game.i18n.localize("CPRX.GroupFewMembers"));
      return;
    }

    this._callWallpaper = null;
    this.render();
  },

  async _onAnswerCall() {
    const call = callCurrent(this.actor);
    if (!call?.inIncoming) return;

    const mio = await assignNumber(this.actor);
    if (!mio) return;

    await sendCall({
      idCall: call.idCall,
      status: "answer",
      members: call.members,
      from: mio,
      fromActor: this.actor,
      idGroup: call.idGroup,
      nameGroup: call.nameGroup
    });
    this._callWallpaper = null;
    this.render();
  },

  /**
   * Riaggancia, rifiuta o annulla: dipende da dove sta la chiamata. In un
   * gruppo chiude **solo per me** — gli altri restano in linea, e la
   * chiamata finisce quando non ne resta nessuno.
   */
  async _onCloseCall() {
    const call = callCurrent(this.actor);
    if (!call) return;

    const mio = await assignNumber(this.actor);
    if (!mio) return;

    const seconds = call.answerWhen
      ? Math.round((now() - call.answerWhen) / 1000)
      : 0;

    await sendCall({
      idCall: call.idCall,
      status: call.myStatus === "ring"
        ? (call.inIncoming ? "declined" : "missed")
        : "closed",
      members: call.members,
      from: mio,
      fromActor: this.actor,
      idGroup: call.idGroup,
      nameGroup: call.nameGroup,
      duration: `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`
    });

    this._callWallpaper = null;
    this.status.callAdd = false;
    this.render();
  },

  /* --- chiamate: aggiungere gente e mandarle in secondo piano --- */

  _onCallAdd() {
    this.status.callAdd = !this.status.callAdd;
    this.render();
  },

  /**
   * Aggiunge qualcuno a una chiamata gia' aperta: parte una voce con
   * l'elenco dei membri allargato, e da li' in poi e' quello che vale.
   */
  async _onCallInvite() {
    const call = callCurrent(this.actor);
    if (!call) return;

    const mio = await assignNumber(this.actor);
    if (!mio) return;

    const checked = [...this.element.querySelectorAll('[name^="invite-"]')]
      .filter(c => c.checked)
      .map(c => normalizeNumber(c.name.slice("invite-".length)));

    const scritti = (this.element.querySelector('[name="inviteNumbers"]')?.value ?? "")
      .split(/[,;\s]+/)
      .map(n => normalizeNumber(n))
      .filter(Boolean);

    const added = [...new Set([...checked, ...scritti])]
      .filter(n => n && !call.members.includes(n));

    if (!added.length) {
      ui.notifications.warn(game.i18n.localize("CPRX.CallNoInvited"));
      return;
    }

    // Chi nasconde il numero verso qualcuno non se lo puo' portare in
    // chiamata di gruppo: li' dentro il numero si vede, come nei gruppi.
    if (added.some(n => nascondoWith(this.actor, n))) {
      ui.notifications.warn(game.i18n.localize("CPRX.GroupNothingHidden"));
      return;
    }

    await sendCall({
      idCall: call.idCall,
      status: "ring",
      members: [...call.members, ...added],
      from: mio,
      fromActor: this.actor,
      idGroup: call.idGroup,
      nameGroup: call.nameGroup
    });

    this.status.callAdd = false;
    this.render();
  },

  /**
   * La chiamata va in secondo piano: resta aperta, ma il telefono torna
   * usabile. Sta sull'istanza e non in `stato` perche' `_vai()` azzera
   * `stato`, e girare fra le App non deve far ripartire la schermata a
   * schermo intero.
   *
   * Ci va **solo una chiamata a cui hai gia' risposto**: uno squillo in
   * arrivo prende sempre lo schermo, come su un telefono.
   */
  _onCallToBackground() {
    const call = callCurrent(this.actor);
    if (!call?.connected) return;

    this._callWallpaper = call.idCall;
    this.status.callAdd = false;
    this.render();
  },

  _onCallOpen() {
    this._callWallpaper = null;
    this.render();
  },
};
