/**
 * WatchBox.
 *
 * Metodi della classe `Agent`: si montano sulla classe in
 * `finestra.js` con `mescola()`, quindi `this` e' la finestra come se
 * fossero scritti dentro. `azioni` sono i metodi statici (i gestori di
 * `data-action`), `metodi` quelli dell'istanza.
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
  haAgentInternal
} from "../item.js";
import {
  advanceTime
} from "../time.js";
import {
  WATCHBOX_SIDE, WATCHBOX_MAPPING, WATCHBOX_DV_STEALTH, statusWatchbox
} from "../dlc.js";

export const methods = {

  /**
   * WatchBox: cinque minuti per mappare la stanza, poi l'Agent resta li' e
   * suona se qualcuno entra. Due limiti del manuale che valgono davvero:
   * non funziona con un Agent Interno, e si elude con Furtivita' VD 13.
   */
  _contextWatchbox() {
    const status = statusWatchbox(this.actor);
    const internal = haAgentInternal(this.actor);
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
      // Gli allarmi li fa scattare il master dalla console: e' lui a sapere
      // se qualcuno e' entrato. Qui c'e' il registro, dal piu' recente.
      watchAlarms: [...alarms].reverse().map(a => ({
        when: momentText(moment(a)),
        note: a.note || game.i18n.localize("CPRX.WatchMovement")
      })),
      // La piantina e' disegno: trentasei celle, e l'ultimo allarme ne
      // accende una scelta dal suo id, cosi' resta la stessa a ogni
      // ridisegno. Non dice dove e' entrato qualcuno — non lo sa nessuno.
      watchCells: status ? Array.from({ length: 36 }, (_, i) => ({ on: i === cellOn })) : []
    };
  },
};

export const actions = {

  /* --- WatchBox ----------------------------------------------------- */

  /**
   * Cinque minuti per mappare la stanza. Un Agent Interno non puo' farlo —
   * e' scritto nel manuale, e il motivo e' che l'Agent va **lasciato** in
   * mezzo alla stanza.
   */
  async _onWatchboxStart() {
    if (!this.canWrite) return;

    if (haAgentInternal(this.actor)) {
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
