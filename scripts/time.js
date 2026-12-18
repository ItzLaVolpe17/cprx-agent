/**
 * Il calendario, il tempo morto, gli avvisi e le conseguenze del tempo
 * che passa.
 * Fino alla 0.20 stava in personaggio.js (`avanzaTempo()` in meccaniche.js).
 */

import {
  MODULO, adesso, inCoda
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
  riscuotiMese
} from "./month.js";

/* --- calendario e downtime -------------------------------------------- */

export const ORA = 3600;
export const GIORNO = 24 * ORA;
export const SETTIMANA = 7 * GIORNO;

/**
 * Foundry conta il tempo in secondi da uno zero senza data: `worldTime` e'
 * un contatore, non un calendario. La data la fa questo blocco, mettendo
 * quello zero su un giorno vero — l'impostazione `dataZero`, di serie il
 * primo gennaio 2045, che e' l'anno in cui comincia Cyberpunk RED.
 *
 * I conti si fanno **in UTC**, e non e' pignoleria: con l'ora locale un
 * mondo giocato a cavallo del cambio dell'ora legale sposta la mezzanotte
 * di sessanta minuti, e i giorni cominciano a scivolare. `Date.UTC` piu' i
 * `getUTC*` tengono i giorni larghi esattamente 86400 secondi.
 *
 * Il resto — quanti giorni ha febbraio, i bisestili, che giorno della
 * settimana era — lo sa gia' `Date`. Non c'e' nessuna aritmetica di
 * calendario scritta a mano qui, ed e' voluto: e' il genere di codice che
 * sembra giusto per anni e poi sbaglia un anno su quattro.
 */
export function dataZero() {
  const scritta = String(game.settings.get(MODULO, "dataZero") ?? "").trim();
  const pezzi = /^(\d{1,5})-(\d{1,2})-(\d{1,2})$/.exec(scritta);
  if (!pezzi) return Date.UTC(2045, 0, 1);
  return Date.UTC(Number(pezzi[1]), Number(pezzi[2]) - 1, Number(pezzi[3]));
}

/** La data del mondo, come oggetto `Date` da leggere con i `getUTC*`. */
export function istante(secondi = null) {
  const t = secondi === null ? (game.time?.worldTime ?? 0) : secondi;
  return new Date(dataZero() + t * 1000);
}

/** `YYYY-MM-DD`: la chiave con cui un evento si aggancia a un giorno. */
export function chiaveGiorno(data) {
  const m = String(data.getUTCMonth() + 1).padStart(2, "0");
  const g = String(data.getUTCDate()).padStart(2, "0");
  return `${data.getUTCFullYear()}-${m}-${g}`;
}

export function daChiaveGiorno(chiave) {
  const pezzi = /^(\d{1,5})-(\d{1,2})-(\d{1,2})$/.exec(String(chiave ?? ""));
  if (!pezzi) return null;
  return new Date(Date.UTC(Number(pezzi[1]), Number(pezzi[2]) - 1, Number(pezzi[3])));
}

/**
 * L'identificativo della settimana: quante settimane sono passate dallo
 * zero dell'orologio. Serve al downtime, che si dichiara "a settimana" e ha
 * bisogno di una chiave stabile su cui appoggiarsi.
 *
 * **Non e' un numero da mostrare.** In un mondo dove qualcuno ha gia'
 * spostato `worldTime` — e capita, basta un modulo di calendario passato di
 * li' una volta — questo vale cinquemila, e «settimana 5492» non dice
 * niente a nessuno. Per l'utente c'e' `settimanaDellAnno()`.
 */
export function settimanaDiGioco(secondi = null) {
  const t = secondi === null ? (game.time?.worldTime ?? 0) : secondi;
  return Math.floor(t / SETTIMANA) + 1;
}

/**
 * La settimana dell'anno, contata come ISO 8601: la settimana 1 e' quella
 * che contiene il primo giovedi' dell'anno. E' il numero che si mostra —
 * sta sempre fra 1 e 53, e non dipende da dove qualcuno ha lasciato
 * l'orologio del mondo.
 *
 * Si conta sul giovedi' della settimana proprio per questo: il giovedi' e'
 * l'unico giorno che cade sempre nell'anno a cui la settimana appartiene,
 * anche quando la settimana sta a cavallo di due anni.
 */
