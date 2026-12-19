/**
 * 4Tify.
 *
 * Metodi della classe `Agent`: si montano sulla classe in
 * `finestra.js` con `mescola()`, quindi `this` e' la finestra come se
 * fossero scritti dentro. `azioni` sono i metodi statici (i gestori di
 * `data-action`), `metodi` quelli dell'istanza.
 */
import {
  APP_PURCHASABLE, MODULE, now
} from "../common.js";
import {
  moment, momentText, timeOf, timeWorld
} from "../clock.js";
import {
  announce
} from "../traffic.js";
import {
  advanceTime
} from "../time.js";
import {
  FORTIFY_SCAN, statusFortify
} from "../blackchrome.js";
import {
  COVERS, FORTIFY_HISTORY_MAX
} from "../dlc.js";
import {
  readEntries, writeEntries
} from "../data.js";

export const methods = {

  /**
   * 4Tify: cinque minuti su una copertura entro un metro, un dado in piu'
   * al primo attacco contro di lei. Le coperture da toccare sono gli esempi
   * del Manuale Base coi loro PF — un'informazione che il tavolo usa
   * comunque, ed e' quella che una scansione di sicurezza ti direbbe.
   */
  _contextFortify() {
    const status = statusFortify(this.actor);
    const choice = this.status.fortifyCover ?? "";
    const history = readEntries(this.actor, "fortifyHistory");
    return {
      viewFortify: true,
      target: this.status.target ?? "",
      marking: status ? {
        target: status.target,
        hp: status.hp ?? null,
        when: timeOf(moment(status))
      } : null,
      covers: COVERS.map(c => ({
        key: c.key,
        name: game.i18n.localize(`CPRX.Cover_${c.key}`),
        hp: c.hp,
        choice: c.key === choice
      })),
      fortifyHistory: [...history].reverse().slice(0, 8).map(v => ({
        target: v.target,
        hp: v.hp ?? null,
        when: momentText(moment(v)),
        outcome: v.id && v.id === status?.id
          ? game.i18n.localize("CPRX.FortifyInProgress")
          : (v.outcome === "used"
            ? game.i18n.format("CPRX.FortifyUsed", { value: v.die ?? "—" })
            : game.i18n.localize("CPRX.FortifyOff"))
      }))
    };
  },

  /** Chiude la marcatura nello storico, col dado se e' stato speso. */
  async _closeMarking(id, outcome, die = null) {
    if (!id) return;
    const entries = readEntries(this.actor, "fortifyHistory")
      .map(v => (v.id === id ? { ...v, outcome, die } : v));
    await writeEntries(this.actor, "fortifyHistory", entries);
  },
};

export const actions = {

  /* ---------------------------------------------------------------- */
  /* 4Tify                                                             */
  /* ---------------------------------------------------------------- */

  async _onFortifyScan() {
    if (!this.canWrite) return;

    const target = (this.element.querySelector('[name="target"]')?.value ?? "").trim();
    if (!target) {
      ui.notifications.warn(game.i18n.localize("CPRX.FieldRequired"));
      return;
    }

    // I PF si scrivono solo se la copertura e' quella toccata nell'elenco:
    // un nome scritto a mano non ha un numero da manuale dietro.
    const cop = COVERS.find(c => c.key === this.status.fortifyCover);
    const pf = cop && game.i18n.localize(`CPRX.Cover_${cop.key}`) === target ? cop.hp : null;
    const id = foundry.utils.randomID();
    const entry = { id, target, hp: pf, when: now(), world: timeWorld() };

    await this.actor.setFlag(MODULE, "fortify", entry);
    await writeEntries(this.actor, "fortifyHistory",
      [...readEntries(this.actor, "fortifyHistory"), entry].slice(-FORTIFY_HISTORY_MAX));
    const advanced = await advanceTime(FORTIFY_SCAN);

    await announce(this.actor, "fa-solid fa-shield-halved", APP_PURCHASABLE.fortify.name,
      game.i18n.format(advanced ? "CPRX.FortifyScanTime" : "CPRX.FortifyScanning",
        { target, minutes: FORTIFY_SCAN / 60 }));

    this.status.target = "";
    this.status.fortifyCover = "";
    this.render();
  },

  /** Tocca una copertura dell'elenco: il nome va nel campo. */
  _onFortifyCover(event, target) {
    const cop = COVERS.find(c => c.key === target.dataset.cover);
    if (!cop) return;
    this.status.fortifyCover = cop.key;
    this.status.target = game.i18n.localize(`CPRX.Cover_${cop.key}`);
    this.render();
  },

  async _onFortifyUse() {
    const status = statusFortify(this.actor);
    if (!status || !this.canWrite) return;

    const roll = await new Roll("1d6").evaluate();
    await this.actor.unsetFlag(MODULE, "fortify");
    await this._closeMarking(status.id, "used", roll.total);

    await announce(this.actor, "fa-solid fa-shield-halved", APP_PURCHASABLE.fortify.name,
      game.i18n.format("CPRX.FortifyDie", { target: status.target, value: roll.total }),
      [roll]);

    this.render();
  },

  async _onFortifyDiscard() {
    if (!this.canWrite) return;
    const status = statusFortify(this.actor);
    await this.actor.unsetFlag(MODULE, "fortify");
    await this._closeMarking(status?.id, "discarded");
    this.render();
  },
};
