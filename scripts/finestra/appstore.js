/**
 * L'App Store, e la scheda di un'App senza schermata sua.
 *
 * Metodi della classe `Agent`: si montano sulla classe in
 * `finestra.js` con `mescola()`, quindi `this` e' la finestra come se
 * fossero scritti dentro. `azioni` sono i metodi statici (i gestori di
 * `data-action`), `metodi` quelli dell'istanza.
 */
import {
  APP, APP_ACQUISTABILI, MODULO, adesso, paga, trovaEddies
} from "../comune.js";
import {
  segnaMovimento
} from "../banca.js";
import {
  oraMondo
} from "../ora.js";
import {
  APP_DI_SERIE, appInstallate, appPossedute
} from "../dati.js";
import {
  Agent
} from "../finestra.js";

export const metodi = {

  /** App Store: si compra una volta, poi si installa e disinstalla a piacere. */
  _contestoAppStore() {
    const eddies = trovaEddies(this.attore);
    const possedute = appPossedute(this.attore);
    const installate = appInstallate(this.attore);

    const fascia = ["gratis", "pagamento"].includes(this.stato.fascia)
      ? this.stato.fascia
      : "tutte";
    const cerca = (this.stato.ricerca ?? "").trim().toLowerCase();

    const catalogo = Object.entries(APP_ACQUISTABILI)
      .filter(([, def]) => fascia === "tutte"
        || (fascia === "gratis" ? def.prezzo === 0 : def.prezzo > 0))
      .filter(([, def]) => !cerca
        || `${def.nome} ${def.produttore}`.toLowerCase().includes(cerca))
      .map(([chiave, def]) => ({
        chiave,
        nome: def.nome,
        produttore: def.produttore,
        icona: def.icona,
        prezzo: def.prezzo,
        gratuita: def.prezzo === 0,
        disponibilita: game.i18n.localize(def.disponibilita),
        descrizione: game.i18n.localize(def.descrizione),
        posseduta: possedute.includes(chiave),
        installata: installate.includes(chiave),
        // Un'App di serie sta in catalogo — e' li' che si legge cosa fa —
        // ma non ha tasti: non c'e' niente da comprare e niente da togliere.
        diSerie: !!def.diSerie,
        // Un'App che la mette il master resta in catalogo per la stessa
        // ragione, ma i tasti li vede solo lui.
        soloMaster: !!def.soloMaster && !game.user.isGM,
        troppoCara: eddies.valore !== null && def.prezzo > eddies.valore
      }));

    return {
      vistaAppStore: true,
      etichettaApp: game.i18n.localize("CPRX.AppStore"),
      iconaApp: APP.appstore.icona,
      eddies: eddies.valore,
      eddiesNoti: eddies.valore !== null,
      ricerca: this.stato.ricerca ?? "",
      fasce: [
        { chiave: "tutte", etichetta: game.i18n.localize("CPRX.FiltroTutte"), attiva: fascia === "tutte" },
        { chiave: "gratis", etichetta: game.i18n.localize("CPRX.StoreGratuite"), attiva: fascia === "gratis" },
        { chiave: "pagamento", etichetta: game.i18n.localize("CPRX.StoreAPagamento"), attiva: fascia === "pagamento" }
      ],
      vuoto: catalogo.length === 0,
      catalogo
    };
  },

  _contestoAppInstallata(chiave) {
    const def = APP_ACQUISTABILI[chiave];
    return {
      vistaInstallata: true,
      etichettaApp: def.nome,
      iconaApp: def.icona,
      produttore: def.produttore,
      descrizione: game.i18n.localize(def.descrizione),
      chiaveApp: chiave
    };
  },
};

