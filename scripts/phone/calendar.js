/**
 * Il calendario e il tempo morto.
 *
 * Metodi della classe `Agent`: si montano sulla classe in
 * `finestra.js` con `mescola()`, quindi `this` e' la finestra come se
 * fossero scritti dentro. `azioni` sono i metodi statici (i gestori di
 * `data-action`), `metodi` quelli dell'istanza.
 */
import {
  APP, APP_ACQUISTABILI, adesso
} from "../common.js";
import {
  oraMondo
} from "../clock.js";
import {
  alloggi, etichettaCasa, statoCasa
} from "../housing.js";
import {
  ATTIVITA, GIORNI_INIZIALI, calendarioPubblico, chiaveGiorno, daChiaveGiorno,
  downtimeDi, etichettaSettimana, formattaData, grigliaMese, istante,
  scriviDowntime, secondiAlMeseProssimo, settimanaDellAnno, settimanaDiGioco
} from "../time.js";
import {
  appInstallate
} from "../data.js";

export const metodi = {

  /**
   * Il calendario: che giorno e' nel mondo, cosa c'e' in programma, e cosa
   * fai della settimana.
   *
   * La griglia del mese e' una griglia vera — sette colonne, la settimana
   * che comincia di lunedi' come in Europa — e i giorni che sporgono dal
   * mese sono resi lo stesso, spenti, perche' una griglia con dei buchi si
   * legge peggio di una piena.
   *
   * Il giorno scelto sta in `stato.giorno`, il mese sfogliato in
   * `stato.mese` (uno scarto in mesi da oggi, non una data). La griglia la
   * costruisce `grigliaMese()`: qui si aggiunge solo quello che il
   * calendario non sa da solo — qual e' oggi, qual e' aperto, dove c'e'
   * qualcosa in programma.
   */
  _contestoCalendario() {
    const oggi = istante();
    const chiaveOggi = chiaveGiorno(oggi);
    const scarto = Number(this.stato.mese) || 0;
    const scelto = this.stato.giorno ?? chiaveOggi;

    const conEventi = new Set(calendarioPubblico().map(v => v.giorno));
    const { primo, celle } = grigliaMese(scarto, oggi);

    for (const c of celle) {
      if (c.fuori) continue;
      c.oggi = c.chiave === chiaveOggi;
      c.scelto = c.chiave === scelto;
      c.punto = conEventi.has(c.chiave);
    }

    const dataScelta = daChiaveGiorno(scelto);
    const eventi = calendarioPubblico()
      .filter(v => v.giorno === scelto)
      .map(v => ({ id: v.id, titolo: v.titolo || "—", testo: v.testo ?? "" }));

    // Il prossimo che arriva, da oggi in avanti: un calendario che non dice
    // cosa sta per succedere non serve a niente.
    const prossimi = calendarioPubblico()
      .filter(v => v.giorno >= chiaveOggi)
      .sort((a, b) => a.giorno.localeCompare(b.giorno))
      .slice(0, 4)
      .map(v => ({
        id: v.id,
        titolo: v.titolo || "—",
        quando: formattaData(daChiaveGiorno(v.giorno) ?? oggi,
          { day: "numeric", month: "short" }),
        oggi: v.giorno === chiaveOggi
      }));

    // Le scadenze: quello che ti verra' addebitato, e quando. Non e' un
    // elenco archiviato — si ricava da dove i numeri stanno gia': il canone
    // dalla Casa, l'abbonamento dall'App che ce l'ha. Chi aggiunge una spesa
    // ricorrente la aggiunga qui, non in un secondo registro.
    const casa = statoCasa(this.attore);
    // Il primo del mese che viene. Passa da `istante()` e non da una data
    // costruita a mano: la data del mondo e' il contatore piu' `dataZero`,
    // e un `new Date(worldTime * 1000)` finirebbe nel 1970.
    const primoProssimo = istante(oraMondo() + secondiAlMeseProssimo(oggi));
    const scadenze = [];

    if (casa.totale > 0) {
      scadenze.push({
        chiave: "casa",
        titolo: game.i18n.localize("CPRX.HomeReason"),
        nota: etichettaCasa(alloggi()[casa.alloggio]),
        quando: formattaData(primoProssimo, { day: "numeric", month: "short" }),
        importo: -casa.totale
      });
    }

    if (appInstallate(this.attore).includes("brainwasher")) {
      scadenze.push({
        chiave: "brainwasher",
        titolo: APP_ACQUISTABILI.brainwasher.nome,
        nota: game.i18n.localize("CPRX.CalMonthly"),
        quando: formattaData(primoProssimo, { day: "numeric", month: "short" }),
        importo: -APP_ACQUISTABILI.brainwasher.prezzo
      });
    }

    return {
      vistaCalendario: true,
      etichettaApp: game.i18n.localize("CPRX.AppCalendar"),
      iconaApp: APP.calendario.icona,
      scadenze,
      haScadenze: scadenze.length > 0,

      /* --- oggi --- */
      oggiLungo: formattaData(oggi),
      oggiOra: istante().toLocaleTimeString(game.i18n.lang,
        { hour: "2-digit", minute: "2-digit", timeZone: "UTC" }),
      settimanaNumero: settimanaDellAnno(),

      /* --- la griglia --- */
      intestazioneMese: formattaData(primo, { month: "long", year: "numeric" }).toUpperCase(),
      iniziali: GIORNI_INIZIALI.map(k => game.i18n.localize(k)),
      celle,
      seguente: scarto + 1,
      precedente: scarto - 1,
      tornaOggi: scarto !== 0,

      /* --- il giorno aperto --- */
      giornoScelto: scelto,
      giornoLungo: formattaData(dataScelta ?? oggi, { weekday: "long", day: "numeric", month: "long" }),
      eventi,
      haEventi: eventi.length > 0,
      prossimi,
      haProssimi: prossimi.length > 0,

      /* --- il downtime della settimana --- */
      ...this._contestoDowntime()
    };
  },

  /**
   * La settimana corrente: cosa hai dichiarato di fare, e cosa ne ha detto
   * il master. Una dichiarazione per settimana — il downtime e' la
   * settimana, non un elenco di cose da fare dentro la settimana — e
   * finche' il master non la chiude resta modificabile.
   */
  _contestoDowntime() {
    const settimana = settimanaDiGioco();
    const voci = downtimeDi(this.attore);
    const questa = voci.find(v => v.settimana === settimana) ?? null;
    const chiuso = questa?.stato === "chiuso";

    const attivita = Object.entries(ATTIVITA).map(([chiave, def]) => ({
      chiave,
      etichetta: game.i18n.localize(def.etichetta),
      icona: def.icona,
      scelta: chiave === (questa?.attivita ?? "riposo")
    }));

    return {
      // Il numero mostrato e' quello dell'anno; `settimana` resta la chiave.
      dtSettimana: settimanaDellAnno(),
      dtModulo: this.stato.dichiara === true && !chiuso,
      dtAttivita: attivita,
      dtVoce: questa ? {
        etichetta: game.i18n.localize(ATTIVITA[questa.attivita]?.etichetta ?? "CPRX.DtBusiness"),
        icona: ATTIVITA[questa.attivita]?.icona ?? ATTIVITA.affari.icona,
        nota: questa.nota ?? "",
        chiuso,
        esito: questa.esito ?? ""
      } : null,
      // Chiusa dal master non si tocca piu': l'esito e' scritto.
      dtModificabile: !chiuso,
      // Le settimane passate, per ricordarsi cosa si e' fatto.
      dtStorico: voci
        .filter(v => v.settimana !== settimana)
        .slice(0, 6)
        .map(v => ({
          settimana: etichettaSettimana(v.settimana),
          etichetta: game.i18n.localize(ATTIVITA[v.attivita]?.etichetta ?? "CPRX.DtBusiness"),
          icona: ATTIVITA[v.attivita]?.icona ?? ATTIVITA.affari.icona,
          esito: v.esito ?? "",
          chiuso: v.stato === "chiuso"
        })),
      dtHaStorico: voci.some(v => v.settimana !== settimana)
    };
  },
};

