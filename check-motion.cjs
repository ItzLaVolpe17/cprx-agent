/**
 * Tests the decisions behind Phase 2's rendering and motion, outside
 * Foundry: which motion mode a client is in, which parts of the Agent a
 * render redraws, which transition a pair of views gets, and which
 * keyframes each mode plays.
 *
 * Like the other checks it **copies nothing**: the functions are extracted
 * from the module (`check-source.cjs`) and run in `vm`. The window's glue
 * (`scripts/phone/transitions.js`) only applies what these return, so what
 * can be decided without a DOM is decided — and tested — here.
 *
 *     node check-motion.cjs
 */

const vm = require("vm");

const source = require("./check-source.cjs");

function extract(name) {
  const m = new RegExp(`^(async )?function ${name}\\(`, "m").exec(source);
  if (!m) throw new Error(`check-motion: ${name}() is no longer in the module`);
  const end = source.indexOf("\n}\n", m.index);
  if (end < 0) throw new Error(`check-motion: ${name}() does not close`);
  return source.slice(m.index, end + 3);
}

function constant(name) {
  const m = new RegExp(`^const ${name} = `, "m").exec(source);
  if (!m) throw new Error(`check-motion: the constant ${name} is no longer there`);
  const end = source.indexOf(";\n", m.index);
  return source.slice(m.index, end + 2);
}

const FUNCTIONS = [
  "motionMode", "viewOf", "pickTransition", "partSignatures", "partsToRender",
  "newEntries", "boxTransform", "keyframesFor", "bindOnce", "tabDirection", "tabPanel"
];
const CONSTANTS = ["MOTION", "PARTS_ORDER", "VIEWS_NOT_APPS", "BOUND"];

const box = { globalThis: null };
box.globalThis = box;
vm.createContext(box);

const f = vm.runInContext(`
  ${CONSTANTS.map(constant).join("\n")}
  ${FUNCTIONS.map(extract).join("\n")}
  ({ ${FUNCTIONS.join(", ")}, MOTION, PARTS_ORDER });
`, box);

/* --- the tests --------------------------------------------------------- */

let failed = 0;
let doneCount = 0;
function test(name, body) {
  doneCount += 1;
  try {
    body();
  } catch (error) {
    failed += 1;
    console.log(`NO   ${name}\n     ${error.message}`);
  }
}
function equal(current, expected, what) {
  if (JSON.stringify(current) !== JSON.stringify(expected)) {
    throw new Error(`${what}: expected ${JSON.stringify(expected)}, found ${JSON.stringify(current)}`);
  }
}

const ALL = ["frame", "status", "banner", "screen", "dock"];

/* --- the mode ---------------------------------------------------------- */

test("the motion mode: the system decides only when the table did not choose", () => {
  equal(f.motionMode("system", false), "full", "system, OS quiet");
  equal(f.motionMode("system", true), "reduced", "system, OS asks for reduced");
  // A choice made in the module is the user's, for this table: it wins over
  // the OS, which may have animations off for the whole computer.
  equal(f.motionMode("full", true), "full", "full chosen wins over the OS");
  equal(f.motionMode("full", false), "full", "full");
  equal(f.motionMode("reduced", false), "reduced", "reduced");
  equal(f.motionMode("off", true), "off", "off wins over the OS");
  equal(f.motionMode("off", false), "off", "off");
  equal(f.motionMode("", true), "reduced", "an unknown value follows the system");
  equal(f.motionMode(undefined, true), "reduced", "no setting yet follows the system");
  equal(f.motionMode(undefined, false), "full", "no setting yet, OS quiet");
});

/* --- the transitions --------------------------------------------------- */

const home = f.viewOf({ viewHome: true, appCurrent: "home" });
const bank = f.viewOf({ viewBank: true, appCurrent: "bank" });

test("a view is read from the context", () => {
  equal(home, { view: "viewHome", app: "home", tab: null, thread: null }, "home");
  equal(f.viewOf({ viewPhone: true, appCurrent: "phone", phoneSheet: "recent" }).tab, "recent", "phone tab");
  equal(f.viewOf({ viewCorp: true, corpSheet: "gigs" }).tab, "gigs", "corp tab");
  equal(f.viewOf({ viewPatchpro: true, patchSheet: "top" }).tab, "top", "patch tab");
  equal(f.viewOf({ viewConversation: true, keyThread: "5550002" }).thread, "5550002", "thread");
  equal(f.viewOf({ viewHome: false, viewBank: true }).view, "viewBank", "a false flag is skipped");
  equal(f.viewOf({}).view, "none", "no flag");
});

test("opening and closing an App from home", () => {
  equal(f.pickTransition(home, bank), "open", "home to bank");
  equal(f.pickTransition(bank, home), "close", "bank to home");
});

