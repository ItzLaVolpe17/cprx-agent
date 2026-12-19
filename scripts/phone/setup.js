/**
 * The first power-on.
 *
 * Methods of the `Agent` class: they are mounted on the class in
 * `phone.js` with `mix()`, so `this` is the window as if they
 * were written inside it. `actions` are the static methods (the
 * `data-action` handlers), `methods` the instance ones.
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
  lodgings, isCorporate, labelHousing, statusHousing, foods
} from "../housing.js";

export const methods = {

  /* ---------------------------------------------------------------- */
  /* Network: messages, calls, fault                                  */
  /* ---------------------------------------------------------------- */

  /**
   * The first power-on. Five steps, one per screen, and at the end the
   * phone is yours: what you are called, what it looks like, where you live, how
   * the device is built.
   *
   * **It asks nothing new.** Every step is a piece of a screen
   * that already exists — Settings and Housing — asked once instead of
   * left to be found. That is why the theme and wallpaper buttons are
   * the real ones (`chooseTheme`, `wallpaper`): they write straight away, and setup
   * just shows them.
   *
   * The step lives on `this._setupStep`, on the instance like `_page`: it is where
   * you have got to now, not character data. What is saved at
   * every step, instead, goes on the sheet: whoever closes the window halfway must
   * not start from scratch, and finds setup where they left it.
   */
  _contextSetup() {
    const step = SETUP_STEPS[this._setupStep] ?? SETUP_STEPS[0];
    const index = SETUP_STEPS.indexOf(step);
    const who = identity(this.actor);
    const status = statusHousing(this.actor);
    const themeCurrent = game.settings.get(MODULE, "theme");

    return {
      viewSetup: true,
      appCurrent: "setup",
      // Like the lock glass: setup covers everything, dock included.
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

      /* --- start: what this gadget is --- */
      template: this._templateAgent(),
      serial: serialOf(this.actor),
      number: numberOf(this.actor),
      nameActor: this.actor?.name ?? "",

      /* --- identity --- */
      handleChoices: handleSuggested(this.actor),
      handle: this.actor.getFlag(MODULE, "handle") ?? "",
      nameReal: this.actor.getFlag(MODULE, "nameReal") ?? "",
      greetingHandle: greetingWith(this.actor) === "handle",
      // The greeting preview: it is the sentence they will see at power-on, and
      // seeing it while choosing is the only way to understand what you are choosing.
      greetingPreview: game.i18n.format("CPRX.WelcomeBack", { name: this.epithet }),

      /* --- look ------ */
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

      /* --- housing --- */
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

      /* --- device -------- */
      agentInternal: !!this.actor.getFlag(MODULE, "agentInternal"),
      gps: !!this.actor.getFlag(MODULE, "gps")
    };
  },

  /* --- first power-on ----------------------------------------------- */

  /**
   * Every step is saved before moving to the next. It is not a convenience:
   * setup lives on `this._setupStep`, which dies with the window, while the
   * answers are on the sheet — whoever closes halfway finds what they
   * had already written.
   *
   * Theme and wallpaper do not go through here: they have their own buttons, which write
   * straight away. Here there are only the form fields, which must be read from the DOM.
   */
  async _saveStepSetup(step) {
    if (!this.canWrite) return;
    const read = (name) => this.element.querySelector(`[name="${name}"]`);

    if (step === "identity") {
      await this.actor.setFlag(MODULE, "handle", (read("handle")?.value ?? "").trim());
      await this.actor.setFlag(MODULE, "nameReal", (read("nameReal")?.value ?? "").trim());
      await this.actor.setFlag(MODULE, "greeting", read("greeting")?.checked ? "name" : "handle");
    }

    if (step === "housing" && !isCorporate(this.actor)) {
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
   * A suggested street name. It fills the field and saves nothing: the step
   * takes care of saving, as for what you type by hand. That is why it
   * does not redraw — a `render()` here would throw away the very value
   * just put in.
   */
  _onSetupHandle(event, target) {
    const field = this.element.querySelector('[name="handle"]');
    if (!field) return;
    field.value = target.dataset.handle ?? "";
    field.focus();
  },

  async _onSetupNext() {
    const step = SETUP_STEPS[this._setupStep] ?? SETUP_STEPS[0];

    // Setup has started: from here on the flag decides, not the heuristic
    // about an already-used phone. It must be written **before** saving the step,
    // otherwise the first handle typed ends the round halfway.
    if (!this.actor.getFlag(MODULE, "setup")) {
      await this.actor.setFlag(MODULE, "setup", { done: false, started: now() });
    }

    await this._saveStepSetup(step);

    if (this._setupStep < SETUP_STEPS.length - 1) {
      this._setupStep += 1;
      this.render();
      return;
    }

    // Last step: the phone is set up. It opens already unlocked —
    // you have just finished holding it, making you redo the fingerprint straight away
    // would only have been one more button.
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
