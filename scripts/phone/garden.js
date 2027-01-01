/**
 * Garden, the table's board.
 *
 * Methods of the `Agent` class: they are mounted on the class in
 * `phone.js` with `mix()`, so `this` is the window as if they
 * were written inside it. `actions` are the static methods (the
 * `data-action` handlers), `methods` the instance ones.
 */
import {
  TYPE, now
} from "../common.js";
import {
  assignNumber, numberOf
} from "../network.js";
import {
  initials
} from "../hiding.js";
import {
  labelWhen, moment, momentText, timeWorld
} from "../clock.js";
import {
  send
} from "../traffic.js";
import {
  identity
} from "../character.js";
import {
  GARDEN_CHARS, gardenPatch, handleSocial, sendGarden, tintAvatar
} from "../garden.js";
import {
  Agent
} from "../phone.js";

export const methods = {

  /**
   * Garden: the local Data Pool. It is the only shared archive that players
   * write to as well, so posts travel as envelopes and the postman drops
   * them — the same road as messages, for the same reason (only a GM
   * writes world settings).
   */
  _contextGarden() {
    const myNumber = numberOf(this.actor);
    const all = gardenPatch();
    const openId = this.status.gardenPost ?? null;
    const mine = this.status.gardenFeed === "mine";
    const mayTouch = this.canWrite && !!myNumber;

    const author = (entry) => ({
      author: entry.author || "—",
      handle: handleSocial(entry.author),
      initial: initials(entry.author || "—"),
      tint: tintAvatar(entry.author),
      when: labelWhen(entry)
    });
    const post = (v) => {
      const comments = Array.isArray(v.comments) ? v.comments : [];
      const hearts = Array.isArray(v.hearts) ? v.hearts : [];
      return {
        id: v.id,
        ...author(v),
        text: v.text ?? "",
        hearts: hearts.length,
        // One heart per number: the count is the list of who put one,
        // not a counter anyone can push up by pressing twice.
        on: !!myNumber && hearts.includes(myNumber),
        mine: !!myNumber && v.number === myNumber,
        replies: comments.length
      };
    };

    // The open post: a screen of its own, with the replies below and the field
    // to reply at the bottom, as on a real social network. If it has been
    // deleted in the meantime you go back to the feed.
    const open = openId ? all.find(v => v.id === openId) : null;
    if (open) {
      const main = post(open);
      const replies = (Array.isArray(open.comments) ? open.comments : []).map(c => ({
        id: c.id,
        ...author(c),
        text: c.text ?? "",
        // Only what carries one's own number can be deleted.
        mine: !!myNumber && c.number === myNumber
      }));
      return {
        viewGarden: true,
        gardenOpen: true,
        gardenPost: { ...main, data: momentText(moment(open)) },
        gardenReplies: replies,
        gardenHasReplies: replies.length > 0,
        gardenCanWrite: mayTouch,
        gardenChars: GARDEN_CHARS
      };
    }

    if (this.status.gardenWrite && mayTouch) {
      const me = identity(this.actor).handle;
      return {
        viewGarden: true,
        gardenWrite: true,
        gardenMe: { initial: initials(me), tint: tintAvatar(me), handle: handleSocial(me), name: me },
        gardenChars: GARDEN_CHARS,
        gardenCanWrite: mayTouch
      };
    }

    const entries = [...all].reverse()
      .filter(v => !mine || (!!myNumber && v.number === myNumber))
      .slice(0, 60)
      .map(post);

    return {
      viewGarden: true,
      gardenFeed: true,
      gardenSheets: [
        { key: "all", label: game.i18n.localize("CPRX.GardenForYou"), active: !mine },
        { key: "mine", label: game.i18n.localize("CPRX.GardenYours"), active: mine }
      ],
      gardenEmpty: entries.length === 0,
      gardenEmptyText: game.i18n.localize(mine ? "CPRX.GardenEmptyMine" : "CPRX.GardenEmpty"),
      gardenEntries: entries,
      gardenCanWrite: mayTouch
    };
  },
};

