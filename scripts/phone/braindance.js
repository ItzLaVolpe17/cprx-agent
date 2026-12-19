/**
 * Braindance Player.
 *
 * Methods of the `Agent` class: they are mounted on the class in
 * `phone.js` with `mix()`, so `this` is the window as if they
 * were written inside it. `actions` are the static methods (the
 * `data-action` handlers), `methods` the instance ones.
 */
import {
  APP_PURCHASABLE, MODULE
} from "../common.js";
import {
  numberOf
} from "../network.js";
import {
  announce
} from "../traffic.js";
import {
  stat, rollCpr
} from "../character.js";
import {
  advanceTime
} from "../time.js";
import {
  BD_FILTERS, BD_GENRES, NAMES_RESIST, bdArchive, genreBd, waveBd,
  statusBraindance, dvBd
} from "../braindance.js";

export const methods = {

  /* --- Braindance Player -------------------------------------------- */

  /**
   * The player. The library is the shared archive filtered on one's own
   * number: the shards going round the city (`to: "*"`) plus those that
   * reached you. There is no write button in the App, for the same reason
   * there is none in the NCPD — what is inside a recording is not decided by
   * whoever watches it.
   *
   * The five sensory filters live on the flag and do nothing by themselves:
   * they end up written on the chat card, and from there it is the table
   * that decides what having watched a black BD with senses open means.
   * It is the same choice as downtime — labels, not mechanics.
   */
  _contextBraindance() {
    const myNumber = numberOf(this.actor);
    const status = statusBraindance(this.actor);
    const library = bdArchive(myNumber);

    // The chosen shard, falling back to the first in the library: opening the
    // player on an empty deck when you have four recordings in your
    // pocket tells nobody anything.
    const current = library.find(v => v.id === status.shard) ?? library[0] ?? null;
    const genre = current ? genreBd(current) : null;

    const minutes = (v) => Math.max(1, Math.floor(Number(v?.duration) || 1));
    const duration = (v) => `${minutes(v)}:00`;

    return {
      viewBraindance: true,
      bdEmpty: library.length === 0,
      bdHasShard: !!current,
      bdCanWrite: this.canWrite,
      bdTitle: current?.title ?? "",
      bdAuthor: current?.author ?? "",
      bdCaption: current?.meta ?? "",
      bdGenre: genre ? game.i18n.localize(BD_GENRES[genre].label) : "",
      bdGenreKey: genre,
      bdIllegal: genre === "illegal",
      bdDuration: current ? duration(current) : "0:00",
      bdWave: current ? waveBd(current.id) : [],
      bdDv: current ? dvBd(current) : 0,
      bdNotice: current ? game.i18n.localize(BD_GENRES[genre].notice) : "",
      bdSeen: !!current && status.seen.includes(current.id),
      bdFilters: BD_FILTERS.map(key => ({
        key,
        label: game.i18n.localize(`CPRX.BdFilter${key.charAt(0).toUpperCase()}${key.slice(1)}`),
        on: status.filters[key]
      })),
      bdLibrary: library.map(v => ({
        id: v.id,
        title: v.title || "—",
        author: v.author || "",
        meta: [game.i18n.localize(BD_GENRES[genreBd(v)].label),
               `${minutes(v)}′`, v.meta].filter(Boolean).join(" · "),
        genre: genreBd(v),
        current: v.id === current?.id,
        seen: status.seen.includes(v.id)
      }))
    };
  },
};

export const actions = {

  /* --- Braindance Player -------------------------------------------- */

  async _onBdChoose(event, target) {
    if (!this.canWrite) return;
    const status = statusBraindance(this.actor);
    await this.actor.setFlag(MODULE, "braindance", { ...status, shard: target.dataset.id });
    this.render();
  },

  /**
   * Back and forth in the library. The player has the prototype's three
   * buttons, but here there is nothing to fast-forward inside a
   * recording: what changes is the shard.
   */
  async _onBdSkip(event, target) {
    if (!this.canWrite) return;

    const library = bdArchive(numberOf(this.actor));
    if (!library.length) return;

    const status = statusBraindance(this.actor);
    const where = Math.max(0, library.findIndex(v => v.id === status.shard));
    const step = target.dataset.toward === "back" ? -1 : 1;
    const next = library[(where + step + library.length) % library.length];

    await this.actor.setFlag(MODULE, "braindance", { ...status, shard: next.id });
    this.render();
  },

  async _onBdFilter(event, target) {
    if (!this.canWrite) return;

    const key = target.dataset.filter;
    if (!BD_FILTERS.includes(key)) return;

    const status = statusBraindance(this.actor);
    await this.actor.setFlag(MODULE, "braindance", {
      ...status,
      filters: { ...status.filters, [key]: !status.filters[key] }
    });
    this.render();
  },

  /**
   * Playing a shard. Three things, in this order:
   *
   * 1. world time advances by the recording's length, with the
   *    usual rule — only if a GM presses, like 4Tify and HusTool;
   * 2. if the shard has a threshold it rolls **WILL + Resist Torture/Drugs**,
   *    which is the only check the rulebook really hands to whoever
   *    puts raw stuff in their head;
   * 3. the chat card says what you saw and which senses you had open.
   *
   * The roll decides nothing by itself: it puts the total next to the DV and
   * leaves both to the table, exactly like Sentinel's counter-scan.
   */
  async _onBdPlay() {
    if (!this.canWrite) return;

    const status = statusBraindance(this.actor);
    const library = bdArchive(numberOf(this.actor));
    const shard = library.find(v => v.id === status.shard) ?? library[0];
    if (!shard) return;

    const minutes = Math.max(1, Math.floor(Number(shard.duration) || 1));
    const advanced = await advanceTime(minutes * 60);

    const lit = BD_FILTERS.filter(c => status.filters[c])
      .map(c => game.i18n.localize(`CPRX.BdFilter${c.charAt(0).toUpperCase()}${c.slice(1)}`));

    const rows = [
      shard.text || game.i18n.localize("CPRX.BdWithoutText"),
      game.i18n.format("CPRX.BdSenses", {
        senses: lit.length ? lit.join(", ") : game.i18n.localize("CPRX.BdNoSense")
      })
    ];

    const dv = dvBd(shard);
    if (dv > 0) {
      const skill = (this.actor.items ?? []).find(i =>
        /skill/i.test(i.type ?? "") && NAMES_RESIST.test(i.name ?? ""));
      const level = Number(skill?.system?.level ?? 0) || 0;
      const base = stat(this.actor, skill?.system?.stat ?? "will");

      const roll = await rollCpr(base + level);
      rows.push(game.i18n.format("CPRX.BdTest", {
        total: roll.total, die: roll.die, modifier: roll.modifier, dv: dv
      }));
      rows.push(game.i18n.localize(roll.total >= dv ? "CPRX.BdHeldOut" : "CPRX.BdGaveIn"));
    }

    if (advanced) rows.push(game.i18n.localize("CPRX.TimeAdvanced"));

    await this.actor.setFlag(MODULE, "braindance", {
      ...status,
      shard: shard.id,
      seen: [...new Set([...status.seen, shard.id])].slice(-100)
    });

    await announce(this.actor, APP_PURCHASABLE.braindance.icon,
      `${APP_PURCHASABLE.braindance.name} · ${shard.title}`, rows.join(" "));

    this.render();
  },
};
