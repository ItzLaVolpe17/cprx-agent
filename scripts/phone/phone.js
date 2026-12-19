/**
 * Phone: favorites, recents, contacts, keypad and a contact's card.
 *
 * Methods of the `Agent` class: they are mounted on the class in
 * `phone.js` with `mix()`, so `this` is the window as if they
 * were written inside it. `actions` are the static methods (the
 * `data-action` handlers), `methods` the instance ones.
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
   * Phone: one App, four tabs at the bottom — favorites, recents,
   * contacts, keypad. On a phone the contacts are not a separate
   * application, and that was the only reason there were two here.
   *
   * The tab lives in `status.phoneSheet`, the keypad by default:
   * opening the phone means being able to dial a number.
   *
   * Above the four tabs there is a fifth that is not a tab:
   * the **contact card**, in `status.contactNumber`. It takes the whole
   * screen and hides the lists, as on a real phone — the tab bar
   * stays, and tapping a tab closes the card.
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
        { key: "recent", icon: "fa-solid fa-clock-rotate-left", label: game.i18n.localize("CPRX.Recent"), active: !openContact && sheet === "recent", count: callsMissed(this.actor) },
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
      // The line under the display says where you are: it is the only thing
      // the phone knows about a number while you are still typing it.
      numberInfo: game.i18n.localize(composto
        ? (actorForNumber(normalizeNumber(composto))
            ? "CPRX.NumberReachable"
            : "CPRX.NumberInDialing")
        : "CPRX.DialNumber"),
      // The letters under the digits: a keypad has them, and without them it is
      // obvious straight away that it is not a phone.
      buttons: [
        { figure: "1", letters: "" }, { figure: "2", letters: "ABC" }, { figure: "3", letters: "DEF" },
        { figure: "4", letters: "GHI" }, { figure: "5", letters: "JKL" }, { figure: "6", letters: "MNO" },
        { figure: "7", letters: "PQRS" }, { figure: "8", letters: "TUV" }, { figure: "9", letters: "WXYZ" },
        { figure: "*", letters: "" }, { figure: "0", letters: "+" }, { figure: "#", letters: "" }
      ]
    };
  },

  /** The history: one row per call, with the outcome and the time. */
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
        // Hidden means hidden here too: in the recents the number is not
        // written, and the button calls back anyway because it goes through `data-number`.
        // In a group there is no single number, so none is
        // written.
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
   * The contacts inside Phone: call, write, open the card. With
   * `onlyFavorites` it is the same list filtered — one tab less to
   * maintain, and favorites are contacts, not something else.
   */
  _contextContacts(onlyFavorites = false) {
    const hiddenNumbers = numbersHidden(this.actor);
    const search = onlyFavorites ? "" : (this.status.search ?? "").trim().toLowerCase();

    const contacts = readEntries(this.actor, "contacts")
      .filter(v => !onlyFavorites || v.favorite)
      // The search does not look at the number: a hidden number is not written,
      // and searching for it would bring it up from whichever row stays in the list.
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
      showContacts: true,
      onlyFavorites,
      search: search ? (this.status.search ?? "") : "",
      // Two different empty lists: «you have no contacts» and «you have not put
      // any among your favorites» are not the same problem.
      emptyContacts: game.i18n.localize(
        onlyFavorites ? "CPRX.NoFavorite" : "CPRX.NoContact")
    };
  },

  /**
   * A contact's card. It opens from a number, not from a contacts
   * identifier: so it works even for someone who is not in the contacts — and for
   * someone who is, the entry is found and role, handle and notes are taken.
   *
   * Hiding applies here as everywhere: of a hidden number the digits are not
   * written, saving it to the contacts is not offered and it does not open for editing.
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

  /** Opening the recents turns off the missed-calls dot. */
  async _markCallsViews() {
    if (!markForAccount(this.actor)) return;
    await this.actor.setFlag(MODULE, "callsViews", now());
  },
};

export const actions = {

  _onPhoneSheet(event, target) {
    this.status.phoneSheet = target.dataset.sheet;
    // Tapping a tab closes a contact's card: the card sits
    // *above* the lists, not beside them, and staying open on a contact while
    // «recents» lights up at the bottom would mean nothing.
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
   * The star. It applies only to someone already in the contacts: a favorite is a
   * marked contact, not a second list with numbers in it.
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
   * Keypad: the digits pile up in `composto`, without touching the flags.
   * The field is always reread first, otherwise a number typed by hand
   * would be wiped out by the first key pressed.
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
