# Pixel: guide for AI agents

You are an AI agent and you need pixel art: a sprite, an animation, tiles, item pictures, the panels and buttons of
an interface. This file says how to make it in Forge without opening the app, how to see what you made, and where it
ends up. `README.md` beside it says what the app is for a person. Two jobs are covered: making pixel art (sections 1
to 7) and changing the app's code (section 8).

Everything here works on the same project folders the Pixel app uses, through the same project service and the same
engine, with nothing running. What you make shows up in the launcher and opens in the app.

## 1. Which way in

| You are | Use | Where |
| --- | --- | --- |
| An agent with a shell, in the source folder (`forge-next`) | the command line | `node cli/forge.mjs pixel ...` (`forge.cmd pixel ...` on Windows) |
| An agent with a shell, beside a built copy (`Forge.exe`) | the command line | `forge.cmd pixel ...` in that folder: it runs on the copy's own runtime, nothing to install |
| A script in Node | the kit | `apps/pixel/kit.mjs` (section 6) |
| The producer inside the launcher | its `pixel` tools | section 7 |

`forge guide` prints every command with what it takes, always current. `forge pixel words` prints the manual of a
drawing written as text. Read both once before the first drawing.

Every command prints JSON. A problem prints `{"error": "..."}` on standard error and exits with 1; the words say what
to change, with the line of your text when it is about your text.

Projects are in `forge-next/projects` when run from source and that folder is there, else `Documents\Forge`;
`--projects <folder>` or the `FORGE_PROJECTS` variable chooses another place. A project is named by its folder (lower
case, dashes), as `forge projects` lists it. `forge new "Farm"` makes one.

## 2. Quick start

```
forge new "Farm"                                          -> {"folder": "farm"}
forge pixel starters                                      what a drawing can start from
forge pixel starter starter:villager                      read one: it is a drawing written as text
forge pixel new farm "Hen" --from hen.txt                 your drawing, from a file (or --from - for standard input)
forge pixel look farm hen --ground "#4c8a3a"              a PNG of every frame, enlarged, and the report
forge pixel export farm hen --for godot                   the files a game engine reads
```

Then open the PNG `look` names and look at it. You cannot judge pixel art from its text.

## 3. A drawing is written as text

A few settings, a palette that gives each colour one character, and for every frame either rows of characters or
drawing steps (one line each, run top to bottom).

```
name: Hen
size: 16x16
palette: homestead
frame 200
  layer Body
  ellipse 3,5 10x8 w
  shade w w w v
  dot 12,7 13,7 o
  dot 10,6 k
  dot 5,4 6,3 7,4 r
  outline k
frame 200
  layer Body
  ellipse 3,6 10x7 w
  shade w w w v
  dot 12,8 13,8 o
  dot 10,7 k
  dot 5,5 6,4 7,5 r
  outline k
```

- `forge pixel words` is the whole manual: the settings (`size`, `grid`, `loop`, `scale`, `ninepatch`), palettes,
  typed rows, layers, every step (`rect`, `ellipse`, `circle`, `poly`, `line`, `dot`, `fill`, `replace`, `outline`,
  `mirror`, `flip`, `turn`, `shift`, `shade`, `bevel`, `dither`, `text`, `place`, `rows`), nine-patch margins, limits.
- In a project a text may name the built-in palette, `palette: homestead` (26 colours, one character each:
  `forge pixel starter palette` lists them), and place other drawings of the project by name: `place grass 0,0`.
- A text given as a file may name files beside it (a palette file, drawings it places).
- A canvas is 1 to 256 pixels a side, 1 to 128 frames, up to 16 layers.
- The starters are the best examples of drawing with steps: `starter:grass`, `soil`, `crop`, `villager`, `tree`,
  `turnip`, `panel`. They are a cosy top-down farm style: 16 x 16 tiles, 16 x 32 people, a warm dark brown outline
  (never black), light from the top left, three or four shades a material.

## 4. The working loop

1. Write the text. Start from the nearest starter.
2. `forge pixel new <project> <name> --from <file>`, or for a drawing that is there,
   `forge pixel apply <project> <drawing> <file>`. `--dry-run` on `apply` checks and keeps nothing.
