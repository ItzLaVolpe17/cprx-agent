/**
 * Il vetro di blocco.
 *
 * Metodi della classe `Agent`: si montano sulla classe in
 * `finestra.js` con `mescola()`, quindi `this` e' la finestra come se
 * fossero scritti dentro. `azioni` sono i metodi statici (i gestori di
 * `data-action`), `metodi` quelli dell'istanza.
 */
import {
  pathWallpaper, wallpaperOf
} from "../common.js";
import {
  numberOf
} from "../network.js";
import {
  messagesNotRead
} from "../traffic.js";
import {
  identity, greetingWith
} from "../character.js";
import {
  formatDate, instant
} from "../time.js";

export const methods = {

  /**
   * La schermata di blocco: ora, data, chi sei, e l'impronta in basso.
   * Non e' una password — l'Agent e' gia' protetto dai permessi di Foundry.
   * E' il gesto: apri la finestra e il telefono e' spento come lo avevi
   * lasciato.
   */
  _contextLock() {
    const chi = identity(this.actor);
    return {
      viewLock: true,
      appCurrent: "lock",
      // Il vetro di blocco copre tutto: dock compreso.
      dock: null,
      // Lo sfondo e' la prima cosa che si vede aprendo il telefono.
      wallpaperVisible: !!pathWallpaper(wallpaperOf(this.actor)),
      dateLong: formatDate(instant(),
        { weekday: "long", day: "2-digit", month: "long" }),
      nameLock: greetingWith(this.actor) === "name" ? chi.name : chi.handle,
      notRead: messagesNotRead(this.actor),
      numberMy: numberOf(this.actor)
    };
  },
};

export const actions = {

  /** L'impronta. Il blocco torna da solo alla chiusura della finestra. */
  _onUnlock() {
    this._unlocked = true;
    this.element?.classList.add("in-unlock");
    window.setTimeout(() => this.element?.classList.remove("in-unlock"), 420);
    this.render();
  },

  /**
   * Rimettere il telefono in tasca senza chiudere la finestra. Riporta
   * anche alla prima pagina: riaprendolo si riparte dal quadro, come su un
   * telefono vero.
   */
  _onLock() {
    this._unlocked = false;
    this._page = 0;
    this.status = { ...this.status, app: null };
    this.render();
  },
};
