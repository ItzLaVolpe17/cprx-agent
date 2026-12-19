/**
 * Il calendario e il tempo morto.
 *
 * Metodi della classe `Agent`: si montano sulla classe in
 * `finestra.js` con `mescola()`, quindi `this` e' la finestra come se
 * fossero scritti dentro. `azioni` sono i metodi statici (i gestori di
 * `data-action`), `metodi` quelli dell'istanza.
 */
import {
  APP, APP_PURCHASABLE, now
} from "../common.js";
import {
  timeWorld
} from "../clock.js";
import {
  lodgings, labelHousing, statusHousing
} from "../housing.js";
import {
  ACTIVITY, DAYS_INITIALS, calendarPublic, keyDay, fromKeyDay,
  downtimeOf, labelWeek, formatDate, gridMonth, instant,
  writeDowntime, secondsToMonthNext, weekOfYear, weekOfGame
} from "../time.js";
import {
  appInstalled
} from "../data.js";

export const methods = {

  /**
   * Il calendario: che giorno e' nel mondo, cosa c'e' in programma, e cosa
   * fai della settimana.
   *
   * La griglia del mese e' una griglia vera — sette colonne, la settimana
   * che comincia di lunedi' come in Europa — e i giorni che sporgono dal
   * mese sono resi lo stesso, spenti, perche' una griglia con dei buchi si
   * legge peggio di una piena.
   *
   * Il giorno scelto sta in `stato.giorno`, il mese sfogliato in
   * `stato.mese` (uno scarto in mesi da oggi, non una data). La griglia la
   * costruisce `grigliaMese()`: qui si aggiunge solo quello che il
   * calendario non sa da solo — qual e' oggi, qual e' aperto, dove c'e'
   * qualcosa in programma.
   */
  _contextCalendar() {
    const today = instant();
    const keyToday = keyDay(today);
    const margin = Number(this.status.month) || 0;
    const chosen = this.status.day ?? keyToday;

    const withEvents = new Set(calendarPublic().map(v => v.day));
    const { first, cells } = gridMonth(margin, today);

    for (const c of cells) {
      if (c.outside) continue;
      c.today = c.key === keyToday;
      c.chosen = c.key === chosen;
      c.dot = withEvents.has(c.key);
    }

    const dateChoice = fromKeyDay(chosen);
    const events = calendarPublic()
      .filter(v => v.day === chosen)
      .map(v => ({ id: v.id, title: v.title || "—", text: v.text ?? "" }));

    // Il prossimo che arriva, da oggi in avanti: un calendario che non dice
    // cosa sta per succedere non serve a niente.
    const next = calendarPublic()
      .filter(v => v.day >= keyToday)
      .sort((a, b) => a.day.localeCompare(b.day))
      .slice(0, 4)
      .map(v => ({
        id: v.id,
        title: v.title || "—",
        when: formatDate(fromKeyDay(v.day) ?? today,
          { day: "numeric", month: "short" }),
        today: v.day === keyToday
      }));

    // Le scadenze: quello che ti verra' addebitato, e quando. Non e' un
    // elenco archiviato — si ricava da dove i numeri stanno gia': il canone
    // dalla Casa, l'abbonamento dall'App che ce l'ha. Chi aggiunge una spesa
    // ricorrente la aggiunga qui, non in un secondo registro.
    const housing = statusHousing(this.actor);
    // Il primo del mese che viene. Passa da `istante()` e non da una data
    // costruita a mano: la data del mondo e' il contatore piu' `dataZero`,
    // e un `new Date(worldTime * 1000)` finirebbe nel 1970.
    const firstNext = instant(timeWorld() + secondsToMonthNext(today));
    const dueDates = [];

    if (housing.total > 0) {
      dueDates.push({
        key: "housing",
        title: game.i18n.localize("CPRX.HomeReason"),
        note: labelHousing(lodgings()[housing.lodging]),
        when: formatDate(firstNext, { day: "numeric", month: "short" }),
        amount: -housing.total
      });
    }

    if (appInstalled(this.actor).includes("brainwasher")) {
      dueDates.push({
        key: "brainwasher",
        title: APP_PURCHASABLE.brainwasher.name,
        note: game.i18n.localize("CPRX.CalMonthly"),
        when: formatDate(firstNext, { day: "numeric", month: "short" }),
        amount: -APP_PURCHASABLE.brainwasher.price
      });
    }

    return {
      viewCalendar: true,
      labelApp: game.i18n.localize("CPRX.AppCalendar"),
      iconApp: APP.calendar.icon,
      dueDates,
      haDueDates: dueDates.length > 0,

      /* --- oggi --- */
      todayLong: formatDate(today),
      todayTime: instant().toLocaleTimeString(game.i18n.lang,
        { hour: "2-digit", minute: "2-digit", timeZones: "UTC" }),
      weekNumber: weekOfYear(),

      /* --- la griglia --- */
      headerMonth: formatDate(first, { month: "long", year: "numeric" }).toUpperCase(),
      initials: DAYS_INITIALS.map(k => game.i18n.localize(k)),
      cells,
      following: margin + 1,
      previous: margin - 1,
      backToday: margin !== 0,

      /* --- il giorno aperto --- */
      dayChosen: chosen,
      dayLong: formatDate(dateChoice ?? today, { weekday: "long", day: "numeric", month: "long" }),
      events,
      haEvents: events.length > 0,
      next,
      haNext: next.length > 0,

      /* --- il downtime della settimana --- */
      ...this._contextDowntime()
    };
  },

  /**
   * La settimana corrente: cosa hai dichiarato di fare, e cosa ne ha detto
   * il master. Una dichiarazione per settimana — il downtime e' la
   * settimana, non un elenco di cose da fare dentro la settimana — e
   * finche' il master non la chiude resta modificabile.
   */
  _contextDowntime() {
    const week = weekOfGame();
    const entries = downtimeOf(this.actor);
    const thisOne = entries.find(v => v.week === week) ?? null;
    const closed = thisOne?.status === "closed";

    const activity = Object.entries(ACTIVITY).map(([key, def]) => ({
      key,
      label: game.i18n.localize(def.label),
      icon: def.icon,
      choice: key === (thisOne?.activity ?? "rest")
    }));

    return {
      // Il numero mostrato e' quello dell'anno; `settimana` resta la chiave.
      dtWeek: weekOfYear(),
      dtForm: this.status.declare === true && !closed,
      dtActivity: activity,
      dtEntry: thisOne ? {
        label: game.i18n.localize(ACTIVITY[thisOne.activity]?.label ?? "CPRX.DtBusiness"),
        icon: ACTIVITY[thisOne.activity]?.icon ?? ACTIVITY.business.icon,
        note: thisOne.note ?? "",
        closed,
        outcome: thisOne.outcome ?? ""
      } : null,
      // Chiusa dal master non si tocca piu': l'esito e' scritto.
      dtEditable: !closed,
      // Le settimane passate, per ricordarsi cosa si e' fatto.
      dtHistory: entries
        .filter(v => v.week !== week)
        .slice(0, 6)
        .map(v => ({
          week: labelWeek(v.week),
          label: game.i18n.localize(ACTIVITY[v.activity]?.label ?? "CPRX.DtBusiness"),
          icon: ACTIVITY[v.activity]?.icon ?? ACTIVITY.business.icon,
          outcome: v.outcome ?? "",
          closed: v.status === "closed"
        })),
      dtHaHistory: entries.some(v => v.week !== week)
    };
  },
};

