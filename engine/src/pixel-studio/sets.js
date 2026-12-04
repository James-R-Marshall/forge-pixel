// Sets: many drawings handled as one unit, for a game's icons and interface pieces. A set file lists drawings;
// from it come one PNG per drawing, one atlas with the rectangle of each, and a contact sheet that shows them all
// enlarged on a dark, a bright and a mid ground so they can be compared. Pure: the command line reads the files.
//
//   {"name": "ember-ui", "drawings": ["icon_axe.txt", "icon_pickaxe.txt", {"file": "panel.txt", "ninepatch": [16, 16, 16, 16]}]}
//
// The margins of a nine-patch are better written in the drawing itself ("ninepatch: 16 16 16 16"); a set entry
// can give or override them for a drawing that does not carry them (a saved recipe, an imported picture).
import {blank, blit, scaleNearest, parseColor, colorHex, setPixel} from './pixels.js';
import {onlyKeys, wholeNumber, cleanName} from './document.js';
import {textMask} from './fonts.js';
import {ENLARGE_FACTORS, ENLARGE_RULES} from './upscale.js';
import {STRETCH_WAYS} from './ninepatch.js';

export const SET_FORMAT = 'characterforge-pixel-set', SET_VERSION = 1;
export const SET_LIMITS = Object.freeze({drawings: 512, scale: 16, columns: 64, padding: 16, sheetScale: 16, grounds: 6});
/** The named grounds of a contact sheet. Any #rrggbb works as well; "checker" shows transparency. */
export const GROUNDS = Object.freeze({dark: '#17171c', bright: '#e8e3d3', mid: '#6b7078'});
const FILE_NAME = /^[A-Za-z0-9][A-Za-z0-9_.-]{0,63}$/, RESERVED = /^(con|prn|aux|nul|com[0-9]|lpt[0-9])(\.|$)/i;

function entryName(value, what) {
  if (typeof value !== 'string' || !FILE_NAME.test(value) || RESERVED.test(value) || value.endsWith('.')) throw new Error(what + ' must be 1 to 64 letters, digits, "_", "-" or "." (it becomes a file name), not "' + value + '".');
  return value;
}
const stemOf = file => file.replace(/\\/g, '/').split('/').pop().replace(/(\.cfpixel)?\.[^.]+$/i, '');
function ground(value, what) {
  if (value === 'checker' || GROUNDS[value]) return value;
  try { return colorHex(parseColor(value)); } catch { throw new Error(what + ' is dark, bright, mid, checker or a colour such as #1b1613, not "' + value + '".'); }
}
function margins(value, what) {
  const list = typeof value === 'number' ? [value, value, value, value] : value;
  if (!Array.isArray(list) || list.length !== 4 || list.some(item => !Number.isInteger(item) || item < 0 || item > 255)) throw new Error(what + ' is four whole numbers, [left, top, right, bottom], or one number for all four.');
  return [...list];
}

