/**
 * Ask Alex Anything.
 *
 * Metodi della classe `Agent`: si montano sulla classe in
 * `finestra.js` con `mescola()`, quindi `this` e' la finestra come se
 * fossero scritti dentro. `azioni` sono i metodi statici (i gestori di
 * `data-action`), `metodi` quelli dell'istanza.
 */
import {
  APP, APP_ACQUISTABILI, MODULO, adesso
} from "../common.js";
import {
  momento, momentoTesto, oraMondo
} from "../clock.js";
import {
  annuncia
} from "../traffic.js";
import {
  statistica, tiroCpr
} from "../character.js";
import {
  calendarioPubblico, daChiaveGiorno, formattaData
} from "../time.js";
import {
  ZIGGURAT_CATEGORIE, zigguratDb
} from "../blackchrome.js";
import {
  NOMI_ARCHIVISTICA, VD_LIVELLI, aggiungiRecente, bonusArchivistica,
  cercaCitinet, statoBigIaaa
} from "../dlc.js";
import {
  gardenPatch, handleSocial
} from "../garden.js";

export const metodi = {

  /* ---------------------------------------------------------------- */
  /* Le App del DLC «Tutto sugli Agent»                                */
  /* ---------------------------------------------------------------- */

  /**
   * Ask Alex Anything: «permette di cercare ed esaminare informazioni sulla
   * CitiNet locale». La CitiNet locale, qui, e' il **Database Urbano** —
   * l'archivio che il master compila dalla console. Alex non inventa un
   * secondo archivio: cerca in quello, ed e' il motivo per cui e' gratis e
   * utile solo a un tavolo che il database lo riempie.
   *
   * Il riassunto e' il conto delle fonti, non un testo generato: quello che
   * l'App sa dire e' quante voci ha trovato e in quali categorie.
   */
  _contestoAlex() {
    const testo = (this.stato.ricerca ?? "").trim();
    const categoria = this.stato.alexCategoria ?? "";
    const db = zigguratDb();
    const garden = gardenPatch();
    const calendario = calendarioPubblico();
    const trovate = cercaCitinet({ testo, categoria, db, garden, calendario });

    const NOMI_FONTE = {
      db: game.i18n.localize("CPRX.AlexSourceDb"),
      garden: game.i18n.localize("CPRX.AlexSourceGarden"),
      calendario: game.i18n.localize("CPRX.AlexSourceCalendar")
    };
    // Le fonti che hanno prodotto qualcosa: e' tutto quello che si puo'
    // dire onestamente sulla «confidenza» di una ricerca.
    const fonti = [...new Set(trovate.map(r => r.fonte))].map(f => NOMI_FONTE[f]);

    const riga = ({ fonte, voce: v }) => {
      if (fonte === "garden") return {
        fonte: NOMI_FONTE.garden, icona: APP_ACQUISTABILI.garden.icona,
        nome: v.autore ? handleSocial(v.autore) : "—",
        riga: momentoTesto(momento(v)),
        testo: v.testo ?? ""
      };
      if (fonte === "calendario") {
        const giorno = daChiaveGiorno(v.giorno);
        return {
          fonte: NOMI_FONTE.calendario, icona: APP.calendario.icona,
          nome: v.titolo ?? "—",
          riga: giorno ? formattaData(giorno, { weekday: "short", day: "numeric", month: "short" }) : "",
          testo: v.testo ?? ""
        };
      }
      return {
        fonte: NOMI_FONTE.db, icona: APP_ACQUISTABILI.ziggurat.icona,
        nome: v.nome ?? "—",
        testo: v.testo ?? "",
        riga: [
          game.i18n.localize(ZIGGURAT_CATEGORIE[v.categoria] ?? v.categoria ?? ""),
          v.zona, v.citta
        ].filter(Boolean).join(" · ")
      };
    };

    // Prima di cercare: le categorie del Database Urbano che hanno voci, e
    // le ultime ricerche. Un campo vuoto e basta non dice cosa c'e' dentro.
    const conti = {};
    for (const v of db) if (v.categoria) conti[v.categoria] = (conti[v.categoria] ?? 0) + 1;
    const dati = this.attore.getFlag(MODULO, "alex") ?? {};
    const ultimo = dati.ultimo;

    return {
      vistaAlex: true,
      ricerca: this.stato.ricerca ?? "",
      alexBonus: bonusArchivistica(this.attore),
      alexGrande: statoBigIaaa(this.attore),
      alexHaDb: db.length + garden.length + calendario.length > 0,
      alexCercato: !!testo || !!categoria,
      alexCategoriaNome: categoria ? game.i18n.localize(ZIGGURAT_CATEGORIE[categoria] ?? categoria) : "",
      alexCategorie: Object.entries(ZIGGURAT_CATEGORIE)
        .filter(([chiave]) => conti[chiave])
        .map(([chiave, etichetta]) => ({
          chiave, nome: game.i18n.localize(etichetta), conto: conti[chiave], attiva: chiave === categoria
        })),
      alexRecenti: (Array.isArray(dati.recenti) ? dati.recenti : []).map(r => ({ testo: r.testo })),
      alexQuante: trovate.length,
      alexFonti: fonti.join(" · "),
      alexRisultati: trovate.slice(0, 30).map(riga),
      alexTroppi: trovate.length > 30,
      // L'ultimo tiro resta qui, accanto alla tabella dei VD del manuale:
      // il VD lo sceglie il master, l'App dice dove arriva il numero.
      alexUltimo: ultimo ? {
        totale: ultimo.totale,
        dettaglio: `${ultimo.dado} + ${ultimo.modificatore}`,
        cerca: ultimo.cerca,
        quando: momentoTesto(momento(ultimo)),
        soglie: VD_LIVELLI.map(l => ({
          vd: l.vd, nome: game.i18n.localize(l.chiave), superata: ultimo.totale >= l.vd
        }))
      } : null
    };
  },
};

