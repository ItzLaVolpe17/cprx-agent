/**
 * The transitions of the motion catalogue (Phase 2): an App grows from its
 * tile, goes back into it, a tab slides in from its side, a new bubble
 * rises. What moves, how and for how long is decided in `motion.js`; here
 * it is only applied, with the Web Animations API — no library, and a new
 * render can cancel what is still running.
 *
 * Methods of the `Agent` class: they are mounted on the class in
 * `phone.js` with `mix()`, so `this` is the window as if they were written
 * inside it.
 */
import {
  bindOnce, now
} from "../common.js";
import {
  boxTransform, keyframesFor, newEntries, pickTransition, tabDirection, tabPanel, viewOf
} from "../motion.js";

/** How long a pressed tile stays the origin of the App that opens. */
const ORIGIN_VALID = 1500;

/** A box relative to the shell, the reference every transform uses. */
function boxIn(element, shell) {
  const a = element.getBoundingClientRect();
  const b = shell.getBoundingClientRect();
  return { left: a.left - b.left, top: a.top - b.top, width: a.width, height: a.height };
}

/** Whether a box is inside the shell: a tile on another home page is not. */
function visibleIn(box, shell) {
  const { width, height } = shell.getBoundingClientRect();
  return box.width > 0 && box.left >= 0 && box.top >= 0
    && box.left + box.width <= width && box.top + box.height <= height;
}

/** The index of the lit tab in a tab bar, or -1. */
function activeTab(root) {
  const bar = root?.querySelector("[data-motion-tabs]");
  return bar ? [...bar.children].findIndex(tab => tab.classList.contains("active")) : -1;
}

