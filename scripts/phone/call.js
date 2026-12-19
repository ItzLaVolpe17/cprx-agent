/**
 * The call: incoming, on the line, multi-party, in the background.
 *
 * Methods of the `Agent` class: they are mounted on the class in
 * `phone.js` with `mix()`, so `this` is the window as if they
 * were written inside it. `actions` are the static methods (the
 * `data-action` handlers), `methods` the instance ones.
 */
import {
  APP, now
} from "../common.js";
import {
  assignNumber, normalizeNumber, numberOf
} from "../network.js";
import {
  initials, hideWith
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
    const fromReply = call.inIncoming;

    // The three labels are decided here: in the template they would become three
    // nested {{#if}} for one word.
    const labelStatus = inProgress ? "CPRX.CallConnected"
      : (fromReply ? "CPRX.CallInIncoming" : "CPRX.CallInOutgoing");
    const labelClose = inProgress ? "CPRX.HangUp"
      : (fromReply ? "CPRX.Decline" : "CPRX.Cancel");

    return {
      viewCall: true,
      // Inside a call the dock is not needed: you hang up, or send it to the
      // background and the dock comes back with everything else.
      dock: null,
      // A call is the phone, whatever App it caught you in.
      appCurrent: "phone",
      labelApp: game.i18n.localize("CPRX.AppPhone"),
      iconApp: APP.phone.icon,
      call: {
        ...call,
        name: call.name || call.number,
        inProgress,
        fromReply,
        // Initials instead of a face: there are no pictures here, and an
        // empty circle would be worse than two letters.
        initials: initials(call.name || call.number),
        labelStatus: game.i18n.localize(labelStatus),
        labelClose: game.i18n.localize(labelClose),
        durationText: `${String(Math.floor(duration / 60)).padStart(2, "0")}:${String(duration % 60).padStart(2, "0")}`
      },
      // People are added only to an open call: inviting someone to a
      // ring you have not answered yet means nothing.
      canAdd: inProgress && this.canWrite,
      ...(this.status.callAdd && inProgress ? this._contextInvite(call) : {})
    };
  },

  /** Who can be pulled into a call in progress. */
  _contextInvite(call) {
    const myNumber = numberOf(this.actor);
    const inside = new Set([...call.members, myNumber]);

    const candidates = readEntries(this.actor, "contacts")
      .filter(v => v.number)
      .map(v => ({ number: normalizeNumber(v.number), name: v.name || v.number }))
      .filter(v => v.number && !inside.has(v.number) && !this._hidden(v.number)
        && !hideWith(this.actor, v.number));

    return {
      invite: true,
      invitable: candidates,
      hasInvitable: candidates.length > 0
    };
  },

  /**
   * The banner of the background call. It lives in `base` because it is
   * rendered outside every view, like the status bar.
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
   * During a call the seconds tick in the DOM, without redrawing: a render
   * a second would reread the whole message log. A ring, instead, dies by
   * itself, so one redraw on expiry is enough.
   */
  _startStopwatch(call) {
    this._stopStopwatch();
    if (!call) return;

    if (call.inProgress && call.answerWhen) {
      // There are two places to write — the call screen and the
      // background banner — and they are never both there at once.
      // `querySelectorAll` as for the clocks: with `querySelector` the
      // banner would stay stuck on the first value.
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

  /** mm:ss from a starting instant. */
  _durationText(start) {
    const seconds = start ? Math.max(0, Math.floor((now() - start) / 1000)) : 0;
    return `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;
  },

  async _onCall(event, target) {
    const typed = this.element.querySelector('[name="composto"]')?.value;
    const route = await this._route(target.dataset.number ?? typed ?? this.status.dialled ?? "");
    if (!route) return;

    await sendCall({
      idCall: foundry.utils.randomID(),
      status: "ring",
      members: [route.mine, route.other],
      from: route.mine,
      fromActor: this.actor
    });

    this.status.dialled = "";
    this._callBackground = null;
    this.render();
  },

  /** Calls everyone in a group chat, in one go. */
  async _onGroupCall() {
    if (!this.canWrite) return;

    const conversation = conversations(this.actor)
      .find(c => c.key === this.status.conversation);
    if (!conversation?.group) return;

    const myNumber = await assignNumber(this.actor);
    if (!myNumber) return;

    const done = await sendCall({
      idCall: foundry.utils.randomID(),
      status: "ring",
      members: conversation.members,
      from: myNumber,
      fromActor: this.actor,
      idGroup: conversation.idGroup,
      nameGroup: conversation.nameGroup
    });
    if (!done) {
      ui.notifications.warn(game.i18n.localize("CPRX.GroupFewMembers"));
      return;
    }

    this._callBackground = null;
    this.render();
  },

  async _onAnswerCall() {
    const call = callCurrent(this.actor);
    if (!call?.inIncoming) return;

    const myNumber = await assignNumber(this.actor);
    if (!myNumber) return;

    await sendCall({
      idCall: call.idCall,
      status: "answer",
      members: call.members,
      from: myNumber,
      fromActor: this.actor,
      idGroup: call.idGroup,
      nameGroup: call.nameGroup
    });
    this._callBackground = null;
    this.render();
  },

  /**
   * Hangs up, refuses or cancels: it depends on where the call stands. In a
   * group it closes **only for me** — the others stay on the line, and the
   * call ends when nobody is left.
   */
  async _onCloseCall() {
    const call = callCurrent(this.actor);
    if (!call) return;

    const myNumber = await assignNumber(this.actor);
    if (!myNumber) return;

    const seconds = call.answerWhen
      ? Math.round((now() - call.answerWhen) / 1000)
      : 0;

    await sendCall({
      idCall: call.idCall,
      status: call.myStatus === "ring"
        ? (call.inIncoming ? "declined" : "missed")
        : "closed",
      members: call.members,
      from: myNumber,
      fromActor: this.actor,
      idGroup: call.idGroup,
      nameGroup: call.nameGroup,
      duration: `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`
    });

    this._callBackground = null;
    this.status.callAdd = false;
    this.render();
  },

  /* --- calls: adding people and sending them to the background --- */

  _onCallAdd() {
    this.status.callAdd = !this.status.callAdd;
    this.render();
  },

  /**
   * Adds someone to a call already open: an entry goes out with the
   * widened member list, and from then on that is the one that counts.
   */
  async _onCallInvite() {
    const call = callCurrent(this.actor);
    if (!call) return;

    const myNumber = await assignNumber(this.actor);
    if (!myNumber) return;

    const checked = [...this.element.querySelectorAll('[name^="invite-"]')]
      .filter(c => c.checked)
      .map(c => normalizeNumber(c.name.slice("invite-".length)));

    const written = (this.element.querySelector('[name="inviteNumbers"]')?.value ?? "")
      .split(/[,;\s]+/)
      .map(n => normalizeNumber(n))
      .filter(Boolean);

    const added = [...new Set([...checked, ...written])]
      .filter(n => n && !call.members.includes(n));

    if (!added.length) {
      ui.notifications.warn(game.i18n.localize("CPRX.CallNoInvited"));
      return;
    }

    // Whoever hides their number from someone cannot bring them into a
    // group call: in there the number shows, as in groups.
    if (added.some(n => hideWith(this.actor, n))) {
      ui.notifications.warn(game.i18n.localize("CPRX.GroupNothingHidden"));
      return;
    }

    await sendCall({
      idCall: call.idCall,
      status: "ring",
      members: [...call.members, ...added],
      from: myNumber,
      fromActor: this.actor,
      idGroup: call.idGroup,
      nameGroup: call.nameGroup
    });

    this.status.callAdd = false;
    this.render();
  },

  /**
   * The call goes to the background: it stays open, but the phone is usable
   * again. It lives on the instance and not in `status` because `_vai()`
   * resets `status`, and moving between Apps must not bring back the
   * full-screen view.
   *
   * **Only a call you have already answered** goes there: an incoming ring
   * always takes the screen, as on a phone.
   */
  _onCallToBackground() {
    const call = callCurrent(this.actor);
    if (!call?.connected) return;

    this._callBackground = call.idCall;
    this.status.callAdd = false;
    this.render();
  },

  _onCallOpen() {
    this._callBackground = null;
    this.render();
  },
};
