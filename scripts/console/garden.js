/**
 * Garden seen by the master.
 *
 * Methods of the `AgentMaster` class: they are mounted on the class in
 * `console.js` with `mix()`, so `this` is the window as if they were
 * written inside it. `actions` are the static methods (the `data-action`
 * handlers), `methods` the instance ones.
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
   * Garden seen from the desk: the whole board, with the bin on every post
   * and every comment. The master writes directly — the setting is a world
   * one — and signs with the name they choose: on a public board an NPC
   * speaks, not "the master".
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
        hasComments: comments.length > 0,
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

  /** The master's Garden signature: the one used last time, or the NPC's. */
  _signatureGarden() {
    return this.status.gardenSignature
      || identityMaster().name
      || game.i18n.localize("CPRX.GardenEditorial");
  },

  /* --- Garden ------------------------------------------------------- */

  /** The signature is read again from the field at every gesture, and kept for the next. */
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
