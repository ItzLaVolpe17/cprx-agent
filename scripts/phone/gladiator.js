/**
 * Digital Gladiator, and the Agent burnt by a lost duel.
 *
 * Methods of the `Agent` class: they are mounted on the class in
 * `phone.js` with `mix()`, so `this` is the window as if they
 * were written inside it. `actions` are the static methods (the
 * `data-action` handlers), `methods` the instance ones.
 */
import {
  APP_PURCHASABLE, MODULE, TYPE, now, pay, findEddies
} from "../common.js";
import {
  nameForNumber, numberOf
} from "../network.js";
import {
  markMovement
} from "../bank.js";
import {
  labelHidden
} from "../hiding.js";
import {
  dayOf, moment, timeWorld
} from "../clock.js";
import {
  announce, send
} from "../traffic.js";
import {
  challengeOpen
} from "../calls.js";
import {
  hasAgentInternal
} from "../item.js";
import {
  arenaBalance, arenaHistory, gladiatorOf, resolveDuel, sheetArena
} from "../arena.js";
import {
  appInstalled, appOwned
} from "../data.js";
import {
  Agent
} from "../phone.js";

export const methods = {

  _contextDestroyed() {
    return {
      viewDestroyed: true,
      appCurrent: "broken",
      dock: null,
      priceAgent: game.settings.get(MODULE, "priceAgent"),
      eddies: findEddies(this.actor).value,
      canRepair: game.user.isGM
        || (this.canWrite && (findEddies(this.actor).value ?? 0) >= game.settings.get(MODULE, "priceAgent"))
    };
  },

  _contextGladiator() {
    const challenge = challengeOpen(this.actor);
    const glad = gladiatorOf(this.actor);
    const balance = arenaBalance(this.actor);

    // Gladiator candidates: the actors I own, minus myself — the
    // gladiator is a separate sheet, not the character who pilots it.
    const candidates = game.actors
      .filter(a => a.isOwner && a.id !== this.actor.id)
      .map(a => ({ id: a.id, name: a.name, chosen: a.id === glad?.id }))
      .sort((a, b) => a.name.localeCompare(b.name));

    return {
      viewGladiator: true,
      // Three steps: your gladiator, whom you challenge, how. The second uses the
      // same contacts picker as money.
      glChoose: !glad || !!this.status.glChange,
      transfer: glad ? this._contextTransfer("send") : null,
      dialled: this.status.dialled ?? "",
      stake: this.status.stake ?? "",
      agentInternal: hasAgentInternal(this.actor),

      /* --- the gladiator's sheet --- */
      gladiator: glad ? {
        id: glad.id,
        name: glad.name,
        image: glad.img,
        ...sheetArena(glad),
        actor: undefined
      } : null,
      candidates,
      hasCandidates: candidates.length > 0,

      /* --- ranking ------ */
      balance,
      hasHistory: balance.duels > 0,
      history: [...arenaHistory(this.actor)].reverse().slice(0, 6).map(v => ({
        ...v,
        labelMode: game.i18n.localize(
          v.mode === "friendly" ? "CPRX.ArenaFriendly" : "CPRX.ArenaRanked"),
        when: dayOf(moment(v))
      })),

      challenge: challenge ? {
        ...challenge,
        name: this._nameOther(challenge, challenge.inIncoming),
        friendly: challenge.mode === "friendly",
        labelMode: game.i18n.localize(
          challenge.mode === "friendly" ? "CPRX.ArenaFriendly" : "CPRX.ArenaRanked")
      } : null
    };
  },

  /** The name of an entry's other end, hidden if they hid their number. */
  _nameOther(entry, inIncoming) {
    const number = inIncoming ? entry.from : entry.to;
    if (this._hidden(number, inIncoming && !!entry.anonymous)) return labelHidden();
    return nameForNumber(this.actor, number) || (inIncoming ? entry.fromName : entry.toName) || number;
  },

  /** One ranking row per side, on each one's sheet. */
  async _markArena(outcome, friendly) {
    const winsMy = outcome.winner === gladiatorOf(this.actor);
    const entry = {
      id: foundry.utils.randomID(),
      when: now(), world: timeWorld(),
      mode: friendly ? "friendly" : "ranked",
      opponent: (winsMy ? outcome.loser : outcome.winner).name,
      won: winsMy,
      round: outcome.round
    };

    const history = [...arenaHistory(this.actor), entry].slice(-40);
    try {
      await this.actor.setFlag(MODULE, "arena", history);
    } catch (error) {
      console.warn("cprx-agent | ranking not writable:", error);
    }
  },
};

