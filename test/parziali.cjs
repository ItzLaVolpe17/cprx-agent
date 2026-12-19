/**
 * Registra in Handlebars i parziali dei template, con il nome che hanno in
 * Foundry (`modules/cprx-agent/templates/phone/bank.hbs`): le viste stanno
 * in sottocartelle di templates/, e agent.hbs e master.hbs le chiamano con
 * `{{> "..."}}`. Lo usano verifica.cjs, il banco e il giro.
 *
 * Torna l'elenco dei nomi registrati, che deve essere uguale a PARZIALI in
 * comune.js: e' quello che Foundry carica davvero.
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
