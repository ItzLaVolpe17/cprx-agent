/**
 * La Banca: saldo, registro, invii, richieste e scadenze.
 *
 * Metodi della classe `Agent`: si montano sulla classe in
 * `finestra.js` con `mescola()`, quindi `this` e' la finestra come se
 * fossero scritti dentro. `azioni` sono i metodi statici (i gestori di
 * `data-action`), `metodi` quelli dell'istanza.
 */
import {
  APP, MODULO, TIPO, trovaEddies
} from "../comune.js";
import {
  elencoGiocatori, nomePerNumero, normalizzaNumero, numeroDi
} from "../rete.js";
import {
  chiudiRichiesta, movimenti, richiesteAperte, scadenzeDelMese
} from "../banca.js";
import {
  etichettaCoperta, iniziali, numeriCoperti
} from "../copertura.js";
import {
  etichettaQuando, giornoDi, momento, oggiGioco, oraDi
} from "../ora.js";
import {
  invia
} from "../traffico.js";
import {
  identita, numeroCarta, scadenzaCarta
} from "../personaggio.js";
import {
  alloggi, etichettaCasa, statoCasa, vitti
} from "../casa.js";
import {
  istante, secondiAlMeseProssimo
} from "../tempo.js";

export const metodi = {

  /**
   * La Banca. Il saldo si legge dalla scheda, sempre: qui non c'e' un
   * secondo saldo da tenere allineato. Quello che la Banca possiede e' il
   * registro dei movimenti.
   */
  /**
   * La Banca: una carta di credito in cima, il flusso della settimana, e i
   * movimenti raggruppati per giorno.
   *
   * I numeri sono **tutti veri** e vengono dal registro: il flusso dei sette
   * giorni, i totali di trenta, i totali di giornata. Non c'e' niente di
   * riempitivo — se il registro e' vuoto, il grafico e' piatto e lo dice.
   */
  _contestoBanca() {
    const eddies = trovaEddies(this.attore);
    const tutti = [...movimenti(this.attore)].sort((a, b) => b.quando - a.quando);

    const filtro = ["entrate", "uscite"].includes(this.stato.filtroBanca)
      ? this.stato.filtroBanca
      : "tutti";

    const giorno = 86400000;
    const oggi = oggiGioco();

    // Sette colonne, dalla piu' vecchia, sui giorni del gioco. Entrate sopra e uscite sotto sulla
    // stessa colonna, come nel progetto: la scala e' il giorno piu' grosso,
    // altrimenti un solo movimento riempie il grafico.
    const settimana = Array.from({ length: 7 }, (_, i) => {
      const inizio = oggi - (6 - i) * giorno;
      const delGiorno = tutti.filter(v => {
        const ms = momento(v);
        return ms !== null && ms >= inizio && ms < inizio + giorno;
      });
      return {
        etichetta: giornoDi(inizio, { weekday: "short" }).toUpperCase(),
        dentro: delGiorno.filter(v => v.importo > 0).reduce((s, v) => s + v.importo, 0),
        fuori: delGiorno.filter(v => v.importo < 0).reduce((s, v) => s - v.importo, 0)
      };
    });
    const piu = Math.max(1, ...settimana.map(g => Math.max(g.dentro, g.fuori)));

    const daMese = tutti.filter(v => (momento(v) ?? -Infinity) >= oggi - 30 * giorno);
    const entrateMese = daMese.filter(v => v.importo > 0).reduce((s, v) => s + v.importo, 0);
    const usciteMese = daMese.filter(v => v.importo < 0).reduce((s, v) => s - v.importo, 0);

    // Raggruppati per giorno, col totale della giornata in testa: e' come
    // si legge un estratto conto, non come si legge una lista.
    const gruppi = [];
    for (const v of tutti.slice(0, 60)) {
      if (filtro === "entrate" && v.importo <= 0) continue;
      if (filtro === "uscite" && v.importo >= 0) continue;

      const chiave = giornoDi(momento(v),
        { weekday: "short", day: "2-digit", month: "short" }).toUpperCase();
      let gruppo = gruppi.find(g => g.giorno === chiave);
      if (!gruppo) {
        gruppo = { giorno: chiave, saldo: 0, righe: [] };
        gruppi.push(gruppo);
      }
      gruppo.saldo += v.importo;
      gruppo.righe.push({
        entrata: v.importo > 0,
        importo: `${v.importo > 0 ? "+" : "−"}${Math.abs(v.importo)}`,
        segno: v.importo > 0 ? "fa-solid fa-arrow-down" : "fa-solid fa-arrow-up",
        causale: v.causale || game.i18n.localize("CPRX.BancaSenzaCausale"),
        controparte: v.controparte || "",
        ora: oraDi(momento(v))
      });
    }
    for (const g of gruppi) {
      g.saldoTesto = `${g.saldo > 0 ? "+" : g.saldo < 0 ? "−" : ""}${Math.abs(g.saldo)}`;
      g.positivo = g.saldo >= 0;
    }

    return {
      vistaBanca: true,
      etichettaApp: game.i18n.localize("CPRX.AppBanca"),
      iconaApp: APP.banca.icona,
      eddies: eddies.valore === null ? "—" : eddies.valore,
      eddiesNoti: eddies.valore !== null,
      eddiesOrigine: eddies.origine ?? game.i18n.localize("CPRX.EddiesNonTrovati"),
      intestatario: identita(this.attore).handle,
      numeroMio: numeroDi(this.attore),
      // Il numero della carta non e' un dato: e' cifratura di facciata,
      // ricavata dall'identificativo dell'attore come il seriale. Stabile,
      // e uguale a ogni apertura.
      numeroCarta: numeroCarta(this.attore),
      scadenzaCarta: scadenzaCarta(this.attore),
      bersaglio: this.stato.bersaglio ?? "",

      // Il pannello del bonifico si apre da un tasto: la Banca si apre per
      // guardare il saldo, non per mandare soldi.
      bancaModulo: this.stato.bancaModulo ?? "",
      bancaInvio: this.stato.bancaModulo === "invia",
      bancaRichiesta: this.stato.bancaModulo === "richiedi",
      bancaRichieste: this.stato.bancaModulo === "richieste",
      bancaScadenze: this.stato.bancaModulo === "scadenze",
      richieste: this._contestoRichieste(),
      scadenze: this.stato.bancaModulo === "scadenze" ? this._contestoScadenze(eddies) : null,
      // Mandare e chiedere hanno una schermata loro: carta, grafico e
      // movimenti spariscono finche' non hai finito o annullato.
      bancaPassi: ["invia", "richiedi"].includes(this.stato.bancaModulo),
      trasf: ["invia", "richiedi"].includes(this.stato.bancaModulo)
        ? this._contestoTrasferimento(this.stato.bancaModulo === "richiedi" ? "chiedi" : "invia")
        : null,
      settimana: settimana.map(g => ({
        etichetta: g.etichetta,
        dentro: Math.round((g.dentro / piu) * 100),
        fuori: Math.round((g.fuori / piu) * 100)
      })),
      nettoSettimana: settimana.reduce((s, g) => s + g.dentro - g.fuori, 0),
      entrateMese,
      usciteMese,

      filtriBanca: [
        { chiave: "tutti", etichetta: game.i18n.localize("CPRX.FiltroTutti"), attiva: filtro === "tutti" },
        { chiave: "entrate", etichetta: game.i18n.localize("CPRX.FiltroEntrate"), attiva: filtro === "entrate" },
        { chiave: "uscite", etichetta: game.i18n.localize("CPRX.FiltroUscite"), attiva: filtro === "uscite" }
      ],
      vuoto: gruppi.length === 0,
      giorni: gruppi
    };
  },

  /** Le richieste aperte, pronte per il pannello e per il tasto. */
  _contestoRichieste() {
    const coperti = numeriCoperti(this.attore);
    const aperte = richiesteAperte(this.attore);
    return {
      conta: aperte.length,
      vuoto: aperte.length === 0,
      righe: aperte.slice(0, 20).map(v => {
        const numero = normalizzaNumero(v.da);
        const nome = (coperti.has(numero) || v.anonimo)
          ? etichettaCoperta()
          : (nomePerNumero(this.attore, numero) || v.daNome || numero);
        return {
          id: v.idVoce,
          nome,
          iniziale: iniziali(nome),
          importo: Math.floor(Number(v.richiesta.importo)),
          causale: v.richiesta.causale || game.i18n.localize("CPRX.BancaSenzaCausale"),
          quando: etichettaQuando(v)
        };
      })
    };
  },

  /**
   * Il pannello delle scadenze: cosa parte il primo del mese, quando, e se
   * ci stai dentro. I conti sono quelli di `scadenzeDelMese()`.
   */
  _contestoScadenze(eddies) {
    const sc = scadenzeDelMese(this.attore);
    const casa = statoCasa(this.attore);
    const ora = istante();
    const primo = Date.UTC(ora.getUTCFullYear(), ora.getUTCMonth() + 1, 1);
    const giorni = Math.max(1, Math.ceil(secondiAlMeseProssimo(ora) / 86400));

    const righe = sc.voci.map(v => {
      if (v.chiave === "casa") {
        return {
          nome: game.i18n.localize("CPRX.ScadCasa"),
          sotto: v.gratis
            ? game.i18n.localize("CPRX.ScadPagaAzienda")
            : `${etichettaCasa(alloggi()[casa.alloggio])} · ${etichettaCasa(vitti()[casa.vitto])}`,
          importo: v.importo,
          gratis: v.importo === 0,
          app: "casa"
        };
      }
      if (v.chiave === "elflines") {
        return {
          nome: game.i18n.localize("CPRX.ScadElflines"),
          sotto: v.incluso ? game.i18n.localize("CPRX.ScadIncluso") : game.i18n.localize("CPRX.ScadAbbonamento"),
          importo: v.importo,
          gratis: v.importo === 0,
          app: "elflines"
        };
      }
      return {
        nome: v.nome,
        sotto: game.i18n.localize("CPRX.ScadAbbonamento"),
        importo: v.importo,
        gratis: false,
        app: v.chiave.slice(4)
      };
    });

    const saldo = eddies.valore;
    const dopo = saldo === null ? null : saldo - sc.totale;
    return {
      data: giornoDi(primo, { day: "numeric", month: "long", year: "numeric" }),
      giorni,
      domani: giorni === 1,
      righe,
      totale: sc.totale,
      dopo,
      manca: dopo !== null && dopo < 0 ? -dopo : 0,
      arretrati: sc.arretrati,
      arretratoImporto: sc.arretratoImporto,
      // Chi non e' nel tavolo del master non lo tocca nessuno, e
      // `mesiAuto` spento vuol dire che il mese lo riscuote il master.
      auto: game.settings.get(MODULO, "mesiAuto") !== false,
      nelTavolo: elencoGiocatori().some(a => a.id === this.attore.id)
    };
  },
};

