// Enlarging pixel art by 2 or 4 with clean edges (the Scale2x rule, also called EPX): a diagonal staircase
// becomes a finer staircase instead of bigger blocks, straight edges stay straight, and no new colour is made.
// Pure, on straight-alpha RGBA8 buffers like pixels.js.
import {blank} from './pixels.js';

/** One pass of Scale2x: a picture twice as wide and twice as tall. */
export function scale2x(pixels, width, height) {
  const source = new Uint32Array(pixels.slice().buffer), out = blank(width * 2, height * 2), target = new Uint32Array(out.buffer);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const here = source[y * width + x], up = y ? source[(y - 1) * width + x] : here, down = y < height - 1 ? source[(y + 1) * width + x] : here, left = x ? source[y * width + x - 1] : here, right = x < width - 1 ? source[y * width + x + 1] : here;
    const at = y * 2 * width * 2 + x * 2, differs = up !== down && left !== right;
    target[at] = differs && left === up ? left : here;
    target[at + 1] = differs && up === right ? right : here;
    target[at + width * 2] = differs && left === down ? left : here;
    target[at + width * 2 + 1] = differs && down === right ? right : here;
  }
  return out;
}
/** Sizes a set can ask for and the rules to enlarge by: "clean" is Scale2x, "blocks" is plain squares. */
export const ENLARGE_FACTORS = Object.freeze([2, 4]), ENLARGE_RULES = Object.freeze(['clean', 'blocks']);
/** A picture enlarged by 2 or 4 with clean edges: {pixels, width, height}. */
export function enlargeClean(pixels, width, height, factor) {
  if (!ENLARGE_FACTORS.includes(factor)) throw new Error('Clean enlarging is by ' + ENLARGE_FACTORS.join(' or ') + '.');
  let out = scale2x(pixels, width, height);
  if (factor === 4) out = scale2x(out, width * 2, height * 2);
  return {pixels: out, width: width * factor, height: height * factor};
}
