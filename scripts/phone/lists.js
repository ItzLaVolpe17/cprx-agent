/**
 * Le App con elenco: contatti, incarichi, note. Elenco, modulo, nota aperta.
 *
 * Metodi della classe `Agent`: si montano sulla classe in
 * `finestra.js` con `mescola()`, quindi `this` e' la finestra come se
 * fossero scritti dentro. `azioni` sono i metodi statici (i gestori di
 * `data-action`), `metodi` quelli dell'istanza.
 */
import {
  APP, now, formatNote, checkNote, checksNote, textNote
} from "../common.js";
import {
  normalizeNumber
} from "../network.js";
import {
  labelHidden, initials, numbersHidden
} from "../hiding.js";
import {
  dayOf, moment, momentText, timeWorld
} from "../clock.js";
import {
  labelStatusGig, gigsFor
} from "../gigs.js";
import {
  readEntries, writeEntries
} from "../data.js";
import {
  Agent
} from "../phone.js";

export const methods = {

  _contextList(def, entries) {
    // Un contatto che tiene il numero coperto non mostra niente: ne' nome,
    // ne' recapito, ne' numero. Resta la riga, e resta il collegamento.
    const hiddenNumbers = def.contactable ? numbersHidden(this.actor) : new Set();
    const search = (this.status.ricerca ?? "").trim().toLowerCase();

    const rows = entries.map(v => {
      // I contatti con un numero si chiamano e si messaggiano dall'elenco.
      const number = def.contactable?.(v) ? normalizeNumber(v.number) : null;
      const hidden = !!number && hiddenNumbers.has(number);

      return {
        id: v.id,
        title: hidden ? labelHidden() : def.title(v),
        subtitle: hidden ? "" : def.subtitle(v),
        // Il corpo per intero, non la scia: una nota si legge dall'elenco,
        // e tre righe dicono molto piu' di sessanta caratteri. Senza i
        // segni: l'elenco taglia a tre righe, e un `**` mozzato si legge
        // peggio del testo. Formattata la si legge aprendola.
        body: hidden ? "" : (def.format ? textNote(v.text) : (v.text ?? "")),
        checks: def.format ? checksNote(v.text) : null,
        when: v.created
          ? dayOf(moment(v), { day: "2-digit", month: "short" }).toUpperCase()
          : "",
        status: v.status ?? null,
        fromMaster: !!v.fromMaster,
        number,
        hidden
      };
    })
      // La ricerca gira su quello che si vede gia': una riga coperta porta
      // `???` e una stringa vuota, quindi non c'e' niente da far emergere.
      .filter(r => !search || `${r.title} ${r.subtitle}`.toLowerCase().includes(search));

    return {
      viewList: true,
      formattato: !!def.format,
      labelApp: game.i18n.localize(def.label),
      iconApp: def.icon,
      // Il tasto in fondo dice cosa aggiunge, non «nuova voce»: in Note e'
      // una nota, in rubrica un contatto.
      labelNew: game.i18n.localize(def.new ?? "CPRX.NewEntry"),
      ricerca: this.status.ricerca ?? "",
      empty: rows.length === 0,
      entries: rows
    };
  },

  /**
   * Gli Incarichi. Una scheda per lavoro invece di una riga: committente,
   * descrizione, avanzamento e paga stanno tutti sul lavoro, e in un elenco
   * a righe l'unica cosa che si leggeva era il titolo.
   *
   * L'avanzamento non e' un campo — nessuno lo terrebbe aggiornato: viene
   * dallo stato, che e' l'unica cosa che al tavolo si cambia davvero.
   */
  _contextJobs(def, entries) {
    const PROGRESS = { proposed: 5, progress: 55, done: 100, failed: 100 };
    const closed = this.status.filterGig === "closed";

    // Prima quelli del master, poi i propri. Un incarico del master non si
    // modifica da qui: lo stato lo cambia lui dalla console, e la riga lo
    // dice — «per tutta la squadra» o «solo per te».
    const ofMaster = gigsFor(this.actor)
      .slice()
      .sort((a, b) => (b.created ?? 0) - (a.created ?? 0))
      .map(v => ({ ...v, _master: true }));

    const rows = [...ofMaster, ...entries]
      .filter(v => {
        const finished = v.status === "done" || v.status === "failed";
        return closed ? finished : !finished;
      })
      .map(v => ({
        id: v.id,
        title: def.title(v),
        client: v.client ?? "",
        initial: initials(v.client || def.title(v)),
        details: v.details ?? "",
        reward: v.reward ? `${v.reward} eb` : "",
        status: v.status ?? "proposed",
        labelStatus: labelStatusGig(v.status),
        progress: PROGRESS[v.status] ?? 5,
        fromMaster: !!v.fromMaster || !!v._master,
        ofMaster: !!v._master,
        labelFor: v._master
          ? game.i18n.localize(v.for === "*" ? "CPRX.GigForTeam" : "CPRX.GigForYou")
          : "",
        forTeam: v._master && v.for === "*"
      }));

    return {
      viewJobs: true,
      labelApp: game.i18n.localize(def.label),
      iconApp: def.icon,
      empty: rows.length === 0,
      jobs: rows,
      filtersGig: [
        { key: "open", label: game.i18n.localize("CPRX.GigActive"), active: !closed },
        { key: "closed", label: game.i18n.localize("CPRX.GigCompleted"), active: closed }
      ]
    };
  },

  _contextForm(def, entries) {
    const esistente = this.status.edit === "new"
      ? {}
      : entries.find(v => v.id === this.status.edit) ?? {};

    return {
      viewForm: true,
      labelApp: game.i18n.localize(def.label),
      new: this.status.edit === "new",
      fields: def.fields.map(c => ({
        key: c.key,
        label: game.i18n.localize(c.label),
        requested: !!c.requested,
        value: esistente[c.key] ?? c.default ?? "",
        eText: c.type === "text",
        eNumber: c.type === "number",
        eArea: c.type === "textarea",
        rows: c.rows ?? 4,
        help: c.help ? game.i18n.localize(c.help) : "",
        eSelect: c.type === "select",
        eCheck: c.type === "check",
        on: c.type === "check" && !!esistente[c.key],
        options: (c.options ?? []).map(o => ({
          value: o.value,
          label: game.i18n.localize(o.label),
          selezionato: (esistente[c.key] ?? c.default) === o.value
        }))
      }))
    };
  },

  /**
   * Una nota aperta: il testo formattato per intero, e le caselle che si
   * spuntano toccandole. La matita porta al modulo, e salvando si torna
   * qui — `notaAperta` resta in `stato` mentre si modifica.
   */
  _contextNote(def, note) {
    const checks = checksNote(note.text);
    return {
      viewNote: true,
      labelApp: game.i18n.localize(def.label),
      iconApp: def.icon,
      note: {
        id: note.id,
        title: def.title(note),
        when: note.created ? momentText(moment(note)) : "",
        fromMaster: !!note.fromMaster,
        html: formatNote(note.text, { checkable: this.canWrite, id: note.id }),
        empty: !String(note.text ?? "").trim(),
        checks: checks.totals ? checks : null
      }
    };
  },

  /**
   * Chiudere il modulo di un'App che vive dentro un'altra riporta li', non a
   * un elenco che non esiste: la rubrica sta dentro Phone.
   */
  _backInside() {
    const inside = APP[this.status.app]?.inside;
    if (!inside) return false;
    this._vai(inside, { phoneSheet: "contacts" });
    return true;
  },
};

