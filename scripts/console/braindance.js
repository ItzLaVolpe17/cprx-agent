/**
 * The braindance shard library.
 *
 * Methods of the `AgentMaster` class: they are mounted on the class in
 * `console.js` with `mix()`, so `this` is the window as if they were
 * written inside it. `actions` are the static methods (the `data-action`
 * handlers), `methods` the instance ones.
 */
import {
  now
} from "../common.js";
import {
  actorForNumber, listPlayers, numberOf
} from "../network.js";
import {
  timeWorld
} from "../clock.js";
import {
  identity
} from "../character.js";
import {
  BD_GENRES, bdArchive, genreBd, writeBdArchive, dvBd
} from "../braindance.js";

export const methods = {

  /**
   * The braindance shard library. The fourth shared archive, and the same
   * rule as the other three holds: what is inside a recording is written by
   * the master, and the App has no button to add one.
   *
   * A shard can go around the city (`to: "*"`) or have reached a single
   * number — the same shape as the company archive, where an entry with
   * `corp: "*"` holds for anyone with a badge.
   *
   * The DV is optional: left at zero the genre's holds, and a black BD
   * added in a hurry still asks for the test.
   */
  _contextBraindance() {
    const entries = bdArchive();
    const open = this.status.file
      ? (this.status.file === "new" ? {} : entries.find(v => v.id === this.status.file) ?? {})
      : null;

    // The table's numbers, plus "to anyone" at the top: a shard going round
    // the city is the normal case, not the exception.
    const recipients = [
      { key: "*", name: game.i18n.localize("CPRX.BdAnyone"), choice: (open?.to ?? "*") === "*" }
    ];
    for (const actor of listPlayers()) {
      const number = numberOf(actor);
      if (!number) continue;
      recipients.push({
        key: number,
        name: `${identity(actor).handle} · ${number}`,
        choice: open?.to === number
      });
    }

    const nameTo = (a) => a && a !== "*"
      ? (identity(actorForNumber(a)).handle || a)
      : game.i18n.localize("CPRX.BdAnyone");

    return {
      viewMasterBd: true,
      empty: entries.length === 0,
      entries: entries.map(v => ({
        id: v.id,
        title: v.title || "—",
        // "DV 0" on a legal recording is not data, it is noise: the threshold
        // is written only when there is one.
        row: [game.i18n.localize(BD_GENRES[genreBd(v)].label),
               `${Math.max(1, Math.floor(Number(v.duration) || 1))}′`,
               dvBd(v) ? `VD ${dvBd(v)}` : null,
               nameTo(v.to), v.author].filter(Boolean).join(" · ")
      })),
      sheet: open ? {
        new: this.status.file === "new",
        id: open.id ?? "",
        title: open.title ?? "",
        author: open.author ?? "",
        meta: open.meta ?? "",
        text: open.text ?? "",
        duration: Math.max(1, Math.floor(Number(open.duration) || 5)),
        dv: Number(open.dv) || 0,
        genres: Object.entries(BD_GENRES).map(([key, def]) => ({
          key,
          label: game.i18n.localize(def.label),
          chosen: key === genreBd(open)
        })),
        recipients
      } : null
    };
  },
};

export const actions = {

  /* --- Braindance: the shard library --- */

  async _onBdSave() {
    const read = (name) => (this.element.querySelector(`[name="${name}"]`)?.value ?? "").trim();
    const title = read("bdTitle");
    if (!title) {
      ui.notifications.warn(game.i18n.localize("CPRX.FieldRequired"));
      return;
    }

    const data = {
      title,
      author: read("bdAuthor"),
      meta: read("bdCaption"),
      text: read("bdText"),
      genre: BD_GENRES[read("bdGenre")] ? read("bdGenre") : "legal",
      duration: Math.max(1, Math.floor(Number(read("bdDuration")) || 5)),
      // Zero means "the genre's": `dvBd()` takes care of it, and a black BD
      // added without touching the field still asks for the test.
      dv: Math.max(0, Math.floor(Number(read("bdDv")) || 0)),
      to: read("bdRecipient") || "*"
    };

    const entries = bdArchive();
    if (this.status.file === "new") {
      entries.push({ id: foundry.utils.randomID(), when: now(), world: timeWorld(), ...data });
    } else {
      const index = entries.findIndex(v => v.id === this.status.file);
      if (index >= 0) entries[index] = { ...entries[index], ...data };
    }

    await writeBdArchive(entries);
    this.status.file = null;
    this.render();
  },

  async _onBdRemove(event, target) {
    const id = target.dataset.id;
    await writeBdArchive(bdArchive().filter(v => v.id !== id));
    if (this.status.file === id) this.status.file = null;
    this.render();
  },
};
