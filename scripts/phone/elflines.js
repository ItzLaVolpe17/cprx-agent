/**
 * Elflines Elftracker.
 *
 * Methods of the `Agent` class: they are mounted on the class in
 * `phone.js` with `mix()`, so `this` is the window as if they
 * were written inside it. `actions` are the static methods (the
 * `data-action` handlers), `methods` the instance ones.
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
  ELO_SPELLS, ELO_SPELLS_KNOWN, ELO_PLACES, ELO_PARCELS_GP,
  ELO_STONE_PRICE, ELO_STONES_PARCEL, ELO_RANKS_STAT, ELO_RANK_MAX,
  ELO_SERVER, ELO_STAT, ELO_TAX_DEATH, ELO_TITLES, ELO_VALUE_RANK_10,
  eloSubscriptionIncluded, eloSkillCurrent, eloEvolve, eloHasMagic,
  eloNameStone, eloHp, eloRank, eloRankUp, eloChoicesRankUp, eloStatCurrent,
  eloRollSpells, eloTitle, eloValidCreation, integerIn, statusElflines
} from "../elflines.js";
import {
  Agent
} from "../phone.js";

export const methods = {

  /**
   * Elflines Online Elftracker. Three faces: creating the elf by the
   * rulebook (when there is no account, or the existing one is from the
   * made-up version), the form to change name, Elfline and camp, and the
   * sheet — four tabs: elf, skills, backpack and magic.
   */
  _contextElflines() {
    const status = statusElflines(this.actor);
    const t = (key) => game.i18n.localize(key);
    const code = (k) => t(`CPRX.EloStat_${k}`);
    const nameSkill = (k) => t(`CPRX.EloSkill_${k}`);
    const nameTitle = (k) => (k ? ELO_TITLES[k] : "");
    const valid = status && !status.old;

    const base = {
      viewElflines: true,
      eloLinked: !!valid,
      eloOld: !!status?.old,
      eloRequirements: t("CPRX.EloRequirements")
    };

    // ---- creation --------------------------------------------------------
    if (!valid) {
      if (!this.status.eloCreate) return base;
      // By default the STATs are already all spent (6 6 6 6 6 5 5 5 5 = 50): whoever
      // creates moves points, they do not fill nine empty boxes.
      const statDefault = { int: 6, ref: 6, dex: 6, tech: 6, cool: 6, will: 5, move: 5, body: 5, emp: 5 };
      const options = (low, high, current) => Array.from({ length: high - low + 1 }, (_, i) => ({
        value: low + i, chosen: low + i === current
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
          key: k, code: code(k),
          options: options(ELO_CREATION.statMin, ELO_CREATION.statMax, statDefault[k])
        })),
        eloSkillForm: ELO_SKILL.map(a => {
          const min = a.language ? ELO_CREATION.language : 0;
          return {
            key: a.key, name: nameSkill(a.key), stat: code(a.stat),
            x2: !!a.x2, language: !!a.language, magic: !!a.magic,
            cost: a.x2 ? 2 : 1, free: min,
            options: options(min, ELO_CREATION.skillMax, min)
          };
        }),
        eloStonePrice: ELO_STONE_PRICE
      };
    }

    // ---- identity form ---------------------------------------------------
    if (this.status.edit === "elflines") {
      return {
        ...base,
        eloForm: true,
        eloName: status.name,
        eloElfline: status.elfline,
        eloFields: ELO_PLACES.map(v => ({ value: v, label: v, chosen: v === status.field })),
        eloTitles: [{ value: "", label: t("CPRX.EloNoTitle"), chosen: !status.aims },
          ...Object.keys(ELO_TITLES).map(k => ({ value: k, label: ELO_TITLES[k], chosen: k === status.aims }))],
        eloHasTitle: !!eloTitle(status)
      };
    }

    // ---- the sheet ------------------------------------------------------
    const rank = eloRank(status);
    const statTime = eloStatCurrent(status);
    const skillTime = eloSkillCurrent(status);
    const title = eloTitle(status);
    const hp = eloHp(statTime);
    const hpCurrent = status.hp === null ? hp.max : Math.min(status.hp, hp.max);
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
      const sick = status.sickness;
      context.eloHp = {
        current: hpCurrent, max: hp.max, serious: hp.serious, death: hp.death,
        pct: hp.max ? Math.round(hpCurrent / hp.max * 100) : 0,
        wounded: hpCurrent > 0 && hpCurrent <= hp.serious,
        zero: hpCurrent <= 0
      };
      context.eloStat = ELO_STAT.map(k => ({
        key: k, code: code(k),
        value: k === "move" && sick ? 1 : statTime[k],
        grown: statTime[k] > status.stat[k],
        sick: k === "move" && sick
      }));
      const included = eloSubscriptionIncluded(this.actor);
      context.eloSubscription = {
        included, enabled: status.subscription, price: ELO_SUBSCRIPTION,
        text: included ? t("CPRX.EloSubscriptionIncluded")
          : game.i18n.format(status.subscription ? "CPRX.EloSubscriptionActive" : "CPRX.EloSubscriptionSuspended",
            { price: ELO_SUBSCRIPTION })
      };
      context.eloTax = number(ELO_TAX_DEATH);

      const choices = eloChoicesRankUp(status);
      context.eloCanRankUp = !!choices;
      context.eloCanDescend = status.progress.length > 0;
      if (choices && this.status.eloRankUp) {
        context.eloRankUp = {
          next: choices.next,
          stat: choices.type === "stat",
          note: game.i18n.format(choices.type === "stat" ? "CPRX.EloRankUpStatNote" : "CPRX.EloRankUpSkillNote",
            { rank: choices.next }),
          titleInIncoming: choices.next === ELO_RANKS_STAT,
          entries: choices.type === "stat"
            ? ELO_STAT.map(k => ({
              key: k, code: code(k), value: statTime[k], possible: choices.stat.includes(k)
            }))
            : [],
          double: (choices.double ?? []).map(k => ({ key: k, name: nameSkill(k), level: skillTime[k], after: skillTime[k] + 2 })),
          single: (choices.single ?? []).map(k => ({ key: k, name: nameSkill(k), level: skillTime[k], after: skillTime[k] + 2 }))
        };
      }
    }

    if (sheet === "skill") {
      const rows = ELO_SKILL
        .filter(a => !a.magic || eloHasMagic(status))
        .map(a => ({
          key: a.key, name: nameSkill(a.key), stat: code(a.stat),
          level: skillTime[a.key],
          base: statTime[a.stat] + skillTime[a.key],
          x2: !!a.x2, grown: skillTime[a.key] > status.skill[a.key]
        }));
      context.eloSkillUsed = rows.filter(r => r.level > 0);
      context.eloSkillEmpty = rows.filter(r => r.level === 0);
    }

    if (sheet === "backpack") {
      context.eloArmory = ELO_ARMORY.map(v => {
        const lot = v.lot ?? 1;
        return {
          key: v.key,
          name: t(`CPRX.EloArmory_${v.key}`),
          cpr: t(`CPRX.EloArmoryCpr_${v.key}`),
          price: number(v.price * lot),
          lot: lot > 1 ? lot : 0,
          howMany: status.backpack[v.key],
          canBuy: status.gold >= v.price * lot
        };
      });
      context.eloParcels = ELO_PARCELS_GP.map(eb => ({ eb, gp: number(eb * ELO_GP_FOR_EB) }));
      context.eloInBackpackSomething = ELO_ARMORY.some(v => status.backpack[v.key] > 0);
    }

    if (sheet === "magic") {
      const magic = status.magic;
      const attunement = magic.attunement;
      const week = weekOfGame();
      context.eloMagic = {
        stones: magic.stones,
        attunement: !!attunement,
        nameStone: attunement ? eloNameStone(attunement.spells, attunement.upgraded) : "",
        corrupted: magic.corrupted,
        level: skillTime.magic,
        base: statTime.int + skillTime.magic,
        spells: (attunement?.spells ?? []).map(k => {
          const entry = ELO_SPELLS.find(i => i[0] === k);
          const upgraded = attunement.upgraded === k;
          return {
            key: k,
            name: t(`CPRX.EloSpell_${k}`),
            syllable: upgraded ? entry[3] : entry[2],
            upgraded
          };
        }),
        mode: attunement && magic.stones > 0 ? (this.status.eloMagicMode ?? null) : null,
        canAttune: !attunement && magic.stones > 0,
        canChange: !!attunement && magic.stones > 0,
        breachTaken: magic.breach === week,
        price: ELO_STONE_PRICE,
        parcel: ELO_STONES_PARCEL
      };
      context.eloMagicUpgrade = context.eloMagic.mode === "upgrade";
      context.eloMagicEvolve = context.eloMagic.mode === "evolve";
    }

    return context;
  },

  /* --- Elftracker --------------------------------------------------- */

  /** Writes the whole account, in the new shape. */
  async _writeElflines(data) {
    await this.actor.unsetFlag(MODULE, "elflines");
    await this.actor.setFlag(MODULE, "elflines", { ...data, version: 2 });
  },

  /**
   * The real eurodollars that go into the game: gp, stones, the subscription.
   * They go through the Bank like everything else, with the row in the log.
   */
  async _spendEb(amount, reason) {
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
   * Creation. The form keeps count while you choose, but the rule is
   * checked here by `eloValidCreation()`: a lit button can also be reached
   * by removing `disabled` from the DOM.
   */
  async _onEloCreate() {
    if (!this.canWrite) return;
    const root = this.element;
    const read = (name) => (root.querySelector(`[name="${name}"]`)?.value ?? "").trim();
    const name = read("eloName");
    if (!name) {
      ui.notifications.warn(game.i18n.localize("CPRX.FieldRequired"));
      return;
    }
    const stat = Object.fromEntries(ELO_STAT.map(k => [k, Number.parseInt(read(`eloStat-${k}`), 10)]));
    const skill = Object.fromEntries(ELO_SKILL.map(a => [a.key, Number.parseInt(read(`eloSkill-${a.key}`), 10) || 0]));
    const stone = !!root.querySelector('[name="eloStone"]')?.checked;
    if (!stone) skill.magic = 0;

    const outcome = eloValidCreation({ stat, skill, stone });
    if (!outcome.ok) {
      ui.notifications.warn(game.i18n.format("CPRX.EloCreateNotValid", {
        stat: outcome.pointsStat, maxStat: ELO_CREATION.pointsStat,
        skill: outcome.pointsSkill, maxSkill: ELO_CREATION.pointsSkill
      }));
      return;
    }
    if (stone && !(await this._spendEb(ELO_STONE_PRICE, game.i18n.localize("CPRX.EloReasonStones")))) return;

    const aims = read("eloAims");
    await this._writeElflines({
      name,
      elfline: read("eloElfline"),
      aims: ELO_TITLES[aims] ? aims : "",
      field: ELO_PLACES[0],
      stat, skill,
      progress: [],
      gold: ELO_CREATION.gold,
      hp: null,
      sickness: false,
      backpack: {},
      subscription: true,
      magic: { stones: stone ? 1 : 0, attunement: null, corrupted: false, breach: null },
      created: now()
    });
    this.status = { ...this.status, eloCreate: false, eloSheet: "backpack" };
    this.render();
  },

  /** Name, Elfline, camp and the title aimed for: the rest is not written by hand. */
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
      field: ELO_PLACES.includes(field) ? field : status.field
    });
    this.status = { ...this.status, edit: null };
    this.render();
  },

  /** Deletes the account. Stones and gp bought with real eurodollars do not come back. */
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
   * Goes up one Rank. The choice comes from three places: a STAT
   * (`data-stat`), a (x2) skill (`data-skill`), or the two ticked
   * skills. If `eloRankUp()` says no, nothing is written.
   */
  async _onEloRankUp(event, target) {
    if (!this.canWrite) return;
    const status = statusElflines(this.actor);
    if (!status || status.old) return;

    let choice;
    if (target.dataset.stat) choice = { stat: target.dataset.stat };
    else if (target.dataset.skill) choice = { skill: [target.dataset.skill] };
    else {
      const checked = [...this.element.querySelectorAll('[name="eloTwo"]:checked')].map(c => c.value);
      choice = { skill: checked };
    }
    const progress = eloRankUp(status, choice);
    if (!progress) {
      ui.notifications.warn(game.i18n.localize("CPRX.EloRankUpNotValid"));
      return;
    }
    await this.actor.setFlag(MODULE, "elflines", { progress });
    this.status = { ...this.status, eloRankUp: false };
    this.render();
  },

  /** Removes the last Rank: it is for correcting a button pressed by mistake. */
  async _onEloRankDown() {
    if (!this.canWrite) return;
    const status = statusElflines(this.actor);
    if (!status || status.old || !status.progress.length) return;
    const ok = await Agent._askConfirm(
      game.i18n.localize("CPRX.EloRankDown"),
      game.i18n.format("CPRX.EloRankDownConfirm", { rank: status.progress.length }));
    if (!ok) return;
    await this.actor.setFlag(MODULE, "elflines", { progress: status.progress.slice(0, -1) });
    this.render();
  },

  /**
   * Hit points. Outside the Miasma and out of combat a stabilized elf
   * returns to full in one minute: «full» is that minute.
   */
  async _onEloHp(event, target) {
    if (!this.canWrite) return;
    const status = statusElflines(this.actor);
    if (!status || status.old) return;
    const max = eloHp(eloStatCurrent(status)).max;
    const time = status.hp === null ? max : Math.min(status.hp, max);
    const fresh = target.dataset.full ? max
      : integerIn(time + (Number.parseInt(target.dataset.delta, 10) || 0), 0, max, time);
    if (fresh === time) return;
    await this.actor.setFlag(MODULE, "elflines", { hp: fresh >= max ? null : fresh });
    this.render();
  },

  /**
   * Death in ELO: you go back to the last camp and pay the 2000 gp tax.
   * Whoever does not have it gets Revive Sickness — MOVE at 1 — until they
   * pay. Hit points come back full: you are reborn.
   */
  async _onEloDeath() {
    if (!this.canWrite) return;
    const status = statusElflines(this.actor);
    if (!status || status.old) return;
    const ok = await Agent._askConfirm(
      game.i18n.localize("CPRX.EloDeath"),
      game.i18n.format("CPRX.EloDeathConfirm", { tax: ELO_TAX_DEATH, field: status.field }));
    if (!ok) return;
    const canPay = status.gold >= ELO_TAX_DEATH;
    await this.actor.setFlag(MODULE, "elflines", {
      hp: null,
      gold: canPay ? status.gold - ELO_TAX_DEATH : status.gold,
      sickness: canPay ? status.sickness : true
    });
    ui.notifications.info(game.i18n.format(canPay ? "CPRX.EloDeathPaid" : "CPRX.EloDeathSickness",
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

  /** The gp that come in and go out by hand: loot, reward, a PK's share. */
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

  /** «Paying to Win»: one eurodollar, a hundred gp, whenever you like. */
  async _onEloBuyGp(event, target) {
    if (!this.canWrite) return;
    const status = statusElflines(this.actor);
    const eb = Number.parseInt(target.dataset.eb, 10);
    if (!status || status.old || !ELO_PARCELS_GP.includes(eb)) return;
    const reason = game.i18n.format("CPRX.EloReasonGp", { gp: eb * ELO_GP_FOR_EB });
    if (!(await this._spendEb(eb, reason))) return;
    const after = statusElflines(this.actor);
    await this.actor.setFlag(MODULE, "elflines", { gold: after.gold + eb * ELO_GP_FOR_EB });
    this.render();
  },

  /** The armory: bought with the game's gp, not with eurodollars. */
  async _onEloBuy(event, target) {
    if (!this.canWrite) return;
    const status = statusElflines(this.actor);
    const entry = ELO_ARMORY.find(v => v.key === target.dataset.key);
    if (!status || status.old || !entry) return;
    const lot = entry.lot ?? 1;
    const cost = entry.price * lot;
    if (status.gold < cost) {
      ui.notifications.warn(game.i18n.format("CPRX.EloGoldNotEnough", { gp: cost }));
      return;
    }
    await this.actor.setFlag(MODULE, "elflines", {
      gold: status.gold - cost,
      backpack: { ...status.backpack, [entry.key]: status.backpack[entry.key] + lot }
    });
    this.render();
  },

  /** Removing from the backpack: an arrow shot, a herb eaten, a weapon lost. Gives no gp back. */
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
   * Activating or suspending the subscription. Reactivating it, if the food
   * does not include it, pays the month straight away: that is how you get back to playing.
   */
  async _onEloSubscription() {
    if (!this.canWrite) return;
    const status = statusElflines(this.actor);
    if (!status || status.old) return;
    if (!status.subscription && !eloSubscriptionIncluded(this.actor)) {
      if (!(await this._spendEb(ELO_SUBSCRIPTION, game.i18n.localize("CPRX.EloSubscriptionReason")))) return;
    }
    await this.actor.setFlag(MODULE, "elflines", { subscription: !status.subscription });
    this.render();
  },

  /** Enchanted Stones from the game's shop: 10 eb each, 80 for ten. */
  async _onEloStones(event, target) {
    if (!this.canWrite) return;
    const status = statusElflines(this.actor);
    if (!status || status.old) return;
    const parcel = target.dataset.parcel === "10";
    const howMany = parcel ? ELO_STONES_PARCEL.howMany : 1;
    const price = parcel ? ELO_STONES_PARCEL.price : ELO_STONE_PRICE;
    if (!(await this._spendEb(price, game.i18n.localize("CPRX.EloReasonStones")))) return;
    const after = statusElflines(this.actor);
    await this.actor.setFlag(MODULE, "elflines", { magic: { ...after.magic, stones: after.magic.stones + howMany } });
    this.render();
  },

  /**
   * The Breach stone: whoever damages a Breach's Core gets one, **one a
   * week**. The week is the game calendar's.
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

  /** The first stone: three random spells, and the Magic skill. */
  async _onEloAttune() {
    if (!this.canWrite) return;
    const status = statusElflines(this.actor);
    if (!status || status.old || status.magic.attunement || status.magic.stones < 1) return;
    const spells = eloRollSpells(ELO_SPELLS_KNOWN);
    await this.actor.setFlag(MODULE, "elflines", {
      magic: { ...status.magic, stones: status.magic.stones - 1, attunement: { spells, upgraded: null } }
    });
    this.render();
  },

  _onEloMagicMode(event, target) {
    const mode = target.dataset.mode;
    this.status = { ...this.status, eloMagicMode: this.status.eloMagicMode === mode ? null : mode };
    this.render();
  },

  /**
   * Empowering costs a stone and applies to one spell only: empowering
   * another removes the empowerment from the first. Touching the already
   * empowered one returns it to normal — that too costs a stone.
   */
  async _onEloUpgrade(event, target) {
    if (!this.canWrite) return;
    const status = statusElflines(this.actor);
    const attunement = status?.magic?.attunement;
    const key = target.dataset.key;
    if (!attunement || status.magic.stones < 1 || !attunement.spells.includes(key)) return;
    await this.actor.setFlag(MODULE, "elflines", {
      magic: {
        ...status.magic,
        stones: status.magic.stones - 1,
        attunement: { ...attunement, upgraded: attunement.upgraded === key ? null : key }
      }
    });
    this.status = { ...this.status, eloMagicMode: null };
    this.render();
  },

  async _onEloEvolve(event, target) {
    if (!this.canWrite) return;
    const status = statusElflines(this.actor);
    const attunement = status?.magic?.attunement;
    if (!attunement || status.magic.stones < 1) return;
    const fresh = eloEvolve(attunement, target.dataset.key);
    if (!fresh) return;
    await this.actor.setFlag(MODULE, "elflines", {
      magic: { ...status.magic, stones: status.magic.stones - 1, attunement: fresh }
    });
    this.status = { ...this.status, eloMagicMode: null };
    this.render();
  },

  /** Corruption is taken in combat and purified in a safe zone: the table says so. */
  async _onEloCorrupted() {
    if (!this.canWrite) return;
    const status = statusElflines(this.actor);
    if (!status?.magic?.attunement) return;
    await this.actor.setFlag(MODULE, "elflines", { magic: { ...status.magic, corrupted: !status.magic.corrupted } });
    this.render();
  },
};
