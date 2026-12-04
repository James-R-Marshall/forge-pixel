#!/usr/bin/env node
// Model Context Protocol server for the Pixel Art studio: the same abilities as cli.mjs, offered as tools that an AI
// client (Claude Code, Codex and others) can call directly. It speaks JSON-RPC 2.0 over standard input and output,
// one JSON message per line, and needs only Node.
//   Register it with a client as:  node <CharacterForge>/src/pixel-studio/mcp.mjs
import {readFile, mkdir, writeFile} from 'node:fs/promises';
import path from 'node:path';
import {createInterface} from 'node:readline';
import {fileURLToPath} from 'node:url';
import {PIXEL_VERSION, pixelJSON} from './document.js';
import {printPixelText} from './text.js';
import {GUIDE} from './guide.js';
import {EXAMPLES, STEP_EXAMPLES, PIXEL_EXPORT_FORMATS, SET_EXPORT_FORMATS, TILE_EXPORT_FORMATS, readableJSON, loadDrawing, checkAny, renderAny, importPicture, writeDrawing, tilesAdd, tilesList, tilesChange, tilesShow, tilesPicture, tilesExport} from './cli.mjs';

const drawing = {type: 'string', description: 'The drawing: its text form (typed rows of pixels, drawing steps, or both; section 2 of the guide), a saved recipe (JSON), example:<id> (' + Object.keys({...EXAMPLES, ...STEP_EXAMPLES}).join(', ') + '), or the path of a file holding the text or the recipe.'};
const base = {type: 'string', description: 'Only for a drawing or a set given as text: the folder in which the files it names are looked up (a palette file, placed drawings, the drawings of a set). A file uses its own folder. Default: the working folder.'};
const tileset = {type: 'string', description: 'Path of the tileset file; it ends in .cftiles.json. The app shows the tilesets in its saves/tiles folder.'};
const tile = {type: 'string', description: 'The tile: its id (tile-3), its name, or its number in the tileset counting from 1.'};
export const PIXEL_TOOLS = Object.freeze([
  {name: 'pixel_guide', description: 'How to make pixel art with CharacterForge: the text form of a drawing (palette characters and one row of characters per row of pixels), drawing steps (shapes, fill, outline, mirror, shade, dither, text in pixel fonts, placing other drawings), frames and layers, sets of drawings with one palette file, an atlas and a contact sheet, nine-patch panels and buttons, tilesets, the exports and how to use them in Godot. Read this first.', inputSchema: {type: 'object', properties: {}}},
  {name: 'pixel_examples', description: 'The built-in example drawings with their full text, to start from: first the ones typed pixel by pixel, then the ones built from drawing steps. Each is also usable as example:<id> wherever a drawing is expected.', inputSchema: {type: 'object', properties: {}}},
  {name: 'pixel_check', description: 'Validate a drawing and report what it contains: size, layers, per-frame coverage and bounds, colours, warnings. A mistake in the text is reported with its line number. A drawing with nine-patch margins is told whether its edges stretch cleanly and where they do not. Given a set file instead (JSON with a list of drawings), every drawing of the set is checked, and drawings that look alike are named.', inputSchema: {type: 'object', properties: {drawing, base}, required: ['drawing']}},
  {name: 'pixel_render', description: 'Write a drawing into a folder as PNG, sprite sheet with frame list, animated GIF and Godot 4 SpriteFrames, plus the saved recipe the app opens, a report and a preview picture. Returns the report and the preview as an image (every frame left to right on a checkered ground), so you can see what you drew and render again after changing it. A drawing with nine-patch margins also gets a picture of itself stretched (returned as a second image) and a Godot StyleBoxTexture. Given a set file as `drawing` (JSON with a list of drawings, or its path), every drawing of the set is written as its own PNG, with one atlas, its list of rectangles and a Godot AtlasTexture for each; the image returned is the contact sheet: all drawings enlarged on a dark, a bright and a mid ground.',
    inputSchema: {type: 'object', properties: {drawing, folder: {type: 'string', description: 'Folder to write into; created if missing.'}, format: {type: 'string', enum: [...new Set([...PIXEL_EXPORT_FORMATS, ...SET_EXPORT_FORMATS])], description: 'Which exports to write. Default all. A drawing takes ' + PIXEL_EXPORT_FORMATS.join(', ') + '; a set takes ' + SET_EXPORT_FORMATS.join(', ') + '.'},
      scale: {type: 'integer', minimum: 1, maximum: 16, description: 'Enlarge the exported pictures by this whole number. Default: the drawing\'s own setting (1). Use 1 for a game engine. Not for a set, which has its own "scale".'}, frame: {type: 'integer', minimum: 1, description: 'Which frame the PNG shows. Default 1.'},
      ground: {type: 'string', description: 'The ground of the preview: dark, bright, mid or a colour such as #1b1613. Default: the checkered ground that shows transparency.'}, base, picture: {type: 'boolean', description: 'Return the preview picture as an image. Default true.'}}, required: ['drawing', 'folder']}},
  {name: 'pixel_convert', description: 'Turn a drawing into the other form: "text" (the form you write) or "document" (the .cfpixel.json recipe the app opens). Returns it, and writes it to `file` when given. To make a drawing appear under Open in the app, write the document to <app saves>/pixel/<name in lower case with dashes>.cfpixel.json. The document keeps nine-patch margins and the name of the palette file; the app shows both, and a person there can change the margins.',
    inputSchema: {type: 'object', properties: {drawing, to: {type: 'string', enum: ['text', 'document']}, file: {type: 'string', description: 'Optional file to write.'}, base}, required: ['drawing', 'to']}},
  {name: 'pixel_import', description: 'Read a PNG picture as a drawing in text form. Give frame as WIDTHxHEIGHT to cut a sprite sheet into animation frames. Writes it to `file` when given (a name ending in .json gets the saved recipe).',
    inputSchema: {type: 'object', properties: {picture: {type: 'string', description: 'Path of a PNG file.'}, frame: {type: 'string', description: 'Frame size, for example 16x16.'}, name: {type: 'string'}, file: {type: 'string', description: 'Optional file to write.'}}, required: ['picture']}},
  {name: 'pixel_tiles_add', description: 'Save a drawing as a tile in a tileset file for later use, creating the tileset if the file does not exist. The drawing must have the tileset\'s tile size, or set slice to cut a larger drawing into tiles (empty squares are skipped). Returns the tileset\'s tiles and a picture of them.',
    inputSchema: {type: 'object', properties: {tileset, drawing, name: {type: 'string', description: 'Name of the tile. Default: the drawing\'s name.'}, slice: {type: 'boolean', description: 'Cut the drawing into tile-size pieces. Default false.'},
      tileSize: {type: 'string', description: 'Only when creating the tileset: its tile size as WIDTHxHEIGHT. Default: the drawing\'s size.'}, setName: {type: 'string', description: 'Only when creating the tileset: its name. Default: from the file name.'}, frame: {type: 'integer', minimum: 1, description: 'Which frame of the drawing to take. Default 1.'},
      columns: {type: 'integer', minimum: 0, maximum: 64, description: 'How many tiles go in a row of the atlas; kept in the tileset. 0 is a near-square atlas.'},
      picture: {type: 'boolean', description: 'Return the picture of the tileset. Default true.'}}, required: ['tileset', 'drawing']}},
  {name: 'pixel_tiles_list', description: 'The tiles of a tileset with their numbers, ids and names, and a picture of them in order on a checkered ground.', inputSchema: {type: 'object', properties: {tileset, picture: {type: 'boolean', description: 'Return the picture. Default true.'}}, required: ['tileset']}},
  {name: 'pixel_tiles_show', description: 'One tile as a drawing in text form, to look at closely or to edit and put back with pixel_tiles_change.', inputSchema: {type: 'object', properties: {tileset, tile}, required: ['tileset', 'tile']}},
  {name: 'pixel_tiles_change', description: 'Change one tile of a tileset: give rename (a new name), replace (a drawing of the tile size), or remove: true. Removing cannot be undone.',
    inputSchema: {type: 'object', properties: {tileset, tile, rename: {type: 'string'}, replace: drawing, remove: {type: 'boolean'}, frame: {type: 'integer', minimum: 1, description: 'Which frame of the replacement drawing to take. Default 1.'}}, required: ['tileset', 'tile']}},
  {name: 'pixel_tiles_export', description: 'Write a tileset into a folder as one atlas PNG with a JSON list of its tiles and a Godot 4 TileSet resource. Returns what was written, each tile\'s place being its number in order across `columns`.',
    inputSchema: {type: 'object', properties: {tileset, folder: {type: 'string', description: 'Folder to write into; created if missing.'}, format: {type: 'string', enum: [...TILE_EXPORT_FORMATS], description: 'Default all.'}, columns: {type: 'integer', minimum: 0, maximum: 64, description: 'How many tiles go in a row of this atlas. Default: the tileset\'s own setting.'}}, required: ['tileset', 'folder']}}
]);
const text = value => ({type: 'text', text: typeof value === 'string' ? value : readableJSON(value)});
const image = data => ({type: 'image', data: Buffer.from(data).toString('base64'), mimeType: 'image/png'});
/** Run one tool. Returns MCP content; a drawing that fails comes back as an ordinary result with isError, so the model can fix it. */
export async function callPixelTool(name, input = {}) {
  try {
    if (name === 'pixel_guide') return {content: [text(GUIDE)]};
    if (name === 'pixel_examples') return {content: [text(Object.entries(EXAMPLES).map(([id, item]) => ({id, use: 'example:' + id, description: item.description, text: item.text}))), text(Object.entries(STEP_EXAMPLES).map(([id, item]) => ({id, use: 'example:' + id, description: item.description, text: item.text})))]};
    if (name === 'pixel_check') return {content: [text({ok: true, ...await checkAny(input.drawing, {base: input.base})})]};
    if (name === 'pixel_render') {
      if (typeof input.folder !== 'string' || !input.folder) throw new Error('pixel_render needs "folder".');
      const report = await renderAny(input.drawing, {out: input.folder, format: input.format, scale: input.scale, frame: input.frame, ground: input.ground, base: input.base}), content = [text(report)];
      if (input.picture !== false) content.push(image(await readFile(path.join(report.folder, report.preview.file))));
      if (input.picture !== false && report.ninePatch?.stretched) content.push(image(await readFile(path.join(report.folder, report.ninePatch.stretched.file))));
      return {content};
    }
    if (name === 'pixel_convert') {
      if (input.to !== 'text' && input.to !== 'document') throw new Error('pixel_convert needs "to": "text" or "document".');
      const document = await loadDrawing(input.drawing, {base: input.base}), result = input.to === 'text' ? printPixelText(document) : pixelJSON(document);
      if (input.file) { await mkdir(path.dirname(path.resolve(input.file)), {recursive: true}); await writeFile(input.file, result); }
      return {content: [text(result), ...(input.file ? [text({ok: true, file: path.resolve(input.file)})] : [])]};
    }
    if (name === 'pixel_import') {
      const result = await importPicture(input.picture, {frame: input.frame, name: input.name}), content = [text(printPixelText(result.document))];
      content.push(text({ok: true, frames: result.frames, size: result.size, ...(result.notes.length ? {notes: result.notes} : {}), ...(input.file ? {file: await writeDrawing(result.document, input.file)} : {})}));
      return {content};
    }
    if (name === 'pixel_tiles_add' || name === 'pixel_tiles_list' || name === 'pixel_tiles_change') {
      const result = name === 'pixel_tiles_add' ? await tilesAdd(input.tileset, input.drawing, {name: input.name, setName: input.setName, tile: input.tileSize, slice: input.slice === true, frame: input.frame ?? 1, columns: input.columns})
        : name === 'pixel_tiles_list' ? await tilesList(input.tileset) : await tilesChange(input.tileset, input.tile, {rename: input.rename, replace: input.replace, remove: input.remove === true, frame: input.frame ?? 1});
      const content = [text(result)];
      if (input.picture !== false && name !== 'pixel_tiles_change' && result.tiles.length) content.push(image((await tilesPicture(input.tileset)).data));
      return {content};
    }
    if (name === 'pixel_tiles_show') return {content: [text(printPixelText(await tilesShow(input.tileset, input.tile)))]};
    if (name === 'pixel_tiles_export') {
      if (typeof input.folder !== 'string' || !input.folder) throw new Error('pixel_tiles_export needs "folder".');
      return {content: [text(await tilesExport(input.tileset, {out: input.folder, format: input.format, columns: input.columns}))]};
    }
    return {content: [text('Unknown tool "' + name + '". Tools: ' + PIXEL_TOOLS.map(item => item.name).join(', ') + '.')], isError: true};
  } catch (error) { return {content: [text({ok: false, error: String(error?.message || error)})], isError: true}; }
}
/** Answer one JSON-RPC message. Returns the reply, or nothing for a notification. */
export async function handlePixelMessage(message) {
  const reply = result => ({jsonrpc: '2.0', id: message.id, result}), failure = (code, reason) => ({jsonrpc: '2.0', id: message?.id ?? null, error: {code, message: reason}});
  if (!message || message.jsonrpc !== '2.0' || typeof message.method !== 'string') return failure(-32600, 'Not a JSON-RPC 2.0 request.');
  if (message.id === undefined) return undefined;
  if (message.method === 'initialize') return reply({protocolVersion: typeof message.params?.protocolVersion === 'string' ? message.params.protocolVersion : '2024-11-05', capabilities: {tools: {}}, serverInfo: {name: 'characterforge-pixel', version: String(PIXEL_VERSION)},
    instructions: 'Pixel art for games: sprites, frame animations, reusable tiles, and the icons, panels, buttons and logos of an interface, written as text: typed rows of pixels, drawing steps (shapes, outline, shading, text), or both. Call pixel_guide first, write the drawing, pixel_render it and look at the preview picture it returns, then change the text and render again. Render a set file the same way to get every icon, an atlas and a contact sheet. Save tiles with pixel_tiles_add.'});
  if (message.method === 'ping') return reply({});
  if (message.method === 'tools/list') return reply({tools: PIXEL_TOOLS});
  if (message.method === 'tools/call') return reply(await callPixelTool(message.params?.name, message.params?.arguments || {}));
  return failure(-32601, 'Unknown method ' + message.method + '.');
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  let pending = Promise.resolve();
  createInterface({input: process.stdin, crlfDelay: Infinity}).on('line', line => {
    if (!line.trim()) return;
    // Messages are answered in the order they arrive.
    pending = pending.then(async () => {
      let message; try { message = JSON.parse(line); } catch { process.stdout.write(JSON.stringify({jsonrpc: '2.0', id: null, error: {code: -32700, message: 'Message is not valid JSON.'}}) + '\n'); return; }
      const answer = await handlePixelMessage(message); if (answer) process.stdout.write(JSON.stringify(answer) + '\n');
    });
  });
}