export const actions = {

  /* ---------------------------------------------------------------- */
  /* Agent burnt                                                    */
  /* ---------------------------------------------------------------- */

  async _onRepairAgent() {
    const price = game.settings.get(MODULE, "priceAgent");

    // The GM fixes the Agent for free; the player buys a new one.
    if (!game.user.isGM) {
      if (!this.canWrite) return;

      const eddies = findEddies(this.actor);
      if (eddies.value === null || eddies.value < price) {
        ui.notifications.warn(game.i18n.localize("CPRX.MoneyInsufficient"));
        return;
      }

      const confirm = await Agent._askConfirm(
        game.i18n.localize("CPRX.ReplaceAgent"),
        game.i18n.format("CPRX.ReplaceAgentText", { price, leftover: eddies.value - price })
      );
      if (!confirm) return;

      const reason = game.i18n.localize("CPRX.ReplaceAgent");
      if (!(await pay(this.actor, price, reason))) {
        ui.notifications.error(game.i18n.localize("CPRX.EddiesNotWritable"));
        return;
      }
      if (price > 0) {
        await markMovement(this.actor, {
          id: foundry.utils.randomID(),
          when: now(), world: timeWorld(),
          amount: -price,
          reason,
          counterpart: game.i18n.localize("CPRX.AppShop")
        });
      }
    }

    await this.actor.unsetFlag(MODULE, "agentDestroyed");
    // The Apps stay owned: a new Agent downloads them all again.
    await this.actor.setFlag(MODULE, "appInstalled", appOwned(this.actor));
    this._go(null);
  },

  /* ---------------------------------------------------------------- */
  /* Digital Gladiator                                                 */
  /* ---------------------------------------------------------------- */

  async _onChallenge(event, target) {
    const typed = this.element.querySelector('[name="dialled"]')?.value;
    const number = target.dataset.number || this.status.target || typed || this.status.dialled || "";
    if (!number) {
      ui.notifications.warn(game.i18n.localize("CPRX.ArenaChooseWho"));
      return;
    }
    const route = await this._route(number);
    if (!route) return;

    if (!appInstalled(route.actorOther).includes("gladiator")) {
      ui.notifications.warn(game.i18n.format("CPRX.AppMissingElsewhere", {
        name: route.actorOther.name, app: APP_PURCHASABLE.gladiator.name
      }));
      return;
    }

    // Without a gladiator you do not enter the arena: the duel is between two Grade 4
    // Solos, not between two Agents.
    if (!gladiatorOf(this.actor)) {
      ui.notifications.warn(game.i18n.localize("CPRX.GladiatorMissing"));
      return;
    }

    const friendly = target.dataset.mode === "friendly";
    const stake = friendly
      ? (this.element.querySelector('[name="stake"]')?.value ?? "").trim()
      : "";

    await send({
      type: TYPE.CHALLENGE,
      status: "invite",
      idChallenge: foundry.utils.randomID(),
      mode: friendly ? "friendly" : "ranked",
      stake,
      from: route.mine,
      to: route.other,
      fromActor: this.actor,
      toActor: route.actorOther
    });

    this.status.dialled = "";
    this.render();
  },

  /**
   * The duel is rolled by the client of whoever accepts. The loser is not
   * touched from here: the outcome message carries their id, and one of
   * their owners will apply the consequences.
   */
  async _onAcceptChallenge() {
    const challenge = challengeOpen(this.actor);
    if (!challenge?.inIncoming) return;

    const challenger = game.actors.get(challenge.fromActor);
    if (!challenger) {
      ui.notifications.warn(game.i18n.localize("CPRX.ChallengerGone"));
      return;
    }

    const myNumber = gladiatorOf(this.actor);
    if (!myNumber) {
      ui.notifications.warn(game.i18n.localize("CPRX.GladiatorMissing"));
      return;
    }

    // Gladiators go into the arena, not their owners. If the
    // challenger no longer has one linked, they fight themselves.
    const theirs = gladiatorOf(challenger) ?? challenger;
    const friendly = challenge.mode === "friendly";

    const outcome = await resolveDuel(theirs, myNumber, {
      damage: game.settings.get(MODULE, "damageArena") || "2d6"
    });

    // The winner among the gladiators says who won among the owners.
    const winsChallenger = outcome.winner === theirs;
    const loser = winsChallenger ? this.actor : challenger;

    // A duel with mechanical consequences is a table matter, not
    // private correspondence: the result goes in the clear, in chat.
    await announce(this.actor, APP_PURCHASABLE.gladiator.icon,
      `${APP_PURCHASABLE.gladiator.name} — ${game.i18n.localize(
        friendly ? "CPRX.ArenaFriendly" : "CPRX.ArenaRanked")}`,
      [outcome.summary, ...outcome.report].join("\n"));

    await this._markArena(outcome, friendly);

    // The answer closes the challenge on both sheets: without it the
    // invitation stayed open for ten minutes, and the same duel could be
    // accepted again. It also carries the result, because the challenger's
    // record sits on a sheet this client may not write (`markDuel()`).
    await send({
      type: TYPE.CHALLENGE,
      status: "accepted",
      idChallenge: challenge.idChallenge,
      duel: { won: winsChallenger, round: outcome.round, opponent: myNumber.name },
      from: challenge.to,
      to: challenge.from,
      fromActor: this.actor,
      toActor: challenger
    });

    if (friendly) {
      // A friendly burns nothing. The stake stays an agreement between the
      // two: the GM applies it, the App moves neither money nor items.
      if (challenge.stake) {
        await announce(this.actor, APP_PURCHASABLE.gladiator.icon,
          game.i18n.localize("CPRX.ArenaStake"),
          game.i18n.format("CPRX.ArenaStakeText", {
            winner: (winsChallenger ? challenger : this.actor).name,
            stake: challenge.stake
          }));
      }
      this.render();
      return;
    }

    // This one instead is a service envelope: it tells whoever lost to
    // burn their Agent, and vanishes once delivered.
    await send({
      type: TYPE.OUTCOME,
      idChallenge: challenge.idChallenge,
      loser: loser.id,
      from: challenge.to,
      to: challenge.from,
      fromActor: this.actor,
      toActor: challenger
    });
    this.render();
  },

  /** Links the gladiator's sheet, or unlinks it by picking the empty option. */
  async _onGladiatorChoose() {
    if (!this.canWrite) return;
    const id = this.element.querySelector('[name="gladiator"]')?.value ?? "";
    if (id) await this.actor.setFlag(MODULE, "gladiator", id);
    else await this.actor.unsetFlag(MODULE, "gladiator");
    this.status = { ...this.status, glChange: false };
    this.render();
  },

  /** Arena, «your gladiator» step: reopens the dropdown to change it. */
  _onGladiatorChange() {
    this.status = { ...this.status, glChange: !this.status.glChange };
    this.render();
  },

  /** The real sheet opens in the system's sheet, not in here. */
  _onGladiatorOpen() {
    gladiatorOf(this.actor)?.sheet?.render(true);
  },

  async _onDeclineChallenge() {
    const challenge = challengeOpen(this.actor);
    if (!challenge) return;

    const other = game.actors.get(challenge.inIncoming ? challenge.fromActor : challenge.toActor);
    await send({
      type: TYPE.CHALLENGE,
      status: "declined",
      idChallenge: challenge.idChallenge,
      from: numberOf(this.actor),
      to: challenge.inIncoming ? challenge.from : challenge.to,
      fromActor: this.actor,
      toActor: other
    });
    this.render();
  },
};
