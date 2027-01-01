/**
 * Settings: identity, look, number, reset, export.
 *
 * Methods of the `Agent` class: they are mounted on the class in
 * `phone.js` with `mix()`, so `this` is the window as if they
 * were written inside it. `actions` are the static methods (the
 * `data-action` handlers), `methods` the instance ones.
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
   * Settings as on a real phone: who you are at the top, below a
   * list of sections, and each section a screen of its own
   * (`status.setSection`). It used to be all in one column — theme, wallpaper,
   * number, names, accent, backup — and it looked like a form to fill in.
   *
   * No fake toggles: every row is data or a setting the module really
   * has. The client settings (sounds, opening on calls, scanlines) were
   * only in Foundry's menu, and here at last they are where whoever holds
   * the phone looks for them.
   */
  _contextSettings() {
    const themeCurrent = game.settings.get(MODULE, "theme");
    const section = this.status.setSection ?? null;
    const contacts = readEntries(this.actor, "contacts");
    const hiddenNumbers = contacts.filter(c => c.concealed).length;
    const bought = appInstalled(this.actor).filter(k => APP_PURCHASABLE[k] && !APP_PURCHASABLE[k].builtIn);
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
      [`set_${section ?? "list"}`]: true,

      // The list: three groups, like a phone's settings.
      setGroups: [
        { name: game.i18n.localize("CPRX.SetGroupYour"), entries: [
          entry("look", "fa-solid fa-palette", nameTheme),
          entry("sounds", "fa-solid fa-bell", toggle("sounds") ? game.i18n.localize("CPRX.On") : game.i18n.localize("CPRX.Off"))
        ] },
        { name: game.i18n.localize("CPRX.SetGroupNetwork"), entries: [
          entry("privacy", "fa-solid fa-user-secret",
            hiddenNumbers ? game.i18n.format("CPRX.SetHidden", { n: hiddenNumbers }) : numberOf(this.actor)),
          entry("app", "fa-solid fa-table-cells", String(bought.length))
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
      // Two boxes and a toggle: the Agent calls you by one or by
      // the other. There is no longer a third name to invent.
      greetingHandle: greetingWith(this.actor) === "handle",
      number: numberOf(this.actor),
      // The identity card at the top: who you are and on which line, as on a
      // real phone.
      initial: initials(this.epithet),
      identityName: this.epithet,
      identityRow: `${this._templateAgent()} · ${numberOf(this.actor)}`,
      agentInternal: !!this.actor.getFlag(MODULE, "agentInternal"),
      gps: !!this.actor.getFlag(MODULE, "gps"),

      // Sounds and notifications: the module's client settings. They apply to
      // whoever sits at the monitor, not to the character — and the section
      // says so.
      scanlines: toggle("scanlines"),
      setToggles: ["sounds", "openOnCall", "notifyChanges"].map(key => ({
        key, on: toggle(key),
        name: game.i18n.localize(`CPRX.SetToggle_${key}`),
        note: game.i18n.localize(`CPRX.SetToggleNote_${key}`)
      })),

      // Privacy: towards whom the number goes out hidden. The mark sits on the contacts
      // entry, and here it is all seen together.
      setContacts: contacts.map(c => ({
        id: c.id, name: c.name || "—", concealed: !!c.concealed
      })),
      setHidden: hiddenNumbers,

      // The bought and installed Apps: built-in ones cannot be removed and
      // are not here.
      setApp: bought.map(k => ({
        key: k,
        name: nameAppFor(this.actor, k),
        maker: APP_PURCHASABLE[k].maker ?? "",
        icon: APP_PURCHASABLE[k].icon,
        monthly: !!APP_PURCHASABLE[k].monthly,
        fixed: !!APP_PURCHASABLE[k].onlyMaster && !game.user.isGM
      })),

      // Device info: only things the Agent knows about itself.
      setInfo: [
        { name: game.i18n.localize("CPRX.Device"), value: this._templateAgent() },
        { name: game.i18n.localize("CPRX.NumberDefault"), value: serialOf(this.actor) },
        { name: game.i18n.localize("CPRX.NumberAgent"), value: numberOf(this.actor) || "—" },
        { name: game.i18n.localize("CPRX.SetArchive"), value: `${archive} / ${limit}` },
        { name: game.i18n.localize("CPRX.SetAppInstalled"), value: String(appInstalled(this.actor).length) },
        { name: game.i18n.localize("CPRX.SetSystem"), value: `CPRX OS ${game.modules.get(MODULE)?.version ?? ""}`.trim() }
      ],
      setArchivePercent: Math.min(100, Math.round((archive / limit) * 100)),

      // The wallpaper. The first tile is «none»: without it, the only way to
      // get back to the theme background would be never to have chosen one.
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
   * The wallpaper. It lives on the actor and not in the client settings: the theme is
   * the taste of whoever sits at the monitor, the wallpaper is a character's
   * phone — and two characters of the same player have two of them.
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

    await assignNumber(this.actor, { strength: true });
    this.render();
  },

  /* ---------------------------------------------------------------- */
  /* Look and preferences                                              */
  /* ---------------------------------------------------------------- */

  async _onChooseTheme(event, target) {
    await game.settings.set(MODULE, "theme", target.dataset.theme);
    this.render();
  },

  /**
   * Reset: the phone goes back to as-bought and restarts from setup.
   * It wipes what is on the device and **not** the bought Apps or the
   * money, which are on the sheet.
   *
   * The confirmation is not ceremony: contacts, notes, jobs and archive
   * are lost here, and there is no way to put them back.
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
   * The Agent in a file. It is downloaded from the browser with a link created on
   * the fly: it does not go through the server and does not touch the data folder.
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
    const address = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = address;
    link.download = nameFile;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(address), 1000);
    ui.notifications.info(game.i18n.format("CPRX.BackupExported", { file: nameFile }));
  },

  /**
   * A file picked from the player's disk and read in the browser: it is not a
   * `FilePicker` and loads nothing into the world (trap 1). The field is
   * created on the fly and is not in the template — an `input[type=file]` would go
   * through the generic input rule (trap 20).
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

    let parsed;
    try {
      parsed = JSON.parse(await file.text());
    } catch {
      ui.notifications.error(game.i18n.localize("CPRX.BackupNotValid"));
      return;
    }

    const master = game.user.isGM;
    const plan = prepareBackup(parsed, {
      master, limitThread: limitThread(),
      gladiatorValid: (id) => !!game.actors.get(id)
    });
    if (plan.error) {
      ui.notifications.error(game.i18n.localize(plan.error));
      return;
    }

    // The name in the file was written by anyone: it is escaped before putting it
    // in the confirmation dialog, which is HTML.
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
   * Saves what is in the open section, and only that. Settings used to be
   * a single screen and the button read everything; with
   * sections a field that is not there came back «empty» or «off» and wiped
   * the value — the internal Agent switched off when saving the accent.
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

  /** Enters a settings section, or goes back to the list. */
  _onSettingsSection(event, target) {
    this.status.setSection = target.dataset.section || null;
    this._scroll = 0;
    this.render();
  },

  /**
   * The module's client settings, from the Agent's Settings. They belong
   * to whoever sits at the monitor: anyone changes them, even without
   * owning the sheet. The list is closed.
   */
  async _onSettingsToggle(event, target) {
    const key = target.dataset.key;
    if (!["sounds", "openOnCall", "notifyChanges", "scanlines"].includes(key)) return;
    await game.settings.set(MODULE, key, !game.settings.get(MODULE, key));
    this.render();
  },

  /** Hides or shows the number towards a contact, from the Privacy section. */
  async _onSettingsHide(event, target) {
    if (!this.canWrite) return;
    const entries = readEntries(this.actor, "contacts")
      .map(c => (c.id === target.dataset.id ? { ...c, concealed: !c.concealed } : c));
    await writeEntries(this.actor, "contacts", entries);
    this.render();
  },
};
