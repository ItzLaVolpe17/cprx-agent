/**
 * Registra in Handlebars i parziali dei template, con il nome che hanno in
 * Foundry (`modules/cprx-agent/templates/agent/banca.hbs`): le viste stanno
 * in sottocartelle di templates/, e agent.hbs e master.hbs le chiamano con
 * `{{> "..."}}`. Lo usano verifica.cjs, il banco e il giro.
 *
 * Torna l'elenco dei nomi registrati, che deve essere uguale a PARZIALI in
 * comune.js: e' quello che Foundry carica davvero.
 */
const fs = require("fs");
const path = require("path");

function registraParziali(Handlebars, radice) {
  const cartella = path.join(radice, "templates");
  const nomi = [];
  for (const file of fs.readdirSync(cartella, { recursive: true }).sort()) {
    const relativo = file.split(path.sep).join("/");
    if (!relativo.includes("/") || !relativo.endsWith(".hbs")) continue;
    const nome = `modules/cprx-agent/templates/${relativo}`;
    Handlebars.registerPartial(nome, fs.readFileSync(path.join(cartella, file), "utf8"));
    nomi.push(nome);
  }
  return nomi;
}

module.exports = { registraParziali };
