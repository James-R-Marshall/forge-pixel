// Animated GIF writing (GIF89a). A GIF has at most 256 colours and on/off transparency: pixels less than
// half opaque become transparent, and a drawing with more than 255 colours is reduced to its nearest 255.

/** Reduces a list of [key, count] colours to at most `limit` representative colours (median cut). */
function reduceColors(entries, limit, balanced = false) {
  const boxes = [entries.map(([key, count]) => ({r: key >> 16, g: (key >> 8) & 255, b: key & 255, count, key}))];
  const span = box => { let low = [255, 255, 255], high = [0, 0, 0]; for (const c of box) { const v = [c.r, c.g, c.b]; for (let n = 0; n < 3; n++) { if (v[n] < low[n]) low[n] = v[n]; if (v[n] > high[n]) high[n] = v[n]; } } const size = high.map((value, n) => value - low[n]); return {axis: size.indexOf(Math.max(...size)), size: Math.max(...size)}; };
  while (boxes.length < limit) {
    let pick = -1, widest = 0;
    boxes.forEach((box, index) => { if (box.length > 1) { const {size} = span(box); if (size > widest) { widest = size; pick = index; } } });
    if (pick < 0) break;
    const box = boxes[pick], channel = 'rgb'[span(box).axis];
    box.sort((a, b) => a[channel] - b[channel]);
    const total = box.reduce((sum, c) => sum + c.count, 0);
    let running = 0, cut = balanced ? box.length - 1 : 1;
    for (let index = 0; index < box.length - 1; index++) { running += box[index].count; if (running >= total / 2) { cut = index + 1; break; } }
    boxes.splice(pick, 1, box.slice(0, cut), box.slice(cut));
  }
  const palette = boxes.map(box => { const total = box.reduce((sum, c) => sum + c.count, 0); return [0, 1, 2].map(n => Math.round(box.reduce((sum, c) => sum + [c.r, c.g, c.b][n] * c.count, 0) / total)); });
  const lookup = new Map();
  boxes.forEach((box, index) => { for (const c of box) lookup.set(c.key, index); });
  // An edge-heavy box can place its weighted median in the final color. The balanced
  // opt-in keeps that legal split and maps each input to its closest palette color.
  // Historic Pixel output remains byte-identical when this option is absent.
  if (balanced) for (const [key] of entries) {
    const r = key >> 16, g = (key >> 8) & 255, b = key & 255;
    let best = 0, distance = Infinity;
    for (let index = 0; index < palette.length; index++) {
      const color = palette[index], dr = r - color[0], dg = g - color[1], db = b - color[2], d = dr * dr + dg * dg + db * db;
      if (d < distance) { distance = d; best = index; }
    }
    lookup.set(key, best);
  }
  return {palette, lookup};
}

function lzw(indices, minimumCodeSize) {
  const clear = 1 << minimumCodeSize, end = clear + 1, bytes = [];
  let codeSize = minimumCodeSize + 1, next = end + 1, buffer = 0, bits = 0;
  const table = new Map();
  const emit = code => { buffer |= code << bits; bits += codeSize; while (bits >= 8) { bytes.push(buffer & 255); buffer >>>= 8; bits -= 8; } };
  emit(clear);
  let prefix = indices[0];
  for (let at = 1; at < indices.length; at++) {
    const value = indices[at], key = prefix * 256 + value, known = table.get(key);
    if (known !== undefined) { prefix = known; continue; }
    emit(prefix);
    if (next < 4096) { table.set(key, next++); if (next > (1 << codeSize) && codeSize < 12) codeSize++; }
    else { emit(clear); table.clear(); next = end + 1; codeSize = minimumCodeSize + 1; }
    prefix = value;
  }
  emit(prefix); emit(end);
  if (bits > 0) bytes.push(buffer & 255);
  return bytes;
}

/**
 * frames: [{pixels (RGBA8), duration (milliseconds)}], all `width` x `height`. loop: true repeats forever.
 * exactTiming opts into exact 10 ms units (10..655350 ms), rejecting unrepresentable holds.
 * repeatCount optionally preserves raw GIF repetition metadata: null means no extension, 0 infinite.
 * paletteMode: "balanced" improves weighted-median fallback and nearest-color assignment.
 * Omit these options to preserve the historic Pixel Studio output and 20 ms minimum.
 * Returns the GIF bytes.
 */
