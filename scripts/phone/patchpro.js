/**
 * Ziggurat Patch Pro.
 *
 * Methods of the `Agent` class: they are mounted on the class in
 * `phone.js` with `mix()`, so `this` is the window as if they
 * were written inside it. `actions` are the static methods (the
 * `data-action` handlers), `methods` the instance ones.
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
   * Ziggurat Patch Pro: the studio behind the Patch. It keeps no second
   * archive — drafts aside, everything it shows is read from Garden.
   * The prototype's subscribers are not there: in their place are the real
   * posts and hearts, which are numbers that exist at the table.
   */
  _contextPatchpro() {
    const sheet = PATCHPRO_SHEETS.includes(this.status.patchSheet)
      ? this.status.patchSheet
      : "drafts";

    const myNumber = numberOf(this.actor);
    const mine = gardenPatch().filter(v => !!myNumber && v.number === myNumber);
    const drafts = draftsPatch(this.actor);

    const when = (entry) => labelWhen(entry);
    const heartsOf = (v) => (Array.isArray(v.hearts) ? v.hearts.length : 0);
    // The replies that count are other people's: replying to yourself
    // is not public.
    const repliesOf = (v) => (Array.isArray(v.comments) ? v.comments : [])
      .filter(c => c.number !== myNumber);
    const engagement = (v) => heartsOf(v) + repliesOf(v).length;

    const heartsTotals = mine.reduce((sum, v) => sum + heartsOf(v), 0);
    const repliesTotals = mine.reduce((sum, v) => sum + repliesOf(v).length, 0);
    const average = mine.length ? (heartsTotals + repliesTotals) / mine.length : 0;

    // Seven days, two real series: the posts you published and the replies
    // that reached you. The tallest column sets the scale: with two posts
    // the first would fill the chart and look like a record.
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

    const ranking = [...mine].sort((a, b) => engagement(b) - engagement(a)).slice(0, 10);
    const best = Math.max(1, ...ranking.map(engagement));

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
        points: engagement(v),
        pct: Math.round(engagement(v) / best * 100)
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

    // The editor: empty for a new draft, filled if you are resuming one.
    const inEdit = drafts.find(v => v.id === this.status.patchDraft) ?? null;
    const me = identity(this.actor).handle;

    return {
      viewPatchpro: true,
      patchSheet: sheet,
      patchSheets: PATCHPRO_SHEETS.map(key => ({
        key,
        label: game.i18n.localize(`CPRX.Patch${key.charAt(0).toUpperCase()}${key.slice(1)}`),
        count: { drafts: drafts.length, published: mine.length, top: 0, replies: repliesTotals }[key] || "",
        active: key === sheet
      })),
      patchMe: { name: me, handle: handleSocial(me), initial: initials(me), tint: tintAvatar(me) },
      patchNumbers: [
        { value: mine.length, label: game.i18n.localize("CPRX.PatchKpiPost"), icon: "fa-solid fa-feather-pointed" },
        { value: heartsTotals, label: game.i18n.localize("CPRX.PatchKpiHearts"), icon: "fa-solid fa-heart" },
        { value: repliesTotals, label: game.i18n.localize("CPRX.PatchKpiReplies"), icon: "fa-solid fa-comment" },
        { value: average.toFixed(1), label: game.i18n.localize("CPRX.PatchKpiAverage"), icon: "fa-solid fa-chart-line" }
      ],
      patchWeek: week.map(g => ({
        ...g,
        // 85 and not 100: above the tallest bar sits its figure.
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
      patchCanWrite: this.canWrite && !!myNumber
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
   * Saves the editor into the drafts. If you were resuming a draft, it
   * updates it instead of making a second one.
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

  /** Resumes a draft in the editor; tapping it again lets it go. */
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
   * Publishing is publishing on Garden: same envelope, same postman. Patch
   * Pro has no board of its own — it would be the second truth this
   * module avoids everywhere. You publish a draft from the list (`data-id`) or
   * whatever is in the editor; in both cases the draft goes away.
   */
  async _onPatchPublish(event, target) {
    if (!this.canWrite) return;

    const drafts = draftsPatch(this.actor);
    const fromList = target.dataset.id ? drafts.find(v => v.id === target.dataset.id) : null;
    const field = this.element.querySelector('[name="patchText"]');
    const text = (fromList ? fromList.text : (field?.value ?? "")).trim().slice(0, GARDEN_CHARS);
    if (!text) return;
    const via = fromList?.id ?? this.status.patchDraft ?? null;

    const myNumber = await assignNumber(this.actor);
    if (!myNumber) return;

    await send({
      type: TYPE.GARDEN,
      from: myNumber,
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

  /** A post or a reply opens in Garden, where the conversation is. */
  _onPatchOpenGarden(event, target) {
    this._go("garden", { gardenPost: target.dataset.id || null });
  },
};
