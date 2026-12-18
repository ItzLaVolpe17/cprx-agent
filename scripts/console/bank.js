/**
 * La linguetta Banca della console: pagamenti, richieste, canoni e tabelle della casa.
 *
 * Metodi della classe `AgentMaster`: si montano sulla classe in
 * `master.js` con `mescola()`, quindi `this` e' la finestra come se
 * fossero scritti dentro. `azioni` sono i metodi statici (i gestori di
 * `data-action`), `metodi` quelli dell'istanza.
 */
import {
  MODULO, TIPO, accredita, adesso, trovaEddies
} from "../common.js";
import {
  attorePerNumero, elencoGiocatori, normalizzaNumero, numeroDi
} from "../network.js";
import {
  identitaMaster, identitaMasterTutte
} from "../npcs.js";
import {
  chiudiRichiestaMaster, richiesteAlMaster, segnaMovimento
} from "../bank.js";
import {
  etichettaQuando, oraMondo
} from "../clock.js";
import {
  invia
} from "../traffic.js";
import {
  identita
} from "../character.js";
import {
  alloggi, casaExtra, etichettaCasa, scriviCasaExtra, statoCasa, vitti
} from "../housing.js";
import {
  riscuotiMese
} from "../month.js";
import {
  Agent
} from "../phone.js";
import {
  AgentMaster
} from "../console.js";
import {
  ridisegnaTutte
} from "../agent.js";

export const metodi = {

  /** La banca del master: paga o addebita chiunque sia in rubrica. */
  _contestoBanca() {
    const giocatori = elencoGiocatori();
    const spese = giocatori.map(a => statoCasa(a));
    const tabAlloggi = alloggi();
    const tabVitti = vitti();

    return {
      vistaMasterBanca: true,
      richieste: richiesteAlMaster().map(v => {
        const chi = game.actors.get(v.daAttore) ?? attorePerNumero(v.da);
        return {
          id: v.idVoce,
          nome: chi ? identita(chi).handle : (v.daNome || v.da),
          // A quale PNG l'hanno chiesta: con un PNG solo non serve dirlo.
          png: identitaMasterTutte().length > 1
            ? (identitaMaster(v._identita).nome || identitaMaster(v._identita).numero)
            : "",
          importo: Math.floor(Number(v.richiesta.importo)),
          causale: v.richiesta.causale || game.i18n.localize("CPRX.BancaSenzaCausale"),
          quando: etichettaQuando(v),
          pagabile: !!chi
        };
      }),
      giocatori: giocatori.map((a, i) => {
        const eddies = trovaEddies(a);
        return {
          id: a.id,
          nome: identita(a).handle,
          numero: numeroDi(a) || "—",
          eddies: eddies.valore === null ? "—" : eddies.valore,
          eddiesNoti: eddies.valore !== null,
          mensile: spese[i].totale,
          // Dove vive e quanto costa, in una riga che si legge a riga chiusa.
          casaRiga: spese[i].corporativo
            ? `${etichettaCasa(tabAlloggi[spese[i].alloggio])} · ${game.i18n.localize("CPRX.ConsoleCasaPagata")}`
            : `${etichettaCasa(tabAlloggi[spese[i].alloggio])} · ${spese[i].totale} eb/${game.i18n.localize("CPRX.ConsoleMese")}`,
          corporativo: spese[i].corporativo,
          alloggi: Object.entries(tabAlloggi).map(([chiave, def]) => ({
            chiave, nome: etichettaCasa(def), costo: def.canone,
            scelto: chiave === spese[i].alloggio
          })),
          vitti: Object.entries(tabVitti).map(([chiave, def]) => ({
            chiave, nome: etichettaCasa(def), costo: def.costo,
            scelto: chiave === spese[i].vitto
          })),
          aperta: this.stato.contiAperti?.has(a.id) ?? false,
          arretrati: spese[i].arretrati
        };
      }),
      // Il canone di tutti insieme: e' il numero che serve per decidere se
      // far scattare il mese.
      canoneTavolo: spese.reduce((t, s) => t + s.totale, 0),
      vuoto: giocatori.length === 0,
      mesiAuto: game.settings.get(MODULO, "mesiAuto") !== false,
      ...this._contestoTabelleCasa()
    };
  },

  /**
   * Alloggi e vitto: le righe del manuale col canone modificabile, piu' le
   * voci homebrew. Sta nella Banca perche' e' li' che si riscuote il mese.
   *
   * Il canone di serie resta scritto accanto a quello in vigore: chi cambia
   * un prezzo deve poter vedere da cosa e' partito, e rimetterlo a posto.
   */
  _contestoTabelleCasa() {
    const riga = (chiave, def, costo) => {
      const cambiato = def.base !== undefined && def.base !== costo;
      return {
        chiave,
        nome: etichettaCasa(def),
        costo,
        base: def.base ?? null,
        cambiato,
        homebrew: !!def.homebrew,
        // Il tasto toglie una voce homebrew o rimette il prezzo di serie:
        // su una riga del manuale mai toccata non c'e' niente da fare.
        rimovibile: !!def.homebrew || cambiato
      };
    };

    return {
      casaGruppi: [
        {
          chiave: "alloggi",
          titolo: game.i18n.localize("CPRX.CasaAlloggio"),
          segnaposto: game.i18n.localize("CPRX.CasaNuovoAlloggio"),
          voci: Object.entries(alloggi()).map(([c, d]) => riga(c, d, d.canone))
        },
        {
          chiave: "vitti",
          titolo: game.i18n.localize("CPRX.CasaVitto"),
          segnaposto: game.i18n.localize("CPRX.CasaNuovoVitto"),
          voci: Object.entries(vitti()).map(([c, d]) => riga(c, d, d.costo))
        }
      ]
    };
  },
};

