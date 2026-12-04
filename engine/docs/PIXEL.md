# Pixel Art

The **Pixel Art** tab is an editor for sprites, animations, tiles and the pictures of a game's interface: icons, panels, buttons, a title. You draw on a small canvas one pixel at a time or with shapes, text and effects, add frames to animate, save tiles into a tileset that stays available for every later drawing, and put drawings together as a set that exports as one.

## Where things are

| Place | What is there |
| --- | --- |
| Top row | **New**, **Open**, **Save**, **Import image**, **Place drawing**, **Export** |
| Second row | The drawing's name, **Undo**, **Redo**, zoom (`−`, `+`, **Fit**), **Grid**, **Tile view**, and a line that says what just happened |
| Left of the canvas | The tools, one button each |
| Under the canvas | The frames of the animation |
| The pane on the right, top to bottom | **Preview**, **Colour**, **Tool**, **Effects**, **Layers**, **Tiles**, **Canvas**, **Nine-patch**, **Sets** |

## A first sprite

1. Open **Pixel Art**. A 32 × 32 canvas is ready; **New** starts another size (16, 32 and 64 are the usual ones for games).
2. Click a colour in the palette and drag on the canvas. The left mouse button draws with the **Left** colour, the right button with the **Right** colour, which starts as transparent, so right-drag erases.
3. Wheel to zoom, hold **Space** and drag (or drag with the middle button) to move the view, **Fit** to see the whole picture again.
4. **Save** (Ctrl S) keeps the drawing as an editable file. **Export** writes pictures for your game.

Undo is Ctrl Z and redo is Ctrl Y, up to 100 steps. If the app closes with unsaved work, the drawing comes back the next time, with the last change in it; words that were typed but not set down, and a selection that was still held, are set down first.

## Tools

| Tool | Key | What it does |
| --- | --- | --- |
| Pencil | B | Draws. `[` and `]` change the brush size (1 to 16 pixels). |
| Eraser | E | Erases to transparent. |
| Fill | G | Fills the area you click. Untick **Fill touching area only** to recolour that colour everywhere on the layer. |
| Line | L | A straight line, as thick as the brush. Hold Shift for level, upright or diagonal. |
| Rectangle | R | An outline as thick as the brush, or a solid shape with **Filled shapes**. Shift makes a square; Ctrl draws it around the point where you began. **Round corners** rounds it. |
| Ellipse | O | The same for ellipses. Shift makes a circle; Shift and Ctrl a circle around its middle. |
| Pick colour | I | Takes the colour under the pointer. Alt-click does this while a drawing tool is active. |
| Select | M | Drag a box. Drag inside it to move the pixels. Shift snaps the box to the grid; a double-click takes one grid cell. |
| Move | V | Slides the selection, or the whole layer when nothing is selected. |
| Stamp tile | T | Places the tile chosen under **Tiles**. |
| Text | A | Writes words in a pixel font. See "Text" below. |
| Polygon | P | A shape through corners you click. See "Shapes" below. |
| Nine-patch margins | N | Drags the four guides of a panel or a button that stretches. See "Panels and buttons" below. |

Options under **Tool**:

- **Brush size** (1 to 16) is the width of the Pencil, the Eraser, the Line and the outlines of shapes.
- **Round corners** (0 to 16) rounds the Rectangle: 1 takes the corner pixel off, 2 to 4 suit buttons and panels. The outline of a rounded rectangle is one pixel wide whatever the brush size.
- **Filled shapes** makes the Rectangle, the Ellipse and the Polygon solid.
- **Edge in the other colour** gives a filled shape a one-pixel edge in the colour of the other mouse button: drawn with the left button, the fill is the Left colour and the edge the Right one.
- **Close the polygon** joins the Polygon's last corner to its first. Unticked, the Polygon is a line through the corners, as thick as the brush.
- **Mirror left and right** / **top and bottom** draws every mark on both sides at once: half the work for faces, shields and trees.
- **Tidy corners** keeps one-pixel freehand lines clean by removing the extra pixel at each corner.
- **Flip ↔**, **Flip ↕**, **Turn ↻** (a quarter turn to the right), **Turn ↺** (to the left) and **Clear** act on the selection, or on the layer when nothing is selected. Turning a whole layer needs a square canvas; **Rotate canvas** under Canvas turns any drawing.

