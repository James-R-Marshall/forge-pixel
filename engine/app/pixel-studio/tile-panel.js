// The Tiles panel of the Pixel Art studio: tilesets saved on their own, so a tile drawn today can be stamped into
// another drawing later or exported as one atlas for a game engine. Every change is written straight away;
// there is no separate Save for tiles.
import {TILESET_EXTENSION, TILE_LIMITS, newTileset, validateTileset, tilesetJSON, addTile, removeTile, updateTile, moveTile, tilePixels, sliceTiles} from '/apps/pixel/engine/src/pixel-studio/tiles.js';
import {exportFiles, TILE_EXPORT_TARGETS} from '/apps/pixel/engine/src/pixel-studio/tiles-adapter.js';
import {extract, isEmpty} from '/apps/pixel/engine/src/pixel-studio/pixels.js';
import {slugFor} from '/apps/pixel/engine/src/pixel-studio/document.js';
import {paintPicture} from './view.js';

const LOCAL_KEY = 'characterforge.pixel.tilesets.v1', LAST_KEY = 'characterforge.pixel.tileset';
const escapeHTML = value => String(value).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));

export function createTilePanel({host, request, message, showDialog, closeDialog, dialogHead, download, uid, picture, info, setStamp, openDrawing, setGrid}) {
  const abort = new AbortController(), signal = abort.signal;
  // Where tilesets live: the app's own save folder through the local server, or this browser when there is none.
  const readLocal = () => { try { return JSON.parse(localStorage.getItem(LOCAL_KEY) || '{}'); } catch { return {}; } };
  const store = request ? {
    list: async () => (await request('/api/tiles/files')).files,
    load: async file => (await request('/api/tiles/files/' + encodeURIComponent(file))).document,
    save: tileset => request('/api/tiles/save', tileset),
    export: (tileset, format) => request('/api/tiles/export', {document: tileset, format})
  } : {
    list: async () => Object.entries(readLocal()).map(([file, set]) => ({file, name: set.name})),
    load: async file => readLocal()[file],
    save: async tileset => { const all = readLocal(), file = slugFor(tileset.name) + TILESET_EXTENSION; all[file] = JSON.parse(tilesetJSON(tileset)); localStorage.setItem(LOCAL_KEY, JSON.stringify(all)); return {file}; },
    export: async (tileset, format) => ({files: (await exportFiles(tileset, {format})).map(file => download(file.data, file.name, typeof file.data === 'string' ? 'text/plain' : 'application/octet-stream')), folder: 'your downloads folder'})
  };
  let sets = [], tileset = null, selected = null, queue = Promise.resolve(), exportTarget = 'png', loadError = '';
  const pictures = new Map();

  host.innerHTML = `<div class="px-section-title"><span>TILES</span><button data-tile="new-set" title="Start another tileset">New tileset</button></div>
    <div class="px-row px-tileset-row"><select data-tile-field="set" aria-label="Tileset"></select><span data-tile-ui="size"></span><button data-tile="match-grid" title="Set the drawing's grid to this tile size" hidden>Match grid</button></div>
    <div class="px-tile-grid" data-tile-ui="grid" role="listbox" aria-label="Tiles in this tileset"></div>
    <p class="px-hint" data-tile-ui="note"></p>
    <div class="px-row"><button data-tile="save" class="px-primary" title="Save the canvas, or the selected area, as a tile to use later">Save as tile</button><button data-tile="slice" title="Cut the whole canvas into tiles along the tile size">Slice canvas into tiles</button></div>
    <div class="px-tile-detail" data-tile-ui="detail" hidden><canvas data-tile-ui="repeat" aria-label="The tile repeated three by three"></canvas>
      <div><input data-tile-field="name" maxlength="48" spellcheck="false" autocomplete="off" aria-label="Tile name">
      <div class="px-row"><button data-tile="stamp" class="px-primary" title="Place this tile in the drawing (T)">Stamp</button><button data-tile="edit" title="Open this tile as a drawing to change it">Open as drawing</button><button data-tile="replace" title="Put the canvas, or the selected area, in place of this tile">Replace</button></div>
      <div class="px-row"><button data-tile="earlier" title="Move this tile earlier" aria-label="Move tile earlier">&larr;</button><button data-tile="later" title="Move this tile later" aria-label="Move tile later">&rarr;</button><button data-tile="remove">Remove</button></div></div></div>
    <div class="px-row"><button data-tile="export">Export tileset</button></div>`;
  const part = name => host.querySelector(`[data-tile-ui="${name}"]`), control = name => host.querySelector(`[data-tile-field="${name}"]`), button = name => host.querySelector(`[data-tile="${name}"]`);
  const tile = () => tileset?.tiles.find(item => item.id === selected) ?? null;
  const stampOf = item => ({name: item.name, width: tileset.tileWidth, height: tileset.tileHeight, pixels: tilePixels(tileset, item)});

  function render() {
    const select = control('set');
    select.replaceChildren(...(sets.length ? sets : [{file: '', name: 'No tileset yet'}]).map(item => { const option = document.createElement('option'); option.value = item.file; option.textContent = item.name; return option; }));
    select.value = tileset ? slugFor(tileset.name) + TILESET_EXTENSION : ''; select.disabled = !sets.length;
    part('size').textContent = tileset ? tileset.tileWidth + ' × ' + tileset.tileHeight + ' px · ' + tileset.tiles.length + (tileset.tiles.length === 1 ? ' tile' : ' tiles') : '';
    const grid = part('grid'), keep = new Set();
    grid.replaceChildren(...(tileset?.tiles ?? []).map(item => {
      const entry = document.createElement('button');
      entry.className = 'px-tile'; entry.dataset.tileId = item.id; entry.setAttribute('role', 'option'); entry.setAttribute('aria-selected', item.id === selected); entry.title = item.name; entry.setAttribute('aria-label', item.name);
      let cached = pictures.get(item.id);
      if (!cached || cached.pixels !== item.pixels) { cached = {pixels: item.pixels, canvas: paintPicture(document.createElement('canvas'), tilePixels(tileset, item), tileset.tileWidth, tileset.tileHeight)}; pictures.set(item.id, cached); }
      keep.add(item.id); entry.append(cached.canvas);
      return entry;
    }));
    for (const id of [...pictures.keys()]) if (!keep.has(id)) pictures.delete(id);
    part('note').textContent = loadError || (!tileset ? 'Draw a tile, then choose Save as tile. Tiles are kept in a tileset you can reuse in any drawing.' : tileset.tiles.length ? '' : 'This tileset is empty. Draw a ' + tileset.tileWidth + ' × ' + tileset.tileHeight + ' tile and choose Save as tile.');
    part('note').hidden = !part('note').textContent;
    const current = tile(), detail = part('detail');
    detail.hidden = !current;
    if (current) {
      const repeat = part('repeat'), pixels = tilePixels(tileset, current), image = new ImageData(new Uint8ClampedArray(pixels), tileset.tileWidth, tileset.tileHeight), paint = repeat.getContext('2d');
      repeat.width = tileset.tileWidth * 3; repeat.height = tileset.tileHeight * 3;
      for (let y = 0; y < 3; y++) for (let x = 0; x < 3; x++) paint.putImageData(image, x * tileset.tileWidth, y * tileset.tileHeight);
      if (document.activeElement !== control('name')) control('name').value = current.name;
      const index = tileset.tiles.indexOf(current);
      button('earlier').disabled = index === 0; button('later').disabled = index === tileset.tiles.length - 1;
    }
    button('slice').disabled = !tileset; button('export').disabled = !tileset?.tiles.length;
    const size = info();
    button('match-grid').hidden = !tileset || (size.grid.width === tileset.tileWidth && size.grid.height === tileset.tileHeight) || tileset.tileWidth > size.width || tileset.tileHeight > size.height;
  }
  /** Runs one storage step after the ones before it, so quick edits are written in order. */
  function enqueue(step) { queue = queue.then(step).catch(error => { message(error.message, true); }); return queue; }
  function persist(next, note) {
    tileset = validateTileset(next);
    if (selected && !tile()) selected = null;
    setStamp(tile() ? stampOf(tile()) : null);
    render();
    const snapshot = tileset;
    return enqueue(async () => { await store.save(snapshot); if (note) message(note); });
  }
  /** Selecting a tile makes it the one the Stamp tool places; `activate` also switches to that tool. */
  function choose(id, activate = false) {
    selected = id; render();
    const current = tile();
    if (current) setStamp(stampOf(current), activate);
  }
  async function loadSet(file) {
    try {
      tileset = validateTileset(await store.load(file)); selected = null; loadError = ''; setStamp(null);
      try { localStorage.setItem(LAST_KEY, file); } catch { /* remembering the last tileset is a convenience */ }
    } catch (error) { loadError = 'This tileset could not be opened: ' + error.message; }
    render();
  }
  async function refreshSets() { sets = (await store.list()).map(item => ({file: item.file, name: item.name})).sort((a, b) => a.name.localeCompare(b.name)); }
  enqueue(async () => {
    await refreshSets();
    let last = '';
    try { last = localStorage.getItem(LAST_KEY) || ''; } catch { /* no remembered tileset */ }
    const first = sets.find(item => item.file === last) || sets[0];
    if (first) await loadSet(first.file); else render();
  });

  /** The tile-size piece of the drawing a tile is saved from: the selection if there is one, else the canvas. */
  function pieceFrom(source) {
    const {tileWidth: tw, tileHeight: th} = tileset, area = source.selection;
    if (area) {
      if (area.width !== tw || area.height !== th) throw new Error(`"${tileset.name}" holds ${tw} × ${th} tiles and the selection is ${area.width} × ${area.height}. Select exactly one tile: with Select, double-click takes one grid cell.`);
      return extract(source.pixels, source.width, source.height, area.x, area.y, tw, th);
    }
    if (source.width !== tw || source.height !== th) throw new Error(`"${tileset.name}" holds ${tw} × ${th} tiles and the canvas is ${source.width} × ${source.height}. Select one ${tw} × ${th} area, slice the canvas, or start a new tileset for this size.`);
    return source.pixels;
  }
  function openNewSet(then) {
    const source = picture(), area = source.selection, smaller = source.grid.width < source.width || source.grid.height < source.height;
    const width = area ? area.width : smaller ? source.grid.width : source.width, height = area ? area.height : smaller ? source.grid.height : source.height;
    showDialog(dialogHead('NEW TILESET', 'Start a tileset.', 'A tileset keeps tiles of one size together. It is saved on its own, so every drawing can use it.') +
      `<label class="px-dialog-field">Name <input data-set="name" maxlength="64" value="${sets.length ? 'Tileset ' + (sets.length + 1) : 'My tiles'}" spellcheck="false" autofocus></label>
       <div class="px-dialog-row"><label class="px-dialog-field">Tile width <input data-set="width" type="number" min="1" max="${TILE_LIMITS.size}" value="${width}"></label><label class="px-dialog-field">Tile height <input data-set="height" type="number" min="1" max="${TILE_LIMITS.size}" value="${height}"></label></div>
       <div class="px-dialog-actions"><span data-ui="dialog-note"></span><button data-dialog="create-set" class="px-primary">Create tileset</button></div>`,
      {'create-set': async target => {
        const form = target.closest('dialog'), read = name => form.querySelector(`[data-set="${name}"]`).value, note = form.querySelector('[data-ui="dialog-note"]');
        try {
          const created = newTileset({name: read('name').trim(), tileWidth: Number(read('width')), tileHeight: Number(read('height'))}), file = slugFor(created.name) + TILESET_EXTENSION;
          if (sets.some(item => item.file === file)) throw new Error('A tileset with that name already exists. Choose another name.');
          await store.save(created);
          sets = [...sets, {file, name: created.name}].sort((a, b) => a.name.localeCompare(b.name));
          tileset = created; selected = null; loadError = ''; setStamp(null);
          try { localStorage.setItem(LAST_KEY, file); } catch { /* remembering the last tileset is a convenience */ }
          closeDialog(); render(); message('Started the tileset "' + created.name + '".');
          then?.();
        } catch (error) { note.textContent = error.message; }
      }});
  }
  function saveTile() {
    if (!tileset) { openNewSet(saveTile); return; }
    try {
      const source = picture(), piece = pieceFrom(source);
      if (isEmpty(piece)) throw new Error('There is nothing drawn there to save as a tile.');
      const name = !source.selection && source.name && source.name !== 'Untitled sprite' ? source.name.slice(0, 48) : undefined, next = addTile(tileset, piece, name), added = next.tiles.at(-1);
      selected = added.id;
      persist(next, 'Saved "' + added.name + '" to ' + tileset.name + '.');
    } catch (error) { message(error.message, true); }
  }
  function sliceCanvas() {
    try {
      const source = picture(), {tileWidth: tw, tileHeight: th} = tileset;
      if (source.width < tw || source.height < th) throw new Error(`The canvas is smaller than one ${tw} × ${th} tile.`);
      const pieces = sliceTiles(source.pixels, source.width, source.height, tw, th);
      if (!pieces.length) throw new Error('There is nothing drawn to slice into tiles.');
      if (tileset.tiles.length + pieces.length > TILE_LIMITS.tiles) throw new Error('That is ' + pieces.length + ' tiles, more than this tileset has room for.');
      const base = source.name && source.name !== 'Untitled sprite' ? source.name.slice(0, 40) : 'Tile';
      let next = tileset;
      pieces.forEach((piece, index) => { next = addTile(next, piece.pixels, base + ' ' + (index + 1)); });
      persist(next, 'Added ' + pieces.length + (pieces.length === 1 ? ' tile' : ' tiles') + ' to ' + tileset.name + '. Empty squares were skipped.');
    } catch (error) { message(error.message, true); }
  }
  function openExport() {
    showDialog(dialogHead('EXPORT TILESET', 'Take the tiles to your game.', `${escapeHTML(tileset.name)}: ${tileset.tiles.length} tiles of ${tileset.tileWidth} × ${tileset.tileHeight} pixels on one picture.`) +
      `<div class="px-options">${[...Object.entries(TILE_EXPORT_TARGETS), ['all', {label: 'Both', files: 'all of the above', description: 'The atlas with its list and the Godot resource.'}]].map(([id, item]) => `<label><input type="radio" name="${uid}-tiles-export" value="${id}" ${id === exportTarget ? 'checked' : ''}><span><strong>${item.label} <em>${item.files}</em></strong><small>${item.description}</small></span></label>`).join('')}</div>
       <div class="px-dialog-row"><label class="px-dialog-field">Columns <input data-set="columns" type="number" min="0" max="${TILE_LIMITS.columns}" value="${tileset.columns}" title="0 makes the picture roughly square"></label></div>
       <div class="px-dialog-actions"><span data-ui="dialog-note"></span><button data-dialog="write-tiles" class="px-primary">${request ? 'Export to project folder' : 'Download files'}</button></div>`,
      {'write-tiles': async target => {
        const form = target.closest('dialog'), note = form.querySelector('[data-ui="dialog-note"]'), columns = Number(form.querySelector('[data-set="columns"]').value);
        exportTarget = form.querySelector(`input[name="${uid}-tiles-export"]:checked`).value; target.disabled = true;
        try {
          if (!Number.isInteger(columns) || columns < 0 || columns > TILE_LIMITS.columns) throw new Error('Columns is a whole number from 0 to ' + TILE_LIMITS.columns + '.');
          if (columns !== tileset.columns) await persist({...tileset, columns});
          const result = await store.export(tileset, exportTarget);
          note.textContent = 'Exported ' + result.files.join(', ') + ' to ' + result.folder + '.'; note.dataset.state = 'ok';
          message('Exported the tileset.');
        } catch (error) { note.textContent = error.message; note.dataset.state = 'error'; }
        finally { target.disabled = false; }
      }});
  }
  const actions = {
    'new-set': () => openNewSet(), save: saveTile, slice: sliceCanvas, export: openExport,
    'match-grid': () => { setGrid(tileset.tileWidth, tileset.tileHeight); render(); },
    stamp: () => choose(selected, true),
    edit: () => { const current = tile(); openDrawing({name: current.name, width: tileset.tileWidth, height: tileset.tileHeight, pixels: tilePixels(tileset, current)}); },
    replace: () => { try { const piece = pieceFrom(picture()), current = tile(); persist(updateTile(tileset, current.id, {pixels: piece}), 'Replaced "' + current.name + '".'); } catch (error) { message(error.message, true); } },
    earlier: () => persist(moveTile(tileset, selected, tileset.tiles.findIndex(item => item.id === selected) - 1)),
    later: () => persist(moveTile(tileset, selected, tileset.tiles.findIndex(item => item.id === selected) + 1)),
    remove: () => {
      const current = tile();
      showDialog(dialogHead('REMOVE TILE', 'Remove this tile?', `"${escapeHTML(current.name)}" is taken out of the tileset "${escapeHTML(tileset.name)}". This cannot be undone. Drawings it was stamped into keep their pixels.`) +
        '<div class="px-dialog-actions"><button data-dialog="keep" autofocus>Keep it</button><button data-dialog="remove-tile" class="px-danger">Remove tile</button></div>',
        {keep: closeDialog, 'remove-tile': () => { closeDialog(); persist(removeTile(tileset, current.id), 'Removed "' + current.name + '".'); }});
    }
  };
  host.addEventListener('click', event => {
    const target = event.target.closest('button');
    if (!target) return;
    if (target.dataset.tileId) { choose(target.dataset.tileId); return; }
    if (target.dataset.tile) actions[target.dataset.tile]?.();
  }, {signal});
  host.addEventListener('dblclick', event => { const target = event.target.closest('[data-tile-id]'); if (target) choose(target.dataset.tileId, true); }, {signal});
  host.addEventListener('change', event => {
    const name = event.target.dataset.tileField;
    if (name === 'set' && event.target.value) enqueue(() => loadSet(event.target.value));
    else if (name === 'name') { const current = tile(), text = event.target.value.trim().slice(0, 48); if (current && text && text !== current.name) persist(updateTile(tileset, current.id, {name: text}), 'Renamed the tile.'); else render(); }
  }, {signal});

  return {
    refresh: render,
    ready: () => queue,
    diagnostics: () => ({sets: sets.map(item => item.name), name: tileset?.name ?? null, tileWidth: tileset?.tileWidth ?? 0, tileHeight: tileset?.tileHeight ?? 0, tiles: (tileset?.tiles ?? []).map(item => item.name), selected: tile()?.name ?? null, error: loadError}),
    dispose() { abort.abort(); }
  };
}
