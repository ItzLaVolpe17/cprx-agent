/**
 * The home: the dashboard, the App grid, the system page, the notifications.
 *
 * Methods of the `Agent` class: they are mounted on the class in
 * `phone.js` with `mix()`, so `this` is the window as if they
 * were written inside it. `actions` are the static methods (the
 * `data-action` handlers), `methods` the instance ones.
 */
import {
  APP, APP_PURCHASABLE, MODULE, PAGES_HOME, TYPE, pathWallpaper, wallpaperOf
} from "../common.js";
import {
  nameForNumber, numberOf
} from "../network.js";
import {
  movements, requestsOpen
} from "../bank.js";
import {
  labelHidden
} from "../hiding.js";
import {
  moment, timeOf
} from "../clock.js";
import {
  keyGroup, membersOf, nameGroupDefault
} from "../groups.js";
import {
  thread, limitThread
} from "../archive.js";
import {
  messagesNotRead, traffic
} from "../traffic.js";
import {
  mailRead, mailNotRead
} from "../zpost.js";
import {
  callsMissed
} from "../calls.js";
import {
  identity, greetingWith, serialOf
} from "../character.js";
import {
  hasAgentInternal
} from "../item.js";
import {
  appOfDefaultVisible, proposalsHq
} from "../hq.js";
import {
  nameAppFor
} from "../corp.js";
import {
  findReputation
} from "../reputation.js";
import {
  noticesOf, formatDate, instant
} from "../time.js";
import {
  gigsFor
} from "../gigs.js";
import {
  appInstalled, readEntries
} from "../data.js";

