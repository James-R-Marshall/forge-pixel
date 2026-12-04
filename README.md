# Pixel, for Forge

This is the Pixel app of [Forge](https://github.com/James-R-Marshall/forge): pixel art drawn pixel by pixel, with tilesets, sets and exports for a game engine. This repository is the app's folder exactly as Forge holds it in `apps/pixel/`.

**To use it:** get Forge, open a project, choose **Get more apps** under the studios, and download Pixel. Forge fetches this repository and puts it in place; **Update** there fetches it again.

By hand: download this repository as a zip and unpack it as `apps/pixel` inside a copy of Forge (`resources/app/apps/pixel` in a built copy).

It is developed in the Forge source tree and published here from it; the paths below (`tools/`, `tests/`, `orchestrator/`) are that tree's.

---

# Pixel

Pixel art drawn pixel by pixel: sprites, animations, tiles, item pictures, and the panels and buttons of an
interface. Tilesets to stamp from, sets to export as one, and files a game engine reads (PNG, sprite sheets, GIF,
Godot 4 resources). It is the old Character Forge's Pixel Art studio, brought over whole, in Forge's looks and kept
in a project.

It suits the cosy top-down look of farming games out of the box: 16 x 16 tiles, 16 x 32 people, a warm palette, soft
brown outlines, light from the top left. The starters are drawn that way; nothing ties it to that style.

## Using it

- **A new drawing** asks what it starts as: an empty canvas by what it is for (a tile or item 16 x 16, a person
  16 x 32, a large thing 32 x 48, a building 80 x 96, a portrait 64 x 64, a tile sheet 128 x 128, a sprite 32 x 32),
  one of the **farm and village starters**, or one of the engine's examples. **New drawing** in the bar makes another
  one in the same project.
- **Tools** down the left: pencil (B), eraser (E), fill (G), line (L), rectangle (R), ellipse (O), pick colour (I),
  select (M), move (V), stamp tile (T), text (A), polygon (P), nine-patch margins (N). Right-drag draws with the second
  colour; Alt-click picks one. Wheel zooms, Space-drag moves the view. Ctrl Z and Ctrl Y undo and redo.
- **Frames** along the bottom: add, duplicate, reorder, a time for each, loop, back and forth or once, onion skin, Play.
- **Colour**: two colours, opacity, the palette's swatches, ready-made palettes (Forge 32, PICO-8, Sweetie 16,
  DawnBringer 32, Handheld green, Greys), a palette from the drawing, palette files loaded and saved.
- **Effects**: outline, mirror, shift, shade in bands, bevel, dither, replace a colour; on the layer or the selection.
- **Layers**: up to 16, each with its opacity; merge down, reorder, hide.
- **Tiles**: save the canvas or the selection as a tile, slice a tile sheet into tiles, stamp tiles into any drawing,
  see a tile repeated, export the tileset. Tile view shows the drawing repeated around itself and lets strokes wrap.
