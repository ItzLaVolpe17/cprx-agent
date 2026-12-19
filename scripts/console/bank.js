/**
 * La linguetta Banca della console: pagamenti, richieste, canoni e tabelle della casa.
 *
 * Metodi della classe `AgentMaster`: si montano sulla classe in
 * `master.js` con `mescola()`, quindi `this` e' la finestra come se
 * fossero scritti dentro. `azioni` sono i metodi statici (i gestori di
 * `data-action`), `metodi` quelli dell'istanza.
 */
import {
  MODULE, TYPE, credit, now, findEddies
} from "../common.js";
import {
  actorForNumber, listPlayers, normalizeNumber, numberOf
} from "../network.js";
import {
  identityMaster, identityMasterAll
} from "../npcs.js";
import {
  closeRequestMaster, requestsToMaster, markMovement
} from "../bank.js";
import {
  labelWhen, timeWorld
} from "../clock.js";
import {
  send
} from "../traffic.js";
import {
  identity
} from "../character.js";
import {
  lodgings, housingExtra, labelHousing, writeHousingExtra, statusHousing, foods
} from "../housing.js";
import {
  collectMonth
} from "../month.js";
import {
  Agent
} from "../phone.js";
import {
  AgentMaster
} from "../console.js";
import {
  redrawAll
} from "../agent.js";

export const methods = {

  /** La banca del master: paga o addebita chiunque sia in rubrica. */
  _contextBank() {
    const players = listPlayers();
    const expenses = players.map(a => statusHousing(a));
    const tabLodgings = lodgings();
    const tabFoods = foods();

    return {
      viewMasterBank: true,
      requests: requestsToMaster().map(v => {
        const chi = game.actors.get(v.fromActor) ?? actorForNumber(v.from);
        return {
          id: v.idEntry,
          name: chi ? identity(chi).handle : (v.fromName || v.from),
          // A quale PNG l'hanno chiesta: con un PNG solo non serve dirlo.
          npc: identityMasterAll().length > 1
            ? (identityMaster(v._identity).name || identityMaster(v._identity).number)
            : "",
          amount: Math.floor(Number(v.request.amount)),
          reason: v.request.reason || game.i18n.localize("CPRX.BankWithoutReason"),
          when: labelWhen(v),
          payable: !!chi
        };
      }),
      players: players.map((a, i) => {
        const eddies = findEddies(a);
        return {
          id: a.id,
          name: identity(a).handle,
          number: numberOf(a) || "—",
          eddies: eddies.value === null ? "—" : eddies.value,
          eddiesKnown: eddies.value !== null,
          monthly: expenses[i].total,
          // Dove vive e quanto costa, in una riga che si legge a riga chiusa.
          housingRow: expenses[i].corporate
            ? `${labelHousing(tabLodgings[expenses[i].lodging])} · ${game.i18n.localize("CPRX.ConsoleHomePaid")}`
            : `${labelHousing(tabLodgings[expenses[i].lodging])} · ${expenses[i].total} eb/${game.i18n.localize("CPRX.ConsoleMonth")}`,
          corporate: expenses[i].corporate,
          lodgings: Object.entries(tabLodgings).map(([key, def]) => ({
            key, name: labelHousing(def), cost: def.fee,
            chosen: key === expenses[i].lodging
          })),
          foods: Object.entries(tabFoods).map(([key, def]) => ({
            key, name: labelHousing(def), cost: def.cost,
            chosen: key === expenses[i].food
          })),
          open: this.status.accountsOpen?.has(a.id) ?? false,
          arrears: expenses[i].arrears
        };
      }),
      // Il canone di tutti insieme: e' il numero che serve per decidere se
      // far scattare il mese.
      feeTable: expenses.reduce((t, s) => t + s.total, 0),
      empty: players.length === 0,
      monthsAuto: game.settings.get(MODULE, "monthsAuto") !== false,
      ...this._contextTablesHousing()
    };
  },

  /**
   * Alloggi e vitto: le righe del manuale col canone modificabile, piu' le
   * voci homebrew. Sta nella Banca perche' e' li' che si riscuote il mese.
   *
   * Il canone di serie resta scritto accanto a quello in vigore: chi cambia
   * un prezzo deve poter vedere da cosa e' partito, e rimetterlo a posto.
   */
  _contextTablesHousing() {
    const row = (key, def, cost) => {
      const changed = def.base !== undefined && def.base !== cost;
      return {
        key,
        name: labelHousing(def),
        cost,
        base: def.base ?? null,
        changed,
        homebrew: !!def.homebrew,
        // Il tasto toglie una voce homebrew o rimette il prezzo di serie:
        // su una riga del manuale mai toccata non c'e' niente da fare.
        removable: !!def.homebrew || changed
      };
    };

    return {
      housingGroups: [
        {
          key: "lodgings",
          title: game.i18n.localize("CPRX.HomeLodging"),
          placeholder: game.i18n.localize("CPRX.HomeNewLodging"),
          entries: Object.entries(lodgings()).map(([c, d]) => row(c, d, d.fee))
        },
        {
          key: "foods",
          title: game.i18n.localize("CPRX.HomeFood"),
          placeholder: game.i18n.localize("CPRX.HomeNewFood"),
          entries: Object.entries(foods()).map(([c, d]) => row(c, d, d.cost))
        }
      ]
    };
  },
};