/** Returns a checked, canonical copy of a set, or throws with a message that names the problem. */
export function validatePixelSet(input) {
  const set = onlyKeys(input, ['format', 'version', 'name', 'comment', 'drawings', 'scale', 'atlas', 'sheet', 'sizes', 'enlarge'], 'The set file');
  if (set.format !== undefined && set.format !== SET_FORMAT) throw new Error('This is not a CharacterForge pixel art set (its format is "' + set.format + '").');
  if (set.version !== undefined && set.version !== SET_VERSION) throw new Error('This set file is version ' + set.version + '; this studio reads version ' + SET_VERSION + '.');
  const name = cleanName(set.name ?? 'set', 'The set name');
  if (!Array.isArray(set.drawings) || !set.drawings.length) throw new Error('A set lists its drawings: "drawings": ["icon_axe.txt", "icon_pickaxe.txt"].');
  const drawings = [], taken = new Set();
  const add = (entry, what) => { if (taken.has(entry.name.toLowerCase())) throw new Error(what + ': two drawings of the set are called "' + entry.name + '". Give one of them another "name".'); taken.add(entry.name.toLowerCase()); drawings.push(entry); };
  set.drawings.forEach((item, index) => {
    const what = 'Drawing ' + (index + 1), entry = typeof item === 'string' ? {file: item} : onlyKeys(item, ['file', 'name', 'frame', 'frames', 'ninepatch', 'stretch'], what);
    if (typeof entry.file !== 'string' || !entry.file.trim()) throw new Error(what + ' needs "file": the drawing\'s file, as a path from the set file\'s folder.');
    const ninepatch = entry.ninepatch === undefined || entry.ninepatch === null ? null : margins(entry.ninepatch, what + ' "ninepatch"');
    if (entry.stretch !== undefined && entry.stretch !== null && (!STRETCH_WAYS.includes(entry.stretch) || !ninepatch)) throw new Error(what + ' "stretch" goes with "ninepatch" and is one of: ' + STRETCH_WAYS.join(', ') + '.');
    const stretch = entry.stretch ?? null;
    if (entry.frames !== undefined) {
      if (entry.name !== undefined || entry.frame !== undefined) throw new Error(what + ': give "frames" (a name for each frame) or "name" and "frame", not both.');
      if (!Array.isArray(entry.frames) || !entry.frames.length || entry.frames.length > 128) throw new Error(what + ' "frames" is a list of names, one for each frame of the drawing; null skips a frame.');
      entry.frames.forEach((frameName, at) => { if (frameName !== null) add({file: entry.file, name: entryName(frameName, what + ' frame ' + (at + 1) + ' name'), frame: at + 1, ninepatch, stretch}, what); });
    } else add({file: entry.file, name: entryName(entry.name ?? stemOf(entry.file), what + ' name'), frame: wholeNumber(entry.frame ?? 1, 1, 128, what + ' frame'), ninepatch, stretch}, what);
  });
  if (drawings.length > SET_LIMITS.drawings) throw new Error('A set holds up to ' + SET_LIMITS.drawings + ' drawings.');
  const atlas = onlyKeys(set.atlas ?? {}, ['columns', 'padding'], 'atlas'), sheet = onlyKeys(set.sheet ?? {}, ['scale', 'grounds'], 'sheet'), grounds = sheet.grounds ?? ['dark', 'bright', 'mid'];
  if (!Array.isArray(grounds) || !grounds.length || grounds.length > SET_LIMITS.grounds) throw new Error('sheet.grounds is a list of 1 to ' + SET_LIMITS.grounds + ' grounds: dark, bright, mid, checker or a colour.');
  const sizes = set.sizes ?? [];
  if (!Array.isArray(sizes) || sizes.some(size => !ENLARGE_FACTORS.includes(size)) || new Set(sizes).size !== sizes.length) throw new Error('"sizes" lists the larger sizes to write as well: [2], [4] or [2, 4].');
  const enlarge = set.enlarge ?? 'clean';
  if (!ENLARGE_RULES.includes(enlarge)) throw new Error('"enlarge" is one of: ' + ENLARGE_RULES.join(', ') + '.');
  return {format: SET_FORMAT, version: SET_VERSION, name, ...(typeof set.comment === 'string' ? {comment: set.comment} : {}), drawings,
    scale: wholeNumber(set.scale ?? 1, 1, SET_LIMITS.scale, 'scale'),
    atlas: {columns: wholeNumber(atlas.columns ?? 0, 0, SET_LIMITS.columns, 'atlas.columns'), padding: wholeNumber(atlas.padding ?? 0, 0, SET_LIMITS.padding, 'atlas.padding')},
    sheet: {scale: wholeNumber(sheet.scale ?? 0, 0, SET_LIMITS.sheetScale, 'sheet.scale'), grounds: grounds.map(item => ground(item, 'A ground'))},
    sizes: [...sizes].sort((a, b) => a - b), enlarge};
}
/** True when parsed JSON is a set rather than a drawing. */
export const looksLikePixelSet = value => typeof value === 'object' && value !== null && !Array.isArray(value) && (value.format === SET_FORMAT || (Array.isArray(value.drawings) && value.format === undefined));