export const actions = {

  /** Le due pillole sopra gli incarichi: aperti, o gia' chiusi. */
  _onFilterGig(event, target) {
    this.status = { ...this.status, filterGig: target.dataset.filter };
    this._scroll = 0;
    this.render();
  },

  // `data-app` apre il modulo di un'altra App: serve alla rubrica, che vive
  // dentro Phone e non ha un elenco suo da cui partire.
  _onNew(event, target) {
    if (!this.canWrite) return;
    const app = target?.dataset?.app;
    if (app && app !== this.status.app) this.status = { app, edit: "new" };
    else this.status.edit = "new";
    this.render();
  },

  /**
   * Il modulo mostra i campi per esteso, numero compreso: un contatto coperto
   * — quelli salvati prima che la copertura tenesse — non si apre.
   */
  _onEdit(event, target) {
    const app = target.dataset.app || this.status.app;
    const entry = readEntries(this.actor, app).find(v => v.id === target.dataset.id);
    if (app === "contacts" && this._hidden(entry?.number)) {
      ui.notifications.warn(game.i18n.localize("CPRX.ContactHidden"));
      return;
    }

    if (app !== this.status.app) this.status = { app, edit: target.dataset.id };
    else this.status.edit = target.dataset.id;
    this.render();
  },

  _onCancel() {
    if (this._backInside()) return;
    this.status.edit = null;
    this.render();
  },

  _onNoteOpen(event, target) {
    // I tasti dentro la scheda (matita, cestino) hanno la loro azione:
    // ApplicationV2 prende il `data-action` piu' vicino, quindi qui ci si
    // arriva solo toccando la scheda fuori da quei tasti.
    this.status.noteOpen = target.dataset.id;
    this.render();
  },

  _onNoteClose() {
    this.status.noteOpen = null;
    this.render();
  },

  /**
   * Spunta una casella. Rilegge la nota dalla scheda invece di fidarsi di
   * quella resa: se nel frattempo e' cambiata, `spuntaNota()` non tocca una
   * riga che non e' piu' una casella.
   */
  async _onNoteCheck(event, target) {
    if (!this.canWrite) return;
    const app = this.status.app;
    const entries = readEntries(this.actor, app);
    const index = entries.findIndex(v => v.id === target.dataset.id);
    if (index < 0) return;
    const text = checkNote(entries[index].text, Number(target.dataset.row));
    if (text === entries[index].text) return;
    entries[index] = { ...entries[index], text };
    await writeEntries(this.actor, app, entries);
    this.render();
  },

  /* ---------------------------------------------------------------- */
  /* Voci di contatti, lavori, note                                    */
  /* ---------------------------------------------------------------- */

  async _onRemove(event, target) {
    if (!this.canWrite) return;
    const id = target.dataset.id;

    const confirm = await Agent._askConfirm(
      game.i18n.localize("CPRX.ConfirmRemoveTitle"),
      game.i18n.localize("CPRX.ConfirmRemoveText")
    );
    if (!confirm) return;

    const entries = readEntries(this.actor, this.status.app).filter(v => v.id !== id);
    await writeEntries(this.actor, this.status.app, entries);
    if (this.status.noteOpen === id) this.status.noteOpen = null;
    if (this._backInside()) return;
    this.render();
  },

  async _onSave() {
    if (!this.canWrite) return;

    const def = APP[this.status.app];
    const entries = readEntries(this.actor, this.status.app);
    const fresh = this.status.edit === "new";

    const data = {};
    for (const c of def.fields) {
      const field = this.element.querySelector(`[name="${c.key}"]`);
      if (!field) continue;
      if (c.type === "check") data[c.key] = field.checked;
      else if (c.type === "number") data[c.key] = Number(field.value) || 0;
      else if (c.number) data[c.key] = normalizeNumber(field.value);
      else data[c.key] = field.value.trim();
    }

    const required = def.fields.find(c => c.requested);
    if (required && !data[required.key]) {
      ui.notifications.warn(game.i18n.localize("CPRX.FieldRequired"));
      return;
    }

    if (fresh) {
      entries.push({
        id: foundry.utils.randomID(),
        created: now(), world: timeWorld(),
        fromMaster: game.user.isGm && !this.actor.testUserPermission(game.user, "OWNER", { exact: true }),
        ...data
      });
    } else {
      const index = entries.findIndex(v => v.id === this.status.edit);
      if (index >= 0) entries[index] = { ...entries[index], ...data };
    }

    await writeEntries(this.actor, this.status.app, entries);
    if (this._backInside()) return;
    this.status.edit = null;
    this.render();
  },
};
