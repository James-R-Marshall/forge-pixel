# CharacterForge pixel art pipeline: manual for AI agents

You are an AI agent and you need pixel art for a game: a sprite, an animation, tiles for a map, or the icons, panels, buttons and logo of an interface. This page tells you how to make it here without opening the app, how to see what you made, how to keep tiles for later, and how to put the result into Godot. Everything on it has been run.

What you get from one drawing: a PNG, a sprite sheet with a list of its frames, an animated GIF, a Godot 4 `SpriteFrames` resource, a preview picture you can look at, and a report that tells you what is wrong. From a set of drawings: one PNG each, one atlas with a list of its rectangles, Godot 4 `AtlasTexture` and `StyleBoxTexture` resources, and a contact sheet that shows them all side by side. From a tileset: one atlas PNG with a list of its tiles and a Godot 4 `TileSet` resource.

Requirements: Node 20 or newer. No browser, no server, no packages to install. Run the commands from the CharacterForge folder.

## 1. Quick start

```
node src/pixel-studio/cli.mjs example slime --out my-slime.txt     # start from an example (typed pixels)
node src/pixel-studio/cli.mjs example axe --out my-axe.txt         # or from one built with drawing steps
node src/pixel-studio/cli.mjs check my-slime.txt                   # after editing: is it valid, what does it contain
node src/pixel-studio/cli.mjs render my-slime.txt --out out/slime  # PNG, sheet, GIF, Godot files, preview, report
```

Then read the JSON that `render` printed and open `out/slime/slime-preview.png`.

## 2. A drawing as text

A drawing is written as text: a few settings, a palette that gives each colour one character, and for every frame one line of characters per row of pixels.

```
name: Slime
size: 12x10
palette:
  . transparent
  o #1f4a3a
  g #2f7d4a
  G #5fb85a
  w #f4f4f4
  k #14121f
frame 300
  ............
  ............
  ....oooo....
  ..ooGGGGoo..
  .oGGGGGGGgo.
  .oGwkGGwkgo.
  oGGGGGGGGggo
  oGGGGGGGgggo
  oggggggggggo
  .oooooooooo.
frame 300
  ............
  ............
  ............
  ...oooooo...
  .ooGGGGGGoo.
  oGGwkGGwkGgo
  oGGGGGGGGggo
  oGGGGGGGgggo
  oggggggggggo
  .oooooooooo.
```

The rules:

- `size: WIDTHxHEIGHT` comes before the palette. A canvas is 1 to 256 pixels a side. Sprites and tiles are usually 8, 16, 32 or 64.
- `palette:` lists one character, a space and a colour per line: `#rrggbb`, `#rrggbbaa` or `transparent`. The character `.` always means transparent and needs no line. Characters are case-sensitive: `g` and `G` are two colours. Do not use a space or `/` as a character. A note may follow the colour: `k #1b1613 // outline`.
- `frame` starts a frame. `frame 120` shows it for 120 milliseconds (20 to 10000; 100 when left out). A drawing has 1 to 128 frames.
- After `frame` come exactly HEIGHT rows of exactly WIDTH characters, or drawing steps instead (below). Every row is checked; a wrong length or an unknown character is reported with its line number.
- Layers are optional. `layer Name` inside a frame starts a layer with its own HEIGHT rows; later layers lie on top. A layer missing from a frame is empty there. Up to 16 layers.
- Other settings, all optional: `name:`, `loop: loop | pingpong | once` (pingpong plays forward, then back), `grid: WIDTHxHEIGHT` (the tile grid shown in the app), `scale: N` (export size, 1 to 16), `columns: N` (sprite sheet columns; 0 is one row), `ninepatch: LEFT TOP RIGHT BOTTOM` (section 7).
- A line that starts with `//` is a comment.

The saved recipe the app writes (`.cfpixel.json`) is accepted wherever the text is. `text` and `document` convert between the two. Beside the canvas, layers, frames and palette, a recipe may hold two things for interface art, and only a drawing that uses them has them: `"ninePatch": {"left": 16, "top": 16, "right": 16, "bottom": 16, "stretch": "both"}` (section 7) and `"paletteFile": "palette.txt"`, the name of the palette file the palette was taken from. The text's `ninepatch:` and `palette: <file>` lines put them there, and a person sets them in the app.

### Drawing steps

You do not have to type every pixel. A frame, or a layer, can be built from steps: one line each, the name of the step and what it needs. Steps run from top to bottom.

```
name: Axe
size: 32x32
palette:
  k #1b1613  // outline
  w #ebe2cc  // bright edge
  g #b3aa9a  // stone, light
  G #878073  // stone
  h #5d5852  // stone, dark
  H #3e3b39  // stone, darkest
  b #ad8a5e  // wood, light
  B #7f6040  // wood
  d #543d2a  // wood, dark
  c #d0bc90  // cord
  C #a5916a  // cord, shadow
frame
  layer Handle
  poly 5,26 24,7 26,8 8,26 B
  bevel B b d
  outline k
  layer Head
  poly 15,2 17,2 18,4 21,7 21,8 16,13 15,13 8,8 8,6 G
  shade G g g G G h h H diag
  dot 9,5 8,6 8,7 w
  outline k
  layer Cord
  line 22,8 25,11 c
  line 22,9 24,11 C
  line 21,9 24,12 c
```

