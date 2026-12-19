/**
 * Quattro hook di Foundry che in v13 cambiano forma, tutti in un posto.
 *
 * Chi li usa (agent.js) passa una funzione che riceve sempre la stessa
 * cosa — un attore, un elemento del DOM — e non sa niente di come Foundry
 * la consegna. La migrazione a v13 cambia questo file e basta.
 *
 * Qui non si migra niente: gli hook agganciati sono quelli di v12. L'unica
 * forma di v13 gia' capita e' quella della barra degli strumenti, perche'
 * costa una riga. Il resto, per quando ci si arriva:
 *
 * - `renderChatMessage` in v13 diventa `renderChatMessageHTML`, con un
 *   `HTMLElement` invece di jQuery;
 * - `getActorDirectoryEntryContext` diventa `getActorContextOptions`, e `li`
 *   e' un `HTMLElement` (l'id sta in `li.dataset.entryId`);
 * - `getActorSheetHeaderButtons` vale solo finche' la scheda del sistema e'
 *   ApplicationV1: dipende da cosa fa `cyberpunk-red-core` in v13.
 *
 * Non importa niente dagli altri pezzi, cosi' verifica-compat.mjs lo prova
 * da solo.
 */

/**
 * Un tasto nella barra degli strumenti, nel gruppo dei token.
 * `crea()` torna il tasto, o `null` per non metterlo.
 * v12 da' un elenco di gruppi con `tools` elenco; v13 un oggetto di gruppi
 * con `tools` oggetto, per nome.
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
 * Ogni messaggio in chat appena reso. `fai(messaggio, elemento)` riceve
 * l'elemento nudo, o `null` se Foundry non ne ha dato uno.
 */
export function messageRendered(fai) {
  Hooks.on("renderChatMessage", (message, html) => {
    fai(message, html?.[0] ?? html ?? null);
  });
}

/**
 * Una voce nel menu contestuale della rubrica degli attori.
 * `condizione(attore)` e `azione(attore)` ricevono l'attore, non la riga.
 * `nome` puo' essere una funzione: la voce si aggancia al caricamento, quando
 * le traduzioni non ci sono ancora, e il nome si chiede quando il menu si apre.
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
 * Un tasto nell'intestazione della scheda di un attore. `crea(attore)`
 * torna `{ label, class, icon, azione }`, o `null` per non metterlo.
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