/**
 * Lays pictures out on one atlas, in the order given, in rows. `columns: 0` tries every row width and keeps the
 * one that comes nearest to a square (36 icons of one size make 6 rows of 6).
 * `pictures` is [{name, width, height, pixels}]. Returns {pixels, width, height, cells: [{name, x, y, width, height}]}.
 */
export function buildAtlas(pictures, {columns = 0, padding = 0} = {}) {
  const lay = limit => {
    const cells = [];
    let x = 0, y = 0, rowHeight = 0, inRow = 0, width = 0;
    for (const item of pictures) {
      if (inRow && (columns ? inRow >= columns : x + item.width > limit)) { x = 0; y += rowHeight + padding; rowHeight = 0; inRow = 0; }
      cells.push({name: item.name, x, y, width: item.width, height: item.height});
      width = Math.max(width, x + item.width); rowHeight = Math.max(rowHeight, item.height); x += item.width + padding; inRow++;
    }
    return {cells, width, height: y + rowHeight};
  };
  let best = null;
  if (columns) best = lay(Infinity);
  else {
    // Every width a row can end at is tried; the squarest atlas wins, then the smallest, then the narrowest.
    const widest = Math.max(...pictures.map(item => item.width)), ends = new Set();
    let end = -padding;
    for (const item of pictures) { end += item.width + padding; if (end >= widest) ends.add(end); }
    for (const limit of ends) {
      const tried = lay(limit), better = !best || Math.max(tried.width, tried.height) < Math.max(best.width, best.height) || (Math.max(tried.width, tried.height) === Math.max(best.width, best.height) && tried.width * tried.height < best.width * best.height);
      if (better) best = tried;
    }
  }
  const {cells, width, height} = best, pixels = blank(width, height);
  pictures.forEach((item, index) => blit(pixels, width, height, item.pixels, item.width, item.height, cells[index].x, cells[index].y, {mode: 'replace'}));
  return {pixels, width, height, cells};
}
/** The JSON that goes with an atlas picture: where each drawing is. */
export function atlasList(name, image, atlas, scale, extras = {}) {
  return JSON.stringify({format: 'characterforge-pixel-atlas', version: 1, name, image, size: {width: atlas.width, height: atlas.height}, scale,
    sprites: atlas.cells.map(cell => ({name: cell.name, x: cell.x, y: cell.y, width: cell.width, height: cell.height, ...(extras[cell.name] || {})}))}, null, 2) + '\n';
}

const groundColour = name => name === 'checker' ? null : parseColor(GROUNDS[name] || name);
const isBright = colour => !colour || colour[0] * 0.299 + colour[1] * 0.587 + colour[2] * 0.114 > 140;
function paintGround(pixels, width, height, top, bottom, colour) {
  for (let y = top; y < bottom; y++) for (let x = 0; x < width; x++) {
    const shade = (Math.floor(x / 8) + Math.floor(y / 8)) % 2 ? 0x6b : 0x7d;
    setPixel(pixels, width, height, x, y, colour || [shade, shade + 8, shade + 12, 255]);
  }
}
function write(pixels, width, height, text, x, y, colour, scale, room) {
  // The name at twice the font's size when it fits under its picture, else at its own size, else with its middle
  // left out (icon_relic_compass becomes icon~ompass: names of one set differ at their ends).
  const fits = (count, size) => count * 6 * size - size <= room, size = fits(text.length, scale) ? scale : 1;
  let letters = text.length;
  while (letters > 1 && !fits(letters, size)) letters--;
  const head = Math.floor((letters - 1) / 3), shown = letters >= text.length ? text : letters < 4 ? text.slice(0, letters) : text.slice(0, head) + '~' + text.slice(text.length - (letters - 1 - head));
  const mask = textMask([...shown].map(character => character.charCodeAt(0) > 32 && character.charCodeAt(0) < 127 ? character : ' ').join(''), {font: '5x7', scaleX: size, scaleY: size});
  for (let my = 0; my < mask.height; my++) for (let mx = 0; mx < mask.width; mx++) if (mask.cells[my * mask.width + mx]) setPixel(pixels, width, height, x + mx, y + my, colour);
}
/**
 * Pictures side by side, enlarged, once on every ground, with their names under them on the first ground and a
 * strip at true size at the bottom. `pictures` is [{name, width, height, pixels}]. `scale: 0` picks the largest
 * enlargement that keeps the sheet within about 1280 x 1568 pixels. Returns {pixels, width, height, scale, grounds, cells}.
 */
