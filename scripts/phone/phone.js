/**
 * Phone: preferiti, recenti, contatti, tastierino e la scheda di un contatto.
 *
 * Metodi della classe `Agent`: si montano sulla classe in
 * `finestra.js` con `mescola()`, quindi `this` e' la finestra come se
 * fossero scritti dentro. `azioni` sono i metodi statici (i gestori di
 * `data-action`), `metodi` quelli dell'istanza.
 */
import {
  APP, MODULE, now
} from "../common.js";
import {
  actorForNumber, nameForNumber, normalizeNumber
} from "../network.js";
import {
  labelHidden, initials, numbersHidden
} from "../hiding.js";
import {
  dayOf, moment, timeOf
} from "../clock.js";
import {
  nameGroupDefault
} from "../groups.js";
import {
  markForAccount
} from "../traffic.js";
import {
  OUTCOME_CALL, callsMissed, callsRecent
} from "../calls.js";
import {
  readEntries, writeEntries
} from "../data.js";

export const methods = {

  /**
   * Phone: una sola App, quattro linguette in basso — preferiti, recenti,
   * contatti, tastierino. Su un telefono la rubrica non e' un'applicazione
   * a parte, ed era l'unica ragione per cui qui ce n'erano due.
   *
   * La linguetta sta in `stato.telefonoScheda`, di serie il tastierino:
   * aprire il telefono vuol dire poter comporre un numero.
   *
   * Sopra le quattro linguette ce n'e' una quinta che non e' una linguetta:
   * la **scheda di un contatto**, in `stato.contattoNumero`. Prende tutto
   * lo schermo e nasconde le liste, come su un telefono vero — la barra
   * delle linguette resta, e toccarne una chiude la scheda.
   */
  _contextPhone() {
    const sheet = ["favorites", "recent", "contacts"].includes(this.status.phoneSheet)
      ? this.status.phoneSheet
      : "keypad";

    const openContact = !!this.status.contactNumber;

    const base = {
      viewPhone: true,
      labelApp: game.i18n.localize("CPRX.AppPhone"),
      iconApp: APP.phone.icon,
      phoneSheet: sheet,
      sheetContact: openContact,
      sheetKeypad: !openContact && sheet === "keypad",
      sheetRecent: !openContact && sheet === "recent",
      sheetContacts: !openContact && sheet === "contacts",
      sheetFavorites: !openContact && sheet === "favorites",
      phoneSheets: [
        { key: "favorites", icon: "fa-solid fa-star", label: game.i18n.localize("CPRX.PhoneFavorites"), active: !openContact && sheet === "favorites" },
        { key: "recent", icon: "fa-solid fa-clock-rotate-left", label: game.i18n.localize("CPRX.Recent"), active: !openContact && sheet === "recent", conteggio: callsMissed(this.actor) },
        { key: "contacts", icon: APP.contacts.icon, label: game.i18n.localize("CPRX.AppContacts"), active: !openContact && sheet === "contacts" },
        { key: "keypad", icon: "fa-solid fa-grip", label: game.i18n.localize("CPRX.PhoneKeypad"), active: !openContact && sheet === "keypad" }
      ]
    };

    if (openContact) return { ...base, ...this._contextContact() };
    if (sheet === "recent") return { ...base, ...this._contextRecent() };
    if (sheet === "contacts" || sheet === "favorites") {
      return { ...base, ...this._contextContacts(sheet === "favorites") };
    }

    const composto = this.status.composto ?? "";

    return {
      ...base,
      composto,
      // La riga sotto il display dice a che punto sei: e' la sola cosa che
      // il telefono sa di un numero mentre lo stai ancora scrivendo.
      numberInfo: game.i18n.localize(composto
        ? (actorForNumber(normalizeNumber(composto))
            ? "CPRX.NumberReachable"
            : "CPRX.NumberInDialing")
        : "CPRX.DialNumber"),
      // Le lettere sotto le cifre: su un tastierino ci sono, e senza si vede
      // subito che non e' un telefono.
      buttons: [
        { figure: "1", letters: "" }, { figure: "2", letters: "ABC" }, { figure: "3", letters: "DEF" },
        { figure: "4", letters: "GHI" }, { figure: "5", letters: "JKL" }, { figure: "6", letters: "MNO" },
        { figure: "7", letters: "PQRS" }, { figure: "8", letters: "TUV" }, { figure: "9", letters: "WXYZ" },
        { figure: "*", letters: "" }, { figure: "0", letters: "+" }, { figure: "#", letters: "" }
      ]
    };
  },

  /** Lo storico: una riga per telefonata, con l'esito e l'ora. */
  _contextRecent() {
    const ora = (entry) => timeOf(moment(entry));
    const day = (entry) => dayOf(moment(entry));

    const rows = callsRecent(this.actor).map(r => {
      const hidden = this._hidden(r.number, r.anonymous);
      return {
        idCall: r.idCall,
        number: r.number,
        hidden,
        group: r.group,
        name: r.group
          ? (r.nameGroup || nameGroupDefault(r.members))
          : (hidden ? labelHidden() : (nameForNumber(this.actor, r.number) || r.name || r.number)),
        // Coperto vuol dire coperto anche qui: nei recenti il numero non si
        // scrive, e il tasto richiama lo stesso perche' passa da `data-numero`.
        // In un gruppo il numero non ce n'e' uno solo, quindi non se ne
        // scrive nessuno.
        labelNumber: (hidden || r.group) ? "" : r.number,
        outcome: r.outcome,
        missed: r.outcome === "missed",
        icon: r.outcome === "missed" ? "fa-solid fa-phone-slash"
          : (r.outcome === "done" ? "fa-solid fa-phone-arrow-up-right" : "fa-solid fa-phone"),
        when: `${day(r)} · ${ora(r)}`
      };
    });

    return { recent: rows, haRecent: rows.length > 0 };
  },

  /**
   * La rubrica dentro Phone: chiama, scrivi, apri la scheda. Con
   * `soloPreferiti` e' la stessa lista filtrata — una linguetta in meno da
   * mantenere, e i preferiti sono contatti, non un'altra cosa.
   */
  _contextContacts(onlyFavorites = false) {
    const hiddenNumbers = numbersHidden(this.actor);
    const search = onlyFavorites ? "" : (this.status.ricerca ?? "").trim().toLowerCase();

    const contacts = readEntries(this.actor, "contacts")
      .filter(v => !onlyFavorites || v.favorite)
      // La ricerca non guarda il numero: un numero coperto non si scrive,
      // e cercarlo lo farebbe emergere da quale riga resta in elenco.
      .filter(v => !search || [v.name, v.role, v.handle]
        .filter(Boolean).join(" ").toLowerCase().includes(search))
      .map(v => {
        const number = v.number ? normalizeNumber(v.number) : "";
        const hidden = !!number && hiddenNumbers.has(number);
        return {
          id: v.id,
          number,
          hidden,
          favorite: !!v.favorite,
          callable: !!number,
          initial: initials(hidden ? labelHidden() : (v.name || number || "—")),
          name: hidden ? labelHidden() : (v.name || number || "—"),
          under: hidden ? "" : [number, v.role, v.handle].filter(Boolean).join(" · ")
        };
      });

    return {
      contacts,
      haContacts: contacts.length > 0,
      mostraContacts: true,
      onlyFavorites,
      ricerca: search ? (this.status.ricerca ?? "") : "",
      // Due elenchi vuoti diversi: «non hai contatti» e «non ne hai messo
      // nessuno fra i preferiti» non sono lo stesso problema.
      emptyContacts: game.i18n.localize(
        onlyFavorites ? "CPRX.NoFavorite" : "CPRX.NoContact")
    };
  },

  /**
   * La scheda di un contatto. Si apre da un numero, non da un identificativo
   * di rubrica: cosi' funziona anche per chi in rubrica non c'e' — e per
   * quello che c'e' si trova la voce e si prendono ruolo, handle e note.
   *
   * La copertura vale qui come ovunque: di un numero coperto non si scrive
   * la cifra, non si offre di salvarlo in rubrica e non si apre in modifica.
   */
  _contextContact() {
    const number = normalizeNumber(this.status.contactNumber ?? "");
    const entry = readEntries(this.actor, "contacts")
      .find(v => v.number && normalizeNumber(v.number) === number) ?? null;

    const hidden = this._hidden(number, false);
    const name = hidden
      ? labelHidden()
      : (entry?.name || nameForNumber(this.actor, number) || number);

    const ora = (entry) => timeOf(moment(entry));
    const day = (entry) => dayOf(moment(entry));

    const history = callsRecent(this.actor)
      .filter(r => !r.group && r.number === number)
      .slice(0, 6)
      .map(r => ({
        outcome: r.outcome,
        missed: r.outcome === "missed",
        icon: r.outcome === "missed" ? "fa-solid fa-phone-slash"
          : (r.outcome === "done" ? "fa-solid fa-phone-arrow-up-right" : "fa-solid fa-phone"),
        label: game.i18n.localize(OUTCOME_CALL[r.outcome] ?? OUTCOME_CALL.done),
        when: `${day(r)} · ${ora(r)}`
      }));

    const rows = [];
    if (!hidden) rows.push({ label: game.i18n.localize("CPRX.FieldNumber"), value: number });
    if (entry?.role) rows.push({ label: game.i18n.localize("CPRX.FieldRole"), value: entry.role });
    if (entry?.handle) rows.push({ label: game.i18n.localize("CPRX.FieldHandle"), value: entry.handle });

    return {
      contact: {
        number,
        hidden,
        name,
        initial: initials(name),
        under: entry?.role || "",
        notes: hidden ? "" : (entry?.notes || ""),
        id: entry?.id ?? "",
        inContacts: !!entry,
        favorite: !!entry?.favorite,
        rows,
        history,
        haHistory: history.length > 0
      }
    };
  },

  /** Aprire i recenti spegne il pallino delle perse. */
  async _markCallsViews() {
    if (!markForAccount(this.actor)) return;
    await this.actor.setFlag(MODULE, "callsViews", now());
  },
};