How a step is written:

- A point is `X,Y` with no space: X counts pixels from the left edge, Y from the top, both starting at 0. A size is `WIDTHxHEIGHT`. A box is its top-left pixel and its size (`2,2 10x8`) or its two corners (`2,2 11,9`). Points may lie outside the canvas; what falls outside is not drawn.
- A colour is a palette character. `.` erases. Where a step takes FILL and EDGE, `none` leaves that one out: `rect 2,2 10x8 none k` draws only the border.
- Shapes replace what is under them; they do not blend. A colour with opacity (`#1b1613d9`) stays exactly that colour.
- A step changes the layer it is written in, and only that layer. "What is drawn so far" always means in this layer. So give a part its own layer when it needs its own outline: the handle and the head above are outlined apart, and the head lies over the handle.
- The points of a `poly` or a `line` are pixels of the shape itself, and an EDGE is the shape's own outermost pixels, not a line around it. `outline` is the line around it.
- `outline` cannot draw outside the canvas. Keep shapes one pixel away from its edges; the report warns when a drawing touches an edge.

| Step | What it does |
| --- | --- |
| `rect X,Y WxH FILL [EDGE] [round R]` | A rectangle: its top-left pixel and its size. FILL is the inside, EDGE its one-pixel border. round R rounds the corners: 1 takes the corner pixel off, 2 to 4 suit buttons and panels. |
| `ellipse X,Y WxH FILL [EDGE]` | The ellipse that fits that rectangle. |
| `circle X,Y RADIUS FILL [EDGE]` | A circle around its middle pixel; it is 2 x RADIUS + 1 pixels across. |
| `poly X,Y X,Y X,Y ... FILL [EDGE]` | A closed shape through three or more points. |
| `line X,Y X,Y ... COLOUR [THICKNESS]` | A line through two or more points, 1 to 16 pixels thick. |
| `dot X,Y ... COLOUR` | Single pixels. |
| `fill X,Y COLOUR` | Paint bucket: recolours the area of one colour that holds this pixel. |
| `replace COLOUR COLOUR` | Every pixel of the first colour becomes the second. |
| `outline COLOUR [THICKNESS] [corners] [inside]` | Colours every empty pixel that touches the drawing, 1 to 8 pixels thick. corners also takes the diagonal neighbours; inside colours the drawing's own rim instead. |
| `mirror x\|y\|xy` | Copies the left half onto the right (x), the top half onto the bottom (y), or both. |
| `flip x\|y` | Turns the picture over, left to right (x) or top to bottom (y). |
| `turn 90\|180\|270` | Turns the picture clockwise. 90 and 270 need a square canvas. |
| `shift DX,DY [wrap]` | Slides the picture. With wrap, what leaves one side returns on the other. |
| `shade COLOUR C1 C2 ... [down\|up\|right\|left\|diag] [dither]` | Recolours the pixels of COLOUR in bands, C1 first: down (when no direction is given) is top to bottom, diag from the top left. dither softens each border with a checkered strip. |
| `bevel COLOUR LIGHT DARK` | Light from the top left: the pixels of COLOUR on the upper or left rim of their area become LIGHT, those on the lower or right rim DARK. Write none to leave one side alone. |
| `dither COLOUR A B [PERCENT\|down\|up\|right\|left\|diag]` | Recolours the pixels of COLOUR as an even mix of A and B: PERCENT of them B (50, a checkerboard, when nothing is given), or a gradient from A to B in a direction. |
| `text X,Y "WORDS" COLOUR [font 3x5\|5x7] [scale N\|NxM] [spacing N] [center\|right] [gradient C] [outline C] [shadow C [DX,DY]]` | Writes in a built-in pixel font. X,Y is the top-left of the capital letters. |
| `place FILE X,Y [frame N] [flip x\|y] [repeat ACROSSxDOWN]` | Puts another drawing here, its top-left pixel at X,Y. repeat lays it side by side that many times across and down. "place frame N X,Y" puts an earlier frame of this drawing. |
| `rows X,Y` | The lines after it are typed rows of pixels placed at X,Y. They can be any length, and . leaves what is there. |

Shading without typing pixels:

- `bevel B b d` is the quick one: every rim that faces the top left gets the light colour, every rim that faces the bottom right the dark one. It suits handles, planks, frames, stones and buttons. A pixel on both rims gets the light colour. A rim is any border with another colour, so bevel a shape before you put details on it (nails, marks, a glint).
- `shade G g G h diag` paints bands across the whole shape, the first colour where the light comes from. Repeat a colour to make its band wider: `shade G g g G G h`. The colours are your palette's own shades of one material, light to dark.
- The bands of `shade` span the pixels of that colour, wherever they are: `down` from their top row to their bottom row, `right` from their first column to their last, `diag` from the pixel nearest the top left to the one nearest the bottom right. With no direction, `shade` goes `down`.
- Both act on every pixel of one colour in the layer. To shade one of two shapes that have the same colour, draw it in a spare colour, shade it, then draw the next one. A spare colour is one more palette line; once it is shaded, none of it is left in the picture.
- `dither c c u 12` scatters a second colour evenly: grain on rope, rust, sand. `dither t t . 50` erases every other pixel.

