/**
 * La banca: il registro dei movimenti, le richieste di soldi e le
 * scadenze del mese. Il saldo sta sulla scheda, non qui.
 * Fino alla 0.20 stava in rete.js.
 */

import {
  APP_PURCHASABLE, MODULE, TYPE
} from "./common.js";
import {
  normalizeNumber
} from "./network.js";
import {
  identityMaster, identityMasterAll, writeIdentityMaster
} from "./npcs.js";
import {
  limitThread
} from "./archive.js";
import {
  traffic
} from "./traffic.js";
import {
  trafficMaster
} from "./calls.js";
import {
  statusHousing
} from "./housing.js";
import {
  ELO_SUBSCRIPTION, eloSubscriptionIncluded, statusElflines
} from "./elflines.js";
import {
  appInstalled
} from "./data.js";

/* --- banca ------------------------------------------------------------ */

/**
 * I soldi restano dove sono sempre stati: `system.wealth.value` sulla scheda.
 * La Banca non tiene un secondo saldo — sarebbe una seconda verita' destinata
 * a divergere dalla prima. Tiene il **registro**: chi ha mosso quanto, quando
 * e perche'. Il saldo si legge sempre dalla scheda.
 */
export function movements(actor) {
  const data = actor?.getFlag(MODULE, "bank");
  return Array.isArray(data) ? data : [];
}

/**
 * Scrive un movimento sul registro di una scheda. Serve possederla: dal lato
 * di chi non la possiede il movimento viaggia come ordine di servizio e lo
 * scrive il client eletto, come per ogni altra conseguenza a distanza.
 */
export async function markMovement(actor, entry) {
  if (!actor?.isOwner) return false;

  const entries = movements(actor);
  if (entries.some(v => v.id === entry.id)) return true;

  entries.push(entry);
  const limit = limitThread();
  await actor.setFlag(MODULE, "bank", entries.length > limit ? entries.slice(-limit) : entries);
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
export function requestsClosed(actor) {
  return new Set(actor?.getFlag?.(MODULE, "requestsClosed") ?? []);
}

export function eRequest(entry) {
  return entry?.type === TYPE.SMS && !entry.idGroup
    && Number(entry.request?.amount) > 0;
}

/** Le richieste ricevute e non ancora chiuse, dalla piu' recente. */
export function requestsOpen(actor) {
  if (!actor) return [];
  const closed = requestsClosed(actor);
  return traffic(actor)
    .filter(v => eRequest(v) && v.fromActor !== actor.id && !closed.has(v.idEntry))
    .sort((a, b) => (b.when ?? 0) - (a.when ?? 0));
}

export async function closeRequest(actor, idEntry) {
  if (!actor?.isOwner || !idEntry) return;
  const closed = requestsClosed(actor);
  if (closed.has(idEntry)) return;
  const lives = new Set(traffic(actor).filter(eRequest).map(v => v.idEntry));
  const stays = [...closed].filter(id => lives.has(id));
  stays.push(idEntry);
  await actor.setFlag(MODULE, "requestsClosed", stays);
}

/**
 * Le richieste di soldi arrivate ai PNG del master. Un PNG non ha una
 * scheda e quindi un portafogli: «Paga» accredita direttamente chi ha
 * chiesto, come ogni pagamento del master, e il master possiede ogni
 * scheda. Senza `id` le guarda tutte, perche' la Banca della console
 * mostra le richieste di ogni PNG; ogni voce porta `_identita`, l'id del
 * PNG a cui e' arrivata.
 */
export function requestsToMaster(id = null) {
  const list = id ? [identityMaster(id)] : identityMasterAll();
  const entries = [];
  for (const identity of list) {
    const mio = identity.number;
    if (!mio) continue;
    const closed = new Set(identity.requestsClosed);
    for (const v of trafficMaster(identity.id)) {
      if (!eRequest(v) || normalizeNumber(v.from) === mio || closed.has(v.idEntry)) continue;
      if (normalizeNumber(v.to) !== mio) continue;
      entries.push({ ...v, _identity: identity.id });
    }
  }
  return entries.sort((a, b) => (b.when ?? 0) - (a.when ?? 0));
}

export async function closeRequestMaster(idEntry, id = null) {
  const master = identityMaster(id);
  if (!idEntry || !master.id || master.requestsClosed.includes(idEntry)) return;
  const lives = new Set(trafficMaster(master.id).filter(eRequest).map(v => v.idEntry));
  await writeIdentityMaster({
    requestsClosed: [...master.requestsClosed.filter(i => lives.has(i)), idEntry]
  }, master.id);
}

/**
 * Cosa ti verra' addebitato il primo del mese: lo stesso conto di
 * `riscuotiMese()` e `rinnovaAbbonamenti()`, letto prima che succeda. Non
 * tiene niente di suo — se una di quelle due cambia, questa va cambiata con
 * loro.
 */
export function dueDatesOfMonth(actor) {
  const entries = [];
  const housing = statusHousing(actor);
  entries.push({ key: "housing", amount: housing.corporate ? 0 : housing.total, free: housing.corporate });

  for (const key of appInstalled(actor)) {
    const def = APP_PURCHASABLE[key];
    if (def?.monthly && def.price > 0) entries.push({ key: `app:${key}`, name: def.name, amount: def.price });
  }

  const elo = statusElflines(actor);
  if (elo && !elo.old && elo.subscription) {
    const included = eloSubscriptionIncluded(actor);
    entries.push({ key: "elflines", amount: included ? 0 : ELO_SUBSCRIPTION, included });
  }

  return {
    entries,
    total: entries.reduce((s, v) => s + v.amount, 0),
    arrears: housing.arrears,
    arrearAmount: housing.corporate ? 0 : housing.arrears * housing.total
  };
}
