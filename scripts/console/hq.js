/**
 * The team's Headquarters.
 *
 * Methods of the `AgentMaster` class: they are mounted on the class in
 * `console.js` with `mix()`, so `this` is the window as if they were
 * written inside it. `actions` are the static methods (the `data-action`
 * handlers), `methods` the instance ones.
 */
import {
  APP, MODULE, now
} from "../common.js";
import {
  listPlayers
} from "../network.js";
import {
  labelWhen, timeWorld
} from "../clock.js";
import {
  identity
} from "../character.js";
import {
  statusHousing
} from "../housing.js";
import {
  HQ_COST, HQ_UPGRADES, opHq, boostsMax, proposalsHq, writeHq,
  statusHq, textLogHq
} from "../hq.js";
import {
  markNotice
} from "../time.js";
import {
  Agent
} from "../phone.js";
import {
  AgentMaster
} from "../console.js";

export const methods = {

  /**
   * The Headquarters from the desk. Here happens everything a player's
   * phone does not do: giving the team HQ points, approving proposals,
   * buying and removing upgrades, saying who lives there, writing what it
   * is like. Off, the tab has only the switch: a table that does not use
   * the HQ must not see twelve upgrades in front of it.
   */
  _contextHq() {
    const hq = statusHq();
    const proposals = proposalsHq().map(p => {
      const test = opHq(hq, { action: p.type, key: p.key });
      return {
        id: p.id, actor: p.actorId, who: p.who,
        what: game.i18n.format(p.type === "upgrade" ? "CPRX.HqProposalUpgrade" : "CPRX.HqProposalBuy",
          { name: game.i18n.localize(`CPRX.Hq_${p.key}`) }),
        // A proposal that does not pass now stays listed, with why:
        // the points may come later.
        lock: test.error ? game.i18n.localize(`CPRX.HqError_${test.error}`) : ""
      };
    });

    const upgrades = Object.keys(HQ_UPGRADES).map(key => {
      const built = key in hq.upgrades;
      const level = hq.upgrades[key] ?? 0;
      const max = boostsMax(hq, key);
      return {
        key,
        name: game.i18n.localize(`CPRX.Hq_${key}`),
        note: game.i18n.localize(`CPRX.Hq_${key}_Note`),
        built, level, max,
        upgradable: built && level < max,
        hasBoosts: level > 0,
        affordable: hq.hqPoints >= HQ_COST
      };
    });

    const players = listPlayers().map(a => {
      const housing = statusHousing(a);
      return { id: a.id, name: identity(a).handle, inHq: housing.inHq, discount: housing.discount };
    });

    return {
      viewMasterHq: true,
      hqEnabled: hq.enabled,
      hqAccess: hq.access,
      hqPoints: hq.hqPoints,
      cost: HQ_COST,
      hqName: hq.name, hqPlace: hq.place, hqDescription: hq.description,
      hqNotes: hq.notes, hqBeds: hq.beds,
      workstationMissed: hq.workstationMissed,
      proposals, hasProposals: proposals.length > 0,
      built: upgrades.filter(m => m.built),
      available: upgrades.filter(m => !m.built),
      players, tableEmpty: players.length === 0,
      log: hq.log.slice(-10).reverse().map(r => ({
        text: textLogHq(r), when: labelWhen(r)
      }))
    };
  },

  /**
   * Runs an order on the HQ, writes it and notifies the table when there is
   * something to say: points arrived, a new upgrade. It returns the result
   * of `opHq()`, so the caller knows how it went.
   */
  async _runHq(order, { who: who = "" } = {}) {
    const outcome = opHq(statusHq(), { ...order, who: who, time: { when: now(), world: timeWorld() } });
    if (outcome.error) {
      if (outcome.error !== "nothing") ui.notifications.warn(game.i18n.localize(`CPRX.HqError_${outcome.error}`));
      return outcome;
    }
    await writeHq(outcome.hq);
    if (outcome.notice === "workstation") ui.notifications.warn(game.i18n.localize("CPRX.HqLogWorkstationLeft"));

    let title = null;
    if (order.action === "points" && order.delta > 0) {
      title = game.i18n.format("CPRX.HqNoticePoints", { n: order.delta });
    } else if (order.action === "buy" || order.action === "upgrade") {
      const name = game.i18n.localize(`CPRX.Hq_${order.key}`);
      title = game.i18n.format(order.action === "buy" ? "CPRX.HqNoticeBuy" : "CPRX.HqNoticeUpgrade", { name });
    }
    if (title) {
      const text = game.i18n.format("CPRX.HqNoticeText", { n: outcome.hq.hqPoints });
      for (const actor of listPlayers()) {
        await markNotice(actor, { app: "hq", icon: APP.hq.icon, ring: true, title, text });
      }
    }
    return outcome;
  },
};

