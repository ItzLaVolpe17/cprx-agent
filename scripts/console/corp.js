/**
 * Corp Link: archivio aziendale, badge, installazione.
 *
 * Metodi della classe `AgentMaster`: si montano sulla classe in
 * `master.js` con `mescola()`, quindi `this` e' la finestra come se
 * fossero scritti dentro. `azioni` sono i metodi statici (i gestori di
 * `data-action`), `metodi` quelli dell'istanza.
 */
import {
  MODULO, adesso
} from "../common.js";
import {
  elencoGiocatori
} from "../network.js";
import {
  etichettaQuando, oraMondo
} from "../clock.js";
import {
  identita
} from "../character.js";
import {
  COLORI_CORP, CORPORAZIONI, CORP_TIPI, LIVELLO_CORP_MASSIMO, corpArchivio,
  scriviCorpArchivio, statoCorp
} from "../corp.js";
import {
  appInstallate, appPossedute
} from "../data.js";
import {
  Agent
} from "../phone.js";

export const metodi = {

  /**
   * L'archivio aziendale e i badge del tavolo. **Corp Link si governa tutta
   * da qui**: nell'App non c'e' un solo tasto di scrittura.
   *
   * Terzo archivio condiviso dopo il casellario NCPD e il Database Urbano, e
   * per la stessa ragione: un avviso di Arasaka non e' di nessun
   * personaggio. Ci scrive solo il master — un giocatore che chiamasse
   * `scriviCorpArchivio()` fallirebbe in silenzio.
   *
   * Tre generi in un archivio solo: avvisi in bacheca, aree con la loro
   * soglia di livello, incarichi con la loro paga. Tenerli in tre
   * impostazioni voleva dire tre volte lo stesso codice.
   *
   * Sotto, chi ha un badge — e li' si assegna: Corporazione, livello,
   * sospensione. Un giocatore non si assume in Arasaka da solo.
   */
  _contestoCorp() {
    const voci = corpArchivio();
    const aperta = this.stato.fascicolo
      ? (this.stato.fascicolo === "nuovo" ? {} : voci.find(v => v.id === this.stato.fascicolo) ?? {})
      : null;

    const nomeCorp = (chiave) =>
      chiave === "*" ? game.i18n.localize("CPRX.CorpTutte")
        : (CORPORAZIONI[chiave]?.nome ?? chiave);

    // L'elenco delle Corporazioni serve due volte — nel modulo dell'archivio
    // e su ogni riga di badge — e in tutte e due i casi con la voce vuota in
    // cima: li' vuol dire «nessuna», qui «a tutte».
    const elencoCorp = (scelta, primo) => [
      primo,
      ...Object.entries(CORPORAZIONI).map(([chiave, def]) => ({
        chiave, nome: def.nome, scelta: chiave === scelta
      }))
    ];

    const badge = [];
    for (const attore of elencoGiocatori()) {
      const corp = statoCorp(attore);
      badge.push({
        attore: attore.id,
        nome: identita(attore).handle,
        corp: corp.scelta ? corp.nome : "",
        haCorp: corp.scelta,
        numero: corp.badge,
        attivo: corp.attivo,
        // Chi ha l'App installata: senza, il badge non lo vede nessuno.
        haApp: appInstallate(attore).includes("corp"),
        corporazioni: elencoCorp(corp.chiave, {
          chiave: "",
          nome: game.i18n.localize("CPRX.CorpNessuna"),
          scelta: !corp.scelta || corp.homebrew
        }),
        nomeLibero: corp.homebrew ? corp.nome : "",
        livelli: Array.from({ length: LIVELLO_CORP_MASSIMO }, (_, i) => ({
          valore: i + 1,
          scelto: corp.scelta && i + 1 === corp.livello
        }))
      });
    }

    return {
      vistaMasterCorp: true,
      vuoto: voci.length === 0,
      voci: voci.map(v => ({
        id: v.id,
        titolo: v.titolo || "—",
        riga: [game.i18n.localize(CORP_TIPI[v.tipo ?? "avviso"]?.etichetta ?? "CPRX.CorpBacheca"),
               nomeCorp(v.corp), v.tag, etichettaQuando(v)].filter(Boolean).join(" · ")
      })),
      badge,
      haBadge: badge.length > 0,
      scheda: aperta ? {
        nuova: this.stato.fascicolo === "nuovo",
        id: aperta.id ?? "",
        titolo: aperta.titolo ?? "",
        testo: aperta.testo ?? "",
        tag: aperta.tag ?? "",
        livello: Number(aperta.livello) || 1,
        importo: Number(aperta.importo) || 0,
        tipi: Object.entries(CORP_TIPI).map(([chiave, def]) => ({
          chiave,
          etichetta: game.i18n.localize(def.etichetta),
          scelto: chiave === (aperta.tipo ?? "avviso")
        })),
        // «Tutte» in cima: un avviso che riguarda chiunque abbia un badge e'
        // il caso piu' frequente, non un'eccezione.
        corporazioni: elencoCorp(aperta.corp, {
          chiave: "*",
          nome: game.i18n.localize("CPRX.CorpTutte"),
          scelta: (aperta.corp ?? "*") === "*"
        })
      } : null
    };
  },
};

