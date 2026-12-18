/**
 * ZPost, la posta.
 *
 * Metodi della classe `Agent`: si montano sulla classe in
 * `finestra.js` con `mescola()`, quindi `this` e' la finestra come se
 * fossero scritti dentro. `azioni` sono i metodi statici (i gestori di
 * `data-action`), `metodi` quelli dell'istanza.
 */
import {
  TIPO
} from "../comune.js";
import {
  normalizzaNumero
} from "../rete.js";
import {
  etichettaCoperta, iniziali, numeriCoperti
} from "../copertura.js";
import {
  momento, momentoTesto
} from "../ora.js";
import {
  invia, traffico
} from "../traffico.js";
import {
  cancellaMail, oggettoRisposta, postaLette, segnaPostaLetta
} from "../zpost.js";
import {
  leggiVoci
} from "../dati.js";
import {
  Agent
} from "../finestra.js";

export const metodi = {

  /**
   * Chi firma una mail. Coperto resta `???`; una mail del master porta la
   * firma che ha scelto lui — «Arasaka · Risorse Umane» — e non il nome
   * che il giocatore ha dato in rubrica al numero libero: su una mail il
   * mittente e' quello che c'e' scritto, ed e' il master a scriverlo.
   */
  _mittenteMail(v) {
    if (this._coperto(v.da, !!v.anonimo)) return etichettaCoperta();
    if (v.daMaster && v.daNome) return v.daNome;
    return this._nomeDaNumero(v.da, v.daNome);
  },

  /**
   * ZPost: la posta. E' corrispondenza come gli SMS — stesso filo, stesso
   * ufficio postale — ma con un oggetto e un testo lungo, e per questo non
   * si mescola ai messaggi: `TIPO.EMAIL` la tiene separata in tutte e due
   * le direzioni.
   */
  _contestoZpost() {
    // `traffico()` torna le voci grezze: `uscente` lo calcola chi le usa —
    // `conversazioni()` per gli SMS, questa funzione per la posta.
    const voci = traffico(this.attore)
      .filter(v => v.tipo === TIPO.EMAIL)
      .map(v => ({ ...v, uscente: v.daAttore === this.attore.id }));
    const lette = postaLette(this.attore);
    const senzaOggetto = game.i18n.localize("CPRX.ZpostSenzaOggetto");
    const quando = (voce) => momentoTesto(momento(voce));
    const destinatarioDi = (v) => this._nomeDaNumero(v.a, v.aNome);

    // Scrivere ha una schermata sua: in fondo a un elenco di mail un modulo
    // sempre aperto era la stessa riga di troppo che c'era nei Messaggi.
    if (this.stato.zpostScrivi) {
      const coperti = numeriCoperti(this.attore);
      const risposta = this.stato.zpostA ?? null;
      const rubrica = leggiVoci(this.attore, "contatti")
        .filter(c => c.numero && !coperti.has(normalizzaNumero(c.numero)))
        .map(c => ({ numero: normalizzaNumero(c.numero), nome: c.nome || normalizzaNumero(c.numero) }))
        .sort((a, b) => a.nome.localeCompare(b.nome));
      return {
        vistaZpost: true,
        zpostScrivi: true,
        // Chi risponde non sceglie il destinatario, e non lo vede scritto
        // in un campo: di un numero coperto si mostra solo `???`, e il
        // numero vero resta in `stato.zpostA`, che non si rende.
        zpostRisposta: risposta ? { nome: risposta.nome } : null,
        zpostRubrica: rubrica,
        haRubrica: rubrica.length > 0,
        zpostOggetto: this.stato.zpostOggetto ?? "",
        zpostTesto: this.stato.zpostTesto ?? ""
      };
    }

    const aperta = this.stato.email
      ? voci.find(v => v.idVoce === this.stato.email) ?? null
      : null;

    if (aperta) {
      const coperto = this._coperto(aperta.da, aperta.anonimo);
      return {
        vistaZpost: true,
        zpostAperta: {
          idVoce: aperta.idVoce,
          oggetto: aperta.oggetto || senzaOggetto,
          testo: aperta.testo ?? "",
          mittente: aperta.uscente
            ? game.i18n.localize("CPRX.ZpostIo")
            : this._mittenteMail(aperta),
          destinatario: aperta.uscente ? destinatarioDi(aperta) : game.i18n.localize("CPRX.ZpostIo"),
          coperto,
          uscente: !!aperta.uscente,
          quando: quando(aperta)
        }
      };
    }

    const scritte = this.stato.zpostScritte === true;
    const nuove = voci.filter(v => !v.uscente && !lette.has(v.idVoce)).length;
    const elenco = voci
      .filter(v => (scritte ? v.uscente : !v.uscente))
      .slice()
      .reverse()
      .map(v => {
        const chi = v.uscente ? destinatarioDi(v) : this._mittenteMail(v);
        return {
          idVoce: v.idVoce,
          chi,
          iniziale: iniziali(chi),
          oggetto: v.oggetto || senzaOggetto,
          anteprima: (v.testo ?? "").slice(0, 80),
          quando: quando(v),
          nuovo: !v.uscente && !lette.has(v.idVoce)
        };
      });

    return {
      vistaZpost: true,
      zpostScritte: scritte,
      zpostLinguette: [
        { chiave: "ricevute", attiva: !scritte,
          etichetta: game.i18n.localize("CPRX.ZpostRicevute") + (nuove ? ` · ${nuove}` : "") },
        { chiave: "inviate", etichetta: game.i18n.localize("CPRX.ZpostInviate"), attiva: scritte }
      ],
      zpostVuoto: elenco.length === 0,
      zpostElenco: elenco
    };
  },

  /** La mail aperta, per chi risponde o inoltra. */
  _mailAperta() {
    return traffico(this.attore)
      .find(v => v.tipo === TIPO.EMAIL && v.idVoce === this.stato.email) ?? null;
  },
};

