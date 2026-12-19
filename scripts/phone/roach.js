/**
 * Roach Race.
 *
 * Metodi della classe `Agent`: si montano sulla classe in
 * `finestra.js` con `mescola()`, quindi `this` e' la finestra come se
 * fossero scritti dentro. `azioni` sono i metodi statici (i gestori di
 * `data-action`), `metodi` quelli dell'istanza.
 */
import {
  MODULE, now
} from "../common.js";
import {
  identity
} from "../character.js";
import {
  ROACH_WAITING, ROACH_TRAGUARDO, countBetsRoach, raceRoachActive,
  racesRoach, phaseRaceRoach, sendRoach, trackRoach, positionsRoach,
  betsRoach, statusRoach, lastRaceRoach
} from "../roach.js";
import {
  appInstalled
} from "../data.js";

export const methods = {

  /**
   * Roach Race: la corsa del tavolo. Quattro facce — nessuna corsa, corsa
   * aperta, gara in corso, ultima corsa arrivata — e tutte si ricavano
   * dall'archivio e dall'ora: non c'e' uno stato da tenere allineato.
   */
  _contextRoach() {
    const ora = now();
    const races = racesRoach();
    const active = raceRoachActive(races, ora);
    const race = active ?? lastRaceRoach(races, ora);
    const phase = race ? phaseRaceRoach(race, ora) : "no";

    // Il timer della finestra legge da qui: conto alla rovescia e corsie.
    this._roach = active ? {
      id: active.id, seed: active.seed, creata: active.creata, start: active.start,
      bets: betsRoach(active, active.bets)
    } : null;
    this._countRacesRoach(races, ora);

    const context = {
      viewRoach: true,
      roachNo: phase === "no",
      roachWaiting: phase === "waiting",
      roachRace: phase === "race",
      roachFinished: phase === "finished",
      roachCanPuntare: phase === "waiting" && this.canWrite
    };

    if (race) {
      const track = trackRoach(race.seed);
      const bets = betsRoach(race, race.bets);
      const mia = bets.find(p => p.actorId === this.actor.id) ?? null;
      const positions = phase === "race" ? positionsRoach(race, ora) : null;
      const spot = new Map(track.arrivals.map((index, k) => [index, k + 1]));

      const accounts = countBetsRoach(race, bets, ora);

      const rows = track.scarafaggi.map((s, i) => ({
        index: i,
        name: s.name,
        color: s.color,
        howMany: accounts[i],
        mine: mia?.roach === i,
        spot: spot.get(i),
        // Una frazione e non una percentuale: il CSS la moltiplica per la
        // pista meno l'insetto, cosi' al traguardo non sborda.
        pos: positions ? (positions[i] / ROACH_TRAGUARDO).toFixed(3) : (phase === "finished" ? 1 : 0)
      }));

      const first = rows[track.arrivals[0]];
      Object.assign(context, {
        roachSeconds: Math.max(0, Math.ceil((race.start - ora) / 1000)),
        roachOpenFrom: race.openFrom?.name || "—",
        roachRows: rows,
        roachPodio: track.arrivals.slice(0, 3).map(i => rows[i]),
        roachArrivals: track.arrivals.map(i => rows[i]),
        roachTot: accounts.reduce((sum, n) => sum + n, 0),
        roachPlayers: bets.length,
        roachHavePuntato: !!mia,
        roachMy: mia ? rows[mia.roach]?.name ?? "" : "",
        roachMySpot: mia ? spot.get(mia.roach) : null,
        roachHaveWon: !!mia && mia.roach === track.arrivals[0],
        roachFirst: first?.name ?? ""
      });
    }

    // Le statistiche e la classifica del tavolo: chi ha l'App e ha corso.
    const status = statusRoach(this.actor);
    const ranking = game.actors
      .filter(a => appInstalled(a).includes("roachrace"))
      .map(a => ({ name: identity(a).handle || a.name, ...statusRoach(a), io: a.id === this.actor.id }))
      .filter(r => r.races > 0)
      .sort((x, y) => (y.won - x.won) || (x.races - y.races))
      .slice(0, 8);

    return Object.assign(context, {
      roachRaces: status.races,
      roachWon: status.won,
      roachRanking: ranking,
      roachHaRanking: ranking.length > 0
    });
  },

  /**
   * Conta le corse finite su cui questo Agent aveva puntato. Le scrive il
   * client di chi gioca, una volta sola per corsa (`contate`), e mai il GM
   * che guarda dentro il telefono di un giocatore: lo conterebbe lui al
   * posto suo, e poi il giocatore non avrebbe piu' niente da contare.
   */
  async _countRacesRoach(races, ora) {
    if (this._roachContando || !this.actor.isOwner) return;
    if (game.user.isGm && this.actor.hasPlayerOwner) return;

    const status = statusRoach(this.actor);
    let { races: total, won, contate } = status;
    let changed = false;
    for (const race of races) {
      if (contate.includes(race.id) || phaseRaceRoach(race, ora) !== "finished") continue;
      const mia = betsRoach(race, race.bets).find(p => p.actorId === this.actor.id);
      if (!mia) continue;
      total += 1;
      if (trackRoach(race.seed).arrivals[0] === mia.roach) won += 1;
      contate = [...contate, race.id].slice(-30);
      changed = true;
    }
    if (!changed) return;

    // Un ridisegno arrivato mentre la scrittura e' in volo conterebbe la
    // stessa corsa una seconda volta.
    this._roachContando = true;
    try {
      await this.actor.setFlag(MODULE, "roachrace", { races: total, won, contate });
    } finally {
      this._roachContando = false;
    }
  },

  /**
   * Il conto alla rovescia e le corsie si muovono scrivendo sul DOM, non
   * ridisegnando: cinque render al secondo rileggerebbero tutto il filo. Si
   * ridisegna una volta sola quando la fase cambia — al via e all'arrivo.
   */
  _startRoach() {
    this._stopRoach();
    const race = this._roach;
    if (!race || this.status.app !== "roachrace") return;

    const phaseStart = phaseRaceRoach(race, now());
    const batti = () => {
      if (!this.rendered || !this.element) return this._stopRoach();
      const ora = now();
      if (phaseRaceRoach(race, ora) !== phaseStart) {
        this._stopRoach();
        this.refresh();
        return;
      }
      if (phaseStart === "waiting") {
        const seconds = String(Math.max(0, Math.ceil((race.start - ora) / 1000)));
        for (const node of this.element.querySelectorAll("[data-roach-account]")) node.textContent = seconds;
        // Intanto la rete punta: i numeri salgono senza ridisegnare.
        const accounts = countBetsRoach(race, race.bets, ora);
        for (const node of this.element.querySelectorAll("[data-roach-howMany]")) {
          node.textContent = String(accounts[Number(node.dataset.roachHowMany)] ?? 0);
        }
        for (const node of this.element.querySelectorAll("[data-roach-tot]")) {
          node.textContent = String(accounts.reduce((sum, n) => sum + n, 0));
        }
        return;
      }
      const positions = positionsRoach(race, ora);
      for (const node of this.element.querySelectorAll("[data-lane]")) {
        const k = Number(node.dataset.lane);
        node.style.setProperty("--roach-pos", ((positions[k] ?? 0) / ROACH_TRAGUARDO).toFixed(3));
      }
    };
    batti();
    this._timerRoach = window.setInterval(batti, 200);
  },

  _stopRoach() {
    window.clearInterval(this._timerRoach);
    this._timerRoach = null;
  },
};

