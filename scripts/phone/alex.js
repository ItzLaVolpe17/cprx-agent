/**
 * Ask Alex Anything.
 *
 * Methods of the `Agent` class: they are mounted on the class in
 * `phone.js` with `mix()`, so `this` is the window as if they
 * were written inside it. `actions` are the static methods (the
 * `data-action` handlers), `methods` the instance ones.
 */
import {
  APP, APP_PURCHASABLE, MODULE, now
} from "../common.js";
import {
  moment, momentText, timeWorld
} from "../clock.js";
import {
  announce
} from "../traffic.js";
import {
  stat, rollCpr
} from "../character.js";
import {
  calendarPublic, fromKeyDay, formatDate
} from "../time.js";
import {
  ZIGGURAT_CATEGORIES, zigguratDb
} from "../blackchrome.js";
import {
  NAMES_LIBRARY_SEARCH, DV_LEVELS, addRecent, bonusLibrarySearch,
  searchCitinet, statusBigIaaa
} from "../dlc.js";
import {
  gardenPatch, handleSocial
} from "../garden.js";

export const methods = {

  /* ---------------------------------------------------------------- */
  /* The Apps of the «Tutto sugli Agent» DLC                           */
  /* ---------------------------------------------------------------- */

  /**
   * Ask Alex Anything: «lets you search and examine information on the
   * local CitiNet». The local CitiNet, here, is three public archives the
   * module already has — the **Urban Database** the GM fills in from the
   * console, the Garden posts and the public calendar events. Alex does not
   * invent another archive, and that is why it is free and useful only to a
   * table that fills them.
   *
   * The summary is the count of the sources, not generated text: what the
   * App can say is how many entries it found and in which categories.
   */
  _contextAlex() {
    const text = (this.status.search ?? "").trim();
    const category = this.status.alexCategory ?? "";
    const db = zigguratDb();
    const garden = gardenPatch();
    const calendar = calendarPublic();
    const found = searchCitinet({ text, category, db, garden, calendar });

    const NAMES_SOURCE = {
      db: game.i18n.localize("CPRX.AlexSourceDb"),
      garden: game.i18n.localize("CPRX.AlexSourceGarden"),
      calendar: game.i18n.localize("CPRX.AlexSourceCalendar")
    };
    // The sources that produced something: that is all one can honestly
    // say about the «confidence» of a search.
    const sources = [...new Set(found.map(r => r.source))].map(f => NAMES_SOURCE[f]);

    const row = ({ source, entry: v }) => {
      if (source === "garden") return {
        source: NAMES_SOURCE.garden, icon: APP_PURCHASABLE.garden.icon,
        name: v.author ? handleSocial(v.author) : "—",
        row: momentText(moment(v)),
        text: v.text ?? ""
      };
      if (source === "calendar") {
        const day = fromKeyDay(v.day);
        return {
          source: NAMES_SOURCE.calendar, icon: APP.calendar.icon,
          name: v.title ?? "—",
          row: day ? formatDate(day, { weekday: "short", day: "numeric", month: "short" }) : "",
          text: v.text ?? ""
        };
      }
      return {
        source: NAMES_SOURCE.db, icon: APP_PURCHASABLE.ziggurat.icon,
        name: v.name ?? "—",
        text: v.text ?? "",
        row: [
          game.i18n.localize(ZIGGURAT_CATEGORIES[v.category] ?? v.category ?? ""),
          v.zone, v.city
        ].filter(Boolean).join(" · ")
      };
    };

    // Before searching: the Urban Database categories that have entries, and
    // the latest searches. An empty field alone does not say what is inside.
    const accounts = {};
    for (const v of db) if (v.category) accounts[v.category] = (accounts[v.category] ?? 0) + 1;
    const data = this.actor.getFlag(MODULE, "alex") ?? {};
    const last = data.last;

    return {
      viewAlex: true,
      search: this.status.search ?? "",
      alexBonus: bonusLibrarySearch(this.actor),
      alexBig: statusBigIaaa(this.actor),
      alexHasDb: db.length + garden.length + calendar.length > 0,
      alexSearched: !!text || !!category,
      alexCategoryName: category ? game.i18n.localize(ZIGGURAT_CATEGORIES[category] ?? category) : "",
      alexCategories: Object.entries(ZIGGURAT_CATEGORIES)
        .filter(([key]) => accounts[key])
        .map(([key, label]) => ({
          key, name: game.i18n.localize(label), account: accounts[key], active: key === category
        })),
      alexRecent: (Array.isArray(data.recent) ? data.recent : []).map(r => ({ text: r.text })),
      alexHowMany: found.length,
      alexSources: sources.join(" · "),
      alexResults: found.slice(0, 30).map(row),
      alexTooMany: found.length > 30,
      // The last roll stays here, next to the rulebook's DV table:
      // the GM picks the DV, the App says where the number reaches.
      alexLast: last ? {
        total: last.total,
        detail: `${last.die} + ${last.modifier}`,
        search: last.search,
        when: momentText(moment(last)),
        thresholds: DV_LEVELS.map(l => ({
          dv: l.dv, name: game.i18n.localize(l.key), passed: last.total >= l.dv
        }))
      } : null
    };
  },
};

