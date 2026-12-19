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
    const name = `modules/cprx-agent/templates/${relative}`;
    Handlebars.registerPartial(name, fs.readFileSync(path.join(folder, file), "utf8"));
    names.push(name);
  }
  return names;
}

module.exports = { registerPartials };
