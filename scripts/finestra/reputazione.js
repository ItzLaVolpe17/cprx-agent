/**
 * StreetWire, la reputazione.
 *
 * Metodi della classe `Agent`: si montano sulla classe in
 * `finestra.js` con `mescola()`, quindi `this` e' la finestra come se
 * fossero scritti dentro. `azioni` sono i metodi statici (i gestori di
 * `data-action`), `metodi` quelli dell'istanza.
 */
import {
  LIVELLI_REP, livelloRep, repPubblica, trovaReputazione
} from "../reputazione.js";

export const metodi = {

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
  _contestoReputazione() {
    const { valore, registro } = trovaReputazione(this.attore);
    const noto = valore === null ? null : livelloRep(valore);

    return {
      vistaReputazione: true,
      repNota: valore !== null,
      repValore: valore,
      repLivello: noto ? game.i18n.localize(noto.etichetta) : "",
      // Quanto lontano arriva il nome: sopra la soglia gira da solo.
      repPubblica: repPubblica(valore),
      repPortata: game.i18n.localize(
        repPubblica(valore) ? "CPRX.RepPortataAperta" : "CPRX.RepPortataChiusa"),

      // La scala intera, per far vedere dove sei e quanto manca al gradino
      // dopo. Si legge dal basso, come una tacca di segnale.
      repScala: [...LIVELLI_REP].reverse().map(l => ({
        etichetta: game.i18n.localize(l.etichetta),
        da: l.da > -99 ? l.da : 0,
        qui: noto === l
      })),

      // Ogni transazione del sistema e' `[frase, motivo]`. La frase e' gia'
      // tradotta da lui: non si tocca, si mostra.
      repRegistro: [...registro].reverse().slice(0, 20).map(v => ({
        testo: Array.isArray(v) ? (v[0] ?? "") : String(v ?? ""),
        motivo: Array.isArray(v) ? (v[1] ?? "") : ""
      })),
      repHaRegistro: registro.length > 0
    };
  },
};

export const azioni = {

};
