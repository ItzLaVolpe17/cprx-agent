/**
 * BangMe!, i trasferimenti fra Agent.
 *
 * Metodi della classe `Agent`: si montano sulla classe in
 * `finestra.js` con `mescola()`, quindi `this` e' la finestra come se
 * fossero scritti dentro. `azioni` sono i metodi statici (i gestori di
 * `data-action`), `metodi` quelli dell'istanza.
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
   * BangMe!: «trasferire denaro tra due Agent con l'app installata». I soldi
   * sono quelli della scheda e la strada e' quella della Banca — `accredita()`
   * da una parte, la busta con `accredito` dall'altra. Qui cambia solo il
   * gesto: importi pronti e i destinatari presi dalla rubrica.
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
   * Mandare o chiedere soldi, in tre passi: a chi, quanto, conferma. Lo usano
   * BangMe e i due pannelli della Banca, che prima erano tre moduli diversi
   * per la stessa cosa — e quello della Banca erano tre campi senza nome.
   *
   * Un passo alla volta: finche' non hai scelto a chi, «quanto» non c'e'.
   * Il tasto in fondo dice tutta la frase — «Invia 200 eb a Rogue» — cosi'
   * prima di premerlo si legge cosa succedera'.
   *
   * Il destinatario si sceglie toccando la rubrica, o scrivendo un numero.
   * Un numero coperto resta `???`: il numero va solo in `data-numero`.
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

    const chi = chosen ? nameOf(chosen) : "";
    const format = mode === "ask" ? "CPRX.TransferAsk" : "CPRX.TransferSend";
    const left = eddies.value === null ? null : eddies.value - amount;

    return {
      ask: mode === "ask",
      recipients,
      empty: recipients.length === 0,
      chosen: chosen ? { name: chi, initial: initials(chi) } : null,
      amount: amount || "",
      amounts: [50, 200, 1000, 5000].map(v => ({
        value: v,
        label: v >= 1000 ? `${v / 1000}K` : String(v),
        chosen: amount === v
      })),
      ready: !!chosen && amount > 0,
      // Pagando una richiesta la causale arriva gia' scritta.
      reason: this.status.reason ?? "",
      who: chi,
      format,
      label: amount > 0
        ? game.i18n.format(format, { howMuch: amount, who: chi })
        : game.i18n.localize("CPRX.TransferPutAmount"),
      // Quanto ti resta dopo: chi chiede non spende niente.
      left: mode === "ask" || left === null ? null : left,
      balance: eddies.value,
      under: mode !== "ask" && left !== null && left < 0
    };
  },

  /**
   * Il trasferimento e' uno solo, per BangMe e per la Banca: mi addebito da
   * solo, e l'accredito viaggia sulla busta perche' sulla scheda di un altro
   * non posso scrivere — lo applica il client eletto, la stessa strada di
   * MedScan. L'addebito viene prima: se fallisce non parte niente. Il buco
   * possibile e' quello gia' noto degli acquisti — soldi tolti e messaggio
   * mai partito — e Foundry non ha transazioni per chiuderlo.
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
    // Il numero libero del master non ha una scheda: non c'e' dove
    // accreditare. Prima la Banca ci provava e si rompeva a meta'.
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

    // Se il bonifico paga una richiesta, e va a chi l'ha fatta, la
    // richiesta si chiude. Cambiato il destinatario, resta aperta.
    if (this.status.requestId && normalizeNumber(route.other) === this.status.requestFrom) {
      await closeRequest(this.actor, this.status.requestId);
    }

    // Fatto: si torna al primo passo, e la Banca torna al conto.
    this.status = {
      ...this.status, amount: 0, target: "", bankForm: "",
      reason: "", requestId: null, requestFrom: null
    };
    ui.notifications.info(game.i18n.format("CPRX.BankSent", { howMuch }));
    this.render();
  },

  /** Il campo dell'importo cambia: stato, pillole, tasto e saldo che resta. */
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

  /** L'importo del passo «quanto»: il campo vince sulla pillola. */
  _amountWritten() {
    const field = this.element.querySelector('[name="amount"]')?.value;
    return Math.floor(Number(field || this.status.amount || 0));
  },
};

export const actions = {

  /* --- BangMe! ------------------------------------------------------ */

  /** Passo «a chi»: tocchi una riga della rubrica. Vuoto vuol dire «cambia». */
  _onTransferTo(event, target) {
    this.status = { ...this.status, target: target.dataset.number ?? "" };
    this.render();
  },

  /** Passo «a chi», col numero scritto a mano invece che preso dalla rubrica. */
  _onTransferNumber() {
    const number = normalizeNumber(this.element.querySelector('[name="transferNumber"]')?.value ?? "");
    if (!number) {
      ui.notifications.warn(game.i18n.localize("CPRX.NumberNotValid"));
      return;
    }
    this.status = { ...this.status, target: number };
    this.render();
  },

  /** Passo «quanto»: le pillole degli importi pronti. */
  _onTransferAmount(event, target) {
    this.status = { ...this.status, amount: Number(target.dataset.amount) || 0 };
    this.render();
  },

  /**
   * Il trasferimento e' quello della Banca: mi addebito da solo, e
   * l'accredito viaggia sulla busta perche' sulla scheda di un altro non
   * posso scrivere. L'addebito viene prima: se fallisce non parte niente.
   */
  async _onBangSend() {
    await this._runTransfer("bangme");
  },
};
