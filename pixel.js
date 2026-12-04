// Pixel: sprites, animations, tiles and interface pieces drawn pixel by pixel. The editor is the old app's Pixel Art
// studio, kept as it was (engine/app/pixel-studio, with its engine in engine/src/pixel-studio): the drawing tools,
// layers and frames, onion skin, palettes, text and polygons, the effects (outline, shade, bevel, dither), tilesets
// and the stamp, nine-patch margins, sets with their contact sheet, and every export. This file is the window round
// it. The studio asks its host for a few things by URL (save, the saved files, export), and they are answered in the
// project:
//
//   a drawing   this item's item.json (the studio's own recipe), kept a moment after every change, with thumb.png
//   a tileset   an item of its own (kind "tileset"), so every drawing of the project can stamp from it
//   a set       an item of its own (kind "pixelset") that uses the drawings it lists
//   an export   written into the folder of the drawing, tileset or set it is of
//
// One drawing is one item. Whatever would put another drawing in the studio (New, Open, an example, a file from
// disk, a tile opened as a drawing) becomes, or opens, an item of its own; the one you had stays as it was.
import {connect, el, ago} from '/shared/forge.js';
import {APP, DRAWING, TILESET, SET, KINDS, KIND_WORDS, STARTERS, BLANKS, ALL_EXAMPLES, fileOf, itemOfFile, drawingName, drawingFrom, startFrom, blankDocument, drawingThumb, tilesetThumb, cardPNG} from '/apps/pixel/shared.js';
import * as pixelAdapter from '/apps/pixel/engine/src/pixel-studio/server-adapter.js';
import * as tileAdapter from '/apps/pixel/engine/src/pixel-studio/tiles-adapter.js';
import {validatePixelDocument, pixelJSON, documentToState, flattenFrame} from '/apps/pixel/engine/src/pixel-studio/document.js';
import {validateTileset} from '/apps/pixel/engine/src/pixel-studio/tiles.js';
import {contactSheet} from '/apps/pixel/engine/src/pixel-studio/sets.js';
import {createPixelWorkspace} from '/apps/pixel/engine/app/pixel-studio/workspace.js';
import {paintPicture} from '/apps/pixel/engine/app/pixel-studio/view.js';

const forge = connect(APP), query = new URLSearchParams(location.search), project = query.get('project'), itemId = query.get('item'), place = query.get('place') || '';
const stateOut = document.getElementById('state'), room = document.getElementById('room'), start = document.getElementById('start'), bar = document.getElementById('extra');
const status = text => (stateOut.textContent = text);
const enc = encodeURIComponent;
const link = (p, id, at = '') => `/apps/pixel/?project=${enc(p)}&item=${enc(id)}${at ? '&place=' + enc(at) : ''}`;
const png = bytes => new Blob([bytes], {type: 'image/png'});
const safeName = name => name.replace(/[^A-Za-z0-9 _.()-]+/g, '-').replace(/^[^A-Za-z0-9]+/, '').slice(0, 120) || 'export';
const title = name => { document.getElementById('name').textContent = name; document.title = `${name} · Pixel`; };

/** A new drawing in a project, kept with its picture. The item. */
async function makeDrawing(p, name, drawing) {
  const item = await forge.addItem(p, DRAWING, name), kept = validatePixelDocument({...drawing, name: drawingName(item.name)});
  await forge.write(p, item.id, 'item.json', pixelJSON(kept));
  await forge.write(p, item.id, 'thumb.png', png(await drawingThumb(kept)));
  return item;
}

/**
 * Asks what a new drawing starts as: an empty canvas by what it is for, one of the farm-style starters, or one of the
 * engine's examples. {from, name} ("blank:tile", "starter:villager", "example:axe"), or null when it is closed.
 */
