/**
 * Il primo del mese: il canone e gli abbonamenti.
 * Fino alla 0.20 stava in personaggio.js.
 */

import {
  APP_PURCHASABLE, MODULE, credit, now, findEddies
} from "./common.js";
import {
  listPlayers
} from "./network.js";
import {
  markMovement
} from "./bank.js";
import {
  timeWorld
} from "./clock.js";
import {
  statusHousing
} from "./housing.js";
import {
  markNotice
} from "./time.js";
import {
  ELO_SUBSCRIPTION, eloSubscriptionIncluded, statusElflines
} from "./elflines.js";
import {
  appInstalled
} from "./data.js";
import {
  Agent
} from "./phone.js";

/**
 * Riscuote il mese su tutti quelli in rubrica: canone e vitto. Chi non ha i
 * soldi **non va sotto zero** — gli si segna un mese di arretrato, e cosa
 * succede a chi non paga l'affitto a Night City lo decide il master.
 *
 * Sta fuori dalla console perche' adesso ha due chiamanti: il tasto del
 * master e il calendario, quando il tempo del mondo scavalca il primo del
 * mese. Il conto e' lo stesso in tutti e due i casi.
 */
export async function collectMonth({ reason = null } = {}) {
  let paid = 0;
  let defaulters = 0;

  for (const actor of listPlayers()) {
    // Prima degli abbonamenti, e prima del `continue`: un Corporativo la casa
    // non la paga, ma Brainwasher si'.
    await renewSubscriptions(actor);

    const status = statusHousing(actor);
    if (status.total <= 0) continue;

    const eddies = findEddies(actor);
    const canPay = eddies.value !== null && eddies.value >= status.total;
    const current = actor.getFlag(MODULE, "housing") ?? {};

    if (canPay && await credit(actor, -status.total, reason ?? game.i18n.localize("CPRX.HomeReason"))) {
      await markMovement(actor, {
        id: foundry.utils.randomID(),
        when: now(), world: timeWorld(),
        amount: -status.total,
        reason: reason ?? game.i18n.localize("CPRX.HomeReason"),
        counterpart: game.i18n.localize("CPRX.HomeLandlord")
      });
      await actor.setFlag(MODULE, "housing", { ...current, lastPayment: now(), lastPaymentWorld: timeWorld() });
      paid += 1;
    } else {
      await actor.setFlag(MODULE, "housing", {
        ...current,
        arrears: (Number(current.arrears) || 0) + 1
      });
      defaulters += 1;
    }

    Agent.instances.get(actor.id)?.refresh();
  }

  return { paid, defaulters };
}

/**
 * Le App a canone (`mensile: true` in `APP_ACQUISTABILI`) si pagano ogni primo
 * del mese finche' sono installate. Il Calendario la scadenza la mostrava gia',
 * ma nessuno la riscuoteva. Chi non ha i soldi non va sotto zero, come per
 * l'affitto: l'abbonamento decade e l'App si disinstalla. Resta comprata —
 * reinstallarla paga il mese, ed e' cosi' che si riattiva.
 */
async function renewSubscriptions(actor) {
  const installed = appInstalled(actor);
  for (const key of installed) {
    const def = APP_PURCHASABLE[key];
    if (!def?.monthly || !(def.price > 0)) continue;

    const reason = game.i18n.format("CPRX.SubscriptionReason", { app: def.name });
    if (await credit(actor, -def.price, reason)) {
      await markMovement(actor, {
        id: foundry.utils.randomID(),
        when: now(), world: timeWorld(),
        amount: -def.price,
        reason,
        counterpart: def.maker ?? ""
      });
      continue;
    }

    await actor.setFlag(MODULE, "appInstalled",
      appInstalled(actor).filter(c => c !== key));
    await markNotice(actor, {
      genre: "month",
      title: game.i18n.format("CPRX.SubscriptionExpired", { app: def.name }),
      text: game.i18n.format("CPRX.SubscriptionExpiredText", { app: def.name, price: def.price })
    });
  }

  // L'abbonamento a Elflines Online non e' l'App: l'Elftracker si compra una
  // volta, il gioco si paga ogni mese. Solo se l'account e' attivo, e solo
  // se il vitto non lo comprende gia'.
  const elo = statusElflines(actor);
  if (!elo || elo.old || !elo.subscription || eloSubscriptionIncluded(actor)) return;
  const reason = game.i18n.localize("CPRX.EloSubscriptionReason");
  if (await credit(actor, -ELO_SUBSCRIPTION, reason)) {
    await markMovement(actor, {
      id: foundry.utils.randomID(),
      when: now(), world: timeWorld(),
      amount: -ELO_SUBSCRIPTION,
      reason,
      counterpart: "Segotari"
    });
    return;
  }
  // L'oggetto intero, non solo la chiave: non conta che `setFlag` fonda.
  await actor.setFlag(MODULE, "elflines", { ...actor.getFlag(MODULE, "elflines"), subscription: false });
  await markNotice(actor, {
    genre: "month",
    app: "elflines",
    icon: "fa-solid fa-dungeon",
    title: game.i18n.localize("CPRX.EloSubscriptionExpired"),
    text: game.i18n.format("CPRX.EloSubscriptionExpiredText", { price: ELO_SUBSCRIPTION })
  });
}
