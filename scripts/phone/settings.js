/**
 * Le impostazioni: identita', aspetto, numero, ripristino, esportazione.
 *
 * Metodi della classe `Agent`: si montano sulla classe in
 * `finestra.js` con `mescola()`, quindi `this` e' la finestra come se
 * fossero scritti dentro. `azioni` sono i metodi statici (i gestori di
 * `data-action`), `metodi` quelli dell'istanza.
 */
import {
  APP_PURCHASABLE, MODULE, WALLPAPERS, THEMES, now, esc, pathWallpaper,
  wallpaperOf
} from "../common.js";
import {
  assignNumber, numberOf
} from "../network.js";
import {
  initials
} from "../hiding.js";
import {
  thread, limitThread
} from "../archive.js";
import {
  greetingWith, serialOf
} from "../character.js";
import {
  resetAgent
} from "../setup.js";
import {
  dataBackup, importAgent, prepareBackup
} from "../backup.js";
import {
  nameAppFor
} from "../corp.js";
import {
  appInstalled, readEntries, writeEntries
} from "../data.js";
import {
  Agent
} from "../phone.js";

export const methods = {

  /**
   * Le impostazioni come su un telefono vero: in cima chi sei, sotto un
   * elenco di sezioni, e ogni sezione una schermata sua
   * (`stato.impSezione`). Prima era tutto in una colonna — tema, sfondo,
   * numero, nomi, accento, backup — e sembrava un modulo da compilare.
   *
   * Nessun interruttore finto: ogni riga e' un dato o un'impostazione che
   * il modulo ha davvero. Le impostazioni client (suoni, apertura sulle
   * chiamate, righe di scansione) erano solo nel menu di Foundry, e qui
   * finalmente si trovano dove le cerca chi ha il telefono in mano.
   */
  _contextSettings() {
    const themeCurrent = game.settings.get(MODULE, "theme");
    const section = this.status.setSection ?? null;
    const contacts = readEntries(this.actor, "contacts");
    const hiddenNumbers = contacts.filter(c => c.concealed).length;
    const comprate = appInstalled(this.actor).filter(k => APP_PURCHASABLE[k] && !APP_PURCHASABLE[k].ofDefault);
    const limit = Math.max(1, Number(game.settings.get(MODULE, "limitThread")) || 300);
    const archive = thread(this.actor).length;
    const toggle = (key) => !!game.settings.get(MODULE, key);
    const nameTheme = game.i18n.localize(THEMES[themeCurrent] ?? "");

    const entry = (key, icon, value) => ({
      key, icon, value,
      name: game.i18n.localize(`CPRX.SetSection_${key}`)
    });

    return {
      viewSettings: true,
      setSection: section,
      setTitle: section ? game.i18n.localize(`CPRX.SetSection_${section}`) : game.i18n.localize("CPRX.Settings"),
      setList: !section,
      [`imp_${section ?? "list"}`]: true,

      // L'elenco: tre gruppi, come le impostazioni di un telefono.
      setGroups: [
        { name: game.i18n.localize("CPRX.SetGroupYour"), entries: [
          entry("look", "fa-solid fa-palette", nameTheme),
          entry("sounds", "fa-solid fa-bell", toggle("sounds") ? game.i18n.localize("CPRX.On") : game.i18n.localize("CPRX.Off"))
        ] },
        { name: game.i18n.localize("CPRX.SetGroupNetwork"), entries: [
          entry("privacy", "fa-solid fa-user-secret",
            hiddenNumbers ? game.i18n.format("CPRX.SetHidden", { n: hiddenNumbers }) : numberOf(this.actor)),
          entry("app", "fa-solid fa-table-cells", String(comprate.length))
        ] },
        { name: game.i18n.localize("CPRX.SetGroupDevice"), entries: [
          entry("device", "fa-solid fa-microchip", this._templateAgent()),
          ...(this.canWrite ? [entry("backup", "fa-solid fa-box-archive", "")] : [])
        ] }
      ],

      themes: Object.entries(THEMES).map(([key, label]) => ({
        key,
        label: game.i18n.localize(label),
        enabled: key === themeCurrent
      })),
      accent: game.settings.get(MODULE, "accent") ?? "",
      handle: this.actor.getFlag(MODULE, "handle") ?? "",
      nameReal: this.actor.getFlag(MODULE, "nameReal") ?? "",
      // Due caselle e un interruttore: l'Agent ti chiama con l'una o con
      // l'altra. Non c'e' piu' un terzo nome da inventare.
      greetingHandle: greetingWith(this.actor) === "handle",
      number: numberOf(this.actor),
      // La scheda d'identita' in cima: chi sei e su che linea, come sul
      // telefono vero.
      initial: initials(this.appellativo),
      identityName: this.appellativo,
      identityRow: `${this._templateAgent()} · ${numberOf(this.actor)}`,
      agentInternal: !!this.actor.getFlag(MODULE, "agentInternal"),
      gps: !!this.actor.getFlag(MODULE, "gps"),

      // Suoni e notifiche: le impostazioni client del modulo. Valgono per
      // chi ha il monitor davanti, non per il personaggio — e la sezione
      // lo dice.
      scanlines: toggle("scanlines"),
      setLeve: ["sounds", "openOnCall", "notifyChanges"].map(key => ({
        key, on: toggle(key),
        name: game.i18n.localize(`CPRX.SetToggle_${key}`),
        note: game.i18n.localize(`CPRX.SetToggleNotes_${key}`)
      })),

      // Privacy: verso chi il numero esce coperto. Il segno sta sulla voce
      // di rubrica, e qui si vede tutto insieme.
      setContacts: contacts.map(c => ({
        id: c.id, name: c.name || "—", concealed: !!c.concealed
      })),
      setHidden: hiddenNumbers,

      // Le App comprate e installate: quelle di serie non si tolgono e
      // non stanno qui.
      setApp: comprate.map(k => ({
        key: k,
        name: nameAppFor(this.actor, k),
        maker: APP_PURCHASABLE[k].maker ?? "",
        icon: APP_PURCHASABLE[k].icon,
        monthly: !!APP_PURCHASABLE[k].monthly,
        fissa: !!APP_PURCHASABLE[k].onlyMaster && !game.user.isGm
      })),

      // Info dispositivo: solo cose che l'Agent sa di se'.
      setInfo: [
        { name: game.i18n.localize("CPRX.Device"), value: this._templateAgent() },
        { name: game.i18n.localize("CPRX.NumberDefault"), value: serialOf(this.actor) },
        { name: game.i18n.localize("CPRX.NumberAgent"), value: numberOf(this.actor) || "—" },
        { name: game.i18n.localize("CPRX.SetArchive"), value: `${archive} / ${limit}` },
        { name: game.i18n.localize("CPRX.SetAppInstalled"), value: String(appInstalled(this.actor).length) },
        { name: game.i18n.localize("CPRX.SetSystem"), value: `CPRX OS ${game.modules.get(MODULE)?.version ?? ""}`.trim() }
      ],
      setArchivePercent: Math.min(100, Math.round((archive / limit) * 100)),

      // Lo sfondo. La prima tessera e' «nessuno»: senza, l'unico modo di
      // tornare al fondo del tema sarebbe non averne mai scelto uno.
      wallpaperChosen: wallpaperOf(this.actor),
      wallpaperName: WALLPAPERS.find(s => s.key === wallpaperOf(this.actor))?.label
        ?? game.i18n.localize("CPRX.WallpaperNobody"),
      wallpapers: [
        {
          key: "",
          label: game.i18n.localize("CPRX.WallpaperNobody"),
          url: "",
          chosen: wallpaperOf(this.actor) === ""
        },
        ...WALLPAPERS.map(s => ({
          key: s.key,
          label: s.label,
          url: pathWallpaper(s.key),
          chosen: s.key === wallpaperOf(this.actor)
        }))
      ]
    };
  },
};

