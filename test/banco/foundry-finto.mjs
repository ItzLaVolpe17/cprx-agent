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
export const NOW = Date.UTC(2077, 2, 31, 2, 14, 0);

/**
 * `Date` con l'orologio fermo. Solo `Date.now()` e `new Date()` senza
 * argomenti cambiano: una data costruita da un numero resta quella.
 */
function stopClock() {
  const Vera = globalThis.Date;
  class DateStop extends Vera {
    constructor(...argomenti) {
      super(...(argomenti.length ? argomenti : [NOW]));
    }
    static now() { return NOW; }
  }
  globalThis.Date = DateStop;
}

/** Una Collection di Foundry, ridotta: un array con `get` e `getName`. */
export class Raccolta extends Array {
  get(id) { return this.find(x => x.id === id); }
  getName(name) { return this.find(x => x.name === name); }
  get contents() { return [...this]; }
}

/** Un attore: flag in memoria, sempre posseduto da chi guarda. */
export class ActorFinto {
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
  getFlag(ambito, key) { return this.flags[ambito]?.[key]; }
  async setFlag(ambito, key, value) {
    (this.flags[ambito] ??= {})[key] = value;
    return this;
  }
  async unsetFlag(ambito, key) {
    delete this.flags[ambito]?.[key];
    return this;
  }
  testUserPermission() { return true; }
}

/** I file di lingua del modulo, letti come li leggerebbe Foundry. */
function loadLingua(radice, lingua) {
  return JSON.parse(fs.readFileSync(path.join(radice, "lang", `${lingua}.json`), "utf8"));
}

function format(text, data = {}) {
  return String(text).replace(/\{(\w+)\}/g, (tutto, key) =>
    key in data ? String(data[key]) : tutto);
}

/**
 * Mette in `globalThis` quello che `agent.js` si aspetta di trovare.
 * Torna gli hook di `init` registrati, da chiamare dopo l'import.
 */
export function installFoundry({ radice, lingua = "en" }) {
  stopClock();
  const testi = loadLingua(radice, lingua);
  const hookInit = [];
  const settings = new Map();
  let counter = 0;

  class ApplicationV2 {
    constructor(options = {}) { this.options = options; }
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
      getProperty(subject, keyPath) {
        return String(keyPath).split(".").reduce((o, k) => o?.[k], subject);
      },
      // Identificativi stabili: due giri del banco devono dare la stessa resa.
      randomID(lunghezza = 16) {
        counter += 1;
        return `bench${String(counter).padStart(lunghezza - 5, "0")}`.slice(0, lunghezza);
      }
    },
    audio: { AudioHelper: { play() {} } }
  };

  const user = { id: "userPlayer", name: "Giocatore", isGm: false, active: true };
  const master = { id: "userMaster", name: "Master", isGm: true, active: true };

  globalThis.game = {
    i18n: {
      lang: lingua,
      localize: (key) => testi[key] ?? key,
      format: (key, data) => format(testi[key] ?? key, data),
      has: (key) => key in testi
    },
    settings: {
      // Come in Foundry: le definizioni registrate, per chiave completa.
      settings: new Map(),
      register(form, key, definizione) {
        settings.set(`${form}.${key}`, { definizione, value: definizione.default });
        this.settings.set(`${form}.${key}`, { key: key, namespace: form, ...definizione });
      },
      get(form, key) {
        const entry = settings.get(`${form}.${key}`);
        if (!entry) throw new Error(`banco: impostazione non registrata ${form}.${key}`);
        return entry.value;
      },
      async set(form, key, value) {
        const entry = settings.get(`${form}.${key}`);
        if (!entry) throw new Error(`banco: impostazione non registrata ${form}.${key}`);
        entry.value = value;
        return value;
      }
    },
    user: user,
    users: Raccolta.from([user, master]),
    actors: new Raccolta(),
    messages: new Raccolta(),
    packs: new Raccolta(),
    // Il contatore del mondo vale l'ora del banco in secondi: con `dataZero`
    // al 1970 (lo mette banco.mjs) la data di Night City e' quella di `ADESSO`.
    time: { worldTime: Math.floor(NOW / 1000), advance: async () => {} },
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
    once(name, funzione) { if (name === "init") hookInit.push(funzione); },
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
