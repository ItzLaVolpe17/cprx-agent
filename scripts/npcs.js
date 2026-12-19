/**
 * I PNG del master: chi sono, il loro archivio, i loro numeri.
 * Fino alla 0.20 stava in rete.js.
 */

import {
  MODULE, inQueue
} from "./common.js";
import {
  actorForNumber, normalizeNumber, prefixNumbers
} from "./network.js";

/* --- le identita' del master ------------------------------------------ */

/**
 * Il master gioca piu' PNG, e molti non hanno una scheda: il fixer, la
 * centralinista di Arasaka, il ricettatore. Ognuno e' un'**identita'** —
 * un nome e un numero — con il **suo** archivio: messaggi, chiamate, mail,
 * i letti e le richieste di soldi chiuse. Due PNG non si leggono la posta a
 * vicenda, come due telefoni.
 *
 * L'impostazione `identitaMaster` tiene `{ identita: [...], attiva }`. La
 * forma vecchia — un oggetto solo con `nome`, `numero` e `filo` — si legge
 * come una lista di un'identita' con l'id fisso `libero`, cosi' chi
 * aggiorna non perde niente, e la prima scrittura la riscrive nuova.
 *
 * `identitaMaster()` torna **quella attiva**: e' il PNG con cui la console
 * sta scrivendo, e quasi tutti i chiamanti vogliono quello. Chi instrada —
 * il postino, `#rotta()`, gli avvisi — guarda invece **tutte**, con
 * `identitaPerNumero()`: un giocatore scrive al fixer anche mentre il
 * master sta parlando come la poliziotta.
 */
export function cleanIdentity(data, id) {
  return {
    id: data?.id || id || foundry.utils.randomID(),
    name: data?.name ?? "",
    number: normalizeNumber(data?.number ?? "") || "",
    thread: Array.isArray(data?.thread) ? data.thread : [],
    // Le mail gia' aperte dalla console: la stessa regola di `zpostLette`,
    // una per una e non per filo.
    mailRead: Array.isArray(data?.mailRead) ? data.mailRead : [],
    // Le richieste di soldi a questo numero gia' pagate o rifiutate.
    requestsClosed: Array.isArray(data?.requestsClosed) ? data.requestsClosed : [],
    // I messaggi letti dalla console, per filo: la stessa forma di `letti`
    // su un Agent — `{ chiave: quando }`, numero o `g:<id>`.
    readMarks: (data?.readMarks && typeof data.readMarks === "object") ? data.readMarks : {}
  };
}

/** Tutta l'impostazione, gia' nella forma nuova. */
function dataMaster() {
  const grezzi = game.settings.get(MODULE, "identityMaster") ?? {};
  if (Array.isArray(grezzi.identity)) {
    const identity = grezzi.identity.map(d => cleanIdentity(d));
    const active = identity.some(i => i.id === grezzi.active) ? grezzi.active : (identity[0]?.id ?? null);
    return { identity, active };
  }
  // La forma di prima: un numero libero solo. Diventa la prima identita'.
  const old = (grezzi.name || grezzi.number || grezzi.thread?.length)
    ? [cleanIdentity(grezzi, "free")]
    : [];
  return { identity: old, active: old[0]?.id ?? null };
}

async function writeDataMaster(data) {
  return game.settings.set(MODULE, "identityMaster", {
    identity: data.identity, active: data.active ?? null
  });
}

/**
 * Legge i PNG, li fa cambiare a `cambia` e li riscrive, **in coda**: il
 * postino che archivia una risposta e il master che segna letto lo stesso
 * filo riscrivevano tutti e due l'impostazione intera, e vinceva l'ultimo —
 * la risposta spariva dall'archivio del PNG. `cambia` lavora sui dati che
 * riceve e torna quello che chi chiama si aspetta; se torna `undefined`
 * senza aver cambiato niente si scrive lo stesso, e non costa niente.
 * Torna `NON_SCRIVERE` per fermarsi senza scrivere.
 */
export const NOT_WRITE = Symbol("notWrite");

export function editDataMaster(change) {
  return inQueue("npc", async () => {
    const data = dataMaster();
    const outcome = await change(data);
    if (outcome === NOT_WRITE) return null;
    const written = await writeDataMaster(data);
    return outcome === undefined ? written : outcome;
  });
}

