/**
 * La prima accensione.
 *
 * Metodi della classe `Agent`: si montano sulla classe in
 * `finestra.js` con `mescola()`, quindi `this` e' la finestra come se
 * fossero scritti dentro. `azioni` sono i metodi statici (i gestori di
 * `data-action`), `metodi` quelli dell'istanza.
 */
import {
  MODULE, WALLPAPERS, THEMES, now, pathWallpaper, wallpaperOf
} from "../common.js";
import {
  numberOf
} from "../network.js";
import {
  timeWorld
} from "../clock.js";
import {
  identity, greetingWith, serialOf
} from "../character.js";
import {
  SETUP_STEPS, handleSuggested
} from "../setup.js";
import {
  lodgings, eCorporate, labelHousing, statusHousing, foods
} from "../housing.js";

export const methods = {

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
  _contextSetup() {
    const step = SETUP_STEPS[this._setupStep] ?? SETUP_STEPS[0];
    const index = SETUP_STEPS.indexOf(step);
    const chi = identity(this.actor);
    const status = statusHousing(this.actor);
    const themeCurrent = game.settings.get(MODULE, "theme");

    return {
      viewSetup: true,
      appCurrent: "setup",
      // Come il vetro di blocco: il setup copre tutto, dock compreso.
      dock: null,
      wallpaperVisible: step === "look" && !!pathWallpaper(wallpaperOf(this.actor)),

      setupStep: step,
      setupBoot: step === "boot",
      setupIdentity: step === "identity",
      setupLook: step === "look",
      setupHousing: step === "housing",
      setupDevice: step === "device",
      setupLast: index === SETUP_STEPS.length - 1,
      setupFirst: index === 0,
      setupNumber: index + 1,
      setupTotal: SETUP_STEPS.length,
      setupPoints: SETUP_STEPS.map((key, i) => ({ key, done: i <= index })),

      /* --- avvio: cos'e' questo aggeggio --- */
      template: this._templateAgent(),
      serial: serialOf(this.actor),
      number: numberOf(this.actor),
      nameActor: this.actor?.name ?? "",

      /* --- identita' --- */
      handleChoices: handleSuggested(this.actor),
      handle: this.actor.getFlag(MODULE, "handle") ?? "",
      nameReal: this.actor.getFlag(MODULE, "nameReal") ?? "",
      greetingHandle: greetingWith(this.actor) === "handle",
      // L'anteprima del saluto: e' la frase che vedra' all'accensione, e
      // vederla mentre scegli e' l'unico modo per capire cosa stai scegliendo.
      greetingPreview: game.i18n.format("CPRX.WelcomeBack", { name: this.appellativo }),

      /* --- aspetto --- */
      themes: Object.entries(THEMES).map(([key, label]) => ({
        key,
        label: game.i18n.localize(label),
        enabled: key === themeCurrent
      })),
      wallpapers: [
        {
          key: "",
          label: game.i18n.localize("CPRX.WallpaperNobody"),
          url: "",
          chosen: wallpaperOf(this.actor) === ""
        },
        ...WALLPAPERS.map(s => ({
          key: s.key,
          label: s.label,
          url: pathWallpaper(s.key),
          chosen: s.key === wallpaperOf(this.actor)
        }))
      ],

      /* --- casa --- */
      corporate: status.corporate,
      lodgings: Object.entries(lodgings()).map(([key, def]) => ({
        key,
        label: labelHousing(def),
        fee: def.fee,
        chosen: key === status.lodging
      })),
      foods: Object.entries(foods()).map(([key, def]) => ({
        key,
        label: labelHousing(def),
        cost: def.cost,
        chosen: key === status.food
      })),
      total: status.total,

      /* --- dispositivo --- */
      agentInternal: !!this.actor.getFlag(MODULE, "agentInternal"),
      gps: !!this.actor.getFlag(MODULE, "gps")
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
  async _saveStepSetup(step) {
    if (!this.canWrite) return;
    const read = (name) => this.element.querySelector(`[name="${name}"]`);

    if (step === "identity") {
      await this.actor.setFlag(MODULE, "handle", (read("handle")?.value ?? "").trim());
      await this.actor.setFlag(MODULE, "nameReal", (read("nameReal")?.value ?? "").trim());
      await this.actor.setFlag(MODULE, "greeting", read("greeting")?.checked ? "name" : "handle");
    }

    if (step === "housing" && !eCorporate(this.actor)) {
      const current = this.actor.getFlag(MODULE, "housing") ?? {};
      await this.actor.setFlag(MODULE, "housing", {
        ...current,
        lodging: read("lodging")?.value ?? current.lodging,
        food: read("food")?.value ?? current.food
      });
    }

    if (step === "device") {
      await this.actor.setFlag(MODULE, "agentInternal", !!read("agentInternal")?.checked);
      await this.actor.setFlag(MODULE, "gps", !!read("gps")?.checked);
    }
  },
};

export const actions = {

  /**
   * Un nome di strada suggerito. Riempie il campo e non salva niente: a
   * salvare ci pensa il passo, come per quello che scrivi a mano. Per questo
   * non ridisegna — un `render()` qui butterebbe via proprio il valore
   * appena messo.
   */
  _onSetupHandle(event, target) {
    const field = this.element.querySelector('[name="handle"]');
    if (!field) return;
    field.value = target.dataset.handle ?? "";
    field.focus();
  },

  async _onSetupNext() {
    const step = SETUP_STEPS[this._setupStep] ?? SETUP_STEPS[0];

    // Il setup e' cominciato: da qui in poi decide il flag, non l'euristica
    // sul telefono gia' usato. Va scritto **prima** di salvare il passo,
    // altrimenti il primo handle scritto chiude il giro a meta'.
    if (!this.actor.getFlag(MODULE, "setup")) {
      await this.actor.setFlag(MODULE, "setup", { done: false, iniziato: now() });
    }

    await this._saveStepSetup(step);

    if (this._setupStep < SETUP_STEPS.length - 1) {
      this._setupStep += 1;
      this.render();
      return;
    }

    // Ultimo passo: il telefono e' configurato. Si apre gia' sbloccato —
    // hai appena finito di averlo in mano, farti rifare l'impronta subito
    // sarebbe stato solo un tasto in piu'.
    await this.actor.setFlag(MODULE, "setup", { done: true, when: now(), world: timeWorld() });
    this._setupStep = 0;
    this._unlocked = true;
    this.render();
  },

  _onSetupBack() {
    if (this._setupStep > 0) this._setupStep -= 1;
    this.render();
  },
};
