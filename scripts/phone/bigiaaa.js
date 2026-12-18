/**
 * Big IAAA.
 *
 * Metodi della classe `Agent`: si montano sulla classe in
 * `finestra.js` con `mescola()`, quindi `this` e' la finestra come se
 * fossero scritti dentro. `azioni` sono i metodi statici (i gestori di
 * `data-action`), `metodi` quelli dell'istanza.
 */
import {
  APP_ACQUISTABILI, MODULO, TIPO
} from "../common.js";
import {
  normalizzaNumero, numeroDi
} from "../network.js";
import {
  momento, momentoTesto
} from "../clock.js";
import {
  filo
} from "../archive.js";
import {
  accendiEffetto, spegniEffetto
} from "../effects.js";
import {
  IAAA_BONUS_BASE, IAAA_BONUS_GRANDE, statoBigIaaa, telemetriaIaaa
} from "../dlc.js";
import {
  gardenPatch
} from "../garden.js";
import {
  leggiVoci
} from "../data.js";

export const metodi = {

  /**
   * Big IAAA: da +2 a +3 alle Prove di Archivistica, e i dati di utilizzo
   * alla Ziggurat. La seconda meta' non e' una battuta: e' scritta nel
   * manuale, sta nella schermata, e non si puo' spegnere.
   */
  _contestoBigIaaa() {
    const acceso = statoBigIaaa(this.attore);
    const mio = normalizzaNumero(numeroDi(this.attore));
    const dati = this.attore.getFlag(MODULO, "alex") ?? {};

    // Cosa parte verso la Ziggurat. Ogni riga e' un dato che l'Agent ha
    // davvero: niente traffico inventato, niente numeri a caso.
    const righe = telemetriaIaaa({
      ricerche: Array.isArray(dati.recenti) ? dati.recenti : [],
      contatti: leggiVoci(this.attore, "contatti").length,
      mail: filo(this.attore).filter(v => v.tipo === TIPO.EMAIL && normalizzaNumero(v.da) === mio).length,
      post: mio ? gardenPatch().filter(v => normalizzaNumero(v.numero) === mio).length : 0,
      gps: !!this.attore.getFlag(MODULO, "gps")
    }).map(r => ({
      icona: {
        ricerca: "fa-solid fa-magnifying-glass", rubrica: "fa-solid fa-address-book",
        posta: "fa-solid fa-envelope", garden: APP_ACQUISTABILI.garden.icona,
        gps: "fa-solid fa-location-dot", gpsSpento: "fa-solid fa-location-dot"
      }[r.tipo],
      testo: game.i18n.format(`CPRX.IaaaTelemetry_${r.tipo}`, { testo: r.testo ?? "", n: r.n ?? 0 }),
      quando: r.mondo !== undefined && r.mondo !== null ? momentoTesto(momento({ mondo: r.mondo })) : "",
      spento: r.tipo === "gpsSpento"
    }));

    return {
      vistaBigIaaa: true,
      iaaaAcceso: acceso,
      iaaaBonus: acceso ? IAAA_BONUS_GRANDE : IAAA_BONUS_BASE,
      iaaaBase: IAAA_BONUS_BASE,
      iaaaGrande: IAAA_BONUS_GRANDE,
      iaaaTelemetria: righe
    };
  },
};

export const azioni = {

  /* --- Big IAAA ----------------------------------------------------- */

  /**
   * L'unico interruttore dell'App, e accende un ActiveEffect vero: il
   * bonus ad Archivistica si somma sulla scheda, non solo qui dentro.
   */
  async _onIaaaCommuta() {
    if (!this.puoScrivere) return;

    const acceso = !statoBigIaaa(this.attore);
    await this.attore.setFlag(MODULO, "bigiaaa", { acceso });

    if (acceso) await accendiEffetto(this.attore, "bigiaaa");
    else await spegniEffetto(this.attore, "bigiaaa", { forza: true });

    this.render();
  },
};
