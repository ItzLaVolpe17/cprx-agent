/**
 * Garden, la bacheca del tavolo.
 *
 * Metodi della classe `Agent`: si montano sulla classe in
 * `finestra.js` con `mescola()`, quindi `this` e' la finestra come se
 * fossero scritti dentro. `azioni` sono i metodi statici (i gestori di
 * `data-action`), `metodi` quelli dell'istanza.
 */
import {
  TIPO, adesso
} from "../comune.js";
import {
  assegnaNumero, numeroDi
} from "../rete.js";
import {
  iniziali
} from "../copertura.js";
import {
  etichettaQuando, momento, momentoTesto, oraMondo
} from "../ora.js";
import {
  invia
} from "../traffico.js";
import {
  identita
} from "../personaggio.js";
import {
  GARDEN_CARATTERI, gardenPatch, handleSocial, mandaGarden, tintaAvatar
} from "../garden.js";
import {
  Agent
} from "../finestra.js";

export const metodi = {

  /**
   * Garden: il Data Pool locale. E' l'unico archivio condiviso su cui
   * scrivono anche i giocatori, quindi i post viaggiano come buste e li
   * deposita il postino — la stessa strada dei messaggi, per lo stesso
   * motivo (sulle impostazioni di mondo scrive solo un GM).
   */
  _contestoGarden() {
    const mio = numeroDi(this.attore);
    const tutte = gardenPatch();
    const apertoId = this.stato.gardenPost ?? null;
    const miei = this.stato.gardenFeed === "miei";
    const puo = this.puoScrivere && !!mio;

    const autore = (voce) => ({
      autore: voce.autore || "—",
      handle: handleSocial(voce.autore),
      iniziale: iniziali(voce.autore || "—"),
      tinta: tintaAvatar(voce.autore),
      quando: etichettaQuando(voce)
    });
    const post = (v) => {
      const commenti = Array.isArray(v.commenti) ? v.commenti : [];
      const cuori = Array.isArray(v.cuori) ? v.cuori : [];
      return {
        id: v.id,
        ...autore(v),
        testo: v.testo ?? "",
        cuori: cuori.length,
        // Un cuore per numero: il conto sta nell'elenco di chi l'ha messo,
        // non in un contatore che chiunque puo' far salire premendo due volte.
        acceso: !!mio && cuori.includes(mio),
        mio: !!mio && v.numero === mio,
        risposte: commenti.length
      };
    };

    // Il post aperto: una schermata sua, con le risposte sotto e il campo
    // per rispondere in fondo, come su un social vero. Se nel frattempo e'
    // stato cancellato si torna al feed.
    const aperto = apertoId ? tutte.find(v => v.id === apertoId) : null;
    if (aperto) {
      const principale = post(aperto);
      const risposte = (Array.isArray(aperto.commenti) ? aperto.commenti : []).map(c => ({
        id: c.id,
        ...autore(c),
        testo: c.testo ?? "",
        // Si cancella solo quello che porta il proprio numero.
        mio: !!mio && c.numero === mio
      }));
      return {
        vistaGarden: true,
        gardenAperto: true,
        gardenPost: { ...principale, data: momentoTesto(momento(aperto)) },
        gardenRisposte: risposte,
        gardenHaRisposte: risposte.length > 0,
        gardenPuoScrivere: puo,
        gardenCaratteri: GARDEN_CARATTERI
      };
    }

    if (this.stato.gardenScrivi && puo) {
      const io = identita(this.attore).handle;
      return {
        vistaGarden: true,
        gardenScrivi: true,
        gardenIo: { iniziale: iniziali(io), tinta: tintaAvatar(io), handle: handleSocial(io), nome: io },
        gardenCaratteri: GARDEN_CARATTERI,
        gardenPuoScrivere: puo
      };
    }

    const voci = [...tutte].reverse()
      .filter(v => !miei || (!!mio && v.numero === mio))
      .slice(0, 60)
      .map(post);

    return {
      vistaGarden: true,
      gardenFeed: true,
      gardenSchede: [
        { chiave: "tutti", etichetta: game.i18n.localize("CPRX.GardenPerTe"), attiva: !miei },
        { chiave: "miei", etichetta: game.i18n.localize("CPRX.GardenITuoi"), attiva: miei }
      ],
      gardenVuoto: voci.length === 0,
      gardenVuotoTesto: game.i18n.localize(miei ? "CPRX.GardenVuotoMiei" : "CPRX.GardenVuoto"),
      gardenVoci: voci,
      gardenPuoScrivere: puo
    };
  },
};

