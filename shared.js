// What the Pixel app's window (pixel.js), its command line (cli.mjs, kit.mjs) and the producer all go by: which kinds
// of item it keeps, how the old studio's file names stand for them, how a drawing is started, and the launcher's
// picture of one. It runs in a page and in Node alike; everything it does to pixels is the engine's own code.
import {blank, blit, scaleNearest} from './engine/src/pixel-studio/pixels.js';
import {PIXEL_EXTENSION, PALETTES, validatePixelDocument, newPixelDocument, documentToState, flattenFrame, slugFor} from './engine/src/pixel-studio/document.js';
import {TILESET_EXTENSION, tilesetAtlas} from './engine/src/pixel-studio/tiles.js';
import {encodePNG} from './engine/src/pixel-studio/png.js';
import {parsePixelRecipe, looksLikePixelText} from './engine/src/pixel-studio/text.js';
import {SET_FORMAT} from './engine/src/pixel-studio/sets.js';
import {EXAMPLES, STEP_EXAMPLES} from './engine/src/pixel-studio/guide.js';
import {STARTERS, BLANKS, HOMESTEAD_COLOURS} from './starters.js';

export const APP = 'pixel';
/** The kinds of item the app keeps: a drawing (a sprite, an animation, a tile, an interface piece), a tileset, a set of drawings. */
export const DRAWING = 'pixel', TILESET = 'tileset', SET = 'pixelset', KINDS = Object.freeze([DRAWING, TILESET, SET]);
export const KIND_WORDS = Object.freeze({[DRAWING]: 'drawing', [TILESET]: 'tileset', [SET]: 'set'});
export const SET_EXTENSION = '.cfset.json';
export const ALL_EXAMPLES = Object.freeze({...EXAMPLES, ...STEP_EXAMPLES});
export const PALETTE_IDS = Object.freeze(['homestead', ...Object.keys(PALETTES)]);
export {STARTERS, BLANKS, PIXEL_EXTENSION, TILESET_EXTENSION};

/**
 * The name the old studio knows an item by (it thinks in saved files). A drawing and a set go by their id, which
 * never changes, so a set still finds its drawings after one is renamed; a tileset goes by its name, as the studio's
 * Tiles panel works it out itself.
 */
export const fileOf = item => item.kind === TILESET ? slugFor(item.name) + TILESET_EXTENSION : item.id.split(':')[1] + (item.kind === SET ? SET_EXTENSION : PIXEL_EXTENSION);
/** The item a file name stands for, among a project's items, or null. */
export const itemOfFile = (items, file) => items.find(item => KINDS.includes(item.kind) && fileOf(item) === file) || null;
/** A name as a drawing can carry it (64 characters; an item's may be longer). */
export const drawingName = name => String(name ?? '').replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, 64) || 'Untitled sprite';

/** An empty drawing: its size, the tile grid shown over it, and a palette by id (homestead, forge32, pico8, ...). */
export function blankDocument({name, width = 32, height = 32, grid = 16, palette = 'homestead'} = {}) {
  if (!PALETTE_IDS.includes(palette)) throw new Error(`There is no palette "${palette}". Palettes: ${PALETTE_IDS.join(', ')}.`);
  const made = newPixelDocument({name: drawingName(name), width, height, palette: palette === 'homestead' ? [...HOMESTEAD_COLOURS] : palette});
  return validatePixelDocument({...made, grid: {width: Math.min(grid, width), height: Math.min(grid, height)}});
}

/**
 * A drawing from what was written: the text form (rows of pixels or drawing steps) or a saved recipe (JSON).
 * {document, extras}: extras carries what the text reader noticed (warnings from steps, placed drawings).
 * `name` renames it; `resolve` finds the files a text names (a palette file, a drawing it places).
 */
export function drawingFrom(text, {name, resolve = null} = {}) {
  if (typeof text !== 'string' || !text.trim()) throw new Error('Give a drawing: its text (size, palette and frames) or a saved recipe.');
  let document, extras = {warnings: [], placed: [], ninePatch: null, paletteFile: ''};
  if (looksLikePixelText(text)) ({document, extras} = parsePixelRecipe(text, resolve ? {resolve} : {}));
  else {
    let value;
    try { value = JSON.parse(text); } catch { throw new Error('That is neither a drawing written as text nor a saved recipe (JSON).'); }
    if (value?.format === SET_FORMAT) throw new Error('This is a set of drawings, not one drawing.');
    document = validatePixelDocument(value);
    extras = {...extras, ninePatch: document.ninePatch ?? null, paletteFile: document.paletteFile ?? ''};
  }
  if (name !== undefined) document = validatePixelDocument({...document, name: drawingName(name)});
  return {document, extras};
}

