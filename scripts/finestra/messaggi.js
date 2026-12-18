/**
 * Messaggi: l'elenco, il filo, i gruppi.
 *
 * Metodi della classe `Agent`: si montano sulla classe in
 * `finestra.js` con `mescola()`, quindi `this` e' la finestra come se
 * fossero scritti dentro. `azioni` sono i metodi statici (i gestori di
 * `data-action`), `metodi` quelli dell'istanza.
 */
import {
  APP, TIPO, adesso
} from "../comune.js";
import {
  assegnaNumero, attorePerNumero, nomePerNumero, normalizzaNumero, numeroDi
} from "../rete.js";
import {
  identitaPerNumero
} from "../png.js";
import {
  eRichiesta, richiesteChiuse
} from "../banca.js";
import {
  etichettaCoperta, iniziali, nascondoCon
} from "../copertura.js";
import {
  etichettaQuando, momento, oraDi, oraMondo
} from "../ora.js";
import {
  chiaveGruppo, eChiaveGruppo, idGruppoDa
} from "../gruppi.js";
import {
  togliDalFilo
} from "../archivio.js";
import {
  conversazioni, conversazioniSms, invia, segnaLetta, spedisciAlGruppo
} from "../traffico.js";
import {
  identita
} from "../personaggio.js";
import {
  leggiVoci, scriviVoci
} from "../dati.js";
import {
  Agent
} from "../finestra.js";