export function settimanaDellAnno(data = null) {
  const d = data ?? istante();
  const g = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));

  // Al giovedi' della stessa settimana, con la settimana che parte lunedi'.
  g.setUTCDate(g.getUTCDate() - ((g.getUTCDay() + 6) % 7) + 3);

  const primoGiovedi = new Date(Date.UTC(g.getUTCFullYear(), 0, 4));
  primoGiovedi.setUTCDate(
    primoGiovedi.getUTCDate() - ((primoGiovedi.getUTCDay() + 6) % 7) + 3);

  return 1 + Math.round((g - primoGiovedi) / (7 * 86400000));
}

/**
 * Il numero da mostrare per una chiave di settimana gia' archiviata: si
 * torna al suo primo istante e si legge che settimana dell'anno era. Cosi'
 * lo storico del downtime non mostra chiavi a cinque cifre.
 */
export function etichettaSettimana(chiave) {
  return settimanaDellAnno(istante((Number(chiave) - 1) * SETTIMANA));
}

export function formattaData(data, opzioni = { weekday: "long", day: "numeric", month: "long", year: "numeric" }) {
  return data.toLocaleDateString(game.i18n.lang, { ...opzioni, timeZone: "UTC" });
}

/**
 * Le attivita' di downtime. Sono **etichette, non meccaniche**: il modulo
 * non tira niente e non tocca la scheda. Il giocatore dichiara cosa fa
 * nella settimana, il master legge, decide e scrive l'esito.
 *
 * E' deliberato. Automatizzare la cura, gli IP o la paga voleva dire
 * indovinare dove stanno sulla scheda, che e' la trappola gia' pagata con
 * gli effetti: quando il sistema rinomina un campo, l'automatismo smette di
 * funzionare senza dirlo. Qui non c'e' niente che possa rompersi in
 * silenzio, perche' non c'e' niente di automatico.
 */
export const ATTIVITA = {
  riposo: { etichetta: "CPRX.DtRiposo", icona: "fa-solid fa-bed" },
  cura: { etichetta: "CPRX.DtCura", icona: "fa-solid fa-kit-medical" },
  allenamento: { etichetta: "CPRX.DtAllenamento", icona: "fa-solid fa-dumbbell" },
  lavoro: { etichetta: "CPRX.DtLavoro", icona: "fa-solid fa-hammer" },
  contatti: { etichetta: "CPRX.DtContatti", icona: "fa-solid fa-handshake" },
  officina: { etichetta: "CPRX.DtOfficina", icona: "fa-solid fa-screwdriver-wrench" },
  rete: { etichetta: "CPRX.DtRete", icona: "fa-solid fa-network-wired" },
  strada: { etichetta: "CPRX.DtStrada", icona: "fa-solid fa-masks-theater" },
  affari: { etichetta: "CPRX.DtAffari", icona: "fa-solid fa-ellipsis" }
};

/**
 * La griglia di un mese: sette colonne, la settimana che comincia di
 * lunedi' come in Europa, e i giorni che sporgono dal mese resi lo stesso —
 * spenti — perche' una griglia con dei buchi si legge peggio di una piena.
 *
 * `scarto` e' in mesi da adesso, non una data: sfogliare avanti e indietro
 * non deve sapere quanti giorni ha il mese in cui sei. `Date.UTC`
 * normalizza da solo, quindi mese 12 diventa gennaio dell'anno dopo e mese
 * -1 dicembre di quello prima, senza un `if` in vista.
 *
 * Sta fuori dalla finestra perche' e' una funzione pura, e una funzione
 * pura si puo' provare: `verifica-tempo.cjs` la esegue davvero, questa,
 * non una sua copia.
 */
export function grigliaMese(scarto = 0, riferimento = null) {
  const oggi = riferimento ?? istante();
  const primo = new Date(Date.UTC(oggi.getUTCFullYear(), oggi.getUTCMonth() + scarto, 1));

  // Il giorno zero del mese seguente e' l'ultimo di questo: e' cosi' che si
  // chiede a `Date` quanti giorni ha un mese senza saperlo.
  const giorniNelMese = new Date(Date.UTC(
    primo.getUTCFullYear(), primo.getUTCMonth() + 1, 0)).getUTCDate();

  // `getUTCDay()` mette la domenica a 0: qui la settimana comincia di
  // lunedi', quindi si ruota.
  const primaCasella = (primo.getUTCDay() + 6) % 7;
  const celle = [];

  const cella = (indice) => new Date(Date.UTC(
    primo.getUTCFullYear(), primo.getUTCMonth(), indice - primaCasella + 1));

  for (let i = 0; i < primaCasella; i += 1) {
    const data = cella(i);
    celle.push({ chiave: chiaveGiorno(data), numero: data.getUTCDate(), fuori: true });
  }

  for (let g = 1; g <= giorniNelMese; g += 1) {
    const data = new Date(Date.UTC(primo.getUTCFullYear(), primo.getUTCMonth(), g));
    celle.push({ chiave: chiaveGiorno(data), numero: g });
  }

  // La coda si riempie fino a chiudere l'ultima riga, cosi' la griglia
  // resta rettangolare invece di finire a scaletta.
  while (celle.length % 7 !== 0) {
    const data = cella(celle.length);
    celle.push({ chiave: chiaveGiorno(data), numero: data.getUTCDate(), fuori: true });
  }

  return { primo, giorniNelMese, primaCasella, celle };
}

