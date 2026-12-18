/**
 * I PNG del master: chi sono, il loro archivio, i loro numeri.
 * Fino alla 0.20 stava in rete.js.
 */

import {
  MODULO, inCoda
} from "./common.js";
import {
  attorePerNumero, normalizzaNumero, prefissoNumeri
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
export function pulisciIdentita(dati, id) {
  return {
    id: dati?.id || id || foundry.utils.randomID(),
    nome: dati?.nome ?? "",
    numero: normalizzaNumero(dati?.numero ?? "") || "",
    filo: Array.isArray(dati?.filo) ? dati.filo : [],
    // Le mail gia' aperte dalla console: la stessa regola di `zpostLette`,
    // una per una e non per filo.
    mailLette: Array.isArray(dati?.mailLette) ? dati.mailLette : [],
    // Le richieste di soldi a questo numero gia' pagate o rifiutate.
    richiesteChiuse: Array.isArray(dati?.richiesteChiuse) ? dati.richiesteChiuse : [],
    // I messaggi letti dalla console, per filo: la stessa forma di `letti`
    // su un Agent — `{ chiave: quando }`, numero o `g:<id>`.
    letti: (dati?.letti && typeof dati.letti === "object") ? dati.letti : {}
  };
}

/** Tutta l'impostazione, gia' nella forma nuova. */
function datiMaster() {
  const grezzi = game.settings.get(MODULO, "identitaMaster") ?? {};
  if (Array.isArray(grezzi.identita)) {
    const identita = grezzi.identita.map(d => pulisciIdentita(d));
    const attiva = identita.some(i => i.id === grezzi.attiva) ? grezzi.attiva : (identita[0]?.id ?? null);
    return { identita, attiva };
  }
  // La forma di prima: un numero libero solo. Diventa la prima identita'.
  const vecchia = (grezzi.nome || grezzi.numero || grezzi.filo?.length)
    ? [pulisciIdentita(grezzi, "libero")]
    : [];
  return { identita: vecchia, attiva: vecchia[0]?.id ?? null };
}

async function scriviDatiMaster(dati) {
  return game.settings.set(MODULO, "identitaMaster", {
    identita: dati.identita, attiva: dati.attiva ?? null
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
export const NON_SCRIVERE = Symbol("nonScrivere");

export function modificaDatiMaster(cambia) {
  return inCoda("png", async () => {
    const dati = datiMaster();
    const esito = await cambia(dati);
    if (esito === NON_SCRIVERE) return null;
    const scritto = await scriviDatiMaster(dati);
    return esito === undefined ? scritto : esito;
  });
}

export function identitaMasterTutte() {
  return datiMaster().identita;
}

/**
 * L'identita' attiva, o quella con questo id. Senza identita' torna un
 * guscio vuoto — `numero: ""` — cosi' chi la legge non deve controllare
 * `null` prima di chiedere il nome.
 */
export function identitaMaster(id = null) {
  const dati = datiMaster();
  const cerca = id ?? dati.attiva;
  return dati.identita.find(i => i.id === cerca) ?? { ...pulisciIdentita({}, "guscio"), id: null };
}

/** L'identita' del master che ha questo numero, o `null`. */
export function identitaPerNumero(grezzo) {
  const numero = normalizzaNumero(grezzo);
  if (!numero) return null;
  return identitaMasterTutte().find(i => i.numero === numero) ?? null;
}

/** I numeri di tutti i PNG del master. */
export function numeriMaster() {
  return new Set(identitaMasterTutte().map(i => i.numero).filter(Boolean));
}

/**
 * Scrive su un'identita' — quella attiva se non si dice quale. Se quella
 * identita' non c'e', ne nasce una solo se la scrittura porta un numero:
 * segnare letto un filo quando non c'e' nessun PNG non deve lasciare un
 * PNG senza nome e senza numero nell'elenco.
 */
export function scriviIdentitaMaster(parziale, id = null) {
  return modificaDatiMaster((dati) => {
    const cerca = id ?? dati.attiva;
    const indice = dati.identita.findIndex(i => i.id === cerca);
    if (indice >= 0) {
      dati.identita[indice] = pulisciIdentita({ ...dati.identita[indice], ...parziale });
      return undefined;
    }
    if (!normalizzaNumero(parziale?.numero)) return NON_SCRIVERE;
    const nuova = pulisciIdentita({ ...parziale, id: cerca ?? undefined });
    dati.identita.push(nuova);
    if (!dati.attiva) dati.attiva = nuova.id;
    return undefined;
  });
}

/** Un PNG nuovo: nasce attivo, perche' lo si crea per scriverci subito. */
export function aggiungiIdentitaMaster({ nome = "", numero = "" } = {}) {
  return modificaDatiMaster((dati) => {
    const nuova = pulisciIdentita({ nome, numero });
    dati.identita.push(nuova);
    dati.attiva = nuova.id;
    return nuova;
  });
}

export async function attivaIdentitaMaster(id) {
  await modificaDatiMaster((dati) => {
    if (!dati.identita.some(i => i.id === id) || dati.attiva === id) return NON_SCRIVERE;
    dati.attiva = id;
    return undefined;
  });
}

/**
 * Toglie un PNG e il suo archivio. Le copie sulle schede dei giocatori
 * restano — come cancellare una chat — ma da li' quel numero non risponde
 * piu': scrivergli torna «numero inesistente».
 */
export async function eliminaIdentitaMaster(id) {
  await modificaDatiMaster((dati) => {
    dati.identita = dati.identita.filter(i => i.id !== id);
    if (dati.attiva === id) dati.attiva = dati.identita[0]?.id ?? null;
    return undefined;
  });
}

/**
 * Un numero e' libero per un PNG se non e' di un attore e non e' gia' di
 * un altro PNG. `tranne` e' l'identita' che si sta modificando: il suo
 * numero e' gia' suo.
 */
export function numeroMasterLibero(numero, tranne = null) {
  const n = normalizzaNumero(numero);
  if (!n) return false;
  if (attorePerNumero(n)) return false;
  return !identitaMasterTutte().some(i => i.numero === n && i.id !== tranne);
}

/** Un numero a caso che non sia di nessuno, per un PNG nuovo. */
export function numeroMasterProposto() {
  const prefisso = prefissoNumeri();
  for (let passo = 0; passo < 10000; passo++) {
    const candidato = `${prefisso}-${String(Math.floor(Math.random() * 10000)).padStart(4, "0")}`;
    if (numeroMasterLibero(candidato)) return candidato;
  }
  return "";
}

/**
 * La voce tocca questa identita'? Da lei, a lei, o lei fra i membri di un
 * gruppo. E' la regola con cui il postino sceglie in quale archivio
 * scrivere, e con cui `trafficoMaster()` sceglie le buste ancora in giro.
 */
export function voceDiIdentita(voce, identita) {
  const mio = identita?.numero;
  if (!mio) return false;
  if (normalizzaNumero(voce.da) === mio || normalizzaNumero(voce.a) === mio) return true;
  return Array.isArray(voce.membri) && voce.membri.some(n => normalizzaNumero(n) === mio);
}
