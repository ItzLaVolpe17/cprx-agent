/**
 * La Vetrina: categorie, merce, acquisti dai compendi.
 *
 * Metodi della classe `Agent`: si montano sulla classe in
 * `finestra.js` con `mescola()`, quindi `this` e' la finestra come se
 * fossero scritti dentro. `azioni` sono i metodi statici (i gestori di
 * `data-action`), `metodi` quelli dell'istanza.
 */
import {
  APP, credit, now, pay, findEddies
} from "../common.js";
import {
  markMovement
} from "../bank.js";
import {
  timeWorld
} from "../clock.js";
import {
  ORDER_TYPES, axisForCategory, progressCatalog, catalog,
  catalogReady, labelType, readable, priceOf
} from "../catalog.js";
import {
  Agent
} from "../phone.js";

export const methods = {

  /**
   * Vetrina. Due schermate, non una sola piena di filtri: finche' non hai
   * scelto vedi il banco delle categorie, appena scegli vedi la merce con
   * una briciola in cima per tornare indietro. La ricerca sta sempre in
   * alto e funziona anche senza aver scelto niente — prima bisognava
   * aprire un menu a scomparsa per fare qualunque cosa.
   */
  async _contextShop() {
    const eddies = findEddies(this.actor);

    // Il catalogo non si aspetta piu' dentro il ridisegno: la finestra
    // restava ferma per i secondi dell'indicizzazione, senza dire niente.
    // Finche' non e' pronto la Vetrina mostra a che punto e', e si
    // ridisegna da sola quando ha finito.
    const all = catalogReady();
    if (!all) {
      this._waitingCatalog ??= catalog().then(() => {
        this._waitingCatalog = null;
        if (this.status.app === "shop") this.refresh();
      });
      const { done: doneCount, totals } = progressCatalog();
      return {
        viewShop: true,
        labelApp: game.i18n.localize("CPRX.AppShop"),
        iconApp: APP.shop.icon,
        eddies: eddies.value,
        eddiesKnown: eddies.value !== null,
        caricamento: { done: doneCount, totals }
      };
    }
    const search = (this.status.ricerca ?? "").trim().toLowerCase();
    const category = this.status.category ?? null;

    const conteggi = new Map();
    for (const a of all) conteggi.set(a.type, (conteggi.get(a.type) ?? 0) + 1);

    const categories = [...conteggi.keys()].sort((a, b) => {
      const ia = ORDER_TYPES.indexOf(a), ib = ORDER_TYPES.indexOf(b);
      return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
    }).map(type => ({
      type,
      label: labelType(type),
      conteggio: conteggi.get(type),
      active: category === type
    }));

    let articles = category
      ? all.filter(a => a.type === category)
      : (search ? all : []);

    // Sottocategorie: si sceglie l'asse che divide meglio la categoria aperta.
    let sottocategorie = [];
    let fieldUnder = null;

    if (category) {
      fieldUnder = axisForCategory(category, articles);

      if (fieldUnder) {
        const groups = new Map();
        for (const a of articles) {
          const v = a.under?.[fieldUnder];
          if (v) groups.set(v, (groups.get(v) ?? 0) + 1);
        }
        sottocategorie = [...groups.entries()]
          .sort((a, b) => a[0].localeCompare(b[0]))
          .map(([value, conteggio]) => ({
            value,
            label: readable(value),
            conteggio,
            active: this.status.under === value
          }));
      }
    }

    if (fieldUnder && this.status.under) {
      articles = articles.filter(a => a.under?.[fieldUnder] === this.status.under);
    }

    if (search) articles = articles.filter(a => a.name.toLowerCase().includes(search));
    if (this.status.onlyAffordable && eddies.value !== null) {
      articles = articles.filter(a => a.price !== null && a.price <= eddies.value);
    }

    articles = articles.slice().sort((a, b) => (a.price ?? Infinity) - (b.price ?? Infinity));

    const total = articles.length;
    const limit = 80;

    return {
      viewShop: true,
      labelApp: game.i18n.localize("CPRX.AppShop"),
      iconApp: APP.shop.icon,
      categories,
      sottocategorie,
      haUnder: sottocategorie.length > 0,
      categoryOpen: category ? labelType(category) : null,
      // Due schermate: il banco delle categorie, oppure la merce.
      atCounter: !category && !search,
      underOpen: this.status.under ? readable(this.status.under) : null,
      ricerca: this.status.ricerca ?? "",
      onlyAffordable: !!this.status.onlyAffordable,
      eddies: eddies.value,
      eddiesKnown: eddies.value !== null,
      howManyMostrati: Math.min(total, limit),
      total,
      articles: articles.slice(0, limit).map(a => ({
        ...a,
        labelType: labelType(a.type),
        priceText: a.price === null ? "—" : `${a.price} eb`,
        tooMuchCaro: eddies.value !== null && a.price !== null && a.price > eddies.value,
        acquistabile: a.price !== null
      })),
      troncato: total > limit,
      empty: total === 0 && (!!category || !!search)
    };
  },

  /**
   * Mentre la Vetrina aspetta il catalogo, il conto dei compendi letti si
   * scrive sul DOM: un ridisegno per compendio rifarebbe la schermata
   * sessanta volte. Quando il catalogo e' pronto ridisegna `catalogo()`.
   */
  _startWaitingCatalog(caricamento) {
    this._stopWaitingCatalog();
    if (!caricamento) return;
    this._timerCatalog = window.setInterval(() => {
      if (!this.rendered || !this.element) return this._stopWaitingCatalog();
      const { done: doneCount, totals } = progressCatalog();
      for (const node of this.element.querySelectorAll("[data-catalog-done]")) node.textContent = String(doneCount);
      for (const node of this.element.querySelectorAll("[data-catalog-totals]")) node.textContent = String(totals);
      for (const node of this.element.querySelectorAll("[data-catalog-bar]")) {
        node.style.setProperty("--full", `${totals ? Math.round(doneCount / totals * 100) : 0}%`);
      }
    }, 250);
  },

  _stopWaitingCatalog() {
    window.clearInterval(this._timerCatalog);
    this._timerCatalog = null;
  },
};

