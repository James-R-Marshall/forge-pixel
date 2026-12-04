#!/usr/bin/env node
// Pixel art from the command line, for AI agents and scripts: no app, no browser, no packages.
//   node src/pixel-studio/cli.mjs guide
// Every command prints JSON (except guide, example, text, document and tiles show, which print the thing asked
// for). A problem is printed as {"ok": false, "error": "..."} and the exit code is 1.
// The functions are exported so the MCP server (mcp.mjs) offers exactly the same abilities.
import {mkdir, readFile, writeFile, access} from 'node:fs/promises';
import {readFileSync} from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {blank, blit, scaleNearest, usedColors, extract, isEmpty, setPixel, parseColor} from './pixels.js';
import {PIXEL_EXTENSION, LIMITS, validatePixelDocument, pixelJSON, parsePixelDocument, newPixelDocument, documentToState, stateToDocument, setCel, addFrame, flattenFrame, safeStem} from './document.js';
import {TILESET_EXTENSION, newTileset, validateTileset, tilesetJSON, addTile, removeTile, updateTile, tilePixels, sliceTiles, tilesetAtlas} from './tiles.js';
import {parsePixelRecipe, printPixelText, looksLikePixelText} from './text.js';
import {exportFiles, PIXEL_EXPORT_FORMATS} from './server-adapter.js';
import {exportFiles as exportTileFiles, TILE_EXPORT_FORMATS} from './tiles-adapter.js';
import {encodePNG, decodePNG} from './png.js';
import {GUIDE, EXAMPLES, STEP_EXAMPLES} from './guide.js';
import {validatePixelSet, looksLikePixelSet, contactSheet as comparisonSheet, GROUNDS} from './sets.js';
import {describeDrawing} from './report.js';
import {SET_EXPORT_FORMATS, enlargedPNG, ninePatchFiles, setItems, describeSet, setFiles, sheetNote} from './set-export.js';

export {PIXEL_EXPORT_FORMATS, TILE_EXPORT_FORMATS, SET_EXPORT_FORMATS, EXAMPLES, STEP_EXAMPLES, describeDrawing};
const ALL_EXAMPLES = {...EXAMPLES, ...STEP_EXAMPLES};
const exists = file => access(file).then(() => true, () => false);
const decodeText = bytes => (bytes[0] === 0xff && bytes[1] === 0xfe ? bytes.toString('utf16le') : bytes.toString('utf8')).replace(/^﻿/, ''); // PowerShell 5 redirects as UTF-16
async function readTextFile(file) { return decodeText(await readFile(file).catch(() => { throw new Error('The file "' + file + '" could not be read.'); })); }
const sizePair = (text, what) => { const match = /^(\d+)x(\d+)$/i.exec(text || ''); if (!match) throw new Error(what + ' is written WIDTHxHEIGHT, for example 16x16.'); return [Number(match[1]), Number(match[2])]; };
export const readableJSON = value => JSON.stringify(value, null, 2);
/** Reads the files a drawing names (a palette file, a placed drawing), each from the folder of the file that names it. */
const fileResolver = base => name => {
  const file = path.resolve(base, name);
  let text;
  try { text = decodeText(readFileSync(file)); } catch { throw new Error('The file "' + name + '" could not be read (looked for ' + file + ').'); }
  return {text, id: file, resolve: fileResolver(path.dirname(file))};
};

/**
 * The text behind whatever the caller has: content given directly (anything with a line break or starting with
 * "{"), example:<id>, or the path of a file. Returns {text, base, id}: `base` is the folder that file names inside
 * the text are looked up in (the file's own folder; for content, `base` as given or the working folder).
 */
