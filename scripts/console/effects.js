/**
 * The Apps' active effects, and the button to turn them off.
 *
 * Methods of the `AgentMaster` class: they are mounted on the class in
 * `console.js` with `mix()`, so `this` is the window as if they were
 * written inside it. `actions` are the static methods (the `data-action`
 * handlers), `methods` the instance ones.
 */
import {
  APP_PURCHASABLE, MODULE
} from "../common.js";
import {
  listPlayers
} from "../network.js";
import {
  identity
} from "../character.js";
import {
  turnOffEffect
} from "../effects.js";
import {
  MEDSCAN_LEVELS, statusFortify, statusMedscan, statusZiggurat
} from "../blackchrome.js";
import {
  BRAINWASHER_DAYS, IAAA_BONUS_BIG, WATCHBOX_DV_STEALTH, troubleHustool,
  triggerWatchbox, statusBigIaaa, statusBrainwasher, statusWatchbox
} from "../dlc.js";
import {
  readEntries, writeEntries
} from "../data.js";
import {
  Agent
} from "../phone.js";

export const methods = {

  _contextStates() {
    const rows = [];
    const inContacts = listPlayers();
    const first = new Set(inContacts.map(a => a.id));
    const all = [...inContacts, ...game.actors.filter(a => !first.has(a.id))];

    for (const actor of all) {
      const medscan = statusMedscan(actor);
      const fortify = statusFortify(actor);
      const ziggurat = statusZiggurat(actor);
      const states = [];

      if (medscan) {
        const def = MEDSCAN_LEVELS[medscan.level];
        states.push({
          flag: "medscan",
          name: APP_PURCHASABLE.medscan.name,
          text: game.i18n.localize(def?.label ?? "CPRX.MedscanReady"),
          // A consultation already expired stays written on the sheet until
          // someone removes it: here it shows, and gets removed.
          expired: medscan.expired,
          note: medscan.expired
            ? game.i18n.localize("CPRX.StatesExpired")
            : game.i18n.format("CPRX.StatesLeft", {
                minutes: Math.max(0, Math.round((medscan.until - (game.time?.worldTime ?? 0)) / 60))
              })
        });
      }

      if (fortify) {
        states.push({
          flag: "fortify",
          name: APP_PURCHASABLE.fortify.name,
          text: fortify.target,
          note: game.i18n.localize("CPRX.StatesDieInMore")
        });
      }

      if (ziggurat) {
        states.push({
          flag: "ziggurat",
          name: APP_PURCHASABLE.ziggurat.name,
          text: ziggurat.city,
          note: game.i18n.localize("CPRX.StatesNotExpires"),
          // It shows, but it does not turn off: it is the bought App, not a buff.
          fixed: true
        });
      }

      // The DLC Apps that leave a state written on the sheet. Two turn off
      // from here, one does not: Big IAAA is the bought App, like Ziggurat.
      if (statusWatchbox(actor)) {
        states.push({
          flag: "watchbox",
          name: APP_PURCHASABLE.watchbox.name,
          text: statusWatchbox(actor).room,
          note: game.i18n.format("CPRX.StatesWatch", { dv: WATCHBOX_DV_STEALTH }),
          // The master knows if someone entered the room: it rings from here.
          trigger: true
        });
      }

      // HusTool trouble: on a 10 the rulebook sends the master to the
      // encounter table. It stays here until they mark it done.
      for (const entry of troubleHustool(actor)) {
        states.push({
          flag: "hustool",
          entry: entry.id,
          name: APP_PURCHASABLE.hustool.name,
          text: entry.work
            ? game.i18n.localize(`CPRX.HusJob_${entry.work}`)
            : game.i18n.localize("CPRX.HusWithTrouble"),
          note: game.i18n.localize("CPRX.StatesHusTrouble"),
          handle: true,
          expired: true
        });
      }

      const bw = statusBrainwasher(actor);
      if (bw.sessions > 0) {
        states.push({
          flag: "brainwasher",
          name: APP_PURCHASABLE.brainwasher.name,
          text: game.i18n.format("CPRX.BwSession",
            { done: bw.sessions, total: BRAINWASHER_DAYS }),
          note: game.i18n.localize("CPRX.StatesNotExpires")
        });
      }

      if (statusBigIaaa(actor)) {
        states.push({
          flag: "bigiaaa",
          name: APP_PURCHASABLE.bigiaaa.name,
          text: `+${IAAA_BONUS_BIG}`,
          note: game.i18n.localize("CPRX.StatesNotExpires"),
          fixed: true
        });
      }

      if (states.length) rows.push({ id: actor.id, name: identity(actor).handle, states });
    }

    return {
      viewMasterStates: true,
      empty: rows.length === 0,
      rows
    };
  },
};

export const actions = {

  /**
   * Turns an effect off. The master owns every sheet, so it writes
   * directly — no envelope, no elected client.
   */
  async _onRevokeStatus(event, target) {
    const actor = game.actors.get(target.dataset.id);
    const flag = target.dataset.flag;

    // Ziggurat and Big IAAA are left off the list on purpose: they are the
    // bought Apps, not buffs someone strips from you.
    if (!actor || !["medscan", "fortify", "watchbox", "brainwasher"].includes(flag)) return;

    try {
      await actor.unsetFlag(MODULE, flag);
      await turnOffEffect(actor, flag);
    } catch (error) {
      console.error("cprx-agent | stato non revocabile:", error);
      return;
    }

    ui.notifications.info(game.i18n.format("CPRX.StatesRevoked", { name: actor.name }));
    Agent.instances.get(actor.id)?.refresh();
    this.render();
  },

  /**
   * Triggers WatchBox: the owner's phone rings and the room gets a row in
   * the log. The note, if any, is what the owner reads — "steps in the
   * corridor", "the door opened".
   */
  async _onWatchTrigger(event, target) {
    const actor = game.actors.get(target.dataset.id);
    if (!actor) return;
    const note = this.element.querySelector(`[name="watchNote-${actor.id}"]`)?.value ?? "";
    if (!(await triggerWatchbox(actor, note))) return;
    ui.notifications.info(game.i18n.format("CPRX.WatchTriggered", { name: identity(actor).handle }));
    this.render();
  },

  /** A HusTool trouble was settled at the table. */
  async _onHusHandled(event, target) {
    const actor = game.actors.get(target.dataset.id);
    const id = target.dataset.entry;
    if (!actor || !id) return;
    const entries = readEntries(actor, "hustool").map(v => (v.id === id ? { ...v, handled: true } : v));
    await writeEntries(actor, "hustool", entries);
    this.render();
  },
};
