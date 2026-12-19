/**
 * Time: the world clock, the table's calendar, downtime.
 *
 * Methods of the `AgentMaster` class: they are mounted on the class in
 * `console.js` with `mix()`, so `this` is the window as if they were
 * written inside it. `actions` are the static methods (the `data-action`
 * handlers), `methods` the instance ones.
 */
import {
  APP, MODULE, now
} from "../common.js";
import {
  listPlayers
} from "../network.js";
import {
  identity
} from "../character.js";
import {
  ACTIVITY, DAYS_INITIALS, DAY, HOUR, JUMP_MANUAL, WEEK,
  calendarEntries, keyDay, fromKeyDay, downtimeOf,
  labelWeek, formatDate, gridMonth, instant, writeCalendar,
  writeDowntime, secondsToMonthNext, markNotice, weekOfYear,
  timeFromDate
} from "../time.js";
import {
  Agent
} from "../phone.js";
import {
  AgentMaster
} from "../console.js";

export const methods = {

  /**
   * The time desk: what day it is in the world, the buttons to move it on,
   * the calendar to fill in and the downtime queue to work through.
   *
   * The clock moves **only forward**, and the buttons say so. Taking
   * `worldTime` back is a legitimate Foundry operation but it is not here:
   * the consequences of time passing — the rent — have already been paid,
   * and moving forward again would pay them again.
   */
  _contextTime() {
    const time = instant();
    const entries = calendarEntries()
      .slice()
      .sort((a, b) => String(a.day).localeCompare(String(b.day)));

    // The month grid, the same as the Calendar App's: `gridMonth()` is a
    // pure function and knows nothing of who shows it.
    const keyToday = keyDay(time);
    const margin = Number(this.status.month) || 0;
    const chosen = this.status.day ?? keyToday;
    const withEvents = new Set(entries.map(v => v.day));
    const { first, cells } = gridMonth(margin, time);
    for (const c of cells) {
      if (c.outside) continue;
      c.today = c.key === keyToday;
      c.chosen = c.key === chosen;
      c.dot = withEvents.has(c.key);
    }
    const eventsDay = entries
      .filter(v => v.day === chosen)
      .map(v => ({ id: v.id, title: v.title || "—", text: v.text ?? "", private: !!v.private }));

    const open = this.status.file
      ? (this.status.file === "new" ? {} : entries.find(v => v.id === this.status.file) ?? {})
      : null;

    // The queue: every declaration still open, from anyone. Not only the
    // table — whoever declared has the right to an answer even if they
    // were removed from the table.
    const queue = [];
    for (const actor of game.actors) {
      for (const v of downtimeOf(actor)) {
        if (v.status === "closed") continue;
        queue.push({
          actor: actor.id,
          id: v.id,
          name: identity(actor).handle,
          // The key sorts, the year's number is shown: two weeks of different
          // years have the same number shown.
          key: v.week,
          week: labelWeek(v.week),
          label: game.i18n.localize(ACTIVITY[v.activity]?.label ?? "CPRX.DtBusiness"),
          icon: ACTIVITY[v.activity]?.icon ?? ACTIVITY.business.icon,
          note: v.note ?? ""
        });
      }
    }
    queue.sort((a, b) => a.key - b.key || a.name.localeCompare(b.name));

    return {
      viewMasterTime: true,
      dateLong: formatDate(time),
      timeOfWorld: time.toLocaleTimeString(game.i18n.lang,
        { hour: "2-digit", minute: "2-digit", timeZone: "UTC" }),
      weekNumber: weekOfYear(),
      monthsAuto: game.settings.get(MODULE, "monthsAuto") !== false,
      // With nobody at the table the rent touches nobody and the notices go
      // nowhere: better to say so than let it be discovered.
      contactsEmpty: listPlayers().length === 0,

      // The fields start from where we are now: whoever wants to move only
      // the year changes four digits instead of rewriting everything.
      dayTime: keyDay(time),
      hourTime: `${String(time.getUTCHours()).padStart(2, "0")}:${
        String(time.getUTCMinutes()).padStart(2, "0")}`,

      jumps: [
        { key: "hour", seconds: HOUR, label: game.i18n.localize("CPRX.TimeAnHour") },
        { key: "day", seconds: DAY, label: game.i18n.localize("CPRX.TimeADay") },
        { key: "week", seconds: WEEK, label: game.i18n.localize("CPRX.TimeAWeek") }
      ],

      headerMonth: formatDate(first, { month: "long", year: "numeric" }).toUpperCase(),
      initials: DAYS_INITIALS.map(k => game.i18n.localize(k)),
      cells,
      following: margin + 1,
      previous: margin - 1,
      backToday: margin !== 0,
      dayLong: formatDate(fromKeyDay(chosen) ?? time,
        { weekday: "long", day: "numeric", month: "long" }),
      eventsDay,
      hasEventsDay: eventsDay.length > 0,

      // A new event is born on the day tapped in the grid.
      sheet: open ? {
        new: this.status.file === "new",
        id: open.id ?? "",
        title: open.title ?? "",
        day: open.day ?? chosen,
        text: open.text ?? "",
        // New: private. One written before the choice existed: public,
        // because the players already saw it.
        private: this.status.file === "new" ? true : !!open.private
      } : null,

      queue,
      queueEmpty: queue.length === 0
    };
  },
};

