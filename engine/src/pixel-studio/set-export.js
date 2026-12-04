// What a set of drawings becomes: a PNG each, one atlas with its list, Godot resources, larger sizes, a contact
// sheet and a report. Pure: the command line reads the drawings from files and writes the result into a folder,
// the app sends the drawings along and lets its server write. Both call setFiles, so both get the same files.
import {scaleNearest, bounds, usedColors, isEmpty, samePixels} from './pixels.js';
import {documentToState, flattenFrame, safeStem} from './document.js';
import {encodePNG} from './png.js';
import {checkNinePatch, fitNinePatch, ninePatchPreview, godotStyleBox, godotAtlasTexture} from './ninepatch.js';
import {buildAtlas, atlasList, contactSheet, silhouetteMatch} from './sets.js';
import {enlargeClean} from './upscale.js';

/** What a set can be written as: each drawing's own PNG, the atlas with its list, the Godot resources, or all of them. */
export const SET_EXPORT_FORMATS = Object.freeze(['png', 'atlas', 'godot', 'all']);

/** An enlarged picture as PNG bytes; a picture too large for a PNG is refused in words that say what to change. */
export async function enlargedPNG(pixels, width, height, factor, what) {
  if (width * factor > 16384 || height * factor > 16384) throw new Error(what + ' would be ' + width * factor + ' x ' + height * factor + ' pixels, more than a PNG holds here (16384 a side). Use a smaller scale.');
  return encodePNG(scaleNearest(pixels, width, height, factor), width * factor, height * factor);
}
/** The files and facts a nine-patch piece adds to a render: the stretched preview and, for Godot, the StyleBoxTexture. */
export async function ninePatchFiles(name, picture, width, height, margins, {godot, image, scale = 1}) {
  const preview = ninePatchPreview(picture, width, height, margins), factor = Math.max(1, Math.min(8, Math.floor(1024 / preview.width), Math.floor(768 / preview.height)));
  const files = [{name: name + '-stretched.png', data: await enlargedPNG(preview.pixels, preview.width, preview.height, factor, 'The stretched preview')}];
  if (godot) files.push({name: name + '-stylebox.tres', data: godotStyleBox(image, margins, {scale})});
  return {files, stretched: {file: name + '-stretched.png', scale: factor, sizes: preview.sizes, shows: 'the piece at its own size and stretched, on a mid grey ground'}};
}

/**
 * The pictures of a set, one for each entry: [{name, file, frame, width, height, pixels, ninePatch, paletteFile, warnings}].
 * `read(file)` gives the drawing an entry names, as {document, extras: {ninePatch, paletteFile, warnings}}, and may be
 * asynchronous. `key(file)` tells two spellings of one file apart from two files (the command line gives full paths).
 */
export async function setItems(set, read, key = file => file) {
  const loaded = new Map(), items = [];
  for (const entry of set.drawings) {
    const id = key(entry.file);
    try {
      const first = !loaded.has(id);
      if (first) loaded.set(id, await read(entry.file));
      const {document, extras} = loaded.get(id), state = documentToState(document);
      if (entry.frame > state.frames.length) throw new Error('it has ' + state.frames.length + (state.frames.length === 1 ? ' frame' : ' frames') + '; there is no frame ' + entry.frame + '.');
      const ninePatch = entry.ninepatch ? fitNinePatch(entry.ninepatch, state.width, state.height, entry.stretch ?? extras.ninePatch?.stretch) : extras.ninePatch;
      // What the steps of a file warn about is told once, with the first picture taken from that file.
      items.push({name: entry.name, file: entry.file, frame: entry.frame, width: state.width, height: state.height, pixels: flattenFrame(state, entry.frame - 1), ninePatch, paletteFile: extras.paletteFile, warnings: first ? extras.warnings : []});
    } catch (error) { throw new Error(entry.name + ' (' + entry.file + '): ' + error.message); }
  }
  return items;
}
/** Facts about a set: each drawing's size, coverage and colours, the nine-patch checks, and what looks alike. */
export function describeSet({set, items}) {
  const warnings = [], notes = [], palettes = new Map();
  const drawings = items.map(item => {
    let filled = 0; for (let at = 3; at < item.pixels.length; at += 4) if (item.pixels[at]) filled++;
    const facts = {name: item.name, file: item.file, ...(item.frame > 1 ? {frame: item.frame} : {}), size: {width: item.width, height: item.height}, coverage: Number((filled / (item.width * item.height)).toFixed(3)), bounds: bounds(item.pixels, item.width, item.height), colorCount: usedColors(item.pixels, 100000).length};
    if (!filled) warnings.push(item.name + ' is empty.');
    warnings.push(...item.warnings.map(text => item.name + ' (' + item.file + '): ' + text));
    if (item.ninePatch) { const check = checkNinePatch(item.pixels, item.width, item.height, item.ninePatch); facts.ninePatch = {...item.ninePatch, stretchesWide: check.wide, stretchesTall: check.tall}; warnings.push(...check.problems.map(problem => item.name + ': ' + problem)); }
    palettes.set(item.paletteFile || '(its own)', (palettes.get(item.paletteFile || '(its own)') || 0) + 1);
    return facts;
  });
  for (let first = 0; first < items.length; first++) for (let second = first + 1; second < items.length; second++) {
    const a = items[first], b = items[second];
    if (a.width !== b.width || a.height !== b.height || isEmpty(a.pixels) || isEmpty(b.pixels)) continue;
    if (samePixels(a.pixels, b.pixels)) warnings.push(a.name + ' and ' + b.name + ' are the same picture.');
    else { const match = silhouetteMatch(a.pixels, b.pixels); if (match >= 0.9) notes.push(a.name + ' and ' + b.name + ' have nearly the same outline (' + Math.round(match * 100) + '% of their filled pixels are shared); only colour tells them apart.'); }
  }
  if (palettes.size > 1) notes.push('The drawings do not all name the same palette file: ' + [...palettes].map(([name, count]) => count + ' use ' + name).join(', ') + '.');
  return {name: set.name, drawings, colorCount: usedColors(items.map(item => item.pixels), 100000).length, warnings, notes};
}
/** What a report says about the contact sheet of a set. */
export const sheetNote = (slug, sheet) => ({file: slug + '-sheet.png', scale: sheet.scale, size: {width: sheet.width, height: sheet.height}, grounds: sheet.grounds,
  shows: 'every drawing enlarged, in the order of the set, once on each ground from top to bottom; the names are under the first ground; the strip at the bottom is true size'});

