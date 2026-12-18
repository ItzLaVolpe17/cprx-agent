/**
 * Il tavolo: chi gioca, la reputazione, impersonare un attore.
 *
 * Metodi della classe `AgentMaster`: si montano sulla classe in
 * `master.js` con `mescola()`, quindi `this` e' la finestra come se
 * fossero scritti dentro. `azioni` sono i metodi statici (i gestori di
 * `data-action`), `metodi` quelli dell'istanza.
 */
import {
  elencoGiocatori, numeroDi, scriviElencoGiocatori
} from "../rete.js";
import {
  livelloRep, muoviReputazione, trovaReputazione
} from "../personaggio.js";
import {
  Agent
} from "../finestra.js";

export const metodi = {

  /**
   * Chi sono i giocatori, con quale scheda il master vuole parlare, e la
   * loro reputazione.
   *
   * La REP sta qui e non in una scheda sua perche' e' una riga per persona,
   * come il numero: una linguetta intera per un `+1` con un motivo sarebbe
   * stata una linguetta per niente.
   */
  _contestoTavolo() {
    const dentro = new Set(elencoGiocatori().map(a => a.id));
    return {
      vistaMasterTavolo: true,
      giocatori: elencoGiocatori().map(a => {
        const { valore } = trovaReputazione(a);
        return {
          id: a.id, nome: a.name, numero: numeroDi(a) || "—",
          repNota: valore !== null,
          rep: valore,
          repLivello: valore === null ? "" : game.i18n.localize(livelloRep(valore).etichetta)
        };
      }),
      vuoto: dentro.size === 0,
      // Candidati: ogni attore con un numero che non e' gia' in rubrica.
      candidati: game.actors
        .filter(a => !dentro.has(a.id))
        .map(a => ({ id: a.id, nome: a.name, numero: numeroDi(a) || "—" }))
        .sort((a, b) => a.nome.localeCompare(b.nome))
    };
  },
};

export const azioni = {

  /**
   * Muove la reputazione di uno. Il motivo si scrive, e non e' un
   * optional: nel registro del sistema la colonna c'e', e una riga senza
   * motivo fra sei mesi non dice niente a nessuno.
   *
   * Il master possiede ogni scheda, quindi scrive diretto — e passa da
   * `deltaLedgerProperty()`, che aggiorna valore e registro insieme.
   */
  async _onRepMuovi(event, target) {
    const attore = game.actors.get(target.dataset.id);
    if (!attore) return;

    const quanto = Number(target.dataset.quanto);
    const motivo = (this.element.querySelector(
      `[name="repMotivo-${target.dataset.id}"]`)?.value ?? "").trim();

    if (!(await muoviReputazione(attore, quanto, motivo))) {
      ui.notifications.warn(game.i18n.localize("CPRX.RepNonScrivibile"));
      return;
    }

    const campo = this.element.querySelector(`[name="repMotivo-${target.dataset.id}"]`);
    if (campo) campo.value = "";

    Agent.istanze.get(attore.id)?.aggiorna();
    this.render();
  },

  async _onAggiungiGiocatore(event, target) {
    const scelto = this.element.querySelector('[name="candidato"]')?.value || target.dataset.id;
    if (!scelto) return;
    const ids = [...new Set([...elencoGiocatori().map(a => a.id), scelto])];
    await scriviElencoGiocatori(ids);
    this.render();
  },

  async _onTogliGiocatore(event, target) {
    await scriviElencoGiocatori(elencoGiocatori().map(a => a.id).filter(id => id !== target.dataset.id));
    this.render();
  },

  /** Apre l'Agent vero di un attore: da li' il master scrive come lui. */
  _onImpersona(event, target) {
    const attore = game.actors.get(target.dataset.id);
    if (attore) Agent.apri(attore);
  },
};
