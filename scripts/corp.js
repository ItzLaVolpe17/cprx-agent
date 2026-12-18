/**
 * Corp Link: le Corporazioni, il badge, l'archivio aziendale.
 * Fino alla 0.20 stava in personaggio.js.
 */

import {
  APP_ACQUISTABILI, MODULO
} from "./common.js";

/* --- Corp Link -------------------------------------------------------- */

/**
 * Le Corporazioni del manuale. Quello che sta qui e' la loro scheda —
 * quartier generale, chi comanda, quanta gente ci lavora — e sono dati di
 * ambientazione, non meccaniche: nessuno ci fa un conto sopra.
 *
 * I nomi propri e le cifre stanno in chiaro perche' non si traducono. Quello
 * che e' una frase — settore, uffici, note — passa da una chiave di lingua,
 * altrimenti un tavolo inglese si ritrova «SICUREZZA CORPORATIVA» sullo
 * schermo.
 *
 * Il colore non e' arbitrario: e' quello con cui la Corporazione compare nel
 * prototipo, e diventa la tinta della testata quando l'App e' aperta.
 */
export const CORPORAZIONI = {
  arasaka: {
    nome: "Arasaka", glifo: "亜", colore: "#e03b3b",
    dirigente: "Hanako Arasaka", impiegati: "1 000 000"
  },
  militech: {
    nome: "Militech International", glifo: "▼", colore: "#4a7fe0",
    dirigente: "Donald Lundee", impiegati: "350 000 + 700 000"
  },
  biotechnica: {
    nome: "Biotechnica", glifo: "❦", colore: "#6ee7a8",
    dirigente: "Nicolò Loggagia", impiegati: "36 256"
  },
  traumateam: {
    nome: "Trauma Team", glifo: "✚", colore: "#ff2e6e",
    dirigente: "Carrie Lachanan · Bob Jones", impiegati: "15 000"
  },
  petrochem: {
    nome: "Petrochem", glifo: "◆", colore: "#ffb02e",
    dirigente: "Angus Youngblood", impiegati: "338 000"
  },
  sovoil: {
    nome: "SovOil", glifo: "★", colore: "#d8564f",
    dirigente: "Comitato Centrale", impiegati: "245 000"
  },
  continental: {
    nome: "Continental Brands", glifo: "◗", colore: "#e07a3b",
    dirigente: "Olivia Forsythe", impiegati: "147 000"
  },
  dangergal: {
    nome: "Danger Gal", glifo: "◈", colore: "#c98cff",
    dirigente: "Michiko Sanderson", impiegati: "1 800"
  },
  rocklin: {
    nome: "Rocklin Augmentics", glifo: "R", colore: "#8ec5ff",
    dirigente: "Jacinda Hidalgo", impiegati: "125 000"
  },
  network54: {
    nome: "Network 54", glifo: "◉", colore: "#b06ee7",
    dirigente: "Michelle Dreyer", impiegati: "62 000"
  }
};

/** I colori fra cui sceglie chi si inventa una Corporazione sua. */
export const COLORI_CORP = ["#e03b3b", "#4a7fe0", "#6ee7a8", "#ffb02e", "#c98cff", "#8fa8c8"];

/**
 * Le cinque aree di serie. **Non sono l'archivio**: sono quello che si vede
 * finche' il master non ha scritto un accesso suo per quella Corporazione.
 * Un'App che si apre vuota non dice cos'e', e un master che deve scrivere
 * cinque righe prima di far vedere qualcosa non la usa.
 *
 * Il livello e' la soglia: un'area e' aperta se il badge ci arriva. Vale
 * anche per le aree scritte dal master — lui decide quali sono e a che
 * livello, il confronto lo fa il modulo.
 */
export const AREE_CORP = [
  { chiave: "atrio", livello: 1 },
  { chiave: "uffici", livello: 2 },
  { chiave: "operativi", livello: 3 },
  { chiave: "archivio", livello: 4 },
  { chiave: "eliporto", livello: 5 }
];

/**
 * Cosa puo' scrivere il master nell'archivio di Corp Link. Tre generi, un
 * archivio solo: sono tutte cose che l'azienda dice ai dipendenti, e tenerle
 * in tre impostazioni diverse voleva dire tre volte lo stesso codice.
 */
export const CORP_TIPI = {
  avviso: { etichetta: "CPRX.CorpBacheca" },
  accesso: { etichetta: "CPRX.CorpAccessi" },
  incarico: { etichetta: "CPRX.CorpIncarichi" }
};

export const LIVELLO_CORP_MASSIMO = 5;

