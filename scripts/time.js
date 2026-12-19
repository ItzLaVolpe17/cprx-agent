/**
 * Il calendario, il tempo morto, gli avvisi e le conseguenze del tempo
 * che passa.
 * Fino alla 0.20 stava in personaggio.js (`avanzaTempo()` in meccaniche.js).
 */

import {
  MODULE, now, inQueue
} from "./common.js";
import {
  listPlayers
} from "./network.js";
import {
  timeWorld
} from "./clock.js";
import {
  amThePostman
} from "./postman.js";
import {
  collectMonth
} from "./month.js";

/* --- calendario e downtime -------------------------------------------- */

export const ORA = 3600;
export const DAY = 24 * ORA;
export const WEEK = 7 * DAY;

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
export function dateZero() {
  const label = String(game.settings.get(MODULE, "dateZero") ?? "").trim();
  const pieces = /^(\d{1,5})-(\d{1,2})-(\d{1,2})$/.exec(label);
  if (!pieces) return Date.UTC(2045, 0, 1);
  return Date.UTC(Number(pieces[1]), Number(pieces[2]) - 1, Number(pieces[3]));
}

/** La data del mondo, come oggetto `Date` da leggere con i `getUTC*`. */
export function instant(seconds = null) {
  const t = seconds === null ? (game.time?.worldTime ?? 0) : seconds;
  return new Date(dateZero() + t * 1000);
}

/** `YYYY-MM-DD`: la chiave con cui un evento si aggancia a un giorno. */
export function keyDay(date) {
  const m = String(date.getUTCMonth() + 1).padStart(2, "0");
  const g = String(date.getUTCDate()).padStart(2, "0");
  return `${date.getUTCFullYear()}-${m}-${g}`;
}

export function fromKeyDay(key) {
  const pieces = /^(\d{1,5})-(\d{1,2})-(\d{1,2})$/.exec(String(key ?? ""));
  if (!pieces) return null;
  return new Date(Date.UTC(Number(pieces[1]), Number(pieces[2]) - 1, Number(pieces[3])));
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
export function weekOfGame(seconds = null) {
  const t = seconds === null ? (game.time?.worldTime ?? 0) : seconds;
  return Math.floor(t / WEEK) + 1;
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
export function weekOfYear(date = null) {
  const d = date ?? instant();
  const g = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));

  // Al giovedi' della stessa settimana, con la settimana che parte lunedi'.
  g.setUTCDate(g.getUTCDate() - ((g.getUTCDay() + 6) % 7) + 3);

  const firstGiovedi = new Date(Date.UTC(g.getUTCFullYear(), 0, 4));
  firstGiovedi.setUTCDate(
    firstGiovedi.getUTCDate() - ((firstGiovedi.getUTCDay() + 6) % 7) + 3);

  return 1 + Math.round((g - firstGiovedi) / (7 * 86400000));
}

/**
 * Il numero da mostrare per una chiave di settimana gia' archiviata: si
 * torna al suo primo istante e si legge che settimana dell'anno era. Cosi'
 * lo storico del downtime non mostra chiavi a cinque cifre.
 */
export function labelWeek(key) {
  return weekOfYear(instant((Number(key) - 1) * WEEK));
}

