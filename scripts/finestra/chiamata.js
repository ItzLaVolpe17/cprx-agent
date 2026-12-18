/**
 * La chiamata: in arrivo, in linea, a piu' capi, in secondo piano.
 *
 * Metodi della classe `Agent`: si montano sulla classe in
 * `finestra.js` con `mescola()`, quindi `this` e' la finestra come se
 * fossero scritti dentro. `azioni` sono i metodi statici (i gestori di
 * `data-action`), `metodi` quelli dell'istanza.
 */
import {
  APP, adesso
} from "../comune.js";
import {
  assegnaNumero, normalizzaNumero, numeroDi
} from "../rete.js";
import {
  iniziali, nascondoCon
} from "../copertura.js";
import {
  conversazioni
} from "../traffico.js";
import {
  chiamataCorrente, spedisciChiamata
} from "../chiamate.js";
import {
  leggiVoci
} from "../dati.js";
import {
  Agent
} from "../finestra.js";

export const metodi = {

  _contestoChiamata(chiamata) {
    const durata = chiamata.rispostaQuando
      ? Math.floor((adesso() - chiamata.rispostaQuando) / 1000)
      : 0;

    const inCorso = chiamata.connesso;
    const daRispondere = chiamata.inArrivo;

    // Le tre etichette si decidono qui: nel template diventerebbero tre
    // {{#if}} annidati per una parola.
    const etichettaStato = inCorso ? "CPRX.ChiamataConnessa"
      : (daRispondere ? "CPRX.ChiamataInArrivo" : "CPRX.ChiamataInUscita");
    const etichettaChiudi = inCorso ? "CPRX.Riaggancia"
      : (daRispondere ? "CPRX.Rifiuta" : "CPRX.Annulla");

    return {
      vistaChiamata: true,
      // Dentro una chiamata il dock non serve: si riaggancia, o si manda in
      // secondo piano e il dock torna con tutto il resto.
      dock: null,
      // Una chiamata e' il telefono, da qualunque App ti abbia sorpreso.
      appCorrente: "telefono",
      etichettaApp: game.i18n.localize("CPRX.AppTelefono"),
      iconaApp: APP.telefono.icona,
      chiamata: {
        ...chiamata,
        nome: chiamata.nome || chiamata.numero,
        inCorso,
        daRispondere,
        // Le iniziali al posto della faccia: qui non ci sono immagini, e un
        // cerchio vuoto sarebbe peggio di due lettere.
        iniziali: iniziali(chiamata.nome || chiamata.numero),
        etichettaStato: game.i18n.localize(etichettaStato),
        etichettaChiudi: game.i18n.localize(etichettaChiudi),
        durataTesto: `${String(Math.floor(durata / 60)).padStart(2, "0")}:${String(durata % 60).padStart(2, "0")}`
      },
      // Si aggiunge gente solo a chiamata aperta: invitare qualcuno a uno
      // squillo che non hai ancora risposto non vuol dire niente.
      puoAggiungere: inCorso && this.puoScrivere,
      ...(this.stato.chiamataAggiungi && inCorso ? this._contestoInvito(chiamata) : {})
    };
  },

  /** Chi si puo' tirare dentro a una chiamata in corso. */
  _contestoInvito(chiamata) {
    const mio = numeroDi(this.attore);
    const dentro = new Set([...chiamata.membri, mio]);

    const candidati = leggiVoci(this.attore, "contatti")
      .filter(v => v.numero)
      .map(v => ({ numero: normalizzaNumero(v.numero), nome: v.nome || v.numero }))
      .filter(v => v.numero && !dentro.has(v.numero) && !this._coperto(v.numero)
        && !nascondoCon(this.attore, v.numero));

    return {
      invito: true,
      invitabili: candidati,
      haInvitabili: candidati.length > 0
    };
  },

  /**
   * La striscia della chiamata in secondo piano. Sta in `base` perche' si
   * rende fuori da ogni vista, come la barra di stato.
   */
  _contestoBarraChiamata(chiamata) {
    return {
      chiamataBarra: {
        nome: chiamata.nome || chiamata.numero,
        gruppo: chiamata.gruppo,
        quanti: chiamata.partecipanti.filter(p => p.inLinea).length + 1,
        durataTesto: Agent._durataTesto(chiamata.rispostaQuando)
      }
    };
  },

  /**
   * Durante una chiamata il secondo scorre nel DOM, senza ridisegnare: un
   * render al secondo rileggerebbe tutto il registro dei messaggi. Uno
   * squillo, invece, si spegne da solo, quindi basta un ridisegno a scadenza.
   */
  _avviaCronometro(chiamata) {
    this._fermaCronometro();
    if (!chiamata) return;

    if (chiamata.inCorso && chiamata.rispostaQuando) {
      // I punti da scrivere sono due — la schermata di chiamata e la
      // striscia del secondo piano — e non ci sono mai tutti e due insieme.
      // `querySelectorAll` come per gli orologi: con `querySelector` la
      // striscia resterebbe ferma sul primo valore.
      const scrivi = () => {
        const campi = this.element?.querySelectorAll("[data-durata]");
        if (!campi?.length) return;
        const secondi = Math.floor((adesso() - chiamata.rispostaQuando) / 1000);
        const testo =
          `${String(Math.floor(secondi / 60)).padStart(2, "0")}:${String(secondi % 60).padStart(2, "0")}`;
        for (const campo of campi) campo.textContent = testo;
      };
      scrivi();
      this._cronometro = window.setInterval(scrivi, 1000);
      return;
    }

    if (chiamata.scadeFra > 0) {
      this._cronometro = window.setTimeout(() => this.aggiorna(), chiamata.scadeFra + 250);
    }
  },

  _fermaCronometro() {
    if (this._cronometro) {
      window.clearInterval(this._cronometro);
      window.clearTimeout(this._cronometro);
    }
    this._cronometro = null;
  },
};

