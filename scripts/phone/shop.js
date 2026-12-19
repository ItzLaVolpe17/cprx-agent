/**
 * The Shop: categories, goods, purchases from the compendiums.
 *
 * Methods of the `Agent` class: they are mounted on the class in
 * `phone.js` with `mix()`, so `this` is the window as if they
 * were written inside it. `actions` are the static methods (the
 * `data-action` handlers), `methods` the instance ones.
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
   * Shop. Two screens, not one full of filters: until you have
   * chosen you see the counter of categories, as soon as you choose you see the goods with
   * a breadcrumb at the top to go back. The search is always at the
   * top and works even without having chosen anything — before you had to
   * open a drop-down menu to do anything at all.
   */
  async _contextShop() {
    const eddies = findEddies(this.actor);

    // The catalogue is no longer awaited inside the redraw: the window
    // stayed frozen for the seconds of indexing, without saying anything.
    // Until it is ready the Shop shows how far along it is, and
    // redraws by itself when it has finished.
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
        loading: { done: doneCount, totals }
      };
    }
    const search = (this.status.search ?? "").trim().toLowerCase();
    const category = this.status.category ?? null;

    const counts = new Map();
    for (const a of all) counts.set(a.type, (counts.get(a.type) ?? 0) + 1);

    const categories = [...counts.keys()].sort((a, b) => {
      const ia = ORDER_TYPES.indexOf(a), ib = ORDER_TYPES.indexOf(b);
      return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
    }).map(type => ({
      type,
      label: labelType(type),
      count: counts.get(type),
      active: category === type
    }));

    let articles = category
      ? all.filter(a => a.type === category)
      : (search ? all : []);

    // Subcategories: the axis that best divides the open category is chosen.
    let subcategories = [];
    let fieldUnder = null;

    if (category) {
      fieldUnder = axisForCategory(category, articles);

      if (fieldUnder) {
        const groups = new Map();
        for (const a of articles) {
          const v = a.under?.[fieldUnder];
          if (v) groups.set(v, (groups.get(v) ?? 0) + 1);
        }
        subcategories = [...groups.entries()]
          .sort((a, b) => a[0].localeCompare(b[0]))
          .map(([value, count]) => ({
            value,
            label: readable(value),
            count,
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
      subcategories,
      haUnder: subcategories.length > 0,
      categoryOpen: category ? labelType(category) : null,
      // Two screens: the counter of categories, or the goods.
      atCounter: !category && !search,
      underOpen: this.status.under ? readable(this.status.under) : null,
      search: this.status.search ?? "",
      onlyAffordable: !!this.status.onlyAffordable,
      eddies: eddies.value,
      eddiesKnown: eddies.value !== null,
      howManyShown: Math.min(total, limit),
      total,
      articles: articles.slice(0, limit).map(a => ({
        ...a,
        labelType: labelType(a.type),
        priceText: a.price === null ? "—" : `${a.price} eb`,
        tooMuchExpensive: eddies.value !== null && a.price !== null && a.price > eddies.value,
        purchasable: a.price !== null
      })),
      truncated: total > limit,
      empty: total === 0 && (!!category || !!search)
    };
  },

  /**
   * While the Shop waits for the catalogue, the count of compendiums read is
   * written to the DOM: one redraw per compendium would redo the screen
   * sixty times. When the catalogue is ready `catalog()` redraws.
   */
  _startWaitingCatalog(loading) {
    this._stopWaitingCatalog();
    if (!loading) return;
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
   * An empty `data-type` is the "back to the counter" button: it also clears the
   * search, otherwise you would stay in the shop without understanding why.
   */
  _onChooseCategory(event, target) {
    const type = target.dataset.type || "";
    if (!type) {
      this.status.category = null;
      this.status.under = null;
      this.status.search = "";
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
    // Two pills, not a toggle: `data-all` is the one that turns it off.
    this.status.onlyAffordable = !target.dataset.all;
    this.render();
  },

  /**
   * Buying an item. Money and item are not an atomic operation:
   * if the creation fails, the money goes back.
   */
  async _onBuy(event, target) {
    if (!this.canWrite) return;

    const doc = await fromUuid(target.dataset.uuid);
    if (!doc) {
      ui.notifications.error(game.i18n.localize("CPRX.SubjectNotFound"));
      return;
    }

    const price = priceOf(doc) ?? 0;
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
        subject: doc.name, price, leftover: eddies.value - price
      })
    );
    if (!confirm) return;

    if (!(await pay(this.actor, price, doc.name))) {
      ui.notifications.error(game.i18n.localize("CPRX.EddiesNotWritable"));
      return;
    }

    try {
      await this.actor.createEmbeddedDocuments("Item", [doc.toObject()]);
    } catch (error) {
      // `credit` with a plus sign: `pay()` sets the sign itself, and with
      // `pay(-price)` the "refund" debited the price a second time.
      await credit(this.actor, price, game.i18n.format("CPRX.Refund", { subject: doc.name }));
      console.error("cprx-agent | acquisto fallito, soldi restituiti:", error);
      ui.notifications.error(game.i18n.localize("CPRX.PurchaseFailed"));
      return;
    }

    if (price > 0) {
      await markMovement(this.actor, {
        id: foundry.utils.randomID(),
        when: now(), world: timeWorld(),
        amount: -price,
        reason: doc.name,
        counterpart: game.i18n.localize("CPRX.AppShop")
      });
    }

    ui.notifications.info(game.i18n.format("CPRX.Purchased", { subject: doc.name }));
    this.render();
  },
};
