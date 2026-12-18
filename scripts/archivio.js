/**
 * L'archivio della posta sulla scheda (`posta`, una chiave per voce).
 * Fino alla 0.20 stava in rete.js.
 */

import {
  MODULO, inCoda
} from "./comune.js";

/* --- archivio sulla scheda ------------------------------------------- */

export function limiteFilo() {
  const valore = Number(game.settings.get(MODULO, "limiteFilo"));
  return Number.isFinite(valore) && valore > 0 ? valore : 300;
}

/*
 * L'archivio sta nel flag `posta`, **una voce per chiave**: `{ idVoce: voce }`.
 * Fino alla 0.19.2 era il flag `filo`, un elenco, e Foundry un elenco
 * cambiato lo rimanda tutto: ogni messaggio spediva a ogni client l'archivio
 * intero di due schede, novanta kilobyte l'una ad archivio pieno. Con una
 * chiave per voce un messaggio nuovo viaggia da solo, e togliere le voci piu'
 * vecchie e' una riga `-=` per voce. La lettura capisce tutte e due le
 * forme; la vecchia la converte `migraFilo()`, una volta per scheda.
 */

/** La chiave di una voce dentro `posta`: il suo `idVoce`, senza caratteri che Foundry legge come percorso. */
export function chiaveVoce(voce, ripiego = 0) {
  const id = String(voce?.idVoce ?? "").replace(/[^A-Za-z0-9_-]/g, "");
  return id || `v${Number(voce?.quando) || 0}_${ripiego}`;
}

/** L'archivio dai flag, dalla voce piu' vecchia. Legge la forma vecchia e la nuova, senza doppioni. */
export function vociFilo(flag) {
  const voci = new Map();
  const vecchio = Array.isArray(flag?.filo) ? flag.filo : [];
  vecchio.forEach((voce, i) => {
    if (voce && typeof voce === "object") voci.set(chiaveVoce(voce, i), voce);
  });
  const posta = flag?.posta;
  if (posta && typeof posta === "object" && !Array.isArray(posta)) {
    for (const [chiave, voce] of Object.entries(posta)) {
      if (voce && typeof voce === "object") voci.set(chiave, voce);
    }
  }
  return [...voci.values()].sort((a, b) => (Number(a.quando) || 0) - (Number(b.quando) || 0));
}

/** Da un elenco di voci al flag `posta`, tenendo le piu' recenti se c'e' un limite. */
export function postaDaVoci(voci, limite = 0) {
  const elenco = Array.isArray(voci) ? voci.filter(v => v && typeof v === "object") : [];
  const tenute = limite > 0 && elenco.length > limite ? elenco.slice(-limite) : elenco;
  const posta = {};
  tenute.forEach((voce, i) => { posta[chiaveVoce(voce, i)] = voce; });
  return posta;
}

/**
 * I cambiamenti da mandare a Foundry per aggiungere una voce a `posta`
 * togliendo le piu' vecchie oltre il limite. Torna `null` se non c'e' niente
 * da fare: la voce c'e' gia', o e' lei la piu' vecchia di troppo.
 */
export function cambiPerArchiviare(posta, voce, limite = 0) {
  const chiave = chiaveVoce(voce);
  const presenti = posta && typeof posta === "object" ? posta : {};
  if (presenti[chiave]) return null;
  const cambi = { [chiave]: voce };
  const tutte = [...Object.entries(presenti), [chiave, voce]]
    .sort(([, a], [, b]) => (Number(a?.quando) || 0) - (Number(b?.quando) || 0));
  if (limite > 0 && tutte.length > limite) {
    for (const [vecchia] of tutte.slice(0, tutte.length - limite)) {
      if (vecchia === chiave) return null;
      cambi[`-=${vecchia}`] = null;
    }
  }
  return cambi;
}

export function filo(attore) {
  return vociFilo({ filo: attore?.getFlag(MODULO, "filo"), posta: attore?.getFlag(MODULO, "posta") });
}

/**
 * Porta l'archivio della forma vecchia (il flag `filo`, un elenco) in quella
 * nuova. Un aggiornamento solo: la voce non resta mai in due posti, ne' in
 * nessuno. Lo fa il postino per tutte le schede all'avvio, e chiunque scriva
 * l'archivio di una scheda non ancora convertita.
 */
export function migraFilo(attore) {
  if (!attore?.isOwner || !Array.isArray(attore.getFlag(MODULO, "filo"))) return Promise.resolve(false);
  return inCoda(`filo:${attore.id}`, () => migraFiloOra(attore));
}

async function migraFiloOra(attore) {
  if (!Array.isArray(attore.getFlag(MODULO, "filo"))) return false;
  const posta = postaDaVoci(filo(attore), limiteFilo());
  const cambi = { [`flags.${MODULO}.-=filo`]: null };
  for (const chiave of Object.keys(attore.getFlag(MODULO, "posta") ?? {})) {
    if (!(chiave in posta)) cambi[`flags.${MODULO}.posta.-=${chiave}`] = null;
  }
  for (const [chiave, voce] of Object.entries(posta)) cambi[`flags.${MODULO}.posta.${chiave}`] = voce;
  await attore.update(cambi);
  return true;
}

/** Scrive una voce nell'archivio di un Agent. Serve possedere la scheda. */
export async function archivia(attore, voce) {
  if (!attore?.isOwner) return false;
  return inCoda(`filo:${attore.id}`, async () => {
    await migraFiloOra(attore);
    const cambi = cambiPerArchiviare(attore.getFlag(MODULO, "posta"), voce, limiteFilo());
    if (!cambi) return true;
    const aggiornamento = {};
    for (const [chiave, valore] of Object.entries(cambi)) aggiornamento[`flags.${MODULO}.posta.${chiave}`] = valore;
    await attore.update(aggiornamento);
    return true;
  });
}

/**
 * Toglie dall'archivio le voci per cui `togli(voce)` dice si'. Sparisce solo
 * dalla propria scheda: la copia dell'altro resta.
 */
export function togliDalFilo(attore, togli) {
  if (!attore?.isOwner) return Promise.resolve(false);
  return inCoda(`filo:${attore.id}`, async () => {
    await migraFiloOra(attore);
    const cambi = {};
    for (const [chiave, voce] of Object.entries(attore.getFlag(MODULO, "posta") ?? {})) {
      if (togli(voce)) cambi[`flags.${MODULO}.posta.-=${chiave}`] = null;
    }
    if (Object.keys(cambi).length) await attore.update(cambi);
    return true;
  });
}