export const metodi = {

  _contestoMessaggi() {
    // Solo SMS: lo storico delle chiamate sta in Phone, sotto «recenti».
    const soloNuovi = this.stato.filtroMsg === "nuovi";
    const cerca = (this.stato.ricerca ?? "").trim().toLowerCase();

    const elenco = conversazioniSms(this.attore)
      .filter(c => !soloNuovi || c.nonLetti)
      // Si cerca nel nome del filo, non nel numero: un numero coperto non
      // si scrive, e cercarlo lo farebbe emergere da chi resta in elenco.
      .filter(c => !cerca || (c.nome ?? "").toLowerCase().includes(cerca));

    return {
      vistaMessaggi: true,
      etichettaApp: game.i18n.localize("CPRX.AppMessaggi"),
      iconaApp: APP.messaggi.icona,
      vuoto: elenco.length === 0,
      // Il campo per il numero nuovo si apre col tasto in fondo, e sta
      // sull'istanza come `_pagina`: entrare in un filo e tornare indietro
      // non deve lasciarlo aperto.
      compositore: !!this._compositore,
      ricerca: this.stato.ricerca ?? "",
      filtriMsg: [
        { chiave: "tutti", etichetta: game.i18n.localize("CPRX.FiltroTutte"), attiva: !soloNuovi },
        { chiave: "nuovi", etichetta: game.i18n.localize("CPRX.FiltroNonLette"), attiva: soloNuovi }
      ],
      conversazioni: elenco.map(c => {
        const ultima = c.voci[c.voci.length - 1];
        const testo = (ultima.testo ?? "").slice(0, 60);
        return {
          // `numero` resta il nome del campo che il template usa per
          // instradare: per un gruppo ci va la sua chiave.
          numero: c.chiave,
          gruppo: !!c.gruppo,
          nome: c.nome,
          iniziale: iniziali(c.nome),
          // Le iniziali di un numero sono due cifre a caso: chi non e' in
          // rubrica prende la sagoma, non «50».
          senzaNome: !c.gruppo && !/\p{L}/u.test(c.nome ?? ""),
          nonLetti: c.nonLetti,
          // In un gruppo l'anteprima dice anche chi ha parlato, altrimenti
          // sei nel filo di sei persone e non sai chi ti ha scritto.
          anteprima: c.gruppo && !ultima.uscente
            ? `${this._nomeDaNumero(ultima.da, ultima.daNome)}: ${testo}`
            : testo,
          uscente: ultima.uscente,
          // L'ora dell'ultima riga sta a destra del nome, come su un
          // telefono: oggi l'orario, prima di oggi la data corta.
          quando: etichettaQuando(ultima)
        };
      })
    };
  },

  /** Come si chiama, per me, il numero che ha scritto questa riga. */
  _nomeDaNumero(numero, ripiego = "") {
    return nomePerNumero(this.attore, numero) || ripiego || numero || "—";
  },

  _contestoConversazione(chiave) {
    if (eChiaveGruppo(chiave)) return this._contestoGruppo(chiave);

    const numero = chiave;
    const conversazione = conversazioni(this.attore).find(c => c.chiave === numero);
    // Il numero libero del master risponde anche se non e' un attore.
    const png = identitaPerNumero(numero);
    const attore = attorePerNumero(numero) ?? (png ? { name: png.nome || png.numero } : null);
    const coperto = !!conversazione?.coperto;
    const chiuse = richiesteChiuse(this.attore);

    return {
      vistaConversazione: true,
      etichettaApp: conversazione?.nome ?? (nomePerNumero(this.attore, numero) || numero),
      iconaApp: APP.messaggi.icona,
      numeroAltro: numero,
      chiaveFilo: numero,
      coperto,
      raggiungibile: !!attore,
      inRubrica: leggiVoci(this.attore, "contatti")
        .some(v => v.numero && normalizzaNumero(v.numero) === numero),
      vuoto: !conversazione,
      voci: (conversazione?.voci ?? []).map(v => ({
        uscente: v.uscente,
        chiamata: v.tipo === TIPO.CHIAMATA,
        immagine: v.tipo === TIPO.SMS ? (v.immagine ?? "") : "",
        testo: v.tipo === TIPO.CHIAMATA ? this._testoChiamata(v, numero, coperto) : v.testo,
        ora: oraDi(momento(v)),
        // Una richiesta di soldi ricevuta porta il suo tasto «Paga» finche'
        // e' aperta; chiusa, una riga che lo dice.
        richiesta: !v.uscente && eRichiesta(v)
          ? { id: v.idVoce, importo: Math.floor(Number(v.richiesta.importo)), aperta: !chiuse.has(v.idVoce) }
          : null
      }))
    };
  },

  /**
   * Il filo di un gruppo. Niente tasto chiama e niente salva-contatto: si
   * chiama una persona, non sei persone, e in rubrica ci va un numero, non
   * un elenco. Ogni bolla porta il nome di chi ha parlato — senza, un filo
   * a sei voci e' illeggibile.
   */
  _contestoGruppo(chiave) {
    const conversazione = conversazioni(this.attore).find(c => c.chiave === chiave);
    const mio = numeroDi(this.attore);
    const membri = conversazione?.membri ?? [];

    return {
      vistaConversazione: true,
      gruppo: true,
      etichettaApp: conversazione?.nome ?? game.i18n.localize("CPRX.GruppoTitolo"),
      iconaApp: "fa-solid fa-users",
      chiaveFilo: chiave,
      coperto: false,
      raggiungibile: membri.some(n => n !== mio && !!attorePerNumero(n)),
      vuoto: !conversazione,
      membri: membri.map(n => ({
        numero: n,
        io: n === mio,
        nome: n === mio ? game.i18n.localize("CPRX.GruppoIo") : this._nomeDaNumero(n)
      })),
      membriTesto: membri
        .map(n => (n === mio ? game.i18n.localize("CPRX.GruppoIo") : this._nomeDaNumero(n)))
        .join(", "),
      quantiMembri: membri.length,
      voci: (conversazione?.voci ?? []).map(v => ({
        uscente: v.uscente,
        chiamata: false,
        mittente: v.uscente ? "" : this._nomeDaNumero(v.da, v.daNome),
        immagine: v.immagine ?? "",
        testo: v.testo,
        ora: oraDi(momento(v))
      }))
    };
  },

  /**
   * Il modulo per fare un gruppo. I candidati sono la rubrica: un gruppo si
   * fa con gente che hai in rubrica, e un numero coperto in rubrica non ci
   * puo' stare — quindi il problema di mostrarlo qui non si pone.
   *
   * Chi nasconde il proprio numero verso qualcuno non lo puo' mettere nel
   * gruppo: dentro, il numero si vede. Meglio dirlo prima che scoprirlo
   * dopo averlo mandato.
   */
  _contestoNuovoGruppo() {
    const mio = numeroDi(this.attore);
    const candidati = leggiVoci(this.attore, "contatti")
      .filter(v => v.numero && normalizzaNumero(v.numero) !== mio)
      .map(v => ({
        numero: normalizzaNumero(v.numero),
        nome: v.nome || normalizzaNumero(v.numero),
        nascosto: !!v.nascosto
      }))
      .filter(v => !this._coperto(v.numero));

    return {
      vistaNuovoGruppo: true,
      etichettaApp: game.i18n.localize("CPRX.GruppoNuovo"),
      iconaApp: "fa-solid fa-users",
      candidati: candidati.filter(v => !v.nascosto),
      haCandidati: candidati.some(v => !v.nascosto),
      // Verso questi il numero lo nascondo: nel gruppo non ci possono stare.
      esclusi: candidati.filter(v => v.nascosto).map(v => v.nome),
      haEsclusi: candidati.some(v => v.nascosto)
    };
  },

  /**
   * La riga di una chiamata dentro il filo. I capi non si leggono dalla voce
   * accorpata — quella porta il mittente dell'ultimo evento, che spesso sono
   * io — ma dal numero del filo: cosi' con la copertura accesa non ci finisce
   * ne' il nome ne' il numero dell'altro.
   */
  _testoChiamata(voce, numero, coperto) {
    const chiavi = {
      squilla: "CPRX.CartaChiamataSquilla",
      risposta: "CPRX.CartaChiamataRisposta",
      rifiuto: "CPRX.CartaChiamataRifiuto",
      chiusa: "CPRX.CartaChiamataChiusa",
      persa: "CPRX.CartaChiamataPersa"
    };

    const io = this.attore.name || numeroDi(this.attore);
    const altro = coperto
      ? etichettaCoperta()
      : (nomePerNumero(this.attore, numero) || numero);

    return game.i18n.format(chiavi[voce.stato] ?? chiavi.squilla, {
      da: voce.uscente ? io : altro,
      a: voce.uscente ? altro : io,
      durata: voce.durata ?? "—"
    });
  },

  /* ---------------------------------------------------------------- */
  /* Rete: messaggi e chiamate                                         */
  /* ---------------------------------------------------------------- */

  /**
   * Controlli comuni a tutto cio' che esce dall'Agent: chi scrive, da quale
   * numero, verso quale numero. Restituisce null e avvisa se qualcosa manca.
   */
  async _rotta(numeroAltro) {
    if (!this.puoScrivere) return null;

    const mio = await assegnaNumero(this.attore);
    if (!mio) return null;

    const altro = normalizzaNumero(numeroAltro);
    if (!altro) {
      ui.notifications.warn(game.i18n.localize("CPRX.NumeroNonValido"));
      return null;
    }
    if (altro === mio) {
      ui.notifications.warn(game.i18n.localize("CPRX.NumeroTuo"));
      return null;
    }

    // Il numero libero del master non ha una scheda dietro: la sua posta la
    // archivia il postino nell'impostazione di mondo, non su un attore.
    if (identitaPerNumero(altro)) {
      return { mio, altro, attoreAltro: null, aMaster: true };
    }

    const attoreAltro = attorePerNumero(altro);
    if (!attoreAltro) {
      ui.notifications.warn(game.i18n.format("CPRX.NumeroInesistente", { numero: altro }));
      return null;
    }

    return { mio, altro, attoreAltro };
  },

  /* ---------------------------------------------------------------- */
  /* Gruppi                                                            */
  /* ---------------------------------------------------------------- */

  /**
   * Una busta sola per tutto il gruppo: il postino ne scrive una copia sulla
   * scheda di ognuno. Mandare N buste separate avrebbe fatto N fili, che e'
   * l'altra cosa — quella la fa il master con «manda a ognuno».
   */
  async _scriviAlGruppo(chiave, testo) {
    if (!this.puoScrivere) return false;

    const conversazione = conversazioni(this.attore).find(c => c.chiave === chiave);
    if (!conversazione?.gruppo) return false;

    const mio = await assegnaNumero(this.attore);
    if (!mio) return false;

    return spedisciAlGruppo({
      idGruppo: conversazione.idGruppo,
      nomeGruppo: conversazione.nomeGruppo,
      membri: conversazione.membri,
      testo,
      da: mio,
      daAttore: this.attore
    });
  },
};

