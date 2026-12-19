/**
 * StreetWire, la reputazione.
 *
 * Metodi della classe `Agent`: si montano sulla classe in
 * `finestra.js` con `mescola()`, quindi `this` e' la finestra come se
 * fossero scritti dentro. `azioni` sono i metodi statici (i gestori di
 * `data-action`), `metodi` quelli dell'istanza.
 */
import {
  LEVELS_REP, levelRep, repPublish, findReputation
} from "../reputation.js";

export const methods = {

  /**
   * StreetWire: il tuo nome sulla strada. Numero, livello, e il registro di
   * come ci sei arrivato.
   *
   * **Non tiene niente.** Il valore e' `system.reputation.value` e il
   * registro e' `system.reputation.transactions`: tutti e due del sistema,
   * tutti e due visibili anche sulla scheda. L'App e' una lente, non un
   * archivio — se il master cambia la REP dalla scheda, qui si vede
   * subito, e viceversa.
   *
   * Il registro si legge **dal fondo**: l'ultima cosa che si dice di te e'
   * quella che conta.
   */
  _contextReputation() {
    const { value, log } = findReputation(this.actor);
    const known = value === null ? null : levelRep(value);

    return {
      viewReputation: true,
      repNote: value !== null,
      repValue: value,
      repLevel: known ? game.i18n.localize(known.label) : "",
      // Quanto lontano arriva il nome: sopra la soglia gira da solo.
      repPublish: repPublish(value),
      repRange: game.i18n.localize(
        repPublish(value) ? "CPRX.RepRangeOpen" : "CPRX.RepRangeClosed"),

      // La scala intera, per far vedere dove sei e quanto manca al gradino
      // dopo. Si legge dal basso, come una tacca di segnale.
      repScale: [...LEVELS_REP].reverse().map(l => ({
        label: game.i18n.localize(l.label),
        from: l.from > -99 ? l.from : 0,
        qui: known === l
      })),

      // Ogni transazione del sistema e' `[frase, motivo]`. La frase e' gia'
      // tradotta da lui: non si tocca, si mostra.
      repLog: [...log].reverse().slice(0, 20).map(v => ({
        text: Array.isArray(v) ? (v[0] ?? "") : String(v ?? ""),
        reason: Array.isArray(v) ? (v[1] ?? "") : ""
      })),
      repHaLog: log.length > 0
    };
  },
};

export const actions = {

};
