/**
 * Ask Alex Anything.
 *
 * Metodi della classe `Agent`: si montano sulla classe in
 * `finestra.js` con `mescola()`, quindi `this` e' la finestra come se
 * fossero scritti dentro. `azioni` sono i metodi statici (i gestori di
 * `data-action`), `metodi` quelli dell'istanza.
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
  /* Le App del DLC «Tutto sugli Agent»                                */
  /* ---------------------------------------------------------------- */

  /**
   * Ask Alex Anything: «permette di cercare ed esaminare informazioni sulla
   * CitiNet locale». La CitiNet locale, qui, e' il **Database Urbano** —
   * l'archivio che il master compila dalla console. Alex non inventa un
   * secondo archivio: cerca in quello, ed e' il motivo per cui e' gratis e
   * utile solo a un tavolo che il database lo riempie.
   *
   * Il riassunto e' il conto delle fonti, non un testo generato: quello che
   * l'App sa dire e' quante voci ha trovato e in quali categorie.
   */
  _contextAlex() {
    const text = (this.status.ricerca ?? "").trim();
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
    // Le fonti che hanno prodotto qualcosa: e' tutto quello che si puo'
    // dire onestamente sulla «confidenza» di una ricerca.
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

    // Prima di cercare: le categorie del Database Urbano che hanno voci, e
    // le ultime ricerche. Un campo vuoto e basta non dice cosa c'e' dentro.
    const accounts = {};
    for (const v of db) if (v.category) accounts[v.category] = (accounts[v.category] ?? 0) + 1;
    const data = this.actor.getFlag(MODULE, "alex") ?? {};
    const last = data.last;

    return {
      viewAlex: true,
      ricerca: this.status.ricerca ?? "",
      alexBonus: bonusLibrarySearch(this.actor),
      alexBig: statusBigIaaa(this.actor),
      alexHaDb: db.length + garden.length + calendar.length > 0,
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
      // L'ultimo tiro resta qui, accanto alla tabella dei VD del manuale:
      // il VD lo sceglie il master, l'App dice dove arriva il numero.
      alexLast: last ? {
        total: last.total,
        dettaglio: `${last.die} + ${last.modifier}`,
        search: last.search,
        when: momentText(moment(last)),
        thresholds: DV_LEVELS.map(l => ({
          dv: l.dv, name: game.i18n.localize(l.key), superata: last.total >= l.dv
        }))
      } : null
    };
  },
};

export const actions = {

  /* ---------------------------------------------------------------- */
  /* Le App del DLC «Tutto sugli Agent»                                */
  /* ---------------------------------------------------------------- */

  /**
   * Alex cerca nel Database Urbano e tira Archivistica. Il tiro e' vero —
   * STAT + abilita' + il bonus dell'Agent — e il bonus e' +2, o +3 con Big
   * IAAA installata.
   */
  async _onAlexSearch() {
    this.status.ricerca = this.element.querySelector('[name="ricerca"]')?.value ?? "";
    this.status.alexCategory = "";
    this._scroll = 0;
    // Le ricerche recenti stanno sulla scheda: si scrivono solo se e' tua.
    if (this.canWrite && this.status.ricerca.trim()) {
      const data = this.actor.getFlag(MODULE, "alex") ?? {};
      await this.actor.setFlag(MODULE, "alex", {
        ...data, recent: addRecent(data.recent, this.status.ricerca, timeWorld())
      });
    }
    this.render();
  },

  /** Una categoria del Database Urbano, o una ricerca recente. */
  _onAlexShortcut(event, target) {
    if (target.dataset.category !== undefined) {
      const stessa = this.status.alexCategory === target.dataset.category;
      this.status.alexCategory = stessa ? "" : target.dataset.category;
      this.status.ricerca = "";
    } else {
      this.status.ricerca = target.dataset.text ?? "";
      this.status.alexCategory = "";
    }
    this._scroll = 0;
    this.render();
  },

  /** Torna alla schermata d'apertura di Alex. */
  _onAlexClear() {
    this.status.ricerca = "";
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
        search: (this.status.ricerca ?? "").trim(), when: now(), world: timeWorld()
      } });
    }

    await announce(this.actor, "fa-solid fa-magnifying-glass-chart",
      APP_PURCHASABLE.alex.name,
      game.i18n.format("CPRX.AlexRollResult", {
        search: (this.status.ricerca ?? "").trim() || game.i18n.localize("CPRX.AlexWithoutKey"),
        total: roll.total,
        die: roll.die,
        modifier: roll.modifier,
        bonus
      }));

    this.render();
  },
};
