/**
 * Il catalogo della Vetrina.
 * Fino alla 0.20 stava in meccaniche.js.
 */

import {
  MODULO
} from "./common.js";

/* ------------------------------------------------------------------ */
/* Catalogo della Vetrina                                               */
/* Tutti i compendi di oggetti in un elenco solo. L'indicizzazione e'    */
/* lenta, quindi si fa una volta per sessione: api.svuotaCatalogo() la   */
/* rifa'.                                                                */
/* ------------------------------------------------------------------ */

const TIPI_ESCLUSI = new Set(["skill", "role", "criticalInjury", "critical-injury"]);

export const ORDINE_TIPI = [
  "gear", "cyberware", "weapon", "ammo", "armor", "clothing",
  "cyberdeck", "program", "vehicle", "drug", "itemUpgrade"
];

/**
 * Possibili assi di sottocategoria. Non so quale usi il sistema per ogni
 * tipo, quindi si indicizzano tutti e si sceglie a posteriori quello che
 * produce piu' gruppi distinti dentro la categoria aperta.
 */
const CAMPI_SOTTOCATEGORIA = [
  "system.type", "system.category", "system.subtype",
  "system.slotType", "system.weaponType", "system.class", "system.gearType"
];

/**
 * Per i tipi che conosciamo l'asse giusto e' scritto qui, e non si tira a
 * indovinare. Serviva: un pugno di cyberware sono anche armi e portano un
 * `weaponType`, che da solo produce piu' valori distinti di `system.type` —
 * e l'euristica finiva per dividere il Cyberware in "Lanciagranate" e
 * "Corpo a corpo pesante".
 */
const CAMPI_PREFERITI = {
  weapon: "system.weaponType",
  cyberware: "system.type",
  program: "system.class",
  armor: "system.type",
  gear: "system.category",
  clothing: "system.type",
  vehicle: "system.category"
};

/**
 * L'asse su cui dividere una categoria. Si guarda prima la mappa, poi si
 * ripiega sul campo che **copre piu' articoli** — non su quello con piu'
 * valori distinti: un campo che vale per dieci pezzi su trecento puo'
 * avere dieci valori diversi e vincere lo stesso, ed e' esattamente come
 * le armi finivano dentro il cyberware.
 */
export function assePerCategoria(categoria, articoli) {
  const copre = (campo) => articoli.filter(a => a.sotto?.[campo]).length;
  const distinti = (campo) => new Set(articoli.map(a => a.sotto?.[campo]).filter(Boolean)).size;

  const preferito = CAMPI_PREFERITI[categoria];
  if (preferito && distinti(preferito) > 1 && copre(preferito) >= articoli.length * 0.5) {
    return preferito;
  }

  let scelto = null;
  let miglioreCopertura = 0;
  let migliorGruppi = 0;

  for (const campo of CAMPI_SOTTOCATEGORIA) {
    const c = copre(campo);
    const g = distinti(campo);
    // Un asse che divide in un gruppo solo non divide niente, e uno che
    // lascia fuori piu' di meta' della categoria confonde e basta.
    if (g <= 1 || c < articoli.length * 0.5) continue;
    if (c > miglioreCopertura || (c === miglioreCopertura && g > migliorGruppi)) {
      miglioreCopertura = c;
      migliorGruppi = g;
      scelto = campo;
    }
  }
  return scelto;
}

const PERCORSI_PREZZO = ["system.price.market", "system.price.value", "system.price", "system.cost"];

export function prezzoDi(voce) {
  for (const percorso of PERCORSI_PREZZO) {
    const v = Number(foundry.utils.getProperty(voce, percorso));
    if (Number.isFinite(v) && v > 0) return v;
  }
  return null;
}

/**
 * I Compendi Extra rifanno in italiano **tutti** gli oggetti del sistema: il
 * Manuale Base nei `cprx-base-*` (un clone per ogni voce dei `core_*`), i DLC
 * nei compendi per categoria. Con tutti e due attivi la Vetrina mostrava ogni
 * pistola due o tre volte, una in inglese tradotta da babele e una in
 * italiano. Se il modulo c'e', di serie si tengono i suoi e si lasciano fuori
 * quelli del sistema; chi vuole un altro giro scrive i compendi a mano
 * nell'impostazione, e quella vince sempre.
 */
const COMPENDI_EXTRA = "cprx-compendiums";

function rifattoDaiCompendiExtra(pacchetto) {
  if (!game.modules.get(COMPENDI_EXTRA)?.active) return false;
  return pacchetto.metadata.packageType === "system"
    && pacchetto.metadata.packageName === game.system.id;
}

