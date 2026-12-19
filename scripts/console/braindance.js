/**
 * La libreria degli shard braindance.
 *
 * Metodi della classe `AgentMaster`: si montano sulla classe in
 * `master.js` con `mescola()`, quindi `this` e' la finestra come se
 * fossero scritti dentro. `azioni` sono i metodi statici (i gestori di
 * `data-action`), `metodi` quelli dell'istanza.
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
   * La libreria degli shard braindance. Quarto archivio condiviso, e vale la
   * stessa regola degli altri tre: cosa c'e' dentro una registrazione lo
   * scrive il master, e nell'App non c'e' un tasto per aggiungerne.
   *
   * Uno shard puo' girare per la citta' (`a: "*"`) oppure essere arrivato a
   * un numero solo — la stessa forma dell'archivio aziendale, dove una voce
   * con `corp: "*"` vale per chiunque abbia un badge.
   *
   * Il VD e' facoltativo: lasciato a zero vale quello del genere, e un BD
   * nero aggiunto di fretta chiede comunque la prova.
   */
  _contextBraindance() {
    const entries = bdArchive();
    const open = this.status.file
      ? (this.status.file === "new" ? {} : entries.find(v => v.id === this.status.file) ?? {})
      : null;

    // I numeri del tavolo, piu' «a chiunque» in cima: uno shard che gira per
    // la citta' e' il caso normale, non l'eccezione.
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
        // «VD 0» su una registrazione legale non e' un dato, e' rumore: la
        // soglia si scrive solo quando c'e'.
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

  /* --- Braindance: la libreria degli shard --- */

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
      meta: read("bdHalf"),
      text: read("bdText"),
      genre: BD_GENRES[read("bdGenre")] ? read("bdGenre") : "legal",
      duration: Math.max(1, Math.floor(Number(read("bdDuration")) || 5)),
      // Zero vuol dire «quello del genere»: `vdBd()` ci pensa, e un BD nero
      // aggiunto senza toccare il campo chiede comunque la prova.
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
