/**
 * Digital Gladiator: la scheda del gladiatore e il duello.
 * Fino alla 0.20 stava in meccaniche.js.
 */

import {
  MODULO
} from "./comune.js";
import {
  statistica, tiroCpr
} from "./personaggio.js";

/* --- Digital Gladiator: la scheda e l'arena --------------------------- */

/**
 * Il gladiatore e' un attore vero del mondo — un Solitario di Grado 4 fatto
 * col Pacchetto Completo: 62 punti STAT, 86 di Abilita', 2.550 E$ di
 * equipaggiamento, esplosivi esclusi. L'App non lo costruisce e non lo
 * valida: quelli sono conti da scheda, e la scheda del sistema li fa gia'.
 * Qui si tiene solo il collegamento.
 */
export function gladiatoreDi(attore) {
  const id = attore?.getFlag(MODULO, "gladiatore");
  return id ? (game.actors.get(id) ?? null) : null;
}

/** Il curriculum del gladiatore: una riga per duello, vinto o perso. */
export function arenaStorico(attore) {
  const dati = attore?.getFlag(MODULO, "arena");
  return Array.isArray(dati) ? dati : [];
}

export function arenaBilancio(attore) {
  const voci = arenaStorico(attore);
  return {
    duelli: voci.length,
    vinti: voci.filter(v => v.vinto).length,
    persi: voci.filter(v => !v.vinto).length
  };
}

/**
 * Numeri che stanno sulla scheda ma il cui percorso il sistema decide in
 * codice: si prova un elenco di candidati e si ripiega. Stessa idea di
 * `trovaEddies()`, e stesso motivo — `template.json` non li dichiara.
 */
function trovaNumero(attore, percorsi, ripiego) {
  for (const percorso of percorsi) {
    const valore = Number(foundry.utils.getProperty(attore?.system ?? {}, percorso));
    if (Number.isFinite(valore) && valore > 0) return valore;
  }
  return ripiego;
}

const PERCORSI_FERITE = [
  "derivedStats.hp.max", "derivedStats.hp.value", "hp.max", "health.max"
];
const PERCORSI_ARMATURA = [
  "externalData.currentArmorBody.value", "armor.body.sp", "derivedStats.armor.body", "armor.sp"
];

export function schedaArena(attore) {
  return {
    attore,
    nome: attore.name,
    ferite: trovaNumero(attore, PERCORSI_FERITE, 40),
    armatura: trovaNumero(attore, PERCORSI_ARMATURA, 11),
    ref: statistica(attore, "ref"),
    corpo: statistica(attore, "body") || 8
  };
}

/**
 * Un duello e' uno scontro all'ultimo sangue fra due Solitari, e non si puo'
 * interrompere. Qui gira per round: iniziativa, poi ognuno tira addosso
 * all'altro finche' uno resta a zero.
 *
 * ATTENZIONE: questo NON e' il combattimento di Cyberpunk RED. Le armi e le
 * abilita' vere stanno sulla scheda in posti che il sistema decide in
 * codice, e leggerle a tentativi sarebbe un modo elaborato di sbagliare.
 * Qui si tira sulle STAT — REF per colpire e schivare, un danno fisso
 * configurabile, l'armatura che assorbe — e il risultato e' una scazzottata
 * verosimile, non una simulazione. Chi vuole il combattimento vero fa
 * combattere i due gladiatori al tavolo e usa la modalita' arbitrata.
 */
const ARENA_ROUND_MASSIMI = 20;

export async function risolviDuello(sfidante, sfidato, { danno = "2d6" } = {}) {
  const uno = schedaArena(sfidante);
  const due = schedaArena(sfidato);

  const iniziativa = [
    { g: uno, tiro: (await tiroCpr(uno.ref)).totale },
    { g: due, tiro: (await tiroCpr(due.ref)).totale }
  ].sort((a, b) => b.tiro - a.tiro);

  const vite = new Map([[uno.attore.id, uno.ferite], [due.attore.id, due.ferite]]);
  const righe = [];
  righe.push(game.i18n.format("CPRX.ArenaIniziativa", {
    primo: iniziativa[0].g.nome, secondo: iniziativa[1].g.nome
  }));

  let round = 0;
  let caduto = null;

  while (!caduto && round < ARENA_ROUND_MASSIMI) {
    round += 1;
    for (const { g } of iniziativa) {
      const bersaglio = g === uno ? due : uno;
      if (vite.get(g.attore.id) <= 0) continue;

      const colpo = await tiroCpr(g.ref);
      const scarto = await tiroCpr(bersaglio.ref);

      if (colpo.totale <= scarto.totale) {
        righe.push(game.i18n.format("CPRX.ArenaMancato", {
          round, chi: g.nome, altro: bersaglio.nome,
          colpo: colpo.totale, schivata: scarto.totale
        }));
        continue;
      }

      const tiro = await new Roll(danno).evaluate();
      const passa = Math.max(1, tiro.total - bersaglio.armatura);
      const restano = Math.max(0, vite.get(bersaglio.attore.id) - passa);
      vite.set(bersaglio.attore.id, restano);

      righe.push(game.i18n.format("CPRX.ArenaColpo", {
        round, chi: g.nome, altro: bersaglio.nome,
        danno: passa, restano
      }));

      if (restano <= 0) { caduto = bersaglio; break; }
    }
  }

  // Nessuno a terra entro il tetto: vince chi sta meglio. Il tetto c'e'
  // perche' due gladiatori corazzati e sfortunati girerebbero all'infinito.
  if (!caduto) {
    const a = vite.get(uno.attore.id);
    const b = vite.get(due.attore.id);
    caduto = a === b ? (Math.random() < 0.5 ? uno : due) : (a < b ? uno : due);
    righe.push(game.i18n.format("CPRX.ArenaTempoScaduto", { round }));
  }

  const perdente = caduto.attore;
  const vincitore = perdente === sfidante ? sfidato : sfidante;

  return {
    vincitore,
    perdente,
    round,
    resoconto: righe,
    riassunto: game.i18n.format("CPRX.EsitoDuelloArena", {
      vincitore: vincitore.name, perdente: perdente.name, round
    })
  };
}
