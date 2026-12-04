// Tilesets (.cftiles.json): named collections of same-size tiles kept for later use.
// A tileset is its own file, separate from any drawing, so a tile saved today can be stamped into another
// drawing tomorrow, exported as one atlas picture for a game engine, or read by a future map editor.
import {decodePixels, encodePixels, extract, isEmpty, blank, blit} from './pixels.js';
import {onlyKeys, wholeNumber, cleanName, cleanId} from './document.js';

export const TILESET_FORMAT = 'characterforge-tileset', TILESET_VERSION = 1, TILESET_EXTENSION = '.cftiles.json';
export const MAX_TILESET_BYTES = 8 * 1024 * 1024;
export const TILE_LIMITS = Object.freeze({size: 256, tiles: 1024, pixelBudget: 4194304, columns: 64});

/** Returns a checked, canonical copy of a tileset, or throws with a message that names the problem. */
export function validateTileset(input) {
  const set = onlyKeys(input, ['format', 'version', 'name', 'tileWidth', 'tileHeight', 'tiles', 'columns'], 'The tileset file');
  if (set.format !== TILESET_FORMAT) throw new Error('This is not a CharacterForge tileset file.');
  if (set.version !== TILESET_VERSION) throw new Error('This tileset file is version ' + set.version + '; this app reads version ' + TILESET_VERSION + '.');
  const name = cleanName(set.name, 'The tileset name'), tileWidth = wholeNumber(set.tileWidth, 1, TILE_LIMITS.size, 'The tile width'), tileHeight = wholeNumber(set.tileHeight, 1, TILE_LIMITS.size, 'The tile height');
  if (!Array.isArray(set.tiles) || set.tiles.length > TILE_LIMITS.tiles) throw new Error('A tileset holds up to ' + TILE_LIMITS.tiles + ' tiles.');
  if (set.tiles.length * tileWidth * tileHeight > TILE_LIMITS.pixelBudget) throw new Error('This tileset is too large. Start another tileset for more tiles of this size.');
  const ids = new Set(), tiles = set.tiles.map((tile, index) => {
    const what = 'Tile ' + (index + 1);
    onlyKeys(tile, ['id', 'name', 'pixels'], what);
    const id = cleanId(tile.id, what + ' id');
    if (ids.has(id)) throw new Error('Two tiles share the id "' + id + '".');
    ids.add(id);
    let pixels;
    try { pixels = decodePixels(tile.pixels, tileWidth, tileHeight); } catch (error) { throw new Error(what + ': ' + error.message); }
    return {id, name: cleanName(tile.name, what + ' name', 48), pixels: encodePixels(pixels)};
  });
  return {format: TILESET_FORMAT, version: TILESET_VERSION, name, tileWidth, tileHeight, columns: wholeNumber(set.columns ?? 0, 0, TILE_LIMITS.columns, 'columns'), tiles};
}
export const tilesetJSON = input => JSON.stringify(validateTileset(input), null, 1) + '\n';
export const newTileset = ({name = 'My tiles', tileWidth = 16, tileHeight = 16} = {}) => validateTileset({format: TILESET_FORMAT, version: TILESET_VERSION, name, tileWidth, tileHeight, columns: 0, tiles: []});

const nextTileId = tileset => { const taken = new Set(tileset.tiles.map(tile => tile.id)); for (let n = tileset.tiles.length + 1; ; n++) if (!taken.has('tile-' + n)) return 'tile-' + n; };
/** Adds one tile picture (a decoded buffer of exactly the tileset's tile size). Returns the new tileset. */
export function addTile(tileset, pixels, name) {
  if (pixels.length !== tileset.tileWidth * tileset.tileHeight * 4) throw new Error('This tileset holds ' + tileset.tileWidth + ' x ' + tileset.tileHeight + ' tiles.');
  if (tileset.tiles.length >= TILE_LIMITS.tiles) throw new Error('This tileset is full (' + TILE_LIMITS.tiles + ' tiles).');
  const id = nextTileId(tileset);
  return {...tileset, tiles: [...tileset.tiles, {id, name: (name || 'Tile ' + id.slice(5)).slice(0, 48), pixels: encodePixels(pixels)}]};
}
export const removeTile = (tileset, id) => ({...tileset, tiles: tileset.tiles.filter(tile => tile.id !== id)});
export const updateTile = (tileset, id, patch) => ({...tileset, tiles: tileset.tiles.map(tile => tile.id === id ? {...tile, ...(patch.name ? {name: patch.name.slice(0, 48)} : {}), ...(patch.pixels ? {pixels: encodePixels(patch.pixels)} : {})} : tile)});
export function moveTile(tileset, id, to) {
  const from = tileset.tiles.findIndex(tile => tile.id === id);
  if (from < 0 || to < 0 || to >= tileset.tiles.length || from === to) return tileset;
  const tiles = [...tileset.tiles], [tile] = tiles.splice(from, 1);
  tiles.splice(to, 0, tile);
  return {...tileset, tiles};
}
export const tilePixels = (tileset, tile) => decodePixels(tile.pixels, tileset.tileWidth, tileset.tileHeight);

/**
 * Cuts a picture into tile-size pieces, left to right, top to bottom. Empty pieces are skipped unless
 * `keepEmpty` is set. A picture that is not a whole number of tiles is cut as far as whole tiles go.
 */
export function sliceTiles(pixels, width, height, tileWidth, tileHeight, {keepEmpty = false} = {}) {
  const pieces = [];
  for (let y = 0; y + tileHeight <= height; y += tileHeight) for (let x = 0; x + tileWidth <= width; x += tileWidth) {
    const piece = extract(pixels, width, height, x, y, tileWidth, tileHeight);
    if (keepEmpty || !isEmpty(piece)) pieces.push({x, y, pixels: piece});
  }
  return pieces;
}
/** Lays the tiles out on one picture. `columns: 0` chooses a near-square sheet. */
export function tilesetAtlas(input) {
  const tileset = validateTileset(input), count = Math.max(1, tileset.tiles.length), columns = tileset.columns || Math.ceil(Math.sqrt(count)), rows = Math.ceil(count / columns);
  const width = columns * tileset.tileWidth, height = rows * tileset.tileHeight, pixels = blank(width, height), cells = [];
  tileset.tiles.forEach((tile, index) => {
    const column = index % columns, row = Math.floor(index / columns);
    blit(pixels, width, height, tilePixels(tileset, tile), tileset.tileWidth, tileset.tileHeight, column * tileset.tileWidth, row * tileset.tileHeight, {mode: 'replace'});
    cells.push({id: tile.id, name: tile.name, index, column, row, x: column * tileset.tileWidth, y: row * tileset.tileHeight});
  });
  return {pixels, width, height, columns, rows, cells, tileset};
}