export function formatDate(date, options = { weekday: "long", day: "numeric", month: "long", year: "numeric" }) {
  return date.toLocaleDateString(game.i18n.lang, { ...options, timeZones: "UTC" });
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
export const ACTIVITY = {
  rest: { label: "CPRX.DtRest", icon: "fa-solid fa-bed" },
  heal: { label: "CPRX.DtHeal", icon: "fa-solid fa-kit-medical" },
  training: { label: "CPRX.DtTraining", icon: "fa-solid fa-dumbbell" },
  work: { label: "CPRX.DtWork", icon: "fa-solid fa-hammer" },
  contacts: { label: "CPRX.DtContacts", icon: "fa-solid fa-handshake" },
  workshop: { label: "CPRX.DtWorkshop", icon: "fa-solid fa-screwdriver-wrench" },
  network: { label: "CPRX.DtNetwork", icon: "fa-solid fa-network-wired" },
  street: { label: "CPRX.DtStreet", icon: "fa-solid fa-masks-theater" },
  business: { label: "CPRX.DtBusiness", icon: "fa-solid fa-ellipsis" }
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
export function gridMonth(margin = 0, riferimento = null) {
  const today = riferimento ?? instant();
  const first = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() + margin, 1));

  // Il giorno zero del mese seguente e' l'ultimo di questo: e' cosi' che si
  // chiede a `Date` quanti giorni ha un mese senza saperlo.
  const daysInMonth = new Date(Date.UTC(
    first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();

  // `getUTCDay()` mette la domenica a 0: qui la settimana comincia di
  // lunedi', quindi si ruota.
  const firstBox = (first.getUTCDay() + 6) % 7;
  const cells = [];

  const cell = (index) => new Date(Date.UTC(
    first.getUTCFullYear(), first.getUTCMonth(), index - firstBox + 1));

  for (let i = 0; i < firstBox; i += 1) {
    const date = cell(i);
    cells.push({ key: keyDay(date), number: date.getUTCDate(), outside: true });
  }

  for (let g = 1; g <= daysInMonth; g += 1) {
    const date = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth(), g));
    cells.push({ key: keyDay(date), number: g });
  }

  // La coda si riempie fino a chiudere l'ultima riga, cosi' la griglia
  // resta rettangolare invece di finire a scaletta.
  while (cells.length % 7 !== 0) {
    const date = cell(cells.length);
    cells.push({ key: keyDay(date), number: date.getUTCDate(), outside: true });
  }

  return { first, daysInMonth, firstBox, cells };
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
export function timeFromDate(day, hour = "00:00") {
  const date = fromKeyDay(day);
  if (!date) return null;

  const pieces = /^(\d{1,2}):(\d{2})$/.exec(String(hour ?? "").trim());
  const ore = pieces ? Number(pieces[1]) : 0;
  const minutes = pieces ? Number(pieces[2]) : 0;
  if (ore > 23 || minutes > 59) return null;

  return Math.round((date.getTime() - dateZero()) / 1000) + ore * ORA + minutes * 60;
}

/**
 * Quanti secondi mancano al primo del mese prossimo. Un mese **non e'** un
 * numero fisso di secondi: saltare "trenta giorni" fa scivolare la data di
 * qualche giorno all'anno, e dopo un po' il primo del mese non cade piu' il
 * primo del mese.
 */
export function secondsToMonthNext(riferimento = null) {
  const ora = riferimento ?? instant();
  const next = Date.UTC(ora.getUTCFullYear(), ora.getUTCMonth() + 1, 1);
  return Math.round((next - ora.getTime()) / 1000);
}

/**
 * Le iniziali sopra la griglia. Sono chiavi di lingua e non
 * `toLocaleDateString`: una lettera sola va scelta a mano lingua per lingua
 * — in italiano M vale per martedi' e mercoledi', e vanno distinte.
 */
export const DAYS_INITIALS = [
  "CPRX.DayMon", "CPRX.DayTue", "CPRX.DayWed",
  "CPRX.DayThu", "CPRX.DayFri", "CPRX.DaySat", "CPRX.DaySun"
];

/** Il calendario condiviso: lo compila il master, lo legge il tavolo. */
export function calendarEntries() {
  const data = game.settings.get(MODULE, "calendar");
  return Array.isArray(data?.entries) ? data.entries : [];
}

/**
 * Quello che il tavolo vede. Un evento `privato` e' un appunto del master —
 * «qui arriva la retata», «scade il debito con Rogue» — e dal telefono di un
 * giocatore non si legge. Gli eventi scritti prima che la scelta esistesse
 * non hanno la chiave, ed erano pubblici: restano pubblici.
 */
export function calendarPublic() {
  return calendarEntries().filter(v => !v.private);
}

export async function writeCalendar(entries) {
  return game.settings.set(MODULE, "calendar", { entries });
}

/** Le dichiarazioni di downtime di un personaggio, dalla piu' recente. */
export function downtimeOf(actor) {
  const entries = actor?.getFlag(MODULE, "downtime");
  return Array.isArray(entries) ? [...entries].sort((a, b) => b.week - a.week) : [];
}

export async function writeDowntime(actor, entries) {
  return actor.setFlag(MODULE, "downtime", entries);
}

/**
 * Gli avvisi del calendario: «nuova settimana», «nuovo mese, canone
 * addebitato». Non passano dal filo — non sono corrispondenza, non hanno un
 * mittente e non si risponde — quindi hanno un flag loro, che le notifiche
 * della home leggono come quarta sorgente.
 */
const NOTICES_MAX = 20;

/**
 * Un avviso puo' venire anche da fuori del calendario — un commento sotto
 * il tuo post di Garden, un evento che il master ha reso pubblico — e
 * allora porta `app` e `icona` suoi. Con `squilla: true` chi possiede la
 * scheda lo sente anche: la riga nel quadro da sola non la vede nessuno
 * finche' non torna alla home (vedi l'hook `updateActor`).
 */
export function markNotice(actor, notice) {
  // In coda per scheda: due avvisi scritti insieme — un incarico nuovo
  // mentre scatta il mese — leggevano lo stesso elenco, e uno spariva.
  return inQueue(`notices:${actor?.id ?? ""}`, () => {
    const current = actor.getFlag(MODULE, "calendar")?.notices ?? [];
    const notices = [...(Array.isArray(current) ? current : []), {
      id: foundry.utils.randomID(),
      when: now(), world: timeWorld(),
      ...notice
    }].slice(-NOTICES_MAX);

    return actor.setFlag(MODULE, "calendar", { notices });
  });
}

export function noticesOf(actor) {
  const notices = actor?.getFlag(MODULE, "calendar")?.notices;
  return Array.isArray(notices) ? notices : [];
}

/**
 * Quante volte, andando da `prima` a `dopo`, si e' scavalcato il primo del
 * mese. Serve a sapere quanti canoni addebitare quando il master salta un
 * trimestre in un colpo solo.
 */
function monthsScavalcati(first, after) {
  const a = instant(first);
  const b = instant(after);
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
const MONTHS_MAX_IN_A_HIT = 12;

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
export const JUMP_MANUAL = "cprxJump";

export async function timeAdvanced(fresh, delta, options = {}) {
  if (options?.[JUMP_MANUAL]) return;
  if (!amThePostman()) return;
  if (!(delta > 0)) return;

  const first = fresh - delta;
  const settimane = weekOfGame(fresh) - weekOfGame(first);
  const months = Math.min(monthsScavalcati(first, fresh), MONTHS_MAX_IN_A_HIT);
  const automatico = game.settings.get(MODULE, "monthsAuto") !== false;

  for (let i = 0; i < months && automatico; i += 1) {
    const outcome = await collectMonth({ reason: game.i18n.localize("CPRX.HomeReason") });
    ui.notifications.info(game.i18n.format("CPRX.HomeCollected", outcome));
  }

  if (settimane <= 0 && !(months > 0 && automatico)) return;

  const date = formatDate(instant(fresh));
  for (const actor of listPlayers()) {
    if (months > 0 && automatico) {
      await markNotice(actor, {
        genre: "month",
        title: game.i18n.localize("CPRX.NoticeMonth"),
        text: game.i18n.format("CPRX.NoticeMonthText", { date })
      });
    } else if (settimane > 0) {
      await markNotice(actor, {
        genre: "week",
        title: game.i18n.localize("CPRX.NoticeWeek"),
        text: game.i18n.format("CPRX.NoticeWeekText", {
          number: weekOfYear(instant(fresh)), date
        })
      });
    }
  }
}

/** Fa avanzare il tempo del mondo, ma solo se chi agisce e' un GM. */
export async function advanceTime(seconds) {
  if (!game.user.isGm) return false;
  if (!game.settings.get(MODULE, "advanceTime")) return false;
  try {
    await game.time.advance(seconds);
    return true;
  } catch (error) {
    console.warn("cprx-agent | tempo non avanzabile:", error);
    return false;
  }
}