/**
 * Every file of a set, in the order they are written, with the report so far: {files: [{name, data}], report, sheet, slug}.
 * `loaded` is {set, items} (validatePixelSet, setItems). `large(factor)` is what a larger size adds to a picture's
 * name: "@2x" from the command line; the app's server takes no "@" in a file name and gets "-2x".
 * The caller adds where the files went and the sheet's note (sheetNote) to the report.
 */
export async function setFiles(loaded, {format = 'all', large = factor => '@' + factor + 'x'} = {}) {
  if (!SET_EXPORT_FORMATS.includes(format)) throw new Error('The format is one of: ' + SET_EXPORT_FORMATS.join(', ') + '.');
  const {set, items} = loaded, slug = safeStem(set.name, 'set'), wants = target => format === 'all' || format === target, files = [], report = {ok: true, ...describeSet(loaded)};
  const sized = items.map(item => ({name: item.name, width: item.width * set.scale, height: item.height * set.scale, pixels: scaleNearest(item.pixels, item.width, item.height, set.scale)}));
  if (wants('png') || wants('godot')) {
    for (const item of sized) files.push({name: item.name + '.png', data: await encodePNG(item.pixels, item.width, item.height)});
    for (const factor of set.sizes) for (const item of items) {
      const big = set.enlarge === 'clean' ? enlargeClean(item.pixels, item.width, item.height, factor) : {pixels: scaleNearest(item.pixels, item.width, item.height, factor), width: item.width * factor, height: item.height * factor};
      files.push({name: item.name + large(factor) + '.png', data: await encodePNG(big.pixels, big.width, big.height)});
    }
    if (set.sizes.length) report.sizes = {factors: set.sizes, enlarge: set.enlarge, files: set.sizes.map(factor => '<name>' + large(factor) + '.png').join(', ')};
  }
  if (wants('atlas') || wants('godot')) {
    const atlas = buildAtlas(sized, set.atlas), image = slug + '-atlas.png';
    const margins = Object.fromEntries(items.filter(item => item.ninePatch).map(item => [item.name, {ninePatch: {left: item.ninePatch.left * set.scale, top: item.ninePatch.top * set.scale, right: item.ninePatch.right * set.scale, bottom: item.ninePatch.bottom * set.scale}}]));
    files.push({name: image, data: await encodePNG(atlas.pixels, atlas.width, atlas.height)}, {name: slug + '-atlas.json', data: atlasList(set.name, image, atlas, set.scale, margins)});
    report.atlas = {file: image, list: slug + '-atlas.json', size: {width: atlas.width, height: atlas.height}};
    if (wants('godot')) {
      for (const cell of atlas.cells) files.push({name: cell.name + '.tres', data: godotAtlasTexture(image, [cell.x, cell.y, cell.width, cell.height])});
      report.godot = {atlasTextures: '<name>.tres', styleBoxes: items.filter(item => item.ninePatch).map(item => item.name + '-stylebox.tres')};
    }
  }
  for (const item of items.filter(piece => piece.ninePatch)) {
    const extra = await ninePatchFiles(item.name, item.pixels, item.width, item.height, item.ninePatch, {godot: wants('godot'), image: item.name + '.png', scale: set.scale});
    files.push(...extra.files); report.drawings.find(drawing => drawing.name === item.name).ninePatch.stretched = extra.stretched;
  }
  const sheet = contactSheet(items, set.sheet);
  files.push({name: slug + '-sheet.png', data: await encodePNG(sheet.pixels, sheet.width, sheet.height)});
  const names = files.map(file => file.name.toLowerCase()), twice = names.find((name, index) => names.indexOf(name) !== index || name === slug + '.report.json');
  if (twice) throw new Error('Two files of this set would both be called "' + twice + '". Give the set or one of its drawings another name.');
  return {files, report, sheet, slug};
}
