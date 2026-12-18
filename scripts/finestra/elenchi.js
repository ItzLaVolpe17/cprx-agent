/**
 * Le App con elenco: contatti, incarichi, note. Elenco, modulo, nota aperta.
 *
 * Metodi della classe `Agent`: si montano sulla classe in
 * `finestra.js` con `mescola()`, quindi `this` e' la finestra come se
 * fossero scritti dentro. `azioni` sono i metodi statici (i gestori di
 * `data-action`), `metodi` quelli dell'istanza.
 */
import {
  APP, adesso, formattaNota, spuntaNota, spunteNota, testoNota
} from "../comune.js";
import {
  normalizzaNumero
} from "../rete.js";
import {
  etichettaCoperta, iniziali, numeriCoperti
} from "../copertura.js";
import {
  giornoDi, momento, momentoTesto, oraMondo
} from "../ora.js";
import {
  etichettaStatoIncarico, incarichiPer
} from "../incarichi.js";
import {
  leggiVoci, scriviVoci
} from "../dati.js";
import {
  Agent
} from "../finestra.js";

export const metodi = {

  _contestoElenco(def, voci) {
    // Un contatto che tiene il numero coperto non mostra niente: ne' nome,
    // ne' recapito, ne' numero. Resta la riga, e resta il collegamento.
    const coperti = def.contattabile ? numeriCoperti(this.attore) : new Set();
    const cerca = (this.stato.ricerca ?? "").trim().toLowerCase();

    const righe = voci.map(v => {
      // I contatti con un numero si chiamano e si messaggiano dall'elenco.
      const numero = def.contattabile?.(v) ? normalizzaNumero(v.numero) : null;
      const coperto = !!numero && coperti.has(numero);

      return {
        id: v.id,
        titolo: coperto ? etichettaCoperta() : def.titolo(v),
        sottotitolo: coperto ? "" : def.sottotitolo(v),
        // Il corpo per intero, non la scia: una nota si legge dall'elenco,
        // e tre righe dicono molto piu' di sessanta caratteri. Senza i
        // segni: l'elenco taglia a tre righe, e un `**` mozzato si legge
        // peggio del testo. Formattata la si legge aprendola.
        corpo: coperto ? "" : (def.formatta ? testoNota(v.testo) : (v.testo ?? "")),
        spunte: def.formatta ? spunteNota(v.testo) : null,
        quando: v.creato
          ? giornoDi(momento(v), { day: "2-digit", month: "short" }).toUpperCase()
          : "",
        stato: v.stato ?? null,
        daMaster: !!v.daMaster,
        numero,
        coperto
      };
    })
      // La ricerca gira su quello che si vede gia': una riga coperta porta
      // `???` e una stringa vuota, quindi non c'e' niente da far emergere.
      .filter(r => !cerca || `${r.titolo} ${r.sottotitolo}`.toLowerCase().includes(cerca));

    return {
      vistaLista: true,
      formattato: !!def.formatta,
      etichettaApp: game.i18n.localize(def.etichetta),
      iconaApp: def.icona,
      // Il tasto in fondo dice cosa aggiunge, non «nuova voce»: in Note e'
      // una nota, in rubrica un contatto.
      etichettaNuovo: game.i18n.localize(def.nuovo ?? "CPRX.NuovaVoce"),
      ricerca: this.stato.ricerca ?? "",
      vuoto: righe.length === 0,
      voci: righe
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
  _contestoLavori(def, voci) {
    const AVANZAMENTO = { proposto: 5, corso: 55, concluso: 100, fallito: 100 };
    const chiusi = this.stato.filtroGig === "chiusi";

    // Prima quelli del master, poi i propri. Un incarico del master non si
    // modifica da qui: lo stato lo cambia lui dalla console, e la riga lo
    // dice — «per tutta la squadra» o «solo per te».
    const delMaster = incarichiPer(this.attore)
      .slice()
      .sort((a, b) => (b.creato ?? 0) - (a.creato ?? 0))
      .map(v => ({ ...v, _master: true }));

    const righe = [...delMaster, ...voci]
      .filter(v => {
        const finito = v.stato === "concluso" || v.stato === "fallito";
        return chiusi ? finito : !finito;
      })
      .map(v => ({
        id: v.id,
        titolo: def.titolo(v),
        committente: v.committente ?? "",
        iniziale: iniziali(v.committente || def.titolo(v)),
        dettagli: v.dettagli ?? "",
        ricompensa: v.ricompensa ? `${v.ricompensa} eb` : "",
        stato: v.stato ?? "proposto",
        etichettaStato: etichettaStatoIncarico(v.stato),
        avanzamento: AVANZAMENTO[v.stato] ?? 5,
        daMaster: !!v.daMaster || !!v._master,
        delMaster: !!v._master,
        etichettaPer: v._master
          ? game.i18n.localize(v.per === "*" ? "CPRX.GigPerSquadra" : "CPRX.GigPerTe")
          : "",
        perSquadra: v._master && v.per === "*"
      }));

    return {
      vistaLavori: true,
      etichettaApp: game.i18n.localize(def.etichetta),
      iconaApp: def.icona,
      vuoto: righe.length === 0,
      lavori: righe,
      filtriGig: [
        { chiave: "aperti", etichetta: game.i18n.localize("CPRX.GigAttivi"), attiva: !chiusi },
        { chiave: "chiusi", etichetta: game.i18n.localize("CPRX.GigCompletati"), attiva: chiusi }
      ]
    };
  },

  _contestoModulo(def, voci) {
    const esistente = this.stato.modifica === "nuovo"
      ? {}
      : voci.find(v => v.id === this.stato.modifica) ?? {};

    return {
      vistaForm: true,
      etichettaApp: game.i18n.localize(def.etichetta),
      nuovo: this.stato.modifica === "nuovo",
      campi: def.campi.map(c => ({
        chiave: c.chiave,
        etichetta: game.i18n.localize(c.etichetta),
        richiesto: !!c.richiesto,
        valore: esistente[c.chiave] ?? c.predefinito ?? "",
        eTesto: c.tipo === "text",
        eNumero: c.tipo === "number",
        eArea: c.tipo === "textarea",
        righe: c.righe ?? 4,
        aiuto: c.aiuto ? game.i18n.localize(c.aiuto) : "",
        eSelect: c.tipo === "select",
        eCheck: c.tipo === "check",
        acceso: c.tipo === "check" && !!esistente[c.chiave],
        opzioni: (c.opzioni ?? []).map(o => ({
          valore: o.valore,
          etichetta: game.i18n.localize(o.etichetta),
          selezionato: (esistente[c.chiave] ?? c.predefinito) === o.valore
        }))
      }))
    };
  },

  /**
   * Una nota aperta: il testo formattato per intero, e le caselle che si
   * spuntano toccandole. La matita porta al modulo, e salvando si torna
   * qui — `notaAperta` resta in `stato` mentre si modifica.
   */
  _contestoNota(def, nota) {
    const spunte = spunteNota(nota.testo);
    return {
      vistaNota: true,
      etichettaApp: game.i18n.localize(def.etichetta),
      iconaApp: def.icona,
      nota: {
        id: nota.id,
        titolo: def.titolo(nota),
        quando: nota.creato ? momentoTesto(momento(nota)) : "",
        daMaster: !!nota.daMaster,
        html: formattaNota(nota.testo, { spuntabile: this.puoScrivere, id: nota.id }),
        vuota: !String(nota.testo ?? "").trim(),
        spunte: spunte.totali ? spunte : null
      }
    };
  },

  /**
   * Chiudere il modulo di un'App che vive dentro un'altra riporta li', non a
   * un elenco che non esiste: la rubrica sta dentro Phone.
   */
  _tornaDentro() {
    const dentro = APP[this.stato.app]?.dentro;
    if (!dentro) return false;
    this._vai(dentro, { telefonoScheda: "contatti" });
    return true;
  },
};

export const azioni = {

  /** Le due pillole sopra gli incarichi: aperti, o gia' chiusi. */
  _onFiltroGig(event, target) {
    this.stato = { ...this.stato, filtroGig: target.dataset.filtro };
    this._scorrimento = 0;
    this.render();
  },

  // `data-app` apre il modulo di un'altra App: serve alla rubrica, che vive
  // dentro Phone e non ha un elenco suo da cui partire.
  _onNuovo(event, target) {
    if (!this.puoScrivere) return;
    const app = target?.dataset?.app;
    if (app && app !== this.stato.app) this.stato = { app, modifica: "nuovo" };
    else this.stato.modifica = "nuovo";
    this.render();
  },

  /**
   * Il modulo mostra i campi per esteso, numero compreso: un contatto coperto
   * — quelli salvati prima che la copertura tenesse — non si apre.
   */
  _onModifica(event, target) {
    const app = target.dataset.app || this.stato.app;
    const voce = leggiVoci(this.attore, app).find(v => v.id === target.dataset.id);
    if (app === "contatti" && this._coperto(voce?.numero)) {
      ui.notifications.warn(game.i18n.localize("CPRX.ContattoCoperto"));
      return;
    }

    if (app !== this.stato.app) this.stato = { app, modifica: target.dataset.id };
    else this.stato.modifica = target.dataset.id;
    this.render();
  },

  _onAnnulla() {
    if (this._tornaDentro()) return;
    this.stato.modifica = null;
    this.render();
  },

  _onNotaApri(event, target) {
    // I tasti dentro la scheda (matita, cestino) hanno la loro azione:
    // ApplicationV2 prende il `data-action` piu' vicino, quindi qui ci si
    // arriva solo toccando la scheda fuori da quei tasti.
    this.stato.notaAperta = target.dataset.id;
    this.render();
  },

  _onNotaChiudi() {
    this.stato.notaAperta = null;
    this.render();
  },

  /**
   * Spunta una casella. Rilegge la nota dalla scheda invece di fidarsi di
   * quella resa: se nel frattempo e' cambiata, `spuntaNota()` non tocca una
   * riga che non e' piu' una casella.
   */
  async _onNotaSpunta(event, target) {
    if (!this.puoScrivere) return;
    const app = this.stato.app;
    const voci = leggiVoci(this.attore, app);
    const indice = voci.findIndex(v => v.id === target.dataset.id);
    if (indice < 0) return;
    const testo = spuntaNota(voci[indice].testo, Number(target.dataset.riga));
    if (testo === voci[indice].testo) return;
    voci[indice] = { ...voci[indice], testo };
    await scriviVoci(this.attore, app, voci);
    this.render();
  },

  /* ---------------------------------------------------------------- */
  /* Voci di contatti, lavori, note                                    */
  /* ---------------------------------------------------------------- */

  async _onElimina(event, target) {
    if (!this.puoScrivere) return;
    const id = target.dataset.id;

    const conferma = await Agent._chiediConferma(
      game.i18n.localize("CPRX.ConfermaEliminaTitolo"),
      game.i18n.localize("CPRX.ConfermaEliminaTesto")
    );
    if (!conferma) return;

    const voci = leggiVoci(this.attore, this.stato.app).filter(v => v.id !== id);
    await scriviVoci(this.attore, this.stato.app, voci);
    if (this.stato.notaAperta === id) this.stato.notaAperta = null;
    if (this._tornaDentro()) return;
    this.render();
  },

  async _onSalva() {
    if (!this.puoScrivere) return;

    const def = APP[this.stato.app];
    const voci = leggiVoci(this.attore, this.stato.app);
    const nuovo = this.stato.modifica === "nuovo";

    const dati = {};
    for (const c of def.campi) {
      const campo = this.element.querySelector(`[name="${c.chiave}"]`);
      if (!campo) continue;
      if (c.tipo === "check") dati[c.chiave] = campo.checked;
      else if (c.tipo === "number") dati[c.chiave] = Number(campo.value) || 0;
      else if (c.numero) dati[c.chiave] = normalizzaNumero(campo.value);
      else dati[c.chiave] = campo.value.trim();
    }

    const obbligatorio = def.campi.find(c => c.richiesto);
    if (obbligatorio && !dati[obbligatorio.chiave]) {
      ui.notifications.warn(game.i18n.localize("CPRX.CampoObbligatorio"));
      return;
    }

    if (nuovo) {
      voci.push({
        id: foundry.utils.randomID(),
        creato: adesso(), mondo: oraMondo(),
        daMaster: game.user.isGM && !this.attore.testUserPermission(game.user, "OWNER", { exact: true }),
        ...dati
      });
    } else {
      const indice = voci.findIndex(v => v.id === this.stato.modifica);
      if (indice >= 0) voci[indice] = { ...voci[indice], ...dati };
    }

    await scriviVoci(this.attore, this.stato.app, voci);
    if (this._tornaDentro()) return;
    this.stato.modifica = null;
    this.render();
  },
};
