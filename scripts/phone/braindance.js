/**
 * Braindance Player.
 *
 * Metodi della classe `Agent`: si montano sulla classe in
 * `finestra.js` con `mescola()`, quindi `this` e' la finestra come se
 * fossero scritti dentro. `azioni` sono i metodi statici (i gestori di
 * `data-action`), `metodi` quelli dell'istanza.
 */
import {
  APP_PURCHASABLE, MODULE
} from "../common.js";
import {
  numberOf
} from "../network.js";
import {
  announce
} from "../traffic.js";
import {
  stat, rollCpr
} from "../character.js";
import {
  advanceTime
} from "../time.js";
import {
  BD_FILTERS, BD_GENRES, NAMES_RESIST, bdArchive, genreBd, waveBd,
  statusBraindance, dvBd
} from "../braindance.js";

export const methods = {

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
  _contextBraindance() {
    const mio = numberOf(this.actor);
    const status = statusBraindance(this.actor);
    const library = bdArchive(mio);

    // Lo shard scelto, con il ripiego sul primo della libreria: aprire il
    // riproduttore su un lettore vuoto quando hai quattro registrazioni in
    // tasca non dice niente a nessuno.
    const current = library.find(v => v.id === status.shard) ?? library[0] ?? null;
    const genre = current ? genreBd(current) : null;

    const minutes = (v) => Math.max(1, Math.floor(Number(v?.duration) || 1));
    const duration = (v) => `${minutes(v)}:00`;

    return {
      viewBraindance: true,
      bdEmpty: library.length === 0,
      bdHaShard: !!current,
      bdCanWrite: this.canWrite,
      bdTitle: current?.title ?? "",
      bdAuthor: current?.author ?? "",
      bdHalf: current?.meta ?? "",
      bdGenre: genre ? game.i18n.localize(BD_GENRES[genre].label) : "",
      bdGenreKey: genre,
      bdIllegal: genre === "illegal",
      bdDuration: current ? duration(current) : "0:00",
      bdWave: current ? waveBd(current.id) : [],
      bdDv: current ? dvBd(current) : 0,
      bdNotice: current ? game.i18n.localize(BD_GENRES[genre].notice) : "",
      bdSeen: !!current && status.seen.includes(current.id),
      bdFilters: BD_FILTERS.map(key => ({
        key,
        label: game.i18n.localize(`CPRX.BdFilter${key.charAt(0).toUpperCase()}${key.slice(1)}`),
        on: status.filters[key]
      })),
      bdLibrary: library.map(v => ({
        id: v.id,
        title: v.title || "—",
        author: v.author || "",
        meta: [game.i18n.localize(BD_GENRES[genreBd(v)].label),
               `${minutes(v)}′`, v.meta].filter(Boolean).join(" · "),
        genre: genreBd(v),
        current: v.id === current?.id,
        seen: status.seen.includes(v.id)
      }))
    };
  },
};

export const actions = {

  /* --- Braindance Player -------------------------------------------- */

  async _onBdChoose(event, target) {
    if (!this.canWrite) return;
    const status = statusBraindance(this.actor);
    await this.actor.setFlag(MODULE, "braindance", { ...status, shard: target.dataset.id });
    this.render();
  },

  /**
   * Avanti e indietro nella libreria. Il riproduttore ha i tre tasti del
   * prototipo, ma qui non c'e' niente da mandare avanti dentro una
   * registrazione: quello che si cambia e' lo shard.
   */
  async _onBdSkip(event, target) {
    if (!this.canWrite) return;

    const library = bdArchive(numberOf(this.actor));
    if (!library.length) return;

    const status = statusBraindance(this.actor);
    const where = Math.max(0, library.findIndex(v => v.id === status.shard));
    const step = target.dataset.toward === "back" ? -1 : 1;
    const next = library[(where + step + library.length) % library.length];

    await this.actor.setFlag(MODULE, "braindance", { ...status, shard: next.id });
    this.render();
  },

  async _onBdFilter(event, target) {
    if (!this.canWrite) return;

    const key = target.dataset.filter;
    if (!BD_FILTERS.includes(key)) return;

    const status = statusBraindance(this.actor);
    await this.actor.setFlag(MODULE, "braindance", {
      ...status,
      filters: { ...status.filters, [key]: !status.filters[key] }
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
  async _onBdPlay() {
    if (!this.canWrite) return;

    const status = statusBraindance(this.actor);
    const library = bdArchive(numberOf(this.actor));
    const shard = library.find(v => v.id === status.shard) ?? library[0];
    if (!shard) return;

    const minutes = Math.max(1, Math.floor(Number(shard.duration) || 1));
    const advanced = await advanceTime(minutes * 60);

    const accesi = BD_FILTERS.filter(c => status.filters[c])
      .map(c => game.i18n.localize(`CPRX.BdFilter${c.charAt(0).toUpperCase()}${c.slice(1)}`));

    const rows = [
      shard.text || game.i18n.localize("CPRX.BdWithoutText"),
      game.i18n.format("CPRX.BdSenses", {
        senses: accesi.length ? accesi.join(", ") : game.i18n.localize("CPRX.BdNoSense")
      })
    ];

    const vd = dvBd(shard);
    if (vd > 0) {
      const skill = (this.actor.items ?? []).find(i =>
        /skill/i.test(i.type ?? "") && NAMES_RESIST.test(i.name ?? ""));
      const level = Number(skill?.system?.level ?? 0) || 0;
      const base = stat(this.actor, skill?.system?.stat ?? "will");

      const roll = await rollCpr(base + level);
      rows.push(game.i18n.format("CPRX.BdTest", {
        total: roll.total, die: roll.die, modifier: roll.modifier, dv: vd
      }));
      rows.push(game.i18n.localize(roll.total >= vd ? "CPRX.BdHeldOut" : "CPRX.BdGaveIn"));
    }

    if (advanced) rows.push(game.i18n.localize("CPRX.TimeAdvanced"));

    await this.actor.setFlag(MODULE, "braindance", {
      ...status,
      shard: shard.id,
      seen: [...new Set([...status.seen, shard.id])].slice(-100)
    });

    await announce(this.actor, APP_PURCHASABLE.braindance.icon,
      `${APP_PURCHASABLE.braindance.name} · ${shard.title}`, rows.join(" "));

    this.render();
  },
};