/**
 * What a new drawing starts as: "starter:<id>" (starters.js), "example:<id>" (the engine's examples),
 * "blank:<id>" (one of BLANKS) or a size, "16x32". Named `name`.
 */
export function startFrom(from, name, {palette = 'homestead'} = {}) {
  const asked = String(from || 'blank:sprite'), size = /^(\d{1,3})x(\d{1,3})$/i.exec(asked);
  if (size) return blankDocument({name, width: Number(size[1]), height: Number(size[2]), palette});
  const [kind, id] = asked.split(':');
  const none = (what, all) => { throw new Error(`There is no ${what} "${id ?? ''}". There are: ${all.join(', ')}.`); };
  if (kind === 'starter') return drawingFrom((STARTERS[id] || none('starter', Object.keys(STARTERS))).text, {name}).document;
  if (kind === 'example') return drawingFrom((ALL_EXAMPLES[id] || none('example', Object.keys(ALL_EXAMPLES))).text, {name}).document;
  if (kind === 'blank') { const made = BLANKS.find(b => b.id === id) || none('blank canvas', BLANKS.map(b => b.id)); return blankDocument({name, width: made.width, height: made.height, grid: made.grid, palette}); }
  throw new Error('Start from "starter:<id>", "example:<id>", "blank:<id>" or a size such as "16x32".');
}

// ---- pictures ----
const PAPER = [[232, 227, 214, 255], [222, 216, 201, 255]];
/**
 * A picture enlarged in whole pixels onto a quiet checkered card, as a PNG: the launcher's picture of an item, and
 * what a model looks at. The checker is the clear ground showing through.
 */
export async function cardPNG(pixels, width, height, {wide = 480, tall = 300, margin = 20, square = 10} = {}) {
  const card = blank(wide, tall);
  for (let y = 0; y < tall; y++) for (let x = 0; x < wide; x++) card.set(PAPER[(Math.floor(x / square) + Math.floor(y / square)) % 2], (y * wide + x) * 4);
  const factor = Math.max(1, Math.floor(Math.min((wide - margin * 2) / width, (tall - margin * 2) / height)));
  blit(card, wide, tall, scaleNearest(pixels, width, height, factor), width * factor, height * factor, Math.floor((wide - width * factor) / 2), Math.floor((tall - height * factor) / 2));
  return encodePNG(card, wide, tall);
}
/** The launcher's picture of a drawing: the frame its PNG export shows. */
export function drawingThumb(document) { const state = documentToState(document); return cardPNG(flattenFrame(state, Math.min(state.export.frame, state.frames.length - 1)), state.width, state.height); }
/** The launcher's picture of a tileset: its atlas. */
export function tilesetThumb(tileset) {
  if (!tileset.tiles.length) return cardPNG(blank(tileset.tileWidth, tileset.tileHeight), tileset.tileWidth, tileset.tileHeight);
  const atlas = tilesetAtlas(tileset);
  return cardPNG(atlas.pixels, atlas.width, atlas.height);
}
/**
 * Pictures side by side, enlarged, on a checkered ground (or a flat colour [r, g, b, a]): every frame of an
 * animation, every tile of a tileset. {pixels, width, height, scale}.
 */
export function stripOf(pictures, cellWidth, cellHeight, {columns = pictures.length, scale = 0, ground = null, most = 1024} = {}) {
  const gap = 1, across = Math.max(1, Math.min(columns, pictures.length)), rows = Math.ceil(pictures.length / across), width = (cellWidth + gap) * across + gap, height = (cellHeight + gap) * rows + gap, pixels = blank(width, height);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const cx = (x - gap) % (cellWidth + gap), cy = (y - gap) % (cellHeight + gap), inCell = x >= gap && y >= gap && cx < cellWidth && cy < cellHeight && Math.floor((y - gap) / (cellHeight + gap)) * across + Math.floor((x - gap) / (cellWidth + gap)) < pictures.length;
    const shade = inCell ? ((Math.floor(cx / 2) + Math.floor(cy / 2)) % 2 ? 0x6b : 0x7d) : 0x22;
    pixels.set(inCell && ground ? ground : [shade, shade + (inCell ? 8 : 6), shade + (inCell ? 12 : 10), 255], (y * width + x) * 4);
  }
  pictures.forEach((picture, index) => blit(pixels, width, height, picture, cellWidth, cellHeight, gap + (index % across) * (cellWidth + gap), gap + Math.floor(index / across) * (cellHeight + gap)));
  const factor = scale || Math.max(1, Math.min(16, Math.floor(most / width), Math.floor(most * 0.75 / height)));
  return {pixels: scaleNearest(pixels, width, height, factor), width: width * factor, height: height * factor, scale: factor};
}
