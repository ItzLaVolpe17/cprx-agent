/**
 * La Banca: saldo, registro, invii, richieste e scadenze.
 *
 * Metodi della classe `Agent`: si montano sulla classe in
 * `finestra.js` con `mescola()`, quindi `this` e' la finestra come se
 * fossero scritti dentro. `azioni` sono i metodi statici (i gestori di
 * `data-action`), `metodi` quelli dell'istanza.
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
   * La Banca. Il saldo si legge dalla scheda, sempre: qui non c'e' un
   * secondo saldo da tenere allineato. Quello che la Banca possiede e' il
   * registro dei movimenti.
   */
  /**
   * La Banca: una carta di credito in cima, il flusso della settimana, e i
   * movimenti raggruppati per giorno.
   *
   * I numeri sono **tutti veri** e vengono dal registro: il flusso dei sette
   * giorni, i totali di trenta, i totali di giornata. Non c'e' niente di
   * riempitivo — se il registro e' vuoto, il grafico e' piatto e lo dice.
   */
  _contextBank() {
    const eddies = findEddies(this.actor);
    const all = [...movements(this.actor)].sort((a, b) => b.when - a.when);

    const filter = ["income", "outgoing"].includes(this.status.filterBank)
      ? this.status.filterBank
      : "all";

    const day = 86400000;
    const today = todayGame();

    // Sette colonne, dalla piu' vecchia, sui giorni del gioco. Entrate sopra e uscite sotto sulla
    // stessa colonna, come nel progetto: la scala e' il giorno piu' grosso,
    // altrimenti un solo movimento riempie il grafico.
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
    const piu = Math.max(1, ...week.map(g => Math.max(g.inside, g.outside)));

    const fromMonth = all.filter(v => (moment(v) ?? -Infinity) >= today - 30 * day);
    const incomeMonth = fromMonth.filter(v => v.amount > 0).reduce((s, v) => s + v.amount, 0);
    const outgoingMonth = fromMonth.filter(v => v.amount < 0).reduce((s, v) => s - v.amount, 0);

    // Raggruppati per giorno, col totale della giornata in testa: e' come
    // si legge un estratto conto, non come si legge una lista.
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
        ora: timeOf(moment(v))
      });
    }
    for (const g of groups) {
      g.balanceText = `${g.balance > 0 ? "+" : g.balance < 0 ? "−" : ""}${Math.abs(g.balance)}`;
      g.positivo = g.balance >= 0;
    }

    return {
      viewBank: true,
      labelApp: game.i18n.localize("CPRX.AppBank"),
      iconApp: APP.bank.icon,
      eddies: eddies.value === null ? "—" : eddies.value,
      eddiesKnown: eddies.value !== null,
      eddiesOrigin: eddies.origin ?? game.i18n.localize("CPRX.EddiesNotFound"),
      intestatario: identity(this.actor).handle,
      numberMy: numberOf(this.actor),
      // Il numero della carta non e' un dato: e' cifratura di facciata,
      // ricavata dall'identificativo dell'attore come il seriale. Stabile,
      // e uguale a ogni apertura.
      numberCard: numberCard(this.actor),
      expiryCard: expiryCard(this.actor),
      target: this.status.target ?? "",

      // Il pannello del bonifico si apre da un tasto: la Banca si apre per
      // guardare il saldo, non per mandare soldi.
      bankForm: this.status.bankForm ?? "",
      bankSend: this.status.bankForm === "send",
      bankRequest: this.status.bankForm === "request",
      bankRequests: this.status.bankForm === "requests",
      bankDueDates: this.status.bankForm === "dueDates",
      requests: this._contextRequests(),
      dueDates: this.status.bankForm === "dueDates" ? this._contextDueDates(eddies) : null,
      // Mandare e chiedere hanno una schermata loro: carta, grafico e
      // movimenti spariscono finche' non hai finito o annullato.
      bankSteps: ["send", "request"].includes(this.status.bankForm),
      transfer: ["send", "request"].includes(this.status.bankForm)
        ? this._contextTransfer(this.status.bankForm === "request" ? "ask" : "send")
        : null,
      week: week.map(g => ({
        label: g.label,
        inside: Math.round((g.inside / piu) * 100),
        outside: Math.round((g.outside / piu) * 100)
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

  /** Le richieste aperte, pronte per il pannello e per il tasto. */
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
   * Il pannello delle scadenze: cosa parte il primo del mese, quando, e se
   * ci stai dentro. I conti sono quelli di `scadenzeDelMese()`.
   */
  _contextDueDates(eddies) {
    const sc = dueDatesOfMonth(this.actor);
    const housing = statusHousing(this.actor);
    const ora = instant();
    const first = Date.UTC(ora.getUTCFullYear(), ora.getUTCMonth() + 1, 1);
    const days = Math.max(1, Math.ceil(secondsToMonthNext(ora) / 86400));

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
      // Chi non e' nel tavolo del master non lo tocca nessuno, e
      // `mesiAuto` spento vuol dire che il mese lo riscuote il master.
      auto: game.settings.get(MODULE, "monthsAuto") !== false,
      inTable: listPlayers().some(a => a.id === this.actor.id)
    };
  },
};

export const actions = {

  /** Le tre pillole sopra i movimenti: tutti, solo entrate, solo uscite. */
  _onFilterBank(event, target) {
    this.status = { ...this.status, filterBank: target.dataset.filter };
    this._scroll = 0;
    this.render();
  },

  /**
   * I quattro tasti sotto la carta. Ognuno apre un pannello e nessuno e'
   * finto: mandare, chiedere, le richieste che ti sono arrivate, e quello
   * che ti verra' addebitato il primo del mese. Premuto due volte richiude
   * — sono interruttori, non pagine.
   *
   * Prima il terzo era «Carta», che mostrava intestatario, numero e seriale
   * gia' scritti altrove, e il quarto «Componi», che apriva il tastierino
   * del telefono: due tasti che in una banca non volevano dire niente.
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
   * «Paga» su una richiesta: si apre il bonifico gia' compilato — a chi,
   * quanto e perche' — e resta da confermare. Funziona dalla Banca e dalla
   * bolla del messaggio, che porta lo stesso tasto.
   */
  _onBankPayRequest(event, target) {
    const entry = requestsOpen(this.actor).find(v => v.idEntry === target.dataset.request);
    if (!entry) return;
    this._vai("bank", {
      bankForm: "send",
      target: normalizeNumber(entry.from),
      amount: Math.floor(Number(entry.request.amount)),
      reason: String(entry.request.reason ?? ""),
      requestId: entry.idEntry,
      requestFrom: normalizeNumber(entry.from)
    });
  },

  /** «Ignora»: la richiesta esce dall'elenco. Non parte niente. */
  async _onBankIgnoreRequest(event, target) {
    if (!this.canWrite) return;
    await closeRequest(this.actor, target.dataset.request);
    this.render();
  },

  /**
   * «Richiedi»: non muove soldi, manda un messaggio. E' l'unico modo
   * onesto — chiedere dei soldi a qualcuno non e' una transazione, e'
   * una richiesta, e chi la riceve decide.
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
   * Bonifico da giocatore a giocatore. Il mittente possiede la propria
   * scheda e si addebita da solo; l'accredito sulla scheda dell'altro non
   * puo' scriverlo lui, quindi viaggia come ordine di servizio e lo applica
   * il client eletto — la stessa strada di MedScan.
   *
   * L'addebito viene prima: se fallisce non parte niente. Il buco possibile
   * e' quello gia' noto degli acquisti — soldi tolti e messaggio mai
   * partito — e Foundry non ha transazioni per chiuderlo.
   */
  async _onBankSend() {
    await this._runTransfer("bank");
  },
};
