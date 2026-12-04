# The Pixel app's engine

The old Character Forge's Pixel Art studio, as it was:

- `src/pixel-studio/`: pixels, recipes, the text form and its drawing steps, fonts, tilesets, sets, nine-patch, the
  PNG and GIF writers, every export, the report, its own command line (`cli.mjs`) and MCP server (`mcp.mjs`).
  `AGENTS.md` is its manual for AI agents.
- `app/pixel-studio/`: the editor (`workspace.js`) with its canvas (`view.js`), its Tiles, Effects, Nine-patch and Sets
  panels, and its stylesheet.
- `docs/PIXEL.md`: the old guide for people, including the editor's keys.

It is copied by `node tools/bring-pixel-engine.mjs` from `src/pixel-studio` and `app/pixel-studio` beside this folder.
Run that again when the old studio has changed; it stops if a place it changes is no longer where it was. Copied as
they were, but for this, and nothing else:

- In the editor's files, an address that began `/src/` or `/app/` begins `/apps/pixel/engine/src/` or
  `/apps/pixel/engine/app/`.
- `app/pixel-studio/workspace.js` takes the drawing it starts with from its host (`document`, `savedFile`: the project
  keeps the drawing, not the browser), and gives its host `openSet(document, file)` to show a saved set.
- `src/pixel-studio/cli.mjs` exports the function that runs it (`runPixelCLI`), for `forge pixel file ...`.

Do not change these files for Forge. What Forge adds is beside this folder: `../pixel.js` (the window), `../shared.js`,
`../kit.mjs` and `../cli.mjs` (the project side), `../starters.js` (the starters), `../pixel.css` (the looks).