**Grid** shows the pixel grid and, in green, the tile grid (its cell size is set under **Canvas**). **Tile view** shows the picture repeated around itself and lets strokes wrap across the edges, which is how you make a tile that repeats without a seam. Rounded and edged shapes, the Polygon and the Text tool do not wrap.

### Shapes

- **A rounded rectangle**: Rectangle with **Round corners** above 0.
- **A fill with its own edge**: tick **Filled shapes** and **Edge in the other colour**.
- **A circle around its middle**: Ellipse, hold Shift and Ctrl, and drag from the middle outwards.
- **A polygon**: choose Polygon and click corner after corner. The shape is shown while it grows, with every corner marked. A double-click, Enter or a click on the first corner finishes it; Backspace takes the last corner back; Esc gives it up. The button of the first click chooses the colour, as with the other tools. One undo takes the whole polygon away.
- **A line through several points**: Polygon with **Close the polygon** unticked.

### Text

1. Choose **Text** (A). Its options appear under **Tool**.
2. Click on the canvas where the words go. Drag to move that place.
3. Type in **Words**. The words appear on the canvas as you type, in the Left colour, but they are not part of the drawing yet. The line under the field says how many pixels they take, or what is wrong: words that do not fit the canvas, a character the font does not have.
4. **Set down** (or Enter) draws them on the layer. **Take away** (or Esc) removes them. One undo takes words that were set down away again.

Until they are set down you can change everything about them: the colour (pick another Left colour), and

| Option | What it does |
| --- | --- |
| **Font** | `5 × 7`, or the small `3 × 5`. Both have upper and lower case, digits and the usual signs. Tails (g j p q y) reach one row lower in the small font and two in the other. |
| **Size** | Makes every pixel of a letter that many pixels wide and tall (1 to 16 each). |
| **Spacing** | Empty pixels between letters (0 to 32). |
| **The click is** | the start, the middle or the end of the line: this is how words are centred on a button. |
| **Lower half** | A second colour on the lower half of the letters. |
| **Outline** | A line around every letter, one pixel wide. |
| **Shadow** | The words again under the letters, moved **right** and **down** by the pixels you give. |

The three small colour boxes beside Lower half, Outline and Shadow are **colour wells**. Click a well, then choose its colour as you would for Left and Right: a palette swatch, the colour box, or a pixel of the canvas with Pick colour. Click **Left** to go back to the drawing colour.

With the pointer on the canvas the arrow keys move the words by one pixel. Choosing another tool, frame or layer sets the words down, as it does a selection that was moved. The text is one line; for a thicker outline use **Outline** under Effects after setting the words down, and for a fill of more than two colours write the words in a spare colour and use **Shade** on that colour.

## Effects

**Effects** change what is already drawn: the whole layer in the frame you are on, or only the selection when there is one (the title says which). Click an effect to open its options. The canvas shows the result at once, and nothing is changed until you choose **Apply**. **Cancel**, Esc or drawing on the canvas takes it away. One undo takes an applied effect back.

