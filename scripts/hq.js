/**
 * Il Quartier Generale della squadra, dal DLC «Non c'e' Posto Come Casa».
 * Fino alla 0.20 stava in personaggio.js.
 */

import {
  MODULE
} from "./common.js";
import {
  identity
} from "./character.js";

/**
 * Il Quartier Generale, dal DLC «Non c'e' Posto Come Casa».
 *
 * La prima versione era inventata: punti per personaggio, quattro migliorie
 * di cui una (l'orto) che il manuale non ha, e uno sconto d'affitto di un
 * terzo che il manuale non dice. Adesso segue il DLC:
 *
 * - i **PMQG sono della squadra**, non di un personaggio: il GM li assegna
 *   insieme ai PM della colonna Gruppo, e si spendono con una decisione
 *   collettiva — nel modulo un giocatore **propone**, il master **approva**;
 * - le **migliorie sono dodici**, 40 PMQG l'una, ognuna si compra una volta
 *   e prende **un potenziamento** da 40. Due fanno eccezione: la Riduzione
 *   dell'Affitto prende un potenziamento per letto fino a raddoppiare i letti
 *   del QG, il Sostegno Morale fino a dieci;
 * - **i punti non tornano**: il manuale non prevede di smontare, e
 *   un'Autorimessa distrutta li perde per scritto. Togliere una miglioria
 *   dalla console e' una distruzione, non un rimborso;
 * - senza **accesso** al QG i benefici non valgono.
 *
 * Del modulo fanno conti solo due migliorie, perche' sono le due che
 * toccano i soldi che il modulo tiene gia': la Riduzione dell'Affitto (per
 * chi vive nel QG, una categoria piu' in basso nella tabella degli alloggi)
 * e il Sostegno Morale (50 eb in meno di vitto a testa). Il resto sono
 * bonus a prove, guarigione, progetti: stanno scritti nell'App, e li
 * applica il tavolo — la stessa scelta del tempo morto.
 */
export const HQ_COST = 40;

export const HQ_UPGRADES = {
  autorimessa: { boosts: 1 },
  addestramento: { boosts: 1 },
  infermeria: { boosts: 1 },
  laboratorio: { boosts: 1 },
  lavagna: { boosts: 1 },
  workstation: { boosts: 1 },
  prigione: { boosts: 1 },
  reduction: { boosts: "beds" },
  server: { boosts: 1 },
  salotto: { boosts: 1 },
  morale: { boosts: 10 },
  studio: { boosts: 1 }
};

/** Quali livelli del Sostegno Morale rimpiazzano un livello piu' basso. */
const HQ_MORALE_SOSTITUISCE = { 4: 1, 8: 6, 9: 4 };
export const HQ_DISCOUNT_MORALE = 50;
const HQ_CAPSULE = 100;
const HQ_LOG_MAX = 40;
export const HQ_PROPOSALS_MASSIME = 5;

/**
 * Il QG come sta nell'impostazione di mondo `qg`, ripulito: chiavi che non
 * esistono fuori, potenziamenti tagliati al massimo, numeri interi.
 */
function cleanHq(data) {
  const d = (data && typeof data === "object") ? data : {};
  const beds = Math.max(1, Math.floor(Number(d.beds) || 1));
  const upgrades = {};
  for (const [key, value] of Object.entries(d.upgrades ?? {})) {
    if (!HQ_UPGRADES[key]) continue;
    const max = HQ_UPGRADES[key].boosts === "beds" ? beds : HQ_UPGRADES[key].boosts;
    upgrades[key] = Math.min(max, Math.max(0, Math.floor(Number(value) || 0)));
  }
  return {
    version: 1,
    enabled: d.enabled !== false,
    access: d.access !== false,
    name: String(d.name ?? ""),
    place: String(d.place ?? ""),
    description: String(d.description ?? ""),
    notes: String(d.notes ?? ""),
    beds,
    pmqg: Math.max(0, Math.floor(Number(d.pmqg) || 0)),
    upgrades,
    workstationMissed: !!d.workstationMissed,
    log: Array.isArray(d.log) ? d.log.slice(-HQ_LOG_MAX) : []
  };
}

/** Quanti potenziamenti prende una miglioria in questo QG. */
export function boostsMax(qg, key) {
  const def = HQ_UPGRADES[key];
  if (!def) return 0;
  return def.boosts === "beds" ? qg.beds : def.boosts;
}

/**
 * I bonus del Sostegno Morale accesi con `n` potenziamenti. Alcuni livelli
 * rimpiazzano uno piu' basso (il 4 il primo, il 9 il quarto, l'8 il sesto):
 * restano solo quelli che nessuno ha rimpiazzato.
 */
