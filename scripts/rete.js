/**
 * La rete: numeri, PNG del master, banca e richieste, numero coperto,
 * l'ora di gioco, i gruppi, l'ufficio postale, ZPost, NCPD e le carte in chat.
 *
 * Uno dei pezzi di `agent.js`: vedi «Struttura» in CLAUDE.md.
 */

import {
  APP_ACQUISTABILI, DURATA_INVITO, DURATA_MASSIMA_CHIAMATA, DURATA_SQUILLO,
  MODULO, TEMI, TIPI_DA_ARCHIVIARE, TIPO, accredita, esc, adesso, inCoda
} from "./comune.js";
import {
  dataZero, istante, statoCasa
} from "./personaggio.js";
import {
  ELO_ABBONAMENTO, MEDSCAN_LIVELLI, accendiEffetto, appInstallate,
  depositaRoach, eloAbbonamentoIncluso, eseguiGarden, gardenPatch,
  leggiVoci, oraMondo, statoElflines
} from "./meccaniche.js";
/* --- numeri --------------------------------------------------------- */

function prefissoNumeri() {
  const grezzo = (game.settings.get(MODULO, "prefissoNumeri") ?? "").replace(/\D/g, "");
  return grezzo || "555";
}

/** "5550142", "555 0142", "0142" diventano tutti "555-0142". */
export function normalizzaNumero(grezzo) {
  const cifre = String(grezzo ?? "").replace(/\D/g, "");
  if (!cifre) return "";
  if (cifre.length <= 4) return `${prefissoNumeri()}-${cifre.padStart(4, "0")}`;
  return `${cifre.slice(0, -4)}-${cifre.slice(-4)}`;
}

export function numeroDi(attore) {
  return attore?.getFlag(MODULO, "numero") ?? "";
}

function rubricaNumeri() {
  const mappa = new Map();
  for (const attore of game.actors) {
    const numero = attore.getFlag(MODULO, "numero");
    if (numero) mappa.set(numero, attore);
  }
  return mappa;
}

export function attorePerNumero(grezzo) {
  const numero = normalizzaNumero(grezzo);
  return numero ? (rubricaNumeri().get(numero) ?? null) : null;
}

/** Il nome da mostrare accanto a un numero: prima la rubrica, poi il mondo. */
export function nomePerNumero(attore, numero) {
  const contatto = leggiVoci(attore, "contatti")
    .find(v => v.numero && normalizzaNumero(v.numero) === numero);
  if (contatto?.nome) return contatto.nome;
  return attorePerNumero(numero)?.name ?? "";
}

/**
 * Il numero nasce dall'id dell'attore: cancellarlo e riassegnarlo restituisce
 * lo stesso, a meno che nel frattempo qualcuno non se lo sia preso. Con
 * `forza` si pesca a caso, per cambiare numero dopo che ti hanno scoperto.
 */
export async function assegnaNumero(attore, { forza = false } = {}) {
  if (!attore?.isOwner) return numeroDi(attore);
  if (!forza && numeroDi(attore)) return numeroDi(attore);

  const usati = rubricaNumeri();
  usati.delete(numeroDi(attore));
  // I numeri dei PNG del master non hanno una scheda, ma sono presi lo
  // stesso: due capi con un numero solo vorrebbero dire posta a caso.
  for (const n of numeriMaster()) usati.set(n, null);

  let seme = 0;
  for (const carattere of attore.id) seme = (seme * 31 + carattere.charCodeAt(0)) % 10000;
  if (forza) seme = Math.floor(Math.random() * 10000);

  const prefisso = prefissoNumeri();
  for (let passo = 0; passo < 10000; passo++) {
    const candidato = `${prefisso}-${String((seme + passo) % 10000).padStart(4, "0")}`;
    if (usati.has(candidato)) continue;
    await attore.setFlag(MODULO, "numero", candidato);
    return candidato;
  }

  ui.notifications.error(game.i18n.localize("CPRX.NumeriEsauriti"));
  return "";
}

/* --- chi riceve, chi applica ---------------------------------------- */

/**
 * Tema e accento sulla radice della finestra. Le classi dei temi valgono
 * **solo** sull'elemento radice, quindi qui e non su un figlio.
 *
 * La usano tutte e due le finestre: la console e' un Agent anche in questo,
 * e un banco del master col tema di serie mentre il tavolo gioca in verde
 * acido si vedeva subito che era un'altra cosa.
 */