export const azioni = {

  /** Le tre pillole sopra i movimenti: tutti, solo entrate, solo uscite. */
  _onFiltroBanca(event, target) {
    this.stato = { ...this.stato, filtroBanca: target.dataset.filtro };
    this._scorrimento = 0;
    this.render();
  },

  /**
   * I quattro tasti sotto la carta. Ognuno apre un pannello e nessuno e'
   * finto: mandare, chiedere, le richieste che ti sono arrivate, e quello
   * che ti verra' addebitato il primo del mese. Premuto due volte richiude
   * — sono interruttori, non pagine.
   *
   * Prima il terzo era «Carta», che mostrava intestatario, numero e seriale
   * gia' scritti altrove, e il quarto «Componi», che apriva il tastierino
   * del telefono: due tasti che in una banca non volevano dire niente.
   */
  _onBancaPannello(event, target) {
    const quale = target.dataset.pannello;
    this.stato = {
      ...this.stato,
      bancaModulo: this.stato.bancaModulo === quale ? "" : quale,
      bersaglio: "",
      importo: 0,
      causale: "",
      richiestaId: null,
      richiestaDa: null
    };
    this.render();
  },

  /**
   * «Paga» su una richiesta: si apre il bonifico gia' compilato — a chi,
   * quanto e perche' — e resta da confermare. Funziona dalla Banca e dalla
   * bolla del messaggio, che porta lo stesso tasto.
   */
  _onBancaPagaRichiesta(event, target) {
    const voce = richiesteAperte(this.attore).find(v => v.idVoce === target.dataset.richiesta);
    if (!voce) return;
    this._vai("banca", {
      bancaModulo: "invia",
      bersaglio: normalizzaNumero(voce.da),
      importo: Math.floor(Number(voce.richiesta.importo)),
      causale: String(voce.richiesta.causale ?? ""),
      richiestaId: voce.idVoce,
      richiestaDa: normalizzaNumero(voce.da)
    });
  },

  /** «Ignora»: la richiesta esce dall'elenco. Non parte niente. */
  async _onBancaIgnoraRichiesta(event, target) {
    if (!this.puoScrivere) return;
    await chiudiRichiesta(this.attore, target.dataset.richiesta);
    this.render();
  },

  /**
   * «Richiedi»: non muove soldi, manda un messaggio. E' l'unico modo
   * onesto — chiedere dei soldi a qualcuno non e' una transazione, e'
   * una richiesta, e chi la riceve decide.
   */
  async _onBancaRichiedi() {
    if (!this.puoScrivere) return;

    const quanto = this._importoScritto();
    const numero = this.stato.bersaglio ?? "";
    const causale = (this.element.querySelector('[name="causale"]')?.value ?? "").trim();

    if (!Number.isFinite(quanto) || quanto <= 0) {
      ui.notifications.warn(game.i18n.localize("CPRX.BancaImportoNonValido"));
      return;
    }

    const rotta = await this._rotta(numero);
    if (!rotta) return;

    await invia({
      tipo: TIPO.SMS,
      da: rotta.mio,
      a: rotta.altro,
      daAttore: this.attore,
      aAttore: rotta.attoreAltro,
      aMaster: !!rotta.aMaster,
      testo: game.i18n.format("CPRX.BancaRichiestaTesto", {
        quanto,
        causale: causale || game.i18n.localize("CPRX.BancaSenzaCausale")
      }),
      richiesta: { importo: quanto, causale }
    });

    this.stato = { ...this.stato, bancaModulo: "", bersaglio: "", importo: 0 };
    ui.notifications.info(game.i18n.format("CPRX.BancaRichiestaMandata", { quanto }));
    this.render();
  },

  /* ---------------------------------------------------------------- */
  /* Banca                                                             */
  /* ---------------------------------------------------------------- */

  /**
   * Bonifico da giocatore a giocatore. Il mittente possiede la propria
   * scheda e si addebita da solo; l'accredito sulla scheda dell'altro non
   * puo' scriverlo lui, quindi viaggia come ordine di servizio e lo applica
   * il client eletto — la stessa strada di MedScan.
   *
   * L'addebito viene prima: se fallisce non parte niente. Il buco possibile
   * e' quello gia' noto degli acquisti — soldi tolti e messaggio mai
   * partito — e Foundry non ha transazioni per chiuderlo.
   */
  async _onBancaInvia() {
    await this._eseguiTrasferimento("banca");
  },
};
