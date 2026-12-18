/**
 * La banca: il registro dei movimenti, le richieste di soldi e le
 * scadenze del mese. Il saldo sta sulla scheda, non qui.
 * Fino alla 0.20 stava in rete.js.
 */

import {
  APP_ACQUISTABILI, MODULO, TIPO
} from "./common.js";
import {
  normalizzaNumero
} from "./network.js";
import {
  identitaMaster, identitaMasterTutte, scriviIdentitaMaster
} from "./npcs.js";
import {
  limiteFilo
} from "./archive.js";
import {
  traffico
} from "./traffic.js";
import {
  trafficoMaster
} from "./calls.js";
import {
  statoCasa
} from "./housing.js";
import {
  ELO_ABBONAMENTO, eloAbbonamentoIncluso, statoElflines
} from "./elflines.js";
import {
  appInstallate
} from "./data.js";

/* --- banca ------------------------------------------------------------ */

/**
 * I soldi restano dove sono sempre stati: `system.wealth.value` sulla scheda.
 * La Banca non tiene un secondo saldo — sarebbe una seconda verita' destinata
 * a divergere dalla prima. Tiene il **registro**: chi ha mosso quanto, quando
 * e perche'. Il saldo si legge sempre dalla scheda.
 */
export function movimenti(attore) {
  const dati = attore?.getFlag(MODULO, "banca");
  return Array.isArray(dati) ? dati : [];
}

/**
 * Scrive un movimento sul registro di una scheda. Serve possederla: dal lato
 * di chi non la possiede il movimento viaggia come ordine di servizio e lo
 * scrive il client eletto, come per ogni altra conseguenza a distanza.
 */
export async function segnaMovimento(attore, voce) {
  if (!attore?.isOwner) return false;

  const voci = movimenti(attore);
  if (voci.some(v => v.id === voce.id)) return true;

  voci.push(voce);
  const limite = limiteFilo();
  await attore.setFlag(MODULO, "banca", voci.length > limite ? voci.slice(-limite) : voci);
  return true;
}

/* --- le richieste di soldi ------------------------------------------- */

/**
 * «Richiedi» manda un SMS, e l'SMS porta anche `richiesta: { importo,
 * causale }`: chi lo riceve trova la richiesta nella Banca e la paga con un
 * tocco, invece di ricopiare a mano numero e cifra. Pagare non e' automatico
 * — chi riceve decide — e per questo una richiesta falsa non toglie niente a
 * nessuno: riempie un modulo che va confermato.
 *
 * Il segno di chiusura (pagata o ignorata) sta in `richiesteChiuse`, un
 * elenco di `idVoce` come `zpostLette`, potato su quello che l'archivio ha
 * ancora.
 */
export function richiesteChiuse(attore) {
  return new Set(attore?.getFlag?.(MODULO, "richiesteChiuse") ?? []);
}

export function eRichiesta(voce) {
  return voce?.tipo === TIPO.SMS && !voce.idGruppo
    && Number(voce.richiesta?.importo) > 0;
}

/** Le richieste ricevute e non ancora chiuse, dalla piu' recente. */
export function richiesteAperte(attore) {
  if (!attore) return [];
  const chiuse = richiesteChiuse(attore);
  return traffico(attore)
    .filter(v => eRichiesta(v) && v.daAttore !== attore.id && !chiuse.has(v.idVoce))
    .sort((a, b) => (b.quando ?? 0) - (a.quando ?? 0));
}

export async function chiudiRichiesta(attore, idVoce) {
  if (!attore?.isOwner || !idVoce) return;
  const chiuse = richiesteChiuse(attore);
  if (chiuse.has(idVoce)) return;
  const vive = new Set(traffico(attore).filter(eRichiesta).map(v => v.idVoce));
  const resta = [...chiuse].filter(id => vive.has(id));
  resta.push(idVoce);
  await attore.setFlag(MODULO, "richiesteChiuse", resta);
}

/**
 * Le richieste di soldi arrivate ai PNG del master. Un PNG non ha una
 * scheda e quindi un portafogli: «Paga» accredita direttamente chi ha
 * chiesto, come ogni pagamento del master, e il master possiede ogni
 * scheda. Senza `id` le guarda tutte, perche' la Banca della console
 * mostra le richieste di ogni PNG; ogni voce porta `_identita`, l'id del
 * PNG a cui e' arrivata.
 */
export function richiesteAlMaster(id = null) {
  const elenco = id ? [identitaMaster(id)] : identitaMasterTutte();
  const voci = [];
  for (const identita of elenco) {
    const mio = identita.numero;
    if (!mio) continue;
    const chiuse = new Set(identita.richiesteChiuse);
    for (const v of trafficoMaster(identita.id)) {
      if (!eRichiesta(v) || normalizzaNumero(v.da) === mio || chiuse.has(v.idVoce)) continue;
      if (normalizzaNumero(v.a) !== mio) continue;
      voci.push({ ...v, _identita: identita.id });
    }
  }
  return voci.sort((a, b) => (b.quando ?? 0) - (a.quando ?? 0));
}

export async function chiudiRichiestaMaster(idVoce, id = null) {
  const master = identitaMaster(id);
  if (!idVoce || !master.id || master.richiesteChiuse.includes(idVoce)) return;
  const vive = new Set(trafficoMaster(master.id).filter(eRichiesta).map(v => v.idVoce));
  await scriviIdentitaMaster({
    richiesteChiuse: [...master.richiesteChiuse.filter(i => vive.has(i)), idVoce]
  }, master.id);
}

/**
 * Cosa ti verra' addebitato il primo del mese: lo stesso conto di
 * `riscuotiMese()` e `rinnovaAbbonamenti()`, letto prima che succeda. Non
 * tiene niente di suo — se una di quelle due cambia, questa va cambiata con
 * loro.
 */
export function scadenzeDelMese(attore) {
  const voci = [];
  const casa = statoCasa(attore);
  voci.push({ chiave: "casa", importo: casa.corporativo ? 0 : casa.totale, gratis: casa.corporativo });

  for (const chiave of appInstallate(attore)) {
    const def = APP_ACQUISTABILI[chiave];
    if (def?.mensile && def.prezzo > 0) voci.push({ chiave: `app:${chiave}`, nome: def.nome, importo: def.prezzo });
  }

  const elo = statoElflines(attore);
  if (elo && !elo.vecchio && elo.abbonamento) {
    const incluso = eloAbbonamentoIncluso(attore);
    voci.push({ chiave: "elflines", importo: incluso ? 0 : ELO_ABBONAMENTO, incluso });
  }

  return {
    voci,
    totale: voci.reduce((s, v) => s + v.importo, 0),
    arretrati: casa.arretrati,
    arretratoImporto: casa.corporativo ? 0 : casa.arretrati * casa.totale
  };
}