export function bonusMorale(n) {
  const until = Math.max(0, Math.min(10, Math.floor(Number(n) || 0)));
  const levels = Array.from({ length: until }, (_, i) => i + 1);
  const off = new Set(levels.map(l => HQ_MORALE_SOSTITUISCE[l]).filter(Boolean));
  return levels.filter(l => !off.has(l));
}

/**
 * L'affitto «una categoria piu' in basso»: il canone piu' alto fra quelli
 * piu' bassi del tuo, saltando gli alloggi forniti dalla Corp e quelli a
 * zero. Chi sta gia' nel piu' economico paga quanto un Hotel a Capsule
 * ridotto, cioe' 100 eb, se pagava di piu'.
 */
export function feeRidotto(fee, table) {
  if (!(fee > 0)) return fee;
  const moreBassi = Object.values(table ?? {})
    .filter(d => !d.corporate && d.fee > 0 && d.fee < fee)
    .map(d => d.fee);
  return moreBassi.length ? Math.max(...moreBassi) : Math.min(fee, HQ_CAPSULE);
}

/**
 * Ogni cambiamento del QG e' un ordine, e passa da qui. Torna `{ qg }` con
 * il QG nuovo, o `{ errore }` con il motivo per cui non si puo'. Pura:
 * l'ora del registro arriva nell'ordine (`ora: { quando, mondo }`).
 *
 * La Postazione di Lavoro ha una regola sua: se va persa, spendere PMQG in
 * altro prima di ricostruirla fa andare via il membro della squadra. Non
 * blocca — il manuale da' la scelta — ma l'ordine torna `avviso` e il
 * registro lo scrive.
 */
export function opHq(hqData, order) {
  const qg = cleanHq(hqData);
  const o = order ?? {};
  const row = (extra) => ({ id: o.id ?? `${o.ora?.when ?? 0}-${qg.log.length}`,
    when: o.ora?.when ?? null, world: o.ora?.world ?? null, who: o.who ?? "", ...extra });
  const write = (extra) => { qg.log = [...qg.log, row(extra)].slice(-HQ_LOG_MAX); };

  switch (o.action) {
    case "points": {
      const delta = Math.trunc(Number(o.delta) || 0);
      const pmqg = Math.max(0, qg.pmqg + delta);
      if (pmqg === qg.pmqg) return { error: "nothing" };
      write({ type: "points", delta: pmqg - qg.pmqg, reason: String(o.reason ?? "") });
      qg.pmqg = pmqg;
      return { hq: qg };
    }
    case "buy":
    case "upgrade": {
      const key = o.key;
      if (!HQ_UPGRADES[key]) return { error: "key" };
      const ha = key in qg.upgrades;
      if (o.action === "buy" && ha) return { error: "gia" };
      if (o.action === "upgrade" && !ha) return { error: "notBuilt" };
      if (o.action === "upgrade" && qg.upgrades[key] >= boostsMax(qg, key)) {
        return { error: "max" };
      }
      if (qg.pmqg < HQ_COST) return { error: "points" };

      let notice = null;
      if (qg.workstationMissed) {
        if (key === "workstation") {
          qg.workstationMissed = false;
        } else {
          qg.workstationMissed = false;
          notice = "workstation";
          write({ type: "workstationAway" });
        }
      }
      qg.pmqg -= HQ_COST;
      qg.upgrades[key] = o.action === "buy" ? 0 : qg.upgrades[key] + 1;
      write({ type: o.action, key, level: qg.upgrades[key] });
      return { hq: qg, notice };
    }
    case "remove": {
      if (!(o.key in qg.upgrades)) return { error: "notBuilt" };
      delete qg.upgrades[o.key];
      if (o.key === "workstation") qg.workstationMissed = true;
      write({ type: "remove", key: o.key });
      return { hq: qg };
    }
    case "downgrade": {
      if (!(qg.upgrades[o.key] > 0)) return { error: "nothing" };
      qg.upgrades[o.key] -= 1;
      write({ type: "downgrade", key: o.key, level: qg.upgrades[o.key] });
      return { hq: qg };
    }
    case "leave": {
      // La squadra rinuncia alla Postazione per sempre: il membro se ne va
      // e la regola smette di pesare.
      if (!qg.workstationMissed) return { error: "nothing" };
      qg.workstationMissed = false;
      write({ type: "workstationAway" });
      return { hq: qg };
    }
    case "data": {
      for (const field of ["name", "place", "description", "notes"]) {
        if (field in o) qg[field] = String(o[field] ?? "");
      }
      if ("beds" in o) {
        qg.beds = Math.max(1, Math.floor(Number(o.beds) || 1));
        if ("reduction" in qg.upgrades) qg.upgrades.reduction = Math.min(qg.upgrades.reduction, qg.beds);
      }
      return { hq: qg };
    }
    case "access":
    case "enabled": {
      qg[o.action] = !!o.value;
      if (o.action === "access") write({ type: o.value ? "accessBack" : "accessLost" });
      return { hq: qg };
    }
  }
  return { error: "action" };
}

