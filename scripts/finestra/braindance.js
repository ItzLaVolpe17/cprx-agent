/**
 * Braindance Player.
 *
 * Metodi della classe `Agent`: si montano sulla classe in
 * `finestra.js` con `mescola()`, quindi `this` e' la finestra come se
 * fossero scritti dentro. `azioni` sono i metodi statici (i gestori di
 * `data-action`), `metodi` quelli dell'istanza.
 */
import {
  APP_ACQUISTABILI, MODULO
} from "../comune.js";
import {
  numeroDi
} from "../rete.js";
import {
  annuncia
} from "../traffico.js";
import {
  statistica, tiroCpr
} from "../personaggio.js";
import {
  avanzaTempo
} from "../tempo.js";
import {
  BD_FILTRI, BD_GENERI, NOMI_RESISTERE, bdArchivio, genereBd, ondaBd,
  statoBraindance, vdBd
} from "../braindance.js";

export const metodi = {

  /* --- Braindance Player -------------------------------------------- */

  /**
   * Il riproduttore. La libreria e' l'archivio condiviso filtrato sul proprio
   * numero: gli shard che girano per la citta' (`a: "*"`) piu' quelli
   * arrivati a te. Nell'App non c'e' un tasto di scrittura, per la stessa
   * ragione per cui non ce n'e' uno nell'NCPD — cosa c'e' dentro una
   * registrazione non lo decide chi la guarda.
   *
   * I cinque filtri sensoriali stanno sul flag e non fanno di per se' niente:
   * finiscono scritti nella carta in chat, e a quel punto e' il tavolo a
   * decidere cosa vuol dire aver guardato un BD nero a sensi aperti. E' la
   * stessa scelta del tempo morto — etichette, non meccaniche.
   */
  _contestoBraindance() {
    const mio = numeroDi(this.attore);
    const stato = statoBraindance(this.attore);
    const libreria = bdArchivio(mio);

    // Lo shard scelto, con il ripiego sul primo della libreria: aprire il
    // riproduttore su un lettore vuoto quando hai quattro registrazioni in
    // tasca non dice niente a nessuno.
    const corrente = libreria.find(v => v.id === stato.shard) ?? libreria[0] ?? null;
    const genere = corrente ? genereBd(corrente) : null;

    const minuti = (v) => Math.max(1, Math.floor(Number(v?.durata) || 1));
    const durata = (v) => `${minuti(v)}:00`;

    return {
      vistaBraindance: true,
      bdVuota: libreria.length === 0,
      bdHaShard: !!corrente,
      bdPuoScrivere: this.puoScrivere,
      bdTitolo: corrente?.titolo ?? "",
      bdAutore: corrente?.autore ?? "",
      bdMeta: corrente?.meta ?? "",
      bdGenere: genere ? game.i18n.localize(BD_GENERI[genere].etichetta) : "",
      bdGenereChiave: genere,
      bdIllegale: genere === "illegale",
      bdDurata: corrente ? durata(corrente) : "0:00",
      bdOnda: corrente ? ondaBd(corrente.id) : [],
      bdVd: corrente ? vdBd(corrente) : 0,
      bdAvviso: corrente ? game.i18n.localize(BD_GENERI[genere].avviso) : "",
      bdVisto: !!corrente && stato.visti.includes(corrente.id),
      bdFiltri: BD_FILTRI.map(chiave => ({
        chiave,
        etichetta: game.i18n.localize(`CPRX.BdFiltro${chiave.charAt(0).toUpperCase()}${chiave.slice(1)}`),
        acceso: stato.filtri[chiave]
      })),
      bdLibreria: libreria.map(v => ({
        id: v.id,
        titolo: v.titolo || "—",
        autore: v.autore || "",
        meta: [game.i18n.localize(BD_GENERI[genereBd(v)].etichetta),
               `${minuti(v)}′`, v.meta].filter(Boolean).join(" · "),
        genere: genereBd(v),
        corrente: v.id === corrente?.id,
        visto: stato.visti.includes(v.id)
      }))
    };
  },
};

