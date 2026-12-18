/**
 * Le chiamate: lo stato ricavato dalla catena, quelle dei PNG, i
 * recenti e le perse, e la sfida aperta dell'arena.
 * Fino alla 0.20 stava in rete.js.
 */

import {
  DURATA_INVITO, DURATA_MASSIMA_CHIAMATA, DURATA_SQUILLO, MODULO,
  TIPI_DA_ARCHIVIARE, TIPO, adesso
} from "./comune.js";
import {
  attorePerNumero, nomePerNumero, normalizzaNumero, numeroDi
} from "./rete.js";
import {
  identitaMaster, identitaMasterTutte, identitaPerNumero, numeriMaster,
  voceDiIdentita
} from "./png.js";
import {
  etichettaCoperta, numeriCoperti, vedoInChiaro
} from "./copertura.js";
import {
  chiaveGruppo, membriDi, nomeGruppoPredefinito
} from "./gruppi.js";
import {
  invia, traffico
} from "./traffico.js";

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
