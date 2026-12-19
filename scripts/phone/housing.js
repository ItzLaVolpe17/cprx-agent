/**
 * House e il Quartier Generale.
 *
 * Metodi della classe `Agent`: si montano sulla classe in
 * `finestra.js` con `mescola()`, quindi `this` e' la finestra come se
 * fossero scritti dentro. `azioni` sono i metodi statici (i gestori di
 * `data-action`), `metodi` quelli dell'istanza.
 */
import {
  APP, MODULE, credit, now, findEddies
} from "../common.js";
import {
  movements, markMovement
} from "../bank.js";
import {
  labelWhen, dayOf, moment, timeWorld
} from "../clock.js";
import {
  lodgings, eCorporate, labelHousing, statusHousing, foods
} from "../housing.js";
import {
  HQ_COST, HQ_UPGRADES, HQ_PROPOSALS_MASSIME, bonusMorale, opHq,
  boostsMax, proposalsHq, statusHq, textLogHq
} from "../hq.js";

export const methods = {

  /**
   * House: dove vivi, quanto ti costa starci, e com'e' messo il Quartier
   * Generale.
   *
   * Il canone scatta col calendario (`mesiAuto`), lo riscuote il master dalla
   * console, e da qui lo si puo' pagare a mano: con l'automatismo spento e'
   * l'unico modo, e con l'automatismo acceso serve a saldare un arretrato.
   *
   * Lo storico dei pagamenti **non e' archiviato qui**: sono le righe della
   * banca con la causale del canone. Un secondo registro sarebbe una seconda
   * verita', ed e' la stessa ragione per cui la Banca non tiene un saldo suo.
   */
  /**
   * Il Quartier Generale della squadra. Il conto dei PMQG e le migliorie
   * stanno in un'impostazione di mondo e li scrive solo il master: da qui un
   * giocatore **propone** — la spesa e' una decisione della squadra — e
   * dice se ci vive, che e' l'unica cosa sua.
   */
  _contextHq() {
    const qg = statusHq();
    const proposals = proposalsHq();
    const mie = proposals.filter(p => p.actorId === this.actor.id);
    const proposal = (key, type) => proposals.find(p => p.key === key && p.type === type);

    const entries = Object.keys(HQ_UPGRADES).map(key => {
      const built = key in qg.upgrades;
      const level = qg.upgrades[key] ?? 0;
      const max = boostsMax(qg, key);
      const type = built ? "upgrade" : "buy";
      const open = built && level >= max ? null : proposal(key, type);
      return {
        key,
        name: game.i18n.localize(`CPRX.Hq_${key}`),
        note: game.i18n.localize(`CPRX.Hq_${key}_Note`),
        boost: game.i18n.localize(`CPRX.Hq_${key}_Upgrade`),
        built,
        level,
        max,
        multiplo: max > 1,
        completa: built && level >= max,
        type,
        // Il tasto dice cosa fai: proporre di costruire, di potenziare, o
        // che la proposta c'e' gia' (di chi).
        proposalOf: open?.who ?? "",
        proposalMy: open?.actorId === this.actor.id ? open.id : "",
        affordable: qg.pmqg >= HQ_COST,
        morale: key === "morale" && built
          ? bonusMorale(level).map(n => ({ n, text: game.i18n.localize(`CPRX.HqMorale_${n}`) }))
          : []
      };
    });

    const log = qg.log.slice(-6).reverse().map(r => ({
      text: textLogHq(r),
      when: labelWhen(r)
    }));

    return {
      viewHq: true,
      labelApp: game.i18n.localize("CPRX.AppHq"),
      iconApp: APP.hq.icon,
      hqEnabled: qg.enabled,
      hqAccess: qg.access,
      hqName: qg.name || game.i18n.localize("CPRX.HqWithoutName"),
      hqPlace: qg.place,
      hqDescription: qg.description,
      hqNotes: qg.notes,
      pmqg: qg.pmqg,
      howManyBuilt: entries.filter(v => v.built).length,
      built: entries.filter(v => v.built),
      available: entries.filter(v => !v.built),
      cost: HQ_COST,
      workstationMissed: qg.workstationMissed,
      inHq: statusHousing(this.actor).inHq,
      haReduction: "reduction" in qg.upgrades,
      proposals: proposals.map(p => ({
        id: p.id, who: p.who, mine: p.actorId === this.actor.id,
        what: game.i18n.format(p.type === "upgrade" ? "CPRX.HqProposalUpgrade" : "CPRX.HqProposalBuy",
          { name: game.i18n.localize(`CPRX.Hq_${p.key}`) })
      })),
      haProposals: proposals.length > 0,
      tooManyProposals: mie.length >= HQ_PROPOSALS_MASSIME,
      log,
      haLog: log.length > 0
    };
  },

  _contextHousing() {
    const status = statusHousing(this.actor);
    const eddies = findEddies(this.actor);

    // Lo storico non e' un secondo registro: sono le righe della banca che
    // portano la causale del canone. Tenerne una copia qui darebbe due
    // verita' destinate a divergere — la stessa ragione per cui la Banca non
    // tiene un saldo suo.
    const reason = game.i18n.localize("CPRX.HomeReason");
    const history = movements(this.actor)
      .filter(m => m.reason === reason)
      .slice()
      .sort((a, b) => (b.when ?? 0) - (a.when ?? 0))
      .slice(0, 6)
      .map(m => ({
        when: labelWhen(m),
        amount: m.amount,
        counterpart: m.counterpart ?? ""
      }));

    return {
      viewHousing: true,
      labelApp: game.i18n.localize("CPRX.AppHome"),
      iconApp: APP.housing.icon,
      ...status,

      haDiscount: status.discount > 0,

      /* --- lo storico, che viene dalla banca --- */
      history,
      haHistory: history.length > 0,

      // Il mese si paga anche a mano: con l'automatismo spento e' l'unico
      // modo, e con l'automatismo acceso serve a saldare un arretrato.
      canPagare: this.canWrite && !status.corporate && status.total > 0
        && (eddies.value ?? 0) >= status.total,
      // Il canone puo' non scattare da solo: se il tavolo ha spento
      // l'automatismo va detto qui, altrimenti uno guarda il totale e si
      // aspetta di vederselo sparire dal conto il primo del mese.
      monthsAuto: game.settings.get(MODULE, "monthsAuto") !== false,
      labelLodging: labelHousing(lodgings()[status.lodging]),
      labelFood: labelHousing(foods()[status.food]),
      lodgings: Object.entries(lodgings()).map(([key, def]) => ({
        key,
        label: labelHousing(def),
        fee: def.fee,
        chosen: key === status.lodging
      })),
      foods: Object.entries(foods()).map(([key, def]) => ({
        key,
        label: labelHousing(def),
        cost: def.cost,
        chosen: key === status.food
      })),
      eddies: eddies.value,
      eddiesKnown: eddies.value !== null,
      scoperto: eddies.value !== null && status.total > eddies.value,
      haArrears: status.arrears > 0,
      lastText: status.lastPayment
        ? dayOf(moment({ world: status.lastPaymentWorld }),
            { day: "2-digit", month: "2-digit", year: "numeric" })
        : game.i18n.localize("CPRX.HomeNeverPaid")
    };
  },
};

