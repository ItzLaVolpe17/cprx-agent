/**
 * Groups: they have no register, they exist in the entries.
 * Until 0.20 it lived in rete.js.
 */

import {
  normalizeNumber
} from "./network.js";

/* --- i gruppi -------------------------------------------------------- */

/**
 * A group **has no register**. It exists in the entries: every group SMS
 * carries `idGroup`, `nameGroup` and `members`, and the thread is derived by
 * reading them — the same road as a call's states. No setting to keep in
 * step, no sheet to own to create a group, and whoever receives the
 * message also receives the list of who else received it.
 *
 * The price is that the member list is the one of the **last entry**:
 * leaving the group means sending a line with the shortened list.
 *
 * In the thread a group is addressed by a key `g:<id>` instead of a
 * number. `status.conversation` and the `readMarks` map accept both forms,
 * because to them they are just strings.
 */
const PREFIX_GROUP = "g:";

export function keyGroup(id) {
  return `${PREFIX_GROUP}${id}`;
}

export function isKeyGroup(key) {
  return typeof key === "string" && key.startsWith(PREFIX_GROUP);
}

export function idGroupFrom(key) {
  return isKeyGroup(key) ? key.slice(PREFIX_GROUP.length) : null;
}

/** A group's numbers, normalized and without duplicates. */
export function membersOf(entry) {
  const numbers = Array.isArray(entry?.members) ? entry.members : [];
  return [...new Set(numbers.map(n => normalizeNumber(n)).filter(Boolean))];
}

/**
 * The name shown for a group without a name. A group may not have one:
 * better "Group · 4" than an empty row in the list.
 */
export function nameGroupDefault(members) {
  return game.i18n.format("CPRX.GroupWithoutName", { howMany: members.length });
}
