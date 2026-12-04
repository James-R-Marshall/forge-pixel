// The pixel-art recipe (.cfpixel.json): a canvas, layers, animation frames and a palette.
// Pure and strict: the editor, the server adapter and the command-line tool validate with the same code.
import {decodePixels, encodePixels, isEmpty, parseColor, colorHex, blank, blit} from './pixels.js';
import {fitNinePatch} from './ninepatch.js';

export const PIXEL_FORMAT = 'characterforge-pixel', PIXEL_VERSION = 1, PIXEL_EXTENSION = '.cfpixel.json';
export const MAX_PIXEL_BYTES = 8 * 1024 * 1024;
export const LIMITS = Object.freeze({size: 256, layers: 16, frames: 128, palette: 256, minDuration: 20, maxDuration: 10000, pixelBudget: 4194304, scale: 16, columns: 64, name: 64});
export const LOOP_MODES = Object.freeze(['loop', 'pingpong', 'once']);
export const CANVAS_PRESETS = Object.freeze([8, 16, 24, 32, 48, 64, 96, 128]);

export const PALETTES = Object.freeze({
  forge32: {label: 'Forge 32', colors: ['#14121f', '#2b2a3d', '#4a4a63', '#74758d', '#a5a8b8', '#d5d8de', '#ffffff', '#3b2027', '#6b3a2e', '#a05b3a', '#d08a4f', '#f0c078', '#f9e6b4', '#7a1f3d', '#c2334a', '#ef6a5b', '#f7a58d', '#e8862e', '#f6c62f', '#1f4a3a', '#2f7d4a', '#5fb85a', '#b0dc6a', '#1f7a82', '#46c7b0', '#1d3461', '#2a5fa8', '#3f9be0', '#86d5f4', '#44286a', '#7a45a8', '#b77fd8']},
  pico8: {label: 'PICO-8', colors: ['#000000', '#1d2b53', '#7e2553', '#008751', '#ab5236', '#5f574f', '#c2c3c7', '#fff1e8', '#ff004d', '#ffa300', '#ffec27', '#00e436', '#29adff', '#83769c', '#ff77a8', '#ffccaa']},
  sweetie16: {label: 'Sweetie 16', colors: ['#1a1c2c', '#5d275d', '#b13e53', '#ef7d57', '#ffcd75', '#a7f070', '#38b764', '#257179', '#29366f', '#3b5dc9', '#41a6f6', '#73eff7', '#f4f4f4', '#94b0c2', '#566c86', '#333c57']},
  db32: {label: 'DawnBringer 32', colors: ['#000000', '#222034', '#45283c', '#663931', '#8f563b', '#df7126', '#d9a066', '#eec39a', '#fbf236', '#99e550', '#6abe30', '#37946e', '#4b692f', '#524b24', '#323c39', '#3f3f74', '#306082', '#5b6ee1', '#639bff', '#5fcde4', '#cbdbfc', '#ffffff', '#9badb7', '#847e87', '#696a6a', '#595652', '#76428a', '#ac3232', '#d95763', '#d77bba', '#8f974a', '#8a6f30']},
  gameboy: {label: 'Handheld green', colors: ['#0f380f', '#306230', '#8bac0f', '#9bbc0f']},
  gray8: {label: 'Greys', colors: ['#000000', '#242424', '#494949', '#6d6d6d', '#929292', '#b6b6b6', '#dbdbdb', '#ffffff']},
});

export const slugFor = name => String(name).normalize('NFKD').replace(/[^a-zA-Z0-9 _-]/g, '').trim().replace(/\s+/g, '-').toLowerCase().slice(0, 64) || 'sprite';
/** A file stem that Windows accepts (never a reserved device name). */
export const safeStem = (name, fallback = 'pixel') => { const stem = slugFor(name); return /^(con|prn|aux|nul|com[0-9]|lpt[0-9])$/i.test(stem) ? fallback + '-' + stem : stem; };