test("nothing animates without a previous view", () => {
  equal(f.pickTransition(null, bank), "none", "first draw");
});

test("lock, setup and the call are not Apps opened from home", () => {
  const lock = f.viewOf({ viewLock: true, appCurrent: "lock" });
  const setup = f.viewOf({ viewSetup: true, appCurrent: "setup" });
  const call = f.viewOf({ viewCall: true, appCurrent: "phone" });
  equal(f.pickTransition(home, lock), "none", "home to lock");
  equal(f.pickTransition(home, setup), "none", "home to setup");
  equal(f.pickTransition(home, call), "none", "home to call");
  equal(f.pickTransition(lock, home), "none", "unlock has its own flash");
  equal(f.pickTransition(call, home), "none", "hanging up");
  equal(f.pickTransition(setup, home), "none", "end of setup");
});

test("switching tab inside one App slides", () => {
  const keypad = f.viewOf({ viewPhone: true, appCurrent: "phone", phoneSheet: "keypad" });
  const recent = f.viewOf({ viewPhone: true, appCurrent: "phone", phoneSheet: "recent" });
  equal(f.pickTransition(keypad, recent), "tab", "keypad to recent");
  equal(f.pickTransition(keypad, keypad), "none", "same tab, new data");
});

test("in-place updates and App-to-App jumps do not animate", () => {
  const contacts = f.viewOf({ viewList: true, appCurrent: "contacts" });
  equal(f.pickTransition(bank, bank), "none", "the same view redrawn");
  equal(f.pickTransition(bank, contacts), "none", "a dock jump");
  equal(f.pickTransition(home, home), "none", "home redrawn");
  const a = f.viewOf({ viewConversation: true, appCurrent: "messages", keyThread: "A" });
  const b = f.viewOf({ viewConversation: true, appCurrent: "messages", keyThread: "B" });
  equal(f.pickTransition(a, b), "none", "thread to thread");
});

/* --- the parts --------------------------------------------------------- */

const base = {
  nameActor: "V", wallpaper: "w.jpg", wallpaperVisible: true, scanlines: true,
  appCurrent: "home", gps: false,
  callBar: { name: "Bruno", group: false, durationText: "00:12" },
  banner: null,
  dock: [{ app: "phone", count: 1 }, { app: "messages", count: 0 }]
};
const sig = (over) => f.partSignatures({ ...base, ...over });

test("the status bar ignores the call timer, which ticks in the DOM", () => {
  equal(sig({ callBar: { ...base.callBar, durationText: "00:13" } }).status, sig({}).status, "timer only");
  if (sig({ callBar: { ...base.callBar, name: "Cora" } }).status === sig({}).status) {
    throw new Error("a different caller must change the status bar");
  }
  if (sig({ gps: true }).status === sig({}).status) throw new Error("the gps icon must change the status bar");
});

test("the frame changes only with name, wallpaper and scan lines", () => {
  const frame = sig({}).frame;
  equal(sig({ appCurrent: "bank" }).frame, frame, "appCurrent is synced in JS");
  equal(sig({ wallpaperVisible: false }).frame, frame, "wallpaperVisible is synced in JS");
  for (const over of [{ nameActor: "Bruno" }, { wallpaper: "x.jpg" }, { scanlines: false }]) {
    if (sig(over).frame === frame) throw new Error(`${Object.keys(over)[0]} must change the frame`);
  }
});

test("the dock and the banner follow their own data", () => {
  const dock = [{ app: "phone", count: 2 }, { app: "messages", count: 0 }];
  if (sig({ dock }).dock === sig({}).dock) throw new Error("a count must change the dock");
  if (sig({ banner: { when: 5, title: "Bruno" } }).banner === sig({}).banner) {
    throw new Error("a banner must change the banner part");
  }
});

test("which parts a render redraws", () => {
  const a = sig({});
  equal(f.partsToRender(null, a, ALL), ALL, "first render: everything");
  equal(f.partsToRender(a, sig({ gps: true }), ALL), ["status", "screen"], "status changed");
  equal(f.partsToRender(a, sig({ nameActor: "Bruno" }), ["screen"]), ALL, "a frame redraw takes every part");
  equal(f.partsToRender(a, a, ALL), ["screen"], "nothing changed");
  equal(f.partsToRender(a, sig({ dock: [] }), ["screen"]), ["screen"], "an explicit request narrows");
  equal(f.partsToRender(a, a, undefined), ["screen"], "no request means all");
});

/* --- bubbles ----------------------------------------------------------- */

test("only the new bubbles rise", () => {
  equal(f.newEntries(null, ["a", "b"]), [], "first draw of a thread");
  equal(f.newEntries(["a"], ["a", "b"]), ["b"], "one new");
  equal(f.newEntries(["a", "b"], ["a", "b"]), [], "none new");
});

