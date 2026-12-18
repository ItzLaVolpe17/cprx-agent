/**
 * La posta del master: numero libero, PNG, fili, mail, invii a piu' persone.
 *
 * Metodi della classe `AgentMaster`: si montano sulla classe in
 * `master.js` con `mescola()`, quindi `this` e' la finestra come se
 * fossero scritti dentro. `azioni` sono i metodi statici (i gestori di
 * `data-action`), `metodi` quelli dell'istanza.
 */
import {
  TIPO, adesso
} from "../comune.js";
import {
  attorePerNumero, elencoGiocatori, normalizzaNumero, numeroDi
} from "../rete.js";
import {
  aggiungiIdentitaMaster, attivaIdentitaMaster, eliminaIdentitaMaster,
  identitaMaster, identitaMasterTutte, numeriMaster, numeroMasterLibero,
  numeroMasterProposto, scriviIdentitaMaster
} from "../png.js";
import {
  eRichiesta
} from "../banca.js";
import {
  iniziali
} from "../copertura.js";
import {
  etichettaQuando, momento, momentoTesto
} from "../ora.js";
import {
  chiaveGruppo, eChiaveGruppo, idGruppoDa, membriDi, nomeGruppoPredefinito
} from "../gruppi.js";
import {
  invia, spedisciAlGruppo
} from "../traffico.js";
import {
  oggettoRisposta
} from "../zpost.js";
import {
  chiamataMaster, durataDa, nuoviMaster, spedisciChiamata, trafficoMaster
} from "../chiamate.js";
import {
  identita
} from "../personaggio.js";
import {
  AgentMaster
} from "../master.js";

