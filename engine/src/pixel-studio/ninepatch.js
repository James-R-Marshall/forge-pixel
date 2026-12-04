// Nine-patch interface pieces: a panel or a button whose corners keep their size while the edges and the middle
// stretch. The margins are written in the drawing ("ninepatch: 16 16 16 16": left top right bottom). This file
// checks that the stretched parts really are uniform, stretches a piece to any size the way a game engine does,
// and writes the Godot 4 StyleBoxTexture. Pure: no files, no DOM.
import {blank, blit, getPixel, colorHex, sameColor} from './pixels.js';

const SIDES = ['left', 'top', 'right', 'bottom'];
/** The ways a piece is meant to stretch: both, wide (only in width) or tall (only in height). */
export const STRETCH_WAYS = Object.freeze(['both', 'wide', 'tall']);
const HOW = 'four whole numbers, the margins left top right bottom, for example "ninepatch: 16 16 16 16"; one number sets all four. Add "wide" or "tall" for a piece that only stretches that way';
/** "16 16 16 16" (left top right bottom) or "16" (all four), with an optional "wide" or "tall", as {left, top, right, bottom, stretch}. */
export function parseNinePatch(text) {
  const words = String(text).trim().split(/[\s,]+/), stretch = STRETCH_WAYS.includes(words.at(-1)) ? words.pop() : 'both';
  if (![1, 4].includes(words.length) || words.some(value => !/^\d{1,3}$/.test(value))) throw new Error('ninepatch is ' + HOW + '.');
  const values = words.length === 1 ? [words[0], words[0], words[0], words[0]] : words;
  return {...Object.fromEntries(SIDES.map((side, index) => [side, Number(values[index])])), stretch};
}
/** Margins ({left, top, right, bottom, stretch} or [left, top, right, bottom]) checked against a picture of this size: at least one pixel of middle must remain. */
export function fitNinePatch(input, width, height, stretch) {
  const margins = Array.isArray(input) ? Object.fromEntries(SIDES.map((side, index) => [side, input[index]])) : input, way = stretch ?? margins?.stretch ?? 'both';
  if (!margins || typeof margins !== 'object' || SIDES.some(side => !Number.isInteger(margins[side]) || margins[side] < 0)) throw new Error('Nine-patch margins are four whole numbers: left, top, right, bottom.');
  if (!STRETCH_WAYS.includes(way)) throw new Error('A nine-patch stretches one of these ways: ' + STRETCH_WAYS.join(', ') + '.');
  if (margins.left + margins.right >= width) throw new Error('The nine-patch margins left ' + margins.left + ' and right ' + margins.right + ' leave no middle in a picture ' + width + ' wide.');
  if (margins.top + margins.bottom >= height) throw new Error('The nine-patch margins top ' + margins.top + ' and bottom ' + margins.bottom + ' leave no middle in a picture ' + height + ' tall.');
  return {left: margins.left, top: margins.top, right: margins.right, bottom: margins.bottom, stretch: way};
}
/**
 * Where a piece changes colour in a part that stretches: for every row, the first pixel between the left and the
 * right margin that differs from the row's first stretched pixel ({wide}), and the same down every column ({tall}).
 */
function stretchFaults(pixels, width, height, margins) {
  const {left, top, right, bottom} = margins, lastColumn = width - right - 1, lastRow = height - bottom - 1, wide = [], tall = [];
  for (let y = 0; y < height; y++) for (let x = left + 1; x <= lastColumn; x++) {
    if (sameColor(getPixel(pixels, width, x, y), getPixel(pixels, width, left, y))) continue;
    wide.push({x, y});
    break;
  }
  for (let x = 0; x < width; x++) for (let y = top + 1; y <= lastRow; y++) {
    if (sameColor(getPixel(pixels, width, x, y), getPixel(pixels, width, x, top))) continue;
    tall.push({x, y});
    break;
  }
  return {wide, tall};
}
/**
 * The pixels to point at when a piece does not stretch cleanly, for an editor that marks them on the picture:
 * [{x, y, way}], `way` being "wide" or "tall". Only the ways the piece is meant to stretch are listed, as in checkNinePatch.
 */
export function ninePatchMarks(pixels, width, height, margins) {
  const faults = stretchFaults(pixels, width, height, margins), stretch = margins.stretch || 'both';
  return [...(stretch !== 'tall' ? faults.wide.map(at => ({...at, way: 'wide'})) : []), ...(stretch !== 'wide' ? faults.tall.map(at => ({...at, way: 'tall'})) : [])];
}
/**
 * Does the piece stretch cleanly? Stretching in width repeats the middle columns, so every row must be one colour
 * across them; stretching in height repeats the middle rows, so every column must be one colour down them.
 * Returns {wide, tall, problems}: the two answers and, for each part that fails in a way the piece is meant to
 * stretch, a sentence that says where.
 */