export const azioni = {

  /* --- calendario e downtime --- */

  /**
   * Sfoglia i mesi. Lo scarto sta in `stato`, non una data: vedi il contesto.
   *
   * Sfogliando si sposta anche il giorno aperto, al primo del mese che si
   * apre — o a oggi, se si torna al mese corrente. Lasciarlo dov'era voleva
   * dire aprire febbraio e leggerci sotto gli eventi del 3 gennaio.
   */
  _onCalMese(event, target) {
    const scarto = Number(target.dataset.mese) || 0;
    this.stato.mese = scarto;

    const oggi = istante();
    this.stato.giorno = scarto === 0
      ? chiaveGiorno(oggi)
      : chiaveGiorno(new Date(Date.UTC(oggi.getUTCFullYear(), oggi.getUTCMonth() + scarto, 1)));

    this.render();
  },

  _onCalGiorno(event, target) {
    this.stato.giorno = target.dataset.giorno;
    this.render();
  },

  _onDtApri() {
    this.stato.dichiara = true;
    this.render();
  },

  _onDtAnnulla() {
    this.stato.dichiara = false;
    this.render();
  },

  /**
   * Dichiara — o corregge — cosa fai della settimana. Una voce per
   * settimana: se c'e' gia' si riscrive, e finche' il master non l'ha
   * chiusa resta tua.
   */
  async _onDtSalva() {
    if (!this.puoScrivere) return;

    const attivita = this.element.querySelector('[name="dtAttivita"]')?.value;
    if (!ATTIVITA[attivita]) return;

    const nota = (this.element.querySelector('[name="dtNota"]')?.value ?? "").trim();
    const settimana = settimanaDiGioco();
    const voci = downtimeDi(this.attore);
    const questa = voci.find(v => v.settimana === settimana);

    // Chiusa dal master non si tocca: l'esito e' gia' scritto.
    if (questa?.stato === "chiuso") return;

    const aggiornate = [
      ...voci.filter(v => v.settimana !== settimana),
      {
        id: questa?.id ?? foundry.utils.randomID(),
        creato: questa?.creato ?? adesso(),
        mondo: questa?.mondo ?? oraMondo(),
        settimana,
        attivita,
        nota,
        stato: "attesa",
        esito: ""
      }
    ];

    await scriviDowntime(this.attore, aggiornate);
    this.stato.dichiara = false;
    this.render();
  },

  /** Ci ho ripensato: la settimana torna libera. Solo se non e' chiusa. */
  async _onDtRitira() {
    if (!this.puoScrivere) return;

    const settimana = settimanaDiGioco();
    const voci = downtimeDi(this.attore);
    if (voci.find(v => v.settimana === settimana)?.stato === "chiuso") return;

    await scriviDowntime(this.attore, voci.filter(v => v.settimana !== settimana));
    this.stato.dichiara = false;
    this.render();
  },
};