export const metodi = {

  /**
   * La posta del numero libero, rifatta perche' non si capiva. Prima era
   * una colonna sola con dentro tutto insieme — identita', elenco, filo,
   * spunte, campo, tre modi di mandare — e quale di quelle cose fosse
   * attiva dipendeva da uno stato che sullo schermo non si vedeva.
   *
   * Adesso le schermate sono tre, una alla volta, come su un telefono:
   *
   * | `postaVista` | cosa c'e' |
   * |---|---|
   * | `elenco` (di serie) | le conversazioni, e il tasto «Nuovo messaggio» |
   * | un filo aperto (`conversazione`) | le bolle e la risposta, nient'altro |
   * | `nuovo` | a chi, come lo ricevono, cosa |
   *
   * «Come lo ricevono» e' una tendina che dice per esteso le due cose —
   * ognuno in privato, oppure tutti in una chat di gruppo — e compare solo
   * quando i destinatari sono piu' di uno: prima erano due tasti uno
   * accanto all'altro, e nessuno sapeva quale premere.
   */
  _contestoPosta() {
    const master = identitaMaster();
    const mioNumero = normalizzaNumero(master.numero);
    const fili = new Map();

    for (const voce of trafficoMaster()) {
      if (voce.tipo !== TIPO.SMS && voce.tipo !== TIPO.CHIAMATA) continue;
      const uscente = normalizzaNumero(voce.da) === mioNumero;
      const diGruppo = !!voce.idGruppo;
      const numero = diGruppo ? null : (uscente ? voce.a : voce.da);
      if (!diGruppo && !numero) continue;

      const chiave = diGruppo ? chiaveGruppo(voce.idGruppo) : numero;
      const filo = fili.get(chiave)
        ?? { chiave, numero, gruppo: diGruppo, membri: [], nomeGruppo: "", voci: [], ultimo: 0, nonLetti: 0 };

      if (diGruppo) {
        const membri = membriDi(voce);
        if (membri.length) filo.membri = membri;
        if (voce.nomeGruppo) filo.nomeGruppo = voce.nomeGruppo;
      }

      // Di una telefonata resta una riga sola: lo squillo. Le altre voci
      // della catena — risposta, chiusura — sono contabilita'.
      if (voce.tipo === TIPO.CHIAMATA && voce.stato !== "squilla") continue;

      filo.voci.push({ ...voce, uscente });
      filo.ultimo = Math.max(filo.ultimo, voce.quando);
      if (!uscente && voce.tipo === TIPO.SMS && voce.quando > (master.letti[chiave] ?? 0)) filo.nonLetti += 1;
      fili.set(chiave, filo);
    }

    const nomeFilo = (f) => f.gruppo
      ? (f.nomeGruppo || nomeGruppoPredefinito(f.membri))
      : (attorePerNumero(f.numero)?.name || f.numero);

    const testoVoce = (v) => {
      if (v.tipo === TIPO.CHIAMATA) {
        return game.i18n.localize(v.uscente ? "CPRX.MasterChiamataFatta" : "CPRX.MasterChiamataRicevuta");
      }
      return v.testo || (v.immagine ? game.i18n.localize("CPRX.ImmagineAnteprima") : "");
    };

    const elenco = [...fili.values()]
      .filter(f => f.voci.length)
      .sort((a, b) => b.ultimo - a.ultimo)
      .map(f => {
        const ultima = f.voci[f.voci.length - 1];
        const nome = nomeFilo(f);
        return {
          chiave: f.chiave,
          gruppo: f.gruppo,
          nome,
          iniziale: iniziali(nome),
          anteprima: (ultima.uscente ? `${game.i18n.localize("CPRX.MasterTu")}: ` : "")
            + testoVoce(ultima).slice(0, 70),
          quando: etichettaQuando(ultima),
          nuovo: f.nonLetti > 0
        };
      });

    const destinatari = elencoGiocatori()
      .filter(a => numeroDi(a))
      .map(a => ({ numero: numeroDi(a), nome: identita(a).handle }));

    const chiave = this.stato.conversazione;
    const aperto = chiave ? fili.get(chiave) : null;
    const vista = chiave ? "filo" : (this.stato.postaVista === "nuovo" ? "nuovo" : "elenco");

    const filoNome = aperto ? nomeFilo(aperto)
      : (eChiaveGruppo(chiave) ? "" : (attorePerNumero(chiave)?.name || chiave || ""));

    return {
      vistaMasterPosta: true,
      ...this._contestoMail(master, mioNumero),
      nome: master.nome,
      numero: master.numero,
      configurata: !!master.numero,
      ...this._contestoPng(master),
      immagine: this.stato.immagine ?? "",
      destinatari,
      haDestinatari: destinatari.length > 0,
      smsNuovi: elenco.filter(f => f.nuovo).length,

      postaElenco: vista === "elenco",
      postaNuovo: vista === "nuovo",
      postaFilo: vista === "filo",

      fili: elenco,
      haFili: elenco.length > 0,

      // Il filo aperto, anche quando non ha ancora righe archiviate: subito
      // dopo il primo messaggio la copia arriva quando la deposita il
      // postino, e nel frattempo la schermata deve gia' essere quella della
      // conversazione, non tornare al modulo vuoto.
      conversazione: vista === "filo" ? {
        chiave,
        gruppo: eChiaveGruppo(chiave),
        nome: filoNome || chiave,
        numero: eChiaveGruppo(chiave) ? "" : chiave,
        // Si chiama una persona, non sei: in un gruppo il tasto non c'e'.
        chiamabile: !eChiaveGruppo(chiave) && !!attorePerNumero(chiave),
        membriTesto: aperto?.gruppo
          ? aperto.membri
              .map(n => (n === mioNumero
                ? master.nome || game.i18n.localize("CPRX.GruppoIo")
                : (attorePerNumero(n)?.name || n)))
              .join(", ")
          : "",
        voci: (aperto?.voci ?? []).map(v => ({
          uscente: v.uscente,
          chiamata: v.tipo === TIPO.CHIAMATA,
          mittente: aperto.gruppo && !v.uscente
            ? (attorePerNumero(v.da)?.name || v.daNome || v.da)
            : "",
          testo: testoVoce(v),
          immagine: v.tipo === TIPO.SMS ? (v.immagine ?? "") : "",
          ora: etichettaQuando(v),
          // Una richiesta di soldi al numero libero: Paga e Rifiuta finche'
          // e' aperta, poi una riga che lo dice.
          richiesta: !v.uscente && eRichiesta(v)
            ? { id: v.idVoce, importo: Math.floor(Number(v.richiesta.importo)),
                aperta: !master.richiesteChiuse.includes(v.idVoce) }
            : null
        })),
        vuoto: !aperto?.voci.length
      } : null
    };
  },

  /**
   * I PNG del master: chi parla dalla console. Una fila di pillole — una
   * per PNG, col pallino se gli e' arrivato qualcosa — e il modulo per
   * crearne uno o cambiarne nome e numero. Senza PNG il modulo e' l'unica
   * cosa sulla scheda: non c'e' niente da cui scrivere.
   */
  _contestoPng(master) {
    const tutte = identitaMasterTutte();
    const modo = !tutte.length ? "nuova" : (this.stato.identitaModulo ?? null);
    const squilla = chiamataMaster();
    return {
      pngs: tutte.map(i => ({
        id: i.id,
        nome: i.nome || i.numero || "—",
        iniziale: iniziali(i.nome || i.numero || "?"),
        numero: i.numero,
        attiva: i.id === master.id,
        nuovi: nuoviMaster(i.id).totale,
        squilla: squilla?.identita === i.id && squilla.inArrivo
      })),
      haPng: tutte.length > 0,
      piuPng: tutte.length > 1,
      identitaModulo: modo ? {
        nuova: modo === "nuova",
        nome: modo === "nuova" ? "" : master.nome,
        numero: modo === "nuova" ? (this.stato.identitaProposto ?? "") : master.numero,
        annullabile: tutte.length > 0
      } : null
    };
  },

  /**
   * La posta di ZPost dal numero libero. Le mail stanno nello stesso
   * archivio dei messaggi (`identitaMaster().filo`) ma non si mescolano:
   * sul telefono di chi riceve finiscono in ZPost e non in Messaggi, e qui
   * hanno la loro linguetta. Prima la console le scartava del tutto — una
   * mail di un giocatore al numero libero veniva archiviata e non la
   * vedeva nessuno.
   */
  _contestoMail(master, mioNumero) {
    const lette = new Set(master.mailLette);
    const nomeDi = (numero, ripiego = "") =>
      attorePerNumero(numero)?.name || ripiego || numero || "—";
    const senzaOggetto = game.i18n.localize("CPRX.ZpostSenzaOggetto");

    const mail = trafficoMaster()
      .filter(v => v.tipo === TIPO.EMAIL)
      .map(v => ({ ...v, uscente: normalizzaNumero(v.da) === mioNumero }));
    const nuove = mail.filter(v => !v.uscente && !lette.has(v.idVoce)).length;

    const modoMail = this.stato.postaModo === "mail";
    if (!modoMail) return { modoMail: false, mailNuove: nuove };

    const aperta = mail.find(v => v.idVoce === this.stato.mailAperta) ?? null;
    const risposta = this.stato.mailA ?? null;

    return {
      modoMail: true,
      mailNuove: nuove,
      mailAperta: aperta ? {
        idVoce: aperta.idVoce,
        uscente: aperta.uscente,
        oggetto: aperta.oggetto || senzaOggetto,
        da: aperta.uscente ? (aperta.daNome || master.nome) : nomeDi(aperta.da, aperta.daNome),
        a: aperta.uscente ? nomeDi(aperta.a, aperta.aNome) : master.nome,
        testo: aperta.testo ?? "",
        quando: momentoTesto(momento(aperta))
      } : null,
      mailScrivi: !aperta && !!this.stato.mailScrivi,
      mailRisposta: risposta ? { nome: risposta.nome } : null,
      mailOggetto: this.stato.mailOggetto ?? "",
      mailFirma: this.stato.mailFirma ?? master.nome,
      mailElenco: mail.slice().reverse().map(v => ({
        idVoce: v.idVoce,
        uscente: v.uscente,
        chi: v.uscente ? nomeDi(v.a, v.aNome) : nomeDi(v.da, v.daNome),
        oggetto: v.oggetto || senzaOggetto,
        quando: momentoTesto(momento(v)),
        nuova: !v.uscente && !lette.has(v.idVoce),
        aperta: aperta?.idVoce === v.idVoce
      })),
      haMail: mail.length > 0
    };
  },

  /** I numeri spuntati nell'elenco del tavolo, piu' quelli scritti a mano. */
  _destinatariSpuntati() {
    // Nessun PNG scrive a un altro PNG: sarebbe il master che parla da solo.
    const delMaster = numeriMaster();

    const spuntati = [...this.element.querySelectorAll('[name^="mdest-"]')]
      .filter(c => c.checked)
      .map(c => normalizzaNumero(c.name.slice("mdest-".length)));

    const sciolti = (this.element.querySelector('[name="bersaglio"]')?.value ?? "")
      .split(/[,;\s]+/)
      .map(n => normalizzaNumero(n))
      .filter(Boolean);

    return [...new Set([...spuntati, ...sciolti])].filter(n => n && !delMaster.has(n));
  },

  /** Scrive dentro un gruppo gia' aperto nella colonna dei fili. */
  async _scriviAlGruppoAperto(chiave, testo, immagine) {
    const master = identitaMaster();
    const idGruppo = idGruppoDa(chiave);

    // I membri sono quelli dell'ultima voce del gruppo nell'archivio del
    // numero libero: e' li' che il postino tiene la copia del master.
    const voci = master.filo.filter(v => v.idGruppo === idGruppo);
    const ultima = voci[voci.length - 1];
    if (!ultima) return false;

    return spedisciAlGruppo({
      idGruppo,
      nomeGruppo: ultima.nomeGruppo ?? "",
      membri: membriDi(ultima),
      testo,
      immagine,
      da: normalizzaNumero(master.numero),
      daNome: master.nome,
      daMaster: true
    });
  },
};

