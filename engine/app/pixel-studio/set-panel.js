// The Sets panel of the Pixel Art studio: saved drawings handled as one unit, such as the icons and interface
// pieces of a game. A set gives a PNG for each drawing, one atlas with a list of the rectangles, Godot resources,
// larger sizes with clean edges, and a contact sheet that shows the drawings side by side on several grounds.
// A set is saved in the project like a drawing, as a file that lists drawings saved beside it; the command line's
// `set` reads the same file. Every picture, the atlas, the sheet and the report come from the studio's own code
// (src/pixel-studio/sets.js, set-export.js), the same the command line uses.
import {SET_FORMAT, SET_VERSION, SET_LIMITS, GROUNDS, validatePixelSet, contactSheet} from '/apps/pixel/engine/src/pixel-studio/sets.js';
import {describeSet} from '/apps/pixel/engine/src/pixel-studio/set-export.js';
import {exportFiles, loadSetDocument, EXPORT_PART} from '/apps/pixel/engine/src/pixel-studio/server-adapter.js';
import {documentToState, flattenFrame, slugFor, PIXEL_EXTENSION} from '/apps/pixel/engine/src/pixel-studio/document.js';
import {parseColor, colorHex} from '/apps/pixel/engine/src/pixel-studio/pixels.js';
import {paintPicture} from './view.js';

const escapeHTML = value => String(value).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const TARGETS = {all: 'Everything', png: 'A PNG for each drawing', atlas: 'The atlas and its list', godot: 'For Godot 4: pictures, atlas and resources'};
const NAMED_GROUNDS = ['dark', 'bright', 'mid', 'checker'];
const stemOf = file => file.replace(/(\.cfpixel)?\.[^.]+$/i, '');
const DRAFT_KEY = 'characterforge.pixel.set-draft.v1';
const emptySet = () => ({name: 'Icons', drawings: [], scale: 1, atlas: {columns: 0, padding: 0}, sheet: {scale: 0, grounds: ['dark', 'bright', 'mid']}, sizes: [], enlarge: 'clean'});

/**
 * `library()` resolves to the saved files of the project: [{file, name, document, set}], `set` true for a set.
 * `dialog()` is the studio's one dialog element; `showDialog`, `closeDialog` and `dialogHead` are the workspace's.
 */
