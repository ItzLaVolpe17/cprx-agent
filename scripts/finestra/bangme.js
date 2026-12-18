/**
 * BangMe!, i trasferimenti fra Agent.
 *
 * Metodi della classe `Agent`: si montano sulla classe in
 * `finestra.js` con `mescola()`, quindi `this` e' la finestra come se
 * fossero scritti dentro. `azioni` sono i metodi statici (i gestori di
 * `data-action`), `metodi` quelli dell'istanza.
 */
import {
  APP_ACQUISTABILI, TIPO, accredita, adesso, trovaEddies
} from "../comune.js";
import {
  nomePerNumero, normalizzaNumero
} from "../rete.js";
import {
  chiudiRichiesta, segnaMovimento
} from "../banca.js";
import {
  etichettaCoperta, iniziali, numeriCoperti
} from "../copertura.js";
import {
  oraMondo
} from "../ora.js";
import {
  invia
} from "../traffico.js";
import {
  identita
} from "../personaggio.js";
import {
  leggiVoci
} from "../dati.js";

export const metodi = {

  /**
   * BangMe!: «trasferire denaro tra due Agent con l'app installata». I soldi
   * sono quelli della scheda e la strada e' quella della Banca — `accredita()`
   * da una parte, la busta con `accredito` dall'altra. Qui cambia solo il
   * gesto: importi pronti e i destinatari presi dalla rubrica.
   */
  _contestoBangme() {
    const eddies = trovaEddies(this.attore);
    return {
      vistaBangme: true,
      eddies: eddies.valore,
      eddiesNoti: eddies.valore !== null,
      trasf: this._contestoTrasferimento("invia")
    };
  },

  /**
   * Mandare o chiedere soldi, in tre passi: a chi, quanto, conferma. Lo usano
   * BangMe e i due pannelli della Banca, che prima erano tre moduli diversi
   * per la stessa cosa — e quello della Banca erano tre campi senza nome.
   *
   * Un passo alla volta: finche' non hai scelto a chi, «quanto» non c'e'.
   * Il tasto in fondo dice tutta la frase — «Invia 200 eb a Rogue» — cosi'
   * prima di premerlo si legge cosa succedera'.
   *
   * Il destinatario si sceglie toccando la rubrica, o scrivendo un numero.
   * Un numero coperto resta `???`: il numero va solo in `data-numero`.
   */
  _contestoTrasferimento(modo) {
    const coperti = numeriCoperti(this.attore);
    const scelto = normalizzaNumero(this.stato.bersaglio ?? "");
    const importo = Math.max(0, Math.floor(Number(this.stato.importo) || 0));
    const eddies = trovaEddies(this.attore);

    const nomeDi = (numero) => coperti.has(numero)
      ? etichettaCoperta()
      : (nomePerNumero(this.attore, numero) || numero);

    const destinatari = leggiVoci(this.attore, "contatti")
      .filter(v => v.numero)
      .map(v => {
        const numero = normalizzaNumero(v.numero);
        const coperto = coperti.has(numero);
        const nome = coperto ? etichettaCoperta() : (v.nome || numero);
        return { numero, nome, iniziale: iniziali(nome), sotto: coperto ? "" : numero };
      });

    const chi = scelto ? nomeDi(scelto) : "";
    const formato = modo === "chiedi" ? "CPRX.TrasfChiedi" : "CPRX.TrasfInvia";
    const restano = eddies.valore === null ? null : eddies.valore - importo;

    return {
      chiedi: modo === "chiedi",
      destinatari,
      vuoto: destinatari.length === 0,
      scelto: scelto ? { nome: chi, iniziale: iniziali(chi) } : null,
      importo: importo || "",
      importi: [50, 200, 1000, 5000].map(v => ({
        valore: v,
        etichetta: v >= 1000 ? `${v / 1000}K` : String(v),
        scelto: importo === v
      })),
      pronto: !!scelto && importo > 0,
      // Pagando una richiesta la causale arriva gia' scritta.
      causale: this.stato.causale ?? "",
      chi,
      formato,
      etichetta: importo > 0
        ? game.i18n.format(formato, { quanto: importo, chi })
        : game.i18n.localize("CPRX.TrasfMettiImporto"),
      // Quanto ti resta dopo: chi chiede non spende niente.
      restano: modo === "chiedi" || restano === null ? null : restano,
      saldo: eddies.valore,
      sotto: modo !== "chiedi" && restano !== null && restano < 0
    };
  },

  /**
   * Il trasferimento e' uno solo, per BangMe e per la Banca: mi addebito da
   * solo, e l'accredito viaggia sulla busta perche' sulla scheda di un altro
   * non posso scrivere — lo applica il client eletto, la stessa strada di
   * MedScan. L'addebito viene prima: se fallisce non parte niente. Il buco
   * possibile e' quello gia' noto degli acquisti — soldi tolti e messaggio
   * mai partito — e Foundry non ha transazioni per chiuderlo.
   */
  async _eseguiTrasferimento(app) {
    if (!this.puoScrivere) return;

    const quanto = this._importoScritto();
    if (!Number.isFinite(quanto) || quanto <= 0) {
      ui.notifications.warn(game.i18n.localize("CPRX.BancaImportoNonValido"));
      return;
    }

    const rotta = await this._rotta(this.stato.bersaglio ?? "");
    if (!rotta) return;
    // Il numero libero del master non ha una scheda: non c'e' dove
    // accreditare. Prima la Banca ci provava e si rompeva a meta'.
    if (!rotta.attoreAltro) {
      ui.notifications.warn(game.i18n.localize("CPRX.TrasfNessunConto"));
      return;
    }

    const eddies = trovaEddies(this.attore);
    if (eddies.valore === null || eddies.valore < quanto) {
      ui.notifications.warn(game.i18n.localize("CPRX.SoldiInsufficienti"));
      return;
    }

    const scritta = (this.element.querySelector('[name="causale"]')?.value ?? "").trim();
    const causale = scritta || (app === "bangme"
      ? game.i18n.localize("CPRX.BangCausale")
      : game.i18n.localize("CPRX.BancaSenzaCausale"));

    if (!(await accredita(this.attore, -quanto, causale))) {
      ui.notifications.error(game.i18n.localize("CPRX.EddiesNonScrivibili"));
      return;
    }

    await segnaMovimento(this.attore, {
      id: foundry.utils.randomID(),
      quando: adesso(), mondo: oraMondo(),
      importo: -quanto,
      causale,
      controparte: identita(rotta.attoreAltro).handle
    });

    await invia({
      tipo: TIPO.SERVIZIO,
      app,
      titolo: app === "bangme"
        ? APP_ACQUISTABILI.bangme.nome
        : game.i18n.localize("CPRX.AppBanca"),
      da: rotta.mio,
      a: rotta.altro,
      daAttore: this.attore,
      aAttore: rotta.attoreAltro,
      testo: game.i18n.format("CPRX.BancaRicevuto", { quanto, da: identita(this.attore).handle }),
      accredito: {
        su: rotta.attoreAltro.id,
        importo: quanto,
        causale,
        controparte: identita(this.attore).handle
      }
    });

    // Se il bonifico paga una richiesta, e va a chi l'ha fatta, la
    // richiesta si chiude. Cambiato il destinatario, resta aperta.
    if (this.stato.richiestaId && normalizzaNumero(rotta.altro) === this.stato.richiestaDa) {
      await chiudiRichiesta(this.attore, this.stato.richiestaId);
    }

    // Fatto: si torna al primo passo, e la Banca torna al conto.
    this.stato = {
      ...this.stato, importo: 0, bersaglio: "", bancaModulo: "",
      causale: "", richiestaId: null, richiestaDa: null
    };
    ui.notifications.info(game.i18n.format("CPRX.BancaInviato", { quanto }));
    this.render();
  },

  /** Il campo dell'importo cambia: stato, pillole, tasto e saldo che resta. */
  _scriviImporto(valore) {
    const quanto = Math.max(0, Math.floor(Number(valore) || 0));
    this.stato.importo = quanto;
    for (const p of this.element.querySelectorAll("[data-action='trasfImporto']")) {
      p.classList.toggle("attiva", Number(p.dataset.importo) === quanto);
    }
    const cta = this.element.querySelector("[data-trasf-cta]");
    if (cta) {
      cta.textContent = quanto > 0
        ? game.i18n.format(cta.dataset.formato, { quanto, chi: cta.dataset.chi })
        : game.i18n.localize("CPRX.TrasfMettiImporto");
      cta.classList.toggle("scarica", quanto <= 0);
    }
    const resto = this.element.querySelector("[data-trasf-restano]");
    if (resto) {
      const dopo = Number(resto.dataset.saldo) - quanto;
      resto.textContent = game.i18n.format("CPRX.TrasfRestano", { quanto: dopo });
      resto.classList.toggle("critico", dopo < 0);
    }
  },

  /** L'importo del passo «quanto»: il campo vince sulla pillola. */
  _importoScritto() {
    const campo = this.element.querySelector('[name="importo"]')?.value;
    return Math.floor(Number(campo || this.stato.importo || 0));
  },
};