/** Un'App di serie sta sulla griglia se non vive dentro un'altra — e il QG solo se il tavolo lo usa. */
export function appOfDefaultVisible(key, def) {
  if (def?.inside) return false;
  if (key === "hq") return statusHq().enabled;
  return true;
}

export function statusHq() {
  return cleanHq(game.settings.get(MODULE, "hq"));
}

/** I benefici valgono solo se il tavolo usa il QG e la squadra ci puo' entrare. */
export function hqInForce(qg = statusHq()) {
  return qg.enabled && qg.access;
}

export async function writeHq(qg) {
  return game.settings.set(MODULE, "hq", cleanHq(qg));
}

/** Le proposte aperte di tutti i personaggi, le piu' vecchie prima. */
export function proposalsHq() {
  return game.actors.contents.flatMap(a => {
    const list = a.getFlag(MODULE, "hqProposals");
    return (Array.isArray(list) ? list : [])
      .filter(p => p && HQ_UPGRADES[p.key])
      .map(p => ({ ...p, actorId: a.id, who: identity(a).handle }));
  }).sort((a, b) => (a.when ?? 0) - (b.when ?? 0));
}

/** Una riga del registro del QG, scritta per chi la legge. */
export function textLogHq(r) {
  const name = r.key ? game.i18n.localize(`CPRX.Hq_${r.key}`) : "";
  const chi = r.who ? ` · ${r.who}` : "";
  switch (r.type) {
    case "points":
      return game.i18n.format(r.delta > 0 ? "CPRX.HqLogMore" : "CPRX.HqLogLess",
        { n: Math.abs(r.delta), reason: r.reason ? ` · ${r.reason}` : "" });
    case "buy": return game.i18n.format("CPRX.HqLogBuy", { name }) + chi;
    case "upgrade": return game.i18n.format("CPRX.HqLogUpgrade", { name, n: r.level }) + chi;
    case "remove": return game.i18n.format("CPRX.HqLogRemove", { name });
    case "downgrade": return game.i18n.format("CPRX.HqLogDowngrade", { name });
    case "workstationAway": return game.i18n.localize("CPRX.HqLogWorkstationAway");
    case "accessLost": return game.i18n.localize("CPRX.HqLogAccessLost");
    case "accessBack": return game.i18n.localize("CPRX.HqLogAccessBack");
  }
  return "—";
}

/**
 * Il QG della prima versione stava sulle schede: punti e migliorie di ogni
 * personaggio. Alla prima apertura dopo l'aggiornamento il postino li
 * raccoglie nel conto della squadra — le migliorie che esistono anche nel
 * manuale restano costruite, quelle doppie e l'orto (che il manuale non ha)
 * tornano in punti, e chi aveva la riduzione risulta vivere nel QG.
 */
export async function migrateHqOld() {
  if (game.settings.get(MODULE, "hq")?.version) return;
  const vecchie = { reduction: "reduction", infermeria: "infermeria", salotto: "salotto" };
  const qg = cleanHq({});
  let trovato = false;
  for (const actor of game.actors.contents) {
    const housing = actor.getFlag(MODULE, "housing");
    if (!housing) continue;
    const points = Math.max(0, Math.floor(Number(housing.pmqg) || 0));
    const done = Array.isArray(housing.upgrades) ? housing.upgrades : [];
    if (!points && !done.length) continue;
    trovato = true;
    qg.pmqg += points;
    for (const m of done) {
      const fresh = vecchie[m];
      if (fresh && !(fresh in qg.upgrades)) qg.upgrades[fresh] = 0;
      else qg.pmqg += HQ_COST;
    }
    if (done.includes("reduction")) {
      await actor.setFlag(MODULE, "housing", { ...housing, inHq: true });
    }
  }
  if (trovato) await writeHq(qg);
  else await game.settings.set(MODULE, "hq", { ...game.settings.get(MODULE, "hq"), version: 1 });
}
