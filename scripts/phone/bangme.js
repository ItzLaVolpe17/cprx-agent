/**
 * BangMe!, transfers between Agents.
 *
 * Methods of the `Agent` class: they are mounted on the class in
 * `phone.js` with `mix()`, so `this` is the window as if they
 * were written inside it. `actions` are the static methods (the
 * `data-action` handlers), `methods` the instance ones.
 */
import {
  APP_PURCHASABLE, TYPE, credit, now, findEddies
} from "../common.js";
import {
  nameForNumber, normalizeNumber
} from "../network.js";
import {
  closeRequest, markMovement
} from "../bank.js";
import {
  labelHidden, initials, numbersHidden
} from "../hiding.js";
import {
  timeWorld
} from "../clock.js";
import {
  send
} from "../traffic.js";
import {
  identity
} from "../character.js";
import {
  readEntries
} from "../data.js";

export const methods = {

  /**
   * BangMe!: «transfer money between two Agents with the app installed». The
   * money is the sheet's and the road is the Bank's — `credit()` on one
   * side, the envelope with `credit` on the other. Only the gesture changes
   * here: ready-made amounts and recipients taken from the contacts.
   */
  _contextBangme() {
    const eddies = findEddies(this.actor);
    return {
      viewBangme: true,
      eddies: eddies.value,
      eddiesKnown: eddies.value !== null,
      transfer: this._contextTransfer("send")
    };
  },

  /**
   * Sending or requesting money, in three steps: to whom, how much, confirm.
   * BangMe and the Bank's two panels use it; they used to be three different
   * forms for the same thing — and the Bank's was three unnamed fields.
   *
   * One step at a time: until you have picked whom, «how much» is not there.
   * The button at the bottom says the whole sentence — «Send 200 E$ to
   * Rogue» — so before pressing it you can read what will happen.
   *
   * The recipient is picked by tapping the contacts, or by typing a number.
   * A hidden number stays `???`: the number goes only in `data-number`.
   */
  _contextTransfer(mode) {
    const hiddenNumbers = numbersHidden(this.actor);
    const chosen = normalizeNumber(this.status.target ?? "");
    const amount = Math.max(0, Math.floor(Number(this.status.amount) || 0));
    const eddies = findEddies(this.actor);

    const nameOf = (number) => hiddenNumbers.has(number)
      ? labelHidden()
      : (nameForNumber(this.actor, number) || number);

    const recipients = readEntries(this.actor, "contacts")
      .filter(v => v.number)
      .map(v => {
        const number = normalizeNumber(v.number);
        const hidden = hiddenNumbers.has(number);
        const name = hidden ? labelHidden() : (v.name || number);
        return { number, name, initial: initials(name), under: hidden ? "" : number };
      });

    const who = chosen ? nameOf(chosen) : "";
    const format = mode === "ask" ? "CPRX.TransferAsk" : "CPRX.TransferSend";
    const left = eddies.value === null ? null : eddies.value - amount;

    return {
      ask: mode === "ask",
      recipients,
      empty: recipients.length === 0,
      chosen: chosen ? { name: who, initial: initials(who) } : null,
      amount: amount || "",
      amounts: [50, 200, 1000, 5000].map(v => ({
        value: v,
        label: v >= 1000 ? `${v / 1000}K` : String(v),
        chosen: amount === v
      })),
      ready: !!chosen && amount > 0,
      // When paying a request the reason arrives already written.
      reason: this.status.reason ?? "",
      who: who,
      format,
      label: amount > 0
        ? game.i18n.format(format, { howMuch: amount, who: who })
        : game.i18n.localize("CPRX.TransferPutAmount"),
      // How much you have left afterwards: whoever requests spends nothing.
      left: mode === "ask" || left === null ? null : left,
      balance: eddies.value,
      under: mode !== "ask" && left !== null && left < 0
    };
  },

  /**
   * There is one transfer, for BangMe and for the Bank: I debit myself,
   * and the credit travels on the envelope because I cannot write on
   * someone else's sheet — the elected client applies it, the same road as
   * MedScan. The debit comes first: if it fails nothing is sent. The
   * possible hole is the one already known from purchases — money taken and
   * message never sent — and Foundry has no transactions to close it.
   */
  async _runTransfer(app) {
    if (!this.canWrite) return;

    const howMuch = this._amountWritten();
    if (!Number.isFinite(howMuch) || howMuch <= 0) {
      ui.notifications.warn(game.i18n.localize("CPRX.BankAmountNotValid"));
      return;
    }

    const route = await this._route(this.status.target ?? "");
    if (!route) return;
    // The GM's free number has no sheet: there is nowhere to
    // credit. The Bank used to try and broke halfway.
    if (!route.actorOther) {
      ui.notifications.warn(game.i18n.localize("CPRX.TransferNoAccount"));
      return;
    }

    const eddies = findEddies(this.actor);
    if (eddies.value === null || eddies.value < howMuch) {
      ui.notifications.warn(game.i18n.localize("CPRX.MoneyInsufficient"));
      return;
    }

    const label = (this.element.querySelector('[name="reason"]')?.value ?? "").trim();
    const reason = label || (app === "bangme"
      ? game.i18n.localize("CPRX.BangReason")
      : game.i18n.localize("CPRX.BankWithoutReason"));

    if (!(await credit(this.actor, -howMuch, reason))) {
      ui.notifications.error(game.i18n.localize("CPRX.EddiesNotWritable"));
      return;
    }

    await markMovement(this.actor, {
      id: foundry.utils.randomID(),
      when: now(), world: timeWorld(),
      amount: -howMuch,
      reason,
      counterpart: identity(route.actorOther).handle
    });

    await send({
      type: TYPE.SERVICE,
      app,
      title: app === "bangme"
        ? APP_PURCHASABLE.bangme.name
        : game.i18n.localize("CPRX.AppBank"),
      from: route.mine,
      to: route.other,
      fromActor: this.actor,
      toActor: route.actorOther,
      text: game.i18n.format("CPRX.BankReceived", { howMuch, from: identity(this.actor).handle }),
      credit: {
        target: route.actorOther.id,
        amount: howMuch,
        reason,
        counterpart: identity(this.actor).handle
      }
    });

    // If the transfer pays a request, and goes to whoever made it, the
    // request closes. With the recipient changed, it stays open.
    if (this.status.requestId && normalizeNumber(route.other) === this.status.requestFrom) {
      await closeRequest(this.actor, this.status.requestId);
    }

    // Done: back to the first step, and the Bank goes back to the account.
    this.status = {
      ...this.status, amount: 0, target: "", bankForm: "",
      reason: "", requestId: null, requestFrom: null
    };
    ui.notifications.info(game.i18n.format("CPRX.BankSent", { howMuch }));
    this.render();
  },

  /** The amount field changes: status, pills, button and remaining balance. */
  _writeAmount(value) {
    const howMuch = Math.max(0, Math.floor(Number(value) || 0));
    this.status.amount = howMuch;
    for (const p of this.element.querySelectorAll("[data-action='transferAmount']")) {
      p.classList.toggle("active", Number(p.dataset.amount) === howMuch);
    }
    const cta = this.element.querySelector("[data-transfer-cta]");
    if (cta) {
      cta.textContent = howMuch > 0
        ? game.i18n.format(cta.dataset.format, { howMuch, who: cta.dataset.who })
        : game.i18n.localize("CPRX.TransferPutAmount");
      cta.classList.toggle("download", howMuch <= 0);
    }
    const rest = this.element.querySelector("[data-transfer-left]");
    if (rest) {
      const after = Number(rest.dataset.balance) - howMuch;
      rest.textContent = game.i18n.format("CPRX.TransferLeft", { howMuch: after });
      rest.classList.toggle("critical", after < 0);
    }
  },

  /** The amount of the «how much» step: the field wins over the pill. */
  _amountWritten() {
    const field = this.element.querySelector('[name="amount"]')?.value;
    return Math.floor(Number(field || this.status.amount || 0));
  },
};

export const actions = {

  /* --- BangMe! ------------------------------------------------------ */

  /** «To whom» step: you tap a contacts row. Empty means «change». */
  _onTransferTo(event, target) {
    this.status = { ...this.status, target: target.dataset.number ?? "" };
    this.render();
  },

  /** «To whom» step, with the number typed by hand instead of taken from the contacts. */
  _onTransferNumber() {
    const number = normalizeNumber(this.element.querySelector('[name="transferNumber"]')?.value ?? "");
    if (!number) {
      ui.notifications.warn(game.i18n.localize("CPRX.NumberNotValid"));
      return;
    }
    this.status = { ...this.status, target: number };
    this.render();
  },

  /** «How much» step: the ready-made amount pills. */
  _onTransferAmount(event, target) {
    this.status = { ...this.status, amount: Number(target.dataset.amount) || 0 };
    this.render();
  },

  /**
   * The transfer is the Bank's: I debit myself, and the credit travels on
   * the envelope because I cannot write on someone else's sheet. The debit
   * comes first: if it fails nothing is sent.
   */
  async _onBangSend() {
    await this._runTransfer("bangme");
  },
};
