/**
 * The console's Bank tab: payments, requests, rents and housing tables.
 *
 * Methods of the `AgentMaster` class: they are mounted on the class in
 * `console.js` with `mix()`, so `this` is the window as if they were
 * written inside it. `actions` are the static methods (the `data-action`
 * handlers), `methods` the instance ones.
 */
import {
  MODULE, TYPE, credit, now, findEddies
} from "../common.js";
import {
  actorForNumber, listPlayers, normalizeNumber, numberOf
} from "../network.js";
import {
  identityMaster, identityMasterAll
} from "../npcs.js";
import {
  closeRequestMaster, requestsToMaster, markMovement
} from "../bank.js";
import {
  labelWhen, timeWorld
} from "../clock.js";
import {
  send
} from "../traffic.js";
import {
  identity
} from "../character.js";
import {
  lodgings, housingExtra, labelHousing, writeHousingExtra, statusHousing, foods
} from "../housing.js";
import {
  collectMonth
} from "../month.js";
import {
  Agent
} from "../phone.js";
import {
  AgentMaster
} from "../console.js";
import {
  redrawAll
} from "../agent.js";

export const methods = {

  /** The master's bank: pays or charges anyone at the table. */
  _contextBank() {
    const players = listPlayers();
    const expenses = players.map(a => statusHousing(a));
    const tabLodgings = lodgings();
    const tabFoods = foods();

    return {
      viewMasterBank: true,
      requests: requestsToMaster().map(v => {
        const who = game.actors.get(v.fromActor) ?? actorForNumber(v.from);
        return {
          id: v.idEntry,
          name: who ? identity(who).handle : (v.fromName || v.from),
          // Which NPC they asked: with a single NPC there is no need to say.
          npc: identityMasterAll().length > 1
            ? (identityMaster(v._identity).name || identityMaster(v._identity).number)
            : "",
          amount: Math.floor(Number(v.request.amount)),
          reason: v.request.reason || game.i18n.localize("CPRX.BankWithoutReason"),
          when: labelWhen(v),
          payable: !!who
        };
      }),
      players: players.map((a, i) => {
        const eddies = findEddies(a);
        return {
          id: a.id,
          name: identity(a).handle,
          number: numberOf(a) || "—",
          eddies: eddies.value === null ? "—" : eddies.value,
          eddiesKnown: eddies.value !== null,
          monthly: expenses[i].total,
          // Where they live and what it costs, in a row you read with the row closed.
          housingRow: expenses[i].corporate
            ? `${labelHousing(tabLodgings[expenses[i].lodging])} · ${game.i18n.localize("CPRX.ConsoleHomePaid")}`
            : `${labelHousing(tabLodgings[expenses[i].lodging])} · ${expenses[i].total} eb/${game.i18n.localize("CPRX.ConsoleMonth")}`,
          corporate: expenses[i].corporate,
          lodgings: Object.entries(tabLodgings).map(([key, def]) => ({
            key, name: labelHousing(def), cost: def.fee,
            chosen: key === expenses[i].lodging
          })),
          foods: Object.entries(tabFoods).map(([key, def]) => ({
            key, name: labelHousing(def), cost: def.cost,
            chosen: key === expenses[i].food
          })),
          open: this.status.accountsOpen?.has(a.id) ?? false,
          arrears: expenses[i].arrears
        };
      }),
      // Everyone's rent together: it is the number you need to decide whether
      // to trigger the month.
      feeTable: expenses.reduce((t, s) => t + s.total, 0),
      empty: players.length === 0,
      monthsAuto: game.settings.get(MODULE, "monthsAuto") !== false,
      ...this._contextTablesHousing()
    };
  },

  /**
   * Housing and food: the rulebook rows with editable rent, plus the
   * homebrew entries. It lives in the Bank because that is where the month
   * is collected.
   *
   * The default rent stays written next to the one in force: whoever changes
   * a price must be able to see where it started from, and put it back.
   */
  _contextTablesHousing() {
    const row = (key, def, cost) => {
      const changed = def.base !== undefined && def.base !== cost;
      return {
        key,
        name: labelHousing(def),
        cost,
        base: def.base ?? null,
        changed,
        homebrew: !!def.homebrew,
        // The button removes a homebrew entry or restores the default price:
        // on a rulebook row never touched there is nothing to do.
        removable: !!def.homebrew || changed
      };
    };

    return {
      housingGroups: [
        {
          key: "lodgings",
          title: game.i18n.localize("CPRX.HomeLodging"),
          placeholder: game.i18n.localize("CPRX.HomeNewLodging"),
          entries: Object.entries(lodgings()).map(([c, d]) => row(c, d, d.fee))
        },
        {
          key: "foods",
          title: game.i18n.localize("CPRX.HomeFood"),
          placeholder: game.i18n.localize("CPRX.HomeNewFood"),
          entries: Object.entries(foods()).map(([c, d]) => row(c, d, d.cost))
        }
      ]
    };
  },
};