3. Read the report it prints. `warnings` are likely mistakes: an empty frame, two identical frames in a row, an
   outline cut off at the canvas edge, a `shade` that changed nothing, a nine-patch edge that does not stretch cleanly.
   `frames[].coverage` is the share of the canvas a frame fills; `bounds` the box round what is drawn. A sprite filling
   3% of its canvas is too small; bounds that jump between frames mean it jitters.
4. `forge pixel look <project> <drawing> --ground <ground>` and open the PNG: every frame left to right. Give the
   ground it will stand on in the game (`dark`, `bright`, `mid`, or a colour such as `"#4c8a3a"`); without one it is a
   checker that shows where the drawing is clear.
5. Change the text and `apply` again. To change a drawing you did not write, `forge pixel text <project> <drawing>
   --out file.txt` gives it as text (what steps made is written out as pixels).

Do not call a drawing done before you have looked at it.

## 5. Commands

| Command | What it does |
| --- | --- |
| `pixel new <project> <name> [--from ...] [--palette <id>]` | A new drawing. `--from` is `starter:<id>`, `example:<id>`, `blank:<id>`, a size (`16x32`), a file, or `-`. Without it: an empty 32 x 32. |
| `pixel list <project>` | The drawings, tilesets and sets, with sizes and counts. |
| `pixel inspect <project> <drawing>` | The report: size, layers, frames, colours, warnings. |
| `pixel text <project> <drawing> [--out <file>]` | The drawing as text. |
| `pixel apply <project> <drawing> <file \| -> [--dry-run]` | Replaces the drawing with what is written; checked first. It keeps its item's name. |
| `pixel look <project> <drawing \| tileset \| set> [--out <file.png>] [--scale <n>] [--ground <g>] [--frame <n>]` | A picture to look at, with the report. Into the project's `cache/looks/` unless `--out`. |
| `pixel export <project> <drawing \| tileset \| set> [--for <format>] [--scale <n>] [--frame <n>] [--out <folder>] [--replace]` | Finished files (section below). |
| `pixel import <project> <picture.png> [--frame <w>x<h>] [--name <name>]` | A PNG as a drawing; `--frame` cuts a sprite sheet into frames. |
| `pixel tiles add <project> <tileset> <drawing> [--slice] [--tile <w>x<h>] [--name <n>] [--frame <n>]` | A drawing as a tile; the tileset is made if there is none of that name. `--slice` cuts a tile sheet into tiles. |
| `pixel tiles list \| rename \| replace \| remove <project> <tileset> ...` | The tiles; one renamed, replaced by a drawing, or taken out. A tile is named by its id (`tile-3`), its name or its number. |
| `pixel set <project> <name> <drawing> [<drawing> ...] [--scale <n>] [--sizes 2,4] [--grounds dark,bright,mid]` | Drawings as one set (a game's icons). Its report names pictures that are empty, identical, or told apart only by colour. |
| `pixel starters`, `pixel starter <from> [--out <file>]` | What a drawing can start from; one of them as text (`starter:villager`, `example:axe`, `palette`). |
| `pixel words` | The manual of the text form. |
| `pixel file <command> ...` | The old studio's own command line, on loose files instead of a project (`forge pixel file guide`). |

A drawing, tileset or set is named by its id (`pixel:hen`, `tileset:overworld`, `pixelset:icons`), the end of its id
(`hen`) or its name.

**Exports.** A drawing: `png`, `sheet` (a sprite sheet and its frame list), `gif`, `godot` (the sheet and a Godot 4
`SpriteFrames`), `all`; also `stylebox` (a nine-patch piece as a `StyleBoxTexture`), `text`, `palette`. A tileset:
`png` (atlas and list), `godot` (atlas and `TileSet`), `all`. A set: `png`, `atlas`, `godot`, `all`. Files go into the
item's own folder in the project (`items/pixel/hen/`), where the app's own Export writes, or into `--out`. A file that
is there is kept unless `--replace`. For a game engine export at `--scale 1` and scale in the engine, with the
texture filter set to Nearest.

## 6. From a script: the kit

```js
import {createStore} from './service/store.mjs';
import {pixelKit, drawingWords, PixelError} from './apps/pixel/kit.mjs';

const pixel = pixelKit(createStore('/path/to/projects'));
const made = await pixel.create('farm', 'Hen', {text});          // or {from: 'starter:villager'}, {from: '16x32', palette: 'pico8'}
const {png, about} = await pixel.look('farm', made.id, {ground: '#4c8a3a'});
```

Every function takes the project's folder first. What it refuses is thrown as a `PixelError` with words for a person.

| Function | Gives |
| --- | --- |
| `list(folder)` | `{drawings, tilesets, sets}` |
| `starts()`, `startText(from)` | what a drawing can start from; one of them as text |
| `create(folder, name, {text \| from, palette})` | a new drawing; its report |
| `inspect(folder, drawing)`, `text(folder, drawing)` | the report; the drawing as text |
| `apply(folder, drawing, text, {dryRun})` | the drawing replaced; its report with `kept` |
| `look(folder, item, {scale, ground, frame})` | `{png, about}` for a drawing, a tileset or a set |
| `files(folder, item, {format, scale, frame})` | `{item, files: [{name, data}]}`, not yet written |
| `export(folder, item, {format, scale, frame, out, replace})` | the files written; `{id, files, folder}` |
| `tilesAdd(folder, tileset, drawing, {name, slice, tile, frame})`, `tilesList`, `tilesChange(folder, tileset, tile, {rename \| replace \| remove})` | tilesets |
| `setMake(folder, name, drawings, {scale, sizes, grounds})`, `setInspect` | sets |
| `drawingWords()` | the manual of the text form |

`shared.js` beside it has what runs in a page too: `drawingFrom(text)`, `startFrom(from, name)`, `blankDocument`,
and the pictures (`drawingThumb`, `stripOf`).

## 7. In the launcher: the producer's tools

Server `pixel`. The same engine, the same items; changes are journalled and the version before is kept.

| Tool | Does |
| --- | --- |
| `pixel_words`, `pixel_starters` | The manual; the starters, examples, canvases and palettes, or one of them as text |
| `list_pixel`, `read_pixel` | What the project has; a drawing's report with the drawing as text |
| `new_pixel`, `write_pixel` | A drawing made from text or a starter; a drawing replaced by what is written, checked first |
| `look_at_pixel` | A drawing, a tileset or a set as a picture you see, on a chosen ground |
| `add_tiles`, `change_tile`, `make_pixel_set` | Tiles into a tileset; one tile changed; a set made |
| `export_pixel`, `overwrite_pixel_export` | Files into the item's folder; the second replaces what is there and asks the person first |

## 8. Changing the app

- **What is kept.** One drawing is one item. Kinds: `pixel` (item.json is the studio's `.cfpixel.json` recipe),
  `tileset` (a `.cftiles.json`), `pixelset` (a set file listing drawings as `<id>.cfpixel.json`; the item `uses`
  them). Each has a `thumb.png`. Do not write an `item.json` by hand: go through the command line or the kit, which
  check it with the engine and redraw the picture.
- **`engine/` is the old studio, copied.** Do not edit it. `engine/README.md` lists the three changes in the copy;
  `node tools/bring-pixel-engine.mjs` makes it again. What Forge adds is beside it: `pixel.js` (the window), `shared.js`,
  `kit.mjs`, `cli.mjs`, `starters.js`, `pixel.css`.
- **The app takes nothing from another app** (its page and bar are `shared/room.css`), so a copy of Forge can hold it
  alone (`node tools/build.mjs --apps pixel`). Keep it so: a test fails if one of its own files names another app.
- **A starter is a drawing written as text** in `starters.js`, on the Homestead palette, with no warnings. Render it
  and look at it before you add it; `tests/pixel.test.mjs` checks every starter.
- **Checks.** `node --test tests/pixel.test.mjs tests/orchestrator/pixel.test.mjs` (the starters, the command line,
  the server's part, the producer's tools). `node tests/see-pixel.mjs [out-folder]` walks the window in a headless
  browser and writes pictures. After a change to `orchestrator/src`, `npx tsc -p orchestrator`.
- A new command goes in `kit.mjs` (the work), `cli.mjs` (the command and its line in `PIXEL_COMMANDS`, which
  `forge guide` prints), and, if the producer should have it, `orchestrator/src/project.ts` and `tools.ts`. Then this
  file and `README.md`.
