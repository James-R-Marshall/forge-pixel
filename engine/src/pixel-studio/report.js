// What a drawing holds and what looks like a mistake in it: the report of the command line's `check` and
// `render`, and the notes the editor shows before an export. Pure, so both use the same sentences.
import {bounds, usedColors} from './pixels.js';
import {documentToState, flattenFrame} from './document.js';
import {checkNinePatch} from './ninepatch.js';

/**
 * Facts about a drawing that tell whether it came out as meant. `extras` (from the text reader) adds what the
 * text said beside the recipe: nine-patch margins, the palette file, placed drawings, warnings from steps.
 * A recipe that carries its own margins is checked by them when `extras` gives none.
 */
export function describeDrawing(document, extras = null) {
  const state = documentToState(document), pictures = state.frames.map((_, index) => flattenFrame(state, index)), colors = usedColors(pictures, 100000), warnings = [], notes = [];
  const frames = pictures.map((pixels, index) => { let filled = 0, soft = 0; for (let at = 3; at < pixels.length; at += 4) { if (pixels[at]) filled++; if (pixels[at] && pixels[at] < 255) soft++; } return {index, duration: state.frames[index].duration, filledPixels: filled, coverage: Number((filled / (state.width * state.height)).toFixed(3)), softPixels: soft, bounds: bounds(pixels, state.width, state.height)}; });
  for (const frame of frames) if (!frame.filledPixels) warnings.push('Frame ' + (frame.index + 1) + ' is empty.');
  for (let index = 1; index < pictures.length; index++) if (frames[index].filledPixels && pictures[index].every((value, at) => value === pictures[index - 1][at])) warnings.push('Frame ' + (index + 1) + ' is identical to frame ' + index + '; give it a longer time on the earlier frame instead, or change it.');
  if (colors.length > 255) warnings.push('The drawing uses ' + colors.length + ' colours. A GIF keeps the nearest 255.');
  if (frames.some(frame => frame.softPixels)) notes.push('Some pixels are partly transparent. PNG keeps that; a GIF makes them fully solid or fully clear.');
  if (state.layers.some(layer => !layer.visible)) notes.push('Hidden layers are left out of every export.');
  if (state.frames.length > 1) notes.push('The animation runs ' + state.frames.reduce((sum, frame) => sum + frame.duration, 0) + ' ms per pass (' + state.animation.loop + ').');
  const facts = {name: state.name, size: {width: state.width, height: state.height}, layers: state.layers.map(layer => ({name: layer.name, visible: layer.visible, opacity: layer.opacity})), frames, loop: state.animation.loop,
    colors: colors.slice(0, 64), colorCount: colors.length, grid: state.grid, export: state.export, warnings, notes};
  const margins = extras?.ninePatch ?? state.ninePatch ?? null, paletteFile = extras?.paletteFile || state.paletteFile || '';
  if (margins) { const check = checkNinePatch(pictures[state.export.frame], state.width, state.height, margins); facts.ninePatch = {...margins, stretchesWide: check.wide, stretchesTall: check.tall}; warnings.push(...check.problems); }
  if (extras?.warnings?.length) warnings.push(...extras.warnings);
  if (paletteFile) facts.paletteFile = paletteFile;
  if (extras?.placed?.length) facts.placed = extras.placed;
  return facts;
}