Typed rows and steps mix:

- One layer can be typed and the next built from steps.
- In one layer, steps may follow the HEIGHT typed rows and change them: `outline k`, `mirror x`, `shade`.
- `rows X,Y` starts a patch of typed rows at that pixel, for a detail that is quicker to type than to describe. Its rows can be any length and stop where the detail stops; the patch ends at the next step, `layer` or `frame`. In typed rows that come after steps, `.` leaves the pixel as it is.
- Once a layer has steps, the word `frame` alone always starts the next frame.

```
  layer Fronds
  rows 0,10
  .....lll..lll
  ...lllLL.LlllLL
  ..llLL..L..LLLL
  outline k
```

### Text

`text X,Y "WORDS" COLOUR` writes in a built-in pixel font. X,Y is the top-left pixel of the capital letters. The fonts have upper and lower case, digits and the usual signs (`! " # $ % & ' ( ) * + , - . / : ; < = > ? @ [ \ ] ^ _ { | } ~` and the backtick).

| Font | A capital letter | Tails (g j p q y) reach lower by | Step from one letter to the next |
| --- | --- | --- | --- |
| `3x5` | 3 x 5 | 1 row | 4 |
| `5x7` | 5 x 7 | 2 rows | 6 |

Every letter has the same width, so the width of a line is letters x (width + spacing) - spacing, times the scale: `"PLAY"` in `5x7` is 4 x 6 - 1 = 23 pixels wide. Lower-case letters stay within the rows of the capitals; only the tails reach lower. Words that do not fit the canvas are cut off, and the report warns and says which columns and rows they reach.

| Option | What it does |
| --- | --- |
| `font 3x5` | The small font. The default is `5x7`. |
| `scale 2`, `scale 4x5` | Larger letters: every font pixel becomes that many pixels (WIDTHxHEIGHT for different factors). |
| `spacing 2` | Empty font pixels between letters. Default 1. |
| `center`, `right` | X is the middle of the line, or its last pixel. Default: its first. |
| `gradient C` | Two colours: COLOUR on the upper half of the letters, C on the lower half. |
| `outline C` | A line of C around every letter, one canvas pixel wide whatever the scale. For a thicker one, leave it out and write `outline C 2` as a step after the words. |
| `shadow C` | The words and their outline again in C, one canvas pixel down and to the right, under the letters. `shadow C 2,2` moves it further. |

Quotes inside the words need no mark: `text 2,2 "SAY "HI"" w`. For a fill of more than two colours, write the words in a spare colour and shade that colour, as `example:title` does. The outline and the shadow keep their colours: `shade` changes only the letters.

```
  text 48,3 "FORGE" X font 5x7 scale 3x2 center
  shade X w w y o r dither
  outline k
```

### One palette for many drawings

A drawing can name a palette file instead of carrying the colours:

```
name: icon_axe
size: 32x32
palette: palette.txt
frame
  ...
```

- The file holds one palette line per line (`k #1b1613 // outline`), indented or not. Lines that start with `//` are comments. It needs no header. A drawing's own file with a `palette:` block works too: its palette is taken.
- The name is a path from the folder of the drawing that names it.
- Palette lines after `palette: palette.txt` add colours for this drawing alone, such as a spare colour to shade:

```
palette: palette.txt
  X #ff00ff // spare: the letters before they are shaded
frame
```

- Change a colour in the file and render again: every drawing that names the file changes with it.

### Parts: one drawing inside another

`place handle.txt 0,0` puts another drawing into this one, its top-left pixel at that point. The file is found from this drawing's folder. Its transparent pixels leave the canvas alone, so parts overlap freely.

- `place palm.txt 176,0 flip x` puts it mirrored. `place sheet.txt 4,4 frame 3` takes its third frame.
- `place wave.txt 0,50 repeat 24x1` lays it side by side 24 times: a border, a sea line, a row of slots.
- `place frame 1 0,1` puts an earlier frame of this same drawing: for an animation, place the frame before and change a little.
- A part is a drawing like any other, so it can be typed, built from steps, or both, and can place parts itself (up to 8 deep).

## 3. All commands

