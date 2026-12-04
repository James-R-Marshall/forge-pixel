// Pure pixel operations on straight-alpha RGBA8 buffers (Uint8ClampedArray, row-major, 4 bytes per pixel).
// Nothing here touches the DOM, so the editor, the server adapters, the command-line tool and the tests share it.

export const blank = (width, height) => new Uint8ClampedArray(width * height * 4);
export const clonePixels = pixels => new Uint8ClampedArray(pixels);

/** '#rrggbb' or '#rrggbbaa' to [r, g, b, a]. A fully transparent colour is always [0, 0, 0, 0]. */
export function parseColor(text) {
  const match = /^#([0-9a-f]{6})([0-9a-f]{2})?$/i.exec(String(text));
  if (!match) throw new Error('A colour is written #rrggbb or #rrggbbaa.');
  const value = parseInt(match[1], 16), alpha = match[2] ? parseInt(match[2], 16) : 255;
  return alpha === 0 ? [0, 0, 0, 0] : [value >> 16, (value >> 8) & 255, value & 255, alpha];
}
export function colorHex(color) {
  const hex = value => value.toString(16).padStart(2, '0'), alpha = color[3] ?? 255;
  if (alpha === 0) return '#00000000';
  return '#' + hex(color[0]) + hex(color[1]) + hex(color[2]) + (alpha === 255 ? '' : hex(alpha));
}
export const sameColor = (a, b) => a[3] === b[3] && (a[3] === 0 || (a[0] === b[0] && a[1] === b[1] && a[2] === b[2]));

