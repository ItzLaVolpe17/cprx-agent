/**
 * The first of the month: the fee and the subscriptions.
 * Until 0.20 it lived in personaggio.js.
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
 * Collects the month from everyone in the contacts: fee and food. Whoever
 * lacks the money **does not go below zero** — a month of arrears is noted,
 * and what happens to someone who does not pay rent in Night City is up to
 * the GM.
 *
 * It lives outside the console because it now has two callers: the GM's
 * button and the calendar, when world time passes the first of the month.
 * The maths is the same in both cases.
 */
export async function collectMonth({ reason = null } = {}) {
  let paid = 0;
  let defaulters = 0;

  for (const actor of listPlayers()) {
    // Before the subscriptions, and before the `continue`: a Corporate does
    // not pay for housing, but does pay for Brainwasher.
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
 * Subscription Apps (`monthly: true` in `APP_PURCHASABLE`) are paid every
 * first of the month while installed. The Calendar already showed the due
 * date, but nobody collected it. Whoever lacks the money does not go below
 * zero, as with rent: the subscription lapses and the App is uninstalled.
 * It stays bought — reinstalling it pays the month, and that is how it is
 * reactivated.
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

  // The Elflines Online subscription is not the App: the Elftracker is bought
  // once, the game is paid every month. Only if the account is active, and
  // only if the food does not already include it.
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
  // The whole object, not just the key: no relying on `setFlag` merging.
  await actor.setFlag(MODULE, "elflines", { ...actor.getFlag(MODULE, "elflines"), subscription: false });
  await markNotice(actor, {
    genre: "month",
    app: "elflines",
    icon: "fa-solid fa-dungeon",
    title: game.i18n.localize("CPRX.EloSubscriptionExpired"),
    text: game.i18n.format("CPRX.EloSubscriptionExpiredText", { price: ELO_SUBSCRIPTION })
  });
}
