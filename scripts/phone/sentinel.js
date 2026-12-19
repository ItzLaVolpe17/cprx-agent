/**
 * Netwatch Sentinel.
 *
 * Metodi della classe `Agent`: si montano sulla classe in
 * `finestra.js` con `mescola()`, quindi `this` e' la finestra come se
 * fossero scritti dentro. `azioni` sono i metodi statici (i gestori di
 * `data-action`), `metodi` quelli dell'istanza.
 */
import {
  APP_PURCHASABLE, MODULE, now
} from "../common.js";
import {
  moment, momentText, timeWorld
} from "../clock.js";
import {
  announce
} from "../traffic.js";
import {
  stat, rollCpr
} from "../character.js";
import {
  haAgentInternal
} from "../item.js";
import {
  advanceTime
} from "../time.js";
import {
  statusBigIaaa, statusWatchbox
} from "../dlc.js";
import {
  NAMES_ELETTRONICA, QUALITY_AGENT, SENTINEL_REBOOT, statusSentinel
} from "../sentinel.js";
import {
  appInstalled
} from "../data.js";

export const methods = {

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
  _contextSentinel() {
    const status = statusSentinel(this.actor);
    const def = QUALITY_AGENT[status.quality];
    const internal = haAgentInternal(this.actor);
    const installed = appInstalled(this.actor);

    const node = (name, meta, safe) => ({
      name,
      meta,
      safe,
      status: game.i18n.localize(safe ? "CPRX.NodeSafe" : "CPRX.NodeExposed")
    });

    const nodes = [
      // Un Agent Interno non si hackera col Breacher: lo dice il manuale.
      internal
        ? node(game.i18n.localize("CPRX.NodeAgent"), game.i18n.localize("CPRX.NodeInternal"), true)
        : node(game.i18n.localize("CPRX.NodeAgent"),
            game.i18n.format("CPRX.NodeDv", { dv: def.dvRemote }), false)
    ];

    if (this.actor.getFlag(MODULE, "gps")) {
      nodes.push(node(game.i18n.localize("CPRX.TrackingGps"),
        game.i18n.localize("CPRX.NodeGps"), false));
    }
    // Big IAAA trasmette in continuazione, e non si puo' spegnere: e' un
    // nodo esposto per definizione, non per una scelta di questo modulo.
    if (statusBigIaaa(this.actor)) {
      nodes.push(node(APP_PURCHASABLE.bigiaaa.name,
        game.i18n.localize("CPRX.NodeTelemetry"), false));
    }
    if (installed.includes("watchbox") && statusWatchbox(this.actor)) {
      nodes.push(node(APP_PURCHASABLE.watchbox.name,
        game.i18n.localize("CPRX.NodeWatchbox"), false));
    }

    const when = (entry) => momentText(moment(entry));

    return {
      viewSentinel: true,
      sentQuality: status.quality,
      sentQualityName: game.i18n.localize(def.label),
      sentDvRemote: def.dvRemote,
      sentDvDirect: def.dvDirect,
      sentQualityChoices: Object.entries(QUALITY_AGENT).map(([key, q]) => ({
        key,
        label: game.i18n.localize(q.label),
        choice: key === status.quality
      })),
      sentNodes: nodes,
      // Il perimetro e' pulito se non c'e' niente di esposto. Non e' un
      // punteggio: e' il conto delle righe rosse qui sopra.
      sentClean: nodes.every(n => n.safe),
      sentEsposti: nodes.filter(n => !n.safe).length,
      sentReboot: status.reboot ? when(status.reboot) : "",
      sentMinutes: SENTINEL_REBOOT / 60,
      sentLog: [...status.log].reverse().slice(0, 8).map(v => ({
        when: when(v),
        text: game.i18n.format("CPRX.SentRollRow", { total: v.total }),
        good: v.total >= def.dvRemote
      })),
      sentHaLog: status.log.length > 0
    };
  },
};

export const actions = {

  /* --- Netwatch Sentinel -------------------------------------------- */

  async _onSentQuality(event, target) {
    if (!this.canWrite) return;
    const quality = target.dataset.quality;
    if (!QUALITY_AGENT[quality]) return;

    const status = statusSentinel(this.actor);
    await this.actor.setFlag(MODULE, "sentinel", { ...status, quality });
    this.render();
  },

  /**
   * La controscansione. Il manuale dice che chi sospetta di essere stato
   * hackerato tira **Elettronica e Sicurezza** contro il risultato della
   * prova dell'hacker. Quel numero il modulo non ce l'ha — lo sa il master —
   * quindi qui si tira e si mette il totale in chat, che e' esattamente
   * quello che serve al tavolo per confrontarlo.
   */
  async _onSentScan() {
    if (!this.canWrite) return;

    const skill = (this.actor.items ?? []).find(i =>
      /skill/i.test(i.type ?? "") && NAMES_ELETTRONICA.test(i.name ?? ""));
    const level = Number(skill?.system?.level ?? 0) || 0;
    const base = stat(this.actor, skill?.system?.stat ?? "tech");

    const roll = await rollCpr(base + level);
    const status = statusSentinel(this.actor);

    await this.actor.setFlag(MODULE, "sentinel", {
      ...status,
      log: [...status.log, { when: now(), world: timeWorld(), total: roll.total }].slice(-30)
    });

    await announce(this.actor, "fa-solid fa-shield-virus", APP_PURCHASABLE.sentinel.name,
      game.i18n.format("CPRX.SentRoll", {
        total: roll.total, die: roll.die, modifier: roll.modifier
      }));

    this.render();
  },

  /**
   * Il riavvio del manuale: cinque minuti, il Breacher si stacca e ogni
   * comando installato sparisce. Non tocca la scheda — quello che pulisce
   * sta nella finzione, e il tavolo ne prende atto dalla carta in chat.
   */
  async _onSentReboot() {
    if (!this.canWrite) return;

    const status = statusSentinel(this.actor);
    await this.actor.setFlag(MODULE, "sentinel", { ...status, reboot: now() });
    const advanced = await advanceTime(SENTINEL_REBOOT);

    await announce(this.actor, "fa-solid fa-shield-virus", APP_PURCHASABLE.sentinel.name,
      game.i18n.format("CPRX.SentRebooted", { minutes: SENTINEL_REBOOT / 60 })
      + (advanced ? ` ${game.i18n.localize("CPRX.TimeAdvanced")}` : ""));

    this.render();
  },
};