export const azioni = {

  /** La scheda di un contatto: si apre da un numero, e da qualunque lista. */
  /** Le tre pillole dell'App Store: tutte, gratuite, a pagamento. */
  _onFasciaStore(event, target) {
    this.stato = { ...this.stato, fascia: target.dataset.fascia };
    this._scorrimento = 0;
    this.render();
  },

  /* ---------------------------------------------------------------- */
  /* App Store                                                         */
  /* ---------------------------------------------------------------- */

  async _onCompraApp(event, target) {
    if (!this.puoScrivere) return;

    const chiave = target.dataset.chiave;
    const def = APP_ACQUISTABILI[chiave];
    if (!def) return;

    // Un'App fornita dall'azienda la scarica il datore di lavoro, e al
    // tavolo il datore di lavoro e' il master. Il tasto non c'e' nemmeno,
    // ma da macro ci si arriva.
    if (def.soloMaster && !game.user.isGM) {
      ui.notifications.warn(game.i18n.localize("CPRX.StoreSoloMaster"));
      return;
    }

    const possedute = appPossedute(this.attore);
    if (possedute.includes(chiave)) {
      ui.notifications.info(game.i18n.localize("CPRX.AppGiaPosseduta"));
      return;
    }

    const eddies = trovaEddies(this.attore);
    if (eddies.valore === null) {
      ui.notifications.error(game.i18n.localize("CPRX.EddiesNonTrovati"));
      return;
    }
    if (def.prezzo > eddies.valore) {
      ui.notifications.warn(game.i18n.localize("CPRX.SoldiInsufficienti"));
      return;
    }

    const conferma = await Agent._chiediConferma(
      game.i18n.localize("CPRX.ConfermaAcquistoTitolo"),
      game.i18n.format("CPRX.ConfermaAcquistoTesto", {
        oggetto: def.nome, prezzo: def.prezzo, residuo: eddies.valore - def.prezzo
      })
    );
    if (!conferma) return;

    if (!(await paga(this.attore, def.prezzo, def.nome))) {
      ui.notifications.error(game.i18n.localize("CPRX.EddiesNonScrivibili"));
      return;
    }

    if (def.prezzo > 0) {
      await segnaMovimento(this.attore, {
        id: foundry.utils.randomID(),
        quando: adesso(), mondo: oraMondo(),
        importo: -def.prezzo,
        causale: def.nome,
        controparte: def.produttore ?? game.i18n.localize("CPRX.AppStore")
      });
    }

    // Comprata una volta: resta di proprieta' anche se poi la disinstalli.
    await this.attore.setFlag(MODULO, "appPossedute", [...possedute, chiave]);
    await this.attore.setFlag(MODULO, "appInstallate",
      [...new Set([...appInstallate(this.attore), chiave])]);

    ui.notifications.info(game.i18n.format("CPRX.Acquistato", { oggetto: def.nome }));
    this.render();
  },

  async _onInstallaApp(event, target) {
    if (!this.puoScrivere) return;
    const chiave = target.dataset.chiave;
    if (!appPossedute(this.attore).includes(chiave)) return;

    // Un'App a canone si riattiva pagando il mese: altrimenti la si toglie il
    // giorno prima del rinnovo e la si rimette il giorno dopo, gratis.
    const def = APP_ACQUISTABILI[chiave];
    if (def?.mensile && def.prezzo > 0 && !game.user.isGM) {
      const eddies = trovaEddies(this.attore);
      if (eddies.valore === null || eddies.valore < def.prezzo) {
        ui.notifications.warn(game.i18n.localize("CPRX.SoldiInsufficienti"));
        return;
      }
      const conferma = await Agent._chiediConferma(
        game.i18n.localize("CPRX.ConfermaAcquistoTitolo"),
        game.i18n.format("CPRX.ConfermaAcquistoTesto", {
          oggetto: def.nome, prezzo: def.prezzo, residuo: eddies.valore - def.prezzo
        })
      );
      if (!conferma) return;

      const causale = game.i18n.format("CPRX.AbbonamentoCausale", { app: def.nome });
      if (!(await paga(this.attore, def.prezzo, causale))) {
        ui.notifications.error(game.i18n.localize("CPRX.EddiesNonScrivibili"));
        return;
      }
      await segnaMovimento(this.attore, {
        id: foundry.utils.randomID(),
        quando: adesso(), mondo: oraMondo(),
        importo: -def.prezzo,
        causale,
        controparte: def.produttore ?? ""
      });
    }

    await this.attore.setFlag(MODULO, "appInstallate",
      [...new Set([...appInstallate(this.attore), chiave])]);
    this.render();
  },

  async _onDisinstallaApp(event, target) {
    if (!this.puoScrivere) return;
    const chiave = target.dataset.chiave;
    // Un'App di serie non si toglie: il tasto non c'e', ma da macro ci si
    // arriva comunque, e il flag ripulito non cambierebbe niente.
    if (APP_DI_SERIE.includes(chiave)) return;
    // E quella che mette il datore di lavoro non se la toglie il dipendente.
    if (APP_ACQUISTABILI[chiave]?.soloMaster && !game.user.isGM) return;

    await this.attore.setFlag(MODULO, "appInstallate",
      appInstallate(this.attore).filter(c => c !== chiave));

    if (this.stato.app === chiave) this._vai(null);
    else this.render();
  },
};
