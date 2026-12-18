/**
 * Il primo del mese: il canone e gli abbonamenti.
 * Fino alla 0.20 stava in personaggio.js.
 */

import {
  APP_ACQUISTABILI, MODULO, accredita, adesso, trovaEddies
} from "./common.js";
import {
  elencoGiocatori
} from "./network.js";
import {
  segnaMovimento
} from "./bank.js";
import {
  oraMondo
} from "./clock.js";
import {
  statoCasa
} from "./housing.js";
import {
  segnaAvviso
} from "./time.js";
import {
  ELO_ABBONAMENTO, eloAbbonamentoIncluso, statoElflines
} from "./elflines.js";
import {
  appInstallate
} from "./data.js";
import {
  Agent
} from "./phone.js";

/**
 * Riscuote il mese su tutti quelli in rubrica: canone e vitto. Chi non ha i
 * soldi **non va sotto zero** — gli si segna un mese di arretrato, e cosa
 * succede a chi non paga l'affitto a Night City lo decide il master.
 *
 * Sta fuori dalla console perche' adesso ha due chiamanti: il tasto del
 * master e il calendario, quando il tempo del mondo scavalca il primo del
 * mese. Il conto e' lo stesso in tutti e due i casi.
 */
export async function riscuotiMese({ causale = null } = {}) {
  let pagati = 0;
  let morosi = 0;

  for (const attore of elencoGiocatori()) {
    // Prima degli abbonamenti, e prima del `continue`: un Corporativo la casa
    // non la paga, ma Brainwasher si'.
    await rinnovaAbbonamenti(attore);

    const stato = statoCasa(attore);
    if (stato.totale <= 0) continue;

    const eddies = trovaEddies(attore);
    const puoPagare = eddies.valore !== null && eddies.valore >= stato.totale;
    const attuale = attore.getFlag(MODULO, "casa") ?? {};

    if (puoPagare && await accredita(attore, -stato.totale, causale ?? game.i18n.localize("CPRX.HomeReason"))) {
      await segnaMovimento(attore, {
        id: foundry.utils.randomID(),
        quando: adesso(), mondo: oraMondo(),
        importo: -stato.totale,
        causale: causale ?? game.i18n.localize("CPRX.HomeReason"),
        controparte: game.i18n.localize("CPRX.HomeLandlord")
      });
      await attore.setFlag(MODULO, "casa", { ...attuale, ultimoPagamento: adesso(), ultimoPagamentoMondo: oraMondo() });
      pagati += 1;
    } else {
      await attore.setFlag(MODULO, "casa", {
        ...attuale,
        arretrati: (Number(attuale.arretrati) || 0) + 1
      });
      morosi += 1;
    }

    Agent.istanze.get(attore.id)?.aggiorna();
  }

  return { pagati, morosi };
}

/**
 * Le App a canone (`mensile: true` in `APP_ACQUISTABILI`) si pagano ogni primo
 * del mese finche' sono installate. Il Calendario la scadenza la mostrava gia',
 * ma nessuno la riscuoteva. Chi non ha i soldi non va sotto zero, come per
 * l'affitto: l'abbonamento decade e l'App si disinstalla. Resta comprata —
 * reinstallarla paga il mese, ed e' cosi' che si riattiva.
 */
async function rinnovaAbbonamenti(attore) {
  const installate = appInstallate(attore);
  for (const chiave of installate) {
    const def = APP_ACQUISTABILI[chiave];
    if (!def?.mensile || !(def.prezzo > 0)) continue;

    const causale = game.i18n.format("CPRX.SubscriptionReason", { app: def.nome });
    if (await accredita(attore, -def.prezzo, causale)) {
      await segnaMovimento(attore, {
        id: foundry.utils.randomID(),
        quando: adesso(), mondo: oraMondo(),
        importo: -def.prezzo,
        causale,
        controparte: def.produttore ?? ""
      });
      continue;
    }

    await attore.setFlag(MODULO, "appInstallate",
      appInstallate(attore).filter(c => c !== chiave));
    await segnaAvviso(attore, {
      genere: "mese",
      titolo: game.i18n.format("CPRX.SubscriptionExpired", { app: def.nome }),
      testo: game.i18n.format("CPRX.SubscriptionExpiredText", { app: def.nome, prezzo: def.prezzo })
    });
  }

  // L'abbonamento a Elflines Online non e' l'App: l'Elftracker si compra una
  // volta, il gioco si paga ogni mese. Solo se l'account e' attivo, e solo
  // se il vitto non lo comprende gia'.
  const elo = statoElflines(attore);
  if (!elo || elo.vecchio || !elo.abbonamento || eloAbbonamentoIncluso(attore)) return;
  const causale = game.i18n.localize("CPRX.EloSubscriptionReason");
  if (await accredita(attore, -ELO_ABBONAMENTO, causale)) {
    await segnaMovimento(attore, {
      id: foundry.utils.randomID(),
      quando: adesso(), mondo: oraMondo(),
      importo: -ELO_ABBONAMENTO,
      causale,
      controparte: "Segotari"
    });
    return;
  }
  // L'oggetto intero, non solo la chiave: non conta che `setFlag` fonda.
  await attore.setFlag(MODULO, "elflines", { ...attore.getFlag(MODULO, "elflines"), abbonamento: false });
  await segnaAvviso(attore, {
    genere: "mese",
    app: "elflines",
    icona: "fa-solid fa-dungeon",
    titolo: game.i18n.localize("CPRX.EloSubscriptionExpired"),
    testo: game.i18n.format("CPRX.EloSubscriptionExpiredText", { prezzo: ELO_ABBONAMENTO })
  });
}