/**
 * Il `worldTime` che corrisponde a una data e un'ora scritte a mano.
 * L'inverso di `istante()`: la data e' quella che si legge nel calendario,
 * il numero e' quello che Foundry tiene.
 *
 * Torna `null` se la data non sta in piedi, invece di ripiegare su
 * qualcosa: qui un ripiego silenzioso vorrebbe dire spostare la campagna a
 * un anno che nessuno ha chiesto.
 */
export function tempoDaData(giorno, orario = "00:00") {
  const data = daChiaveGiorno(giorno);
  if (!data) return null;

  const pezzi = /^(\d{1,2}):(\d{2})$/.exec(String(orario ?? "").trim());
  const ore = pezzi ? Number(pezzi[1]) : 0;
  const minuti = pezzi ? Number(pezzi[2]) : 0;
  if (ore > 23 || minuti > 59) return null;

  return Math.round((data.getTime() - dataZero()) / 1000) + ore * ORA + minuti * 60;
}

/**
 * Quanti secondi mancano al primo del mese prossimo. Un mese **non e'** un
 * numero fisso di secondi: saltare "trenta giorni" fa scivolare la data di
 * qualche giorno all'anno, e dopo un po' il primo del mese non cade piu' il
 * primo del mese.
 */
export function secondiAlMeseProssimo(riferimento = null) {
  const ora = riferimento ?? istante();
  const prossimo = Date.UTC(ora.getUTCFullYear(), ora.getUTCMonth() + 1, 1);
  return Math.round((prossimo - ora.getTime()) / 1000);
}

/**
 * Le iniziali sopra la griglia. Sono chiavi di lingua e non
 * `toLocaleDateString`: una lettera sola va scelta a mano lingua per lingua
 * — in italiano M vale per martedi' e mercoledi', e vanno distinte.
 */
export const GIORNI_INIZIALI = [
  "CPRX.GiornoLun", "CPRX.GiornoMar", "CPRX.GiornoMer",
  "CPRX.GiornoGio", "CPRX.GiornoVen", "CPRX.GiornoSab", "CPRX.GiornoDom"
];

/** Il calendario condiviso: lo compila il master, lo legge il tavolo. */
export function calendarioVoci() {
  const dati = game.settings.get(MODULO, "calendario");
  return Array.isArray(dati?.voci) ? dati.voci : [];
}

/**
 * Quello che il tavolo vede. Un evento `privato` e' un appunto del master —
 * «qui arriva la retata», «scade il debito con Rogue» — e dal telefono di un
 * giocatore non si legge. Gli eventi scritti prima che la scelta esistesse
 * non hanno la chiave, ed erano pubblici: restano pubblici.
 */
export function calendarioPubblico() {
  return calendarioVoci().filter(v => !v.privato);
}

export async function scriviCalendario(voci) {
  return game.settings.set(MODULO, "calendario", { voci });
}

/** Le dichiarazioni di downtime di un personaggio, dalla piu' recente. */
export function downtimeDi(attore) {
  const voci = attore?.getFlag(MODULO, "downtime");
  return Array.isArray(voci) ? [...voci].sort((a, b) => b.settimana - a.settimana) : [];
}

export async function scriviDowntime(attore, voci) {
  return attore.setFlag(MODULO, "downtime", voci);
}

/**
 * Gli avvisi del calendario: «nuova settimana», «nuovo mese, canone
 * addebitato». Non passano dal filo — non sono corrispondenza, non hanno un
 * mittente e non si risponde — quindi hanno un flag loro, che le notifiche
 * della home leggono come quarta sorgente.
 */
const AVVISI_MASSIMI = 20;

/**
 * Un avviso puo' venire anche da fuori del calendario — un commento sotto
 * il tuo post di Garden, un evento che il master ha reso pubblico — e
 * allora porta `app` e `icona` suoi. Con `squilla: true` chi possiede la
 * scheda lo sente anche: la riga nel quadro da sola non la vede nessuno
 * finche' non torna alla home (vedi l'hook `updateActor`).
 */
