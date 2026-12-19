/**
 * Digital Gladiator, e l'Agent bruciato da un duello perso.
 *
 * Metodi della classe `Agent`: si montano sulla classe in
 * `finestra.js` con `mescola()`, quindi `this` e' la finestra come se
 * fossero scritti dentro. `azioni` sono i metodi statici (i gestori di
 * `data-action`), `metodi` quelli dell'istanza.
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
  haAgentInternal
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
      canRiparare: game.user.isGm
        || (this.canWrite && (findEddies(this.actor).value ?? 0) >= game.settings.get(MODULE, "priceAgent"))
    };
  },

  _contextGladiator() {
    const challenge = challengeOpen(this.actor);
    const glad = gladiatorOf(this.actor);
    const balance = arenaBalance(this.actor);

    // Candidati a gladiatore: gli attori che possiedo, meno me stesso — il
    // gladiatore e' una scheda a parte, non il personaggio che lo pilota.
    const candidates = game.actors
      .filter(a => a.isOwner && a.id !== this.actor.id)
      .map(a => ({ id: a.id, name: a.name, chosen: a.id === glad?.id }))
      .sort((a, b) => a.name.localeCompare(b.name));

    return {
      viewGladiator: true,
      // Tre passi: il tuo gladiatore, chi sfidi, come. Il secondo usa la
      // stessa scelta dalla rubrica dei soldi.
      glChoose: !glad || !!this.status.glChange,
      transfer: glad ? this._contextTransfer("send") : null,
      composto: this.status.composto ?? "",
      stake: this.status.stake ?? "",
      agentInternal: haAgentInternal(this.actor),

      /* --- la scheda del gladiatore --- */
      gladiator: glad ? {
        id: glad.id,
        name: glad.name,
        image: glad.img,
        ...sheetArena(glad),
        actor: undefined
      } : null,
      candidates,
      haCandidates: candidates.length > 0,

      /* --- classifica --- */
      balance,
      haHistory: balance.duels > 0,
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

  /** Il nome dell'altro capo di una voce, coperto se ha nascosto il numero. */
  _nameOther(entry, inIncoming) {
    const number = inIncoming ? entry.from : entry.to;
    if (this._hidden(number, inIncoming && !!entry.anonymous)) return labelHidden();
    return nameForNumber(this.actor, number) || (inIncoming ? entry.fromName : entry.toName) || number;
  },

  /** Una riga di classifica per parte, sulla scheda di ciascuno. */
  async _markArena(outcome, friendly) {
    const winsMy = outcome.winner === gladiatorOf(this.actor);
    const entry = {
      id: foundry.utils.randomID(),
      when: now(), world: timeWorld(),
      mode: friendly ? "friendly" : "ranked",
      avversario: (winsMy ? outcome.loser : outcome.winner).name,
      won: winsMy,
      round: outcome.round
    };

    const storia = [...arenaHistory(this.actor), entry].slice(-40);
    try {
      await this.actor.setFlag(MODULE, "arena", storia);
    } catch (error) {
      console.warn("cprx-agent | classifica non scrivibile:", error);
    }
  },
};

