/**
 * Gli incarichi del tavolo.
 *
 * Metodi della classe `AgentMaster`: si montano sulla classe in
 * `master.js` con `mescola()`, quindi `this` e' la finestra come se
 * fossero scritti dentro. `azioni` sono i metodi statici (i gestori di
 * `data-action`), `metodi` quelli dell'istanza.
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
   * Gli incarichi del tavolo. Elenco (aperti o chiusi), e il modulo a tre
   * passi: per chi, cosa, paga e stato. Lo stato si cambia anche dalla riga,
   * con una tendina che scrive appena cambia — e' la cosa che il master
   * tocca a ogni sessione, e aprire il modulo per quello era un giro.
   */
  _contextGigs() {
    const closed = this.status.gigFilter === "closed";
    const nameFor = (per) => per === "*"
      ? game.i18n.localize("CPRX.GigForAll")
      : (game.actors.get(per)?.name ?? game.i18n.localize("CPRX.GigForNobody"));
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
      const per = entry.for ?? "*";
      // Per chi: tutto il tavolo, o uno dei personaggi del tavolo. Se
      // l'incarico e' di qualcuno che dal tavolo e' stato tolto, la sua
      // voce resta nella tendina: aprire il modulo non deve riassegnarlo.
      const people = listPlayers().map(a => ({ value: a.id, name: a.name }));
      if (per !== "*" && !people.some(p => p.value === per) && game.actors.get(per)) {
        people.push({ value: per, name: game.actors.get(per).name });
      }
      sheet = {
        new: fresh,
        id: entry.id ?? "",
        title: entry.title ?? "",
        client: entry.client ?? "",
        reward: entry.reward || "",
        details: entry.details ?? "",
        forAll: per === "*",
        people: people.map(p => ({ ...p, chosen: p.value === per })),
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
      haGigs: rows.length > 0,
      tableEmpty: listPlayers().length === 0
    };
  },
};

export const actions = {

  /* --- Incarichi ---------------------------------------------------- */

  /**
   * Avvisa chi ha l'incarico: tutto il tavolo o la scheda a cui e' dato.
   * Un incarico nuovo squilla; un cambio di stato lascia solo la riga nel
   * quadro — chi gioca lo deve sapere, ma non serve suonargli il telefono.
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
    const per = read("gigFor") || "*";
    const status = GIG_STATES.includes(read("gigStatus")) ? read("gigStatus") : "proposed";
    const data = {
      title, for: per, status,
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

      // Chi lo riceve adesso e prima non l'aveva lo sente come nuovo; chi
      // l'aveva gia' sente solo il cambio di stato, se c'e' stato.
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

  /** La tendina dello stato su una riga: scrive appena cambia. */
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
