/**
 * L'arena: i gladiatori collegati e gli Agent da riparare.
 *
 * Metodi della classe `AgentMaster`: si montano sulla classe in
 * `master.js` con `mescola()`, quindi `this` e' la finestra come se
 * fossero scritti dentro. `azioni` sono i metodi statici (i gestori di
 * `data-action`), `metodi` quelli dell'istanza.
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
   * L'arena vista dal banco: chi ha un gladiatore, come sta andando, e la
   * possibilita' di staccare la spina a un Agent bruciato per sbaglio.
   */
  _contextArena() {
    const rows = listPlayers().map(a => {
      const glad = gladiatorOf(a);
      const balance = arenaBalance(a);
      return {
        id: a.id,
        name: identity(a).handle,
        gladiator: glad?.name ?? "",
        haGladiator: !!glad,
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

  /** Rimette in piedi un Agent bruciato: il master non paga il prezzo. */
  async _onRepairFromConsole(event, target) {
    const actor = game.actors.get(target.dataset.id);
    if (!actor) return;

    await actor.unsetFlag(MODULE, "agentDestroyed");
    await actor.setFlag(MODULE, "appInstalled", appOwned(actor));
    Agent.instances.get(actor.id)?.refresh();
    this.render();
  },
};
