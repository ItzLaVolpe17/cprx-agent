/**
 * Il tempo: l'orologio del mondo, il calendario del tavolo, il tempo morto.
 *
 * Metodi della classe `AgentMaster`: si montano sulla classe in
 * `master.js` con `mescola()`, quindi `this` e' la finestra come se
 * fossero scritti dentro. `azioni` sono i metodi statici (i gestori di
 * `data-action`), `metodi` quelli dell'istanza.
 */
import {
  APP, MODULE, now
} from "../common.js";
import {
  listPlayers
} from "../network.js";
import {
  identity
} from "../character.js";
import {
  ACTIVITY, DAYS_INITIALS, DAY, ORA, JUMP_MANUAL, WEEK,
  calendarEntries, keyDay, fromKeyDay, downtimeOf,
  labelWeek, formatDate, gridMonth, instant, writeCalendar,
  writeDowntime, secondsToMonthNext, markNotice, weekOfYear,
  timeFromDate
} from "../time.js";
import {
  Agent
} from "../phone.js";
import {
  AgentMaster
} from "../console.js";

export const methods = {

  /**
   * Il banco del tempo: che giorno e' nel mondo, i tasti per farlo passare,
   * il calendario da riempire e la coda del downtime da smaltire.
   *
   * L'orologio si muove **solo in avanti**, e i tasti lo dicono. Riportare
   * indietro `worldTime` e' un'operazione legittima di Foundry ma qui non
   * c'e': le conseguenze del tempo che passa — il canone — sono gia' state
   * pagate, e riavanzando si ripagherebbero.
   */
  _contextTime() {
    const ora = instant();
    const entries = calendarEntries()
      .slice()
      .sort((a, b) => String(a.day).localeCompare(String(b.day)));

    // La griglia del mese, la stessa dell'App Calendario: `grigliaMese()` e'
    // una funzione pura e non sa niente di chi la mostra.
    const keyToday = keyDay(ora);
    const margin = Number(this.status.month) || 0;
    const chosen = this.status.day ?? keyToday;
    const withEvents = new Set(entries.map(v => v.day));
    const { first, cells } = gridMonth(margin, ora);
    for (const c of cells) {
      if (c.outside) continue;
      c.today = c.key === keyToday;
      c.chosen = c.key === chosen;
      c.dot = withEvents.has(c.key);
    }
    const eventsDay = entries
      .filter(v => v.day === chosen)
      .map(v => ({ id: v.id, title: v.title || "—", text: v.text ?? "", private: !!v.private }));

    const open = this.status.file
      ? (this.status.file === "new" ? {} : entries.find(v => v.id === this.status.file) ?? {})
      : null;

    // La coda: ogni dichiarazione ancora aperta, di chiunque. Non solo la
    // rubrica — chi ha dichiarato ha diritto a una risposta anche se dal
    // tavolo l'hanno tolto.
    const queue = [];
    for (const actor of game.actors) {
      for (const v of downtimeOf(actor)) {
        if (v.status === "closed") continue;
        queue.push({
          actor: actor.id,
          id: v.id,
          name: identity(actor).handle,
          // La chiave ordina, il numero dell'anno si mostra: due settimane
          // di anni diversi hanno lo stesso numero mostrato.
          key: v.week,
          week: labelWeek(v.week),
          label: game.i18n.localize(ACTIVITY[v.activity]?.label ?? "CPRX.DtBusiness"),
          icon: ACTIVITY[v.activity]?.icon ?? ACTIVITY.business.icon,
          note: v.note ?? ""
        });
      }
    }
    queue.sort((a, b) => a.key - b.key || a.name.localeCompare(b.name));

    return {
      viewMasterTime: true,
      dateLong: formatDate(ora),
      timeOfWorld: ora.toLocaleTimeString(game.i18n.lang,
        { hour: "2-digit", minute: "2-digit", timeZones: "UTC" }),
      weekNumber: weekOfYear(),
      monthsAuto: game.settings.get(MODULE, "monthsAuto") !== false,
      // Senza nessuno in rubrica il canone non tocca nessuno e gli avvisi
      // non arrivano da nessuna parte: meglio dirlo che lasciarlo scoprire.
      contactsEmpty: listPlayers().length === 0,

      // I campi partono da dove si e' adesso: chi vuole spostare solo
      // l'anno cambia quattro cifre invece di riscrivere tutto.
      dayTime: keyDay(ora),
      hourTime: `${String(ora.getUTCHours()).padStart(2, "0")}:${
        String(ora.getUTCMinutes()).padStart(2, "0")}`,

      jumps: [
        { key: "ora", seconds: ORA, label: game.i18n.localize("CPRX.TimeATime") },
        { key: "day", seconds: DAY, label: game.i18n.localize("CPRX.TimeADay") },
        { key: "week", seconds: WEEK, label: game.i18n.localize("CPRX.TimeAWeek") }
      ],

      headerMonth: formatDate(first, { month: "long", year: "numeric" }).toUpperCase(),
      initials: DAYS_INITIALS.map(k => game.i18n.localize(k)),
      cells,
      following: margin + 1,
      previous: margin - 1,
      backToday: margin !== 0,
      dayLong: formatDate(fromKeyDay(chosen) ?? ora,
        { weekday: "long", day: "numeric", month: "long" }),
      eventsDay,
      haEventsDay: eventsDay.length > 0,

      // Un evento nuovo nasce sul giorno toccato nella griglia.
      sheet: open ? {
        new: this.status.file === "new",
        id: open.id ?? "",
        title: open.title ?? "",
        day: open.day ?? chosen,
        text: open.text ?? "",
        // Nuovo: privato. Uno scritto prima che la scelta esistesse: pubblico,
        // perche' i giocatori lo vedevano gia'.
        private: this.status.file === "new" ? true : !!open.private
      } : null,

      queue,
      queueEmpty: queue.length === 0
    };
  },
};

