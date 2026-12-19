/**
 * Brainwasher.
 *
 * Metodi della classe `Agent`: si montano sulla classe in
 * `finestra.js` con `mescola()`, quindi `this` e' la finestra come se
 * fossero scritti dentro. `azioni` sono i metodi statici (i gestori di
 * `data-action`), `metodi` quelli dell'istanza.
 */
import {
  APP_PURCHASABLE, MODULE
} from "../common.js";
import {
  timeWorld
} from "../clock.js";
import {
  announce
} from "../traffic.js";
import {
  BRAINWASHER_DAYS, brainwasherTodayDone, statusBrainwasher
} from "../dlc.js";

export const methods = {

  /**
   * Brainwasher: un'ora al giorno per una settimana prima di cominciare la
   * terapia, poi 1d10 — pari, la terapia dura un giorno di meno; dispari,
   * uno di piu'. Il conto e' di giorni **di mondo**: due sessioni nello
   * stesso giorno non contano due volte.
   */
  _contextBrainwasher() {
    const status = statusBrainwasher(this.actor);
    const done = Math.min(BRAINWASHER_DAYS, status.sessions);
    const todayDone = brainwasherTodayDone(this.actor);

    return {
      viewBrainwasher: true,
      bwDays: BRAINWASHER_DAYS,
      bwDone: done,
      bwPercent: Math.round((done / BRAINWASHER_DAYS) * 100),
      bwComplete: done >= BRAINWASHER_DAYS,
      bwTodayDone: todayDone,
      bwOutcome: status.outcome,
      bwFirst: status.outcome === "first",
      bwSessions: Array.from({ length: BRAINWASHER_DAYS }, (_, i) => ({
        number: i + 1,
        done: i < done,
        today: i === done && !todayDone
      }))
    };
  },
};

export const actions = {

  /* --- Brainwasher -------------------------------------------------- */

  /**
   * Una sessione al giorno, e il giorno e' quello del mondo: senza quel
   * controllo si preme sette volte di fila e il ciclo di una settimana si
   * chiude in tre secondi.
   */
  async _onBrainwasherSession() {
    if (!this.canWrite) return;

    if (brainwasherTodayDone(this.actor)) {
      ui.notifications.warn(game.i18n.localize("CPRX.BwAlreadyToday"));
      return;
    }

    const status = statusBrainwasher(this.actor);
    const sessions = Math.min(BRAINWASHER_DAYS, status.sessions + 1);

    await this.actor.setFlag(MODULE, "brainwasher",
      { sessions, last: timeWorld(), outcome: status.outcome });

    await announce(this.actor, "fa-solid fa-head-side-virus",
      APP_PURCHASABLE.brainwasher.name,
      game.i18n.format("CPRX.BwSession", { done: sessions, total: BRAINWASHER_DAYS }));

    this.render();
  },

  /**
   * Il ciclo completo: 1d10. Pari, la terapia dura un giorno di meno;
   * dispari, uno di piu' per via dei «blocchi» prodotti dall'app. E' tutto
   * quello che il manuale dice, e il modulo non tocca la terapia — la
   * gestisce il master, come ogni altra cosa del tempo morto.
   */
  async _onBrainwasherClose() {
    if (!this.canWrite) return;

    const status = statusBrainwasher(this.actor);
    if (status.sessions < BRAINWASHER_DAYS) return;

    const die = await new Roll("1d10").evaluate();
    const even = die.total % 2 === 0;
    const outcome = even ? "first" : "after";

    await this.actor.setFlag(MODULE, "brainwasher",
      { sessions: 0, last: null, outcome });

    await announce(this.actor, "fa-solid fa-head-side-virus",
      APP_PURCHASABLE.brainwasher.name,
      game.i18n.format(even ? "CPRX.BwOutcomeFirst" : "CPRX.BwOutcomeAfter", { die: die.total }),
      [die]);

    this.render();
  },
};
