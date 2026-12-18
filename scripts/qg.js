/**
 * Il Quartier Generale della squadra, dal DLC «Non c'e' Posto Come Casa».
 * Fino alla 0.20 stava in personaggio.js.
 */

import {
  MODULO
} from "./comune.js";
import {
  identita
} from "./personaggio.js";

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
export const QG_COSTO = 40;

export const QG_MIGLIORIE = {
  autorimessa: { potenziamenti: 1 },
  addestramento: { potenziamenti: 1 },
  infermeria: { potenziamenti: 1 },
  laboratorio: { potenziamenti: 1 },
  lavagna: { potenziamenti: 1 },
  postazione: { potenziamenti: 1 },
  prigione: { potenziamenti: 1 },
  riduzione: { potenziamenti: "letti" },
  server: { potenziamenti: 1 },
  salotto: { potenziamenti: 1 },
  sostegno: { potenziamenti: 10 },
  studio: { potenziamenti: 1 }
};

/** Quali livelli del Sostegno Morale rimpiazzano un livello piu' basso. */
const QG_SOSTEGNO_SOSTITUISCE = { 4: 1, 8: 6, 9: 4 };
export const QG_SCONTO_SOSTEGNO = 50;
const QG_CAPSULA = 100;
const QG_REGISTRO_MASSIMO = 40;
export const QG_PROPOSTE_MASSIME = 5;

/**
 * Il QG come sta nell'impostazione di mondo `qg`, ripulito: chiavi che non
 * esistono fuori, potenziamenti tagliati al massimo, numeri interi.
 */
function pulisciQg(dati) {
  const d = (dati && typeof dati === "object") ? dati : {};
  const letti = Math.max(1, Math.floor(Number(d.letti) || 1));
  const migliorie = {};
  for (const [chiave, valore] of Object.entries(d.migliorie ?? {})) {
    if (!QG_MIGLIORIE[chiave]) continue;
    const massimo = QG_MIGLIORIE[chiave].potenziamenti === "letti" ? letti : QG_MIGLIORIE[chiave].potenziamenti;
    migliorie[chiave] = Math.min(massimo, Math.max(0, Math.floor(Number(valore) || 0)));
  }
  return {
    versione: 1,
    attivo: d.attivo !== false,
    accesso: d.accesso !== false,
    nome: String(d.nome ?? ""),
    luogo: String(d.luogo ?? ""),
    descrizione: String(d.descrizione ?? ""),
    note: String(d.note ?? ""),
    letti,
    pmqg: Math.max(0, Math.floor(Number(d.pmqg) || 0)),
    migliorie,
    postazionePersa: !!d.postazionePersa,
    registro: Array.isArray(d.registro) ? d.registro.slice(-QG_REGISTRO_MASSIMO) : []
  };
}

/** Quanti potenziamenti prende una miglioria in questo QG. */
export function potenziamentiMassimi(qg, chiave) {
  const def = QG_MIGLIORIE[chiave];
  if (!def) return 0;
  return def.potenziamenti === "letti" ? qg.letti : def.potenziamenti;
}

/**
 * I bonus del Sostegno Morale accesi con `n` potenziamenti. Alcuni livelli
 * rimpiazzano uno piu' basso (il 4 il primo, il 9 il quarto, l'8 il sesto):
 * restano solo quelli che nessuno ha rimpiazzato.
 */
export function bonusSostegno(n) {
  const fino = Math.max(0, Math.min(10, Math.floor(Number(n) || 0)));
  const livelli = Array.from({ length: fino }, (_, i) => i + 1);
  const spenti = new Set(livelli.map(l => QG_SOSTEGNO_SOSTITUISCE[l]).filter(Boolean));
  return livelli.filter(l => !spenti.has(l));
}

/**
 * L'affitto «una categoria piu' in basso»: il canone piu' alto fra quelli
 * piu' bassi del tuo, saltando gli alloggi forniti dalla Corp e quelli a
 * zero. Chi sta gia' nel piu' economico paga quanto un Hotel a Capsule
 * ridotto, cioe' 100 eb, se pagava di piu'.
 */