export const actions = {

  _onPhoneSheet(event, target) {
    this.status.phoneSheet = target.dataset.sheet;
    // Toccare una linguetta chiude la scheda di un contatto: la scheda sta
    // *sopra* le liste, non accanto, e restare aperti su un contatto mentre
    // in fondo si accende «recenti» non vorrebbe dire niente.
    this.status.contactNumber = null;
    this._scroll = 0;
    if (this.status.phoneSheet === "recent") this._markCallsViews();
    this.render();
  },

  _onOpenContact(event, target) {
    const number = normalizeNumber(target.dataset.number ?? "");
    if (!number) return;
    this.status = { ...this.status, app: "phone", contactNumber: number };
    this._scroll = 0;
    this.render();
  },

  _onCloseContact() {
    this.status = { ...this.status, contactNumber: null };
    this._scroll = 0;
    this.render();
  },

  /**
   * La stella. Vale solo su chi e' gia' in rubrica: un preferito e' un
   * contatto marcato, non una seconda lista con dentro dei numeri.
   */
  async _onFavorite(event, target) {
    if (!this.actor?.isOwner) return;

    const number = normalizeNumber(target.dataset.number ?? "");
    const entries = readEntries(this.actor, "contacts");
    const entry = entries.find(v => v.number && normalizeNumber(v.number) === number);
    if (!entry) return;

    await writeEntries(this.actor, "contacts",
      entries.map(v => (v === entry ? { ...v, favorite: !v.favorite } : v)));
    this.render();
  },

  /**
   * Tastierino: le cifre si accumulano in `composto`, senza toccare i flag.
   * Si rilegge sempre il campo prima, altrimenti un numero scritto a mano
   * verrebbe cancellato dal primo tasto premuto.
   */
  _onDigit(event, target) {
    const current = this.element.querySelector('[name="composto"]')?.value ?? this.status.composto ?? "";
    this.status.composto = `${current}${target.dataset.figure}`.slice(0, 12);
    this.render();
  },

  _onDeleteDigit() {
    const current = this.element.querySelector('[name="composto"]')?.value ?? this.status.composto ?? "";
    this.status.composto = current.slice(0, -1);
    this.render();
  },
};