export const actions = {

  /* ---------------------------------------------------------------- */
  /* Vetrina                                                           */
  /* ---------------------------------------------------------------- */

  /**
   * Un `data-tipo` vuoto e' il tasto "torna al banco": svuota anche la
   * ricerca, altrimenti resteresti in vetrina senza capire perche'.
   */
  _onChooseCategory(event, target) {
    const type = target.dataset.type || "";
    if (!type) {
      this.status.category = null;
      this.status.under = null;
      this.status.ricerca = "";
    } else {
      this.status.category = this.status.category === type ? null : type;
      this.status.under = null;
    }
    this._scroll = 0;
    this.render();
  },

  _onChooseSubcategory(event, target) {
    const value = target.dataset.under || "";
    this.status.under = (!value || this.status.under === value) ? null : value;
    this._scroll = 0;
    this.render();
  },

  _onAffordable(event, target) {
    // Due pillole, non un interruttore: `data-tutti` e' quella che spegne.
    this.status.onlyAffordable = !target.dataset.all;
    this.render();
  },

  /**
   * Acquisto di un oggetto. Soldi e oggetto non sono un'operazione atomica:
   * se la creazione fallisce, i soldi tornano indietro.
   */
  async _onBuy(event, target) {
    if (!this.canWrite) return;

    const documento = await fromUuid(target.dataset.uuid);
    if (!documento) {
      ui.notifications.error(game.i18n.localize("CPRX.SubjectNotFound"));
      return;
    }

    const price = priceOf(documento) ?? 0;
    const eddies = findEddies(this.actor);

    if (eddies.value === null) {
      ui.notifications.error(game.i18n.localize("CPRX.EddiesNotFound"));
      return;
    }
    if (price > eddies.value) {
      ui.notifications.warn(game.i18n.localize("CPRX.MoneyInsufficient"));
      return;
    }

    const confirm = await Agent._askConfirm(
      game.i18n.localize("CPRX.ConfirmPurchaseTitle"),
      game.i18n.format("CPRX.ConfirmPurchaseText", {
        subject: documento.name, price, residuo: eddies.value - price
      })
    );
    if (!confirm) return;

    if (!(await pay(this.actor, price, documento.name))) {
      ui.notifications.error(game.i18n.localize("CPRX.EddiesNotWritable"));
      return;
    }

    try {
      await this.actor.createEmbeddedDocuments("Item", [documento.toObject()]);
    } catch (error) {
      // `accredita` col segno piu': `paga()` il segno lo mette lei, e con
      // `paga(-prezzo)` il "rimborso" addebitava il prezzo una seconda volta.
      await credit(this.actor, price, game.i18n.format("CPRX.Refund", { subject: documento.name }));
      console.error("cprx-agent | acquisto fallito, soldi restituiti:", error);
      ui.notifications.error(game.i18n.localize("CPRX.PurchaseFailed"));
      return;
    }

    if (price > 0) {
      await markMovement(this.actor, {
        id: foundry.utils.randomID(),
        when: now(), world: timeWorld(),
        amount: -price,
        reason: documento.name,
        counterpart: game.i18n.localize("CPRX.AppShop")
      });
    }

    ui.notifications.info(game.i18n.format("CPRX.Purchased", { subject: documento.name }));
    this.render();
  },
};