- **Canvas**: the tile grid, change size, crop, rotate, enlarge two or four times with clean edges.
- **Nine-patch**: four guides say which part of a panel or button stretches; it is checked, and shown stretched.
- **Sets**: drawings that belong together (a game's icons), with a contact sheet on dark, bright and mid grounds that
  shows which pictures can be told apart, and one export for all of them.
- **Export**: a PNG, a sprite sheet with its frame list, an animated GIF, a Godot 4 `SpriteFrames`; for a nine-patch
  piece a `StyleBoxTexture`; the drawing as text; its palette as a file. A tileset: its atlas and a Godot 4 `TileSet`.
  A set: a PNG each, an atlas with its list, `AtlasTexture` resources, larger sizes.

`engine/docs/PIXEL.md` is the old studio's own guide to the editor, key by key.

## The starters

`starters.js` holds them, all on one palette, **Homestead** (26 colours: a warm dark brown for outlines, four greens,
soil and wood, skin, a few clear colours, warm greys, and a partly clear shadow):

| Starter | What it is |
| --- | --- |
| `starter:grass`, `starter:soil` | 16 x 16 ground tiles that repeat without a seam |
| `starter:crop` | A turnip growing in four frames on a clear ground, to lay over the soil |
| `starter:villager` | A 16 x 32 person in a four-frame walk; head, body and legs on layers of their own |
| `starter:tree` | A 32 x 48 tree with a soft shadow, on three layers |
| `starter:turnip` | A 16 x 16 item picture |
| `starter:panel` | A 24 x 24 nine-patch panel of wood round parchment, for dialogue boxes of any size |

Each is a drawing written as text with drawing steps, so it is also an example of how to write one. An empty canvas
starts with the Homestead palette. To use the palette in another drawing: `forge pixel starter palette --out
homestead.txt`, then **Load palette file** in the editor.

## What is kept

One drawing is one item. The app owns three kinds:

| Kind | `item.json` is | Also in its folder |
| --- | --- | --- |
| `pixel` (a drawing) | the studio's own recipe, a `.cfpixel.json`: size, layers, frames, palette, grid, nine-patch margins | `thumb.png`; what the editor exported |
| `tileset` | the studio's own tileset, a `.cftiles.json`: tiles of one size | `thumb.png` (its atlas); its exports |
| `pixelset` (a set) | the studio's own set file: the drawings it lists, by `<id>.cfpixel.json` | `thumb.png` (its contact sheet); its exports |

- A drawing is kept a moment after every change (not while a piece is being moved or words are being typed), with
  its picture for the launcher. Its name is the item's: changed in the editor, the item follows.
- Whatever would put another drawing in the editor (its **New**, **Open**, an example, a file from disk, a tile
  opened as a drawing) becomes, or opens, an item of its own. The one that was open stays as it was kept.
- A tileset belongs to the project, not to one drawing: any drawing can stamp from it. A set **uses** its drawings,
  so the launcher shows where a drawing is used and will not remove one a set still lists. A set goes by its drawings'
  ids, so renaming a drawing does not lose it.
- Opening a tileset or a set from the launcher opens the newest drawing of the project with that tileset chosen, or
  that set in the Sets dialog (a first drawing is made if the project has none).
- Every export goes into the folder of the drawing, tileset or set it is of (`items/pixel/<name>/`), whether the
  editor, the command line or the producer made it. A file there is replaced only when that is asked for.
- With no item asked for, the app lists every project's pixel art and makes a new drawing in any project. What the
  old Character Forge saved (its `saves/pixel` and `saves/tiles`) is listed there to bring into a project.

## For AI agents

`AGENTS.md` beside this file is the guide for an AI agent: which way in (the command line, the kit, the producer's
tools), a drawing written as text, the loop of write, check, look, and every command and function. A built copy of
Forge carries it (`resources\app\apps\pixel\AGENTS.md`) with `forge.cmd`, the command line on the copy's own runtime.

## From the command line

`forge pixel <command>`, on the same items, with neither the app nor the server running. `forge guide` lists every
command with what it takes.

```
forge pixel new farm "Hen" --from starter:villager     a drawing: from a starter, an example, a size, or a text file
forge pixel list farm                                  drawings, tilesets and sets
forge pixel inspect farm hen                           size, layers, frames, colours, warnings
forge pixel text farm hen --out hen.txt                the drawing as text; change it, then
forge pixel apply farm hen hen.txt [--dry-run]         give it back (checked first; a problem is said with its line)
forge pixel look farm hen --ground "#4c8a3a"           a picture to look at, every frame, with the report
forge pixel export farm hen --for godot                finished files into the drawing's folder (or --out <folder>)
forge pixel import farm sheet.png --frame 16x32        a PNG, or a sprite sheet cut into frames, as a drawing
forge pixel tiles add farm Overworld grass             a drawing as a tile; --slice cuts a tile sheet into tiles
forge pixel tiles list|rename|replace|remove farm Overworld ...
forge pixel set farm Icons turnip hoe can              drawings as one set; then look at it, export it
forge pixel starters                                   starters, examples, empty canvases, palettes
forge pixel starter starter:villager                   one of them as text
forge pixel words                                      the manual of a drawing written as text
forge pixel file <command> ...                         the old studio's own command line, on files
```

A drawing is written as text: a few settings, a palette that gives each colour one character, and for every frame
rows of characters or **drawing steps** (`rect`, `ellipse`, `poly`, `line`, `outline`, `shade`, `bevel`, `dither`,
`mirror`, `text`, `place` and more). `forge pixel words` is the whole manual. In a project a text may name the
built-in palette (`palette: homestead`) and place other drawings of the project (`place villager 0,0`).

```
name: Hen
size: 16x16
palette: homestead
frame 200
  ellipse 3,5 10x8 w
  shade w w w v
  dot 12,7 13,7 o
  dot 10,6 k
  outline k
```

Every command prints JSON; `new`, `apply` and `inspect` print the report (each frame's coverage and bounds, the
colours, and warnings such as an empty frame, an outline cut off at the canvas edge, or a nine-patch edge that does
not stretch cleanly). `kit.mjs` is the same thing as functions, for a script: `pixelKit(store).create(folder, name,
{from})`, `.apply`, `.look`, `.export`, `.tilesAdd`, `.setMake`.

## The producer

The launcher's producer has these tools (server `pixel`; `orchestrator/README.md` lists them with the rest): the
manual and the starters to read; a drawing made or replaced by writing it as text, checked by the same engine, the
version before kept; a look at a drawing, a tileset or a set as a picture it sees, with the report; tiles added to a
tileset, a tile changed; a set made; and an export into the item's folder that never replaces a file without asking.

## How it is made

- `engine/` is the old studio, as it was: see `engine/README.md` for the three things changed in the copy, and
  `tools/bring-pixel-engine.mjs`, which makes it.
- `pixel.js` is the window: which item, the start of a new drawing, keeping it, and the answers to what the studio
  asks its host (save, the saved files, export) for drawings, tilesets and sets.
- The app takes nothing from another app (its page and bar are `shared/room.css`), so `node tools/build.mjs --apps
  pixel` builds a copy of Forge that holds only Pixel: a launcher listing just it, and `Pixel.exe`.
- `pixel.css` gives the studio the colours of the look Forge is wearing (the studio is coloured from a handful of
  variables). Nothing that is drawn is recoloured: swatches, pixels and the canvas show the drawing's own colours.
- `shared.js` is what the window, the command line and the producer agree on: the kinds, the file names the studio
  knows items by, how a drawing starts, the launcher's picture. It runs in a page and in Node.
- `kit.mjs` is the project side without a window; `cli.mjs` is `forge pixel`.
- `starters.js` is the Homestead palette, the starters and the empty canvases.
- `tests/pixel.test.mjs` holds the starters, the command line and the server's part; `tests/orchestrator/pixel.test.mjs`
  the producer's tools; `node tests/see-pixel.mjs [out-folder]` walks the window in a headless browser.

## Not here yet

- The editor's Place drawing lists the project's drawings, but a drawing placed that way is copied in as pixels (as in
  the old app): it does not follow the other drawing afterwards, and the project is not told it was made from it.
- The Homestead palette is not in the editor's Palettes list (that list is the engine's own): an empty canvas starts
  with it, and it loads from a palette file.
- Undo for what the producer or the command line wrote is the version kept in the project (`agent/history`), not a
  button in the editor.
- The engine's MCP server (`engine/src/pixel-studio/mcp.mjs`) works on files as it always did; it is not wired to
  projects. The producer's tools and `forge pixel` are.