export function applicaTemaA(elemento) {
  if (!elemento) return;

  for (const classe of [...elemento.classList]) {
    if (classe.startsWith("tema-")) elemento.classList.remove(classe);
  }
  const tema = game.settings.get(MODULO, "tema");
  elemento.classList.add(`tema-${TEMI[tema] ? tema : "notte"}`);

  const accento = (game.settings.get(MODULO, "accento") ?? "").trim();
  if (/^#[0-9a-fA-F]{6}$/.test(accento)) elemento.style.setProperty("--agent-accento", accento);
  else elemento.style.removeProperty("--agent-accento");
}

/** Utenti che devono vedere il messaggio: i GM piu' i proprietari coinvolti. */
function ascoltatori(...attori) {
  const ids = new Set();
  for (const utente of game.users) {
    if (utente.isGM) { ids.add(utente.id); continue; }
    if (attori.some(a => a?.testUserPermission(utente, "OWNER"))) ids.add(utente.id);
  }
  return [...ids];
}

/**
 * Le conseguenze di un'App si scrivono sulla scheda di chi le subisce, e solo
 * un suo proprietario puo' farlo. Il messaggio arriva a tutti i client, quindi
 * serve eleggerne uno: il primo giocatore collegato, altrimenti il primo GM.
 */
export function applicanteDi(attore) {
  if (!attore) return null;
  const attivi = game.users.filter(u => u.active && attore.testUserPermission(u, "OWNER"));
  const giocatori = attivi.filter(u => !u.isGM).sort((a, b) => a.id.localeCompare(b.id));
  if (giocatori.length) return giocatori[0].id;
  const master = attivi.filter(u => u.isGM).sort((a, b) => a.id.localeCompare(b.id));
  return master[0]?.id ?? null;
}

export function toccaAMe(attore) {
  return applicanteDi(attore) === game.user.id;
}

/* --- la rubrica di lavoro del master ---------------------------------- */

/**
 * Gli attori che il master gestisce sempre: bersagli dei pagamenti,
 * destinatari degli avvisi. E' un'impostazione di mondo perche' non
 * appartiene a nessun personaggio — la compila il master una volta.
 */
export function elencoGiocatori() {
  const dati = game.settings.get(MODULO, "elencoGiocatori");
  const ids = Array.isArray(dati?.ids) ? dati.ids : [];
  return ids.map(id => game.actors.get(id)).filter(Boolean);
}

export async function scriviElencoGiocatori(ids) {
  return game.settings.set(MODULO, "elencoGiocatori", { ids });
}

/* --- le identita' del master ------------------------------------------ */

/**
 * Il master gioca piu' PNG, e molti non hanno una scheda: il fixer, la
 * centralinista di Arasaka, il ricettatore. Ognuno e' un'**identita'** —
 * un nome e un numero — con il **suo** archivio: messaggi, chiamate, mail,
 * i letti e le richieste di soldi chiuse. Due PNG non si leggono la posta a
 * vicenda, come due telefoni.
 *
 * L'impostazione `identitaMaster` tiene `{ identita: [...], attiva }`. La
 * forma vecchia — un oggetto solo con `nome`, `numero` e `filo` — si legge
 * come una lista di un'identita' con l'id fisso `libero`, cosi' chi
 * aggiorna non perde niente, e la prima scrittura la riscrive nuova.
 *
 * `identitaMaster()` torna **quella attiva**: e' il PNG con cui la console
 * sta scrivendo, e quasi tutti i chiamanti vogliono quello. Chi instrada —
 * il postino, `#rotta()`, gli avvisi — guarda invece **tutte**, con
 * `identitaPerNumero()`: un giocatore scrive al fixer anche mentre il
 * master sta parlando come la poliziotta.
 */
function pulisciIdentita(dati, id) {
  return {
    id: dati?.id || id || foundry.utils.randomID(),
    nome: dati?.nome ?? "",
    numero: normalizzaNumero(dati?.numero ?? "") || "",
    filo: Array.isArray(dati?.filo) ? dati.filo : [],
    // Le mail gia' aperte dalla console: la stessa regola di `zpostLette`,
    // una per una e non per filo.
    mailLette: Array.isArray(dati?.mailLette) ? dati.mailLette : [],
    // Le richieste di soldi a questo numero gia' pagate o rifiutate.
    richiesteChiuse: Array.isArray(dati?.richiesteChiuse) ? dati.richiesteChiuse : [],
    // I messaggi letti dalla console, per filo: la stessa forma di `letti`
    // su un Agent — `{ chiave: quando }`, numero o `g:<id>`.
    letti: (dati?.letti && typeof dati.letti === "object") ? dati.letti : {}
  };
}

/** Tutta l'impostazione, gia' nella forma nuova. */
function datiMaster() {
  const grezzi = game.settings.get(MODULO, "identitaMaster") ?? {};
  if (Array.isArray(grezzi.identita)) {
    const identita = grezzi.identita.map(d => pulisciIdentita(d));
    const attiva = identita.some(i => i.id === grezzi.attiva) ? grezzi.attiva : (identita[0]?.id ?? null);
    return { identita, attiva };
  }
  // La forma di prima: un numero libero solo. Diventa la prima identita'.
  const vecchia = (grezzi.nome || grezzi.numero || grezzi.filo?.length)
    ? [pulisciIdentita(grezzi, "libero")]
    : [];
  return { identita: vecchia, attiva: vecchia[0]?.id ?? null };
}

async function scriviDatiMaster(dati) {
  return game.settings.set(MODULO, "identitaMaster", {
    identita: dati.identita, attiva: dati.attiva ?? null
  });
}

/**
 * Legge i PNG, li fa cambiare a `cambia` e li riscrive, **in coda**: il
 * postino che archivia una risposta e il master che segna letto lo stesso
 * filo riscrivevano tutti e due l'impostazione intera, e vinceva l'ultimo —
 * la risposta spariva dall'archivio del PNG. `cambia` lavora sui dati che
 * riceve e torna quello che chi chiama si aspetta; se torna `undefined`
 * senza aver cambiato niente si scrive lo stesso, e non costa niente.
 * Torna `NON_SCRIVERE` per fermarsi senza scrivere.
 */
const NON_SCRIVERE = Symbol("nonScrivere");

function modificaDatiMaster(cambia) {
  return inCoda("png", async () => {
    const dati = datiMaster();
    const esito = await cambia(dati);
    if (esito === NON_SCRIVERE) return null;
    const scritto = await scriviDatiMaster(dati);
    return esito === undefined ? scritto : esito;
  });
}

export function identitaMasterTutte() {
  return datiMaster().identita;
}

/**
 * L'identita' attiva, o quella con questo id. Senza identita' torna un
 * guscio vuoto — `numero: ""` — cosi' chi la legge non deve controllare
 * `null` prima di chiedere il nome.
 */
export function identitaMaster(id = null) {
  const dati = datiMaster();
  const cerca = id ?? dati.attiva;
  return dati.identita.find(i => i.id === cerca) ?? { ...pulisciIdentita({}, "guscio"), id: null };
}

/** L'identita' del master che ha questo numero, o `null`. */
export function identitaPerNumero(grezzo) {
  const numero = normalizzaNumero(grezzo);
  if (!numero) return null;
  return identitaMasterTutte().find(i => i.numero === numero) ?? null;
}

/** I numeri di tutti i PNG del master. */
export function numeriMaster() {
  return new Set(identitaMasterTutte().map(i => i.numero).filter(Boolean));
}

/**
 * Scrive su un'identita' — quella attiva se non si dice quale. Se quella
 * identita' non c'e', ne nasce una solo se la scrittura porta un numero:
 * segnare letto un filo quando non c'e' nessun PNG non deve lasciare un
 * PNG senza nome e senza numero nell'elenco.
 */
export function scriviIdentitaMaster(parziale, id = null) {
  return modificaDatiMaster((dati) => {
    const cerca = id ?? dati.attiva;
    const indice = dati.identita.findIndex(i => i.id === cerca);
    if (indice >= 0) {
      dati.identita[indice] = pulisciIdentita({ ...dati.identita[indice], ...parziale });
      return undefined;
    }
    if (!normalizzaNumero(parziale?.numero)) return NON_SCRIVERE;
    const nuova = pulisciIdentita({ ...parziale, id: cerca ?? undefined });
    dati.identita.push(nuova);
    if (!dati.attiva) dati.attiva = nuova.id;
    return undefined;
  });
}

/** Un PNG nuovo: nasce attivo, perche' lo si crea per scriverci subito. */
export function aggiungiIdentitaMaster({ nome = "", numero = "" } = {}) {
  return modificaDatiMaster((dati) => {
    const nuova = pulisciIdentita({ nome, numero });
    dati.identita.push(nuova);
    dati.attiva = nuova.id;
    return nuova;
  });
}

export async function attivaIdentitaMaster(id) {
  await modificaDatiMaster((dati) => {
    if (!dati.identita.some(i => i.id === id) || dati.attiva === id) return NON_SCRIVERE;
    dati.attiva = id;
    return undefined;
  });
}

/**
 * Toglie un PNG e il suo archivio. Le copie sulle schede dei giocatori
 * restano — come cancellare una chat — ma da li' quel numero non risponde
 * piu': scrivergli torna «numero inesistente».
 */
export async function eliminaIdentitaMaster(id) {
  await modificaDatiMaster((dati) => {
    dati.identita = dati.identita.filter(i => i.id !== id);
    if (dati.attiva === id) dati.attiva = dati.identita[0]?.id ?? null;
    return undefined;
  });
}

/**
 * Un numero e' libero per un PNG se non e' di un attore e non e' gia' di
 * un altro PNG. `tranne` e' l'identita' che si sta modificando: il suo
 * numero e' gia' suo.
 */
export function numeroMasterLibero(numero, tranne = null) {
  const n = normalizzaNumero(numero);
  if (!n) return false;
  if (attorePerNumero(n)) return false;
  return !identitaMasterTutte().some(i => i.numero === n && i.id !== tranne);
}

/** Un numero a caso che non sia di nessuno, per un PNG nuovo. */
export function numeroMasterProposto() {
  const prefisso = prefissoNumeri();
  for (let passo = 0; passo < 10000; passo++) {
    const candidato = `${prefisso}-${String(Math.floor(Math.random() * 10000)).padStart(4, "0")}`;
    if (numeroMasterLibero(candidato)) return candidato;
  }
  return "";
}

/**
 * La voce tocca questa identita'? Da lei, a lei, o lei fra i membri di un
 * gruppo. E' la regola con cui il postino sceglie in quale archivio
 * scrivere, e con cui `trafficoMaster()` sceglie le buste ancora in giro.
 */
export function voceDiIdentita(voce, identita) {
  const mio = identita?.numero;
  if (!mio) return false;
  if (normalizzaNumero(voce.da) === mio || normalizzaNumero(voce.a) === mio) return true;
  return Array.isArray(voce.membri) && voce.membri.some(n => normalizzaNumero(n) === mio);
}

/* --- banca ------------------------------------------------------------ */

/**
 * I soldi restano dove sono sempre stati: `system.wealth.value` sulla scheda.
 * La Banca non tiene un secondo saldo — sarebbe una seconda verita' destinata
 * a divergere dalla prima. Tiene il **registro**: chi ha mosso quanto, quando
 * e perche'. Il saldo si legge sempre dalla scheda.
 */
export function movimenti(attore) {
  const dati = attore?.getFlag(MODULO, "banca");
  return Array.isArray(dati) ? dati : [];
}

/**
 * Scrive un movimento sul registro di una scheda. Serve possederla: dal lato
 * di chi non la possiede il movimento viaggia come ordine di servizio e lo
 * scrive il client eletto, come per ogni altra conseguenza a distanza.
 */
export async function segnaMovimento(attore, voce) {
  if (!attore?.isOwner) return false;

  const voci = movimenti(attore);
  if (voci.some(v => v.id === voce.id)) return true;

  voci.push(voce);
  const limite = limiteFilo();
  await attore.setFlag(MODULO, "banca", voci.length > limite ? voci.slice(-limite) : voci);
  return true;
}

/* --- le richieste di soldi ------------------------------------------- */

/**
 * «Richiedi» manda un SMS, e l'SMS porta anche `richiesta: { importo,
 * causale }`: chi lo riceve trova la richiesta nella Banca e la paga con un
 * tocco, invece di ricopiare a mano numero e cifra. Pagare non e' automatico
 * — chi riceve decide — e per questo una richiesta falsa non toglie niente a
 * nessuno: riempie un modulo che va confermato.
 *
 * Il segno di chiusura (pagata o ignorata) sta in `richiesteChiuse`, un
 * elenco di `idVoce` come `zpostLette`, potato su quello che l'archivio ha
 * ancora.
 */
export function richiesteChiuse(attore) {
  return new Set(attore?.getFlag?.(MODULO, "richiesteChiuse") ?? []);
}

export function eRichiesta(voce) {
  return voce?.tipo === TIPO.SMS && !voce.idGruppo
    && Number(voce.richiesta?.importo) > 0;
}

/** Le richieste ricevute e non ancora chiuse, dalla piu' recente. */
export function richiesteAperte(attore) {
  if (!attore) return [];
  const chiuse = richiesteChiuse(attore);
  return traffico(attore)
    .filter(v => eRichiesta(v) && v.daAttore !== attore.id && !chiuse.has(v.idVoce))
    .sort((a, b) => (b.quando ?? 0) - (a.quando ?? 0));
}

export async function chiudiRichiesta(attore, idVoce) {
  if (!attore?.isOwner || !idVoce) return;
  const chiuse = richiesteChiuse(attore);
  if (chiuse.has(idVoce)) return;
  const vive = new Set(traffico(attore).filter(eRichiesta).map(v => v.idVoce));
  const resta = [...chiuse].filter(id => vive.has(id));
  resta.push(idVoce);
  await attore.setFlag(MODULO, "richiesteChiuse", resta);
}

/**
 * Le richieste di soldi arrivate ai PNG del master. Un PNG non ha una
 * scheda e quindi un portafogli: «Paga» accredita direttamente chi ha
 * chiesto, come ogni pagamento del master, e il master possiede ogni
 * scheda. Senza `id` le guarda tutte, perche' la Banca della console
 * mostra le richieste di ogni PNG; ogni voce porta `_identita`, l'id del
 * PNG a cui e' arrivata.
 */
export function richiesteAlMaster(id = null) {
  const elenco = id ? [identitaMaster(id)] : identitaMasterTutte();
  const voci = [];
  for (const identita of elenco) {
    const mio = identita.numero;
    if (!mio) continue;
    const chiuse = new Set(identita.richiesteChiuse);
    for (const v of trafficoMaster(identita.id)) {
      if (!eRichiesta(v) || normalizzaNumero(v.da) === mio || chiuse.has(v.idVoce)) continue;
      if (normalizzaNumero(v.a) !== mio) continue;
      voci.push({ ...v, _identita: identita.id });
    }
  }
  return voci.sort((a, b) => (b.quando ?? 0) - (a.quando ?? 0));
}

export async function chiudiRichiestaMaster(idVoce, id = null) {
  const master = identitaMaster(id);
  if (!idVoce || !master.id || master.richiesteChiuse.includes(idVoce)) return;
  const vive = new Set(trafficoMaster(master.id).filter(eRichiesta).map(v => v.idVoce));
  await scriviIdentitaMaster({
    richiesteChiuse: [...master.richiesteChiuse.filter(i => vive.has(i)), idVoce]
  }, master.id);
}

/**
 * Cosa ti verra' addebitato il primo del mese: lo stesso conto di
 * `riscuotiMese()` e `rinnovaAbbonamenti()`, letto prima che succeda. Non
 * tiene niente di suo — se una di quelle due cambia, questa va cambiata con
 * loro.
 */
export function scadenzeDelMese(attore) {
  const voci = [];
  const casa = statoCasa(attore);
  voci.push({ chiave: "casa", importo: casa.corporativo ? 0 : casa.totale, gratis: casa.corporativo });

  for (const chiave of appInstallate(attore)) {
    const def = APP_ACQUISTABILI[chiave];
    if (def?.mensile && def.prezzo > 0) voci.push({ chiave: `app:${chiave}`, nome: def.nome, importo: def.prezzo });
  }

  const elo = statoElflines(attore);
  if (elo && !elo.vecchio && elo.abbonamento) {
    const incluso = eloAbbonamentoIncluso(attore);
    voci.push({ chiave: "elflines", importo: incluso ? 0 : ELO_ABBONAMENTO, incluso });
  }

  return {
    voci,
    totale: voci.reduce((s, v) => s + v.importo, 0),
    arretrati: casa.arretrati,
    arretratoImporto: casa.corporativo ? 0 : casa.arretrati * casa.totale
  };
}

/* --- numero coperto --------------------------------------------------- */

/**
 * Il numero si nasconde per contatto, non in blocco: la spunta sta sulla
 * voce della rubrica, e vale solo verso quella persona. Chi non e' in
 * rubrica riceve il numero in chiaro.
 */
export function nascondoCon(attore, numero) {
  const cercato = normalizzaNumero(numero);
  if (!cercato) return false;

  return leggiVoci(attore, "contatti").some(v =>
    v.nascosto && v.numero && normalizzaNumero(v.numero) === cercato);
}

/**
 * Il GM smista la posta, quindi i numeri coperti li ha comunque sotto mano:
 * l'impostazione decide solo se glieli mostra anche l'interfaccia. Di serie
 * e' spenta — coperto vuol dire coperto per tutti, GM compreso.
 *
 * ATTENZIONE: la copertura e' una convenzione da tavolo, non un lucchetto.
 * Il numero resta nei dati della voce, e la voce sta sulla scheda di chi la
 * riceve: chi apre la console lo trova. Serve a far giocare "numero
 * sconosciuto", non a reggere contro un giocatore che vuole barare.
 */
export function vedoInChiaro() {
  if (!game.user?.isGM) return false;
  try {
    return game.settings.get(MODULO, "gmVedeCoperti") === true;
  } catch (errore) {
    return false;
  }
}

/**
 * Solo le voci che aprono un contatto dicono se il filo e' coperto: un SMS
 * o uno squillo. Risposta, chiusura e rifiuto sono contabilita' della
 * chiamata — arrivano anche da me, e comunque non sono qualcuno che si
 * presenta col suo numero.
 */
function vocePresenta(voce) {
  return voce.tipo === TIPO.SMS || (voce.tipo === TIPO.CHIAMATA && voce.stato === "squilla");
}

/**
 * Le iniziali di un nome: due lettere, per il tondo della chiamata.
 *
 * Le parentesi vanno tolte, non contate: «Riffstorm (Bradley Ortiz)» dava
 * `R(`, che non e' un'iniziale di niente.
 */
export function iniziali(nome) {
  const parole = String(nome ?? "")
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean);

  if (!parole.length) return "?";
  if (parole.length === 1) return parole[0].slice(0, 2).toUpperCase();
  return (parole[0][0] + parole[1][0]).toUpperCase();
}

