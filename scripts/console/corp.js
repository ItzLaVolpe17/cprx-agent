/**
 * Corp Link: archivio aziendale, badge, installazione.
 *
 * Metodi della classe `AgentMaster`: si montano sulla classe in
 * `master.js` con `mescola()`, quindi `this` e' la finestra come se
 * fossero scritti dentro. `azioni` sono i metodi statici (i gestori di
 * `data-action`), `metodi` quelli dell'istanza.
 */
import {
  MODULE, now
} from "../common.js";
import {
  listPlayers
} from "../network.js";
import {
  labelWhen, timeWorld
} from "../clock.js";
import {
  identity
} from "../character.js";
import {
  COLORS_CORP, CORPORATIONS, CORP_TYPES, LEVEL_CORP_MAX, corpArchive,
  writeCorpArchive, statusCorp
} from "../corp.js";
import {
  appInstalled, appOwned
} from "../data.js";
import {
  Agent
} from "../phone.js";

export const methods = {

  /**
   * L'archivio aziendale e i badge del tavolo. **Corp Link si governa tutta
   * da qui**: nell'App non c'e' un solo tasto di scrittura.
   *
   * Terzo archivio condiviso dopo il casellario NCPD e il Database Urbano, e
   * per la stessa ragione: un avviso di Arasaka non e' di nessun
   * personaggio. Ci scrive solo il master — un giocatore che chiamasse
   * `scriviCorpArchivio()` fallirebbe in silenzio.
   *
   * Tre generi in un archivio solo: avvisi in bacheca, aree con la loro
   * soglia di livello, incarichi con la loro paga. Tenerli in tre
   * impostazioni voleva dire tre volte lo stesso codice.
   *
   * Sotto, chi ha un badge — e li' si assegna: Corporazione, livello,
   * sospensione. Un giocatore non si assume in Arasaka da solo.
   */
  _contextCorp() {
    const entries = corpArchive();
    const open = this.status.file
      ? (this.status.file === "new" ? {} : entries.find(v => v.id === this.status.file) ?? {})
      : null;

    const nameCorp = (key) =>
      key === "*" ? game.i18n.localize("CPRX.CorpAll")
        : (CORPORATIONS[key]?.name ?? key);

    // L'elenco delle Corporazioni serve due volte — nel modulo dell'archivio
    // e su ogni riga di badge — e in tutte e due i casi con la voce vuota in
    // cima: li' vuol dire «nessuna», qui «a tutte».
    const listCorp = (choice, first) => [
      first,
      ...Object.entries(CORPORATIONS).map(([key, def]) => ({
        key, name: def.name, choice: key === choice
      }))
    ];

    const badge = [];
    for (const actor of listPlayers()) {
      const corp = statusCorp(actor);
      badge.push({
        actor: actor.id,
        name: identity(actor).handle,
        corp: corp.choice ? corp.name : "",
        haCorp: corp.choice,
        number: corp.badge,
        enabled: corp.enabled,
        // Chi ha l'App installata: senza, il badge non lo vede nessuno.
        haApp: appInstalled(actor).includes("corp"),
        corporations: listCorp(corp.key, {
          key: "",
          name: game.i18n.localize("CPRX.CorpNo"),
          choice: !corp.choice || corp.homebrew
        }),
        nameFree: corp.homebrew ? corp.name : "",
        levels: Array.from({ length: LEVEL_CORP_MAX }, (_, i) => ({
          value: i + 1,
          chosen: corp.choice && i + 1 === corp.level
        }))
      });
    }

    return {
      viewMasterCorp: true,
      empty: entries.length === 0,
      entries: entries.map(v => ({
        id: v.id,
        title: v.title || "—",
        row: [game.i18n.localize(CORP_TYPES[v.type ?? "notice"]?.label ?? "CPRX.CorpBoard"),
               nameCorp(v.corp), v.tag, labelWhen(v)].filter(Boolean).join(" · ")
      })),
      badge,
      haBadge: badge.length > 0,
      sheet: open ? {
        new: this.status.file === "new",
        id: open.id ?? "",
        title: open.title ?? "",
        text: open.text ?? "",
        tag: open.tag ?? "",
        level: Number(open.level) || 1,
        amount: Number(open.amount) || 0,
        types: Object.entries(CORP_TYPES).map(([key, def]) => ({
          key,
          label: game.i18n.localize(def.label),
          chosen: key === (open.type ?? "notice")
        })),
        // «Tutte» in cima: un avviso che riguarda chiunque abbia un badge e'
        // il caso piu' frequente, non un'eccezione.
        corporations: listCorp(open.corp, {
          key: "*",
          name: game.i18n.localize("CPRX.CorpAll"),
          choice: (open.corp ?? "*") === "*"
        })
      } : null
    };
  },
};

