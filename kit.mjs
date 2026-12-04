// Pixel art in a project, for programs without hands: the command line (cli.mjs) and the producer
// (orchestrator/src/project.ts) both work through this, on the same items the Pixel app keeps and with the engine's
// own code (engine/src/pixel-studio). Nothing here needs the app or the server to be running.
//
//   const pixel = pixelKit(store);   pixel.create(folder, 'Slime', {from: 'starter:villager'});   pixel.look(folder, 'slime')
//
// Every function takes the project's folder first. A thing is named by its id (pixel:slime), the end of its id (slime)
// or its name. What is refused is thrown as a PixelError with words for a person.
import fs from 'node:fs';
import path from 'node:path';
import {APP, DRAWING, TILESET, SET, KINDS, KIND_WORDS, STARTERS, BLANKS, ALL_EXAMPLES, PALETTE_IDS, fileOf, itemOfFile, drawingName, drawingFrom, startFrom, drawingThumb, tilesetThumb, cardPNG, stripOf} from './shared.js';
import {HOMESTEAD_FILE} from './starters.js';
import {pixelJSON, validatePixelDocument, documentToState, flattenFrame, safeStem} from './engine/src/pixel-studio/document.js';
import {describeDrawing} from './engine/src/pixel-studio/report.js';
import {printPixelText} from './engine/src/pixel-studio/text.js';
import {parseColor, isEmpty} from './engine/src/pixel-studio/pixels.js';
import {encodePNG} from './engine/src/pixel-studio/png.js';
import {exportFiles, loadSetDocument, setJSON, PIXEL_EXPORT_FORMATS, INTERFACE_TARGETS} from './engine/src/pixel-studio/server-adapter.js';
import {exportFiles as exportTileFiles, TILE_EXPORT_FORMATS} from './engine/src/pixel-studio/tiles-adapter.js';
import {newTileset, validateTileset, tilesetJSON, addTile, removeTile, updateTile, tilePixels, sliceTiles, tilesetAtlas} from './engine/src/pixel-studio/tiles.js';
import {SET_FORMAT, SET_VERSION, GROUNDS, validatePixelSet, contactSheet} from './engine/src/pixel-studio/sets.js';
import {describeSet, SET_EXPORT_FORMATS} from './engine/src/pixel-studio/set-export.js';
import {GUIDE} from './engine/src/pixel-studio/guide.js';

export class PixelError extends Error {}
export {APP, DRAWING, TILESET, SET, KINDS, STARTERS, BLANKS, ALL_EXAMPLES, PALETTE_IDS};
export const DRAWING_FORMATS = Object.freeze([...PIXEL_EXPORT_FORMATS, ...Object.keys(INTERFACE_TARGETS)]);
export {TILE_EXPORT_FORMATS, SET_EXPORT_FORMATS};

/**
 * The manual of a drawing written as text: the engine's own, from its second section on (the form itself, steps,
 * text, palettes, parts, what reads well, nine-patch). Its sections about the old app's own command line are left
 * out; `forge guide` and the tools' own descriptions say how it is done here.
 */
