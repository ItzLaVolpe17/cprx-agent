/**
 * La sessione: quando e' cominciata e cosa e' successo da allora.
 * Fino alla 0.20 stava in personaggio.js.
 */

import {
  MODULO, TIPO, adesso, trovaEddies
} from "./common.js";
import {
  elencoGiocatori
} from "./network.js";
import {
  oraMondo
} from "./clock.js";
import {
  sonoIlPostino
} from "./postman.js";
import {
  trovaReputazione
} from "./reputation.js";

/* ------------------------------------------------------------------ */
/* La sessione                                                          */
/*                                                                      */
/* Il riepilogo della console: cosa e' successo al tavolo da quando la  */
/* sessione e' cominciata. Non tiene un registro suo — legge quelli che */
/* ci sono gia' (banca, filo, ledger del sistema) e li taglia sull'ora  */
/* d'inizio. L'unica cosa scritta e' quell'ora, piu' una fotografia di  */
/* soldi e REP: il ledger della reputazione non ha date, e senza la     */
/* fotografia «quanta REP stasera» non si saprebbe.                     */
/* ------------------------------------------------------------------ */

/**
 * Dopo quanto una sessione si considera finita. Al primo avvio di un GM,
 * se l'ultima e' cominciata prima di cosi', ne comincia una nuova da sola:
 * una sessione non dura dodici ore, e un master che si scorda di premere
 * «nuova sessione» non deve trovarsi il riepilogo di tre serate insieme.
 */
export const SESSIONE_SCADE = 12 * 60 * 60 * 1000;

export function sessioneCorrente() {
  const dati = game.settings.get(MODULO, "sessione");
  return dati && Number.isFinite(dati.inizio) ? dati : null;
}

/** Comincia una sessione adesso: l'ora, e la fotografia del tavolo. */
export async function nuovaSessione() {
  if (!game.user.isGM) return null;
  const eddies = {};
  const rep = {};
  for (const attore of elencoGiocatori()) {
    eddies[attore.id] = trovaEddies(attore).valore;
    rep[attore.id] = trovaReputazione(attore).valore;
  }
  const dati = { inizio: adesso(), mondo: oraMondo(), eddies, rep };
  await game.settings.set(MODULO, "sessione", dati);
  return dati;
}

/** Al primo avvio del postino: se l'ultima sessione e' vecchia, ne apre una. */
export async function sessioneAutomatica(adesso = adesso()) {
  if (!game.user.isGM || !sonoIlPostino()) return;
  const sessione = sessioneCorrente();
  if (sessione && adesso - sessione.inizio < SESSIONE_SCADE) return;
  await nuovaSessione();
}

/**
 * Il riassunto di un personaggio da un istante in poi. Pura: riceve i
 * registri gia' letti, e `verifica-sessione.cjs` la prova cosi'.
 *
 * Tutto si taglia su `quando` — l'ora vera — e non su `mondo`: la sessione
 * e' una serata al tavolo, e in una serata il master puo' far passare un
 * mese di gioco o nemmeno un minuto.
 *
 * Una chiamata conta una volta sola, anche se nel filo e' una catena di
 * squillo, risposta e chiusura. Le voci senza `quando` sono di prima.
 */
export function riassuntoSessione({ id, banca = [], filo = [], eddies = {}, rep = {} } = {}, inizio = 0) {
  const dopo = (v) => Number.isFinite(v?.quando) && v.quando >= inizio;

  const movimenti = banca.filter(dopo)
    .map(v => ({ importo: Number(v.importo) || 0, causale: v.causale ?? "", controparte: v.controparte ?? "", quando: v.quando }))
    .filter(v => v.importo !== 0)
    .sort((a, b) => a.quando - b.quando);
  const entrate = movimenti.filter(v => v.importo > 0).reduce((somma, v) => somma + v.importo, 0);
  const uscite = movimenti.filter(v => v.importo < 0).reduce((somma, v) => somma - v.importo, 0);

  const sms = { inviati: 0, ricevuti: 0 };
  const mail = { inviate: 0, ricevute: 0 };
  const chiamate = new Set();
  const visti = new Set();
  for (const v of filo) {
    if (!dopo(v)) continue;
    // La stessa voce puo' stare due volte se la giacenza e' passata due
    // volte prima di essere archiviata: si conta per `idVoce`.
    if (v.idVoce) {
      if (visti.has(v.idVoce)) continue;
      visti.add(v.idVoce);
    }
    const mia = v.daAttore === id;
    if (v.tipo === TIPO.SMS) sms[mia ? "inviati" : "ricevuti"] += 1;
    else if (v.tipo === TIPO.EMAIL) mail[mia ? "inviate" : "ricevute"] += 1;
    else if (v.tipo === TIPO.CHIAMATA && v.idChiamata) chiamate.add(v.idChiamata);
  }

  const differenza = (prima, adesso) =>
    Number.isFinite(prima) && Number.isFinite(adesso) ? adesso - prima : null;
  const deltaEddies = differenza(eddies.inizio, eddies.ora);
  const deltaRep = differenza(rep.inizio, rep.ora);

  return {
    movimenti, entrate, uscite, deltaEddies, deltaRep, sms, mail,
    chiamate: chiamate.size,
    attivo: movimenti.length > 0 || sms.inviati + sms.ricevuti + mail.inviate + mail.ricevute > 0
      || chiamate.size > 0 || !!deltaEddies || !!deltaRep
  };
}