| Command | What it does |
| --- | --- |
| `guide [--out file]` | This manual. |
| `examples` | The built-in examples: slime, grass, coin (typed), axe, panel, title (built from steps). |
| `example <id> [--out file]` | One example as text, to start from. |
| `check <file or -> [--base folder]` | Validates a drawing and prints what it contains: size, layers, per-frame coverage and bounds, colours, warnings. Given a set file, checks every drawing of the set. |
| `render <file or -> --out <folder> [--for png\|sheet\|gif\|godot\|all] [--scale N] [--frame N] [--preview-scale N] [--preview-ground dark\|bright\|mid\|#rrggbb] [--base folder]` | Writes the exports, the recipe, a preview picture and the report into the folder. `--frame` chooses the frame the PNG shows. |
| `set <set file> --out <folder> [--for png\|atlas\|godot\|all]` | Renders every drawing of a set: a PNG each, an atlas with its list, Godot resources, a contact sheet and a report (section 6). |
| `sheet <drawing> [<drawing> ...] --out <file.png> [--scale N] [--grounds dark,bright,mid]` | Several drawings side by side on one picture, to compare them. No set file needed. |
| `text <file or -> [--out file] [--base folder]` | A recipe as text: typed rows. A drawing built from steps comes out as the pixels the steps made. Nine-patch margins come out as a `ninepatch:` line; a palette taken from a file is written out, with a note that names the file. |
| `document <file or -> [--out file] [--base folder]` | Text as the recipe the app opens (`.cfpixel.json`), with its nine-patch margins and the name of its palette file. |
| `import <picture.png> --out <file> [--frame WIDTHxHEIGHT] [--name N]` | A PNG as a drawing. `--frame` cuts a sprite sheet into frames. The output is text, or a recipe if the file ends in `.json`. |
| `tiles add <set.cftiles.json> <drawing> [--name N] [--slice] [--tile WIDTHxHEIGHT] [--set-name N] [--frame N] [--columns N]` | Saves the drawing as a tile in the tileset file, creating the file if needed. `--slice` cuts a larger drawing into tiles. |
| `tiles list <set.cftiles.json>` | The tiles in a tileset: number, id and name. |
| `tiles show <set.cftiles.json> <tile> [--out file]` | One tile as a drawing in text form, to look at or edit. |
| `tiles rename <set.cftiles.json> <tile> <new name>` | Renames a tile. |
| `tiles replace <set.cftiles.json> <tile> <drawing> [--frame N]` | Puts a drawing of the tile size in place of a tile. |
| `tiles remove <set.cftiles.json> <tile>` | Takes a tile out. This cannot be undone. |
| `tiles export <set.cftiles.json> --out <folder> [--for png\|godot\|all] [--columns N]` | The atlas picture, its list and the Godot `TileSet`. |

A drawing is a file, `example:<id>`, or `-` for standard input. A tile is named by its id (`tile-3`), its name, or its number counting from 1. The exit code is 0 on success and 1 on any problem; a problem is printed as `{"ok": false, "error": "..."}`. An option a command does not know is a problem too: nothing is ignored without a word.

File names inside a drawing (a palette file, a placed drawing) are looked up from the drawing's own folder. A drawing read from standard input has no folder: say where its files are with `--base folder`.

## 4. The working loop

1. Write the drawing. Start from the nearest example.
2. `check` it. Fix what it reports. A problem looks like this: `Line 14: this row has 11 characters; the canvas is 12 wide.`
3. `render` it and read the report:
   - `frames[].coverage` is the share of the canvas each frame fills; `bounds` is the box around what is drawn. A sprite that fills 3% of its canvas is too small; bounds that jump between frames mean the sprite jitters.
   - `warnings` are likely mistakes: an empty frame, two identical frames in a row, more than 255 colours, an edge of a nine-patch that does not stretch cleanly, and a step that could not do what it says, with its line: words cut off by the canvas, an outline at the canvas edge, a `shade` or `dither` that changed nothing.
   - `notes` are facts worth knowing: how long one pass of the animation takes, what a GIF does to soft edges.
4. Look at `<name>-preview.png`: every frame from left to right on a checkered ground (the checker is transparency), enlarged. Interface art lies on top of other pictures, so look at it on the ground it will have: `--preview-ground dark`, `bright`, `mid` or a colour.
5. Change the text and render again.

What makes pixel art read well at this size:

- Few colours. Three or four per material: a dark outline or shadow, a base, a light. The built-in palettes are a good start: Forge 32 (32), PICO-8 (16), Sweetie 16 (16), DawnBringer 32 (32), Handheld green (4), Greys (8).
- A clear silhouette. Fill the canvas: leave one or two pixels of margin, not ten.
- Light from one side, usually top-left: lighter pixels there, darker ones bottom-right.
- No stray single pixels and no doubled corners on outlines; a one-pixel line steps in even runs.
- Animation: keep the feet or the base on the same row in every frame, move few pixels per frame, and use frame time for rhythm (a held pose 200 to 400 ms, a quick move 60 to 100 ms).
- Tiles must repeat: what leaves the right edge must continue on the left, and top to bottom. Avoid one loud feature that makes the repeat obvious.
- Icons of one set must differ in outline, not only in colour. Put them on one sheet (section 6) and compare.

## 5. Tiles for later

A tileset is a file of its own (`.cftiles.json`) that holds tiles of one size, up to 1024. It is separate from every drawing, so a tile saved today is there for the next map.

