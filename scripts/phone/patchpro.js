/**
 * Ziggurat Patch Pro.
 *
 * Metodi della classe `Agent`: si montano sulla classe in
 * `finestra.js` con `mescola()`, quindi `this` e' la finestra come se
 * fossero scritti dentro. `azioni` sono i metodi statici (i gestori di
 * `data-action`), `metodi` quelli dell'istanza.
 */
import {
  MODULO, TIPO, adesso
} from "../common.js";
import {
  assegnaNumero, numeroDi
} from "../network.js";
import {
  iniziali
} from "../hiding.js";
import {
  etichettaQuando, giornoDi, momento, oggiGioco, oraMondo
} from "../clock.js";
import {
  invia
} from "../traffic.js";
import {
  identita
} from "../character.js";
import {
  GARDEN_CARATTERI, PATCHPRO_SCHEDE, bozzePatch, gardenPatch, handleSocial,
  tintaAvatar
} from "../garden.js";

export const metodi = {

  /**
   * Ziggurat Patch Pro: lo studio dietro la Patch. Non tiene un secondo
   * archivio — bozze a parte, tutto quello che mostra lo legge da Garden.
   * Gli iscritti del prototipo non ci sono: al loro posto ci sono i post e
   * i cuori veri, che sono numeri che al tavolo esistono.
   */
  _contestoPatchpro() {
    const scheda = PATCHPRO_SCHEDE.includes(this.stato.patchScheda)
      ? this.stato.patchScheda
      : "bozze";

    const mio = numeroDi(this.attore);
    const miei = gardenPatch().filter(v => !!mio && v.numero === mio);
    const bozze = bozzePatch(this.attore);

    const quando = (voce) => etichettaQuando(voce);
    const cuoriDi = (v) => (Array.isArray(v.cuori) ? v.cuori.length : 0);
    // Le risposte che contano sono quelle degli altri: rispondersi da soli
    // non e' pubblico.
    const risposteDi = (v) => (Array.isArray(v.commenti) ? v.commenti : [])
      .filter(c => c.numero !== mio);
    const coinvolgimento = (v) => cuoriDi(v) + risposteDi(v).length;

    const cuoriTotali = miei.reduce((somma, v) => somma + cuoriDi(v), 0);
    const risposteTotali = miei.reduce((somma, v) => somma + risposteDi(v).length, 0);
    const media = miei.length ? (cuoriTotali + risposteTotali) / miei.length : 0;

    // Sette giorni, due serie vere: i post che hai pubblicato e le risposte
    // che ti sono arrivate. La colonna piu' alta fa da scala: con due post
    // la prima riempirebbe il grafico e sembrerebbe un record.
    const giorno = 86400000;
    const oggi = oggiGioco();
    const dentro = (voce, inizio) => {
      const ms = momento(voce);
      return ms !== null && ms >= inizio && ms < inizio + giorno;
    };
    const tutteRisposte = miei.flatMap(v => risposteDi(v).map(c => ({ ...c, post: v })));
    const settimana = Array.from({ length: 7 }, (_, i) => {
      const inizio = oggi - (6 - i) * giorno;
      return {
        etichetta: giornoDi(inizio, { weekday: "narrow" }).toUpperCase(),
        oggi: i === 6,
        post: miei.filter(v => dentro(v, inizio)).length,
        risposte: tutteRisposte.filter(c => dentro(c, inizio)).length
      };
    });
    const massimo = Math.max(1, ...settimana.map(g => g.post + g.risposte));

    const anteprima = (testo, n = 90) => {
      const t = String(testo ?? "");
      return t.length > n ? `${t.slice(0, n - 1)}…` : t;
    };
    const pubblicato = (v) => ({
      id: v.id,
      testo: v.testo ?? "",
      quando: quando(v),
      cuori: cuoriDi(v),
      risposte: risposteDi(v).length
    });

    const classifica = [...miei].sort((a, b) => coinvolgimento(b) - coinvolgimento(a)).slice(0, 10);
    const migliore = Math.max(1, ...classifica.map(coinvolgimento));

    const elenchi = {
      bozze: [...bozze].reverse().map(v => ({
        id: v.id,
        testo: v.testo ?? "",
        quando: quando(v),
        caratteri: String(v.testo ?? "").length,
        aperta: this.stato.patchBozza === v.id
      })),
      pubblicate: [...miei].reverse().map(pubblicato),
      top: classifica.map((v, i) => ({
        ...pubblicato(v),
        posto: i + 1,
        testo: anteprima(v.testo),
        punti: coinvolgimento(v),
        pct: Math.round(coinvolgimento(v) / migliore * 100)
      })),
      risposte: [...tutteRisposte]
        .sort((a, b) => (momento(b) ?? b.quando ?? 0) - (momento(a) ?? a.quando ?? 0))
        .slice(0, 30)
        .map(c => ({
          id: c.post.id,
          autore: c.autore || "—",
          handle: handleSocial(c.autore),
          iniziale: iniziali(c.autore || "—"),
          tinta: tintaAvatar(c.autore),
          testo: c.testo ?? "",
          quando: quando(c),
          suPost: anteprima(c.post.testo, 50)
        }))
    };

    // L'editor: vuoto per una bozza nuova, pieno se ne stai riprendendo una.
    const inModifica = bozze.find(v => v.id === this.stato.patchBozza) ?? null;
    const io = identita(this.attore).handle;

    return {
      vistaPatchpro: true,
      patchScheda: scheda,
      patchSchede: PATCHPRO_SCHEDE.map(chiave => ({
        chiave,
        etichetta: game.i18n.localize(`CPRX.Patch${chiave.charAt(0).toUpperCase()}${chiave.slice(1)}`),
        conta: { bozze: bozze.length, pubblicate: miei.length, top: 0, risposte: risposteTotali }[chiave] || "",
        attiva: chiave === scheda
      })),
      patchIo: { nome: io, handle: handleSocial(io), iniziale: iniziali(io), tinta: tintaAvatar(io) },
      patchNumeri: [
        { valore: miei.length, etichetta: game.i18n.localize("CPRX.PatchKpiPost"), icona: "fa-solid fa-feather-pointed" },
        { valore: cuoriTotali, etichetta: game.i18n.localize("CPRX.PatchKpiHearts"), icona: "fa-solid fa-heart" },
        { valore: risposteTotali, etichetta: game.i18n.localize("CPRX.PatchKpiReplies"), icona: "fa-solid fa-comment" },
        { valore: media.toFixed(1), etichetta: game.i18n.localize("CPRX.PatchKpiAverage"), icona: "fa-solid fa-chart-line" }
      ],
      patchSettimana: settimana.map(g => ({
        ...g,
        // 85 e non 100: sopra la barra piu' alta ci sta la sua cifra.
        altezzaPost: Math.round((g.post / massimo) * 85),
        altezzaRisposte: Math.round((g.risposte / massimo) * 85),
        totale: g.post + g.risposte
      })),
      patchCaratteri: GARDEN_CARATTERI,
      patchTestoEditor: inModifica?.testo ?? "",
      patchInModifica: !!inModifica,
      patchElenco: elenchi[scheda],
      patchVuoto: elenchi[scheda].length === 0,
      patchVuotoTesto: game.i18n.localize(`CPRX.PatchEmpty${scheda.charAt(0).toUpperCase()}${scheda.slice(1)}`),
      patchInBozze: scheda === "bozze",
      patchInPubblicate: scheda === "pubblicate",
      patchInTop: scheda === "top",
      patchInRisposte: scheda === "risposte",
      patchPuoScrivere: this.puoScrivere && !!mio
    };
  },
};

