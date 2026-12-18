/**
 * Digital Gladiator, e l'Agent bruciato da un duello perso.
 *
 * Metodi della classe `Agent`: si montano sulla classe in
 * `finestra.js` con `mescola()`, quindi `this` e' la finestra come se
 * fossero scritti dentro. `azioni` sono i metodi statici (i gestori di
 * `data-action`), `metodi` quelli dell'istanza.
 */
import {
  APP_ACQUISTABILI, MODULO, TIPO, adesso, paga, trovaEddies
} from "../comune.js";
import {
  nomePerNumero, numeroDi
} from "../rete.js";
import {
  segnaMovimento
} from "../banca.js";
import {
  etichettaCoperta
} from "../copertura.js";
import {
  giornoDi, momento, oraMondo
} from "../ora.js";
import {
  annuncia, invia
} from "../traffico.js";
import {
  sfidaAperta
} from "../chiamate.js";
import {
  haAgentInterno
} from "../oggetto.js";
import {
  arenaBilancio, arenaStorico, gladiatoreDi, risolviDuello, schedaArena
} from "../arena.js";
import {
  appInstallate, appPossedute
} from "../dati.js";
import {
  Agent
} from "../finestra.js";

export const metodi = {

  _contestoDistrutto() {
    return {
      vistaDistrutto: true,
      appCorrente: "guasto",
      dock: null,
      prezzoAgent: game.settings.get(MODULO, "prezzoAgent"),
      eddies: trovaEddies(this.attore).valore,
      puoRiparare: game.user.isGM
        || (this.puoScrivere && (trovaEddies(this.attore).valore ?? 0) >= game.settings.get(MODULO, "prezzoAgent"))
    };
  },

  _contestoGladiator() {
    const sfida = sfidaAperta(this.attore);
    const glad = gladiatoreDi(this.attore);
    const bilancio = arenaBilancio(this.attore);

    // Candidati a gladiatore: gli attori che possiedo, meno me stesso — il
    // gladiatore e' una scheda a parte, non il personaggio che lo pilota.
    const candidati = game.actors
      .filter(a => a.isOwner && a.id !== this.attore.id)
      .map(a => ({ id: a.id, nome: a.name, scelto: a.id === glad?.id }))
      .sort((a, b) => a.nome.localeCompare(b.nome));

    return {
      vistaGladiator: true,
      // Tre passi: il tuo gladiatore, chi sfidi, come. Il secondo usa la
      // stessa scelta dalla rubrica dei soldi.
      glScegli: !glad || !!this.stato.glCambia,
      trasf: glad ? this._contestoTrasferimento("invia") : null,
      composto: this.stato.composto ?? "",
      posta: this.stato.posta ?? "",
      agentInterno: haAgentInterno(this.attore),

      /* --- la scheda del gladiatore --- */
      gladiatore: glad ? {
        id: glad.id,
        nome: glad.name,
        immagine: glad.img,
        ...schedaArena(glad),
        attore: undefined
      } : null,
      candidati,
      haCandidati: candidati.length > 0,

      /* --- classifica --- */
      bilancio,
      haStorico: bilancio.duelli > 0,
      storico: [...arenaStorico(this.attore)].reverse().slice(0, 6).map(v => ({
        ...v,
        etichettaModo: game.i18n.localize(
          v.modo === "amichevole" ? "CPRX.ArenaAmichevole" : "CPRX.ArenaClassificata"),
        quando: giornoDi(momento(v))
      })),

      sfida: sfida ? {
        ...sfida,
        nome: this._nomeAltro(sfida, sfida.inArrivo),
        amichevole: sfida.modo === "amichevole",
        etichettaModo: game.i18n.localize(
          sfida.modo === "amichevole" ? "CPRX.ArenaAmichevole" : "CPRX.ArenaClassificata")
      } : null
    };
  },

  /** Il nome dell'altro capo di una voce, coperto se ha nascosto il numero. */
  _nomeAltro(voce, inArrivo) {
    const numero = inArrivo ? voce.da : voce.a;
    if (this._coperto(numero, inArrivo && !!voce.anonimo)) return etichettaCoperta();
    return nomePerNumero(this.attore, numero) || (inArrivo ? voce.daNome : voce.aNome) || numero;
  },

  /** Una riga di classifica per parte, sulla scheda di ciascuno. */
  async _segnaArena(esito, amichevole) {
    const vinceMio = esito.vincitore === gladiatoreDi(this.attore);
    const voce = {
      id: foundry.utils.randomID(),
      quando: adesso(), mondo: oraMondo(),
      modo: amichevole ? "amichevole" : "classificata",
      avversario: (vinceMio ? esito.perdente : esito.vincitore).name,
      vinto: vinceMio,
      round: esito.round
    };

    const storia = [...arenaStorico(this.attore), voce].slice(-40);
    try {
      await this.attore.setFlag(MODULO, "arena", storia);
    } catch (errore) {
      console.warn("cprx-agent | classifica non scrivibile:", errore);
    }
  },
};