function begin({heading, hint, askName = false}) {
  return new Promise(resolve => {
    const dialog = el('dialog', {class: 'px-begin', 'aria-label': heading}), note = el('span', {class: 'soft', role: 'status'});
    const name = askName ? el('input', {class: 'field', placeholder: 'Name of the drawing', maxlength: 64, 'aria-label': 'Name of the new drawing'}) : null;
    let chosen = null;
    const pick = from => { if (name && !name.value.trim()) { note.textContent = 'Give it a name first.'; name.focus(); return; } chosen = {from, name: name?.value.trim()}; dialog.close(); };
    const preview = text => { const canvas = document.createElement('canvas'); try { const state = documentToState(drawingFrom(text).document); paintPicture(canvas, flattenFrame(state, state.frames.length - 1), state.width, state.height); } catch { /* no picture: its name says what it is */ } return canvas; };
    const card = (from, label, about, text) => el('button', {class: 'px-card', title: about, onclick: () => pick(from)}, preview(text), el('b', {}, label));
    dialog.append(
      el('h2', {}, heading), el('p', {}, hint),
      ...(name ? [el('div', {class: 'px-foot'}, name)] : []),
      el('h3', {}, 'An empty canvas'),
      el('div', {class: 'px-plain'}, BLANKS.map(made => el('button', {class: 'btn', onclick: () => pick('blank:' + made.id)}, el('b', {}, made.label), el('small', {class: 'soft'}, made.note)))),
      el('h3', {}, 'Farm and village starters'),
      el('p', {}, 'Small drawings in a cosy top-down style, on the warm Homestead palette. Open one and make it yours.'),
      el('div', {class: 'px-shelf'}, Object.entries(STARTERS).map(([id, starter]) => card('starter:' + id, starter.name, starter.description, starter.text))),
      el('h3', {}, 'Examples'),
      el('div', {class: 'px-shelf'}, Object.entries(ALL_EXAMPLES).map(([id, example]) => card('example:' + id, id[0].toUpperCase() + id.slice(1), example.description, example.text))),
      el('div', {class: 'px-foot'}, note, el('span', {style: 'flex:1'}), el('button', {class: 'btn', onclick: () => dialog.close()}, askName ? 'Not now' : 'An empty 32 × 32')),
    );
    dialog.addEventListener('close', () => { dialog.remove(); resolve(chosen); });
    document.body.append(dialog);
    dialog.showModal();
    name?.focus();
  });
}

if (!project || !itemId) startPage().catch(error => start.append(el('p', {}, error.message)));
else open().catch(error => { room.hidden = true; start.hidden = false; start.append(el('h2', {}, 'Pixel'), el('p', {}, error.message), el('p', {}, el('a', {href: '/apps/pixel/'}, 'All pixel art'))); console.error(error); });

