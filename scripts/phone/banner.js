/**
 * The notification banner that drops from the top, in any App.
 *
 * Methods of the `Agent` class: they are mounted on the class in
 * `phone.js` with `mix()`, so `this` is the window as if they
 * were written inside it. `actions` are the static methods (the
 * `data-action` handlers), `methods` the instance ones.
 */
import {
  APP_PURCHASABLE, MODULE, TYPE, now
} from "../common.js";
import {
  nameForNumber
} from "../network.js";
import {
  labelHidden
} from "../hiding.js";
import {
  keyGroup, membersOf, nameGroupDefault
} from "../groups.js";
import {
  markRead, markForAccount, traffic
} from "../traffic.js";
import {
  mailRead, markMailRead
} from "../zpost.js";
import {
  BANNER_DURATION
} from "../phone.js";

export const methods = {

  /**
   * The banner that drops from the top when something arrives. It comes
   * from the prototype, and closes the hole the dashboard notifications
   * left open: inside an App there was **nothing** saying someone had
   * written to you, and you saw the dashboard only by going back.
   *
   * It shows one row only — the most recent unread — and it is not a list:
   * a phone that stacks five banners over the screen lets you read
   * nothing. The others stay in the dashboard notifications, which is the
   * place where you look at what happened.
   *
   * It drops only once per message: it stays a few seconds, then withdraws
   * by itself and is marked as seen (`_handleBanner()`). The unread dot
   * stays, and the dashboard keeps carrying the row.
   *
   * It does not show on the thread you are already reading — it would tell
   * you something under your eyes — and a hidden number stays `???` here as
   * everywhere.
   */
  _contextBanner() {
    const myNumber = this.actor.id;
    const readMarks = this.actor.getFlag(MODULE, "readMarks") ?? {};
    const views = Number(this.actor.getFlag(MODULE, "callsViews")) || 0;
    // A banner already seen does not come back: neither on reopening the Agent
    // nor at every redraw. The mark lives on the sheet (`bannerSeen`) — on the
    // instance it died with the window, and the same notification fell again at every opening.
    const closed = Math.max(Number(this.actor.getFlag(MODULE, "bannerSeen")) || 0,
      Number(this._bannerClosed) || 0);

    const read = mailRead(this.actor);
    let last = null;
    for (const v of traffic(this.actor)) {
      if (v.fromActor === myNumber) continue;
      if (v.type !== TYPE.SMS && v.type !== TYPE.EMAIL
        && !(v.type === TYPE.CALL && v.status === "ring")) continue;

      const key = v.idGroup ? keyGroup(v.idGroup) : v.from;
      const fresh = v.type === TYPE.SMS
        ? v.when > (readMarks[key] ?? 0)
        : (v.type === TYPE.EMAIL ? !read.has(v.idEntry) : v.when > views);
      if (!fresh || v.when <= closed) continue;
      if (!last || v.when > last.when) last = { ...v, key };
    }

    if (!last) return {};

    // The thread you are reading does not need a banner to announce it
    // to you.
    if (this.status.app === "messages" && this.status.conversation === last.key) return {};

    // A mail has its own banner: who, the subject, and tapping it opens it.
    if (last.type === TYPE.EMAIL) {
      if (this.status.app === "zpost" && this.status.email === last.idEntry) return {};
      return {
        banner: {
          title: this._senderMail(last),
          text: last.subject || game.i18n.localize("CPRX.ZpostWithoutSubject"),
          app: APP_PURCHASABLE.zpost.name,
          icon: APP_PURCHASABLE.zpost.icon,
          genre: "sms",
          number: "",
          email: last.idEntry,
          when: last.when
        }
      };
    }

    const hidden = !last.idGroup && this._hidden(last.from, !!last.anonymous);
    const who = hidden
      ? labelHidden()
      : (nameForNumber(this.actor, last.from) || last.fromName || last.from || "—");

    const group = !!last.idGroup;
    const call = last.type === TYPE.CALL;

    return {
      banner: {
        title: group ? (last.nameGroup || nameGroupDefault(membersOf(last))) : who,
        text: call
          ? game.i18n.localize("CPRX.NoticeCallMissed")
          : (group ? `${who}: ` : "") + (last.text ?? "").slice(0, 70),
        app: game.i18n.localize(call ? "CPRX.AppPhone" : "CPRX.AppMessages"),
        icon: call ? "fa-solid fa-phone-slash"
          : (group ? "fa-solid fa-users" : "fa-solid fa-comment-sms"),
        genre: call ? "missed" : "sms",
        number: call ? "" : last.key,
        when: last.when
      }
    };
  },

  /**
   * The banner that just appeared: it drops with the animation **only the
   * first time** — a redraw for every row the postman archived made it
   * fall again and again — and after a few seconds it withdraws by itself.
   */
  _handleBanner(banner) {
    if (!banner) return;
    const node = this.element.querySelector(".agent-banner");
    if (this._bannerAnimated === banner.when) node?.classList.add("stop");
    this._bannerAnimated = banner.when;

    if (this._timerBanner && this._timerBannerFor === banner.when) return;
    window.clearTimeout(this._timerBanner);
    this._timerBannerFor = banner.when;
    this._timerBanner = window.setTimeout(() => {
      this._timerBanner = null;
      this._markBannerView(banner.when);
    }, BANNER_DURATION);
  },

  async _markBannerView(when, { redraw = true } = {}) {
    this._bannerClosed = Math.max(Number(this._bannerClosed) || 0, when);
    const already = Number(this.actor.getFlag(MODULE, "bannerSeen")) || 0;
    // Whoever owns the sheet writes it. The GM looking inside a player's
    // phone keeps it on the instance: otherwise, just by opening
    // it, the banner would disappear for the player before they see it.
    if (markForAccount(this.actor) && when > already) {
      await this.actor.setFlag(MODULE, "bannerSeen", when);
    } else if (redraw) {
      this.refresh();
    }
  },
};

export const actions = {

  /* --- the notification banner --------------------------------------- */

  /**
   * Tapping the banner leads where the thing happened: a thread if there is
   * a number, the phone's recents if it was a missed call. It is the same
   * rule as the dashboard notifications, and goes through the same two handlers.
   */
  async _onBannerOpen(event, target) {
    await this._markBannerView(Number(target.dataset.when) || now(), { redraw: false });

    if (target.dataset.email) {
      this._go("zpost", { email: target.dataset.email });
      await markMailRead(this.actor, target.dataset.email);
      return;
    }

    const number = target.dataset.number || "";
    if (number) {
      this.status = { app: "messages", edit: null, conversation: number };
      this._scroll = 0;
      await markRead(this.actor, number);
      this.render();
      return;
    }

    this._go("phone", { phoneSheet: "recent" });
    this._markCallsViews();
  },

  /**
   * Closing the banner marks nothing as read: the dot in the list stays,
   * and the dashboard keeps carrying the row. It only marks that you saw
   * that banner, and it does not fall again.
   */
  async _onBannerClose(event, target) {
    event.stopPropagation();
    await this._markBannerView(Number(target.dataset.when) || now());
  },
};
