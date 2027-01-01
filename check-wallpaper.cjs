/**
 * Tests the wallpaper's rules (scripts/wallpaper.js): what counts as a
 * wallpaper, and how an image is cut to the phone. Turning a file into the
 * text needs a browser: `npm run bench:wallpaper`.
 *
 *     node check-wallpaper.cjs
 */
const vm = require("vm");
const fs = require("fs");
const path = require("path");

const text = fs.readFileSync(path.join(__dirname, "scripts/wallpaper.js"), "utf8")
  .replace(/^import \{[\s\S]*?\} from "[^"]+";\n/gm, "").replace(/^export /gm, "");
const context = { MODULE: "cprx-agent", game: { i18n: { localize: (k) => k } } };
vm.createContext(context);
vm.runInContext(`${text}\nthis.out = { wallpaperValid, wallpaperOf, wallpaperTiles, cropWallpaper, WALLPAPER_MAX };`, context);
const { wallpaperValid, wallpaperOf, wallpaperTiles, cropWallpaper, WALLPAPER_MAX } = context.out;

let errors = 0;
let cases = 0;
function test(name, real) {
  cases += 1;
  if (real) return;
  errors += 1;
  console.error(`check-wallpaper: BROKEN ${name}`);
}

const IMAGE = "data:image/jpeg;base64,/9j/4AAQ==";
const actor = (wallpaper) => ({ getFlag: () => wallpaper });

test("an image written by the module", wallpaperValid(IMAGE));
for (const bad of ["", null, 7, "nightcity", "https://elsewhere.example/a.jpg", "data:image/svg+xml;base64,AAAA",
  `${IMAGE}') , url('https://elsewhere.example/a.jpg`, `${IMAGE}\n`]) {
  test(`not a wallpaper: ${JSON.stringify(bad)}`, !wallpaperValid(bad));
}
test("one past the limit is refused", !wallpaperValid(`data:image/jpeg;base64,${"A".repeat(WALLPAPER_MAX)}`));

test("the shipped wallpapers of before read as none", wallpaperOf(actor("combatzone")) === "");
test("no flag, no wallpaper", wallpaperOf(actor(undefined)) === "" && wallpaperOf(null) === "");

const empty = wallpaperTiles(actor(""));
test("without an image: none is chosen, the other uploads",
  empty.length === 2 && empty[0].chosen && empty[1].upload && !empty[1].chosen);
const full = wallpaperTiles(actor(IMAGE));
test("with an image: it is chosen and shown", !full[0].chosen && full[1].chosen && full[1].url === IMAGE && !full[1].upload);

const wide = cropWallpaper(4000, 2000);
test("a wide picture is cut at the sides", wide.sh === 2000 && wide.sw === 1125 && wide.sx === 1437.5 && wide.sy === 0);
test("and shrunk to the phone", wide.width === 720 && wide.height === 1280);
const tall = cropWallpaper(900, 3000);
test("a tall one above and below", tall.sw === 900 && tall.sh === 1600 && tall.sy === 700);
const small = cropWallpaper(90, 160);
test("a small one is not enlarged", small.width === 90 && small.height === 160);

if (errors) process.exit(1);
console.log(`check-wallpaper: all good (${cases})`);