/**
 * Quando e' successa una cosa, scritto come lo scriverebbe un telefono:
 * l'orario se e' di oggi, la data corta se e' di prima. Un orario secco su
 * una riga di tre settimane fa non dice niente, e una data completa su una
 * riga di stamattina ruba lo spazio al nome.
 *
 * E' l'ora del mondo reale, come tutto quello che il telefono mostra fuori
 * dal calendario: l'orologio di gioco sta nella console.
 */
/* --- l'ora che si legge: quella del gioco ------------------------------
 *
 * Ogni voce porta due tempi. `quando` e' l'ora **reale** e regge le
 * meccaniche: uno squillo scade dopo 45 secondi veri, un invito dopo dieci
 * minuti, e l'ordine delle righe e' quello in cui sono successe. Se dipendesse
 * dall'orologio del gioco, con il tempo fermo una chiamata non scadrebbe mai.
 *
 * `mondo` e' il `worldTime` del momento in cui la voce e' nata, ed e' quello
 * che si **mostra**: sul telefono di Night City c'e' la data di Night City,
 * non quella del monitor. Le voci scritte prima che ci fosse non lo hanno, e
 * mostrano un trattino invece di inventarsi una data.
 */

/** Il momento di gioco di una voce, in millisecondi, o null se non lo sa. */
export function momento(voce) {
  const s = Number(voce?.mondo);
  return voce?.mondo !== undefined && voce?.mondo !== null && Number.isFinite(s)
    ? dataZero() + s * 1000
    : null;
}

/** Il calendario e' in UTC (vedi `istante()`): ogni formato lo deve dire. */
export function oraDi(ms) {
  if (ms === null || ms === undefined) return "—";
  return new Date(ms).toLocaleTimeString(game.i18n.lang,
    { hour: "2-digit", minute: "2-digit", timeZone: "UTC" });
}

export function giornoDi(ms, opzioni = { day: "2-digit", month: "2-digit" }) {
  if (ms === null || ms === undefined) return "—";
  return new Date(ms).toLocaleDateString(game.i18n.lang, { ...opzioni, timeZone: "UTC" });
}

