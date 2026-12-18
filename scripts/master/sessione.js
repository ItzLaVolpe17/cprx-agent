/**
 * Il riepilogo della sessione.
 *
 * Metodi della classe `AgentMaster`: si montano sulla classe in
 * `master.js` con `mescola()`, quindi `this` e' la finestra come se
 * fossero scritti dentro. `azioni` sono i metodi statici (i gestori di
 * `data-action`), `metodi` quelli dell'istanza.
 */
import {
  APP, APP_ACQUISTABILI, TIPO, adesso, trovaEddies
} from "../comune.js";
import {
  elencoGiocatori, normalizzaNumero
} from "../rete.js";
import {
  identitaMasterTutte
} from "../png.js";
import {
  movimenti, richiesteAlMaster
} from "../banca.js";
import {
  iniziali
} from "../copertura.js";
import {
  oraMondo
} from "../ora.js";
import {
  filo
} from "../archivio.js";
import {
  identita
} from "../personaggio.js";
import {
  proposteQg
} from "../qg.js";
import {
  trovaReputazione
} from "../reputazione.js";
import {
  GIORNO, ORA, downtimeDi, formattaData, istante
} from "../tempo.js";
import {
  incarichiVoci
} from "../incarichi.js";
import {
  nuovaSessione, riassuntoSessione, sessioneCorrente
} from "../sessione.js";
import {
  gardenPatch
} from "../garden.js";
import {
  AgentMaster, durataSessione, testoSessione
} from "../master.js";

