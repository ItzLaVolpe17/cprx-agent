/**
 * 4Tify.
 *
 * Metodi della classe `Agent`: si montano sulla classe in
 * `finestra.js` con `mescola()`, quindi `this` e' la finestra come se
 * fossero scritti dentro. `azioni` sono i metodi statici (i gestori di
 * `data-action`), `metodi` quelli dell'istanza.
 */
import {
  APP_ACQUISTABILI, MODULO, adesso
} from "../common.js";
import {
  momento, momentoTesto, oraDi, oraMondo
} from "../clock.js";
import {
  annuncia
} from "../traffic.js";
import {
  avanzaTempo
} from "../time.js";
import {
  FORTIFY_SCANSIONE, statoFortify
} from "../blackchrome.js";
import {
  COPERTURE, FORTIFY_STORICO_MASSIMO
} from "../dlc.js";
import {
  leggiVoci, scriviVoci
} from "../data.js";

export const metodi = {

  /**
   * 4Tify: cinque minuti su una copertura entro un metro, un dado in piu'
   * al primo attacco contro di lei. Le coperture da toccare sono gli esempi
   * del Manuale Base coi loro PF — un'informazione che il tavolo usa
   * comunque, ed e' quella che una scansione di sicurezza ti direbbe.
   */
  _contestoFortify() {
    const stato = statoFortify(this.attore);
    const scelta = this.stato.fortifyCop ?? "";
    const storico = leggiVoci(this.attore, "fortifyStorico");
    return {
      vistaFortify: true,
      bersaglio: this.stato.bersaglio ?? "",
      marcatura: stato ? {
        bersaglio: stato.bersaglio,
        pf: stato.pf ?? null,
        quando: oraDi(momento(stato))
      } : null,
      coperture: COPERTURE.map(c => ({
        chiave: c.chiave,
        nome: game.i18n.localize(`CPRX.Cop_${c.chiave}`),
        pf: c.pf,
        scelta: c.chiave === scelta
      })),
      fortifyStorico: [...storico].reverse().slice(0, 8).map(v => ({
        bersaglio: v.bersaglio,
        pf: v.pf ?? null,
        quando: momentoTesto(momento(v)),
        esito: v.id && v.id === stato?.id
          ? game.i18n.localize("CPRX.FortifyInCorso")
          : (v.esito === "usato"
            ? game.i18n.format("CPRX.FortifyUsato", { valore: v.dado ?? "—" })
            : game.i18n.localize("CPRX.FortifySpenta"))
      }))
    };
  },

  /** Chiude la marcatura nello storico, col dado se e' stato speso. */
  async _chiudiMarcatura(id, esito, dado = null) {
    if (!id) return;
    const voci = leggiVoci(this.attore, "fortifyStorico")
      .map(v => (v.id === id ? { ...v, esito, dado } : v));
    await scriviVoci(this.attore, "fortifyStorico", voci);
  },
};

export const azioni = {

  /* ---------------------------------------------------------------- */
  /* 4Tify                                                             */
  /* ---------------------------------------------------------------- */

  async _onFortifyScandisci() {
    if (!this.puoScrivere) return;

    const bersaglio = (this.element.querySelector('[name="bersaglio"]')?.value ?? "").trim();
    if (!bersaglio) {
      ui.notifications.warn(game.i18n.localize("CPRX.CampoObbligatorio"));
      return;
    }

    // I PF si scrivono solo se la copertura e' quella toccata nell'elenco:
    // un nome scritto a mano non ha un numero da manuale dietro.
    const cop = COPERTURE.find(c => c.chiave === this.stato.fortifyCop);
    const pf = cop && game.i18n.localize(`CPRX.Cop_${cop.chiave}`) === bersaglio ? cop.pf : null;
    const id = foundry.utils.randomID();
    const voce = { id, bersaglio, pf, quando: adesso(), mondo: oraMondo() };

    await this.attore.setFlag(MODULO, "fortify", voce);
    await scriviVoci(this.attore, "fortifyStorico",
      [...leggiVoci(this.attore, "fortifyStorico"), voce].slice(-FORTIFY_STORICO_MASSIMO));
    const avanzato = await avanzaTempo(FORTIFY_SCANSIONE);

    await annuncia(this.attore, "fa-solid fa-shield-halved", APP_ACQUISTABILI.fortify.nome,
      game.i18n.format(avanzato ? "CPRX.FortifyScansioneTempo" : "CPRX.FortifyScansione",
        { bersaglio, minuti: FORTIFY_SCANSIONE / 60 }));

    this.stato.bersaglio = "";
    this.stato.fortifyCop = "";
    this.render();
  },

  /** Tocca una copertura dell'elenco: il nome va nel campo. */
  _onFortifyCopertura(event, target) {
    const cop = COPERTURE.find(c => c.chiave === target.dataset.copertura);
    if (!cop) return;
    this.stato.fortifyCop = cop.chiave;
    this.stato.bersaglio = game.i18n.localize(`CPRX.Cop_${cop.chiave}`);
    this.render();
  },

  async _onFortifyUsa() {
    const stato = statoFortify(this.attore);
    if (!stato || !this.puoScrivere) return;

    const tiro = await new Roll("1d6").evaluate();
    await this.attore.unsetFlag(MODULO, "fortify");
    await this._chiudiMarcatura(stato.id, "usato", tiro.total);

    await annuncia(this.attore, "fa-solid fa-shield-halved", APP_ACQUISTABILI.fortify.nome,
      game.i18n.format("CPRX.FortifyDado", { bersaglio: stato.bersaglio, valore: tiro.total }),
      [tiro]);

    this.render();
  },

  async _onFortifyScarta() {
    if (!this.puoScrivere) return;
    const stato = statoFortify(this.attore);
    await this.attore.unsetFlag(MODULO, "fortify");
    await this._chiudiMarcatura(stato?.id, "scartato");
    this.render();
  },
};