export function createSetPanel({host, request, message, showDialog, closeDialog, dialogHead, dialog, download, library}) {
  const abort = new AbortController(), signal = abort.signal;
  let editing = null, files = [], run = 0, target = 'all', last = null, busy = Promise.resolve(), changed = false, draft = null;
  // A set that was changed and closed without Save set is kept as a draft, also across a restart, so closing the dialog loses nothing.
  try { const kept = JSON.parse(localStorage.getItem(DRAFT_KEY) || 'null'); if (kept && typeof kept.name === 'string' && Array.isArray(kept.drawings) && kept.drawings.every(entry => entry && typeof entry.file === 'string' && typeof entry.name === 'string' && Number.isInteger(entry.frame)) && kept.atlas && kept.sheet && Array.isArray(kept.sheet.grounds) && Array.isArray(kept.sizes)) draft = kept; } catch { /* no draft */ }
  const keepDraft = set => { draft = set; try { if (set) localStorage.setItem(DRAFT_KEY, JSON.stringify(set)); else localStorage.removeItem(DRAFT_KEY); } catch { /* the draft then lasts until the tab closes */ } renderSection(); };
  host.innerHTML = `<div class="px-section-title"><span>SETS</span><button data-pset="new" title="Put saved drawings together as a set">New set</button></div>
    <p class="px-hint">${request ? 'Saved drawings that belong together, such as the icons of a game: one PNG each, one atlas, and a sheet that shows them side by side on a dark, a bright and a mid ground.' : 'A set lists saved drawings, so it needs the project\'s save folder: open the studio inside CharacterForge.'}</p>
    <div class="px-row"><button data-pset="open" title="Open a set saved in this project">Open a set…</button><button data-pset="draft" title="The set you changed and closed without saving it" hidden></button></div>`;
  for (const button of host.querySelectorAll('button')) button.disabled = !request;
  function renderSection() { const button = host.querySelector('[data-pset="draft"]'); button.hidden = !draft; button.textContent = draft ? 'Go on with the unsaved set "' + draft.name + '"' : ''; }
  renderSection();

  const part = name => dialog().querySelector(`[data-pset-ui="${name}"]`);
  const drawingOf = file => files.find(item => item.file === file && !item.set) ?? null;
  const thumbnail = document => { const state = documentToState(document); return paintPicture(window.document.createElement('canvas'), flattenFrame(state, 0), state.width, state.height); };

  /** The set as it is sent for a preview or an export: the set file with the recipes of its drawings. */
  function bundle() {
    if (!editing.drawings.length) throw new Error('This set is empty. Click a drawing under Saved drawings to add it.');
    const recipes = {};
    for (const entry of editing.drawings) {
      const saved = drawingOf(entry.file);
      if (!saved) throw new Error('"' + entry.file + '" is not among the saved drawings any more. Take it out of the set.');
      recipes[entry.file] = saved.document;
    }
    return {format: SET_FORMAT, version: SET_VERSION, name: editing.name, drawings: editing.drawings.map(entry => ({file: entry.file, name: entry.name, frame: entry.frame, ...(entry.ninepatch ? {ninepatch: entry.ninepatch} : {}), ...(entry.stretch ? {stretch: entry.stretch} : {})})),
      scale: editing.scale, atlas: {...editing.atlas}, sheet: {scale: editing.sheet.scale, grounds: [...editing.sheet.grounds]}, sizes: [...editing.sizes], enlarge: editing.enlarge, ...(editing.comment ? {comment: editing.comment} : {}), recipes};
  }
  function renderList() {
    const list = part('list');
    list.replaceChildren(...editing.drawings.map((entry, index) => {
      const saved = drawingOf(entry.file), row = window.document.createElement('div');
      row.className = 'px-set-entry'; row.dataset.index = index;
      const picture = window.document.createElement('span'); picture.className = 'px-set-thumb';
      const name = window.document.createElement('input'), facts = window.document.createElement('small');
      name.dataset.psetEntry = 'name'; name.value = entry.name; name.maxLength = 64; name.spellcheck = false; name.setAttribute('aria-label', 'Picture name, as the PNG is called'); name.title = 'The name of the PNG this drawing becomes';
      row.append(picture, name);
      if (saved) {
        const state = documentToState(saved.document);
        picture.append(paintPicture(window.document.createElement('canvas'), flattenFrame(state, Math.min(state.frames.length, entry.frame) - 1), state.width, state.height));
        if (state.frames.length > 1) {
          const frame = window.document.createElement('select');
          frame.dataset.psetEntry = 'frame'; frame.setAttribute('aria-label', 'Which frame of the drawing'); frame.title = 'Which frame of ' + saved.name;
          for (let n = 1; n <= state.frames.length; n++) { const option = window.document.createElement('option'); option.value = n; option.textContent = 'frame ' + n; frame.append(option); }
          frame.value = entry.frame; row.append(frame);
        }
        facts.textContent = state.width + ' × ' + state.height + (entry.ninepatch || state.ninePatch ? ' · nine-patch' : '');
      } else facts.textContent = 'not saved any more';
      row.append(facts);
      for (const [action, label, title, off] of [['set-up', '↑', 'Earlier in the set', index === 0], ['set-down', '↓', 'Later in the set', index === editing.drawings.length - 1], ['set-remove', '×', 'Take it out of the set', false]]) {
        const button = window.document.createElement('button');
        button.dataset.dialog = action; button.textContent = label; button.title = title; button.setAttribute('aria-label', title); button.disabled = off; row.append(button);
      }
      return row;
    }));
    part('count').textContent = editing.drawings.length + (editing.drawings.length === 1 ? ' picture' : ' pictures');
    const drawings = files.filter(item => !item.set), shelf = part('library');
    if (!drawings.length) { shelf.textContent = 'No saved drawings yet. Save a drawing (Ctrl S) and it appears here.'; return; }
    shelf.replaceChildren(...drawings.map(item => {
      const button = window.document.createElement('button'), label = window.document.createElement('span'), count = editing.drawings.filter(entry => entry.file === item.file).length;
      button.className = 'px-set-tile'; button.dataset.dialog = 'set-add'; button.dataset.file = item.file; button.title = 'Add "' + item.name + '" to the set'; button.setAttribute('aria-pressed', count > 0);
      label.textContent = item.name;
      button.append(thumbnail(item.document), label);
      return button;
    }));
  }
  /** Works the set out as an export would and shows the contact sheet and what the report says. */
  function preview() { busy = work(); return busy; }
  async function work() {
    const token = ++run, surface = part('sheet'), report = part('report'), note = part('sheet-note');
    const say = (lines, state) => { report.replaceChildren(...lines.map(text => { const item = window.document.createElement('li'); item.textContent = text; return item; })); report.dataset.state = state; };
    try {
      const loaded = await loadSetDocument(bundle());
      if (token !== run || !editing) return;
      const sheet = contactSheet(loaded.items, loaded.set.sheet), facts = describeSet(loaded);
      paintPicture(surface, sheet.pixels, sheet.width, sheet.height); surface.hidden = false;
      note.textContent = sheet.width + ' × ' + sheet.height + ', pictures ' + sheet.scale + '× on ' + loaded.set.sheet.grounds.join(', ');
      say([...facts.warnings, ...facts.notes].length ? [...facts.warnings, ...facts.notes] : ['Nothing to remark: no picture is empty, none is there twice, and no two have nearly the same outline.'], facts.warnings.length ? 'warn' : facts.notes.length ? 'note' : 'ok');
      last = {name: loaded.set.name, pictures: loaded.items.map(item => item.name), sheet: {width: sheet.width, height: sheet.height, scale: sheet.scale, grounds: sheet.grounds}, warnings: facts.warnings, notes: facts.notes, error: ''};
    } catch (error) {
      if (token !== run || !editing) return;
      surface.hidden = true; note.textContent = '';
      say([error.message], 'error');
      last = {name: editing.name, pictures: [], sheet: null, warnings: [], notes: [], error: error.message};
    }
  }
  function openEditor(set, note = '', unsaved = false) {
    editing = set; changed = unsaved;
    const colour = editing.sheet.grounds.find(ground => !NAMED_GROUNDS.includes(ground)) || '';
    showDialog(dialogHead('SET OF DRAWINGS', 'Drawings that belong together.', 'One PNG for each drawing, one atlas with a list of where each picture is, and a sheet to compare them on. A set uses drawings as they were last saved.') +
      `<label class="px-dialog-field">Name <input data-pset-field="name" maxlength="64" value="${escapeHTML(editing.name)}" spellcheck="false" autocomplete="off"></label>
       <div class="px-set-columns"><div class="px-set-side">
         <div class="px-section-title"><span>IN THE SET</span><span data-pset-ui="count"></span></div><div class="px-set-list" data-pset-ui="list"></div>
       </div><div class="px-set-side">
         <div class="px-section-title"><span>SAVED DRAWINGS</span><span>click one to add it</span></div><div class="px-set-library" data-pset-ui="library">Loading drawings…</div>
       </div></div>
       <ul class="px-problems" data-pset-ui="report" role="status"></ul>
       <div class="px-set-options"><span>Grounds</span>${NAMED_GROUNDS.map(ground => `<label><input type="checkbox" data-pset-ground="${ground}" ${editing.sheet.grounds.includes(ground) ? 'checked' : ''}> ${ground}</label>`).join('')}
         <label><input type="checkbox" data-pset-ground="colour" ${colour ? 'checked' : ''}> a colour</label><input type="color" data-pset-field="ground-colour" value="${colour ? colour.slice(0, 7) : '#3a6ea5'}" aria-label="Ground colour"></div>
       <div class="px-dialog-row"><label class="px-dialog-field">Size of the pictures <select data-pset-field="scale">${Array.from({length: SET_LIMITS.scale}, (_, n) => `<option value="${n + 1}" ${editing.scale === n + 1 ? 'selected' : ''}>${n + 1}×</option>`).join('')}</select></label>
         <label class="px-dialog-field">Atlas columns <input data-pset-field="columns" type="number" min="0" max="${SET_LIMITS.columns}" value="${editing.atlas.columns}" title="0 makes the atlas roughly square"></label>
         <label class="px-dialog-field">Space between <input data-pset-field="padding" type="number" min="0" max="${SET_LIMITS.padding}" value="${editing.atlas.padding}" title="Empty pixels between the pictures of the atlas"></label>
         <label class="px-dialog-field">Also larger <span class="px-set-sizes"><label><input type="checkbox" data-pset-size="2" ${editing.sizes.includes(2) ? 'checked' : ''}> 2×</label><label><input type="checkbox" data-pset-size="4" ${editing.sizes.includes(4) ? 'checked' : ''}> 4×</label>
           <select data-pset-field="enlarge" aria-label="How larger sizes are made"><option value="clean" ${editing.enlarge === 'clean' ? 'selected' : ''}>clean edges</option><option value="blocks" ${editing.enlarge === 'blocks' ? 'selected' : ''}>blocks</option></select></span></label>
         <label class="px-dialog-field">Sheet enlargement <select data-pset-field="sheet-scale" title="How much the contact sheet enlarges the pictures"><option value="0" ${editing.sheet.scale === 0 ? 'selected' : ''}>as large as fits</option>${Array.from({length: SET_LIMITS.sheetScale}, (_, n) => `<option value="${n + 1}" ${editing.sheet.scale === n + 1 ? 'selected' : ''}>${n + 1}×</option>`).join('')}</select></label>
         <label class="px-dialog-field">Export <select data-pset-field="target">${Object.entries(TARGETS).map(([id, label]) => `<option value="${id}" ${id === target ? 'selected' : ''}>${label}</option>`).join('')}</select></label></div>
       <div class="px-dialog-actions"><span data-ui="dialog-note">${escapeHTML(note)}</span><button data-dialog="save-set" title="Keep the set in the project; it opens again under Open a set">Save set</button><button data-dialog="export-set" class="px-primary">${request ? 'Export to project folder' : 'Download files'}</button></div>
       <div class="px-set-main">
         <div class="px-section-title"><span>CONTACT SHEET</span><span data-pset-ui="sheet-note"></span></div><div class="px-set-sheet"><canvas data-pset-ui="sheet" aria-label="Every drawing of the set, enlarged, on each ground" hidden></canvas></div>
       </div>`,
      {'set-add': button => { const item = drawingOf(button.dataset.file); if (!item) return; add(item); },
        'set-up': button => move(button, -1), 'set-down': button => move(button, 1),
        'set-remove': button => { editing.drawings.splice(Number(button.closest('[data-index]').dataset.index), 1); changed = true; renderList(); preview(); },
        'save-set': button => act(button, saveSet), 'export-set': button => act(button, exportSet), dismissed: () => { if (changed && editing.drawings.length) { keepDraft(editing); message('The set "' + editing.name + '" is not saved. It is kept under Sets: Go on with the unsaved set.'); } editing = null; run++; }});
    dialog().classList.add('px-wide');
    busy = library().then(found => { files = found; if (editing) { renderList(); return work(); } }, error => { if (editing) part('library').textContent = error.message; });
  }
  function add(item) {
    if (editing.drawings.length >= SET_LIMITS.drawings) { note('A set holds up to ' + SET_LIMITS.drawings + ' drawings.', true); return; }
    // The first frame not yet in the set, under a name no other picture has.
    const state = documentToState(item.document), taken = new Set(editing.drawings.filter(entry => entry.file === item.file).map(entry => entry.frame));
    let frame = 1; while (taken.has(frame) && frame < state.frames.length) frame++;
    const base = stemOf(item.file).replace(/[^A-Za-z0-9_.-]/g, '_') || 'picture', names = new Set(editing.drawings.map(entry => entry.name.toLowerCase()));
    let name = frame > 1 ? base + '_' + frame : base;
    for (let n = 2; names.has(name.toLowerCase()); n++) name = base + '_' + n;
    editing.drawings.push({file: item.file, name, frame}); changed = true;
    renderList(); preview();
  }
  function move(button, by) {
    const index = Number(button.closest('[data-index]').dataset.index), to = index + by;
    if (to < 0 || to >= editing.drawings.length) return;
    const [entry] = editing.drawings.splice(index, 1); editing.drawings.splice(to, 0, entry); changed = true;
    renderList(); preview();
  }
  function note(text, error = false) { const line = dialog().querySelector('[data-ui="dialog-note"]'); if (line) { line.textContent = text; line.dataset.state = error ? 'error' : 'ok'; } }
  async function act(button, step) {
    button.disabled = true;
    try { await step(); } catch (error) { note(error.message, true); }
    finally { button.disabled = false; }
  }
  async function saveSet() {
    const {recipes, ...set} = bundle(), checked = validatePixelSet(set), file = slugFor(checked.name) + PIXEL_EXTENSION;
    if (!request) { download(JSON.stringify(set, null, 1) + '\n', slugFor(checked.name) + '.json', 'application/json'); note('Downloaded the set file.'); return; }
    // A set is stored beside the drawings; one of them may already own that file name.
    const clash = (await library()).find(item => item.file === file && !item.set);
    if (clash) throw new Error('A drawing is already saved as "' + clash.name + '". Give the set another name.');
    const response = await request('/api/pixel/save', set);
    files = await library();
    changed = false; if (draft && draft.name === editing.name) keepDraft(null);
    note('Saved the set as ' + response.file + '.'); message('Saved the set "' + checked.name + '".');
  }
  async function exportSet() {
    const document = bundle();
    // Worked out here first: it shows a mistake at once, and says how many requests the project's server needs.
    const all = await exportFiles(document, {format: target});
    if (!request) { for (const file of all) download(file.data, file.name, typeof file.data === 'string' ? 'text/plain' : 'application/octet-stream'); note('Downloaded ' + all.length + ' files.'); return; }
    const written = []; let folder = '';
    for (let piece = 1; piece <= Math.ceil(all.length / EXPORT_PART); piece++) { const result = await request('/api/pixel/export', {document, format: target + '#' + piece}); written.push(...result.files); folder = result.folder; }
    note('Exported ' + written.length + ' files to ' + folder + ': ' + written.slice(0, 6).join(', ') + (written.length > 6 ? ' and ' + (written.length - 6) + ' more.' : '.'));
    message('Exported the set: ' + written.length + ' files.');
    last = {...(last || {}), exported: written};
  }
  async function openSaved() {
    showDialog(dialogHead('SAVED SETS', 'Open a set.', 'Sets saved in this project.') + '<div class="px-saved-files" data-pset-ui="saved">Loading sets…</div>',
      {'open-set': button => { const item = files.find(entry => entry.file === button.dataset.file && entry.set); if (item) openEditor(fromSaved(item.document), 'Opened ' + item.file + '.'); }});
    try {
      files = await library();
      const list = part('saved'), sets = files.filter(item => item.set);
      if (!list) return;
      if (!sets.length) { list.textContent = 'No saved sets yet. Choose New set, add drawings and save it.'; return; }
      list.replaceChildren(...sets.map(item => { const button = window.document.createElement('button'), name = window.document.createElement('strong'), count = window.document.createElement('small'); button.dataset.dialog = 'open-set'; button.dataset.file = item.file; name.textContent = item.name; count.textContent = item.document.drawings.length + (item.document.drawings.length === 1 ? ' picture' : ' pictures'); button.append(name, count); return button; }));
    } catch (error) { const list = part('saved'); if (list) list.textContent = error.message; }
  }
  /** A saved set as the panel edits it: one entry for each picture. */
  const fromSaved = document => { const set = validatePixelSet((({recipes, ...rest}) => rest)(document)); return {name: set.name, drawings: set.drawings.map(entry => ({file: entry.file, name: entry.name, frame: entry.frame, ...(entry.ninepatch ? {ninepatch: entry.ninepatch} : {}), ...(entry.stretch ? {stretch: entry.stretch} : {})})), scale: set.scale, atlas: {...set.atlas}, sheet: {scale: set.sheet.scale, grounds: [...set.sheet.grounds]}, sizes: [...set.sizes], enlarge: set.enlarge, ...(set.comment ? {comment: set.comment} : {})}; };

  host.addEventListener('click', event => {
    const name = event.target.closest('button')?.dataset.pset;
    if (name === 'new') openEditor(emptySet());
    else if (name === 'open') openSaved();
    else if (name === 'draft' && draft) openEditor(JSON.parse(JSON.stringify(draft)), 'This set is not saved yet.', true);
  }, {signal});
  // The fields of the set dialog. The dialog belongs to the workspace and shows other things at other times, so every field carries a data-pset mark.
  dialog().addEventListener('change', event => {
    const input = event.target;
    if (!editing) return;
    if (input.dataset.psetEntry) {
      const entry = editing.drawings[Number(input.closest('[data-index]').dataset.index)];
      if (input.dataset.psetEntry === 'frame') entry.frame = Number(input.value); else entry.name = input.value.trim();
    } else if (input.dataset.psetGround || input.dataset.psetField === 'ground-colour') {
      const chosen = NAMED_GROUNDS.filter(ground => dialog().querySelector(`[data-pset-ground="${ground}"]`).checked);
      if (dialog().querySelector('[data-pset-ground="colour"]').checked) chosen.push(colorHex(parseColor(dialog().querySelector('[data-pset-field="ground-colour"]').value)));
      editing.sheet.grounds = chosen;
    } else if (input.dataset.psetSize) editing.sizes = [2, 4].filter(size => dialog().querySelector(`[data-pset-size="${size}"]`).checked);
    else if (input.dataset.psetField === 'name') editing.name = input.value.trim();
    else if (input.dataset.psetField === 'scale') editing.scale = Number(input.value);
    else if (input.dataset.psetField === 'sheet-scale') editing.sheet.scale = Number(input.value);
    else if (input.dataset.psetField === 'columns') editing.atlas.columns = Math.round(Number(input.value)) || 0;
    else if (input.dataset.psetField === 'padding') editing.atlas.padding = Math.round(Number(input.value)) || 0;
    else if (input.dataset.psetField === 'enlarge') editing.enlarge = input.value;
    else if (input.dataset.psetField === 'target') { target = input.value; return; }
    else return;
    changed = true;
    note('');
    preview();
  }, {signal});
  dialog().addEventListener('close', () => dialog().classList.remove('px-wide'), {signal});

  return {
    /** Opens a saved set (a set document) in the dialog; used when a set is chosen where drawings are opened. */
    openSet(document, file = '') { openEditor(fromSaved(document), file ? 'Opened ' + file + '.' : ''); },
    /** Resolves when the preview on screen belongs to the set as it is now. */
    async ready() { for (let seen = null; seen !== busy;) { seen = busy; await seen; } },
    diagnostics: () => ({open: !!editing, name: editing?.name ?? null, drawings: editing ? editing.drawings.map(entry => ({file: entry.file, name: entry.name, frame: entry.frame})) : [], saved: files.filter(item => item.set).map(item => item.name), preview: last, changed, draft: draft ? draft.name : null}),
    dispose() { abort.abort(); }
  };
}
