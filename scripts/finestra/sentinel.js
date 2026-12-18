/**
 * Netwatch Sentinel.
 *
 * Metodi della classe `Agent`: si montano sulla classe in
 * `finestra.js` con `mescola()`, quindi `this` e' la finestra come se
 * fossero scritti dentro. `azioni` sono i metodi statici (i gestori di
 * `data-action`), `metodi` quelli dell'istanza.
 */
import {
  APP_ACQUISTABILI, MODULO, adesso
} from "../comune.js";
import {
  momento, momentoTesto, oraMondo
} from "../ora.js";
import {
  annuncia
} from "../traffico.js";
import {
  statistica, tiroCpr
} from "../personaggio.js";
import {
  haAgentInterno
} from "../oggetto.js";
import {
  avanzaTempo
} from "../tempo.js";
import {
  statoBigIaaa, statoWatchbox
} from "../dlc.js";
import {
  NOMI_ELETTRONICA, QUALITA_AGENT, SENTINEL_RIAVVIO, statoSentinel
} from "../sentinel.js";
import {
  appInstallate
} from "../dati.js";

export const metodi = {

  /**
   * Netwatch Sentinel. Nel manuale non c'e' un'App che difende un Agent —
   * c'e' il giro per **hackerarlo**: Breacher a venti metri con linea di
   * vista, prova di Elettronica e Sicurezza contro un VD che dipende dalla
   * qualita' del dispositivo, e il proprietario che puo' accorgersene
   * tirando lui, o riavviare e buttare fuori tutti.
   *
   * Sentinel e' quella pagina vista dall'altra parte. I numeri sono quelli
   * del manuale; la controscansione e' una prova vera; i nodi non sono
   * inventati — sono le cose dell'Agent che parlano davvero verso fuori.
   */
  _contestoSentinel() {
    const stato = statoSentinel(this.attore);
    const def = QUALITA_AGENT[stato.qualita];
    const interno = haAgentInterno(this.attore);
    const installate = appInstallate(this.attore);

    const nodo = (nome, meta, sicuro) => ({
      nome,
      meta,
      sicuro,
      stato: game.i18n.localize(sicuro ? "CPRX.NodoSicuro" : "CPRX.NodoEsposto")
    });

    const nodi = [
      // Un Agent Interno non si hackera col Breacher: lo dice il manuale.
      interno
        ? nodo(game.i18n.localize("CPRX.NodoAgent"), game.i18n.localize("CPRX.NodoInterno"), true)
        : nodo(game.i18n.localize("CPRX.NodoAgent"),
            game.i18n.format("CPRX.NodoVd", { vd: def.vdRemoto }), false)
    ];

    if (this.attore.getFlag(MODULO, "gps")) {
      nodi.push(nodo(game.i18n.localize("CPRX.TracciamentoGps"),
        game.i18n.localize("CPRX.NodoGps"), false));
    }
    // Big IAAA trasmette in continuazione, e non si puo' spegnere: e' un
    // nodo esposto per definizione, non per una scelta di questo modulo.
    if (statoBigIaaa(this.attore)) {
      nodi.push(nodo(APP_ACQUISTABILI.bigiaaa.nome,
        game.i18n.localize("CPRX.NodoTelemetria"), false));
    }
    if (installate.includes("watchbox") && statoWatchbox(this.attore)) {
      nodi.push(nodo(APP_ACQUISTABILI.watchbox.nome,
        game.i18n.localize("CPRX.NodoWatchbox"), false));
    }

    const quando = (voce) => momentoTesto(momento(voce));

    return {
      vistaSentinel: true,
      sentQualita: stato.qualita,
      sentQualitaNome: game.i18n.localize(def.etichetta),
      sentVdRemoto: def.vdRemoto,
      sentVdDiretto: def.vdDiretto,
      sentQualitaScelte: Object.entries(QUALITA_AGENT).map(([chiave, q]) => ({
        chiave,
        etichetta: game.i18n.localize(q.etichetta),
        scelta: chiave === stato.qualita
      })),
      sentNodi: nodi,
      // Il perimetro e' pulito se non c'e' niente di esposto. Non e' un
      // punteggio: e' il conto delle righe rosse qui sopra.
      sentPulito: nodi.every(n => n.sicuro),
      sentEsposti: nodi.filter(n => !n.sicuro).length,
      sentRiavvio: stato.riavvio ? quando(stato.riavvio) : "",
      sentMinuti: SENTINEL_RIAVVIO / 60,
      sentRegistro: [...stato.registro].reverse().slice(0, 8).map(v => ({
        quando: quando(v),
        testo: game.i18n.format("CPRX.SentTiroRiga", { totale: v.totale }),
        buono: v.totale >= def.vdRemoto
      })),
      sentHaRegistro: stato.registro.length > 0
    };
  },
};

export const azioni = {

  /* --- Netwatch Sentinel -------------------------------------------- */

  async _onSentQualita(event, target) {
    if (!this.puoScrivere) return;
    const qualita = target.dataset.qualita;
    if (!QUALITA_AGENT[qualita]) return;

    const stato = statoSentinel(this.attore);
    await this.attore.setFlag(MODULO, "sentinel", { ...stato, qualita });
    this.render();
  },

  /**
   * La controscansione. Il manuale dice che chi sospetta di essere stato
   * hackerato tira **Elettronica e Sicurezza** contro il risultato della
   * prova dell'hacker. Quel numero il modulo non ce l'ha — lo sa il master —
   * quindi qui si tira e si mette il totale in chat, che e' esattamente
   * quello che serve al tavolo per confrontarlo.
   */
  async _onSentScansiona() {
    if (!this.puoScrivere) return;

    const abilita = (this.attore.items ?? []).find(i =>
      /skill/i.test(i.type ?? "") && NOMI_ELETTRONICA.test(i.name ?? ""));
    const livello = Number(abilita?.system?.level ?? 0) || 0;
    const base = statistica(this.attore, abilita?.system?.stat ?? "tech");

    const tiro = await tiroCpr(base + livello);
    const stato = statoSentinel(this.attore);

    await this.attore.setFlag(MODULO, "sentinel", {
      ...stato,
      registro: [...stato.registro, { quando: adesso(), mondo: oraMondo(), totale: tiro.totale }].slice(-30)
    });

    await annuncia(this.attore, "fa-solid fa-shield-virus", APP_ACQUISTABILI.sentinel.nome,
      game.i18n.format("CPRX.SentTiro", {
        totale: tiro.totale, dado: tiro.dado, modificatore: tiro.modificatore
      }));

    this.render();
  },

  /**
   * Il riavvio del manuale: cinque minuti, il Breacher si stacca e ogni
   * comando installato sparisce. Non tocca la scheda — quello che pulisce
   * sta nella finzione, e il tavolo ne prende atto dalla carta in chat.
   */
  async _onSentRiavvia() {
    if (!this.puoScrivere) return;

    const stato = statoSentinel(this.attore);
    await this.attore.setFlag(MODULO, "sentinel", { ...stato, riavvio: adesso() });
    const avanzato = await avanzaTempo(SENTINEL_RIAVVIO);

    await annuncia(this.attore, "fa-solid fa-shield-virus", APP_ACQUISTABILI.sentinel.nome,
      game.i18n.format("CPRX.SentRiavviato", { minuti: SENTINEL_RIAVVIO / 60 })
      + (avanzato ? ` ${game.i18n.localize("CPRX.TempoAvanzato")}` : ""));

    this.render();
  },
};