export const metodi = {

  /**
   * Gli effetti accesi sui personaggi del tavolo, e il tasto per spegnerli.
   *
   * Serve perche' nessuno di questi scade da solo in modo affidabile: il
   * consulto MedScan muore quando l'orologio del mondo passa la sua ora, e
   * se il tavolo non fa avanzare il tempo non ci arriva mai; la marcatura
   * 4Tify resta finche' non si spende il dado; la citta' di Ziggurat non
   * scade affatto. Senza questa scheda l'unico modo era la console.
   *
   * Gira su **tutti** gli attori, non sulla rubrica del tavolo: un effetto
   * si accende dall'App e non chiede il permesso a nessun elenco, quindi
   * puo' benissimo stare su un attore che in rubrica non c'e' — un NPC, un
   * personaggio appena creato, uno tolto dall'elenco dopo. Legarlo alla
   * rubrica voleva dire non poterlo piu' spegnere, che e' esattamente cio'
   * che questa scheda esiste per evitare. La rubrica decide solo l'ordine,
   * cosi' i personaggi del tavolo restano in cima.
   */
  /**
   * Il riepilogo della sessione: cosa e' successo al tavolo da quando e'
   * cominciata. Le cifre vengono da `riassuntoSessione()`, che legge i
   * registri che ci sono gia'; qui si mettono insieme le righe, i PNG e le
   * cose rimaste da sistemare — ognuna col tasto che porta alla sua scheda.
   */
  _contestoSessione() {
    const sessione = sessioneCorrente();
    if (!sessione) return { vistaMasterSessione: true, senzaSessione: true };

    const inizio = sessione.inizio;
    const segno = (n) => (n > 0 ? `+${n}` : String(n));
    const persone = elencoGiocatori().map(attore => {
      const r = riassuntoSessione({
        id: attore.id,
        banca: movimenti(attore),
        filo: filo(attore),
        eddies: { inizio: sessione.eddies?.[attore.id], ora: trovaEddies(attore).valore },
        rep: { inizio: sessione.rep?.[attore.id], ora: trovaReputazione(attore).valore }
      }, inizio);
      return {
        id: attore.id,
        nome: identita(attore).handle,
        iniziale: iniziali(identita(attore).handle),
        aperta: this.stato.contiAperti?.has(`s-${attore.id}`) ?? false,
        attivo: r.attivo,
        // Zero non si scrive: «0 eb» accanto a chi ha solo mandato messaggi
        // sembra un conto, ed e' rumore.
        deltaEddies: r.deltaEddies ? segno(r.deltaEddies) : null,
        eddiesSu: r.deltaEddies > 0,
        eddiesGiu: r.deltaEddies < 0,
        deltaRep: r.deltaRep ? segno(r.deltaRep) : null,
        entrate: r.entrate,
        uscite: r.uscite,
        movimenti: r.movimenti.slice(-8).map(m => ({
          importo: segno(m.importo), entrata: m.importo > 0,
          causale: m.causale || m.controparte || "—"
        })),
        altriMovimenti: Math.max(0, r.movimenti.length - 8),
        sms: r.sms, mail: r.mail, chiamate: r.chiamate,
        _riassunto: r
      };
    });

    // La posta arrivata ai PNG: e' la corrispondenza a cui il master deve
    // ancora pensare, e senza questa riga starebbe solo nella scheda Posta.
    const png = identitaMasterTutte().map(i => {
      const arrivate = (Array.isArray(i.filo) ? i.filo : []).filter(v =>
        Number.isFinite(v.quando) && v.quando >= inizio
        && normalizzaNumero(v.da) !== normalizzaNumero(i.numero)
        && (v.tipo === TIPO.SMS || v.tipo === TIPO.EMAIL || v.tipo === TIPO.CHIAMATA));
      return {
        nome: i.nome || i.numero,
        messaggi: arrivate.filter(v => v.tipo === TIPO.SMS).length,
        mail: arrivate.filter(v => v.tipo === TIPO.EMAIL).length,
        chiamate: new Set(arrivate.filter(v => v.tipo === TIPO.CHIAMATA).map(v => v.idChiamata)).size
      };
    }).filter(p => p.messaggi + p.mail + p.chiamate > 0);

    // Quello che resta aperto, di qualunque sessione: e' la lista di cosa
    // fare prima di chiudere la serata.
    let dichiarazioni = 0;
    for (const attore of game.actors) {
      dichiarazioni += downtimeDi(attore).filter(v => v.stato !== "chiuso").length;
    }
    // I guai di HusTool si contano a parte: non sono effetti scaduti, sono
    // una tabella degli incontri da tirare.
    const statiAperti = this._contestoStati().righe.flatMap(r => r.stati);
    const scaduti = statiAperti.filter(s => s.scaduto && s.flag !== "hustool").length;
    const guai = statiAperti.filter(s => s.flag === "hustool").length;
    const daFare = [
      { scheda: "banca", icona: APP.banca.icona, conto: richiesteAlMaster().length, chiave: "CPRX.SessioneRichieste" },
      { scheda: "qg", icona: APP.qg.icona, conto: proposteQg().length, chiave: "CPRX.SessioneProposte" },
      { scheda: "tempo", icona: APP.calendario.icona, conto: dichiarazioni, chiave: "CPRX.SessioneDowntime" },
      { scheda: "stati", icona: "fa-solid fa-wand-magic-sparkles", conto: scaduti, chiave: "CPRX.SessioneScaduti" },
      { scheda: "stati", icona: APP_ACQUISTABILI.hustool.icona, conto: guai, chiave: "CPRX.SessioneGuai" }
    ].filter(v => v.conto > 0)
      .map(v => ({ ...v, testo: game.i18n.format(v.chiave, { n: v.conto }) }));

    const secondi = Math.max(0, oraMondo() - (Number(sessione.mondo) || 0));
    const giorni = Math.floor(secondi / GIORNO);
    const nuoviIncarichi = incarichiVoci().filter(v => (v.creato ?? 0) >= inizio).length;
    const post = gardenPatch().filter(v => (v.quando ?? 0) >= inizio).length;

    const contesto = {
      vistaMasterSessione: true,
      inizio: new Date(inizio).toLocaleString(game.i18n.lang,
        { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }),
      durata: durataSessione(adesso() - inizio),
      giocoDa: formattaData(istante(Number(sessione.mondo) || 0), { day: "numeric", month: "short", year: "numeric" }),
      giocoA: formattaData(istante(), { day: "numeric", month: "short", year: "numeric" }),
      tempoPassato: giorni > 0
        ? game.i18n.format("CPRX.SessioneGiorni", { n: giorni })
        : game.i18n.format("CPRX.SessioneOre", { n: Math.floor(secondi / ORA) }),
      persone: persone.map(({ _riassunto, ...resto }) => resto),
      attivi: persone.filter(p => p.attivo).length,
      png, haPng: png.length > 0,
      daFare, haDaFare: daFare.length > 0,
      nuoviIncarichi, post
    };
    this._testoSessione = testoSessione(contesto, persone);
    return contesto;
  },
};

export const azioni = {

  /** Comincia una sessione nuova adesso, dopo una conferma. */
  async _onSessioneNuova() {
    const ok = await AgentMaster._chiediConferma(
      game.i18n.localize("CPRX.SessioneNuova"), game.i18n.localize("CPRX.SessioneNuovaConferma"));
    if (!ok) return;
    await nuovaSessione();
    this.render();
  },

  /** Il riepilogo in testo semplice, per gli appunti del master. */
  async _onSessioneCopia() {
    const testo = this._testoSessione ?? "";
    if (!testo) return;
    try {
      if (game.clipboard?.copyPlainText) await game.clipboard.copyPlainText(testo);
      else await navigator.clipboard.writeText(testo);
      ui.notifications.info(game.i18n.localize("CPRX.SessioneCopiato"));
    } catch (errore) {
      console.warn("cprx-agent | appunti non raggiungibili:", errore);
      ui.notifications.warn(game.i18n.localize("CPRX.SessioneNonCopiato"));
    }
  },
};
