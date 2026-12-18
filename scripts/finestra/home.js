/**
 * La home: il quadro, la griglia delle App, la pagina di sistema, le notifiche.
 *
 * Metodi della classe `Agent`: si montano sulla classe in
 * `finestra.js` con `mescola()`, quindi `this` e' la finestra come se
 * fossero scritti dentro. `azioni` sono i metodi statici (i gestori di
 * `data-action`), `metodi` quelli dell'istanza.
 */
import {
  APP, APP_ACQUISTABILI, MODULO, PAGINE_HOME, TIPO, percorsoSfondo, sfondoDi
} from "../comune.js";
import {
  nomePerNumero, numeroDi
} from "../rete.js";
import {
  movimenti, richiesteAperte
} from "../banca.js";
import {
  etichettaCoperta
} from "../copertura.js";
import {
  momento, oraDi
} from "../ora.js";
import {
  chiaveGruppo, membriDi, nomeGruppoPredefinito
} from "../gruppi.js";
import {
  filo, limiteFilo
} from "../archivio.js";
import {
  messaggiNonLetti, traffico
} from "../traffico.js";
import {
  postaLette, postaNonLetta
} from "../zpost.js";
import {
  chiamatePerse
} from "../chiamate.js";
import {
  identita, salutoCon, serialeDi
} from "../personaggio.js";
import {
  haAgentInterno
} from "../oggetto.js";
import {
  appDiSerieVisibile, proposteQg
} from "../qg.js";
import {
  nomeAppPer
} from "../corp.js";
import {
  trovaReputazione
} from "../reputazione.js";
import {
  avvisiDi, formattaData, istante
} from "../tempo.js";
import {
  incarichiPer
} from "../incarichi.js";
import {
  appInstallate, leggiVoci
} from "../dati.js";