const isObject = value => typeof value === 'object' && value !== null && !Array.isArray(value);
export function onlyKeys(value, allowed, what) {
  if (!isObject(value)) throw new Error(what + ' must be an object.');
  for (const key of Object.keys(value)) if (!allowed.includes(key)) throw new Error(what + ' has an unknown field "' + key + '". Allowed: ' + allowed.join(', ') + '.');
  return value;
}
export function wholeNumber(value, min, max, what) {
  if (!Number.isInteger(value) || value < min || value > max) throw new Error(what + ' must be a whole number from ' + min + ' to ' + max + '.');
  return value;
}
export function cleanName(value, what, max = LIMITS.name) {
  if (typeof value !== 'string' || !value.trim() || value.length > max || /[\u0000-\u001f]/.test(value)) throw new Error(what + ' must be 1 to ' + max + ' characters of text.');
  return value;
}
export const cleanId = (value, what) => { if (typeof value !== 'string' || !/^[a-z0-9][a-z0-9_-]{0,31}$/.test(value)) throw new Error(what + ' must be 1 to 32 lower-case letters, digits, "-" or "_".'); return value; };
export function cleanPalette(value) {
  if (!Array.isArray(value) || value.length > LIMITS.palette) throw new Error('The palette is a list of at most ' + LIMITS.palette + ' colours.');
  const seen = new Set(), out = [];
  for (const entry of value) { const hex = colorHex(parseColor(entry)); if (!seen.has(hex)) { seen.add(hex); out.push(hex); } }
  return out;
}

