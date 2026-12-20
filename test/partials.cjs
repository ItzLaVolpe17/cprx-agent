/**
 * Registers the template partials in Handlebars, with the name they have
 * in Foundry (`modules/cprx-agent/templates/phone/bank.hbs`): the views
 * live in subfolders of templates/, and phone.hbs and console.hbs call
 * them with `{{> "..."}}`. Used by check.cjs, the bench and the tour.
 *
 * Returns the list of registered names, which must equal PARTIALS in
 * common.js: that is what Foundry really loads.
 */
const fs = require("fs");
const path = require("path");

function registerPartials(Handlebars, root) {
  const folder = path.join(root, "templates");
  const names = [];
  for (const file of fs.readdirSync(folder, { recursive: true }).sort()) {
    const relative = file.split(path.sep).join("/");
    if (!relative.includes("/") || !relative.endsWith(".hbs")) continue;
    // The Agent's parts are templates Foundry renders itself (`PARTS`),
    // not partials: `assembleAgent()` puts them together.
    if (relative.startsWith("parts/")) continue;
    const name = `modules/cprx-agent/templates/${relative}`;
    Handlebars.registerPartial(name, fs.readFileSync(path.join(folder, file), "utf8"));
    names.push(name);
  }
  return names;
}

/** The Agent's parts, in the order Foundry draws them (`PARTS_ORDER`). */
const PARTS = ["status", "banner", "screen", "dock"];

/**
 * The Agent window as Foundry draws it since Phase 2: the frame
 * (`templates/phone.hbs`) with an empty place per part, and each part
 * (`templates/parts/*.hbs`) put in its place with `data-application-part`
 * on its root, as Foundry's own part replacement does. Returns a function
 * of the context, like `Handlebars.compile()`.
 *
 * `{ bare: true }` leaves the parts' wrappers out: check.cjs uses it to
 * compare with the single template the window had before.
 */
function assembleAgent(Handlebars, root, { bare = false } = {}) {
  const read = (name) => fs.readFileSync(path.join(root, "templates", name), "utf8");
  const frame = Handlebars.compile(read("phone.hbs"));
  const parts = Object.fromEntries(PARTS.map(id => {
    let text = read(`parts/${id}.hbs`);
    if (bare) {
      text = text.replace(/^<div class="agent-part [^"]*">\n/m, "").replace(/<\/div>\n$/, "");
    }
    return [id, Handlebars.compile(text)];
  }));
  return (context) => {
    let html = frame(context);
    for (const id of PARTS) {
      let part = parts[id](context).trim();
      if (!bare) part = part.replace(/^<div class="agent-part ([^"]*)">/, `<div class="agent-part $1" data-application-part="${id}">`);
      html = html.replace(`<div data-application-part="${id}"></div>`, () => part);
    }
    return html;
  };
}

module.exports = { registerPartials, assembleAgent, PARTS };
