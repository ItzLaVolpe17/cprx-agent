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
export function tastoBarra(crea) {
  Hooks.on("getSceneControlButtons", (controlli) => {
    if (Array.isArray(controlli)) {
      const gruppo = controlli.find(c => c.name === "token");
      if (!gruppo) return;
      const tasto = crea();
      if (tasto) gruppo.tools.push(tasto);
      return;
    }
    const gruppo = controlli?.tokens;
    if (!gruppo?.tools) return;
    const tasto = crea();
    if (tasto) gruppo.tools[tasto.name] = tasto;
  });
}

/**
 * Ogni messaggio in chat appena reso. `fai(messaggio, elemento)` riceve
 * l'elemento nudo, o `null` se Foundry non ne ha dato uno.
 */
export function messaggioReso(fai) {
  Hooks.on("renderChatMessage", (messaggio, html) => {
    fai(messaggio, html?.[0] ?? html ?? null);
  });
}

/**
 * Una voce nel menu contestuale della rubrica degli attori.
 * `condizione(attore)` e `azione(attore)` ricevono l'attore, non la riga.
 * `nome` puo' essere una funzione: la voce si aggancia al caricamento, quando
 * le traduzioni non ci sono ancora, e il nome si chiede quando il menu si apre.
 */
export function voceRubricaAttori({ nome, icona, condizione, azione }) {
  const attoreDi = (li) => game.actors.get(li.data("documentId"));
  Hooks.on("getActorDirectoryEntryContext", (html, voci) => {
    voci.push({
      name: typeof nome === "function" ? nome() : nome,
      icon: icona,
      condition: (li) => condizione(attoreDi(li)),
      callback: (li) => azione(attoreDi(li))
    });
  });
}

/**
 * Un tasto nell'intestazione della scheda di un attore. `crea(attore)`
 * torna `{ label, class, icon, azione }`, o `null` per non metterlo.
 */
export function tastoScheda(crea) {
  Hooks.on("getActorSheetHeaderButtons", (scheda, bottoni) => {
    const attore = scheda.document ?? scheda.actor;
    const tasto = crea(attore);
    if (!tasto) return;
    const { azione, ...resto } = tasto;
    bottoni.unshift({ ...resto, onclick: azione });
  });
}
