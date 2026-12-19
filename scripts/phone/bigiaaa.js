/**
 * Big IAAA.
 *
 * Metodi della classe `Agent`: si montano sulla classe in
 * `finestra.js` con `mescola()`, quindi `this` e' la finestra come se
 * fossero scritti dentro. `azioni` sono i metodi statici (i gestori di
 * `data-action`), `metodi` quelli dell'istanza.
 */
import {
  APP_PURCHASABLE, MODULE, TYPE
} from "../common.js";
import {
  normalizeNumber, numberOf
} from "../network.js";
import {
  moment, momentText
} from "../clock.js";
import {
  thread
} from "../archive.js";
import {
  turnOnEffect, turnOffEffect
} from "../effects.js";
import {
  IAAA_BONUS_BASE, IAAA_BONUS_BIG, statusBigIaaa, telemetryIaaa
} from "../dlc.js";
import {
  gardenPatch
} from "../garden.js";
import {
  readEntries
} from "../data.js";

export const methods = {

  /**
   * Big IAAA: da +2 a +3 alle Prove di Archivistica, e i dati di utilizzo
   * alla Ziggurat. La seconda meta' non e' una battuta: e' scritta nel
   * manuale, sta nella schermata, e non si puo' spegnere.
   */
  _contextBigIaaa() {
    const on = statusBigIaaa(this.actor);
    const mio = normalizeNumber(numberOf(this.actor));
    const data = this.actor.getFlag(MODULE, "alex") ?? {};

    // Cosa parte verso la Ziggurat. Ogni riga e' un dato che l'Agent ha
    // davvero: niente traffico inventato, niente numeri a caso.
    const rows = telemetryIaaa({
      searches: Array.isArray(data.recent) ? data.recent : [],
      contacts: readEntries(this.actor, "contacts").length,
      mail: thread(this.actor).filter(v => v.type === TYPE.EMAIL && normalizeNumber(v.from) === mio).length,
      post: mio ? gardenPatch().filter(v => normalizeNumber(v.number) === mio).length : 0,
      gps: !!this.actor.getFlag(MODULE, "gps")
    }).map(r => ({
      icon: {
        search: "fa-solid fa-magnifying-glass", contacts: "fa-solid fa-address-book",
        mail: "fa-solid fa-envelope", garden: APP_PURCHASABLE.garden.icon,
        gps: "fa-solid fa-location-dot", gpsOff: "fa-solid fa-location-dot"
      }[r.type],
      text: game.i18n.format(`CPRX.IaaaTelemetry_${r.type}`, { text: r.text ?? "", n: r.n ?? 0 }),
      when: r.world !== undefined && r.world !== null ? momentText(moment({ world: r.world })) : "",
      off: r.type === "gpsOff"
    }));

    return {
      viewBigIaaa: true,
      iaaaOn: on,
      iaaaBonus: on ? IAAA_BONUS_BIG : IAAA_BONUS_BASE,
      iaaaBase: IAAA_BONUS_BASE,
      iaaaBig: IAAA_BONUS_BIG,
      iaaaTelemetry: rows
    };
  },
};

export const actions = {

  /* --- Big IAAA ----------------------------------------------------- */

  /**
   * L'unico interruttore dell'App, e accende un ActiveEffect vero: il
   * bonus ad Archivistica si somma sulla scheda, non solo qui dentro.
   */
  async _onIaaaToggle() {
    if (!this.canWrite) return;

    const on = !statusBigIaaa(this.actor);
    await this.actor.setFlag(MODULE, "bigiaaa", { on });

    if (on) await turnOnEffect(this.actor, "bigiaaa");
    else await turnOffEffect(this.actor, "bigiaaa", { strength: true });

    this.render();
  },
};
