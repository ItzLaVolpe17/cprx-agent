/**
 * Roach Race.
 *
 * Methods of the `Agent` class: they are mounted on the class in
 * `phone.js` with `mix()`, so `this` is the window as if they
 * were written inside it. `actions` are the static methods (the
 * `data-action` handlers), `methods` the instance ones.
 */
import {
  MODULE, now
} from "../common.js";
import {
  identity
} from "../character.js";
import {
  ROACH_WAITING, ROACH_FINISH, countBetsRoach, raceRoachActive,
  racesRoach, phaseRaceRoach, sendRoach, trackRoach, positionsRoach,
  betsRoach, statusRoach, lastRaceRoach
} from "../roach.js";
import {
  appInstalled
} from "../data.js";

export const methods = {

  /**
   * Roach Race: the table's race. Four faces — no race, race
   * open, race running, last race finished — and all are derived
   * from the archive and the time: there is no state to keep in step.
   */
  _contextRoach() {
    const time = now();
    const races = racesRoach();
    const active = raceRoachActive(races, time);
    const race = active ?? lastRaceRoach(races, time);
    const phase = race ? phaseRaceRoach(race, time) : "no";

    // The window's timer reads from here: countdown and lanes.
    this._roach = active ? {
      id: active.id, seed: active.seed, created: active.created, start: active.start,
      bets: betsRoach(active, active.bets)
    } : null;
    this._countRacesRoach(races, time);

    const context = {
      viewRoach: true,
      roachNo: phase === "no",
      roachWaiting: phase === "waiting",
      roachRace: phase === "race",
      roachFinished: phase === "finished",
      roachCanBet: phase === "waiting" && this.canWrite
    };

    if (race) {
      const track = trackRoach(race.seed);
      const bets = betsRoach(race, race.bets);
      const myBet = bets.find(p => p.actorId === this.actor.id) ?? null;
      const positions = phase === "race" ? positionsRoach(race, time) : null;
      const spot = new Map(track.arrivals.map((index, k) => [index, k + 1]));

      const accounts = countBetsRoach(race, bets, time);

      const rows = track.scarafaggi.map((s, i) => ({
        index: i,
        name: s.name,
        color: s.color,
        howMany: accounts[i],
        mine: myBet?.roach === i,
        spot: spot.get(i),
        // A fraction and not a percentage: the CSS multiplies it by the
        // track minus the bug, so at the finish line it does not overflow.
        pos: positions ? (positions[i] / ROACH_FINISH).toFixed(3) : (phase === "finished" ? 1 : 0)
      }));

      const first = rows[track.arrivals[0]];
      Object.assign(context, {
        roachSeconds: Math.max(0, Math.ceil((race.start - time) / 1000)),
        roachOpenFrom: race.openFrom?.name || "—",
        roachRows: rows,
        roachPodium: track.arrivals.slice(0, 3).map(i => rows[i]),
        roachArrivals: track.arrivals.map(i => rows[i]),
        roachTot: accounts.reduce((sum, n) => sum + n, 0),
        roachPlayers: bets.length,
        roachHaveBetOn: !!myBet,
        roachMy: myBet ? rows[myBet.roach]?.name ?? "" : "",
        roachMySpot: myBet ? spot.get(myBet.roach) : null,
        roachHaveWon: !!myBet && myBet.roach === track.arrivals[0],
        roachFirst: first?.name ?? ""
      });
    }

    // The stats and the table's ranking: whoever has the App and has raced.
    const status = statusRoach(this.actor);
    const ranking = game.actors
      .filter(a => appInstalled(a).includes("roachrace"))
      .map(a => ({ name: identity(a).handle || a.name, ...statusRoach(a), me: a.id === this.actor.id }))
      .filter(r => r.races > 0)
      .sort((x, y) => (y.won - x.won) || (x.races - y.races))
      .slice(0, 8);

    return Object.assign(context, {
      roachRaces: status.races,
      roachWon: status.won,
      roachRanking: ranking,
      roachHasRanking: ranking.length > 0
    });
  },

  /**
   * Counts the finished races this Agent had bet on. They are written by the
   * client of whoever plays, only once per race (`counted`), and never by the GM
   * looking inside a player's phone: the GM would count it in the player's
   * place, and then the player would have nothing left to count.
   */
  async _countRacesRoach(races, time) {
    if (this._roachCounting || !this.actor.isOwner) return;
    if (game.user.isGM && this.actor.hasPlayerOwner) return;

    const status = statusRoach(this.actor);
    let { races: total, won, counted } = status;
    let changed = false;
    for (const race of races) {
      if (counted.includes(race.id) || phaseRaceRoach(race, time) !== "finished") continue;
      const myBet = betsRoach(race, race.bets).find(p => p.actorId === this.actor.id);
      if (!myBet) continue;
      total += 1;
      if (trackRoach(race.seed).arrivals[0] === myBet.roach) won += 1;
      counted = [...counted, race.id].slice(-30);
      changed = true;
    }
    if (!changed) return;

    // A redraw arriving while the write is in flight would count the
    // same race a second time.
    this._roachCounting = true;
    try {
      await this.actor.setFlag(MODULE, "roachrace", { races: total, won, counted });
    } finally {
      this._roachCounting = false;
    }
  },

  /**
   * The countdown and the lanes move by writing to the DOM, not by
   * redrawing: five renders a second would reread the whole thread. It
   * redraws only once when the phase changes — at the start and at the finish.
   */
  _startRoach() {
    this._stopRoach();
    const race = this._roach;
    if (!race || this.status.app !== "roachrace") return;

    const phaseStart = phaseRaceRoach(race, now());
    const beat = () => {
      if (!this.rendered || !this.element) return this._stopRoach();
      const time = now();
      if (phaseRaceRoach(race, time) !== phaseStart) {
        this._stopRoach();
        this.refresh();
        return;
      }
      if (phaseStart === "waiting") {
        const seconds = String(Math.max(0, Math.ceil((race.start - time) / 1000)));
        for (const node of this.element.querySelectorAll("[data-roach-account]")) node.textContent = seconds;
        // Meanwhile the network bets: the numbers rise without redrawing.
        const accounts = countBetsRoach(race, race.bets, time);
        for (const node of this.element.querySelectorAll("[data-roach-how-many]")) {
          node.textContent = String(accounts[Number(node.dataset.roachHowMany)] ?? 0);
        }
        for (const node of this.element.querySelectorAll("[data-roach-tot]")) {
          node.textContent = String(accounts.reduce((sum, n) => sum + n, 0));
        }
        return;
      }
      const positions = positionsRoach(race, time);
      for (const node of this.element.querySelectorAll("[data-lane]")) {
        const k = Number(node.dataset.lane);
        node.style.setProperty("--roach-pos", ((positions[k] ?? 0) / ROACH_FINISH).toFixed(3));
      }
    };
    beat();
    this._timerRoach = window.setInterval(beat, 200);
  },

  _stopRoach() {
    window.clearInterval(this._timerRoach);
    this._timerRoach = null;
  },
};