export const azioni = {

  /* --- Corp Link: archivio aziendale e badge --- */

  async _onCorpAvvisoSalva() {
    const leggi = (nome) => (this.element.querySelector(`[name="${nome}"]`)?.value ?? "").trim();
    const titolo = leggi("corpTitolo");
    if (!titolo) {
      ui.notifications.warn(game.i18n.localize("CPRX.CampoObbligatorio"));
      return;
    }

    const tipo = CORP_TIPI[leggi("corpTipo")] ? leggi("corpTipo") : "avviso";
    const dati = {
      tipo,
      titolo,
      testo: leggi("corpTesto"),
      tag: leggi("corpTag"),
      corp: leggi("corpDestinataria") || "*",
      // Un accesso porta la soglia, un incarico la paga: le due chiavi
      // restano sulla voce anche quando non le legge nessuno, e costano
      // meno di tre archivi da tenere allineati.
      livello: Math.max(1, Math.min(LIVELLO_CORP_MASSIMO, Number(leggi("corpLivelloArea")) || 1)),
      importo: Math.max(0, Math.floor(Number(leggi("corpImporto")) || 0))
    };

    const voci = corpArchivio();
    if (this.stato.fascicolo === "nuovo") {
      voci.push({ id: foundry.utils.randomID(), quando: adesso(), mondo: oraMondo(), ...dati });
    } else {
      const indice = voci.findIndex(v => v.id === this.stato.fascicolo);
      if (indice >= 0) voci[indice] = { ...voci[indice], ...dati };
    }

    await scriviCorpArchivio(voci);
    this.stato.fascicolo = null;
    this.render();
  },

  async _onCorpAvvisoElimina(event, target) {
    const id = target.dataset.id;
    await scriviCorpArchivio(corpArchivio().filter(v => v.id !== id));
    if (this.stato.fascicolo === id) this.stato.fascicolo = null;
    this.render();
  },


  /**
   * Assegna il badge: Corporazione e livello. Il master possiede ogni
   * scheda, quindi scrive diretto — nessuna busta, come per l'accredito
   * della banca.
   *
   * Il nome scritto a mano vince sull'elenco: se hai preso la penna, e'
   * quello che volevi. Con l'elenco su «nessuna» e il campo vuoto il badge
   * si toglie del tutto.
   */
  async _onCorpAssegna(event, target) {
    const attore = game.actors.get(target.dataset.attore);
    if (!attore) return;

    const riga = target.closest("[data-riga]") ?? this.element;
    const leggi = (nome) => (riga.querySelector(`[name="${nome}"]`)?.value ?? "").trim();

    const chiave = CORPORAZIONI[leggi("corpQuale")] ? leggi("corpQuale") : "";
    const nome = leggi("corpNomeLibero");
    const attuale = attore.getFlag(MODULO, "corp") ?? {};

    await attore.setFlag(MODULO, "corp", {
      ...attuale,
      chiave: nome ? "" : chiave,
      nome: nome || "",
      colore: nome ? (attuale.colore || COLORI_CORP[0]) : "",
      livello: Math.max(1, Math.min(LIVELLO_CORP_MASSIMO, Number(leggi("corpLivelloBadge")) || 2))
    });

    Agent.istanze.get(attore.id)?.aggiorna();
    this.render();
  },

  /**
   * Sospende o riattiva un badge. Un badge sospeso non apre piu' niente: e'
   * il senso di sospenderlo, e lo fa l'azienda — che al tavolo e' il master.
   */
  async _onCorpSospendi(event, target) {
    const attore = game.actors.get(target.dataset.attore);
    if (!attore) return;

    const attuale = attore.getFlag(MODULO, "corp") ?? {};
    await attore.setFlag(MODULO, "corp", { ...attuale, attivo: attuale.attivo === false });
    Agent.istanze.get(attore.id)?.aggiorna();
    this.render();
  },

  /**
   * Installa o toglie Corp Link sull'Agent di qualcuno. E' l'App che mette
   * il datore di lavoro, quindi il tasto sta qui e non nello Store del
   * giocatore. Resta comprata per sempre, come tutte: toglierla e' toglierla
   * dalla schermata.
   */
  async _onCorpApp(event, target) {
    const attore = game.actors.get(target.dataset.attore);
    if (!attore) return;

    const installate = appInstallate(attore);
    const ce = installate.includes("corp");

    if (ce) {
      await attore.setFlag(MODULO, "appInstallate", installate.filter(c => c !== "corp"));
    } else {
      await attore.setFlag(MODULO, "appPossedute",
        [...new Set([...appPossedute(attore), "corp"])]);
      await attore.setFlag(MODULO, "appInstallate", [...installate, "corp"]);
    }

    Agent.istanze.get(attore.id)?.aggiorna();
    this.render();
  },
};