```
node src/pixel-studio/cli.mjs example grass --out grass.txt
node src/pixel-studio/cli.mjs tiles add saves/tiles/overworld.cftiles.json grass.txt        # creates the tileset with 8 x 8 tiles
node src/pixel-studio/cli.mjs tiles add saves/tiles/overworld.cftiles.json terrain.txt --slice   # a 32 x 16 drawing becomes up to 8 tiles
node src/pixel-studio/cli.mjs tiles list saves/tiles/overworld.cftiles.json
node src/pixel-studio/cli.mjs tiles export saves/tiles/overworld.cftiles.json --out out/overworld
```

- The first `tiles add` creates the tileset; its tile size is the drawing's size, or `--tile WIDTHxHEIGHT`. Its name comes from the file name, or `--set-name`.
- A drawing of exactly the tile size becomes one tile (the visible layers of frame 1, or `--frame N`). `--slice` cuts a larger drawing along the tile size, left to right, top to bottom, skipping empty squares.
- The atlas lays the tiles out in order, in a near-square grid (or the tileset's `columns`: `tiles add --columns N` keeps a number in the tileset, `tiles export --columns N` uses one for that export only).

The app shows the tilesets in its save folder under Tiles in the Pixel Art tab, where a person can stamp them into drawings. That folder is `saves/tiles` in the CharacterForge folder when the app runs from source, and `app-data/saves/tiles` beside `CharacterForge.exe` in the built app. Drawings go in `saves/pixel` the same way: write `<name>.cfpixel.json` there (the file name is the drawing's name in lower case with dashes) and it appears under Open.

## 6. Sets: icons and interface pieces as one unit

The icons of a game belong together: one palette, one size, one look. A set file lists the drawings, and one command renders them all.

```json
{
  "name": "ui",
  "drawings": [
    "icon_axe.txt",
    "icon_pickaxe.txt",
    {"file": "panel.txt", "name": "panel"},
    {"file": "status.txt", "frames": ["hud_health", "hud_hunger", "hud_thirst"]}
  ],
  "sheet": {"grounds": ["dark", "bright", "mid"]}
}
```

```
node src/pixel-studio/cli.mjs set ui.json --out out/ui
```

| Field | What it is |
| --- | --- |
| `name` | Names the atlas, the sheet and the report: `ui-atlas.png`, `ui-sheet.png`, `ui.report.json`. |
| `drawings` | The list, 1 to 512. An entry is a file (a path from the set file's folder), or `{"file": ..., "name": ..., "frame": N}`. The name becomes the PNG's name; left out, it is the file's name without its ending. `"frames": ["a", "b", null]` takes the frames of one drawing as pictures of their own, named in order (`null` skips one). |
| `scale` | Size of the PNGs and the atlas, 1 to 16. Default 1. Use 1 for a game engine. |
| `atlas` | `{"columns": N, "padding": N}`. `columns` 0 (the default) makes a near-square atlas; `padding` is empty pixels between pictures. |
| `sheet` | `{"scale": N, "grounds": [...]}`. A ground is `dark`, `bright`, `mid`, `checker` or a colour; give the colours your game puts behind its interface. `scale` 0 (the default) picks the largest enlargement that keeps the sheet readable in one look. |
| `sizes`, `enlarge` | `"sizes": [2, 4]` also writes every picture twice and four times as large, as `<name>@2x.png` and `<name>@4x.png`. `"enlarge": "clean"` (the default) uses the Scale2x rule: staircases get finer steps, corners lose one pixel, straight edges stay straight and no new colour is made. `"blocks"` enlarges every pixel to a square. |
| `comment` | Any text; it is not used. |

What `set` writes (`--for all`):

| File | What it is |
| --- | --- |
| `<name>.png` for each drawing | The picture on its own. |
| `<set>-atlas.png`, `<set>-atlas.json` | All pictures on one, in the order of the set, and the list: each picture's `name`, `x`, `y`, `width`, `height` (and `ninePatch` margins where a drawing has them). |
| `<name>.tres` for each drawing | Godot 4 `AtlasTexture`: that picture out of the atlas. |
| `<name>-stylebox.tres`, `<name>-stretched.png` | For each nine-patch piece (section 7). |
| `<set>-sheet.png` | The contact sheet. Always written. |
| `<set>.report.json` | What `set` printed. Always written. |

`--for png` writes only the pictures, `--for atlas` only the atlas and its list, `--for godot` the pictures, the atlas and the resources.

The contact sheet is how you see whether the axe and the pickaxe can be told apart. It shows every drawing enlarged, in the order of the set, once on each ground from top to bottom, with the names under the first ground and a strip at true size at the bottom. Look at each ground: an outline that carries a shape on a bright ground can vanish on a dark one.

The report adds what a single drawing cannot know: `notes` name pictures of one size whose outlines are nearly the same ("only colour tells them apart") and drawings that do not name the same palette file; `warnings` name empty pictures, two pictures that are identical, and nine-patch edges that do not stretch cleanly.

To compare a few drawings without a set file: `node src/pixel-studio/cli.mjs sheet axe.txt pickaxe.txt --out compare.png`.

A person makes the same sets in the app, under Sets in the Pixel Art tab: there a set lists drawings saved in the app's `saves/pixel` folder and is saved beside them, as a set file like the one above with `"format": "characterforge-pixel-set"` and the file name `<set name in lower case with dashes>.cfpixel.json`. That file is one this command reads (`set saves/pixel/ui.cfpixel.json --out out/ui`), and a set file you write into that folder, listing recipes that are in it, opens in the app (section 10).

## 7. Panels and buttons: nine-patch

A nine-patch is a picture whose corners keep their size while its edges and middle stretch, so one small picture makes panels and buttons of any size. Write the margins in the drawing:

```
name: panel
size: 48x48
ninepatch: 16 16 16 16
```

- The four numbers are the margins left, top, right and bottom, in pixels. One number sets all four. The line goes with the other settings, above `palette:`.
- Add `wide` for a piece that only ever stretches in width (a button of fixed height), or `tall`: `ninepatch: 16 3 16 4 wide`. Its top and bottom margins are then the rows of its border at the top and at the bottom; an engine uses them if the piece is ever drawn taller. Only the width is checked, and `stretchesTall: false` in the report is as it should be.
- Everything that must not stretch (corner ornaments, nails, end caps) belongs inside the margins.
- What stretches must be uniform: in width, every row is one colour between the left and the right margin; in height, every column is one colour between the top and the bottom margin.

`check`, `render` and `set` test this. The report gets `ninePatch` with `stretchesWide` and `stretchesTall`, and a warning that says where it fails:

```
The middle does not stretch cleanly in width: row 12 changes at column 20 (#5d5852 to #3e3b39). Make each row one colour from column 16 to column 31, or move the detail into the left or right margin.
```

`render` and `set` also write `<name>-stretched.png`: the piece at its own size and at two larger sizes, drawn the way a game engine stretches it. Look at it. For Godot they write `<name>-stylebox.tres` (section 8).

A saved recipe carries its margins itself (`"ninePatch"`, section 2): the ones the text gave it, or the ones a person set in the app with the guides of the Nine-patch panel. `check`, `render` and `set` go by them as they go by the text's line.

A set entry can carry margins for a drawing that has none of its own (an imported picture, an older recipe), or others than its own: `{"file": "frame.cfpixel.json", "ninepatch": [8, 8, 8, 8], "stretch": "wide"}`.

Try it: `node src/pixel-studio/cli.mjs render example:panel --out out/panel`.

## 8. Into Godot 4

Render straight into a folder of the Godot project. The resources name their picture by a path relative to themselves, so the files only need to stay together.

```
node src/pixel-studio/cli.mjs render my-slime.txt --out <godot project>/art/slime --for godot --scale 1
node src/pixel-studio/cli.mjs tiles export saves/tiles/overworld.cftiles.json --out <godot project>/art/overworld --for godot
node src/pixel-studio/cli.mjs set ui.json --out <godot project>/art/ui --for godot
```

- Let the editor import the PNG once (or run `godot --headless --path <project> --import`).
- Sprite: `$AnimatedSprite2D.sprite_frames = load("res://art/slime/slime.tres")`, then `play("default")`. Frame times are kept: the animation speed is the most common frame time and longer frames carry a duration factor. Ping-pong is written out as frames.
- Tiles: `$TileMapLayer.tile_set = load("res://art/overworld/overworld-tileset.tres")`. Source 0 is the atlas; a tile's atlas coordinates are its column and row, as listed in `<name>-tiles.json`.
- Icons: `$TextureRect.texture = load("res://art/ui/icon_axe.tres")`. Each is an `AtlasTexture`, a region of `<set>-atlas.png`, and works wherever a texture does (a button's icon, a `Sprite2D`).
- Panels and buttons: `$Panel.add_theme_stylebox_override("panel", load("res://art/ui/panel-stylebox.tres"))`, and for a `Button` the styles `"normal"`, `"hover"`, `"pressed"`. Each is a `StyleBoxTexture` with the drawing's margins, on the piece's own PNG.
- Pixel art needs hard edges: set Project Settings > Rendering > Textures > Default Texture Filter to Nearest (or `texture_filter = TEXTURE_FILTER_NEAREST` on the node). Export at `--scale 1` and scale the node, rather than exporting enlarged pictures.
- The TileSet has no collision, terrain or animation data; add those in Godot's TileSet editor.

Loaded and checked in Godot 4.6.3 (`tests/pixel-studio/verify-godot.mjs` for sprites and tiles, `tests/pixel-studio/verify-godot-ui.mjs` for the interface resources). Other engines read the PNG and the JSON lists: `<name>-sheet.json` gives each frame's `x`, `y`, `width`, `height` and `duration`, `<name>-tiles.json` each tile's `column`, `row`, `x` and `y`, and `<set>-atlas.json` each picture's rectangle.

## 9. As MCP tools

`src/pixel-studio/mcp.mjs` is a Model Context Protocol server over standard input and output with the same abilities: `pixel_guide`, `pixel_examples`, `pixel_check`, `pixel_render`, `pixel_convert`, `pixel_import`, `pixel_tiles_add`, `pixel_tiles_list`, `pixel_tiles_show`, `pixel_tiles_change` and `pixel_tiles_export`. A drawing is passed as its text, so no file is needed. `pixel_render` returns the report and the preview picture as an image, and `pixel_tiles_add` and `pixel_tiles_list` return a picture of the tileset, so a model with vision sees its result directly.

- A set goes through the same two tools: give `pixel_check` or `pixel_render` the set file (its path, or its JSON) as `drawing`. `pixel_render` then returns the contact sheet as the image. For a quick comparison, pass `{"drawings": ["a.txt", "b.txt"]}`.
- A drawing passed as text that names files (a palette file, placed drawings) needs `base`: the folder those files are in.
- `pixel_render` takes `frame` (which frame the PNG shows) and `ground` (the preview's ground). For a nine-patch piece it returns the stretched picture as a second image.

- Claude Code: `claude mcp add characterforge-pixel -- node <CharacterForge>/src/pixel-studio/mcp.mjs`
- Codex (`~/.codex/config.toml`):
  ```toml
  [mcp_servers.characterforge-pixel]
  command = "node"
  args = ["<CharacterForge>/src/pixel-studio/mcp.mjs"]
  ```
- Any other client: a stdio server with command `node` and that file as its argument.

`<CharacterForge>` is the project folder (on this machine `Z:/Codex_Projects/CharacterForge`), or `resources/app` inside the built app's folder.

## 10. Through the running app

The app's local server takes saved recipes, sets and tilesets (JSON, not the text form; make a recipe with `document`).

- `POST /api/pixel/save` with a recipe stores it; it then shows under Open in the Pixel Art tab. `GET /api/pixel/files` lists them.
- `POST /api/pixel/export` with `{"document": <recipe>, "format": "png" | "sheet" | "gif" | "godot" | "all"}` writes the files into the app's `exports/pixel` folder. Three more formats are the editor's own: `"stylebox"` (a recipe with `ninePatch`: the picture, `<name>-stylebox.tres` and `<name>-stretched.png`; they are also part of `"all"` for such a recipe), `"text"` (`<name>.txt`, the drawing in the text form) and `"palette"` (`<name>-palette.txt`, a palette file).
- A set goes through the same two routes. `POST /api/pixel/save` with a set file that says `"format": "characterforge-pixel-set"` stores it beside the drawings; it then shows under Sets and, marked as a set, under Open. For an export, send the drawings along: `{"document": {<the set>, "recipes": {"axe.cfpixel.json": <recipe>, ...}}, "format": "png" | "atlas" | "godot" | "all"}`. The server writes at most 16 files for one request, so ask for a set in parts: `"all#1"` is the first 16 files, `"all#2"` the next. Its file names take no `@`: a larger size is `<name>-2x.png` here where `set` writes `<name>@2x.png`. A set and a drawing of the same name would be the same file; give them different names.
- `POST /api/tiles/save`, `GET /api/tiles/files` and `POST /api/tiles/export` (`"png" | "godot" | "all"`) do the same for tilesets.

Started from source (`node server.mjs`) the server is at `http://127.0.0.1:4873`. Prefer the command line.

What a person sees of your work in the app. A drawing built from steps opens as its pixels: the recipe holds the picture, not the steps, so keep the text file if you want to change the steps later. Its nine-patch margins show as four guides on the canvas with the same check and the same stretched preview, and the name of its palette file shows under the palette. A person there can do by hand what the steps do: the editor has a Text tool, a Polygon tool, rounded and edged shapes, and Outline, Mirror, Shift, Shade, Bevel, Dither and Replace colour as effects, all run by the code behind the steps, so a picture touched up in the app is still one you could have written. `docs/pixel-studio/PIXEL.md` describes the editor.

## 11. When something goes wrong

| You see | Do this |
| --- | --- |
| `Line N: this row has 11 characters; the canvas is 12 wide.` | Count the row. Every row has exactly WIDTH characters; use `.` for empty pixels. For a small detail, type it after `rows X,Y` instead: those rows can be short. |
| `Line N: "q" is not in the palette.` | Add a palette line for it, or fix the typo. Characters are case-sensitive. |
| `Line N: frame 2 has 9 rows; the canvas is 10 tall.` | Add the missing row. Every frame and every layer has exactly HEIGHT rows, or none and steps instead. |
| `Line N: "square" is not a step, and a row of pixels has no spaces.` | Use one of the steps in section 2. |
| `Line N: A rect step is written "rect X,Y WxH FILL [EDGE] [round R]", for example "rect 2,2 10x8 G k".` | Write the step as shown: points as `X,Y` without a space, sizes as `WxH`. |
| Warning: `Line N: the words "QUEST" reach from column 1 to 124 ...; the canvas is 120 x 32, so part of them is cut off.` | Make the canvas larger, the scale or the spacing smaller, or move the words. |
| Warning: `Line N: the drawing touches the left edge of the canvas, and an outline cannot be drawn outside it.` | Move the shape one pixel in, or use `outline k inside`. |
| Warning: `Line N: shade changed nothing: every pixel of "S" fell in a band of that same colour.` | Give another direction or more shades, or use `bevel`. |
| `Line N: This layer has no pixel of the colour "G" for shade to change.` | `shade`, `bevel`, `dither` and `replace` recolour pixels that are already drawn in that colour, in this layer. Draw the shape first, or move the step into the shape's layer. |
| `Line N: this drawing names the palette file "palette.txt". Give the drawing as a file, or say which folder its files are in.` | Pass the drawing as a file, or add `--base folder` (`base` as a tool). |
| `The text needs a line such as "size: 16x16"` | Put `size:` above `palette:`. |
| Warning: `Frame 3 is empty.` | Draw it or remove the `frame` line. |
| Warning: `The top edge does not stretch cleanly in width: ...` | Make the stretched part uniform, or move the detail into a margin (section 7). |
| `"render" has no option --frames. Its options: ...` | Use one of the options named. |
| `This tileset holds 16 x 16 tiles and the drawing is 32 x 32.` | Add `--slice` (`slice: true` as a tool), or draw at the tile size, or start another tileset. |
| From the running app: `The studio returned an invalid export set.` | A set has more files than the app's server writes for one request (16). Ask for it in parts: `"all#1"`, `"all#2"` (section 10). |
| From the running app: `The pixel art file has an unknown field "ninePatch".` | That CharacterForge is older than nine-patch margins in recipes. Use the command line on the text, or a newer build. |
| An outline is missing on one side | `outline` cannot draw outside the canvas. Leave one pixel of margin around the shape. |
| The picture is blurry in Godot | Set the texture filter to Nearest (section 8). |
| Godot cannot find the picture | Keep the `.tres` and its PNG in the same folder; let the editor import the PNG. |
| A GIF has hard edges where the PNG is soft | A GIF has no partial transparency. Use the PNG or the sheet in a game. |

### GIF encoder options for library callers

The shared `encodeGIF` function in `src/pixel-studio/gif.js` additionally accepts `paletteMode: "balanced"` for weighted palette reduction and nearest-color mapping, `exactTiming: true` to require frame durations that are multiples of 10 ms from 10 through 655350 ms, and `repeatCount` (null omits loop metadata, 0 repeats forever, 1 through 65535 preserves that GIF repeat value). These are library options, not Pixel editor controls or CLI flags. Defaults retain the legacy palette and rounded timing with a 20 ms minimum. GIF still has on/off transparency; exact timing does not guarantee that every player honors short frame holds.

## 12. Limits and where things are

- Canvas up to 256 x 256, 128 frames, 16 layers, 4,194,304 pixels across all frames and layers, recipe up to 8 MB. Tiles up to 256 x 256, 1024 per tileset. A set holds up to 512 drawings.
- The text form holds up to 85 colours and writes layer opacity into the pixels; hidden layers are left out. The JSON recipe keeps everything.
- Steps are worked out when the text is read. The recipe (`.cfpixel.json`) holds the pixels they made, not the steps. It does hold the nine-patch margins and the name of the palette file. Its colours are colours, not palette characters: changing a palette file recolours a drawing when its text is rendered again, not when its recipe is opened in the app.
- A recipe printed as text (`text`) cannot name its palette file, because the characters are the text's own: the colours are written out and a note names the file. A recipe with margins or a palette file's name is refused by a CharacterForge from before these two fields ("unknown field"); a recipe without them is the file it always was.
- Shapes have hard edges, and their EDGE is one pixel wide (`outline` can be thicker). There is no curve step: use `poly`, `ellipse` or `rect ... round R`. `shade` and `bevel` go by colour, not by shape. The fonts are the two built-in ones.
- A set is JSON; its drawings are separate files. The atlas keeps the order of the set and does not turn or trim pictures.
- `src/pixel-studio/cli.mjs`: this tool. `src/pixel-studio/mcp.mjs`: the MCP server. `src/pixel-studio/`: what they are made of (pixels, recipes, steps, fonts, sets, nine-patch, tilesets, PNG and GIF writers, exports, the report), shared with the app: the editor's tools and panels run the same steps (`apply.js`), sets (`set-export.js`) and checks (`report.js`, `ninepatch.js`).
- `docs/pixel-studio/PIXEL.md`: the guide for people, including the editor. `docs/pixel-studio/HANDOFF.md`: notes for whoever continues the work.
- `tests/pixel-studio/`: the tests; `agent.test.mjs` and `steps.test.mjs` run every command, step and MCP tool on this page, `editor.test.mjs` what the app shares with them, and `interface-app-ui.mjs` saves and exports a set through the running app.
