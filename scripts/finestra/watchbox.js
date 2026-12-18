/**
 * WatchBox.
 *
 * Metodi della classe `Agent`: si montano sulla classe in
 * `finestra.js` con `mescola()`, quindi `this` e' la finestra come se
 * fossero scritti dentro. `azioni` sono i metodi statici (i gestori di
 * `data-action`), `metodi` quelli dell'istanza.
 */
import {
  APP_ACQUISTABILI, MODULO, adesso
} from "../comune.js";
import {
  momento, momentoTesto, oraMondo
} from "../ora.js";
import {
  annuncia
} from "../traffico.js";
import {
  haAgentInterno
} from "../oggetto.js";
import {
  avanzaTempo
} from "../tempo.js";
import {
  WATCHBOX_LATO, WATCHBOX_MAPPATURA, WATCHBOX_VD_FURTIVITA, statoWatchbox
} from "../dlc.js";

export const metodi = {

  /**
   * WatchBox: cinque minuti per mappare la stanza, poi l'Agent resta li' e
   * suona se qualcuno entra. Due limiti del manuale che valgono davvero:
   * non funziona con un Agent Interno, e si elude con Furtivita' VD 13.
   */
  _contestoWatchbox() {
    const stato = statoWatchbox(this.attore);
    const interno = haAgentInterno(this.attore);
    const allarmi = Array.isArray(stato?.allarmi) ? stato.allarmi : [];
    const ultimo = allarmi.at(-1);
    let cellaAccesa = -1;
    if (ultimo) {
      let h = 0;
      for (const c of String(ultimo.id)) h = (h * 31 + c.codePointAt(0)) >>> 0;
      cellaAccesa = h % 36;
    }

    return {
      vistaWatchbox: true,
      watchInterno: interno,
      watchLato: WATCHBOX_LATO,
      watchVd: WATCHBOX_VD_FURTIVITA,
      watchMinuti: WATCHBOX_MAPPATURA / 60,
      watchStanza: this.stato.bersaglio ?? "",
      watchAttivo: !!stato,
      watch: stato ? {
        stanza: stato.stanza,
        quando: momentoTesto(momento(stato))
      } : null,
      // Gli allarmi li fa scattare il master dalla console: e' lui a sapere
      // se qualcuno e' entrato. Qui c'e' il registro, dal piu' recente.
      watchAllarmi: [...allarmi].reverse().map(a => ({
        quando: momentoTesto(momento(a)),
        nota: a.nota || game.i18n.localize("CPRX.WatchMovimento")
      })),
      // La piantina e' disegno: trentasei celle, e l'ultimo allarme ne
      // accende una scelta dal suo id, cosi' resta la stessa a ogni
      // ridisegno. Non dice dove e' entrato qualcuno — non lo sa nessuno.
      watchCelle: stato ? Array.from({ length: 36 }, (_, i) => ({ accesa: i === cellaAccesa })) : []
    };
  },
};

export const azioni = {

  /* --- WatchBox ----------------------------------------------------- */

  /**
   * Cinque minuti per mappare la stanza. Un Agent Interno non puo' farlo —
   * e' scritto nel manuale, e il motivo e' che l'Agent va **lasciato** in
   * mezzo alla stanza.
   */
  async _onWatchboxAvvia() {
    if (!this.puoScrivere) return;

    if (haAgentInterno(this.attore)) {
      ui.notifications.warn(game.i18n.localize("CPRX.WatchInterno"));
      return;
    }

    const stanza = (this.element.querySelector('[name="bersaglio"]')?.value ?? "").trim();
    if (!stanza) {
      ui.notifications.warn(game.i18n.localize("CPRX.CampoObbligatorio"));
      return;
    }

    await this.attore.setFlag(MODULO, "watchbox", { stanza, quando: adesso(), mondo: oraMondo() });
    const avanzato = await avanzaTempo(WATCHBOX_MAPPATURA);

    await annuncia(this.attore, "fa-solid fa-video", APP_ACQUISTABILI.watchbox.nome,
      game.i18n.format("CPRX.WatchAvviata", {
        stanza, lato: WATCHBOX_LATO, vd: WATCHBOX_VD_FURTIVITA
      }) + (avanzato ? ` ${game.i18n.localize("CPRX.TempoAvanzato")}` : ""));

    this.render();
  },

  async _onWatchboxSpegni() {
    if (!this.puoScrivere) return;
    await this.attore.unsetFlag(MODULO, "watchbox");
    this.render();
  },
};
