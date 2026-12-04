// Pixel art as plain text: a palette of one-character keys and one row of characters per row of pixels.
// Small enough for a person or an AI agent to write by hand; converts exactly to and from the saved recipe.
//
//   name: Slime
//   size: 8x8
//   palette:
//     . transparent
//     g #38b764
//   frame 120
//     ..gggg..
//     ...
//
// A frame can also be built from drawing steps (steps.js), alone or mixed with typed rows, and a drawing can
// name a palette file instead of carrying the colours ("palette: palette.txt"). Steps are worked out here, so
// the recipe that comes out holds plain pixels and opens in the app like any other drawing.
import {blank, blit, parseColor, colorHex, setPixel, getPixel, isEmpty} from './pixels.js';
import {LIMITS, LOOP_MODES, validatePixelDocument, parsePixelDocument, documentToState, stateToDocument, flattenFrame} from './document.js';
import {isStepLine, applyStep, pointOf, STEPS} from './steps.js';
import {parseNinePatch, fitNinePatch} from './ninepatch.js';

// Characters handed out when a recipe is written as text. None of them starts a comment or looks like a setting.
const KEYS = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789@%&*+=?!$~^<>;[]{}()|-_';
/** How many colours (besides transparent) the text form can hold. */
export const TEXT_COLOR_LIMIT = KEYS.length;
const SETTINGS = ['name', 'size', 'loop', 'grid', 'scale', 'columns', 'ninepatch'];
const pair = (text, what, line) => { const match = /^(\d+)\s*x\s*(\d+)$/i.exec(text); if (!match) throw new Error(`Line ${line}: ${what} is written WIDTHxHEIGHT, for example 16x16.`); return [Number(match[1]), Number(match[2])]; };

