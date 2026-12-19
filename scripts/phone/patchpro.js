/**
 * Ziggurat Patch Pro.
 *
 * Metodi della classe `Agent`: si montano sulla classe in
 * `finestra.js` con `mescola()`, quindi `this` e' la finestra come se
 * fossero scritti dentro. `azioni` sono i metodi statici (i gestori di
 * `data-action`), `metodi` quelli dell'istanza.
 */
import {
  MODULE, TYPE, now
} from "../common.js";
import {
  assignNumber, numberOf
} from "../network.js";
import {
  initials
} from "../hiding.js";
import {
  labelWhen, dayOf, moment, todayGame, timeWorld
} from "../clock.js";
import {
  send
} from "../traffic.js";
import {
  identity
} from "../character.js";
import {
  GARDEN_CHARS, PATCHPRO_SHEETS, draftsPatch, gardenPatch, handleSocial,
  tintAvatar
} from "../garden.js";

export const methods = {

  /**
   * Ziggurat Patch Pro: lo studio dietro la Patch. Non tiene un secondo
   * archivio — bozze a parte, tutto quello che mostra lo legge da Garden.
   * Gli iscritti del prototipo non ci sono: al loro posto ci sono i post e
   * i cuori veri, che sono numeri che al tavolo esistono.
   */
  _contextPatchpro() {
    const sheet = PATCHPRO_SHEETS.includes(this.status.patchSheet)
      ? this.status.patchSheet
      : "drafts";

    const mio = numberOf(this.actor);
    const mine = gardenPatch().filter(v => !!mio && v.number === mio);
    const drafts = draftsPatch(this.actor);

    const when = (entry) => labelWhen(entry);
    const heartsOf = (v) => (Array.isArray(v.hearts) ? v.hearts.length : 0);
    // Le risposte che contano sono quelle degli altri: rispondersi da soli
    // non e' pubblico.
    const repliesOf = (v) => (Array.isArray(v.comments) ? v.comments : [])
      .filter(c => c.number !== mio);
    const coinvolgimento = (v) => heartsOf(v) + repliesOf(v).length;

    const heartsTotals = mine.reduce((sum, v) => sum + heartsOf(v), 0);
    const repliesTotals = mine.reduce((sum, v) => sum + repliesOf(v).length, 0);
    const media = mine.length ? (heartsTotals + repliesTotals) / mine.length : 0;

    // Sette giorni, due serie vere: i post che hai pubblicato e le risposte
    // che ti sono arrivate. La colonna piu' alta fa da scala: con due post
    // la prima riempirebbe il grafico e sembrerebbe un record.
    const day = 86400000;
    const today = todayGame();
    const inside = (entry, start) => {
      const ms = moment(entry);
      return ms !== null && ms >= start && ms < start + day;
    };
    const allReplies = mine.flatMap(v => repliesOf(v).map(c => ({ ...c, post: v })));
    const week = Array.from({ length: 7 }, (_, i) => {
      const start = today - (6 - i) * day;
      return {
        label: dayOf(start, { weekday: "narrow" }).toUpperCase(),
        today: i === 6,
        post: mine.filter(v => inside(v, start)).length,
        replies: allReplies.filter(c => inside(c, start)).length
      };
    });
    const max = Math.max(1, ...week.map(g => g.post + g.replies));

    const preview = (text, n = 90) => {
      const t = String(text ?? "");
      return t.length > n ? `${t.slice(0, n - 1)}…` : t;
    };
    const published = (v) => ({
      id: v.id,
      text: v.text ?? "",
      when: when(v),
      hearts: heartsOf(v),
      replies: repliesOf(v).length
    });

    const ranking = [...mine].sort((a, b) => coinvolgimento(b) - coinvolgimento(a)).slice(0, 10);
    const best = Math.max(1, ...ranking.map(coinvolgimento));

    const lists = {
      drafts: [...drafts].reverse().map(v => ({
        id: v.id,
        text: v.text ?? "",
        when: when(v),
        chars: String(v.text ?? "").length,
        open: this.status.patchDraft === v.id
      })),
      published: [...mine].reverse().map(published),
      top: ranking.map((v, i) => ({
        ...published(v),
        spot: i + 1,
        text: preview(v.text),
        points: coinvolgimento(v),
        pct: Math.round(coinvolgimento(v) / best * 100)
      })),
      replies: [...allReplies]
        .sort((a, b) => (moment(b) ?? b.when ?? 0) - (moment(a) ?? a.when ?? 0))
        .slice(0, 30)
        .map(c => ({
          id: c.post.id,
          author: c.author || "—",
          handle: handleSocial(c.author),
          initial: initials(c.author || "—"),
          tint: tintAvatar(c.author),
          text: c.text ?? "",
          when: when(c),
          onPost: preview(c.post.text, 50)
        }))
    };

    // L'editor: vuoto per una bozza nuova, pieno se ne stai riprendendo una.
    const inEdit = drafts.find(v => v.id === this.status.patchDraft) ?? null;
    const io = identity(this.actor).handle;

    return {
      viewPatchpro: true,
      patchSheet: sheet,
      patchSheets: PATCHPRO_SHEETS.map(key => ({
        key,
        label: game.i18n.localize(`CPRX.Patch${key.charAt(0).toUpperCase()}${key.slice(1)}`),
        count: { drafts: drafts.length, published: mine.length, top: 0, replies: repliesTotals }[key] || "",
        active: key === sheet
      })),
      patchMe: { name: io, handle: handleSocial(io), initial: initials(io), tint: tintAvatar(io) },
      patchNumbers: [
        { value: mine.length, label: game.i18n.localize("CPRX.PatchKpiPost"), icon: "fa-solid fa-feather-pointed" },
        { value: heartsTotals, label: game.i18n.localize("CPRX.PatchKpiHearts"), icon: "fa-solid fa-heart" },
        { value: repliesTotals, label: game.i18n.localize("CPRX.PatchKpiReplies"), icon: "fa-solid fa-comment" },
        { value: media.toFixed(1), label: game.i18n.localize("CPRX.PatchKpiAverage"), icon: "fa-solid fa-chart-line" }
      ],
      patchWeek: week.map(g => ({
        ...g,
        // 85 e non 100: sopra la barra piu' alta ci sta la sua cifra.
        heightPost: Math.round((g.post / max) * 85),
        heightReplies: Math.round((g.replies / max) * 85),
        total: g.post + g.replies
      })),
      patchChars: GARDEN_CHARS,
      patchTextEditor: inEdit?.text ?? "",
      patchInEdit: !!inEdit,
      patchList: lists[sheet],
      patchEmpty: lists[sheet].length === 0,
      patchEmptyText: game.i18n.localize(`CPRX.PatchEmpty${sheet.charAt(0).toUpperCase()}${sheet.slice(1)}`),
      patchInDrafts: sheet === "drafts",
      patchInPublished: sheet === "published",
      patchInTop: sheet === "top",
      patchInReplies: sheet === "replies",
      patchCanWrite: this.canWrite && !!mio
    };
  },
};

