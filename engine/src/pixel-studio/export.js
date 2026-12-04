// What a drawing or a tileset becomes on export: one picture per frame, a sprite sheet with its frame list,
// an animated GIF, and Godot 4 resources (SpriteFrames for sprites, TileSet for tiles).
import {blank, blit, scaleNearest} from './pixels.js';
import {documentToState, flattenFrame, playbackOrder} from './document.js';

/** Every frame of a drawing flattened to one picture each, in stored order. */
export function flattenAll(document) {
  const state = documentToState(document);
  return {state, pictures: state.frames.map((_, index) => flattenFrame(state, index))};
}
/** Sprite sheet: frames left to right, top to bottom. `columns: 0` puts every frame in one row. */
export function buildSheet(document) {
  const {state, pictures} = flattenAll(document), scale = state.export.scale, count = pictures.length;
  const columns = Math.min(count, state.export.columns || count), rows = Math.ceil(count / columns), cellWidth = state.width * scale, cellHeight = state.height * scale;
  const width = columns * cellWidth, height = rows * cellHeight, pixels = blank(width, height);
  const frames = pictures.map((picture, index) => {
    const x = (index % columns) * cellWidth, y = Math.floor(index / columns) * cellHeight;
    blit(pixels, width, height, scaleNearest(picture, state.width, state.height, scale), cellWidth, cellHeight, x, y, {mode: 'replace'});
    return {index, x, y, width: cellWidth, height: cellHeight, duration: state.frames[index].duration};
  });
  return {state, pixels, width, height, columns, rows, frames, order: playbackOrder(count, state.animation.loop)};
}
export function sheetDescription(sheet, image) {
  return JSON.stringify({
    format: 'characterforge-spritesheet', version: 1, name: sheet.state.name, image,
    size: {width: sheet.width, height: sheet.height}, frameSize: {width: sheet.state.width * sheet.state.export.scale, height: sheet.state.height * sheet.state.export.scale}, scale: sheet.state.export.scale,
    columns: sheet.columns, rows: sheet.rows, loop: sheet.state.animation.loop, playOrder: sheet.order,
    frames: sheet.frames.map(frame => ({index: frame.index, x: frame.x, y: frame.y, width: frame.width, height: frame.height, duration: frame.duration}))
  }, null, 2) + '\n';
}
/** The frames a GIF plays, in playing order (ping-pong is written out), scaled. */
export function gifFrames(document) {
  const {state, pictures} = flattenAll(document), scale = state.export.scale;
  const scaled = pictures.map(picture => scaleNearest(picture, state.width, state.height, scale));
  return {width: state.width * scale, height: state.height * scale, loop: state.animation.loop !== 'once',
    frames: playbackOrder(pictures.length, state.animation.loop).map(index => ({pixels: scaled[index], duration: state.frames[index].duration}))};
}

const quote = text => '"' + String(text).replace(/\\/g, '\\\\').replace(/"/g, '\\"') + '"';
// Godot writes whole reals as 1.0, not 1.
const real = value => Number.isInteger(value) ? value.toFixed(1) : String(Number(value.toFixed(4)));
/**
 * Godot 4 SpriteFrames (for AnimatedSprite2D) with one animation named "default". The picture is referenced by a
 * path relative to the .tres file, so the two files only need to stay in the same folder.
 */
export function godotSpriteFrames(sheet, image) {
  const durations = sheet.order.map(index => sheet.frames[index].duration), counts = new Map();
  for (const duration of durations) counts.set(duration, (counts.get(duration) || 0) + 1);
  const base = [...counts].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0][0];
  const lines = ['[gd_resource type="SpriteFrames" load_steps=' + (sheet.frames.length + 2) + ' format=3]', '', '[ext_resource type="Texture2D" path=' + quote(image) + ' id="1_sheet"]', ''];
  for (const frame of sheet.frames) lines.push('[sub_resource type="AtlasTexture" id="frame_' + frame.index + '"]', 'atlas = ExtResource("1_sheet")', `region = Rect2(${frame.x}, ${frame.y}, ${frame.width}, ${frame.height})`, '');
  lines.push('[resource]', 'animations = [{', '"frames": [' + sheet.order.map(index => `{\n"duration": ${real(sheet.frames[index].duration / base)},\n"texture": SubResource("frame_${index}")\n}`).join(', ') + '],',
    '"loop": ' + (sheet.state.animation.loop !== 'once') + ',', '"name": &"default",', '"speed": ' + real(1000 / base), '}]', '');
  return lines.join('\n');
}
/**
 * Godot 4 TileSet with one atlas source holding every tile of the tileset, in the atlas picture's layout.
 * The picture is referenced by a path relative to the .tres file.
 */
export function godotTileSet(atlas, image) {
  const {tileset} = atlas;
  const lines = ['[gd_resource type="TileSet" load_steps=3 format=3]', '', '[ext_resource type="Texture2D" path=' + quote(image) + ' id="1_atlas"]', '',
    '[sub_resource type="TileSetAtlasSource" id="atlas_source"]', 'resource_name = ' + quote(tileset.name), 'texture = ExtResource("1_atlas")', `texture_region_size = Vector2i(${tileset.tileWidth}, ${tileset.tileHeight})`];
  for (const cell of atlas.cells) lines.push(`${cell.column}:${cell.row}/0 = 0`);
  lines.push('', '[resource]', `tile_size = Vector2i(${tileset.tileWidth}, ${tileset.tileHeight})`, 'sources/0 = SubResource("atlas_source")', '');
  return lines.join('\n');
}
export function atlasDescription(atlas, image) {
  const {tileset} = atlas;
  return JSON.stringify({format: 'characterforge-tile-atlas', version: 1, name: tileset.name, image, size: {width: atlas.width, height: atlas.height},
    tileSize: {width: tileset.tileWidth, height: tileset.tileHeight}, columns: atlas.columns, rows: atlas.rows,
    tiles: atlas.cells.map(cell => ({id: cell.id, name: cell.name, index: cell.index, column: cell.column, row: cell.row, x: cell.x, y: cell.y}))}, null, 2) + '\n';
}
