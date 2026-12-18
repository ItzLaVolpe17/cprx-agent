/**
 * L'arena: i gladiatori collegati e gli Agent da riparare.
 *
 * Metodi della classe `AgentMaster`: si montano sulla classe in
 * `master.js` con `mescola()`, quindi `this` e' la finestra come se
 * fossero scritti dentro. `azioni` sono i metodi statici (i gestori di
 * `data-action`), `metodi` quelli dell'istanza.
 */
import {
  MODULO
} from "../comune.js";
import {
  elencoGiocatori
} from "../rete.js";
import {
  identita
} from "../personaggio.js";
import {
  agentDistrutto
} from "../oggetto.js";
import {
  arenaBilancio, gladiatoreDi
} from "../arena.js";
import {
  appPossedute
} from "../dati.js";
import {
  Agent
} from "../finestra.js";

export const metodi = {

  /**
   * L'arena vista dal banco: chi ha un gladiatore, come sta andando, e la
   * possibilita' di staccare la spina a un Agent bruciato per sbaglio.
   */
  _contestoArena() {
    const righe = elencoGiocatori().map(a => {
      const glad = gladiatoreDi(a);
      const bilancio = arenaBilancio(a);
      return {
        id: a.id,
        nome: identita(a).handle,
        gladiatore: glad?.name ?? "",
        haGladiatore: !!glad,
        distrutto: agentDistrutto(a),
        ...bilancio
      };
    });

    return {
      vistaMasterArena: true,
      vuoto: righe.length === 0,
      righe,
      danno: game.settings.get(MODULO, "dannoArena") || "2d6"
    };
  },
};

export const azioni = {

  /** Rimette in piedi un Agent bruciato: il master non paga il prezzo. */
  async _onRiparaDaConsole(event, target) {
    const attore = game.actors.get(target.dataset.id);
    if (!attore) return;

    await attore.unsetFlag(MODULO, "agentDistrutto");
    await attore.setFlag(MODULO, "appInstallate", appPossedute(attore));
    Agent.istanze.get(attore.id)?.aggiorna();
    this.render();
  },
};
