/**
 * WatchBox.
 *
 * Methods of the `Agent` class: they are mounted on the class in
 * `phone.js` with `mix()`, so `this` is the window as if they
 * were written inside it. `actions` are the static methods (the
 * `data-action` handlers), `methods` the instance ones.
 */
import {
  APP_PURCHASABLE, MODULE, now
} from "../common.js";
import {
  moment, momentText, timeWorld
} from "../clock.js";
import {
  announce
} from "../traffic.js";
import {
  hasAgentInternal
} from "../item.js";
import {
  advanceTime
} from "../time.js";
import {
  WATCHBOX_SIDE, WATCHBOX_MAPPING, WATCHBOX_DV_STEALTH, statusWatchbox
} from "../dlc.js";

export const methods = {

  /**
   * WatchBox: five minutes to map the room, then the Agent stays there and
   * rings if someone enters. Two rulebook limits that really apply:
   * it does not work with an Internal Agent, and it is evaded with Stealth DV 13.
   */
  _contextWatchbox() {
    const status = statusWatchbox(this.actor);
    const internal = hasAgentInternal(this.actor);
    const alarms = Array.isArray(status?.alarms) ? status.alarms : [];
    const last = alarms.at(-1);
    let cellOn = -1;
    if (last) {
      let h = 0;
      for (const c of String(last.id)) h = (h * 31 + c.codePointAt(0)) >>> 0;
      cellOn = h % 36;
    }

    return {
      viewWatchbox: true,
      watchInternal: internal,
      watchSide: WATCHBOX_SIDE,
      watchDv: WATCHBOX_DV_STEALTH,
      watchMinutes: WATCHBOX_MAPPING / 60,
      watchRoom: this.status.target ?? "",
      watchEnabled: !!status,
      watch: status ? {
        room: status.room,
        when: momentText(moment(status))
      } : null,
      // The GM triggers the alarms from the console: the GM is the one who knows
      // whether someone came in. Here is the log, most recent first.
      watchAlarms: [...alarms].reverse().map(a => ({
        when: momentText(moment(a)),
        note: a.note || game.i18n.localize("CPRX.WatchMovement")
      })),
      // The floor plan is drawing: thirty-six cells, and the last alarm
      // lights one chosen from its id, so it stays the same at every
      // redraw. It does not say where someone came in — nobody knows that.
      watchCells: status ? Array.from({ length: 36 }, (_, i) => ({ on: i === cellOn })) : []
    };
  },
};

export const actions = {

  /* --- WatchBox ----------------------------------------------------- */

  /**
   * Five minutes to map the room. An Internal Agent cannot do it —
   * it is written in the rulebook, and the reason is that the Agent must be **left** in
   * the middle of the room.
   */
  async _onWatchboxStart() {
    if (!this.canWrite) return;

    if (hasAgentInternal(this.actor)) {
      ui.notifications.warn(game.i18n.localize("CPRX.WatchInternal"));
      return;
    }

    const room = (this.element.querySelector('[name="target"]')?.value ?? "").trim();
    if (!room) {
      ui.notifications.warn(game.i18n.localize("CPRX.FieldRequired"));
      return;
    }

    await this.actor.setFlag(MODULE, "watchbox", { room, when: now(), world: timeWorld() });
    const advanced = await advanceTime(WATCHBOX_MAPPING);

    await announce(this.actor, "fa-solid fa-video", APP_PURCHASABLE.watchbox.name,
      game.i18n.format("CPRX.WatchStarted", {
        room, side: WATCHBOX_SIDE, dv: WATCHBOX_DV_STEALTH
      }) + (advanced ? ` ${game.i18n.localize("CPRX.TimeAdvanced")}` : ""));

    this.render();
  },

  async _onWatchboxTurnOff() {
    if (!this.canWrite) return;
    await this.actor.unsetFlag(MODULE, "watchbox");
    this.render();
  },
};
