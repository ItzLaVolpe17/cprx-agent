/**
 * Elflines Elftracker.
 *
 * Metodi della classe `Agent`: si montano sulla classe in
 * `finestra.js` con `mescola()`, quindi `this` e' la finestra come se
 * fossero scritti dentro. `azioni` sono i metodi statici (i gestori di
 * `data-action`), `metodi` quelli dell'istanza.
 */
import {
  MODULE, now, pay
} from "../common.js";
import {
  markMovement
} from "../bank.js";
import {
  initials
} from "../hiding.js";
import {
  timeWorld
} from "../clock.js";
import {
  weekOfGame
} from "../time.js";
import {
  ELO_SUBSCRIPTION, ELO_SKILL, ELO_ARMORY, ELO_CREATION, ELO_GP_FOR_EB,
  ELO_SPELLS, ELO_SPELLS_KNOWN, ELO_LUOGHI, ELO_PARCELS_GP,
  ELO_STONE_PRICE, ELO_STONES_PARCEL, ELO_RANGHI_STAT, ELO_RANK_MAX,
  ELO_SERVER, ELO_STAT, ELO_TAX_DEATH, ELO_TITLES, ELO_VALUE_RANK_10,
  eloSubscriptionIncluded, eloSkillCurrent, eloEvolve, eloHaMagic,
  eloNameStone, eloHp, eloRank, eloRankUp, eloChoicesSalita, eloStatCurrent,
  eloRollSpells, eloTitle, eloValidCreation, integerIn, statusElflines
} from "../elflines.js";
import {
  Agent
} from "../phone.js";