export const azioni = {

  /**
   * Fa scattare il mese a mano. Il conto sta in `riscuotiMese()`, che ha
   * due chiamanti: questo tasto e il calendario. Il tasto resta anche col
   * canone automatico acceso — un mese si puo' sempre voler far pagare
   * fuori tempo.
   */
  async _onRiscuotiMese() {
    const conferma = await AgentMaster._chiediConferma(
      game.i18n.localize("CPRX.CasaRiscuoti"),
      game.i18n.localize("CPRX.CasaRiscuotiTesto")
    );
    if (!conferma) return;

    const esito = await riscuotiMese();
    ui.notifications.info(game.i18n.format("CPRX.CasaRiscosso", esito));
    this.render();
  },

  /** Azzera gli arretrati di uno: ha saldato, o il master ha condonato. */
  async _onCondona(event, target) {
    const attore = game.actors.get(target.dataset.id);
    if (!attore) return;

    const attuale = attore.getFlag(MODULO, "casa") ?? {};
    await attore.setFlag(MODULO, "casa", { ...attuale, arretrati: 0 });
    Agent.istanze.get(attore.id)?.aggiorna();
    this.render();
  },

  /* --- alloggi e vitto: manuale e homebrew --- */

  /**
   * Cambia il prezzo di una riga. Per una voce del manuale scrive uno
   * scostamento in `canoni` — la tabella in codice non si tocca, cosi'
   * rimettere il prezzo di serie e' togliere una chiave; per una homebrew
   * riscrive nome e costo.
   */
  async _onCasaSalvaVoce(event, target) {
    const chiave = target.dataset.chiave;
    const elenco = target.dataset.elenco === "vitti" ? "vitti" : "alloggi";
    const riga = target.closest("[data-riga]");
    if (!chiave || !riga) return;

    const costo = Math.max(0, Math.floor(Number(riga.querySelector('[name="costo"]')?.value)));
    if (!Number.isFinite(costo)) {
      ui.notifications.warn(game.i18n.localize("CPRX.BancaImportoNonValido"));
      return;
    }

    const dati = casaExtra();
    const homebrew = dati[elenco].find(v => v.chiave === chiave);

    if (homebrew) {
      const nome = (riga.querySelector('[name="nome"]')?.value ?? "").trim();
      homebrew.nome = nome || homebrew.nome;
      homebrew[elenco === "vitti" ? "costo" : "canone"] = costo;
      await scriviCasaExtra({ [elenco]: dati[elenco] });
    } else {
      await scriviCasaExtra({ canoni: { ...dati.canoni, [chiave]: costo } });
    }

    ridisegnaTutte();
  },

  async _onCasaEliminaVoce(event, target) {
    const chiave = target.dataset.chiave;
    const elenco = target.dataset.elenco === "vitti" ? "vitti" : "alloggi";
    const dati = casaExtra();

    // Una voce del manuale non si cancella: si rimette il prezzo di serie.
    if (dati[elenco].some(v => v.chiave === chiave)) {
      await scriviCasaExtra({ [elenco]: dati[elenco].filter(v => v.chiave !== chiave) });
    } else {
      const canoni = { ...dati.canoni };
      delete canoni[chiave];
      await scriviCasaExtra({ canoni });
    }

    ridisegnaTutte();
  },

  async _onCasaAggiungi(event, target) {
    const elenco = target.dataset.elenco === "vitti" ? "vitti" : "alloggi";
    const riga = target.closest("[data-riga]");
    const nome = (riga?.querySelector('[name="nomeNuovo"]')?.value ?? "").trim();
    const costo = Math.max(0, Math.floor(Number(riga?.querySelector('[name="costoNuovo"]')?.value) || 0));

    if (!nome) {
      ui.notifications.warn(game.i18n.localize("CPRX.CasaSenzaNome"));
      return;
    }

    const dati = casaExtra();
    await scriviCasaExtra({
      [elenco]: [...dati[elenco], {
        chiave: `x-${foundry.utils.randomID(8)}`,
        nome,
        [elenco === "vitti" ? "costo" : "canone"]: costo
      }]
    });

    ridisegnaTutte();
  },

  /**
   * Il master accredita o addebita direttamente: possiede ogni scheda,
   * quindi non serve nessuna busta — scrive e basta, e segna il registro.
   */
  async _onPaga(event, target) {
    const attore = game.actors.get(target.dataset.id);
    if (!attore) return;

    const riga = target.closest("[data-riga]");
    const importo = Math.floor(Number(riga?.querySelector('[name="importo"]')?.value ?? 0));
    const causale = (riga?.querySelector('[name="causale"]')?.value ?? "").trim();
    const segno = target.dataset.segno === "meno" ? -1 : 1;

    if (!Number.isFinite(importo) || importo <= 0) {
      ui.notifications.warn(game.i18n.localize("CPRX.BancaImportoNonValido"));
      return;
    }

    if (!(await accredita(attore, segno * importo, causale))) {
      ui.notifications.warn(game.i18n.localize("CPRX.BancaNonApplicabile"));
      return;
    }

    await segnaMovimento(attore, {
      id: foundry.utils.randomID(),
      quando: adesso(), mondo: oraMondo(),
      importo: segno * importo,
      causale,
      controparte: game.i18n.localize("CPRX.BancaFixer")
    });

    ui.notifications.info(game.i18n.format("CPRX.BancaFatto", {
      quanto: segno * importo, nome: attore.name
    }));

    Agent.istanze.get(attore.id)?.aggiorna();
    this.render();
  },

  /**
   * «Paga» su una richiesta arrivata al numero libero. Il numero libero
   * non ha soldi suoi: il master accredita chi ha chiesto, scrive la riga
   * nel suo registro e gli risponde nel filo, cosi' il giocatore sa che e'
   * arrivato e da chi.
   */
  async _onRichiestaPaga(event, target) {
    const voce = richiesteAlMaster().find(v => v.idVoce === target.dataset.richiesta);
    if (!voce) return;
    const attore = game.actors.get(voce.daAttore) ?? attorePerNumero(voce.da);
    const quanto = Math.floor(Number(voce.richiesta.importo));
    if (!attore || !(quanto > 0)) return;

    // Paga e risponde il PNG a cui l'hanno chiesta, non quello attivo.
    const master = identitaMaster(voce._identita);
    const causale = voce.richiesta.causale || game.i18n.localize("CPRX.BancaSenzaCausale");
    if (!(await accredita(attore, quanto, causale))) {
      ui.notifications.warn(game.i18n.localize("CPRX.BancaNonApplicabile"));
      return;
    }
    await segnaMovimento(attore, {
      id: foundry.utils.randomID(),
      quando: adesso(), mondo: oraMondo(),
      importo: quanto,
      causale,
      controparte: master.nome || game.i18n.localize("CPRX.BancaFixer")
    });
    await chiudiRichiestaMaster(voce.idVoce, master.id);

    if (master.numero) {
      await invia({
        tipo: TIPO.SMS,
        testo: game.i18n.format("CPRX.RichiestaPagataTesto", { quanto, causale }),
        da: master.numero,
        a: normalizzaNumero(voce.da),
        daNome: master.nome,
        daAttore: null,
        aAttore: attore,
        daMaster: true,
        anonimo: false
      });
    }

    ui.notifications.info(game.i18n.format("CPRX.BancaFatto", { quanto, nome: attore.name }));
    Agent.istanze.get(attore.id)?.aggiorna();
    this.render();
  },

  /** «Rifiuta»: la richiesta si chiude e non si muove niente. */
  async _onRichiestaRifiuta(event, target) {
    const voce = richiesteAlMaster().find(v => v.idVoce === target.dataset.richiesta);
    if (voce) await chiudiRichiestaMaster(voce.idVoce, voce._identita);
    this.render();
  },
};
