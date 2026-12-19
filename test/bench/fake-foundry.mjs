/**
 * A fake Foundry v12, just enough to run the real `agent.js` outside the
 * browser and ask it for a view's context.
 *
 * It does not simulate Foundry: it answers only the questions `agent.js`
 * asks while building a screen. If one day `agent.js` starts using a part
 * of `game` that is not here, the bench stops with an error naming it, and
 * that is the right behaviour: a silent fallback would render a screen
 * that does not exist in Foundry.
 */
import fs from "node:fs";
import path from "node:path";

/** The bench's fixed instant: every snapshot is taken here. */
export const NOW = Date.UTC(2077, 2, 31, 2, 14, 0);

/**
 * `Date` with the clock stopped. Only `Date.now()` and `new Date()` with no
 * arguments change: a date built from a number stays what it is.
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

/** A Foundry Collection, reduced: an array with `get` and `getName`. */
export class Collection extends Array {
  get(id) { return this.find(x => x.id === id); }
  getName(name) { return this.find(x => x.name === name); }
  get contents() { return [...this]; }
}

/** An actor: flags in memory, always owned by whoever looks. */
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

/** The module's language files, read as Foundry would read them. */
function loadLanguage(root, language) {
  return JSON.parse(fs.readFileSync(path.join(root, "lang", `${language}.json`), "utf8"));
}

function format(text, data = {}) {
  return String(text).replace(/\{(\w+)\}/g, (all, key) =>
    key in data ? String(data[key]) : all);
}

/**
 * Puts in `globalThis` what `agent.js` expects to find.
 * Returns the registered `init` hooks, to call after the import.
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
      // Stable ids: two runs of the bench must give the same render.
      randomID(length = 16) {
        counter += 1;
        return `bench${String(counter).padStart(length - 5, "0")}`.slice(0, length);
      }
    },
    audio: { AudioHelper: { play() {} } }
  };

  const user = { id: "userPlayer", name: "Giocatore", isGM: false, active: true };
  const master = { id: "userMaster", name: "Master", isGM: true, active: true };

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
    // The world counter is the bench time in seconds: with `dateZero` at
    // 1970 (bench.mjs sets it) the Night City date is that of `NOW`.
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
  // The browser, as much of it as `agent.js` touches while loading: a
  // listener on window resize, which never fires here.
  // The bench registers the partials itself (test/partials.cjs).
  globalThis.loadTemplates = async () => {};
  globalThis.window = globalThis;
  globalThis.addEventListener = silence;
  globalThis.removeEventListener = silence;

  return { hookInit };
}