export const actions = {

  /* ---------------------------------------------------------------- */
  /* The Apps of the «Tutto sugli Agent» DLC                           */
  /* ---------------------------------------------------------------- */

  /**
   * Alex searches the local CitiNet and rolls Library Search. The roll is
   * real — STAT + skill + the Agent's bonus — and the bonus is +2, or +3
   * with Big IAAA installed.
   */
  async _onAlexSearch() {
    this.status.search = this.element.querySelector('[name="search"]')?.value ?? "";
    this.status.alexCategory = "";
    this._scroll = 0;
    // Recent searches live on the sheet: they are written only if it is yours.
    if (this.canWrite && this.status.search.trim()) {
      const data = this.actor.getFlag(MODULE, "alex") ?? {};
      await this.actor.setFlag(MODULE, "alex", {
        ...data, recent: addRecent(data.recent, this.status.search, timeWorld())
      });
    }
    this.render();
  },

  /** An Urban Database category, or a recent search. */
  _onAlexShortcut(event, target) {
    if (target.dataset.category !== undefined) {
      const same = this.status.alexCategory === target.dataset.category;
      this.status.alexCategory = same ? "" : target.dataset.category;
      this.status.search = "";
    } else {
      this.status.search = target.dataset.text ?? "";
      this.status.alexCategory = "";
    }
    this._scroll = 0;
    this.render();
  },

  /** Back to Alex's opening screen. */
  _onAlexClear() {
    this.status.search = "";
    this.status.alexCategory = "";
    this._scroll = 0;
    this.render();
  },

  async _onAlexRoll() {
    const skill = (this.actor.items ?? []).find(i =>
      /skill/i.test(i.type ?? "") && NAMES_LIBRARY_SEARCH.test(i.name ?? ""));
    const level = Number(skill?.system?.level ?? 0) || 0;
    const base = stat(this.actor, skill?.system?.stat ?? "int");
    const bonus = bonusLibrarySearch(this.actor);

    const roll = await rollCpr(base + level + bonus);

    if (this.canWrite) {
      const data = this.actor.getFlag(MODULE, "alex") ?? {};
      await this.actor.setFlag(MODULE, "alex", { ...data, last: {
        total: roll.total, die: roll.die, modifier: roll.modifier, bonus,
        search: (this.status.search ?? "").trim(), when: now(), world: timeWorld()
      } });
    }

    await announce(this.actor, "fa-solid fa-magnifying-glass-chart",
      APP_PURCHASABLE.alex.name,
      game.i18n.format("CPRX.AlexRollResult", {
        search: (this.status.search ?? "").trim() || game.i18n.localize("CPRX.AlexWithoutKey"),
        total: roll.total,
        die: roll.die,
        modifier: roll.modifier,
        bonus
      }));

    this.render();
  },
};