/** Returns a checked, canonical copy of a pixel-art recipe, or throws with a message that names the problem. */
export function validatePixelDocument(input) {
  const doc = onlyKeys(input, ['format', 'version', 'name', 'width', 'height', 'layers', 'frames', 'palette', 'animation', 'grid', 'export', 'ninePatch', 'paletteFile'], 'The pixel art file');
  if (doc.format !== PIXEL_FORMAT) throw new Error('This is not a CharacterForge pixel art file.');
  if (doc.version !== PIXEL_VERSION) throw new Error('This pixel art file is version ' + doc.version + '; this app reads version ' + PIXEL_VERSION + '.');
  const name = cleanName(doc.name, 'The name'), width = wholeNumber(doc.width, 1, LIMITS.size, 'The width'), height = wholeNumber(doc.height, 1, LIMITS.size, 'The height');
  if (!Array.isArray(doc.layers) || !doc.layers.length || doc.layers.length > LIMITS.layers) throw new Error('A drawing has 1 to ' + LIMITS.layers + ' layers.');
  const ids = new Set(), layers = doc.layers.map((layer, index) => {
    const what = 'Layer ' + (index + 1);
    onlyKeys(layer, ['id', 'name', 'visible', 'opacity'], what);
    const id = cleanId(layer.id, what + ' id');
    if (ids.has(id)) throw new Error('Two layers share the id "' + id + '".');
    ids.add(id);
    const opacity = layer.opacity ?? 1;
    if (typeof opacity !== 'number' || !(opacity >= 0 && opacity <= 1)) throw new Error(what + ' opacity must be from 0 to 1.');
    if (layer.visible !== undefined && typeof layer.visible !== 'boolean') throw new Error(what + ' visible must be true or false.');
    return {id, name: cleanName(layer.name, what + ' name', 48), visible: layer.visible !== false, opacity: Math.round(opacity * 100) / 100};
  });
  if (!Array.isArray(doc.frames) || !doc.frames.length || doc.frames.length > LIMITS.frames) throw new Error('A drawing has 1 to ' + LIMITS.frames + ' frames.');
  let budget = 0;
  const frames = doc.frames.map((frame, index) => {
    const what = 'Frame ' + (index + 1);
    onlyKeys(frame, ['duration', 'cels'], what);
    const duration = wholeNumber(frame.duration ?? 100, LIMITS.minDuration, LIMITS.maxDuration, what + ' duration (milliseconds)'), cels = {};
    for (const [id, text] of Object.entries(onlyKeys(frame.cels ?? {}, [...ids], what + ' cels'))) {
      let pixels;
      try { pixels = decodePixels(text, width, height); } catch (error) { throw new Error(what + ', layer "' + id + '": ' + error.message); }
      if (isEmpty(pixels)) continue;
      budget += width * height;
      cels[id] = encodePixels(pixels);
    }
    return {duration, cels: Object.fromEntries(layers.filter(layer => cels[layer.id]).map(layer => [layer.id, cels[layer.id]]))};
  });
  if (budget > LIMITS.pixelBudget) throw new Error('This drawing is too large: ' + budget.toLocaleString('en-US') + ' pixels across all frames and layers (the limit is ' + LIMITS.pixelBudget.toLocaleString('en-US') + '). Use a smaller canvas or fewer frames.');
  const animation = onlyKeys(doc.animation ?? {}, ['loop'], 'animation'), loop = animation.loop ?? 'loop';
  if (!LOOP_MODES.includes(loop)) throw new Error('animation.loop is one of: ' + LOOP_MODES.join(', ') + '.');
  const grid = onlyKeys(doc.grid ?? {}, ['width', 'height'], 'grid'), settings = onlyKeys(doc.export ?? {}, ['scale', 'columns', 'frame'], 'export');
  // Two optional fields, written only by a drawing that uses them, so a drawing without them is the file it always was.
  const extra = {};
  if (doc.ninePatch !== undefined && doc.ninePatch !== null) extra.ninePatch = fitNinePatch(onlyKeys(doc.ninePatch, ['left', 'top', 'right', 'bottom', 'stretch'], 'ninePatch'), width, height);
  if (doc.paletteFile !== undefined && doc.paletteFile !== null && doc.paletteFile !== '') extra.paletteFile = cleanName(doc.paletteFile, 'paletteFile (the name of the palette file)', 255);
  return {
    format: PIXEL_FORMAT, version: PIXEL_VERSION, name, width, height, layers, frames,
    palette: cleanPalette(doc.palette ?? []),
    animation: {loop},
    grid: {width: wholeNumber(grid.width ?? Math.min(16, width), 1, LIMITS.size, 'grid.width'), height: wholeNumber(grid.height ?? Math.min(16, height), 1, LIMITS.size, 'grid.height')},
    export: {scale: wholeNumber(settings.scale ?? 1, 1, LIMITS.scale, 'export.scale'), columns: wholeNumber(settings.columns ?? 0, 0, LIMITS.columns, 'export.columns'), frame: Math.min(frames.length - 1, wholeNumber(settings.frame ?? 0, 0, LIMITS.frames - 1, 'export.frame'))},
    ...extra
  };
}
export const pixelJSON = input => JSON.stringify(validatePixelDocument(input), null, 1) + '\n';
export function parsePixelDocument(text) {
  let value;
  try { value = JSON.parse(text); } catch { throw new Error('This pixel art file is not valid JSON.'); }
  return validatePixelDocument(value);
}
export function newPixelDocument({name = 'Untitled sprite', width = 32, height = 32, palette = 'forge32'} = {}) {
  return validatePixelDocument({format: PIXEL_FORMAT, version: PIXEL_VERSION, name, width, height,
    layers: [{id: 'layer-1', name: 'Layer 1', visible: true, opacity: 1}], frames: [{duration: 100, cels: {}}],
    palette: Array.isArray(palette) ? palette : PALETTES[palette].colors, animation: {loop: 'loop'}, grid: {width: Math.min(16, width), height: Math.min(16, height)}, export: {scale: 1, columns: 0, frame: 0}});
}

// ---- working form -------------------------------------------------------------------------------------------
// While editing, pictures are decoded buffers. A state is never changed in place: every edit returns a new state
// that shares the untouched pictures with the old one, which makes undo cheap and comparison by identity possible.