export function getPixel(pixels, width, x, y) {
  const at = (y * width + x) * 4;
  return [pixels[at], pixels[at + 1], pixels[at + 2], pixels[at + 3]];
}
/** Replaces one pixel. Outside the canvas nothing happens, unless `wrap` carries it to the other side. */
export function setPixel(pixels, width, height, x, y, color, wrap = false) {
  if (wrap) { x = ((x % width) + width) % width; y = ((y % height) + height) % height; }
  else if (x < 0 || y < 0 || x >= width || y >= height) return;
  const at = (y * width + x) * 4;
  if (color[3] === 0) { pixels[at] = pixels[at + 1] = pixels[at + 2] = pixels[at + 3] = 0; return; }
  pixels[at] = color[0]; pixels[at + 1] = color[1]; pixels[at + 2] = color[2]; pixels[at + 3] = color[3];
}
/** A square brush mark of `size` pixels around (x, y). */
export function dab(pixels, width, height, x, y, size, color, wrap = false) {
  const start = -Math.floor((size - 1) / 2);
  for (let dy = 0; dy < size; dy++) for (let dx = 0; dx < size; dx++) setPixel(pixels, width, height, x + start + dx, y + start + dy, color, wrap);
}
/** Every pixel on the straight line between two points, both ends included. */
export function linePoints(x0, y0, x1, y1) {
  const points = [], dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
  let error = dx + dy;
  for (;;) {
    points.push([x0, y0]);
    if (x0 === x1 && y0 === y1) return points;
    const twice = 2 * error;
    if (twice >= dy) { error += dy; x0 += sx; }
    if (twice <= dx) { error += dx; y0 += sy; }
  }
}
export function drawLine(pixels, width, height, x0, y0, x1, y1, size, color, wrap = false) {
  for (const [x, y] of linePoints(x0, y0, x1, y1)) dab(pixels, width, height, x, y, size, color, wrap);
}
export function drawRect(pixels, width, height, x0, y0, x1, y1, size, color, filled = false, wrap = false) {
  const left = Math.min(x0, x1), right = Math.max(x0, x1), top = Math.min(y0, y1), bottom = Math.max(y0, y1);
  if (filled) { for (let y = top; y <= bottom; y++) for (let x = left; x <= right; x++) setPixel(pixels, width, height, x, y, color, wrap); return; }
  for (let x = left; x <= right; x++) { dab(pixels, width, height, x, top, size, color, wrap); dab(pixels, width, height, x, bottom, size, color, wrap); }
  for (let y = top; y <= bottom; y++) { dab(pixels, width, height, left, y, size, color, wrap); dab(pixels, width, height, right, y, size, color, wrap); }
}
/** Outline of the ellipse that fits the rectangle exactly (even and odd sizes), after A. Zingl's rasteriser. */
export function ellipsePoints(x0, y0, x1, y1) {
  const points = [];
  let a = Math.abs(x1 - x0), b = Math.abs(y1 - y0), odd = b & 1;
  let dx = 4 * (1 - a) * b * b, dy = 4 * (odd + 1) * a * a, error = dx + dy + odd * a * a;
  if (x0 > x1) { x0 = x1; x1 += a; }
  if (y0 > y1) y0 = y1;
  y0 += (b + 1) >> 1; y1 = y0 - odd;
  a *= 8 * a; const b8 = 8 * b * b;
  do {
    points.push([x1, y0], [x0, y0], [x0, y1], [x1, y1]);
    const twice = 2 * error;
    if (twice <= dy) { y0++; y1--; error += dy += a; }
    if (twice >= dx || 2 * error > dy) { x0++; x1--; error += dx += b8; }
  } while (x0 <= x1);
  while (y0 - y1 <= b) { points.push([x0 - 1, y0], [x1 + 1, y0++], [x0 - 1, y1], [x1 + 1, y1--]); }
  return points;
}
export function drawEllipse(pixels, width, height, x0, y0, x1, y1, size, color, filled = false, wrap = false) {
  const points = ellipsePoints(x0, y0, x1, y1);
  if (!filled) { for (const [x, y] of points) dab(pixels, width, height, x, y, size, color, wrap); return; }
  const rows = new Map();
  for (const [x, y] of points) { const row = rows.get(y); if (row) { row[0] = Math.min(row[0], x); row[1] = Math.max(row[1], x); } else rows.set(y, [x, x]); }
  for (const [y, [left, right]] of rows) for (let x = left; x <= right; x++) setPixel(pixels, width, height, x, y, color, wrap);
}
/** Paint-bucket. Returns how many pixels changed. `contiguous: false` replaces the colour everywhere. */
export function floodFill(pixels, width, height, x, y, color, contiguous = true) {
  if (x < 0 || y < 0 || x >= width || y >= height) return 0;
  const target = getPixel(pixels, width, x, y);
  if (sameColor(target, color)) return 0;
  const matches = at => pixels[at + 3] === target[3] && (target[3] === 0 || (pixels[at] === target[0] && pixels[at + 1] === target[1] && pixels[at + 2] === target[2]));
  let changed = 0;
  const paint = at => { if (color[3] === 0) pixels[at] = pixels[at + 1] = pixels[at + 2] = pixels[at + 3] = 0; else { pixels[at] = color[0]; pixels[at + 1] = color[1]; pixels[at + 2] = color[2]; pixels[at + 3] = color[3]; } changed++; };
  if (!contiguous) { for (let at = 0; at < pixels.length; at += 4) if (matches(at)) paint(at); return changed; }
  const stack = [y * width + x];
  while (stack.length) {
    const index = stack.pop(), at = index * 4;
    if (!matches(at)) continue;
    paint(at);
    const px = index % width;
    if (px > 0) stack.push(index - 1);
    if (px < width - 1) stack.push(index + 1);
    if (index >= width) stack.push(index - width);
    if (index < width * (height - 1)) stack.push(index + width);
  }
  return changed;
}

/** Copies a rectangle out of a picture. Parts outside the picture come back transparent. */
export function extract(pixels, width, height, x, y, w, h) {
  const out = blank(w, h);
  for (let row = 0; row < h; row++) {
    const sy = y + row;
    if (sy < 0 || sy >= height) continue;
    const from = Math.max(0, x), to = Math.min(width, x + w);
    if (to > from) out.set(pixels.subarray((sy * width + from) * 4, (sy * width + to) * 4), (row * w + from - x) * 4);
  }
  return out;
}
export function clearRect(pixels, width, height, x, y, w, h) {
  for (let row = Math.max(0, y); row < Math.min(height, y + h); row++) {
    const from = Math.max(0, x), to = Math.min(width, x + w);
    if (to > from) pixels.fill(0, (row * width + from) * 4, (row * width + to) * 4);
  }
}
/**
 * Draws `source` onto `target` at (dx, dy). mode 'over' blends by alpha (transparent source pixels leave the
 * target alone); 'replace' copies every pixel. `opacity` scales the source alpha. `wrap` tiles across the edges.
 */