export const actions = {

  /* --- Roach Race --------------------------------------------------- */

  /**
   * Opens a race. If one is already open a second is not opened:
   * the bets would be split over two tracks and neither would
   * make sense.
   */
  async _onRoachOpen() {
    if (!this.canWrite) return;
    const time = now();
    if (raceRoachActive(racesRoach(), time)) return this.refresh();

    await sendRoach({
      fromActor: this.actor.id,
      fromName: identity(this.actor).handle,
      race: {
        id: foundry.utils.randomID(),
        seed: foundry.utils.randomID(),
        created: time,
        start: time + ROACH_WAITING,
        openFrom: { name: identity(this.actor).handle, actorId: this.actor.id }
      }
    });
  },

  /** Bets on a roach. You can change your mind until the start. */
  async _onRoachBet(event, target) {
    if (!this.canWrite) return;
    const time = now();
    const race = raceRoachActive(racesRoach(), time);
    if (!race || phaseRaceRoach(race, time) !== "waiting") {
      ui.notifications.warn(game.i18n.localize("CPRX.RoachClosed"));
      return this.refresh();
    }

    const index = Number(target.dataset.index);
    if (!Number.isInteger(index) || !trackRoach(race.seed).scarafaggi[index]) return;

    await sendRoach({
      fromActor: this.actor.id,
      fromName: identity(this.actor).handle,
      bet: {
        idRace: race.id,
        actorId: this.actor.id,
        name: identity(this.actor).handle,
        roach: index,
        when: time
      }
    });
  },
};
