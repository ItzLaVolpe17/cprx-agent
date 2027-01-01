/**
 * Four Foundry hooks that change shape in v13, all in one place.
 *
 * Whoever uses them (agent.js) passes a function that always receives the
 * same thing — an actor, a DOM element — and knows nothing of how Foundry
 * hands it over. The v13 migration changes this file and nothing else.
 *
 * Nothing is migrated here: the hooks attached are the v12 ones. The only
 * v13 shape already understood is the toolbar's, because it costs one line.
 * The rest, for when we get there:
 *
 * - `renderChatMessage` becomes `renderChatMessageHTML` in v13, with an
 *   `HTMLElement` instead of jQuery;
 * - `getActorDirectoryEntryContext` becomes `getActorContextOptions`, and `li`
 *   is an `HTMLElement` (the id is in `li.dataset.entryId`);
 * - `getActorSheetHeaderButtons` holds only while the system's sheet is
 *   ApplicationV1: it depends on what `cyberpunk-red-core` does in v13.
 *
 * It imports nothing from the other pieces, so check-compat.mjs can test it
 * on its own.
 */

/**
 * A button in the toolbar, in the token group.
 * `create()` returns the button, or `null` to leave it out.
 * v12 gives a list of groups whose `tools` is a list; v13 an object of
 * groups whose `tools` is an object, by name.
 */
export function buttonBar(create) {
  Hooks.on("getSceneControlButtons", (controls) => {
    if (Array.isArray(controls)) {
      const group = controls.find(c => c.name === "token");
      if (!group) return;
      const button = create();
      if (button) group.tools.push(button);
      return;
    }
    const group = controls?.tokens;
    if (!group?.tools) return;
    const button = create();
    if (button) group.tools[button.name] = button;
  });
}

/**
 * Every chat message just rendered. `fai(message, element)` receives the
 * bare element, or `null` if Foundry gave none.
 */
export function messageRendered(handler) {
  Hooks.on("renderChatMessage", (message, html) => {
    handler(message, html?.[0] ?? html ?? null);
  });
}

/**
 * An entry in the context menu of the actor directory.
 * `condition(actor)` and `action(actor)` receive the actor, not the row.
 * `name` may be a function: the entry is attached at load time, when the
 * translations are not there yet, and the name is asked for when the menu
 * opens.
 */
export function entryContactsActors({ name, icon, condition, action }) {
  const actorOf = (li) => game.actors.get(li.data("documentId"));
  Hooks.on("getActorDirectoryEntryContext", (html, entries) => {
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
 */
export function buttonSheet(create) {
  Hooks.on("getActorSheetHeaderButtons", (sheet, buttons) => {
    const actor = sheet.document ?? sheet.actor;
    const button = create(actor);
    if (!button) return;
    const { action, ...rest } = button;
    buttons.unshift({ ...rest, onclick: action });
  });
}