export function encodeGIF({width, height, frames, loop = true, exactTiming = false, repeatCount, paletteMode = 'legacy'}) {
  if (!frames.length || width < 1 || height < 1 || width > 65535 || height > 65535) throw new Error('The picture size is not valid for a GIF.');
  if (!['legacy', 'balanced'].includes(paletteMode)) throw new Error('paletteMode must be legacy or balanced.');
  if (typeof exactTiming !== 'boolean') throw new Error('exactTiming must be true or false.');
  if (repeatCount !== undefined && repeatCount !== null && (!Number.isInteger(repeatCount) || repeatCount < 0 || repeatCount > 65535)) throw new Error('repeatCount must be null or an integer from 0 to 65535.');
  if (exactTiming) for (const [index, frame] of frames.entries()) if (!Number.isInteger(frame.duration) || frame.duration < 10 || frame.duration > 655350 || frame.duration % 10) throw new Error('Exact GIF frame ' + index + ' duration must be a multiple of 10 ms from 10 to 655350 ms.');
  const counts = new Map();
  for (const frame of frames) {
    if (frame.pixels.length !== width * height * 4) throw new Error('Every GIF frame must have the same size.');
    for (let at = 0; at < frame.pixels.length; at += 4) if (frame.pixels[at + 3] >= 128) { const key = (frame.pixels[at] << 16) | (frame.pixels[at + 1] << 8) | frame.pixels[at + 2]; counts.set(key, (counts.get(key) || 0) + 1); if ((exactTiming || paletteMode === 'balanced') && counts.size > 1000000) throw new Error('Exact short-GIF export supports at most one million distinct opaque colors before palette reduction.'); }
  }
  let palette, lookup;
  if (counts.size <= 255) { palette = []; lookup = new Map(); for (const key of [...counts.keys()].sort((a, b) => a - b)) { lookup.set(key, palette.length); palette.push([key >> 16, (key >> 8) & 255, key & 255]); } }
  else ({palette, lookup} = reduceColors([...counts], 255, paletteMode === 'balanced'));
  // Index 0 is the transparent colour; drawing colours follow.
  const total = palette.length + 1, tableBits = Math.max(1, Math.ceil(Math.log2(total))), tableSize = 1 << tableBits, out = [];
  const word = value => out.push(value & 255, (value >> 8) & 255), text = value => { for (const letter of value) out.push(letter.charCodeAt(0)); };
  text('GIF89a'); word(width); word(height); out.push(0x80 | ((tableBits - 1) << 4) | (tableBits - 1), 0, 0);
  for (let index = 0; index < tableSize; index++) { const color = index === 0 ? [0, 0, 0] : palette[index - 1] || [0, 0, 0]; out.push(color[0], color[1], color[2]); }
  if (repeatCount !== undefined ? repeatCount !== null : loop && frames.length > 1) { out.push(0x21, 0xff, 11); text('NETSCAPE2.0'); out.push(3, 1); word(repeatCount ?? 0); out.push(0); }
  const minimumCodeSize = Math.max(2, tableBits);
  for (const frame of frames) {
    const indices = new Uint8Array(width * height);
    for (let at = 0, index = 0; at < frame.pixels.length; at += 4, index++) if (frame.pixels[at + 3] >= 128) indices[index] = lookup.get((frame.pixels[at] << 16) | (frame.pixels[at + 1] << 8) | frame.pixels[at + 2]) + 1;
    // Graphic control: restore to background after each frame (so transparency does not accumulate), delay in 1/100 s.
    out.push(0x21, 0xf9, 4, (2 << 2) | 1); word(exactTiming ? frame.duration / 10 : Math.max(2, Math.round((frame.duration ?? 100) / 10))); out.push(0, 0);
    out.push(0x2c); word(0); word(0); word(width); word(height); out.push(0, minimumCodeSize);
    const data = lzw(indices, minimumCodeSize);
    for (let at = 0; at < data.length; at += 255) { const part = data.slice(at, at + 255); out.push(part.length, ...part); }
    out.push(0);
  }
  out.push(0x3b);
  return Uint8Array.from(out);
}
