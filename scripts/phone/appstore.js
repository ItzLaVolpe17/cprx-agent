/**
 * L'App Store, e la scheda di un'App senza schermata sua.
 *
 * Metodi della classe `Agent`: si montano sulla classe in
 * `finestra.js` con `mescola()`, quindi `this` e' la finestra come se
 * fossero scritti dentro. `azioni` sono i metodi statici (i gestori di
 * `data-action`), `metodi` quelli dell'istanza.
 */
import {
  APP, APP_PURCHASABLE, MODULE, now, pay, findEddies
} from "../common.js";
import {
  markMovement
} from "../bank.js";
import {
  timeWorld
} from "../clock.js";
import {
  APP_OF_DEFAULT, appInstalled, appOwned
} from "../data.js";
import {
  Agent
} from "../phone.js";

export const methods = {

  /** App Store: si compra una volta, poi si installa e disinstalla a piacere. */
  _contextAppStore() {
    const eddies = findEddies(this.actor);
    const owned = appOwned(this.actor);
    const installed = appInstalled(this.actor);

    const band = ["free", "payment"].includes(this.status.band)
      ? this.status.band
      : "all";
    const search = (this.status.search ?? "").trim().toLowerCase();

    const catalog = Object.entries(APP_PURCHASABLE)
      .filter(([, def]) => band === "all"
        || (band === "free" ? def.price === 0 : def.price > 0))
      .filter(([, def]) => !search
        || `${def.name} ${def.maker}`.toLowerCase().includes(search))
      .map(([key, def]) => ({
        key,
        name: def.name,
        maker: def.maker,
        icon: def.icon,
        price: def.price,
        free: def.price === 0,
        availability: game.i18n.localize(def.availability),
        description: game.i18n.localize(def.description),
        owned: owned.includes(key),
        installed: installed.includes(key),
        // Un'App di serie sta in catalogo — e' li' che si legge cosa fa —
        // ma non ha tasti: non c'e' niente da comprare e niente da togliere.
        ofDefault: !!def.ofDefault,
        // Un'App che la mette il master resta in catalogo per la stessa
        // ragione, ma i tasti li vede solo lui.
        onlyMaster: !!def.onlyMaster && !game.user.isGm,
        tooMuchExpensive: eddies.value !== null && def.price > eddies.value
      }));

    return {
      viewAppStore: true,
      labelApp: game.i18n.localize("CPRX.AppStore"),
      iconApp: APP.appstore.icon,
      eddies: eddies.value,
      eddiesKnown: eddies.value !== null,
      search: this.status.search ?? "",
      bands: [
        { key: "all", label: game.i18n.localize("CPRX.FilterAll"), active: band === "all" },
        { key: "free", label: game.i18n.localize("CPRX.StoreFree"), active: band === "free" },
        { key: "payment", label: game.i18n.localize("CPRX.StorePaid"), active: band === "payment" }
      ],
      empty: catalog.length === 0,
      catalog
    };
  },

  _contextAppInstalled(key) {
    const def = APP_PURCHASABLE[key];
    return {
      viewInstalled: true,
      labelApp: def.name,
      iconApp: def.icon,
      maker: def.maker,
      description: game.i18n.localize(def.description),
      keyApp: key
    };
  },
};

