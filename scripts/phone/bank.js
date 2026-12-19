/**
 * The Bank: balance, log, transfers, requests and due dates.
 *
 * Methods of the `Agent` class: they are mounted on the class in
 * `phone.js` with `mix()`, so `this` is the window as if they
 * were written inside it. `actions` are the static methods (the
 * `data-action` handlers), `methods` the instance ones.
 */
import {
  APP, MODULE, TYPE, findEddies
} from "../common.js";
import {
  listPlayers, nameForNumber, normalizeNumber, numberOf
} from "../network.js";
import {
  closeRequest, movements, requestsOpen, dueDatesOfMonth
} from "../bank.js";
import {
  labelHidden, initials, numbersHidden
} from "../hiding.js";
import {
  labelWhen, dayOf, moment, todayGame, timeOf
} from "../clock.js";
import {
  send
} from "../traffic.js";
import {
  identity, numberCard, expiryCard
} from "../character.js";
import {
  lodgings, labelHousing, statusHousing, foods
} from "../housing.js";
import {
  instant, secondsToMonthNext
} from "../time.js";

export const methods = {

  /**
   * The Bank. The balance is always read from the sheet: there is no second
   * balance here to keep in step. What the Bank owns is the log of
   * movements.
   */
  /**
   * The Bank: a credit card at the top, the week's flow, and the movements
   * grouped by day.
   *
   * The numbers are **all real** and come from the log: the seven-day
   * flow, the thirty-day totals, the daily totals. There is no filler — if
   * the log is empty, the chart is flat and says so.
   */
  _contextBank() {
    const eddies = findEddies(this.actor);
    const all = [...movements(this.actor)].sort((a, b) => b.when - a.when);

    const filter = ["income", "outgoing"].includes(this.status.filterBank)
      ? this.status.filterBank
      : "all";

    const day = 86400000;
    const today = todayGame();

    // Seven columns, oldest first, on game days. Income above and spending below on the
    // same column, as in the design: the scale is the biggest day,
    // otherwise a single movement fills the chart.
    const week = Array.from({ length: 7 }, (_, i) => {
      const start = today - (6 - i) * day;
      const ofDay = all.filter(v => {
        const ms = moment(v);
        return ms !== null && ms >= start && ms < start + day;
      });
      return {
        label: dayOf(start, { weekday: "short" }).toUpperCase(),
        inside: ofDay.filter(v => v.amount > 0).reduce((s, v) => s + v.amount, 0),
        outside: ofDay.filter(v => v.amount < 0).reduce((s, v) => s - v.amount, 0)
      };
    });
    const most = Math.max(1, ...week.map(g => Math.max(g.inside, g.outside)));

    const fromMonth = all.filter(v => (moment(v) ?? -Infinity) >= today - 30 * day);
    const incomeMonth = fromMonth.filter(v => v.amount > 0).reduce((s, v) => s + v.amount, 0);
    const outgoingMonth = fromMonth.filter(v => v.amount < 0).reduce((s, v) => s - v.amount, 0);

    // Grouped by day, with the day's total on top: that is how a
    // statement is read, not how a list is read.
    const groups = [];
    for (const v of all.slice(0, 60)) {
      if (filter === "income" && v.amount <= 0) continue;
      if (filter === "outgoing" && v.amount >= 0) continue;

      const key = dayOf(moment(v),
        { weekday: "short", day: "2-digit", month: "short" }).toUpperCase();
      let group = groups.find(g => g.day === key);
      if (!group) {
        group = { day: key, balance: 0, rows: [] };
        groups.push(group);
      }
      group.balance += v.amount;
      group.rows.push({
        income: v.amount > 0,
        amount: `${v.amount > 0 ? "+" : "−"}${Math.abs(v.amount)}`,
        mark: v.amount > 0 ? "fa-solid fa-arrow-down" : "fa-solid fa-arrow-up",
        reason: v.reason || game.i18n.localize("CPRX.BankWithoutReason"),
        counterpart: v.counterpart || "",
        time: timeOf(moment(v))
      });
    }
    for (const g of groups) {
      g.balanceText = `${g.balance > 0 ? "+" : g.balance < 0 ? "−" : ""}${Math.abs(g.balance)}`;
      g.positive = g.balance >= 0;
    }

    return {
      viewBank: true,
      labelApp: game.i18n.localize("CPRX.AppBank"),
      iconApp: APP.bank.icon,
      eddies: eddies.value === null ? "—" : eddies.value,
      eddiesKnown: eddies.value !== null,
      eddiesOrigin: eddies.origin ?? game.i18n.localize("CPRX.EddiesNotFound"),
      holder: identity(this.actor).handle,
      numberMy: numberOf(this.actor),
      // The card number is not data: it is cosmetic encryption,
      // derived from the actor's identifier like the serial. Stable,
      // and the same at every opening.
      numberCard: numberCard(this.actor),
      expiryCard: expiryCard(this.actor),
      target: this.status.target ?? "",

      // The transfer panel opens from a button: the Bank is opened to
      // look at the balance, not to send money.
      bankForm: this.status.bankForm ?? "",
      bankSend: this.status.bankForm === "send",
      bankRequest: this.status.bankForm === "request",
      bankRequests: this.status.bankForm === "requests",
      bankDueDates: this.status.bankForm === "dueDates",
      requests: this._contextRequests(),
      dueDates: this.status.bankForm === "dueDates" ? this._contextDueDates(eddies) : null,
      // Sending and requesting have a screen of their own: card, chart and
      // movements disappear until you have finished or cancelled.
      bankSteps: ["send", "request"].includes(this.status.bankForm),
      transfer: ["send", "request"].includes(this.status.bankForm)
        ? this._contextTransfer(this.status.bankForm === "request" ? "ask" : "send")
        : null,
      week: week.map(g => ({
        label: g.label,
        inside: Math.round((g.inside / most) * 100),
        outside: Math.round((g.outside / most) * 100)
      })),
      netWeek: week.reduce((s, g) => s + g.inside - g.outside, 0),
      incomeMonth,
      outgoingMonth,

      filtersBank: [
        { key: "all", label: game.i18n.localize("CPRX.FilterEveryone"), active: filter === "all" },
        { key: "income", label: game.i18n.localize("CPRX.FilterIncome"), active: filter === "income" },
        { key: "outgoing", label: game.i18n.localize("CPRX.FilterOutgoing"), active: filter === "outgoing" }
      ],
      empty: groups.length === 0,
      days: groups
    };
  },

  /** The open requests, ready for the panel and the button. */
  _contextRequests() {
    const hiddenNumbers = numbersHidden(this.actor);
    const open = requestsOpen(this.actor);
    return {
      count: open.length,
      empty: open.length === 0,
      rows: open.slice(0, 20).map(v => {
        const number = normalizeNumber(v.from);
        const name = (hiddenNumbers.has(number) || v.anonymous)
          ? labelHidden()
          : (nameForNumber(this.actor, number) || v.fromName || number);
        return {
          id: v.idEntry,
          name,
          initial: initials(name),
          amount: Math.floor(Number(v.request.amount)),
          reason: v.request.reason || game.i18n.localize("CPRX.BankWithoutReason"),
          when: labelWhen(v)
        };
      })
    };
  },

  /**
   * The due-dates panel: what goes out on the first of the month, when, and
   * whether you can cover it. The maths is that of `dueDatesOfMonth()`.
   */
  _contextDueDates(eddies) {
    const sc = dueDatesOfMonth(this.actor);
    const housing = statusHousing(this.actor);
    const time = instant();
    const first = Date.UTC(time.getUTCFullYear(), time.getUTCMonth() + 1, 1);
    const days = Math.max(1, Math.ceil(secondsToMonthNext(time) / 86400));

    const rows = sc.entries.map(v => {
      if (v.key === "housing") {
        return {
          name: game.i18n.localize("CPRX.DueHome"),
          under: v.free
            ? game.i18n.localize("CPRX.DuePayCompany")
            : `${labelHousing(lodgings()[housing.lodging])} · ${labelHousing(foods()[housing.food])}`,
          amount: v.amount,
          free: v.amount === 0,
          app: "housing"
        };
      }
      if (v.key === "elflines") {
        return {
          name: game.i18n.localize("CPRX.DueElflines"),
          under: v.included ? game.i18n.localize("CPRX.DueIncluded") : game.i18n.localize("CPRX.DueSubscription"),
          amount: v.amount,
          free: v.amount === 0,
          app: "elflines"
        };
      }
      return {
        name: v.name,
        under: game.i18n.localize("CPRX.DueSubscription"),
        amount: v.amount,
        free: false,
        app: v.key.slice(4)
      };
    });

    const balance = eddies.value;
    const after = balance === null ? null : balance - sc.total;
    return {
      data: dayOf(first, { day: "numeric", month: "long", year: "numeric" }),
      days,
      tomorrow: days === 1,
      rows,
      total: sc.total,
      after,
      missing: after !== null && after < 0 ? -after : 0,
      arrears: sc.arrears,
      arrearAmount: sc.arrearAmount,
      // Whoever is not on the GM's table is touched by nobody, and
      // `monthsAuto` off means the GM collects the month.
      auto: game.settings.get(MODULE, "monthsAuto") !== false,
      inTable: listPlayers().some(a => a.id === this.actor.id)
    };
  },
};

