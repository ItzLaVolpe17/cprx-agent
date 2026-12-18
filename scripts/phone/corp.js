/**
 * Corp Link, il portale dipendenti.
 *
 * Metodi della classe `Agent`: si montano sulla classe in
 * `finestra.js` con `mescola()`, quindi `this` e' la finestra come se
 * fossero scritti dentro. `azioni` sono i metodi statici (i gestori di
 * `data-action`), `metodi` quelli dell'istanza.
 */
import {
  etichettaQuando
} from "../clock.js";
import {
  alloggi, etichettaCasa, statoCasa
} from "../housing.js";
import {
  AREE_CORP, LIVELLO_CORP_MASSIMO, corpArchivio, statoCorp
} from "../corp.js";
import {
  abbonatoTrauma
} from "../blackchrome.js";

export const metodi = {

  /**
   * Corp Link: il portale dipendenti. Il badge, cosa ti fa aprire, cosa
   * l'azienda ti manda a dire e cosa ti passa.
   *
   * **Qui dentro non si scrive niente.** Non c'e' un tasto: la Corporazione
   * e il livello del badge li assegna il master dalla console, e avvisi,
   * accessi e incarichi stanno nell'archivio aziendale, che e'
   * un'impostazione di mondo. E' la stessa regola dell'NCPD — da un telefono
   * non ti dai un badge di Arasaka, come non ti metti nel casellario della
   * polizia.
   *
   * L'unica linguetta che non legge l'archivio e' quella dei benefit: quelli
   * si ricavano da dove stanno gia' — casa corporativa, abbonamento Trauma
   * Team, livello del badge — e una lista scritta a mano sarebbe stata una
   * seconda verita'.
   */
  _contestoCorp() {
    const corp = statoCorp(this.attore);
    const scheda = this.stato.corpScheda ?? "bacheca";

    // Senza badge non c'e' niente da mostrare, e non c'e' niente da fare:
    // il tasto per scegliere non esiste piu' nemmeno per il master, che la
    // Corporazione la assegna dalla console.
    if (!corp.scelta) {
      return { vistaCorp: true, corpSenzaBadge: true, eGm: game.user.isGM };
    }

    const schede = [
      { chiave: "bacheca", etichetta: game.i18n.localize("CPRX.CorpBacheca") },
      { chiave: "accessi", etichetta: game.i18n.localize("CPRX.CorpAccessi") },
      { chiave: "incarichi", etichetta: game.i18n.localize("CPRX.CorpIncarichi") },
      { chiave: "benefit", etichetta: game.i18n.localize("CPRX.CorpBenefit") }
    ].map(s => ({ ...s, attiva: s.chiave === scheda }));

    const mio = corp.chiave || "*";

    /* --- bacheca --- */
    const avvisi = corpArchivio(mio, "avviso").map(v => ({
      id: v.id,
      titolo: v.titolo || "—",
      testo: v.testo ?? "",
      tag: v.tag ?? "",
      quando: etichettaQuando(v)
    }));

    /* --- accessi: le aree le scrive il master, il confronto lo fa il badge.
       Finche' non ne ha scritta nessuna valgono le cinque di serie: un'App
       che si apre vuota non dice cos'e'. --}} */
    const scritti = corpArchivio(mio, "accesso");
    const aree = scritti.length ? scritti.map(v => ({
      chiave: v.id,
      nome: v.titolo || "—",
      nota: v.testo ?? "",
      livello: Math.max(1, Math.min(LIVELLO_CORP_MASSIMO, Number(v.livello) || 1))
    })) : AREE_CORP.map(a => ({
      chiave: a.chiave,
      nome: game.i18n.localize(`CPRX.CorpArea_${a.chiave}`),
      nota: game.i18n.localize(`CPRX.CorpArea_${a.chiave}_Nota`),
      livello: a.livello
    }));

    const accessi = aree
      .slice()
      .sort((a, b) => a.livello - b.livello)
      .map(a => ({
        ...a,
        // Un badge sospeso non apre piu' niente: e' il senso di sospenderlo.
        aperto: corp.attivo && corp.livello >= a.livello
      }));

    /* --- incarichi: li mette il master, come gli avvisi --- */
    const incarichi = corpArchivio(mio, "incarico").map(v => ({
      id: v.id,
      titolo: v.titolo || "—",
      testo: v.testo ?? "",
      tag: v.tag ?? "",
      importo: Number(v.importo) || 0
    }));

    /* --- benefit: si leggono da dove stanno gia' --- */
    const casa = statoCasa(this.attore);
    const benefit = [
      {
        chiave: "alloggio",
        nome: game.i18n.localize("CPRX.CorpBenefitAlloggio"),
        nota: etichettaCasa(alloggi()[casa.alloggio]),
        attivo: casa.corporativo
      },
      {
        chiave: "medica",
        nome: game.i18n.localize("CPRX.CorpBenefitMedica"),
        nota: game.i18n.localize("CPRX.CorpBenefitMedicaNota"),
        attivo: abbonatoTrauma(this.attore)
      },
      {
        chiave: "mensa",
        nome: game.i18n.localize("CPRX.CorpBenefitMensa"),
        nota: game.i18n.localize("CPRX.CorpBenefitMensaNota"),
        attivo: corp.attivo && corp.livello >= 2
      },
      {
        chiave: "buonuscita",
        nome: game.i18n.localize("CPRX.CorpBenefitBuonuscita"),
        nota: game.i18n.localize("CPRX.CorpBenefitBuonuscitaNota"),
        attivo: corp.attivo && corp.livello >= 4
      }
    ];

    return {
      vistaCorp: true,
      corpSetup: false,
      corp,
      // L'App si chiama come la Corporazione: sul telefono di un dipendente
      // Arasaka l'icona dice «Arasaka», non «Corp Link». Il nome del
      // prodotto resta in vetrina, dove sei tu a comprarlo.
      etichettaApp: corp.nome,
      corpSchede: schede,
      corpScheda: scheda,
      corpBachecaAperta: scheda === "bacheca",
      corpAccessiAperta: scheda === "accessi",
      corpIncarichiAperta: scheda === "incarichi",
      corpBenefitAperta: scheda === "benefit",
      avvisi,
      haAvvisi: avvisi.length > 0,
      accessi,
      incarichi,
      haIncarichi: incarichi.length > 0,
      benefit,
      corpStato: game.i18n.localize(corp.attivo ? "CPRX.CorpValido" : "CPRX.CorpSospeso"),
      corpHaScheda: !!corp.qg
    };
  },
};

export const azioni = {

  /* --- Corp Link ----------------------------------------------------- */

  /**
   * L'unica cosa che si preme in Corp Link: cambiare linguetta. Non c'e'
   * nient'altro, ed e' voluto — la Corporazione e il livello del badge li
   * assegna il master dalla console, avvisi, accessi e incarichi li scrive
   * lui nell'archivio aziendale. Da un telefono non ti dai un badge di
   * Arasaka, come non ti metti nel casellario della polizia.
   */
  _onCorpScheda(event, target) {
    this.stato.corpScheda = target.dataset.scheda;
    this._scorrimento = 0;
    this.render();
  },
};
