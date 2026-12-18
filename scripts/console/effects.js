/**
 * Gli effetti attivi delle App, e il tasto per spegnerli.
 *
 * Metodi della classe `AgentMaster`: si montano sulla classe in
 * `master.js` con `mescola()`, quindi `this` e' la finestra come se
 * fossero scritti dentro. `azioni` sono i metodi statici (i gestori di
 * `data-action`), `metodi` quelli dell'istanza.
 */
import {
  APP_ACQUISTABILI, MODULO
} from "../common.js";
import {
  elencoGiocatori
} from "../network.js";
import {
  identita
} from "../character.js";
import {
  spegniEffetto
} from "../effects.js";
import {
  MEDSCAN_LIVELLI, statoFortify, statoMedscan, statoZiggurat
} from "../blackchrome.js";
import {
  BRAINWASHER_GIORNI, IAAA_BONUS_GRANDE, WATCHBOX_VD_FURTIVITA, guaiHustool,
  scattaWatchbox, statoBigIaaa, statoBrainwasher, statoWatchbox
} from "../dlc.js";
import {
  leggiVoci, scriviVoci
} from "../data.js";
import {
  Agent
} from "../phone.js";

export const metodi = {

  _contestoStati() {
    const righe = [];
    const inRubrica = elencoGiocatori();
    const primi = new Set(inRubrica.map(a => a.id));
    const tutti = [...inRubrica, ...game.actors.filter(a => !primi.has(a.id))];

    for (const attore of tutti) {
      const medscan = statoMedscan(attore);
      const fortify = statoFortify(attore);
      const ziggurat = statoZiggurat(attore);
      const stati = [];

      if (medscan) {
        const def = MEDSCAN_LIVELLI[medscan.livello];
        stati.push({
          flag: "medscan",
          nome: APP_ACQUISTABILI.medscan.nome,
          testo: game.i18n.localize(def?.etichetta ?? "CPRX.MedscanReady"),
          // Un consulto gia' scaduto resta scritto sulla scheda finche'
          // qualcuno non lo toglie: qui si vede, e si toglie.
          scaduto: medscan.scaduto,
          nota: medscan.scaduto
            ? game.i18n.localize("CPRX.StatesExpired")
            : game.i18n.format("CPRX.StatesLeft", {
                minuti: Math.max(0, Math.round((medscan.fino - (game.time?.worldTime ?? 0)) / 60))
              })
        });
      }

      if (fortify) {
        stati.push({
          flag: "fortify",
          nome: APP_ACQUISTABILI.fortify.nome,
          testo: fortify.bersaglio,
          nota: game.i18n.localize("CPRX.StatesDieInMore")
        });
      }

      if (ziggurat) {
        stati.push({
          flag: "ziggurat",
          nome: APP_ACQUISTABILI.ziggurat.nome,
          testo: ziggurat.citta,
          nota: game.i18n.localize("CPRX.StatesNotExpires"),
          // Si vede, ma non si spegne: e' l'App comprata, non un buff.
          fisso: true
        });
      }

      // Le App del DLC che lasciano uno stato scritto sulla scheda. Due si
      // spengono da qui, una no: Big IAAA e' l'App comprata, come Ziggurat.
      if (statoWatchbox(attore)) {
        stati.push({
          flag: "watchbox",
          nome: APP_ACQUISTABILI.watchbox.nome,
          testo: statoWatchbox(attore).stanza,
          nota: game.i18n.format("CPRX.StatesWatch", { vd: WATCHBOX_VD_FURTIVITA }),
          // Il master sa se qualcuno e' entrato nella stanza: da qui suona.
          scatta: true
        });
      }

      // I guai di HusTool: con un 10 il manuale manda il master alla
      // tabella degli incontri. Restano qui finche' non li segna fatti.
      for (const voce of guaiHustool(attore)) {
        stati.push({
          flag: "hustool",
          voce: voce.id,
          nome: APP_ACQUISTABILI.hustool.nome,
          testo: voce.lavoro
            ? game.i18n.localize(`CPRX.HusJob_${voce.lavoro}`)
            : game.i18n.localize("CPRX.HusWithTrouble"),
          nota: game.i18n.localize("CPRX.StatesHusTrouble"),
          gestisci: true,
          scaduto: true
        });
      }

      const bw = statoBrainwasher(attore);
      if (bw.sessioni > 0) {
        stati.push({
          flag: "brainwasher",
          nome: APP_ACQUISTABILI.brainwasher.nome,
          testo: game.i18n.format("CPRX.BwSession",
            { fatte: bw.sessioni, totale: BRAINWASHER_GIORNI }),
          nota: game.i18n.localize("CPRX.StatesNotExpires")
        });
      }

      if (statoBigIaaa(attore)) {
        stati.push({
          flag: "bigiaaa",
          nome: APP_ACQUISTABILI.bigiaaa.nome,
          testo: `+${IAAA_BONUS_GRANDE}`,
          nota: game.i18n.localize("CPRX.StatesNotExpires"),
          fisso: true
        });
      }

      if (stati.length) righe.push({ id: attore.id, nome: identita(attore).handle, stati });
    }

    return {
      vistaMasterStati: true,
      vuoto: righe.length === 0,
      righe
    };
  },
};

export const azioni = {

  /**
   * Spegne un effetto. Il master possiede ogni scheda, quindi scrive
   * diretto — nessuna busta, nessun client eletto.
   */
  async _onRevocaStato(event, target) {
    const attore = game.actors.get(target.dataset.id);
    const flag = target.dataset.flag;

    // Ziggurat e Big IAAA non sono in elenco di proposito: sono le App
    // comprate, non buff che qualcuno ti stacca.
    if (!attore || !["medscan", "fortify", "watchbox", "brainwasher"].includes(flag)) return;

    try {
      await attore.unsetFlag(MODULO, flag);
      await spegniEffetto(attore, flag);
    } catch (errore) {
      console.error("cprx-agent | stato non revocabile:", errore);
      return;
    }

    ui.notifications.info(game.i18n.format("CPRX.StatesRevoked", { nome: attore.name }));
    Agent.istanze.get(attore.id)?.aggiorna();
    this.render();
  },

  /**
   * Fa scattare WatchBox: il telefono del proprietario squilla e la stanza
   * prende una riga nel registro. La nota, se c'e', e' quello che il
   * proprietario legge — «passi nel corridoio», «la porta si e' aperta».
   */
  async _onWatchScatta(event, target) {
    const attore = game.actors.get(target.dataset.id);
    if (!attore) return;
    const nota = this.element.querySelector(`[name="watchNota-${attore.id}"]`)?.value ?? "";
    if (!(await scattaWatchbox(attore, nota))) return;
    ui.notifications.info(game.i18n.format("CPRX.WatchTriggered", { nome: identita(attore).handle }));
    this.render();
  },

  /** Un guaio di HusTool e' stato sistemato al tavolo. */
  async _onHusGestito(event, target) {
    const attore = game.actors.get(target.dataset.id);
    const id = target.dataset.voce;
    if (!attore || !id) return;
    const voci = leggiVoci(attore, "hustool").map(v => (v.id === id ? { ...v, gestito: true } : v));
    await scriviVoci(attore, "hustool", voci);
    this.render();
  },
};