export function checkNinePatch(pixels, width, height, margins) {
  const {left, top, right, bottom, stretch = 'both'} = margins, lastColumn = width - right - 1, lastRow = height - bottom - 1, problems = [];
  const part = (at, first, last, names) => at < first ? names[0] : at > last ? names[2] : names[1], found = {wide: new Map(), tall: new Map()};
  const note = (map, name, where) => { const entry = map.get(name) || {count: 0, first: where}; entry.count++; map.set(name, entry); };
  const faults = stretchFaults(pixels, width, height, margins);
  for (const {x, y} of faults.wide) note(found.wide, part(y, top, lastRow, ['top edge', 'middle', 'bottom edge']), 'row ' + y + ' changes at column ' + x + ' (' + colorHex(getPixel(pixels, width, left, y)) + ' to ' + colorHex(getPixel(pixels, width, x, y)) + ')');
  for (const {x, y} of faults.tall) note(found.tall, part(x, left, lastColumn, ['left edge', 'middle', 'right edge']), 'column ' + x + ' changes at row ' + y + ' (' + colorHex(getPixel(pixels, width, x, top)) + ' to ' + colorHex(getPixel(pixels, width, x, y)) + ')');
  const more = (count, what) => count > 1 ? ', and ' + (count - 1) + ' more ' + what + (count > 2 ? 's' : '') : '';
  if (stretch !== 'tall') for (const [name, entry] of found.wide) problems.push('The ' + name + ' does not stretch cleanly in width: ' + entry.first + more(entry.count, 'row') + '. Make each row one colour from column ' + left + ' to column ' + lastColumn + ', or move the detail into the left or right margin.');
  if (stretch !== 'wide') for (const [name, entry] of found.tall) problems.push('The ' + name + ' does not stretch cleanly in height: ' + entry.first + more(entry.count, 'column') + '. Make each column one colour from row ' + top + ' to row ' + lastRow + ', move the detail into the top or bottom margin, or write "wide" after the margins if the piece only stretches in width.');
  return {wide: found.wide.size === 0, tall: found.tall.size === 0, problems};
}
/** The piece at another size: corners kept, edges and middle stretched with hard pixels, as a game engine draws it. */
export function stretchNinePatch(pixels, width, height, margins, newWidth, newHeight) {
  const {left, top, right, bottom} = margins;
  if (!Number.isInteger(newWidth) || !Number.isInteger(newHeight) || newWidth < left + right + 1 || newHeight < top + bottom + 1) throw new Error('A nine-patch with these margins is at least ' + (left + right + 1) + ' x ' + (top + bottom + 1) + ' pixels.');
  const columns = Array.from({length: newWidth}, (_, x) => x < left ? x : x >= newWidth - right ? width - (newWidth - x) : left + Math.floor((x - left) * (width - left - right) / (newWidth - left - right)));
  const rows = Array.from({length: newHeight}, (_, y) => y < top ? y : y >= newHeight - bottom ? height - (newHeight - y) : top + Math.floor((y - top) * (height - top - bottom) / (newHeight - top - bottom)));
  const out = blank(newWidth, newHeight);
  for (let y = 0; y < newHeight; y++) for (let x = 0; x < newWidth; x++) { const from = (rows[y] * width + columns[x]) * 4; out.set(pixels.subarray(from, from + 4), (y * newWidth + x) * 4); }
  return out;
}
/**
 * The piece at three sizes on one picture: its own, and two larger ones in the ways it is meant to stretch
 * (both: twice as wide, then three times as wide and twice as tall). Returns {pixels, width, height, sizes}.
 */
export function ninePatchPreview(pixels, width, height, margins, ground = [0x5a, 0x60, 0x68, 255]) {
  const gap = 4, way = margins.stretch || 'both';
  const sizes = way === 'wide' ? [[width, height], [width * 2, height], [width * 3, height]] : way === 'tall' ? [[width, height], [width, height * 2], [width, height * 3]] : [[width, height], [width * 2, height], [width * 3, height * 2]];
  const places = way === 'tall' ? [[gap, gap], [gap * 2 + width, gap], [gap * 3 + width * 2, gap]] : way === 'wide' ? [[gap, gap], [gap, gap * 2 + height], [gap, gap * 3 + height * 2]] : [[gap, gap], [gap * 2 + width, gap], [gap, gap * 2 + height]];
  const sheetWidth = Math.max(...sizes.map(([w], index) => places[index][0] + w)) + gap, sheetHeight = Math.max(...sizes.map(([, h], index) => places[index][1] + h)) + gap, sheet = blank(sheetWidth, sheetHeight);
  for (let at = 0; at < sheet.length; at += 4) sheet.set(ground, at);
  sizes.forEach(([w, h], index) => blit(sheet, sheetWidth, sheetHeight, stretchNinePatch(pixels, width, height, margins, w, h), w, h, places[index][0], places[index][1]));
  return {pixels: sheet, width: sheetWidth, height: sheetHeight, sizes: sizes.map(([w, h]) => ({width: w, height: h}))};
}

const quote = text => '"' + String(text).replace(/\\/g, '\\\\').replace(/"/g, '\\"') + '"';
/**
 * Godot 4 StyleBoxTexture for a panel or a button (a "panel" or "normal" style in a theme). The picture is
 * named by a path relative to the .tres file. `region` ([x, y, width, height]) takes the piece out of an atlas.
 */
export function godotStyleBox(image, margins, {scale = 1, region = null} = {}) {
  const lines = ['[gd_resource type="StyleBoxTexture" load_steps=2 format=3]', '', '[ext_resource type="Texture2D" path=' + quote(image) + ' id="1_texture"]', '', '[resource]', 'texture = ExtResource("1_texture")'];
  for (const side of SIDES) lines.push('texture_margin_' + side + ' = ' + (margins[side] * scale).toFixed(1));
  if (region) lines.push('region_rect = Rect2(' + region.join(', ') + ')');
  return lines.join('\n') + '\n';
}
/** Godot 4 AtlasTexture: one picture out of an atlas, usable wherever a texture is (TextureRect, a Button's icon, Sprite2D). */
export function godotAtlasTexture(image, region) {
  return ['[gd_resource type="AtlasTexture" load_steps=2 format=3]', '', '[ext_resource type="Texture2D" path=' + quote(image) + ' id="1_atlas"]', '', '[resource]', 'atlas = ExtResource("1_atlas")', 'region = Rect2(' + region.join(', ') + ')', ''].join('\n');
}
