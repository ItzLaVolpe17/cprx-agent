/**
 * Trauma Team MedScan.
 *
 * Metodi della classe `Agent`: si montano sulla classe in
 * `finestra.js` con `mescola()`, quindi `this` e' la finestra come se
 * fossero scritti dentro. `azioni` sono i metodi statici (i gestori di
 * `data-action`), `metodi` quelli dell'istanza.
 */
import {
  APP_ACQUISTABILI, TIPO, adesso, paga, trovaEddies
} from "../comune.js";
import {
  attorePerNumero, normalizzaNumero, numeroDi
} from "../rete.js";
import {
  segnaMovimento
} from "../banca.js";
import {
  oraMondo
} from "../ora.js";
import {
  invia
} from "../traffico.js";
import {
  MEDSCAN_LIVELLI, abbonatoTrauma, statoMedscan
} from "../blackchrome.js";
import {
  Agent
} from "../finestra.js";

export const metodi = {

  _contestoMedscan() {
    const stato = statoMedscan(this.attore);
    const eddies = trovaEddies(this.attore);
    const abbonato = abbonatoTrauma(this.attore);
    const def = stato ? MEDSCAN_LIVELLI[stato.livello] : null;

    // Due passi: cosa ti serve, per chi. Il secondo compare solo dopo il
    // primo, e il tasto in fondo dice tutta la frase. Prima c'era un campo
    // «per quale Agent» sopra il listino, e un tasto «Collega» su ogni
    // voce: non si capiva che il campo andava riempito prima.
    const scelta = MEDSCAN_LIVELLI[this.stato.medLivello] ? this.stato.medLivello : "";
    const perAltro = this.stato.medPer === "altro";
    const trasf = perAltro ? this._contestoTrasferimento("invia") : null;
    const defScelta = scelta ? MEDSCAN_LIVELLI[scelta] : null;
    const prezzoScelta = defScelta ? (abbonato ? 0 : defScelta.prezzo) : 0;
    const perChi = perAltro ? (trasf?.scelto?.nome ?? "") : "";

    return {
      vistaMedscan: true,
      composto: this.stato.composto ?? "",
      eddies: eddies.valore,
      eddiesNoti: eddies.valore !== null,
      abbonato,
      livelli: Object.entries(MEDSCAN_LIVELLI).map(([chiave, l]) => ({
        chiave,
        etichetta: game.i18n.localize(l.etichetta),
        usi: game.i18n.localize(l.usi),
        prezzo: abbonato ? 0 : l.prezzo,
        bonus: l.bonus,
        ore: l.ore,
        scelto: chiave === scelta,
        // L'abbonato non paga: il prezzo non puo' fermarlo.
        troppoCaro: !abbonato && eddies.valore !== null && l.prezzo > eddies.valore
      })),
      medScelta: scelta,
      medPerAltro: perAltro,
      trasf,
      // Pronto: un livello, e — se e' per un altro — a chi.
      medPronto: !!scelta && (!perAltro || !!trasf?.scelto),
      medEtichetta: !scelta ? "" : game.i18n.format(
        perAltro ? "CPRX.MedscanCollegaPer" : "CPRX.MedscanCollegaMe", {
          cosa: game.i18n.localize(defScelta.etichetta),
          chi: perChi || "…",
          prezzo: prezzoScelta ? `${prezzoScelta} eb` : game.i18n.localize("CPRX.MedscanGratis")
        }),
      consulto: stato && !stato.scaduto ? {
        etichetta: game.i18n.localize(def?.etichetta ?? "CPRX.MedscanPronto"),
        usi: game.i18n.localize(def?.usi ?? "CPRX.MedscanUsiPronto"),
        bonus: def?.bonus ?? 1,
        per: stato.per ?? "",
        restano: Math.max(0, Math.round((stato.fino - (game.time?.worldTime ?? 0)) / 60))
      } : null
    };
  },
};