export const azioni = {

  /* --- Ziggurat Patch Pro ------------------------------------------- */

  _onPatchScheda(event, target) {
    this.stato = { ...this.stato, patchScheda: target.dataset.scheda };
    this._scorrimento = 0;
    this.render();
  },

  /**
   * Salva l'editor nelle bozze. Se stavi riprendendo una bozza, la
   * aggiorna invece di farne una seconda.
   */
  async _onPatchBozza() {
    if (!this.puoScrivere) return;

    const campo = this.element.querySelector('[name="patchTesto"]');
    const testo = (campo?.value ?? "").trim().slice(0, GARDEN_CARATTERI);
    if (!testo) return;

    const bozze = bozzePatch(this.attore);
    const indice = bozze.findIndex(v => v.id === this.stato.patchBozza);
    const nuove = indice >= 0
      ? bozze.map((v, i) => (i === indice ? { ...v, testo, mondo: oraMondo() } : v))
      : [...bozze, { id: foundry.utils.randomID(), creato: adesso(), mondo: oraMondo(), testo }].slice(-40);
    await this.attore.setFlag(MODULO, "patchpro", { bozze: nuove });

    if (campo) campo.value = "";
    this.stato = { ...this.stato, patchBozza: null, patchScheda: "bozze" };
    this.render();
  },

  /** Riprende una bozza nell'editor; toccandola di nuovo la lascia. */
  _onPatchModifica(event, target) {
    const id = target.dataset.id;
    this.stato = { ...this.stato, patchBozza: this.stato.patchBozza === id ? null : id, patchScheda: "bozze" };
    this._scorrimento = 0;
    this.render();
  },

  async _onPatchElimina(event, target) {
    if (!this.puoScrivere) return;
    await this.attore.setFlag(MODULO, "patchpro", {
      bozze: bozzePatch(this.attore).filter(v => v.id !== target.dataset.id)
    });
    if (this.stato.patchBozza === target.dataset.id) this.stato.patchBozza = null;
    this.render();
  },

  /**
   * Pubblicare e' pubblicare su Garden: stessa busta, stesso postino. Patch
   * Pro non ha una bacheca sua — sarebbe la seconda verita' che questo
   * modulo evita ovunque. Si pubblica una bozza dall'elenco (`data-id`) o
   * quello che c'e' nell'editor; in tutti e due i casi la bozza se ne va.
   */
  async _onPatchPubblica(event, target) {
    if (!this.puoScrivere) return;

    const bozze = bozzePatch(this.attore);
    const daElenco = target.dataset.id ? bozze.find(v => v.id === target.dataset.id) : null;
    const campo = this.element.querySelector('[name="patchTesto"]');
    const testo = (daElenco ? daElenco.testo : (campo?.value ?? "")).trim().slice(0, GARDEN_CARATTERI);
    if (!testo) return;
    const via = daElenco?.id ?? this.stato.patchBozza ?? null;

    const mio = await assegnaNumero(this.attore);
    if (!mio) return;

    await invia({
      tipo: TIPO.GARDEN,
      da: mio,
      daAttore: this.attore,
      daNome: identita(this.attore).handle,
      anonimo: false,
      testo
    });

    if (via) {
      await this.attore.setFlag(MODULO, "patchpro", { bozze: bozze.filter(v => v.id !== via) });
    }

    ui.notifications.info(game.i18n.localize("CPRX.GardenPublished"));
    this.stato = { ...this.stato, patchScheda: "pubblicate", patchBozza: null };
    this.render();
  },

  /** Un post o una risposta si apre in Garden, dov'e' la conversazione. */
  _onPatchApriGarden(event, target) {
    this._vai("garden", { gardenPost: target.dataset.id || null });
  },
};
