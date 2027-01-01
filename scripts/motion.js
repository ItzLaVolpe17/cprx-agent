/**
 * Rendering and motion: the decisions, without a DOM.
 *
 * Phase 2 split the Agent window into parts and gave it a closed catalogue
 * of motion (`docs/plan.md`, "Phase 2"). What can be decided without
 * touching the page is decided here, in pure functions, and tested by
 * `check-motion.cjs`: which motion mode the client is in, which parts a
 * render redraws, which transition a pair of views gets, which keyframes a
 * mode plays. `scripts/phone/transitions.js` only applies the answers.
 */

/**
 * The catalogue's numbers. One easing for every entry: an ease-out that
 * stands in for a spring, because CSS and WAAPI have none. Every duration
 * stays at or under 300 ms (the plan's ceiling); the distances only show
 * which way something came from.
 */
export const MOTION = Object.freeze({
  open: 220, close: 180, tab: 180, bubble: 160, fade: 150, press: 150,
  ease: "cubic-bezier(0.2, 0, 0, 1)",
  tabShift: 16, bubbleRise: 8, minScale: 0.2
});

/** The Agent's parts, in the order Foundry draws them (`static PARTS`). */
export const PARTS_ORDER = ["frame", "status", "banner", "screen", "dock"];

/**
 * The mode a client is in. A choice made in the module is the user's for
 * this table, and it wins: an OS can have animations off for the whole
 * computer (Windows' "Animation effects", macOS' "Reduce motion") without
 * anyone having asked the Agent. "system", the default, follows the OS; an
 * unknown value (a setting not registered yet) does the same.
 */
export function motionMode(setting, osReduced) {
  if (setting === "off" || setting === "reduced" || setting === "full") return setting;
  return osReduced ? "reduced" : "full";
}

/**
 * A view's identity, read from the context `_prepareContext` built: the
 * `view*` flag that is on, the App, the tab (the three Apps with tabs keep
 * it under their own key) and the thread. The context, not `status`, is
 * the truth: lock, setup and the call take over whatever `status.app` says.
 */
export function viewOf(context) {
  const view = Object.keys(context ?? {})
    .find(key => key.startsWith("view") && context[key] === true) ?? "none";
  return {
    view,
    app: context?.appCurrent ?? "home",
    tab: context?.phoneSheet ?? context?.corpSheet ?? context?.patchSheet ?? null,
    thread: context?.keyThread ?? null
  };
}

/** The views that are not an App opened from home. */
const VIEWS_NOT_APPS = new Set(["viewHome", "viewLock", "viewSetup", "viewCall", "none"]);

/**
 * The transition a pair of views gets. Only the catalogue moves: an App
 * opened from home, the way back, a tab inside one App. Everything else —
 * the same view redrawn with new data, a jump from App to App through the
 * dock, lock, setup, the call — is an in-place update and does not move.
 * That is how the 252 `render()` calls are sorted without labelling each.
 */
export function pickTransition(prev, next) {
  if (!prev || !next) return "none";
  const prevApp = !VIEWS_NOT_APPS.has(prev.view);
  const nextApp = !VIEWS_NOT_APPS.has(next.view);
  if (prev.view === "viewHome" && nextApp) return "open";
  if (prevApp && next.view === "viewHome") return "close";
  if (prev.view === next.view && prev.app === next.app
    && prev.tab && next.tab && prev.tab !== next.tab) return "tab";
  return "none";
}

/**
 * What each part shows, as a string: a part whose string did not change is
 * not redrawn. The screen has none, it is redrawn every time.
 *
 * - the frame holds only what changes from the settings: the App's tint,
 *   its brand and the wallpaper's visibility are synced in JS
 *   (`_syncShell()`), so opening an App does not rebuild the shell;
 * - the status bar leaves out the call's timer, which ticks in the DOM
 *   (`[data-duration]`).
 */
export function partSignatures(context) {
  const c = context ?? {};
  const bar = c.callBar ? { name: c.callBar.name, group: !!c.callBar.group } : null;
  return {
    frame: JSON.stringify([c.nameActor, c.wallpaper, !!c.scanlines]),
    status: JSON.stringify([!!c.gps, bar]),
    banner: JSON.stringify(c.banner ?? null),
    dock: JSON.stringify(c.dock ?? null)
  };
}

/**
 * Which parts a render redraws. The first render draws everything. A frame
 * redraw draws everything too: the frame holds the empty places the other
 * parts go into, and a part not redrawn with it would vanish. Otherwise the
 * screen plus every part whose signature changed, within what was asked.
 */