export const methods = {

  /**
   * Elflines Online Elftracker. Tre facce: la creazione dell'elfo secondo il
   * manuale (quando non c'e' un account, o quello che c'e' e' della versione
   * inventata), il modulo per cambiare nome, Elfline e campo, e la scheda —
   * quattro linguette: elfo, abilita', zaino e magia.
   */
  _contextElflines() {
    const status = statusElflines(this.actor);
    const t = (key) => game.i18n.localize(key);
    const sigla = (k) => t(`CPRX.EloStat_${k}`);
    const nameSkill = (k) => t(`CPRX.EloSkill_${k}`);
    const nameTitle = (k) => (k ? ELO_TITLES[k] : "");
    const valid = status && !status.old;

    const base = {
      viewElflines: true,
      eloLinked: !!valid,
      eloOld: !!status?.old,
      eloRequirements: t("CPRX.EloRequirements")
    };

    // ---- creazione -------------------------------------------------------
    if (!valid) {
      if (!this.status.eloCreate) return base;
      // Di serie le STAT sono gia' spese tutte (6 6 6 6 6 5 5 5 5 = 50): chi
      // crea sposta punti, non riempie nove caselle vuote.
      const statDefault = { int: 6, ref: 6, dex: 6, tech: 6, cool: 6, will: 5, move: 5, body: 5, emp: 5 };
      const options = (da, a, current) => Array.from({ length: a - da + 1 }, (_, i) => ({
        value: da + i, chosen: da + i === current
      }));
      return {
        ...base,
        eloCreate: true,
        eloName: status?.name ?? "",
        eloElfline: status?.elfline ?? "",
        eloTitles: [{ value: "", label: t("CPRX.EloNoTitle"), chosen: true },
          ...Object.keys(ELO_TITLES).map(k => ({ value: k, label: ELO_TITLES[k], chosen: false }))],
        eloRules: game.i18n.format("CPRX.EloRulesCreation", {
          stat: ELO_CREATION.pointsStat, min: ELO_CREATION.statMin, max: ELO_CREATION.statMax,
          skill: ELO_CREATION.pointsSkill, cap: ELO_CREATION.skillMax
        }),
        eloPointsStat: ELO_CREATION.pointsStat,
        eloPointsSkill: ELO_CREATION.pointsSkill,
        eloStatForm: ELO_STAT.map(k => ({
          key: k, sigla: sigla(k),
          options: options(ELO_CREATION.statMin, ELO_CREATION.statMax, statDefault[k])
        })),
        eloSkillForm: ELO_SKILL.map(a => {
          const min = a.lingua ? ELO_CREATION.lingua : 0;
          return {
            key: a.key, name: nameSkill(a.key), stat: sigla(a.stat),
            x2: !!a.x2, lingua: !!a.lingua, magic: !!a.magic,
            cost: a.x2 ? 2 : 1, free: min,
            options: options(min, ELO_CREATION.skillMax, min)
          };
        }),
        eloStonePrice: ELO_STONE_PRICE
      };
    }

    // ---- modulo dell'identita' ------------------------------------------
    if (this.status.edit === "elflines") {
      return {
        ...base,
        eloForm: true,
        eloName: status.name,
        eloElfline: status.elfline,
        eloFields: ELO_LUOGHI.map(v => ({ value: v, label: v, chosen: v === status.field })),
        eloTitles: [{ value: "", label: t("CPRX.EloNoTitle"), chosen: !status.aims },
          ...Object.keys(ELO_TITLES).map(k => ({ value: k, label: ELO_TITLES[k], chosen: k === status.aims }))],
        eloHaTitle: !!eloTitle(status)
      };
    }

    // ---- la scheda ------------------------------------------------------
    const rank = eloRank(status);
    const statTime = eloStatCurrent(status);
    const skillTime = eloSkillCurrent(status);
    const title = eloTitle(status);
    const pf = eloHp(statTime);
    const hpCurrent = status.hp === null ? pf.max : Math.min(status.hp, pf.max);
    const sheet = ["elf", "skill", "backpack", "magic"].includes(this.status.eloSheet) ? this.status.eloSheet : "elf";
    const number = (n) => Number(n).toLocaleString(game.i18n.lang);

    const context = {
      ...base,
      eloSheets: ["elf", "skill", "backpack", "magic"].map(k => ({
        key: k, label: t(`CPRX.EloSheet_${k}`), active: k === sheet
      })),
      eloInElf: sheet === "elf",
      eloInSkill: sheet === "skill",
      eloInBackpack: sheet === "backpack",
      eloInMagic: sheet === "magic",
      elo: {
        name: status.name,
        initial: initials(status.name),
        elfline: status.elfline,
        server: ELO_SERVER,
        field: status.field,
        rank,
        rankMax: ELO_RANK_MAX,
        rankPct: Math.round(rank / ELO_RANK_MAX * 100),
        title: nameTitle(title),
        aims: !title && status.aims ? ELO_TITLES[status.aims] : "",
        gold: number(status.gold),
        sickness: status.sickness,
        valueAccount: rank >= ELO_RANK_MAX ? ELO_VALUE_RANK_10 : 0
      }
    };

    if (sheet === "elf") {
      const malato = status.sickness;
      context.eloHp = {
        current: hpCurrent, max: pf.max, serious: pf.serious, death: pf.death,
        pct: pf.max ? Math.round(hpCurrent / pf.max * 100) : 0,
        ferito: hpCurrent > 0 && hpCurrent <= pf.serious,
        zero: hpCurrent <= 0
      };
      context.eloStat = ELO_STAT.map(k => ({
        key: k, sigla: sigla(k),
        value: k === "move" && malato ? 1 : statTime[k],
        cresciuta: statTime[k] > status.stat[k],
        malata: k === "move" && malato
      }));
      const included = eloSubscriptionIncluded(this.actor);
      context.eloSubscription = {
        included, enabled: status.subscription, price: ELO_SUBSCRIPTION,
        text: included ? t("CPRX.EloSubscriptionIncluded")
          : game.i18n.format(status.subscription ? "CPRX.EloSubscriptionActive" : "CPRX.EloSubscriptionSuspended",
            { price: ELO_SUBSCRIPTION })
      };
      context.eloTax = number(ELO_TAX_DEATH);

      const choices = eloChoicesSalita(status);
      context.eloCanRankUp = !!choices;
      context.eloCanScendere = status.progressi.length > 0;
      if (choices && this.status.eloRankUp) {
        context.eloRankUp = {
          next: choices.next,
          stat: choices.type === "stat",
          note: game.i18n.format(choices.type === "stat" ? "CPRX.EloRankUpStatNote" : "CPRX.EloRankUpSkillNote",
            { rank: choices.next }),
          titleInIncoming: choices.next === ELO_RANGHI_STAT,
          entries: choices.type === "stat"
            ? ELO_STAT.map(k => ({
              key: k, sigla: sigla(k), value: statTime[k], possibile: choices.stat.includes(k)
            }))
            : [],
          doppie: (choices.doppie ?? []).map(k => ({ key: k, name: nameSkill(k), level: skillTime[k], after: skillTime[k] + 2 })),
          singole: (choices.singole ?? []).map(k => ({ key: k, name: nameSkill(k), level: skillTime[k], after: skillTime[k] + 2 }))
        };
      }
    }

    if (sheet === "skill") {
      const rows = ELO_SKILL
        .filter(a => !a.magic || eloHaMagic(status))
        .map(a => ({
          key: a.key, name: nameSkill(a.key), stat: sigla(a.stat),
          level: skillTime[a.key],
          base: statTime[a.stat] + skillTime[a.key],
          x2: !!a.x2, cresciuta: skillTime[a.key] > status.skill[a.key]
        }));
      context.eloSkillUsate = rows.filter(r => r.level > 0);
      context.eloSkillEmpty = rows.filter(r => r.level === 0);
    }

    if (sheet === "backpack") {
      context.eloArmory = ELO_ARMORY.map(v => {
        const lotto = v.lotto ?? 1;
        return {
          key: v.key,
          name: t(`CPRX.EloArmory_${v.key}`),
          cpr: t(`CPRX.EloArmoryCpr_${v.key}`),
          price: number(v.price * lotto),
          lotto: lotto > 1 ? lotto : 0,
          howMany: status.backpack[v.key],
          canBuy: status.gold >= v.price * lotto
        };
      });
      context.eloParcels = ELO_PARCELS_GP.map(eb => ({ eb, gp: number(eb * ELO_GP_FOR_EB) }));
      context.eloInBackpackSomething = ELO_ARMORY.some(v => status.backpack[v.key] > 0);
    }

    if (sheet === "magic") {
      const magic = status.magic;
      const sintonia = magic.sintonia;
      const week = weekOfGame();
      context.eloMagic = {
        stones: magic.stones,
        sintonia: !!sintonia,
        nameStone: sintonia ? eloNameStone(sintonia.spells, sintonia.upgraded) : "",
        corrupted: magic.corrupted,
        level: skillTime.magic,
        base: statTime.int + skillTime.magic,
        spells: (sintonia?.spells ?? []).map(k => {
          const entry = ELO_SPELLS.find(i => i[0] === k);
          const upgraded = sintonia.upgraded === k;
          return {
            key: k,
            name: t(`CPRX.EloSpell_${k}`),
            sillaba: upgraded ? entry[3] : entry[2],
            upgraded
          };
        }),
        mode: sintonia && magic.stones > 0 ? (this.status.eloMagicMode ?? null) : null,
        canSintonizzare: !sintonia && magic.stones > 0,
        canChange: !!sintonia && magic.stones > 0,
        breachPresa: magic.breach === week,
        price: ELO_STONE_PRICE,
        parcel: ELO_STONES_PARCEL
      };
      context.eloMagicUpgrade = context.eloMagic.mode === "upgrade";
      context.eloMagicEvolve = context.eloMagic.mode === "evolve";
    }

    return context;
  },

  /* --- Elftracker --------------------------------------------------- */

  /** Scrive l'account per intero, nella forma nuova. */
  async _writeElflines(data) {
    await this.actor.unsetFlag(MODULE, "elflines");
    await this.actor.setFlag(MODULE, "elflines", { ...data, version: 2 });
  },

  /**
   * Gli eurodollari veri che entrano nel gioco: gp, pietre, l'abbonamento.
   * Passano dalla Banca come tutto il resto, con la riga nel registro.
   */
  async _spendiEb(amount, reason) {
    if (!(await pay(this.actor, amount, reason))) {
      ui.notifications.warn(game.i18n.localize("CPRX.MoneyInsufficient"));
      return false;
    }
    await markMovement(this.actor, {
      id: foundry.utils.randomID(),
      when: now(), world: timeWorld(),
      amount: -Math.abs(amount),
      reason,
      counterpart: "Segotari"
    });
    return true;
  },
};