export const azioni = {

  /**
   * Salva il modulo del PNG: uno nuovo, o nome e numero di quello attivo.
   * Il numero non puo' essere di un personaggio ne' di un altro PNG: due
   * capi con lo stesso numero vorrebbero dire posta consegnata a caso.
   */
  async _onSalvaIdentita() {
    const nome = (this.element.querySelector('[name="nomeLibero"]')?.value ?? "").trim();
    const numero = normalizzaNumero(this.element.querySelector('[name="numeroLibero"]')?.value ?? "");
    const nuova = !identitaMasterTutte().length || this.stato.identitaModulo === "nuova";
    const attiva = identitaMaster();

    if (!numero) {
      ui.notifications.warn(game.i18n.localize("CPRX.NumeroNonValido"));
      return;
    }
    if (!numeroMasterLibero(numero, nuova ? null : attiva.id)) {
      ui.notifications.warn(game.i18n.localize("CPRX.NumeroGiaPreso"));
      return;
    }

    if (nuova) await aggiungiIdentitaMaster({ nome, numero });
    else await scriviIdentitaMaster({ nome, numero }, attiva.id);

    this.stato.identitaModulo = null;
    AgentMaster._azzeraPosta(this);
    this.render();
  },

  /**
   * Un numero pescato a caso, che non sia gia' di qualcuno. Riempie il
   * campo e basta: salvare e' il tasto accanto, e un numero cambiato per
   * sbaglio su un PNG in uso vorrebbe dire che i giocatori non lo trovano
   * piu'.
   */
  _onRigeneraIdentita() {
    const candidato = numeroMasterProposto();
    if (!candidato) {
      ui.notifications.error(game.i18n.localize("CPRX.NumeriEsauriti"));
      return;
    }
    const campo = this.element.querySelector('[name="numeroLibero"]');
    if (campo) campo.value = candidato;
  },

  /** «Nuovo PNG»: il modulo vuoto, con un numero gia' pescato. */
  _onIdentitaNuova() {
    const apri = this.stato.identitaModulo !== "nuova";
    this.stato.identitaModulo = apri ? "nuova" : null;
    this.stato.identitaProposto = apri ? numeroMasterProposto() : "";
    this.render();
  },

  /** Cambiare PNG chiude tutto quello che era aperto: era la posta di un altro. */
  async _onIdentitaScegli(event, target) {
    const id = target.dataset.id;
    if (!id) return;
    this.stato.identitaModulo = null;
    AgentMaster._azzeraPosta(this);
    await attivaIdentitaMaster(id);
    this.render();
  },

  /**
   * Toglie il PNG attivo, con il suo archivio. Le conversazioni sulle
   * schede dei giocatori restano, ma da quel momento il numero non
   * risponde piu'.
   */
  async _onIdentitaElimina() {
    const master = identitaMaster();
    if (!master.id) return;
    const conferma = await AgentMaster._chiediConferma(
      game.i18n.localize("CPRX.PngElimina"),
      game.i18n.format("CPRX.PngEliminaTesto", { nome: master.nome || master.numero }));
    if (!conferma) return;
    await eliminaIdentitaMaster(master.id);
    this.stato.identitaModulo = null;
    AgentMaster._azzeraPosta(this);
    this.render();
  },

  /** La posta aperta appartiene a un PNG: cambiandolo, si torna all'elenco. */
  _azzeraPosta(finestra) {
    Object.assign(finestra.stato, {
      conversazione: null, postaVista: null, immagine: "",
      mailAperta: null, mailScrivi: false, mailA: null, mailOggetto: "", mailFirma: null
    });
    finestra._scorrimento = 0;
  },

  /**
   * Il tasto «Invia» della posta, che fa la cosa ovvia. Con un filo aperto
   * risponde li' dentro. Senza, manda a chi e' spuntato (piu' i numeri
   * scritti a mano): a uno solo apre il filo con lui, a piu' persone manda
   * la stessa riga a ognuno in fili separati. Il gruppo, dove si vedono
   * tutti, e' l'altro tasto — e' una scelta, non il comportamento di serie.
   */
  /** Rispondere dentro il filo aperto: e' l'unica cosa che fa questo tasto. */
  async _onPostaInvia() {
    if (!this.stato.conversazione) return;
    await AgentMaster._onScriviLibero.call(this);
    await AgentMaster._segnaFiloLetto(this.stato.conversazione);
  },

  /**
   * Il messaggio nuovo. Uno spuntato: diventa il filo aperto. Piu' d'uno:
   * decide la tendina «come lo ricevono» — ognuno in privato (fili
   * separati, nessuno sa degli altri) o tutti in una chat di gruppo.
   */
  async _onPostaNuovoInvia() {
    const numeri = this._destinatariSpuntati();
    if (!numeri.length) {
      ui.notifications.warn(game.i18n.localize("CPRX.PostaNessunSpuntato"));
      return;
    }
    const testo = (this.element.querySelector('[name="testoLibero"]')?.value ?? "").trim();
    if (!testo && !this.stato.immagine) {
      ui.notifications.warn(game.i18n.localize("CPRX.CampoObbligatorio"));
      return;
    }

    if (numeri.length === 1) {
      if (!attorePerNumero(numeri[0])) {
        ui.notifications.warn(game.i18n.format("CPRX.NumeroInesistente", { numero: numeri[0] }));
        return;
      }
      this.stato.conversazione = numeri[0];
      this.stato.postaVista = null;
      return AgentMaster._onScriviLibero.call(this);
    }

    const modo = this.element.querySelector('[name="postaComeInvio"]')?.value;
    if (modo === "gruppo") return AgentMaster._onScriviGruppo.call(this);

    await AgentMaster._onScriviTutti.call(this);
    this.stato.postaVista = null;
    this.render();
  },

  _onPostaElenco() {
    this.stato.conversazione = null;
    this.stato.postaVista = null;
    this.stato.immagine = "";
    this._scorrimento = 0;
    this.render();
  },

  /** «Modifica»: nome e numero del PNG attivo. */
  _onIdentitaApri() {
    this.stato.identitaModulo = this.stato.identitaModulo === "modifica" ? null : "modifica";
    this.render();
  },

  /** I messaggi di un filo letti dalla console: spegne il pallino nell'elenco. */
  async _segnaFiloLetto(chiave) {
    if (!chiave) return;
    const master = identitaMaster();
    await scriviIdentitaMaster({ letti: { ...master.letti, [chiave]: adesso() } });
  },

  /* --- le chiamate del numero libero --- */

  async _onMasterRispondi() {
    const c = chiamataMaster();
    if (!c?.inArrivo) return;
    // Risponde il PNG che stanno chiamando, anche se non e' quello attivo.
    const master = identitaMaster(c.identita);
    await spedisciChiamata({
      idChiamata: c.idChiamata, stato: "risposta", membri: c.membri,
      da: master.numero, daMaster: true, daNome: master.nome,
      idGruppo: c.idGruppo, nomeGruppo: c.nomeGruppo
    });
    this.aggiorna();
  },

  /** Rifiuta, annulla o riaggancia: dipende da dove sta la chiamata. */
  async _onMasterRiaggancia() {
    const c = chiamataMaster();
    if (!c) return;
    const master = identitaMaster(c.identita);
    await spedisciChiamata({
      idChiamata: c.idChiamata,
      stato: c.mioStato === "squilla"
        ? (c.inArrivo ? "rifiuto" : "persa")
        : (c.uscente && !c.connesso ? "persa" : "chiusa"),
      membri: c.membri,
      da: master.numero, daMaster: true, daNome: master.nome,
      idGruppo: c.idGruppo, nomeGruppo: c.nomeGruppo,
      durata: durataDa(c.rispostaQuando)
    });
    this.aggiorna();
  },

  /** Il master chiama un giocatore dal numero libero. */
  async _onMasterChiama(event, target) {
    const master = identitaMaster();
    const numero = normalizzaNumero(target.dataset.numero ?? "");
    if (!master.numero || !numero) return;
    if (chiamataMaster()) {
      ui.notifications.warn(game.i18n.localize("CPRX.MasterGiaInLinea"));
      return;
    }
    if (!attorePerNumero(numero)) {
      ui.notifications.warn(game.i18n.format("CPRX.NumeroInesistente", { numero }));
      return;
    }
    await spedisciChiamata({
      idChiamata: foundry.utils.randomID(), stato: "squilla",
      membri: [master.numero, numero],
      da: master.numero, daMaster: true, daNome: master.nome
    });
    this.aggiorna();
  },

  /* --- la posta di ZPost dal numero libero --- */

  _onPostaModo(event, target) {
    this.stato.postaModo = target.dataset.modo === "mail" ? "mail" : "sms";
    this._scorrimento = 0;
    this.render();
  },

  async _onMailApri(event, target) {
    const id = target.dataset.id;
    this.stato.mailAperta = id;
    this.stato.mailScrivi = false;
    this.stato.mailA = null;
    const master = identitaMaster();
    if (id && !master.mailLette.includes(id)) {
      const vive = new Set(master.filo.filter(v => v.tipo === TIPO.EMAIL).map(v => v.idVoce));
      await scriviIdentitaMaster({ mailLette: [...master.mailLette.filter(x => vive.has(x)), id] });
    }
    this.render();
  },

  _onMailChiudi() {
    Object.assign(this.stato, { mailAperta: null, mailScrivi: false, mailA: null, mailOggetto: "" });
    this.render();
  },

  _onMailNuova() {
    Object.assign(this.stato, { mailAperta: null, mailScrivi: true, mailA: null, mailOggetto: "" });
    this.render();
  },

  _onMailRispondi() {
    const mail = identitaMaster().filo
      .find(v => v.tipo === TIPO.EMAIL && v.idVoce === this.stato.mailAperta);
    if (!mail) return;
    Object.assign(this.stato, {
      mailAperta: null, mailScrivi: true,
      mailA: { numero: mail.da, nome: attorePerNumero(mail.da)?.name || mail.daNome || mail.da },
      mailOggetto: oggettoRisposta(mail.oggetto)
    });
    this.render();
  },

  /**
   * Una mail a ognuno degli spuntati, come «Invia» dei messaggi: copie
   * separate, nessuno sa degli altri. La firma e' quella scritta nel campo
   * — «Arasaka · Risorse Umane», «Night City Trust» — ed e' quella che il
   * giocatore legge come mittente; rispondendo, la risposta torna comunque
   * al numero libero.
   */
  async _onMailInvia() {
    const master = identitaMaster();
    if (!master.numero) {
      ui.notifications.warn(game.i18n.localize("CPRX.IdentitaMancante"));
      return;
    }

    const leggi = (nome) => (this.element.querySelector(`[name="${nome}"]`)?.value ?? "").trim();
    const testo = leggi("mailTesto");
    const oggetto = leggi("mailOggetto");
    const firma = leggi("mailFirma") || master.nome;
    if (!testo) {
      ui.notifications.warn(game.i18n.localize("CPRX.CampoObbligatorio"));
      return;
    }
    this.stato.mailFirma = firma;

    const numeri = this.stato.mailA?.numero
      ? [normalizzaNumero(this.stato.mailA.numero)]
      : this._destinatariSpuntati();
    if (!numeri.length) {
      ui.notifications.warn(game.i18n.localize("CPRX.PostaNessunSpuntato"));
      return;
    }

    let mandate = 0;
    const spenti = [];
    for (const numero of numeri) {
      const destinatario = attorePerNumero(numero);
      if (!destinatario) { spenti.push(numero); continue; }
      await invia({
        tipo: TIPO.EMAIL,
        da: master.numero,
        a: numero,
        daNome: firma,
        daAttore: null,
        aAttore: destinatario,
        daMaster: true,
        anonimo: false,
        oggetto,
        testo
      });
      mandate += 1;
    }

    if (spenti.length) {
      ui.notifications.warn(game.i18n.format("CPRX.GruppoNumeriSpenti", { numeri: spenti.join(", ") }));
    }
    if (!mandate) return;
    ui.notifications.info(game.i18n.format("CPRX.MailMandate", { quante: mandate }));
    Object.assign(this.stato, { mailScrivi: false, mailA: null, mailOggetto: "" });
    this.render();
  },

  /** Come sul telefono: sparisce dalla console, la copia di chi la riceve resta. */
  async _onMailCancella(event, target) {
    const id = target.dataset.id;
    if (!id) return;
    const conferma = await AgentMaster._chiediConferma(
      game.i18n.localize("CPRX.ZpostCancella"),
      game.i18n.localize("CPRX.ZpostCancellaTesto"));
    if (!conferma) return;
    const master = identitaMaster();
    await scriviIdentitaMaster({
      filo: master.filo.filter(v => v.idVoce !== id),
      mailLette: master.mailLette.filter(x => x !== id)
    });
    if (this.stato.mailAperta === id) this.stato.mailAperta = null;
    this.render();
  },

  /** Chiude il filo aperto e torna al modulo per un messaggio nuovo. */
  /**
   * Cancella una conversazione del numero libero. Come sul telefono, sparisce
   * solo da qui: la copia sulla scheda dell'altro resta dov'e'. La chiave e'
   * un numero o `g:<id>` per un gruppo, la stessa forma di `stato.conversazione`.
   */
  async _onPostaCancella(event, target) {
    const chiave = target.dataset.chiave;
    if (!chiave) return;

    const conferma = await AgentMaster._chiediConferma(
      game.i18n.localize("CPRX.PostaCancella"),
      game.i18n.localize("CPRX.PostaCancellaTesto")
    );
    if (!conferma) return;

    const master = identitaMaster();
    const mio = normalizzaNumero(master.numero);
    const gruppo = eChiaveGruppo(chiave) ? idGruppoDa(chiave) : null;
    const numero = gruppo ? null : normalizzaNumero(chiave);

    const resta = master.filo.filter(voce => {
      // Cancellare una chat non si porta via la posta con quel numero: le
      // mail stanno nella scheda Mail, e si cancellano da li'.
      if (voce.tipo !== TIPO.SMS && voce.tipo !== TIPO.CHIAMATA) return true;
      if (gruppo) return voce.idGruppo !== gruppo;
      if (voce.idGruppo) return true;
      const altro = normalizzaNumero(voce.da) === mio ? voce.a : voce.da;
      return normalizzaNumero(altro) !== numero;
    });

    await scriviIdentitaMaster({ filo: resta });
    if (this.stato.conversazione === chiave) this.stato.conversazione = null;
    this.render();
  },

  _onPostaNuovo() {
    this.stato.conversazione = null;
    this.stato.postaVista = "nuovo";
    this.stato.immagine = "";
    this._scorrimento = 0;
    this.render();
  },

  async _onApriFilo(event, target) {
    // La chiave e' un numero, oppure `g:<id>` se il filo e' un gruppo.
    this.stato.conversazione = target.dataset.chiave ?? target.dataset.numero;
    this.stato.postaVista = null;
    this.stato.immagine = "";
    this.render();
    await AgentMaster._segnaFiloLetto(this.stato.conversazione);
  },

  /**
   * Manda un'immagine nel filo. Il selettore di file c'e' **solo qui**: il
   * master puo' gia' caricare file ovunque in Foundry, quindi non gli si
   * sta dando niente di nuovo. Dall'Agent di un giocatore non si carica
   * niente, e la regola del progetto resta in piedi dove conta.
   *
   * `FilePicker` e' dichiarata con `class` e vive nell'ambiente lessicale
   * globale: va referenziata nuda e protetta da `typeof`, perche'
   * `globalThis.FilePicker` restituisce `undefined`.
   */
  async _onMandaImmagine() {
    if (typeof FilePicker === "undefined") {
      ui.notifications.warn(game.i18n.localize("CPRX.ImmagineNonDisponibile"));
      return;
    }

    const scelta = await new Promise((risolvi) => {
      const selettore = new FilePicker({
        type: "image",
        callback: (percorso) => risolvi(percorso),
        close: () => risolvi(null)
      });
      selettore.render(true);
    });
    if (!scelta) return;

    this.stato.immagine = scelta;
    this.render();
  },

  _onTogliImmagine() {
    this.stato.immagine = "";
    this.render();
  },

  /**
   * Scrive dal numero libero. Non c'e' nessuna scheda dalla parte del
   * mittente: la busta parte con `daMaster`, e il postino ne archivia una
   * copia nell'impostazione di mondo oltre che sulla scheda di chi riceve.
   */
  async _onScriviLibero() {
    const master = identitaMaster();
    if (!master.numero) {
      ui.notifications.warn(game.i18n.localize("CPRX.IdentitaMancante"));
      return;
    }

    const testo = (this.element.querySelector('[name="testoLibero"]')?.value ?? "").trim();
    const immagine = this.stato.immagine ?? "";
    if (!testo && !immagine) return;

    // Se il filo aperto e' un gruppo, il tasto d'invio scrive li' dentro:
    // e' quello che ci si aspetta da una finestra di conversazione aperta.
    const aperto = this.stato.conversazione;
    if (eChiaveGruppo(aperto)) {
      if (!(await this._scriviAlGruppoAperto(aperto, testo, immagine))) return;
      this.stato.immagine = "";
      this.render();
      return;
    }

    // L'elenco del tavolo ha la precedenza; il campo libero serve a chi nel
    // tavolo non c'e'; il filo aperto e' l'ultimo ripiego.
    const numero = normalizzaNumero(
      this.element.querySelector('[name="destinatario"]')?.value
      || this.element.querySelector('[name="bersaglio"]')?.value
      || aperto
      || "");
    const destinatario = attorePerNumero(numero);
    if (!destinatario) {
      ui.notifications.warn(game.i18n.format("CPRX.NumeroInesistente", { numero: numero || "—" }));
      return;
    }

    await invia({
      tipo: TIPO.SMS,
      testo,
      immagine,
      da: master.numero,
      a: numero,
      daNome: master.nome,
      daAttore: null,
      aAttore: destinatario,
      daMaster: true,
      // Un numero senza scheda non ha una rubrica dove nascondersi.
      anonimo: false
    });

    this.stato.conversazione = numero;
    this.stato.immagine = "";
    this.render();
  },

  /**
   * La stessa riga a ognuno, in fili separati: nessuno dei destinatari sa
   * degli altri. E' l'opposto del gruppo, ed e' il motivo per cui sono due
   * tasti e non un'opzione dentro allo stesso.
   */
  async _onScriviTutti() {
    const master = identitaMaster();
    if (!master.numero) {
      ui.notifications.warn(game.i18n.localize("CPRX.IdentitaMancante"));
      return;
    }

    const testo = (this.element.querySelector('[name="testoLibero"]')?.value ?? "").trim();
    const immagine = this.stato.immagine ?? "";
    if (!testo && !immagine) return;

    const numeri = this._destinatariSpuntati();
    if (!numeri.length) {
      ui.notifications.warn(game.i18n.localize("CPRX.PostaNessunSpuntato"));
      return;
    }

    let mandati = 0;
    const spenti = [];

    for (const numero of numeri) {
      const destinatario = attorePerNumero(numero);
      if (!destinatario) { spenti.push(numero); continue; }

      await invia({
        tipo: TIPO.SMS,
        testo,
        immagine,
        da: master.numero,
        a: numero,
        daNome: master.nome,
        daAttore: null,
        aAttore: destinatario,
        daMaster: true,
        anonimo: false
      });
      mandati += 1;
    }

    if (spenti.length) {
      ui.notifications.warn(game.i18n.format("CPRX.GruppoNumeriSpenti",
        { numeri: spenti.join(", ") }));
    }
    if (mandati) {
      ui.notifications.info(game.i18n.format("CPRX.PostaMandatiSeparati", { quanti: mandati }));
    }

    this.stato.immagine = "";
    this.render();
  },

  /**
   * Un filo solo con dentro tutti, il master compreso: si vedono fra loro e
   * rispondono a tutti. Il gruppo nasce con la prima riga — non c'e' nessun
   * registro dei gruppi da creare prima.
   */
  async _onScriviGruppo() {
    const master = identitaMaster();
    if (!master.numero) {
      ui.notifications.warn(game.i18n.localize("CPRX.IdentitaMancante"));
      return;
    }

    const testo = (this.element.querySelector('[name="testoLibero"]')?.value ?? "").trim();
    const immagine = this.stato.immagine ?? "";
    if (!testo && !immagine) return;

    const numeri = this._destinatariSpuntati();
    if (numeri.length < 2) {
      ui.notifications.warn(game.i18n.localize("CPRX.GruppoPochiMembri"));
      return;
    }

    const nome = (this.element.querySelector('[name="gruppoNomeMaster"]')?.value ?? "").trim();
    const idGruppo = foundry.utils.randomID();
    const mio = normalizzaNumero(master.numero);

    const fatto = await spedisciAlGruppo({
      idGruppo,
      nomeGruppo: nome,
      membri: [mio, ...numeri],
      testo,
      immagine,
      da: mio,
      daNome: master.nome,
      daMaster: true
    });
    if (!fatto) return;

    this.stato.conversazione = chiaveGruppo(idGruppo);
    this.stato.postaVista = null;
    this.stato.gruppoNome = "";
    this.stato.immagine = "";
    this.render();
  },
};
