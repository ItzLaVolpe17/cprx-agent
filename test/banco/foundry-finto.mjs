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
  const Real = globalThis.Date;
  class DateStop extends Real {
    constructor(...args) {
      super(...(args.length ? args : [NOW]));
    }
    static now() { return NOW; }
  }
  globalThis.Date = DateStop;
}

/** Una Collection di Foundry, ridotta: un array con `get` e `getName`. */
export class Collection extends Array {
  get(id) { return this.find(x => x.id === id); }
  getName(name) { return this.find(x => x.name === name); }
  get contents() { return [...this]; }
}

/** Un attore: flag in memoria, sempre posseduto da chi guarda. */
export class ActorFake {
  constructor({ id, name, img = "", type = "character", system = {}, items = [], flags = {} }) {
    this.id = id;
    this._id = id;
    this.name = name;
    this.img = img;
    this.type = type;
    this.system = system;
    this.items = Collection.from(items);
    this.effects = new Collection();
    this.flags = { "cprx-agent": { ...flags } };
    this.isOwner = true;
  }
  getFlag(scope, key) { return this.flags[scope]?.[key]; }
  async setFlag(scope, key, value) {
    (this.flags[scope] ??= {})[key] = value;
    return this;
  }
  async unsetFlag(scope, key) {
    delete this.flags[scope]?.[key];
    return this;
  }
  testUserPermission() { return true; }
}

/** I file di lingua del modulo, letti come li leggerebbe Foundry. */
function loadLanguage(root, language) {
  return JSON.parse(fs.readFileSync(path.join(root, "lang", `${language}.json`), "utf8"));
}

function format(text, data = {}) {
  return String(text).replace(/\{(\w+)\}/g, (all, key) =>
    key in data ? String(data[key]) : all);
}

/**
 * Mette in `globalThis` quello che `agent.js` si aspetta di trovare.
 * Torna gli hook di `init` registrati, da chiamare dopo l'import.
 */
export function installFoundry({ root, language = "en" }) {
  stopClock();
  const texts = loadLanguage(root, language);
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
      randomID(length = 16) {
        counter += 1;
        return `bench${String(counter).padStart(length - 5, "0")}`.slice(0, length);
      }
    },
    audio: { AudioHelper: { play() {} } }
  };

  const user = { id: "userPlayer", name: "Giocatore", isGm: false, active: true };
  const master = { id: "userMaster", name: "Master", isGm: true, active: true };

  globalThis.game = {
    i18n: {
      lang: language,
      localize: (key) => texts[key] ?? key,
      format: (key, data) => format(texts[key] ?? key, data),
      has: (key) => key in texts
    },
    settings: {
      // Come in Foundry: le definizioni registrate, per chiave completa.
      settings: new Map(),
      register(form, key, definition) {
        settings.set(`${form}.${key}`, { definition, value: definition.default });
        this.settings.set(`${form}.${key}`, { key: key, namespace: form, ...definition });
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
    users: Collection.from([user, master]),
    actors: new Collection(),
    messages: new Collection(),
    packs: new Collection(),
    // Il contatore del mondo vale l'ora del banco in secondi: con `dataZero`
    // al 1970 (lo mette banco.mjs) la data di Night City e' quella di `ADESSO`.
    time: { worldTime: Math.floor(NOW / 1000), advance: async () => {} },
    system: { id: "cyberpunk-red-core" },
    modules: new Map([["cprx-agent", { id: "cprx-agent", active: true }]])
  };

  const silence = () => {};
  globalThis.ui = {
    notifications: { info: silence, warn: silence, error: silence },
    activeWindow: null
  };
  globalThis.Hooks = {
    on: silence,
    once(name, fn) { if (name === "init") hookInit.push(fn); },
    callAll: silence
  };
  globalThis.ChatMessage = { create: async () => null, getSpeaker: () => ({}) };
  globalThis.CONFIG = {};
  // Il browser, quanto ne tocca `agent.js` mentre si carica: un ascoltatore
  // sul ridimensionamento della finestra, che qui non scatta mai.
  // I parziali li registra il banco da se' (test/parziali.cjs).
  globalThis.loadTemplates = async () => {};
  globalThis.window = globalThis;
  globalThis.addEventListener = silence;
  globalThis.removeEventListener = silence;

  return { hookInit };
}
