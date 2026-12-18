/**
 * Invio e lettura: spedire una busta, leggere il traffico, le
 * conversazioni e i non letti.
 * Fino alla 0.20 stava in rete.js.
 */

import {
  MODULO, TIPI_DA_ARCHIVIARE, TIPO, adesso, esc
} from "./common.js";
import {
  ascoltatori, attorePerNumero, nomePerNumero, normalizzaNumero
} from "./network.js";
import {
  identitaPerNumero, numeriMaster
} from "./npcs.js";
import {
  etichettaCoperta, nascondoCon, vedoInChiaro, vocePresenta
} from "./hiding.js";
import {
  oraMondo
} from "./clock.js";
import {
  chiaveGruppo, membriDi, nomeGruppoPredefinito
} from "./groups.js";
import {
  filo
} from "./archive.js";
import {
  cartaChat
} from "./cards.js";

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
