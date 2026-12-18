/**
 * Il tempo: l'orologio del mondo, il calendario del tavolo, il tempo morto.
 *
 * Metodi della classe `AgentMaster`: si montano sulla classe in
 * `master.js` con `mescola()`, quindi `this` e' la finestra come se
 * fossero scritti dentro. `azioni` sono i metodi statici (i gestori di
 * `data-action`), `metodi` quelli dell'istanza.
 */
import {
  APP, MODULO, adesso
} from "../comune.js";
import {
  elencoGiocatori
} from "../rete.js";
import {
  identita
} from "../personaggio.js";
import {
  ATTIVITA, GIORNI_INIZIALI, GIORNO, ORA, SALTO_MANUALE, SETTIMANA,
  calendarioVoci, chiaveGiorno, daChiaveGiorno, downtimeDi,
  etichettaSettimana, formattaData, grigliaMese, istante, scriviCalendario,
  scriviDowntime, secondiAlMeseProssimo, segnaAvviso, settimanaDellAnno,
  tempoDaData
} from "../tempo.js";
import {
  Agent
} from "../finestra.js";
import {
  AgentMaster
} from "../master.js";

export const metodi = {

  /**
   * Il banco del tempo: che giorno e' nel mondo, i tasti per farlo passare,
   * il calendario da riempire e la coda del downtime da smaltire.
   *
   * L'orologio si muove **solo in avanti**, e i tasti lo dicono. Riportare
   * indietro `worldTime` e' un'operazione legittima di Foundry ma qui non
   * c'e': le conseguenze del tempo che passa — il canone — sono gia' state
   * pagate, e riavanzando si ripagherebbero.
   */
  _contestoTempo() {
    const ora = istante();
    const voci = calendarioVoci()
      .slice()
      .sort((a, b) => String(a.giorno).localeCompare(String(b.giorno)));

    // La griglia del mese, la stessa dell'App Calendario: `grigliaMese()` e'
    // una funzione pura e non sa niente di chi la mostra.
    const chiaveOggi = chiaveGiorno(ora);
    const scarto = Number(this.stato.mese) || 0;
    const scelto = this.stato.giorno ?? chiaveOggi;
    const conEventi = new Set(voci.map(v => v.giorno));
    const { primo, celle } = grigliaMese(scarto, ora);
    for (const c of celle) {
      if (c.fuori) continue;
      c.oggi = c.chiave === chiaveOggi;
      c.scelto = c.chiave === scelto;
      c.punto = conEventi.has(c.chiave);
    }
    const eventiGiorno = voci
      .filter(v => v.giorno === scelto)
      .map(v => ({ id: v.id, titolo: v.titolo || "—", testo: v.testo ?? "", privato: !!v.privato }));

    const aperta = this.stato.fascicolo
      ? (this.stato.fascicolo === "nuovo" ? {} : voci.find(v => v.id === this.stato.fascicolo) ?? {})
      : null;

    // La coda: ogni dichiarazione ancora aperta, di chiunque. Non solo la
    // rubrica — chi ha dichiarato ha diritto a una risposta anche se dal
    // tavolo l'hanno tolto.
    const coda = [];
    for (const attore of game.actors) {
      for (const v of downtimeDi(attore)) {
        if (v.stato === "chiuso") continue;
        coda.push({
          attore: attore.id,
          id: v.id,
          nome: identita(attore).handle,
          // La chiave ordina, il numero dell'anno si mostra: due settimane
          // di anni diversi hanno lo stesso numero mostrato.
          chiave: v.settimana,
          settimana: etichettaSettimana(v.settimana),
          etichetta: game.i18n.localize(ATTIVITA[v.attivita]?.etichetta ?? "CPRX.DtAffari"),
          icona: ATTIVITA[v.attivita]?.icona ?? ATTIVITA.affari.icona,
          nota: v.nota ?? ""
        });
      }
    }
    coda.sort((a, b) => a.chiave - b.chiave || a.nome.localeCompare(b.nome));

    return {
      vistaMasterTempo: true,
      dataLunga: formattaData(ora),
      oraDelMondo: ora.toLocaleTimeString(game.i18n.lang,
        { hour: "2-digit", minute: "2-digit", timeZone: "UTC" }),
      settimanaNumero: settimanaDellAnno(),
      mesiAuto: game.settings.get(MODULO, "mesiAuto") !== false,
      // Senza nessuno in rubrica il canone non tocca nessuno e gli avvisi
      // non arrivano da nessuna parte: meglio dirlo che lasciarlo scoprire.
      rubricaVuota: elencoGiocatori().length === 0,

      // I campi partono da dove si e' adesso: chi vuole spostare solo
      // l'anno cambia quattro cifre invece di riscrivere tutto.
      giornoOra: chiaveGiorno(ora),
      orarioOra: `${String(ora.getUTCHours()).padStart(2, "0")}:${
        String(ora.getUTCMinutes()).padStart(2, "0")}`,

      salti: [
        { chiave: "ora", secondi: ORA, etichetta: game.i18n.localize("CPRX.TempoUnOra") },
        { chiave: "giorno", secondi: GIORNO, etichetta: game.i18n.localize("CPRX.TempoUnGiorno") },
        { chiave: "settimana", secondi: SETTIMANA, etichetta: game.i18n.localize("CPRX.TempoUnaSettimana") }
      ],

      intestazioneMese: formattaData(primo, { month: "long", year: "numeric" }).toUpperCase(),
      iniziali: GIORNI_INIZIALI.map(k => game.i18n.localize(k)),
      celle,
      seguente: scarto + 1,
      precedente: scarto - 1,
      tornaOggi: scarto !== 0,
      giornoLungo: formattaData(daChiaveGiorno(scelto) ?? ora,
        { weekday: "long", day: "numeric", month: "long" }),
      eventiGiorno,
      haEventiGiorno: eventiGiorno.length > 0,

      // Un evento nuovo nasce sul giorno toccato nella griglia.
      scheda: aperta ? {
        nuova: this.stato.fascicolo === "nuovo",
        id: aperta.id ?? "",
        titolo: aperta.titolo ?? "",
        giorno: aperta.giorno ?? scelto,
        testo: aperta.testo ?? "",
        // Nuovo: privato. Uno scritto prima che la scelta esistesse: pubblico,
        // perche' i giocatori lo vedevano gia'.
        privato: this.stato.fascicolo === "nuovo" ? true : !!aperta.privato
      } : null,

      coda,
      codaVuota: coda.length === 0
    };
  },
};