export function segnaAvviso(attore, avviso) {
  // In coda per scheda: due avvisi scritti insieme — un incarico nuovo
  // mentre scatta il mese — leggevano lo stesso elenco, e uno spariva.
  return inCoda(`avvisi:${attore?.id ?? ""}`, () => {
    const attuali = attore.getFlag(MODULO, "calendario")?.avvisi ?? [];
    const avvisi = [...(Array.isArray(attuali) ? attuali : []), {
      id: foundry.utils.randomID(),
      quando: adesso(), mondo: oraMondo(),
      ...avviso
    }].slice(-AVVISI_MASSIMI);

    return attore.setFlag(MODULO, "calendario", { avvisi });
  });
}

export function avvisiDi(attore) {
  const avvisi = attore?.getFlag(MODULO, "calendario")?.avvisi;
  return Array.isArray(avvisi) ? avvisi : [];
}

/**
 * Quante volte, andando da `prima` a `dopo`, si e' scavalcato il primo del
 * mese. Serve a sapere quanti canoni addebitare quando il master salta un
 * trimestre in un colpo solo.
 */
function mesiScavalcati(prima, dopo) {
  const a = istante(prima);
  const b = istante(dopo);
  return (b.getUTCFullYear() - a.getUTCFullYear()) * 12 + (b.getUTCMonth() - a.getUTCMonth());
}

/**
 * Il tempo e' avanzato: si guarda cosa e' stato scavalcato e si tirano le
 * conseguenze. Gira su **un GM solo** — lo stesso eletto che fa il postino —
 * altrimenti con tre GM collegati l'affitto si pagherebbe tre volte.
 *
 * Solo in avanti: se il master riporta indietro l'orologio non succede
 * niente, e riavanzando il mese **riscatta**. Rimettere indietro il tempo e'
 * una correzione, e correggere non deve svuotare i portafogli.
 */
const MESI_MASSIMI_IN_UN_COLPO = 12;

/**
 * La marca che dice «questo non e' tempo che passa, e' la data che viene
 * messa a mano». Viaggia nelle opzioni di `game.time.advance()`, che
 * Foundry porta fino all'hook su tutti i client (`GameTime.onUpdateWorldTime`
 * gliele passa come terzo argomento).
 *
 * Serve perche' spostare la campagna dal 2075 al 2045 sono trent'anni di
 * scarto: senza la marca, l'hook conterebbe trecentosessanta primi del mese
 * e scalerebbe dodici canoni a gente che non ha ancora giocato un turno.
 * Impostare la data e' configurazione, non tempo che passa.
 */
export const SALTO_MANUALE = "cprxSalto";

export async function tempoAvanzato(nuovo, delta, opzioni = {}) {
  if (opzioni?.[SALTO_MANUALE]) return;
  if (!sonoIlPostino()) return;
  if (!(delta > 0)) return;

  const prima = nuovo - delta;
  const settimane = settimanaDiGioco(nuovo) - settimanaDiGioco(prima);
  const mesi = Math.min(mesiScavalcati(prima, nuovo), MESI_MASSIMI_IN_UN_COLPO);
  const automatico = game.settings.get(MODULO, "mesiAuto") !== false;

  for (let i = 0; i < mesi && automatico; i += 1) {
    const esito = await riscuotiMese({ causale: game.i18n.localize("CPRX.CasaCausale") });
    ui.notifications.info(game.i18n.format("CPRX.CasaRiscosso", esito));
  }

  if (settimane <= 0 && !(mesi > 0 && automatico)) return;

  const data = formattaData(istante(nuovo));
  for (const attore of elencoGiocatori()) {
    if (mesi > 0 && automatico) {
      await segnaAvviso(attore, {
        genere: "mese",
        titolo: game.i18n.localize("CPRX.AvvisoMese"),
        testo: game.i18n.format("CPRX.AvvisoMeseTesto", { data })
      });
    } else if (settimane > 0) {
      await segnaAvviso(attore, {
        genere: "settimana",
        titolo: game.i18n.localize("CPRX.AvvisoSettimana"),
        testo: game.i18n.format("CPRX.AvvisoSettimanaTesto", {
          numero: settimanaDellAnno(istante(nuovo)), data
        })
      });
    }
  }
}

/** Fa avanzare il tempo del mondo, ma solo se chi agisce e' un GM. */
export async function avanzaTempo(secondi) {
  if (!game.user.isGM) return false;
  if (!game.settings.get(MODULO, "avanzaTempo")) return false;
  try {
    await game.time.advance(secondi);
    return true;
  } catch (errore) {
    console.warn("cprx-agent | tempo non avanzabile:", errore);
    return false;
  }
}
