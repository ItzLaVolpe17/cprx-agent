/**
 * Phone: preferiti, recenti, contatti, tastierino e la scheda di un contatto.
 *
 * Metodi della classe `Agent`: si montano sulla classe in
 * `finestra.js` con `mescola()`, quindi `this` e' la finestra come se
 * fossero scritti dentro. `azioni` sono i metodi statici (i gestori di
 * `data-action`), `metodi` quelli dell'istanza.
 */
import {
  APP, MODULO, adesso
} from "../comune.js";
import {
  attorePerNumero, nomePerNumero, normalizzaNumero
} from "../rete.js";
import {
  etichettaCoperta, iniziali, numeriCoperti
} from "../copertura.js";
import {
  giornoDi, momento, oraDi
} from "../ora.js";
import {
  nomeGruppoPredefinito
} from "../gruppi.js";
import {
  segnoPerConto
} from "../traffico.js";
import {
  ESITO_CHIAMATA, chiamatePerse, chiamateRecenti
} from "../chiamate.js";
import {
  leggiVoci, scriviVoci
} from "../dati.js";

export const metodi = {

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
  _contestoTelefono() {
    const scheda = ["preferiti", "recenti", "contatti"].includes(this.stato.telefonoScheda)
      ? this.stato.telefonoScheda
      : "tastierino";

    const apertoContatto = !!this.stato.contattoNumero;

    const base = {
      vistaTelefono: true,
      etichettaApp: game.i18n.localize("CPRX.AppTelefono"),
      iconaApp: APP.telefono.icona,
      telefonoScheda: scheda,
      schedaContatto: apertoContatto,
      schedaTastierino: !apertoContatto && scheda === "tastierino",
      schedaRecenti: !apertoContatto && scheda === "recenti",
      schedaContatti: !apertoContatto && scheda === "contatti",
      schedaPreferiti: !apertoContatto && scheda === "preferiti",
      telefonoSchede: [
        { chiave: "preferiti", icona: "fa-solid fa-star", etichetta: game.i18n.localize("CPRX.TelefonoPreferiti"), attiva: !apertoContatto && scheda === "preferiti" },
        { chiave: "recenti", icona: "fa-solid fa-clock-rotate-left", etichetta: game.i18n.localize("CPRX.Recenti"), attiva: !apertoContatto && scheda === "recenti", conteggio: chiamatePerse(this.attore) },
        { chiave: "contatti", icona: APP.contatti.icona, etichetta: game.i18n.localize("CPRX.AppContatti"), attiva: !apertoContatto && scheda === "contatti" },
        { chiave: "tastierino", icona: "fa-solid fa-grip", etichetta: game.i18n.localize("CPRX.TelefonoTastierino"), attiva: !apertoContatto && scheda === "tastierino" }
      ]
    };

    if (apertoContatto) return { ...base, ...this._contestoContatto() };
    if (scheda === "recenti") return { ...base, ...this._contestoRecenti() };
    if (scheda === "contatti" || scheda === "preferiti") {
      return { ...base, ...this._contestoRubrica(scheda === "preferiti") };
    }

    const composto = this.stato.composto ?? "";

    return {
      ...base,
      composto,
      // La riga sotto il display dice a che punto sei: e' la sola cosa che
      // il telefono sa di un numero mentre lo stai ancora scrivendo.
      numeroInfo: game.i18n.localize(composto
        ? (attorePerNumero(normalizzaNumero(composto))
            ? "CPRX.NumeroRaggiungibile"
            : "CPRX.NumeroInComposizione")
        : "CPRX.ComponiNumero"),
      // Le lettere sotto le cifre: su un tastierino ci sono, e senza si vede
      // subito che non e' un telefono.
      tasti: [
        { cifra: "1", lettere: "" }, { cifra: "2", lettere: "ABC" }, { cifra: "3", lettere: "DEF" },
        { cifra: "4", lettere: "GHI" }, { cifra: "5", lettere: "JKL" }, { cifra: "6", lettere: "MNO" },
        { cifra: "7", lettere: "PQRS" }, { cifra: "8", lettere: "TUV" }, { cifra: "9", lettere: "WXYZ" },
        { cifra: "*", lettere: "" }, { cifra: "0", lettere: "+" }, { cifra: "#", lettere: "" }
      ]
    };
  },

  /** Lo storico: una riga per telefonata, con l'esito e l'ora. */
  _contestoRecenti() {
    const ora = (voce) => oraDi(momento(voce));
    const giorno = (voce) => giornoDi(momento(voce));

    const righe = chiamateRecenti(this.attore).map(r => {
      const coperto = this._coperto(r.numero, r.anonimo);
      return {
        idChiamata: r.idChiamata,
        numero: r.numero,
        coperto,
        gruppo: r.gruppo,
        nome: r.gruppo
          ? (r.nomeGruppo || nomeGruppoPredefinito(r.membri))
          : (coperto ? etichettaCoperta() : (nomePerNumero(this.attore, r.numero) || r.nome || r.numero)),
        // Coperto vuol dire coperto anche qui: nei recenti il numero non si
        // scrive, e il tasto richiama lo stesso perche' passa da `data-numero`.
        // In un gruppo il numero non ce n'e' uno solo, quindi non se ne
        // scrive nessuno.
        etichettaNumero: (coperto || r.gruppo) ? "" : r.numero,
        esito: r.esito,
        persa: r.esito === "persa",
        icona: r.esito === "persa" ? "fa-solid fa-phone-slash"
          : (r.esito === "fatta" ? "fa-solid fa-phone-arrow-up-right" : "fa-solid fa-phone"),
        quando: `${giorno(r)} · ${ora(r)}`
      };
    });

    return { recenti: righe, haRecenti: righe.length > 0 };
  },

  /**
   * La rubrica dentro Phone: chiama, scrivi, apri la scheda. Con
   * `soloPreferiti` e' la stessa lista filtrata — una linguetta in meno da
   * mantenere, e i preferiti sono contatti, non un'altra cosa.
   */
  _contestoRubrica(soloPreferiti = false) {
    const coperti = numeriCoperti(this.attore);
    const cerca = soloPreferiti ? "" : (this.stato.ricerca ?? "").trim().toLowerCase();

    const rubrica = leggiVoci(this.attore, "contatti")
      .filter(v => !soloPreferiti || v.preferito)
      // La ricerca non guarda il numero: un numero coperto non si scrive,
      // e cercarlo lo farebbe emergere da quale riga resta in elenco.
      .filter(v => !cerca || [v.nome, v.ruolo, v.handle]
        .filter(Boolean).join(" ").toLowerCase().includes(cerca))
      .map(v => {
        const numero = v.numero ? normalizzaNumero(v.numero) : "";
        const coperto = !!numero && coperti.has(numero);
        return {
          id: v.id,
          numero,
          coperto,
          preferito: !!v.preferito,
          chiamabile: !!numero,
          iniziale: iniziali(coperto ? etichettaCoperta() : (v.nome || numero || "—")),
          nome: coperto ? etichettaCoperta() : (v.nome || numero || "—"),
          sotto: coperto ? "" : [numero, v.ruolo, v.handle].filter(Boolean).join(" · ")
        };
      });

    return {
      rubrica,
      haRubrica: rubrica.length > 0,
      mostraRubrica: true,
      soloPreferiti,
      ricerca: cerca ? (this.stato.ricerca ?? "") : "",
      // Due elenchi vuoti diversi: «non hai contatti» e «non ne hai messo
      // nessuno fra i preferiti» non sono lo stesso problema.
      vuotoRubrica: game.i18n.localize(
        soloPreferiti ? "CPRX.NessunPreferito" : "CPRX.NessunContatto")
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
  _contestoContatto() {
    const numero = normalizzaNumero(this.stato.contattoNumero ?? "");
    const voce = leggiVoci(this.attore, "contatti")
      .find(v => v.numero && normalizzaNumero(v.numero) === numero) ?? null;

    const coperto = this._coperto(numero, false);
    const nome = coperto
      ? etichettaCoperta()
      : (voce?.nome || nomePerNumero(this.attore, numero) || numero);

    const ora = (voce) => oraDi(momento(voce));
    const giorno = (voce) => giornoDi(momento(voce));

    const storico = chiamateRecenti(this.attore)
      .filter(r => !r.gruppo && r.numero === numero)
      .slice(0, 6)
      .map(r => ({
        esito: r.esito,
        persa: r.esito === "persa",
        icona: r.esito === "persa" ? "fa-solid fa-phone-slash"
          : (r.esito === "fatta" ? "fa-solid fa-phone-arrow-up-right" : "fa-solid fa-phone"),
        etichetta: game.i18n.localize(ESITO_CHIAMATA[r.esito] ?? ESITO_CHIAMATA.fatta),
        quando: `${giorno(r)} · ${ora(r)}`
      }));

    const righe = [];
    if (!coperto) righe.push({ etichetta: game.i18n.localize("CPRX.CampoNumero"), valore: numero });
    if (voce?.ruolo) righe.push({ etichetta: game.i18n.localize("CPRX.CampoRuolo"), valore: voce.ruolo });
    if (voce?.handle) righe.push({ etichetta: game.i18n.localize("CPRX.CampoHandle"), valore: voce.handle });

    return {
      contatto: {
        numero,
        coperto,
        nome,
        iniziale: iniziali(nome),
        sotto: voce?.ruolo || "",
        note: coperto ? "" : (voce?.note || ""),
        id: voce?.id ?? "",
        inRubrica: !!voce,
        preferito: !!voce?.preferito,
        righe,
        storico,
        haStorico: storico.length > 0
      }
    };
  },

  /** Aprire i recenti spegne il pallino delle perse. */
  async _segnaChiamateViste() {
    if (!segnoPerConto(this.attore)) return;
    await this.attore.setFlag(MODULO, "chiamateViste", adesso());
  },
};

export const azioni = {

  _onTelefonoScheda(event, target) {
    this.stato.telefonoScheda = target.dataset.scheda;
    // Toccare una linguetta chiude la scheda di un contatto: la scheda sta
    // *sopra* le liste, non accanto, e restare aperti su un contatto mentre
    // in fondo si accende «recenti» non vorrebbe dire niente.
    this.stato.contattoNumero = null;
    this._scorrimento = 0;
    if (this.stato.telefonoScheda === "recenti") this._segnaChiamateViste();
    this.render();
  },

  _onApriContatto(event, target) {
    const numero = normalizzaNumero(target.dataset.numero ?? "");
    if (!numero) return;
    this.stato = { ...this.stato, app: "telefono", contattoNumero: numero };
    this._scorrimento = 0;
    this.render();
  },

  _onChiudiContatto() {
    this.stato = { ...this.stato, contattoNumero: null };
    this._scorrimento = 0;
    this.render();
  },

  /**
   * La stella. Vale solo su chi e' gia' in rubrica: un preferito e' un
   * contatto marcato, non una seconda lista con dentro dei numeri.
   */
  async _onPreferito(event, target) {
    if (!this.attore?.isOwner) return;

    const numero = normalizzaNumero(target.dataset.numero ?? "");
    const voci = leggiVoci(this.attore, "contatti");
    const voce = voci.find(v => v.numero && normalizzaNumero(v.numero) === numero);
    if (!voce) return;

    await scriviVoci(this.attore, "contatti",
      voci.map(v => (v === voce ? { ...v, preferito: !v.preferito } : v)));
    this.render();
  },

  /**
   * Tastierino: le cifre si accumulano in `composto`, senza toccare i flag.
   * Si rilegge sempre il campo prima, altrimenti un numero scritto a mano
   * verrebbe cancellato dal primo tasto premuto.
   */
  _onCifra(event, target) {
    const attuale = this.element.querySelector('[name="composto"]')?.value ?? this.stato.composto ?? "";
    this.stato.composto = `${attuale}${target.dataset.cifra}`.slice(0, 12);
    this.render();
  },

  _onCancellaCifra() {
    const attuale = this.element.querySelector('[name="composto"]')?.value ?? this.stato.composto ?? "";
    this.stato.composto = attuale.slice(0, -1);
    this.render();
  },
};