export const actions = {

  /* ---------------------------------------------------------------- */
  /* Agent bruciato                                                    */
  /* ---------------------------------------------------------------- */

  async _onRepairAgent() {
    const price = game.settings.get(MODULE, "priceAgent");

    // Il GM rimette in piedi l'Agent gratis; il giocatore ne compra uno nuovo.
    if (!game.user.isGm) {
      if (!this.canWrite) return;

      const eddies = findEddies(this.actor);
      if (eddies.value === null || eddies.value < price) {
        ui.notifications.warn(game.i18n.localize("CPRX.MoneyInsufficient"));
        return;
      }

      const confirm = await Agent._askConfirm(
        game.i18n.localize("CPRX.ReplaceAgent"),
        game.i18n.format("CPRX.ReplaceAgentText", { price, residuo: eddies.value - price })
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
    // Le App restano di proprieta': un Agent nuovo se le riscarica tutte.
    await this.actor.setFlag(MODULE, "appInstalled", appOwned(this.actor));
    this._vai(null);
  },

  /* ---------------------------------------------------------------- */
  /* Digital Gladiator                                                 */
  /* ---------------------------------------------------------------- */

  async _onChallenge(event, target) {
    const digitato = this.element.querySelector('[name="composto"]')?.value;
    const number = target.dataset.number || this.status.target || digitato || this.status.composto || "";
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

    // Senza gladiatore non si scende in arena: il duello e' fra due Solitari
    // di Grado 4, non fra due Agent.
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

    this.status.composto = "";
    this.render();
  },

  /**
   * Il duello lo tira il client di chi accetta. Il perdente non viene toccato
   * da qui: il messaggio di esito porta il suo id, e sara' un suo proprietario
   * ad applicarsi le conseguenze.
   */
  async _onAcceptChallenge() {
    const challenge = challengeOpen(this.actor);
    if (!challenge?.inIncoming) return;

    const challenger = game.actors.get(challenge.fromActor);
    if (!challenger) {
      ui.notifications.warn(game.i18n.localize("CPRX.ChallengerGone"));
      return;
    }

    const mio = gladiatorOf(this.actor);
    if (!mio) {
      ui.notifications.warn(game.i18n.localize("CPRX.GladiatorMissing"));
      return;
    }

    // In arena scendono i gladiatori, non i loro proprietari. Se lo
    // sfidante non ne ha piu' uno collegato, combatte lui.
    const suo = gladiatorOf(challenger) ?? challenger;
    const friendly = challenge.mode === "friendly";

    const outcome = await resolveDuel(suo, mio, {
      damage: game.settings.get(MODULE, "damageArena") || "2d6"
    });

    // Il vincitore fra i gladiatori dice chi ha vinto fra i proprietari.
    const winsChallenger = outcome.winner === suo;
    const loser = winsChallenger ? this.actor : challenger;

    // Un duello con conseguenze meccaniche e' un fatto del tavolo, non
    // corrispondenza privata: il risultato va in chiaro, in chat.
    await announce(this.actor, APP_PURCHASABLE.gladiator.icon,
      `${APP_PURCHASABLE.gladiator.name} — ${game.i18n.localize(
        friendly ? "CPRX.ArenaFriendly" : "CPRX.ArenaRanked")}`,
      [outcome.summary, ...outcome.report].join("\n"));

    await this._markArena(outcome, friendly);

    if (friendly) {
      // Un'amichevole non brucia niente. La posta resta un accordo fra i
      // due: la applica il master, l'App non muove soldi ne' oggetti.
      if (challenge.stake) {
        await announce(this.actor, APP_PURCHASABLE.gladiator.icon,
          game.i18n.localize("CPRX.ArenaMail"),
          game.i18n.format("CPRX.ArenaMailText", {
            winner: (winsChallenger ? challenger : this.actor).name,
            stake: challenge.stake
          }));
      }
      this.render();
      return;
    }

    // Questa invece e' una busta di servizio: dice a chi ha perso di
    // bruciarsi l'Agent, e sparisce appena consegnata.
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

  /** Collega la scheda del gladiatore, o la stacca scegliendo il vuoto. */
  async _onGladiatorChoose() {
    if (!this.canWrite) return;
    const id = this.element.querySelector('[name="gladiator"]')?.value ?? "";
    if (id) await this.actor.setFlag(MODULE, "gladiator", id);
    else await this.actor.unsetFlag(MODULE, "gladiator");
    this.status = { ...this.status, glChange: false };
    this.render();
  },

  /** Arena, passo «il tuo gladiatore»: riapre la tendina per cambiarlo. */
  _onGladiatorChange() {
    this.status = { ...this.status, glChange: !this.status.glChange };
    this.render();
  },

  /** La scheda vera si apre nel foglio del sistema, non qui dentro. */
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