export const actions = {

  /**
   * Fa scattare il mese a mano. Il conto sta in `riscuotiMese()`, che ha
   * due chiamanti: questo tasto e il calendario. Il tasto resta anche col
   * canone automatico acceso — un mese si puo' sempre voler far pagare
   * fuori tempo.
   */
  async _onCollectMonth() {
    const confirm = await AgentMaster._askConfirm(
      game.i18n.localize("CPRX.HomeCollect"),
      game.i18n.localize("CPRX.HomeCollectText")
    );
    if (!confirm) return;

    const outcome = await collectMonth();
    ui.notifications.info(game.i18n.format("CPRX.HomeCollected", outcome));
    this.render();
  },

  /** Azzera gli arretrati di uno: ha saldato, o il master ha condonato. */
  async _onForgive(event, target) {
    const actor = game.actors.get(target.dataset.id);
    if (!actor) return;

    const current = actor.getFlag(MODULE, "housing") ?? {};
    await actor.setFlag(MODULE, "housing", { ...current, arrears: 0 });
    Agent.instances.get(actor.id)?.refresh();
    this.render();
  },

  /* --- alloggi e vitto: manuale e homebrew --- */

  /**
   * Cambia il prezzo di una riga. Per una voce del manuale scrive uno
   * scostamento in `canoni` — la tabella in codice non si tocca, cosi'
   * rimettere il prezzo di serie e' togliere una chiave; per una homebrew
   * riscrive nome e costo.
   */
  async _onHomeSaveEntry(event, target) {
    const key = target.dataset.key;
    const list = target.dataset.list === "foods" ? "foods" : "lodgings";
    const row = target.closest("[data-row]");
    if (!key || !row) return;

    const cost = Math.max(0, Math.floor(Number(row.querySelector('[name="cost"]')?.value)));
    if (!Number.isFinite(cost)) {
      ui.notifications.warn(game.i18n.localize("CPRX.BankAmountNotValid"));
      return;
    }

    const data = housingExtra();
    const homebrew = data[list].find(v => v.key === key);

    if (homebrew) {
      const name = (row.querySelector('[name="name"]')?.value ?? "").trim();
      homebrew.name = name || homebrew.name;
      homebrew[list === "foods" ? "cost" : "fee"] = cost;
      await writeHousingExtra({ [list]: data[list] });
    } else {
      await writeHousingExtra({ fees: { ...data.fees, [key]: cost } });
    }

    redrawAll();
  },

  async _onHomeRemoveEntry(event, target) {
    const key = target.dataset.key;
    const list = target.dataset.list === "foods" ? "foods" : "lodgings";
    const data = housingExtra();

    // Una voce del manuale non si cancella: si rimette il prezzo di serie.
    if (data[list].some(v => v.key === key)) {
      await writeHousingExtra({ [list]: data[list].filter(v => v.key !== key) });
    } else {
      const fees = { ...data.fees };
      delete fees[key];
      await writeHousingExtra({ fees });
    }

    redrawAll();
  },

  async _onHomeAdd(event, target) {
    const list = target.dataset.list === "foods" ? "foods" : "lodgings";
    const row = target.closest("[data-row]");
    const name = (row?.querySelector('[name="nameNew"]')?.value ?? "").trim();
    const cost = Math.max(0, Math.floor(Number(row?.querySelector('[name="costNew"]')?.value) || 0));

    if (!name) {
      ui.notifications.warn(game.i18n.localize("CPRX.HomeWithoutName"));
      return;
    }

    const data = housingExtra();
    await writeHousingExtra({
      [list]: [...data[list], {
        key: `x-${foundry.utils.randomID(8)}`,
        name,
        [list === "foods" ? "cost" : "fee"]: cost
      }]
    });

    redrawAll();
  },

  /**
   * Il master accredita o addebita direttamente: possiede ogni scheda,
   * quindi non serve nessuna busta — scrive e basta, e segna il registro.
   */
  async _onPay(event, target) {
    const actor = game.actors.get(target.dataset.id);
    if (!actor) return;

    const row = target.closest("[data-row]");
    const amount = Math.floor(Number(row?.querySelector('[name="amount"]')?.value ?? 0));
    const reason = (row?.querySelector('[name="reason"]')?.value ?? "").trim();
    const mark = target.dataset.mark === "less" ? -1 : 1;

    if (!Number.isFinite(amount) || amount <= 0) {
      ui.notifications.warn(game.i18n.localize("CPRX.BankAmountNotValid"));
      return;
    }

    if (!(await credit(actor, mark * amount, reason))) {
      ui.notifications.warn(game.i18n.localize("CPRX.BankNotApplicable"));
      return;
    }

    await markMovement(actor, {
      id: foundry.utils.randomID(),
      when: now(), world: timeWorld(),
      amount: mark * amount,
      reason,
      counterpart: game.i18n.localize("CPRX.BankFixer")
    });

    ui.notifications.info(game.i18n.format("CPRX.BankDone", {
      howMuch: mark * amount, name: actor.name
    }));

    Agent.instances.get(actor.id)?.refresh();
    this.render();
  },

  /**
   * «Paga» su una richiesta arrivata al numero libero. Il numero libero
   * non ha soldi suoi: il master accredita chi ha chiesto, scrive la riga
   * nel suo registro e gli risponde nel filo, cosi' il giocatore sa che e'
   * arrivato e da chi.
   */
  async _onRequestPay(event, target) {
    const entry = requestsToMaster().find(v => v.idEntry === target.dataset.request);
    if (!entry) return;
    const actor = game.actors.get(entry.fromActor) ?? actorForNumber(entry.from);
    const howMuch = Math.floor(Number(entry.request.amount));
    if (!actor || !(howMuch > 0)) return;

    // Paga e risponde il PNG a cui l'hanno chiesta, non quello attivo.
    const master = identityMaster(entry._identity);
    const reason = entry.request.reason || game.i18n.localize("CPRX.BankWithoutReason");
    if (!(await credit(actor, howMuch, reason))) {
      ui.notifications.warn(game.i18n.localize("CPRX.BankNotApplicable"));
      return;
    }
    await markMovement(actor, {
      id: foundry.utils.randomID(),
      when: now(), world: timeWorld(),
      amount: howMuch,
      reason,
      counterpart: master.name || game.i18n.localize("CPRX.BankFixer")
    });
    await closeRequestMaster(entry.idEntry, master.id);

    if (master.number) {
      await send({
        type: TYPE.SMS,
        text: game.i18n.format("CPRX.RequestPaidText", { howMuch, reason }),
        from: master.number,
        to: normalizeNumber(entry.from),
        fromName: master.name,
        fromActor: null,
        toActor: actor,
        fromMaster: true,
        anonymous: false
      });
    }

    ui.notifications.info(game.i18n.format("CPRX.BankDone", { howMuch, name: actor.name }));
    Agent.instances.get(actor.id)?.refresh();
    this.render();
  },

  /** «Rifiuta»: la richiesta si chiude e non si muove niente. */
  async _onRequestDecline(event, target) {
    const entry = requestsToMaster().find(v => v.idEntry === target.dataset.request);
    if (entry) await closeRequestMaster(entry.idEntry, entry._identity);
    this.render();
  },
};