export const actions = {

  /**
   * Triggers the month by hand. The bill lives in `collectMonth()`, which
   * has two callers: this button and the calendar. The button stays even
   * with automatic rent on — you may always want to charge a month out of
   * schedule.
   */
  async _onCollectMonth() {
    const confirm = await AgentMaster._askConfirm(
      game.i18n.localize("CPRX.HomeCollect"),
      game.i18n.localize("CPRX.HomeCollectText")
    );
    if (!confirm) return;

    const outcome = await collectMonth();
    ui.notifications.info(game.i18n.format("CPRX.HomeCollected", outcome));
    this.render();
  },

  /** Clears someone's arrears: they paid, or the master forgave them. */
  async _onForgive(event, target) {
    const actor = game.actors.get(target.dataset.id);
    if (!actor) return;

    const current = actor.getFlag(MODULE, "housing") ?? {};
    await actor.setFlag(MODULE, "housing", { ...current, arrears: 0 });
    Agent.instances.get(actor.id)?.refresh();
    this.render();
  },

  /* --- lodgings and food: rulebook and homebrew --- */

  /**
   * Changes a row's price. For a rulebook entry it writes an override in
   * `fees` — the table in code is not touched, so restoring the default
   * price is removing a key; for a homebrew one it rewrites name and cost.
   */
  async _onHomeSaveEntry(event, target) {
    const key = target.dataset.key;
    const list = target.dataset.list === "foods" ? "foods" : "lodgings";
    const row = target.closest("[data-row]");
    if (!key || !row) return;

    const cost = Math.max(0, Math.floor(Number(row.querySelector('[name="cost"]')?.value)));
    if (!Number.isFinite(cost)) {
      ui.notifications.warn(game.i18n.localize("CPRX.BankAmountNotValid"));
      return;
    }

    const data = housingExtra();
    const homebrew = data[list].find(v => v.key === key);

    if (homebrew) {
      const name = (row.querySelector('[name="name"]')?.value ?? "").trim();
      homebrew.name = name || homebrew.name;
      homebrew[list === "foods" ? "cost" : "fee"] = cost;
      await writeHousingExtra({ [list]: data[list] });
    } else {
      await writeHousingExtra({ fees: { ...data.fees, [key]: cost } });
    }

    redrawAll();
  },

  async _onHomeRemoveEntry(event, target) {
    const key = target.dataset.key;
    const list = target.dataset.list === "foods" ? "foods" : "lodgings";
    const data = housingExtra();

    // A rulebook entry is not deleted: its default price is restored.
    if (data[list].some(v => v.key === key)) {
      await writeHousingExtra({ [list]: data[list].filter(v => v.key !== key) });
    } else {
      const fees = { ...data.fees };
      delete fees[key];
      await writeHousingExtra({ fees });
    }

    redrawAll();
  },

  async _onHomeAdd(event, target) {
    const list = target.dataset.list === "foods" ? "foods" : "lodgings";
    const row = target.closest("[data-row]");
    const name = (row?.querySelector('[name="nameNew"]')?.value ?? "").trim();
    const cost = Math.max(0, Math.floor(Number(row?.querySelector('[name="costNew"]')?.value) || 0));

    if (!name) {
      ui.notifications.warn(game.i18n.localize("CPRX.HomeWithoutName"));
      return;
    }

    const data = housingExtra();
    await writeHousingExtra({
      [list]: [...data[list], {
        key: `x-${foundry.utils.randomID(8)}`,
        name,
        [list === "foods" ? "cost" : "fee"]: cost
      }]
    });

    redrawAll();
  },

  /**
   * The master credits or charges directly: they own every sheet, so no
   * envelope is needed — it just writes, and marks the log.
   */
  async _onPay(event, target) {
    const actor = game.actors.get(target.dataset.id);
    if (!actor) return;

    const row = target.closest("[data-row]");
    const amount = Math.floor(Number(row?.querySelector('[name="amount"]')?.value ?? 0));
    const reason = (row?.querySelector('[name="reason"]')?.value ?? "").trim();
    const mark = target.dataset.mark === "less" ? -1 : 1;

    if (!Number.isFinite(amount) || amount <= 0) {
      ui.notifications.warn(game.i18n.localize("CPRX.BankAmountNotValid"));
      return;
    }

    if (!(await credit(actor, mark * amount, reason))) {
      ui.notifications.warn(game.i18n.localize("CPRX.BankNotApplicable"));
      return;
    }

    await markMovement(actor, {
      id: foundry.utils.randomID(),
      when: now(), world: timeWorld(),
      amount: mark * amount,
      reason,
      counterpart: game.i18n.localize("CPRX.BankFixer")
    });

    ui.notifications.info(game.i18n.format("CPRX.BankDone", {
      howMuch: mark * amount, name: actor.name
    }));

    Agent.instances.get(actor.id)?.refresh();
    this.render();
  },

  /**
   * "Pay" on a request that reached an NPC. The NPC has no money of its
   * own: the master credits whoever asked, writes the row in their log and
   * answers them in the thread, so the player knows it arrived and from
   * whom.
   */
  async _onRequestPay(event, target) {
    const entry = requestsToMaster().find(v => v.idEntry === target.dataset.request);
    if (!entry) return;
    const actor = game.actors.get(entry.fromActor) ?? actorForNumber(entry.from);
    const howMuch = Math.floor(Number(entry.request.amount));
    if (!actor || !(howMuch > 0)) return;

    // The NPC they asked pays and answers, not the active one.
    const master = identityMaster(entry._identity);
    const reason = entry.request.reason || game.i18n.localize("CPRX.BankWithoutReason");
    if (!(await credit(actor, howMuch, reason))) {
      ui.notifications.warn(game.i18n.localize("CPRX.BankNotApplicable"));
      return;
    }
    await markMovement(actor, {
      id: foundry.utils.randomID(),
      when: now(), world: timeWorld(),
      amount: howMuch,
      reason,
      counterpart: master.name || game.i18n.localize("CPRX.BankFixer")
    });
    await closeRequestMaster(entry.idEntry, master.id);

    if (master.number) {
      await send({
        type: TYPE.SMS,
        text: game.i18n.format("CPRX.RequestPaidText", { howMuch, reason }),
        from: master.number,
        to: normalizeNumber(entry.from),
        fromName: master.name,
        fromActor: null,
        toActor: actor,
        fromMaster: true,
        anonymous: false
      });
    }

    ui.notifications.info(game.i18n.format("CPRX.BankDone", { howMuch, name: actor.name }));
    Agent.instances.get(actor.id)?.refresh();
    this.render();
  },

  /** "Refuse": the request closes and nothing moves. */
  async _onRequestDecline(event, target) {
    const entry = requestsToMaster().find(v => v.idEntry === target.dataset.request);
    if (entry) await closeRequestMaster(entry.idEntry, entry._identity);
    this.render();
  },
};