async function sourceText(source, base) {
  if (source && typeof source === 'object' && typeof source.text === 'string') return {text: source.text, base: source.base || base || process.cwd(), id: source.id || null};
  if (typeof source !== 'string' || !source.trim()) throw new Error('Give a drawing: its text, a saved recipe, example:<id>, or the path of a file.');
  if (source.startsWith('example:')) { const item = ALL_EXAMPLES[source.slice(8)]; if (!item) throw new Error('There is no example "' + source.slice(8) + '". Examples: ' + Object.keys(ALL_EXAMPLES).join(', ') + '.'); return {text: item.text, base: base || process.cwd(), id: null}; }
  if (!source.includes('\n') && !/^\s*\{/.test(source)) return {text: await readTextFile(source), base: path.dirname(path.resolve(source)), id: path.resolve(source)};
  return {text: source, base: base || process.cwd(), id: null};
}
const setIn = text => { if (looksLikePixelText(text)) return null; try { const value = JSON.parse(text); return looksLikePixelSet(value) ? value : null; } catch { return null; } };
function readDrawing({text, base, id}) {
  if (looksLikePixelText(text)) return parsePixelRecipe(text, {resolve: fileResolver(base), trail: id ? [id] : []});
  if (setIn(text)) throw new Error('This is a set of drawings, not one drawing. Use: set <file> --out <folder>.');
  const document = parsePixelDocument(text);
  // A saved recipe carries its margins and the name of its palette file itself (the editor writes them).
  return {document, extras: {ninePatch: document.ninePatch ?? null, paletteFile: document.paletteFile ?? '', placed: [], warnings: []}};
}
/**
 * A drawing with what its text says beyond the recipe: {document, extras: {ninePatch, paletteFile, placed}}.
 * `base` is the folder for file names inside a drawing given as text; a drawing given as a file uses its own folder.
 */
export async function loadDrawingFull(source, {base} = {}) { return readDrawing(await sourceText(source, base)); }
/**
 * A drawing from whatever the caller has: the text form or a saved recipe given directly (anything with a line
 * break or starting with "{"), example:<id>, or the path of a file holding either form. {text} is always content.
 */
export async function loadDrawing(source, options) { return (await loadDrawingFull(source, options)).document; }
/** The flat ground of a preview: dark, bright, mid or a colour; nothing (or "checker") keeps the checkered ground. */
function previewGround(value, what) {
  if (value === undefined || value === null || value === '' || value === 'checker') return null;
  try { return parseColor(GROUNDS[value] || value); } catch { throw new Error(what + ' is dark, bright, mid, checker or a colour such as #1b1613, not "' + value + '".'); }
}
/** Pictures side by side on a checkered ground (or a flat one), enlarged, so transparency and shape can be judged by eye. */
async function contactSheet(pictures, cellWidth, cellHeight, columns, scale, ground = null) {
  const gap = 1, rows = Math.ceil(pictures.length / columns), width = (cellWidth + gap) * columns + gap, height = (cellHeight + gap) * rows + gap, pixels = blank(width, height);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const cx = (x - gap) % (cellWidth + gap), cy = (y - gap) % (cellHeight + gap), inCell = x >= gap && y >= gap && cx < cellWidth && cy < cellHeight && Math.floor((y - gap) / (cellHeight + gap)) * columns + Math.floor((x - gap) / (cellWidth + gap)) < pictures.length;
    const shade = inCell ? ((Math.floor(cx / 2) + Math.floor(cy / 2)) % 2 ? 0x6b : 0x7d) : 0x22;
    setPixel(pixels, width, height, x, y, inCell && ground ? ground : [shade, shade + (inCell ? 8 : 6), shade + (inCell ? 12 : 10), 255]);
  }
  pictures.forEach((picture, index) => blit(pixels, width, height, picture, cellWidth, cellHeight, gap + (index % columns) * (cellWidth + gap), gap + Math.floor(index / columns) * (cellHeight + gap)));
  const factor = scale || Math.max(1, Math.min(16, Math.floor(1024 / width), Math.floor(768 / height)));
  return {data: await encodePNG(scaleNearest(pixels, width, height, factor), width * factor, height * factor), scale: factor};
}
/** A whole-number option such as --preview-scale; a missing one is 0 (the tool chooses). Anything else is refused by name. */
function wholeOption(value, min, max, what) {
  if (value === undefined || value === null || value === '') return 0;
  const number = Number(value);
  if (!Number.isInteger(number) || number < min || number > max) throw new Error(what + ' is a whole number from ' + Math.max(1, min) + ' to ' + max + ', not "' + value + '".');
  return number;
}
/** Writes the exports, the recipe, the preview picture and the report of a drawing into a folder. Returns the report. */
export async function renderDrawing(source, {out, format = 'all', scale, previewScale, frame, ground, base} = {}) {
  if (typeof out !== 'string' || !out) throw new Error('Give the folder to write into.');
  if (!PIXEL_EXPORT_FORMATS.includes(format)) throw new Error('The format is one of: ' + PIXEL_EXPORT_FORMATS.join(', ') + '.');
  const loaded = await loadDrawingFull(source, {base}), zoom = wholeOption(previewScale, 0, 64, 'The preview scale (--preview-scale)'), flat = previewGround(ground, 'The preview ground (--preview-ground)');
  let document = loaded.document;
  if (scale !== undefined && scale !== null) document = validatePixelDocument({...document, export: {...document.export, scale: Number(scale)}});
  if (frame !== undefined && frame !== null) {
    const number = Number(frame);
    if (!Number.isInteger(number) || number < 1 || number > document.frames.length) throw new Error('The frame (--frame) is a whole number from 1 to ' + document.frames.length + ', the number of frames in this drawing, not "' + frame + '".');
    document = validatePixelDocument({...document, export: {...document.export, frame: number - 1}});
  }
  const state = documentToState(document), slug = safeStem(document.name, 'pixel'), files = await exportFiles(document, {format, ninePatch: false});
  const previewWidth = ((state.width + 1) * state.frames.length + 1) * zoom, previewHeight = (state.height + 2) * zoom;
  if (previewWidth > 16384 || previewHeight > 16384) throw new Error('The preview would be ' + previewWidth + ' x ' + previewHeight + ' pixels at --preview-scale ' + zoom + ', more than a PNG holds here (16384 a side). Use a smaller scale.');
  const preview = await contactSheet(state.frames.map((_, index) => flattenFrame(state, index)), state.width, state.height, state.frames.length, zoom, flat), report = {ok: true, ...describeDrawing(document, loaded.extras)};
  files.push({name: slug + PIXEL_EXTENSION, data: pixelJSON(document)}, {name: slug + '-preview.png', data: preview.data});
  if (loaded.extras.ninePatch) {
    const picture = flattenFrame(state, state.export.frame), godot = format === 'godot' || format === 'all';
    if (godot && !files.some(file => file.name === slug + '.png')) files.push({name: slug + '.png', data: await enlargedPNG(picture, state.width, state.height, state.export.scale, 'The picture')});
    const extra = await ninePatchFiles(slug, picture, state.width, state.height, loaded.extras.ninePatch, {godot, image: slug + '.png', scale: state.export.scale});
    files.push(...extra.files); report.ninePatch.stretched = extra.stretched;
  }
  await mkdir(out, {recursive: true});
  for (const file of files) await writeFile(path.join(out, file.name), file.data);
  report.folder = path.resolve(out); report.files = files.map(file => file.name); report.preview = {file: slug + '-preview.png', scale: preview.scale, shows: 'every frame left to right on a ' + (flat ? 'flat' : 'checkered') + ' ground'};
  await writeFile(path.join(out, slug + '.report.json'), readableJSON(report) + '\n');
  return report;
}
/** A PNG as a drawing; `frame` ("16x16") cuts a sprite sheet into animation frames. Returns {document, frames, size, notes}. */
export async function importPicture(file, {frame, name} = {}) {
  if (typeof file !== 'string' || !file) throw new Error('Give the path of a PNG picture.');
  const image = await decodePNG(await readFile(file).catch(() => { throw new Error('The file "' + file + '" could not be read.'); }));
  const [width, height] = frame ? sizePair(frame, 'The frame size') : [image.width, image.height];
  if (width > LIMITS.size || height > LIMITS.size) throw new Error('A drawing is at most ' + LIMITS.size + ' pixels a side. Give a frame size (WIDTHxHEIGHT) to cut a sprite sheet into frames.');
  if (width > image.width || height > image.height || width < 1 || height < 1) throw new Error('The frame size does not fit the ' + image.width + ' x ' + image.height + ' picture.');
  const pieces = [], notes = [];
  for (let y = 0; y + height <= image.height; y += height) for (let x = 0; x + width <= image.width; x += width) pieces.push(extract(image.pixels, image.width, image.height, x, y, width, height));
  while (pieces.length > 1 && isEmpty(pieces.at(-1))) pieces.pop();
  if (pieces.length > LIMITS.frames) throw new Error('That gives ' + pieces.length + ' frames; a drawing has at most ' + LIMITS.frames + '.');
  if (image.width % width) notes.push('The picture is ' + image.width + ' pixels wide; frames ' + width + ' wide leave its last ' + (image.width % width) + ' columns out.');
  if (image.height % height) notes.push('The picture is ' + image.height + ' pixels tall; frames ' + height + ' tall leave its last ' + (image.height % height) + ' rows out.');
  let state = documentToState(newPixelDocument({name: name || path.basename(file).replace(/\.[^.]+$/, '').slice(0, 64), width, height, palette: usedColors(pieces, 64)}));
  pieces.forEach((pixels, index) => { if (index) state = addFrame(state); state = setCel(state, index, 'layer-1', pixels); });
  return {document: stateToDocument(state), frames: pieces.length, size: {width, height}, notes};
}
/** Writes a drawing to a file: the saved recipe when the name ends in .json, the text form otherwise. */
export async function writeDrawing(document, file) {
  await mkdir(path.dirname(path.resolve(file)), {recursive: true});
  await writeFile(file, /\.json$/i.test(file) ? pixelJSON(document) : printPixelText(document));
  return path.resolve(file);
}

