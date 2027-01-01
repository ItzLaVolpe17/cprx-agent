/**
 * Tests scripts/compat.js: the four hooks that change shape in Foundry v13
 * sit behind one function each, and whoever uses them always gets the same
 * shape. They are tested here with the v12 shapes (the ones running today)
 * and, for the toolbar, with the v13 one too: it is the only case where
 * normalizing costs one line and does not mean migrating.
 *
 *   node check-compat.mjs
 */

const hooked = new Map();
globalThis.Hooks = { on: (name, fn) => hooked.set(name, fn) };
const actors = new Map([["a1", { id: "a1", name: "Zero" }]]);
globalThis.game = { actors: { get: (id) => actors.get(id) } };

const compat = await import("./scripts/compat.js");

let errors = 0;
let cases = 0;
function test(name, real) {
  cases += 1;
  if (real) return;
  errors += 1;
  console.error(`check-compat: BROKEN ${name}`);
}

// --- the toolbar ----------------------------------------------------------
{
  const button = { name: "cprx-agent", title: "T", icon: "i", button: true, onClick() {} };
  let on = true;
  compat.buttonBar(() => (on ? button : null));
  const hook = hooked.get("getSceneControlButtons");
  test("bar: hook attached with the v12 name", typeof hook === "function");

  const v12 = [{ name: "notes", tools: [] }, { name: "token", tools: [{ name: "select" }] }];
  hook(v12);
  test("bar v12: the button lands in the token group, at the end",
    v12[1].tools.length === 2 && v12[1].tools[1] === button && v12[0].tools.length === 0);

  const withoutToken = [{ name: "notes", tools: [] }];
  hook(withoutToken);
  test("bar v12: without a token group nothing happens", withoutToken[0].tools.length === 0);

  on = false;
  const off = [{ name: "token", tools: [] }];
  hook(off);
  test("bar: if the button maker returns null nothing is added", off[0].tools.length === 0);
  on = true;

  const v13 = { tokens: { name: "tokens", tools: { select: { name: "select", order: 1 } } } };
  hook(v13);
  test("bar v13: the button lands in tokens.tools by name",
    v13.tokens.tools["cprx-agent"]?.name === "cprx-agent");
}

// --- chat messages --------------------------------------------------------
{
  const seen = [];
  compat.messageRendered((message, element) => seen.push([message, element]));
  const hook = hooked.get("renderChatMessage");
  test("chat: hook attached with the v12 name", typeof hook === "function");

  const el = { style: {} };
  hook("m1", [el]);
  hook("m2", el);
  hook("m3", undefined);
  test("chat: the element always arrives bare, jQuery or not",
    seen.length === 3 && seen[0][1] === el && seen[1][1] === el && seen[0][0] === "m1");
  test("chat: without an element it gets null", seen[2][1] === null);
}

// --- the actor directory menu ---------------------------------------------
{
  const open = [];
  compat.entryContactsActors({
    name: "Apri", icon: "<i></i>",
    condition: (actor) => actor?.name === "Zero",
    action: (actor) => open.push(actor)
  });
  const hook = hooked.get("getActorDirectoryEntryContext");
  test("directory: hook attached with the v12 name", typeof hook === "function");

  const entries = [];
  hook({}, entries);
  const [entry] = entries;
  test("directory: an entry with name and icon", entries.length === 1 && entry.name === "Apri" && entry.icon === "<i></i>");
  let translation = "first";
  compat.entryContactsActors({ name: () => translation, icon: "", condition: () => true, action() {} });
  translation = "after";
  const other = [];
  hooked.get("getActorDirectoryEntryContext")({}, other);
  test("directory: a name function is asked when the menu opens", other[0]?.name === "after");
  const li = (id) => ({ data: (key) => (key === "documentId" ? id : undefined) });
  test("directory: the condition gets the actor", entry.condition(li("a1")) === true);
  test("directory: the condition on a missing actor is false", entry.condition(li("zz")) === false);
  entry.callback(li("a1"));
  test("directory: the action gets the actor", open.length === 1 && open[0].id === "a1");
}

// --- the sheet header -------------------------------------------------------
{
  let give = true;
  compat.buttonSheet((actor) => (give ? { label: "Agent", class: "c", icon: "i", action: () => actor } : null));
  const hook = hooked.get("getActorSheetHeaderButtons");
  test("sheet: hook attached with the v12 name", typeof hook === "function");

  const buttons = [{ label: "Chiudi" }];
  hook({ document: actors.get("a1") }, buttons);
  test("sheet: the button goes first, with onclick",
    buttons.length === 2 && buttons[0].label === "Agent" && buttons[0].class === "c"
    && buttons[0].icon === "i" && buttons[0].onclick().id === "a1");

  const old = [];
  hook({ actor: actors.get("a1") }, old);
  test("sheet: the actor is also taken from .actor", old[0]?.onclick().id === "a1");

  give = false;
  const nothing = [];
  hook({ document: actors.get("a1") }, nothing);
  test("sheet: if the button maker returns null nothing is added", nothing.length === 0);
}

if (errors) process.exit(1);
console.log(`check-compat: all good (${cases})`);
