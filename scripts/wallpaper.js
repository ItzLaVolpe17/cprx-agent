/**
 * The wallpaper: the player's own image, kept on the character.
 *
 * One of the pieces of `agent.js`: see "Structure" in CLAUDE.md.
 */

import {
  MODULE
} from "./common.js";

/**
 * The module ships no images. Whoever owns the sheet picks one from their
 * disk; the browser crops and shrinks it, and the result is written in the
 * actor's flag as text. It does not go through the server's folders on
 * purpose: by default a player has no permission to upload files there, and
 * this way every owner can, with nothing for the master to switch on.
 *
 * The price is weight: a flag reaches every client with the actor. So the
 * image is cut to the phone's proportions and kept under `WALLPAPER_MAX`.
 */
const WALLPAPER_WIDTH = 720;
const WALLPAPER_HEIGHT = 1280;

/** In characters of the written text, about 190 kB of image. */
const WALLPAPER_MAX = 260_000;

const WALLPAPER_SHAPE = /^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/;

/**
 * Only what this file writes is a wallpaper. The flag ends up in a CSS
 * `url()` on other people's screens, and a sheet's flags can be written by
 * hand or arrive from a backup file: an address to somewhere else would make
 * every viewer call it. The names of the images shipped up to 0.22.3
 * (`nightcity`, `combatzone`) fail the test too, and read as no wallpaper.
 */
export function wallpaperValid(value) {
  return typeof value === "string" && value.length <= WALLPAPER_MAX && WALLPAPER_SHAPE.test(value);
}

/**
 * The character's wallpaper, or "" if there is none. It belongs to the
 * character, not to whoever looks: the theme is the taste of whoever sits at
 * the monitor, this is someone's phone.
 */
export function wallpaperOf(actor) {
  const own = actor?.getFlag(MODULE, "wallpaper");
  return wallpaperValid(own) ? own : "";
}

/** The two tiles, the same in the settings and at first boot. */
export function wallpaperTiles(actor) {
  const own = wallpaperOf(actor);
  return [
    { action: "wallpaperRemove", label: game.i18n.localize("CPRX.WallpaperNobody"), url: "", chosen: !own },
    {
      action: "wallpaperUpload", upload: !own, url: own, chosen: !!own,
      label: game.i18n.localize(own ? "CPRX.WallpaperChange" : "CPRX.WallpaperUpload")
    }
  ];
}

/**
 * The part of the image that stays: the largest centred rectangle with the
 * phone's proportions, and the size to draw it at. It never enlarges.
 */
export function cropWallpaper(width, height) {
  const ratio = WALLPAPER_WIDTH / WALLPAPER_HEIGHT;
  const sw = Math.min(width, height * ratio);
  const sh = Math.min(height, width / ratio);
  const scale = Math.min(1, WALLPAPER_WIDTH / sw);
  return {
    sx: (width - sw) / 2, sy: (height - sh) / 2, sw, sh,
    width: Math.max(1, Math.round(sw * scale)), height: Math.max(1, Math.round(sh * scale))
  };
}

/**
 * From a file to the text for the flag, or `null` if the browser cannot
 * read it as an image. Always JPEG: every browser writes it, and a
 * transparent image gets a black background. A picture too rich to fit is
 * saved at a lower quality, then smaller.
 */
export async function imageWallpaper(file) {
  const address = URL.createObjectURL(file);
  try {
    const image = document.createElement("img");
    image.src = address;
    await image.decode();
    if (!image.naturalWidth || !image.naturalHeight) return null;

    const cut = cropWallpaper(image.naturalWidth, image.naturalHeight);
    const canvas = document.createElement("canvas");
    for (const scale of [1, 0.75, 0.5]) {
      canvas.width = Math.max(1, Math.round(cut.width * scale));
      canvas.height = Math.max(1, Math.round(cut.height * scale));
      const brush = canvas.getContext("2d");
      brush.fillStyle = "#000";
      brush.fillRect(0, 0, canvas.width, canvas.height);
      brush.drawImage(image, cut.sx, cut.sy, cut.sw, cut.sh, 0, 0, canvas.width, canvas.height);
      for (const quality of [0.85, 0.7, 0.55]) {
        const text = canvas.toDataURL("image/jpeg", quality);
        if (wallpaperValid(text)) return text;
      }
    }
    return null;
  } catch {
    return null;
  } finally {
    URL.revokeObjectURL(address);
  }
}