export const actions = {

  /** The three pills above the movements: all, income only, spending only. */
  _onFilterBank(event, target) {
    this.status = { ...this.status, filterBank: target.dataset.filter };
    this._scroll = 0;
    this.render();
  },

  /**
   * The four buttons under the card. Each opens a panel and none is
   * fake: sending, requesting, the requests you received, and what will be
   * debited on the first of the month. Pressed twice it closes again
   * — they are toggles, not pages.
   *
   * The third used to be «Card», which showed holder, number and serial
   * already written elsewhere, and the fourth «Dial», which opened the
   * phone keypad: two buttons that meant nothing in a bank.
   */
  _onBankPanel(event, target) {
    const which = target.dataset.panel;
    this.status = {
      ...this.status,
      bankForm: this.status.bankForm === which ? "" : which,
      target: "",
      amount: 0,
      reason: "",
      requestId: null,
      requestFrom: null
    };
    this.render();
  },

  /**
   * «Pay» on a request: the transfer opens already filled in — to whom,
   * how much and why — and still has to be confirmed. It works from the
   * Bank and from the message bubble, which carries the same button.
   */
  _onBankPayRequest(event, target) {
    const entry = requestsOpen(this.actor).find(v => v.idEntry === target.dataset.request);
    if (!entry) return;
    this._go("bank", {
      bankForm: "send",
      target: normalizeNumber(entry.from),
      amount: Math.floor(Number(entry.request.amount)),
      reason: String(entry.request.reason ?? ""),
      requestId: entry.idEntry,
      requestFrom: normalizeNumber(entry.from)
    });
  },

  /** «Ignore»: the request leaves the list. Nothing is sent. */
  async _onBankIgnoreRequest(event, target) {
    if (!this.canWrite) return;
    await closeRequest(this.actor, target.dataset.request);
    this.render();
  },

  /**
   * «Request»: it moves no money, it sends a message. It is the only
   * honest way — asking someone for money is not a transaction, it is a
   * request, and whoever receives it decides.
   */
  async _onBankRequest() {
    if (!this.canWrite) return;

    const howMuch = this._amountWritten();
    const number = this.status.target ?? "";
    const reason = (this.element.querySelector('[name="reason"]')?.value ?? "").trim();

    if (!Number.isFinite(howMuch) || howMuch <= 0) {
      ui.notifications.warn(game.i18n.localize("CPRX.BankAmountNotValid"));
      return;
    }

    const route = await this._route(number);
    if (!route) return;

    await send({
      type: TYPE.SMS,
      from: route.mine,
      to: route.other,
      fromActor: this.actor,
      toActor: route.actorOther,
      toMaster: !!route.toMaster,
      text: game.i18n.format("CPRX.BankRequestText", {
        howMuch,
        reason: reason || game.i18n.localize("CPRX.BankWithoutReason")
      }),
      request: { amount: howMuch, reason }
    });

    this.status = { ...this.status, bankForm: "", target: "", amount: 0 };
    ui.notifications.info(game.i18n.format("CPRX.BankRequestSent", { howMuch }));
    this.render();
  },

  /* ---------------------------------------------------------------- */
  /* Banca                                                             */
  /* ---------------------------------------------------------------- */

  /**
   * Player-to-player transfer. The sender owns their own sheet and debits
   * themselves; they cannot write the credit on the other's sheet, so it
   * travels as a service order and the elected client applies it — the
   * same road as MedScan.
   *
   * The debit comes first: if it fails nothing is sent. The possible hole
   * is the one already known from purchases — money taken and message
   * never sent — and Foundry has no transactions to close it.
   */
  async _onBankSend() {
    await this._runTransfer("bank");
  },
};
