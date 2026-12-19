/**
 * Corp Link, il portale dipendenti.
 *
 * Metodi della classe `Agent`: si montano sulla classe in
 * `finestra.js` con `mescola()`, quindi `this` e' la finestra come se
 * fossero scritti dentro. `azioni` sono i metodi statici (i gestori di
 * `data-action`), `metodi` quelli dell'istanza.
 */
import {
  labelWhen
} from "../clock.js";
import {
  lodgings, labelHousing, statusHousing
} from "../housing.js";
import {
  AREAS_CORP, LEVEL_CORP_MAX, corpArchive, statusCorp
} from "../corp.js";
import {
  subscriberTrauma
} from "../blackchrome.js";

export const methods = {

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
  _contextCorp() {
    const corp = statusCorp(this.actor);
    const sheet = this.status.corpSheet ?? "board";

    // Senza badge non c'e' niente da mostrare, e non c'e' niente da fare:
    // il tasto per scegliere non esiste piu' nemmeno per il master, che la
    // Corporazione la assegna dalla console.
    if (!corp.choice) {
      return { viewCorp: true, corpWithoutBadge: true, eGm: game.user.isGm };
    }

    const sheets = [
      { key: "board", label: game.i18n.localize("CPRX.CorpBoard") },
      { key: "accesses", label: game.i18n.localize("CPRX.CorpAccesses") },
      { key: "gigs", label: game.i18n.localize("CPRX.CorpGigs") },
      { key: "benefit", label: game.i18n.localize("CPRX.CorpBenefit") }
    ].map(s => ({ ...s, active: s.key === sheet }));

    const mio = corp.key || "*";

    /* --- bacheca --- */
    const notices = corpArchive(mio, "notice").map(v => ({
      id: v.id,
      title: v.title || "—",
      text: v.text ?? "",
      tag: v.tag ?? "",
      when: labelWhen(v)
    }));

    /* --- accessi: le aree le scrive il master, il confronto lo fa il badge.
       Finche' non ne ha scritta nessuna valgono le cinque di serie: un'App
       che si apre vuota non dice cos'e'. --}} */
    const written = corpArchive(mio, "access");
    const areas = written.length ? written.map(v => ({
      key: v.id,
      name: v.title || "—",
      note: v.text ?? "",
      level: Math.max(1, Math.min(LEVEL_CORP_MAX, Number(v.level) || 1))
    })) : AREAS_CORP.map(a => ({
      key: a.key,
      name: game.i18n.localize(`CPRX.CorpArea_${a.key}`),
      note: game.i18n.localize(`CPRX.CorpArea_${a.key}_Note`),
      level: a.level
    }));

    const accesses = areas
      .slice()
      .sort((a, b) => a.level - b.level)
      .map(a => ({
        ...a,
        // Un badge sospeso non apre piu' niente: e' il senso di sospenderlo.
        open: corp.enabled && corp.level >= a.level
      }));

    /* --- incarichi: li mette il master, come gli avvisi --- */
    const gigs = corpArchive(mio, "gig").map(v => ({
      id: v.id,
      title: v.title || "—",
      text: v.text ?? "",
      tag: v.tag ?? "",
      amount: Number(v.amount) || 0
    }));

    /* --- benefit: si leggono da dove stanno gia' --- */
    const housing = statusHousing(this.actor);
    const benefit = [
      {
        key: "lodging",
        name: game.i18n.localize("CPRX.CorpBenefitLodging"),
        note: labelHousing(lodgings()[housing.lodging]),
        enabled: housing.corporate
      },
      {
        key: "medical",
        name: game.i18n.localize("CPRX.CorpBenefitMedical"),
        note: game.i18n.localize("CPRX.CorpBenefitMedicalNote"),
        enabled: subscriberTrauma(this.actor)
      },
      {
        key: "canteen",
        name: game.i18n.localize("CPRX.CorpBenefitCanteen"),
        note: game.i18n.localize("CPRX.CorpBenefitCanteenNote"),
        enabled: corp.enabled && corp.level >= 2
      },
      {
        key: "severance",
        name: game.i18n.localize("CPRX.CorpBenefitSeverance"),
        note: game.i18n.localize("CPRX.CorpBenefitSeveranceNote"),
        enabled: corp.enabled && corp.level >= 4
      }
    ];

    return {
      viewCorp: true,
      corpSetup: false,
      corp,
      // L'App si chiama come la Corporazione: sul telefono di un dipendente
      // Arasaka l'icona dice «Arasaka», non «Corp Link». Il nome del
      // prodotto resta in vetrina, dove sei tu a comprarlo.
      labelApp: corp.name,
      corpSheets: sheets,
      corpSheet: sheet,
      corpBoardOpen: sheet === "board",
      corpAccessesOpen: sheet === "accesses",
      corpGigsOpen: sheet === "gigs",
      corpBenefitOpen: sheet === "benefit",
      notices,
      haNotices: notices.length > 0,
      accesses,
      gigs,
      haGigs: gigs.length > 0,
      benefit,
      corpStatus: game.i18n.localize(corp.enabled ? "CPRX.CorpValid" : "CPRX.CorpSuspended"),
      corpHaSheet: !!corp.hq
    };
  },
};

export const actions = {

  /* --- Corp Link ----------------------------------------------------- */

  /**
   * L'unica cosa che si preme in Corp Link: cambiare linguetta. Non c'e'
   * nient'altro, ed e' voluto — la Corporazione e il livello del badge li
   * assegna il master dalla console, avvisi, accessi e incarichi li scrive
   * lui nell'archivio aziendale. Da un telefono non ti dai un badge di
   * Arasaka, come non ti metti nel casellario della polizia.
   */
  _onCorpSheet(event, target) {
    this.status.corpSheet = target.dataset.sheet;
    this._scroll = 0;
    this.render();
  },
};