export const methods = {

  /** The mode the window is in, from the class `applyMotionTo()` set. */
  _motionMode() {
    const list = this.element?.classList;
    if (list?.contains("motion-off")) return "off";
    if (list?.contains("motion-reduced")) return "reduced";
    return "full";
  },

  /**
   * Remembers the tile under the finger: the App that opens grows from it.
   * On the root, which lives as long as the window, and once (`bindOnce`).
   * Captured on `pointerdown`, before the click starts the action.
   */
  _hookMotionOrigin() {
    bindOnce(this.element, "motion-origin", "pointerdown", (event) => {
      const tile = event.target.closest?.('[data-action="openApp"]');
      const shell = this.element?.querySelector(".agent-shell");
      if (!tile || !shell) return;
      const plate = tile.querySelector(".agent-icon-plate") ?? tile;
      this._origin = { app: tile.dataset.app, box: boxIn(plate, shell), time: now() };
    }, { capture: true });
  },

  /**
   * What the screen looked like before Foundry replaces it: the element
   * (it goes back in as the ghost of "back home"), its box, the lit tab,
   * the bubbles. An empty place — the frame was redrawn too — is not a
   * screen, and nothing can be compared with it.
   */
  _snapshotScreen(prior) {
    const root = prior?.firstElementChild ?? null;
    const shell = this.element?.querySelector(".agent-shell");
    if (!root || !shell) {
      this._swap = null;
      return;
    }
    // The shell still carries the old App here: `_syncShell()` changes it
    // only in `_onRender`. Its class and brand go with the ghost, or the
    // ghost would lose the App's colours at the first frame.
    this._swap = {
      root,
      box: boxIn(root, shell),
      scroll: root.scrollTop,
      shellClass: shell.className,
      brand: shell.style.getPropertyValue("--app-brand"),
      tab: activeTab(root),
      entries: [...root.querySelectorAll("[data-entry]")].map(li => li.dataset.entry)
    };
  },

  /** Stops whatever is still moving and takes the ghost away. */
  _stopTransitions() {
    for (const animation of this._running ?? []) animation.cancel();
    this._running = [];
    this._ghost?.remove();
    this._ghost = null;
  },

  /** Plays one catalogue entry on an element; a top-left origin if asked. */
  _animate(element, spec, { corner = false, done = null } = {}) {
    if (!spec || !element?.animate) {
      done?.();
      return;
    }
    if (corner) element.style.transformOrigin = "0 0";
    const animation = element.animate(spec.keyframes, spec.options);
    this._running.push(animation);
    const end = () => {
      if (corner) element.style.removeProperty("transform-origin");
      done?.();
    };
    animation.addEventListener("finish", end);
    animation.addEventListener("cancel", end);
  },

  /**
   * After every render: the pair of views decides (`pickTransition()`).
   * The same view redrawn moves nothing, except the bubbles that were not
   * there before. In "off" `keyframesFor()` returns nothing, and nothing
   * plays.
   */
  _playTransition(context) {
    const prev = this._view ?? null;
    const next = viewOf(context);
    this._view = next;
    const swap = this._swap ?? null;
    this._swap = null;
    this._stopTransitions();

    const mode = this._motionMode();
    const shell = this.element?.querySelector(".agent-shell");
    const root = this.element?.querySelector('[data-application-part="screen"]')?.firstElementChild;
    if (mode === "off" || !shell || !root) return;

    const origin = this._origin && now() - this._origin.time < ORIGIN_VALID ? this._origin : null;
    const kind = pickTransition(prev, next);

    if (kind === "open") {
      const box = boxIn(root, shell);
      const transform = origin && visibleIn(origin.box, shell) ? boxTransform(origin.box, box) : undefined;
      this._animate(root, keyframesFor("open", mode, { transform }), { corner: true });
      this._origin = null;
    }

    if (kind === "close" && swap) {
      // The App's screen comes back as a ghost over the home and goes into
      // its tile. Under the status bar (trap 18), deaf to the mouse. It
      // sits in a wrapper that carries the old shell's class and brand:
      // the App's tint and its `.agent-shell.app-<key>` rules follow it.
      // A re-attached element loses its scroll: it is given back.
      const ghost = document.createElement("div");
      ghost.className = `${swap.shellClass} agent-motion-ghost`;
      if (swap.brand) ghost.style.setProperty("--app-brand", swap.brand);
      ghost.setAttribute("aria-hidden", "true");
      ghost.inert = true;
      Object.assign(ghost.style, {
        position: "absolute", left: `${swap.box.left}px`, top: `${swap.box.top}px`,
        width: `${swap.box.width}px`, height: `${swap.box.height}px`,
        margin: "0", zIndex: "10", pointerEvents: "none", borderRadius: "0", overflow: "hidden"
      });
      ghost.append(swap.root);
      shell.append(ghost);
      swap.root.scrollTop = swap.scroll;
      this._ghost = ghost;
      const tile = root.querySelector(`[data-action="openApp"][data-app="${CSS.escape(prev.app)}"] .agent-icon-plate`);
      const tileBox = tile ? boxIn(tile, shell) : null;
      const transform = tileBox && visibleIn(tileBox, shell) ? boxTransform(tileBox, swap.box) : undefined;
      this._animate(ghost, keyframesFor("close", mode, { transform }), {
        corner: true,
        done: () => {
          ghost.remove();
          if (this._ghost === ghost) this._ghost = null;
        }
      });
    }

    if (kind === "tab" && swap) {
      const direction = tabDirection(swap.tab, activeTab(root));
      const bar = root.querySelector("[data-motion-tabs]");
      const children = [...root.children];
      const kinds = children.map(child => child === bar ? "bar"
        : (child.matches("header.agent-header") ? "header" : "other"));
      if (direction) {
        for (const index of tabPanel(kinds)) {
          this._animate(children[index], keyframesFor("tab", mode, { direction }));
        }
      }
    }

    if (next.view === "viewConversation" && prev?.view === "viewConversation"
      && prev.thread === next.thread && swap) {
      const bubbles = [...root.querySelectorAll("[data-entry]")];
      const fresh = new Set(newEntries(swap.entries, bubbles.map(li => li.dataset.entry)));
      for (const li of bubbles) {
        if (fresh.has(li.dataset.entry)) this._animate(li, keyframesFor("bubble", mode));
      }
    }
  }
};

export const actions = {};
