/**
 * La prima accensione e il ripristino.
 * Fino alla 0.20 stava in personaggio.js.
 */

import {
  MODULO
} from "./common.js";

/* --- la prima accensione ---------------------------------------------- */

/**
 * Un Agent appena tirato fuori dalla scatola non e' il telefono di nessuno:
 * non sa come ti chiami, che sfondo vuoi, dove abiti. Prima di lasciarti
 * entrare fa la stessa cosa che fa un telefono vero — chiede.
 *
 * Il segno che l'ha gia' fatto e' il flag `setup`. E' una sola chiave e non
 * un conto dei passi: mezzo setup non esiste, o l'hai finito o lo rifai.
 *
 * Le domande sono quelle a cui il modulo sa gia' rispondere da solo se non
 * gliele fai — handle, saluto, tema, sfondo, alloggio, vitto, Agent interno.
 * Nessuna e' una meccanica nuova: e' la stessa roba delle Impostazioni e di
 * Casa, chiesta una volta invece che cercata in due schermate.
 */
export const SETUP_PASSI = ["avvio", "identita", "aspetto", "casa", "dispositivo"];

/**
 * Nomi di strada da cui pescare, per chi al passo dell'identita' resta a
 * guardare il campo vuoto. Sono un suggerimento, non una scelta: il campo
 * resta scrivibile e la pillola lo riempie e basta.
 *
 * Sono un **elenco chiuso** spedito col modulo, come gli sfondi, e non si
 * traducono: un nome di strada e' un nome proprio.
 */
const HANDLE_SUGGERITI = [
  "Nomad", "Static", "Vixen", "Crash", "Halo", "Fuse", "Nyx", "Rook",
  "Ghost", "Sable", "Wire", "Cinder", "Vega", "Ronin", "Echo", "Kestrel",
  "Molotov", "Zenit", "Bishop", "Onyx", "Rasp", "Vetro", "Quarzo", "Lupo"
];

/** Quanti suggerimenti si mostrano. */
const HANDLE_QUANTI = 6;

/**
 * Sei nomi, sempre gli stessi per quel personaggio: nascono dal suo
 * identificativo, come il seriale e come l'onda del braindance. Sei nomi che
 * cambiano a ogni ridisegno sarebbero una slot machine, non un suggerimento.
 */
export function handleSuggeriti(attore) {
  const testo = String(attore?.id ?? "");
  let seme = 7;
  for (let i = 0; i < testo.length; i++) seme = (seme * 31 + testo.charCodeAt(i)) % 2147483647;

  const rimasti = HANDLE_SUGGERITI.slice();
  const scelti = [];
  while (scelti.length < HANDLE_QUANTI && rimasti.length) {
    seme = (seme * 1103515245 + 12345) % 2147483648;
    scelti.push(rimasti.splice(seme % rimasti.length, 1)[0]);
  }
  return scelti;
}

export function setupFatto(attore) {
  // Una volta che il setup e' cominciato decide solo il flag. Senza questo
  // ramo il primo passo si sabotava da solo: scrivi l'handle, l'euristica
  // qui sotto vede un Agent «gia' usato» e ti butta fuori a meta' giro.
  const segno = attore?.getFlag(MODULO, "setup");
  if (segno) return segno.fatto === true;

  // Un Agent gia' usato non si fa riconfigurare: il setup e' arrivato dopo,
  // e senza questo controllo il primo aggiornamento avrebbe messo la
  // schermata di benvenuto davanti a chi gioca con quel telefono da mesi.
  // Basta un segno di vita — un handle scritto, una voce in rubrica, un
  // messaggio in archivio.
  const dati = attore?.flags?.[MODULO] ?? {};
  return !!(dati.handle || dati.nomeVero
    || (Array.isArray(dati.contatti) && dati.contatti.length)
    || (Array.isArray(dati.filo) && dati.filo.length));
}

/**
 * Il ripristino: il telefono torna come appena comprato e riparte dal setup.
 *
 * Cancella quello che sta **sul dispositivo** — identita', preferenze,
 * rubrica, note, lavori, archivio, registro della banca. Non tocca la scheda
 * del personaggio (eddies e reputazione sono suoi, non del telefono) e non
 * tocca le App comprate: quelle sono pagate, e un ripristino non ti
 * ripresenta il conto. Si riscaricano da sole, come dopo un Agent bruciato.
 */
const CHIAVI_RIPRISTINO = [
  "setup", "handle", "nomeVero", "saluto", "gps", "agentInterno", "sfondo",
  "contatti", "note", "lavori", "banca", "filo", "posta", "letti", "chiamateViste", "zpostLette",
  "richiesteChiuse", "casa", "corp", "calendario", "downtime",
  "fortify", "medscan", "ziggurat", "watchbox", "brainwasher", "bigiaaa",
  "hustool", "roachrace", "elflines", "sentinel", "patchpro", "braindance",
  "gladiatore", "bannerVisto", "alex", "fortifyStorico"
];

export async function ripristinaAgent(attore) {
  if (!attore?.isOwner) return false;
  const cancella = {};
  for (const chiave of CHIAVI_RIPRISTINO) cancella[`flags.${MODULO}.-=${chiave}`] = null;
  await attore.update(cancella);
  return true;
}