export const actions = {

  /* --- Corp Link: archivio aziendale e badge --- */

  async _onCorpNoticeSave() {
    const read = (name) => (this.element.querySelector(`[name="${name}"]`)?.value ?? "").trim();
    const title = read("corpTitle");
    if (!title) {
      ui.notifications.warn(game.i18n.localize("CPRX.FieldRequired"));
      return;
    }

    const type = CORP_TYPES[read("corpType")] ? read("corpType") : "notice";
    const data = {
      type,
      title,
      text: read("corpText"),
      tag: read("corpTag"),
      corp: read("corpRecipient") || "*",
      // Un accesso porta la soglia, un incarico la paga: le due chiavi
      // restano sulla voce anche quando non le legge nessuno, e costano
      // meno di tre archivi da tenere allineati.
      level: Math.max(1, Math.min(LEVEL_CORP_MAX, Number(read("corpLevelArea")) || 1)),
      amount: Math.max(0, Math.floor(Number(read("corpAmount")) || 0))
    };

    const entries = corpArchive();
    if (this.status.file === "new") {
      entries.push({ id: foundry.utils.randomID(), when: now(), world: timeWorld(), ...data });
    } else {
      const index = entries.findIndex(v => v.id === this.status.file);
      if (index >= 0) entries[index] = { ...entries[index], ...data };
    }

    await writeCorpArchive(entries);
    this.status.file = null;
    this.render();
  },

  async _onCorpNoticeRemove(event, target) {
    const id = target.dataset.id;
    await writeCorpArchive(corpArchive().filter(v => v.id !== id));
    if (this.status.file === id) this.status.file = null;
    this.render();
  },


  /**
   * Assegna il badge: Corporazione e livello. Il master possiede ogni
   * scheda, quindi scrive diretto — nessuna busta, come per l'accredito
   * della banca.
   *
   * Il nome scritto a mano vince sull'elenco: se hai preso la penna, e'
   * quello che volevi. Con l'elenco su «nessuna» e il campo vuoto il badge
   * si toglie del tutto.
   */
  async _onCorpAssign(event, target) {
    const actor = game.actors.get(target.dataset.actor);
    if (!actor) return;

    const row = target.closest("[data-row]") ?? this.element;
    const read = (name) => (row.querySelector(`[name="${name}"]`)?.value ?? "").trim();

    const key = CORPORATIONS[read("corpWhich")] ? read("corpWhich") : "";
    const name = read("corpNameFree");
    const current = actor.getFlag(MODULE, "corp") ?? {};

    await actor.setFlag(MODULE, "corp", {
      ...current,
      key: name ? "" : key,
      name: name || "",
      color: name ? (current.color || COLORS_CORP[0]) : "",
      level: Math.max(1, Math.min(LEVEL_CORP_MAX, Number(read("corpLevelBadge")) || 2))
    });

    Agent.instances.get(actor.id)?.refresh();
    this.render();
  },

  /**
   * Sospende o riattiva un badge. Un badge sospeso non apre piu' niente: e'
   * il senso di sospenderlo, e lo fa l'azienda — che al tavolo e' il master.
   */
  async _onCorpSuspend(event, target) {
    const actor = game.actors.get(target.dataset.actor);
    if (!actor) return;

    const current = actor.getFlag(MODULE, "corp") ?? {};
    await actor.setFlag(MODULE, "corp", { ...current, enabled: current.enabled === false });
    Agent.instances.get(actor.id)?.refresh();
    this.render();
  },

  /**
   * Installa o toglie Corp Link sull'Agent di qualcuno. E' l'App che mette
   * il datore di lavoro, quindi il tasto sta qui e non nello Store del
   * giocatore. Resta comprata per sempre, come tutte: toglierla e' toglierla
   * dalla schermata.
   */
  async _onCorpApp(event, target) {
    const actor = game.actors.get(target.dataset.actor);
    if (!actor) return;

    const installed = appInstalled(actor);
    const ce = installed.includes("corp");

    if (ce) {
      await actor.setFlag(MODULE, "appInstalled", installed.filter(c => c !== "corp"));
    } else {
      await actor.setFlag(MODULE, "appOwned",
        [...new Set([...appOwned(actor), "corp"])]);
      await actor.setFlag(MODULE, "appInstalled", [...installed, "corp"]);
    }

    Agent.instances.get(actor.id)?.refresh();
    this.render();
  },
};
