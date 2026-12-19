/**
 * The lock glass.
 *
 * Methods of the `Agent` class: they are mounted on the class in
 * `phone.js` with `mix()`, so `this` is the window as if they
 * were written inside it. `actions` are the static methods (the
 * `data-action` handlers), `methods` the instance ones.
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
   * The lock screen: time, date, who you are, and the fingerprint at the bottom.
   * It is not a password — the Agent is already protected by Foundry's
   * permissions. It is the gesture: you open the window and the phone is off as
   * you left it.
   */
  _contextLock() {
    const chi = identity(this.actor);
    return {
      viewLock: true,
      appCurrent: "lock",
      // The lock glass covers everything: dock included.
      dock: null,
      // The wallpaper is the first thing you see when opening the phone.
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

  /** The fingerprint. The lock comes back by itself when the window closes. */
  _onUnlock() {
    this._unlocked = true;
    this.element?.classList.add("in-unlock");
    window.setTimeout(() => this.element?.classList.remove("in-unlock"), 420);
    this.render();
  },

  /**
   * Putting the phone back in the pocket without closing the window. It also
   * goes back to the first page: reopening it starts from the dashboard, as on a
   * real phone.
   */
  _onLock() {
    this._unlocked = false;
    this._page = 0;
    this.status = { ...this.status, app: null };
    this.render();
  },
};