export const actions = {

  /* --- time, calendar, downtime ------ */

  /**
   * Moves world time on. It calls `game.time.advance` and nothing else: the
   * consequences — rent, notices — live not here but in the
   * `updateWorldTime` hook, so they trigger even when someone else moves
   * the clock (a calendar module, a macro, Foundry's bar).
   */
  async _onTimeAdvance(event, target) {
    const seconds = Number(target.dataset.seconds);
    if (!Number.isFinite(seconds) || seconds <= 0) return;

    try {
      await game.time.advance(seconds);
    } catch (error) {
      console.warn("cprx-agent | tempo non avanzabile:", error);
      return;
    }
    this.render();
  },

  /** Jumps to the first of next month. The sum lives in `secondsToMonthNext()`. */
  async _onTimeMonth() {
    const seconds = secondsToMonthNext();
    if (seconds <= 0) return;

    try {
      await game.time.advance(seconds);
    } catch (error) {
      console.warn("cprx-agent | tempo non avanzabile:", error);
      return;
    }
    this.render();
  },

  /**
   * Sets the date by hand. Whoever plays in 2045 and whoever in 2074 must
   * not get there with "+1 month" clicks: you write where you want to be
   * and go there, forward or back.
   *
   * The jump is marked with `JUMP_MANUAL`, so it **triggers nothing**: no
   * rent, no notice. Moving the setting thirty years is not thirty years of
   * unpaid rent.
   */
  async _onTimeSet() {
    const read = (name) => (this.element.querySelector(`[name="${name}"]`)?.value ?? "").trim();
    const when = timeFromDate(read("timeDay"), read("timeHour") || "00:00");

    if (when === null) {
      ui.notifications.warn(game.i18n.localize("CPRX.TimeDateWrong"));
      return;
    }

    const delta = when - (game.time?.worldTime ?? 0);
    if (delta === 0) return;

    // Going back is allowed, but it is worth saying: what has happened stays
    // happened, and moving forward again the month triggers again.
    if (delta < 0) {
      const confirm = await AgentMaster._askConfirm(
        game.i18n.localize("CPRX.TimeSet"),
        game.i18n.localize("CPRX.TimeBackText")
      );
      if (!confirm) return;
    }

    try {
      await game.time.advance(delta, { [JUMP_MANUAL]: true });
    } catch (error) {
      console.warn("cprx-agent | data non impostabile:", error);
      return;
    }

    ui.notifications.info(game.i18n.format("CPRX.TimeIsSet", {
      data: formatDate(instant())
    }));
    this.render();
  },

  /** The automatic rent switch, from the console instead of the settings. */
  async _onTimeAuto() {
    await game.settings.set(MODULE, "monthsAuto",
      !(game.settings.get(MODULE, "monthsAuto") !== false));
    this.render();
  },

  /** Pages through the months: `data-month` is the offset from now, as in the App. */
  _onCalMonth(event, target) {
    this.status.month = Number(target.dataset.month) || 0;
    if (this.status.month === 0) this.status.day = null;
    this.status.file = null;
    this.render();
  },

  /** Taps a day: its events appear under the grid. */
  _onCalDay(event, target) {
    this.status.day = target.dataset.day;
    this.status.file = null;
    this.render();
  },

  async _onCalSave() {
    const read = (name) => (this.element.querySelector(`[name="${name}"]`)?.value ?? "").trim();
    const title = read("calTitle");
    if (!title) {
      ui.notifications.warn(game.i18n.localize("CPRX.FieldRequired"));
      return;
    }

    // The field is an `input type="date"`, which already speaks `YYYY-MM-DD`:
    // it is the same key events use to hook onto days.
    const day = read("calDay");
    if (!fromKeyDay(day)) {
      ui.notifications.warn(game.i18n.localize("CPRX.TimeDateWrong"));
      return;
    }

    // Who sees it: the dropdown spells out the two options. A new event is
    // born private — a note that ends up by mistake on everyone's phone is
    // worse than an event the master still has to publish.
    const isPrivate = read("calVisibility") !== "table";
    const data = { title, day, text: read("calText"), private: isPrivate };
    const entries = calendarEntries();
    let wasPrivate = true;

    if (this.status.file === "new") {
      entries.push({ id: foundry.utils.randomID(), ...data });
    } else {
      const index = entries.findIndex(v => v.id === this.status.file);
      if (index >= 0) {
        wasPrivate = !!entries[index].private;
        entries[index] = { ...entries[index], ...data };
      }
    }

    await writeCalendar(entries);

    // The table learns of an event when it becomes theirs: created public,
    // or when a note is made public. A correction to an event already
    // public does not ring again.
    if (!isPrivate && wasPrivate) {
      const when = formatDate(fromKeyDay(day) ?? instant(),
        { weekday: "short", day: "numeric", month: "short" });
      for (const actor of listPlayers()) {
        await markNotice(actor, {
          app: "calendar", icon: APP.calendar.icon, ring: true,
          title: game.i18n.format("CPRX.CalNoticeNew", { title }),
          text: when
        });
      }
    }
    this.status.file = null;
    // The grid goes where the event just saved is: whoever moved it to
    // another month must see it there, not hunt for it.
    const date = fromKeyDay(day);
    const time = instant();
    this.status.day = day;
    this.status.month = (date.getUTCFullYear() - time.getUTCFullYear()) * 12
      + (date.getUTCMonth() - time.getUTCMonth());
    this.render();
  },

  async _onCalRemove(event, target) {
    const confirm = await AgentMaster._askConfirm(
      game.i18n.localize("CPRX.Remove"),
      game.i18n.localize("CPRX.ConfirmRemoveText")
    );
    if (!confirm) return;

    await writeCalendar(calendarEntries().filter(v => v.id !== target.dataset.id));
    this.status.file = null;
    this.render();
  },

  /**
   * Closes a downtime week: the master writes the outcome and the entry
   * stops being editable by the player. It writes directly on their sheet —
   * the master owns it — with no envelopes or elected clients.
   */
  async _onDtClose(event, target) {
    const actor = game.actors.get(target.dataset.actor);
    if (!actor) return;

    const outcome = (this.element.querySelector(
      `[name="dtOutcome-${target.dataset.id}"]`)?.value ?? "").trim();

    const entries = downtimeOf(actor).map(v => v.id === target.dataset.id
      ? { ...v, status: "closed", outcome, closed: now() }
      : v);

    await writeDowntime(actor, entries);
    await markNotice(actor, {
      genre: "downtime",
      title: game.i18n.localize("CPRX.NoticeDowntime"),
      text: outcome || game.i18n.localize("CPRX.DtClosedWithoutOutcome")
    });

    Agent.instances.get(actor.id)?.refresh();
    this.render();
  },
};
