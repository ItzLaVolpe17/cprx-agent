/**
 * Corp Link: company archive, badges, installation.
 *
 * Methods of the `AgentMaster` class: they are mounted on the class in
 * `console.js` with `mix()`, so `this` is the window as if they were
 * written inside it. `actions` are the static methods (the `data-action`
 * handlers), `methods` the instance ones.
 */
import {
  MODULE, now
} from "../common.js";
import {
  listPlayers
} from "../network.js";
import {
  labelWhen, timeWorld
} from "../clock.js";
import {
  identity
} from "../character.js";
import {
  COLORS_CORP, CORPORATIONS, CORP_TYPES, LEVEL_CORP_MAX, corpArchive,
  writeCorpArchive, statusCorp
} from "../corp.js";
import {
  appInstalled, appOwned
} from "../data.js";
import {
  Agent
} from "../phone.js";

export const methods = {

  /**
   * The company archive and the table's badges. **Corp Link is run entirely
   * from here**: the App has not a single write button.
   *
   * The third shared archive after the NCPD records and the City Database,
   * and for the same reason: an Arasaka notice belongs to no character.
   * Only the master writes it — a player calling `writeCorpArchive()`
   * would fail silently.
   *
   * Three kinds in one archive: notices on the board, areas with their level
   * threshold, assignments with their pay. Keeping them in three settings
   * meant the same code three times.
   *
   * Below, whoever has a badge — and that is where it is assigned:
   * Corporation, level, suspension. A player does not hire themselves at
   * Arasaka.
   */
  _contextCorp() {
    const entries = corpArchive();
    const open = this.status.file
      ? (this.status.file === "new" ? {} : entries.find(v => v.id === this.status.file) ?? {})
      : null;

    const nameCorp = (key) =>
      key === "*" ? game.i18n.localize("CPRX.CorpAll")
        : (CORPORATIONS[key]?.name ?? key);

    // The list of Corporations is needed twice — in the archive form and on
    // every badge row — and in both cases with the empty entry at the top:
    // there it means "none", here "all of them".
    const listCorp = (choice, first) => [
      first,
      ...Object.entries(CORPORATIONS).map(([key, def]) => ({
        key, name: def.name, choice: key === choice
      }))
    ];

    const badge = [];
    for (const actor of listPlayers()) {
      const corp = statusCorp(actor);
      badge.push({
        actor: actor.id,
        name: identity(actor).handle,
        corp: corp.choice ? corp.name : "",
        hasCorp: corp.choice,
        number: corp.badge,
        enabled: corp.enabled,
        // Who has the App installed: without it, nobody sees the badge.
        hasApp: appInstalled(actor).includes("corp"),
        corporations: listCorp(corp.key, {
          key: "",
          name: game.i18n.localize("CPRX.CorpNo"),
          choice: !corp.choice || corp.homebrew
        }),
        nameFree: corp.homebrew ? corp.name : "",
        levels: Array.from({ length: LEVEL_CORP_MAX }, (_, i) => ({
          value: i + 1,
          chosen: corp.choice && i + 1 === corp.level
        }))
      });
    }

    return {
      viewMasterCorp: true,
      empty: entries.length === 0,
      entries: entries.map(v => ({
        id: v.id,
        title: v.title || "—",
        row: [game.i18n.localize(CORP_TYPES[v.type ?? "notice"]?.label ?? "CPRX.CorpBoard"),
               nameCorp(v.corp), v.tag, labelWhen(v)].filter(Boolean).join(" · ")
      })),
      badge,
      hasBadge: badge.length > 0,
      sheet: open ? {
        new: this.status.file === "new",
        id: open.id ?? "",
        title: open.title ?? "",
        text: open.text ?? "",
        tag: open.tag ?? "",
        level: Number(open.level) || 1,
        amount: Number(open.amount) || 0,
        types: Object.entries(CORP_TYPES).map(([key, def]) => ({
          key,
          label: game.i18n.localize(def.label),
          chosen: key === (open.type ?? "notice")
        })),
        // "All" at the top: a notice concerning anyone with a badge is the most
        // frequent case, not an exception.
        corporations: listCorp(open.corp, {
          key: "*",
          name: game.i18n.localize("CPRX.CorpAll"),
          choice: (open.corp ?? "*") === "*"
        })
      } : null
    };
  },
};

