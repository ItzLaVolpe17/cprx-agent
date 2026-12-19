/**
 * The calendar and downtime.
 *
 * Methods of the `Agent` class: they are mounted on the class in
 * `phone.js` with `mix()`, so `this` is the window as if they
 * were written inside it. `actions` are the static methods (the
 * `data-action` handlers), `methods` the instance ones.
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
   * The calendar: what day it is in the world, what is planned, and what
   * you do with the week.
   *
   * The month grid is a real grid — seven columns, the week starting on
   * Monday as in Europe — and the days spilling over from other months are
   * drawn anyway, dimmed, because a grid with holes reads worse than a
   * full one.
   *
   * The chosen day lives in `status.day`, the browsed month in
   * `status.month` (an offset in months from today, not a date). The grid is
   * built by `gridMonth()`: here we add only what the calendar does not
   * know by itself — which day is today, which is open, where something is
   * planned.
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

    // The next one coming, from today on: a calendar that does not say
    // what is about to happen is useless.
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

    // Due dates: what will be debited, and when. It is not an
    // archived list — it is derived from where the numbers already are: the fee
    // from Housing, the subscription from the App that has one. Whoever adds a
    // recurring expense adds it here, not in a second log.
    const housing = statusHousing(this.actor);
    // The coming first of the month. It goes through `instant()` and not a date
    // built by hand: the world date is the counter plus `dateZero`,
    // and a `new Date(worldTime * 1000)` would end up in 1970.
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
      hasDueDates: dueDates.length > 0,

      /* --- today --- */
      todayLong: formatDate(today),
      todayTime: instant().toLocaleTimeString(game.i18n.lang,
        { hour: "2-digit", minute: "2-digit", timeZone: "UTC" }),
      weekNumber: weekOfYear(),

      /* --- the grid ----- */
      headerMonth: formatDate(first, { month: "long", year: "numeric" }).toUpperCase(),
      initials: DAYS_INITIALS.map(k => game.i18n.localize(k)),
      cells,
      following: margin + 1,
      previous: margin - 1,
      backToday: margin !== 0,

      /* --- the open day --- */
      dayChosen: chosen,
      dayLong: formatDate(dateChoice ?? today, { weekday: "long", day: "numeric", month: "long" }),
      events,
      hasEvents: events.length > 0,
      next,
      hasNext: next.length > 0,

      /* --- the week's downtime --- */
      ...this._contextDowntime()
    };
  },

  /**
   * The current week: what you declared you would do, and what the GM said
   * about it. One declaration per week — downtime is the week, not a list
   * of things to do inside the week — and until the GM closes it it stays
   * editable.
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
      // The number shown is the year's; `week` stays the key.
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
      // Closed by the GM it cannot be touched: the outcome is written.
      dtEditable: !closed,
      // Past weeks, to remember what was done.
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
      dtHasHistory: entries.some(v => v.week !== week)
    };
  },
};

export const actions = {

  /* --- calendar and downtime --- */

  /**
   * Browses the months. The offset lives in `status`, not a date: see the context.
   *
   * Browsing also moves the open day, to the first of the month being
   * opened — or to today, if you return to the current month. Leaving it
   * where it was meant opening February and reading January 3rd's events under it.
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
   * Declares — or corrects — what you do with the week. One entry per
   * week: if there is one already it is rewritten, and until the GM has
   * closed it it stays yours.
   */
  async _onDtSave() {
    if (!this.canWrite) return;

    const activity = this.element.querySelector('[name="dtActivity"]')?.value;
    if (!ACTIVITY[activity]) return;

    const note = (this.element.querySelector('[name="dtNote"]')?.value ?? "").trim();
    const week = weekOfGame();
    const entries = downtimeOf(this.actor);
    const thisOne = entries.find(v => v.week === week);

    // Closed by the GM it cannot be touched: the outcome is already written.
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

  /** Changed my mind: the week is free again. Only if it is not closed. */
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