async function open() {
  const found = await forge.project(project), item = found.items.find(i => i.id === itemId);
  if (!item || !KINDS.includes(item.kind)) throw new Error(`This project has no pixel art ${itemId}.`);
  document.getElementById('back').href = '/#/p/' + enc(project) + '/i/' + enc(itemId);
  title(item.name);
  // A tileset or a set is worked on beside a drawing: the newest one of the project, or a first one made for it.
  if (item.kind !== DRAWING) {
    let beside = found.items.filter(i => i.kind === DRAWING).sort((a, b) => Date.parse(b.changed) - Date.parse(a.changed))[0];
    if (!beside) {
      const kept = item.kind === TILESET ? await forge.read(project, item.id, 'item.json') : null, tiles = kept ? validateTileset(JSON.parse(kept)) : null;
      beside = await makeDrawing(project, tiles ? `${item.name} tile` : 'Untitled sprite', blankDocument(tiles ? {width: tiles.tileWidth, height: tiles.tileHeight} : {}));
    }
    location.replace(link(project, beside.id, (item.kind === TILESET ? 'tiles:' : 'set:') + item.id));
    return;
  }

  const myFile = fileOf(item), kept = await forge.read(project, itemId, 'item.json');
  let drawing;
  if (kept) drawing = validatePixelDocument(JSON.parse(kept));
  else {
    // (a drawing nobody has started: what is it going to be?)
    const chosen = await begin({heading: `Start “${item.name}”`, hint: 'Choose what it starts as. Everything can be changed afterwards: its size, its palette, its frames.'});
    drawing = startFrom(chosen?.from || 'blank:sprite', item.name);
    await forge.write(project, itemId, 'item.json', pixelJSON(drawing));
    forge.write(project, itemId, 'thumb.png', png(await drawingThumb(drawing))).catch(() => {});
  }
  if (drawing.name !== drawingName(item.name)) drawing = validatePixelDocument({...drawing, name: drawingName(item.name)});

  // (what the studio remembers in this browser belongs to one project: an unsaved set of another is not offered here)
  try {
    if (localStorage.getItem('forge.pixel.project') !== project) { localStorage.removeItem('characterforge.pixel.set-draft.v1'); localStorage.setItem('forge.pixel.project', project); }
    const tiles = place.startsWith('tiles:') && found.items.find(i => i.id === place.slice(6) && i.kind === TILESET);
    if (tiles) localStorage.setItem('characterforge.pixel.tileset', fileOf(tiles));
  } catch { /* a convenience */ }

  const host = document.getElementById('studioView'), controlsHost = document.getElementById('studioControls');
  let workspace = null, known = found.items, timer = 0, saving = null, adopting = null;
  const refresh = async () => (known = (await forge.project(project)).items);
  const read = async file => {
    const owner = itemOfFile(known, file) || itemOfFile(await refresh(), file), text = owner ? await forge.read(project, owner.id, 'item.json') : null;
    if (!text) throw new Error('That one has nothing saved yet.');
    return JSON.parse(text);
  };
  const writeAll = async (owner, files) => { const names = []; for (const file of files) { const name = safeName(file.name); await forge.write(project, owner.id, name, new Blob([file.data])); names.push(name); } return names; };

  /** Another drawing is in the studio now: it opens as its own item, or becomes one. This item stays as it was kept. */
  function adopt(given) {
    return (adopting ||= (async () => {
      const facts = workspace.getDiagnostics(), other = itemOfFile(known, facts.savedFile) || itemOfFile(await refresh(), facts.savedFile);
      if (other?.kind === DRAWING && !facts.dirty) { location.href = link(project, other.id); return {file: facts.savedFile}; }
      const next = validatePixelDocument(given || workspace.getDocument());
      status('Keeping it as a new drawing…');
      const made = await makeDrawing(project, next.name, next);
      location.href = link(project, made.id);
      return {file: fileOf(made), path: 'the project'};
    })().catch(error => { adopting = null; status('Not kept: ' + error.message); throw error; }));
  }
  async function saveDrawing(body) {
    if (workspace && workspace.getDiagnostics().savedFile !== myFile) return adopt(body);
    const next = validatePixelDocument(body);
    await forge.write(project, itemId, 'item.json', pixelJSON(next));
    if (next.name !== drawingName(item.name)) { const renamed = await forge.updateItem(project, itemId, {name: next.name}).catch(() => null); if (renamed) { item.name = renamed.name; title(item.name); } }
    drawingThumb(next).then(bytes => forge.write(project, itemId, 'thumb.png', png(bytes))).catch(() => {});
    forge.leftAt(project, {item: itemId, app: APP, place: ''}).catch(() => {});
    return {file: myFile, path: 'the project'};
  }
  /** A set kept as an item of its own that uses its drawings; made when the project has none of that name. */
  async function saveSet(body) {
    const set = pixelAdapter.validateDocument(body), key = set.name.toLowerCase();
    await refresh();
    const uses = [...new Set(set.drawings.map(entry => itemOfFile(known, entry.file)).filter(owner => owner?.kind === DRAWING).map(owner => owner.id))];
    const owner = known.find(i => i.kind === SET && i.name.toLowerCase() === key) || await forge.addItem(project, SET, set.name, uses);
    await forge.write(project, owner.id, 'item.json', pixelAdapter.documentJSON(body));
    await forge.updateItem(project, owner.id, {uses});
    // (its picture for the launcher: the contact sheet)
    (async () => {
      const recipes = {}; for (const entry of set.drawings) recipes[entry.file] ||= await read(entry.file);
      const loaded = await pixelAdapter.loadSetDocument({...set, recipes}), sheet = contactSheet(loaded.items, loaded.set.sheet);
      await forge.write(project, owner.id, 'thumb.png', png(await cardPNG(sheet.pixels, sheet.width, sheet.height)));
    })().catch(() => {});
    await refresh();
    return {file: fileOf(owner), path: 'the project'};
  }
  async function saveTileset(body) {
    const set = validateTileset(body), file = fileOf({kind: TILESET, name: set.name});
    const owner = itemOfFile(known, file) || itemOfFile(await refresh(), file) || await forge.addItem(project, TILESET, set.name);
    await forge.write(project, owner.id, 'item.json', tileAdapter.documentJSON(set));
    tilesetThumb(set).then(bytes => forge.write(project, owner.id, 'thumb.png', png(bytes))).catch(() => {});
    await refresh();
    return {file, path: 'the project'};
  }

  // What the studio asks of its host.
  async function request(url, body) {
    if (url === '/api/pixel/save') return pixelAdapter.isSetDocument(body) ? saveSet(body) : saveDrawing(body);
    if (url === '/api/pixel/files') return {files: (await refresh()).filter(i => i.kind === DRAWING || i.kind === SET).map(i => ({file: fileOf(i), name: i.name, modified: i.changed}))};
    if (url.startsWith('/api/pixel/files/')) return {document: pixelAdapter.validateDocument(await read(decodeURIComponent(url.slice('/api/pixel/files/'.length))))};
    if (url === '/api/pixel/export') {
      const isSet = pixelAdapter.isSetDocument(body.document), files = await pixelAdapter.exportFiles(body.document, {format: body.format});
      let owner = item;
      if (isSet) { const {recipes, ...set} = body.document, key = String(set.name).toLowerCase(), find = () => known.find(i => i.kind === SET && i.name.toLowerCase() === key); owner = find() || (await saveSet(set), find()); }
      const names = await writeAll(owner, files);
      return {files: names, folder: `${owner.path} in the project`};
    }
    if (url === '/api/tiles/files') return {files: (await refresh()).filter(i => i.kind === TILESET).map(i => ({file: fileOf(i), name: i.name, modified: i.changed}))};
    if (url.startsWith('/api/tiles/files/')) return {document: validateTileset(await read(decodeURIComponent(url.slice('/api/tiles/files/'.length))))};
    if (url === '/api/tiles/save') return saveTileset(body);
    if (url === '/api/tiles/export') {
      const set = validateTileset(body.document), file = fileOf({kind: TILESET, name: set.name}), owner = itemOfFile(known, file) || (await saveTileset(set), itemOfFile(known, file));
      return {files: await writeAll(owner, await tileAdapter.exportFiles(set, {format: body.format})), folder: `${owner.path} in the project`};
    }
    throw new Error('That is not something Forge does yet.');
  }

  // Kept a moment after every change, by the studio's own Save (so it knows it is saved): not while a piece is being
  // moved, words are being typed or an effect is being tried, which saving would set down.
  function later() {
    clearTimeout(timer);
    timer = setTimeout(() => {
      const facts = workspace.getDiagnostics();
      if (!facts.dirty || facts.savedFile !== myFile) return;
      if (saving || facts.floating || facts.pending) return later();
      saving = workspace.save().catch(error => status('Not saved: ' + error.message)).finally(() => (saving = null));
    }, 1200);
  }

  room.hidden = false;
  workspace = await createPixelWorkspace({
    host, controlsHost, request,
    document: drawing, savedFile: myFile,
    recovery: false, // (the project keeps it, not the browser)
    toast: (text, error) => status(error ? 'Not done: ' + text : text),
    onStatus: now => {
      if (!workspace || adopting) return;
      if (workspace.getDiagnostics().savedFile !== myFile) { adopt().catch(() => {}); return; }
      if (now.dirty) { status('Changed…'); later(); } else status('Saved');
    },
  });
  workspace.setActive(true);
  window.forgeStudio = workspace; // (for checks)
  status('Saved');
  addEventListener('forge:theme', () => workspace.setActive(true)); // (the canvas takes its backdrop from the look)

  // Opened from a tileset or a set: that one is shown.
  if (place.startsWith('tiles:')) workspace.tilesReady().then(() => controlsHost.querySelector('[data-ui="tiles"]')?.scrollIntoView({block: 'start'}));
  if (place.startsWith('set:')) { const set = found.items.find(i => i.id === place.slice(4) && i.kind === SET), text = set && await forge.read(project, set.id, 'item.json'); if (text) workspace.openSet(JSON.parse(text), fileOf(set)); }

  bar.append(el('button', {class: 'btn', title: 'Another drawing in this project: an empty canvas, a farm-style starter or an example', onclick: async () => {
    const chosen = await begin({heading: 'A new drawing', hint: 'It is kept in this project beside the one you have open.', askName: true});
    if (!chosen) return;
    try { if (workspace.getDiagnostics().dirty) await workspace.save(); const made = await makeDrawing(project, chosen.name, startFrom(chosen.from, chosen.name)); location.href = link(project, made.id); }
    catch (error) { status('Not made: ' + error.message); }
  }}, 'New drawing'));
  addEventListener('pagehide', () => { try { const facts = workspace.getDiagnostics(); if (facts.dirty && facts.savedFile === myFile && !saving) workspace.save().catch(() => {}); } catch { /* going */ } forge.leaving(project, {item: itemId, app: APP, place: ''}); });
}

