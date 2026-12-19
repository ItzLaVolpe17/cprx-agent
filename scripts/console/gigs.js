/**
 * The table's gigs.
 *
 * Methods of the `AgentMaster` class: they are mounted on the class in
 * `console.js` with `mix()`, so `this` is the window as if they were
 * written inside it. `actions` are the static methods (the `data-action`
 * handlers), `methods` the instance ones.
 */
import {
  APP, now
} from "../common.js";
import {
  listPlayers
} from "../network.js";
import {
  timeWorld
} from "../clock.js";
import {
  markNotice
} from "../time.js";
import {
  GIG_STATES, recipientsGig, labelStatusGig, gigsEntries,
  writeGigs
} from "../gigs.js";
import {
  AgentMaster
} from "../console.js";

export const methods = {

  /**
   * The table's gigs. A list (open or closed), and the three-step form: for
   * whom, what, pay and status. The status also changes from the row, with
   * a dropdown that writes as soon as it changes — it is what the master
   * touches every session, and opening the form for that was a detour.
   */
  _contextGigs() {
    const closed = this.status.gigFilter === "closed";
    const nameFor = (forWhom) => forWhom === "*"
      ? game.i18n.localize("CPRX.GigForAll")
      : (game.actors.get(forWhom)?.name ?? game.i18n.localize("CPRX.GigForNobody"));
    const optionsStatus = (status) => GIG_STATES.map(s => ({
      value: s, label: labelStatusGig(s), chosen: s === (status ?? "proposed")
    }));

    const rows = gigsEntries()
      .filter(v => {
        const finished = v.status === "done" || v.status === "failed";
        return closed ? finished : !finished;
      })
      .sort((a, b) => (b.created ?? 0) - (a.created ?? 0))
      .map(v => ({
        id: v.id,
        title: v.title || "—",
        client: v.client ?? "",
        reward: v.reward ? `${v.reward} eb` : "",
        details: v.details ?? "",
        status: v.status ?? "proposed",
        forAll: v.for === "*",
        forName: nameFor(v.for),
        states: optionsStatus(v.status)
      }));

    let sheet = null;
    if (this.status.file) {
      const fresh = this.status.file === "new";
      const entry = fresh ? {} : gigsEntries().find(v => v.id === this.status.file) ?? {};
      const forWhom = entry.for ?? "*";
      // For whom: the whole table, or one of the table's characters. If the
      // gig belongs to someone removed from the table, their entry stays in
      // the dropdown: opening the form must not reassign it.
      const people = listPlayers().map(a => ({ value: a.id, name: a.name }));
      if (forWhom !== "*" && !people.some(p => p.value === forWhom) && game.actors.get(forWhom)) {
        people.push({ value: forWhom, name: game.actors.get(forWhom).name });
      }
      sheet = {
        new: fresh,
        id: entry.id ?? "",
        title: entry.title ?? "",
        client: entry.client ?? "",
        reward: entry.reward || "",
        details: entry.details ?? "",
        forAll: forWhom === "*",
        people: people.map(p => ({ ...p, chosen: p.value === forWhom })),
        states: optionsStatus(entry.status)
      };
    }

    return {
      viewMasterGigs: true,
      sheet,
      gigFilters: [
        { key: "open", label: game.i18n.localize("CPRX.GigActive"), active: !closed },
        { key: "closed", label: game.i18n.localize("CPRX.GigCompleted"), active: closed }
      ],
      gigs: rows,
      hasGigs: rows.length > 0,
      tableEmpty: listPlayers().length === 0
    };
  },
};

export const actions = {

  /* --- Incarichi ---------------------------------------------------- */

  /**
   * Notifies whoever has the gig: the whole table or the sheet it is given
   * to. A new gig rings; a status change leaves only the row on the
   * dashboard — the player must know, but there is no need to ring their phone.
   */
  async _notifyGig(entry, key, { ring = false, people = null } = {}) {
    const title = game.i18n.format(key, {
      title: entry.title, status: labelStatusGig(entry.status)
    });
    for (const actor of people ?? recipientsGig(entry)) {
      await markNotice(actor, {
        app: "jobs", icon: APP.jobs.icon, ring,
        title, text: entry.client ?? ""
      });
    }
  },

  async _onGigSave() {
    const read = (name) => (this.element.querySelector(`[name="${name}"]`)?.value ?? "").trim();
    const title = read("gigTitle");
    if (!title) {
      ui.notifications.warn(game.i18n.localize("CPRX.FieldRequired"));
      return;
    }
    const forWhom = read("gigFor") || "*";
    const status = GIG_STATES.includes(read("gigStatus")) ? read("gigStatus") : "proposed";
    const data = {
      title, for: forWhom, status,
      client: read("gigClient"),
      reward: Math.max(0, Number(read("gigReward")) || 0),
      details: read("gigDetails")
    };

    const entries = gigsEntries();
    if (this.status.file === "new") {
      const entry = { id: foundry.utils.randomID(), created: now(), world: timeWorld(), ...data };
      entries.push(entry);
      await writeGigs(entries);
      await AgentMaster._notifyGig(entry, "CPRX.GigNoticeNew", { ring: true });
    } else {
      const index = entries.findIndex(v => v.id === this.status.file);
      if (index < 0) return;
      const first = entries[index];
      const entry = { ...first, ...data };
      entries[index] = entry;
      await writeGigs(entries);

      // Whoever receives it now and did not have it before hears it as new;
      // whoever already had it hears only the status change, if there was one.
      const firstIds = new Set(recipientsGig(first).map(a => a.id));
      const added = recipientsGig(entry).filter(a => !firstIds.has(a.id));
      if (added.length) {
        await AgentMaster._notifyGig(entry, "CPRX.GigNoticeNew", { ring: true, people: added });
      }
      if ((first.status ?? "proposed") !== status) {
        const old = recipientsGig(entry).filter(a => firstIds.has(a.id));
        await AgentMaster._notifyGig(entry, "CPRX.GigNoticeStatus", { people: old });
      }
    }
    this.status.file = null;
    this.render();
  },

  /** The status dropdown on a row: it writes as soon as it changes. */
  async _gigStatus(dropdown) {
    const status = dropdown.value;
    if (!GIG_STATES.includes(status)) return;
    const entries = gigsEntries();
    const index = entries.findIndex(v => v.id === dropdown.dataset.gigStatus);
    if (index < 0 || (entries[index].status ?? "proposed") === status) return;
    entries[index] = { ...entries[index], status };
    await writeGigs(entries);
    await AgentMaster._notifyGig(entries[index], "CPRX.GigNoticeStatus");
    this.render();
  },

  async _onGigRemove(event, target) {
    const confirm = await AgentMaster._askConfirm(
      game.i18n.localize("CPRX.Remove"),
      game.i18n.localize("CPRX.ConfirmRemoveText")
    );
    if (!confirm) return;
    await writeGigs(gigsEntries().filter(v => v.id !== target.dataset.id));
    this.status.file = null;
    this.render();
  },

  _onGigFilter(event, target) {
    this.status.gigFilter = target.dataset.filter;
    this.status.file = null;
    this.render();
  },
};
