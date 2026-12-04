// Drawing steps for the text form of a drawing (text.js): shapes, fills, outlines, mirrors, shading, dithering,
// text and placing other drawings. A step is one line, "name arguments", and changes the picture of the layer
// it is written in. Every step has at least one argument, so a step line always holds a space and can never be
// mistaken for a row of pixels. Pure: nothing here reads a file or touches the DOM.
//
//   rect 2,2 10x8 G k          a filled rectangle with an edge
//   line 5,27 24,8 B 3         a line three pixels thick
//   shade G g G h diag         three bands of the palette's own shades, light from the top left
//   outline k                  a dark line around everything drawn so far in this layer
import {clonePixels, setPixel, getPixel, sameColor, drawLine, drawRect, drawEllipse, floodFill, flipHorizontal, flipVertical, rotateQuarter, shift, blit} from './pixels.js';
import {textMask, FONT_NAMES} from './fonts.js';

/** How each step is written, with an example. The guide and the error messages are made from this. */
export const STEPS = Object.freeze({
  rect: ['rect X,Y WxH FILL [EDGE] [round R]', 'rect 2,2 10x8 G k', 'A rectangle: its top-left pixel and its size. FILL is the inside, EDGE its one-pixel border. round R rounds the corners: 1 takes the corner pixel off, 2 to 4 suit buttons and panels.'],
  ellipse: ['ellipse X,Y WxH FILL [EDGE]', 'ellipse 4,6 12x8 p k', 'The ellipse that fits that rectangle.'],
  circle: ['circle X,Y RADIUS FILL [EDGE]', 'circle 16,16 9 Y k', 'A circle around its middle pixel; it is 2 x RADIUS + 1 pixels across.'],
  poly: ['poly X,Y X,Y X,Y ... FILL [EDGE]', 'poly 4,12 16,2 28,12 G k', 'A closed shape through three or more points.'],
  line: ['line X,Y X,Y ... COLOUR [THICKNESS]', 'line 5,27 24,8 B 3', 'A line through two or more points, 1 to 16 pixels thick.'],
  dot: ['dot X,Y ... COLOUR', 'dot 3,3 12,3 Y', 'Single pixels.'],
  fill: ['fill X,Y COLOUR', 'fill 16,16 G', 'Paint bucket: recolours the area of one colour that holds this pixel.'],
  replace: ['replace COLOUR COLOUR', 'replace h G', 'Every pixel of the first colour becomes the second.'],
  outline: ['outline COLOUR [THICKNESS] [corners] [inside]', 'outline k', 'Colours every empty pixel that touches the drawing, 1 to 8 pixels thick. corners also takes the diagonal neighbours; inside colours the drawing\'s own rim instead.'],
  mirror: ['mirror x|y|xy', 'mirror x', 'Copies the left half onto the right (x), the top half onto the bottom (y), or both.'],
  flip: ['flip x|y', 'flip x', 'Turns the picture over, left to right (x) or top to bottom (y).'],
  turn: ['turn 90|180|270', 'turn 90', 'Turns the picture clockwise. 90 and 270 need a square canvas.'],
  shift: ['shift DX,DY [wrap]', 'shift 2,-1', 'Slides the picture. With wrap, what leaves one side returns on the other.'],
  shade: ['shade COLOUR C1 C2 ... [down|up|right|left|diag] [dither]', 'shade G g G h diag', 'Recolours the pixels of COLOUR in bands, C1 first: down (when no direction is given) is top to bottom, diag from the top left. dither softens each border with a checkered strip.'],
  bevel: ['bevel COLOUR LIGHT DARK', 'bevel B b d', 'Light from the top left: the pixels of COLOUR on the upper or left rim of their area become LIGHT, those on the lower or right rim DARK. Write none to leave one side alone.'],
  dither: ['dither COLOUR A B [PERCENT|down|up|right|left|diag]', 'dither c c C 25', 'Recolours the pixels of COLOUR as an even mix of A and B: PERCENT of them B (50, a checkerboard, when nothing is given), or a gradient from A to B in a direction.'],
  text: ['text X,Y "WORDS" COLOUR [font 3x5|5x7] [scale N|NxM] [spacing N] [center|right] [gradient C] [outline C] [shadow C [DX,DY]]', 'text 4,4 "PLAY" w outline k', 'Writes in a built-in pixel font. X,Y is the top-left of the capital letters.'],
  place: ['place FILE X,Y [frame N] [flip x|y] [repeat ACROSSxDOWN]', 'place handle.txt 0,0', 'Puts another drawing here, its top-left pixel at X,Y. repeat lays it side by side that many times across and down. "place frame N X,Y" puts an earlier frame of this drawing.'],
  rows: ['rows X,Y', 'rows 4,2', 'The lines after it are typed rows of pixels placed at X,Y. They can be any length, and . leaves what is there.']
});
export const STEP_NAMES = Object.freeze(Object.keys(STEPS));
const STEP_LINE = new RegExp('^(' + STEP_NAMES.join('|') + ')\\s+\\S');
/** True when a line of the text form is a drawing step. A row of pixels never holds a space, a step always does. */
export const isStepLine = text => STEP_LINE.test(text);

