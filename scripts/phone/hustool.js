/**
 * HusTool.
 *
 * Metodi della classe `Agent`: si montano sulla classe in
 * `finestra.js` con `mescola()`, quindi `this` e' la finestra come se
 * fossero scritti dentro. `azioni` sono i metodi statici (i gestori di
 * `data-action`), `metodi` quelli dell'istanza.
 */
import {
  APP_PURCHASABLE, credit, now
} from "../common.js";
import {
  markMovement
} from "../bank.js";
import {
  moment, momentText, timeWorld
} from "../clock.js";
import {
  announce
} from "../traffic.js";
import {
  advanceTime
} from "../time.js";
import {
  HUSTOOL_DURATION, HUSTOOL_PAY, addHustool, roundHustool, offersHustool
} from "../dlc.js";
import {
  readEntries, writeEntries
} from "../data.js";

export const methods = {

  /**
   * HusTool: «schiaccia VOGLIO IL CASH e trova qualcosa». Mezz'ora, dieci
   * eurodollari, e un 1d10 che decide se e' andata storta (1), bene (2-9) o
   * bene ma con dei guai (10).
   *
   * Lo storico sta nel flag: senza, il tasto sarebbe un accredito e basta e
   * non resterebbe traccia di quante ore hai passato a portare divani.
   */
  _contextHustool() {
    const entries = readEntries(this.actor, "hustool");
    const when = (entry) => momentText(moment(entry));

    const outcomeText = (v) => game.i18n.localize(v.outcome === "bad"
      ? "CPRX.HusWentBad"
      : (v.outcome === "trouble" ? "CPRX.HusWithTrouble" : "CPRX.HusWentGood"));
    const nameWork = (key) => key
      ? game.i18n.localize(`CPRX.HusJob_${key}`)
      : game.i18n.localize("CPRX.HusJob");
    const last = entries.at(-1);

    return {
      viewHustool: true,
      husPay: HUSTOOL_PAY,
      husMinutes: HUSTOOL_DURATION / 60,
      // Le offerte cambiano quando ne prendi una, non a ogni ridisegno.
      husOffers: offersHustool(this.actor.id, roundHustool(entries)).map(key => ({
        key, name: nameWork(key)
      })),
      // L'esito dell'ultimo lavoretto si legge qui, non solo nella carta in
      // chat: e' la cosa che chi ha premuto vuole sapere.
      husLast: last ? {
        name: nameWork(last.work),
        outcome: outcomeText(last),
        phrase: game.i18n.localize(`CPRX.HusPhrase_${last.outcome}`),
        payText: last.pay > 0 ? `+${last.pay} eb` : "0 eb",
        bad: last.outcome === "bad",
        trouble: last.outcome === "trouble",
        when: when(last)
      } : null,
      husDone: entries.length,
      husEmpty: entries.length === 0,
      husHistory: [...entries].reverse().slice(0, 12).map(v => ({
        title: v.work ? nameWork(v.work) : outcomeText(v),
        under: v.work ? outcomeText(v) : "",
        when: when(v),
        // Un lavoretto andato male non paga «+0»: paga zero.
        payText: v.pay > 0 ? `+${v.pay}` : "0",
        bad: v.outcome === "bad",
        trouble: v.outcome === "trouble"
      })),
      husTotal: entries.reduce((sum, v) => sum + (Number(v.pay) || 0), 0)
    };
  },
};

export const actions = {


  /* --- HusTool ------------------------------------------------------ */

  /**
   * «VOGLIO IL CASH»: mezz'ora, dieci eurodollari, e un 1d10. Con 1 il
   * lavoretto va male e non prendi niente; con 10 lo concludi ma ci sono
   * guai, e il master tira sulla tabella degli incontri. I soldi si
   * accreditano davvero, e il tempo avanza se a premere e' un GM.
   */
  async _onHustoolJob(event, target) {
    if (!this.canWrite) return;
    // Il lavoretto scelto e' solo un titolo: si accetta se e' fra le
    // offerte del momento, altrimenti il lavoretto resta senza nome.
    const offers = offersHustool(this.actor.id, roundHustool(readEntries(this.actor, "hustool")));
    const work = offers.includes(target?.dataset?.work) ? target.dataset.work : null;

    const die = await new Roll("1d10").evaluate();
    const result = die.total;
    const outcome = result === 1 ? "bad" : (result === 10 ? "trouble" : "good");
    const pay = outcome === "bad" ? 0 : HUSTOOL_PAY;

    if (pay > 0) {
      if (!(await credit(this.actor, pay, game.i18n.localize("CPRX.HusReason")))) {
        ui.notifications.error(game.i18n.localize("CPRX.EddiesNotWritable"));
        return;
      }
      await markMovement(this.actor, {
        id: foundry.utils.randomID(),
        when: now(), world: timeWorld(),
        amount: pay,
        reason: game.i18n.localize("CPRX.HusReason"),
        counterpart: APP_PURCHASABLE.hustool.maker
      });
    }

    const entries = readEntries(this.actor, "hustool");
    await writeEntries(this.actor, "hustool",
      addHustool(entries, { id: foundry.utils.randomID(), when: now(), world: timeWorld(), outcome, pay, work }));

    const advanced = await advanceTime(HUSTOOL_DURATION);

    await announce(this.actor, "fa-solid fa-hand-holding-dollar",
      APP_PURCHASABLE.hustool.name,
      (work ? `${game.i18n.localize(`CPRX.HusJob_${work}`)} — ` : "")
      + game.i18n.format(`CPRX.HusOutcome${outcome.charAt(0).toUpperCase()}${outcome.slice(1)}`, {
        pay, minutes: HUSTOOL_DURATION / 60
      }) + (advanced ? ` ${game.i18n.localize("CPRX.TimeAdvanced")}` : ""),
      [die]);

    this.render();
  },
};
