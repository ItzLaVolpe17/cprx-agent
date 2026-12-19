/**
 * Garden visto dal master.
 *
 * Metodi della classe `AgentMaster`: si montano sulla classe in
 * `master.js` con `mescola()`, quindi `this` e' la finestra come se
 * fossero scritti dentro. `azioni` sono i metodi statici (i gestori di
 * `data-action`), `metodi` quelli dell'istanza.
 */
import {
  now
} from "../common.js";
import {
  identityMaster
} from "../npcs.js";
import {
  moment, momentText, timeWorld
} from "../clock.js";
import {
  runGarden, gardenPatch
} from "../garden.js";
import {
  AgentMaster
} from "../console.js";

export const methods = {

  /**
   * Garden visto dal banco: la bacheca intera, con il cestino su ogni post
   * e su ogni commento. Il master ci scrive diretto — l'impostazione e' di
   * mondo — e firma col nome che sceglie: su una bacheca pubblica parla un
   * PNG, non «il master».
   */
  _contextGarden() {
    const when = (entry) => momentText(moment(entry));
    const open = this.status.gardenCommenting ?? null;
    const entries = [...gardenPatch()].reverse().map(v => {
      const comments = (Array.isArray(v.comments) ? v.comments : []).map(c => ({
        id: c.id, author: c.author || "—", text: c.text ?? "",
        when: when(c), master: !!c.master
      }));
      return {
        id: v.id,
        author: v.author || "—",
        text: v.text ?? "",
        when: when(v),
        master: !!v.master,
        hearts: Array.isArray(v.hearts) ? v.hearts.length : 0,
        comments,
        haComments: comments.length > 0,
        commentOpen: open === v.id
      };
    });
    return {
      viewMasterGarden: true,
      gardenEmpty: entries.length === 0,
      gardenEntries: entries,
      gardenSignature: this._signatureGarden()
    };
  },

  /** La firma del master su Garden: quella usata l'ultima volta, o il numero libero. */
  _signatureGarden() {
    return this.status.gardenSignature
      || identityMaster().name
      || game.i18n.localize("CPRX.GardenEditorial");
  },

  /* --- Garden ------------------------------------------------------- */

  /** La firma si rilegge dal campo a ogni gesto, e resta per il prossimo. */
  _readSignature() {
    const field = this.element.querySelector('[name="gardenSignature"]');
    const signature = (field?.value ?? "").trim();
    if (signature) this.status.gardenSignature = signature;
    return this._signatureGarden();
  },
};

export const actions = {

  async _onGardenMPublish() {
    const field = this.element.querySelector('[name="gardenText"]');
    const text = (field?.value ?? "").trim();
    if (!text) return;
    await runGarden({
      action: "publish",
      id: foundry.utils.randomID(),
      author: this._readSignature(),
      number: identityMaster().number,
      text,
      when: now(),
      world: timeWorld(),
      master: true
    });
    this.render();
  },

  _onGardenMCommentOpen(event, target) {
    this._readSignature();
    const id = target.dataset.id;
    this.status.gardenCommenting = this.status.gardenCommenting === id ? null : id;
    this.render();
  },

  async _onGardenMComment(event, target) {
    const field = this.element.querySelector('[name="gardenComment"]');
    const text = (field?.value ?? "").trim();
    if (!text) return;
    await runGarden({
      action: "comment",
      id: target.dataset.id,
      idComment: foundry.utils.randomID(),
      author: this._readSignature(),
      number: identityMaster().number,
      text,
      when: now(),
      world: timeWorld(),
      master: true
    });
    this.status.gardenCommenting = null;
    this.render();
  },

  async _onGardenMDelete(event, target) {
    const confirm = await AgentMaster._askConfirm(
      game.i18n.localize("CPRX.GardenDelete"),
      game.i18n.localize("CPRX.GardenDeleteText"));
    if (!confirm) return;
    await runGarden({ action: "delete", id: target.dataset.id, master: true });
    this.render();
  },

  async _onGardenMDeleteComment(event, target) {
    await runGarden({
      action: "deleteComment", id: target.dataset.id,
      idComment: target.dataset.comment, master: true
    });
    this.render();
  },
};
