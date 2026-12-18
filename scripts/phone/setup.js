/**
 * La prima accensione.
 *
 * Metodi della classe `Agent`: si montano sulla classe in
 * `finestra.js` con `mescola()`, quindi `this` e' la finestra come se
 * fossero scritti dentro. `azioni` sono i metodi statici (i gestori di
 * `data-action`), `metodi` quelli dell'istanza.
 */
import {
  MODULO, SFONDI, TEMI, adesso, percorsoSfondo, sfondoDi
} from "../common.js";
import {
  numeroDi
} from "../network.js";
import {
  oraMondo
} from "../clock.js";
import {
  identita, salutoCon, serialeDi
} from "../character.js";
import {
  SETUP_PASSI, handleSuggeriti
} from "../setup.js";
import {
  alloggi, eCorporativo, etichettaCasa, statoCasa, vitti
} from "../housing.js";

export const metodi = {

  /* ---------------------------------------------------------------- */
  /* Rete: messaggi, chiamate, guasto                                  */
  /* ---------------------------------------------------------------- */

  /**
   * La prima accensione. Cinque passi, uno per schermata, e alla fine il
   * telefono e' tuo: come ti chiami, che faccia ha, dove abiti, com'e' fatto
   * il dispositivo.
   *
   * **Non chiede niente di nuovo.** Ogni passo e' un pezzo di una schermata
   * che gia' esiste — Impostazioni e Casa — chiesto una volta invece che
   * lasciato da cercare. Per questo i tasti dei temi e degli sfondi sono
   * quelli veri (`scegliTema`, `sfondo`): scrivono subito, e il setup li
   * mostra e basta.
   *
   * Il passo sta su `this._setupPasso`, sull'istanza come `_pagina`: e' dove
   * sei arrivato adesso, non un dato del personaggio. Quello che si salva a
   * ogni passo, invece, va sulla scheda: chi chiude la finestra a meta' non
   * deve ricominciare da capo, e ritrova il setup dove l'aveva lasciato.
   */
  _contestoSetup() {
    const passo = SETUP_PASSI[this._setupPasso] ?? SETUP_PASSI[0];
    const indice = SETUP_PASSI.indexOf(passo);
    const chi = identita(this.attore);
    const stato = statoCasa(this.attore);
    const temaAttuale = game.settings.get(MODULO, "tema");

    return {
      vistaSetup: true,
      appCorrente: "setup",
      // Come il vetro di blocco: il setup copre tutto, dock compreso.
      dock: null,
      sfondoVisibile: passo === "aspetto" && !!percorsoSfondo(sfondoDi(this.attore)),

      setupPasso: passo,
      setupAvvio: passo === "avvio",
      setupIdentita: passo === "identita",
      setupAspetto: passo === "aspetto",
      setupCasa: passo === "casa",
      setupDispositivo: passo === "dispositivo",
      setupUltimo: indice === SETUP_PASSI.length - 1,
      setupPrimo: indice === 0,
      setupNumero: indice + 1,
      setupTotale: SETUP_PASSI.length,
      setupPunti: SETUP_PASSI.map((chiave, i) => ({ chiave, fatto: i <= indice })),

      /* --- avvio: cos'e' questo aggeggio --- */
      modello: this._modelloAgent(),
      seriale: serialeDi(this.attore),
      numero: numeroDi(this.attore),
      nomeAttore: this.attore?.name ?? "",

      /* --- identita' --- */
      handleScelte: handleSuggeriti(this.attore),
      handle: this.attore.getFlag(MODULO, "handle") ?? "",
      nomeVero: this.attore.getFlag(MODULO, "nomeVero") ?? "",
      salutoHandle: salutoCon(this.attore) === "handle",
      // L'anteprima del saluto: e' la frase che vedra' all'accensione, e
      // vederla mentre scegli e' l'unico modo per capire cosa stai scegliendo.
      salutoAnteprima: game.i18n.format("CPRX.WelcomeBack", { nome: this.appellativo }),

      /* --- aspetto --- */
      temi: Object.entries(TEMI).map(([chiave, etichetta]) => ({
        chiave,
        etichetta: game.i18n.localize(etichetta),
        attivo: chiave === temaAttuale
      })),
      sfondi: [
        {
          chiave: "",
          etichetta: game.i18n.localize("CPRX.WallpaperNobody"),
          url: "",
          scelto: sfondoDi(this.attore) === ""
        },
        ...SFONDI.map(s => ({
          chiave: s.chiave,
          etichetta: s.etichetta,
          url: percorsoSfondo(s.chiave),
          scelto: s.chiave === sfondoDi(this.attore)
        }))
      ],

      /* --- casa --- */
      corporativo: stato.corporativo,
      alloggi: Object.entries(alloggi()).map(([chiave, def]) => ({
        chiave,
        etichetta: etichettaCasa(def),
        canone: def.canone,
        scelto: chiave === stato.alloggio
      })),
      vitti: Object.entries(vitti()).map(([chiave, def]) => ({
        chiave,
        etichetta: etichettaCasa(def),
        costo: def.costo,
        scelto: chiave === stato.vitto
      })),
      totale: stato.totale,

      /* --- dispositivo --- */
      agentInterno: !!this.attore.getFlag(MODULO, "agentInterno"),
      gps: !!this.attore.getFlag(MODULO, "gps")
    };
  },

  /* --- prima accensione --------------------------------------------- */

  /**
   * Ogni passo si salva prima di passare al successivo. Non e' una comodita':
   * il setup vive su `this._setupPasso`, che muore con la finestra, mentre le
   * risposte stanno sulla scheda — chi chiude a meta' ritrova quello che
   * aveva gia' scritto.
   *
   * Tema e sfondo non passano di qui: hanno i loro tasti, che scrivono
   * subito. Qui ci sono solo i campi di modulo, che vanno letti dal DOM.
   */
  async _salvaPassoSetup(passo) {
    if (!this.puoScrivere) return;
    const leggi = (nome) => this.element.querySelector(`[name="${nome}"]`);

    if (passo === "identita") {
      await this.attore.setFlag(MODULO, "handle", (leggi("handle")?.value ?? "").trim());
      await this.attore.setFlag(MODULO, "nomeVero", (leggi("nomeVero")?.value ?? "").trim());
      await this.attore.setFlag(MODULO, "saluto", leggi("saluto")?.checked ? "nome" : "handle");
    }

    if (passo === "casa" && !eCorporativo(this.attore)) {
      const attuale = this.attore.getFlag(MODULO, "casa") ?? {};
      await this.attore.setFlag(MODULO, "casa", {
        ...attuale,
        alloggio: leggi("alloggio")?.value ?? attuale.alloggio,
        vitto: leggi("vitto")?.value ?? attuale.vitto
      });
    }

    if (passo === "dispositivo") {
      await this.attore.setFlag(MODULO, "agentInterno", !!leggi("agentInterno")?.checked);
      await this.attore.setFlag(MODULO, "gps", !!leggi("gps")?.checked);
    }
  },
};