export const azioni = {


  /* ---------------------------------------------------------------- */
  /* MedScan                                                          */
  /* ---------------------------------------------------------------- */

  async _onMedscanRichiedi(event, target) {
    if (!this.puoScrivere) return;

    const livello = target.dataset.livello || this.stato.medLivello;
    const def = MEDSCAN_LIVELLI[livello];
    if (!def) return;

    // Il consulto si puo' pagare per se' o per un altro Agent.
    const grezzo = this.stato.medPer === "altro" ? (this.stato.bersaglio ?? "").trim() : "";
    if (this.stato.medPer === "altro" && !grezzo) {
      ui.notifications.warn(game.i18n.localize("CPRX.MedscanScegliChi"));
      return;
    }
    let beneficiario = this.attore;
    if (grezzo) {
      beneficiario = attorePerNumero(grezzo);
      if (!beneficiario) {
        ui.notifications.warn(game.i18n.format("CPRX.NumeroInesistente",
          { numero: normalizzaNumero(grezzo) }));
        return;
      }
    }

    // Un abbonato Trauma Team Executive non paga: niente conto, niente
    // conferma di spesa, si collega e basta.
    const abbonato = abbonatoTrauma(this.attore);
    const eddies = trovaEddies(this.attore);

    if (!abbonato) {
      if (eddies.valore === null || eddies.valore < def.prezzo) {
        ui.notifications.warn(game.i18n.localize("CPRX.SoldiInsufficienti"));
        return;
      }

      const conferma = await Agent._chiediConferma(
        game.i18n.localize("CPRX.ConfermaAcquistoTitolo"),
        game.i18n.format("CPRX.ConfermaAcquistoTesto", {
          oggetto: game.i18n.localize(def.etichetta),
          prezzo: def.prezzo,
          residuo: eddies.valore - def.prezzo
        })
      );
      if (!conferma) return;

      if (!(await paga(this.attore, def.prezzo, game.i18n.localize(def.etichetta)))) {
        ui.notifications.error(game.i18n.localize("CPRX.EddiesNonScrivibili"));
        return;
      }

      await segnaMovimento(this.attore, {
        id: foundry.utils.randomID(),
        quando: adesso(), mondo: oraMondo(),
        importo: -def.prezzo,
        causale: game.i18n.localize(def.etichetta),
        controparte: APP_ACQUISTABILI.medscan.produttore
      });
    }

    const valore = {
      livello,
      fino: (game.time?.worldTime ?? 0) + def.ore * 3600,
      per: this.attore.name,
      gratis: abbonato
    };

    await invia({
      tipo: TIPO.SERVIZIO,
      app: "medscan",
      titolo: APP_ACQUISTABILI.medscan.nome,
      da: numeroDi(this.attore),
      a: numeroDi(beneficiario) || null,
      daAttore: this.attore,
      aAttore: beneficiario === this.attore ? null : beneficiario,
      testo: game.i18n.format("CPRX.MedscanAttivo", {
        livello: game.i18n.localize(def.etichetta),
        ore: def.ore,
        nome: beneficiario.name
      }),
      // Se il beneficiario non e' mio, glielo scrive un suo proprietario —
      // flag e ActiveEffect insieme, dallo stesso client.
      applica: {
        su: beneficiario.id,
        flag: "medscan",
        valore,
        effetto: {
          descrizione: game.i18n.localize(def.etichetta),
          secondi: def.ore * 3600,
          // Il +1 va alle abilita' di questo livello, non a quelle dell'altro.
          modifiche: def.modifiche
        }
      }
    });

    this.stato = { ...this.stato, medLivello: "", medPer: "", bersaglio: "" };
    this.render();
  },

  /** MedScan, passo «cosa ti serve». Toccato due volte si toglie. */
  _onMedscanLivello(event, target) {
    const livello = target.dataset.livello;
    this.stato = { ...this.stato, medLivello: this.stato.medLivello === livello ? "" : livello };
    this.render();
  },

  /** MedScan, passo «per chi»: io, o un altro Agent. */
  _onMedscanPer(event, target) {
    this.stato = { ...this.stato, medPer: target.dataset.per === "altro" ? "altro" : "", bersaglio: "" };
    this.render();
  },
};
