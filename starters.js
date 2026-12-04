// Starters for the Pixel app: a warm farm-and-village palette, and small drawings in the cosy top-down style of
// farming games (16 x 16 tiles, 16 x 32 people, soft brown outlines, light from the top left). Each is a drawing
// written as text, the form the engine's manual describes (engine/src/pixel-studio/AGENTS.md): open one, change it,
// and it is yours. The app, the command line (forge pixel starters) and the producer all offer the same ones.
// Nothing here needs a browser or Node: it is data.

/** The palette every starter uses: one character a colour, as a drawing's text names them. */
export const HOMESTEAD = Object.freeze([
  ['k', '#3b2a26', 'outline: a warm dark brown, never black'],
  ['K', '#5a3b2e', 'dark wood, hair, boots'],
  ['a', '#2f5d34', 'leaf, darkest'],
  ['b', '#4c8a3a', 'leaf'],
  ['c', '#7bb843', 'leaf, light'],
  ['d', '#b5dc5a', 'leaf, brightest'],
  ['e', '#5b3a29', 'soil, dark'],
  ['f', '#7d5236', 'soil, bark'],
  ['g', '#a4703f', 'soil, light'],
  ['h', '#cf9a5b', 'wood, light'],
  ['i', '#ecc98a', 'straw, parchment'],
  ['s', '#f2c49b', 'skin'],
  ['S', '#d99a72', 'skin, shade'],
  ['r', '#c8453c', 'red'],
  ['R', '#8e2c35', 'red, dark'],
  ['o', '#f08a3c', 'orange'],
  ['y', '#f7d354', 'yellow'],
  ['u', '#3f6fb5', 'blue'],
  ['U', '#2b4a80', 'blue, dark'],
  ['l', '#8fd0e8', 'water, sky'],
  ['w', '#fbf6e4', 'cream white'],
  ['v', '#c9c2ae', 'warm grey, light'],
  ['m', '#8b8478', 'warm grey'],
  ['p', '#b56aa8', 'purple'],
  ['P', '#f1b8d9', 'pink'],
  ['z', '#3b2a2655', 'a shadow on the ground (partly clear)'],
]);
/** The palette as #rrggbb(aa) colours, for a new blank drawing. */
export const HOMESTEAD_COLOURS = Object.freeze(HOMESTEAD.map(([, colour]) => colour));
/** The palette as a palette file's text (a drawing may name such a file: "palette: homestead.txt"). */
export const HOMESTEAD_FILE = HOMESTEAD.map(([key, colour, note]) => `${key} ${colour} // ${note}`).join('\n') + '\n';
const PALETTE = 'palette:\n' + HOMESTEAD.map(([key, colour, note]) => `  ${key} ${colour} // ${note}`).join('\n');

/** A person seen from the front: the three layers of one frame. `step`: 0 standing, 1 one foot forward. */
const person = (time, step, mirrored) => `frame ${time}
  layer Legs
${step ? `  rect 5,24 2x5 U
  rect 4,29 3x2 K
  rect 9,24 2x3 U
  rect 9,27 3x2 K` : `  rect 5,24 2x4 U
  rect 9,24 2x4 U
  rect 4,28 3x2 K
  rect 9,28 3x2 K`}
  outline k${mirrored ? '\n  flip x' : ''}
  layer Body
  rect 5,16 6x8 u
  rect 5,16 6x2 w
  dot 6,16 6,17 9,16 9,17 u
  rect 3,17 2x5 w
  rect 11,17 2x5 w
  rect 3,22 2x1 s
  rect 11,22 2x1 s
  dot 6,18 9,18 y
  line 10,18 10,23 U
  outline k${step ? '\n  shift 0,1' : ''}
  layer Head
  rect 3,3 10x12 s round 3
  rect 3,3 10x5 K round 2
  rect 3,6 10x2 K
  rect 3,8 1x3 K
  rect 12,8 1x3 K
  dot 4,8 5,8 8,8 11,8 K
  dot 5,4 6,4 7,4 h
  dot 6,10 6,11 9,10 9,11 k
  dot 4,12 11,12 S
  dot 7,13 8,13 S
  outline k${step ? '\n  shift 0,1' : ''}`;