export const azioni = {

  /* --- Garden ------------------------------------------------------- */

  /**
   * Un post viaggia come una busta: sulla bacheca — che e' un'impostazione
   * di mondo — scrive solo il postino. Senza un GM collegato il post resta
   * in giacenza e compare quando ne arriva uno.
   */
  async _onGardenPubblica() {
    if (!this.puoScrivere) return;

    const testo = (this.element.querySelector('[name="testo"]')?.value ?? "").trim()
      .slice(0, GARDEN_CARATTERI);
    if (!testo) return;

    const mio = await assegnaNumero(this.attore);
    if (!mio) return;

    await invia({
      tipo: TIPO.GARDEN,
      da: mio,
      daAttore: this.attore,
      // Sulla Patch si firma con l'handle, non col nome della scheda: su
      // una bacheca pubblica ci va il nome di strada, che e' anche quello
      // che l'Agent usa dappertutto.
      daNome: identita(this.attore).handle,
      // Su Garden si firma: e' una bacheca pubblica, non corrispondenza.
      // Chi vuole restare coperto non pubblica.
      anonimo: false,
      testo
    });

    // Pubblicato, si torna al feed: il post compare appena il postino lo
    // deposita.
    this.stato = { ...this.stato, gardenScrivi: false, gardenPost: null, gardenFeed: "tutti" };
    ui.notifications.info(game.i18n.localize("CPRX.GardenPubblicato"));
    this.render();
  },

  /** Il feed: tutti i post, o solo i tuoi. */
  _onGardenFeed(event, target) {
    this.stato = { ...this.stato, gardenFeed: target.dataset.feed, gardenPost: null };
    this._scorrimento = 0;
    this.render();
  },

  /** Apre un post nella sua schermata, con le risposte. Senza id, torna. */
  _onGardenApri(event, target) {
    this.stato = { ...this.stato, gardenPost: target.dataset.id || null, gardenScrivi: false };
    this._scorrimento = 0;
    this.render();
  },

  /** Il compositore: una schermata sua, come sul telefono. */
  _onGardenScrivi(event, target) {
    this.stato = { ...this.stato, gardenScrivi: !target.dataset.chiudi, gardenPost: null };
    this.render();
  },

  /**
   * Il cuore. La bacheca e' un'impostazione di mondo, quindi lo scrive un
   * GM: da un client giocatore passa dalla busta, come il post. L'ordine
   * porta lo stato voluto, non «inverti»: rifatto due volte non cambia.
   */
  async _onGardenCuore(event, target) {
    if (!this.puoScrivere) return;
    const mio = numeroDi(this.attore);
    const voce = gardenPatch().find(v => v.id === target.dataset.id);
    if (!mio || !voce) return;

    const acceso = !(Array.isArray(voce.cuori) && voce.cuori.includes(mio));
    await mandaGarden(this.attore, { azione: "cuore", id: voce.id, acceso });
    this.render();
  },

  async _onGardenCommenta(event, target) {
    if (!this.puoScrivere) return;
    const campo = this.element.querySelector('[name="gardenCommento"]');
    const testo = (campo?.value ?? "").trim().slice(0, GARDEN_CARATTERI);
    if (!testo) return;

    const mio = await assegnaNumero(this.attore);
    if (!mio) return;

    await mandaGarden(this.attore, {
      azione: "commenta",
      id: target.dataset.id,
      idCommento: foundry.utils.randomID(),
      // Si firma con l'handle, come il post.
      autore: identita(this.attore).handle,
      testo,
      quando: adesso(),
      mondo: oraMondo()
    });

    if (campo) campo.value = "";
    this.render();
  },

  /** Il proprio post, e con lui i commenti che aveva sotto. */
  async _onGardenCancella(event, target) {
    if (!this.puoScrivere) return;
    const conferma = await Agent._chiediConferma(
      game.i18n.localize("CPRX.GardenCancella"),
      game.i18n.localize("CPRX.GardenCancellaTesto"));
    if (!conferma) return;

    await mandaGarden(this.attore, { azione: "cancella", id: target.dataset.id });
    this.render();
  },

  async _onGardenCancellaCommento(event, target) {
    if (!this.puoScrivere) return;
    await mandaGarden(this.attore, {
      azione: "cancellaCommento",
      id: target.dataset.id,
      idCommento: target.dataset.commento
    });
    this.render();
  },
};