export function documentToState(input) {
  const doc = validatePixelDocument(input);
  return {name: doc.name, width: doc.width, height: doc.height, layers: doc.layers, palette: doc.palette, animation: doc.animation, grid: doc.grid, export: doc.export,
    ...(doc.ninePatch ? {ninePatch: doc.ninePatch} : {}), ...(doc.paletteFile ? {paletteFile: doc.paletteFile} : {}),
    frames: doc.frames.map(frame => ({duration: frame.duration, cels: Object.fromEntries(Object.entries(frame.cels).map(([id, text]) => [id, decodePixels(text, doc.width, doc.height)]))}))};
}
export function stateToDocument(state) {
  return {format: PIXEL_FORMAT, version: PIXEL_VERSION, name: state.name, width: state.width, height: state.height, layers: state.layers.map(layer => ({...layer})),
    frames: state.frames.map(frame => ({duration: frame.duration, cels: Object.fromEntries(state.layers.filter(layer => frame.cels[layer.id] && !isEmpty(frame.cels[layer.id])).map(layer => [layer.id, encodePixels(frame.cels[layer.id])]))})),
    palette: [...state.palette], animation: {...state.animation}, grid: {...state.grid}, export: {...state.export, frame: Math.min(state.export.frame, state.frames.length - 1)},
    ...(state.ninePatch ? {ninePatch: {...state.ninePatch}} : {}), ...(state.paletteFile ? {paletteFile: state.paletteFile} : {})};
}
const nextId = (taken, prefix) => { for (let n = 1; ; n++) if (!taken.includes(prefix + n)) return prefix + n; };
const replaceAt = (list, index, value) => list.map((item, at) => at === index ? value : item);
const move = (list, from, to) => { const out = [...list], [item] = out.splice(from, 1); out.splice(to, 0, item); return out; };

