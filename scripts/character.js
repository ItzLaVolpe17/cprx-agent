/**
 * Il personaggio: statistiche e tiri, identita', la prima accensione, casa
 * e vitto, il Quartier Generale, Corp Link, la reputazione, il calendario e
 * il tempo morto.
 *
 * Uno dei pezzi di `agent.js`: vedi «Struttura» in CLAUDE.md.
 */

import {
  MODULE
} from "./common.js";
import {
  instant
} from "./time.js";
/* ------------------------------------------------------------------ */
/* Meccaniche delle App                                                 */
/*                                                                      */
/* Le conseguenze si applicano da sole. Ogni scrittura sulla scheda      */
/* passa da un percorso cercato a runtime e sta dentro un try: se il     */
/* sistema cambia nomi, l'App degrada a carta in chat invece di          */
/* rompersi.                                                             */
/* ------------------------------------------------------------------ */

const PATHS_STAT = ["stats.%.value", "stats.%.max", "%.value", "%"];

export function stat(actor, name) {
  for (const template of PATHS_STAT) {
    const value = Number(foundry.utils.getProperty(actor?.system ?? {}, template.replace("%", name)));
    if (Number.isFinite(value)) return value;
  }
  return 0;
}

/** Tiro da Cyberpunk RED: 1d10, il 10 esplode e l'1 morde. */
export async function rollCpr(modifier = 0) {
  const first = await new Roll("1d10").evaluate();
  let die = first.total;
  let note = "";

  if (first.total === 10) {
    const extra = await new Roll("1d10").evaluate();
    die += extra.total;
    note = "critical";
  } else if (first.total === 1) {
    const extra = await new Roll("1d10").evaluate();
    die -= extra.total;
    note = "fumble";
  }

  return { total: die + modifier, die, modifier, note };
}

/**
 * Con che nome l'Agent si rivolge al proprietario: "handle" o "nome". Sono
 * le uniche due possibilita' — il campo libero dove scrivevi un terzo nome
 * qualsiasi non c'e' piu'.
 */
export function greetingWith(actor) {
  return actor?.getFlag(MODULE, "greeting") === "name" ? "name" : "handle";
}

/** Handle e nome vero, con i ripieghi: senza handle vale il nome dell'attore. */
export function identity(actor) {
  const handle = (actor?.getFlag(MODULE, "handle") ?? "").trim();
  const name = (actor?.getFlag(MODULE, "nameReal") ?? "").trim();
  return {
    handle: handle || actor?.name || "",
    name: name || actor?.name || ""
  };
}

/**
 * Numero di serie: e' flavor, ma nasce dall'id dell'attore e quindi resta
 * lo stesso per sempre. Un dato finto che cambia a ogni apertura si nota
 * subito e fa sembrare rotto tutto il resto.
 */
/**
 * Il numero della carta e la sua scadenza. Non sono dati: sono cifre di
 * facciata, ricavate dall'identificativo dell'attore come il seriale, e
 * quindi stabili — la stessa carta a ogni apertura. Il mezzo numero coperto
 * (`4471 ·· ·· 8820`) e' quello che una banca stampa davvero.
 */
export function numberCard(actor) {
  const id = actor?.id ?? "";
  let a = 0, b = 0;
  for (let i = 0; i < id.length; i++) {
    a = (a * 41 + id.charCodeAt(i)) % 10000;
    b = (b * 43 + id.charCodeAt(i)) % 10000;
  }
  const q = (n) => String(n).padStart(4, "0");
  return `${q(a)} ·· ·· ${q(b)}`;
}

export function expiryCard(actor) {
  const id = actor?.id ?? "";
  let m = 0;
  for (let i = 0; i < id.length; i++) m = (m * 17 + id.charCodeAt(i)) % 12;
  const year = instant().getUTCFullYear() + 3;
  return `${String(m + 1).padStart(2, "0")}/${String(year % 100).padStart(2, "0")}`;
}

export function serialOf(actor) {
  const id = actor?.id ?? "";
  let a = 0, b = 0;
  for (let i = 0; i < id.length; i++) {
    a = (a * 31 + id.charCodeAt(i)) % 46656;
    b = (b * 37 + id.charCodeAt(i)) % 46656;
  }
  const base36 = (n) => n.toString(36).toUpperCase().padStart(3, "0");
  return `CR-${base36(a)}-${base36(b)}`;
}
