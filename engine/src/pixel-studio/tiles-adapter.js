// Pure adapter for tilesets, on the same shared server contract as the studios (docs/WORKSPACES.md).
// Tilesets are stored beside, not inside, drawings: /api/tiles/save, /api/tiles/files, /api/tiles/export.
import {MAX_TILESET_BYTES, validateTileset, tilesetJSON, tilesetAtlas} from './tiles.js';
import {safeStem} from './document.js';
import {atlasDescription, godotTileSet} from './export.js';
import {encodePNG} from './png.js';

export const MAX_DOCUMENT_BYTES = MAX_TILESET_BYTES;
export const validateDocument = validateTileset;
export const documentJSON = tilesetJSON;

export const TILE_EXPORT_TARGETS = Object.freeze({
  png: {label: 'Tile atlas', files: '-tiles.png, -tiles.json', description: 'Every tile on one PNG, with a list of each tile\'s name and place.'},
  godot: {label: 'Godot 4 TileSet', files: '-tiles.png, -tileset.tres', description: 'The atlas and a TileSet resource for TileMapLayer. Keep the two files together.'}
});
export const TILE_EXPORT_FORMATS = Object.freeze([...Object.keys(TILE_EXPORT_TARGETS), 'all']);

export async function exportFiles(document, {format = 'all'} = {}) {
  const tileset = validateDocument(document);
  if (!TILE_EXPORT_FORMATS.includes(format)) throw new Error('Choose what to export: ' + TILE_EXPORT_FORMATS.join(', ') + '.');
  if (!tileset.tiles.length) throw new Error('This tileset has no tiles yet. Save a tile into it first.');
  const slug = safeStem(tileset.name, 'tiles'), atlas = tilesetAtlas(tileset), image = slug + '-tiles.png', wants = target => format === 'all' || format === target;
  const files = [{name: image, data: await encodePNG(atlas.pixels, atlas.width, atlas.height)}];
  if (wants('png')) files.push({name: slug + '-tiles.json', data: atlasDescription(atlas, image)});
  if (wants('godot')) files.push({name: slug + '-tileset.tres', data: godotTileSet(atlas, image)});
  return files;
}
