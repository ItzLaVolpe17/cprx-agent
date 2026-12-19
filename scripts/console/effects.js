/**
 * Gli effetti attivi delle App, e il tasto per spegnerli.
 *
 * Metodi della classe `AgentMaster`: si montano sulla classe in
 * `master.js` con `mescola()`, quindi `this` e' la finestra come se
 * fossero scritti dentro. `azioni` sono i metodi statici (i gestori di
 * `data-action`), `metodi` quelli dell'istanza.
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
          // Un consulto gia' scaduto resta scritto sulla scheda finche'
          // qualcuno non lo toglie: qui si vede, e si toglie.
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
          // Si vede, ma non si spegne: e' l'App comprata, non un buff.
          fixed: true
        });
      }

      // Le App del DLC che lasciano uno stato scritto sulla scheda. Due si
      // spengono da qui, una no: Big IAAA e' l'App comprata, come Ziggurat.
      if (statusWatchbox(actor)) {
        states.push({
          flag: "watchbox",
          name: APP_PURCHASABLE.watchbox.name,
          text: statusWatchbox(actor).room,
          note: game.i18n.format("CPRX.StatesWatch", { dv: WATCHBOX_DV_STEALTH }),
          // Il master sa se qualcuno e' entrato nella stanza: da qui suona.
          trigger: true
        });
      }

      // I guai di HusTool: con un 10 il manuale manda il master alla
      // tabella degli incontri. Restano qui finche' non li segna fatti.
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
   * Spegne un effetto. Il master possiede ogni scheda, quindi scrive
   * diretto — nessuna busta, nessun client eletto.
   */
  async _onRevokeStatus(event, target) {
    const actor = game.actors.get(target.dataset.id);
    const flag = target.dataset.flag;

    // Ziggurat e Big IAAA non sono in elenco di proposito: sono le App
    // comprate, non buff che qualcuno ti stacca.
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
   * Fa scattare WatchBox: il telefono del proprietario squilla e la stanza
   * prende una riga nel registro. La nota, se c'e', e' quello che il
   * proprietario legge — «passi nel corridoio», «la porta si e' aperta».
   */
  async _onWatchTrigger(event, target) {
    const actor = game.actors.get(target.dataset.id);
    if (!actor) return;
    const note = this.element.querySelector(`[name="watchNote-${actor.id}"]`)?.value ?? "";
    if (!(await triggerWatchbox(actor, note))) return;
    ui.notifications.info(game.i18n.format("CPRX.WatchTriggered", { name: identity(actor).handle }));
    this.render();
  },

  /** Un guaio di HusTool e' stato sistemato al tavolo. */
  async _onHusHandled(event, target) {
    const actor = game.actors.get(target.dataset.id);
    const id = target.dataset.entry;
    if (!actor || !id) return;
    const entries = readEntries(actor, "hustool").map(v => (v.id === id ? { ...v, handled: true } : v));
    await writeEntries(actor, "hustool", entries);
    this.render();
  },
};
