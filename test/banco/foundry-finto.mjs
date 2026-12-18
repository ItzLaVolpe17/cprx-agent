/**
 * Un Foundry v12 finto, quanto basta per far girare il vero `agent.js` fuori
 * dal browser e chiedergli il contesto di una vista.
 *
 * Non simula Foundry: risponde alle sole domande che `agent.js` fa quando
 * costruisce una schermata. Se un giorno `agent.js` comincia a usare un
 * pezzo di `game` che qui non c'e', il banco si ferma con un errore che lo
 * nomina — ed e' il comportamento giusto: un ripiego silenzioso renderebbe
 * una schermata che in Foundry non esiste.
 */
import fs from "node:fs";
import path from "node:path";

/** L'istante fisso del banco: tutte le fotografie sono scattate qui. */
export const ADESSO = Date.UTC(2077, 2, 31, 2, 14, 0);

/**
 * `Date` con l'orologio fermo. Solo `Date.now()` e `new Date()` senza
 * argomenti cambiano: una data costruita da un numero resta quella.
 */
function fermaOrologio() {
  const Vera = globalThis.Date;
  class DataFerma extends Vera {
    constructor(...argomenti) {
      super(...(argomenti.length ? argomenti : [ADESSO]));
    }
    static now() { return ADESSO; }
  }
  globalThis.Date = DataFerma;
}

/** Una Collection di Foundry, ridotta: un array con `get` e `getName`. */
export class Raccolta extends Array {
  get(id) { return this.find(x => x.id === id); }
  getName(nome) { return this.find(x => x.name === nome); }
  get contents() { return [...this]; }
}

/** Un attore: flag in memoria, sempre posseduto da chi guarda. */
export class AttoreFinto {
  constructor({ id, name, img = "", type = "character", system = {}, items = [], flags = {} }) {
    this.id = id;
    this._id = id;
    this.name = name;
    this.img = img;
    this.type = type;
    this.system = system;
    this.items = Raccolta.from(items);
    this.effects = new Raccolta();
    this.flags = { "cprx-agent": { ...flags } };
    this.isOwner = true;
  }
  getFlag(ambito, chiave) { return this.flags[ambito]?.[chiave]; }
  async setFlag(ambito, chiave, valore) {
    (this.flags[ambito] ??= {})[chiave] = valore;
    return this;
  }
  async unsetFlag(ambito, chiave) {
    delete this.flags[ambito]?.[chiave];
    return this;
  }
  testUserPermission() { return true; }
}

/** I file di lingua del modulo, letti come li leggerebbe Foundry. */
function caricaLingua(radice, lingua) {
  return JSON.parse(fs.readFileSync(path.join(radice, "lang", `${lingua}.json`), "utf8"));
}

function formatta(testo, dati = {}) {
  return String(testo).replace(/\{(\w+)\}/g, (tutto, chiave) =>
    chiave in dati ? String(dati[chiave]) : tutto);
}

/**
 * Mette in `globalThis` quello che `agent.js` si aspetta di trovare.
 * Torna gli hook di `init` registrati, da chiamare dopo l'import.
 */
export function installaFoundry({ radice, lingua = "en" }) {
  fermaOrologio();
  const testi = caricaLingua(radice, lingua);
  const hookInit = [];
  const impostazioni = new Map();
  let contatore = 0;

  class ApplicationV2 {
    constructor(opzioni = {}) { this.options = opzioni; }
    render() { return this; }
    close() { return this; }
    setPosition() { return this; }
    bringToFront() {}
    get element() { return null; }
    get rendered() { return false; }
  }

  globalThis.foundry = {
    applications: {
      api: {
        ApplicationV2,
        HandlebarsApplicationMixin: (Base) => class extends Base {},
        DialogV2: { confirm: async () => true, prompt: async () => null }
      }
    },
    utils: {
      getProperty(oggetto, percorso) {
        return String(percorso).split(".").reduce((o, k) => o?.[k], oggetto);
      },
      // Identificativi stabili: due giri del banco devono dare la stessa resa.
      randomID(lunghezza = 16) {
        contatore += 1;
        return `banco${String(contatore).padStart(lunghezza - 5, "0")}`.slice(0, lunghezza);
      }
    },
    audio: { AudioHelper: { play() {} } }
  };

  const utente = { id: "utenteGiocatore", name: "Giocatore", isGM: false, active: true };
  const master = { id: "utenteMaster", name: "Master", isGM: true, active: true };

  globalThis.game = {
    i18n: {
      lang: lingua,
      localize: (chiave) => testi[chiave] ?? chiave,
      format: (chiave, dati) => formatta(testi[chiave] ?? chiave, dati),
      has: (chiave) => chiave in testi
    },
    settings: {
      // Come in Foundry: le definizioni registrate, per chiave completa.
      settings: new Map(),
      register(modulo, chiave, definizione) {
        impostazioni.set(`${modulo}.${chiave}`, { definizione, valore: definizione.default });
        this.settings.set(`${modulo}.${chiave}`, { key: chiave, namespace: modulo, ...definizione });
      },
      get(modulo, chiave) {
        const voce = impostazioni.get(`${modulo}.${chiave}`);
        if (!voce) throw new Error(`banco: impostazione non registrata ${modulo}.${chiave}`);
        return voce.valore;
      },
      async set(modulo, chiave, valore) {
        const voce = impostazioni.get(`${modulo}.${chiave}`);
        if (!voce) throw new Error(`banco: impostazione non registrata ${modulo}.${chiave}`);
        voce.valore = valore;
        return valore;
      }
    },
    user: utente,
    users: Raccolta.from([utente, master]),
    actors: new Raccolta(),
    messages: new Raccolta(),
    packs: new Raccolta(),
    // Il contatore del mondo vale l'ora del banco in secondi: con `dataZero`
    // al 1970 (lo mette banco.mjs) la data di Night City e' quella di `ADESSO`.
    time: { worldTime: Math.floor(ADESSO / 1000), advance: async () => {} },
    system: { id: "cyberpunk-red-core" },
    modules: new Map([["cprx-agent", { id: "cprx-agent", active: true }]])
  };

  const silenzio = () => {};
  globalThis.ui = {
    notifications: { info: silenzio, warn: silenzio, error: silenzio },
    activeWindow: null
  };
  globalThis.Hooks = {
    on: silenzio,
    once(nome, funzione) { if (nome === "init") hookInit.push(funzione); },
    callAll: silenzio
  };
  globalThis.ChatMessage = { create: async () => null, getSpeaker: () => ({}) };
  globalThis.CONFIG = {};
  // Il browser, quanto ne tocca `agent.js` mentre si carica: un ascoltatore
  // sul ridimensionamento della finestra, che qui non scatta mai.
  // I parziali li registra il banco da se' (test/parziali.cjs).
  globalThis.loadTemplates = async () => {};
  globalThis.window = globalThis;
  globalThis.addEventListener = silenzio;
  globalThis.removeEventListener = silenzio;

  return { hookInit };
}