export const actions = {

  /* --- Roach Race --------------------------------------------------- */

  /**
   * Apre una corsa. Se ce n'e' gia' una aperta non se ne apre una seconda:
   * le puntate si dividerebbero su due piste e nessuna delle due avrebbe
   * senso.
   */
  async _onRoachOpen() {
    if (!this.canWrite) return;
    const ora = now();
    if (raceRoachActive(racesRoach(), ora)) return this.refresh();

    await sendRoach({
      fromActor: this.actor.id,
      fromName: identity(this.actor).handle,
      race: {
        id: foundry.utils.randomID(),
        seed: foundry.utils.randomID(),
        creata: ora,
        start: ora + ROACH_WAITING,
        openFrom: { name: identity(this.actor).handle, actorId: this.actor.id }
      }
    });
  },

  /** Punta su uno scarafaggio. Si puo' cambiare idea fino al via. */
  async _onRoachBet(event, target) {
    if (!this.canWrite) return;
    const ora = now();
    const race = raceRoachActive(racesRoach(), ora);
    if (!race || phaseRaceRoach(race, ora) !== "waiting") {
      ui.notifications.warn(game.i18n.localize("CPRX.RoachClosed"));
      return this.refresh();
    }

    const index = Number(target.dataset.index);
    if (!Number.isInteger(index) || !trackRoach(race.seed).scarafaggi[index]) return;

    await sendRoach({
      fromActor: this.actor.id,
      fromName: identity(this.actor).handle,
      puntata: {
        idRace: race.id,
        actorId: this.actor.id,
        name: identity(this.actor).handle,
        roach: index,
        when: ora
      }
    });
  },
};
