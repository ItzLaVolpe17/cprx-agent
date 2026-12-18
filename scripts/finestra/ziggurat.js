/**
 * Ziggurat, il Database Urbano.
 *
 * Metodi della classe `Agent`: si montano sulla classe in
 * `finestra.js` con `mescola()`, quindi `this` e' la finestra come se
 * fossero scritti dentro. `azioni` sono i metodi statici (i gestori di
 * `data-action`), `metodi` quelli dell'istanza.
 */
import {
  APP_ACQUISTABILI, MODULO
} from "../comune.js";
import {
  annuncia
} from "../traffico.js";
import {
  statistica, tiroCpr
} from "../personaggio.js";
import {
  accendiEffetto, spegniEffetto
} from "../effetti.js";
import {
  NOMI_ESPERTO_LOCALE, ZIGGURAT_BONUS, ZIGGURAT_CATEGORIE, statoZiggurat,
  zigguratDb
} from "../blackchrome.js";

export const metodi = {

  _contestoZiggurat() {
    const stato = statoZiggurat(this.attore);
    const citta = stato?.citta ?? "";
    const filtro = (this.stato.categoria ?? "").trim();
    const cerca = (this.stato.ricerca ?? "").trim().toLowerCase();

    // Lo sportello mostra la citta' impostata; se non ne hai impostata
    // nessuna, mostra tutto — meglio troppo che niente.
    const tutte = zigguratDb().filter(v => !citta || !v.citta || v.citta === citta);

    const voci = tutte
      .filter(v => !filtro || v.categoria === filtro)
      .filter(v => !cerca || `${v.nome} ${v.zona} ${v.testo}`.toLowerCase().includes(cerca))
      .map(v => ({
        id: v.id,
        nome: v.nome || "—",
        categoria: game.i18n.localize(ZIGGURAT_CATEGORIE[v.categoria] ?? "CPRX.ZigCatServizi"),
        zona: v.zona ?? "",
        testo: v.testo ?? "",
        aperta: v.id === this.stato.scheda
      }));

    return {
      vistaZiggurat: true,
      citta,
      bonus: ZIGGURAT_BONUS,
      attiva: !!stato,
      ricerca: this.stato.ricerca ?? "",
      categorie: Object.entries(ZIGGURAT_CATEGORIE).map(([chiave, etichetta]) => ({
        chiave,
        etichetta: game.i18n.localize(etichetta),
        attiva: chiave === filtro,
        conteggio: tutte.filter(v => v.categoria === chiave).length
      })),
      filtroAttivo: !!filtro,
      voci,
      vuoto: voci.length === 0,
      dbVuoto: tutte.length === 0
    };
  },
};

export const azioni = {

  /* ---------------------------------------------------------------- */
  /* Ziggurat                                                          */
  /* ---------------------------------------------------------------- */

  _onZigguratCategoria(event, target) {
    this.stato.categoria = target.dataset.categoria ?? "";
    this._scorrimento = 0;
    this.render();
  },

  _onZigguratCerca() {
    this.stato.ricerca = this.element.querySelector('[name="ricerca"]')?.value ?? "";
    this._scorrimento = 0;
    this.render();
  },

  async _onZigguratSalva() {
    if (!this.puoScrivere) return;

    const citta = (this.element.querySelector('[name="citta"]')?.value ?? "").trim();
    if (citta) {
      await this.attore.setFlag(MODULO, "ziggurat", { citta });
      // La guida della citta' non scade: effetto senza durata, e nessuno
      // te la toglie dalla console.
      await accendiEffetto(this.attore, "ziggurat", { descrizione: citta });
    } else {
      await this.attore.unsetFlag(MODULO, "ziggurat");
      await spegniEffetto(this.attore, "ziggurat", { forza: true });
    }
    this.render();
  },

  async _onZigguratConsulta() {
    const stato = statoZiggurat(this.attore);
    if (!stato) return;

    // Se sulla scheda c'e' un'abilita' di conoscenza locale la si usa,
    // altrimenti resta il solo bonus della guida.
    const abilita = (this.attore.items ?? []).find(i =>
      /skill/i.test(i.type ?? "") && NOMI_ESPERTO_LOCALE.test(i.name ?? ""));
    const livello = Number(abilita?.system?.level ?? 0) || 0;
    const base = statistica(this.attore, abilita?.system?.stat ?? "int");

    const tiro = await tiroCpr(base + livello + ZIGGURAT_BONUS);

    await annuncia(this.attore, "fa-solid fa-city", APP_ACQUISTABILI.ziggurat.nome,
      game.i18n.format("CPRX.ZigguratTiro", {
        citta: stato.citta,
        totale: tiro.totale,
        dado: tiro.dado,
        modificatore: tiro.modificatore,
        bonus: ZIGGURAT_BONUS
      }));

    this.render();
  },
};
