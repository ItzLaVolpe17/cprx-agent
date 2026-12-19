/**
 * Il tavolo: chi gioca, la reputazione, impersonare un attore.
 *
 * Metodi della classe `AgentMaster`: si montano sulla classe in
 * `master.js` con `mescola()`, quindi `this` e' la finestra come se
 * fossero scritti dentro. `azioni` sono i metodi statici (i gestori di
 * `data-action`), `metodi` quelli dell'istanza.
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
   * Chi sono i giocatori, con quale scheda il master vuole parlare, e la
   * loro reputazione.
   *
   * La REP sta qui e non in una scheda sua perche' e' una riga per persona,
   * come il numero: una linguetta intera per un `+1` con un motivo sarebbe
   * stata una linguetta per niente.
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
      // Candidati: ogni attore con un numero che non e' gia' in rubrica.
      candidates: game.actors
        .filter(a => !inside.has(a.id))
        .map(a => ({ id: a.id, name: a.name, number: numberOf(a) || "—" }))
        .sort((a, b) => a.name.localeCompare(b.name))
    };
  },
};

export const actions = {

  /**
   * Muove la reputazione di uno. Il motivo si scrive, e non e' un
   * optional: nel registro del sistema la colonna c'e', e una riga senza
   * motivo fra sei mesi non dice niente a nessuno.
   *
   * Il master possiede ogni scheda, quindi scrive diretto — e passa da
   * `deltaLedgerProperty()`, che aggiorna valore e registro insieme.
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

  /** Apre l'Agent vero di un attore: da li' il master scrive come lui. */
  _onImpersonate(event, target) {
    const actor = game.actors.get(target.dataset.id);
    if (actor) Agent.open(actor);
  },
};