const DIRECTIONS = ['down', 'up', 'right', 'left', 'diag'];
const BAYER4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5], BAYER2 = [0, 2, 3, 1];
const wrong = (name, why = '') => new Error((why ? why + ' ' : '') + (/^[aeiou]/.test(name) ? 'An ' : 'A ') + name + ' step is written "' + STEPS[name][0] + '", for example "' + STEPS[name][1] + '".');
const POINT = /^(-?\d{1,4}),(-?\d{1,4})$/, SIZE = /^(\d{1,4})x(\d{1,4})$/i;
/** "X,Y" as two whole numbers, or null. */
export const pointOf = token => { const match = POINT.exec(token || ''); return match ? [Number(match[1]), Number(match[2])] : null; };
function wholeIn(token, min, max, what, name) {
  if (!/^-?\d{1,5}$/.test(token || '') || Number(token) < min || Number(token) > max) throw wrong(name, what + ' is a whole number from ' + min + ' to ' + max + ', not "' + (token ?? '') + '".');
  return Number(token);
}
function colourOf(context, token, name, allowNone = false) {
  if (token === undefined) throw wrong(name, 'A colour is missing.');
  if (allowNone && token === 'none') return null;
  const colour = context.palette.get(token);
  if (!colour) throw new Error('"' + token + '" is not in the palette.' + (allowNone ? ' A colour here is a palette character, or none.' : ''));
  return colour;
}
/** The leading "X,Y" tokens of a list. */
function leadingPoints(tokens) { const points = []; while (points.length < tokens.length && pointOf(tokens[points.length])) points.push(pointOf(tokens[points.length])); return points; }
function boxOf(first, second, name) {
  const from = pointOf(first), size = SIZE.exec(second || ''), to = pointOf(second);
  if (!from || (!size && !to)) throw wrong(name, 'A box is its top-left pixel and its size, "2,2 10x8", or two corners, "2,2 11,9".');
  if (size && (!Number(size[1]) || !Number(size[2]))) throw wrong(name, 'A size is at least 1x1.');
  return size ? [from[0], from[1], from[0] + Number(size[1]) - 1, from[1] + Number(size[2]) - 1] : [from[0], from[1], to[0], to[1]];
}
function fillAndEdge(context, tokens, name) {
  if (tokens.length < 1 || tokens.length > 2) throw wrong(name);
  const inside = colourOf(context, tokens[0], name, true), edge = tokens[1] === undefined ? null : colourOf(context, tokens[1], name, true);
  if (!inside && !edge) throw wrong(name, 'With no fill and no edge this draws nothing.');
  return [inside, edge];
}
/** Fills a closed shape: every pixel whose middle lies inside, plus the lines between its points. */
function drawPolygon(pixels, width, height, points, inside, edge) {
  const closed = [...points, points[0]];
  if (inside) {
    const top = Math.max(0, Math.min(...points.map(point => point[1]))), bottom = Math.min(height - 1, Math.max(...points.map(point => point[1])));
    for (let y = top; y <= bottom; y++) {
      const crossings = [];
      for (let index = 0; index < points.length; index++) {
        const [x0, y0] = closed[index], [x1, y1] = closed[index + 1];
        if ((y0 <= y && y < y1) || (y1 <= y && y < y0)) crossings.push(x0 + (y - y0) * (x1 - x0) / (y1 - y0));
      }
      crossings.sort((a, b) => a - b);
      for (let index = 0; index + 1 < crossings.length; index += 2) for (let x = Math.max(0, Math.ceil(crossings[index])); x <= Math.min(width - 1, Math.floor(crossings[index + 1])); x++) setPixel(pixels, width, height, x, y, inside);
    }
  }
  for (let index = 0; index < points.length; index++) drawLine(pixels, width, height, ...closed[index], ...closed[index + 1], 1, edge || inside);
}
/** The pixels of one colour and the box around them. */
function pixelsOf(context, colour, name, token) {
  const {pixels, width, height} = context, found = [];
  let left = width, top = height, right = -1, bottom = -1;
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    if (!sameColor(getPixel(pixels, width, x, y), colour)) continue;
    found.push(x, y);
    if (x < left) left = x; if (x > right) right = x; if (y < top) top = y; if (y > bottom) bottom = y;
  }
  if (!found.length) throw new Error('This layer has no pixel of the colour "' + token + '" for ' + name + ' to change. Draw the shape in that colour first.');
  return {found, left, top, columns: right - left + 1, rows: bottom - top + 1};
}
/**
 * How far along a direction a pixel lies inside a box, from 0 to 1. Bands go by pixel middles (never exactly 0 or
 * 1); with `ends` the first row or column is exactly 0 and the last exactly 1, so a gradient starts and ends pure.
 */