export const azioni = {

  /* ---------------------------------------------------------------- */
  /* Le App del DLC «Tutto sugli Agent»                                */
  /* ---------------------------------------------------------------- */

  /**
   * Alex cerca nel Database Urbano e tira Archivistica. Il tiro e' vero —
   * STAT + abilita' + il bonus dell'Agent — e il bonus e' +2, o +3 con Big
   * IAAA installata.
   */
  async _onAlexCerca() {
    this.stato.ricerca = this.element.querySelector('[name="ricerca"]')?.value ?? "";
    this.stato.alexCategoria = "";
    this._scorrimento = 0;
    // Le ricerche recenti stanno sulla scheda: si scrivono solo se e' tua.
    if (this.puoScrivere && this.stato.ricerca.trim()) {
      const dati = this.attore.getFlag(MODULO, "alex") ?? {};
      await this.attore.setFlag(MODULO, "alex", {
        ...dati, recenti: aggiungiRecente(dati.recenti, this.stato.ricerca, oraMondo())
      });
    }
    this.render();
  },

  /** Una categoria del Database Urbano, o una ricerca recente. */
  _onAlexScorciatoia(event, target) {
    if (target.dataset.categoria !== undefined) {
      const stessa = this.stato.alexCategoria === target.dataset.categoria;
      this.stato.alexCategoria = stessa ? "" : target.dataset.categoria;
      this.stato.ricerca = "";
    } else {
      this.stato.ricerca = target.dataset.testo ?? "";
      this.stato.alexCategoria = "";
    }
    this._scorrimento = 0;
    this.render();
  },

  /** Torna alla schermata d'apertura di Alex. */
  _onAlexAzzera() {
    this.stato.ricerca = "";
    this.stato.alexCategoria = "";
    this._scorrimento = 0;
    this.render();
  },

  async _onAlexTira() {
    const abilita = (this.attore.items ?? []).find(i =>
      /skill/i.test(i.type ?? "") && NOMI_ARCHIVISTICA.test(i.name ?? ""));
    const livello = Number(abilita?.system?.level ?? 0) || 0;
    const base = statistica(this.attore, abilita?.system?.stat ?? "int");
    const bonus = bonusArchivistica(this.attore);

    const tiro = await tiroCpr(base + livello + bonus);

    if (this.puoScrivere) {
      const dati = this.attore.getFlag(MODULO, "alex") ?? {};
      await this.attore.setFlag(MODULO, "alex", { ...dati, ultimo: {
        totale: tiro.totale, dado: tiro.dado, modificatore: tiro.modificatore, bonus,
        cerca: (this.stato.ricerca ?? "").trim(), quando: adesso(), mondo: oraMondo()
      } });
    }

    await annuncia(this.attore, "fa-solid fa-magnifying-glass-chart",
      APP_ACQUISTABILI.alex.nome,
      game.i18n.format("CPRX.AlexRollResult", {
        cerca: (this.stato.ricerca ?? "").trim() || game.i18n.localize("CPRX.AlexWithoutKey"),
        totale: tiro.totale,
        dado: tiro.dado,
        modificatore: tiro.modificatore,
        bonus
      }));

    this.render();
  },
};
