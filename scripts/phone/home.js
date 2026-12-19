/**
 * La home: il quadro, la griglia delle App, la pagina di sistema, le notifiche.
 *
 * Metodi della classe `Agent`: si montano sulla classe in
 * `finestra.js` con `mescola()`, quindi `this` e' la finestra come se
 * fossero scritti dentro. `azioni` sono i metodi statici (i gestori di
 * `data-action`), `metodi` quelli dell'istanza.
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
  haAgentInternal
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
   * Il dock: quattro tessere fisse sotto lo schermo. E' l'ultimo pezzo del
   * mockup che mancava, e su un telefono e' la cosa che si usa di piu'.
   *
   * Sta nel contesto comune perche' si rende fuori da ogni vista: la stessa
   * regola della barra di stato.
   */
  _contextDock() {
    const app = this.status.app;
    const sheet = this.status.phoneSheet;

    return {
      // Il dock e' la scrivania del telefono: sul vetro di blocco e dentro
      // una chiamata non c'e', perche' li' non c'e' niente da aprire.
      dock: [
        {
          app: "phone", icon: APP.phone.icon,
          label: game.i18n.localize("CPRX.AppPhone"),
          active: app === "phone" && sheet !== "contacts",
          conteggio: callsMissed(this.actor)
        },
        {
          app: "messages", icon: APP.messages.icon,
          label: game.i18n.localize("CPRX.AppMessages"),
          active: app === "messages",
          conteggio: messagesNotRead(this.actor)
        },
        {
          // La rubrica nel dock non ci sta: sta dentro Phone, a un tocco di
          // distanza. Qui ci va la Banca, che invece si apre di continuo.
          app: "bank", icon: APP.bank.icon,
          label: game.i18n.localize("CPRX.AppBank"),
          active: app === "bank",
          conteggio: requestsOpen(this.actor).length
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
    // I lavori aperti sono i propri piu' quelli che il master ha dato a te
    // o a tutto il tavolo: per chi gioca sono tutti e due «cose da fare».
    const jobs = [...readEntries(this.actor, "jobs"), ...gigsFor(this.actor)];
    const active = jobs.filter(l => (l.status ?? "proposed") === "proposed" || l.status === "progress");

    const installed = appInstalled(this.actor)
      .filter(key => APP_PURCHASABLE[key])
      .map(key => ({
        key,
        icon: APP_PURCHASABLE[key].icon,
        // Corp Link porta il nome della Corporazione: sulla griglia di un
        // dipendente Arasaka l'icona dice «Arasaka». Il nome del prodotto
        // resta in vetrina, che e' l'unico posto dove lo compri.
        label: nameAppFor(this.actor, key),
        // Le App comprate non contavano niente: una mail nuova non lasciava
        // traccia sull'icona di ZPost.
        conteggio: key === "zpost" ? mailNotRead(this.actor).length : 0
      }));

    const page = Math.min(PAGES_HOME - 1, Math.max(0, this._page ?? 0));
    const ora = (entry) => timeOf(moment(entry));

    return {
      viewHome: true,
      // Lo sfondo si vede qui e sul vetro di blocco, e in nessun altro posto.
      wallpaperVisible: !!pathWallpaper(wallpaperOf(this.actor)),

      /* --- scorrimento delle tre pagine --- */
      page,
      pageDashboard: page === 0,
      pageApp: page === 1,
      pageSystem: page === 2,
      track: `translateX(-${page * (100 / PAGES_HOME)}%)`,
      pages: Array.from({ length: PAGES_HOME }, (_, i) => ({ index: i, active: i === page })),

      /* --- pagina 0: quadro e scheda del dispositivo --- */
      dateLong: formatDate(instant(),
        { weekday: "short", day: "2-digit", month: "short" }).toUpperCase(),
      handle: this.appellativo,
      nameUnder: greetingWith(this.actor) === "name"
        ? identity(this.actor).handle
        : identity(this.actor).name,
      ...this._contextDevice(active.length),
      ...this._contextNotifications(ora),
      notRead: messagesNotRead(this.actor),

      /* --- pagina 1: applicazioni --- */
      // Un'App con `dentro` non ha una casella sua: ci si arriva da un'altra.
      app: Object.entries(APP).filter(([key, def]) => appOfDefaultVisible(key, def)).map(([key, def]) => ({
        key,
        icon: def.icon,
        label: game.i18n.localize(def.label),
        conteggio: key === "messages"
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

      /* --- pagina 2: rete e sistema --- */
      ...this._contextSystem(ora)
    };
  },

  /**
   * Le tre cifre sotto l'identita', nel quadro della home: quante persone
   * hai in rubrica, quanti lavori hai aperti, quanto vale il tuo nome.
   *
   * Prima qui c'era la scheda del dispositivo — modello, numero, seriale.
   * Sono dati che non cambiano mai e che si leggono comunque nella pagina
   * di sistema: nel quadro rubavano righe alle notifiche, che sono la cosa
   * che si guarda davvero. La reputazione non e' una copia: la legge dal
   * ledger del sistema, come StreetWire.
   */
  _templateAgent() {
    return haAgentInternal(this.actor) ? "KIROSHI · IN-LINE" : "AGENT · POCKET";
  },

  _contextDevice(howManyJobs) {
    const rep = findReputation(this.actor);

    return {
      templateAgent: this._templateAgent(),
      conteggi: [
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
   * Le notifiche: cosa e' successo sull'Agent, non cosa c'e' scritto dentro.
   * Tre sorgenti — il filo (messaggi, chiamate, sfide), il registro della
   * banca, e le voci messe dal master su contatti, lavori e note.
   *
   * Un numero coperto resta coperto anche qui: la notifica passa da
   * `_coperto()` come tutto il resto.
   */
  _contextNotifications(ora) {
    const mio = this.actor.id;
    const readMarks = this.actor.getFlag(MODULE, "readMarks") ?? {};
    const read = mailRead(this.actor);
    const notices = [];

    for (const v of traffic(this.actor)) {
      const outgoing = v.fromActor === mio;
      if (outgoing) continue;

      const number = v.from;
      // Un messaggio di gruppo non si apre col numero di chi l'ha scritto:
      // la chiave del filo e' quella del gruppo, e il titolo e' il suo nome.
      const key = v.idGroup ? keyGroup(v.idGroup) : number;
      const hidden = !v.idGroup && this._hidden(number, !!v.anonymous);
      const chi = hidden
        ? labelHidden()
        : (nameForNumber(this.actor, number) || v.fromName || number || "—");

      if (v.type === TYPE.SMS) {
        notices.push({
          genre: v.idGroup ? "group" : "sms",
          icon: v.idGroup ? "fa-solid fa-users" : "fa-solid fa-comment-sms",
          title: v.idGroup
            ? (v.nameGroup || nameGroupDefault(membersOf(v)))
            : chi,
          text: v.idGroup
            ? `${chi}: ${(v.text ?? "").slice(0, 60)}`
            : (v.text ?? "").slice(0, 70),
          world: v.world, when: v.when, app: "messages", number: key,
          new: v.when > (readMarks[key] ?? 0)
        });
      } else if (v.type === TYPE.CALL && v.status === "ring") {
        // Persa se nella catena non c'e' mai stata una risposta.
        const catena = traffic(this.actor).filter(x => x.idCall === v.idCall);
        const answer = catena.some(x => x.status === "answer");
        notices.push({
          genre: answer ? "call" : "missed",
          icon: answer ? "fa-solid fa-phone" : "fa-solid fa-phone-slash",
          title: chi,
          text: game.i18n.localize(answer ? "CPRX.NoticeCallDone" : "CPRX.NoticeCallMissed"),
          when: v.when, world: v.world,
          // Una chiamata si apre nel telefono, sotto «recenti»: nei messaggi
          // non c'e' piu' niente da vedere.
          app: "phone", sheet: "recent",
          new: !answer && v.when > (Number(this.actor.getFlag(MODULE, "callsViews")) || 0)
        });
      } else if (v.type === TYPE.EMAIL) {
        // Una mail si apre lei, non la casella: la notifica porta l'oggetto,
        // perche' e' l'oggetto che dice di cosa si tratta.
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
          title: chi, text: game.i18n.localize("CPRX.NoticeChallengeShort"),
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

    // Il calendario: settimane e mesi che passano. Non sono corrispondenza
    // e non hanno un mittente, per questo hanno un flag loro.
    // Il genere e' sempre `master`: l'addebito del canone la sua riga rossa
    // ce l'ha gia' dal registro della banca, e ripeterla qui la
    // raddoppierebbe.
    for (const a of noticesOf(this.actor)) {
      notices.push({
        genre: "master",
        icon: a.icon || APP.calendar.icon,
        title: a.title, text: a.text,
        world: a.world, when: a.when, app: a.app || "calendar"
      });
    }

    // Quello che il master ha messo sulla scheda: un incarico, un contatto.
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

    // Una notifica con un numero apre quel filo, non l'elenco: toccarla
    // deve portarti dove e' successa la cosa.
    const list = notices
      .sort((a, b) => b.when - a.when)
      .slice(0, 8)
      .map(a => ({
        ...a,
        ora: ora(a),
        action: a.number ? "openConversation" : "openApp"
      }));

    return { notifications: list, haNotifications: list.length > 0 };
  },

  /**
   * La pagina di sistema. Il mockup qui mostrava segnale, batteria e tre
   * interruttori inventati: al loro posto stanno le uniche cose che l'Agent
   * sa davvero di se stesso — il numero, quanto e' pieno l'archivio, se il
   * dispositivo e' impiantato — e il registro e' il filo vero.
   */
  _contextSystem(ora) {
    const entries = thread(this.actor);
    const limit = limitThread();

    const log = traffic(this.actor)
      .slice(-4)
      .reverse()
      .map(v => ({
        ora: ora(v),
        alarm: v.type === TYPE.CALL && ["missed", "declined"].includes(v.status),
        text: this._rowLog(v)
      }));

    return {
      numberSystem: numberOf(this.actor) || "—",
      agentInternal: haAgentInternal(this.actor),
      archive: entries.length,
      archiveLimit: limit,
      archivePercent: Math.min(100, Math.round((entries.length / limit) * 100)),
      log,
      haLog: log.length > 0,

      /* La scheda del dispositivo sta qui, non piu' nel quadro: sono dati
         che non cambiano mai, e questa e' la pagina dove si vanno a
         cercare. */
      device: [
        { label: game.i18n.localize("CPRX.Device"), value: this._templateAgent() },
        { label: game.i18n.localize("CPRX.NumberDefault"), value: serialOf(this.actor) }
      ]
    };
  },

  /** Una riga di registro: cosa e' successo, non con chi. */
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

  /** I pallini e le frecce: la home scorre, non cambia vista. */
  _onPage(event, target) { this._goPage(Number(target.dataset.page)); },
};