export function blit(target, width, height, source, sw, sh, dx, dy, {mode = 'over', opacity = 1, wrap = false} = {}) {
  for (let sy = 0; sy < sh; sy++) {
    let ty = dy + sy;
    if (wrap) ty = ((ty % height) + height) % height; else if (ty < 0 || ty >= height) continue;
    for (let sx = 0; sx < sw; sx++) {
      let tx = dx + sx;
      if (wrap) tx = ((tx % width) + width) % width; else if (tx < 0 || tx >= width) continue;
      const from = (sy * sw + sx) * 4, to = (ty * width + tx) * 4, alpha = source[from + 3];
      if (mode === 'replace') { if (alpha === 0) target[to] = target[to + 1] = target[to + 2] = target[to + 3] = 0; else { target[to] = source[from]; target[to + 1] = source[from + 1]; target[to + 2] = source[from + 2]; target[to + 3] = alpha; } continue; }
      if (alpha === 0) continue;
      const sa = alpha / 255 * opacity;
      if (sa <= 0) continue;
      if (sa >= 1 || target[to + 3] === 0) {
        target[to] = source[from]; target[to + 1] = source[from + 1]; target[to + 2] = source[from + 2]; target[to + 3] = Math.round(sa * 255);
        continue;
      }
      const da = target[to + 3] / 255, out = sa + da * (1 - sa);
      for (let c = 0; c < 3; c++) target[to + c] = Math.round((source[from + c] * sa + target[to + c] * da * (1 - sa)) / out);
      target[to + 3] = Math.round(out * 255);
    }
  }
  return target;
}
export function flipHorizontal(pixels, width, height) {
  const out = blank(width, height);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) out.set(pixels.subarray((y * width + x) * 4, (y * width + x) * 4 + 4), (y * width + width - 1 - x) * 4);
  return out;
}
export function flipVertical(pixels, width, height) {
  const out = blank(width, height), row = width * 4;
  for (let y = 0; y < height; y++) out.set(pixels.subarray(y * row, (y + 1) * row), (height - 1 - y) * row);
  return out;
}
/** A quarter turn. The result is `height` wide and `width` tall. */
export function rotateQuarter(pixels, width, height, clockwise = true) {
  const out = blank(height, width);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const nx = clockwise ? height - 1 - y : y, ny = clockwise ? x : width - 1 - x;
    out.set(pixels.subarray((y * width + x) * 4, (y * width + x) * 4 + 4), (ny * height + nx) * 4);
  }
  return out;
}
/** Slides a picture. With `wrap` whatever leaves one side returns on the other; without, it is lost. */
export function shift(pixels, width, height, dx, dy, wrap = false) {
  const out = blank(width, height);
  blit(out, width, height, pixels, width, height, dx, dy, {mode: 'replace', wrap});
  return out;
}
/** A new canvas size; the old picture is placed at (offsetX, offsetY) in it. */
export function resizePixels(pixels, width, height, newWidth, newHeight, offsetX = 0, offsetY = 0) {
  const out = blank(newWidth, newHeight);
  blit(out, newWidth, newHeight, pixels, width, height, offsetX, offsetY, {mode: 'replace'});
  return out;
}
/** Whole-number enlargement with hard pixel edges. */
export function scaleNearest(pixels, width, height, scale) {
  if (scale === 1) return clonePixels(pixels);
  if (pixels.byteOffset % 4) pixels = clonePixels(pixels);
  const out = blank(width * scale, height * scale), view = new Uint32Array(pixels.buffer, pixels.byteOffset, width * height), target = new Uint32Array(out.buffer);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const value = view[y * width + x];
    if (!value) continue;
    for (let sy = 0; sy < scale; sy++) target.fill(value, (y * scale + sy) * width * scale + x * scale, (y * scale + sy) * width * scale + (x + 1) * scale);
  }
  return out;
}
/** The smallest rectangle holding every visible pixel, or null for an empty picture. */
export function bounds(pixels, width, height) {
  let left = width, top = height, right = -1, bottom = -1;
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) if (pixels[(y * width + x) * 4 + 3]) { if (x < left) left = x; if (x > right) right = x; if (y < top) top = y; if (y > bottom) bottom = y; }
  return right < 0 ? null : {x: left, y: top, width: right - left + 1, height: bottom - top + 1};
}
export function isEmpty(pixels) {
  for (let at = 3; at < pixels.length; at += 4) if (pixels[at]) return false;
  return true;
}
export function samePixels(a, b) {
  if (a === b) return true;
  if (!a || !b || a.length !== b.length) return false;
  for (let at = 0; at < a.length; at += 4) {
    if (a[at + 3] !== b[at + 3]) return false;
    if (a[at + 3] && (a[at] !== b[at] || a[at + 1] !== b[at + 1] || a[at + 2] !== b[at + 2])) return false;
  }
  return true;
}
/** The distinct colours of a picture, most used first, as '#rrggbb[aa]'. Transparent is not listed. */
export function usedColors(pictures, limit = 256) {
  const counts = new Map();
  for (const pixels of [].concat(pictures)) for (let at = 0; at < pixels.length; at += 4) {
    if (!pixels[at + 3]) continue;
    const key = ((pixels[at] << 24) | (pixels[at + 1] << 16) | (pixels[at + 2] << 8) | pixels[at + 3]) >>> 0;
    counts.set(key, (counts.get(key) || 0) + 1);
  }
  return [...counts].sort((a, b) => b[1] - a[1] || a[0] - b[0]).slice(0, limit).map(([key]) => colorHex([key >>> 24, (key >>> 16) & 255, (key >>> 8) & 255, key & 255]));
}