export const actions = {

  /* --- calendario e downtime --- */

  /**
   * Sfoglia i mesi. Lo scarto sta in `stato`, non una data: vedi il contesto.
   *
   * Sfogliando si sposta anche il giorno aperto, al primo del mese che si
   * apre — o a oggi, se si torna al mese corrente. Lasciarlo dov'era voleva
   * dire aprire febbraio e leggerci sotto gli eventi del 3 gennaio.
   */
  _onCalMonth(event, target) {
    const margin = Number(target.dataset.month) || 0;
    this.status.month = margin;

    const today = instant();
    this.status.day = margin === 0
      ? keyDay(today)
      : keyDay(new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() + margin, 1)));

    this.render();
  },

  _onCalDay(event, target) {
    this.status.day = target.dataset.day;
    this.render();
  },

  _onDtOpen() {
    this.status.declare = true;
    this.render();
  },

  _onDtCancel() {
    this.status.declare = false;
    this.render();
  },

  /**
   * Dichiara — o corregge — cosa fai della settimana. Una voce per
   * settimana: se c'e' gia' si riscrive, e finche' il master non l'ha
   * chiusa resta tua.
   */
  async _onDtSave() {
    if (!this.canWrite) return;

    const activity = this.element.querySelector('[name="dtActivity"]')?.value;
    if (!ACTIVITY[activity]) return;

    const note = (this.element.querySelector('[name="dtNote"]')?.value ?? "").trim();
    const week = weekOfGame();
    const entries = downtimeOf(this.actor);
    const thisOne = entries.find(v => v.week === week);

    // Chiusa dal master non si tocca: l'esito e' gia' scritto.
    if (thisOne?.status === "closed") return;

    const updated = [
      ...entries.filter(v => v.week !== week),
      {
        id: thisOne?.id ?? foundry.utils.randomID(),
        created: thisOne?.created ?? now(),
        world: thisOne?.world ?? timeWorld(),
        week,
        activity,
        note,
        status: "waiting",
        outcome: ""
      }
    ];

    await writeDowntime(this.actor, updated);
    this.status.declare = false;
    this.render();
  },

  /** Ci ho ripensato: la settimana torna libera. Solo se non e' chiusa. */
  async _onDtWithdraw() {
    if (!this.canWrite) return;

    const week = weekOfGame();
    const entries = downtimeOf(this.actor);
    if (entries.find(v => v.week === week)?.status === "closed") return;

    await writeDowntime(this.actor, entries.filter(v => v.week !== week));
    this.status.declare = false;
    this.render();
  },
};