/* --- geometry and keyframes -------------------------------------------- */

test("the box transform maps the screen onto the tile", () => {
  const t = f.boxTransform({ left: 10, top: 20, width: 40, height: 40 },
    { left: 0, top: 0, width: 400, height: 600 });
  if (!t.startsWith("translate(")) throw new Error(`expected a translate first, got ${t}`);
  if (!t.includes("scale(0.2)")) throw new Error(`the scale is clamped to 0.2, got ${t}`);
  const big = f.boxTransform({ left: 0, top: 0, width: 200, height: 300 },
    { left: 0, top: 0, width: 400, height: 600 });
  if (!big.includes("scale(0.5)")) throw new Error(`half a screen is scale(0.5), got ${big}`);
});

test("keyframes per mode", () => {
  equal(f.keyframesFor("open", "off", {}), null, "off plays nothing");
  for (const kind of ["open", "close", "tab", "bubble"]) equal(f.keyframesFor(kind, "off", {}), null, `off ${kind}`);
  equal(f.keyframesFor("open", "full", { transform: "T" }).keyframes[0].transform, "T", "open from the tile");
  equal(f.keyframesFor("close", "full", { transform: "T" }).keyframes.at(-1).transform, "T", "close into the tile");
  const durations = ["open", "close", "tab", "bubble"].map(k => f.keyframesFor(k, "full", { transform: "T", direction: 1 }).options.duration);
  equal(durations, [220, 180, 180, 160], "durations");
  equal(f.keyframesFor("tab", "full", { direction: -1 }).keyframes[0].transform, "translateX(-16px)", "tab from the left");
  equal(f.keyframesFor("bubble", "full", {}).keyframes[0].transform, "translateY(8px)", "bubble rises");
  for (const mode of ["full", "reduced"]) {
    for (const kind of ["open", "close", "tab", "bubble"]) {
      const k = f.keyframesFor(kind, mode, { transform: "T", direction: 1 });
      for (const frame of k.keyframes) {
        const extra = Object.keys(frame).filter(key => !["transform", "opacity", "offset"].includes(key));
        if (extra.length) throw new Error(`${mode} ${kind} animates ${extra.join(", ")}`);
      }
      if (k.options.duration > 300) throw new Error(`${mode} ${kind} lasts ${k.options.duration} ms`);
      if (k.options.easing !== f.MOTION.ease) throw new Error(`${mode} ${kind} easing ${k.options.easing}`);
      if (mode === "reduced") {
        if (k.keyframes.some(fr => "transform" in fr)) throw new Error(`reduced ${kind} moves`);
        equal(k.options.duration, f.MOTION.fade, `reduced ${kind} duration`);
      }
    }
  }
});

/* --- tabs ------------------------------------------------------------- */

test("a tab slides in from the side it sits on", () => {
  equal(f.tabDirection(0, 2), 1, "to the right");
  equal(f.tabDirection(2, 0), -1, "to the left");
  equal(f.tabDirection(1, 1), 0, "same tab");
  equal(f.tabDirection(-1, 2), 0, "no tab before");
  equal(f.tabDirection(null, 2), 0, "nothing measured");
});

test("the panel is what the tabs change, never the header or the bar", () => {
  // Phone: the bar at the bottom, the content above it.
  equal(f.tabPanel(["header", "other", "other", "bar"]), [1, 2], "bar at the bottom");
  // Corp Link, Patch Pro: header, figures, the bar, then the content.
  equal(f.tabPanel(["header", "other", "bar", "other", "other"]), [3, 4], "bar in the middle");
  equal(f.tabPanel(["header", "other"]), [], "no bar");
  equal(f.tabPanel(["bar"]), [], "a bar alone");
});

/* --- bindOnce ---------------------------------------------------------- */

test("bindOnce binds a listener once per element and key", () => {
  const fake = () => ({ n: 0, addEventListener() { this.n += 1; } });
  const a = fake();
  const b = fake();
  equal(f.bindOnce(a, "drag", "click", () => {}), true, "first bind");
  equal(f.bindOnce(a, "drag", "click", () => {}), false, "second bind refused");
  equal(a.n, 1, "one listener");
  equal(f.bindOnce(a, "other", "click", () => {}), true, "another key binds");
  equal(f.bindOnce(b, "drag", "click", () => {}), true, "another element binds");
  equal([a.n, b.n], [2, 1], "counts");
  equal(f.bindOnce(null, "drag", "click", () => {}), false, "no element");
});

console.log(failed
  ? `check-motion: ${failed} of ${doneCount} failed`
  : `check-motion: all good (${doneCount})`);
process.exit(failed ? 1 : 0);
