// Pure adapter for the shared server contract (docs/WORKSPACES.md): validation, canonical JSON and export
// bytes for pixel-art drawings. It never touches the filesystem; the shared server owns paths and writes.
// The editor uses the same functions for its own downloads, so both paths export identical files.
//
// The same routes also carry a set of drawings (sets.js): a set is saved like a drawing, as a file that lists
// drawings saved beside it, and it is exported by sending those drawings along in "recipes". The command line's
// `set` reads the very same file.
import {MAX_PIXEL_BYTES, validatePixelDocument, pixelJSON, safeStem} from './document.js';
import {scaleNearest} from './pixels.js';
import {buildSheet, flattenAll, gifFrames, godotSpriteFrames, sheetDescription} from './export.js';
import {encodePNG} from './png.js';
import {encodeGIF} from './gif.js';
import {SET_FORMAT, validatePixelSet} from './sets.js';
import {SET_EXPORT_FORMATS, ninePatchFiles, setItems, setFiles, sheetNote} from './set-export.js';
import {printPixelText, printPaletteFile} from './text.js';

export const MAX_DOCUMENT_BYTES = MAX_PIXEL_BYTES;

/** True for a set of drawings (its format says so); everything else is taken to be a drawing. */
export const isSetDocument = input => typeof input === 'object' && input !== null && !Array.isArray(input) && input.format === SET_FORMAT;
/** A set as it is stored and sent: the set file, and for an export the recipes of its drawings by file name. */
function validateSetDocument(input) {
  const {recipes, ...rest} = input, set = validatePixelSet(rest);
  if (recipes === undefined || recipes === null) return set;
  if (typeof recipes !== 'object' || Array.isArray(recipes)) throw new Error('"recipes" holds the drawings of the set by file name: {"axe.cfpixel.json": {...}}.');
  const listed = new Set(set.drawings.map(entry => entry.file)), checked = {};
  for (const [file, recipe] of Object.entries(recipes)) {
    if (!listed.has(file)) throw new Error('The set does not list a drawing "' + file + '".');
    try { checked[file] = validatePixelDocument(recipe); } catch (error) { throw new Error(file + ': ' + error.message); }
  }
  return {...set, recipes: checked};
}
export const validateDocument = input => isSetDocument(input) ? validateSetDocument(input) : validatePixelDocument(input);
/** A set as the text of its file: what the command line's `set` reads. The drawings sent along for an export are not stored in it. */
export function setJSON(input) {
  const {recipes, ...set} = validateSetDocument(input);
  return JSON.stringify({...set, drawings: set.drawings.map(entry => ({file: entry.file, name: entry.name, frame: entry.frame, ...(entry.ninepatch ? {ninepatch: entry.ninepatch} : {}), ...(entry.stretch ? {stretch: entry.stretch} : {})}))}, null, 1) + '\n';
}
export const documentJSON = input => isSetDocument(input) ? setJSON(input) : pixelJSON(input);

export const EXPORT_TARGETS = Object.freeze({
  png: {label: 'Picture', files: '.png', description: 'The frame you are on, as one PNG.'},
  sheet: {label: 'Sprite sheet', files: '-sheet.png, -sheet.json', description: 'Every frame on one PNG, with a list of where each frame is and how long it shows.'},
  gif: {label: 'Animated GIF', files: '.gif', description: 'The animation as it plays. At most 256 colours; soft edges become hard.'},
  godot: {label: 'Godot 4 sprite', files: '-sheet.png, .tres', description: 'A sprite sheet and a SpriteFrames resource for AnimatedSprite2D. Keep the two files together.'}
});
export const PIXEL_EXPORT_FORMATS = Object.freeze([...Object.keys(EXPORT_TARGETS), 'all']);
/** What the editor exports besides: for interface pieces, for AI agents, for other drawings. None of them is part of "all" unless said. */
export const INTERFACE_TARGETS = Object.freeze({
  stylebox: {label: 'Godot 4 panel or button', files: '.png, -stylebox.tres, -stretched.png', description: 'For a nine-patch piece: the picture, a StyleBoxTexture with its margins, and the piece stretched to three sizes to look at. Also part of Everything.'},
  text: {label: 'Text form', files: '.txt', description: 'The drawing written as text, the form AI agents and the command line read and write.'},
  palette: {label: 'Palette file', files: '-palette.txt', description: 'The palette as a file that other drawings can load.'}
});
/** The most files the shared server writes for one export request; a set with more is sent in parts ("all#2"). */
export const EXPORT_PART = 16;
// The shared server takes letters, digits, "-", "_" and "." in an export's file name, so a larger size of a set
// picture is "<name>-2x.png" from the app where the command line writes "<name>@2x.png".
const largeName = factor => '-' + factor + 'x';