// ---- sets -------------------------------------------------------------------------------------------------------
/** True when the source (a file, or JSON given directly) is a set of drawings rather than one drawing. */
export async function isSetSource(source) {
  if (typeof source === 'string' && source.startsWith('example:')) return false;
  try { return !!setIn((await sourceText(source)).text); } catch { return false; }
}
/** A set with every drawing loaded: {set, items: [{name, file, frame, width, height, pixels, ninePatch, paletteFile}]}. */
async function loadSet(source, {base} = {}) {
  const origin = await sourceText(source, base), value = setIn(origin.text);
  if (!value) throw new Error('This is not a set file. A set is JSON with a list of drawings: {"name": "icons", "drawings": ["axe.txt", "pick.txt"]}.');
  const set = validatePixelSet(value);
  return {set, items: await setItems(set, file => loadDrawingFull(path.resolve(origin.base, file)), file => path.resolve(origin.base, file))};
}
/** Facts about a set:  return {set, items};
}
/** Validates a set and every drawing in it and reports what it holds. */
export async function checkSet(source, options) { return describeSet(await loadSet(source, options)); }
/**
 * Renders every drawing of a set into a folder: each as its own PNG, one atlas with a JSON list of the rectangles,
 * Godot 4 resources (an AtlasTexture per drawing, a StyleBoxTexture per nine-patch piece), and always a contact
 * sheet that shows them all on a dark, a bright and a mid ground, a stretched preview of each nine-patch piece and
 * the report. Returns the report.
 */