export function momentoTesto(ms) {
  if (ms === null || ms === undefined) return "—";
  return new Date(ms).toLocaleString(game.i18n.lang,
    { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", timeZone: "UTC" });
}

/** Mezzanotte di oggi sul calendario del gioco, in millisecondi. */
export function oggiGioco() {
  const d = istante();
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
}

/**
 * L'ora se la voce e' di oggi, la data corta se e' di prima — oggi e prima
 * sul calendario del gioco. Prende la voce, non un numero: e' lei che sa
 * quando e' successa in gioco.
 */
export function etichettaQuando(voce) {
  const ms = momento(voce);
  if (ms === null) return voce?.quando ? "—" : "";
  const oggi = oggiGioco();
  return ms >= oggi && ms < oggi + 86400000 ? oraDi(ms) : giornoDi(ms);
}

/** Al posto del nome, e al posto di qualunque altra informazione. */
export function etichettaCoperta() {
  return game.i18n.localize("CPRX.Sconosciuto");
}

/** I numeri che questo Agent non deve vedere: rubrica compresa. */
export function numeriCoperti(attore) {
  return new Set(conversazioni(attore)
    .filter(c => c.coperto && c.numero)
    .map(c => c.numero));
}

/* --- i gruppi -------------------------------------------------------- */

/**
 * Un gruppo **non ha un registro**. Esiste nelle voci: ogni SMS di gruppo
 * porta `idGruppo`, `nomeGruppo` e `membri`, e il filo si ricava leggendoli —
 * la stessa strada degli stati di una chiamata. Nessuna impostazione da
 * tenere allineata, nessuna scheda da possedere per creare un gruppo, e chi
 * riceve il messaggio riceve anche l'elenco di chi altro lo ha ricevuto.
 *
 * Il prezzo e' che l'elenco dei membri e' quello dell'**ultima voce**: chi
 * esce dal gruppo lo fa mandando una riga con l'elenco accorciato.
 *
 * Nel filo un gruppo si indirizza con una chiave `g:<id>` invece che con un
 * numero. `stato.conversazione` e la mappa `letti` accettano tutte e due le
 * forme, perche' per loro sono solo stringhe.
 */
const PREFISSO_GRUPPO = "g:";

export function chiaveGruppo(id) {
  return `${PREFISSO_GRUPPO}${id}`;
}

export function eChiaveGruppo(chiave) {
  return typeof chiave === "string" && chiave.startsWith(PREFISSO_GRUPPO);
}

export function idGruppoDa(chiave) {
  return eChiaveGruppo(chiave) ? chiave.slice(PREFISSO_GRUPPO.length) : null;
}

/** I numeri di un gruppo, normalizzati e senza doppioni. */
export function membriDi(voce) {
  const numeri = Array.isArray(voce?.membri) ? voce.membri : [];
  return [...new Set(numeri.map(n => normalizzaNumero(n)).filter(Boolean))];
}

/**
 * Il nome che si mostra a un gruppo senza nome. Un gruppo puo' non averlo:
 * meglio "Gruppo · 4" che una riga vuota nell'elenco.
 */
export function nomeGruppoPredefinito(membri) {
  return game.i18n.format("CPRX.GruppoSenzaNome", { quanti: membri.length });
}

/* --- archivio sulla scheda ------------------------------------------- */

export function limiteFilo() {
  const valore = Number(game.settings.get(MODULO, "limiteFilo"));
  return Number.isFinite(valore) && valore > 0 ? valore : 300;
}

/*
 * L'archivio sta nel flag `posta`, **una voce per chiave**: `{ idVoce: voce }`.
 * Fino alla 0.19.2 era il flag `filo`, un elenco, e Foundry un elenco
 * cambiato lo rimanda tutto: ogni messaggio spediva a ogni client l'archivio
 * intero di due schede, novanta kilobyte l'una ad archivio pieno. Con una
 * chiave per voce un messaggio nuovo viaggia da solo, e togliere le voci piu'
 * vecchie e' una riga `-=` per voce. La lettura capisce tutte e due le
 * forme; la vecchia la converte `migraFilo()`, una volta per scheda.
 */

/** La chiave di una voce dentro `posta`: il suo `idVoce`, senza caratteri che Foundry legge come percorso. */
export function chiaveVoce(voce, ripiego = 0) {
  const id = String(voce?.idVoce ?? "").replace(/[^A-Za-z0-9_-]/g, "");
  return id || `v${Number(voce?.quando) || 0}_${ripiego}`;
}

/** L'archivio dai flag, dalla voce piu' vecchia. Legge la forma vecchia e la nuova, senza doppioni. */
export function vociFilo(flag) {
  const voci = new Map();
  const vecchio = Array.isArray(flag?.filo) ? flag.filo : [];
  vecchio.forEach((voce, i) => {
    if (voce && typeof voce === "object") voci.set(chiaveVoce(voce, i), voce);
  });
  const posta = flag?.posta;
  if (posta && typeof posta === "object" && !Array.isArray(posta)) {
    for (const [chiave, voce] of Object.entries(posta)) {
      if (voce && typeof voce === "object") voci.set(chiave, voce);
    }
  }
  return [...voci.values()].sort((a, b) => (Number(a.quando) || 0) - (Number(b.quando) || 0));
}

/** Da un elenco di voci al flag `posta`, tenendo le piu' recenti se c'e' un limite. */
export function postaDaVoci(voci, limite = 0) {
  const elenco = Array.isArray(voci) ? voci.filter(v => v && typeof v === "object") : [];
  const tenute = limite > 0 && elenco.length > limite ? elenco.slice(-limite) : elenco;
  const posta = {};
  tenute.forEach((voce, i) => { posta[chiaveVoce(voce, i)] = voce; });
  return posta;
}

/**
 * I cambiamenti da mandare a Foundry per aggiungere una voce a `posta`
 * togliendo le piu' vecchie oltre il limite. Torna `null` se non c'e' niente
 * da fare: la voce c'e' gia', o e' lei la piu' vecchia di troppo.
 */
export function cambiPerArchiviare(posta, voce, limite = 0) {
  const chiave = chiaveVoce(voce);
  const presenti = posta && typeof posta === "object" ? posta : {};
  if (presenti[chiave]) return null;
  const cambi = { [chiave]: voce };
  const tutte = [...Object.entries(presenti), [chiave, voce]]
    .sort(([, a], [, b]) => (Number(a?.quando) || 0) - (Number(b?.quando) || 0));
  if (limite > 0 && tutte.length > limite) {
    for (const [vecchia] of tutte.slice(0, tutte.length - limite)) {
      if (vecchia === chiave) return null;
      cambi[`-=${vecchia}`] = null;
    }
  }
  return cambi;
}

export function filo(attore) {
  return vociFilo({ filo: attore?.getFlag(MODULO, "filo"), posta: attore?.getFlag(MODULO, "posta") });
}

/**
 * Porta l'archivio della forma vecchia (il flag `filo`, un elenco) in quella
 * nuova. Un aggiornamento solo: la voce non resta mai in due posti, ne' in
 * nessuno. Lo fa il postino per tutte le schede all'avvio, e chiunque scriva
 * l'archivio di una scheda non ancora convertita.
 */
export function migraFilo(attore) {
  if (!attore?.isOwner || !Array.isArray(attore.getFlag(MODULO, "filo"))) return Promise.resolve(false);
  return inCoda(`filo:${attore.id}`, () => migraFiloOra(attore));
}

async function migraFiloOra(attore) {
  if (!Array.isArray(attore.getFlag(MODULO, "filo"))) return false;
  const posta = postaDaVoci(filo(attore), limiteFilo());
  const cambi = { [`flags.${MODULO}.-=filo`]: null };
  for (const chiave of Object.keys(attore.getFlag(MODULO, "posta") ?? {})) {
    if (!(chiave in posta)) cambi[`flags.${MODULO}.posta.-=${chiave}`] = null;
  }
  for (const [chiave, voce] of Object.entries(posta)) cambi[`flags.${MODULO}.posta.${chiave}`] = voce;
  await attore.update(cambi);
  return true;
}

/** Scrive una voce nell'archivio di un Agent. Serve possedere la scheda. */
async function archivia(attore, voce) {
  if (!attore?.isOwner) return false;
  return inCoda(`filo:${attore.id}`, async () => {
    await migraFiloOra(attore);
    const cambi = cambiPerArchiviare(attore.getFlag(MODULO, "posta"), voce, limiteFilo());
    if (!cambi) return true;
    const aggiornamento = {};
    for (const [chiave, valore] of Object.entries(cambi)) aggiornamento[`flags.${MODULO}.posta.${chiave}`] = valore;
    await attore.update(aggiornamento);
    return true;
  });
}

/**
 * Toglie dall'archivio le voci per cui `togli(voce)` dice si'. Sparisce solo
 * dalla propria scheda: la copia dell'altro resta.
 */
export function togliDalFilo(attore, togli) {
  if (!attore?.isOwner) return Promise.resolve(false);
  return inCoda(`filo:${attore.id}`, async () => {
    await migraFiloOra(attore);
    const cambi = {};
    for (const [chiave, voce] of Object.entries(attore.getFlag(MODULO, "posta") ?? {})) {
      if (togli(voce)) cambi[`flags.${MODULO}.posta.-=${chiave}`] = null;
    }
    if (Object.keys(cambi).length) await attore.update(cambi);
    return true;
  });
}

/* --- l'ufficio postale ----------------------------------------------- */

/**
 * Un GM solo fa il postino, sempre lo stesso: il primo collegato in ordine di
 * id. Se non ce n'e' nessuno la posta resta in giacenza e viene consegnata
 * quando ne arriva uno.
 */
export function sonoIlPostino() {
  const master = game.users.filter(u => u.active && u.isGM).sort((a, b) => a.id.localeCompare(b.id));
  return master[0]?.id === game.user.id;
}

/** Le buste che ha cancellato il postino, dopo averle consegnate. */
const CONSEGNATE = new Set();

/**
 * Una busta cancellata da qualcun altro prima che il postino la consegnasse.
 *
 * Succede con «Svuota chat» del master, con un modulo che pota la chat,
 * con una macro: tutte cose che non sanno niente delle buste. Prima quella
 * posta spariva — un messaggio, un bonifico gia' addebitato a chi lo
 * mandava. L'hook `deleteChatMessage` porta ancora il documento con i suoi
 * flag, quindi il postino la consegna lo stesso. Accredito ed effetto
 * guardano se sono gia' fatti, e `archivia()` non scrive due volte la
 * stessa voce: se la busta era gia' passata non cambia niente.
 */
export async function salvaBustaCancellata(messaggio) {
  const f = messaggio.flags?.[MODULO];
  if (!f?.tipo || !sonoIlPostino()) return false;
  if (CONSEGNATE.delete(messaggio.id)) return false;
  await inCoda("postino", async () => {
    if (f.accredito?.su) await applicaAccredito(f);
    if (f.applica?.su) await applicaRemoto(f);
    await consegna(messaggio);
  });
  return true;
}

export async function consegna(messaggio) {
  const f = messaggio.flags?.[MODULO];
  if (!f?.tipo) return;

  // Un post di Garden non ha un destinatario: va sulla bacheca del tavolo,
  // che e' un'impostazione di mondo e quindi la scrive solo il postino.
  if (f.tipo === TIPO.GARDEN && game.user.isGM) {
    await eseguiGarden({
      azione: "pubblica",
      id: f.idVoce,
      autore: f.daNome || f.da || "—",
      numero: f.da ?? "",
      testo: f.testo ?? "",
      quando: f.quando ?? adesso(),
      mondo: f.mondo ?? oraMondo()
    });
  }

  // Gli altri ordini sulla bacheca — commenti, cancellazioni, cuori —
  // viaggiano su una busta di servizio. Il numero e' quello di chi l'ha
  // mandata, e `master` vale solo se a scriverla e' stato un GM: dalla
  // busta di un giocatore non si cancella il post di un altro.
  if (game.user.isGM && (f.garden?.azione || f.gardenCuore?.id)) {
    const autore = messaggio.author ?? messaggio.user;
    const op = f.garden?.azione
      ? { ...f.garden }
      // Le buste di prima portavano solo «inverti il cuore».
      : {
        azione: "cuore", id: f.gardenCuore.id,
        acceso: !(gardenPatch().find(v => v.id === f.gardenCuore.id)?.cuori ?? [])
          .includes(f.gardenCuore.numero)
      };
    await eseguiGarden({ ...op, numero: f.da ?? op.numero, master: !!op.master && !!autore?.isGM });
  }

  if (f.tipo === TIPO.ROACH && game.user.isGM) await depositaRoach(f);

  if (TIPI_DA_ARCHIVIARE.has(f.tipo)) {
    const voce = { ...f };
    delete voce.applica;
    delete voce.accredito;
    // Una sfida archiviata ricorda se l'ha scritta davvero chi la firma: e'
    // quello che `esitoAutentico()` controlla prima di bruciare un Agent.
    // Il valore lo mette il postino, mai la busta.
    delete voce.autentica;
    if (f.tipo === TIPO.SFIDA) voce.autentica = scrittaDa(messaggio, f.daAttore);

    // In un gruppo i capi sono piu' di due: `aAttori` porta tutti gli altri
    // destinatari, e la copia va scritta sulla scheda di ognuno.
    const coinvolti = [f.daAttore, f.aAttore, ...(Array.isArray(f.aAttori) ? f.aAttori : [])];
    for (const id of new Set(coinvolti.filter(Boolean))) {
      const attore = game.actors.get(id);
      if (attore) await archivia(attore, voce);
    }

    // I capi senza scheda: i PNG del master. Il loro archivio e'
    // un'impostazione di mondo, quindi lo scrive solo il postino — che e'
    // un GM, l'unico che possa scriverci. La copia va nell'archivio di ogni
    // PNG che la voce tocca, e solo in quello: due PNG non si leggono la
    // posta a vicenda.
    if ((f.aMaster || f.daMaster) && game.user.isGM) {
      const limite = limiteFilo();
      await modificaDatiMaster((dati) => {
        let cambiato = false;
        dati.identita = dati.identita.map((master) => {
          if (!voceDiIdentita(voce, master)) return master;
          if (master.filo.some(v => v.idVoce === voce.idVoce)) return master;
          const filoNuovo = [...master.filo, voce].sort((a, b) => a.quando - b.quando);
          cambiato = true;
          return pulisciIdentita({
            ...master, filo: filoNuovo.length > limite ? filoNuovo.slice(-limite) : filoNuovo
          });
        });
        return cambiato ? undefined : NON_SCRIVERE;
      });
    }
  }

  // Una busta salvata dopo che qualcuno l'aveva gia' cancellata (vedi
  // `salvaBustaCancellata()`) non c'e' piu' da cancellare.
  if (!game.messages.has(messaggio.id)) return;
  CONSEGNATE.add(messaggio.id);
  try {
    await messaggio.delete();
  } catch (errore) {
    CONSEGNATE.delete(messaggio.id);
    console.warn("cprx-agent | busta non cancellabile:", errore);
  }
}

/**
 * L'accredito che viaggia sulla busta. Il controllo sul registro viene
 * **prima** dei soldi: la riga porta l'id della busta, quindi se c'e' gia'
 * l'accredito e' gia' stato fatto — da chi era eletto quando la busta e'
 * nata, o da un giro di arretrati precedente — e rifarlo vorrebbe dire
 * pagare due volte.
 */
export function applicaAccredito(f) {
  // In coda per beneficiario: l'eletto e il postino possono essere lo
  // stesso client, e due giri paralleli leggevano tutti e due un registro
  // senza la riga — l'accredito passava due volte.
  return inCoda(`accredito:${f?.accredito?.su ?? ""}`, () => applicaAccreditoOra(f));
}

async function applicaAccreditoOra(f) {
  const beneficiario = game.actors.get(f?.accredito?.su);
  if (!beneficiario?.isOwner) return false;
  // Un accredito porta soldi, non li toglie. La busta la puo' scrivere
  // chiunque con una macro, e con un importo negativo il client eletto
  // svuotava il conto di un altro: chi paga si addebita da solo, prima.
  const importo = Number(f.accredito.importo);
  if (!Number.isFinite(importo) || importo <= 0) return false;
  if (movimenti(beneficiario).some(v => v.id === f.idVoce)) return true;

  try {
    if (!(await accredita(beneficiario, f.accredito.importo, f.accredito.causale ?? ""))) {
      console.warn("cprx-agent | accredito non scrivibile su", beneficiario.name);
      return false;
    }
    await segnaMovimento(beneficiario, {
      id: f.idVoce,
      quando: f.quando ?? adesso(),
      mondo: f.mondo ?? oraMondo(),
      importo: f.accredito.importo,
      causale: f.accredito.causale ?? "",
      controparte: f.accredito.controparte ?? ""
    });
    return true;
  } catch (errore) {
    console.error("cprx-agent | accredito fallito:", errore);
    return false;
  }
}

/**
 * Un flag (ed eventualmente il suo effetto) da scrivere su una scheda che il
 * mittente non possiede: un consulto MedScan comprato per un altro, per dire.
 * Rifarla e' innocuo — il flag prende lo stesso valore e `accendiEffetto()`
 * sostituisce quello che trova — ma se il valore c'e' gia' non si tocca
 * niente, cosi' un effetto gia' acceso non riparte da capo.
 */
export async function applicaRemoto(f) {
  const bersaglio = game.actors.get(f?.applica?.su);
  if (!bersaglio?.isOwner) return false;
  const ammesso = remotoAmmesso(f.applica);
  if (!ammesso) return false;
  try {
    const attuale = bersaglio.getFlag(MODULO, f.applica.flag);
    if (foundry.utils.objectsEqual(attuale ?? {}, ammesso.valore)) return true;

    await bersaglio.setFlag(MODULO, f.applica.flag, ammesso.valore);
    await accendiEffetto(bersaglio, f.applica.flag, ammesso.effetto);
    return true;
  } catch (errore) {
    console.error("cprx-agent | conseguenza non applicabile:", errore);
    return false;
  }
}

/**
 * Le sole conseguenze che una busta puo' scrivere sulla scheda di un altro.
 * Oggi e' una: il consulto MedScan comprato per qualcun altro.
 *
 * Prima `applica` scriveva qualunque flag con qualunque valore, e accendeva
 * un effetto coi `changes` che portava la busta: una macro bastava a
 * cancellare il filo di un altro o a mettergli un -10 sulla scheda. Adesso
 * il nome del flag e' in un elenco chiuso, e flag ed effetto si ricostruiscono
 * qui dal livello — della busta si legge solo quale livello e fino a quando.
 */
function remotoAmmesso(applica) {
  if (applica?.flag !== "medscan") return null;
  const livello = applica.valore?.livello;
  const def = MEDSCAN_LIVELLI[livello];
  if (!def) return null;
  const ora = game.time?.worldTime ?? 0;
  const fino = Math.min(Number(applica.valore.fino) || 0, ora + def.ore * 3600);
  return {
    valore: { livello, fino, per: String(applica.valore.per ?? ""), gratis: !!applica.valore.gratis },
    effetto: {
      descrizione: game.i18n.localize(def.etichetta),
      secondi: def.ore * 3600,
      modifiche: def.modifiche
    }
  };
}

/** La busta l'ha scritta davvero un proprietario di quell'attore? */
function scrittaDa(messaggio, idAttore) {
  const autore = messaggio?.author ?? messaggio?.user;
  const attore = game.actors.get(idAttore);
  return !!(autore && attore?.testUserPermission(autore, "OWNER"));
}

/**
 * Un esito di duello brucia un Agent, quindi si controlla che il duello ci
 * sia stato. L'esito lo manda lo sfidato, che lo tira: deve averlo scritto
 * un suo proprietario. Se ha perso lui, lo dice lui e basta. Se ha perso lo
 * sfidante, serve la sua sfida **classificata** a quello sfidato, scritta
 * da un suo proprietario — ancora in giro come busta, o archiviata dal
 * postino col segno `autentica`.
 *
 * Senza questo controllo bastava una macro con `perdente: <id>` per
 * bruciare l'Agent di chiunque.
 */
export function esitoAutentico(messaggio, f) {
  if (!f?.perdente || !scrittaDa(messaggio, f.daAttore)) return false;
  if (f.perdente === f.daAttore) return true;
  if (f.perdente !== f.aAttore || !f.idSfida) return false;

  const giusta = (v) => v?.tipo === TIPO.SFIDA && v.idSfida === f.idSfida
    && v.modo === "classificata" && v.daAttore === f.perdente && v.aAttore === f.daAttore;
  for (const m of game.messages) {
    if (giusta(m.flags?.[MODULO]) && scrittaDa(m, f.perdente)) return true;
  }
  return filo(game.actors.get(f.perdente)).some(v => giusta(v) && v.autentica === true);
}

/**
 * Le buste rimaste in giacenza mentre non c'era nessun GM collegato.
 *
 * Accrediti ed effetti li applica chi e' eletto **quando la busta nasce**. Se
 * in quel momento non c'era nessuno — nessun GM e nessun proprietario del
 * beneficiario — la busta resta qui con la conseguenza addosso, e il mittente
 * ha gia' pagato. `consegna()` la toglie dalla copia archiviata, quindi va
 * applicata adesso o non lo sara' mai: i soldi sparivano cosi'.
 */
export async function consegnaArretrati() {
  if (!sonoIlPostino()) return 0;

  // Nella stessa coda delle buste nuove: un GM che si collega mentre ne
  // arriva una non deve consegnarla due volte in parallelo.
  const giacenza = game.messages.filter(m => m.flags?.[MODULO]?.tipo);
  for (const messaggio of giacenza) {
    await inCoda("postino", async () => {
      if (!game.messages.has(messaggio.id)) return;
      const f = messaggio.flags[MODULO];
      if (f.accredito?.su) await applicaAccredito(f);
      if (f.applica?.su) await applicaRemoto(f);
      await consegna(messaggio);
    });
  }

  if (giacenza.length) console.log(`cprx-agent | consegnate ${giacenza.length} buste`);
  return giacenza.length;
}

/* --- invio e lettura ------------------------------------------------- */

export async function invia(dati) {
  const daAttore = dati.daAttore ?? null;
  const aAttore = dati.aAttore ?? null;
  const aAttori = (Array.isArray(dati.aAttori) ? dati.aAttori : []).filter(Boolean);

  const carico = {
    ...dati,
    idVoce: foundry.utils.randomID(),
    daAttore: daAttore?.id ?? null,
    aAttore: aAttore?.id ?? null,
    aAttori: aAttori.map(a => a.id),
    daNome: dati.daNome ?? daAttore?.name ?? (dati.daMaster ? (identitaPerNumero(dati.da)?.nome ?? "") : ""),
    aNome: dati.aNome ?? aAttore?.name ?? (dati.aMaster ? (identitaPerNumero(dati.a)?.nome ?? "") : ""),
    // In un gruppo il numero non si copre: entrarci vuol dire mostrarlo a
    // tutti quelli che ci sono dentro, e un `???` in mezzo a sei persone
    // non sarebbe copertura, sarebbe un buco nell'elenco dei membri.
    anonimo: dati.idGruppo ? false : (dati.anonimo ?? nascondoCon(daAttore, dati.a)),
    quando: adesso(), mondo: oraMondo()
  };

  // La classe sulla busta serve al foglio di stile: nasconde la riga in
  // chat senza aspettare l'hook, cosi' non lampeggia nemmeno per un frame.
  // Nell'intestazione il numero non ci va se e' coperto: la busta e'
  // nascosta e dura un istante, ma quell'istante arriva a tutti i client.
  return ChatMessage.create({
    speaker: { alias: carico.anonimo ? "AGENT" : `AGENT ${carico.da ?? ""}`.trim() },
    content: `<div class="cprx-busta">${cartaChat(carico)}</div>`,
    whisper: ascoltatori(daAttore, aAttore, ...aAttori),
    flags: { [MODULO]: carico }
  });
}

/**
 * Una riga dentro un gruppo: **una busta sola** per tutti i membri, e il
 * postino ne scrive una copia sulla scheda di ognuno.
 *
 * Chi manda non e' per forza un attore: dal numero libero del master il
 * mittente e' `daMaster`, e il numero del master fra i membri diventa
 * `aMaster` — cosi' il postino archivia anche nell'impostazione di mondo.
 *
 * Torna `false` (e avvisa) se non e' rimasto nessuno a cui consegnare.
 */
export async function spedisciAlGruppo({
  idGruppo, nomeGruppo = "", membri = [], testo, immagine = "",
  da, daAttore = null, daNome = "", daMaster = false
} = {}) {
  const numeri = [...new Set(membri.map(n => normalizzaNumero(n)).filter(Boolean))];
  const mio = normalizzaNumero(da);
  const destinatari = numeri.filter(n => n !== mio);

  if (!destinatari.length) {
    ui.notifications.warn(game.i18n.localize("CPRX.GruppoPochiMembri"));
    return false;
  }

  const delMaster = numeriMaster();
  const attori = [];
  const spenti = [];
  let aMaster = false;

  for (const numero of destinatari) {
    if (delMaster.has(numero)) { aMaster = true; continue; }
    const attore = attorePerNumero(numero);
    if (attore) attori.push(attore);
    else spenti.push(numero);
  }

  if (!attori.length && !aMaster) {
    ui.notifications.warn(game.i18n.format("CPRX.NumeroInesistente",
      { numero: spenti.join(", ") || "—" }));
    return false;
  }

  // Un numero spento non ferma il gruppo: gli altri il messaggio lo devono
  // ricevere lo stesso, e chi scrive deve sapere chi e' rimasto fuori.
  if (spenti.length) {
    ui.notifications.warn(game.i18n.format("CPRX.GruppoNumeriSpenti",
      { numeri: spenti.join(", ") }));
  }

  await invia({
    tipo: TIPO.SMS,
    testo,
    immagine,
    da: mio,
    a: null,
    idGruppo,
    nomeGruppo,
    membri: numeri,
    daAttore,
    daNome,
    daMaster,
    aAttore: null,
    aAttori: attori,
    aMaster
  });
  return true;
}

/**
 * Carta pubblica: quello che l'App fa al tavolo lo vedono tutti. Serve per le
 * azioni che hanno un effetto sulla scena, non per la corrispondenza privata.
 */
export async function annuncia(attore, icona, titolo, testo, tiri = []) {
  return ChatMessage.create({
    speaker: ChatMessage.getSpeaker({ actor: attore }),
    content: `<div class="cprx-carta">
      <header class="cprx-carta-testata">
        <i class="${icona}"></i>
        <span class="cprx-carta-titolo">${esc(titolo)}</span>
      </header>
      <p class="cprx-carta-testo">${esc(testo)}</p>
    </div>`,
    rolls: tiri
  });
}

/** Le buste ancora in giacenza che toccano questo Agent. */
export function giacenza(attore) {
  const id = attore?.id;
  if (!id) return [];

  const voci = [];
  for (const messaggio of game.messages) {
    const f = messaggio.flags?.[MODULO];
    if (!f?.tipo || !TIPI_DA_ARCHIVIARE.has(f.tipo)) continue;
    const altri = Array.isArray(f.aAttori) ? f.aAttori : [];
    if (f.daAttore !== id && f.aAttore !== id && !altri.includes(id)) continue;
    voci.push({ ...f, quando: f.quando ?? messaggio.timestamp });
  }
  return voci;
}

/**
 * Tutto il traffico che tocca questo Agent, dal piu' vecchio al piu' nuovo:
 * quello gia' archiviato sulla scheda piu' quello ancora in giacenza, senza
 * doppioni. Cosi' il giro funziona anche mentre nessun GM e' collegato.
 */
export function traffico(attore) {
  if (!attore) return [];

  const viste = new Set();
  const voci = [];

  for (const voce of [...filo(attore), ...giacenza(attore)]) {
    if (voce.idVoce) {
      if (viste.has(voce.idVoce)) continue;
      viste.add(voce.idVoce);
    }
    voci.push(voce);
  }

  return voci.sort((a, b) => a.quando - b.quando);
}

/**
 * I fili di questo Agent: uno per numero, piu' uno per ogni gruppo.
 *
 * La chiave e' il numero dell'altro capo, oppure `g:<id>` per un gruppo —
 * e' quella che finisce in `stato.conversazione` e nella mappa `letti`.
 */
export function conversazioni(attore) {
  const letti = attore.getFlag(MODULO, "letti") ?? {};
  const gruppi = new Map();

  for (const voce of traffico(attore)) {
    if (voce.tipo !== TIPO.SMS && voce.tipo !== TIPO.CHIAMATA) continue;

    const uscente = voce.daAttore === attore.id;
    const diGruppo = !!voce.idGruppo;
    const numero = diGruppo ? null : (uscente ? voce.a : voce.da);
    if (!diGruppo && !numero) continue;

    const chiave = diGruppo ? chiaveGruppo(voce.idGruppo) : numero;

    const gruppo = gruppi.get(chiave)
      ?? { chiave, numero, gruppo: diGruppo, idGruppo: voce.idGruppo ?? null,
           membri: [], nomeGruppo: "",
           voci: [], ultimo: 0, nonLetti: 0, presentazioni: 0, inChiaro: 0 };

    // L'elenco dei membri e il nome sono quelli dell'ultima voce arrivata:
    // chi entra o esce lo fa scrivendo una riga nuova con l'elenco cambiato.
    if (diGruppo) {
      const membri = membriDi(voce);
      if (membri.length) gruppo.membri = membri;
      if (voce.nomeGruppo) gruppo.nomeGruppo = voce.nomeGruppo;
    }

    // La copertura si conta qui, sulle voci grezze, prima che le chiamate si
    // accorpino: una chiamata e' fatta di piu' messaggi e gli ultimi sono
    // spesso miei, quindi la riga accorpata direbbe "in chiaro" anche quando
    // a chiamare era un numero coperto.
    // Un gruppo non si copre: chi ci scrive dentro mostra il numero a tutti
    // quelli che ci sono, e il conto della copertura qui non si fa nemmeno.
    if (!diGruppo && !uscente && vocePresenta(voce)) {
      gruppo.presentazioni += 1;
      if (!voce.anonimo) gruppo.inChiaro += 1;
    }

    // Una chiamata e' fatta di piu' messaggi (squillo, risposta, chiusura) ma
    // nel filo deve restare una riga sola, quella con lo stato piu' recente.
    const precedente = voce.tipo === TIPO.CHIAMATA
      ? gruppo.voci.findIndex(v => v.idChiamata === voce.idChiamata)
      : -1;

    if (precedente >= 0) {
      gruppo.voci[precedente] = { ...voce, uscente: gruppo.voci[precedente].uscente };
    } else {
      gruppo.voci.push({ ...voce, uscente });
      if (!uscente && voce.quando > (letti[chiave] ?? 0)) gruppo.nonLetti += 1;
    }

    gruppo.ultimo = Math.max(gruppo.ultimo, voce.quando);
    gruppi.set(chiave, gruppo);
  }

  for (const gruppo of gruppi.values()) {
    if (gruppo.gruppo) {
      gruppo.coperto = false;
      gruppo.nome = gruppo.nomeGruppo || nomeGruppoPredefinito(gruppo.membri);
      gruppo.etichettaNumero = "";
      continue;
    }

    // Coperto finche' nessuno si e' presentato in chiaro: le proprie risposte
    // non scoprono niente, una riga in chiaro dell'altro si'.
    gruppo.coperto = gruppo.presentazioni > 0 && gruppo.inChiaro === 0 && !vedoInChiaro();
    gruppo.nome = gruppo.coperto
      ? etichettaCoperta()
      : (nomePerNumero(attore, gruppo.numero) || gruppo.numero);
    // Coperto vuol dire coperto: il numero non si mostra da nessuna parte.
    gruppo.etichettaNumero = gruppo.coperto ? "" : gruppo.numero;
  }
  return [...gruppi.values()].sort((a, b) => b.ultimo - a.ultimo);
}

/**
 * I fili da mostrare in Messaggi: quelli con almeno un SMS, e senza le voci
 * delle chiamate.
 *
 * **`conversazioni()` continua a leggere anche le chiamate**, e non e' una
 * dimenticanza: e' li' che si conta la copertura, e uno squillo anonimo e'
 * una presentazione a tutti gli effetti (`vocePresenta()`). Togliere le
 * chiamate da quella funzione aprirebbe un filo coperto. Si filtra qui, dove
 * si mostra.
 */
export function conversazioniSms(attore) {
  return conversazioni(attore)
    .map(c => ({ ...c, voci: c.voci.filter(v => v.tipo === TIPO.SMS) }))
    .filter(c => c.voci.length > 0);
}

export function messaggiNonLetti(attore) {
  return conversazioniSms(attore).reduce((totale, c) => {
    const letti = attore.getFlag(MODULO, "letti") ?? {};
    const soglia = letti[c.chiave] ?? 0;
    return totale + c.voci.filter(v => !v.uscente && v.quando > soglia).length;
  }, 0);
}

/** `chiave` e' un numero, oppure `g:<id>` per un gruppo. */
/**
 * I segni di «gia' visto» — letti, mail aperte, chiamate perse guardate,
 * la striscia — sono di chi ha il telefono in mano. Il GM possiede ogni
 * scheda, e prima bastava che curiosasse nell'Agent di un giocatore per
 * spegnergli i pallini del non letto. Il GM li scrive solo sugli Agent che
 * nessun giocatore possiede: i suoi PNG con una scheda.
 */
export function segnoPerConto(attore) {
  return !!attore?.isOwner && !(game.user?.isGM && attore.hasPlayerOwner);
}

export async function segnaLetta(attore, chiave) {
  if (!segnoPerConto(attore)) return;
  const letti = { ...(attore.getFlag(MODULO, "letti") ?? {}) };
  letti[chiave] = adesso();
  await attore.setFlag(MODULO, "letti", letti);
}

/* --- la posta di ZPost: cosa e' gia' stato letto ---------------------- */

/**
 * Una mail si legge una alla volta, non per filo: la posta non ha fili, e
 * aprire la casella non vuol dire aver letto tutto quello che c'e' dentro.
 * Per questo il segno non sta in `letti` (una soglia per filo) ma in un
 * elenco di identificativi, `zpostLette`, potato a ogni scrittura su
 * quelli che l'archivio ha ancora: una mail caduta oltre `limiteFilo` non
 * ha bisogno di restare segnata.
 */
export function postaLette(attore) {
  return new Set(attore?.getFlag(MODULO, "zpostLette") ?? []);
}

/** Le mail in arrivo non ancora aperte, dalla piu' vecchia. */
export function postaNonLetta(attore) {
  if (!attore) return [];
  const lette = postaLette(attore);
  return traffico(attore).filter(v =>
    v.tipo === TIPO.EMAIL && v.daAttore !== attore.id && !lette.has(v.idVoce));
}

export async function segnaPostaLetta(attore, idVoce) {
  if (!segnoPerConto(attore) || !idVoce) return;
  const lette = postaLette(attore);
  if (lette.has(idVoce)) return;
  const vive = new Set(traffico(attore)
    .filter(v => v.tipo === TIPO.EMAIL)
    .map(v => v.idVoce));
  const resta = [...lette].filter(id => vive.has(id));
  resta.push(idVoce);
  await attore.setFlag(MODULO, "zpostLette", resta);
}

/** Toglie una mail sola dalla propria scheda: la copia dell'altro resta. */
export async function cancellaMail(attore, idVoce) {
  if (!attore?.isOwner || !idVoce) return;
  await togliDalFilo(attore, v => v.idVoce === idVoce);
}

/** «Re: » una volta sola, anche dopo dieci risposte. */
export function oggettoRisposta(oggetto) {
  const pulito = String(oggetto ?? "").replace(/^\s*((re|r|ri)\s*:\s*)+/i, "").trim();
  return pulito ? `Re: ${pulito}` : "";
}

/**
 * Lo stato della chiamata non e' scritto da nessuna parte: si ricava
 * dall'ultima catena di voci con lo stesso `idChiamata`. Cosi' uno squillo
 * senza risposta scade da solo, senza timer da fermare quando la finestra
 * si chiude.
 *
 * **I capi sono N.** Una chiamata di gruppo e' la stessa cosa con dentro
 * `membri` — gli stessi numeri che portano i messaggi di gruppo — e lo stato
 * di ognuno si legge dalle sue voci: chi ha risposto, chi ha rifiutato, chi
 * ha riagganciato. Chi non compare sta ancora squillando.
 *
 * La chiamata e' finita per me quando ho chiuso io, o quando non e' rimasto
 * nessun altro in linea.
 */
export function chiamataCorrente(attore) {
  return statoChiamata(traffico(attore), numeroDi(attore), {
    coperti: numeriCoperti(attore),
    // Un PNG del master non ha una scheda: quando chiama, sul display va
    // il nome che il master gli ha dato, non dieci cifre.
    nomeDi: (n) => nomePerNumero(attore, n) || attorePerNumero(n)?.name
      || identitaPerNumero(n)?.nome || n
  });
}

/**
 * La chiamata di un PNG del master. Stessa macchina di un Agent — le voci
 * sono le stesse, cambia solo da dove si leggono — e nessuna copertura: la
 * console vede i nomi, come per i messaggi.
 *
 * Senza `id` cerca su **tutti** i PNG, prima quello attivo: il fixer
 * squilla anche mentre il master sta scrivendo come la poliziotta, e la
 * striscia deve dire a chi stanno telefonando. La chiamata porta
 * `identita`, l'id del PNG che risponde.
 */
export function chiamataMaster(id = null) {
  const attiva = identitaMaster();
  const elenco = id
    ? [identitaMaster(id)]
    : [attiva, ...identitaMasterTutte().filter(i => i.id !== attiva.id)];
  for (const identita of elenco) {
    if (!identita.numero) continue;
    const c = statoChiamata(trafficoMaster(identita.id), identita.numero, {
      coperti: new Set(), copre: false,
      nomeDi: (n) => attorePerNumero(n)?.name || identitaPerNumero(n)?.nome || n
    });
    if (c) return { ...c, identita: identita.id, identitaNome: identita.nome || identita.numero };
  }
  return null;
}

/**
 * Il traffico di un PNG del master: il suo archivio nell'impostazione di
 * mondo piu' le buste ancora in giro che lo toccano, come `traffico()` per
 * un attore. Senza le buste uno squillo al master si vedrebbe solo dopo
 * che il postino l'ha archiviato — e dopo 45 secondi non squilla piu'.
 */
export function trafficoMaster(id = null) {
  const master = identitaMaster(id);
  if (!master.numero && !master.filo.length) return [];
  const viste = new Set();
  const voci = [];
  const inGiro = [];
  for (const messaggio of game.messages) {
    const f = messaggio.flags?.[MODULO];
    if (!f?.tipo || !TIPI_DA_ARCHIVIARE.has(f.tipo)) continue;
    if (!f.aMaster && !f.daMaster) continue;
    if (!voceDiIdentita(f, master)) continue;
    inGiro.push({ ...f, quando: f.quando ?? messaggio.timestamp });
  }
  for (const voce of [...master.filo, ...inGiro]) {
    if (voce.idVoce) {
      if (viste.has(voce.idVoce)) continue;
      viste.add(voce.idVoce);
    }
    voci.push(voce);
  }
  return voci.sort((a, b) => a.quando - b.quando);
}

/**
 * Quanto c'e' di nuovo per un PNG: messaggi non letti (per filo, con la
 * mappa `letti`) e mail non aperte. E' il pallino accanto al suo nome nella
 * console, e la somma su tutti e' il numero accanto alla voce Posta: un
 * giocatore che scrive al fixer mentre il master parla come la poliziotta
 * deve vedersi lo stesso.
 */
export function nuoviMaster(id = null) {
  const master = identitaMaster(id);
  const mio = master.numero;
  if (!mio) return { sms: 0, mail: 0, totale: 0 };
  const lette = new Set(master.mailLette);
  let sms = 0;
  let mail = 0;
  for (const v of trafficoMaster(master.id)) {
    if (normalizzaNumero(v.da) === mio) continue;
    if (v.tipo === TIPO.EMAIL) {
      if (!lette.has(v.idVoce)) mail += 1;
    } else if (v.tipo === TIPO.SMS) {
      const chiave = v.idGruppo ? chiaveGruppo(v.idGruppo) : normalizzaNumero(v.da);
      if ((v.quando ?? 0) > (master.letti[chiave] ?? 0)) sms += 1;
    }
  }
  return { sms, mail, totale: sms + mail };
}

/**
 * Lo stato di una chiamata letto da una lista di voci, dal punto di vista
 * del numero `mio`. Non sa di chi sia il telefono: `chiamataCorrente()` gli
 * passa un Agent, `chiamataMaster()` il numero libero.
 */
function statoChiamata(voci, mio, { coperti = new Set(), copre = true, nomeDi = (n) => n } = {}) {
  const chiamate = voci.filter(v => v.tipo === TIPO.CHIAMATA);
  if (!chiamate.length || !mio) return null;

  const idChiamata = chiamate[chiamate.length - 1].idChiamata;
  const eventi = chiamate.filter(v => v.idChiamata === idChiamata);
  const apertura = eventi[0];

  // I membri sono quelli dell'ultima voce che li porta: chi si aggiunge in
  // corsa manda una voce con l'elenco allargato.
  let membri = [];
  for (const v of eventi) {
    const elenco = membriDi(v);
    if (elenco.length) membri = elenco;
  }
  if (!membri.length) membri = [apertura.da, apertura.a].filter(Boolean);

  // `persa` la scrive chi annulla uno squillo a cui non ha risposto nessuno:
  // vale per tutta la chiamata, non per un capo solo.
  if (eventi.some(v => v.stato === "persa")) return null;

  const statoDi = (numero) => {
    const suoi = eventi.filter(v => normalizzaNumero(v.da) === numero);
    for (let i = suoi.length - 1; i >= 0; i -= 1) {
      if (["risposta", "rifiuto", "chiusa"].includes(suoi[i].stato)) return suoi[i].stato;
    }
    // Chi ha aperto la chiamata e' in linea dal primo squillo.
    return normalizzaNumero(apertura.da) === numero ? "risposta" : "squilla";
  };

  const mioStato = statoDi(mio);
  if (["rifiuto", "chiusa"].includes(mioStato)) return null;

  const altri = membri.filter(n => n !== mio).map(n => ({ numero: n, stato: statoDi(n) }));
  const inLinea = altri.filter(a => a.stato === "risposta");
  const squillano = altri.filter(a => a.stato === "squilla");

  // Nessuno in linea e nessuno che squilla piu': la chiamata e' finita.
  if (!inLinea.length && !squillano.length) return null;

  const risposta = eventi.find(v => v.stato === "risposta");
  const scaduta = !inLinea.length && adesso() - apertura.quando > DURATA_SQUILLO;
  if (scaduta) return null;
  if (risposta && adesso() - risposta.quando > DURATA_MASSIMA_CHIAMATA) return null;

  const uscente = normalizzaNumero(apertura.da) === mio;
  const inArrivo = !uscente && mioStato === "squilla";
  const gruppo = membri.length > 2;

  // Il capo di una chiamata a due: e' quello che finisce sul display.
  const numero = uscente ? (altri[0]?.numero ?? apertura.a) : apertura.da;

  // Coperta se squilla anonima, ma anche se sto richiamando un filo coperto:
  // il numero non lo conosco, e il display non deve insegnarmelo. In un
  // gruppo non si copre niente: entrarci vuol dire mostrarsi.
  const coperto = copre && !gruppo && !vedoInChiaro()
    && ((!uscente && !!apertura.anonimo) || coperti.has(numero));

  return {
    idChiamata,
    // «In linea» vuol dire che c'e' qualcun altro dall'altra parte: chi ha
    // chiamato e' in linea per definizione, ma finche' non risponde nessuno
    // la sua schermata deve dire «sto chiamando».
    stato: inLinea.length ? "risposta" : "squilla",
    connesso: inLinea.length > 0 && mioStato === "risposta",
    mioStato,
    inArrivo,
    uscente,
    gruppo,
    coperto,
    numero,
    membri,
    // Chi ha riagganciato sparisce dall'elenco: e' uscito dalla stanza, e
    // lasciarlo scritto farebbe sembrare che ci sia ancora.
    partecipanti: altri.filter(a => a.stato !== "chiusa" && a.stato !== "rifiuto").map(a => ({
      numero: a.numero,
      stato: a.stato,
      inLinea: a.stato === "risposta",
      squilla: a.stato === "squilla",
      nome: (!gruppo && coperto) ? etichettaCoperta() : nomeDi(a.numero),
      etichettaNumero: (!gruppo && coperto) ? "" : a.numero
    })),
    etichettaNumero: coperto ? "" : (gruppo ? "" : numero),
    // Il nome di una chiamata di gruppo conta chi c'e' adesso, non chi c'era
    // all'inizio: se due se ne vanno, «Gruppo · 5» sarebbe una bugia.
    nome: gruppo
      ? (apertura.nomeGruppo
          || nomeGruppoPredefinito([mio, ...inLinea.map(a => a.numero), ...squillano.map(a => a.numero)]))
      : (coperto ? etichettaCoperta() : (nomeDi(numero) || (uscente ? apertura.aNome : apertura.daNome))),
    idGruppo: apertura.idGruppo ?? null,
    nomeGruppo: apertura.nomeGruppo ?? "",
    daQuando: apertura.quando,
    rispostaQuando: risposta?.quando ?? null,
    scadeFra: inLinea.length ? 0 : Math.max(0, DURATA_SQUILLO - (adesso() - apertura.quando))
  };
}

/**
 * Manda una voce di chiamata a tutti i capi: una busta sola, come per i
 * messaggi di gruppo. Vale anche per la telefonata a due — li' `membri` ha
 * due numeri e cambia solo quello.
 */
export async function spedisciChiamata({
  idChiamata, stato, membri = [], da, daAttore = null, daNome = "", daMaster = false,
  idGruppo = null, nomeGruppo = "", durata = null, anonimo = undefined
} = {}) {
  const numeri = [...new Set(membri.map(n => normalizzaNumero(n)).filter(Boolean))];
  const mio = normalizzaNumero(da);
  const destinatari = numeri.filter(n => n !== mio);
  if (!destinatari.length) return false;

  const delMaster = numeriMaster();
  const attori = [];
  let aMaster = false;

  for (const numero of destinatari) {
    if (delMaster.has(numero)) { aMaster = true; continue; }
    const attore = attorePerNumero(numero);
    if (attore) attori.push(attore);
  }
  if (!attori.length && !aMaster) return false;

  const gruppo = numeri.length > 2;

  await invia({
    tipo: TIPO.CHIAMATA,
    stato,
    idChiamata,
    da: mio,
    // A due capi il destinatario resta scritto: e' quello che leggono le
    // viste vecchie e il registro di sistema.
    a: gruppo ? null : destinatari[0],
    membri: numeri,
    idGruppo,
    nomeGruppo,
    durata,
    daAttore,
    daNome,
    daMaster,
    aAttore: gruppo ? null : attori[0] ?? null,
    aAttori: gruppo ? attori : attori.slice(1),
    aMaster,
    // In un gruppo il numero non si copre, come per i messaggi.
    anonimo: gruppo ? false : anonimo
  });
  return true;
}

/** «mm:ss» da un istante in millisecondi veri: il cronometro di una telefonata. */
export function durataDa(da) {
  if (!da) return "00:00";
  const secondi = Math.max(0, Math.round((adesso() - da) / 1000));
  return `${String(Math.floor(secondi / 60)).padStart(2, "0")}:${String(secondi % 60).padStart(2, "0")}`;
}

/** Come si chiama, a schermo, l'esito di una telefonata. */
export const ESITO_CHIAMATA = {
  fatta: "CPRX.ChiamataFatta",
  ricevuta: "CPRX.ChiamataRicevuta",
  persa: "CPRX.ChiamataPersa"
};

/**
 * Lo storico delle chiamate, dalla piu' recente. Una telefonata e' fatta di
 * piu' voci con lo stesso `idChiamata`: qui diventano una riga sola, con
 * l'esito ricavato dalla catena — persa se non c'e' mai stata una risposta.
 *
 * Sta qui e non nei messaggi: su un telefono le chiamate stanno nel telefono.
 * La copertura la applica chi rende (`#coperto()`), come ovunque.
 */
export function chiamateRecenti(attore, quante = 40) {
  const righe = new Map();

  for (const voce of traffico(attore)) {
    if (voce.tipo !== TIPO.CHIAMATA) continue;
    const id = voce.idChiamata;
    if (!id) continue;

    const uscente = voce.daAttore === attore.id;
    const riga = righe.get(id) ?? {
      idChiamata: id,
      quando: voce.quando,
      mondo: voce.mondo,
      uscente,
      numero: uscente ? voce.a : voce.da,
      nome: uscente ? voce.aNome : voce.daNome,
      anonimo: !uscente && !!voce.anonimo,
      membri: [],
      nomeGruppo: voce.nomeGruppo ?? "",
      risposta: false
    };

    if (Array.isArray(voce.membri) && voce.membri.length) riga.membri = membriDi(voce);
    if (voce.nomeGruppo) riga.nomeGruppo = voce.nomeGruppo;
    if (voce.stato === "risposta") riga.risposta = true;
    if (voce.quando >= riga.quando) {
      riga.quando = voce.quando;
      riga.mondo = voce.mondo;
    }

    righe.set(id, riga);
  }

  return [...righe.values()]
    .sort((a, b) => b.quando - a.quando)
    .slice(0, quante)
    .map(r => ({
      ...r,
      gruppo: r.membri.length > 2,
      // Tre esiti, come su un telefono: fatta, ricevuta, persa.
      esito: r.uscente ? "fatta" : (r.risposta ? "ricevuta" : "persa")
    }));
}

/** Quante chiamate perse non ancora guardate: il pallino sull'icona Phone. */
export function chiamatePerse(attore) {
  const visto = Number(attore?.getFlag(MODULO, "chiamateViste")) || 0;
  return chiamateRecenti(attore)
    .filter(r => r.esito === "persa" && r.quando > visto)
    .length;
}

export function sfidaAperta(attore) {
  const sfide = traffico(attore).filter(v => v.tipo === TIPO.SFIDA);
  if (!sfide.length) return null;

  const eventi = sfide.filter(v => v.idSfida === sfide[sfide.length - 1].idSfida);
  if (eventi[eventi.length - 1].stato !== "invito") return null;

  const apertura = eventi[0];
  if (adesso() - apertura.quando > DURATA_INVITO) return null;

  return { ...apertura, inArrivo: apertura.aAttore === attore.id };
}

/* --- NCPD: lo schedario del GM ---------------------------------------- */

/**
 * Il casellario e' un'impostazione di mondo, non un compendio: ci scrive solo
 * il GM, lo legge chiunque abbia l'App. Chi non e' schedato non risulta —
 * l'App non inventa niente, e' il GM a decidere chi ci finisce dentro.
 */
export function schedario() {
  const dati = game.settings.get(MODULO, "ncpdSchedario");
  return Array.isArray(dati?.voci) ? dati.voci : [];
}

export async function scriviSchedario(voci) {
  return game.settings.set(MODULO, "ncpdSchedario", { voci });
}


/* --- la carta che finisce in chat ------------------------------------ */

export function cartaChat(f) {
  const T = (chiave, dati = {}) => game.i18n.format(chiave, dati);

  const testata = (icona, titolo, riga) => `
    <header class="cprx-carta-testata">
      <i class="${icona}"></i>
      <span class="cprx-carta-titolo">${esc(titolo)}</span>
      ${riga ? `<span class="cprx-carta-riga">${esc(riga)}</span>` : ""}
    </header>`;

  // Il mittente coperto resta coperto anche qui dentro: la busta e' nascosta
  // e viene cancellata, ma finche' esiste il suo contenuto sta sui client di
  // tutti, e scriverci il numero sarebbe stato darlo via.
  const mittente = f.anonimo ? T("CPRX.Sconosciuto") : (f.daNome || f.da);
  // In un gruppo il capo dall'altra parte non e' un numero ma un elenco: la
  // scia dice il nome del gruppo e quanti sono.
  const capo = f.idGruppo
    ? `${f.nomeGruppo || T("CPRX.GruppoTitolo")} (${(f.membri ?? []).length})`
    : (f.a ?? T("CPRX.Servizio"));
  const scia = `${f.anonimo ? T("CPRX.Sconosciuto") : (f.da ?? "?")} → ${capo}`;

  switch (f.tipo) {
    case TIPO.SMS:
      return `<div class="cprx-carta cprx-carta--sms">
        ${testata(f.idGruppo ? "fa-solid fa-users" : "fa-solid fa-comment-sms", mittente, scia)}
        <p class="cprx-carta-testo">${esc(f.testo)}</p>
      </div>`;

    case TIPO.CHIAMATA: {
      const chiavi = {
        squilla: "CPRX.CartaChiamataSquilla",
        risposta: "CPRX.CartaChiamataRisposta",
        rifiuto: "CPRX.CartaChiamataRifiuto",
        chiusa: "CPRX.CartaChiamataChiusa",
        persa: "CPRX.CartaChiamataPersa"
      };
      const testo = T(chiavi[f.stato] ?? chiavi.squilla, {
        da: mittente, a: f.aNome || f.a, durata: f.durata ?? "—"
      });
      return `<div class="cprx-carta cprx-carta--chiamata">
        ${testata("fa-solid fa-phone", mittente, scia)}
        <p class="cprx-carta-testo">${esc(testo)}</p>
      </div>`;
    }

    case TIPO.EMAIL:
      return `<div class="cprx-carta cprx-carta--email">
        ${testata("fa-solid fa-envelope", mittente, scia)}
        <p class="cprx-carta-riga">${esc(f.oggetto || T("CPRX.ZpostSenzaOggetto"))}</p>
        <p class="cprx-carta-testo">${esc(f.testo)}</p>
      </div>`;

    case TIPO.GARDEN:
      return `<div class="cprx-carta cprx-carta--garden">
        ${testata("fa-solid fa-seedling", T("CPRX.AppGardenTitolo"), mittente)}
        <p class="cprx-carta-testo">${esc(f.testo)}</p>
      </div>`;

    case TIPO.SFIDA:
      return `<div class="cprx-carta cprx-carta--sfida">
        ${testata("fa-solid fa-gamepad", T("CPRX.CartaSfidaTitolo"), scia)}
        <p class="cprx-carta-testo">${esc(T(
          f.stato === "invito" ? "CPRX.CartaSfidaInvito" : "CPRX.CartaSfidaRifiuto",
          { da: mittente, a: f.aNome || f.a }))}</p>
      </div>`;

    case TIPO.ESITO:
      return `<div class="cprx-carta cprx-carta--esito">
        ${testata("fa-solid fa-gamepad", T("CPRX.CartaDuelloTitolo"), scia)}
        <p class="cprx-carta-testo">${esc(f.riassunto)}</p>
        ${f.conseguenza ? `<p class="cprx-carta-nota">${esc(f.conseguenza)}</p>` : ""}
      </div>`;

    case TIPO.SERVIZIO:
      return `<div class="cprx-carta cprx-carta--servizio">
        ${testata("fa-solid fa-tower-broadcast", f.titolo ?? T("CPRX.Servizio"), scia)}
        <p class="cprx-carta-testo">${esc(f.testo)}</p>
      </div>`;

    default:
      return `<div class="cprx-carta"><p class="cprx-carta-testo">${esc(f.testo ?? "")}</p></div>`;
  }
}

