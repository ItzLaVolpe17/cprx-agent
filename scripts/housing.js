/**
 * Casa e vitto: le tabelle, quelle del master, il Corporativo, e lo
 * stato della casa di un personaggio.
 * Fino alla 0.20 stava in personaggio.js.
 */

import {
  MODULO
} from "./common.js";
import {
  QG_SCONTO_SOSTEGNO, canoneRidotto, qgInVigore, statoQg
} from "./hq.js";

/* --- casa e vitto ----------------------------------------------------- */

/**
 * Gli alloggi del manuale, col canone mensile. Il Corporativo non paga: la
 * casa gliela da' l'azienda, ed e' anche il guinzaglio — se perde il posto
 * perde pure il tetto, ma quello e' un fatto da giocare, non da automatizzare.
 */
const ALLOGGI = {
  cubicolo: { etichetta: "CPRX.CasaCubicolo", canone: 200 },
  conapt: { etichetta: "CPRX.CasaConapt", canone: 1000 },
  conaptCorp: { etichetta: "CPRX.CasaConaptCorp", canone: 2000, corporativo: true },
  villa: { etichetta: "CPRX.CasaVilla", canone: 5000, corporativo: true },
  strada: { etichetta: "CPRX.CasaStrada", canone: 0 }
};

/** I livelli di vitto: quanto spendi al mese per mangiare. */
export const VITTO = {
  kibble: { etichetta: "CPRX.VittoKibble", costo: 100 },
  generico: { etichetta: "CPRX.VittoGenerico", costo: 500 },
  buono: { etichetta: "CPRX.VittoBuono", costo: 1000 }
};

/**
 * Le tabelle qui sopra sono quelle del manuale, e restano dove sono: sono la
 * regola scritta. Ma non sono l'unica verita' — il master puo' aggiungere
 * alloggi e vitti suoi e cambiare i canoni di serie, e quello sta
 * nell'impostazione di mondo `casaExtra`:
 *
 *   { alloggi: [{ chiave, nome, canone }], vitti: [...], canoni: { chiave: n } }
 *
 * Una voce del manuale porta `etichetta` (chiave di lingua), una homebrew
 * porta `nome` (testo scritto dal master): `etichettaCasa()` risolve tutti e
 * due i casi, e nessun chiamante deve sapere quale dei due ha in mano.
 *
 * **Nessuno legge piu' `ALLOGGI` e `VITTO` direttamente.** Si passa da
 * `alloggi()` e `vitti()`, altrimenti un canone cambiato dal master vale in
 * una schermata e non nell'altra.
 */
export function casaExtra() {
  const dati = game.settings.get(MODULO, "casaExtra") ?? {};
  return {
    alloggi: Array.isArray(dati.alloggi) ? dati.alloggi : [],
    vitti: Array.isArray(dati.vitti) ? dati.vitti : [],
    canoni: (dati.canoni && typeof dati.canoni === "object") ? dati.canoni : {}
  };
}

export async function scriviCasaExtra(dati) {
  return game.settings.set(MODULO, "casaExtra", { ...casaExtra(), ...dati });
}

/** Il nome da mostrare: chiave di lingua per il manuale, testo per l'homebrew. */
export function etichettaCasa(def) {
  if (!def) return "";
  return def.etichetta ? game.i18n.localize(def.etichetta) : (def.nome || "—");
}

function tabellaCasa(base, chiaveCosto, elenco) {
  const extra = casaExtra();
  const fuse = {};

  for (const [chiave, def] of Object.entries(base)) {
    const scostamento = Number(extra.canoni?.[chiave]);
    fuse[chiave] = {
      ...def,
      [chiaveCosto]: Number.isFinite(scostamento) ? Math.max(0, scostamento) : def[chiaveCosto],
      // Il canone di serie serve alla console, per dire cosa e' stato cambiato.
      base: def[chiaveCosto]
    };
  }

  for (const voce of extra[elenco]) {
    if (!voce?.chiave) continue;
    const costo = Math.max(0, Math.floor(Number(voce[chiaveCosto] ?? voce.canone ?? voce.costo) || 0));
    fuse[voce.chiave] = { nome: voce.nome || voce.chiave, [chiaveCosto]: costo, homebrew: true };
  }

  return fuse;
}

export function alloggi() {
  return tabellaCasa(ALLOGGI, "canone", "alloggi");
}

export function vitti() {
  return tabellaCasa(VITTO, "costo", "vitti");
}

/** Il Corporativo ha casa e vitto pagati dall'azienda. */
const NOMI_CORPORATIVO = /corporate|corporativo|corpo\b/i;

export function eCorporativo(attore) {
  if (attore?.getFlag(MODULO, "corporativo")) return true;
  if (!game.settings.get(MODULO, "corpGratis")) return false;
  return (attore?.items ?? []).some(i =>
    i.type === "role" && NOMI_CORPORATIVO.test(i.name ?? ""));
}

export function statoCasa(attore) {
  const stato = attore?.getFlag(MODULO, "casa") ?? {};
  const corp = eCorporativo(attore);
  const tabellaAlloggi = alloggi();
  const tabellaVitti = vitti();

  const alloggio = tabellaAlloggi[stato.alloggio] ? stato.alloggio
    : (corp ? "conaptCorp" : "conapt");
  const vitto = tabellaVitti[stato.vitto] ? stato.vitto : "generico";

  const canonePieno = corp ? 0 : tabellaAlloggi[alloggio].canone;
  const ciboPieno = corp ? 0 : tabellaVitti[vitto].costo;

  // Il QG della squadra: la Riduzione vale per chi ci vive, il Sostegno
  // Morale per tutti. Senza accesso al QG, nessuno dei due.
  const qg = statoQg();
  const vigore = qgInVigore(qg);
  const nelQg = !!stato.nelQg;
  const canone = vigore && nelQg && "riduzione" in qg.migliorie
    ? canoneRidotto(canonePieno, tabellaAlloggi) : canonePieno;
  const cibo = vigore && "sostegno" in qg.migliorie
    ? Math.max(0, ciboPieno - QG_SCONTO_SOSTEGNO) : ciboPieno;

  return {
    alloggio,
    vitto,
    corporativo: corp,
    canone,
    cibo,
    canonePieno,
    ciboPieno,
    nelQg,
    sconto: (canonePieno - canone) + (ciboPieno - cibo),
    totale: canone + cibo,
    // Quanti mesi il master ha segnato come non pagati.
    arretrati: Number(stato.arretrati) || 0,
    ultimoPagamento: stato.ultimoPagamento ?? null
  };
}
