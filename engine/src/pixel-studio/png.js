// PNG writing and reading for RGBA pictures, with nothing but what browsers and Node both provide
// (CompressionStream), so the editor's downloads and the server's exports are the same bytes.

const CRC_TABLE = Uint32Array.from({length: 256}, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
function crc32(bytes, from, to) {
  let crc = 0xffffffff;
  for (let at = from; at < to; at++) crc = CRC_TABLE[(crc ^ bytes[at]) & 255] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}
async function pipe(bytes, stream) {
  return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer());
}
const SIGNATURE = [137, 80, 78, 71, 13, 10, 26, 10];

function chunk(type, data) {
  const out = new Uint8Array(12 + data.length), view = new DataView(out.buffer);
  view.setUint32(0, data.length);
  for (let n = 0; n < 4; n++) out[4 + n] = type.charCodeAt(n);
  out.set(data, 8);
  view.setUint32(8 + data.length, crc32(out, 4, 8 + data.length));
  return out;
}
/** RGBA8 buffer to PNG bytes (8-bit truecolour with alpha). */
export async function encodePNG(pixels, width, height, {dpi} = {}) {
  if (!Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1 || width > 16384 || height > 16384 || pixels.length !== width * height * 4) throw new Error('The picture size is not valid for a PNG.');
  const stride = width * 4 + 1, raw = new Uint8Array(stride * height);
  for (let y = 0; y < height; y++) raw.set(pixels.subarray(y * width * 4, (y + 1) * width * 4), y * stride + 1);
  const header = new Uint8Array(13), view = new DataView(header.buffer);
  view.setUint32(0, width); view.setUint32(4, height); header[8] = 8; header[9] = 6;
  const parts = [Uint8Array.from(SIGNATURE), chunk('IHDR', header)];
  if (dpi !== undefined) {
    if (!Number.isFinite(dpi) || dpi <= 0 || dpi > 1200) throw new Error('PNG DPI must be between 1 and 1200.');
    const density = new Uint8Array(9), densityView = new DataView(density.buffer);
    densityView.setUint32(0, Math.round(dpi / 0.0254));
    densityView.setUint32(4, Math.round(dpi / 0.0254));
    density[8] = 1; // pHYs uses pixels per metre.
    parts.push(chunk('pHYs', density));
  }
  parts.push(chunk('IDAT', await pipe(raw, new CompressionStream('deflate'))), chunk('IEND', new Uint8Array(0)));
  const out = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
  let at = 0;
  for (const part of parts) { out.set(part, at); at += part.length; }
  return out;
}

const CHANNELS = {0: 1, 2: 3, 3: 1, 4: 2, 6: 4};
/** PNG bytes to {width, height, pixels} as RGBA8. Reads the usual non-interlaced PNG kinds. */
export async function decodePNG(input) {
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input), view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (bytes.length < 33 || SIGNATURE.some((value, at) => bytes[at] !== value)) throw new Error('This is not a PNG picture.');
  let at = 8, width = 0, height = 0, depth = 0, type = 0, palette = null, transparency = null;
  const data = [];
  while (at + 12 <= bytes.length) {
    const length = view.getUint32(at), name = String.fromCharCode(bytes[at + 4], bytes[at + 5], bytes[at + 6], bytes[at + 7]), body = bytes.subarray(at + 8, at + 8 + length);
    if (at + 12 + length > bytes.length) throw new Error('This PNG picture is cut short.');
    if (name === 'IHDR') {
      width = view.getUint32(at + 8); height = view.getUint32(at + 12); depth = body[8]; type = body[9];
      if (body[12]) throw new Error('Interlaced PNG pictures are not supported. Save it again without interlacing.');
      if (!CHANNELS[type] || ![1, 2, 4, 8, 16].includes(depth)) throw new Error('This kind of PNG picture is not supported.');
      if (width < 1 || height < 1 || width > 16384 || height > 16384) throw new Error('This PNG picture is too large.');
    } else if (name === 'PLTE') palette = body;
    else if (name === 'tRNS') transparency = body;
    else if (name === 'IDAT') data.push(body);
    else if (name === 'IEND') break;
    at += 12 + length;
  }
  if (!width || !data.length) throw new Error('This PNG picture has no image data.');
  const joined = new Uint8Array(data.reduce((sum, part) => sum + part.length, 0));
  let offset = 0;
  for (const part of data) { joined.set(part, offset); offset += part.length; }
  let raw;
  try { raw = await pipe(joined, new DecompressionStream('deflate')); } catch { throw new Error('This PNG picture is damaged.'); }
  const channels = CHANNELS[type], bitsPerPixel = channels * depth, bytesPerPixel = Math.max(1, bitsPerPixel >> 3), stride = Math.ceil(width * bitsPerPixel / 8);
  if (raw.length < (stride + 1) * height) throw new Error('This PNG picture is damaged.');
  const rows = new Uint8Array(stride * height);
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)], line = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1)), out = rows.subarray(y * stride, (y + 1) * stride), above = y ? rows.subarray((y - 1) * stride, y * stride) : null;
    for (let x = 0; x < stride; x++) {
      const left = x >= bytesPerPixel ? out[x - bytesPerPixel] : 0, up = above ? above[x] : 0, corner = above && x >= bytesPerPixel ? above[x - bytesPerPixel] : 0;
      let predicted = 0;
      if (filter === 1) predicted = left;
      else if (filter === 2) predicted = up;
      else if (filter === 3) predicted = (left + up) >> 1;
      else if (filter === 4) { const p = left + up - corner, pa = Math.abs(p - left), pb = Math.abs(p - up), pc = Math.abs(p - corner); predicted = pa <= pb && pa <= pc ? left : pb <= pc ? up : corner; }
      else if (filter !== 0) throw new Error('This PNG picture is damaged.');
      out[x] = (line[x] + predicted) & 255;
    }
  }
  const pixels = new Uint8ClampedArray(width * height * 4), scale = depth < 8 ? 255 / ((1 << depth) - 1) : 1;
  const sample = (row, index) => {
    if (depth === 8) return row[index];
    if (depth === 16) return row[index * 2];
    const bit = index * depth;
    return (row[bit >> 3] >> (8 - depth - (bit & 7))) & ((1 << depth) - 1);
  };
  const keyOf = offset => transparency && transparency.length >= offset + 2 ? (depth === 16 ? transparency[offset] : transparency[offset + 1]) : -1;
  for (let y = 0; y < height; y++) {
    const row = rows.subarray(y * stride, (y + 1) * stride);
    for (let x = 0; x < width; x++) {
      const to = (y * width + x) * 4;
      let r, g, b, a = 255;
      if (type === 3) {
        const index = sample(row, x);
        if (!palette || index * 3 + 2 >= palette.length) throw new Error('This PNG picture is damaged.');
        r = palette[index * 3]; g = palette[index * 3 + 1]; b = palette[index * 3 + 2]; a = transparency && index < transparency.length ? transparency[index] : 255;
      } else if (type === 0 || type === 4) {
        const value = sample(row, x * channels);
        r = g = b = Math.round(value * scale);
        if (type === 4) a = sample(row, x * channels + 1); else if (keyOf(0) === value) a = 0;
      } else {
        r = sample(row, x * channels); g = sample(row, x * channels + 1); b = sample(row, x * channels + 2);
        if (type === 6) a = sample(row, x * channels + 3); else if (keyOf(0) === r && keyOf(2) === g && keyOf(4) === b) a = 0;
      }
      if (a) { pixels[to] = r; pixels[to + 1] = g; pixels[to + 2] = b; pixels[to + 3] = a; }
    }
  }
  return {width, height, pixels};
}