export const azioni = {

  /* --- BangMe! ------------------------------------------------------ */

  /** Passo «a chi»: tocchi una riga della rubrica. Vuoto vuol dire «cambia». */
  _onTrasfA(event, target) {
    this.stato = { ...this.stato, bersaglio: target.dataset.numero ?? "" };
    this.render();
  },

  /** Passo «a chi», col numero scritto a mano invece che preso dalla rubrica. */
  _onTrasfNumero() {
    const numero = normalizzaNumero(this.element.querySelector('[name="trasfNumero"]')?.value ?? "");
    if (!numero) {
      ui.notifications.warn(game.i18n.localize("CPRX.NumeroNonValido"));
      return;
    }
    this.stato = { ...this.stato, bersaglio: numero };
    this.render();
  },

  /** Passo «quanto»: le pillole degli importi pronti. */
  _onTrasfImporto(event, target) {
    this.stato = { ...this.stato, importo: Number(target.dataset.importo) || 0 };
    this.render();
  },

  /**
   * Il trasferimento e' quello della Banca: mi addebito da solo, e
   * l'accredito viaggia sulla busta perche' sulla scheda di un altro non
   * posso scrivere. L'addebito viene prima: se fallisce non parte niente.
   */
  async _onBangInvia() {
    await this._eseguiTrasferimento("bangme");
  },
};
