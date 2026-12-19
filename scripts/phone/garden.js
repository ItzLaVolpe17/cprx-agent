/**
 * Garden, la bacheca del tavolo.
 *
 * Metodi della classe `Agent`: si montano sulla classe in
 * `finestra.js` con `mescola()`, quindi `this` e' la finestra come se
 * fossero scritti dentro. `azioni` sono i metodi statici (i gestori di
 * `data-action`), `metodi` quelli dell'istanza.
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
   * Garden: il Data Pool locale. E' l'unico archivio condiviso su cui
   * scrivono anche i giocatori, quindi i post viaggiano come buste e li
   * deposita il postino — la stessa strada dei messaggi, per lo stesso
   * motivo (sulle impostazioni di mondo scrive solo un GM).
   */
  _contextGarden() {
    const mio = numberOf(this.actor);
    const all = gardenPatch();
    const openId = this.status.gardenPost ?? null;
    const mine = this.status.gardenFeed === "mine";
    const puo = this.canWrite && !!mio;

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
        // Un cuore per numero: il conto sta nell'elenco di chi l'ha messo,
        // non in un contatore che chiunque puo' far salire premendo due volte.
        on: !!mio && hearts.includes(mio),
        mine: !!mio && v.number === mio,
        replies: comments.length
      };
    };

    // Il post aperto: una schermata sua, con le risposte sotto e il campo
    // per rispondere in fondo, come su un social vero. Se nel frattempo e'
    // stato cancellato si torna al feed.
    const open = openId ? all.find(v => v.id === openId) : null;
    if (open) {
      const principale = post(open);
      const replies = (Array.isArray(open.comments) ? open.comments : []).map(c => ({
        id: c.id,
        ...author(c),
        text: c.text ?? "",
        // Si cancella solo quello che porta il proprio numero.
        mine: !!mio && c.number === mio
      }));
      return {
        viewGarden: true,
        gardenOpen: true,
        gardenPost: { ...principale, data: momentText(moment(open)) },
        gardenReplies: replies,
        gardenHaReplies: replies.length > 0,
        gardenCanWrite: puo,
        gardenChars: GARDEN_CHARS
      };
    }

    if (this.status.gardenWrite && puo) {
      const io = identity(this.actor).handle;
      return {
        viewGarden: true,
        gardenWrite: true,
        gardenMe: { initial: initials(io), tint: tintAvatar(io), handle: handleSocial(io), name: io },
        gardenChars: GARDEN_CHARS,
        gardenCanWrite: puo
      };
    }

    const entries = [...all].reverse()
      .filter(v => !mine || (!!mio && v.number === mio))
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
      gardenCanWrite: puo
    };
  },
};

export const actions = {

  /* --- Garden ------------------------------------------------------- */

  /**
   * Un post viaggia come una busta: sulla bacheca — che e' un'impostazione
   * di mondo — scrive solo il postino. Senza un GM collegato il post resta
   * in giacenza e compare quando ne arriva uno.
   */
  async _onGardenPublish() {
    if (!this.canWrite) return;

    const text = (this.element.querySelector('[name="text"]')?.value ?? "").trim()
      .slice(0, GARDEN_CHARS);
    if (!text) return;

    const mio = await assignNumber(this.actor);
    if (!mio) return;

    await send({
      type: TYPE.GARDEN,
      from: mio,
      fromActor: this.actor,
      // Sulla Patch si firma con l'handle, non col nome della scheda: su
      // una bacheca pubblica ci va il nome di strada, che e' anche quello
      // che l'Agent usa dappertutto.
      fromName: identity(this.actor).handle,
      // Su Garden si firma: e' una bacheca pubblica, non corrispondenza.
      // Chi vuole restare coperto non pubblica.
      anonymous: false,
      text
    });

    // Pubblicato, si torna al feed: il post compare appena il postino lo
    // deposita.
    this.status = { ...this.status, gardenWrite: false, gardenPost: null, gardenFeed: "all" };
    ui.notifications.info(game.i18n.localize("CPRX.GardenPublished"));
    this.render();
  },

  /** Il feed: tutti i post, o solo i tuoi. */
  _onGardenFeed(event, target) {
    this.status = { ...this.status, gardenFeed: target.dataset.feed, gardenPost: null };
    this._scroll = 0;
    this.render();
  },

  /** Apre un post nella sua schermata, con le risposte. Senza id, torna. */
  _onGardenOpen(event, target) {
    this.status = { ...this.status, gardenPost: target.dataset.id || null, gardenWrite: false };
    this._scroll = 0;
    this.render();
  },

  /** Il compositore: una schermata sua, come sul telefono. */
  _onGardenWrite(event, target) {
    this.status = { ...this.status, gardenWrite: !target.dataset.close, gardenPost: null };
    this.render();
  },

  /**
   * Il cuore. La bacheca e' un'impostazione di mondo, quindi lo scrive un
   * GM: da un client giocatore passa dalla busta, come il post. L'ordine
   * porta lo stato voluto, non «inverti»: rifatto due volte non cambia.
   */
  async _onGardenHeart(event, target) {
    if (!this.canWrite) return;
    const mio = numberOf(this.actor);
    const entry = gardenPatch().find(v => v.id === target.dataset.id);
    if (!mio || !entry) return;

    const on = !(Array.isArray(entry.hearts) && entry.hearts.includes(mio));
    await sendGarden(this.actor, { action: "heart", id: entry.id, on });
    this.render();
  },

  async _onGardenComment(event, target) {
    if (!this.canWrite) return;
    const field = this.element.querySelector('[name="gardenComment"]');
    const text = (field?.value ?? "").trim().slice(0, GARDEN_CHARS);
    if (!text) return;

    const mio = await assignNumber(this.actor);
    if (!mio) return;

    await sendGarden(this.actor, {
      action: "comment",
      id: target.dataset.id,
      idComment: foundry.utils.randomID(),
      // Si firma con l'handle, come il post.
      author: identity(this.actor).handle,
      text,
      when: now(),
      world: timeWorld()
    });

    if (field) field.value = "";
    this.render();
  },

  /** Il proprio post, e con lui i commenti che aveva sotto. */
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