/** Return export files as safe leaf {name, data} objects for the given format. */
export async function exportFiles(document, {format = 'all', ninePatch = true} = {}) {
  if (isSetDocument(document)) return exportSetFiles(validateSetDocument(document), format);
  const drawing = validateDocument(document);
  if (!PIXEL_EXPORT_FORMATS.includes(format) && !Object.hasOwn(INTERFACE_TARGETS, format)) throw new Error('Choose what to export: ' + PIXEL_EXPORT_FORMATS.join(', ') + '; or ' + Object.keys(INTERFACE_TARGETS).join(', ') + '.');
  const slug = safeStem(drawing.name, 'pixel'), wants = target => format === 'all' || format === target, files = [];
  if (format === 'text') return [{name: slug + '.txt', data: printPixelText(drawing)}];
  if (format === 'palette') return [{name: slug + '-palette.txt', data: printPaletteFile(drawing.palette, drawing.name)}];
  if (format === 'stylebox' && !drawing.ninePatch) throw new Error('This drawing has no nine-patch margins yet. Set them first: they say which part of the picture stretches.');
  // A drawing that carries nine-patch margins is also an interface piece. The command line adds these files itself
  // (ninePatch: false), from margins written in the text, and in the order it always did.
  const piece = ninePatch && drawing.ninePatch && (format === 'stylebox' || format === 'all');
  if (wants('png') || piece) {
    const {state, pictures} = flattenAll(drawing), scale = state.export.scale;
    files.push({name: slug + '.png', data: await encodePNG(scaleNearest(pictures[state.export.frame], state.width, state.height, scale), state.width * scale, state.height * scale)});
  }
  if (wants('sheet') || wants('godot')) {
    const sheet = buildSheet(drawing), image = slug + '-sheet.png';
    files.push({name: image, data: await encodePNG(sheet.pixels, sheet.width, sheet.height)});
    if (wants('sheet')) files.push({name: slug + '-sheet.json', data: sheetDescription(sheet, image)});
    if (wants('godot')) files.push({name: slug + '.tres', data: godotSpriteFrames(sheet, image)});
  }
  if (wants('gif')) files.push({name: slug + '.gif', data: encodeGIF(gifFrames(drawing))});
  if (piece) {
    const {state, pictures} = flattenAll(drawing);
    files.push(...(await ninePatchFiles(slug, pictures[state.export.frame], state.width, state.height, drawing.ninePatch, {godot: true, image: slug + '.png', scale: state.export.scale})).files);
  }
  return files;
}

/** A set with its drawings sent along, as {set, items}: what the command line builds from the files it reads. */
export async function loadSetDocument(document) {
  const {recipes, ...set} = validateSetDocument(document);
  if (!recipes) throw new Error('Send the drawings of the set with it: "recipes": {"axe.cfpixel.json": {...}}.');
  const items = await setItems(set, file => {
    if (!recipes[file]) throw new Error('this drawing was not sent with the set.');
    return {document: recipes[file], extras: {ninePatch: recipes[file].ninePatch ?? null, paletteFile: recipes[file].paletteFile ?? '', placed: [], warnings: []}};
  });
  return {set, items};
}
/**
 * The files of a set. `format` is png, atlas, godot or all, alone for every file or with a part number ("all#2")
 * for the files the shared server can take in one request: part 1 holds the first 16, part 2 the next 16.
 * The report is the last file, as the command line writes it.
 */
async function exportSetFiles(document, format) {
  const [target, part] = String(format).split('#');
  if (!SET_EXPORT_FORMATS.includes(target) || (part !== undefined && !/^[1-9]\d{0,3}$/.test(part))) throw new Error('Choose what to export of a set: ' + SET_EXPORT_FORMATS.join(', ') + ', and for more than ' + EXPORT_PART + ' files a part, "all#2".');
  const {files, report, sheet, slug} = await setFiles(await loadSetDocument(document), {format: target, large: largeName});
  report.files = files.map(file => file.name); report.preview = sheetNote(slug, sheet);
  files.push({name: slug + '.report.json', data: JSON.stringify(report, null, 2) + '\n'});
  if (part === undefined) return files;
  const some = files.slice((Number(part) - 1) * EXPORT_PART, Number(part) * EXPORT_PART);
  if (!some.length) throw new Error('This set has ' + files.length + ' files, ' + Math.ceil(files.length / EXPORT_PART) + ' parts; there is no part ' + part + '.');
  return some;
}
