/**
 * Brainwasher.
 *
 * Metodi della classe `Agent`: si montano sulla classe in
 * `finestra.js` con `mescola()`, quindi `this` e' la finestra come se
 * fossero scritti dentro. `azioni` sono i metodi statici (i gestori di
 * `data-action`), `metodi` quelli dell'istanza.
 */
import {
  APP_ACQUISTABILI, MODULO
} from "../common.js";
import {
  oraMondo
} from "../clock.js";
import {
  annuncia
} from "../traffic.js";
import {
  BRAINWASHER_GIORNI, brainwasherOggiFatta, statoBrainwasher
} from "../dlc.js";

export const metodi = {

  /**
   * Brainwasher: un'ora al giorno per una settimana prima di cominciare la
   * terapia, poi 1d10 — pari, la terapia dura un giorno di meno; dispari,
   * uno di piu'. Il conto e' di giorni **di mondo**: due sessioni nello
   * stesso giorno non contano due volte.
   */
  _contestoBrainwasher() {
    const stato = statoBrainwasher(this.attore);
    const fatte = Math.min(BRAINWASHER_GIORNI, stato.sessioni);
    const oggiFatta = brainwasherOggiFatta(this.attore);

    return {
      vistaBrainwasher: true,
      bwGiorni: BRAINWASHER_GIORNI,
      bwFatte: fatte,
      bwPercento: Math.round((fatte / BRAINWASHER_GIORNI) * 100),
      bwCompleto: fatte >= BRAINWASHER_GIORNI,
      bwOggiFatta: oggiFatta,
      bwEsito: stato.esito,
      bwPrima: stato.esito === "prima",
      bwSessioni: Array.from({ length: BRAINWASHER_GIORNI }, (_, i) => ({
        numero: i + 1,
        fatta: i < fatte,
        oggi: i === fatte && !oggiFatta
      }))
    };
  },
};

export const azioni = {

  /* --- Brainwasher -------------------------------------------------- */

  /**
   * Una sessione al giorno, e il giorno e' quello del mondo: senza quel
   * controllo si preme sette volte di fila e il ciclo di una settimana si
   * chiude in tre secondi.
   */
  async _onBrainwasherSessione() {
    if (!this.puoScrivere) return;

    if (brainwasherOggiFatta(this.attore)) {
      ui.notifications.warn(game.i18n.localize("CPRX.BwAlreadyToday"));
      return;
    }

    const stato = statoBrainwasher(this.attore);
    const sessioni = Math.min(BRAINWASHER_GIORNI, stato.sessioni + 1);

    await this.attore.setFlag(MODULO, "brainwasher",
      { sessioni, ultima: oraMondo(), esito: stato.esito });

    await annuncia(this.attore, "fa-solid fa-head-side-virus",
      APP_ACQUISTABILI.brainwasher.nome,
      game.i18n.format("CPRX.BwSession", { fatte: sessioni, totale: BRAINWASHER_GIORNI }));

    this.render();
  },

  /**
   * Il ciclo completo: 1d10. Pari, la terapia dura un giorno di meno;
   * dispari, uno di piu' per via dei «blocchi» prodotti dall'app. E' tutto
   * quello che il manuale dice, e il modulo non tocca la terapia — la
   * gestisce il master, come ogni altra cosa del tempo morto.
   */
  async _onBrainwasherChiudi() {
    if (!this.puoScrivere) return;

    const stato = statoBrainwasher(this.attore);
    if (stato.sessioni < BRAINWASHER_GIORNI) return;

    const dado = await new Roll("1d10").evaluate();
    const pari = dado.total % 2 === 0;
    const esito = pari ? "prima" : "dopo";

    await this.attore.setFlag(MODULO, "brainwasher",
      { sessioni: 0, ultima: null, esito });

    await annuncia(this.attore, "fa-solid fa-head-side-virus",
      APP_ACQUISTABILI.brainwasher.nome,
      game.i18n.format(pari ? "CPRX.BwOutcomeFirst" : "CPRX.BwOutcomeAfter", { dado: dado.total }),
      [dado]);

    this.render();
  },
};
