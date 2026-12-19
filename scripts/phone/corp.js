/**
 * Corp Link, the employee portal.
 *
 * Methods of the `Agent` class: they are mounted on the class in
 * `phone.js` with `mix()`, so `this` is the window as if they
 * were written inside it. `actions` are the static methods (the
 * `data-action` handlers), `methods` the instance ones.
 */
import {
  labelWhen
} from "../clock.js";
import {
  lodgings, labelHousing, statusHousing
} from "../housing.js";
import {
  AREAS_CORP, LEVEL_CORP_MAX, corpArchive, statusCorp
} from "../corp.js";
import {
  subscriberTrauma
} from "../blackchrome.js";

export const methods = {

  /**
   * Corp Link: the employee portal. The badge, what it opens for you, what
   * the company has to tell you and what it hands you.
   *
   * **Nothing is written in here.** There is no button: the Corporation
   * and the badge level are assigned by the GM from the console, and
   * notices, accesses and gigs live in the company archive, which is a
   * world setting. It is the same rule as the NCPD — from a phone you do not
   * give yourself an Arasaka badge, just as you do not put yourself in the
   * police records.
   *
   * The only tab that does not read the archive is the benefits one: those
   * are derived from where they already are — corporate housing, Trauma
   * Team subscription, badge level — and a hand-written list would have
   * been a second truth.
   */
  _contextCorp() {
    const corp = statusCorp(this.actor);
    const sheet = this.status.corpSheet ?? "board";

    // Without a badge there is nothing to show and nothing to do:
    // the button to choose no longer exists even for the GM, who
    // assigns the Corporation from the console.
    if (!corp.choice) {
      return { viewCorp: true, corpWithoutBadge: true, userIsGm: game.user.isGM };
    }

    const sheets = [
      { key: "board", label: game.i18n.localize("CPRX.CorpBoard") },
      { key: "accesses", label: game.i18n.localize("CPRX.CorpAccesses") },
      { key: "gigs", label: game.i18n.localize("CPRX.CorpGigs") },
      { key: "benefit", label: game.i18n.localize("CPRX.CorpBenefit") }
    ].map(s => ({ ...s, active: s.key === sheet }));

    const myNumber = corp.key || "*";

    /* --- notice board --- */
    const notices = corpArchive(myNumber, "notice").map(v => ({
      id: v.id,
      title: v.title || "—",
      text: v.text ?? "",
      tag: v.tag ?? "",
      when: labelWhen(v)
    }));

    /* --- accesses: the GM writes the areas, the badge does the comparison.
       Until the GM has written any, the five defaults apply: an App
       that opens empty does not say what it is. */
    const written = corpArchive(myNumber, "access");
    const areas = written.length ? written.map(v => ({
      key: v.id,
      name: v.title || "—",
      note: v.text ?? "",
      level: Math.max(1, Math.min(LEVEL_CORP_MAX, Number(v.level) || 1))
    })) : AREAS_CORP.map(a => ({
      key: a.key,
      name: game.i18n.localize(`CPRX.CorpArea_${a.key}`),
      note: game.i18n.localize(`CPRX.CorpArea_${a.key}_Note`),
      level: a.level
    }));

    const accesses = areas
      .slice()
      .sort((a, b) => a.level - b.level)
      .map(a => ({
        ...a,
        // A suspended badge opens nothing any more: that is the point of suspending it.
        open: corp.enabled && corp.level >= a.level
      }));

    /* --- gigs: the GM puts them in, like the notices --- */
    const gigs = corpArchive(myNumber, "gig").map(v => ({
      id: v.id,
      title: v.title || "—",
      text: v.text ?? "",
      tag: v.tag ?? "",
      amount: Number(v.amount) || 0
    }));

    /* --- benefits: read from where they already are --- */
    const housing = statusHousing(this.actor);
    const benefit = [
      {
        key: "lodging",
        name: game.i18n.localize("CPRX.CorpBenefitLodging"),
        note: labelHousing(lodgings()[housing.lodging]),
        enabled: housing.corporate
      },
      {
        key: "medical",
        name: game.i18n.localize("CPRX.CorpBenefitMedical"),
        note: game.i18n.localize("CPRX.CorpBenefitMedicalNote"),
        enabled: subscriberTrauma(this.actor)
      },
      {
        key: "canteen",
        name: game.i18n.localize("CPRX.CorpBenefitCanteen"),
        note: game.i18n.localize("CPRX.CorpBenefitCanteenNote"),
        enabled: corp.enabled && corp.level >= 2
      },
      {
        key: "severance",
        name: game.i18n.localize("CPRX.CorpBenefitSeverance"),
        note: game.i18n.localize("CPRX.CorpBenefitSeveranceNote"),
        enabled: corp.enabled && corp.level >= 4
      }
    ];

    return {
      viewCorp: true,
      corpSetup: false,
      corp,
      // The App is named after the Corporation: on an Arasaka employee's
      // phone the icon says «Arasaka», not «Corp Link». The product
      // name stays in the shop window, where you are the one buying it.
      labelApp: corp.name,
      corpSheets: sheets,
      corpSheet: sheet,
      corpBoardOpen: sheet === "board",
      corpAccessesOpen: sheet === "accesses",
      corpGigsOpen: sheet === "gigs",
      corpBenefitOpen: sheet === "benefit",
      notices,
      hasNotices: notices.length > 0,
      accesses,
      gigs,
      hasGigs: gigs.length > 0,
      benefit,
      corpStatus: game.i18n.localize(corp.enabled ? "CPRX.CorpValid" : "CPRX.CorpSuspended"),
      corpHasSheet: !!corp.hq
    };
  },
};

export const actions = {

  /* --- Corp Link ----------------------------------------------------- */

  /**
   * The only thing you press in Corp Link: changing tab. There is
   * nothing else, on purpose — the Corporation and the badge level are
   * assigned by the GM from the console, notices, accesses and gigs are
   * written by the GM in the company archive. From a phone you do not give
   * yourself an Arasaka badge, just as you do not put yourself in the police records.
   */
  _onCorpSheet(event, target) {
    this.status.corpSheet = target.dataset.sheet;
    this._scroll = 0;
    this.render();
  },
};