export const STARTERS = Object.freeze({
  grass: {name: 'Grass tile', kind: 'tile', description: 'A 16 x 16 grass tile that repeats without a seam: the ground of a field or a village.', text: `name: Grass tile
size: 16x16
grid: 16x16
${PALETTE}
frame
  rect 0,0 16x16 b
  dot 2,2 3,1 9,4 10,3 13,7 14,6 5,9 6,8 1,13 2,12 10,13 11,12 7,15 8,14 c
  dot 2,3 9,5 13,8 5,10 1,14 10,14 a
  dot 6,3 12,10 3,6 14,1 d
  dot 12,2 4,12 15,11 a
`},
  soil: {name: 'Tilled soil tile', kind: 'tile', description: 'A 16 x 16 tile of tilled soil with furrows, to plant crops on. It repeats in both directions.', text: `name: Tilled soil
size: 16x16
grid: 16x16
${PALETTE}
frame
  rect 0,0 16x16 f
  line 0,3 15,3 e
  line 0,7 15,7 e
  line 0,11 15,11 e
  line 0,15 15,15 e
  dot 1,1 2,1 3,1 7,1 8,1 12,1 13,1 4,5 5,5 9,5 10,5 11,5 14,5 0,9 1,9 6,9 7,9 12,9 13,9 3,13 4,13 8,13 9,13 10,13 15,13 g
  dot 5,2 11,6 2,10 13,14 e
`},
  crop: {name: 'Turnip crop', kind: 'animation', description: 'A crop growing in four frames on a clear ground, to lay over the soil tile: seeds, a sprout, leaves, and the turnip ready to pull.', text: `name: Turnip crop
size: 16x16
grid: 16x16
loop: once
${PALETTE}
frame 700
  layer Plant
  dot 6,13 9,12 10,14 i
  dot 6,14 9,13 g
frame 700
  layer Plant
  dot 8,13 8,12 b
  dot 7,11 9,11 6,10 10,10 c
  outline k
frame 700
  layer Plant
  line 8,14 8,10 b
  poly 4,9 6,6 8,10 c
  poly 12,9 10,6 8,10 c
  dot 5,8 11,8 d
  outline k
frame 1400
  layer Plant
  poly 3,6 6,2 8,8 c
  poly 13,6 10,2 8,8 c
  line 8,8 8,4 b
  dot 5,4 11,4 d
  outline k
  layer Bulb
  ellipse 4,8 9x6 w
  shade w P w w v
  dot 6,10 w
  outline k
`},
  villager: {name: 'Villager walking', kind: 'animation', description: 'A 16 x 32 person seen from the front in a four-frame walk: stand, step, stand, step. Head, body and legs are layers of their own, so each is changed apart (hair, overalls, boots).', text: `name: Villager
size: 16x32
grid: 16x16
${PALETTE}
${person(160, 0, false)}
${person(160, 1, false)}
${person(160, 0, false)}
${person(160, 1, true)}
`},
  tree: {name: 'Oak tree', kind: 'sprite', description: 'A 32 x 48 tree with a soft shadow: a large thing that stands on the map, drawn on three layers.', text: `name: Oak tree
size: 32x48
grid: 16x16
${PALETTE}
frame
  layer Shadow
  ellipse 6,41 20x6 z
  layer Trunk
  rect 13,28 6x15 f
  poly 11,44 13,39 18,39 20,44 f
  bevel f g e
  dot 15,33 16,37 e
  outline k
  layer Leaves
  ellipse 4,3 24x22 b
  ellipse 1,11 14x15 b
  ellipse 17,11 14x15 b
  ellipse 8,17 16x13 b
  shade b d c c b b b a a diag
  dot 9,8 10,7 16,5 17,4 22,10 23,9 6,16 7,15 13,13 14,12 20,17 21,16 d
  dot 10,20 11,19 17,22 18,21 24,20 25,19 c
  dot 12,25 20,26 6,22 26,23 15,28 a
  outline k
`},
  turnip: {name: 'Turnip', kind: 'icon', description: 'A 16 x 16 item picture: a pulled turnip, for a bag, a shop or a shipping bin.', text: `name: Turnip
size: 16x16
grid: 16x16
${PALETTE}
frame
  layer Leaves
  poly 2,5 5,1 8,7 c
  poly 13,5 10,1 7,7 c
  rect 7,2 2x5 b
  dot 4,3 11,3 d
  outline k
  layer Bulb
  ellipse 3,6 10x8 w
  shade w P P w w v
  dot 5,8 6,8 w
  dot 7,14 8,14 v
  outline k
`},
  panel: {name: 'Wood and parchment panel', kind: 'interface', description: 'A 24 x 24 nine-patch panel, a wooden frame round parchment, for dialogue boxes and menus of any size. Its corners keep their size; the rest stretches.', text: `name: Wood panel
size: 24x24
ninepatch: 8
${PALETTE}
frame
  rect 0,0 24x24 K round 2
  rect 1,1 22x22 h round 1
  rect 3,3 18x18 K
  rect 4,4 16x16 i
  line 2,1 21,1 i
  line 2,22 21,22 g
  dot 2,2 21,2 2,21 21,21 y
`},
});

/** Empty canvases to start from, by what is going to be drawn. `grid` is the tile grid the editor shows. */
export const BLANKS = Object.freeze([
  {id: 'tile', label: 'Tile or item', note: '16 × 16: ground, crops, items, small things', width: 16, height: 16, grid: 16},
  {id: 'person', label: 'Person', note: '16 × 32: a villager, an animal, one tile wide and two tall', width: 16, height: 32, grid: 16},
  {id: 'object', label: 'Large thing', note: '32 × 48: a tree, a well, a cart', width: 32, height: 48, grid: 16},
  {id: 'building', label: 'Building', note: '80 × 96: a house, a barn, a shop front', width: 80, height: 96, grid: 16},
  {id: 'portrait', label: 'Portrait', note: '64 × 64: a face for dialogue', width: 64, height: 64, grid: 16},
  {id: 'sheet', label: 'Tile sheet', note: '128 × 128: an 8 × 8 sheet of tiles to slice into a tileset', width: 128, height: 128, grid: 16},
  {id: 'sprite', label: 'Sprite', note: '32 × 32: a general sprite', width: 32, height: 32, grid: 16},
]);
