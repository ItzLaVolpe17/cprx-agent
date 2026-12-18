/**
 * La Vetrina: categorie, merce, acquisti dai compendi.
 *
 * Metodi della classe `Agent`: si montano sulla classe in
 * `finestra.js` con `mescola()`, quindi `this` e' la finestra come se
 * fossero scritti dentro. `azioni` sono i metodi statici (i gestori di
 * `data-action`), `metodi` quelli dell'istanza.
 */
import {
  APP, accredita, adesso, paga, trovaEddies
} from "../comune.js";
import {
  segnaMovimento
} from "../banca.js";
import {
  oraMondo
} from "../ora.js";
import {
  ORDINE_TIPI, assePerCategoria, avanzamentoCatalogo, catalogo,
  catalogoPronto, etichettaTipo, leggibile, prezzoDi
} from "../catalogo.js";
import {
  Agent
} from "../finestra.js";

export const metodi = {

  /**
   * Vetrina. Due schermate, non una sola piena di filtri: finche' non hai
   * scelto vedi il banco delle categorie, appena scegli vedi la merce con
   * una briciola in cima per tornare indietro. La ricerca sta sempre in
   * alto e funziona anche senza aver scelto niente — prima bisognava
   * aprire un menu a scomparsa per fare qualunque cosa.
   */
  async _contestoNegozio() {
    const eddies = trovaEddies(this.attore);

    // Il catalogo non si aspetta piu' dentro il ridisegno: la finestra
    // restava ferma per i secondi dell'indicizzazione, senza dire niente.
    // Finche' non e' pronto la Vetrina mostra a che punto e', e si
    // ridisegna da sola quando ha finito.
    const tutti = catalogoPronto();
    if (!tutti) {
      this._attesaCatalogo ??= catalogo().then(() => {
        this._attesaCatalogo = null;
        if (this.stato.app === "negozio") this.aggiorna();
      });
      const { fatti, totali } = avanzamentoCatalogo();
      return {
        vistaNegozio: true,
        etichettaApp: game.i18n.localize("CPRX.AppNegozio"),
        iconaApp: APP.negozio.icona,
        eddies: eddies.valore,
        eddiesNoti: eddies.valore !== null,
        caricamento: { fatti, totali }
      };
    }
    const cerca = (this.stato.ricerca ?? "").trim().toLowerCase();
    const categoria = this.stato.categoria ?? null;

    const conteggi = new Map();
    for (const a of tutti) conteggi.set(a.tipo, (conteggi.get(a.tipo) ?? 0) + 1);

    const categorie = [...conteggi.keys()].sort((a, b) => {
      const ia = ORDINE_TIPI.indexOf(a), ib = ORDINE_TIPI.indexOf(b);
      return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
    }).map(tipo => ({
      tipo,
      etichetta: etichettaTipo(tipo),
      conteggio: conteggi.get(tipo),
      attiva: categoria === tipo
    }));

    let articoli = categoria
      ? tutti.filter(a => a.tipo === categoria)
      : (cerca ? tutti : []);

    // Sottocategorie: si sceglie l'asse che divide meglio la categoria aperta.
    let sottocategorie = [];
    let campoSotto = null;

    if (categoria) {
      campoSotto = assePerCategoria(categoria, articoli);

      if (campoSotto) {
        const gruppi = new Map();
        for (const a of articoli) {
          const v = a.sotto?.[campoSotto];
          if (v) gruppi.set(v, (gruppi.get(v) ?? 0) + 1);
        }
        sottocategorie = [...gruppi.entries()]
          .sort((a, b) => a[0].localeCompare(b[0]))
          .map(([valore, conteggio]) => ({
            valore,
            etichetta: leggibile(valore),
            conteggio,
            attiva: this.stato.sotto === valore
          }));
      }
    }

    if (campoSotto && this.stato.sotto) {
      articoli = articoli.filter(a => a.sotto?.[campoSotto] === this.stato.sotto);
    }

    if (cerca) articoli = articoli.filter(a => a.nome.toLowerCase().includes(cerca));
    if (this.stato.soloAbbordabili && eddies.valore !== null) {
      articoli = articoli.filter(a => a.prezzo !== null && a.prezzo <= eddies.valore);
    }

    articoli = articoli.slice().sort((a, b) => (a.prezzo ?? Infinity) - (b.prezzo ?? Infinity));

    const totale = articoli.length;
    const limite = 80;

    return {
      vistaNegozio: true,
      etichettaApp: game.i18n.localize("CPRX.AppNegozio"),
      iconaApp: APP.negozio.icona,
      categorie,
      sottocategorie,
      haSotto: sottocategorie.length > 0,
      categoriaAperta: categoria ? etichettaTipo(categoria) : null,
      // Due schermate: il banco delle categorie, oppure la merce.
      alBanco: !categoria && !cerca,
      sottoAperta: this.stato.sotto ? leggibile(this.stato.sotto) : null,
      ricerca: this.stato.ricerca ?? "",
      soloAbbordabili: !!this.stato.soloAbbordabili,
      eddies: eddies.valore,
      eddiesNoti: eddies.valore !== null,
      quantiMostrati: Math.min(totale, limite),
      totale,
      articoli: articoli.slice(0, limite).map(a => ({
        ...a,
        etichettaTipo: etichettaTipo(a.tipo),
        prezzoTesto: a.prezzo === null ? "—" : `${a.prezzo} eb`,
        troppoCaro: eddies.valore !== null && a.prezzo !== null && a.prezzo > eddies.valore,
        acquistabile: a.prezzo !== null
      })),
      troncato: totale > limite,
      vuoto: totale === 0 && (!!categoria || !!cerca)
    };
  },

  /**
   * Mentre la Vetrina aspetta il catalogo, il conto dei compendi letti si
   * scrive sul DOM: un ridisegno per compendio rifarebbe la schermata
   * sessanta volte. Quando il catalogo e' pronto ridisegna `catalogo()`.
   */
  _avviaAttesaCatalogo(caricamento) {
    this._fermaAttesaCatalogo();
    if (!caricamento) return;
    this._timerCatalogo = window.setInterval(() => {
      if (!this.rendered || !this.element) return this._fermaAttesaCatalogo();
      const { fatti, totali } = avanzamentoCatalogo();
      for (const nodo of this.element.querySelectorAll("[data-catalogo-fatti]")) nodo.textContent = String(fatti);
      for (const nodo of this.element.querySelectorAll("[data-catalogo-totali]")) nodo.textContent = String(totali);
      for (const nodo of this.element.querySelectorAll("[data-catalogo-barra]")) {
        nodo.style.setProperty("--pieno", `${totali ? Math.round(fatti / totali * 100) : 0}%`);
      }
    }, 250);
  },

  _fermaAttesaCatalogo() {
    window.clearInterval(this._timerCatalogo);
    this._timerCatalogo = null;
  },
};