export function canoneRidotto(canone, tabella) {
  if (!(canone > 0)) return canone;
  const piuBassi = Object.values(tabella ?? {})
    .filter(d => !d.corporativo && d.canone > 0 && d.canone < canone)
    .map(d => d.canone);
  return piuBassi.length ? Math.max(...piuBassi) : Math.min(canone, QG_CAPSULA);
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
export function opQg(qgDati, ordine) {
  const qg = pulisciQg(qgDati);
  const o = ordine ?? {};
  const riga = (extra) => ({ id: o.id ?? `${o.ora?.quando ?? 0}-${qg.registro.length}`,
    quando: o.ora?.quando ?? null, mondo: o.ora?.mondo ?? null, chi: o.chi ?? "", ...extra });
  const scrivi = (extra) => { qg.registro = [...qg.registro, riga(extra)].slice(-QG_REGISTRO_MASSIMO); };

  switch (o.azione) {
    case "punti": {
      const delta = Math.trunc(Number(o.delta) || 0);
      const pmqg = Math.max(0, qg.pmqg + delta);
      if (pmqg === qg.pmqg) return { errore: "niente" };
      scrivi({ tipo: "punti", delta: pmqg - qg.pmqg, motivo: String(o.motivo ?? "") });
      qg.pmqg = pmqg;
      return { qg };
    }
    case "compra":
    case "potenzia": {
      const chiave = o.chiave;
      if (!QG_MIGLIORIE[chiave]) return { errore: "chiave" };
      const ha = chiave in qg.migliorie;
      if (o.azione === "compra" && ha) return { errore: "gia" };
      if (o.azione === "potenzia" && !ha) return { errore: "nonCostruita" };
      if (o.azione === "potenzia" && qg.migliorie[chiave] >= potenziamentiMassimi(qg, chiave)) {
        return { errore: "massimo" };
      }
      if (qg.pmqg < QG_COSTO) return { errore: "punti" };

      let avviso = null;
      if (qg.postazionePersa) {
        if (chiave === "postazione") {
          qg.postazionePersa = false;
        } else {
          qg.postazionePersa = false;
          avviso = "postazione";
          scrivi({ tipo: "postazioneVia" });
        }
      }
      qg.pmqg -= QG_COSTO;
      qg.migliorie[chiave] = o.azione === "compra" ? 0 : qg.migliorie[chiave] + 1;
      scrivi({ tipo: o.azione, chiave, livello: qg.migliorie[chiave] });
      return { qg, avviso };
    }
    case "togli": {
      if (!(o.chiave in qg.migliorie)) return { errore: "nonCostruita" };
      delete qg.migliorie[o.chiave];
      if (o.chiave === "postazione") qg.postazionePersa = true;
      scrivi({ tipo: "togli", chiave: o.chiave });
      return { qg };
    }
    case "depotenzia": {
      if (!(qg.migliorie[o.chiave] > 0)) return { errore: "niente" };
      qg.migliorie[o.chiave] -= 1;
      scrivi({ tipo: "depotenzia", chiave: o.chiave, livello: qg.migliorie[o.chiave] });
      return { qg };
    }
    case "lascia": {
      // La squadra rinuncia alla Postazione per sempre: il membro se ne va
      // e la regola smette di pesare.
      if (!qg.postazionePersa) return { errore: "niente" };
      qg.postazionePersa = false;
      scrivi({ tipo: "postazioneVia" });
      return { qg };
    }
    case "dati": {
      for (const campo of ["nome", "luogo", "descrizione", "note"]) {
        if (campo in o) qg[campo] = String(o[campo] ?? "");
      }
      if ("letti" in o) {
        qg.letti = Math.max(1, Math.floor(Number(o.letti) || 1));
        if ("riduzione" in qg.migliorie) qg.migliorie.riduzione = Math.min(qg.migliorie.riduzione, qg.letti);
      }
      return { qg };
    }
    case "accesso":
    case "attivo": {
      qg[o.azione] = !!o.valore;
      if (o.azione === "accesso") scrivi({ tipo: o.valore ? "accessoTorna" : "accessoPerso" });
      return { qg };
    }
  }
  return { errore: "azione" };
}

/** Un'App di serie sta sulla griglia se non vive dentro un'altra — e il QG solo se il tavolo lo usa. */
export function appDiSerieVisibile(chiave, def) {
  if (def?.dentro) return false;
  if (chiave === "qg") return statoQg().attivo;
  return true;
}

export function statoQg() {
  return pulisciQg(game.settings.get(MODULO, "qg"));
}

/** I benefici valgono solo se il tavolo usa il QG e la squadra ci puo' entrare. */
export function qgInVigore(qg = statoQg()) {
  return qg.attivo && qg.accesso;
}

export async function scriviQg(qg) {
  return game.settings.set(MODULO, "qg", pulisciQg(qg));
}

/** Le proposte aperte di tutti i personaggi, le piu' vecchie prima. */
export function proposteQg() {
  return game.actors.contents.flatMap(a => {
    const elenco = a.getFlag(MODULO, "qgProposte");
    return (Array.isArray(elenco) ? elenco : [])
      .filter(p => p && QG_MIGLIORIE[p.chiave])
      .map(p => ({ ...p, attoreId: a.id, chi: identita(a).handle }));
  }).sort((a, b) => (a.quando ?? 0) - (b.quando ?? 0));
}

/** Una riga del registro del QG, scritta per chi la legge. */
export function testoRegistroQg(r) {
  const nome = r.chiave ? game.i18n.localize(`CPRX.Qg_${r.chiave}`) : "";
  const chi = r.chi ? ` · ${r.chi}` : "";
  switch (r.tipo) {
    case "punti":
      return game.i18n.format(r.delta > 0 ? "CPRX.QgRegPiu" : "CPRX.QgRegMeno",
        { n: Math.abs(r.delta), motivo: r.motivo ? ` · ${r.motivo}` : "" });
    case "compra": return game.i18n.format("CPRX.QgRegCompra", { nome }) + chi;
    case "potenzia": return game.i18n.format("CPRX.QgRegPotenzia", { nome, n: r.livello }) + chi;
    case "togli": return game.i18n.format("CPRX.QgRegTogli", { nome });
    case "depotenzia": return game.i18n.format("CPRX.QgRegDepotenzia", { nome });
    case "postazioneVia": return game.i18n.localize("CPRX.QgRegPostazioneVia");
    case "accessoPerso": return game.i18n.localize("CPRX.QgRegAccessoPerso");
    case "accessoTorna": return game.i18n.localize("CPRX.QgRegAccessoTorna");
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
export async function migraQgVecchio() {
  if (game.settings.get(MODULO, "qg")?.versione) return;
  const vecchie = { riduzione: "riduzione", infermeria: "infermeria", salotto: "salotto" };
  const qg = pulisciQg({});
  let trovato = false;
  for (const attore of game.actors.contents) {
    const casa = attore.getFlag(MODULO, "casa");
    if (!casa) continue;
    const punti = Math.max(0, Math.floor(Number(casa.pmqg) || 0));
    const fatte = Array.isArray(casa.migliorie) ? casa.migliorie : [];
    if (!punti && !fatte.length) continue;
    trovato = true;
    qg.pmqg += punti;
    for (const m of fatte) {
      const nuova = vecchie[m];
      if (nuova && !(nuova in qg.migliorie)) qg.migliorie[nuova] = 0;
      else qg.pmqg += QG_COSTO;
    }
    if (fatte.includes("riduzione")) {
      await attore.setFlag(MODULO, "casa", { ...casa, nelQg: true });
    }
  }
  if (trovato) await scriviQg(qg);
  else await game.settings.set(MODULO, "qg", { ...game.settings.get(MODULO, "qg"), versione: 1 });
}
