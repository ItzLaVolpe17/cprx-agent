/**
 * HusTool.
 *
 * Metodi della classe `Agent`: si montano sulla classe in
 * `finestra.js` con `mescola()`, quindi `this` e' la finestra come se
 * fossero scritti dentro. `azioni` sono i metodi statici (i gestori di
 * `data-action`), `metodi` quelli dell'istanza.
 */
import {
  APP_ACQUISTABILI, accredita, adesso
} from "../comune.js";
import {
  segnaMovimento
} from "../banca.js";
import {
  momento, momentoTesto, oraMondo
} from "../ora.js";
import {
  annuncia
} from "../traffico.js";
import {
  avanzaTempo
} from "../tempo.js";
import {
  HUSTOOL_DURATA, HUSTOOL_PAGA, aggiungiHustool, giroHustool, offerteHustool
} from "../dlc.js";
import {
  leggiVoci, scriviVoci
} from "../dati.js";

export const metodi = {

  /**
   * HusTool: «schiaccia VOGLIO IL CASH e trova qualcosa». Mezz'ora, dieci
   * eurodollari, e un 1d10 che decide se e' andata storta (1), bene (2-9) o
   * bene ma con dei guai (10).
   *
   * Lo storico sta nel flag: senza, il tasto sarebbe un accredito e basta e
   * non resterebbe traccia di quante ore hai passato a portare divani.
   */
  _contestoHustool() {
    const voci = leggiVoci(this.attore, "hustool");
    const quando = (voce) => momentoTesto(momento(voce));

    const esitoTesto = (v) => game.i18n.localize(v.esito === "male"
      ? "CPRX.HusAndataMale"
      : (v.esito === "guai" ? "CPRX.HusConGuai" : "CPRX.HusAndataBene"));
    const nomeLavoro = (chiave) => chiave
      ? game.i18n.localize(`CPRX.HusLav_${chiave}`)
      : game.i18n.localize("CPRX.HusLavoretto");
    const ultimo = voci.at(-1);

    return {
      vistaHustool: true,
      husPaga: HUSTOOL_PAGA,
      husMinuti: HUSTOOL_DURATA / 60,
      // Le offerte cambiano quando ne prendi una, non a ogni ridisegno.
      husOfferte: offerteHustool(this.attore.id, giroHustool(voci)).map(chiave => ({
        chiave, nome: nomeLavoro(chiave)
      })),
      // L'esito dell'ultimo lavoretto si legge qui, non solo nella carta in
      // chat: e' la cosa che chi ha premuto vuole sapere.
      husUltimo: ultimo ? {
        nome: nomeLavoro(ultimo.lavoro),
        esito: esitoTesto(ultimo),
        frase: game.i18n.localize(`CPRX.HusFrase_${ultimo.esito}`),
        pagaTesto: ultimo.paga > 0 ? `+${ultimo.paga} eb` : "0 eb",
        male: ultimo.esito === "male",
        guai: ultimo.esito === "guai",
        quando: quando(ultimo)
      } : null,
      husFatti: voci.length,
      husVuoto: voci.length === 0,
      husStorico: [...voci].reverse().slice(0, 12).map(v => ({
        titolo: v.lavoro ? nomeLavoro(v.lavoro) : esitoTesto(v),
        sotto: v.lavoro ? esitoTesto(v) : "",
        quando: quando(v),
        // Un lavoretto andato male non paga «+0»: paga zero.
        pagaTesto: v.paga > 0 ? `+${v.paga}` : "0",
        male: v.esito === "male",
        guai: v.esito === "guai"
      })),
      husTotale: voci.reduce((somma, v) => somma + (Number(v.paga) || 0), 0)
    };
  },
};

export const azioni = {


  /* --- HusTool ------------------------------------------------------ */

  /**
   * «VOGLIO IL CASH»: mezz'ora, dieci eurodollari, e un 1d10. Con 1 il
   * lavoretto va male e non prendi niente; con 10 lo concludi ma ci sono
   * guai, e il master tira sulla tabella degli incontri. I soldi si
   * accreditano davvero, e il tempo avanza se a premere e' un GM.
   */
  async _onHustoolLavoretto(event, target) {
    if (!this.puoScrivere) return;
    // Il lavoretto scelto e' solo un titolo: si accetta se e' fra le
    // offerte del momento, altrimenti il lavoretto resta senza nome.
    const offerte = offerteHustool(this.attore.id, giroHustool(leggiVoci(this.attore, "hustool")));
    const lavoro = offerte.includes(target?.dataset?.lavoro) ? target.dataset.lavoro : null;

    const dado = await new Roll("1d10").evaluate();
    const risultato = dado.total;
    const esito = risultato === 1 ? "male" : (risultato === 10 ? "guai" : "bene");
    const paga = esito === "male" ? 0 : HUSTOOL_PAGA;

    if (paga > 0) {
      if (!(await accredita(this.attore, paga, game.i18n.localize("CPRX.HusCausale")))) {
        ui.notifications.error(game.i18n.localize("CPRX.EddiesNonScrivibili"));
        return;
      }
      await segnaMovimento(this.attore, {
        id: foundry.utils.randomID(),
        quando: adesso(), mondo: oraMondo(),
        importo: paga,
        causale: game.i18n.localize("CPRX.HusCausale"),
        controparte: APP_ACQUISTABILI.hustool.produttore
      });
    }

    const voci = leggiVoci(this.attore, "hustool");
    await scriviVoci(this.attore, "hustool",
      aggiungiHustool(voci, { id: foundry.utils.randomID(), quando: adesso(), mondo: oraMondo(), esito, paga, lavoro }));

    const avanzato = await avanzaTempo(HUSTOOL_DURATA);

    await annuncia(this.attore, "fa-solid fa-hand-holding-dollar",
      APP_ACQUISTABILI.hustool.nome,
      (lavoro ? `${game.i18n.localize(`CPRX.HusLav_${lavoro}`)} — ` : "")
      + game.i18n.format(`CPRX.HusEsito${esito.charAt(0).toUpperCase()}${esito.slice(1)}`, {
        paga, minuti: HUSTOOL_DURATA / 60
      }) + (avanzato ? ` ${game.i18n.localize("CPRX.TempoAvanzato")}` : ""),
      [dado]);

    this.render();
  },
};