export const actions = {

  /* --- Garden ------------------------------------------------------- */

  /**
   * A post travels as an envelope: only the postman writes on the board —
   * which is a world setting. Without a GM connected the post stays in
   * storage and shows up when one arrives.
   */
  async _onGardenPublish() {
    if (!this.canWrite) return;

    const text = (this.element.querySelector('[name="text"]')?.value ?? "").trim()
      .slice(0, GARDEN_CHARS);
    if (!text) return;

    const myNumber = await assignNumber(this.actor);
    if (!myNumber) return;

    await send({
      type: TYPE.GARDEN,
      from: myNumber,
      fromActor: this.actor,
      // On the Patch you sign with the handle, not with the sheet's name: on
      // a public board goes the street name, which is also the one
      // the Agent uses everywhere.
      fromName: identity(this.actor).handle,
      // On Garden you sign: it is a public board, not correspondence.
      // Whoever wants to stay hidden does not post.
      anonymous: false,
      text
    });

    // Posted, back to the feed: the post appears as soon as the postman
    // drops it.
    this.status = { ...this.status, gardenWrite: false, gardenPost: null, gardenFeed: "all" };
    ui.notifications.info(game.i18n.localize("CPRX.GardenPublished"));
    this.render();
  },

  /** The feed: all posts, or only yours. */
  _onGardenFeed(event, target) {
    this.status = { ...this.status, gardenFeed: target.dataset.feed, gardenPost: null };
    this._scroll = 0;
    this.render();
  },

  /** Opens a post on its own screen, with the replies. Without an id, goes back. */
  _onGardenOpen(event, target) {
    this.status = { ...this.status, gardenPost: target.dataset.id || null, gardenWrite: false };
    this._scroll = 0;
    this.render();
  },

  /** The composer: a screen of its own, as on the phone. */
  _onGardenWrite(event, target) {
    this.status = { ...this.status, gardenWrite: !target.dataset.close, gardenPost: null };
    this.render();
  },

  /**
   * The heart. The board is a world setting, so a GM writes it: from a
   * player client it goes through the envelope, like the post. The order
   * carries the wanted state, not «toggle»: done twice it does not change.
   */
  async _onGardenHeart(event, target) {
    if (!this.canWrite) return;
    const myNumber = numberOf(this.actor);
    const entry = gardenPatch().find(v => v.id === target.dataset.id);
    if (!myNumber || !entry) return;

    const on = !(Array.isArray(entry.hearts) && entry.hearts.includes(myNumber));
    await sendGarden(this.actor, { action: "heart", id: entry.id, on });
    this.render();
  },

  async _onGardenComment(event, target) {
    if (!this.canWrite) return;
    const field = this.element.querySelector('[name="gardenComment"]');
    const text = (field?.value ?? "").trim().slice(0, GARDEN_CHARS);
    if (!text) return;

    const myNumber = await assignNumber(this.actor);
    if (!myNumber) return;

    await sendGarden(this.actor, {
      action: "comment",
      id: target.dataset.id,
      idComment: foundry.utils.randomID(),
      // Signed with the handle, like the post.
      author: identity(this.actor).handle,
      text,
      when: now(),
      world: timeWorld()
    });

    if (field) field.value = "";
    this.render();
  },

  /** One's own post, and with it the comments it had under it. */
  async _onGardenDelete(event, target) {
    if (!this.canWrite) return;
    const confirm = await Agent._askConfirm(
      game.i18n.localize("CPRX.GardenDelete"),
      game.i18n.localize("CPRX.GardenDeleteText"));
    if (!confirm) return;

    await sendGarden(this.actor, { action: "delete", id: target.dataset.id });
    this.render();
  },

  async _onGardenDeleteComment(event, target) {
    if (!this.canWrite) return;
    await sendGarden(this.actor, {
      action: "deleteComment",
      id: target.dataset.id,
      idComment: target.dataset.comment
    });
    this.render();
  },
};
