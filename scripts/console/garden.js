/**
 * Garden visto dal master.
 *
 * Metodi della classe `AgentMaster`: si montano sulla classe in
 * `master.js` con `mescola()`, quindi `this` e' la finestra come se
 * fossero scritti dentro. `azioni` sono i metodi statici (i gestori di
 * `data-action`), `metodi` quelli dell'istanza.
 */
import {
  adesso
} from "../common.js";
import {
  identitaMaster
} from "../npcs.js";
import {
  momento, momentoTesto, oraMondo
} from "../clock.js";
import {
  eseguiGarden, gardenPatch
} from "../garden.js";
import {
  AgentMaster
} from "../console.js";

export const metodi = {

  /**
   * Garden visto dal banco: la bacheca intera, con il cestino su ogni post
   * e su ogni commento. Il master ci scrive diretto — l'impostazione e' di
   * mondo — e firma col nome che sceglie: su una bacheca pubblica parla un
   * PNG, non «il master».
   */
  _contestoGarden() {
    const quando = (voce) => momentoTesto(momento(voce));
    const aperto = this.stato.gardenCommenta ?? null;
    const voci = [...gardenPatch()].reverse().map(v => {
      const commenti = (Array.isArray(v.commenti) ? v.commenti : []).map(c => ({
        id: c.id, autore: c.autore || "—", testo: c.testo ?? "",
        quando: quando(c), master: !!c.master
      }));
      return {
        id: v.id,
        autore: v.autore || "—",
        testo: v.testo ?? "",
        quando: quando(v),
        master: !!v.master,
        cuori: Array.isArray(v.cuori) ? v.cuori.length : 0,
        commenti,
        haCommenti: commenti.length > 0,
        commentaAperto: aperto === v.id
      };
    });
    return {
      vistaMasterGarden: true,
      gardenVuoto: voci.length === 0,
      gardenVoci: voci,
      gardenFirma: this._firmaGarden()
    };
  },

  /** La firma del master su Garden: quella usata l'ultima volta, o il numero libero. */
  _firmaGarden() {
    return this.stato.gardenFirma
      || identitaMaster().nome
      || game.i18n.localize("CPRX.GardenRedazione");
  },

  /* --- Garden ------------------------------------------------------- */

  /** La firma si rilegge dal campo a ogni gesto, e resta per il prossimo. */
  _leggiFirma() {
    const campo = this.element.querySelector('[name="gardenFirma"]');
    const firma = (campo?.value ?? "").trim();
    if (firma) this.stato.gardenFirma = firma;
    return this._firmaGarden();
  },
};

export const azioni = {

  async _onGardenMPubblica() {
    const campo = this.element.querySelector('[name="gardenTesto"]');
    const testo = (campo?.value ?? "").trim();
    if (!testo) return;
    await eseguiGarden({
      azione: "pubblica",
      id: foundry.utils.randomID(),
      autore: this._leggiFirma(),
      numero: identitaMaster().numero,
      testo,
      quando: adesso(),
      mondo: oraMondo(),
      master: true
    });
    this.render();
  },

  _onGardenMCommentaApri(event, target) {
    this._leggiFirma();
    const id = target.dataset.id;
    this.stato.gardenCommenta = this.stato.gardenCommenta === id ? null : id;
    this.render();
  },

  async _onGardenMCommenta(event, target) {
    const campo = this.element.querySelector('[name="gardenCommento"]');
    const testo = (campo?.value ?? "").trim();
    if (!testo) return;
    await eseguiGarden({
      azione: "commenta",
      id: target.dataset.id,
      idCommento: foundry.utils.randomID(),
      autore: this._leggiFirma(),
      numero: identitaMaster().numero,
      testo,
      quando: adesso(),
      mondo: oraMondo(),
      master: true
    });
    this.stato.gardenCommenta = null;
    this.render();
  },

  async _onGardenMCancella(event, target) {
    const conferma = await AgentMaster._chiediConferma(
      game.i18n.localize("CPRX.GardenCancella"),
      game.i18n.localize("CPRX.GardenCancellaTesto"));
    if (!conferma) return;
    await eseguiGarden({ azione: "cancella", id: target.dataset.id, master: true });
    this.render();
  },

  async _onGardenMCancellaCommento(event, target) {
    await eseguiGarden({
      azione: "cancellaCommento", id: target.dataset.id,
      idCommento: target.dataset.commento, master: true
    });
    this.render();
  },
};
