/**
 * Corp Link: le Corporazioni, il badge, l'archivio aziendale.
 * Fino alla 0.20 stava in personaggio.js.
 */

import {
  APP_PURCHASABLE, MODULE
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
export const CORPORATIONS = {
  arasaka: {
    name: "Arasaka", glyph: "亜", color: "#e03b3b",
    executive: "Hanako Arasaka", employees: "1 000 000"
  },
  militech: {
    name: "Militech International", glyph: "▼", color: "#4a7fe0",
    executive: "Donald Lundee", employees: "350 000 + 700 000"
  },
  biotechnica: {
    name: "Biotechnica", glyph: "❦", color: "#6ee7a8",
    executive: "Nicolò Loggagia", employees: "36 256"
  },
  traumateam: {
    name: "Trauma Team", glyph: "✚", color: "#ff2e6e",
    executive: "Carrie Lachanan · Bob Jones", employees: "15 000"
  },
  petrochem: {
    name: "Petrochem", glyph: "◆", color: "#ffb02e",
    executive: "Angus Youngblood", employees: "338 000"
  },
  sovoil: {
    name: "SovOil", glyph: "★", color: "#d8564f",
    executive: "Comitato Centrale", employees: "245 000"
  },
  continental: {
    name: "Continental Brands", glyph: "◗", color: "#e07a3b",
    executive: "Olivia Forsythe", employees: "147 000"
  },
  dangergal: {
    name: "Danger Gal", glyph: "◈", color: "#c98cff",
    executive: "Michiko Sanderson", employees: "1 800"
  },
  rocklin: {
    name: "Rocklin Augmentics", glyph: "R", color: "#8ec5ff",
    executive: "Jacinda Hidalgo", employees: "125 000"
  },
  network54: {
    name: "Network 54", glyph: "◉", color: "#b06ee7",
    executive: "Michelle Dreyer", employees: "62 000"
  }
};

/** I colori fra cui sceglie chi si inventa una Corporazione sua. */
export const COLORS_CORP = ["#e03b3b", "#4a7fe0", "#6ee7a8", "#ffb02e", "#c98cff", "#8fa8c8"];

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
export const AREAS_CORP = [
  { key: "lobby", level: 1 },
  { key: "offices", level: 2 },
  { key: "operations", level: 3 },
  { key: "archive", level: 4 },
  { key: "helipad", level: 5 }
];

/**
 * Cosa puo' scrivere il master nell'archivio di Corp Link. Tre generi, un
 * archivio solo: sono tutte cose che l'azienda dice ai dipendenti, e tenerle
 * in tre impostazioni diverse voleva dire tre volte lo stesso codice.
 */
export const CORP_TYPES = {
  notice: { label: "CPRX.CorpBoard" },
  access: { label: "CPRX.CorpAccesses" },
  gig: { label: "CPRX.CorpGigs" }
};

export const LEVEL_CORP_MAX = 5;

/** Il numero di badge: finto come il seriale, e stabile per la stessa ragione. */
function badgeCorp(actor) {
  const id = actor?.id ?? "";
  let n = 0;
  for (let i = 0; i < id.length; i++) n = (n * 29 + id.charCodeAt(i)) % 1000;
  const letter = String.fromCharCode(65 + (n % 26));
  return `${String(n).padStart(3, "0")}-${letter}`;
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
export function statusCorp(actor) {
  const data = actor?.getFlag(MODULE, "corp") ?? {};
  const def = CORPORATIONS[data.key] ?? null;
  const level = Math.min(LEVEL_CORP_MAX,
    Math.max(1, Math.floor(Number(data.level) || 2)));

  return {
    choice: !!(def || (data.name ?? "").trim()),
    key: def ? data.key : "",
    homebrew: !def && !!(data.name ?? "").trim(),
    name: def ? def.name : (data.name ?? "").trim(),
    glyph: def ? def.glyph : ((data.name ?? "").trim().charAt(0).toUpperCase() || "?"),
    color: def ? def.color : (data.color || COLORS_CORP[0]),
    sector: def ? game.i18n.localize(`CPRX.Corp_${data.key}_Sector`)
      : game.i18n.localize("CPRX.CorpIndependent"),
    hq: def ? game.i18n.localize(`CPRX.Corp_${data.key}_Hq`) : "",
    offices: def ? game.i18n.localize(`CPRX.Corp_${data.key}_Offices`) : "",
    notes: def ? game.i18n.localize(`CPRX.Corp_${data.key}_Notes`) : "",
    executive: def ? def.executive : "",
    employees: def ? def.employees : "",
    level,
    badge: badgeCorp(actor),
    enabled: data.enabled !== false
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
export function corpArchive(key = null, type = null) {
  const data = game.settings.get(MODULE, "corpArchive");
  let entries = Array.isArray(data) ? data : [];

  if (key !== null) entries = entries.filter(v => v.corp === "*" || v.corp === key);
  if (type !== null) entries = entries.filter(v => (v.type ?? "notice") === type);

  return entries.slice().sort((a, b) => (b.when ?? 0) - (a.when ?? 0));
}

export async function writeCorpArchive(entries) {
  return game.settings.set(MODULE, "corpArchive", entries);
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
export function nameAppFor(actor, key) {
  const def = APP_PURCHASABLE[key];
  if (!def) return "";
  if (key !== "corp") return def.name;

  const corp = statusCorp(actor);
  return corp.choice ? corp.name : def.name;
}