export function partsToRender(prev, next, requested) {
  if (!prev || prev.frame !== next.frame) return [...PARTS_ORDER];
  const asked = new Set(requested ?? PARTS_ORDER);
  return PARTS_ORDER.filter(part => asked.has(part)
    && (part === "screen" || prev[part] !== next[part]));
}

/**
 * The bubbles that were not there before. The first draw of a thread has
 * nothing to compare with, and nothing rises: only what arrives while you
 * are looking.
 */
export function newEntries(prevIds, nextIds) {
  if (!prevIds) return [];
  const before = new Set(prevIds);
  return (nextIds ?? []).filter(id => !before.has(id));
}

/**
 * The transform that lays box `to` (the screen) over box `from` (the
 * tile), with the origin in the top-left corner. One scale for both axes,
 * from the widths, so the screen does not squash; never under
 * `MOTION.minScale`, where it would be a dot.
 */
export function boxTransform(from, to) {
  const scale = Math.max(MOTION.minScale, Math.min(1, from.width / to.width));
  const round = (n) => Math.round(n * 1000) / 1000;
  const x = (from.left + from.width / 2) - (to.left + (to.width * scale) / 2);
  const y = (from.top + from.height / 2) - (to.top + (to.height * scale) / 2);
  return `translate(${round(x)}px, ${round(y)}px) scale(${round(scale)})`;
}

/**
 * The keyframes of a catalogue entry in a mode. "off" plays nothing;
 * "reduced" keeps only a short cross-fade, without movement; "full" plays
 * the catalogue. Only `transform` and `opacity` ever animate.
 *
 * `geometry.transform` is where the screen comes from (open) or goes to
 * (close); `geometry.direction` is which side a tab comes from.
 */
export function keyframesFor(kind, mode, geometry = {}) {
  if (mode === "off") return null;
  const options = (duration) => ({ duration, easing: MOTION.ease, fill: "none" });
  const enters = kind !== "close";
  if (mode === "reduced") {
    const keyframes = enters ? [{ opacity: 0 }, { opacity: 1 }] : [{ opacity: 1 }, { opacity: 0 }];
    return { keyframes, options: { ...options(MOTION.fade), fill: enters ? "none" : "forwards" } };
  }
  const from = geometry.transform ?? "scale(0.98)";
  switch (kind) {
    case "open":
      return {
        keyframes: [{ transform: from, opacity: 0 }, { transform: "none", opacity: 1 }],
        options: options(MOTION.open)
      };
    case "close":
      return {
        keyframes: [{ transform: "none", opacity: 1 }, { transform: from, opacity: 0 }],
        options: { ...options(MOTION.close), fill: "forwards" }
      };
    case "tab":
      return {
        keyframes: [
          { transform: `translateX(${(geometry.direction ?? 1) * MOTION.tabShift}px)`, opacity: 0 },
          { transform: "none", opacity: 1 }
        ],
        options: options(MOTION.tab)
      };
    case "bubble":
      return {
        keyframes: [
          { transform: `translateY(${MOTION.bubbleRise}px)`, opacity: 0 },
          { transform: "none", opacity: 1 }
        ],
        options: options(MOTION.bubble)
      };
    default:
      return null;
  }
}

/**
 * Which side a tab comes in from: the index of the tab now lit against the
 * one lit before, in the bar's order. Without a tab measured before there
 * is nothing to slide from.
 */
export function tabDirection(priorIndex, nextIndex) {
  if (!Number.isInteger(priorIndex) || priorIndex < 0 || !Number.isInteger(nextIndex)) return 0;
  return Math.sign(nextIndex - priorIndex);
}

/**
 * The blocks a tab change slides, as indices of the screen's children,
 * each described as "header", "bar" or "other". The tab content is not one
 * element — the blocks are flex children of the screen, and a wrapper
 * would change the layout — so it is found by where the bar sits: with
 * blocks after the bar (Corp Link, Patch Pro) those are the panel; with
 * the bar at the bottom (Phone) the panel is what stands above it, minus
 * the header. The figures above a middle bar stay still.
 */
export function tabPanel(kinds) {
  const bar = kinds.indexOf("bar");
  if (bar < 0) return [];
  const after = kinds.map((_, i) => i).filter(i => i > bar);
  if (after.length) return after;
  return kinds.map((kind, i) => i).filter(i => i < bar && kinds[i] !== "header");
}