export const azioni = {

  /** mm:ss da un istante di partenza. */
  _durataTesto(da) {
    const secondi = da ? Math.max(0, Math.floor((adesso() - da) / 1000)) : 0;
    return `${String(Math.floor(secondi / 60)).padStart(2, "0")}:${String(secondi % 60).padStart(2, "0")}`;
  },

  async _onChiama(event, target) {
    const digitato = this.element.querySelector('[name="composto"]')?.value;
    const rotta = await this._rotta(target.dataset.numero ?? digitato ?? this.stato.composto ?? "");
    if (!rotta) return;

    await spedisciChiamata({
      idChiamata: foundry.utils.randomID(),
      stato: "squilla",
      membri: [rotta.mio, rotta.altro],
      da: rotta.mio,
      daAttore: this.attore
    });

    this.stato.composto = "";
    this._chiamataSfondo = null;
    this.render();
  },

  /** Chiama tutti quelli di una chat di gruppo, in un colpo solo. */
  async _onGruppoChiama() {
    if (!this.puoScrivere) return;

    const conversazione = conversazioni(this.attore)
      .find(c => c.chiave === this.stato.conversazione);
    if (!conversazione?.gruppo) return;

    const mio = await assegnaNumero(this.attore);
    if (!mio) return;

    const fatto = await spedisciChiamata({
      idChiamata: foundry.utils.randomID(),
      stato: "squilla",
      membri: conversazione.membri,
      da: mio,
      daAttore: this.attore,
      idGruppo: conversazione.idGruppo,
      nomeGruppo: conversazione.nomeGruppo
    });
    if (!fatto) {
      ui.notifications.warn(game.i18n.localize("CPRX.GruppoPochiMembri"));
      return;
    }

    this._chiamataSfondo = null;
    this.render();
  },

  async _onRispondiChiamata() {
    const chiamata = chiamataCorrente(this.attore);
    if (!chiamata?.inArrivo) return;

    const mio = await assegnaNumero(this.attore);
    if (!mio) return;

    await spedisciChiamata({
      idChiamata: chiamata.idChiamata,
      stato: "risposta",
      membri: chiamata.membri,
      da: mio,
      daAttore: this.attore,
      idGruppo: chiamata.idGruppo,
      nomeGruppo: chiamata.nomeGruppo
    });
    this._chiamataSfondo = null;
    this.render();
  },

  /**
   * Riaggancia, rifiuta o annulla: dipende da dove sta la chiamata. In un
   * gruppo chiude **solo per me** — gli altri restano in linea, e la
   * chiamata finisce quando non ne resta nessuno.
   */
  async _onChiudiChiamata() {
    const chiamata = chiamataCorrente(this.attore);
    if (!chiamata) return;

    const mio = await assegnaNumero(this.attore);
    if (!mio) return;

    const secondi = chiamata.rispostaQuando
      ? Math.round((adesso() - chiamata.rispostaQuando) / 1000)
      : 0;

    await spedisciChiamata({
      idChiamata: chiamata.idChiamata,
      stato: chiamata.mioStato === "squilla"
        ? (chiamata.inArrivo ? "rifiuto" : "persa")
        : "chiusa",
      membri: chiamata.membri,
      da: mio,
      daAttore: this.attore,
      idGruppo: chiamata.idGruppo,
      nomeGruppo: chiamata.nomeGruppo,
      durata: `${String(Math.floor(secondi / 60)).padStart(2, "0")}:${String(secondi % 60).padStart(2, "0")}`
    });

    this._chiamataSfondo = null;
    this.stato.chiamataAggiungi = false;
    this.render();
  },

  /* --- chiamate: aggiungere gente e mandarle in secondo piano --- */

  _onChiamataAggiungi() {
    this.stato.chiamataAggiungi = !this.stato.chiamataAggiungi;
    this.render();
  },

  /**
   * Aggiunge qualcuno a una chiamata gia' aperta: parte una voce con
   * l'elenco dei membri allargato, e da li' in poi e' quello che vale.
   */
  async _onChiamataInvita() {
    const chiamata = chiamataCorrente(this.attore);
    if (!chiamata) return;

    const mio = await assegnaNumero(this.attore);
    if (!mio) return;

    const spuntati = [...this.element.querySelectorAll('[name^="invita-"]')]
      .filter(c => c.checked)
      .map(c => normalizzaNumero(c.name.slice("invita-".length)));

    const scritti = (this.element.querySelector('[name="invitaNumeri"]')?.value ?? "")
      .split(/[,;\s]+/)
      .map(n => normalizzaNumero(n))
      .filter(Boolean);

    const nuovi = [...new Set([...spuntati, ...scritti])]
      .filter(n => n && !chiamata.membri.includes(n));

    if (!nuovi.length) {
      ui.notifications.warn(game.i18n.localize("CPRX.ChiamataNessunInvitato"));
      return;
    }

    // Chi nasconde il numero verso qualcuno non se lo puo' portare in
    // chiamata di gruppo: li' dentro il numero si vede, come nei gruppi.
    if (nuovi.some(n => nascondoCon(this.attore, n))) {
      ui.notifications.warn(game.i18n.localize("CPRX.GruppoNienteCoperti"));
      return;
    }

    await spedisciChiamata({
      idChiamata: chiamata.idChiamata,
      stato: "squilla",
      membri: [...chiamata.membri, ...nuovi],
      da: mio,
      daAttore: this.attore,
      idGruppo: chiamata.idGruppo,
      nomeGruppo: chiamata.nomeGruppo
    });

    this.stato.chiamataAggiungi = false;
    this.render();
  },

  /**
   * La chiamata va in secondo piano: resta aperta, ma il telefono torna
   * usabile. Sta sull'istanza e non in `stato` perche' `_vai()` azzera
   * `stato`, e girare fra le App non deve far ripartire la schermata a
   * schermo intero.
   *
   * Ci va **solo una chiamata a cui hai gia' risposto**: uno squillo in
   * arrivo prende sempre lo schermo, come su un telefono.
   */
  _onChiamataSfondo() {
    const chiamata = chiamataCorrente(this.attore);
    if (!chiamata?.connesso) return;

    this._chiamataSfondo = chiamata.idChiamata;
    this.stato.chiamataAggiungi = false;
    this.render();
  },

  _onChiamataApri() {
    this._chiamataSfondo = null;
    this.render();
  },
};