export const azioni = {

  /* ---------------------------------------------------------------- */
  /* Vetrina                                                           */
  /* ---------------------------------------------------------------- */

  /**
   * Un `data-tipo` vuoto e' il tasto "torna al banco": svuota anche la
   * ricerca, altrimenti resteresti in vetrina senza capire perche'.
   */
  _onScegliCategoria(event, target) {
    const tipo = target.dataset.tipo || "";
    if (!tipo) {
      this.stato.categoria = null;
      this.stato.sotto = null;
      this.stato.ricerca = "";
    } else {
      this.stato.categoria = this.stato.categoria === tipo ? null : tipo;
      this.stato.sotto = null;
    }
    this._scorrimento = 0;
    this.render();
  },

  _onScegliSotto(event, target) {
    const valore = target.dataset.sotto || "";
    this.stato.sotto = (!valore || this.stato.sotto === valore) ? null : valore;
    this._scorrimento = 0;
    this.render();
  },

  _onAbbordabili(event, target) {
    // Due pillole, non un interruttore: `data-tutti` e' quella che spegne.
    this.stato.soloAbbordabili = !target.dataset.tutti;
    this.render();
  },

  /**
   * Acquisto di un oggetto. Soldi e oggetto non sono un'operazione atomica:
   * se la creazione fallisce, i soldi tornano indietro.
   */
  async _onCompra(event, target) {
    if (!this.puoScrivere) return;

    const documento = await fromUuid(target.dataset.uuid);
    if (!documento) {
      ui.notifications.error(game.i18n.localize("CPRX.OggettoIntrovabile"));
      return;
    }

    const prezzo = prezzoDi(documento) ?? 0;
    const eddies = trovaEddies(this.attore);

    if (eddies.valore === null) {
      ui.notifications.error(game.i18n.localize("CPRX.EddiesNonTrovati"));
      return;
    }
    if (prezzo > eddies.valore) {
      ui.notifications.warn(game.i18n.localize("CPRX.SoldiInsufficienti"));
      return;
    }

    const conferma = await Agent._chiediConferma(
      game.i18n.localize("CPRX.ConfermaAcquistoTitolo"),
      game.i18n.format("CPRX.ConfermaAcquistoTesto", {
        oggetto: documento.name, prezzo, residuo: eddies.valore - prezzo
      })
    );
    if (!conferma) return;

    if (!(await paga(this.attore, prezzo, documento.name))) {
      ui.notifications.error(game.i18n.localize("CPRX.EddiesNonScrivibili"));
      return;
    }

    try {
      await this.attore.createEmbeddedDocuments("Item", [documento.toObject()]);
    } catch (errore) {
      // `accredita` col segno piu': `paga()` il segno lo mette lei, e con
      // `paga(-prezzo)` il "rimborso" addebitava il prezzo una seconda volta.
      await accredita(this.attore, prezzo, game.i18n.format("CPRX.Rimborso", { oggetto: documento.name }));
      console.error("cprx-agent | acquisto fallito, soldi restituiti:", errore);
      ui.notifications.error(game.i18n.localize("CPRX.AcquistoFallito"));
      return;
    }

    if (prezzo > 0) {
      await segnaMovimento(this.attore, {
        id: foundry.utils.randomID(),
        quando: adesso(), mondo: oraMondo(),
        importo: -prezzo,
        causale: documento.name,
        controparte: game.i18n.localize("CPRX.AppNegozio")
      });
    }

    ui.notifications.info(game.i18n.format("CPRX.Acquistato", { oggetto: documento.name }));
    this.render();
  },
};