function along(direction, area, ends = false) {
  const across = ends ? x => area.columns > 1 ? (x - area.left) / (area.columns - 1) : 0 : x => (x - area.left + 0.5) / area.columns;
  const down = ends ? y => area.rows > 1 ? (y - area.top) / (area.rows - 1) : 0 : y => (y - area.top + 0.5) / area.rows;
  if (direction === 'down') return (x, y) => down(y);
  if (direction === 'up') return (x, y) => 1 - down(y);
  if (direction === 'right') return x => across(x);
  if (direction === 'left') return x => 1 - across(x);
  // diag is measured across the pixels themselves, not across their box: a thin blade that runs from the bottom
  // left to the top right lies on one diagonal of its box, and still gets every band across its own width.
  const slant = (x, y) => (x - area.left) / area.columns + (y - area.top) / area.rows;
  let low = Infinity, high = -Infinity;
  for (let index = 0; index < area.found.length; index += 2) { const value = slant(area.found[index], area.found[index + 1]); if (value < low) low = value; if (value > high) high = value; }
  const half = ends ? 0 : Math.min(1 / area.columns, 1 / area.rows) / 2, span = high - low + 2 * half;
  return (x, y) => span > 0 ? (slant(x, y) - low + half) / span : 0;
}
/** Which of `count` bands a position falls in. With `soft`, a checkered strip a quarter band wide lies on each side of a border. */
function bandOf(position, count, soft, x, y) {
  const value = position * count, band = Math.min(count - 1, Math.floor(value));
  if (!soft) return band;
  const border = Math.round(value), threshold = (BAYER2[(y & 1) * 2 + (x & 1)] + 0.5) / 4;
  if (border < 1 || border > count - 1 || Math.abs(value - border) >= 0.25) return band;
  return (value - (border - 0.25)) / 0.5 > threshold ? border : border - 1;
}
function options(tokens, allowed, name) {
  for (const token of tokens) if (!allowed.includes(token)) throw wrong(name, '"' + token + '" is not known here.');
  return new Set(tokens);
}

/**
 * Applies one step to the picture of a layer and returns the picture (the same buffer, or a new one).
 * `context` is {pixels, width, height, palette: Map of character -> [r, g, b, a], placeFile(name), placeFrame(number)}.
 * A mistake is an Error whose message says how the step is written.
 */