export const azioni = {

  /* --- Braindance Player -------------------------------------------- */

  async _onBdScegli(event, target) {
    if (!this.puoScrivere) return;
    const stato = statoBraindance(this.attore);
    await this.attore.setFlag(MODULO, "braindance", { ...stato, shard: target.dataset.id });
    this.render();
  },

  /**
   * Avanti e indietro nella libreria. Il riproduttore ha i tre tasti del
   * prototipo, ma qui non c'e' niente da mandare avanti dentro una
   * registrazione: quello che si cambia e' lo shard.
   */
  async _onBdSalta(event, target) {
    if (!this.puoScrivere) return;

    const libreria = bdArchivio(numeroDi(this.attore));
    if (!libreria.length) return;

    const stato = statoBraindance(this.attore);
    const dove = Math.max(0, libreria.findIndex(v => v.id === stato.shard));
    const passo = target.dataset.verso === "indietro" ? -1 : 1;
    const prossimo = libreria[(dove + passo + libreria.length) % libreria.length];

    await this.attore.setFlag(MODULO, "braindance", { ...stato, shard: prossimo.id });
    this.render();
  },

  async _onBdFiltro(event, target) {
    if (!this.puoScrivere) return;

    const chiave = target.dataset.filtro;
    if (!BD_FILTRI.includes(chiave)) return;

    const stato = statoBraindance(this.attore);
    await this.attore.setFlag(MODULO, "braindance", {
      ...stato,
      filtri: { ...stato.filtri, [chiave]: !stato.filtri[chiave] }
    });
    this.render();
  },

  /**
   * Riprodurre uno shard. Tre cose, in quest'ordine:
   *
   * 1. il tempo del mondo avanza della durata della registrazione, con la
   *    solita regola — solo se a premere e' un GM, come 4Tify e HusTool;
   * 2. se lo shard ha una soglia si tira **VOL + Resistere a Torture/Droghe**,
   *    che e' l'unica prova che il manuale mette davvero in mano a chi si
   *    infila in testa roba grezza;
   * 3. la carta in chat dice cosa hai visto e a quali sensi eri aperto.
   *
   * Il tiro non decide niente da solo: mette il totale accanto al VD e li
   * lascia al tavolo, esattamente come la controscansione di Sentinel.
   */
  async _onBdRiproduci() {
    if (!this.puoScrivere) return;

    const stato = statoBraindance(this.attore);
    const libreria = bdArchivio(numeroDi(this.attore));
    const shard = libreria.find(v => v.id === stato.shard) ?? libreria[0];
    if (!shard) return;

    const minuti = Math.max(1, Math.floor(Number(shard.durata) || 1));
    const avanzato = await avanzaTempo(minuti * 60);

    const accesi = BD_FILTRI.filter(c => stato.filtri[c])
      .map(c => game.i18n.localize(`CPRX.BdFiltro${c.charAt(0).toUpperCase()}${c.slice(1)}`));

    const righe = [
      shard.testo || game.i18n.localize("CPRX.BdSenzaTesto"),
      game.i18n.format("CPRX.BdSensi", {
        sensi: accesi.length ? accesi.join(", ") : game.i18n.localize("CPRX.BdNessunSenso")
      })
    ];

    const vd = vdBd(shard);
    if (vd > 0) {
      const abilita = (this.attore.items ?? []).find(i =>
        /skill/i.test(i.type ?? "") && NOMI_RESISTERE.test(i.name ?? ""));
      const livello = Number(abilita?.system?.level ?? 0) || 0;
      const base = statistica(this.attore, abilita?.system?.stat ?? "will");

      const tiro = await tiroCpr(base + livello);
      righe.push(game.i18n.format("CPRX.BdProva", {
        totale: tiro.totale, dado: tiro.dado, modificatore: tiro.modificatore, vd
      }));
      righe.push(game.i18n.localize(tiro.totale >= vd ? "CPRX.BdRetto" : "CPRX.BdCeduto"));
    }

    if (avanzato) righe.push(game.i18n.localize("CPRX.TempoAvanzato"));

    await this.attore.setFlag(MODULO, "braindance", {
      ...stato,
      shard: shard.id,
      visti: [...new Set([...stato.visti, shard.id])].slice(-100)
    });

    await annuncia(this.attore, APP_ACQUISTABILI.braindance.icona,
      `${APP_ACQUISTABILI.braindance.nome} · ${shard.titolo}`, righe.join(" "));

    this.render();
  },
};