export async function renderSet(source, {out, format = 'all', base} = {}) {
  if (typeof out !== 'string' || !out) throw new Error('Give the folder to write into.');
  if (!SET_EXPORT_FORMATS.includes(format)) throw new Error('The format is one of: ' + SET_EXPORT_FORMATS.join(', ') + '.');
  const {files, report, sheet, slug} = await setFiles(await loadSet(source, {base}), {format});
  await mkdir(out, {recursive: true});
  for (const file of files) await writeFile(path.join(out, file.name), file.data);
  report.folder = path.resolve(out); report.files = files.map(file => file.name);
  report.preview = sheetNote(slug, sheet);
  await writeFile(path.join(out, slug + '.report.json'), readableJSON(report) + '\n');
  return report;
}
/** Several drawings on one contact sheet, without a set file: to compare an axe with a pickaxe. Writes the PNG and returns what it shows. */
export async function sheetOf(sources, {out, scale, grounds} = {}) {
  if (!Array.isArray(sources) || !sources.length) throw new Error('Name the drawings to put on the sheet.');
  if (typeof out !== 'string' || !/\.png$/i.test(out)) throw new Error('Give the PNG file to write: --out <file.png>.');
  const set = validatePixelSet({drawings: ['x'], sheet: {scale: wholeOption(scale, 0, 16, 'The sheet scale (--scale)'), ...(grounds ? {grounds: String(grounds).split(',').map(item => item.trim())} : {})}});
  const items = [];
  for (const source of sources) {
    const {document} = await loadDrawingFull(source), state = documentToState(document);
    const stem = typeof source !== 'string' || source.includes('\n') ? state.name : source.startsWith('example:') ? source.slice(8) : path.basename(source).replace(/(\.cfpixel)?\.[^.]+$/i, '');
    state.frames.forEach((_, index) => items.push({name: stem + (state.frames.length > 1 ? ' ' + (index + 1) : ''), width: state.width, height: state.height, pixels: flattenFrame(state, index)}));
  }
  const sheet = comparisonSheet(items, set.sheet);
  await mkdir(path.dirname(path.resolve(out)), {recursive: true});
  await writeFile(out, await encodePNG(sheet.pixels, sheet.width, sheet.height));
  return {ok: true, file: path.resolve(out), size: {width: sheet.width, height: sheet.height}, scale: sheet.scale, grounds: sheet.grounds, shows: items.map(item => item.name)};
}
/** check for whatever was given: a drawing or a set. */
export async function checkAny(source, options) {
  if (await isSetSource(source)) return checkSet(source, options);
  const {document, extras} = await loadDrawingFull(source, options);
  return describeDrawing(document, extras);
}
/** render for whatever was given: a drawing or a set. Both reports name their picture as `preview.file`. */
export async function renderAny(source, options = {}) {
  if (!await isSetSource(source)) return renderDrawing(source, options);
  // A set carries its own scale, sheet scale and grounds; an option that would be ignored is refused instead.
  if ([options.scale, options.previewScale, options.frame, options.ground].some(value => value !== undefined && value !== null)) throw new Error('This is a set. Its scale, sheet scale and grounds are written in the set file; give only the folder and the format (' + SET_EXPORT_FORMATS.join(', ') + ').');
  return renderSet(source, {out: options.out, format: options.format, base: options.base});
}