export const actions = {

  /* --- Ziggurat Patch Pro ------------------------------------------- */

  _onPatchSheet(event, target) {
    this.status = { ...this.status, patchSheet: target.dataset.sheet };
    this._scroll = 0;
    this.render();
  },

  /**
   * Salva l'editor nelle bozze. Se stavi riprendendo una bozza, la
   * aggiorna invece di farne una seconda.
   */
  async _onPatchDraft() {
    if (!this.canWrite) return;

    const field = this.element.querySelector('[name="patchText"]');
    const text = (field?.value ?? "").trim().slice(0, GARDEN_CHARS);
    if (!text) return;

    const drafts = draftsPatch(this.actor);
    const index = drafts.findIndex(v => v.id === this.status.patchDraft);
    const added = index >= 0
      ? drafts.map((v, i) => (i === index ? { ...v, text, world: timeWorld() } : v))
      : [...drafts, { id: foundry.utils.randomID(), created: now(), world: timeWorld(), text }].slice(-40);
    await this.actor.setFlag(MODULE, "patchpro", { drafts: added });

    if (field) field.value = "";
    this.status = { ...this.status, patchDraft: null, patchSheet: "drafts" };
    this.render();
  },

  /** Riprende una bozza nell'editor; toccandola di nuovo la lascia. */
  _onPatchEdit(event, target) {
    const id = target.dataset.id;
    this.status = { ...this.status, patchDraft: this.status.patchDraft === id ? null : id, patchSheet: "drafts" };
    this._scroll = 0;
    this.render();
  },

  async _onPatchRemove(event, target) {
    if (!this.canWrite) return;
    await this.actor.setFlag(MODULE, "patchpro", {
      drafts: draftsPatch(this.actor).filter(v => v.id !== target.dataset.id)
    });
    if (this.status.patchDraft === target.dataset.id) this.status.patchDraft = null;
    this.render();
  },

  /**
   * Pubblicare e' pubblicare su Garden: stessa busta, stesso postino. Patch
   * Pro non ha una bacheca sua — sarebbe la seconda verita' che questo
   * modulo evita ovunque. Si pubblica una bozza dall'elenco (`data-id`) o
   * quello che c'e' nell'editor; in tutti e due i casi la bozza se ne va.
   */
  async _onPatchPublish(event, target) {
    if (!this.canWrite) return;

    const drafts = draftsPatch(this.actor);
    const fromList = target.dataset.id ? drafts.find(v => v.id === target.dataset.id) : null;
    const field = this.element.querySelector('[name="patchText"]');
    const text = (fromList ? fromList.text : (field?.value ?? "")).trim().slice(0, GARDEN_CHARS);
    if (!text) return;
    const via = fromList?.id ?? this.status.patchDraft ?? null;

    const mio = await assignNumber(this.actor);
    if (!mio) return;

    await send({
      type: TYPE.GARDEN,
      from: mio,
      fromActor: this.actor,
      fromName: identity(this.actor).handle,
      anonymous: false,
      text
    });

    if (via) {
      await this.actor.setFlag(MODULE, "patchpro", { drafts: drafts.filter(v => v.id !== via) });
    }

    ui.notifications.info(game.i18n.localize("CPRX.GardenPublished"));
    this.status = { ...this.status, patchSheet: "published", patchDraft: null };
    this.render();
  },

  /** Un post o una risposta si apre in Garden, dov'e' la conversazione. */
  _onPatchOpenGarden(event, target) {
    this._vai("garden", { gardenPost: target.dataset.id || null });
  },
};