/** No drawing asked for: every project's pixel art, a new drawing in any project, and what the old app saved. */
async function startPage() {
  start.hidden = false;
  const list = el('div', {}, el('p', {class: 'soft'}, 'Looking…'));
  start.append(el('h2', {}, 'Pixel'), el('p', {class: 'lede'}, 'Sprites, animations, tiles and interface pieces drawn pixel by pixel, with tilesets to stamp from and sets to export as one. Open a drawing, or start one in a project.'), list);
  const {projects} = await forge.projects().then(found => (Array.isArray(found) ? {projects: found} : found)), usable = projects.filter(p => !p.error);
  list.textContent = '';
  if (!usable.length) list.append(el('p', {class: 'soft'}, 'There are no projects yet. Make one in Forge first.'));
  const options = () => [
    el('optgroup', {label: 'An empty canvas'}, BLANKS.map(made => el('option', {value: 'blank:' + made.id, selected: made.id === 'sprite'}, `${made.label} (${made.width} × ${made.height})`))),
    el('optgroup', {label: 'Farm and village starters'}, Object.entries(STARTERS).map(([id, starter]) => el('option', {value: 'starter:' + id}, starter.name))),
    el('optgroup', {label: 'Examples'}, Object.keys(ALL_EXAMPLES).map(id => el('option', {value: 'example:' + id}, id[0].toUpperCase() + id.slice(1)))),
  ];
  for (const p of usable) {
    const view = await forge.project(p.folder), mine = view.items.filter(i => KINDS.includes(i.kind)).sort((a, b) => Date.parse(b.changed) - Date.parse(a.changed));
    const name = el('input', {class: 'field', placeholder: 'Name of a new drawing', 'aria-label': `Name of a new drawing in ${view.name}`, maxlength: 64}), from = el('select', {class: 'field', 'aria-label': 'What it starts as'}, options()), note = el('span', {class: 'soft', role: 'status'});
    const make = async () => {
      const label = name.value.trim(); if (!label) return name.focus();
      try { location.href = link(p.folder, (await makeDrawing(p.folder, label, startFrom(from.value, label))).id); } catch (error) { note.textContent = error.message; }
    };
    name.addEventListener('keydown', event => event.key === 'Enter' && make());
    list.append(el('section', {}, el('h3', {}, view.name),
      mine.length ? el('div', {class: 'px-shelf'}, mine.map(i => el('a', {class: 'px-card', href: link(p.folder, i.id)}, el('img', {src: forge.thumbUrl(p.folder, i.id, i.changed), alt: '', loading: 'lazy'}), el('b', {}, i.name), el('small', {}, `${KIND_WORDS[i.kind]} · ${ago(i.changed)}`))))
        : el('p', {class: 'soft'}, 'No pixel art yet.'),
      el('div', {class: 'px-new'}, name, from, el('button', {class: 'btn hot', onclick: make}, 'New drawing')), note));
  }
  // What the old Character Forge saved, to bring into a project (read there, never changed).
  const old = async studio => fetch(`/api/old-saves/${studio}`).then(r => (r.ok ? r.json() : {files: []})).then(found => found.files || []).catch(() => []);
  const [drawings, tilesets] = await Promise.all([old('pixel'), old('tiles')]);
  if (usable.length && (drawings.length || tilesets.length)) {
    const into = el('select', {class: 'field', 'aria-label': 'The project to bring it into'}, usable.map(p => el('option', {value: p.folder}, p.name))), note = el('span', {class: 'soft', role: 'status'});
    const bring = (studio, file) => async () => {
      try {
        const value = await fetch(`/api/old-saves/${studio}/${enc(file.file)}`).then(r => r.json());
        if (studio === 'tiles') { const set = validateTileset(value), owner = await forge.addItem(into.value, TILESET, set.name); await forge.write(into.value, owner.id, 'item.json', tileAdapter.documentJSON(set)); await forge.write(into.value, owner.id, 'thumb.png', png(await tilesetThumb(set))); location.href = link(into.value, owner.id); return; }
        if (pixelAdapter.isSetDocument(value)) throw new Error('That is a set: bring in its drawings, then make the set again under Sets.');
        const drawing = validatePixelDocument(value);
        location.href = link(into.value, (await makeDrawing(into.value, drawing.name, drawing)).id);
      } catch (error) { note.textContent = `${file.name}: ${error.message}`; }
    };
    const row = (studio, file) => el('button', {class: 'btn', onclick: bring(studio, file)}, `${file.name} · ${studio === 'tiles' ? 'tileset' : 'drawing'} · ${ago(file.modified)}`);
    list.append(el('section', {}, el('h3', {}, 'From the old Character Forge'), el('p', {class: 'soft'}, 'Drawings and tilesets it saved. One you click is copied into the project chosen here; the old file stays as it is.'),
      el('div', {class: 'px-new'}, into), el('div', {class: 'px-new', style: 'margin-top:10px;max-width:none'}, drawings.map(file => row('pixel', file)), tilesets.map(file => row('tiles', file))), note));
  }
}
