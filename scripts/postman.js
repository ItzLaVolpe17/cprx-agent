/**
 * L'ufficio postale: chi consegna, la consegna, gli accrediti e gli
 * effetti che viaggiano sulla busta, la giacenza.
 * Fino alla 0.20 stava in rete.js.
 */

import {
  MODULO, TIPI_DA_ARCHIVIARE, TIPO, accredita, adesso, inCoda
} from "./common.js";
import {
  NON_SCRIVERE, modificaDatiMaster, pulisciIdentita, voceDiIdentita
} from "./npcs.js";
import {
  movimenti, segnaMovimento
} from "./bank.js";
import {
  oraMondo
} from "./clock.js";
import {
  archivia, filo, limiteFilo
} from "./archive.js";
import {
  accendiEffetto
} from "./effects.js";
import {
  MEDSCAN_LIVELLI
} from "./blackchrome.js";
import {
  depositaRoach
} from "./roach.js";
import {
  eseguiGarden, gardenPatch
} from "./garden.js";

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