| Effect | What it does | Options |
| --- | --- | --- |
| **Outline** | A line around everything drawn. | Its colour (it starts as the darkest colour of the palette), **Thickness** 1 to 8, **Corners too** (also the diagonal neighbours), **Inside the shape** (colours the drawing's own rim instead) |
| **Mirror** | Copies one half of the picture onto the other. | The left half onto the right, the top half onto the bottom, or both |
| **Shift** | Slides the picture. | Pixels **Right** and **Down** (negative for left and up), and whether what leaves one side returns on the other |
| **Shade** | Recolours one colour in bands, the first where the light comes from. | The colour to shade, two to eight shades (`+` and `−`), the direction the bands run, **Checkered borders between bands** |
| **Bevel** | Light from the top left: the upper and left rim of one colour gets the light colour, the lower and right rim the dark one. | The colour, the light rim, the dark rim (either can be unticked) |
| **Dither** | Recolours one colour as an even mix of two. | The colour, the two colours, and the mix: a share of the second in percent, or a change from the first to the second in a direction |
| **Replace colour** | Every pixel of one colour becomes another. | The two colours |

- The colours are colour wells, as in the Text tool. Shade, Bevel, Dither and Replace colour start with the Left colour as the colour to change and with its lighter and darker neighbours from the palette. To take a colour from the picture, click its well and then the pixel with Pick colour (I); the effect stays open.
- Shade, Bevel, Dither and Replace colour go by colour: they change every pixel of that colour on the layer, or in the selection. To shade one of two shapes of the same colour, select it first or give it its own layer.
- An outline cannot be drawn outside the canvas or the selection. The panel says so when the drawing touches an edge; leave a pixel of margin, or tick **Inside the shape**. A part that needs its own outline belongs on its own layer.
- The Move tool and the arrow keys shift by hand; Shift under Effects does it by numbers.

## Colour

- **Left** and **Right** are the two colours. Click one to edit it with the colour box, the `#rrggbb` field or the **Opacity** slider. **Swap** (X) exchanges them.
- Click a palette swatch to use it; right-click sets the Right colour. The first swatch is transparent.
- **+ Add** puts the current colour in the palette, **Remove** takes it out, **From drawing** rebuilds the palette from the colours you used, and **Palettes…** loads a ready-made one (Forge 32, PICO-8, Sweetie 16, DawnBringer 32, handheld green, greys).
- **Load palette file…** takes the palette from a file, so many drawings can share one. The file is a palette file (text: one character, a space and a colour on each line, as AI agents write it and as **Save palette as file** writes it), or the file of another drawing, whose palette is taken. A line under the palette then says **Palette from the file …**; **Forget the file** removes that line and keeps the colours. + Add and Remove keep the file's name; From drawing and Palettes… put another palette in its place.
- **Save palette as file** writes the palette as `name-palette.txt` into the export folder.

The palette is a set of swatches saved with the drawing. It does not limit what you can draw with, and pixels that are already drawn keep their colours when the palette changes; use **Replace colour** under Effects to recolour them.

The **Preview** at the top right shows the picture at a small size and plays the animation. **On** chooses what lies behind it: the checker that stands for transparency, a dark, a bright or a mid grey ground, or a colour of your own. Interface art lies on top of other pictures, so look at it on the ground it will have. The choice is remembered.

## Selections

Ctrl A selects everything, Esc (or Ctrl D) lets go. With a selection:

- drag it, or press the arrow keys, to move it;
- Ctrl C, Ctrl X and Ctrl V copy, cut and paste. A paste lands where it was copied from, also on another frame or layer, and can be dragged before you set it down;
- Delete clears it;
- the Flip and Turn buttons and every effect act on it alone;
- **Crop to selection** (under Canvas) cuts the canvas down to it.

Moved or pasted pixels are set down when you press Esc, choose another tool, or change frame or layer. One undo takes the whole move back.

## Placing a drawing in another

**Place drawing** puts another picture onto the layer you are on:

- **A frame of this drawing**: all its visible layers as one picture. For an animation, place the frame before and change a little.
- **A saved drawing**: click it in the list; **Frame** chooses which of its frames.
- **Turned over** mirrors it left to right or top to bottom. **Repeat across** and **down** lay it side by side: a border, a row of slots.

It lands as a selection in the top left corner. Drag it into place; Esc or another tool sets it down. Its empty pixels leave the canvas alone. To bring in a picture file instead, use **Import image**.

## Layers

Layers are stacked pictures; the top of the list is in front. Draw outlines, colour and shading on separate layers so one can change without the others.

- **+ Layer** adds one above the current layer; click a layer to draw on it.
- **Shown / Hidden** toggles it. A hidden layer cannot be drawn on and is left out of exports.
- **Layer opacity** fades it. **Rename** (or a double-click) names it.
- **Duplicate**, the arrows, **Merge down** and **Delete** do what they say. Merging keeps the picture looking the same.

Every frame has its own picture on every layer. Up to 16 layers.

## Animation

The strip at the bottom holds the frames.

- **+ Frame** adds an empty frame after the current one; **Duplicate** copies it, which is the usual way to animate: copy, then change a little.
- Click a frame to draw on it; `,` and `.` step through them. The arrows move a frame earlier or later.
- **Frame time** is how long this frame shows, in milliseconds. **Speed** with **Set all** gives every frame the same time (10 fps is 100 ms).
- **Repeat** chooses loop, back and forth, or play once.
- **Play** (Enter) runs the animation on the canvas. The **Preview** at the top right always plays.
- **Onion skin** shows the frame before in red and the frame after in blue under the one you draw, so movement lines up.

Up to 128 frames.

## Tiles

A tile is a small square picture meant to be repeated or placed on a grid: grass, a wall, a floor. Tiles are kept in a **tileset**, a file of its own that is separate from any drawing. A tile saved today is there in every later drawing.

**Saving a tile**

1. Draw the tile on a canvas of the tile's size (for example 16 × 16). Use **Tile view** to check that it repeats.
2. Under **Tiles**, choose **Save as tile**. The first time, the app asks for a tileset name and tile size and creates the tileset.
3. The tile appears in the grid. It is written to disk at once; tiles need no separate Save.

On a larger canvas, select exactly one tile's area first (with Select, a double-click takes one grid cell) and then choose **Save as tile**, or use **Slice canvas into tiles** to cut the whole canvas into tiles along the tile size. Empty squares are skipped.

**Using a tile later**

- Click a tile to select it; double-click it, or choose **Stamp**, to place it. Click or drag on the canvas: each stamp snaps to the tile grid (untick **Snap stamps to the grid** to place it freely). A stamp replaces what is under it.
- **Open as drawing** opens the tile on its own canvas to change it. Choose **Replace** to put the changed picture back into the selected tile.
- The small picture beside the name shows the tile repeated three by three.
- The arrows reorder tiles; **Remove** takes one out (this cannot be undone; drawings it was stamped into keep their pixels).
- **New tileset** starts another one, for another tile size or another set of art. The list at the top switches between them. **Match grid** sets the drawing's grid to the tileset's tile size.

A tileset holds up to 1,024 tiles of one size.

## Canvas

- **Grid** sets the size of a tile grid cell.
- **Change size…** makes the canvas larger or smaller and says where the picture stays.
- **Crop to selection** cuts the canvas down to the selection.
- **Rotate canvas** turns every layer and frame a quarter turn.
- **Enlarge…** makes the whole drawing two or four times as large. **Clean edges** turns a staircase into a finer staircase, keeps straight edges straight and takes one pixel off sharp corners; **Blocks** makes every pixel a square. Neither makes a new colour. The grid and nine-patch margins grow with the picture.

## Panels and buttons: nine-patch

A nine-patch is a picture whose corners keep their size while its edges and middle stretch, so one small picture makes panels and buttons of any size. Four margins say where the corners end.

1. Draw the piece: a frame with corners, edges and a plain middle.
2. Under **Nine-patch**, choose **Add margins**. Four pink guides appear on the canvas, each a third of the smaller side in from its edge (16 pixels at most), and the **Nine-patch margins** tool (N) is chosen. With that tool you can also drag a guide in from an edge of a drawing that has no margins yet.
3. Drag each guide to where its corner ends. The numbers **Left**, **Top**, **Right** and **Bottom** follow, and can be typed instead. A guide stops one pixel short of the one across from it. Each drag is one undo step.
4. **Stretches** says how the piece is used: wider and taller, only wider (a button of fixed height), or only taller.

The panel then shows:

- **the check.** What stretches must be uniform: in width, every row is one colour between the left and the right guide; in height, every column is one colour between the top and the bottom guide. Where it is not, a line says which row or column changes and where, and small red squares on the canvas mark those pixels. Move the detail into a margin, or make the stretched part plain.
- **the piece stretched**: at its own size and at two larger sizes, drawn the way a game engine draws it.

**Export for Godot…** opens Export with **Godot 4 panel or button** chosen: it writes `name.png`, `name-stylebox.tres` (a `StyleBoxTexture` with these margins) and `name-stretched.png` (the stretched picture). **Remove** makes the drawing an ordinary one again.

The margins are saved with the drawing. **Show the guides while drawing** keeps them visible with every tool; only the Margins tool moves them. **Rotate canvas** turns them with the picture. A canvas made so small that no middle is left loses its margins, and the app says so.

## Sets: icons and interface pieces as one unit

The icons of a game belong together. A **set** lists saved drawings and exports them as one: a PNG each, one atlas with all of them, resources for Godot, and a **contact sheet** that shows them side by side so you can see whether the axe and the pickaxe can be told apart.

1. Save the drawings (Ctrl S). A set uses drawings as they were last saved.
2. Under **Sets**, choose **New set**. Click drawings under **Saved drawings** to add them. Clicking an animated drawing again adds its next frame.
3. Under **In the set**, each picture has the name its PNG will get (letters, digits, `_`, `-` and `.`), a frame to choose if the drawing has several, arrows for its place, and `×` to take it out.
4. The line below remarks on what a single drawing cannot show: a picture that is empty, two that are the same, two whose outlines are nearly the same ("only colour tells them apart"), an edge of a nine-patch piece that does not stretch cleanly.
5. The **contact sheet** at the bottom shows every picture enlarged, once on each ground, with the names under the first ground and a strip at true size at the end. Scroll down through the grounds: an outline that carries a shape on a bright ground can vanish on a dark one.

| Option | What it does |
| --- | --- |
| **Grounds** | Dark, bright, mid, the checker, and a colour of your own: give the colours your game puts behind its interface. |
| **Size of the pictures** | Enlarges the PNGs and the atlas with hard pixel edges. Use 1× for a game engine. |
| **Atlas columns**, **Space between** | How many pictures go in a row of the atlas (0 makes it roughly square) and how many empty pixels lie between them. |
| **Also larger** | Also writes every picture twice and four times as large, with **clean edges** or as **blocks**. |
| **Sheet enlargement** | How much the contact sheet enlarges the pictures; "as large as fits" chooses. |
| **Export** | Everything, only a PNG for each drawing, only the atlas and its list, or what Godot needs. |

**Save set** keeps the set in the project; **Open a set…** under Sets, or the set's line under **Open**, brings it back. A set that was changed and closed without **Save set** is not lost: **Go on with the unsaved set** under Sets opens it as it was left, also after the app was closed. **Export to project folder** writes:

| File | What it is |
| --- | --- |
| `name.png` for each picture | The picture on its own. With **Also larger**: `name-2x.png`, `name-4x.png`. |
| `set-atlas.png`, `set-atlas.json` | All pictures on one, and the list of where each one is. |
| `name.tres` for each picture | Godot 4 `AtlasTexture`: that picture out of the atlas, for a `TextureRect` or a button's icon. |
| `name-stylebox.tres`, `name-stretched.png` | For each nine-patch piece. |
| `set-sheet.png` | The contact sheet. |
| `set.report.json` | The remarks and facts, for AI agents and scripts. |

A set is saved beside the drawings, so it cannot have the name of one of them, and a drawing cannot take the name of a set; the app says so. To compare a few drawings without keeping a set, make one and do not save it.

## Files

| File | What it is | Where |
| --- | --- | --- |
| `name.cfpixel.json` | A drawing: canvas, layers, frames, palette, and for a nine-patch piece its margins. Editable. A set is saved the same way: a file that lists drawings saved beside it. | `saves/pixel/` |
| `name.cftiles.json` | A tileset. Editable. | `saves/tiles/` |
| exports | Pictures and engine files, below. | `exports/pixel/`, `exports/tiles/` |

In the built app these folders are inside `app-data/` beside `CharacterForge.exe`.

**Open** (Ctrl O) lists what is saved: each drawing with a small picture, sets marked as sets. Below the list, **Or start from an example** opens one of six built-in drawings (a slime, a grass tile, a coin, an axe icon, a nine-patch panel, a title) as a new drawing. **Open a file from disk…** reads a `.cfpixel.json`, or a drawing written as text (`.txt`, the form AI agents write); if the text names other files (a palette file, drawings it places), choose them together with it.

**Import image** brings in a PNG (or another picture the browser can read) as a new drawing, as animation frames cut from a sprite sheet, or as a new layer.

**Export** offers:

| Choice | Files | Use |
| --- | --- | --- |
| Picture | `name.png` | The frame you are on. |
| Sprite sheet | `name-sheet.png`, `name-sheet.json` | Every frame on one picture; the list gives each frame's place, size and time. |
| Animated GIF | `name.gif` | The animation as it plays, for sharing. At most 256 colours and no partial transparency. |
| Godot 4 sprite | `name-sheet.png`, `name.tres` | A `SpriteFrames` resource for `AnimatedSprite2D`. |
| Godot 4 panel or button | `name.png`, `name-stylebox.tres`, `name-stretched.png` | Offered when the drawing has nine-patch margins. |
| Everything | all of the above | One of each. |
| Text form | `name.txt` | The drawing written as text, for AI agents and the command line. |

**Size** enlarges the export by a whole number with hard pixel edges. **Sheet columns** sets how many frames go in a row (0 puts them all in one row). Hidden layers are left out. Under the choices the dialog lists what is worth knowing before you export: an empty frame, two frames in a row that are the same, more colours than a GIF holds, pixels that are partly transparent, an edge of a nine-patch piece that does not stretch cleanly.

**Export tileset** (under Tiles) writes `name-tiles.png` with every tile on one picture, `name-tiles.json` listing each tile's name and place, and for Godot `name-tileset.tres`.

## Into Godot 4

Copy the exported files into your project and keep each `.tres` beside its PNG; the resource finds the picture by a path relative to itself.

- Sprite: assign `name.tres` to an `AnimatedSprite2D`'s Sprite Frames and play `default`. Frame times are kept, and a back-and-forth animation is written out as frames.
- Tiles: assign `name-tileset.tres` to a `TileMapLayer`'s Tile Set. The tiles are in atlas source 0. Collision, terrains and animated tiles are added in Godot's TileSet editor; the export has none.
- Icons from a set: assign `name.tres` (an `AtlasTexture`) to a `TextureRect` or to a button's icon.
- Panels and buttons: give `name-stylebox.tres` (a `StyleBoxTexture`) to a `Panel` as its `panel` style, or to a `Button` as `normal`, `hover` and `pressed`.
- Set Project Settings > Rendering > Textures > Default Texture Filter to **Nearest** so pixels stay sharp. Export at size 1× and scale the node instead of exporting enlarged pictures.

Loaded and checked in Godot 4.6.3: the sprite and tileset resources load, find their pictures, and hold the right frames, timing and tiles; each `AtlasTexture` is the drawing's own picture cut out of the atlas, and each `StyleBoxTexture` has the drawing's margins. Other engines can use the PNG files with the JSON lists; that has not been tested here.

## Keys

| Key | What it does |
| --- | --- |
| B, E, G, L, R, O, I, M, V, T, A, P, N | Pencil, Eraser, Fill, Line, Rectangle, Ellipse, Pick colour, Select, Move, Stamp tile, Text, Polygon, Nine-patch margins |
| `[` `]` | Brush smaller, larger |
| X | Swap the Left and Right colours |
| Alt-click | Pick a colour while a drawing tool is active |
| Shift, Ctrl while dragging | A level line, a square or a circle; a shape around its middle |
| Space and drag, wheel, `+` `−`, 0 | Move the view, zoom, fit |
| `,` `.` | The frame before, the frame after |
| Enter | Play or pause; with the Polygon, finish it; with the Text tool, set the words down |
| Esc | Give up what is being drawn or tried (a stroke, a polygon, words, an effect); otherwise let the selection go |
| Delete, Backspace | Clear the selection, or the layer; with the Polygon, take the last corner back |
| Arrow keys | Move the selection, or the words of the Text tool, or the layer, by one pixel |
| Ctrl A, D, C, X, V | Select all, let go, copy, cut, paste |
| Ctrl Z, Ctrl Y | Undo, redo |
| Ctrl S, Ctrl O | Save, Open |

Keys do nothing while you type in a field; click the canvas first.

## Limits

- Canvas 1 to 256 pixels a side; 128 frames; 16 layers; about 4 million pixels across all frames and layers in one drawing.
- Straight-colour pixels with opacity; there is no indexed-palette mode, so changing a palette colour, or loading another palette file, does not recolour the drawing (use **Replace colour**). Notes written beside the colours of a palette file are not kept.
- Selections are rectangles. There is no lasso and no magic wand; Shade, Bevel, Dither and Replace colour choose pixels by colour, on the layer or in the selection.
- Text is one line in one of two built-in fonts, each with letters of one width. Once set down, words are pixels; they cannot be edited as text.
- Effects, shapes and words are drawn into the layer. The app does not keep them as steps that could be changed later (the text form that AI agents write does; see below).
- Layers blend normally only; no blend modes, groups or reference layers.
- One animation per drawing; no named animation tags. Tiles are single pictures, not animated.
- No pressure sensitivity; a pen works as a mouse.
- A set lists saved drawings of this project; it cannot be deleted from inside the app (remove its file from `saves/pixel/`), and neither can a drawing.
- A map editor that paints with tilesets is not part of this studio yet. Tilesets are stored so that one can use them.

## For AI agents and scripts

An AI agent can do what this tab does without opening the app. It writes a drawing as plain text (a palette of one-character keys, then rows of characters or drawing steps, per frame and layer) and gets back the same exports, plus a preview picture and a report to judge the result by. There are three ways in, as for the other studios:

| Way in | What it is |
| --- | --- |
| Command line | `node src/pixel-studio/cli.mjs`: `guide`, `examples`, `example`, `check`, `render`, `set`, `sheet`, `text`, `document`, `import`, and `tiles add`, `list`, `show`, `rename`, `replace`, `remove`, `export`. Needs only Node. |
| MCP tools | `node src/pixel-studio/mcp.mjs`: the same abilities as tools (`pixel_check`, `pixel_render`, `pixel_tiles_add` and so on) for Claude Code, Codex and other clients. Rendering returns the preview as an image. |
| The running app | `POST /api/pixel/save` and `/api/pixel/export`, `POST /api/tiles/save` and `/api/tiles/export`, and `GET .../files`, on the app's local server. |

Whatever an agent saves into `saves/pixel` or `saves/tiles` shows up in this tab under Open, under Sets and under Tiles, so a person can carry on from there. The full manual, with the text form, every command and tool, and how to register the MCP server, is [src/pixel-studio/AGENTS.md](../../src/pixel-studio/AGENTS.md) (`node src/pixel-studio/cli.mjs guide` prints it).

### The text form and the editor, side by side

Everything the text form can say, the editor can do, and with the same code: a shape, an outline or a line of words comes out pixel for pixel the same from both.

| In a drawing's text | In the editor |
| --- | --- |
| rows of pixels, `dot`, `rows` | Pencil, Eraser |
| `rect`, `ellipse`, `circle`, `round`, FILL and EDGE | Rectangle and Ellipse with Round corners, Filled shapes, Edge in the other colour, Shift and Ctrl |
| `poly`, `line` | Polygon, with Close the polygon ticked or not; Line |
| `fill`, `replace` | Fill; Replace colour under Effects |
| `outline`, `mirror`, `shift`, `shade`, `bevel`, `dither` | Effects |
| `flip`, `turn` | The Flip and Turn buttons under Tool |
| `text` | The Text tool |
| `place` | Place drawing |
| `palette: file.txt` | Load palette file… |
| `ninepatch:` | Nine-patch |
| a set file, `set`, `sheet` | Sets |
| `check`, the report of `render` | The remarks in Export, in Nine-patch and in a set |
| `text`, `document`, `example` | Export > Text form; Open a file from disk…; the examples under Open |

One difference remains. The text keeps the steps, so an agent can change "outline k" to "outline k 2" and render again. The editor keeps the pixels the steps made. A drawing built from steps opens here like any other, with its margins and the name of its palette file; the steps themselves stay in the text file. Keep that file if the steps should be changed later.

## For developers

- `src/pixel-studio/`: `pixels.js` (drawing operations and the stored picture form), `document.js` (recipe, validation, layer and frame edits, history), `tiles.js`, `png.js`, `gif.js`, `export.js`, the two server adapters, and the agent tools (`text.js`, `cli.mjs`, `mcp.mjs`, `guide.js`; `AGENTS.md` is a stored copy of the guide and a test fails if it goes stale). None of it touches the DOM.
- Also there, shared by the editor and the command line: `steps.js` (the drawing steps) and `apply.js` (the same steps with colours given as colours, and kept to a selection: what the editor's tools and effects call), `fonts.js`, `sets.js` and `set-export.js` (set files, the atlas, the contact sheet, every file a set becomes), `ninepatch.js`, `upscale.js` and `report.js` (what `check` reports and Export remarks on). [HANDOFF.md](HANDOFF.md) says how they fit together and what is left to do.
- `app/pixel-studio/`: `workspace.js` (the editor), `view.js` (the canvas), `tile-panel.js`, `effects-panel.js`, `ninepatch-panel.js`, `set-panel.js`, `style.css` (scoped to `.cf-pixel`, prefix `px-`), and an isolated `harness.html` for development.
- Tests: `npm test` runs `tests/pixel-studio/pixel.test.mjs` and `agent.test.mjs`. `npm run test:pixel` drives the editor in a background browser, alone and inside the app. `npm run test:pixel-targets` loads the Godot exports in Godot.
- Tests that are not in `package.json` yet and are run by name: `node --test tests/pixel-studio/steps.test.mjs tests/pixel-studio/sets.test.mjs tests/pixel-studio/editor.test.mjs` (steps, fonts, sets, nine-patch, and what the editor shares with the command line), `node tests/pixel-studio/steps-ui.mjs` (the editor opens a drawing built from steps), `node tests/pixel-studio/interface-ui.mjs` (the Text tool, shapes, effects, placing, palette files, nine-patch and sets in the editor, each compared with the text form), `node tests/pixel-studio/interface-app-ui.mjs` (the same inside the app, against the real server) and `node tests/pixel-studio/verify-godot-ui.mjs` (the interface resources load in Godot).
- Recovery key `characterforge.pixel.recovery.v1`; the ground of the preview is remembered under `characterforge.pixel.ground`, an unsaved set under `characterforge.pixel.set-draft.v1`. Routes `/api/pixel/*` and `/api/tiles/*` follow the shared studio contract in [WORKSPACES.md](../WORKSPACES.md); a set is saved and exported through `/api/pixel/*` too.

### GIF encoder options for library callers

The shared `encodeGIF` function in `src/pixel-studio/gif.js` additionally accepts `paletteMode: "balanced"` for weighted palette reduction and nearest-color mapping, `exactTiming: true` to require frame durations that are multiples of 10 ms from 10 through 655350 ms, and `repeatCount` (null omits loop metadata, 0 repeats forever, 1 through 65535 preserves that GIF repeat value). These are library options, not Pixel editor controls or CLI flags. Defaults retain the legacy palette and rounded timing with a 20 ms minimum. GIF still has on/off transparency; exact timing does not guarantee that every player honors short frame holds.
