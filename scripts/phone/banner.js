/**
 * La striscia di notifica che scende dall'alto, in qualunque App.
 *
 * Metodi della classe `Agent`: si montano sulla classe in
 * `finestra.js` con `mescola()`, quindi `this` e' la finestra come se
 * fossero scritti dentro. `azioni` sono i metodi statici (i gestori di
 * `data-action`), `metodi` quelli dell'istanza.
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
   * La striscia che scende dall'alto quando arriva qualcosa. Viene dal
   * prototipo, e copre il buco che le notifiche del quadro lasciavano
   * aperto: dentro un'App non c'era **niente** che dicesse che ti hanno
   * scritto, e il quadro lo vedevi solo tornando indietro.
   *
   * Mostra una riga sola — la piu' recente non letta — e non e' un elenco:
   * un telefono che impila cinque strisce sopra lo schermo non fa leggere
   * niente. Le altre restano nelle notifiche del quadro, che e' il posto
   * dove si guarda cos'e' successo.
   *
   * Scende una volta sola per messaggio: resta qualche secondo, poi si
   * ritira da sola e viene segnata come vista (`_gestisciStriscia()`). Il
   * pallino del non letto resta, e il quadro continua a portare la riga.
   *
   * Non compare sul filo che stai gia' leggendo — ti direbbe una cosa che
   * hai sotto gli occhi — e un numero coperto resta `???` qui come ovunque.
   */
  _contextBanner() {
    const mio = this.actor.id;
    const readMarks = this.actor.getFlag(MODULE, "readMarks") ?? {};
    const views = Number(this.actor.getFlag(MODULE, "callsViews")) || 0;
    // Una striscia gia' vista non torna: ne' riaprendo l'Agent, ne' a ogni
    // ridisegno. Il segno sta sulla scheda (`bannerVisto`) — sull'istanza
    // moriva con la finestra, e la stessa notifica ricadeva a ogni apertura.
    const closed = Math.max(Number(this.actor.getFlag(MODULE, "bannerSeen")) || 0,
      Number(this._bannerClosed) || 0);

    const read = mailRead(this.actor);
    let last = null;
    for (const v of traffic(this.actor)) {
      if (v.fromActor === mio) continue;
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

    // Il filo che stai leggendo non ha bisogno di una striscia che te lo
    // annunci.
    if (this.status.app === "messages" && this.status.conversation === last.key) return {};

    // Una mail ha la sua striscia: chi, l'oggetto, e toccarla la apre.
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
    const chi = hidden
      ? labelHidden()
      : (nameForNumber(this.actor, last.from) || last.fromName || last.from || "—");

    const group = !!last.idGroup;
    const call = last.type === TYPE.CALL;

    return {
      banner: {
        title: group ? (last.nameGroup || nameGroupDefault(membersOf(last))) : chi,
        text: call
          ? game.i18n.localize("CPRX.NoticeCallMissed")
          : (group ? `${chi}: ` : "") + (last.text ?? "").slice(0, 70),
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
   * La striscia appena comparsa: scende con l'animazione **solo la prima
   * volta** — un ridisegno a ogni riga archiviata dal postino la faceva
   * ricadere di continuo — e dopo qualche secondo si ritira da sola.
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
    const gia = Number(this.actor.getFlag(MODULE, "bannerSeen")) || 0;
    // La scrive chi possiede la scheda. Il master che guarda dentro il
    // telefono di un giocatore se la tiene sull'istanza: altrimenti, solo
    // aprendolo, la striscia sparirebbe al giocatore prima che la veda.
    if (markForAccount(this.actor) && when > gia) {
      await this.actor.setFlag(MODULE, "bannerSeen", when);
    } else if (redraw) {
      this.refresh();
    }
  },
};

export const actions = {

  /* --- la striscia di notifica --------------------------------------- */

  /**
   * Toccare la striscia porta dove e' successa la cosa: un filo se c'e' un
   * numero, i recenti del telefono se era una chiamata persa. E' la stessa
   * regola delle notifiche del quadro, e passa dagli stessi due handler.
   */
  async _onBannerOpen(event, target) {
    await this._markBannerView(Number(target.dataset.when) || now(), { redraw: false });

    if (target.dataset.email) {
      this._vai("zpost", { email: target.dataset.email });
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

    this._vai("phone", { phoneSheet: "recent" });
    this._markCallsViews();
  },

  /**
   * Chiudere la striscia non segna niente per letto: il pallino nell'elenco
   * resta, e il quadro continua a portare la riga. Segna solo che quella
   * striscia l'hai vista, e non ricade piu'.
   */
  async _onBannerClose(event, target) {
    event.stopPropagation();
    await this._markBannerView(Number(target.dataset.when) || now());
  },
};
