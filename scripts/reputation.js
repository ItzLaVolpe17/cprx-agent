/**
 * Reputation: read from the system's ledger, not copied.
 * Until 0.20 it lived in personaggio.js.
 */

import {
  MODULE
} from "./common.js";

/* --- reputazione ------------------------------------------------------ */

/**
 * Reputation lives on the sheet, and the system already keeps it **ready-made**:
 * `system.reputation` is a ledger — `value` plus `transactions`, pairs
 * `[what changed, why]` — with the same shape as `wealth`.
 *
 * So nothing is kept here. No second number, no second
 * log: they would be two truths bound to diverge, the same reason
 * the Bank does not keep a balance of its own. The Agent only reads, and when
 * it writes it goes through `deltaLedgerProperty()`, which is the system's API and
 * updates value and log together.
 *
 * The path is not guessed: it is in
 * `modules/datamodels/actor/mixins/common-schema.js` and is used by
 * `_createFacedownRoll()` to roll COOL + REP.
 */
export function findReputation(actor) {
  const rep = actor?.system?.reputation;
  if (!rep || typeof rep !== "object") return { value: null, log: [] };

  const value = Number(rep.value);
  return {
    value: Number.isFinite(value) ? value : null,
    // The system's transactions are arrays of strings: `[phrase, reason]`.
    log: Array.isArray(rep.transactions) ? rep.transactions : []
  };
}

/**
 * The levels of the rulebook's table: how far your name reaches.
 * `from` is the level's minimum value, and the last one takes everything else.
 *
 * The thresholds are here and not in a setting because they are the table, not
 * a preference: whoever plays with different numbers changes this line. The
 * boundary beyond which «they know you in the city» instead is a setting
 * (`repPublish`), because that is the point where a table decides
 * how much fame weighs, and it changes from campaign to campaign.
 */
export const LEVELS_REP = [
  { from: 9, label: "CPRX.RepLegend" },
  { from: 7, label: "CPRX.RepRegion" },
  { from: 5, label: "CPRX.RepCity" },
  { from: 3, label: "CPRX.RepDistrict" },
  { from: 1, label: "CPRX.RepRound" },
  { from: -99, label: "CPRX.RepNobody" }
];

export function levelRep(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return LEVELS_REP[LEVELS_REP.length - 1];
  return LEVELS_REP.find(l => n >= l.from) ?? LEVELS_REP[LEVELS_REP.length - 1];
}

/** Above this threshold the name travels by itself: nobody needs to know you. */
export function repPublish(value) {
  const threshold = Number(game.settings.get(MODULE, "repPublish"));
  const n = Number(value);
  return Number.isFinite(n) && Number.isFinite(threshold) && n >= threshold;
}

/**
 * Moves the reputation through the system: `deltaLedgerProperty` writes
 * the value **and** the log row, with the phrase already translated into the
 * table's language. Doing it by hand would mean writing two fields and
 * inventing the phrase, that is redoing worse something that already exists.
 */
export async function moveReputation(actor, howMuch, reason) {
  const delta = Math.trunc(Number(howMuch));
  if (!actor?.isOwner || !Number.isFinite(delta) || delta === 0) return false;

  if (typeof actor.deltaLedgerProperty !== "function") {
    console.warn("cprx-agent | il sistema non espone deltaLedgerProperty");
    return false;
  }

  try {
    await actor.deltaLedgerProperty("reputation", delta,
      reason || game.i18n.localize("CPRX.RepWithoutReason"));
    return true;
  } catch (error) {
    console.warn("cprx-agent | reputazione non scrivibile:", error);
    return false;
  }
}
