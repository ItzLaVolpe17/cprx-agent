/**
 * La striscia di notifica che scende dall'alto, in qualunque App.
 *
 * Metodi della classe `Agent`: si montano sulla classe in
 * `finestra.js` con `mescola()`, quindi `this` e' la finestra come se
 * fossero scritti dentro. `azioni` sono i metodi statici (i gestori di
 * `data-action`), `metodi` quelli dell'istanza.
 */
import {
  APP_ACQUISTABILI, MODULO, TIPO, adesso
} from "../comune.js";
import {
  nomePerNumero
} from "../rete.js";
import {
  etichettaCoperta
} from "../copertura.js";
import {
  chiaveGruppo, membriDi, nomeGruppoPredefinito
} from "../gruppi.js";
import {
  segnaLetta, segnoPerConto, traffico
} from "../traffico.js";
import {
  postaLette, segnaPostaLetta
} from "../zpost.js";
import {
  STRISCIA_DURATA
} from "../finestra.js";

export const metodi = {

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
  _contestoBanner() {
    const mio = this.attore.id;
    const letti = this.attore.getFlag(MODULO, "letti") ?? {};
    const viste = Number(this.attore.getFlag(MODULO, "chiamateViste")) || 0;
    // Una striscia gia' vista non torna: ne' riaprendo l'Agent, ne' a ogni
    // ridisegno. Il segno sta sulla scheda (`bannerVisto`) — sull'istanza
    // moriva con la finestra, e la stessa notifica ricadeva a ogni apertura.
    const chiuso = Math.max(Number(this.attore.getFlag(MODULO, "bannerVisto")) || 0,
      Number(this._bannerChiuso) || 0);

    const lette = postaLette(this.attore);
    let ultima = null;
    for (const v of traffico(this.attore)) {
      if (v.daAttore === mio) continue;
      if (v.tipo !== TIPO.SMS && v.tipo !== TIPO.EMAIL
        && !(v.tipo === TIPO.CHIAMATA && v.stato === "squilla")) continue;

      const chiave = v.idGruppo ? chiaveGruppo(v.idGruppo) : v.da;
      const nuovo = v.tipo === TIPO.SMS
        ? v.quando > (letti[chiave] ?? 0)
        : (v.tipo === TIPO.EMAIL ? !lette.has(v.idVoce) : v.quando > viste);
      if (!nuovo || v.quando <= chiuso) continue;
      if (!ultima || v.quando > ultima.quando) ultima = { ...v, chiave };
    }

    if (!ultima) return {};

    // Il filo che stai leggendo non ha bisogno di una striscia che te lo
    // annunci.
    if (this.stato.app === "messaggi" && this.stato.conversazione === ultima.chiave) return {};

    // Una mail ha la sua striscia: chi, l'oggetto, e toccarla la apre.
    if (ultima.tipo === TIPO.EMAIL) {
      if (this.stato.app === "zpost" && this.stato.email === ultima.idVoce) return {};
      return {
        banner: {
          titolo: this._mittenteMail(ultima),
          testo: ultima.oggetto || game.i18n.localize("CPRX.ZpostSenzaOggetto"),
          app: APP_ACQUISTABILI.zpost.nome,
          icona: APP_ACQUISTABILI.zpost.icona,
          genere: "sms",
          numero: "",
          email: ultima.idVoce,
          quando: ultima.quando
        }
      };
    }

    const coperto = !ultima.idGruppo && this._coperto(ultima.da, !!ultima.anonimo);
    const chi = coperto
      ? etichettaCoperta()
      : (nomePerNumero(this.attore, ultima.da) || ultima.daNome || ultima.da || "—");

    const gruppo = !!ultima.idGruppo;
    const chiamata = ultima.tipo === TIPO.CHIAMATA;

    return {
      banner: {
        titolo: gruppo ? (ultima.nomeGruppo || nomeGruppoPredefinito(membriDi(ultima))) : chi,
        testo: chiamata
          ? game.i18n.localize("CPRX.AvvisoChiamataPersa")
          : (gruppo ? `${chi}: ` : "") + (ultima.testo ?? "").slice(0, 70),
        app: game.i18n.localize(chiamata ? "CPRX.AppTelefono" : "CPRX.AppMessaggi"),
        icona: chiamata ? "fa-solid fa-phone-slash"
          : (gruppo ? "fa-solid fa-users" : "fa-solid fa-comment-sms"),
        genere: chiamata ? "persa" : "sms",
        numero: chiamata ? "" : ultima.chiave,
        quando: ultima.quando
      }
    };
  },

  /**
   * La striscia appena comparsa: scende con l'animazione **solo la prima
   * volta** — un ridisegno a ogni riga archiviata dal postino la faceva
   * ricadere di continuo — e dopo qualche secondo si ritira da sola.
   */
  _gestisciStriscia(banner) {
    if (!banner) return;
    const nodo = this.element.querySelector(".agent-banner");
    if (this._strisciaAnimata === banner.quando) nodo?.classList.add("ferma");
    this._strisciaAnimata = banner.quando;

    if (this._timerStriscia && this._timerStrisciaPer === banner.quando) return;
    window.clearTimeout(this._timerStriscia);
    this._timerStrisciaPer = banner.quando;
    this._timerStriscia = window.setTimeout(() => {
      this._timerStriscia = null;
      this._segnaStrisciaVista(banner.quando);
    }, STRISCIA_DURATA);
  },

  async _segnaStrisciaVista(quando, { ridisegna = true } = {}) {
    this._bannerChiuso = Math.max(Number(this._bannerChiuso) || 0, quando);
    const gia = Number(this.attore.getFlag(MODULO, "bannerVisto")) || 0;
    // La scrive chi possiede la scheda. Il master che guarda dentro il
    // telefono di un giocatore se la tiene sull'istanza: altrimenti, solo
    // aprendolo, la striscia sparirebbe al giocatore prima che la veda.
    if (segnoPerConto(this.attore) && quando > gia) {
      await this.attore.setFlag(MODULO, "bannerVisto", quando);
    } else if (ridisegna) {
      this.aggiorna();
    }
  },
};

export const azioni = {

  /* --- la striscia di notifica --------------------------------------- */

  /**
   * Toccare la striscia porta dove e' successa la cosa: un filo se c'e' un
   * numero, i recenti del telefono se era una chiamata persa. E' la stessa
   * regola delle notifiche del quadro, e passa dagli stessi due handler.
   */
  async _onBannerApri(event, target) {
    await this._segnaStrisciaVista(Number(target.dataset.quando) || adesso(), { ridisegna: false });

    if (target.dataset.email) {
      this._vai("zpost", { email: target.dataset.email });
      await segnaPostaLetta(this.attore, target.dataset.email);
      return;
    }

    const numero = target.dataset.numero || "";
    if (numero) {
      this.stato = { app: "messaggi", modifica: null, conversazione: numero };
      this._scorrimento = 0;
      await segnaLetta(this.attore, numero);
      this.render();
      return;
    }

    this._vai("telefono", { telefonoScheda: "recenti" });
    this._segnaChiamateViste();
  },

  /**
   * Chiudere la striscia non segna niente per letto: il pallino nell'elenco
   * resta, e il quadro continua a portare la riga. Segna solo che quella
   * striscia l'hai vista, e non ricade piu'.
   */
  async _onBannerChiudi(event, target) {
    event.stopPropagation();
    await this._segnaStrisciaVista(Number(target.dataset.quando) || adesso());
  },
};