export const actions = {

  _onEloSheet(event, target) {
    this.status = { ...this.status, eloSheet: target.dataset.sheet, eloRankUp: false, eloMagicMode: null };
    this.render();
  },

  _onEloNew() {
    this.status = { ...this.status, eloCreate: true };
    this.render();
  },

  _onEloEdit() {
    this.status = { ...this.status, edit: "elflines" };
    this.render();
  },

  _onEloCancel() {
    this.status = { ...this.status, edit: null, eloCreate: false };
    this.render();
  },

  /**
   * La creazione. Il modulo tiene il conto mentre scegli, ma la regola la
   * controlla qui `eloValidaCreazione()`: a un tasto acceso si arriva anche
   * togliendo `disabled` dal DOM.
   */
  async _onEloCreate() {
    if (!this.canWrite) return;
    const radice = this.element;
    const read = (name) => (radice.querySelector(`[name="${name}"]`)?.value ?? "").trim();
    const name = read("eloName");
    if (!name) {
      ui.notifications.warn(game.i18n.localize("CPRX.FieldRequired"));
      return;
    }
    const stat = Object.fromEntries(ELO_STAT.map(k => [k, Number.parseInt(read(`eloStat-${k}`), 10)]));
    const skill = Object.fromEntries(ELO_SKILL.map(a => [a.key, Number.parseInt(read(`eloSkill-${a.key}`), 10) || 0]));
    const stone = !!radice.querySelector('[name="eloStone"]')?.checked;
    if (!stone) skill.magic = 0;

    const outcome = eloValidCreation({ stat, skill, stone });
    if (!outcome.ok) {
      ui.notifications.warn(game.i18n.format("CPRX.EloCreateNotValid", {
        stat: outcome.pointsStat, maxStat: ELO_CREATION.pointsStat,
        skill: outcome.pointsSkill, maxSkill: ELO_CREATION.pointsSkill
      }));
      return;
    }
    if (stone && !(await this._spendiEb(ELO_STONE_PRICE, game.i18n.localize("CPRX.EloReasonStones")))) return;

    const aims = read("eloAims");
    await this._writeElflines({
      name,
      elfline: read("eloElfline"),
      aims: ELO_TITLES[aims] ? aims : "",
      field: ELO_LUOGHI[0],
      stat, skill,
      progressi: [],
      gold: ELO_CREATION.gold,
      hp: null,
      sickness: false,
      backpack: {},
      subscription: true,
      magic: { stones: stone ? 1 : 0, sintonia: null, corrupted: false, breach: null },
      created: now()
    });
    this.status = { ...this.status, eloCreate: false, eloSheet: "backpack" };
    this.render();
  },

  /** Nome, Elfline, campo e titolo a cui aspira: il resto non si scrive a mano. */
  async _onEloSave() {
    if (!this.canWrite) return;
    const status = statusElflines(this.actor);
    if (!status || status.old) return;
    const read = (name) => (this.element.querySelector(`[name="${name}"]`)?.value ?? "").trim();
    const name = read("eloName");
    if (!name) {
      ui.notifications.warn(game.i18n.localize("CPRX.FieldRequired"));
      return;
    }
    const aims = read("eloAims");
    const field = read("eloField");
    await this.actor.setFlag(MODULE, "elflines", {
      name,
      elfline: read("eloElfline"),
      aims: ELO_TITLES[aims] ? aims : "",
      field: ELO_LUOGHI.includes(field) ? field : status.field
    });
    this.status = { ...this.status, edit: null };
    this.render();
  },

  /** Cancella l'account. Le pietre e i gp comprati con eurodollari veri non tornano. */
  async _onEloRemove() {
    if (!this.canWrite) return;
    const ok = await Agent._askConfirm(
      game.i18n.localize("CPRX.EloRemove"),
      game.i18n.localize("CPRX.EloRemoveConfirm"));
    if (!ok) return;
    await this.actor.unsetFlag(MODULE, "elflines");
    this.status = { ...this.status, edit: null, eloCreate: false, eloSheet: "elf" };
    this.render();
  },

  _onEloRankUpOpen() {
    this.status = { ...this.status, eloRankUp: !this.status.eloRankUp };
    this.render();
  },

  /**
   * Sale di un Rango. La scelta arriva da tre posti: una STAT
   * (`data-stat`), un'abilita' (x2) (`data-abilita`), o le due abilita'
   * spuntate. Se `eloSali()` dice no, non si scrive niente.
   */
  async _onEloRankUp(event, target) {
    if (!this.canWrite) return;
    const status = statusElflines(this.actor);
    if (!status || status.old) return;

    let choice;
    if (target.dataset.stat) choice = { stat: target.dataset.stat };
    else if (target.dataset.skill) choice = { skill: [target.dataset.skill] };
    else {
      const spuntate = [...this.element.querySelectorAll('[name="eloTwo"]:checked')].map(c => c.value);
      choice = { skill: spuntate };
    }
    const progressi = eloRankUp(status, choice);
    if (!progressi) {
      ui.notifications.warn(game.i18n.localize("CPRX.EloRankUpNotValid"));
      return;
    }
    await this.actor.setFlag(MODULE, "elflines", { progressi });
    this.status = { ...this.status, eloRankUp: false };
    this.render();
  },

  /** Toglie l'ultimo Rango: serve a correggere un tasto premuto per sbaglio. */
  async _onEloRankDown() {
    if (!this.canWrite) return;
    const status = statusElflines(this.actor);
    if (!status || status.old || !status.progressi.length) return;
    const ok = await Agent._askConfirm(
      game.i18n.localize("CPRX.EloRankDown"),
      game.i18n.format("CPRX.EloRankDownConfirm", { rank: status.progressi.length }));
    if (!ok) return;
    await this.actor.setFlag(MODULE, "elflines", { progressi: status.progressi.slice(0, -1) });
    this.render();
  },

  /**
   * I punti ferita. Fuori dal Miasma e fuori combattimento un elfo
   * stabilizzato torna al massimo in un minuto: «pieno» e' quel minuto.
   */
  async _onEloHp(event, target) {
    if (!this.canWrite) return;
    const status = statusElflines(this.actor);
    if (!status || status.old) return;
    const max = eloHp(eloStatCurrent(status)).max;
    const ora = status.hp === null ? max : Math.min(status.hp, max);
    const fresh = target.dataset.full ? max
      : integerIn(ora + (Number.parseInt(target.dataset.delta, 10) || 0), 0, max, ora);
    if (fresh === ora) return;
    await this.actor.setFlag(MODULE, "elflines", { hp: fresh >= max ? null : fresh });
    this.render();
  },

  /**
   * La morte di ELO: si torna all'ultimo campo e si paga la tassa di 2000 gp.
   * Chi non li ha si prende la Revive Sickness — MOVE a 1 — finche' non li
   * paga. I punti ferita tornano pieni: si rinasce.
   */
  async _onEloDeath() {
    if (!this.canWrite) return;
    const status = statusElflines(this.actor);
    if (!status || status.old) return;
    const ok = await Agent._askConfirm(
      game.i18n.localize("CPRX.EloDeath"),
      game.i18n.format("CPRX.EloDeathConfirm", { tax: ELO_TAX_DEATH, field: status.field }));
    if (!ok) return;
    const pay = status.gold >= ELO_TAX_DEATH;
    await this.actor.setFlag(MODULE, "elflines", {
      hp: null,
      gold: pay ? status.gold - ELO_TAX_DEATH : status.gold,
      sickness: pay ? status.sickness : true
    });
    ui.notifications.info(game.i18n.format(pay ? "CPRX.EloDeathPaid" : "CPRX.EloDeathSickness",
      { tax: ELO_TAX_DEATH }));
    this.render();
  },

  async _onEloHeal() {
    if (!this.canWrite) return;
    const status = statusElflines(this.actor);
    if (!status || status.old || !status.sickness) return;
    if (status.gold < ELO_TAX_DEATH) {
      ui.notifications.warn(game.i18n.format("CPRX.EloGoldNotEnough", { gp: ELO_TAX_DEATH }));
      return;
    }
    await this.actor.setFlag(MODULE, "elflines", { gold: status.gold - ELO_TAX_DEATH, sickness: false });
    this.render();
  },

  /** I gp che entrano ed escono a mano: il bottino, la ricompensa, la parte di un PK. */
  async _onEloGold(event, target) {
    if (!this.canWrite) return;
    const status = statusElflines(this.actor);
    if (!status || status.old) return;
    const field = this.element.querySelector('[name="eloGoldAmount"]');
    const amount = integerIn(field?.value, 0, 999999999, 0);
    if (!amount) return;
    const mark = target.dataset.mark === "-" ? -1 : 1;
    if (mark < 0 && amount > status.gold) {
      ui.notifications.warn(game.i18n.format("CPRX.EloGoldNotEnough", { gp: amount }));
      return;
    }
    await this.actor.setFlag(MODULE, "elflines", { gold: status.gold + mark * amount });
    this.render();
  },

  /** «Paying to Win»: un eurodollaro, cento gp, quando vuoi. */
  async _onEloBuyGp(event, target) {
    if (!this.canWrite) return;
    const status = statusElflines(this.actor);
    const eb = Number.parseInt(target.dataset.eb, 10);
    if (!status || status.old || !ELO_PARCELS_GP.includes(eb)) return;
    const reason = game.i18n.format("CPRX.EloReasonGp", { gp: eb * ELO_GP_FOR_EB });
    if (!(await this._spendiEb(eb, reason))) return;
    const after = statusElflines(this.actor);
    await this.actor.setFlag(MODULE, "elflines", { gold: after.gold + eb * ELO_GP_FOR_EB });
    this.render();
  },

  /** L'armeria: si compra coi gp del gioco, non con gli eurodollari. */
  async _onEloBuy(event, target) {
    if (!this.canWrite) return;
    const status = statusElflines(this.actor);
    const entry = ELO_ARMORY.find(v => v.key === target.dataset.key);
    if (!status || status.old || !entry) return;
    const lotto = entry.lotto ?? 1;
    const cost = entry.price * lotto;
    if (status.gold < cost) {
      ui.notifications.warn(game.i18n.format("CPRX.EloGoldNotEnough", { gp: cost }));
      return;
    }
    await this.actor.setFlag(MODULE, "elflines", {
      gold: status.gold - cost,
      backpack: { ...status.backpack, [entry.key]: status.backpack[entry.key] + lotto }
    });
    this.render();
  },

  /** Togliere dallo zaino: una freccia tirata, un'erba mangiata, un'arma persa. Non rende gp. */
  async _onEloTakeOff(event, target) {
    if (!this.canWrite) return;
    const status = statusElflines(this.actor);
    const entry = ELO_ARMORY.find(v => v.key === target.dataset.key);
    if (!status || status.old || !entry || status.backpack[entry.key] <= 0) return;
    await this.actor.setFlag(MODULE, "elflines", {
      backpack: { ...status.backpack, [entry.key]: status.backpack[entry.key] - 1 }
    });
    this.render();
  },

  /**
   * Attivare o sospendere l'abbonamento. Riattivarlo, se il vitto non lo
   * comprende, paga il mese subito: e' cosi' che si torna a giocare.
   */
  async _onEloSubscription() {
    if (!this.canWrite) return;
    const status = statusElflines(this.actor);
    if (!status || status.old) return;
    if (!status.subscription && !eloSubscriptionIncluded(this.actor)) {
      if (!(await this._spendiEb(ELO_SUBSCRIPTION, game.i18n.localize("CPRX.EloSubscriptionReason")))) return;
    }
    await this.actor.setFlag(MODULE, "elflines", { subscription: !status.subscription });
    this.render();
  },

  /** Le Pietre incantate dal negozio del gioco: 10 eb l'una, 80 le dieci. */
  async _onEloStones(event, target) {
    if (!this.canWrite) return;
    const status = statusElflines(this.actor);
    if (!status || status.old) return;
    const parcel = target.dataset.parcel === "10";
    const howMany = parcel ? ELO_STONES_PARCEL.howMany : 1;
    const price = parcel ? ELO_STONES_PARCEL.price : ELO_STONE_PRICE;
    if (!(await this._spendiEb(price, game.i18n.localize("CPRX.EloReasonStones")))) return;
    const after = statusElflines(this.actor);
    await this.actor.setFlag(MODULE, "elflines", { magic: { ...after.magic, stones: after.magic.stones + howMany } });
    this.render();
  },

  /**
   * La pietra della Breccia: chi danneggia il Nucleo di una Breccia ne
   * riceve una, **una a settimana**. La settimana e' quella del calendario
   * di gioco.
   */
  async _onEloBreach() {
    if (!this.canWrite) return;
    const status = statusElflines(this.actor);
    if (!status || status.old) return;
    const week = weekOfGame();
    if (status.magic.breach === week) return;
    await this.actor.setFlag(MODULE, "elflines", {
      magic: { ...status.magic, stones: status.magic.stones + 1, breach: week }
    });
    this.render();
  },

  /** La prima pietra: tre incantesimi a caso, e l'abilita' Magia. */
  async _onEloAttune() {
    if (!this.canWrite) return;
    const status = statusElflines(this.actor);
    if (!status || status.old || status.magic.sintonia || status.magic.stones < 1) return;
    const spells = eloRollSpells(ELO_SPELLS_KNOWN);
    await this.actor.setFlag(MODULE, "elflines", {
      magic: { ...status.magic, stones: status.magic.stones - 1, sintonia: { spells, upgraded: null } }
    });
    this.render();
  },

  _onEloMagicMode(event, target) {
    const mode = target.dataset.mode;
    this.status = { ...this.status, eloMagicMode: this.status.eloMagicMode === mode ? null : mode };
    this.render();
  },

  /**
   * Potenziare costa una pietra e vale per un incantesimo solo: potenziarne
   * un altro toglie il potenziamento al primo. Toccare quello gia'
   * potenziato lo riporta normale — anche quello costa una pietra.
   */
  async _onEloUpgrade(event, target) {
    if (!this.canWrite) return;
    const status = statusElflines(this.actor);
    const sintonia = status?.magic?.sintonia;
    const key = target.dataset.key;
    if (!sintonia || status.magic.stones < 1 || !sintonia.spells.includes(key)) return;
    await this.actor.setFlag(MODULE, "elflines", {
      magic: {
        ...status.magic,
        stones: status.magic.stones - 1,
        sintonia: { ...sintonia, upgraded: sintonia.upgraded === key ? null : key }
      }
    });
    this.status = { ...this.status, eloMagicMode: null };
    this.render();
  },

  async _onEloEvolve(event, target) {
    if (!this.canWrite) return;
    const status = statusElflines(this.actor);
    const sintonia = status?.magic?.sintonia;
    if (!sintonia || status.magic.stones < 1) return;
    const fresh = eloEvolve(sintonia, target.dataset.key);
    if (!fresh) return;
    await this.actor.setFlag(MODULE, "elflines", {
      magic: { ...status.magic, stones: status.magic.stones - 1, sintonia: fresh }
    });
    this.status = { ...this.status, eloMagicMode: null };
    this.render();
  },

  /** La corruzione si prende in combattimento e si purifica in una zona sicura: lo dice il tavolo. */
  async _onEloCorrupted() {
    if (!this.canWrite) return;
    const status = statusElflines(this.actor);
    if (!status?.magic?.sintonia) return;
    await this.actor.setFlag(MODULE, "elflines", { magic: { ...status.magic, corrupted: !status.magic.corrupted } });
    this.render();
  },
};