export const actions = {


  /**
   * Alloggio e vitto si premono, non si salvano: sono pillole, e una pillola
   * che chiede conferma non e' una pillola. La stessa strada dei temi.
   */
  async _onHomeChoose(event, target) {
    if (!this.canWrite || eCorporate(this.actor)) return;

    const field = target.dataset.field;
    const value = target.dataset.value;
    const table = field === "lodging" ? lodgings() : foods();
    if (!["lodging", "food"].includes(field) || !table[value]) return;

    const current = this.actor.getFlag(MODULE, "housing") ?? {};
    await this.actor.setFlag(MODULE, "housing", { ...current, [field]: value });
    this.render();
  },

  /**
   * Paga il mese di tasca propria. La strada e' quella della Banca —
   * `accredita()` col segno meno piu' la riga nel registro — perche' i soldi
   * sono quelli della scheda e il registro e' uno solo.
   *
   * Se c'e' un arretrato, si salda quello: chi deve un mese non sta pagando
   * in anticipo il prossimo.
   */
  /**
   * Propone di costruire o potenziare una miglioria. La proposta sta sulla
   * scheda di chi la fa — e' l'unica cosa che un giocatore puo' scrivere —
   * e la vede tutto il tavolo; il master la approva dalla console.
   */
  async _onHqPropose(event, target) {
    if (!this.canWrite) return;
    const key = target.dataset.key;
    const type = target.dataset.type === "upgrade" ? "upgrade" : "buy";
    const qg = statusHq();
    if (!qg.enabled) return;

    // La prova a secco: una proposta che il master non potrebbe approvare
    // non parte, e il giocatore sa subito perche'.
    const test = opHq(qg, { action: type, key });
    if (test.error) {
      ui.notifications.warn(game.i18n.localize(`CPRX.HqError_${test.error}`));
      return;
    }
    if (proposalsHq().some(p => p.key === key && p.type === type)) return;

    const current = this.actor.getFlag(MODULE, "hqProposals") ?? [];
    if (current.length >= HQ_PROPOSALS_MASSIME) {
      ui.notifications.warn(game.i18n.localize("CPRX.HqTooManyProposals"));
      return;
    }
    await this.actor.setFlag(MODULE, "hqProposals", [...current, {
      id: foundry.utils.randomID(), key, type, when: now(), world: timeWorld()
    }]);
    ui.notifications.info(game.i18n.localize("CPRX.HqProposalSent"));
    this.render();
  },

  async _onHqWithdraw(event, target) {
    if (!this.canWrite) return;
    const current = this.actor.getFlag(MODULE, "hqProposals") ?? [];
    await this.actor.setFlag(MODULE, "hqProposals", current.filter(p => p.id !== target.dataset.id));
    this.render();
  },

  /** Vivere nel QG: e' cio' che fa valere la Riduzione dell'Affitto. */
  async _onHqLiveIn() {
    if (!this.canWrite) return;
    const current = this.actor.getFlag(MODULE, "housing") ?? {};
    await this.actor.setFlag(MODULE, "housing", { ...current, inHq: !current.inHq });
    this.render();
  },

  async _onHomePay() {
    if (!this.canWrite) return;

    const status = statusHousing(this.actor);
    if (status.corporate || status.total <= 0) return;

    const eddies = findEddies(this.actor);
    if ((eddies.value ?? 0) < status.total) {
      ui.notifications.warn(game.i18n.localize("CPRX.MoneyInsufficient"));
      return;
    }

    if (!await credit(this.actor, -status.total, game.i18n.localize("CPRX.HomeReason"))) return;

    await markMovement(this.actor, {
      id: foundry.utils.randomID(),
      when: now(), world: timeWorld(),
      amount: -status.total,
      reason: game.i18n.localize("CPRX.HomeReason"),
      counterpart: game.i18n.localize("CPRX.HomeLandlord")
    });

    const current = this.actor.getFlag(MODULE, "housing") ?? {};
    await this.actor.setFlag(MODULE, "housing", {
      ...current,
      arrears: Math.max(0, (Number(current.arrears) || 0) - 1),
      lastPayment: now(),
      lastPaymentWorld: timeWorld()
    });

    ui.notifications.info(game.i18n.localize("CPRX.HomePaid"));
    this.render();
  },
};
