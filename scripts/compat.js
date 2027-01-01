/**
 * What changes between Foundry v12 and v13, all in one place.
 *
 * The module runs on both. Whoever uses these functions passes a handler
 * that always receives the same thing (an actor, a DOM element) and knows
 * nothing of how Foundry hands it over.
 *
 * It imports nothing from the other pieces, so check-compat.mjs can test it
 * on its own.
 */

/**
 * Read from the API and not from `game.version`: the hooks are attached
 * while the module loads, when `game` may not be there yet. Templates moved
 * to `foundry.applications.handlebars` in v13.
 */
function isV13() {
  return !!globalThis.foundry?.applications?.handlebars;
}

/**
 * Foundry's file picker, or `null`. In v13 the bare name still works but
 * warns; in v12 it is a `class` in the global lexical scope, so it must be
 * referenced bare and guarded by `typeof` (trap 1).
 */
export function filePicker() {
  const added = globalThis.foundry?.applications?.apps?.FilePicker;
  if (added) return added.implementation ?? added;
  return typeof FilePicker === "undefined" ? null : FilePicker;
}

/**
 * A button in the toolbar, in the token group. `create()` returns
 * `{ name, title, icon, action }`, or `null` to leave it out.
 * v12 gives a list of groups whose `tools` is a list, and calls `onClick`;
 * v13 an object of groups whose `tools` is an object, by name, sorted by
 * `order`, and calls `onChange`.
 */
export function buttonBar(create) {
  Hooks.on("getSceneControlButtons", (controls) => {
    const list = Array.isArray(controls);
    const tools = list ? controls.find(c => c.name === "token")?.tools : controls?.tokens?.tools;
    if (!tools) return;
    const made = create();
    if (!made) return;
    const { action, ...rest } = made;
    if (list) tools.push({ ...rest, button: true, onClick: () => action() });
    else tools[rest.name] = { ...rest, button: true, order: Object.keys(tools).length, onChange: () => action() };
  });
}

/**
 * Every chat message just rendered. `handler(message, element)` receives
 * the bare element, or `null` if Foundry gave none. Only one of the two
 * hooks is attached: in v13 both fire, and the old one warns.
 */
export function messageRendered(handler) {
  Hooks.on(isV13() ? "renderChatMessageHTML" : "renderChatMessage", (message, html) => {
    handler(message, html?.[0] ?? html ?? null);
  });
}

/**
 * In v13 a new message also slides in over the scene, next to the chat. An
 * envelope is hidden and deleted within that animation: Foundry then looks
 * for the card, does not find it, and throws in the console at every text.
 * `hidden(message)` says which messages never get that far.
 */
export function silenceNotices(hidden) {
  Hooks.once("ready", () => {
    const original = ui.chat?.notify;
    if (!isV13() || typeof original !== "function") return;
    ui.chat.notify = function (message, ...rest) {
      return hidden(message) ? undefined : original.call(this, message, ...rest);
    };
  });
}

/**
 * An entry in the context menu of the actor directory.
 * `condition(actor)` and `action(actor)` receive the actor, not the row.
 * `name` may be a function: the entry is attached at load time, when the
 * translations are not there yet, and the name is asked for when the menu
 * opens. The row is jQuery in v12 and an element in v13.
 */
export function entryContactsActors({ name, icon, condition, action }) {
  const actorOf = (li) => game.actors.get(li?.dataset ? li.dataset.entryId : li.data("documentId"));
  Hooks.on(isV13() ? "getActorContextOptions" : "getActorDirectoryEntryContext", (directory, entries) => {
    entries.push({
      name: typeof name === "function" ? name() : name,
      icon: icon,
      condition: (li) => condition(actorOf(li)),
      callback: (li) => action(actorOf(li))
    });
  });
}

/**
 * A button in the header of an actor's sheet. `create(actor)` returns
 * `{ label, class, icon, action }`, or `null` to leave it out.
 *
 * Both hooks, whatever the version: which one fires depends on how the sheet
 * is built. The system's sheets are ApplicationV2 from 0.93 (Foundry v13),
 * where the button is an entry of the header's menu; a sheet from another
 * module can still be the old kind.
 */
export function buttonSheet(create) {
  Hooks.on("getActorSheetHeaderButtons", (sheet, buttons) => {
    const actor = sheet.document ?? sheet.actor;
    const button = create(actor);
    if (!button) return;
    const { action, ...rest } = button;
    buttons.unshift({ ...rest, onclick: action });
  });
  Hooks.on("getHeaderControlsActorSheetV2", (sheet, controls) => {
    const button = create(sheet.document ?? sheet.actor);
    if (!button) return;
    // Early v13 builds hand over the list itself and not a copy: without
    // this the entry would be there once per opening of the menu.
    if (controls.some(c => c.action === button.class)) return;
    controls.push({
      icon: button.icon, label: button.label, action: button.class,
      onClick: () => button.action()
    });
  });
}

/**
 * Puts a frameless window in front of the others. v12's `bringToFront()`
 * works on any window; v13's returns at once when there is no frame, and
 * the window stays under everything opened with one. Called after Foundry's
 * own, it does in v13 the same three things: a z-index past the highest,
 * nothing if it is already in front, and `ui.activeWindow`.
 */
export function raiseFrameless(win) {
  if (!isV13() || !win.element) return;
  if (ui.activeWindow === win && win.element.style.zIndex) return;
  win.element.style.zIndex = String(++foundry.applications.api.ApplicationV2._maxZ);
  ui.activeWindow = win;
}
