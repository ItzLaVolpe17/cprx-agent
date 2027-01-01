/**
 * Turns real image files into wallpapers in Chromium, with the module's own
 * code: a large noisy picture (the worst case for the size limit), a
 * transparent PNG, and a file that is not an image.
 *
 *   node test/bench/wallpaper.mjs
 *
 * Needs Playwright, like the screenshots.
 */
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const { chromium } = require("playwright");

const source = fs.readFileSync(path.join(ROOT, "scripts/wallpaper.js"), "utf8")
  .replace(/^import \{[\s\S]*?\} from "[^"]+";\n/gm, "");

const browser = await chromium.launch();
const sheet = await browser.newPage();
const outcome = await sheet.evaluate(async (code) => {
  const { imageWallpaper } = await import(URL.createObjectURL(new Blob([code], { type: "text/javascript" })));
  const draw = (width, height, paint) => new Promise((resolve) => {
    const canvas = document.createElement("canvas");
    canvas.width = width; canvas.height = height;
    paint(canvas.getContext("2d"));
    canvas.toBlob(resolve, "image/png");
  });
  const size = async (text) => {
    if (!text) return null;
    const image = new Image();
    image.src = text;
    await image.decode();
    const canvas = document.createElement("canvas");
    const brush = canvas.getContext("2d");
    brush.drawImage(image, 0, 0);
    return { length: text.length, width: image.naturalWidth, height: image.naturalHeight,
      pixel: [...brush.getImageData(0, 0, 1, 1).data] };
  };
  const noise = await draw(3000, 2000, (brush) => {
    const data = brush.createImageData(3000, 2000);
    for (let i = 0; i < data.data.length; i += 65536) crypto.getRandomValues(data.data.subarray(i, i + 65536));
    for (let i = 3; i < data.data.length; i += 4) data.data[i] = 255;
    brush.putImageData(data, 0, 0);
  });
  const clear = await draw(900, 1600, () => {});
  return {
    noise: await size(await imageWallpaper(noise)),
    clear: await size(await imageWallpaper(clear)),
    text: await imageWallpaper(new Blob(["not an image"], { type: "image/png" }))
  };
}, source);
await browser.close();

const wrong = [];
if (!outcome.noise) wrong.push("a large noisy picture is refused");
if (outcome.clear?.width !== 720 || outcome.clear?.height !== 1280) wrong.push("the size is not 720x1280");
if (String(outcome.clear?.pixel) !== "0,0,0,255") wrong.push("transparency is not black");
if (outcome.text !== null) wrong.push("a file that is not an image is accepted");
for (const w of wrong) console.log(`BROKEN ${w}`);
if (!wrong.length) console.log("bench wallpaper: all good", JSON.stringify(outcome));
process.exit(wrong.length ? 1 : 0);