let CATALOGO = null;
let CATALOGO_IN_CORSO = null;
// Quanti compendi sono gia' stati letti: la Vetrina lo mostra mentre aspetta,
// e sessanta compendi senza un numero che si muove sembrano un telefono
// piantato.
let CATALOGO_AVANZAMENTO = { fatti: 0, totali: 0 };

async function costruisciCatalogo() {
  const filtro = (game.settings.get(MODULO, "compendiNegozio") ?? "")
    .split(",").map(x => x.trim()).filter(Boolean);

  const pacchetti = game.packs.filter(p =>
    p.documentName === "Item" && (filtro.length === 0
      ? !rifattoDaiCompendiExtra(p)
      : filtro.includes(p.metadata.id)));

  const articoli = [];
  CATALOGO_AVANZAMENTO = { fatti: 0, totali: pacchetti.length };

  for (const pacchetto of pacchetti) {
    CATALOGO_AVANZAMENTO.fatti += 1;
    let indice;
    try {
      indice = await pacchetto.getIndex({
        fields: ["system.price", "system.cost", "type", ...CAMPI_SOTTOCATEGORIA]
      });
    } catch (errore) {
      console.warn(`cprx-agent | compendio non leggibile: ${pacchetto.metadata.id}`, errore);
      continue;
    }

    for (const voce of indice.contents) {
      const tipo = voce.type ?? "altro";
      if (TIPI_ESCLUSI.has(tipo)) continue;

      const sotto = {};
      for (const campo of CAMPI_SOTTOCATEGORIA) {
        const v = foundry.utils.getProperty(voce, campo);
        if (typeof v === "string" && v.trim()) sotto[campo] = v.trim();
      }

      articoli.push({
        uuid: `Compendium.${pacchetto.metadata.id}.${voce._id}`,
        nome: voce.name,
        immagine: voce.img,
        tipo,
        fonte: pacchetto.metadata.label ?? pacchetto.metadata.id,
        prezzo: prezzoDi(voce),
        disponibilita: foundry.utils.getProperty(voce, "system.price.category") ?? "",
        sotto
      });
    }
  }

  return articoli;
}

/**
 * Il catalogo, costruito una volta sola. Chi lo chiede mentre si sta
 * costruendo riceve la stessa promessa: la precarica e la Vetrina aperta
 * nello stesso momento non indicizzano due volte.
 *
 * Se la costruzione fallisce tutta (non un compendio: quelli si saltano)
 * si torna a niente, e la prossima richiesta riprova — una promessa
 * rifiutata tenuta in memoria avrebbe chiuso la Vetrina per la sessione.
 */
export async function catalogo() {
  if (CATALOGO) return CATALOGO;
  if (!CATALOGO_IN_CORSO) {
    const giro = costruisciCatalogo()
      .then(a => {
        if (CATALOGO_IN_CORSO === giro) CATALOGO = a;
        return a;
      })
      .catch(errore => {
        console.error("cprx-agent | catalogo della Vetrina non costruito:", errore);
        return [];
      })
      .finally(() => {
        if (CATALOGO_IN_CORSO === giro) CATALOGO_IN_CORSO = null;
      });
    CATALOGO_IN_CORSO = giro;
  }
  return CATALOGO_IN_CORSO;
}

/** Il catalogo se e' gia' pronto, altrimenti `null`: non aspetta niente. */
export function catalogoPronto() {
  return CATALOGO;
}

/** A che punto e' la costruzione: `{ fatti, totali }` compendi. */
export function avanzamentoCatalogo() {
  return { ...CATALOGO_AVANZAMENTO };
}

/**
 * La precarica: il catalogo si costruisce in sottofondo poco dopo
 * l'avvio, cosi' la prima apertura della Vetrina non aspetta. Gira solo
 * per chi la Vetrina la puo' aprire — un GM, o un giocatore con un Agent
 * in tasca — e mai due volte.
 */
export function precaricaCatalogo() {
  if (CATALOGO || CATALOGO_IN_CORSO) return;
  catalogo();
}

export function svuotaCatalogo() {
  CATALOGO = null;
  CATALOGO_IN_CORSO = null;
  CATALOGO_AVANZAMENTO = { fatti: 0, totali: 0 };
}

export function etichettaTipo(tipo) {
  const chiave = `CPRX.Type.${tipo}`;
  const tradotta = game.i18n.localize(chiave);
  return tradotta === chiave ? tipo : tradotta;
}

/** Rende leggibile un valore come "cyberEye" o "medium_pistol". */
export function leggibile(grezzo) {
  return String(grezzo)
    .replace(/[_-]+/g, " ")
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^./, c => c.toUpperCase());
}