export const actions = {

  /** La scheda di un contatto: si apre da un numero, e da qualunque lista. */
  /** Le tre pillole dell'App Store: tutte, gratuite, a pagamento. */
  _onBandStore(event, target) {
    this.status = { ...this.status, band: target.dataset.band };
    this._scroll = 0;
    this.render();
  },

  /* ---------------------------------------------------------------- */
  /* App Store                                                         */
  /* ---------------------------------------------------------------- */

  async _onBuyApp(event, target) {
    if (!this.canWrite) return;

    const key = target.dataset.key;
    const def = APP_PURCHASABLE[key];
    if (!def) return;

    // Un'App fornita dall'azienda la scarica il datore di lavoro, e al
    // tavolo il datore di lavoro e' il master. Il tasto non c'e' nemmeno,
    // ma da macro ci si arriva.
    if (def.onlyMaster && !game.user.isGm) {
      ui.notifications.warn(game.i18n.localize("CPRX.StoreOnlyMaster"));
      return;
    }

    const owned = appOwned(this.actor);
    if (owned.includes(key)) {
      ui.notifications.info(game.i18n.localize("CPRX.AppAlreadyOwned"));
      return;
    }

    const eddies = findEddies(this.actor);
    if (eddies.value === null) {
      ui.notifications.error(game.i18n.localize("CPRX.EddiesNotFound"));
      return;
    }
    if (def.price > eddies.value) {
      ui.notifications.warn(game.i18n.localize("CPRX.MoneyInsufficient"));
      return;
    }

    const confirm = await Agent._askConfirm(
      game.i18n.localize("CPRX.ConfirmPurchaseTitle"),
      game.i18n.format("CPRX.ConfirmPurchaseText", {
        subject: def.name, price: def.price, leftover: eddies.value - def.price
      })
    );
    if (!confirm) return;

    if (!(await pay(this.actor, def.price, def.name))) {
      ui.notifications.error(game.i18n.localize("CPRX.EddiesNotWritable"));
      return;
    }

    if (def.price > 0) {
      await markMovement(this.actor, {
        id: foundry.utils.randomID(),
        when: now(), world: timeWorld(),
        amount: -def.price,
        reason: def.name,
        counterpart: def.maker ?? game.i18n.localize("CPRX.AppStore")
      });
    }

    // Comprata una volta: resta di proprieta' anche se poi la disinstalli.
    await this.actor.setFlag(MODULE, "appOwned", [...owned, key]);
    await this.actor.setFlag(MODULE, "appInstalled",
      [...new Set([...appInstalled(this.actor), key])]);

    ui.notifications.info(game.i18n.format("CPRX.Purchased", { subject: def.name }));
    this.render();
  },

  async _onInstallApp(event, target) {
    if (!this.canWrite) return;
    const key = target.dataset.key;
    if (!appOwned(this.actor).includes(key)) return;

    // Un'App a canone si riattiva pagando il mese: altrimenti la si toglie il
    // giorno prima del rinnovo e la si rimette il giorno dopo, gratis.
    const def = APP_PURCHASABLE[key];
    if (def?.monthly && def.price > 0 && !game.user.isGm) {
      const eddies = findEddies(this.actor);
      if (eddies.value === null || eddies.value < def.price) {
        ui.notifications.warn(game.i18n.localize("CPRX.MoneyInsufficient"));
        return;
      }
      const confirm = await Agent._askConfirm(
        game.i18n.localize("CPRX.ConfirmPurchaseTitle"),
        game.i18n.format("CPRX.ConfirmPurchaseText", {
          subject: def.name, price: def.price, leftover: eddies.value - def.price
        })
      );
      if (!confirm) return;

      const reason = game.i18n.format("CPRX.SubscriptionReason", { app: def.name });
      if (!(await pay(this.actor, def.price, reason))) {
        ui.notifications.error(game.i18n.localize("CPRX.EddiesNotWritable"));
        return;
      }
      await markMovement(this.actor, {
        id: foundry.utils.randomID(),
        when: now(), world: timeWorld(),
        amount: -def.price,
        reason,
        counterpart: def.maker ?? ""
      });
    }

    await this.actor.setFlag(MODULE, "appInstalled",
      [...new Set([...appInstalled(this.actor), key])]);
    this.render();
  },

  async _onUninstallApp(event, target) {
    if (!this.canWrite) return;
    const key = target.dataset.key;
    // Un'App di serie non si toglie: il tasto non c'e', ma da macro ci si
    // arriva comunque, e il flag ripulito non cambierebbe niente.
    if (APP_OF_DEFAULT.includes(key)) return;
    // E quella che mette il datore di lavoro non se la toglie il dipendente.
    if (APP_PURCHASABLE[key]?.onlyMaster && !game.user.isGm) return;

    await this.actor.setFlag(MODULE, "appInstalled",
      appInstalled(this.actor).filter(c => c !== key));

    if (this.status.app === key) this._vai(null);
    else this.render();
  },
};