export const actions = {

  /* --- Corp Link: archivio aziendale e badge --- */

  async _onCorpNoticeSave() {
    const read = (name) => (this.element.querySelector(`[name="${name}"]`)?.value ?? "").trim();
    const title = read("corpTitle");
    if (!title) {
      ui.notifications.warn(game.i18n.localize("CPRX.FieldRequired"));
      return;
    }

    const type = CORP_TYPES[read("corpType")] ? read("corpType") : "notice";
    const data = {
      type,
      title,
      text: read("corpText"),
      tag: read("corpTag"),
      corp: read("corpRecipient") || "*",
      // An access carries the threshold, an assignment the pay: the two keys
      // stay on the entry even when nobody reads them, and they cost less
      // than three archives to keep in line.
      level: Math.max(1, Math.min(LEVEL_CORP_MAX, Number(read("corpLevelArea")) || 1)),
      amount: Math.max(0, Math.floor(Number(read("corpAmount")) || 0))
    };

    const entries = corpArchive();
    if (this.status.file === "new") {
      entries.push({ id: foundry.utils.randomID(), when: now(), world: timeWorld(), ...data });
    } else {
      const index = entries.findIndex(v => v.id === this.status.file);
      if (index >= 0) entries[index] = { ...entries[index], ...data };
    }

    await writeCorpArchive(entries);
    this.status.file = null;
    this.render();
  },

  async _onCorpNoticeRemove(event, target) {
    const id = target.dataset.id;
    await writeCorpArchive(corpArchive().filter(v => v.id !== id));
    if (this.status.file === id) this.status.file = null;
    this.render();
  },


  /**
   * Assigns the badge: Corporation and level. The master owns every sheet,
   * so it writes directly — no envelope, as for the bank's credit.
   *
   * The name written by hand wins over the list: if you took up the pen, it
   * is what you wanted. With the list on "none" and the field empty the
   * badge is removed altogether.
   */
  async _onCorpAssign(event, target) {
    const actor = game.actors.get(target.dataset.actor);
    if (!actor) return;

    const row = target.closest("[data-row]") ?? this.element;
    const read = (name) => (row.querySelector(`[name="${name}"]`)?.value ?? "").trim();

    const key = CORPORATIONS[read("corpWhich")] ? read("corpWhich") : "";
    const name = read("corpNameFree");
    const current = actor.getFlag(MODULE, "corp") ?? {};

    await actor.setFlag(MODULE, "corp", {
      ...current,
      key: name ? "" : key,
      name: name || "",
      color: name ? (current.color || COLORS_CORP[0]) : "",
      level: Math.max(1, Math.min(LEVEL_CORP_MAX, Number(read("corpLevelBadge")) || 2))
    });

    Agent.instances.get(actor.id)?.refresh();
    this.render();
  },

  /**
   * Suspends or reactivates a badge. A suspended badge opens nothing any
   * more: that is the point of suspending it, and the company does it —
   * which at the table is the master.
   */
  async _onCorpSuspend(event, target) {
    const actor = game.actors.get(target.dataset.actor);
    if (!actor) return;

    const current = actor.getFlag(MODULE, "corp") ?? {};
    await actor.setFlag(MODULE, "corp", { ...current, enabled: current.enabled === false });
    Agent.instances.get(actor.id)?.refresh();
    this.render();
  },

  /**
   * Installs or removes Corp Link on someone's Agent. It is the App the
   * employer puts there, so the button lives here and not in the player's
   * Store. It stays bought forever, like every App: removing it is removing
   * it from the screen.
   */
  async _onCorpApp(event, target) {
    const actor = game.actors.get(target.dataset.actor);
    if (!actor) return;

    const installed = appInstalled(actor);
    const ce = installed.includes("corp");

    if (ce) {
      await actor.setFlag(MODULE, "appInstalled", installed.filter(c => c !== "corp"));
    } else {
      await actor.setFlag(MODULE, "appOwned",
        [...new Set([...appOwned(actor), "corp"])]);
      await actor.setFlag(MODULE, "appInstalled", [...installed, "corp"]);
    }

    Agent.instances.get(actor.id)?.refresh();
    this.render();
  },
};
