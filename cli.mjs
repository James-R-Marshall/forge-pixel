// Pixel art from the command line: forge pixel <command>. The same drawings, tilesets and sets the Pixel app keeps,
// made and changed by the same code (kit.mjs, on the engine in engine/src/pixel-studio), kept by the same project
// service. Nothing here needs the app or the server to be running.
import fs from 'node:fs';
import path from 'node:path';
import {pixelKit, drawingWords, DRAWING_FORMATS, TILE_EXPORT_FORMATS, SET_EXPORT_FORMATS, KINDS, STARTERS} from './kit.mjs';
import {HOMESTEAD_FILE} from './starters.js';
import {pixelJSON} from './engine/src/pixel-studio/document.js';

export const PIXEL_COMMANDS = Object.freeze({
  'pixel new <project> <name> [--from starter:<id> | example:<id> | blank:<id> | <width>x<height> | <file> | -] [--palette <id>]':
    'A new drawing in a project. --from says what it starts as: a starter (forge pixel starters lists them), one of the engine\'s examples, an empty canvas by what it is for or by size, or a drawing written as text or saved as a recipe (a file, or - for what is piped in). Without --from it is an empty 32x32. --palette gives an empty canvas another palette (homestead, forge32, pico8, sweetie16, db32, gameboy, gray8).',
  'pixel list <project>': 'The drawings, tilesets and sets of a project.',
  'pixel inspect <project> <drawing>': 'What a drawing holds: size, layers, every frame\'s coverage and bounds, colours, and warnings about what looks like a mistake.',
  'pixel text <project> <drawing> [--out <file>]': 'The drawing written as text: its palette and every frame as rows of characters. Change it and give it back with apply.',
  'pixel apply <project> <drawing> <file | -> [--dry-run]': 'Replace a drawing with what is written in a file (the text form, or a saved recipe). It is checked first; a problem is said with its line. --dry-run checks and reports, and keeps nothing.',
  'pixel look <project> <drawing | tileset | set> [--out <file.png>] [--scale <n>] [--ground dark|bright|mid|#rrggbb] [--frame <n>]':
    'A picture to look at, enlarged: every frame of a drawing left to right, every tile of a tileset, or a set\'s contact sheet. Written to --out, or into the project\'s cache/looks/. Prints where it is and the report.',
  'pixel export <project> <drawing | tileset | set> [--for <format>] [--scale <n>] [--frame <n>] [--out <folder>] [--replace]':
    `Finished files, into the folder of the drawing, tileset or set in the project (items/<kind>/<name>/, where the Pixel app's own Export writes), or --out. A drawing: ${DRAWING_FORMATS.join(', ')}. A tileset: ${TILE_EXPORT_FORMATS.join(', ')}. A set: ${SET_EXPORT_FORMATS.join(', ')}. Without --for it is all. Existing files are kept unless --replace.`,
  'pixel import <project> <picture.png> [--frame <width>x<height>] [--name <name>]': 'A PNG as a new drawing. --frame cuts a sprite sheet into animation frames.',
  'pixel tiles add <project> <tileset> <drawing> [--slice] [--tile <width>x<height>] [--name <tile name>] [--frame <n>]':
    'Save a drawing as a tile of a tileset; the tileset is made if the project has none of that name. --slice cuts a larger drawing into tiles (by --tile, else by the drawing\'s grid), skipping empty squares.',
  'pixel tiles list <project> <tileset>': 'The tiles of a tileset: number, id and name.',
  'pixel tiles rename <project> <tileset> <tile> <new name>': 'Rename a tile. A tile is named by its id (tile-3), its name or its number.',
  'pixel tiles replace <project> <tileset> <tile> <drawing> [--frame <n>]': 'Put a drawing of the tile size in place of a tile.',
  'pixel tiles remove <project> <tileset> <tile>': 'Take a tile out of a tileset.',
  'pixel set <project> <name> <drawing> [<drawing> ...] [--scale <n>] [--sizes 2,4] [--grounds dark,bright,mid]':
    'Make a set (or make it again): drawings handled as one unit, such as a game\'s icons. Exporting it gives one PNG each, one atlas with its list, Godot resources and a contact sheet; the report names pictures that are empty, identical, or told apart only by colour.',
  'pixel starters': 'What a drawing can start from: the farm-style starters, the engine\'s examples, the empty canvases and the palettes.',
  'pixel starter <starter:id | example:id | palette> [--out <file>]': 'One of them as text, to read or change: forge pixel starter starter:villager. "palette" is the Homestead palette as a palette file.',
  'pixel words': 'The manual of a drawing written as text: its settings, the palette, typed rows, every drawing step, text, parts, nine-patch margins, and what reads well.',
  'pixel file <command> ...': 'The old studio\'s own command line, as it was, on files instead of a project (check, render, set, sheet, import, tiles, text, document). "forge pixel file guide" is its manual.',
});
export function pixelGuide() {
  return ['PIXEL', '', ...Object.entries(PIXEL_COMMANDS).map(([use, about]) => `  forge ${use}\n      ${about}`), '',
    'A drawing, a tileset or a set is named by its id (pixel:slime, tileset:overworld, pixelset:icons), the end of its id (slime) or its name.',
    'A drawing is written as text: settings, a palette of one character a colour, and frames of typed rows or drawing steps. "forge pixel words" is its manual.',
    '', '  forge pixel new farm "Hen" --from starter:villager', '  forge pixel text farm hen --out hen.txt     (change hen.txt)', '  forge pixel apply farm hen hen.txt', '  forge pixel look farm hen --ground "#4c8a3a"', '  forge pixel export farm hen --for godot'].join('\n');
}