// ---- storage form -------------------------------------------------------------------------------------------
// A picture is stored as runs of equal pixels, [run - 1, r, g, b, a] per run, in base64. Pixel art is mostly runs,
// so this is small, and it is exact. Transparent pixels are always stored as 0,0,0,0 so equal pictures give equal text.

function toBase64(bytes) {
  let text = '';
  for (let at = 0; at < bytes.length; at += 0x8000) text += String.fromCharCode.apply(null, bytes.subarray(at, at + 0x8000));
  return btoa(text);
}
function fromBase64(text) {
  if (typeof text !== 'string' || text.length % 4 || !/^[A-Za-z0-9+/]*={0,2}$/.test(text)) throw new Error('Pixel data is not valid base64.');
  const binary = atob(text), bytes = new Uint8Array(binary.length);
  for (let at = 0; at < binary.length; at++) bytes[at] = binary.charCodeAt(at);
  return bytes;
}
export function encodePixels(pixels) {
  const count = pixels.length / 4, out = new Uint8Array(count * 5);
  let used = 0, index = 0;
  while (index < count) {
    const at = index * 4, alpha = pixels[at + 3], r = alpha ? pixels[at] : 0, g = alpha ? pixels[at + 1] : 0, b = alpha ? pixels[at + 2] : 0;
    let run = 1;
    while (run < 256 && index + run < count) {
      const next = (index + run) * 4;
      if (pixels[next + 3] !== alpha || (alpha && (pixels[next] !== r || pixels[next + 1] !== g || pixels[next + 2] !== b))) break;
      run++;
    }
    out[used++] = run - 1; out[used++] = r; out[used++] = g; out[used++] = b; out[used++] = alpha;
    index += run;
  }
  return toBase64(out.subarray(0, used));
}
export function decodePixels(text, width, height) {
  const bytes = fromBase64(text), count = width * height, pixels = blank(width, height);
  if (bytes.length % 5) throw new Error('Pixel data is damaged.');
  let index = 0;
  for (let at = 0; at < bytes.length; at += 5) {
    const run = bytes[at] + 1, alpha = bytes[at + 4];
    if (index + run > count) throw new Error('Pixel data does not match the canvas size.');
    if (alpha) for (let n = 0; n < run; n++) { const to = (index + n) * 4; pixels[to] = bytes[at + 1]; pixels[to + 1] = bytes[at + 2]; pixels[to + 2] = bytes[at + 3]; pixels[to + 3] = alpha; }
    index += run;
  }
  if (index !== count) throw new Error('Pixel data does not match the canvas size.');
  return pixels;
}