export const actions = {

  /* --- tempo, calendario, downtime --- */

  /**
   * Fa passare il tempo del mondo. Chiama `game.time.advance` e basta: le
   * conseguenze — canone, avvisi — non stanno qui ma nell'hook
   * `updateWorldTime`, cosi' scattano anche quando l'orologio lo muove
   * qualcun altro (un modulo di calendario, una macro, la barra di Foundry).
   */
  async _onTimeAdvance(event, target) {
    const seconds = Number(target.dataset.seconds);
    if (!Number.isFinite(seconds) || seconds <= 0) return;

    try {
      await game.time.advance(seconds);
    } catch (error) {
      console.warn("cprx-agent | tempo non avanzabile:", error);
      return;
    }
    this.render();
  },

  /** Salta al primo del mese prossimo. Il conto sta in `secondiAlMeseProssimo()`. */
  async _onTimeMonth() {
    const seconds = secondsToMonthNext();
    if (seconds <= 0) return;

    try {
      await game.time.advance(seconds);
    } catch (error) {
      console.warn("cprx-agent | tempo non avanzabile:", error);
      return;
    }
    this.render();
  },

  /**
   * Mette la data a mano. Chi ambienta nel 2045 e chi nel 2074 non deve
   * arrivarci a colpi di «+1 mese»: si scrive dove si vuole stare e ci si
   * va, avanti o indietro che sia.
   *
   * Il salto e' marcato con `SALTO_MANUALE`, quindi **non fa scattare
   * niente**: nessun canone, nessun avviso. Spostare l'ambientazione di
   * trent'anni non e' trent'anni di affitto non pagato.
   */
  async _onTimeSet() {
    const read = (name) => (this.element.querySelector(`[name="${name}"]`)?.value ?? "").trim();
    const when = timeFromDate(read("timeDay"), read("timeHour") || "00:00");

    if (when === null) {
      ui.notifications.warn(game.i18n.localize("CPRX.TimeDateWrong"));
      return;
    }

    const delta = when - (game.time?.worldTime ?? 0);
    if (delta === 0) return;

    // Indietro si torna, ma vale la pena dirlo: quello che e' gia' successo
    // resta successo, e riavanzando il mese riscatta.
    if (delta < 0) {
      const confirm = await AgentMaster._askConfirm(
        game.i18n.localize("CPRX.TimeSet"),
        game.i18n.localize("CPRX.TimeBackText")
      );
      if (!confirm) return;
    }

    try {
      await game.time.advance(delta, { [JUMP_MANUAL]: true });
    } catch (error) {
      console.warn("cprx-agent | data non impostabile:", error);
      return;
    }

    ui.notifications.info(game.i18n.format("CPRX.TimeIsSet", {
      data: formatDate(instant())
    }));
    this.render();
  },

  /** L'interruttore del canone automatico, dalla console invece che dalle impostazioni. */
  async _onTimeAuto() {
    await game.settings.set(MODULE, "monthsAuto",
      !(game.settings.get(MODULE, "monthsAuto") !== false));
    this.render();
  },

  /** Sfoglia i mesi: `data-mese` e' lo scarto da adesso, come nell'App. */
  _onCalMonth(event, target) {
    this.status.month = Number(target.dataset.month) || 0;
    if (this.status.month === 0) this.status.day = null;
    this.status.file = null;
    this.render();
  },

  /** Tocca un giorno: sotto la griglia compaiono i suoi eventi. */
  _onCalDay(event, target) {
    this.status.day = target.dataset.day;
    this.status.file = null;
    this.render();
  },

  async _onCalSave() {
    const read = (name) => (this.element.querySelector(`[name="${name}"]`)?.value ?? "").trim();
    const title = read("calTitle");
    if (!title) {
      ui.notifications.warn(game.i18n.localize("CPRX.FieldRequired"));
      return;
    }

    // Il campo e' un `input type="date"`, che parla gia' in `YYYY-MM-DD`:
    // e' la stessa chiave con cui gli eventi si agganciano ai giorni.
    const day = read("calDay");
    if (!fromKeyDay(day)) {
      ui.notifications.warn(game.i18n.localize("CPRX.TimeDateWrong"));
      return;
    }

    // Chi lo vede: la tendina dice le due cose per esteso. Un evento nuovo
    // nasce privato — un appunto che finisce per sbaglio sul telefono di
    // tutti e' peggio di un evento che il master deve ancora pubblicare.
    const isPrivate = read("calVisibility") !== "table";
    const data = { title, day, text: read("calText"), private: isPrivate };
    const entries = calendarEntries();
    let wasPrivate = true;

    if (this.status.file === "new") {
      entries.push({ id: foundry.utils.randomID(), ...data });
    } else {
      const index = entries.findIndex(v => v.id === this.status.file);
      if (index >= 0) {
        wasPrivate = !!entries[index].private;
        entries[index] = { ...entries[index], ...data };
      }
    }

    await writeCalendar(entries);

    // Il tavolo lo sa quando un evento diventa suo: appena creato pubblico,
    // o quando un appunto viene reso pubblico. Una correzione a un evento
    // gia' pubblico non squilla di nuovo.
    if (!isPrivate && wasPrivate) {
      const when = formatDate(fromKeyDay(day) ?? instant(),
        { weekday: "short", day: "numeric", month: "short" });
      for (const actor of listPlayers()) {
        await markNotice(actor, {
          app: "calendar", icon: APP.calendar.icon, ring: true,
          title: game.i18n.format("CPRX.CalNoticeNew", { title }),
          text: when
        });
      }
    }
    this.status.file = null;
    // La griglia va dove sta l'evento appena salvato: chi lo ha spostato a
    // un altro mese lo deve vedere li', non cercarlo.
    const date = fromKeyDay(day);
    const ora = instant();
    this.status.day = day;
    this.status.month = (date.getUTCFullYear() - ora.getUTCFullYear()) * 12
      + (date.getUTCMonth() - ora.getUTCMonth());
    this.render();
  },

  async _onCalRemove(event, target) {
    const confirm = await AgentMaster._askConfirm(
      game.i18n.localize("CPRX.Remove"),
      game.i18n.localize("CPRX.ConfirmRemoveText")
    );
    if (!confirm) return;

    await writeCalendar(calendarEntries().filter(v => v.id !== target.dataset.id));
    this.status.file = null;
    this.render();
  },

  /**
   * Chiude una settimana di downtime: il master scrive l'esito e la voce
   * smette di essere modificabile dal giocatore. Scrive diretto sulla sua
   * scheda — il master la possiede — senza buste ne' client eletti.
   */
  async _onDtClose(event, target) {
    const actor = game.actors.get(target.dataset.actor);
    if (!actor) return;

    const outcome = (this.element.querySelector(
      `[name="dtOutcome-${target.dataset.id}"]`)?.value ?? "").trim();

    const entries = downtimeOf(actor).map(v => v.id === target.dataset.id
      ? { ...v, status: "closed", outcome, closed: now() }
      : v);

    await writeDowntime(actor, entries);
    await markNotice(actor, {
      genre: "downtime",
      title: game.i18n.localize("CPRX.NoticeDowntime"),
      text: outcome || game.i18n.localize("CPRX.DtClosedWithoutOutcome")
    });

    Agent.instances.get(actor.id)?.refresh();
    this.render();
  },
};
