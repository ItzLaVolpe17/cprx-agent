/**
 * The table: who plays, reputation, impersonating an actor.
 *
 * Methods of the `AgentMaster` class: they are mounted on the class in
 * `console.js` with `mix()`, so `this` is the window as if they were
 * written inside it. `actions` are the static methods (the `data-action`
 * handlers), `methods` the instance ones.
 */
import {
  listPlayers, numberOf, writeListPlayers
} from "../network.js";
import {
  levelRep, moveReputation, findReputation
} from "../reputation.js";
import {
  Agent
} from "../phone.js";

export const methods = {

  /**
   * Who the players are, which sheet the master wants to speak with, and
   * their reputation.
   *
   * REP lives here and not in a tab of its own because it is one row per
   * person, like the number: a whole tab for a `+1` with a reason would
   * have been a tab for nothing.
   */
  _contextTable() {
    const inside = new Set(listPlayers().map(a => a.id));
    return {
      viewMasterTable: true,
      players: listPlayers().map(a => {
        const { value } = findReputation(a);
        return {
          id: a.id, name: a.name, number: numberOf(a) || "—",
          repNote: value !== null,
          rep: value,
          repLevel: value === null ? "" : game.i18n.localize(levelRep(value).label)
        };
      }),
      empty: inside.size === 0,
      // Candidates: every actor with a number who is not already at the table.
      candidates: game.actors
        .filter(a => !inside.has(a.id))
        .map(a => ({ id: a.id, name: a.name, number: numberOf(a) || "—" }))
        .sort((a, b) => a.name.localeCompare(b.name))
    };
  },
};

export const actions = {

  /**
   * Moves someone's reputation. The reason is written, and it is not
   * optional: the system's log has the column, and a row without a reason
   * means nothing to anyone six months later.
   *
   * The master owns every sheet, so it writes directly — and goes through
   * `deltaLedgerProperty()`, which updates value and log together.
   */
  async _onRepMove(event, target) {
    const actor = game.actors.get(target.dataset.id);
    if (!actor) return;

    const howMuch = Number(target.dataset.howMuch);
    const reason = (this.element.querySelector(
      `[name="repReason-${target.dataset.id}"]`)?.value ?? "").trim();

    if (!(await moveReputation(actor, howMuch, reason))) {
      ui.notifications.warn(game.i18n.localize("CPRX.RepNotWritable"));
      return;
    }

    const field = this.element.querySelector(`[name="repReason-${target.dataset.id}"]`);
    if (field) field.value = "";

    Agent.instances.get(actor.id)?.refresh();
    this.render();
  },

  async _onAddPlayer(event, target) {
    const chosen = this.element.querySelector('[name="candidate"]')?.value || target.dataset.id;
    if (!chosen) return;
    const ids = [...new Set([...listPlayers().map(a => a.id), chosen])];
    await writeListPlayers(ids);
    this.render();
  },

  async _onRemovePlayer(event, target) {
    await writeListPlayers(listPlayers().map(a => a.id).filter(id => id !== target.dataset.id));
    this.render();
  },

  /** Opens an actor's real Agent: from there the master writes as them. */
  _onImpersonate(event, target) {
    const actor = game.actors.get(target.dataset.id);
    if (actor) Agent.open(actor);
  },
};