export function identityMasterAll() {
  return dataMaster().identity;
}

/**
 * L'identita' attiva, o quella con questo id. Senza identita' torna un
 * guscio vuoto — `numero: ""` — cosi' chi la legge non deve controllare
 * `null` prima di chiedere il nome.
 */
export function identityMaster(id = null) {
  const data = dataMaster();
  const search = id ?? data.active;
  return data.identity.find(i => i.id === search) ?? { ...cleanIdentity({}, "guscio"), id: null };
}

/** L'identita' del master che ha questo numero, o `null`. */
export function identityForNumber(raw) {
  const number = normalizeNumber(raw);
  if (!number) return null;
  return identityMasterAll().find(i => i.number === number) ?? null;
}

/** I numeri di tutti i PNG del master. */
export function numbersMaster() {
  return new Set(identityMasterAll().map(i => i.number).filter(Boolean));
}

/**
 * Scrive su un'identita' — quella attiva se non si dice quale. Se quella
 * identita' non c'e', ne nasce una solo se la scrittura porta un numero:
 * segnare letto un filo quando non c'e' nessun PNG non deve lasciare un
 * PNG senza nome e senza numero nell'elenco.
 */
export function writeIdentityMaster(parziale, id = null) {
  return editDataMaster((data) => {
    const search = id ?? data.active;
    const index = data.identity.findIndex(i => i.id === search);
    if (index >= 0) {
      data.identity[index] = cleanIdentity({ ...data.identity[index], ...parziale });
      return undefined;
    }
    if (!normalizeNumber(parziale?.number)) return NOT_WRITE;
    const fresh = cleanIdentity({ ...parziale, id: search ?? undefined });
    data.identity.push(fresh);
    if (!data.active) data.active = fresh.id;
    return undefined;
  });
}

/** Un PNG nuovo: nasce attivo, perche' lo si crea per scriverci subito. */
export function addIdentityMaster({ name = "", number = "" } = {}) {
  return editDataMaster((data) => {
    const fresh = cleanIdentity({ name, number });
    data.identity.push(fresh);
    data.active = fresh.id;
    return fresh;
  });
}

export async function activeIdentityMaster(id) {
  await editDataMaster((data) => {
    if (!data.identity.some(i => i.id === id) || data.active === id) return NOT_WRITE;
    data.active = id;
    return undefined;
  });
}

/**
 * Toglie un PNG e il suo archivio. Le copie sulle schede dei giocatori
 * restano — come cancellare una chat — ma da li' quel numero non risponde
 * piu': scrivergli torna «numero inesistente».
 */
export async function removeIdentityMaster(id) {
  await editDataMaster((data) => {
    data.identity = data.identity.filter(i => i.id !== id);
    if (data.active === id) data.active = data.identity[0]?.id ?? null;
    return undefined;
  });
}

/**
 * Un numero e' libero per un PNG se non e' di un attore e non e' gia' di
 * un altro PNG. `tranne` e' l'identita' che si sta modificando: il suo
 * numero e' gia' suo.
 */
export function numberMasterFree(number, tranne = null) {
  const n = normalizeNumber(number);
  if (!n) return false;
  if (actorForNumber(n)) return false;
  return !identityMasterAll().some(i => i.number === n && i.id !== tranne);
}

/** Un numero a caso che non sia di nessuno, per un PNG nuovo. */
export function numberMasterProposed() {
  const prefix = prefixNumbers();
  for (let step = 0; step < 10000; step++) {
    const candidate = `${prefix}-${String(Math.floor(Math.random() * 10000)).padStart(4, "0")}`;
    if (numberMasterFree(candidate)) return candidate;
  }
  return "";
}

/**
 * La voce tocca questa identita'? Da lei, a lei, o lei fra i membri di un
 * gruppo. E' la regola con cui il postino sceglie in quale archivio
 * scrivere, e con cui `trafficoMaster()` sceglie le buste ancora in giro.
 */
export function entryOfIdentity(entry, identity) {
  const mio = identity?.number;
  if (!mio) return false;
  if (normalizeNumber(entry.from) === mio || normalizeNumber(entry.to) === mio) return true;
  return Array.isArray(entry.members) && entry.members.some(n => normalizeNumber(n) === mio);
}