/** The picture of one layer in one frame, or null when nothing is drawn there. */
export const celOf = (state, frame, layerId) => state.frames[frame]?.cels[layerId] ?? null;
export function setCel(state, frame, layerId, pixels) {
  const cels = {...state.frames[frame].cels};
  if (pixels && !isEmpty(pixels)) cels[layerId] = pixels; else delete cels[layerId];
  return {...state, frames: replaceAt(state.frames, frame, {...state.frames[frame], cels})};
}
export function addLayer(state, above = state.layers.length - 1, name) {
  if (state.layers.length >= LIMITS.layers) throw new Error('A drawing can have ' + LIMITS.layers + ' layers.');
  const id = nextId(state.layers.map(layer => layer.id), 'layer-'), layers = [...state.layers];
  layers.splice(above + 1, 0, {id, name: name || 'Layer ' + id.slice(6), visible: true, opacity: 1});
  return {...state, layers};
}
export function duplicateLayer(state, index) {
  const source = state.layers[index], added = addLayer(state, index, (source.name + ' copy').slice(0, 48)), copy = added.layers[index + 1];
  return {...added, layers: replaceAt(added.layers, index + 1, {...copy, visible: source.visible, opacity: source.opacity}),
    frames: added.frames.map(frame => frame.cels[source.id] ? {...frame, cels: {...frame.cels, [copy.id]: frame.cels[source.id]}} : frame)};
}
export function removeLayer(state, index) {
  if (state.layers.length <= 1) throw new Error('A drawing keeps at least one layer.');
  const id = state.layers[index].id;
  return {...state, layers: state.layers.filter((_, at) => at !== index), frames: state.frames.map(frame => { if (!frame.cels[id]) return frame; const cels = {...frame.cels}; delete cels[id]; return {...frame, cels}; })};
}
export const moveLayer = (state, from, to) => to < 0 || to >= state.layers.length || from === to ? state : {...state, layers: move(state.layers, from, to)};
export const updateLayer = (state, index, patch) => ({...state, layers: replaceAt(state.layers, index, {...state.layers[index], ...patch})});
/** Merges a layer into the one below it, in every frame. Both opacities are baked in, so the drawing looks the same. */
export function mergeLayerDown(state, index) {
  if (index <= 0) throw new Error('There is no layer below to merge into.');
  const upper = state.layers[index], lower = state.layers[index - 1];
  const frames = state.frames.map(frame => {
    if (!frame.cels[upper.id] && (!frame.cels[lower.id] || lower.opacity === 1)) return frame;
    const cels = {...frame.cels}, base = blank(state.width, state.height);
    for (const layer of [lower, upper]) if (cels[layer.id]) blit(base, state.width, state.height, cels[layer.id], state.width, state.height, 0, 0, {opacity: layer.opacity});
    delete cels[upper.id];
    if (isEmpty(base)) delete cels[lower.id]; else cels[lower.id] = base;
    return {...frame, cels};
  });
  return {...state, layers: state.layers.filter((_, at) => at !== index).map(layer => layer.id === lower.id ? {...layer, opacity: 1} : layer), frames};
}
export function addFrame(state, after = state.frames.length - 1, copyOf = null) {
  if (state.frames.length >= LIMITS.frames) throw new Error('A drawing can have ' + LIMITS.frames + ' frames.');
  const source = copyOf === null ? null : state.frames[copyOf], frames = [...state.frames];
  frames.splice(after + 1, 0, source ? {duration: source.duration, cels: {...source.cels}} : {duration: state.frames[Math.max(0, after)]?.duration ?? 100, cels: {}});
  return {...state, frames};
}
export function removeFrame(state, index) {
  if (state.frames.length <= 1) throw new Error('A drawing keeps at least one frame.');
  return {...state, frames: state.frames.filter((_, at) => at !== index)};
}
export const moveFrame = (state, from, to) => to < 0 || to >= state.frames.length || from === to ? state : {...state, frames: move(state.frames, from, to)};
export const setFrameDuration = (state, index, duration) => ({...state, frames: replaceAt(state.frames, index, {...state.frames[index], duration})});
export const setAllDurations = (state, duration) => ({...state, frames: state.frames.map(frame => ({...frame, duration}))});
/** Applies `change(pixels, width, height)` to every picture; used for canvas-wide resize, flips and turns. */
export function mapCels(state, width, height, change) {
  // Nine-patch margins stay while they still leave a middle in the new size; otherwise the drawing stops being a nine-patch piece.
  let ninePatch = null;
  if (state.ninePatch) try { ninePatch = fitNinePatch(state.ninePatch, width, height); } catch { ninePatch = null; }
  const {ninePatch: before, ...rest} = state;
  return {...rest, ...(ninePatch ? {ninePatch} : {}), width, height, grid: {width: Math.min(state.grid.width, width), height: Math.min(state.grid.height, height)},
    frames: state.frames.map(frame => ({...frame, cels: Object.fromEntries(Object.entries(frame.cels).map(([id, pixels]) => [id, change(pixels, state.width, state.height)]).filter(([, pixels]) => !isEmpty(pixels)))}))};
}
/** One frame as a single picture: the visible layers, bottom to top, with their opacity. */
export function flattenFrame(state, index, {includeHidden = false} = {}) {
  const out = blank(state.width, state.height), frame = state.frames[index];
  for (const layer of state.layers) {
    if ((!layer.visible && !includeHidden) || !frame.cels[layer.id]) continue;
    blit(out, state.width, state.height, frame.cels[layer.id], state.width, state.height, 0, 0, {opacity: layer.opacity});
  }
  return out;
}
/** The order frames are shown in for one pass: ping-pong plays forward, then back without repeating the ends. */
export function playbackOrder(count, loop) {
  const order = Array.from({length: count}, (_, index) => index);
  if (loop === 'pingpong' && count > 2) for (let index = count - 2; index >= 1; index--) order.push(index);
  return order;
}

export function createHistory(initial, limit = 100) {
  let past = [], present = initial, future = [];
  return {
    get present() { return present; }, get canUndo() { return past.length > 0; }, get canRedo() { return future.length > 0; },
    push(next) { if (next === present) return false; past.push(present); if (past.length > limit) past.shift(); present = next; future = []; return true; },
    undo() { if (!past.length) return false; future.push(present); present = past.pop(); return true; },
    redo() { if (!future.length) return false; past.push(present); present = future.pop(); return true; },
    reset(state) { past = []; future = []; present = state; }
  };
}