/** Il numero di badge: finto come il seriale, e stabile per la stessa ragione. */
function badgeCorp(attore) {
  const id = attore?.id ?? "";
  let n = 0;
  for (let i = 0; i < id.length; i++) n = (n * 29 + id.charCodeAt(i)) % 1000;
  const lettera = String.fromCharCode(65 + (n % 26));
  return `${String(n).padStart(3, "0")}-${lettera}`;
}

/**
 * A che Corporazione rispondi. Sta nel flag `corp`, e puo' essere una del
 * manuale (`chiave`) o una inventata al tavolo (`nome` e `colore` scritti a
 * mano): `statoCorp()` risolve i due casi, e nessun chiamante deve sapere
 * quale dei due ha in mano — la stessa regola di alloggi e vitti.
 *
 * `attivo` non lo scrive il giocatore: un badge lo sospende l'azienda, e al
 * tavolo l'azienda e' il master. Si spegne dalla console.
 */
export function statoCorp(attore) {
  const dati = attore?.getFlag(MODULO, "corp") ?? {};
  const def = CORPORAZIONI[dati.chiave] ?? null;
  const livello = Math.min(LIVELLO_CORP_MASSIMO,
    Math.max(1, Math.floor(Number(dati.livello) || 2)));

  return {
    scelta: !!(def || (dati.nome ?? "").trim()),
    chiave: def ? dati.chiave : "",
    homebrew: !def && !!(dati.nome ?? "").trim(),
    nome: def ? def.nome : (dati.nome ?? "").trim(),
    glifo: def ? def.glifo : ((dati.nome ?? "").trim().charAt(0).toUpperCase() || "?"),
    colore: def ? def.colore : (dati.colore || COLORI_CORP[0]),
    settore: def ? game.i18n.localize(`CPRX.Corp_${dati.chiave}_Settore`)
      : game.i18n.localize("CPRX.CorpIndipendente"),
    qg: def ? game.i18n.localize(`CPRX.Corp_${dati.chiave}_Qg`) : "",
    uffici: def ? game.i18n.localize(`CPRX.Corp_${dati.chiave}_Uffici`) : "",
    note: def ? game.i18n.localize(`CPRX.Corp_${dati.chiave}_Note`) : "",
    dirigente: def ? def.dirigente : "",
    impiegati: def ? def.impiegati : "",
    livello,
    badge: badgeCorp(attore),
    attivo: dati.attivo !== false
  };
}

/**
 * L'archivio aziendale: avvisi, accessi e incarichi che l'azienda mette
 * davanti ai dipendenti.
 *
 * E' un'impostazione di mondo e non un flag, per la stessa ragione del
 * casellario NCPD e del Database Urbano: non appartiene a nessun
 * personaggio. **Ci scrive solo il master**, dalla console; l'App legge e
 * basta, e infatti li' dentro non c'e' un solo tasto di scrittura.
 *
 * Una voce con `corp: "*"` vale per tutte le Corporazioni — un avviso della
 * NET che riguarda chiunque abbia un badge.
 *
 *   { id, corp, tipo, titolo, testo, tag, livello, importo, quando }
 *
 * `livello` lo legge solo un accesso (e' la soglia del badge), `importo`
 * solo un incarico. Una chiave in piu' su una voce che non la usa costa
 * meno di tre archivi da tenere allineati.
 */
export function corpArchivio(chiave = null, tipo = null) {
  const dati = game.settings.get(MODULO, "corpArchivio");
  let voci = Array.isArray(dati) ? dati : [];

  if (chiave !== null) voci = voci.filter(v => v.corp === "*" || v.corp === chiave);
  if (tipo !== null) voci = voci.filter(v => (v.tipo ?? "avviso") === tipo);

  return voci.slice().sort((a, b) => (b.quando ?? 0) - (a.quando ?? 0));
}

export async function scriviCorpArchivio(voci) {
  return game.settings.set(MODULO, "corpArchivio", voci);
}

/**
 * Come si chiama un'App **su quel telefono**. Per tutte e' il nome del
 * prodotto; per Corp Link e' la Corporazione per cui lavori, perche' sul
 * telefono di un dipendente Arasaka l'icona dice «Arasaka».
 *
 * Sta in un posto solo: griglia, testata e App Store passano di qui, e
 * l'unico che resta al nome del prodotto e' il catalogo — li' stai
 * guardando cosa scarichi, non cosa hai.
 */
export function nomeAppPer(attore, chiave) {
  const def = APP_ACQUISTABILI[chiave];
  if (!def) return "";
  if (chiave !== "corp") return def.nome;

  const corp = statoCorp(attore);
  return corp.scelta ? corp.nome : def.nome;
}