export const azioni = {

  /* --- tempo, calendario, downtime --- */

  /**
   * Fa passare il tempo del mondo. Chiama `game.time.advance` e basta: le
   * conseguenze — canone, avvisi — non stanno qui ma nell'hook
   * `updateWorldTime`, cosi' scattano anche quando l'orologio lo muove
   * qualcun altro (un modulo di calendario, una macro, la barra di Foundry).
   */
  async _onTempoAvanza(event, target) {
    const secondi = Number(target.dataset.secondi);
    if (!Number.isFinite(secondi) || secondi <= 0) return;

    try {
      await game.time.advance(secondi);
    } catch (errore) {
      console.warn("cprx-agent | tempo non avanzabile:", errore);
      return;
    }
    this.render();
  },

  /** Salta al primo del mese prossimo. Il conto sta in `secondiAlMeseProssimo()`. */
  async _onTempoMese() {
    const secondi = secondiAlMeseProssimo();
    if (secondi <= 0) return;

    try {
      await game.time.advance(secondi);
    } catch (errore) {
      console.warn("cprx-agent | tempo non avanzabile:", errore);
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
  async _onTempoImposta() {
    const leggi = (nome) => (this.element.querySelector(`[name="${nome}"]`)?.value ?? "").trim();
    const quando = tempoDaData(leggi("tempoGiorno"), leggi("tempoOrario") || "00:00");

    if (quando === null) {
      ui.notifications.warn(game.i18n.localize("CPRX.TempoDataStorta"));
      return;
    }

    const delta = quando - (game.time?.worldTime ?? 0);
    if (delta === 0) return;

    // Indietro si torna, ma vale la pena dirlo: quello che e' gia' successo
    // resta successo, e riavanzando il mese riscatta.
    if (delta < 0) {
      const conferma = await AgentMaster._chiediConferma(
        game.i18n.localize("CPRX.TempoImposta"),
        game.i18n.localize("CPRX.TempoIndietroTesto")
      );
      if (!conferma) return;
    }

    try {
      await game.time.advance(delta, { [SALTO_MANUALE]: true });
    } catch (errore) {
      console.warn("cprx-agent | data non impostabile:", errore);
      return;
    }

    ui.notifications.info(game.i18n.format("CPRX.TempoImpostata", {
      data: formattaData(istante())
    }));
    this.render();
  },

  /** L'interruttore del canone automatico, dalla console invece che dalle impostazioni. */
  async _onTempoAuto() {
    await game.settings.set(MODULO, "mesiAuto",
      !(game.settings.get(MODULO, "mesiAuto") !== false));
    this.render();
  },

  /** Sfoglia i mesi: `data-mese` e' lo scarto da adesso, come nell'App. */
  _onCalMese(event, target) {
    this.stato.mese = Number(target.dataset.mese) || 0;
    if (this.stato.mese === 0) this.stato.giorno = null;
    this.stato.fascicolo = null;
    this.render();
  },

  /** Tocca un giorno: sotto la griglia compaiono i suoi eventi. */
  _onCalGiorno(event, target) {
    this.stato.giorno = target.dataset.giorno;
    this.stato.fascicolo = null;
    this.render();
  },

  async _onCalSalva() {
    const leggi = (nome) => (this.element.querySelector(`[name="${nome}"]`)?.value ?? "").trim();
    const titolo = leggi("calTitolo");
    if (!titolo) {
      ui.notifications.warn(game.i18n.localize("CPRX.CampoObbligatorio"));
      return;
    }

    // Il campo e' un `input type="date"`, che parla gia' in `YYYY-MM-DD`:
    // e' la stessa chiave con cui gli eventi si agganciano ai giorni.
    const giorno = leggi("calGiorno");
    if (!daChiaveGiorno(giorno)) {
      ui.notifications.warn(game.i18n.localize("CPRX.TempoDataStorta"));
      return;
    }

    // Chi lo vede: la tendina dice le due cose per esteso. Un evento nuovo
    // nasce privato — un appunto che finisce per sbaglio sul telefono di
    // tutti e' peggio di un evento che il master deve ancora pubblicare.
    const privato = leggi("calVisibilita") !== "tavolo";
    const dati = { titolo, giorno, testo: leggi("calTesto"), privato };
    const voci = calendarioVoci();
    let eraPrivato = true;

    if (this.stato.fascicolo === "nuovo") {
      voci.push({ id: foundry.utils.randomID(), ...dati });
    } else {
      const indice = voci.findIndex(v => v.id === this.stato.fascicolo);
      if (indice >= 0) {
        eraPrivato = !!voci[indice].privato;
        voci[indice] = { ...voci[indice], ...dati };
      }
    }

    await scriviCalendario(voci);

    // Il tavolo lo sa quando un evento diventa suo: appena creato pubblico,
    // o quando un appunto viene reso pubblico. Una correzione a un evento
    // gia' pubblico non squilla di nuovo.
    if (!privato && eraPrivato) {
      const quando = formattaData(daChiaveGiorno(giorno) ?? istante(),
        { weekday: "short", day: "numeric", month: "short" });
      for (const attore of elencoGiocatori()) {
        await segnaAvviso(attore, {
          app: "calendario", icona: APP.calendario.icona, squilla: true,
          titolo: game.i18n.format("CPRX.CalAvvisoNuovo", { titolo }),
          testo: quando
        });
      }
    }
    this.stato.fascicolo = null;
    // La griglia va dove sta l'evento appena salvato: chi lo ha spostato a
    // un altro mese lo deve vedere li', non cercarlo.
    const data = daChiaveGiorno(giorno);
    const ora = istante();
    this.stato.giorno = giorno;
    this.stato.mese = (data.getUTCFullYear() - ora.getUTCFullYear()) * 12
      + (data.getUTCMonth() - ora.getUTCMonth());
    this.render();
  },

  async _onCalElimina(event, target) {
    const conferma = await AgentMaster._chiediConferma(
      game.i18n.localize("CPRX.Elimina"),
      game.i18n.localize("CPRX.ConfermaEliminaTesto")
    );
    if (!conferma) return;

    await scriviCalendario(calendarioVoci().filter(v => v.id !== target.dataset.id));
    this.stato.fascicolo = null;
    this.render();
  },

  /**
   * Chiude una settimana di downtime: il master scrive l'esito e la voce
   * smette di essere modificabile dal giocatore. Scrive diretto sulla sua
   * scheda — il master la possiede — senza buste ne' client eletti.
   */
  async _onDtChiudi(event, target) {
    const attore = game.actors.get(target.dataset.attore);
    if (!attore) return;

    const esito = (this.element.querySelector(
      `[name="dtEsito-${target.dataset.id}"]`)?.value ?? "").trim();

    const voci = downtimeDi(attore).map(v => v.id === target.dataset.id
      ? { ...v, stato: "chiuso", esito, chiuso: adesso() }
      : v);

    await scriviDowntime(attore, voci);
    await segnaAvviso(attore, {
      genere: "downtime",
      titolo: game.i18n.localize("CPRX.AvvisoDowntime"),
      testo: esito || game.i18n.localize("CPRX.DtChiusaSenzaEsito")
    });

    Agent.istanze.get(attore.id)?.aggiorna();
    this.render();
  },
};
