/**
 * Il Quartier Generale della squadra.
 *
 * Metodi della classe `AgentMaster`: si montano sulla classe in
 * `master.js` con `mescola()`, quindi `this` e' la finestra come se
 * fossero scritti dentro. `azioni` sono i metodi statici (i gestori di
 * `data-action`), `metodi` quelli dell'istanza.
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
   * Il Quartier Generale dal banco. Qui si fa tutto quello che il telefono
   * di un giocatore non fa: dare i PMQG alla squadra, approvare le proposte,
   * comprare e togliere migliorie, dire chi ci vive, scrivere com'e' fatto.
   * Spento, la scheda ha solo l'interruttore: un tavolo che non usa il QG
   * non deve vedersi dodici migliorie davanti.
   */
  _contextHq() {
    const qg = statusHq();
    const proposals = proposalsHq().map(p => {
      const test = opHq(qg, { action: p.type, key: p.key });
      return {
        id: p.id, actor: p.actorId, who: p.who,
        what: game.i18n.format(p.type === "upgrade" ? "CPRX.HqProposalUpgrade" : "CPRX.HqProposalBuy",
          { name: game.i18n.localize(`CPRX.Hq_${p.key}`) }),
        // Una proposta che adesso non passa resta in elenco, col perche':
        // i punti possono arrivare dopo.
        lock: test.error ? game.i18n.localize(`CPRX.HqError_${test.error}`) : ""
      };
    });

    const upgrades = Object.keys(HQ_UPGRADES).map(key => {
      const built = key in qg.upgrades;
      const level = qg.upgrades[key] ?? 0;
      const max = boostsMax(qg, key);
      return {
        key,
        name: game.i18n.localize(`CPRX.Hq_${key}`),
        note: game.i18n.localize(`CPRX.Hq_${key}_Note`),
        built, level, max,
        upgradable: built && level < max,
        haBoosts: level > 0,
        affordable: qg.pmqg >= HQ_COST
      };
    });

    const players = listPlayers().map(a => {
      const housing = statusHousing(a);
      return { id: a.id, name: identity(a).handle, inHq: housing.inHq, discount: housing.discount };
    });

    return {
      viewMasterHq: true,
      hqEnabled: qg.enabled,
      hqAccess: qg.access,
      pmqg: qg.pmqg,
      cost: HQ_COST,
      hqName: qg.name, hqPlace: qg.place, hqDescription: qg.description,
      hqNotes: qg.notes, hqBeds: qg.beds,
      workstationMissed: qg.workstationMissed,
      proposals, haProposals: proposals.length > 0,
      built: upgrades.filter(m => m.built),
      available: upgrades.filter(m => !m.built),
      players, tableEmpty: players.length === 0,
      log: qg.log.slice(-10).reverse().map(r => ({
        text: textLogHq(r), when: labelWhen(r)
      }))
    };
  },

  /**
   * Esegue un ordine sul QG, lo scrive e avvisa il tavolo quando c'e' da
   * avvisare: punti arrivati, una miglioria nuova. Torna il risultato di
   * `opQg()`, cosi' chi chiama sa se e' andata.
   */
  async _runHq(order, { who: chi = "" } = {}) {
    const outcome = opHq(statusHq(), { ...order, who: chi, ora: { when: now(), world: timeWorld() } });
    if (outcome.error) {
      if (outcome.error !== "nothing") ui.notifications.warn(game.i18n.localize(`CPRX.HqError_${outcome.error}`));
      return outcome;
    }
    await writeHq(outcome.hq);
    if (outcome.notice === "workstation") ui.notifications.warn(game.i18n.localize("CPRX.HqLogWorkstationAway"));

    let title = null;
    if (order.action === "points" && order.delta > 0) {
      title = game.i18n.format("CPRX.HqNoticePoints", { n: order.delta });
    } else if (order.action === "buy" || order.action === "upgrade") {
      const name = game.i18n.localize(`CPRX.Hq_${order.key}`);
      title = game.i18n.format(order.action === "buy" ? "CPRX.HqNoticeBuy" : "CPRX.HqNoticeUpgrade", { name });
    }
    if (title) {
      const text = game.i18n.format("CPRX.HqNoticeText", { n: outcome.hq.pmqg });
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

  /** Dare o togliere PMQG: l'importo dal campo, o quello scritto sul tasto. */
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

  /** Approvare una proposta e' comprarla a nome di chi l'ha fatta, e chiuderla. */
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

  /** Il master compra o potenzia da se': la squadra ha deciso al tavolo. */
  async _onHqBuy(event, target) {
    const type = target.dataset.type === "upgrade" ? "upgrade" : "buy";
    await this._runHq({ action: type, key: target.dataset.key });
    this.render();
  },

  /**
   * Togliere una miglioria e' perderla: distrutta, sgomberata, rubata. I
   * punti non tornano, ed e' il manuale — per questo chiede conferma.
   */
  async _onHqRemove(event, target) {
    const name = game.i18n.localize(`CPRX.Hq_${target.dataset.key}`);
    const si = await AgentMaster._askConfirm(
      game.i18n.format("CPRX.HqRemoveTitle", { name }), game.i18n.localize("CPRX.HqRemoveText"));
    if (!si) return;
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

  /** Chi vive nel QG: lo dice il giocatore dall'App, o il master da qui. */
  async _onHqInHqMaster(event, target) {
    const actor = game.actors.get(target.dataset.id);
    if (!actor) return;
    const current = actor.getFlag(MODULE, "housing") ?? {};
    await actor.setFlag(MODULE, "housing", { ...current, inHq: !current.inHq });
    Agent.instances.get(actor.id)?.refresh();
    this.render();
  },
};