/** True when the text is the plain-text form rather than JSON. */
export const looksLikePixelText = text => !/^\s*[{[]/.test(text);

const textLines = text => String(text).replace(/^﻿/, '').split(/\r?\n/).map((raw, index) => ({text: raw.trim(), line: index + 1})).filter(item => item.text && !item.text.startsWith('//'));
/** One palette line into the palette: "g #38b764", with an optional "// note" after the colour. */
function paletteEntry(item, where, palette) {
  const match = /^(\S)\s+(\S+)(?:\s+\/\/.*)?$/.exec(item);
  if (!match) throw new Error(`${where}: a palette line is one character, a space and a colour, for example "g #38b764".`);
  let color;
  if (/^(transparent|clear|none)$/i.test(match[2])) color = [0, 0, 0, 0];
  else try { color = parseColor(match[2]); } catch { throw new Error(`${where}: "${match[2]}" is not a colour. Write #rrggbb, #rrggbbaa or transparent.`); }
  if (match[1] === '.' && color[3]) throw new Error(`${where}: "." always means transparent. Use another character for this colour.`);
  if (palette.has(match[1]) && match[1] !== '.') throw new Error(`${where}: the character "${match[1]}" is already in the palette.`);
  palette.set(match[1], color);
}
/**
 * The text of a palette file into a palette (a Map of character -> [r, g, b, a]): palette lines, alone or after a
 * "palette:" line (so a drawing that shows the palette can be the file). `name` is how problems name the file.
 */
export function parsePaletteFile(text, name = 'the palette file', palette = new Map([['.', [0, 0, 0, 0]]])) {
  const lines = textLines(text), head = lines.findIndex(item => /^palette\s*:/i.test(item.text));
  for (const item of head < 0 ? lines : lines.slice(head + 1)) {
    if (/^frame\b/i.test(item.text)) break;
    paletteEntry(item.text, name + ', line ' + item.line, palette);
  }
  return palette;
}
function paletteFromFile(name, resolve, line, palette) {
  if (!resolve) throw new Error(`Line ${line}: this drawing names the palette file "${name}". Give the drawing as a file, or say which folder its files are in.`);
  let source;
  try { source = resolve(name); } catch (error) { throw new Error(`Line ${line}: ${error.message}`); }
  parsePaletteFile(source.text, name, palette);
  if (palette.size < 2) throw new Error(`Line ${line}: the palette file "${name}" holds no colours.`);
}
/**
 * The colours a file gives a drawing's palette, in the file's order, as '#rrggbb[aa]': a palette file, a drawing in
 * the text form (its palette is taken), or a saved recipe (.cfpixel.json). For the editor's "Load palette file".
 */
export function paletteColours(text, name = 'the palette file') {
  const colours = looksLikePixelText(text) ? [...parsePaletteFile(text, name).values()].filter(color => color[3]).map(colorHex) : parsePixelDocument(text).palette;
  const distinct = [...new Set(colours)];
  if (!distinct.length) throw new Error('The palette file "' + name + '" holds no colours.');
  if (distinct.length > LIMITS.palette) throw new Error('The palette file "' + name + '" holds ' + distinct.length + ' colours; a drawing\'s palette holds up to ' + LIMITS.palette + '.');
  return distinct;
}
/**
 * A palette as the text of a palette file: one character, a space and a colour per line. The characters are the
 * ones printPixelText gives the same palette, so a drawing printed as text and its palette file agree.
 */
export function printPaletteFile(palette, name = '') {
  const colours = [...new Set(palette.map(entry => colorHex(parseColor(entry))))].filter(hex => hex !== '#00000000');
  if (!colours.length) throw new Error('This palette holds no colours to save.');
  if (colours.length > KEYS.length) throw new Error('This palette has ' + colours.length + ' colours; a palette file holds up to ' + KEYS.length + ', one character each.');
  return ['// ' + (name ? 'Palette of ' + name : 'Palette') + ': one character, a space and a colour on each line.', '// A drawing takes it with the line "palette: <this file>".', ...colours.map((hex, index) => KEYS[index] + ' ' + hex)].join('\n') + '\n';
}

/** Plain text to a checked recipe. Every problem names its line. */
export function parsePixelText(text, options) { return parsePixelRecipe(text, options).document; }

/**
 * Plain text to {document, extras}. `document` is the checked recipe, with every drawing step worked out into
 * pixels. `extras` holds what the recipe has no place for: {ninePatch: {left, top, right, bottom, stretch} | null,
 * paletteFile, placed: [file names], warnings: [what a step could not do as written, with its line]}.
 * `resolve(name)` reads a file the text names (a palette file or a placed drawing) and returns
 * {text, id, resolve}; without it a text that names files is refused.
 */
export function parsePixelRecipe(text, {resolve = null, trail = []} = {}) {
  const lines = textLines(text), warnings = [];
  const settings = {name: 'Untitled sprite', loop: 'loop', scale: 1, columns: 0}, palette = new Map([['.', [0, 0, 0, 0]]]), frames = [], layerNames = [], placedFiles = new Map();
  let at = 0, width = 0, height = 0, grid = null, ninePatch = null, paletteFile = '';
  for (; at < lines.length; at++) {
    const {text: item, line} = lines[at], match = /^([a-z]+)\s*:\s*(.*)$/i.exec(item);
    if (!match || /^frame\b/i.test(item)) break;
    const key = match[1].toLowerCase(), value = match[2].trim();
    if (key === 'palette') { if (value) { paletteFromFile(value, resolve, line, palette); paletteFile = value; } at++; break; }
    if (!SETTINGS.includes(key)) throw new Error(`Line ${line}: "${match[1]}" is not a setting. Use: ${SETTINGS.join(', ')}, then "palette:".`);
    if (key === 'size') [width, height] = pair(value, 'size', line);
    else if (key === 'grid') grid = pair(value, 'grid', line);
    else if (key === 'loop') { if (!LOOP_MODES.includes(value)) throw new Error(`Line ${line}: loop is one of ${LOOP_MODES.join(', ')}.`); settings.loop = value; }
    else if (key === 'scale' || key === 'columns') { if (!/^\d+$/.test(value)) throw new Error(`Line ${line}: ${key} is a whole number.`); settings[key] = Number(value); }
    else if (key === 'ninepatch') { try { ninePatch = {margins: parseNinePatch(value), line}; } catch (error) { throw new Error(`Line ${line}: ${error.message}`); } }
    else settings.name = value;
  }
  if (!width) throw new Error('The text needs a line such as "size: 16x16" before the palette.');
  if (width > LIMITS.size || height > LIMITS.size || !height) throw new Error('A canvas is 1 to ' + LIMITS.size + ' pixels a side.');
  if (ninePatch) try { ninePatch = fitNinePatch(ninePatch.margins, width, height); } catch (error) { throw new Error(`Line ${ninePatch.line}: ${error.message}`); }
  for (; at < lines.length; at++) {
    const {text: item, line} = lines[at];
    if (/^frame\b/i.test(item)) break;
    paletteEntry(item, 'Line ' + line, palette);
  }
  if (at >= lines.length) throw new Error('The text has no frames. After the palette write "frame" and then ' + height + ' rows of ' + width + ' characters.');
  let frame = null, layer = null;
  const where = () => `frame ${frames.length}${layer.named ? ', layer "' + layer.name + '"' : ''}`;
  const finishLayer = line => { if (layer && layer.rows !== height && !(layer.rows === 0 && layer.steps)) throw new Error(`Line ${line}: ${where()} has ${layer.rows} rows; the canvas is ${height} tall.`); };
  const startLayer = (name, named, line) => {
    finishLayer(line);
    if (!layerNames.includes(name)) layerNames.push(name);
    if (frame.pictures.has(name)) throw new Error(`Line ${line}: frame ${frames.length} already has a layer called "${name}".`);
    layer = {name, named, rows: 0, steps: 0, patch: null, pixels: blank(width, height)};
    frame.pictures.set(name, layer.pixels);
  };
  // What a "place" step needs: another drawing by file name, or an earlier frame of this one.
  const placeFile = (name, number) => {
    if (!resolve) throw new Error('This drawing places the file "' + name + '". Give the drawing as a file, or say which folder its files are in.');
    let placed = placedFiles.get(name);
    if (!placed) {
      const source = resolve(name);
      if (trail.includes(source.id)) throw new Error('"' + name + '" places itself, directly or through another drawing.');
      if (trail.length >= 8) throw new Error('Drawings are placed inside each other more than 8 deep.');
      let document;
      try { document = looksLikePixelText(source.text) ? parsePixelRecipe(source.text, {resolve: source.resolve, trail: [...trail, source.id]}).document : parsePixelDocument(source.text); }
      catch (error) { throw new Error('"' + name + '": ' + error.message); }
      const state = documentToState(document);
      placed = {width: state.width, height: state.height, frames: state.frames.map((_, index) => flattenFrame(state, index))};
      placedFiles.set(name, placed);
    }
    if (number > placed.frames.length) throw new Error('"' + name + '" has ' + placed.frames.length + (placed.frames.length === 1 ? ' frame' : ' frames') + '; there is no frame ' + number + '.');
    return {width: placed.width, height: placed.height, pixels: placed.frames[number - 1]};
  };
  const placeFrame = number => {
    if (number >= frames.length) throw new Error('"place frame ' + number + '" needs an earlier frame; this is frame ' + frames.length + '.');
    const pixels = blank(width, height);
    for (const name of layerNames) if (frames[number - 1].pictures.has(name)) blit(pixels, width, height, frames[number - 1].pictures.get(name), width, height, 0, 0);
    return {width, height, pixels};
  };
  // A typed row after "rows X,Y": any length, placed at X,Y; "." leaves what is there.
  const patchRow = (characters, line) => {
    const {x, y, rows} = layer.patch;
    if (y + rows >= height) throw new Error(`Line ${line}: this row lies below the canvas; "rows ${x},${y}" has room for ${height - y} rows.`);
    if (x + characters.length > width) throw new Error(`Line ${line}: this row has ${characters.length} characters from column ${x}; the canvas is ${width} wide.`);
    characters.forEach((key, index) => {
      const color = palette.get(key);
      if (!color) throw new Error(`Line ${line}: "${key}" is not in the palette.`);
      if (color[3]) setPixel(layer.pixels, width, height, x + index, y + rows, color);
    });
    layer.patch.rows++;
  };
  for (; at < lines.length; at++) {
    const {text: item, line} = lines[at], characters = [...item];
    if (layer && layer.patch && !/\s/.test(item) && !/^frame$/i.test(item)) { patchRow(characters, line); continue; }
    if (layer) layer.patch = null;
    // Once a layer is built from steps, the word "frame" alone always starts the next frame.
    const isRow = characters.length === width && layer && layer.rows < height && characters.every(key => palette.has(key)) && !(layer.steps && !layer.rows && /^frame$/i.test(item));
    const frameMatch = !isRow && /^frame(?:\s+(\d+)\s*(?:ms)?)?$/i.exec(item), layerMatch = !isRow && /^layer\s+(.+)$/i.exec(item);
    if (frameMatch) { finishLayer(line); frame = {duration: frameMatch[1] ? Number(frameMatch[1]) : 100, pictures: new Map()}; frames.push(frame); layer = null; continue; }
    if (!frame) throw new Error(`Line ${line}: a frame starts with the word "frame", alone or with its time in milliseconds ("frame 120").`);
    if (layerMatch) { startLayer(layerMatch[1].trim().slice(0, 48), true, line); continue; }
    if (!isRow && isStepLine(item)) {
      if (!layer) startLayer('Layer 1', false, line);
      if (layer.rows > 0 && layer.rows < height) throw new Error(`Line ${line}: ${where()} has ${layer.rows} rows; the canvas is ${height} tall. Finish the rows before a step, or start a few rows at a place with "rows X,Y".`);
      try {
        if (/^rows\s/.test(item)) {
          const from = pointOf(item.split(/\s+/)[1]);
          if (!from || item.split(/\s+/).length !== 2 || from[0] < 0 || from[1] < 0 || from[0] >= width || from[1] >= height) throw new Error('A rows step is written "' + STEPS.rows[0] + '" with a pixel inside the ' + width + ' x ' + height + ' canvas, for example "' + STEPS.rows[1] + '".');
          layer.patch = {x: from[0], y: from[1], rows: 0};
        } else { layer.pixels = applyStep(item, {pixels: layer.pixels, width, height, palette, placeFile, placeFrame, warn: message => warnings.push(`Line ${line}: ${message}`)}); frame.pictures.set(layer.name, layer.pixels); }
      } catch (error) { throw new Error(`Line ${line}: ${error.message}`); }
      layer.steps++;
      continue;
    }
    if (!layer) startLayer('Layer 1', false, line);
    if (/\s/.test(item)) throw new Error(`Line ${line}: "${item.split(/\s+/)[0]}" is not a step, and a row of pixels has no spaces. Steps: ${Object.keys(STEPS).join(', ')}.`);
    if (characters.length !== width) throw new Error(`Line ${line}: this row has ${characters.length} characters; the canvas is ${width} wide.`);
    if (layer.rows >= height) throw new Error(`Line ${line}: frame ${frames.length} has more than ${height} rows. Start the next frame with "frame".`);
    const over = layer.steps > 0;
    characters.forEach((key, x) => {
      const color = palette.get(key);
      if (!color) throw new Error(`Line ${line}: "${key}" is not in the palette.`);
      if (color[3] || !over) setPixel(layer.pixels, width, height, x, layer.rows, color);
    });
    layer.rows++;
  }
  finishLayer(lines.at(-1).line);
  const ids = new Map(layerNames.map((name, index) => [name, 'layer-' + (index + 1)]));
  const state = {name: settings.name, width, height, layers: layerNames.map(name => ({id: ids.get(name), name, visible: true, opacity: 1})),
    frames: frames.map(item => ({duration: item.duration, cels: Object.fromEntries([...item.pictures].filter(([, pixels]) => !isEmpty(pixels)).map(([name, pixels]) => [ids.get(name), pixels]))})),
    palette: [...new Set([...palette.values()].filter(color => color[3]).map(colorHex))], animation: {loop: settings.loop}, grid: {width: grid ? grid[0] : Math.min(16, width), height: grid ? grid[1] : Math.min(16, height)},
    export: {scale: settings.scale, columns: settings.columns, frame: 0}, ...(ninePatch ? {ninePatch} : {}), ...(paletteFile ? {paletteFile} : {})};
  // The margins and the palette file's name are kept in the recipe too, so the app shows them; `extras` still carries
  // them for callers that read them there, with what a recipe has no place for (placed files, warnings).
  return {document: validatePixelDocument(stateToDocument(state)), extras: {ninePatch, paletteFile, placed: [...placedFiles.keys()], warnings}};
}

/** A recipe as plain text. Layer opacity and hidden layers have no text form; they are written as they look. */
export function printPixelText(document) {
  const state = documentToState(document), keys = new Map([['#00000000', '.']]);
  const keyFor = hex => { if (!keys.has(hex)) { if (keys.size > KEYS.length) throw new Error('This drawing has more than ' + KEYS.length + ' colours, too many for the text form. Use the JSON recipe.'); keys.set(hex, KEYS[keys.size - 1]); } return keys.get(hex); };
  for (const hex of state.palette) keyFor(hex);
  const layers = state.layers.filter(layer => layer.visible), single = layers.length <= 1, body = [];
  for (const frame of state.frames) {
    body.push('frame ' + frame.duration);
    for (const layer of layers.length ? layers : state.layers.slice(0, 1)) {
      if (!single) body.push('  layer ' + layer.name);
      const pixels = frame.cels[layer.id] ?? blank(state.width, state.height);
      for (let y = 0; y < state.height; y++) {
        let row = '';
        for (let x = 0; x < state.width; x++) { const color = getPixel(pixels, state.width, x, y); if (color[3] && layer.opacity < 1) color[3] = Math.max(1, Math.round(color[3] * layer.opacity)); row += keyFor(colorHex(color)); }
        body.push('  ' + row);
      }
    }
  }
  const head = ['name: ' + state.name, 'size: ' + state.width + 'x' + state.height];
  if (state.animation.loop !== 'loop') head.push('loop: ' + state.animation.loop);
  if (state.grid.width !== Math.min(16, state.width) || state.grid.height !== Math.min(16, state.height)) head.push('grid: ' + state.grid.width + 'x' + state.grid.height);
  if (state.export.scale !== 1) head.push('scale: ' + state.export.scale);
  if (state.export.columns) head.push('columns: ' + state.export.columns);
  if (state.ninePatch) head.push('ninepatch: ' + [state.ninePatch.left, state.ninePatch.top, state.ninePatch.right, state.ninePatch.bottom].join(' ') + (state.ninePatch.stretch && state.ninePatch.stretch !== 'both' ? ' ' + state.ninePatch.stretch : ''));
  head.push('palette:', ...[...keys].map(([hex, key]) => '  ' + key + ' ' + (key === '.' ? 'transparent' : hex)));
  // The colours are written out, since the characters here are this text's own; a note says which file they came from.
  if (state.paletteFile) head.push('  // The palette was taken from the file ' + state.paletteFile + '.');
  return [...head, ...body].join('\n') + '\n';
}