export const azioni = {

  /* ---------------------------------------------------------------- */
  /* Agent bruciato                                                    */
  /* ---------------------------------------------------------------- */

  async _onRiparaAgent() {
    const prezzo = game.settings.get(MODULO, "prezzoAgent");

    // Il GM rimette in piedi l'Agent gratis; il giocatore ne compra uno nuovo.
    if (!game.user.isGM) {
      if (!this.puoScrivere) return;

      const eddies = trovaEddies(this.attore);
      if (eddies.valore === null || eddies.valore < prezzo) {
        ui.notifications.warn(game.i18n.localize("CPRX.SoldiInsufficienti"));
        return;
      }

      const conferma = await Agent._chiediConferma(
        game.i18n.localize("CPRX.SostituisciAgent"),
        game.i18n.format("CPRX.SostituisciAgentTesto", { prezzo, residuo: eddies.valore - prezzo })
      );
      if (!conferma) return;

      const causale = game.i18n.localize("CPRX.SostituisciAgent");
      if (!(await paga(this.attore, prezzo, causale))) {
        ui.notifications.error(game.i18n.localize("CPRX.EddiesNonScrivibili"));
        return;
      }
      if (prezzo > 0) {
        await segnaMovimento(this.attore, {
          id: foundry.utils.randomID(),
          quando: adesso(), mondo: oraMondo(),
          importo: -prezzo,
          causale,
          controparte: game.i18n.localize("CPRX.AppNegozio")
        });
      }
    }

    await this.attore.unsetFlag(MODULO, "agentDistrutto");
    // Le App restano di proprieta': un Agent nuovo se le riscarica tutte.
    await this.attore.setFlag(MODULO, "appInstallate", appPossedute(this.attore));
    this._vai(null);
  },

  /* ---------------------------------------------------------------- */
  /* Digital Gladiator                                                 */
  /* ---------------------------------------------------------------- */

  async _onSfida(event, target) {
    const digitato = this.element.querySelector('[name="composto"]')?.value;
    const numero = target.dataset.numero || this.stato.bersaglio || digitato || this.stato.composto || "";
    if (!numero) {
      ui.notifications.warn(game.i18n.localize("CPRX.ArenaScegliChi"));
      return;
    }
    const rotta = await this._rotta(numero);
    if (!rotta) return;

    if (!appInstallate(rotta.attoreAltro).includes("gladiator")) {
      ui.notifications.warn(game.i18n.format("CPRX.AppMancanteAltrove", {
        nome: rotta.attoreAltro.name, app: APP_ACQUISTABILI.gladiator.nome
      }));
      return;
    }

    // Senza gladiatore non si scende in arena: il duello e' fra due Solitari
    // di Grado 4, non fra due Agent.
    if (!gladiatoreDi(this.attore)) {
      ui.notifications.warn(game.i18n.localize("CPRX.GladiatoreMancante"));
      return;
    }

    const amichevole = target.dataset.modo === "amichevole";
    const posta = amichevole
      ? (this.element.querySelector('[name="posta"]')?.value ?? "").trim()
      : "";

    await invia({
      tipo: TIPO.SFIDA,
      stato: "invito",
      idSfida: foundry.utils.randomID(),
      modo: amichevole ? "amichevole" : "classificata",
      posta,
      da: rotta.mio,
      a: rotta.altro,
      daAttore: this.attore,
      aAttore: rotta.attoreAltro
    });

    this.stato.composto = "";
    this.render();
  },

  /**
   * Il duello lo tira il client di chi accetta. Il perdente non viene toccato
   * da qui: il messaggio di esito porta il suo id, e sara' un suo proprietario
   * ad applicarsi le conseguenze.
   */
  async _onAccettaSfida() {
    const sfida = sfidaAperta(this.attore);
    if (!sfida?.inArrivo) return;

    const sfidante = game.actors.get(sfida.daAttore);
    if (!sfidante) {
      ui.notifications.warn(game.i18n.localize("CPRX.SfidanteSparito"));
      return;
    }

    const mio = gladiatoreDi(this.attore);
    if (!mio) {
      ui.notifications.warn(game.i18n.localize("CPRX.GladiatoreMancante"));
      return;
    }

    // In arena scendono i gladiatori, non i loro proprietari. Se lo
    // sfidante non ne ha piu' uno collegato, combatte lui.
    const suo = gladiatoreDi(sfidante) ?? sfidante;
    const amichevole = sfida.modo === "amichevole";

    const esito = await risolviDuello(suo, mio, {
      danno: game.settings.get(MODULO, "dannoArena") || "2d6"
    });

    // Il vincitore fra i gladiatori dice chi ha vinto fra i proprietari.
    const vinceSfidante = esito.vincitore === suo;
    const perdente = vinceSfidante ? this.attore : sfidante;

    // Un duello con conseguenze meccaniche e' un fatto del tavolo, non
    // corrispondenza privata: il risultato va in chiaro, in chat.
    await annuncia(this.attore, APP_ACQUISTABILI.gladiator.icona,
      `${APP_ACQUISTABILI.gladiator.nome} — ${game.i18n.localize(
        amichevole ? "CPRX.ArenaAmichevole" : "CPRX.ArenaClassificata")}`,
      [esito.riassunto, ...esito.resoconto].join("\n"));

    await this._segnaArena(esito, amichevole);

    if (amichevole) {
      // Un'amichevole non brucia niente. La posta resta un accordo fra i
      // due: la applica il master, l'App non muove soldi ne' oggetti.
      if (sfida.posta) {
        await annuncia(this.attore, APP_ACQUISTABILI.gladiator.icona,
          game.i18n.localize("CPRX.ArenaPosta"),
          game.i18n.format("CPRX.ArenaPostaTesto", {
            vincitore: (vinceSfidante ? sfidante : this.attore).name,
            posta: sfida.posta
          }));
      }
      this.render();
      return;
    }

    // Questa invece e' una busta di servizio: dice a chi ha perso di
    // bruciarsi l'Agent, e sparisce appena consegnata.
    await invia({
      tipo: TIPO.ESITO,
      idSfida: sfida.idSfida,
      perdente: perdente.id,
      da: sfida.a,
      a: sfida.da,
      daAttore: this.attore,
      aAttore: sfidante
    });
    this.render();
  },

  /** Collega la scheda del gladiatore, o la stacca scegliendo il vuoto. */
  async _onGladiatoreScegli() {
    if (!this.puoScrivere) return;
    const id = this.element.querySelector('[name="gladiatore"]')?.value ?? "";
    if (id) await this.attore.setFlag(MODULO, "gladiatore", id);
    else await this.attore.unsetFlag(MODULO, "gladiatore");
    this.stato = { ...this.stato, glCambia: false };
    this.render();
  },

  /** Arena, passo «il tuo gladiatore»: riapre la tendina per cambiarlo. */
  _onGladiatoreCambia() {
    this.stato = { ...this.stato, glCambia: !this.stato.glCambia };
    this.render();
  },

  /** La scheda vera si apre nel foglio del sistema, non qui dentro. */
  _onGladiatoreApri() {
    gladiatoreDi(this.attore)?.sheet?.render(true);
  },

  async _onRifiutaSfida() {
    const sfida = sfidaAperta(this.attore);
    if (!sfida) return;

    const altro = game.actors.get(sfida.inArrivo ? sfida.daAttore : sfida.aAttore);
    await invia({
      tipo: TIPO.SFIDA,
      stato: "rifiuto",
      idSfida: sfida.idSfida,
      da: numeroDi(this.attore),
      a: sfida.inArrivo ? sfida.da : sfida.a,
      daAttore: this.attore,
      aAttore: altro
    });
    this.render();
  },
};