// ---- tilesets ---------------------------------------------------------------------------------------------------
function checkSetFile(file) { if (typeof file !== 'string' || !file.endsWith(TILESET_EXTENSION)) throw new Error('A tileset file ends in ' + TILESET_EXTENSION + '.'); }
async function readTileset(file) {
  checkSetFile(file);
  if (!await exists(file)) throw new Error('The tileset "' + file + '" does not exist yet. Create it by adding a tile to it.');
  return validateTileset(JSON.parse(await readTextFile(file)));
}
async function writeTileset(file, tileset) { await mkdir(path.dirname(path.resolve(file)), {recursive: true}); await writeFile(file, tilesetJSON(tileset)); }
function findTile(tileset, wanted) {
  const text = String(wanted ?? ''), tile = tileset.tiles.find(item => item.id === text) || tileset.tiles.find(item => item.name === text) || (/^\d+$/.test(text) ? tileset.tiles[Number(text) - 1] : null);
  if (!tile) throw new Error('There is no tile "' + text + '" in ' + tileset.name + '. Name a tile by its id, its name or its number: ' + (tileset.tiles.map((item, index) => (index + 1) + ' ' + item.id + ' "' + item.name + '"').join(', ') || 'the tileset is empty') + '.');
  return tile;
}
const summary = tileset => ({name: tileset.name, tileSize: {width: tileset.tileWidth, height: tileset.tileHeight}, tiles: tileset.tiles.map((tile, index) => ({number: index + 1, id: tile.id, name: tile.name}))});
function tilePicture(state, frame) {
  if (!Number.isInteger(frame) || frame < 0 || frame >= state.frames.length) throw new Error('The frame is a number from 1 to ' + state.frames.length + '.');
  return flattenFrame(state, frame);
}
/** The tileset with another number of atlas columns, when one is asked for (0 is a near-square atlas). */
function withColumns(tileset, columns) { return columns === undefined || columns === null ? tileset : validateTileset({...tileset, columns: /^\d+$/.test(String(columns)) ? Number(columns) : columns}); }
/** Saves a drawing as a tile (or, with `slice`, as several) in a tileset file, creating the file if needed. */
export async function tilesAdd(file, source, {name, setName, tile: size, slice = false, frame = 1, columns} = {}) {
  checkSetFile(file);
  const document = await loadDrawing(source), state = documentToState(document), picture = tilePicture(state, Number(frame) - 1);
  let tileset = await exists(file) ? await readTileset(file) : null;
  const created = !tileset;
  if (!tileset) { const [tw, th] = size ? sizePair(size, 'The tile size') : [state.width, state.height]; tileset = newTileset({name: setName || path.basename(file, TILESET_EXTENSION).replace(/[-_]+/g, ' ').replace(/^./, letter => letter.toUpperCase()), tileWidth: tw, tileHeight: th}); }
  tileset = withColumns(tileset, columns);
  const before = tileset.tiles.length, {tileWidth: tw, tileHeight: th} = tileset;
  if (slice) {
    const pieces = sliceTiles(picture, state.width, state.height, tw, th);
    if (!pieces.length) throw new Error('Nothing is drawn to slice into ' + tw + ' x ' + th + ' tiles.');
    pieces.forEach((piece, index) => { tileset = addTile(tileset, piece.pixels, ((name || state.name) + ' ' + (index + 1)).slice(0, 48)); });
  } else {
    if (state.width !== tw || state.height !== th) throw new Error('This tileset holds ' + tw + ' x ' + th + ' tiles and the drawing is ' + state.width + ' x ' + state.height + '. Slice it into tiles, or use a drawing of the tile size.');
    if (isEmpty(picture)) throw new Error('Frame ' + frame + ' is empty; there is nothing to save as a tile.');
    tileset = addTile(tileset, picture, (name || state.name).slice(0, 48));
  }
  await writeTileset(file, tileset);
  return {ok: true, file: path.resolve(file), created, ...summary(tileset), added: tileset.tiles.slice(before).map(tile => ({id: tile.id, name: tile.name}))};
}
export async function tilesList(file) { return {ok: true, file: path.resolve(file), ...summary(await readTileset(file))}; }
/** Changes one tile: {rename: "New name"}, {replace: <drawing>} or {remove: true}. */
export async function tilesChange(file, wanted, {rename, replace, remove = false, frame = 1} = {}) {
  let tileset = await readTileset(file);
  const tile = findTile(tileset, wanted);
  if (remove) tileset = removeTile(tileset, tile.id);
  else if (replace !== undefined) {
    const state = documentToState(await loadDrawing(replace));
    if (state.width !== tileset.tileWidth || state.height !== tileset.tileHeight) throw new Error('This tileset holds ' + tileset.tileWidth + ' x ' + tileset.tileHeight + ' tiles and the drawing is ' + state.width + ' x ' + state.height + '.');
    tileset = updateTile(tileset, tile.id, {pixels: tilePicture(state, Number(frame) - 1), ...(rename ? {name: String(rename)} : {})});
  } else if (rename) tileset = updateTile(tileset, tile.id, {name: String(rename)});
  else throw new Error('Say what to change: a new name, a drawing to replace the tile with, or remove.');
  tileset = validateTileset(tileset);
  await writeTileset(file, tileset);
  return {ok: true, file: path.resolve(file), changed: {id: tile.id, was: tile.name, action: remove ? 'removed' : replace !== undefined ? 'replaced' : 'renamed'}, ...summary(tileset)};
}
/** One tile as a drawing, to look at or to edit and put back with replace. */
export async function tilesShow(file, wanted) {
  const tileset = await readTileset(file), tile = findTile(tileset, wanted);
  return stateToDocument(setCel(documentToState(newPixelDocument({name: tile.name, width: tileset.tileWidth, height: tileset.tileHeight, palette: usedColors(tilePixels(tileset, tile), 64)})), 0, 'layer-1', tilePixels(tileset, tile)));
}
/** Every tile of a tileset on a checkered ground, in atlas order, enlarged: what the tileset looks like. */
export async function tilesPicture(file, scale = 0) {
  const tileset = await readTileset(file), atlas = tilesetAtlas(tileset);
  return contactSheet(tileset.tiles.map(tile => tilePixels(tileset, tile)), tileset.tileWidth, tileset.tileHeight, atlas.columns, scale);
}
export async function tilesExport(file, {out, format = 'all', columns} = {}) {
  if (typeof out !== 'string' || !out) throw new Error('Give the folder to write into.');
  if (!TILE_EXPORT_FORMATS.includes(format)) throw new Error('The format is one of: ' + TILE_EXPORT_FORMATS.join(', ') + '.');
  const tileset = withColumns(await readTileset(file), columns), files = await exportTileFiles(tileset, {format}), atlas = tilesetAtlas(tileset);
  await mkdir(out, {recursive: true});
  for (const item of files) await writeFile(path.join(out, item.name), item.data);
  return {ok: true, folder: path.resolve(out), files: files.map(item => item.name), columns: atlas.columns, rows: atlas.rows, ...summary(tileset)};
}