export function applyStep(text, context) {
  const tokens = text.trim().split(/\s+/), name = tokens[0], rest = tokens.slice(1), {width, height} = context;
  const warn = message => { if (context.warn) context.warn(message); };
  let {pixels} = context;
  if (name === 'rect' && rest.at(-2) === 'round') {
    const radius = wholeIn(rest.at(-1), 1, 64, 'The corner radius', name), box = boxOf(rest[0], rest[1], name), [inside, edge] = fillAndEdge(context, rest.slice(2, -2), name);
    const left = Math.min(box[0], box[2]), right = Math.max(box[0], box[2]), top = Math.min(box[1], box[3]), bottom = Math.max(box[1], box[3]), reach = Math.min(radius, Math.floor(Math.min(right - left + 1, bottom - top + 1) / 2));
    // A pixel belongs to the shape unless it lies in a corner square of `reach` pixels, outside the quarter circle.
    const within = (x, y) => { if (x < left || x > right || y < top || y > bottom) return false; const i = Math.min(x - left, right - x), j = Math.min(y - top, bottom - y); return i >= reach || j >= reach || (reach - i) ** 2 + (reach - j) ** 2 <= reach ** 2; };
    for (let y = Math.max(0, top); y <= Math.min(height - 1, bottom); y++) for (let x = Math.max(0, left); x <= Math.min(width - 1, right); x++) {
      if (!within(x, y)) continue;
      const rim = !within(x - 1, y) || !within(x + 1, y) || !within(x, y - 1) || !within(x, y + 1);
      if (rim && edge) setPixel(pixels, width, height, x, y, edge); else if (inside) setPixel(pixels, width, height, x, y, inside);
    }
  } else if (name === 'rect' || name === 'ellipse') {
    const [x0, y0, x1, y1] = boxOf(rest[0], rest[1], name), [inside, edge] = fillAndEdge(context, rest.slice(2), name), draw = name === 'rect' ? drawRect : drawEllipse;
    if (inside) draw(pixels, width, height, x0, y0, x1, y1, 1, inside, true);
    if (edge) draw(pixels, width, height, x0, y0, x1, y1, 1, edge, false);
  } else if (name === 'circle') {
    const middle = pointOf(rest[0]);
    if (!middle) throw wrong(name, 'The middle is written X,Y.');
    const radius = wholeIn(rest[1], 0, 2048, 'The radius', name), [inside, edge] = fillAndEdge(context, rest.slice(2), name);
    if (inside) drawEllipse(pixels, width, height, middle[0] - radius, middle[1] - radius, middle[0] + radius, middle[1] + radius, 1, inside, true);
    if (edge) drawEllipse(pixels, width, height, middle[0] - radius, middle[1] - radius, middle[0] + radius, middle[1] + radius, 1, edge, false);
  } else if (name === 'poly') {
    const points = leadingPoints(rest);
    if (points.length < 3) throw wrong(name, 'A shape needs at least three points.');
    const [inside, edge] = fillAndEdge(context, rest.slice(points.length), name);
    drawPolygon(pixels, width, height, points, inside, edge);
  } else if (name === 'line') {
    const points = leadingPoints(rest), after = rest.slice(points.length);
    if (points.length < 2 || after.length < 1 || after.length > 2) throw wrong(name, points.length < 2 ? 'A line needs at least two points.' : '');
    const colour = colourOf(context, after[0], name), size = after[1] === undefined ? 1 : wholeIn(after[1], 1, 16, 'The thickness', name);
    for (let index = 0; index + 1 < points.length; index++) drawLine(pixels, width, height, ...points[index], ...points[index + 1], size, colour);
  } else if (name === 'dot') {
    const points = leadingPoints(rest);
    if (!points.length || rest.length !== points.length + 1) throw wrong(name);
    const colour = colourOf(context, rest.at(-1), name);
    for (const [x, y] of points) setPixel(pixels, width, height, x, y, colour);
  } else if (name === 'fill') {
    const from = pointOf(rest[0]);
    if (!from || rest.length !== 2) throw wrong(name);
    if (from[0] < 0 || from[1] < 0 || from[0] >= width || from[1] >= height) throw new Error('The pixel ' + rest[0] + ' is outside the ' + width + ' x ' + height + ' canvas.');
    floodFill(pixels, width, height, from[0], from[1], colourOf(context, rest[1], name));
  } else if (name === 'replace') {
    if (rest.length !== 2) throw wrong(name);
    const from = colourOf(context, rest[0], name), to = colourOf(context, rest[1], name), area = pixelsOf(context, from, name, rest[0]);
    for (let index = 0; index < area.found.length; index += 2) setPixel(pixels, width, height, area.found[index], area.found[index + 1], to);
  } else if (name === 'outline') {
    const colour = colourOf(context, rest[0], name), thick = /^\d+$/.test(rest[1] || '') ? wholeIn(rest[1], 1, 8, 'The thickness', name) : 1, chosen = options(rest.slice(/^\d+$/.test(rest[1] || '') ? 2 : 1), ['corners', 'inside'], name);
    const near = chosen.has('corners') ? [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, -1], [-1, 1], [1, 1]] : [[-1, 0], [1, 0], [0, -1], [0, 1]];
    if (!chosen.has('inside')) {
      // The outline lies outside the drawing, so a drawing that touches the canvas edge gets none there.
      const sides = [['left', (x, y) => x === 0], ['top', (x, y) => y === 0], ['right', x => x === width - 1], ['bottom', (x, y) => y === height - 1]].filter(([, on]) => { for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) if (on(x, y) && pixels[(y * width + x) * 4 + 3]) return true; return false; }).map(([side]) => side);
      if (sides.length) warn('the drawing touches the ' + sides.join(', ') + ' edge of the canvas, and an outline cannot be drawn outside it. Leave ' + thick + (thick === 1 ? ' pixel' : ' pixels') + ' of margin, or use "outline ' + rest[0] + ' inside".');
    }
    // `solid` is the drawing: it grows by each pass of an outline around it, and shrinks by each pass of one inside it.
    let solid = Uint8Array.from({length: width * height}, (_, index) => pixels[index * 4 + 3] ? 1 : 0);
    pixels = clonePixels(pixels);
    for (let pass = 0; pass < thick; pass++) {
      const before = solid, is = (x, y) => x >= 0 && y >= 0 && x < width && y < height && before[y * width + x] === 1;
      solid = Uint8Array.from(before);
      for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
        if (chosen.has('inside') ? !(is(x, y) && near.some(([dx, dy]) => !is(x + dx, y + dy))) : !(!is(x, y) && near.some(([dx, dy]) => is(x + dx, y + dy)))) continue;
        setPixel(pixels, width, height, x, y, colour); solid[y * width + x] = chosen.has('inside') ? 0 : 1;
      }
    }
  } else if (name === 'mirror') {
    if (rest.length !== 1 || !['x', 'y', 'xy'].includes(rest[0])) throw wrong(name);
    if (rest[0].includes('x')) for (let y = 0; y < height; y++) for (let x = 0; x < Math.floor(width / 2); x++) setPixel(pixels, width, height, width - 1 - x, y, getPixel(pixels, width, x, y));
    if (rest[0].includes('y')) for (let y = 0; y < Math.floor(height / 2); y++) for (let x = 0; x < width; x++) setPixel(pixels, width, height, x, height - 1 - y, getPixel(pixels, width, x, y));
  } else if (name === 'flip') {
    if (rest.length !== 1 || !['x', 'y'].includes(rest[0])) throw wrong(name);
    pixels = rest[0] === 'x' ? flipHorizontal(pixels, width, height) : flipVertical(pixels, width, height);
  } else if (name === 'turn') {
    if (rest.length !== 1 || !['90', '180', '270'].includes(rest[0])) throw wrong(name);
    if (rest[0] !== '180' && width !== height) throw new Error('turn ' + rest[0] + ' needs a square canvas; this one is ' + width + ' x ' + height + '. turn 180 works on any canvas.');
    pixels = rest[0] === '180' ? flipVertical(flipHorizontal(pixels, width, height), width, height) : rotateQuarter(pixels, width, height, rest[0] === '90');
  } else if (name === 'shift') {
    const by = pointOf(rest[0]), chosen = options(rest.slice(1), ['wrap'], name);
    if (!by) throw wrong(name);
    pixels = shift(pixels, width, height, by[0], by[1], chosen.has('wrap'));
  } else if (name === 'shade') {
    const words = [];
    while (rest.length > 1 && (DIRECTIONS.includes(rest.at(-1)) || rest.at(-1) === 'dither')) words.unshift(rest.pop());
    const chosen = options(words, [...DIRECTIONS, 'dither'], name), directions = words.filter(word => DIRECTIONS.includes(word));
    if (rest.length < 3 || directions.length > 1) throw wrong(name, rest.length < 3 ? 'Name the colour to shade and at least two shades.' : 'Give one direction.');
    const target = colourOf(context, rest[0], name), shades = rest.slice(1).map(token => colourOf(context, token, name)), area = pixelsOf(context, target, name, rest[0]), position = along(directions[0] || 'down', area);
    let changed = 0;
    for (let index = 0; index < area.found.length; index += 2) { const x = area.found[index], y = area.found[index + 1], shade = shades[bandOf(position(x, y), shades.length, chosen.has('dither'), x, y)]; if (!sameColor(shade, target)) changed++; setPixel(pixels, width, height, x, y, shade); }
    if (!changed) warn('shade changed nothing: every pixel of "' + rest[0] + '" fell in a band of that same colour. Try another direction, or bevel.');
  } else if (name === 'bevel') {
    if (rest.length !== 3) throw wrong(name);
    const target = colourOf(context, rest[0], name), light = colourOf(context, rest[1], name, true), dark = colourOf(context, rest[2], name, true), area = pixelsOf(context, target, name, rest[0]), source = clonePixels(pixels);
    if (!light && !dark) throw wrong(name, 'With neither a light nor a dark colour this changes nothing.');
    const same = (x, y) => x >= 0 && y >= 0 && x < width && y < height && sameColor(getPixel(source, width, x, y), target);
    for (let index = 0; index < area.found.length; index += 2) {
      const x = area.found[index], y = area.found[index + 1];
      if (light && (!same(x, y - 1) || !same(x - 1, y))) setPixel(pixels, width, height, x, y, light);
      else if (dark && (!same(x, y + 1) || !same(x + 1, y))) setPixel(pixels, width, height, x, y, dark);
    }
  } else if (name === 'dither') {
    if (rest.length < 3 || rest.length > 4) throw wrong(name);
    const target = colourOf(context, rest[0], name), first = colourOf(context, rest[1], name), second = colourOf(context, rest[2], name), how = rest[3] ?? '50';
    const share = DIRECTIONS.includes(how) ? null : wholeIn(how, 0, 100, 'The share', name) / 100, area = pixelsOf(context, target, name, rest[0]), position = share === null ? along(how, area, true) : () => share;
    let changed = 0;
    for (let index = 0; index < area.found.length; index += 2) { const x = area.found[index], y = area.found[index + 1], mixed = position(x, y) > (BAYER4[(y & 3) * 4 + (x & 3)] + 0.5) / 16 ? second : first; if (!sameColor(mixed, target)) changed++; setPixel(pixels, width, height, x, y, mixed); }
    if (!changed) warn('dither changed nothing: every pixel of "' + rest[0] + '" kept its colour. Give a larger share, or two other colours.');
  } else if (name === 'text') {
    const match = /^text\s+(\S+)\s+"(.*)"\s*(.*)$/.exec(text.trim());
    if (!match || !pointOf(match[1])) throw wrong(name, 'The words go between double quotes.');
    if (!match[2]) throw wrong(name, 'There is nothing between the quotes.');
    const words = match[3].split(/\s+/).filter(Boolean), colour = colourOf(context, words.shift(), name), look = {font: '5x7', scaleX: 1, scaleY: 1, spacing: 1, align: 'left', gradient: null, outline: null, shadow: null, offset: [1, 1]};
    while (words.length) {
      const word = words.shift();
      if (word === 'center' || word === 'right' || word === 'left') look.align = word;
      else if (word === 'font') { look.font = words.shift(); if (!FONT_NAMES.includes(look.font)) throw new Error('There is no font "' + (look.font ?? '') + '". Fonts: ' + FONT_NAMES.join(', ') + '.'); }
      else if (word === 'scale') { const value = words.shift() || '', pair = SIZE.exec(value); [look.scaleX, look.scaleY] = pair ? [Number(pair[1]), Number(pair[2])] : [wholeIn(value, 1, 16, 'The scale', name), Number(value)]; if (look.scaleX < 1 || look.scaleY < 1 || look.scaleX > 16 || look.scaleY > 16) throw wrong(name, 'The scale is 1 to 16, or WIDTHxHEIGHT such as 2x3.'); }
      else if (word === 'spacing') look.spacing = wholeIn(words.shift(), 0, 32, 'The spacing', name);
      else if (word === 'gradient' || word === 'outline' || word === 'shadow') { look[word] = colourOf(context, words.shift(), name); if (word === 'shadow' && pointOf(words[0])) look.offset = pointOf(words.shift()); }
      else throw wrong(name, '"' + word + '" is not known here.');
    }
    const mask = textMask(match[2], look), at = pointOf(match[1]), left = look.align === 'center' ? at[0] - Math.floor(mask.width / 2) : look.align === 'right' ? at[0] - mask.width + 1 : at[0];
    const letter = (x, y) => x >= 0 && y >= 0 && x < mask.width && y < mask.height && mask.cells[y * mask.width + x] === 1;
    // Words that do not fit are cut like any shape, but with words that is nearly always a mistake: say so, with the numbers.
    const used = mask.cells.lastIndexOf(1) < 0 ? 0 : Math.floor(mask.cells.lastIndexOf(1) / mask.width) + 1, grown = look.outline ? 1 : 0;
    if (left - grown < 0 || left + mask.width - 1 + grown > width - 1 || at[1] - grown < 0 || at[1] + used - 1 + grown > height - 1) warn('the words "' + match[2] + '"' + (grown ? ' with their outline' : '') + ' reach from column ' + (left - grown) + ' to ' + (left + mask.width - 1 + grown) + ' and from row ' + (at[1] - grown) + ' to ' + (at[1] + used - 1 + grown) + '; the canvas is ' + width + ' x ' + height + ', so part of them is cut off.');
    const rim = (x, y) => look.outline !== null && !letter(x, y) && [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1]].some(([dx, dy]) => letter(x + dx, y + dy));
    if (look.shadow) for (let y = -1; y <= mask.height; y++) for (let x = -1; x <= mask.width; x++) if (letter(x, y) || rim(x, y)) setPixel(pixels, width, height, left + x + look.offset[0], at[1] + y + look.offset[1], look.shadow);
    for (let y = -1; y <= mask.height; y++) for (let x = -1; x <= mask.width; x++) {
      if (letter(x, y)) setPixel(pixels, width, height, left + x, at[1] + y, look.gradient && (y + 0.5) * 2 > mask.capHeight ? look.gradient : colour);
      else if (rim(x, y)) setPixel(pixels, width, height, left + x, at[1] + y, look.outline);
    }
  } else if (name === 'place') {
    const own = rest[0] === 'frame' && pointOf(rest[2]), at = pointOf(own ? rest[2] : rest[1]), words = rest.slice(own ? 3 : 2);
    if (!at) throw wrong(name);
    let frame = own ? wholeIn(rest[1], 1, 128, 'The frame', name) : 1, turned = null, across = 1, down = 1;
    while (words.length) {
      const word = words.shift();
      if (word === 'frame' && !own) frame = wholeIn(words.shift(), 1, 128, 'The frame', name);
      else if (word === 'flip' && ['x', 'y'].includes(words[0])) turned = words.shift();
      else if (word === 'repeat' && SIZE.test(words[0] || '')) { [across, down] = SIZE.exec(words.shift()).slice(1).map(Number); if (!across || !down || across > 256 || down > 256) throw wrong(name, 'repeat is ACROSSxDOWN, each from 1 to 256.'); }
      else throw wrong(name, '"' + word + '" is not known here.');
    }
    const source = own ? context.placeFrame(frame) : context.placeFile(rest[0], frame);
    const picture = turned === 'x' ? flipHorizontal(source.pixels, source.width, source.height) : turned === 'y' ? flipVertical(source.pixels, source.width, source.height) : source.pixels;
    for (let row = 0; row < down; row++) for (let column = 0; column < across; column++) blit(pixels, width, height, picture, source.width, source.height, at[0] + column * source.width, at[1] + row * source.height);
  } else throw new Error('"' + name + '" is not a step. Steps: ' + STEP_NAMES.join(', ') + '.');
  return pixels;
}