export const methods = {

  /**
   * The dock: four fixed tiles under the screen. It is the last piece of the
   * mockup that was missing, and on a phone it is the thing used the most.
   *
   * It lives in the common context because it is rendered outside every
   * view: the same rule as the status bar.
   */
  _contextDock() {
    const app = this.status.app;
    const sheet = this.status.phoneSheet;

    return {
      // The dock is the phone's desk: it is not there on the lock glass or inside
      // a call, because there is nothing to open there.
      dock: [
        {
          app: "phone", icon: APP.phone.icon,
          label: game.i18n.localize("CPRX.AppPhone"),
          active: app === "phone" && sheet !== "contacts",
          count: callsMissed(this.actor)
        },
        {
          app: "messages", icon: APP.messages.icon,
          label: game.i18n.localize("CPRX.AppMessages"),
          active: app === "messages",
          count: messagesNotRead(this.actor)
        },
        {
          // The contacts do not fit in the dock: they live inside Phone, one tap
          // away. The Bank goes here instead, since it is opened all the time.
          app: "bank", icon: APP.bank.icon,
          label: game.i18n.localize("CPRX.AppBank"),
          active: app === "bank",
          count: requestsOpen(this.actor).length
        },
        {
          app: "jobs", icon: APP.jobs.icon,
          label: game.i18n.localize("CPRX.AppJobs"),
          active: app === "jobs"
        }
      ]
    };
  },

  _contextHome() {
    // Open jobs are one's own plus those the GM gave to you
    // or to the whole table: for whoever plays they are both «things to do».
    const jobs = [...readEntries(this.actor, "jobs"), ...gigsFor(this.actor)];
    const active = jobs.filter(l => (l.status ?? "proposed") === "proposed" || l.status === "progress");

    const installed = appInstalled(this.actor)
      .filter(key => APP_PURCHASABLE[key])
      .map(key => ({
        key,
        icon: APP_PURCHASABLE[key].icon,
        // Corp Link carries the Corporation's name: on an Arasaka employee's
        // grid the icon says «Arasaka». The product name
        // stays in the shop window, the only place where you buy it.
        label: nameAppFor(this.actor, key),
        // Bought Apps used to count nothing: a new mail left no
        // trace on the ZPost icon.
        count: key === "zpost" ? mailNotRead(this.actor).length : 0
      }));

    const page = Math.min(PAGES_HOME - 1, Math.max(0, this._page ?? 0));
    const time = (entry) => timeOf(moment(entry));

    return {
      viewHome: true,
      // The wallpaper shows here and on the lock glass, and nowhere else.
      wallpaperVisible: !!pathWallpaper(wallpaperOf(this.actor)),

      /* --- scrolling the three pages --- */
      page,
      pageDashboard: page === 0,
      pageApp: page === 1,
      pageSystem: page === 2,
      track: `translateX(-${page * (100 / PAGES_HOME)}%)`,
      pages: Array.from({ length: PAGES_HOME }, (_, i) => ({ index: i, active: i === page })),

      /* --- page 0: dashboard and device card --- */
      dateLong: formatDate(instant(),
        { weekday: "short", day: "2-digit", month: "short" }).toUpperCase(),
      handle: this.epithet,
      nameUnder: greetingWith(this.actor) === "name"
        ? identity(this.actor).handle
        : identity(this.actor).name,
      ...this._contextDevice(active.length),
      ...this._contextNotifications(time),
      notRead: messagesNotRead(this.actor),

      /* --- page 1: apps ------------- */
      // An App with `inside` has no tile of its own: it is reached from another.
      app: Object.entries(APP).filter(([key, def]) => appOfDefaultVisible(key, def)).map(([key, def]) => ({
        key,
        icon: def.icon,
        label: game.i18n.localize(def.label),
        count: key === "messages"
          ? messagesNotRead(this.actor)
          : (key === "phone"
              ? callsMissed(this.actor)
              : (key === "bank"
                  ? requestsOpen(this.actor).length
                  : (key === "hq"
                      ? proposalsHq().length
                      : (def.special ? 0 : readEntries(this.actor, key).length))))
      })),
      installed,
      howManyApp: Object.keys(APP).filter(c => appOfDefaultVisible(c, APP[c])).length + installed.length,

      /* --- page 2: network and system --- */
      ...this._contextSystem(time)
    };
  },

  /**
   * The three figures under the identity, on the home dashboard: how many
   * people you have in your contacts, how many jobs are open, what your name is worth.
   *
   * The device card used to be here — model, number, serial. They are data
   * that never change and that can be read on the system page anyway: on
   * the dashboard they stole rows from the notifications, which are what
   * people actually look at. The reputation is not a copy: it is read from
   * the system's ledger, like StreetWire.
   */
  _templateAgent() {
    return hasAgentInternal(this.actor) ? "KIROSHI · IN-LINE" : "AGENT · POCKET";
  },

  _contextDevice(howManyJobs) {
    const rep = findReputation(this.actor);

    return {
      templateAgent: this._templateAgent(),
      counts: [
        {
          value: readEntries(this.actor, "contacts").length,
          label: game.i18n.localize("CPRX.AppContacts")
        },
        {
          value: howManyJobs,
          label: game.i18n.localize("CPRX.SummaryActive")
        },
        {
          value: rep.value === null ? "—" : rep.value,
          label: game.i18n.localize("CPRX.StreetCred")
        }
      ]
    };
  },

  /**
   * The notifications: what happened on the Agent, not what is written in it.
   * Four sources — the thread (messages, calls, challenges, mail), the bank
   * log, the calendar notices and the entries the GM put on contacts, jobs and notes.
   *
   * A hidden number stays hidden here too: the notification goes through
   * `_hidden()` like everything else.
   */
  _contextNotifications(time) {
    const myNumber = this.actor.id;
    const readMarks = this.actor.getFlag(MODULE, "readMarks") ?? {};
    const read = mailRead(this.actor);
    const notices = [];

    for (const v of traffic(this.actor)) {
      const outgoing = v.fromActor === myNumber;
      if (outgoing) continue;

      const number = v.from;
      // A group message does not open with the number of whoever wrote it:
      // the thread key is the group's, and the title is its name.
      const key = v.idGroup ? keyGroup(v.idGroup) : number;
      const hidden = !v.idGroup && this._hidden(number, !!v.anonymous);
      const who = hidden
        ? labelHidden()
        : (nameForNumber(this.actor, number) || v.fromName || number || "—");

      if (v.type === TYPE.SMS) {
        notices.push({
          genre: v.idGroup ? "group" : "sms",
          icon: v.idGroup ? "fa-solid fa-users" : "fa-solid fa-comment-sms",
          title: v.idGroup
            ? (v.nameGroup || nameGroupDefault(membersOf(v)))
            : who,
          text: v.idGroup
            ? `${who}: ${(v.text ?? "").slice(0, 60)}`
            : (v.text ?? "").slice(0, 70),
          world: v.world, when: v.when, app: "messages", number: key,
          new: v.when > (readMarks[key] ?? 0)
        });
      } else if (v.type === TYPE.CALL && v.status === "ring") {
        // Missed if the chain never had an answer.
        const chain = traffic(this.actor).filter(x => x.idCall === v.idCall);
        const answer = chain.some(x => x.status === "answer");
        notices.push({
          genre: answer ? "call" : "missed",
          icon: answer ? "fa-solid fa-phone" : "fa-solid fa-phone-slash",
          title: who,
          text: game.i18n.localize(answer ? "CPRX.NoticeCallDone" : "CPRX.NoticeCallMissed"),
          when: v.when, world: v.world,
          // A call opens in the phone, under «recents»: in messages
          // there is nothing left to see.
          app: "phone", sheet: "recent",
          new: !answer && v.when > (Number(this.actor.getFlag(MODULE, "callsViews")) || 0)
        });
      } else if (v.type === TYPE.EMAIL) {
        // A mail opens itself, not the inbox: the notification carries the subject,
        // because the subject is what says what it is about.
        notices.push({
          genre: "mail", icon: APP_PURCHASABLE.zpost.icon,
          title: this._senderMail(v),
          text: v.subject || game.i18n.localize("CPRX.ZpostWithoutSubject"),
          world: v.world, when: v.when, app: "zpost", email: v.idEntry,
          new: !read.has(v.idEntry)
        });
      } else if (v.type === TYPE.CHALLENGE && v.status === "invite") {
        notices.push({
          genre: "challenge", icon: APP_PURCHASABLE.gladiator.icon,
          title: who, text: game.i18n.localize("CPRX.NoticeChallengeShort"),
          world: v.world, when: v.when, app: "gladiator"
        });
      }
    }

    for (const m of movements(this.actor)) {
      notices.push({
        genre: m.amount > 0 ? "income" : "outgoing",
        icon: APP.bank.icon,
        title: game.i18n.format(m.amount > 0 ? "CPRX.NoticeCredit" : "CPRX.NoticeDebit",
          { howMuch: Math.abs(m.amount) }),
        text: m.reason || m.counterpart || game.i18n.localize("CPRX.BankWithoutReason"),
        world: m.world, when: m.when, app: "bank"
      });
    }

    // The calendar: weeks and months going by. They are not correspondence
    // and have no sender, which is why they have a flag of their own.
    // The kind is always `master`: the fee debit already has its red row
    // from the bank log, and repeating it here would
    // double it.
    for (const a of noticesOf(this.actor)) {
      notices.push({
        genre: "master",
        icon: a.icon || APP.calendar.icon,
        title: a.title, text: a.text,
        world: a.world, when: a.when, app: a.app || "calendar"
      });
    }

    // What the GM put on the sheet: a gig, a contact.
    for (const [key, def] of Object.entries(APP)) {
      if (def.special) continue;
      for (const v of readEntries(this.actor, key)) {
        if (!v.fromMaster || !v.created) continue;
        notices.push({
          genre: "master", icon: def.icon,
          title: def.title(v),
          text: game.i18n.localize(def.label),
          world: v.world, when: v.created, app: key
        });
      }
    }

    // A notification with a number opens that thread, not the list: tapping it
    // must take you where the thing happened.
    const list = notices
      .sort((a, b) => b.when - a.when)
      .slice(0, 8)
      .map(a => ({
        ...a,
        time: time(a),
        action: a.number ? "openConversation" : "openApp"
      }));

    return { notifications: list, hasNotifications: list.length > 0 };
  },

  /**
   * The system page. The mockup showed signal, battery and three made-up
   * toggles here: in their place are the only things the Agent really knows
   * about itself — the number, how full the archive is, whether the device
   * is implanted — and the log is the real thread.
   */
  _contextSystem(time) {
    const entries = thread(this.actor);
    const limit = limitThread();

    const log = traffic(this.actor)
      .slice(-4)
      .reverse()
      .map(v => ({
        time: time(v),
        alarm: v.type === TYPE.CALL && ["missed", "declined"].includes(v.status),
        text: this._rowLog(v)
      }));

    return {
      numberSystem: numberOf(this.actor) || "—",
      agentInternal: hasAgentInternal(this.actor),
      archive: entries.length,
      archiveLimit: limit,
      archivePercent: Math.min(100, Math.round((entries.length / limit) * 100)),
      log,
      hasLog: log.length > 0,

      /* The device card lives here, no longer on the dashboard: they are data
         that never change, and this is the page where people go
         looking for them. */
      device: [
        { label: game.i18n.localize("CPRX.Device"), value: this._templateAgent() },
        { label: game.i18n.localize("CPRX.NumberDefault"), value: serialOf(this.actor) }
      ]
    };
  },

  /** A log row: what happened, not with whom. */
  _rowLog(entry) {
    const key = {
      [TYPE.SMS]: "CPRX.LogSms",
      [TYPE.CALL]: "CPRX.LogCall",
      [TYPE.CHALLENGE]: "CPRX.LogChallenge",
      [TYPE.EMAIL]: "CPRX.LogMail"
    }[entry.type] ?? "CPRX.LogTraffic";

    const outgoing = entry.fromActor === this.actor.id;
    return game.i18n.format(key, {
      toward: game.i18n.localize(outgoing ? "CPRX.LogOutgoing" : "CPRX.LogIncome")
    });
  },

  _goPage(index) {
    const p = Math.min(PAGES_HOME - 1, Math.max(0, Number.isFinite(index) ? index : 0));
    if (p === this._page) return;
    this._page = p;
    this._scroll = 0;
    this.render();
  },
};

export const actions = {

  /** The dashes under the track: the home scrolls, it does not change view. */
  _onPage(event, target) { this._goPage(Number(target.dataset.page)); },
};