export const azioni = {

  /** Le due pillole sopra l'elenco dei messaggi: tutte, o solo le nuove. */
  _onFiltroMsg(event, target) {
    this.stato = { ...this.stato, filtroMsg: target.dataset.filtro };
    this._scorrimento = 0;
    this.render();
  },

  /** Il tasto in fondo ai messaggi: apre e chiude il campo del numero nuovo. */
  _onCompositore() {
    this._compositore = !this._compositore;
    this.render();
  },

  async _onApriConversazione(event, target) {
    const grezzo = target.dataset.numero || "";

    // Un gruppo si indirizza con la sua chiave, che numero non e' e da
    // normalizzare non c'e' niente.
    if (eChiaveGruppo(grezzo)) {
      this.stato = { app: "messaggi", modifica: null, conversazione: grezzo };
      this._scorrimento = 0;
      await segnaLetta(this.attore, grezzo);
      this.render();
      return;
    }

    const digitato = this.element.querySelector('[name="composto"]')?.value;
    const numero = normalizzaNumero(grezzo || digitato || "");
    if (!numero) {
      ui.notifications.warn(game.i18n.localize("CPRX.NumeroNonValido"));
      return;
    }

    this.stato = { app: "messaggi", modifica: null, conversazione: numero };
    this._scorrimento = 0;
    await segnaLetta(this.attore, numero);
    this.render();
  },

  async _onInviaSms() {
    const campo = this.element.querySelector('[name="testo"]');
    const testo = (campo?.value ?? "").trim();
    if (!testo) return;

    if (eChiaveGruppo(this.stato.conversazione)) {
      if (!(await this._scriviAlGruppo(this.stato.conversazione, testo))) return;
      campo.value = "";
      this.render();
      return;
    }

    const rotta = await this._rotta(this.stato.conversazione);
    if (!rotta) return;

    campo.value = "";
    await invia({
      tipo: TIPO.SMS,
      testo,
      da: rotta.mio,
      a: rotta.altro,
      daAttore: this.attore,
      aAttore: rotta.attoreAltro,
      aMaster: !!rotta.aMaster
    });
    this.render();
  },

  _onGruppoNuovo() {
    if (!this.puoScrivere) return;
    this.stato = { app: "messaggi", modifica: null, conversazione: null, nuovoGruppo: true };
    this._scorrimento = 0;
    this.render();
  },

  _onGruppoAnnulla() {
    this.stato = { app: "messaggi", modifica: null, conversazione: null };
    this._scorrimento = 0;
    this.render();
  },

  /**
   * Crea il gruppo e ci manda dentro la prima riga. Le due cose stanno
   * insieme perche' un gruppo senza messaggi non esiste: non c'e' nessun
   * registro dei gruppi, ci sono le voci che li nominano.
   */
  async _onGruppoCrea() {
    if (!this.puoScrivere) return;

    const nome = (this.element.querySelector('[name="gruppoNome"]')?.value ?? "").trim();
    const testo = (this.element.querySelector('[name="gruppoTesto"]')?.value ?? "").trim();
    if (!testo) {
      ui.notifications.warn(game.i18n.localize("CPRX.GruppoSenzaTesto"));
      return;
    }

    const mio = await assegnaNumero(this.attore);
    if (!mio) return;

    const scelti = [...this.element.querySelectorAll('[name^="gruppoM-"]')]
      .filter(c => c.checked)
      .map(c => normalizzaNumero(c.name.slice("gruppoM-".length)));

    const sciolti = (this.element.querySelector('[name="gruppoNumeri"]')?.value ?? "")
      .split(/[,;\s]+/)
      .map(n => normalizzaNumero(n))
      .filter(Boolean);

    const altri = [...new Set([...scelti, ...sciolti])].filter(n => n && n !== mio);
    if (altri.length < 2) {
      ui.notifications.warn(game.i18n.localize("CPRX.GruppoPochiMembri"));
      return;
    }

    // Verso qualcuno di questi nascondo il numero: nel gruppo si vedrebbe.
    const nascosti = altri.filter(n => nascondoCon(this.attore, n));
    if (nascosti.length) {
      ui.notifications.warn(game.i18n.localize("CPRX.GruppoNienteCoperti"));
      return;
    }

    const idGruppo = foundry.utils.randomID();
    const fatto = await spedisciAlGruppo({
      idGruppo,
      nomeGruppo: nome,
      membri: [mio, ...altri],
      testo,
      da: mio,
      daAttore: this.attore
    });
    if (!fatto) return;

    this.stato = { app: "messaggi", modifica: null, conversazione: chiaveGruppo(idGruppo) };
    this._scorrimento = 0;
    this.render();
  },

  /**
   * Uscire da un gruppo e' mandare una riga con l'elenco accorciato: da li'
   * in poi le voci nuove non ti nominano piu' e non ti arrivano. Quelle
   * vecchie restano sulla tua scheda, come in un telefono vero — per
   * toglierle c'e' «cancella chat».
   */
  async _onGruppoEsci() {
    if (!this.puoScrivere) return;

    const chiave = this.stato.conversazione;
    const conversazione = conversazioni(this.attore).find(c => c.chiave === chiave);
    if (!conversazione?.gruppo) return;

    const conferma = await Agent._chiediConferma(
      game.i18n.localize("CPRX.GruppoEsci"),
      game.i18n.localize("CPRX.GruppoEsciTesto")
    );
    if (!conferma) return;

    const mio = numeroDi(this.attore);
    const restano = conversazione.membri.filter(n => n !== mio);

    await spedisciAlGruppo({
      idGruppo: conversazione.idGruppo,
      nomeGruppo: conversazione.nomeGruppo,
      membri: restano,
      testo: game.i18n.format("CPRX.GruppoUscito", { nome: identita(this.attore).handle }),
      da: mio,
      daAttore: this.attore
    });

    this._vai("messaggi");
  },

  async _onSalvaContatto(event, target) {
    if (!this.puoScrivere) return;

    const numero = normalizzaNumero(target.dataset.numero);
    if (!numero) return;

    // Un numero che non hai mai letto non lo puoi salvare: in rubrica
    // finirebbe scritto per esteso, ed e' esattamente quello che la
    // copertura deve impedire.
    if (this._coperto(numero)) {
      ui.notifications.warn(game.i18n.localize("CPRX.ContattoCoperto"));
      return;
    }

    const voci = leggiVoci(this.attore, "contatti");
    if (voci.some(v => v.numero && normalizzaNumero(v.numero) === numero)) return;

    voci.push({
      id: foundry.utils.randomID(),
      creato: adesso(), mondo: oraMondo(),
      nome: attorePerNumero(numero)?.name || numero,
      numero
    });
    await scriviVoci(this.attore, "contatti", voci);
    this.render();
  },

  /**
   * Cancella un filo. Sparisce solo dalla propria scheda: la copia dell'altro
   * resta dov'e', come in un telefono vero.
   */
  async _onCancellaChat(event, target) {
    if (!this.puoScrivere) return;

    const chiave = target.dataset.numero || this.stato.conversazione;
    if (!chiave) return;

    const conferma = await Agent._chiediConferma(
      game.i18n.localize("CPRX.CancellaChat"),
      game.i18n.localize("CPRX.CancellaChatTesto")
    );
    if (!conferma) return;

    const idGruppo = idGruppoDa(chiave);
    await togliDalFilo(this.attore, (voce) => {
      if (voce.tipo !== TIPO.SMS && voce.tipo !== TIPO.CHIAMATA) return false;
      if (idGruppo) return voce.idGruppo === idGruppo;
      if (voce.idGruppo) return false;
      const altro = voce.daAttore === this.attore.id ? voce.a : voce.da;
      return altro === chiave;
    });

    if (this.stato.conversazione === chiave) this._vai("messaggi");
    else this.render();
  },
};
