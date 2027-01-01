/**
 * Netwatch Sentinel.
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
  stat, rollCpr
} from "../character.js";
import {
  hasAgentInternal
} from "../item.js";
import {
  advanceTime
} from "../time.js";
import {
  statusBigIaaa, statusWatchbox
} from "../dlc.js";
import {
  NAMES_ELECTRONICS, QUALITY_AGENT, SENTINEL_REBOOT, statusSentinel
} from "../sentinel.js";
import {
  appInstalled
} from "../data.js";

export const methods = {

  /**
   * Netwatch Sentinel. The rulebook has no App that defends an Agent —
   * it has the procedure to **hack** one: a Breacher within twenty meters with line of
   * sight, an Electronics/Security Tech check against a DV that depends on the
   * device's quality, and the owner who can notice by
   * rolling themselves, or reboot and kick everyone out.
   *
   * Sentinel is that page seen from the other side. The numbers are the
   * rulebook's; the counter-scan is a real check; the nodes are not
   * made up — they are the parts of the Agent that really talk to the outside.
   */
  _contextSentinel() {
    const status = statusSentinel(this.actor);
    const def = QUALITY_AGENT[status.quality];
    const internal = hasAgentInternal(this.actor);
    const installed = appInstalled(this.actor);

    const node = (name, meta, safe) => ({
      name,
      meta,
      safe,
      status: game.i18n.localize(safe ? "CPRX.NodeSafe" : "CPRX.NodeExposed")
    });

    const nodes = [
      // An Internal Agent cannot be hacked with the Breacher: the rulebook says so.
      internal
        ? node(game.i18n.localize("CPRX.NodeAgent"), game.i18n.localize("CPRX.NodeInternal"), true)
        : node(game.i18n.localize("CPRX.NodeAgent"),
            game.i18n.format("CPRX.NodeDv", { dv: def.dvRemote }), false)
    ];

    if (this.actor.getFlag(MODULE, "gps")) {
      nodes.push(node(game.i18n.localize("CPRX.TrackingGps"),
        game.i18n.localize("CPRX.NodeGps"), false));
    }
    // Big IAAA transmits continuously, and cannot be switched off: it is an
    // exposed node by definition, not by a choice of this module.
    if (statusBigIaaa(this.actor)) {
      nodes.push(node(APP_PURCHASABLE.bigiaaa.name,
        game.i18n.localize("CPRX.NodeTelemetry"), false));
    }
    if (installed.includes("watchbox") && statusWatchbox(this.actor)) {
      nodes.push(node(APP_PURCHASABLE.watchbox.name,
        game.i18n.localize("CPRX.NodeWatchbox"), false));
    }

    const when = (entry) => momentText(moment(entry));

    return {
      viewSentinel: true,
      sentQuality: status.quality,
      sentQualityName: game.i18n.localize(def.label),
      sentDvRemote: def.dvRemote,
      sentDvDirect: def.dvDirect,
      sentQualityChoices: Object.entries(QUALITY_AGENT).map(([key, q]) => ({
        key,
        label: game.i18n.localize(q.label),
        choice: key === status.quality
      })),
      sentNodes: nodes,
      // The perimeter is clean if nothing is exposed. It is not a
      // score: it is the count of the red rows above.
      sentClean: nodes.every(n => n.safe),
      sentExposed: nodes.filter(n => !n.safe).length,
      sentReboot: status.reboot ? when(status.reboot) : "",
      sentMinutes: SENTINEL_REBOOT / 60,
      sentLog: [...status.log].reverse().slice(0, 8).map(v => ({
        when: when(v),
        text: game.i18n.format("CPRX.SentRollRow", { total: v.total }),
        good: v.total >= def.dvRemote
      })),
      sentHasLog: status.log.length > 0
    };
  },
};

export const actions = {

  /* --- Netwatch Sentinel -------------------------------------------- */

  async _onSentQuality(event, target) {
    if (!this.canWrite) return;
    const quality = target.dataset.quality;
    if (!QUALITY_AGENT[quality]) return;

    const status = statusSentinel(this.actor);
    await this.actor.setFlag(MODULE, "sentinel", { ...status, quality });
    this.render();
  },

  /**
   * The counter-scan. The rulebook says that whoever suspects they have been
   * hacked rolls **Electronics/Security Tech** against the result of the
   * hacker's check. The module does not have that number — the GM knows it —
   * so here it rolls and puts the total in chat, which is exactly
   * what the table needs to compare it.
   */
  async _onSentScan() {
    if (!this.canWrite) return;

    const skill = (this.actor.items ?? []).find(i =>
      /skill/i.test(i.type ?? "") && NAMES_ELECTRONICS.test(i.name ?? ""));
    const level = Number(skill?.system?.level ?? 0) || 0;
    const base = stat(this.actor, skill?.system?.stat ?? "tech");

    const roll = await rollCpr(base + level);
    const status = statusSentinel(this.actor);

    await this.actor.setFlag(MODULE, "sentinel", {
      ...status,
      log: [...status.log, { when: now(), world: timeWorld(), total: roll.total }].slice(-30)
    });

    await announce(this.actor, "fa-solid fa-shield-virus", APP_PURCHASABLE.sentinel.name,
      game.i18n.format("CPRX.SentRoll", {
        total: roll.total, die: roll.die, modifier: roll.modifier
      }));

    this.render();
  },

  /**
   * The rulebook's reboot: five minutes, the Breacher disconnects and every
   * installed command disappears. It does not touch the sheet — what it cleans
   * lives in the fiction, and the table takes note of it from the chat card.
   */
  async _onSentReboot() {
    if (!this.canWrite) return;

    const status = statusSentinel(this.actor);
    await this.actor.setFlag(MODULE, "sentinel", { ...status, reboot: now() });
    const advanced = await advanceTime(SENTINEL_REBOOT);

    await announce(this.actor, "fa-solid fa-shield-virus", APP_PURCHASABLE.sentinel.name,
      game.i18n.format("CPRX.SentRebooted", { minutes: SENTINEL_REBOOT / 60 })
      + (advanced ? ` ${game.i18n.localize("CPRX.TimeAdvanced")}` : ""));

    this.render();
  },
};