export const azioni = {

  /* --- ZPost -------------------------------------------------------- */

  _onZpostLinguetta(event, target) {
    this.stato = { ...this.stato, zpostScritte: target.dataset.scheda === "inviate", email: null };
    this._scorrimento = 0;
    this.render();
  },

  _onZpostApri(event, target) {
    this.stato = { ...this.stato, email: target.dataset.id };
    this._scorrimento = 0;
    segnaPostaLetta(this.attore, target.dataset.id);
    this.render();
  },

  _onZpostChiudi() {
    this.stato = { ...this.stato, email: null, zpostScrivi: false,
      zpostA: null, zpostOggetto: "", zpostTesto: "" };
    this._scorrimento = 0;
    this.render();
  },

  _onZpostNuova() {
    this.stato = { ...this.stato, email: null, zpostScrivi: true,
      zpostA: null, zpostOggetto: "", zpostTesto: "" };
    this._scorrimento = 0;
    this.render();
  },

  /**
   * Rispondere: il destinatario e' chi ti ha scritto, e l'oggetto prende
   * «Re: » una volta sola. Il numero sta in `stato.zpostA` e non in un
   * campo: un numero coperto non deve finire scritto nel modulo — prima ci
   * finiva, ed era l'unico posto dell'Agent dove la copertura cadeva.
   */
  _onZpostRispondi() {
    const mail = this._mailAperta();
    if (!mail || mail.daAttore === this.attore.id) return;
    this.stato = {
      ...this.stato, email: null, zpostScrivi: true, zpostScritte: false,
      zpostA: { numero: mail.da, nome: this._mittenteMail({ ...mail }) },
      zpostOggetto: oggettoRisposta(mail.oggetto),
      zpostTesto: ""
    };
    this._scorrimento = 0;
    this.render();
  },

  /**
   * Inoltrare: il testo viaggia con la sua intestazione, il destinatario lo
   * scegli tu. Un mittente coperto resta `???` anche dentro l'inoltro.
   */
  _onZpostInoltra() {
    const mail = this._mailAperta();
    if (!mail) return;
    const uscente = mail.daAttore === this.attore.id;
    const da = uscente ? game.i18n.localize("CPRX.ZpostIo") : this._mittenteMail(mail);
    const oggetto = String(mail.oggetto ?? "").replace(/^\s*(fwd?|i)\s*:\s*/i, "").trim();
    const intestazione = game.i18n.format("CPRX.ZpostInoltroTesta",
      { da, quando: momentoTesto(momento(mail)) });
    this.stato = {
      ...this.stato, email: null, zpostScrivi: true,
      zpostA: null,
      zpostOggetto: oggetto ? `Fwd: ${oggetto}` : "",
      zpostTesto: `\n\n${intestazione}\n${mail.testo ?? ""}`
    };
    this._scorrimento = 0;
    this.render();
  },

  async _onZpostCancella() {
    const id = this.stato.email;
    if (!id || !this.puoScrivere) return;
    const conferma = await Agent._chiediConferma(
      game.i18n.localize("CPRX.ZpostCancella"),
      game.i18n.localize("CPRX.ZpostCancellaTesto"));
    if (!conferma) return;
    await cancellaMail(this.attore, id);
    this.stato = { ...this.stato, email: null };
    this._scorrimento = 0;
    this.render();
  },

  async _onZpostInvia() {
    if (!this.puoScrivere) return;

    const numero = this.stato.zpostA?.numero
      || this.element.querySelector('[name="composto"]')?.value
      || "";
    const oggetto = (this.element.querySelector('[name="oggetto"]')?.value ?? "").trim();
    const testo = (this.element.querySelector('[name="testo"]')?.value ?? "").trim();

    if (!testo) {
      ui.notifications.warn(game.i18n.localize("CPRX.CampoObbligatorio"));
      return;
    }

    const rotta = await this._rotta(numero);
    if (!rotta) return;

    await invia({
      tipo: TIPO.EMAIL,
      da: rotta.mio,
      a: rotta.altro,
      daAttore: this.attore,
      aAttore: rotta.attoreAltro,
      aMaster: !!rotta.aMaster,
      oggetto,
      testo
    });

    ui.notifications.info(game.i18n.localize("CPRX.ZpostInviata"));
    // Dopo l'invio si torna alle inviate: e' li' che la mail compare.
    this.stato = { ...this.stato, email: null, zpostScrivi: false, zpostScritte: true,
      zpostA: null, zpostOggetto: "", zpostTesto: "" };
    this._scorrimento = 0;
    this.render();
  },
};
