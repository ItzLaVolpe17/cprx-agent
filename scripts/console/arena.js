/**
 * The arena: the linked gladiators and the Agents to repair.
 *
 * Methods of the `AgentMaster` class: they are mounted on the class in
 * `console.js` with `mix()`, so `this` is the window as if they were
 * written inside it. `actions` are the static methods (the `data-action`
 * handlers), `methods` the instance ones.
 */
import {
  MODULE
} from "../common.js";
import {
  listPlayers
} from "../network.js";
import {
  identity
} from "../character.js";
import {
  agentDestroyed
} from "../item.js";
import {
  arenaBalance, gladiatorOf
} from "../arena.js";
import {
  appOwned
} from "../data.js";
import {
  Agent
} from "../phone.js";

export const methods = {

  /**
   * The arena seen from the desk: who has a gladiator, how it is going, and
   * the chance to pull the plug on an Agent burned by mistake.
   */
  _contextArena() {
    const rows = listPlayers().map(a => {
      const glad = gladiatorOf(a);
      const balance = arenaBalance(a);
      return {
        id: a.id,
        name: identity(a).handle,
        gladiator: glad?.name ?? "",
        hasGladiator: !!glad,
        destroyed: agentDestroyed(a),
        ...balance
      };
    });

    return {
      viewMasterArena: true,
      empty: rows.length === 0,
      rows,
      damage: game.settings.get(MODULE, "damageArena") || "2d6"
    };
  },
};

export const actions = {

  /** Puts a burned Agent back on its feet: the master does not pay the price. */
  async _onRepairFromConsole(event, target) {
    const actor = game.actors.get(target.dataset.id);
    if (!actor) return;

    await actor.unsetFlag(MODULE, "agentDestroyed");
    await actor.setFlag(MODULE, "appInstalled", appOwned(actor));
    Agent.instances.get(actor.id)?.refresh();
    this.render();
  },
};