export function contactSheet(pictures, {scale = 0, grounds = ['dark', 'bright', 'mid'], maxWidth = 1280, maxHeight = 1568} = {}) {
  const margin = 8, gap = 8, labelRoom = 20, colours = grounds.map(groundColour);
  const arrange = (factor, step) => {
    const rows = []; let row = null, x = margin;
    for (const item of pictures) {
      const w = item.width * factor;
      if (!row || (x + w + margin > maxWidth && row.items.length)) { row = {items: [], height: 0}; rows.push(row); x = margin; }
      row.items.push({item, x, width: w}); row.height = Math.max(row.height, item.height * factor); x += w + step;
    }
    return {rows, width: Math.max(...rows.map(line => line.items.at(-1).x + line.items.at(-1).width)) + margin};
  };
  const measure = factor => {
    const big = arrange(factor, gap), small = arrange(1, 4), bandHeight = labels => margin + big.rows.reduce((sum, row) => sum + row.height + (labels ? labelRoom : 0) + gap, 0);
    const stripHeight = margin + 12 + small.rows.reduce((sum, row) => sum + row.height + 4, 0) + margin;
    return {big, small, bandHeight, stripHeight, width: Math.max(big.width, small.width, 96), height: bandHeight(true) + bandHeight(false) * (colours.length - 1) + stripHeight};
  };
  let factor = scale;
  if (!factor) for (factor = 8; factor > 1; factor--) { const size = measure(factor); if (size.width <= maxWidth && size.height <= maxHeight) break; }
  const plan = measure(factor), {width, height} = plan, pixels = blank(width, height), cells = [];
  let top = 0;
  colours.forEach((colour, band) => {
    const bandHeight = plan.bandHeight(band === 0), ink = isBright(colour) ? [0x20, 0x22, 0x26, 255] : [0xd8, 0xd6, 0xcc, 255];
    paintGround(pixels, width, height, top, top + bandHeight, colour);
    let y = top + margin;
    for (const row of plan.big.rows) {
      for (const {item, x, width: w} of row.items) {
        blit(pixels, width, height, scaleNearest(item.pixels, item.width, item.height, factor), w, item.height * factor, x, y + row.height - item.height * factor);
        if (band === 0) { write(pixels, width, height, item.name, x, y + row.height + 4, ink, 2, w + gap - 4); cells.push({name: item.name, x, y: y + row.height - item.height * factor, width: w, height: item.height * factor}); }
      }
      y += row.height + (band === 0 ? labelRoom : 0) + gap;
    }
    top += bandHeight;
  });
  // The strip at true size, on the first ground: how the pictures read when they are small.
  paintGround(pixels, width, height, top, height, colours[0]);
  write(pixels, width, height, 'true size', margin, top + margin, isBright(colours[0]) ? [0x20, 0x22, 0x26, 255] : [0xd8, 0xd6, 0xcc, 255], 1, width);
  let y = top + margin + 12;
  for (const row of plan.small.rows) { for (const {item, x} of row.items) blit(pixels, width, height, item.pixels, item.width, item.height, x, y + row.height - item.height); y += row.height + 4; }
  return {pixels, width, height, scale: factor, grounds: grounds.map(name => GROUNDS[name] || name), cells};
}
/** How alike the outlines of two same-size pictures are, from 0 to 1: shared filled pixels over all filled pixels. */
export function silhouetteMatch(a, b) {
  let both = 0, either = 0;
  for (let at = 3; at < a.length; at += 4) { const inA = a[at] !== 0, inB = b[at] !== 0; if (inA && inB) both++; if (inA || inB) either++; }
  return either ? both / either : 0;
}
