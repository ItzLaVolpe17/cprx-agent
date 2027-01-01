/**
 * The character: stats and rolls, identity, first start, housing and food,
 * the Headquarters, Corp Link, reputation, the calendar and downtime.
 *
 * One of the pieces of `agent.js`: see "Structure" in CLAUDE.md.
 */

import {
  MODULE
} from "./common.js";
import {
  instant
} from "./time.js";
/* ------------------------------------------------------------------ */
/* App mechanics                                                        */
/*                                                                      */
/* Consequences apply by themselves. Every write to the sheet goes      */
/* through a path looked up at runtime and sits inside a try: if the    */
/* system renames things, the App degrades to a chat card instead of    */
/* breaking.                                                            */
/* ------------------------------------------------------------------ */

const PATHS_STAT = ["stats.%.value", "stats.%.max", "%.value", "%"];

export function stat(actor, name) {
  for (const template of PATHS_STAT) {
    const value = Number(foundry.utils.getProperty(actor?.system ?? {}, template.replace("%", name)));
    if (Number.isFinite(value)) return value;
  }
  return 0;
}

/** A Cyberpunk RED roll: 1d10, the 10 explodes and the 1 bites. */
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
 * The name the Agent uses for its owner: "handle" or "name". They are the
 * only two options — the free field where you wrote any third name is
 * gone.
 */
export function greetingWith(actor) {
  return actor?.getFlag(MODULE, "greeting") === "name" ? "name" : "handle";
}

/** Handle and real name, with the fallbacks: without a handle the actor's name holds. */
export function identity(actor) {
  const handle = (actor?.getFlag(MODULE, "handle") ?? "").trim();
  const name = (actor?.getFlag(MODULE, "nameReal") ?? "").trim();
  return {
    handle: handle || actor?.name || "",
    name: name || actor?.name || ""
  };
}

/**
 * Serial number: it is flavor, but it is born from the actor's id and so
 * stays the same forever. Fake data that changes on every opening is
 * noticed at once and makes everything else look broken.
 */
/**
 * The card number and its expiry. They are not data: they are figures for
 * show, derived from the actor's identifier like the serial, and so
 * stable — the same card on every opening. The half-hidden number
 * (`4471 ·· ·· 8820`) is what a bank really prints.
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