export const azioni = {

  /**
   * Un nome di strada suggerito. Riempie il campo e non salva niente: a
   * salvare ci pensa il passo, come per quello che scrivi a mano. Per questo
   * non ridisegna — un `render()` qui butterebbe via proprio il valore
   * appena messo.
   */
  _onSetupHandle(event, target) {
    const campo = this.element.querySelector('[name="handle"]');
    if (!campo) return;
    campo.value = target.dataset.handle ?? "";
    campo.focus();
  },

  async _onSetupAvanti() {
    const passo = SETUP_PASSI[this._setupPasso] ?? SETUP_PASSI[0];

    // Il setup e' cominciato: da qui in poi decide il flag, non l'euristica
    // sul telefono gia' usato. Va scritto **prima** di salvare il passo,
    // altrimenti il primo handle scritto chiude il giro a meta'.
    if (!this.attore.getFlag(MODULO, "setup")) {
      await this.attore.setFlag(MODULO, "setup", { fatto: false, iniziato: adesso() });
    }

    await this._salvaPassoSetup(passo);

    if (this._setupPasso < SETUP_PASSI.length - 1) {
      this._setupPasso += 1;
      this.render();
      return;
    }

    // Ultimo passo: il telefono e' configurato. Si apre gia' sbloccato —
    // hai appena finito di averlo in mano, farti rifare l'impronta subito
    // sarebbe stato solo un tasto in piu'.
    await this.attore.setFlag(MODULO, "setup", { fatto: true, quando: adesso(), mondo: oraMondo() });
    this._setupPasso = 0;
    this._sbloccato = true;
    this.render();
  },

  _onSetupIndietro() {
    if (this._setupPasso > 0) this._setupPasso -= 1;
    this.render();
  },
};
