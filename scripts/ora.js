/**
 * L'ora che si legge: quella del gioco, ricavata da `mondo`.
 * Fino alla 0.20 stava in rete.js (`oraMondo()` in meccaniche.js).
 */

import {
  dataZero, istante
} from "./tempo.js";

/**
 * Quando e' successa una cosa, scritto come lo scriverebbe un telefono:
 * l'orario se e' di oggi, la data corta se e' di prima. Un orario secco su
 * una riga di tre settimane fa non dice niente, e una data completa su una
 * riga di stamattina ruba lo spazio al nome.
 *
 * E' l'ora del mondo reale, come tutto quello che il telefono mostra fuori
 * dal calendario: l'orologio di gioco sta nella console.
 */
/* --- l'ora che si legge: quella del gioco ------------------------------
 *
 * Ogni voce porta due tempi. `quando` e' l'ora **reale** e regge le
 * meccaniche: uno squillo scade dopo 45 secondi veri, un invito dopo dieci
 * minuti, e l'ordine delle righe e' quello in cui sono successe. Se dipendesse
 * dall'orologio del gioco, con il tempo fermo una chiamata non scadrebbe mai.
 *
 * `mondo` e' il `worldTime` del momento in cui la voce e' nata, ed e' quello
 * che si **mostra**: sul telefono di Night City c'e' la data di Night City,
 * non quella del monitor. Le voci scritte prima che ci fosse non lo hanno, e
 * mostrano un trattino invece di inventarsi una data.
 */

/** Il momento di gioco di una voce, in millisecondi, o null se non lo sa. */
export function momento(voce) {
  const s = Number(voce?.mondo);
  return voce?.mondo !== undefined && voce?.mondo !== null && Number.isFinite(s)
    ? dataZero() + s * 1000
    : null;
}

/** Il calendario e' in UTC (vedi `istante()`): ogni formato lo deve dire. */
export function oraDi(ms) {
  if (ms === null || ms === undefined) return "—";
  return new Date(ms).toLocaleTimeString(game.i18n.lang,
    { hour: "2-digit", minute: "2-digit", timeZone: "UTC" });
}

export function giornoDi(ms, opzioni = { day: "2-digit", month: "2-digit" }) {
  if (ms === null || ms === undefined) return "—";
  return new Date(ms).toLocaleDateString(game.i18n.lang, { ...opzioni, timeZone: "UTC" });
}

export function momentoTesto(ms) {
  if (ms === null || ms === undefined) return "—";
  return new Date(ms).toLocaleString(game.i18n.lang,
    { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", timeZone: "UTC" });
}

/** Mezzanotte di oggi sul calendario del gioco, in millisecondi. */
export function oggiGioco() {
  const d = istante();
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
}

/**
 * L'ora se la voce e' di oggi, la data corta se e' di prima — oggi e prima
 * sul calendario del gioco. Prende la voce, non un numero: e' lei che sa
 * quando e' successa in gioco.
 */
export function etichettaQuando(voce) {
  const ms = momento(voce);
  if (ms === null) return voce?.quando ? "—" : "";
  const oggi = oggiGioco();
  return ms >= oggi && ms < oggi + 86400000 ? oraDi(ms) : giornoDi(ms);
}

/** L'orologio del mondo, con lo zero di ripiego. */
export function oraMondo() { return game.time?.worldTime ?? 0; }