export function drawingWords() {
  const cut = (from, to) => { const start = GUIDE.indexOf(from), end = to ? GUIDE.indexOf(to) : GUIDE.length; return start < 0 ? '' : GUIDE.slice(start, end < 0 ? GUIDE.length : end).trim(); };
  const form = cut('## 2. A drawing as text', '## 3. All commands'), reads = cut('What makes pixel art read well', '## 5. Tiles for later'), nine = cut('## 7. Panels and buttons: nine-patch', '## 8. Into Godot 4'), limits = cut('## 12. Limits and where things are', null).split('\n').filter(line => !/cli\.mjs|mcp\.mjs|docs\/pixel-studio|tests\/pixel-studio|src\/pixel-studio\/`/.test(line)).join('\n');
  return ['# Pixel art as text, in Forge', '',
    'A drawing is a few settings, a palette that gives each colour one character, and for every frame either rows of characters or drawing steps. Write it, then give it to the Pixel studio (forge pixel new / apply, or the producer\'s new_pixel / write_pixel); look at the result and read its report before you call it done.',
    '', 'In a project, a text may name the built-in palette file "homestead" (palette: homestead) and place other drawings of the project by name (place villager 0,0).', '',
    'The starters (forge pixel starters) are drawings in the cosy top-down farm style, written with these same steps: read one before writing your own.', '',
    form, '', '## What reads well', '', reads.replace(/^What makes pixel art read well at this size:\s*/, ''), '', nine.replace(/`check`, `render` and `set` test this\./, 'The report tests this.').replace(/\nTry it:.*$/s, ''), '', limits].join('\n').replace(/node src\/pixel-studio\/cli\.mjs /g, 'forge pixel file ').replace(/\(section \d+\)/g, '').replace(/, section \d+/g, '');
}

export function pixelKit(store) {
  const fail = text => { throw new PixelError(text); };
  const guarded = work => { try { return work(); } catch (error) { if (error instanceof PixelError || error?.constructor?.name === 'ProjectError') throw error; throw new PixelError(error.message); } };
  const view = folder => store.open(folder);
  const text = bytes => Buffer.from(bytes).toString('utf8');
  const bytesOf = data => typeof data === 'string' ? Buffer.from(data, 'utf8') : Buffer.from(data);

  /** An item of the Pixel app in a project, of one of `kinds`, by its id, the end of its id, or its name. */
  function find(folder, wanted, kinds = [DRAWING]) {
    const project = view(folder), key = String(wanted || '').toLowerCase(), mine = project.items.filter(item => kinds.includes(item.kind));
    return mine.find(item => item.id === wanted) || mine.find(item => item.id.split(':')[1] === key) || mine.find(item => item.name.toLowerCase() === key)
      || fail(`${project.name} has no ${kinds.map(kind => KIND_WORDS[kind]).join(' or ')} "${wanted ?? ''}". There ${mine.length === 1 ? 'is' : 'are'}: ${mine.map(item => item.id).join(', ') || 'none yet'}.`);
  }
  const read = (folder, item) => { const bytes = store.readFile(folder, item.id, 'item.json'); return bytes ? JSON.parse(text(bytes)) : null; };
  /** A drawing's recipe, checked; null when nothing is drawn yet. */
  const drawing = (folder, item) => { const kept = read(folder, item); return kept ? guarded(() => validatePixelDocument(kept)) : null; };
  const tileset = (folder, item) => { const kept = read(folder, item); return kept ? guarded(() => validateTileset(kept)) : newTileset({name: drawingName(item.name)}); };
  /** The files a text may name, in a project: the built-in palette file, and the project's own drawings to place. */
  const resolverIn = folder => function resolve(name) {
    const leaf = String(name).replace(/\\/g, '/').split('/').pop(), stem = leaf.replace(/(\.cfpixel)?\.[^.]+$/i, '');
    if (/^homestead(\.txt)?$/i.test(leaf)) return {text: HOMESTEAD_FILE, id: 'homestead', resolve};
    const item = find(folder, stem), kept = store.readFile(folder, item.id, 'item.json');
    if (!kept) fail(`${item.name} has nothing drawn yet, so it cannot be placed.`);
    return {text: text(kept), id: item.id, resolve};
  };
  /** Keeps a drawing as its item's recipe, with the launcher's picture. The drawing takes the item's name. */
  async function keep(folder, item, document) {
    const named = validatePixelDocument({...document, name: drawingName(item.name)}), written = store.writeFile(folder, item.id, 'item.json', Buffer.from(pixelJSON(named), 'utf8'), APP, KINDS);
    store.writeFile(folder, item.id, 'thumb.png', Buffer.from(await drawingThumb(named)), APP, KINDS);
    return {document: named, changed: written.changed};
  }
  async function keepTileset(folder, item, next) {
    const checked = validateTileset({...next, name: drawingName(item.name)});
    store.writeFile(folder, item.id, 'item.json', Buffer.from(tilesetJSON(checked), 'utf8'), APP, KINDS);
    store.writeFile(folder, item.id, 'thumb.png', Buffer.from(await tilesetThumb(checked)), APP, KINDS);
    return checked;
  }
  const facts = (item, document, extras = null) => ({id: item.id, name: item.name, ...describeDrawing(document, extras)});
  const tilesFacts = (item, set) => ({id: item.id, name: item.name, tileSize: {width: set.tileWidth, height: set.tileHeight}, tiles: set.tiles.map((tile, index) => ({number: index + 1, id: tile.id, name: tile.name}))});
  const frameOf = (state, frame) => { const number = Number(frame ?? 1); if (!Number.isInteger(number) || number < 1 || number > state.frames.length) fail(`The frame is a whole number from 1 to ${state.frames.length}, the number of frames in this drawing.`); return number - 1; };
  const groundOf = value => { if (value === undefined || value === null || value === '' || value === 'checker') return null; try { return parseColor(GROUNDS[value] || value); } catch { return fail(`The ground is dark, bright, mid, checker or a colour such as #4c8a3a, not "${value}".`); } };
  const scaleOf = (value, most, what) => { if (value === undefined || value === null || value === '') return 0; const number = Number(value); if (!Number.isInteger(number) || number < 1 || number > most) fail(`${what} is a whole number from 1 to ${most}.`); return number; };
  /** A set as its file lists it, with the project's drawings it names, ready for the engine: {set, bundle, uses}. */
  function bundleOf(folder, item) {
    const kept = read(folder, item) || fail(`${item.name} has no drawings in it yet.`), set = guarded(() => validatePixelSet(kept)), items = view(folder).items, recipes = {}, uses = [];
    for (const entry of set.drawings) {
      const owner = itemOfFile(items, entry.file); if (!owner || owner.kind !== DRAWING) fail(`${item.name} lists "${entry.file}", which is not a drawing of this project any more. Make the set again.`);
      recipes[entry.file] = drawing(folder, owner) || fail(`${owner.name} has nothing drawn yet.`); uses.push(owner.id);
    }
    return {set, bundle: {...kept, format: SET_FORMAT, recipes}, uses: [...new Set(uses)]};
  }

  return {
    find,
    /** Everything of the Pixel app a project holds. */
    list(folder) {
      const project = view(folder), of = kind => project.items.filter(item => item.kind === kind);
      return {
        drawings: of(DRAWING).map(item => { const document = drawing(folder, item); return {id: item.id, name: item.name, changed: item.changed, ...(document ? {size: `${document.width}x${document.height}`, frames: document.frames.length, layers: document.layers.length} : {started: false})}; }),
        tilesets: of(TILESET).map(item => { const set = tileset(folder, item); return {id: item.id, name: item.name, changed: item.changed, tileSize: `${set.tileWidth}x${set.tileHeight}`, tiles: set.tiles.length}; }),
        sets: of(SET).map(item => ({id: item.id, name: item.name, changed: item.changed, drawings: (read(folder, item)?.drawings || []).length})),
      };
    },
    /** The starters, the engine's examples, the empty canvases and the palettes a new drawing can start from. */
    starts: () => ({
      starters: Object.entries(STARTERS).map(([id, starter]) => ({from: 'starter:' + id, name: starter.name, kind: starter.kind, description: starter.description})),
      examples: Object.entries(ALL_EXAMPLES).map(([id, example]) => ({from: 'example:' + id, description: example.description})),
      blanks: BLANKS.map(made => ({from: 'blank:' + made.id, size: `${made.width}x${made.height}`, for: made.note})),
      palettes: PALETTE_IDS, sizes: 'or any size from 1x1 to 256x256, written "24x24"',
    }),
    /** One starter or example as text, to read or to start from: "starter:villager", "example:axe". */
    startText(from) {
      const [kind, id] = String(from || '').split(':'), found = kind === 'starter' ? STARTERS[id] : kind === 'example' ? ALL_EXAMPLES[id] : null;
      return found?.text || fail(`There is no "${from}". Starters: ${Object.keys(STARTERS).map(key => 'starter:' + key).join(', ')}. Examples: ${Object.keys(ALL_EXAMPLES).map(key => 'example:' + key).join(', ')}.`);
    },
    /**
     * A new drawing. `text` is the drawing itself (the text form, or a saved recipe); else `from` says what it starts
     * as ("starter:villager", "example:axe", "blank:tile", "16x32"), an empty 32 x 32 when nothing is said.
     */
    async create(folder, name, {from, text: written, palette, resolve} = {}) {
      const label = String(name ?? '').trim(); if (!label) fail('A drawing needs a name.');
      const made = guarded(() => written ? drawingFrom(written, {name: label, resolve: resolve || resolverIn(folder)}) : {document: startFrom(from, label, palette ? {palette} : {}), extras: null});
      const item = store.addItem(folder, {kind: DRAWING, name: label, app: APP}), {document} = await keep(folder, item, made.document);
      return facts(item, document, made.extras);
    },
    /** What a drawing holds: its size, layers, each frame's coverage and bounds, its colours, and what looks like a mistake. */
    inspect(folder, wanted) {
      const item = find(folder, wanted), document = drawing(folder, item);
      return document ? facts(item, document) : {id: item.id, name: item.name, started: false, note: 'Nothing is drawn yet: give it a drawing, or open it in Pixel.'};
    },
    /** A drawing as text: its palette and every frame as rows of characters (what steps made is written out as pixels). */
    text(folder, wanted) {
      const item = find(folder, wanted), document = drawing(folder, item) || fail(`${item.name} has nothing drawn yet.`);
      return guarded(() => printPixelText(document));
    },
    /** A drawing replaced by what was written (the text form or a saved recipe). It keeps its item's name. With dryRun, only checked. */
    async apply(folder, wanted, written, {dryRun = false, resolve} = {}) {
      const item = find(folder, wanted), made = guarded(() => drawingFrom(written, {name: item.name, resolve: resolve || resolverIn(folder)}));
      if (dryRun) return {...facts(item, made.document, made.extras), kept: false};
      const {document} = await keep(folder, item, made.document);
      return {...facts(item, document, made.extras), kept: true};
    },
    /**
     * A drawing, a tileset or a set as a picture to look at, enlarged: every frame left to right; every tile in atlas
     * order; a set's contact sheet. {png, about}: `about` says what it shows, with the drawing's report.
     */
    async look(folder, wanted, {scale, ground, frame} = {}) {
      const item = find(folder, wanted, KINDS), flat = groundOf(ground), zoom = scaleOf(scale, 32, 'The scale');
      if (item.kind === TILESET) {
        const set = tileset(folder, item); if (!set.tiles.length) fail(`${item.name} has no tiles yet.`);
        const strip = stripOf(set.tiles.map(tile => tilePixels(set, tile)), set.tileWidth, set.tileHeight, {columns: tilesetAtlas(set).columns, scale: zoom, ground: flat});
        return {png: await encodePNG(strip.pixels, strip.width, strip.height), about: {...tilesFacts(item, set), picture: `every tile in order, ${strip.scale}x, on a ${flat ? 'flat' : 'checkered'} ground`}};
      }
      if (item.kind === SET) {
        const loaded = await loadSetDocument(bundleOf(folder, item).bundle).catch(error => fail(error.message)), sheet = contactSheet(loaded.items, loaded.set.sheet), said = describeSet(loaded);
        return {png: await encodePNG(sheet.pixels, sheet.width, sheet.height), about: {id: item.id, name: item.name, ...said, picture: `every picture of the set, ${sheet.scale}x, once on each ground (${sheet.grounds.join(', ')})`}};
      }
      const document = drawing(folder, item) || fail(`${item.name} has nothing drawn yet.`), state = documentToState(document);
      const pictures = frame === undefined || frame === null || frame === '' ? state.frames.map((_, index) => flattenFrame(state, index)) : [flattenFrame(state, frameOf(state, frame))];
      const strip = stripOf(pictures, state.width, state.height, {scale: zoom, ground: flat});
      return {png: await encodePNG(strip.pixels, strip.width, strip.height), about: {...facts(item, document), picture: `${pictures.length === 1 ? (state.frames.length === 1 ? 'the drawing' : 'frame ' + (frameOf(state, frame) + 1)) : 'every frame, left to right'}, ${strip.scale}x, on a ${flat ? 'flat' : 'checkered'} ground (the checker is where it is clear)`}};
    },
    /**
     * The files of an export, not yet written: [{name, data}], with what was exported.
     * A drawing: png, sheet, gif, godot, all, or stylebox, text, palette. A tileset: png, godot, all. A set: png, atlas, godot, all.
     */
    async files(folder, wanted, {format = 'all', scale, frame} = {}) {
      const item = find(folder, wanted, KINDS);
      if (item.kind === TILESET) {
        if (!TILE_EXPORT_FORMATS.includes(format)) fail(`A tileset is exported as one of: ${TILE_EXPORT_FORMATS.join(', ')}.`);
        return {item, files: await exportTileFiles(tileset(folder, item), {format}).catch(error => fail(error.message))};
      }
      if (item.kind === SET) {
        if (!SET_EXPORT_FORMATS.includes(format)) fail(`A set is exported as one of: ${SET_EXPORT_FORMATS.join(', ')}.`);
        return {item, files: await exportFiles(bundleOf(folder, item).bundle, {format}).catch(error => fail(error.message))};
      }
      if (!DRAWING_FORMATS.includes(format)) fail(`A drawing is exported as one of: ${DRAWING_FORMATS.join(', ')}.`);
      let document = drawing(folder, item) || fail(`${item.name} has nothing drawn yet.`);
      const state = documentToState(document), size = scaleOf(scale, 16, 'The scale');
      document = validatePixelDocument({...document, export: {...document.export, ...(size ? {scale: size} : {}), ...(frame !== undefined && frame !== null && frame !== '' ? {frame: frameOf(state, frame)} : {})}});
      return {item, files: await exportFiles(document, {format}).catch(error => fail(error.message))};
    },
    /**
     * An export written: into the item's own folder in the project (a file there is kept unless `replace`), or into `out`,
     * any folder. {id, files, folder}.
     */
    async export(folder, wanted, {format = 'all', scale, frame, out, replace = false} = {}) {
      const {item, files} = await this.files(folder, wanted, {format, scale, frame});
      if (out) {
        const target = path.resolve(String(out)); fs.mkdirSync(target, {recursive: true});
        const there = files.filter(file => fs.existsSync(path.join(target, file.name))).map(file => file.name);
        if (there.length && !replace) fail(`${there.join(', ')} ${there.length === 1 ? 'is' : 'are'} already in ${target}. Say to replace ${there.length === 1 ? 'it' : 'them'}, or choose another folder.`);
        for (const file of files) fs.writeFileSync(path.join(target, file.name), bytesOf(file.data));
        return {id: item.id, files: files.map(file => file.name), folder: target};
      }
      // (beside the thing itself, in its own folder of the project: where the Pixel app's own Export writes)
      const there = store.itemFiles(folder, item.id).map(file => file.name), clash = files.filter(file => there.includes(file.name)).map(file => file.name);
      if (clash.length && !replace) fail(`${item.path} already has ${clash.join(', ')}. Say to replace ${clash.length === 1 ? 'it' : 'them'}.`);
      for (const file of files) store.writeFile(folder, item.id, file.name, bytesOf(file.data), APP, KINDS);
      return {id: item.id, files: files.map(file => `${item.path}/${file.name}`), folder: path.join(view(folder).path, item.path)};
    },
    /** The files an export would replace in the item's folder. */
    async wouldReplace(folder, wanted, options = {}) {
      const {item, files} = await this.files(folder, wanted, options), there = store.itemFiles(folder, item.id).map(file => file.name);
      return files.map(file => file.name).filter(name => there.includes(name));
    },

    // ---- tilesets: tiles of one size kept together, to stamp into drawings and to export as one atlas ----
    /**
     * A drawing saved as a tile of a tileset (made if there is none of that name). The whole drawing when it is the
     * tile size; with `slice`, a larger drawing cut into tiles, left to right, top to bottom, empty squares skipped.
     */
    async tilesAdd(folder, tilesetName, wanted, {name, slice = false, tile, frame} = {}) {
      const source = find(folder, wanted), document = drawing(folder, source) || fail(`${source.name} has nothing drawn yet.`), state = documentToState(document), picture = flattenFrame(state, frameOf(state, frame));
      const label = String(tilesetName ?? '').trim(); if (!label) fail('Name the tileset.');
      const project = view(folder), key = label.toLowerCase();
      let item = project.items.filter(other => other.kind === TILESET).find(other => other.id === label || other.id.split(':')[1] === key || other.name.toLowerCase() === key), created = false, set;
      if (item) set = tileset(folder, item);
      else {
        const size = tile ? /^(\d{1,3})x(\d{1,3})$/i.exec(String(tile)) || fail('The tile size is written WIDTHxHEIGHT, for example 16x16.') : null;
        set = guarded(() => newTileset({name: drawingName(label), tileWidth: size ? Number(size[1]) : slice ? state.grid.width : state.width, tileHeight: size ? Number(size[2]) : slice ? state.grid.height : state.height}));
        created = true;
      }
      const before = set.tiles.length, {tileWidth: tw, tileHeight: th} = set;
      if (slice) {
        const pieces = sliceTiles(picture, state.width, state.height, tw, th); if (!pieces.length) fail(`Nothing is drawn to slice into ${tw} x ${th} tiles.`);
        pieces.forEach((piece, index) => { set = guarded(() => addTile(set, piece.pixels, `${name || source.name} ${index + 1}`.slice(0, 48))); });
      } else {
        if (state.width !== tw || state.height !== th) fail(`${created ? 'A tileset of' : 'This tileset holds'} ${tw} x ${th} tiles and the drawing is ${state.width} x ${state.height}. Slice it into tiles, or use a drawing of the tile size.`);
        if (isEmpty(picture)) fail('That frame is empty; there is nothing to save as a tile.');
        set = guarded(() => addTile(set, picture, String(name || source.name).slice(0, 48)));
      }
      item ||= store.addItem(folder, {kind: TILESET, name: label, app: APP});
      set = await keepTileset(folder, item, set);
      return {...tilesFacts(item, set), created, added: set.tiles.slice(before).map(made => ({id: made.id, name: made.name}))};
    },
    tilesList(folder, wanted) { const item = find(folder, wanted, [TILESET]); return tilesFacts(item, tileset(folder, item)); },
    /** One tile changed: {rename: "New name"}, {replace: <a drawing of the tile size>} or {remove: true}. A tile is named by its id, its name or its number. */
    async tilesChange(folder, wanted, which, {rename, replace, remove = false, frame} = {}) {
      const item = find(folder, wanted, [TILESET]);
      let set = tileset(folder, item);
      const key = String(which ?? ''), tile = set.tiles.find(made => made.id === key) || set.tiles.find(made => made.name === key) || (/^\d+$/.test(key) ? set.tiles[Number(key) - 1] : null)
        || fail(`There is no tile "${key}" in ${item.name}. Its tiles: ${set.tiles.map((made, index) => `${index + 1} ${made.id} "${made.name}"`).join(', ') || 'none yet'}.`);
      if (remove) set = removeTile(set, tile.id);
      else if (replace !== undefined && replace !== null) {
        const source = find(folder, replace), document = drawing(folder, source) || fail(`${source.name} has nothing drawn yet.`), state = documentToState(document);
        if (state.width !== set.tileWidth || state.height !== set.tileHeight) fail(`This tileset holds ${set.tileWidth} x ${set.tileHeight} tiles and ${source.name} is ${state.width} x ${state.height}.`);
        set = updateTile(set, tile.id, {pixels: flattenFrame(state, frameOf(state, frame)), ...(rename ? {name: String(rename)} : {})});
      } else if (rename) set = updateTile(set, tile.id, {name: String(rename)});
      else fail('Say what to change: a new name, a drawing to replace the tile with, or remove.');
      set = await keepTileset(folder, item, set);
      return {...tilesFacts(item, set), changed: {id: tile.id, was: tile.name, action: remove ? 'removed' : replace !== undefined && replace !== null ? 'replaced' : 'renamed'}};
    },

    // ---- sets: drawings handled as one unit (a game's icons, its interface pieces) ----
    /**
     * A set made, or made again: the project's drawings named, in order, each as "<drawing>" or {drawing, name, frame}.
     * One PNG each, one atlas, a contact sheet to compare them on. {id, name, pictures, warnings, notes}.
     */
    async setMake(folder, name, drawings, {scale, sizes, grounds, columns, padding} = {}) {
      const label = String(name ?? '').trim(); if (!label) fail('Name the set.');
      if (!Array.isArray(drawings) || !drawings.length) fail('Name the drawings to put in the set.');
      const names = new Set(), entries = drawings.map(entry => {
        const asked = typeof entry === 'string' ? {drawing: entry} : entry || {}, owner = find(folder, asked.drawing), base = String(asked.name || owner.id.split(':')[1]).replace(/[^A-Za-z0-9_.-]/g, '_');
        let picture = base; for (let n = 2; names.has(picture.toLowerCase()); n++) picture = `${base}_${n}`;
        names.add(picture.toLowerCase());
        return {file: fileOf(owner), name: picture, frame: Number(asked.frame ?? 1), owner};
      });
      const set = guarded(() => validatePixelSet({format: SET_FORMAT, version: SET_VERSION, name: drawingName(label), drawings: entries.map(({file, name: picture, frame}) => ({file, name: picture, frame})),
        ...(scale ? {scale: Number(scale)} : {}), ...(sizes ? {sizes} : {}), ...(grounds ? {sheet: {grounds}} : {}), ...(columns !== undefined || padding !== undefined ? {atlas: {columns: Number(columns ?? 0), padding: Number(padding ?? 0)}} : {})}));
      const project = view(folder), key = label.toLowerCase(), uses = [...new Set(entries.map(entry => entry.owner.id))];
      let item = project.items.filter(other => other.kind === SET).find(other => other.id === label || other.id.split(':')[1] === key || other.name.toLowerCase() === key);
      // (checked as an export would work it out, before anything is kept)
      const recipes = Object.fromEntries(entries.map(entry => [entry.file, drawing(folder, entry.owner) || fail(`${entry.owner.name} has nothing drawn yet.`)]));
      const loaded = await loadSetDocument({...set, recipes}).catch(error => fail(error.message)), said = describeSet(loaded), sheet = contactSheet(loaded.items, loaded.set.sheet);
      item ||= store.addItem(folder, {kind: SET, name: label, app: APP, uses});
      store.writeFile(folder, item.id, 'item.json', Buffer.from(setJSON(set), 'utf8'), APP, KINDS);
      store.writeFile(folder, item.id, 'thumb.png', Buffer.from(await cardPNG(sheet.pixels, sheet.width, sheet.height)), APP, KINDS);
      store.updateItem(folder, item.id, {uses});
      return {id: item.id, name: item.name, ...said};
    },
    async setInspect(folder, wanted) {
      const item = find(folder, wanted, [SET]), loaded = await loadSetDocument(bundleOf(folder, item).bundle).catch(error => fail(error.message));
      return {id: item.id, name: item.name, ...describeSet(loaded)};
    },
  };
}