export const actions = {

  /**
   * Lo sfondo. Sta sull'attore e non nelle impostazioni client: il tema e'
   * il gusto di chi ha il monitor davanti, lo sfondo e' il telefono di un
   * personaggio — e due personaggi dello stesso giocatore ne hanno due.
   */
  async _onWallpaper(event, target) {
    if (!this.canWrite) return;
    await this.actor.setFlag(MODULE, "wallpaper", target.dataset.wallpaper ?? "");
    this.render();
  },

  async _onRegenerateNumber() {
    if (!this.canWrite) return;

    const confirm = await Agent._askConfirm(
      game.i18n.localize("CPRX.RegenerateNumber"),
      game.i18n.localize("CPRX.RegenerateNumberText")
    );
    if (!confirm) return;

    await assignNumber(this.actor, { forza: true });
    this.render();
  },

  /* ---------------------------------------------------------------- */
  /* Aspetto e preferenze                                              */
  /* ---------------------------------------------------------------- */

  async _onChooseTheme(event, target) {
    await game.settings.set(MODULE, "theme", target.dataset.theme);
    this.render();
  },

  /**
   * Ripristino: il telefono torna come appena comprato e riparte dal setup.
   * Cancella quello che sta sul dispositivo e **non** le App comprate ne' i
   * soldi, che stanno sulla scheda.
   *
   * La conferma non e' cerimonia: qui si perdono rubrica, note, lavori e
   * archivio, e non c'e' modo di rimetterli.
   */
  async _onReset() {
    if (!this.canWrite) return;

    const ok = await Agent._askConfirm(
      game.i18n.localize("CPRX.Reset"),
      game.i18n.localize("CPRX.ResetConfirm"));
    if (!ok) return;

    await resetAgent(this.actor);
    this.status = { app: null, edit: null };
    this._setupStep = 0;
    this._unlocked = false;
    this._page = 0;
    this.render();
    ui.notifications.info(game.i18n.localize("CPRX.ResetDone"));
  },

  /**
   * L'Agent in un file. Si scarica dal browser con un collegamento creato al
   * volo: non passa dal server e non tocca la cartella dei dati.
   */
  _onAgentExport() {
    if (!this.canWrite) return;
    const content = dataBackup(this.actor.flags?.[MODULE] ?? {}, {
      name: this.actor.name,
      moduleVersion: game.modules.get(MODULE)?.version ?? "",
      when: now()
    });
    const nameFile = `agent-${(this.actor.name || "without-name").toLowerCase()
      .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "agent"}.json`;
    const blob = new Blob([JSON.stringify(content, null, 2)], { type: "application/json" });
    const indirizzo = URL.createObjectURL(blob);
    const collegamento = document.createElement("a");
    collegamento.href = indirizzo;
    collegamento.download = nameFile;
    document.body.appendChild(collegamento);
    collegamento.click();
    collegamento.remove();
    window.setTimeout(() => URL.revokeObjectURL(indirizzo), 1000);
    ui.notifications.info(game.i18n.format("CPRX.BackupExported", { file: nameFile }));
  },

  /**
   * Un file scelto dal disco di chi gioca e letto nel browser: non e' un
   * `FilePicker` e non carica niente nel mondo (trappola 1). Il campo si
   * crea al volo e non sta nel template — un `input[type=file]` passerebbe
   * dalla regola generica sugli input (trappola 20).
   */
  async _onAgentImport() {
    if (!this.canWrite) return;
    const file = await new Promise((resolve) => {
      const field = document.createElement("input");
      field.type = "file";
      field.accept = "application/json,.json";
      field.addEventListener("change", () => resolve(field.files?.[0] ?? null), { once: true });
      field.addEventListener("cancel", () => resolve(null), { once: true });
      field.click();
    });
    if (!file) return;

    let bed;
    try {
      bed = JSON.parse(await file.text());
    } catch {
      ui.notifications.error(game.i18n.localize("CPRX.BackupNotValid"));
      return;
    }

    const master = game.user.isGm;
    const plan = prepareBackup(bed, {
      master, limitThread: limitThread(),
      gladiatorValid: (id) => !!game.actors.get(id)
    });
    if (plan.error) {
      ui.notifications.error(game.i18n.localize(plan.error));
      return;
    }

    // Il nome nel file l'ha scritto chiunque: si sfugge prima di metterlo
    // nella finestra di conferma, che e' HTML.
    const rows = [game.i18n.format("CPRX.BackupConfirm", {
      name: esc(plan.name || "—"),
      data: plan.exported ? esc(new Date(plan.exported).toLocaleString(game.i18n.lang)) : "—",
      actor: esc(this.actor.name)
    })];
    if (!master) rows.push(game.i18n.localize("CPRX.BackupOnlyPersonal"));
    if (plan.skipped.length) {
      rows.push(game.i18n.format("CPRX.BackupSkipped", { keys: esc(plan.skipped.join(", ")) }));
    }
    const ok = await Agent._askConfirm(game.i18n.localize("CPRX.BackupImport"), rows.join("</p><p>"));
    if (!ok) return;

    await importAgent(this.actor, plan);
    this.status = { app: null, edit: null };
    this._page = 0;
    this.render();
    ui.notifications.info(game.i18n.localize("CPRX.BackupImported"));
  },

  /**
   * Salva quello che c'e' nella sezione aperta, e solo quello. Prima le
   * impostazioni erano una schermata sola e il tasto leggeva tutto; con le
   * sezioni un campo che non c'e' tornava «vuoto» o «spento» e cancellava
   * il valore — l'Agent interno si spegneva salvando l'accento.
   */
  async _onSavePreferences() {
    const field = (name) => this.element.querySelector(`[name="${name}"]`);

    if (field("accent")) await game.settings.set(MODULE, "accent", (field("accent").value ?? "").trim());
    if (!this.canWrite) return this.render();

    if (field("handle")) await this.actor.setFlag(MODULE, "handle", (field("handle").value ?? "").trim());
    if (field("nameReal")) await this.actor.setFlag(MODULE, "nameReal", (field("nameReal").value ?? "").trim());
    if (field("greeting")) await this.actor.setFlag(MODULE, "greeting", field("greeting").checked ? "name" : "handle");
    ui.notifications.info(game.i18n.localize("CPRX.SetSaved"));
    this.render();
  },

  /** Entra in una sezione delle impostazioni, o torna all'elenco. */
  _onSettingsSection(event, target) {
    this.status.setSection = target.dataset.section || null;
    this._scroll = 0;
    this.render();
  },

  /**
   * Le impostazioni client del modulo, dalle Impostazioni dell'Agent. Sono
   * di chi ha il monitor davanti: le cambia chiunque, anche senza
   * possedere la scheda. L'elenco e' chiuso.
   */
  async _onSettingsToggle(event, target) {
    const key = target.dataset.key;
    if (!["sounds", "openOnCall", "notifyChanges", "scanlines"].includes(key)) return;
    await game.settings.set(MODULE, key, !game.settings.get(MODULE, key));
    this.render();
  },

  /** Copre o scopre il numero verso un contatto, dalla sezione Privacy. */
  async _onSettingsHide(event, target) {
    if (!this.canWrite) return;
    const entries = readEntries(this.actor, "contacts")
      .map(c => (c.id === target.dataset.id ? { ...c, concealed: !c.concealed } : c));
    await writeEntries(this.actor, "contacts", entries);
    this.render();
  },
};