export const metodi = {

  /**
   * Il dock: quattro tessere fisse sotto lo schermo. E' l'ultimo pezzo del
   * mockup che mancava, e su un telefono e' la cosa che si usa di piu'.
   *
   * Sta nel contesto comune perche' si rende fuori da ogni vista: la stessa
   * regola della barra di stato.
   */
  _contestoDock() {
    const app = this.stato.app;
    const scheda = this.stato.telefonoScheda;

    return {
      // Il dock e' la scrivania del telefono: sul vetro di blocco e dentro
      // una chiamata non c'e', perche' li' non c'e' niente da aprire.
      dock: [
        {
          app: "telefono", icona: APP.telefono.icona,
          etichetta: game.i18n.localize("CPRX.AppTelefono"),
          attiva: app === "telefono" && scheda !== "contatti",
          conteggio: chiamatePerse(this.attore)
        },
        {
          app: "messaggi", icona: APP.messaggi.icona,
          etichetta: game.i18n.localize("CPRX.AppMessaggi"),
          attiva: app === "messaggi",
          conteggio: messaggiNonLetti(this.attore)
        },
        {
          // La rubrica nel dock non ci sta: sta dentro Phone, a un tocco di
          // distanza. Qui ci va la Banca, che invece si apre di continuo.
          app: "banca", icona: APP.banca.icona,
          etichetta: game.i18n.localize("CPRX.AppBanca"),
          attiva: app === "banca",
          conteggio: richiesteAperte(this.attore).length
        },
        {
          app: "lavori", icona: APP.lavori.icona,
          etichetta: game.i18n.localize("CPRX.AppLavori"),
          attiva: app === "lavori"
        }
      ]
    };
  },

  _contestoHome() {
    // I lavori aperti sono i propri piu' quelli che il master ha dato a te
    // o a tutto il tavolo: per chi gioca sono tutti e due «cose da fare».
    const lavori = [...leggiVoci(this.attore, "lavori"), ...incarichiPer(this.attore)];
    const attivi = lavori.filter(l => (l.stato ?? "proposto") === "proposto" || l.stato === "corso");

    const installate = appInstallate(this.attore)
      .filter(chiave => APP_ACQUISTABILI[chiave])
      .map(chiave => ({
        chiave,
        icona: APP_ACQUISTABILI[chiave].icona,
        // Corp Link porta il nome della Corporazione: sulla griglia di un
        // dipendente Arasaka l'icona dice «Arasaka». Il nome del prodotto
        // resta in vetrina, che e' l'unico posto dove lo compri.
        etichetta: nomeAppPer(this.attore, chiave),
        // Le App comprate non contavano niente: una mail nuova non lasciava
        // traccia sull'icona di ZPost.
        conteggio: chiave === "zpost" ? postaNonLetta(this.attore).length : 0
      }));

    const pagina = Math.min(PAGINE_HOME - 1, Math.max(0, this._pagina ?? 0));
    const ora = (voce) => oraDi(momento(voce));

    return {
      vistaHome: true,
      // Lo sfondo si vede qui e sul vetro di blocco, e in nessun altro posto.
      sfondoVisibile: !!percorsoSfondo(sfondoDi(this.attore)),

      /* --- scorrimento delle tre pagine --- */
      pagina,
      paginaQuadro: pagina === 0,
      paginaApp: pagina === 1,
      paginaSistema: pagina === 2,
      pista: `translateX(-${pagina * (100 / PAGINE_HOME)}%)`,
      pagine: Array.from({ length: PAGINE_HOME }, (_, i) => ({ indice: i, attiva: i === pagina })),

      /* --- pagina 0: quadro e scheda del dispositivo --- */
      dataLunga: formattaData(istante(),
        { weekday: "short", day: "2-digit", month: "short" }).toUpperCase(),
      handle: this.appellativo,
      nomeSotto: salutoCon(this.attore) === "nome"
        ? identita(this.attore).handle
        : identita(this.attore).nome,
      ...this._contestoDispositivo(attivi.length),
      ...this._contestoNotifiche(ora),
      nonLetti: messaggiNonLetti(this.attore),

      /* --- pagina 1: applicazioni --- */
      // Un'App con `dentro` non ha una casella sua: ci si arriva da un'altra.
      app: Object.entries(APP).filter(([chiave, def]) => appDiSerieVisibile(chiave, def)).map(([chiave, def]) => ({
        chiave,
        icona: def.icona,
        etichetta: game.i18n.localize(def.etichetta),
        conteggio: chiave === "messaggi"
          ? messaggiNonLetti(this.attore)
          : (chiave === "telefono"
              ? chiamatePerse(this.attore)
              : (chiave === "banca"
                  ? richiesteAperte(this.attore).length
                  : (chiave === "qg"
                      ? proposteQg().length
                      : (def.speciale ? 0 : leggiVoci(this.attore, chiave).length))))
      })),
      installate,
      quanteApp: Object.keys(APP).filter(c => appDiSerieVisibile(c, APP[c])).length + installate.length,

      /* --- pagina 2: rete e sistema --- */
      ...this._contestoSistema(ora)
    };
  },

  /**
   * Le tre cifre sotto l'identita', nel quadro della home: quante persone
   * hai in rubrica, quanti lavori hai aperti, quanto vale il tuo nome.
   *
   * Prima qui c'era la scheda del dispositivo — modello, numero, seriale.
   * Sono dati che non cambiano mai e che si leggono comunque nella pagina
   * di sistema: nel quadro rubavano righe alle notifiche, che sono la cosa
   * che si guarda davvero. La reputazione non e' una copia: la legge dal
   * ledger del sistema, come StreetWire.
   */
  _modelloAgent() {
    return haAgentInterno(this.attore) ? "KIROSHI · IN-LINE" : "AGENT · POCKET";
  },

  _contestoDispositivo(quantiLavori) {
    const rep = trovaReputazione(this.attore);

    return {
      modelloAgent: this._modelloAgent(),
      conteggi: [
        {
          valore: leggiVoci(this.attore, "contatti").length,
          etichetta: game.i18n.localize("CPRX.AppContatti")
        },
        {
          valore: quantiLavori,
          etichetta: game.i18n.localize("CPRX.RiepilogoAttivi")
        },
        {
          valore: rep.valore === null ? "—" : rep.valore,
          etichetta: game.i18n.localize("CPRX.StreetCred")
        }
      ]
    };
  },

  /**
   * Le notifiche: cosa e' successo sull'Agent, non cosa c'e' scritto dentro.
   * Tre sorgenti — il filo (messaggi, chiamate, sfide), il registro della
   * banca, e le voci messe dal master su contatti, lavori e note.
   *
   * Un numero coperto resta coperto anche qui: la notifica passa da
   * `_coperto()` come tutto il resto.
   */
  _contestoNotifiche(ora) {
    const mio = this.attore.id;
    const letti = this.attore.getFlag(MODULO, "letti") ?? {};
    const lette = postaLette(this.attore);
    const avvisi = [];

    for (const v of traffico(this.attore)) {
      const uscente = v.daAttore === mio;
      if (uscente) continue;

      const numero = v.da;
      // Un messaggio di gruppo non si apre col numero di chi l'ha scritto:
      // la chiave del filo e' quella del gruppo, e il titolo e' il suo nome.
      const chiave = v.idGruppo ? chiaveGruppo(v.idGruppo) : numero;
      const coperto = !v.idGruppo && this._coperto(numero, !!v.anonimo);
      const chi = coperto
        ? etichettaCoperta()
        : (nomePerNumero(this.attore, numero) || v.daNome || numero || "—");

      if (v.tipo === TIPO.SMS) {
        avvisi.push({
          genere: v.idGruppo ? "gruppo" : "sms",
          icona: v.idGruppo ? "fa-solid fa-users" : "fa-solid fa-comment-sms",
          titolo: v.idGruppo
            ? (v.nomeGruppo || nomeGruppoPredefinito(membriDi(v)))
            : chi,
          testo: v.idGruppo
            ? `${chi}: ${(v.testo ?? "").slice(0, 60)}`
            : (v.testo ?? "").slice(0, 70),
          mondo: v.mondo, quando: v.quando, app: "messaggi", numero: chiave,
          nuovo: v.quando > (letti[chiave] ?? 0)
        });
      } else if (v.tipo === TIPO.CHIAMATA && v.stato === "squilla") {
        // Persa se nella catena non c'e' mai stata una risposta.
        const catena = traffico(this.attore).filter(x => x.idChiamata === v.idChiamata);
        const risposta = catena.some(x => x.stato === "risposta");
        avvisi.push({
          genere: risposta ? "chiamata" : "persa",
          icona: risposta ? "fa-solid fa-phone" : "fa-solid fa-phone-slash",
          titolo: chi,
          testo: game.i18n.localize(risposta ? "CPRX.AvvisoChiamataFatta" : "CPRX.AvvisoChiamataPersa"),
          quando: v.quando, mondo: v.mondo,
          // Una chiamata si apre nel telefono, sotto «recenti»: nei messaggi
          // non c'e' piu' niente da vedere.
          app: "telefono", scheda: "recenti",
          nuovo: !risposta && v.quando > (Number(this.attore.getFlag(MODULO, "chiamateViste")) || 0)
        });
      } else if (v.tipo === TIPO.EMAIL) {
        // Una mail si apre lei, non la casella: la notifica porta l'oggetto,
        // perche' e' l'oggetto che dice di cosa si tratta.
        avvisi.push({
          genere: "posta", icona: APP_ACQUISTABILI.zpost.icona,
          titolo: this._mittenteMail(v),
          testo: v.oggetto || game.i18n.localize("CPRX.ZpostSenzaOggetto"),
          mondo: v.mondo, quando: v.quando, app: "zpost", email: v.idVoce,
          nuovo: !lette.has(v.idVoce)
        });
      } else if (v.tipo === TIPO.SFIDA && v.stato === "invito") {
        avvisi.push({
          genere: "sfida", icona: APP_ACQUISTABILI.gladiator.icona,
          titolo: chi, testo: game.i18n.localize("CPRX.AvvisoSfidaBreve"),
          mondo: v.mondo, quando: v.quando, app: "gladiator"
        });
      }
    }

    for (const m of movimenti(this.attore)) {
      avvisi.push({
        genere: m.importo > 0 ? "entrata" : "uscita",
        icona: APP.banca.icona,
        titolo: game.i18n.format(m.importo > 0 ? "CPRX.AvvisoAccredito" : "CPRX.AvvisoAddebito",
          { quanto: Math.abs(m.importo) }),
        testo: m.causale || m.controparte || game.i18n.localize("CPRX.BancaSenzaCausale"),
        mondo: m.mondo, quando: m.quando, app: "banca"
      });
    }

    // Il calendario: settimane e mesi che passano. Non sono corrispondenza
    // e non hanno un mittente, per questo hanno un flag loro.
    // Il genere e' sempre `master`: l'addebito del canone la sua riga rossa
    // ce l'ha gia' dal registro della banca, e ripeterla qui la
    // raddoppierebbe.
    for (const a of avvisiDi(this.attore)) {
      avvisi.push({
        genere: "master",
        icona: a.icona || APP.calendario.icona,
        titolo: a.titolo, testo: a.testo,
        mondo: a.mondo, quando: a.quando, app: a.app || "calendario"
      });
    }

    // Quello che il master ha messo sulla scheda: un incarico, un contatto.
    for (const [chiave, def] of Object.entries(APP)) {
      if (def.speciale) continue;
      for (const v of leggiVoci(this.attore, chiave)) {
        if (!v.daMaster || !v.creato) continue;
        avvisi.push({
          genere: "master", icona: def.icona,
          titolo: def.titolo(v),
          testo: game.i18n.localize(def.etichetta),
          mondo: v.mondo, quando: v.creato, app: chiave
        });
      }
    }

    // Una notifica con un numero apre quel filo, non l'elenco: toccarla
    // deve portarti dove e' successa la cosa.
    const elenco = avvisi
      .sort((a, b) => b.quando - a.quando)
      .slice(0, 8)
      .map(a => ({
        ...a,
        ora: ora(a),
        azione: a.numero ? "apriConversazione" : "apriApp"
      }));

    return { notifiche: elenco, haNotifiche: elenco.length > 0 };
  },

  /**
   * La pagina di sistema. Il mockup qui mostrava segnale, batteria e tre
   * interruttori inventati: al loro posto stanno le uniche cose che l'Agent
   * sa davvero di se stesso — il numero, quanto e' pieno l'archivio, se il
   * dispositivo e' impiantato — e il registro e' il filo vero.
   */
  _contestoSistema(ora) {
    const voci = filo(this.attore);
    const limite = limiteFilo();

    const registro = traffico(this.attore)
      .slice(-4)
      .reverse()
      .map(v => ({
        ora: ora(v),
        allarme: v.tipo === TIPO.CHIAMATA && ["persa", "rifiuto"].includes(v.stato),
        testo: this._rigaRegistro(v)
      }));

    return {
      numeroSistema: numeroDi(this.attore) || "—",
      agentInterno: haAgentInterno(this.attore),
      archivio: voci.length,
      archivioLimite: limite,
      archivioPercento: Math.min(100, Math.round((voci.length / limite) * 100)),
      registro,
      haRegistro: registro.length > 0,

      /* La scheda del dispositivo sta qui, non piu' nel quadro: sono dati
         che non cambiano mai, e questa e' la pagina dove si vanno a
         cercare. */
      dispositivo: [
        { etichetta: game.i18n.localize("CPRX.Dispositivo"), valore: this._modelloAgent() },
        { etichetta: game.i18n.localize("CPRX.NumeroSerie"), valore: serialeDi(this.attore) }
      ]
    };
  },

  /** Una riga di registro: cosa e' successo, non con chi. */
  _rigaRegistro(voce) {
    const chiave = {
      [TIPO.SMS]: "CPRX.RegistroSms",
      [TIPO.CHIAMATA]: "CPRX.RegistroChiamata",
      [TIPO.SFIDA]: "CPRX.RegistroSfida",
      [TIPO.EMAIL]: "CPRX.RegistroMail"
    }[voce.tipo] ?? "CPRX.RegistroTraffico";

    const uscente = voce.daAttore === this.attore.id;
    return game.i18n.format(chiave, {
      verso: game.i18n.localize(uscente ? "CPRX.RegistroUscita" : "CPRX.RegistroEntrata")
    });
  },

  _vaiPagina(indice) {
    const p = Math.min(PAGINE_HOME - 1, Math.max(0, Number.isFinite(indice) ? indice : 0));
    if (p === this._pagina) return;
    this._pagina = p;
    this._scorrimento = 0;
    this.render();
  },
};

export const azioni = {

  /** I pallini e le frecce: la home scorre, non cambia vista. */
  _onPagina(event, target) { this._vaiPagina(Number(target.dataset.pagina)); },
};