// ---- the command line ------------------------------------------------------------------------------------------
// The options each command knows; 1 means the option takes a value. Anything else that starts with -- is refused,
// so a mistyped or unsupported option is never ignored without a word.
const OPTIONS = {
  guide: {'--out': 1}, examples: {}, example: {'--out': 1}, check: {'--base': 1}, text: {'--out': 1, '--base': 1}, document: {'--out': 1, '--base': 1},
  render: {'--out': 1, '--for': 1, '--scale': 1, '--preview-scale': 1, '--frame': 1, '--preview-ground': 1, '--base': 1},
  set: {'--out': 1, '--for': 1}, sheet: {'--out': 1, '--scale': 1, '--grounds': 1}, import: {'--out': 1, '--frame': 1, '--name': 1},
  'tiles add': {'--name': 1, '--set-name': 1, '--tile': 1, '--slice': 0, '--frame': 1, '--columns': 1}, 'tiles list': {}, 'tiles show': {'--out': 1}, 'tiles rename': {}, 'tiles replace': {'--frame': 1}, 'tiles remove': {}, 'tiles export': {'--out': 1, '--for': 1, '--columns': 1}
};
function refuseUnknownOptions(args) {
  const command = args[0] === 'tiles' ? 'tiles ' + args[1] : args[0], known = OPTIONS[command];
  if (!known) return;
  for (let at = 1; at < args.length; at++) {
    if (!/^--[a-z]/i.test(args[at])) continue;
    if (!(args[at] in known)) throw new Error('"' + command + '" has no option ' + args[at] + '. ' + (Object.keys(known).length ? 'Its options: ' + Object.keys(known).join(', ') + '.' : 'It takes no options.'));
    at += known[args[at]];
  }
}
async function main(args) {
  function option(name, fallback) { const at = args.indexOf(name); if (at < 0) return fallback; const value = args[at + 1]; args.splice(at, 2); if (value === undefined) throw new Error(name + ' needs a value.'); return value; }
  function flag(name) { const at = args.indexOf(name); if (at < 0) return false; args.splice(at, 1); return true; }
  /** A drawing argument: a file, example:<id>, or - for standard input. */
  async function source(value, base) {
    if (!value) throw new Error('Name a file to read, example:<id>, or - for standard input.');
    if (value.startsWith('example:')) return value;
    if (value !== '-') return {text: await readTextFile(value), base: path.dirname(path.resolve(value)), id: path.resolve(value)};
    const parts = []; for await (const part of process.stdin) parts.push(part);
    return {text: decodeText(Buffer.concat(parts)), base};
  }
  const print = value => console.log(readableJSON(value));
  async function output(text, file) { if (file) { await mkdir(path.dirname(path.resolve(file)), {recursive: true}); await writeFile(file, text); print({ok: true, file: path.resolve(file)}); } else process.stdout.write(text); }
  const commands = {
    async guide() { await output(GUIDE, option('--out')); },
    async examples() { print({ok: true, examples: Object.entries(EXAMPLES).map(([id, item]) => ({id, use: 'example:' + id, description: item.description})), withSteps: Object.entries(STEP_EXAMPLES).map(([id, item]) => ({id, use: 'example:' + id, description: item.description}))}); },
    async example() { const out = option('--out'), id = args[1] || 'slime', item = ALL_EXAMPLES[id]; if (!item) throw new Error('There is no example "' + id + '". Examples: ' + Object.keys(ALL_EXAMPLES).join(', ') + '.'); await output(item.text, out); },
    async check() { const base = option('--base'); print({ok: true, ...await checkAny(await source(args[1], base), {base})}); },
    async text() { const out = option('--out'), base = option('--base'); await output(printPixelText(await loadDrawing(await source(args[1], base))), out); },
    async document() { const out = option('--out'), base = option('--base'); await output(pixelJSON(await loadDrawing(await source(args[1], base))), out); },
    async render() {
      const out = option('--out'), format = option('--for'), scale = option('--scale'), previewScale = option('--preview-scale'), frame = option('--frame'), ground = option('--preview-ground'), base = option('--base');
      if (!out) throw new Error('render needs --out <folder>.');
      print(await renderAny(await source(args[1], base), {out, format: format ?? 'all', scale, previewScale, frame, ground}));
    },
    async set() {
      const out = option('--out'), format = option('--for', 'all');
      if (!args[1] || !out) throw new Error('set needs a set file and --out <folder>.');
      print(await renderSet(await source(args[1]), {out, format}));
    },
    async sheet() {
      const out = option('--out'), scale = option('--scale'), grounds = option('--grounds');
      if (args.length < 2 || !out) throw new Error('sheet needs one or more drawings and --out <file.png>.');
      print(await sheetOf(args.slice(1), {out, scale, grounds}));
    },
    async import() {
      const out = option('--out'), frame = option('--frame'), name = option('--name');
      if (!args[1] || !out) throw new Error('import needs a PNG file and --out <file>.');
      const result = await importPicture(args[1], {frame, name});
      print({ok: true, file: await writeDrawing(result.document, out), frames: result.frames, size: result.size, ...(result.notes.length ? {notes: result.notes} : {})});
    },
    async tiles() {
      const action = args[1], file = args[2];
      if (!['add', 'list', 'show', 'rename', 'replace', 'remove', 'export'].includes(action) || !file) throw new Error('Use: tiles add|list|show|rename|replace|remove|export <tileset file> ... (see the guide, section 5).');
      if (action === 'list') return print(await tilesList(file));
      if (action === 'export') { const out = option('--out'), format = option('--for', 'all'), columns = option('--columns'); if (!out) throw new Error('tiles export needs --out <folder>.'); return print(await tilesExport(file, {out, format, columns})); }
      if (action === 'add') { const options = {name: option('--name'), setName: option('--set-name'), tile: option('--tile'), slice: flag('--slice'), frame: option('--frame', '1'), columns: option('--columns')}; return print(await tilesAdd(file, await source(args[3]), options)); }
      if (action === 'show') { const out = option('--out'), document = await tilesShow(file, args[3]); return output(/\.json$/i.test(out || '') ? pixelJSON(document) : printPixelText(document), out); }
      if (action === 'remove') return print(await tilesChange(file, args[3], {remove: true}));
      if (action === 'rename') { if (!args[4]) throw new Error('tiles rename needs the tile and its new name.'); return print(await tilesChange(file, args[3], {rename: args[4]})); }
      const frame = option('--frame', '1');
      return print(await tilesChange(file, args[3], {replace: await source(args[4]), frame}));
    }
  };
  const command = commands[args[0]];
  if (!command) throw new Error((args[0] ? 'Unknown command "' + args[0] + '". ' : '') + 'Commands: ' + Object.keys(commands).join(', ') + '. Start with: node src/pixel-studio/cli.mjs guide');
  refuseUnknownOptions(args);
  await command();
}
export {main as runPixelCLI};
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try { await main(process.argv.slice(2)); }
  catch (error) { console.log(readableJSON({ok: false, error: error.message})); process.exitCode = 1; }
}
