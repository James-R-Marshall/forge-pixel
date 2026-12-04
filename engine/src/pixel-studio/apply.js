// Drawing steps for the editor. The steps of the text form (steps.js) name colours by palette characters and
// change a whole layer; a person in the editor picks colours as colours and may have a selection. This file runs
// the very same steps for them, so a shape, an outline or a line of text comes out pixel for pixel as it does from
// a recipe: there is no second implementation in the app. Pure: no DOM, no files.
//
//   runStep(pixels, 32, 32, 'rect 2,2 12x8 #878073 #1b1613 round 3')
//   runStep(pixels, 32, 32, 'outline #1b1613 2 corners', {area: {x: 4, y: 4, width: 16, height: 16}})
import {applyStep} from './steps.js';
import {clonePixels, parseColor, colorHex, extract, blit} from './pixels.js';

const HEX = /^#[0-9a-f]{6}([0-9a-f]{2})?$/i;
// A step looks colours up by the word written in it. Here the word is the colour itself.
const COLOURS = Object.freeze({get: word => word === '.' ? [0, 0, 0, 0] : HEX.test(word) ? parseColor(word) : undefined});

/** A colour ([r, g, b, a]) as the word a step takes: "#rrggbb", "#rrggbbaa", or "." for transparent, which erases. */
export const colourWord = colour => !colour || !colour[3] ? '.' : colorHex(colour);

/**
 * Runs one drawing step on a copy of a picture and returns {pixels, warnings}. The step is written as in a
 * drawing's text form, with colours as "#rrggbb" (colourWord) instead of palette characters.
 *   area        {x, y, width, height}: the step sees only that rectangle, as if it were the whole canvas, and
 *               the rest of the picture stays as it is. Points in the step are then counted from the area's corner.
 *   placeFile   (name, frame) => {width, height, pixels}, for a "place" step
 *   placeFrame  (number) => {width, height, pixels}, for "place frame N"
 * A step that cannot be done is an Error that says why; a step that could not do all it says adds a warning.
 */
export function runStep(pixels, width, height, step, {area = null, placeFile, placeFrame} = {}) {
  const warnings = [], box = area ? {x: Math.max(0, area.x), y: Math.max(0, area.y), right: Math.min(width, area.x + area.width), bottom: Math.min(height, area.y + area.height)} : null;
  if (box && (box.right <= box.x || box.bottom <= box.y)) throw new Error('The selection lies outside the canvas.');
  const w = box ? box.right - box.x : width, h = box ? box.bottom - box.y : height;
  const source = box ? extract(pixels, width, height, box.x, box.y, w, h) : clonePixels(pixels);
  const made = applyStep(step, {pixels: source, width: w, height: h, palette: COLOURS, placeFile, placeFrame, warn: message => warnings.push(message)});
  if (!box) return {pixels: made, warnings};
  const out = clonePixels(pixels);
  blit(out, width, height, made, w, h, box.x, box.y, {mode: 'replace'});
  return {pixels: out, warnings};
}
/** Several steps one after the other, as lines of a drawing would run: {pixels, warnings}. */
export function runSteps(pixels, width, height, steps, options) {
  let current = pixels;
  const warnings = [];
  for (const step of steps) { const done = runStep(current, width, height, step, options); current = done.pixels; warnings.push(...done.warnings); }
  return {pixels: current === pixels ? clonePixels(pixels) : current, warnings};
}