export function pixelCommands(store) {
  const kit = pixelKit(store), fail = text => { throw new Error(text); };
  /** Reads the files a drawing's text names (a palette file, a drawing it places), each from the folder of the file that names it. */
  const filesIn = base => name => {
    if (/^homestead(\.txt)?$/i.test(name)) return {text: HOMESTEAD_FILE, id: 'homestead', resolve: filesIn(base)};
    const file = path.resolve(base, name);
    let text; try { text = fs.readFileSync(file, 'utf8').replace(/^﻿/, ''); } catch { throw new Error(`The file "${name}" could not be read (looked for ${file}).`); }
    return {text, id: file, resolve: filesIn(path.dirname(file))};
  };
  /** What was written, from a file or from what is piped in: {text, resolve}. A file's own folder is where the files it names are found. */
  async function written(source, stdin) {
    if (source === '-') return {text: await stdin()};
    let text; try { text = fs.readFileSync(source, 'utf8').replace(/^﻿/, ''); } catch { fail(`The file "${source}" could not be read.`); }
    return {text, resolve: filesIn(path.dirname(path.resolve(source)))};
  }
  const out = (file, data) => { const target = path.resolve(String(file)); fs.mkdirSync(path.dirname(target), {recursive: true}); fs.writeFileSync(target, data); return target; };
  const list = value => typeof value === 'string' ? value.split(',').map(part => part.trim()).filter(Boolean) : undefined;
  return {
    async new([folder, ...words], flags, {stdin}) {
      const name = words.join(' ').trim(); if (!folder || !name) fail('Usage: forge pixel new <project> <name> [--from starter:<id> | example:<id> | blank:<id> | <width>x<height> | <file> | -] [--palette <id>]');
      const from = typeof flags.from === 'string' ? flags.from : flags.from === true ? fail('--from needs a value. See: forge pixel starters') : undefined;
      if (from === '-' || (from && !/^(starter|example|blank):|^\d{1,3}x\d{1,3}$/i.test(from))) return kit.create(folder, name, await written(from, stdin));
      return kit.create(folder, name, {from, palette: typeof flags.palette === 'string' ? flags.palette : undefined});
    },
    list([folder]) { if (!folder) fail('Usage: forge pixel list <project>'); return kit.list(folder); },
    inspect([folder, wanted]) { if (!folder || !wanted) fail('Usage: forge pixel inspect <project> <drawing>'); return kit.inspect(folder, wanted); },
    text([folder, wanted], flags) {
      if (!folder || !wanted) fail('Usage: forge pixel text <project> <drawing> [--out <file>]');
      const text = kit.text(folder, wanted);
      return typeof flags.out === 'string' ? {file: out(flags.out, text)} : text;
    },
    async apply([folder, wanted, source], flags, {stdin}) {
      if (!folder || !wanted || !source) fail('Usage: forge pixel apply <project> <drawing> <file | -> [--dry-run]');
      return kit.apply(folder, wanted, ...(({text, resolve}) => [text, {dryRun: !!flags['dry-run'], resolve}])(await written(source, stdin)));
    },
    async look([folder, wanted], flags) {
      if (!folder || !wanted) fail('Usage: forge pixel look <project> <drawing | tileset | set> [--out <file.png>] [--scale <n>] [--ground <ground>] [--frame <n>]');
      const {png, about} = await kit.look(folder, wanted, {scale: flags.scale, ground: flags.ground, frame: flags.frame});
      const file = out(typeof flags.out === 'string' ? flags.out : path.join(store.open(folder).path, 'cache', 'looks', about.id.replace(':', '-') + '.png'), png);
      return {file, ...about};
    },
    async export([folder, wanted], flags) {
      if (!folder || !wanted) fail('Usage: forge pixel export <project> <drawing | tileset | set> [--for <format>] [--scale <n>] [--frame <n>] [--out <folder>] [--replace]');
      return kit.export(folder, wanted, {format: typeof flags.for === 'string' ? flags.for : 'all', scale: flags.scale, frame: flags.frame, out: typeof flags.out === 'string' ? flags.out : undefined, replace: !!flags.replace});
    },
    async import([folder, file], flags) {
      if (!folder || !file) fail('Usage: forge pixel import <project> <picture.png> [--frame <width>x<height>] [--name <name>]');
      const {importPicture} = await import('./engine/src/pixel-studio/cli.mjs');
      const read = await importPicture(file, {frame: typeof flags.frame === 'string' ? flags.frame : undefined}), name = typeof flags.name === 'string' ? flags.name : path.basename(file).replace(/\.[^.]+$/, '');
      return {...await kit.create(folder, name, {text: pixelJSON(read.document)}), ...(read.notes.length ? {importNotes: read.notes} : {})};
    },
    async tiles([action, folder, tileset, ...rest], flags) {
      const usage = 'Usage: forge pixel tiles add|list|rename|replace|remove <project> <tileset> ... (see: forge guide)';
      if (!['add', 'list', 'rename', 'replace', 'remove'].includes(action) || !folder || !tileset) fail(usage);
      if (action === 'list') return kit.tilesList(folder, tileset);
      if (action === 'add') { if (!rest[0]) fail('Usage: forge pixel tiles add <project> <tileset> <drawing> [--slice] [--tile <width>x<height>] [--name <tile name>] [--frame <n>]'); return kit.tilesAdd(folder, tileset, rest[0], {slice: !!flags.slice, tile: typeof flags.tile === 'string' ? flags.tile : undefined, name: typeof flags.name === 'string' ? flags.name : undefined, frame: flags.frame}); }
      if (!rest[0]) fail(usage);
      if (action === 'remove') return kit.tilesChange(folder, tileset, rest[0], {remove: true});
      if (action === 'rename') { if (!rest[1]) fail('Usage: forge pixel tiles rename <project> <tileset> <tile> <new name>'); return kit.tilesChange(folder, tileset, rest[0], {rename: rest.slice(1).join(' ')}); }
      if (!rest[1]) fail('Usage: forge pixel tiles replace <project> <tileset> <tile> <drawing> [--frame <n>]');
      return kit.tilesChange(folder, tileset, rest[0], {replace: rest[1], frame: flags.frame});
    },
    async set([folder, name, ...drawings], flags) {
      if (!folder || !name || !drawings.length) fail('Usage: forge pixel set <project> <name> <drawing> [<drawing> ...] [--scale <n>] [--sizes 2,4] [--grounds dark,bright,mid]');
      return kit.setMake(folder, name, drawings, {scale: flags.scale, sizes: list(flags.sizes)?.map(Number), grounds: list(flags.grounds)});
    },
    starters: () => kit.starts(),
    starter([from], flags) {
      if (!from) fail(`Usage: forge pixel starter <starter:id | example:id | palette> [--out <file>]. Starters: ${Object.keys(STARTERS).join(', ')}.`);
      const text = from === 'palette' ? HOMESTEAD_FILE : kit.startText(from);
      return typeof flags.out === 'string' ? {file: out(flags.out, text)} : text;
    },
    words: () => drawingWords(),
  };
}
export {KINDS};

/** The old studio's own command line, on files: forge pixel file <command> ... It prints as it always did; the exit code. */
export async function runPixelFile(argv) {
  const {runPixelCLI} = await import('./engine/src/pixel-studio/cli.mjs');
  try { await runPixelCLI([...argv]); return 0; }
  catch (error) { console.log(JSON.stringify({ok: false, error: error.message}, null, 2)); return 1; }
}