export const actions = {

  async _onHqActivate() {
    await this._runHq({ action: "enabled", value: !statusHq().enabled });
    this.render();
  },

  async _onHqAccess() {
    await this._runHq({ action: "access", value: !statusHq().access });
    this.render();
  },

  /** Giving or taking HQ points: the amount from the field, or the one written on the button. */
  async _onHqPoints(event, target) {
    const field = this.element.querySelector('[name="hqAmount"]');
    const amount = Math.abs(Math.floor(Number(target.dataset.amount ?? field?.value) || 0));
    if (!amount) {
      ui.notifications.warn(game.i18n.localize("CPRX.HqAmountMissing"));
      return;
    }
    const reason = this.element.querySelector('[name="hqReason"]')?.value?.trim() ?? "";
    const outcome = await this._runHq({
      action: "points", delta: target.dataset.mark === "less" ? -amount : amount, reason
    });
    if (!outcome.error && field) field.value = "";
    this.render();
  },

  /** Approving a proposal is buying it in the name of whoever made it, and closing it. */
  async _onHqApprove(event, target) {
    const actor = game.actors.get(target.dataset.actor);
    const list = actor?.getFlag(MODULE, "hqProposals") ?? [];
    const proposal = list.find(p => p.id === target.dataset.id);
    if (!proposal) return;
    const outcome = await this._runHq({ action: proposal.type, key: proposal.key },
      { who: identity(actor).handle });
    if (outcome.error) return;
    await actor.setFlag(MODULE, "hqProposals", list.filter(p => p.id !== proposal.id));
    this.render();
  },

  async _onHqDecline(event, target) {
    const actor = game.actors.get(target.dataset.actor);
    const list = actor?.getFlag(MODULE, "hqProposals") ?? [];
    const proposal = list.find(p => p.id === target.dataset.id);
    if (!proposal) return;
    await actor.setFlag(MODULE, "hqProposals", list.filter(p => p.id !== proposal.id));
    await markNotice(actor, {
      app: "hq", icon: APP.hq.icon,
      title: game.i18n.format("CPRX.HqNoticeDeclined", { name: game.i18n.localize(`CPRX.Hq_${proposal.key}`) }),
      text: ""
    });
    this.render();
  },

  /** The master buys or boosts directly: the team decided at the table. */
  async _onHqBuy(event, target) {
    const type = target.dataset.type === "upgrade" ? "upgrade" : "buy";
    await this._runHq({ action: type, key: target.dataset.key });
    this.render();
  },

  /**
   * Removing an upgrade is losing it: destroyed, evicted, stolen. The
   * points do not come back, and that is the rulebook — so it asks for
   * confirmation.
   */
  async _onHqRemove(event, target) {
    const name = game.i18n.localize(`CPRX.Hq_${target.dataset.key}`);
    const confirmed = await AgentMaster._askConfirm(
      game.i18n.format("CPRX.HqRemoveTitle", { name }), game.i18n.localize("CPRX.HqRemoveText"));
    if (!confirmed) return;
    await this._runHq({ action: "remove", key: target.dataset.key });
    this.render();
  },

  async _onHqDowngrade(event, target) {
    await this._runHq({ action: "downgrade", key: target.dataset.key });
    this.render();
  },

  async _onHqLeave() {
    await this._runHq({ action: "leave" });
    this.render();
  },

  async _onHqSaveData() {
    const read = (name) => this.element.querySelector(`[name="${name}"]`)?.value ?? "";
    await this._runHq({
      action: "data", name: read("hqName").trim(), place: read("hqPlace").trim(),
      description: read("hqDescription"), notes: read("hqNotes"), beds: read("hqBeds")
    });
    this.render();
  },

  /** Who lives in the HQ: the player says so from the App, or the master from here. */
  async _onHqInHqMaster(event, target) {
    const actor = game.actors.get(target.dataset.id);
    if (!actor) return;
    const current = actor.getFlag(MODULE, "housing") ?? {};
    await actor.setFlag(MODULE, "housing", { ...current, inHq: !current.inHq });
    Agent.instances.get(actor.id)?.refresh();
    this.render();
  },
};
