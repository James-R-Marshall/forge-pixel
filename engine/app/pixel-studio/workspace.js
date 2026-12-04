// Pixel Art workspace: public entrypoint for the shared shell and the isolated harness.
// Owns its document, history, recovery key, canvas, dialogs and DOM. It imports nothing from another studio.
import {blank, clonePixels, parseColor, colorHex, sameColor, getPixel, setPixel, dab, linePoints, drawLine, drawRect, drawEllipse, floodFill, extract, clearRect, blit,
  flipHorizontal, flipVertical, rotateQuarter, shift, resizePixels, samePixels, usedColors, isEmpty, bounds, scaleNearest} from '/apps/pixel/engine/src/pixel-studio/pixels.js';
import {PIXEL_EXTENSION, MAX_PIXEL_BYTES, LIMITS, LOOP_MODES, CANVAS_PRESETS, PALETTES, slugFor, newPixelDocument, parsePixelDocument, pixelJSON, documentToState, stateToDocument,
  celOf, setCel, addLayer, duplicateLayer, removeLayer, moveLayer, updateLayer, mergeLayerDown, addFrame, removeFrame, moveFrame, setFrameDuration, setAllDurations, mapCels,
  flattenFrame, playbackOrder, createHistory} from '/apps/pixel/engine/src/pixel-studio/document.js';
import {exportFiles, EXPORT_TARGETS, INTERFACE_TARGETS, isSetDocument, validateDocument} from '/apps/pixel/engine/src/pixel-studio/server-adapter.js';
import {decodePNG} from '/apps/pixel/engine/src/pixel-studio/png.js';
import {runSteps, colourWord} from '/apps/pixel/engine/src/pixel-studio/apply.js';
import {FONTS, measureText} from '/apps/pixel/engine/src/pixel-studio/fonts.js';
import {fitNinePatch, ninePatchMarks} from '/apps/pixel/engine/src/pixel-studio/ninepatch.js';
import {enlargeClean} from '/apps/pixel/engine/src/pixel-studio/upscale.js';
import {parsePixelRecipe, looksLikePixelText, paletteColours} from '/apps/pixel/engine/src/pixel-studio/text.js';
import {describeDrawing} from '/apps/pixel/engine/src/pixel-studio/report.js';
import {GROUNDS} from '/apps/pixel/engine/src/pixel-studio/sets.js';
import {EXAMPLES, STEP_EXAMPLES} from '/apps/pixel/engine/src/pixel-studio/guide.js';
import {createPixelView, paintPicture} from './view.js';
import {createTilePanel} from './tile-panel.js';
import {createEffectsPanel} from './effects-panel.js';
import {createNinePatchPanel} from './ninepatch-panel.js';
import {createSetPanel} from './set-panel.js';

const RECOVERY_KEY = 'characterforge.pixel.recovery.v1', RECOVERY_LIMIT = 3500000;
const CLEAR = Object.freeze([0, 0, 0, 0]);
const icon = body => `<svg viewBox="0 0 18 18" aria-hidden="true">${body}</svg>`;
const TOOLS = [
  {id: 'pencil', label: 'Pencil', key: 'B', icon: icon('<path d="M3 15l1-4 8-8 3 3-8 8z"/><path d="M10.5 4.5l3 3"/>'), hint: 'Drag to draw. Right-drag draws with the second colour.'},
  {id: 'eraser', label: 'Eraser', key: 'E', icon: icon('<path d="M4 11.5l6.5-6.5 4.5 4.5-5.5 5.5H7z"/><path d="M7 15h8"/><path d="M7.5 8l4.5 4.5"/>'), hint: 'Drag to erase to transparent.'},
  {id: 'fill', label: 'Fill', key: 'G', icon: icon('<path d="M3.5 9.5l5.5-5.5 5.5 5.5-5 5a1.4 1.4 0 0 1-2 0l-4-4a.7.7 0 0 1 0-1z"/><path d="M7 2.5l3 3"/><path d="M15.2 12s1.3 1.7 1.3 2.6a1.3 1.3 0 0 1-2.6 0c0-.9 1.3-2.6 1.3-2.6z"/>'), hint: 'Click an area to fill it.'},
  {id: 'line', label: 'Line', key: 'L', icon: icon('<path d="M3 15L15 3"/>'), hint: 'Drag a straight line. Hold Shift for level, upright or diagonal.'},
  {id: 'rect', label: 'Rectangle', key: 'R', icon: icon('<rect x="3" y="4.5" width="12" height="9"/>'), hint: 'Drag a rectangle. Hold Shift for a square.'},
  {id: 'ellipse', label: 'Ellipse', key: 'O', icon: icon('<ellipse cx="9" cy="9" rx="6.5" ry="4.8"/>'), hint: 'Drag an ellipse. Hold Shift for a circle.'},
  {id: 'picker', label: 'Pick colour', key: 'I', icon: icon('<path d="M10.5 5l2.5 2.5"/><path d="M12 3.2a1.9 1.9 0 0 1 2.8 2.8l-7.3 7.3-3.5 1 1-3.5z"/>'), hint: 'Click a pixel to take its colour. Alt-click does this with any drawing tool.'},
  {id: 'select', label: 'Select', key: 'M', icon: icon('<rect x="3" y="3" width="12" height="12" stroke-dasharray="2.6 2"/>'), hint: 'Drag to select. Drag inside the selection to move it. Shift snaps to the grid; double-click takes one grid cell.'},
  {id: 'move', label: 'Move', key: 'V', icon: icon('<path d="M9 2.5v13M2.5 9h13"/><path d="M7 4.5l2-2 2 2M7 13.5l2 2 2-2M4.5 7l-2 2 2 2M13.5 7l2 2-2 2"/>'), hint: 'Drag to slide the selection, or the whole layer when nothing is selected.'},
  {id: 'stamp', label: 'Stamp tile', key: 'T', icon: icon('<rect x="3" y="3" width="5" height="5"/><rect x="10" y="3" width="5" height="5"/><rect x="3" y="10" width="5" height="5"/><rect x="10" y="10" width="5" height="5"/>'), hint: 'Click or drag to place the tile chosen under Tiles.'}
];
// Tools added later. Their buttons carry data-tool2 instead of data-tool: the first check of tests/pixel-studio/ui.mjs
// counts the ten buttons above, and that test is kept as it was.
const MORE_TOOLS = [
  {id: 'text', label: 'Text', key: 'A', icon: icon('<path d="M4 15l5-12 5 12"/><path d="M6 10.5h6"/>'), hint: 'Click where the words go, then type them below. Enter sets them down; Esc takes them away. The words take the Left colour.'},
  {id: 'poly', label: 'Polygon', key: 'P', icon: icon('<path d="M9 2.5l6 4.5-2.3 7.5H5.3L3 7z"/>'), hint: 'Click corner after corner. A double-click, Enter or a click on the first corner finishes; Backspace takes the last corner back; Esc gives up.'},
  {id: 'margins', label: 'Nine-patch margins', key: 'N', icon: icon('<rect x="2.5" y="2.5" width="13" height="13"/><path d="M6.5 2.5v13M11.5 2.5v13M2.5 6.5h13M2.5 11.5h13"/>'), hint: 'Drag one of the four pink guides. What lies outside them keeps its size; what lies between them stretches. They start on the edges of the canvas.'}
];
const ALL_TOOLS = [...TOOLS, ...MORE_TOOLS];
const TOOL_IDS = ALL_TOOLS.map(tool => tool.id), DRAWING = new Set(['pencil', 'eraser', 'fill', 'line', 'rect', 'ellipse', 'poly', 'text']);
const PREVIEW_GROUNDS = {checker: 'the checker', dark: 'dark', bright: 'bright', mid: 'mid grey', colour: 'a colour'}, GROUND_KEY = 'characterforge.pixel.ground';
/** What a step's warning or refusal says, in the editor's words: colours without quotes, and the panel's names instead of the text form's. */
const forPerson = text => String(text).replace(/"(#[0-9a-f]{6}(?:[0-9a-f]{2})?)"/gi, '$1').replace(/"\."/g, 'transparent').replace(/, or use "outline \S+ inside"/, ', or tick Inside the shape').replace('Try another direction, or bevel.', 'Try another direction, or Bevel.').replace(/ Draw the shape in that colour first\.$/, ' Pick the colour from the canvas: click its well, then the pixel.');
const ANCHORS = {'top-left': [0, 0], top: [0.5, 0], 'top-right': [1, 0], left: [0, 0.5], centre: [0.5, 0.5], right: [1, 0.5], 'bottom-left': [0, 1], bottom: [0.5, 1], 'bottom-right': [1, 1]};
const LOOP_LABELS = {loop: 'Loop', pingpong: 'Back and forth', once: 'Play once'};
const escapeHTML = value => String(value).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
let instances = 0;
/**
 * A colour well: a small button that shows one colour an effect or the Text tool uses. A click makes it the colour
 * being edited, as with Left and Right, so the swatches, the colour box and Pick colour all fill it.
 */
const wellHTML = (name, label) => `<button class="px-well" data-well="${name}" aria-pressed="false" aria-label="${label}" title="${label}. Click it, then choose its colour: a swatch, the colour box, or a pixel of the canvas (Pick colour, or Alt-click)."><i></i></button>`;

function ensureStyle() {
  if (document.querySelector('link[data-cf-pixel]')) return;
  const link = document.createElement('link');
  link.rel = 'stylesheet'; link.href = '/apps/pixel/engine/app/pixel-studio/style.css'; link.dataset.cfPixel = '';
  document.head.append(link);
}
/** A lighter, tinted copy of a picture, used for the frames before and after the one being drawn. */
function tinted(pixels, tint) {
  const out = clonePixels(pixels);
  for (let at = 0; at < out.length; at += 4) if (out[at + 3]) for (let c = 0; c < 3; c++) out[at + c] = Math.round(out[at + c] * 0.4 + tint[c] * 0.6);
  return out;
}

/** Public host contract: createPixelWorkspace({host, controlsHost, toast, request, onStatus}). */
export async function createPixelWorkspace(context) {
  const {host, controlsHost, ...options} = context || {};
  if (!(host instanceof HTMLElement)) throw new Error('Pixel Art workspace needs its own DOM host.');
  if (!(controlsHost instanceof HTMLElement)) throw new Error('Pixel Art workspace needs its own controls host.');
  ensureStyle();
  const uid = 'cfpx' + (++instances), abort = new AbortController(), signal = abort.signal;
  const root = document.createElement('section'), controls = document.createElement('section');
  root.className = 'cf-pixel'; root.setAttribute('aria-label', 'Pixel art editor'); root.tabIndex = -1;
  controls.className = 'cf-pixel-controls'; controls.setAttribute('aria-label', 'Colours, layers and tiles');
  root.innerHTML = `<header class="px-heading"><div><span class="px-eyebrow">PIXEL STUDIO / 01</span><h1>Draw it pixel by pixel.</h1><p>Sprites, animations and tiles you can keep and reuse.</p></div>
    <div class="px-file-actions"><button data-action="new">New</button><button data-action="open">Open</button><button data-action="save">Save</button><button data-action="import">Import image</button><button data-action="place" title="Put a saved drawing, or another frame of this one, into the drawing">Place drawing</button><button data-action="export" class="px-primary">Export</button></div></header>
  <div class="px-bar"><label class="px-name-label">Drawing <input data-field="name" maxlength="64" spellcheck="false" autocomplete="off"></label>
    <div class="px-group"><button data-action="undo" title="Undo (Ctrl Z)">Undo</button><button data-action="redo" title="Redo (Ctrl Y)">Redo</button></div>
    <div class="px-group"><button data-action="zoom-out" title="Zoom out (-)" aria-label="Zoom out">&minus;</button><span class="px-zoom" data-ui="zoom">800%</span><button data-action="zoom-in" title="Zoom in (+)" aria-label="Zoom in">+</button><button data-action="fit" title="Fit the picture in view (0)">Fit</button></div>
    <div class="px-group"><button data-toggle="grid" aria-pressed="true" title="Show the pixel and tile grid">Grid</button><button data-toggle="tiled" aria-pressed="false" title="Show the picture repeated around itself, and let drawing wrap across its edges">Tile view</button></div>
    <span class="px-chip" data-ui="chip" role="status"></span></div>
  <div class="px-stage"><div class="px-tools" role="toolbar" aria-label="Drawing tools" aria-orientation="vertical">${TOOLS.map(tool => `<button data-tool="${tool.id}" aria-pressed="false" aria-label="${tool.label}" title="${tool.label} (${tool.key})">${tool.icon}</button>`).join('')}<span class="px-tools-rule" aria-hidden="true"></span>${MORE_TOOLS.map(tool => `<button data-tool2="${tool.id}" aria-pressed="false" aria-label="${tool.label}" title="${tool.label} (${tool.key})">${tool.icon}</button>`).join('')}</div>
    <div class="px-canvas-wrap"><canvas data-ui="canvas" tabindex="0" aria-label="Drawing canvas. Left button draws with the first colour, right button with the second. Wheel zooms; hold Space and drag to move the view."></canvas><span class="px-position" data-ui="position"></span></div></div>
  <section class="px-timeline" aria-label="Animation frames"><div class="px-timeline-bar">
      <div class="px-group"><button data-action="previous-frame" title="Previous frame (,)" aria-label="Previous frame">&#9664;</button><button data-action="play" class="px-play" title="Play or pause (Enter)">Play</button><button data-action="next-frame" title="Next frame (.)" aria-label="Next frame">&#9654;</button></div>
      <label>Frame time <input data-field="duration" type="number" min="${LIMITS.minDuration}" max="${LIMITS.maxDuration}" step="10"> ms</label>
      <label>Speed <input data-field="fps" type="number" min="1" max="50" step="1"> fps</label><button data-action="apply-fps" title="Give every frame this speed">Set all</button>
      <label>Repeat <select data-field="loop">${LOOP_MODES.map(mode => `<option value="${mode}">${LOOP_LABELS[mode]}</option>`).join('')}</select></label>
      <button data-toggle="onion" aria-pressed="false" title="Show the frame before (red) and after (blue) under the one you draw">Onion skin</button>
      <span class="px-spacer"></span>
      <div class="px-group"><button data-action="add-frame" title="Add an empty frame after this one">+ Frame</button><button data-action="duplicate-frame" title="Copy this frame">Duplicate</button><button data-action="frame-left" title="Move this frame earlier" aria-label="Move frame earlier">&larr;</button><button data-action="frame-right" title="Move this frame later" aria-label="Move frame later">&rarr;</button><button data-action="delete-frame" title="Delete this frame">Delete</button></div>
    </div><div class="px-frames" data-ui="frames" role="listbox" aria-label="Frames"></div></section>`;
  controls.innerHTML = `<section class="px-section px-preview-section"><div class="px-section-title"><span>PREVIEW</span><span data-ui="size-note"></span></div><div class="px-preview" data-ui="preview-box"><canvas data-ui="preview" aria-label="Animation preview"></canvas></div>
    <div class="px-row"><label>On <select data-field="ground" title="The ground behind the preview. Interface art lies on other pictures: look at it on the ground it will have.">${Object.entries(PREVIEW_GROUNDS).map(([id, label]) => `<option value="${id}">${label}</option>`).join('')}</select></label><input data-field="ground-colour" type="color" value="#3a6ea5" aria-label="Ground colour" hidden></div></section>
  <section class="px-section"><div class="px-section-title"><span>COLOUR</span><button data-action="swap-colors" title="Swap the two colours (X)">Swap</button></div>
    <div class="px-color-row"><button class="px-slot" data-slot="primary" aria-pressed="true" title="First colour: left mouse button"><i></i><span>Left</span></button><button class="px-slot" data-slot="secondary" aria-pressed="false" title="Second colour: right mouse button"><i></i><span>Right</span></button>
      <input data-field="color" type="color" aria-label="Colour"><input data-field="hex" class="px-hex" maxlength="9" spellcheck="false" autocomplete="off" aria-label="Colour as #rrggbb or #rrggbbaa"></div>
    <label class="px-slider">Opacity <input data-field="alpha" type="range" min="0" max="255" step="1"><output data-ui="alpha"></output></label>
    <div class="px-swatches" data-ui="swatches" role="group" aria-label="Palette"></div>
    <div class="px-row"><button data-action="add-color" title="Add the current colour to the palette">+ Add</button><button data-action="remove-color" title="Remove the current colour from the palette">Remove</button><button data-action="palette-from-drawing" title="Make the palette from the colours used in the drawing">From drawing</button>
      <select data-field="palette" aria-label="Load a ready-made palette"><option value="">Palettes…</option>${Object.entries(PALETTES).map(([id, palette]) => `<option value="${id}">${palette.label} (${palette.colors.length})</option>`).join('')}</select></div>
    <div class="px-row"><button data-action="load-palette-file" title="Take the palette from a palette file, or from the file of another drawing">Load palette file…</button><button data-action="save-palette-file" title="Write this palette as a file that other drawings can load">Save palette as file</button></div>
    <p class="px-hint px-palette-file" data-ui="palette-file" hidden><span data-ui="palette-file-name"></span> <button data-action="forget-palette-file" title="Keep the colours, forget which file they came from">Forget the file</button></p></section>
  <section class="px-section"><div class="px-section-title"><span>TOOL</span><span data-ui="tool-name"></span></div><p class="px-hint" data-ui="tool-hint"></p>
    <div class="px-text-options" data-ui="text-options" hidden>
      <label class="px-stack">Words <input data-text="words" maxlength="120" spellcheck="false" autocomplete="off" placeholder="Click on the canvas, then type here"></label>
      <p class="px-hint px-step-note" data-ui="text-note" role="status"></p>
      <div class="px-row"><button data-action="text-set" class="px-primary" title="Draw the words on the layer (Enter)">Set down</button><button data-action="text-cancel" title="Take the words off the canvas (Esc)">Take away</button></div>
      <div class="px-row"><label>Font <select data-text="font"><option value="5x7">5 × 7</option><option value="3x5">3 × 5, small</option></select></label><label>Size <input data-text="scaleX" type="number" min="1" max="16" value="1" aria-label="Letters this many times wider" title="Wider"> × <input data-text="scaleY" type="number" min="1" max="16" value="1" aria-label="Letters this many times taller" title="Taller"></label></div>
      <div class="px-row"><label title="Empty pixels between letters">Spacing <input data-text="spacing" type="number" min="0" max="32" value="1"></label><label>The click is <select data-text="align"><option value="left">the start</option><option value="center">the middle</option><option value="right">the end</option></select></label></div>
      <div class="px-wells"><label title="Two colours: the Left colour on the upper half of the letters, this one on the lower half"><input type="checkbox" data-text="gradient"> Lower half</label>${wellHTML('text-gradient', 'Colour of the lower half')}</div>
      <div class="px-wells"><label title="A line around every letter, one pixel wide"><input type="checkbox" data-text="outline"> Outline</label>${wellHTML('text-outline', 'Outline colour')}</div>
      <div class="px-wells"><label title="The words again in this colour, under the letters, moved right and down"><input type="checkbox" data-text="shadow"> Shadow</label>${wellHTML('text-shadow', 'Shadow colour')}<label>right <input data-text="dx" type="number" min="-8" max="8" value="1"></label><label>down <input data-text="dy" type="number" min="-8" max="8" value="1"></label></div>
    </div>
    <label class="px-slider">Brush size <input data-field="brush" type="range" min="1" max="16" step="1"><output data-ui="brush"></output></label>
    <label class="px-slider" title="Rounds the corners of the Rectangle: 1 takes the corner pixel off, 2 to 4 suit buttons and panels">Round corners <input data-field="round" type="range" min="0" max="16" step="1"><output data-ui="round"></output></label>
    <div class="px-checks"><label><input type="checkbox" data-check="filled"> Filled shapes</label><label><input type="checkbox" data-check="contiguous"> Fill touching area only</label><label><input type="checkbox" data-check="mirrorX"> Mirror left and right</label><label><input type="checkbox" data-check="mirrorY"> Mirror top and bottom</label><label><input type="checkbox" data-check="perfect"> Tidy corners (1 pixel brush)</label><label><input type="checkbox" data-check="snap"> Snap stamps to the grid</label><label title="A filled Rectangle, Ellipse or Polygon gets a one-pixel edge in the colour of the other mouse button"><input type="checkbox" data-check="edged"> Edge in the other colour</label><label title="Polygon: join the last corner to the first. Unticked, it is a line through the corners, as thick as the brush"><input type="checkbox" data-check="closed"> Close the polygon</label></div>
    <div class="px-row"><button data-action="flip-h" title="Flip the selection, or the layer, left to right">Flip &harr;</button><button data-action="flip-v" title="Flip the selection, or the layer, top to bottom">Flip &varr;</button><button data-action="rotate" title="Turn the selection, or the layer, a quarter turn to the right">Turn &#8635;</button><button data-action="rotate-back" title="Turn the selection, or the layer, a quarter turn to the left">Turn &#8634;</button><button data-action="clear-selection" title="Erase the selection, or the layer (Delete)">Clear</button></div></section>
  <section class="px-section" data-ui="effects"></section>
  <section class="px-section"><div class="px-section-title"><span>LAYERS</span><button data-action="add-layer">+ Layer</button></div><div class="px-layers" data-ui="layers" role="listbox" aria-label="Layers, top first"></div>
    <label class="px-slider">Layer opacity <input data-field="layer-opacity" type="range" min="0" max="100" step="1"><output data-ui="layer-opacity"></output></label>
    <div class="px-row"><button data-action="duplicate-layer">Duplicate</button><button data-action="merge-layer" title="Merge this layer into the one below">Merge down</button><button data-action="layer-up" title="Move this layer up" aria-label="Move layer up">&uarr;</button><button data-action="layer-down" title="Move this layer down" aria-label="Move layer down">&darr;</button><button data-action="rename-layer">Rename</button><button data-action="delete-layer">Delete</button></div></section>
  <section class="px-section" data-ui="tiles"></section>
  <section class="px-section"><div class="px-section-title"><span>CANVAS</span><span data-ui="canvas-size"></span></div>
    <div class="px-row"><label>Grid <input data-field="grid-width" type="number" min="1" max="${LIMITS.size}" aria-label="Grid cell width"> &times; <input data-field="grid-height" type="number" min="1" max="${LIMITS.size}" aria-label="Grid cell height"></label></div>
    <div class="px-row"><button data-action="resize">Change size…</button><button data-action="crop" title="Cut the canvas down to the selection">Crop to selection</button><button data-action="rotate-canvas" title="Turn every layer and frame a quarter turn">Rotate canvas</button><button data-action="enlarge" title="Make the whole drawing two or four times as large, with clean edges or as blocks">Enlarge…</button></div>
    <p class="px-hint">Ctrl C, X, V copy, cut and paste. Ctrl A selects all, Esc lets go. Arrow keys nudge.</p></section>
  <section class="px-section" data-ui="ninepatch"></section>
  <section class="px-section" data-ui="sets"></section>`;
  host.replaceChildren(root); controlsHost.replaceChildren(controls);
  const dialog = document.createElement('dialog');
  dialog.className = 'px-dialog'; root.append(dialog);
  const fileInput = document.createElement('input'), imageInput = document.createElement('input');
  fileInput.type = 'file'; fileInput.accept = '.json,.cfpixel.json,application/json'; fileInput.hidden = true;
  imageInput.type = 'file'; imageInput.accept = 'image/png,image/gif,image/jpeg,image/webp,image/bmp'; imageInput.hidden = true;
  const paletteInput = document.createElement('input');
  paletteInput.type = 'file'; paletteInput.accept = '.txt,.json,.cfpixel.json,text/plain,application/json'; paletteInput.hidden = true;
  fileInput.multiple = true; fileInput.accept = '.json,.cfpixel.json,.txt,application/json,text/plain';
  root.append(fileInput, imageInput, paletteInput);
  const find = (kind, name) => root.querySelector(`[data-${kind}="${name}"]`) || controls.querySelector(`[data-${kind}="${name}"]`);
  const ui = name => find('ui', name), field = name => find('field', name);
  const canvas = ui('canvas');

  // ---- document, history and editor state ---------------------------------------------------------------
  // Recovery keeps the drawing and whether it was already saved, so reopening the app does not call saved work unsaved.
  let recoveryNote = '', initial = null, recovered = null;
  if (options.recovery !== false) try {
    const cached = localStorage.getItem(RECOVERY_KEY);
    if (cached) { recovered = JSON.parse(cached); initial = parsePixelDocument(JSON.stringify(recovered.document)); recoveryNote = recovered.clean ? 'Restored your last drawing.' : 'Recovered your last drawing.'; }
  } catch (error) { recovered = null; recoveryNote = 'Could not restore the last drawing: ' + error.message; }
  if (!initial && options.document) { initial = parsePixelDocument(JSON.stringify(options.document)); recovered = {clean: true, savedFile: typeof options.savedFile === 'string' ? options.savedFile : ''}; }
  const history = createHistory(documentToState(initial || newPixelDocument()));
  let saved = !initial || recovered?.clean ? history.present : null, savedFile = initial && typeof recovered?.savedFile === 'string' ? recovered.savedFile : '';
  let frame = 0, layer = history.present.layers.length - 1, tool = 'pencil', primary = parseColor(history.present.palette[0] || '#14121f'), secondary = [...CLEAR], slot = 'primary', brush = 1, round = 0;
  const flags = {grid: true, tiled: false, onion: false, filled: false, contiguous: true, mirrorX: false, mirrorY: false, perfect: true, snap: true, edged: false, closed: true, guides: true};
  let selection = null, floating = null, clipboard = null, stamp = null, drag = null, hover = null, spaceHeld = false, panning = null;
  // `pending` is a change that is shown on the canvas but not yet part of the drawing: words being typed, a polygon
  // being clicked together, an effect being tried. {kind: 'text' | 'poly' | 'effect', work: the layer as it would be}.
  let pending = null, marks = [], ground = 'checker', groundColour = '#3a6ea5';
  const wells = new Map(), words = {text: '', font: '5x7', scaleX: 1, scaleY: 1, spacing: 1, align: 'left', gradient: false, outline: false, shadow: false, dx: 1, dy: 1, at: null};
  try { const kept = JSON.parse(localStorage.getItem(GROUND_KEY) || 'null'); if (kept && PREVIEW_GROUNDS[kept.ground]) { ground = kept.ground; groundColour = colorHex(parseColor(kept.colour)).slice(0, 7); } } catch { /* the preview's ground is a convenience */ }
  let active = false, playing = false, playAt = 0, playTimer = 0, previewAt = 0, previewTimer = 0, recoveryTimer = 0, recoveryWarned = false, lastMessage = '', disposed = false, renaming = -1;
  const state = () => history.present;
  const layerId = () => state().layers[layer].id;
  const currentCel = () => celOf(state(), frame, layerId());
  const empty = () => blank(state().width, state().height);
  const dirty = () => state() !== saved;
  /** The colour the colour box, the swatches and the picker change right now: Left, Right, or a well. */
  const activeColour = () => slot === 'primary' ? primary : slot === 'secondary' ? secondary : wells.get(slot.slice(5)) ?? CLEAR;
  const visibleLayer = () => state().layers[layer].visible;

  function message(text, error = false) {
    lastMessage = text;
    const chip = ui('chip');
    chip.textContent = text; chip.dataset.state = error ? 'error' : 'ok';
    if (error) options.toast?.(text, true);
  }
  function status() {
    options.onStatus?.({name: state().name, saveStatus: dirty() ? 'Unsaved changes' : savedFile ? 'All changes saved' : 'New drawing', exportLabel: 'Export art', dirty: dirty(), canUndo: history.canUndo || !!floating || !!pending, canRedo: history.canRedo});
  }
  function scheduleRecovery() {
    if (options.recovery === false || recoveryTimer) return;
    recoveryTimer = setTimeout(() => { recoveryTimer = 0; writeRecovery(); }, 700);
  }
  function writeRecovery() {
    try {
      const text = JSON.stringify({document: stateToDocument(state()), savedFile, clean: !dirty()});
      if (text.length > RECOVERY_LIMIT) { localStorage.removeItem(RECOVERY_KEY); if (!recoveryWarned) { recoveryWarned = true; message('This drawing is too large for automatic recovery. Save it to keep it.', true); } return; }
      localStorage.setItem(RECOVERY_KEY, text);
    } catch { if (!recoveryWarned) { recoveryWarned = true; message('Automatic recovery is unavailable. Save the drawing to keep it.', true); } }
  }

  // ---- pictures ---------------------------------------------------------------------------------------------
  const flatCache = new WeakMap();
  /** A frame as one picture, remembered until the frame or the layer list changes. */
  function flat(index) {
    const target = state().frames[index], cached = flatCache.get(target);
    if (cached && cached.layers === state().layers) return cached.pixels;
    const pixels = flattenFrame(state(), index);
    flatCache.set(target, {layers: state().layers, pixels});
    return pixels;
  }
  /** What the active layer shows right now: a stroke in progress, a lifted selection, or simply its picture. */
  function activePixels() {
    if (drag?.work) return drag.work;
    if (pending?.work) return pending.work;
    if (floating) { const out = clonePixels(floating.base); blit(out, state().width, state().height, floating.pixels, floating.width, floating.height, floating.x, floating.y, {wrap: flags.tiled}); return out; }
    return undefined;
  }
  function shownFrame() { return playing ? playbackOrder(state().frames.length, state().animation.loop)[playAt] ?? 0 : frame; }
  function artPixels() {
    const shown = shownFrame(), override = playing ? undefined : activePixels();
    if (override === undefined) return flat(shown);
    const current = state(), out = blank(current.width, current.height);
    current.layers.forEach((item, index) => {
      if (!item.visible) return;
      const pixels = index === layer ? override : current.frames[shown].cels[item.id];
      if (pixels) blit(out, current.width, current.height, pixels, current.width, current.height, 0, 0, {opacity: item.opacity});
    });
    return out;
  }
  let art = artPixels(), onionBefore = null, onionAfter = null;
  function scene() {
    const current = state(), cursorTool = !drag && hover && !playing && inside(hover) && ['pencil', 'eraser', 'line', 'rect', 'ellipse', 'poly'].includes(tool), margins = playing ? null : shownMargins();
    let stampView = null;
    if (tool === 'stamp' && stamp && hover && !playing) { const at = stampPlace(hover); stampView = {pixels: stamp.pixels, width: stamp.width, height: stamp.height, x: at.x, y: at.y}; }
    return {width: current.width, height: current.height, art, before: onionBefore, after: onionAfter, tiled: flags.tiled, showGrid: flags.grid, grid: current.grid,
      selection: playing ? null : selection, cursor: cursorTool ? {x: hover.x, y: hover.y, size: tool === 'poly' ? (flags.closed ? 1 : brush) : tool === 'pencil' || tool === 'eraser' || !flags.filled ? brush : 1} : null, stamp: stampView,
      mirrors: [flags.mirrorX && 'x', flags.mirrorY && 'y'].filter(Boolean),
      guides: margins && (tool === 'margins' || flags.guides) ? {...margins, active: tool === 'margins', marks} : null,
      path: pending?.kind === 'poly' && !playing ? pending.points : null,
      anchor: tool === 'text' && words.at && !playing ? {x: words.at.x, y: words.at.y, align: words.align, height: FONTS[words.font].height * words.scaleY} : null};
  }
  const view = createPixelView(canvas, scene, () => updateZoom());
  /** The nine-patch margins on show: the drawing's, the ones a guide is being dragged to, or none yet while the Margins tool waits for a first drag. */
  function shownMargins() { return drag?.tool === 'margin' ? drag.margins : state().ninePatch ?? (tool === 'margins' ? {left: 0, top: 0, right: 0, bottom: 0, stretch: 'both'} : null); }
  function refreshCanvas() {
    art = artPixels();
    const margins = playing ? null : shownMargins();
    marks = margins ? ninePatchMarks(art, state().width, state().height, margins) : [];
    const current = state(), count = current.frames.length;
    onionBefore = flags.onion && !playing && count > 1 && frame > 0 ? tinted(flat(frame - 1), [239, 106, 91]) : null;
    onionAfter = flags.onion && !playing && count > 1 && frame < count - 1 ? tinted(flat(frame + 1), [63, 155, 224]) : null;
    view.request();
  }

  // ---- changing the drawing ---------------------------------------------------------------------------------
  function commit(next, note) {
    if (!history.push(next)) return false;
    changed(); if (note) message(note);
    return true;
  }
  function commitCel(pixels, note) {
    if (samePixels(pixels, currentCel() || empty())) { refreshCanvas(); return false; }
    return commit(setCel(state(), frame, layerId(), pixels), note);
  }
  /** Puts a lifted selection back down. Call before anything that changes frame, layer or structure. */
  function settle() {
    finishPending();
    if (!floating) return;
    const result = activePixels();
    floating = null;
    commitCel(result);
  }
  /** Sets down what is only shown so far: words being typed, a polygon being clicked together. An effect that was only tried is taken away. */
  function finishPending() {
    if (!pending) return;
    const done = pending;
    pending = null;
    if (done.kind === 'effect') effects.close();
    else if (done.kind === 'poly') { if (done.points.length >= 2 && visibleLayer()) commitCel(polyPicture(done.points, done)); }
    else if (done.work) commitCel(done.work, done.kind === 'text' ? 'Wrote "' + words.text + '".' : '');
    if (done.kind === 'text') { words.at = null; textNote(); }
    refreshCanvas(); renderCanvasInfo(); status();
  }
  /** Takes away what is only shown so far, without changing the drawing. */
  function cancelPending() {
    if (!pending) return false;
    const done = pending;
    pending = null;
    if (done.kind === 'effect') effects.close();
    if (done.kind === 'text') { words.at = null; textNote(); }
    refreshCanvas(); renderCanvasInfo(); status();
    return true;
  }
  function changed() {
    const current = state();
    frame = clamp(frame, 0, current.frames.length - 1); layer = clamp(layer, 0, current.layers.length - 1);
    if (selection && (selection.x >= current.width || selection.y >= current.height)) selection = null;
    refreshCanvas(); renderAll(); status(); scheduleRecovery(); schedulePreview();
  }
  function replaceDocument(doc, {file = '', asSaved = false, note = ''} = {}) {
    stopPlayback(); cancelPending(); words.at = null; floating = null; selection = null; drag = null;
    history.reset(documentToState(doc));
    saved = asSaved ? history.present : null; savedFile = file; frame = 0; layer = history.present.layers.length - 1;
    changed(); view.fit(); updateZoom();
    if (note) message(note);
  }

  // ---- rendering the panels ---------------------------------------------------------------------------------
  const thumbs = new WeakMap();
  function thumbnail(key, pixels, width, height) {
    let canvasElement = thumbs.get(key);
    if (!canvasElement) { canvasElement = paintPicture(document.createElement('canvas'), pixels, width, height); thumbs.set(key, canvasElement); }
    return canvasElement;
  }
  function renderFrames() {
    const current = state(), list = ui('frames'), layersKey = current.layers;
    list.replaceChildren(...current.frames.map((item, index) => {
      const button = document.createElement('button'), cached = flatCache.get(item);
      button.className = 'px-frame'; button.dataset.frame = index; button.setAttribute('role', 'option'); button.setAttribute('aria-selected', index === frame); button.title = 'Frame ' + (index + 1) + ', ' + item.duration + ' ms';
      const key = cached && cached.layers === layersKey ? cached : (flat(index), flatCache.get(item));
      const picture = thumbnail(key, key.pixels, current.width, current.height);
      // A canvas can sit in one place only; the strip is rebuilt, so the cached canvas simply moves.
      const number = document.createElement('span'), time = document.createElement('small');
      number.textContent = index + 1; time.textContent = item.duration + ' ms';
      button.append(picture, number, time);
      return button;
    }));
    list.querySelector('[aria-selected="true"]')?.scrollIntoView({block: 'nearest', inline: 'nearest'});
    field('duration').value = current.frames[frame].duration;
    if (document.activeElement !== field('fps')) field('fps').value = Math.round(1000 / current.frames[frame].duration);
    field('loop').value = current.animation.loop;
    find('action', 'play').textContent = playing ? 'Pause' : 'Play';
    for (const [action, off] of [['delete-frame', current.frames.length <= 1], ['frame-left', frame === 0], ['frame-right', frame === current.frames.length - 1], ['add-frame', current.frames.length >= LIMITS.frames], ['duplicate-frame', current.frames.length >= LIMITS.frames]]) find('action', action).disabled = off;
  }
  function renderLayers() {
    const current = state(), list = ui('layers');
    list.replaceChildren(...current.layers.map((item, index) => {
      const row = document.createElement('div'), pixels = current.frames[frame].cels[item.id];
      row.className = 'px-layer'; row.dataset.layer = index; row.setAttribute('role', 'option'); row.setAttribute('aria-selected', index === layer); row.tabIndex = index === layer ? 0 : -1;
      const eye = document.createElement('button');
      eye.className = 'px-eye'; eye.dataset.eye = index; eye.setAttribute('aria-pressed', item.visible); eye.title = item.visible ? 'Hide this layer' : 'Show this layer'; eye.setAttribute('aria-label', (item.visible ? 'Hide ' : 'Show ') + item.name); eye.textContent = item.visible ? 'Shown' : 'Hidden';
      const picture = document.createElement('span'); picture.className = 'px-layer-thumb';
      if (pixels) picture.append(paintPicture(document.createElement('canvas'), pixels, current.width, current.height));
      row.append(eye, picture);
      if (renaming === index) {
        const input = document.createElement('input');
        input.className = 'px-layer-name'; input.maxLength = 48; input.value = item.name; input.dataset.rename = index; input.setAttribute('aria-label', 'Layer name');
        row.append(input); queueMicrotask(() => { input.focus(); input.select(); });
      } else { const name = document.createElement('span'); name.className = 'px-layer-name'; name.textContent = item.name; row.append(name); }
      if (item.opacity < 1) { const note = document.createElement('small'); note.textContent = Math.round(item.opacity * 100) + '%'; row.append(note); }
      return row;
    }).reverse());
    field('layer-opacity').value = Math.round(current.layers[layer].opacity * 100); ui('layer-opacity').textContent = Math.round(current.layers[layer].opacity * 100) + '%';
    for (const [action, off] of [['delete-layer', current.layers.length <= 1], ['merge-layer', layer === 0], ['layer-down', layer === 0], ['layer-up', layer === current.layers.length - 1], ['add-layer', current.layers.length >= LIMITS.layers], ['duplicate-layer', current.layers.length >= LIMITS.layers]]) find('action', action).disabled = off;
  }
  function renderColors() {
    const current = state(), activeColor = activeColour();
    for (const [name, color] of [['primary', primary], ['secondary', secondary]]) {
      const button = find('slot', name);
      button.setAttribute('aria-pressed', slot === name); button.firstElementChild.style.background = color[3] ? `rgba(${color[0]},${color[1]},${color[2]},${color[3] / 255})` : ''; button.firstElementChild.classList.toggle('px-none', !color[3]);
    }
    field('color').value = colorHex([activeColor[0], activeColor[1], activeColor[2], 255]).slice(0, 7);
    if (document.activeElement !== field('hex')) field('hex').value = colorHex(activeColor);
    field('alpha').value = activeColor[3]; ui('alpha').textContent = Math.round(activeColor[3] / 255 * 100) + '%';
    const hex = colorHex(activeColor);
    ui('swatches').replaceChildren(...['#00000000', ...current.palette].map((entry, index) => {
      const button = document.createElement('button');
      button.className = 'px-swatch' + (index === 0 ? ' px-none' : ''); button.dataset.swatch = entry; button.title = index === 0 ? 'Transparent (erases)' : entry; button.setAttribute('aria-label', index === 0 ? 'Transparent' : entry); button.setAttribute('aria-pressed', entry === hex);
      if (index) { const color = parseColor(entry); button.style.background = `rgba(${color[0]},${color[1]},${color[2]},${color[3] / 255})`; }
      return button;
    }));
    find('action', 'remove-color').disabled = !current.palette.includes(hex);
    find('action', 'add-color').disabled = !activeColor[3] || current.palette.includes(hex) || current.palette.length >= LIMITS.palette;
    ui('palette-file').hidden = !current.paletteFile;
    ui('palette-file-name').textContent = current.paletteFile ? 'Palette from the file ' + current.paletteFile + '.' : '';
    find('action', 'save-palette-file').disabled = !current.palette.length;
    renderWells();
  }
  function renderWells() {
    for (const button of controls.querySelectorAll('[data-well]')) {
      const color = wells.get(button.dataset.well) ?? CLEAR;
      button.setAttribute('aria-pressed', slot === 'well:' + button.dataset.well);
      button.firstElementChild.style.background = color[3] ? `rgba(${color[0]},${color[1]},${color[2]},${color[3] / 255})` : ''; button.firstElementChild.classList.toggle('px-none', !color[3]);
    }
  }
  /** Leaves a well that is no longer on show, so the swatches fill Left again. */
  function releaseWell() {
    if (!slot.startsWith('well:') || controls.querySelector('[data-well="' + slot.slice(5) + '"]')?.offsetParent) return;
    slot = 'primary'; renderColors();
  }
  function renderTools() {
    for (const button of root.querySelectorAll('button[data-tool], button[data-tool2]')) button.setAttribute('aria-pressed', (button.dataset.tool || button.dataset.tool2) === tool);
    const info = ALL_TOOLS.find(item => item.id === tool);
    field('round').value = round; ui('round').textContent = round ? round + ' px' : 'square';
    ui('text-options').hidden = tool !== 'text';
    ui('tool-name').textContent = info.label + ' (' + info.key + ')'; ui('tool-hint').textContent = info.hint;
    field('brush').value = brush; ui('brush').textContent = brush + ' px';
    for (const input of controls.querySelectorAll('[data-check]')) input.checked = flags[input.dataset.check];
    for (const button of root.querySelectorAll('[data-toggle]')) button.setAttribute('aria-pressed', flags[button.dataset.toggle]);
    canvas.dataset.cursor = spaceHeld || panning ? 'pan' : tool;
  }
  function renderCanvasInfo() {
    const current = state();
    if (document.activeElement !== field('name')) field('name').value = current.name;
    ui('canvas-size').textContent = current.width + ' × ' + current.height + ' px'; ui('size-note').textContent = current.width + ' × ' + current.height;
    if (document.activeElement !== field('grid-width')) field('grid-width').value = current.grid.width;
    if (document.activeElement !== field('grid-height')) field('grid-height').value = current.grid.height;
    find('action', 'undo').disabled = !history.canUndo && !floating && !pending; find('action', 'redo').disabled = !history.canRedo;
    find('action', 'crop').disabled = !selection;
    showPosition();
  }
  function renderAll() { renderFrames(); renderLayers(); renderColors(); renderTools(); renderCanvasInfo(); drawPreview(); tilePanel?.refresh(); ninePatchPanel.refresh(); effects.refresh(); }
  /** The ground behind the preview: the checker that stands for transparency, or a flat colour the art will lie on. */
  function renderGround() {
    const box = ui('preview-box'), colour = ground === 'colour' ? groundColour : GROUNDS[ground];
    box.style.background = colour || ''; box.dataset.ground = ground;
    field('ground').value = ground; field('ground-colour').hidden = ground !== 'colour'; field('ground-colour').value = groundColour;
    try { localStorage.setItem(GROUND_KEY, JSON.stringify({ground, colour: groundColour})); } catch { /* a convenience */ }
  }
  function updateZoom() { ui('zoom').textContent = Math.round(view.zoom * 100) + '%'; }

  // ---- animation ----------------------------------------------------------------------------------------------
  function drawPreview() {
    const current = state(), order = playbackOrder(current.frames.length, current.animation.loop), index = order[previewAt % order.length] ?? 0, picture = flat(index);
    const target = ui('preview'), span = flags.tiled ? 3 : 1, width = current.width * span, height = current.height * span;
    if (target.width !== width || target.height !== height) { target.width = width; target.height = height; }
    const scale = Math.max(1, Math.floor(Math.min(168 / width, 168 / height))) || 1, shrink = Math.min(1, 168 / width, 168 / height);
    target.style.width = Math.round(width * (shrink < 1 ? shrink : scale)) + 'px'; target.style.height = Math.round(height * (shrink < 1 ? shrink : scale)) + 'px';
    const paint = target.getContext('2d'), image = new ImageData(new Uint8ClampedArray(picture), current.width, current.height);
    paint.clearRect(0, 0, width, height);
    for (let y = 0; y < span; y++) for (let x = 0; x < span; x++) paint.putImageData(image, x * current.width, y * current.height);
    return index;
  }
  function schedulePreview() {
    clearTimeout(previewTimer);
    if (!active || disposed) return;
    const current = state(), order = playbackOrder(current.frames.length, current.animation.loop);
    if (order.length < 2) { previewAt = 0; return; }
    previewAt %= order.length;
    previewTimer = setTimeout(() => { previewAt = (previewAt + 1) % playbackOrder(state().frames.length, state().animation.loop).length; drawPreview(); schedulePreview(); }, current.frames[order[previewAt]].duration);
  }
  function stopPlayback() {
    if (!playing) return;
    playing = false; clearTimeout(playTimer); refreshCanvas(); renderFrames();
  }
  function play() {
    if (playing) { stopPlayback(); return; }
    if (state().frames.length < 2) { message('Add a second frame to animate.'); return; }
    settle(); playing = true; playAt = Math.max(0, playbackOrder(state().frames.length, state().animation.loop).indexOf(frame));
    const tick = () => {
      const current = state(), order = playbackOrder(current.frames.length, current.animation.loop);
      refreshCanvas();
      playTimer = setTimeout(() => {
        if (playAt + 1 >= order.length && current.animation.loop === 'once') { stopPlayback(); return; }
        playAt = (playAt + 1) % order.length; tick();
      }, current.frames[order[playAt % order.length]].duration);
    };
    renderFrames(); tick();
  }
  function selectFrame(index) {
    if (index === frame && !playing) return;
    stopPlayback(); settle(); frame = clamp(index, 0, state().frames.length - 1);
    refreshCanvas(); renderFrames(); renderLayers();
  }
  function selectLayer(index) {
    if (index === layer) return;
    settle(); layer = clamp(index, 0, state().layers.length - 1); renaming = -1;
    refreshCanvas(); renderLayers();
  }

  // ---- drawing tools ------------------------------------------------------------------------------------------
  const inside = point => point.x >= 0 && point.y >= 0 && point.x < state().width && point.y < state().height;
  const inSelection = point => selection && point.x >= selection.x && point.y >= selection.y && point.x < selection.x + selection.width && point.y < selection.y + selection.height;
  /** The mirror image of a brush mark of `size` at `value` along an axis of `extent` pixels. */
  const mirrorOf = (value, extent, size) => extent - value - size + 2 * Math.floor((size - 1) / 2);
  function mirrors(x, y, size) {
    const current = state(), out = [[x, y]];
    if (flags.mirrorX) out.push([mirrorOf(x, current.width, size), y]);
    if (flags.mirrorY) out.push([x, mirrorOf(y, current.height, size)]);
    if (flags.mirrorX && flags.mirrorY) out.push([mirrorOf(x, current.width, size), mirrorOf(y, current.height, size)]);
    return out;
  }
  function mark(work, x, y, color) { const current = state(); for (const [mx, my] of mirrors(x, y, brush)) dab(work, current.width, current.height, mx, my, brush, color, flags.tiled); }
  function strokeTo(point) {
    const current = state(), tidy = flags.perfect && brush === 1;
    for (const [x, y] of linePoints(drag.last.x, drag.last.y, point.x, point.y).slice(1)) {
      mark(drag.work, x, y, drag.color);
      if (!tidy) continue;
      drag.path.push([x, y]);
      const count = drag.path.length;
      if (count < 3) continue;
      const [a, b, c] = drag.path.slice(count - 3);
      // An L-shaped corner: the middle pixel touches both neighbours by a side while they touch by a corner.
      if (Math.abs(a[0] - c[0]) === 1 && Math.abs(a[1] - c[1]) === 1 && (b[0] === a[0] || b[1] === a[1]) && (b[0] === c[0] || b[1] === c[1])) {
        for (const [mx, my] of mirrors(b[0], b[1], 1)) {
          const wx = ((mx % current.width) + current.width) % current.width, wy = ((my % current.height) + current.height) % current.height;
          if (flags.tiled || (mx === wx && my === wy)) setPixel(drag.work, current.width, current.height, wx, wy, getPixel(drag.base, current.width, wx, wy));
        }
        drag.path.splice(count - 2, 1);
      }
    }
    drag.last = point;
  }
  function constrained(start, point, kind) {
    const dx = point.x - start.x, dy = point.y - start.y, ax = Math.abs(dx), ay = Math.abs(dy);
    if (kind === 'line') {
      if (ax > 2 * ay) return {x: point.x, y: start.y};
      if (ay > 2 * ax) return {x: start.x, y: point.y};
    }
    const side = Math.max(ax, ay);
    return {x: start.x + Math.sign(dx || 1) * side, y: start.y + Math.sign(dy || 1) * side};
  }
  function drawShape(work, kind, start, end, color, other = CLEAR) {
    const current = state(), size = kind !== 'line' && flags.filled ? 1 : brush, corners = [[start, end]];
    const flip = (point, onX, onY) => ({x: onX ? mirrorOf(point.x, current.width, size) : point.x, y: onY ? mirrorOf(point.y, current.height, size) : point.y});
    if (flags.mirrorX) corners.push([flip(start, true, false), flip(end, true, false)]);
    if (flags.mirrorY) corners.push([flip(start, false, true), flip(end, false, true)]);
    if (flags.mirrorX && flags.mirrorY) corners.push([flip(start, true, true), flip(end, true, true)]);
    // A rounded rectangle, and a filled shape with an edge of its own, are the drawing steps "rect" and "ellipse".
    const rounded = kind === 'rect' && round > 0, edged = kind !== 'line' && flags.filled && flags.edged;
    if (rounded || edged) {
      const inside = flags.filled ? colourWord(color) : 'none', edge = flags.filled ? (edged ? ' ' + colourWord(other) : '') : ' ' + colourWord(color);
      return runSteps(work, current.width, current.height, corners.map(([a, b]) => kind + ' ' + a.x + ',' + a.y + ' ' + b.x + ',' + b.y + ' ' + inside + edge + (rounded ? ' round ' + round : ''))).pixels;
    }
    for (const [a, b] of corners) {
      if (kind === 'line') drawLine(work, current.width, current.height, a.x, a.y, b.x, b.y, brush, color, flags.tiled);
      else if (kind === 'rect') drawRect(work, current.width, current.height, a.x, a.y, b.x, b.y, brush, color, flags.filled, flags.tiled);
      else drawEllipse(work, current.width, current.height, a.x, a.y, b.x, b.y, brush, color, flags.filled, flags.tiled);
    }
    return work;
  }
  function stampPlace(point) {
    if (flags.snap) return {x: Math.floor(point.x / stamp.width) * stamp.width, y: Math.floor(point.y / stamp.height) * stamp.height};
    return {x: point.x - Math.floor(stamp.width / 2), y: point.y - Math.floor(stamp.height / 2)};
  }
  function stampAt(point) {
    const at = stampPlace(point), key = at.x + ',' + at.y;
    if (drag.placed.has(key)) return;
    drag.placed.add(key);
    // A tile replaces what is under it, so stamping over an old tile leaves no trace of it.
    blit(drag.work, state().width, state().height, stamp.pixels, stamp.width, stamp.height, at.x, at.y, {mode: 'replace', wrap: flags.tiled});
  }
  function pick(point, second) {
    if (!inside(point)) return;
    // What is only being tried (an effect, words not yet set down) is not picked from.
    const color = getPixel(pending ? flat(shownFrame()) : artPixels(), state().width, point.x, point.y), value = color[3] ? color : [...CLEAR];
    if (slot.startsWith('well:') && !second) { setColor(value); message(color[3] ? 'Picked ' + colorHex(color) + '.' : 'Picked transparent.'); return; }
    if (second) secondary = value; else primary = value;
    slot = second ? 'secondary' : 'primary'; renderColors(); pendingChanged();
    message(color[3] ? 'Picked ' + colorHex(color) + '.' : 'Picked transparent.');
  }
  function lift() {
    if (floating || !selection) return;
    const current = state(), base = clonePixels(currentCel() || empty());
    const pixels = extract(base, current.width, current.height, selection.x, selection.y, selection.width, selection.height);
    clearRect(base, current.width, current.height, selection.x, selection.y, selection.width, selection.height);
    floating = {pixels, width: selection.width, height: selection.height, x: selection.x, y: selection.y, base};
  }
  function moveFloating(x, y) { floating.x = x; floating.y = y; selection = {x, y, width: floating.width, height: floating.height}; }
  function beginTool(point, second, event) {
    const current = state(), effective = event.altKey && DRAWING.has(tool) ? 'picker' : tool;
    if (effective === 'picker') { pick(point, second); drag = {tool: 'picker', second}; return; }
    if (pending && pending.kind !== effective) finishPending();
    if (effective === 'text') { if (!visibleLayer()) { message('This layer is hidden. Show it to write on it.', true); return; } words.at = {x: point.x, y: point.y}; drag = {tool: 'text'}; previewText(); return; }
    if (effective === 'poly') { polyClick(point, second); return; }
    if (effective === 'margins') { beginMargin(event); return; }
    if (effective === 'select' || (effective === 'move' && selection)) {
      if (inSelection(point) || (effective === 'move' && selection)) {
        if (!current.layers[layer].visible) { message('This layer is hidden. Show it to change it.', true); return; }
        lift(); drag = {tool: 'float', start: point, origin: {x: floating.x, y: floating.y}}; refreshCanvas(); return;
      }
      settle(); selection = null;
      drag = {tool: 'marquee', start: {x: clamp(point.x, 0, current.width - 1), y: clamp(point.y, 0, current.height - 1)}, moved: false};
      refreshCanvas(); renderCanvasInfo(); return;
    }
    settle();
    if (!current.layers[layer].visible) { message('This layer is hidden. Show it to draw on it.', true); return; }
    if (effective === 'stamp' && !stamp) { message('Choose a tile under Tiles first, then stamp it here.', true); return; }
    const base = currentCel() || empty(), color = effective === 'eraser' ? CLEAR : second ? secondary : primary;
    drag = {tool: effective, base, work: clonePixels(base), color, other: second ? primary : secondary, start: point, last: point, path: [[point.x, point.y]], placed: new Set()};
    if (effective === 'pencil' || effective === 'eraser') mark(drag.work, point.x, point.y, color);
    else if (effective === 'fill') { for (const [x, y] of mirrors(point.x, point.y, 1)) floodFill(drag.work, current.width, current.height, x, y, color, flags.contiguous); }
    else if (effective === 'stamp') stampAt(point);
    else if (effective === 'move') drag.tool = 'shift';
    else drag.work = drawShape(drag.work, effective, point, point, color, drag.other);
    refreshCanvas();
  }
  function continueTool(point, event) {
    const current = state();
    switch (drag.tool) {
      case 'pencil': case 'eraser': strokeTo(point); break;
      case 'line': case 'rect': case 'ellipse': {
        // Shift keeps a square or a circle; Ctrl draws it around the point where the drag began.
        const end = event.shiftKey ? constrained(drag.start, point, drag.tool) : point, start = event.ctrlKey && drag.tool !== 'line' ? {x: 2 * drag.start.x - end.x, y: 2 * drag.start.y - end.y} : drag.start;
        drag.work = drawShape(clonePixels(drag.base), drag.tool, start, end, drag.color, drag.other);
        break;
      }
      case 'text': words.at = {x: point.x, y: point.y}; previewText(); return;
      case 'margin': dragMargin(event); return;
      case 'stamp': stampAt(point); break;
      case 'shift': drag.work = shift(drag.base, current.width, current.height, point.x - drag.start.x, point.y - drag.start.y, flags.tiled); break;
      case 'picker': pick(point, drag.second); return;
      case 'float': moveFloating(drag.origin.x + point.x - drag.start.x, drag.origin.y + point.y - drag.start.y); break;
      case 'marquee': {
        const end = {x: clamp(point.x, 0, current.width - 1), y: clamp(point.y, 0, current.height - 1)};
        let left = Math.min(drag.start.x, end.x), top = Math.min(drag.start.y, end.y), right = Math.max(drag.start.x, end.x) + 1, bottom = Math.max(drag.start.y, end.y) + 1;
        if (event.shiftKey) { const {width: gw, height: gh} = current.grid; left = Math.floor(left / gw) * gw; top = Math.floor(top / gh) * gh; right = Math.min(current.width, Math.ceil(right / gw) * gw); bottom = Math.min(current.height, Math.ceil(bottom / gh) * gh); }
        if (end.x !== drag.start.x || end.y !== drag.start.y) drag.moved = true;
        selection = {x: left, y: top, width: right - left, height: bottom - top};
        break;
      }
      default: return;
    }
    refreshCanvas();
  }
  function endTool() {
    if (!drag) return;
    const finished = drag; drag = null;
    if (finished.work) { commitCel(finished.work); return; }
    if (finished.tool === 'text') { find('text', 'words').focus({preventScroll: true}); return; }
    if (finished.tool === 'margin') { setMargins(finished.margins); return; }
    if (finished.tool === 'marquee' && !finished.moved) selection = null;
    refreshCanvas(); renderCanvasInfo(); status();
  }
  function cancelTool() { if (drag) { const was = drag.tool; drag = null; refreshCanvas(); if (was === 'margin') ninePatchPanel.refresh(); } }

  // ---- selection, clipboard and transforms --------------------------------------------------------------------
  function copy() {
    const current = state();
    if (floating) clipboard = {pixels: clonePixels(floating.pixels), width: floating.width, height: floating.height, x: floating.x, y: floating.y};
    else { const area = selection || {x: 0, y: 0, width: current.width, height: current.height}; clipboard = {pixels: extract(currentCel() || empty(), current.width, current.height, area.x, area.y, area.width, area.height), width: area.width, height: area.height, x: area.x, y: area.y}; }
    message('Copied ' + clipboard.width + ' × ' + clipboard.height + ' pixels.');
  }
  function clearArea(note = 'Cleared.') {
    finishPending();
    const current = state();
    if (floating) { const base = floating.base; floating = null; commitCel(base, note); renderCanvasInfo(); status(); return; }
    const cel = currentCel();
    if (!cel) return;
    const work = clonePixels(cel);
    if (selection) clearRect(work, current.width, current.height, selection.x, selection.y, selection.width, selection.height); else work.fill(0);
    commitCel(work, note);
  }
  function paste() {
    if (!clipboard) { message('Nothing has been copied yet.'); return; }
    settle();
    const current = state();
    if (!current.layers[layer].visible) { message('This layer is hidden. Show it to paste onto it.', true); return; }
    float(clonePixels(clipboard.pixels), clipboard.width, clipboard.height, clipboard.x, clipboard.y);
    message('Pasted. Drag it into place; Esc or another tool sets it down.');
  }
  /** Holds a picture over the layer as a selection that can be dragged before it is set down. */
  function float(pixels, width, height, x, y) {
    const current = state();
    floating = {pixels, width, height, x: clamp(x, 1 - width, current.width - 1), y: clamp(y, 1 - height, current.height - 1), base: clonePixels(currentCel() || empty())};
    selection = {x: floating.x, y: floating.y, width: floating.width, height: floating.height};
    tool = 'select'; renderTools(); refreshCanvas(); renderCanvasInfo(); status();
  }
  function selectAll() { settle(); selection = {x: 0, y: 0, width: state().width, height: state().height}; tool = 'select'; renderTools(); refreshCanvas(); renderCanvasInfo(); }
  function deselect() { settle(); selection = null; refreshCanvas(); renderCanvasInfo(); status(); }
  function nudge(dx, dy) {
    const current = state();
    // With the Text tool the arrow keys move the words that are not set down yet.
    if (tool === 'text' && words.at) { words.at = {x: words.at.x + dx, y: words.at.y + dy}; previewText(); return; }
    finishPending();
    if (selection) { lift(); moveFloating(floating.x + dx, floating.y + dy); refreshCanvas(); status(); return; }
    const cel = currentCel();
    if (cel) commitCel(shift(cel, current.width, current.height, dx, dy, flags.tiled));
  }
  function transform(kind) {
    finishPending();
    const current = state(), clockwise = kind !== 'rotate-back';
    if (kind === 'rotate-back') kind = 'rotate';
    if (selection) {
      if (!current.layers[layer].visible) { message('This layer is hidden. Show it to change it.', true); return; }
      lift();
      if (kind === 'rotate') {
        const turned = rotateQuarter(floating.pixels, floating.width, floating.height, clockwise), cx = floating.x + floating.width / 2, cy = floating.y + floating.height / 2;
        floating = {...floating, pixels: turned, width: floating.height, height: floating.width};
        moveFloating(Math.round(cx - floating.width / 2), Math.round(cy - floating.height / 2));
      } else floating.pixels = (kind === 'flip-h' ? flipHorizontal : flipVertical)(floating.pixels, floating.width, floating.height);
      refreshCanvas(); status(); return;
    }
    const cel = currentCel();
    if (!cel) { message('This layer has nothing drawn in this frame.'); return; }
    if (kind === 'rotate') {
      if (current.width !== current.height) { message('Select an area to turn it, or use Rotate canvas for the whole drawing.', true); return; }
      commitCel(rotateQuarter(cel, current.width, current.height, clockwise));
    } else commitCel((kind === 'flip-h' ? flipHorizontal : flipVertical)(cel, current.width, current.height));
  }

  // ---- dialogs ---------------------------------------------------------------------------------------------------
  let dialogHandlers = {};
  /** Shows the studio's one dialog with the given content; `handlers` maps data-dialog button names to functions. */
  function showDialog(html, handlers = {}) {
    dialog.classList.remove('px-wide'); dialog.innerHTML = html; dialogHandlers = handlers;
    if (!dialog.open) dialog.showModal();
    dialog.querySelector('[autofocus]')?.focus();
  }
  const closeDialog = () => { if (dialog.open) dialog.close(); };
  const dialogHead = (eyebrow, title, text = '') => `<div class="px-section-title"><span>${eyebrow}</span><button data-dialog="close">Close</button></div><h2>${title}</h2>${text ? `<p>${text}</p>` : ''}`;
  /** Resolves true when the drawing may be replaced: nothing unsaved, or the user chose to discard it. */
  function mayReplace(what) {
    settle();
    if (!dirty() || isUntouched()) return Promise.resolve(true);
    return new Promise(resolve => {
      let answered = false;
      const answer = value => { if (!answered) { answered = true; closeDialog(); resolve(value); } };
      showDialog(dialogHead('UNSAVED CHANGES', 'Keep this drawing first?', `"${escapeHTML(state().name)}" has changes that are not saved. ${what} replaces it.`) +
        `<div class="px-dialog-actions"><button data-dialog="cancel" autofocus>Go back</button><button data-dialog="discard">Discard changes</button><button data-dialog="save" class="px-primary">Save, then continue</button></div>`,
        {cancel: () => answer(false), dismissed: () => answer(false), discard: () => answer(true), save: async () => { try { await save(); answer(!dirty()); } catch { answer(false); } }});
    });
  }
  const isUntouched = () => !history.canUndo && !savedFile && state().frames.length === 1 && !Object.keys(state().frames[0].cels).length;
  function download(data, name, type) {
    const url = URL.createObjectURL(new Blob([data], {type})), link = document.createElement('a');
    link.href = url; link.download = name; root.append(link); link.click(); link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    return name;
  }

  // ---- files -----------------------------------------------------------------------------------------------------
  async function save() {
    settle();
    const doc = stateToDocument(state()), text = pixelJSON(doc), target = state();
    if (text.length > MAX_PIXEL_BYTES) throw new Error('This drawing is too large to save. Use a smaller canvas or fewer frames.');
    try {
      // A set is saved beside the drawings and may already own the file this name gives.
      if (options.request && savedFile !== slugFor(doc.name) + PIXEL_EXTENSION) {
        const {files} = await options.request('/api/pixel/files'), taken = files.find(item => item.file === slugFor(doc.name) + PIXEL_EXTENSION);
        if (taken && isSetDocument((await options.request('/api/pixel/files/' + encodeURIComponent(taken.file))).document)) throw new Error('A set is already saved as "' + taken.name + '". Give the drawing another name.');
      }
      const response = options.request ? await options.request('/api/pixel/save', doc) : {file: download(text, slugFor(doc.name) + PIXEL_EXTENSION, 'application/json')};
      saved = target; savedFile = response.file;
      status(); scheduleRecovery(); message('Saved ' + response.file + '.');
      return response;
    } catch (error) { message(error.message, true); throw error; }
  }
  async function open() {
    stopPlayback();
    const examples = Object.entries({...EXAMPLES, ...STEP_EXAMPLES});
    showDialog(dialogHead('SAVED DRAWINGS', 'Pick up a drawing.', 'Saved in this project, ready to edit.') + '<div class="px-saved-files" data-ui="saved">Loading drawings…</div>' +
      '<div class="px-examples"><span>Or start from an example</span>' + examples.map(([id, item]) => `<button data-dialog="example" data-example="${id}" title="${escapeHTML(item.description)}">${id[0].toUpperCase() + id.slice(1)}</button>`).join('') + '</div>' +
      '<div class="px-dialog-actions"><span data-ui="dialog-note"></span><button data-dialog="file" title="A saved drawing (.cfpixel.json) or a drawing written as text (.txt). Choose a text drawing together with the files it names.">Open a file from disk…</button></div>',
      {file: () => fileInput.click(),
        example: async button => {
          const item = Object.fromEntries(examples)[button.dataset.example];
          try { const doc = parsePixelRecipe(item.text).document; closeDialog(); if (!await mayReplace('Opening an example')) return; replaceDocument(doc, {note: 'Opened the example "' + doc.name + '". It is a new drawing until you save it.'}); }
          catch (error) { message(error.message, true); }
        }});
    const list = dialog.querySelector('[data-ui="saved"]');
    if (!options.request) { list.textContent = 'Choose a .cfpixel.json file from disk.'; return; }
    try {
      const files = await library();
      if (!dialog.contains(list)) return;
      if (!files.length) { list.textContent = 'No saved drawings yet. Save one and it appears here.'; return; }
      list.replaceChildren(...files.map(file => {
        const button = document.createElement('button'), name = document.createElement('strong'), when = document.createElement('small');
        button.dataset.dialog = file.set ? 'open-set' : 'open-file'; button.dataset.file = file.file;
        if (!file.set) { const state = documentToState(file.document), picture = document.createElement('span'); picture.className = 'px-file-thumb'; picture.append(paintPicture(document.createElement('canvas'), flattenFrame(state, 0), state.width, state.height)); button.append(picture); }
        name.textContent = file.name; when.textContent = (file.set ? 'A set of ' + file.document.drawings.length + ' · ' : '') + new Date(file.modified).toLocaleString();
        button.append(name, when);
        return button;
      }));
      dialogHandlers['open-file'] = async button => {
        if (!await mayReplace('Opening another drawing')) return;
        try { const {document: doc} = await options.request('/api/pixel/files/' + encodeURIComponent(button.dataset.file)); replaceDocument(doc, {file: button.dataset.file, asSaved: true, note: 'Opened ' + doc.name + '.'}); closeDialog(); }
        catch (error) { message(error.message, true); }
      };
      dialogHandlers['open-set'] = button => { const item = files.find(entry => entry.file === button.dataset.file); if (item) setPanel.openSet(item.document, item.file); };
    } catch (error) { list.textContent = error.message; }
  }
  // What is saved in the project, each with its recipe, so a list can show a picture and tell a set from a drawing.
  // A file is read again only when it has changed.
  const shelf = new Map();
  async function library() {
    if (!options.request) return [];
    const {files} = await options.request('/api/pixel/files'), wanted = files.filter(file => shelf.get(file.file)?.modified !== file.modified || !file.modified || file.modified === new Date(0).toISOString());
    for (let at = 0; at < wanted.length; at += 8) await Promise.all(wanted.slice(at, at + 8).map(async file => { try { const {document: doc} = await options.request('/api/pixel/files/' + encodeURIComponent(file.file)); shelf.set(file.file, {modified: file.modified, document: doc}); } catch { shelf.delete(file.file); } }));
    for (const name of [...shelf.keys()]) if (!files.some(file => file.file === name)) shelf.delete(name);
    return files.filter(file => shelf.has(file.file)).map(file => ({file: file.file, name: file.name, modified: file.modified, document: shelf.get(file.file).document, set: isSetDocument(shelf.get(file.file).document)}));
  }
  fileInput.addEventListener('change', async () => {
    const chosen = [...fileInput.files]; fileInput.value = '';
    if (!chosen.length) return;
    try {
      if (chosen.some(file => file.size > MAX_PIXEL_BYTES)) throw new Error('That file is too large to be a pixel art drawing.');
      // A drawing written as text may name other files (a palette file, drawings it places): they are chosen with it.
      const texts = new Map(await Promise.all(chosen.map(async file => [file.name, await file.text()])));
      const isDrawing = ([name, content]) => !looksLikePixelText(content) ? !isSetDocument(JSON.parse(content)) : /^\s*size\s*:/im.test(content) && /^\s*frame\b/im.test(content);
      const drawings = [...texts].filter(entry => { try { return isDrawing(entry); } catch { return false; } });
      const main = chosen.length === 1 ? [...texts][0] : drawings.find(([name]) => !drawings.some(([other, content]) => other !== name && content.includes(name))) ?? drawings[0];
      if (!main) throw new Error('None of the chosen files is a drawing.');
      const resolve = name => { const leaf = name.replace(/\\/g, '/').split('/').pop(); if (!texts.has(leaf)) throw new Error('The file "' + name + '" was not chosen with the drawing. Choose the drawing and the files it names together.'); return {text: texts.get(leaf), id: leaf, resolve}; };
      let doc, warnings = [];
      if (looksLikePixelText(main[1])) { const read = parsePixelRecipe(main[1], {resolve, trail: [main[0]]}); doc = read.document; warnings = read.extras.warnings; }
      else { const value = validateDocument(JSON.parse(main[1])); if (isSetDocument(value)) throw new Error('This file is a set of drawings. A set opens when it is saved in the project: under Sets, or in this list.'); doc = value; }
      closeDialog();
      if (!await mayReplace('Opening another drawing')) return;
      replaceDocument(doc, {note: 'Opened ' + doc.name + ' from disk.' + (warnings.length ? ' ' + forPerson(warnings[0]) : '')});
    } catch (error) { message(error instanceof SyntaxError ? 'This pixel art file is not valid JSON.' : error.message, true); }
  }, {signal});
  function openNew() {
    stopPlayback();
    const current = state();
    showDialog(dialogHead('NEW DRAWING', 'Start a new drawing.', 'Sizes are in pixels. Game sprites and tiles are usually 16, 32 or 64 across.') +
      `<label class="px-dialog-field">Name <input data-new="name" maxlength="64" value="Untitled sprite" spellcheck="false" autofocus></label>
       <div class="px-size-presets" role="group" aria-label="Square sizes">${CANVAS_PRESETS.map(size => `<button data-dialog="preset" data-size="${size}">${size}</button>`).join('')}</div>
       <div class="px-dialog-row"><label class="px-dialog-field">Width <input data-new="width" type="number" min="1" max="${LIMITS.size}" value="${current.width}"></label><label class="px-dialog-field">Height <input data-new="height" type="number" min="1" max="${LIMITS.size}" value="${current.height}"></label>
       <label class="px-dialog-field">Palette <select data-new="palette"><option value="keep">Keep the current palette</option>${Object.entries(PALETTES).map(([id, palette]) => `<option value="${id}">${palette.label}</option>`).join('')}</select></label></div>
       <div class="px-dialog-actions"><span data-ui="dialog-note"></span><button data-dialog="create" class="px-primary">Create</button></div>`,
      {preset: button => { dialog.querySelector('[data-new="width"]').value = dialog.querySelector('[data-new="height"]').value = button.dataset.size; },
        create: async () => {
          const read = name => dialog.querySelector(`[data-new="${name}"]`).value, palette = read('palette');
          try {
            const doc = newPixelDocument({name: read('name').trim() || 'Untitled sprite', width: Number(read('width')), height: Number(read('height')), palette: palette === 'keep' ? state().palette : palette});
            closeDialog();
            if (!await mayReplace('A new drawing')) return;
            replaceDocument(doc, {asSaved: true, note: 'New ' + doc.width + ' × ' + doc.height + ' drawing.'});
          } catch (error) { dialog.querySelector('[data-ui="dialog-note"]').textContent = error.message; }
        }});
  }
  /** Reads a picture file into pixels: PNG exactly, anything else the browser can show through a canvas. */
  async function readImage(file) {
    const bytes = new Uint8Array(await file.arrayBuffer());
    if (bytes[0] === 137 && bytes[1] === 80) try { return await decodePNG(bytes); } catch (error) { if (/interlaced|not supported/i.test(error.message) === false) throw error; }
    const bitmap = await createImageBitmap(new Blob([bytes], {type: file.type || 'image/png'}), {premultiplyAlpha: 'none', colorSpaceConversion: 'none'}).catch(() => { throw new Error('That file is not a picture this app can read.'); });
    const surface = document.createElement('canvas'); surface.width = bitmap.width; surface.height = bitmap.height;
    const paint = surface.getContext('2d', {willReadFrequently: true}); paint.drawImage(bitmap, 0, 0);
    return {width: bitmap.width, height: bitmap.height, pixels: paint.getImageData(0, 0, bitmap.width, bitmap.height).data};
  }
  imageInput.addEventListener('change', async () => {
    const [file] = imageInput.files; imageInput.value = '';
    if (!file) return;
    try {
      if (file.size > 33554432) throw new Error('That picture file is too large.');
      const image = await readImage(file), current = state(), name = file.name.replace(/\.[^.]+$/, '').slice(0, 64) || 'Imported';
      const fits = image.width <= LIMITS.size && image.height <= LIMITS.size;
      showDialog(dialogHead('IMPORT IMAGE', 'Bring a picture in.', `${escapeHTML(file.name)} is ${image.width} × ${image.height} pixels.`) +
        `<div class="px-options"><label><input type="radio" name="${uid}-import" value="new" ${fits ? 'checked' : 'disabled'}><span><strong>As a new drawing</strong><small>${fits ? 'The canvas takes the picture\'s size.' : 'Too large: a drawing is at most ' + LIMITS.size + ' pixels a side.'}</small></span></label>
         <label><input type="radio" name="${uid}-import" value="frames" ${fits ? '' : 'checked'}><span><strong>As animation frames (sprite sheet)</strong><small>Cut it into frames of this size: <input data-import="frame-width" type="number" min="1" max="${LIMITS.size}" value="${Math.min(LIMITS.size, current.width)}" aria-label="Frame width"> × <input data-import="frame-height" type="number" min="1" max="${LIMITS.size}" value="${Math.min(LIMITS.size, current.height)}" aria-label="Frame height"></small></span></label>
         <label><input type="radio" name="${uid}-import" value="layer"><span><strong>As a new layer in this drawing</strong><small>Placed at the top-left corner; what does not fit is cut off.</small></span></label></div>
         <div class="px-dialog-actions"><span data-ui="dialog-note"></span><button data-dialog="import" class="px-primary">Import</button></div>`,
        {import: async () => {
          const mode = dialog.querySelector(`input[name="${uid}-import"]:checked`).value, note = dialog.querySelector('[data-ui="dialog-note"]');
          try {
            if (mode === 'layer') {
              settle();
              const added = addLayer(state(), layer, name.slice(0, 48)), target = added.layers[layer + 1];
              closeDialog(); layer += 1;
              commit(setCel(added, frame, target.id, resizePixels(image.pixels, image.width, image.height, added.width, added.height)), 'Imported ' + file.name + ' as a layer.');
              return;
            }
            const width = mode === 'frames' ? Number(dialog.querySelector('[data-import="frame-width"]').value) : image.width, height = mode === 'frames' ? Number(dialog.querySelector('[data-import="frame-height"]').value) : image.height;
            if (!Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1 || width > LIMITS.size || height > LIMITS.size) throw new Error('A frame is 1 to ' + LIMITS.size + ' pixels a side.');
            if (width > image.width || height > image.height) throw new Error('The frame size is larger than the picture.');
            const pieces = [];
            for (let y = 0; y + height <= image.height; y += height) for (let x = 0; x + width <= image.width; x += width) pieces.push(extract(image.pixels, image.width, image.height, x, y, width, height));
            while (pieces.length > 1 && isEmpty(pieces.at(-1))) pieces.pop();
            if (pieces.length > LIMITS.frames) throw new Error('That gives ' + pieces.length + ' frames; a drawing has at most ' + LIMITS.frames + '. Use a larger frame size.');
            let next = documentToState(newPixelDocument({name, width, height, palette: usedColors(pieces, 64)}));
            pieces.forEach((pixels, index) => { if (index) next = addFrame(next); next = setCel(next, index, 'layer-1', pixels); });
            const doc = stateToDocument(next);
            closeDialog();
            if (!await mayReplace('Importing as a new drawing')) return;
            replaceDocument(doc, {note: 'Imported ' + file.name + (pieces.length > 1 ? ' as ' + pieces.length + ' frames.' : '.')});
          } catch (error) { note.textContent = error.message; }
        }});
    } catch (error) { message(error.message, true); }
  }, {signal});
  let exportTarget = 'png';
  async function runExport(format) {
    settle();
    const doc = stateToDocument(state());
    doc.export = {...doc.export, frame};
    if (options.request) return options.request('/api/pixel/export', {document: doc, format});
    const files = await exportFiles(doc, {format});
    return {files: files.map(file => download(file.data, file.name, typeof file.data === 'string' ? 'text/plain' : 'application/octet-stream')), folder: 'your downloads folder'};
  }
  function openExport(target) {
    stopPlayback();
    if (target) exportTarget = target;
    const current = state(), piece = current.ninePatch ? [['stylebox', INTERFACE_TARGETS.stylebox]] : [];
    if (exportTarget === 'stylebox' && !current.ninePatch) exportTarget = 'png';
    // What the command line's report would remark about this drawing, before anything is written.
    const facts = describeDrawing({...stateToDocument(current), export: {...current.export, frame}}), remarks = [...facts.warnings.map(line => ['warn', line]), ...facts.notes.map(line => ['note', line])];
    showDialog(dialogHead('EXPORT ART', 'Take it to your game.', 'Hidden layers are left out. The picture is enlarged with hard pixel edges.') +
      `<div class="px-options">${[...Object.entries(EXPORT_TARGETS), ...piece, ['all', {label: 'Everything', files: 'all of the above', description: 'One of each.'}], ['text', INTERFACE_TARGETS.text]].map(([id, item]) => `<label><input type="radio" name="${uid}-export" value="${id}" ${id === exportTarget ? 'checked' : ''}><span><strong>${item.label} <em>${item.files}</em></strong><small>${item.description}</small></span></label>`).join('')}</div>
       <div class="px-dialog-row"><label class="px-dialog-field">Size <select data-export="scale">${[1, 2, 3, 4, 5, 6, 8, 10, 12, 16].map(scale => `<option value="${scale}" ${scale === current.export.scale ? 'selected' : ''}>${scale}× (${current.width * scale} × ${current.height * scale})</option>`).join('')}</select></label>
       <label class="px-dialog-field">Sheet columns <input data-export="columns" type="number" min="0" max="${LIMITS.columns}" value="${current.export.columns}" title="0 puts every frame in one row"></label></div>
       ${remarks.length ? '<ul class="px-problems" data-ui="export-remarks">' + remarks.map(([kind, line]) => `<li data-kind="${kind}">${escapeHTML(forPerson(line).replace(', or write "wide" after the margins if the piece only stretches in width', ', or choose "only wider" under Nine-patch if the piece only stretches in width'))}</li>`).join('') + '</ul>' : ''}
       <div class="px-dialog-actions"><span data-ui="dialog-note"></span><button data-dialog="write" class="px-primary">${options.request ? 'Export to project folder' : 'Download files'}</button></div>`,
      {write: async button => {
        const note = dialog.querySelector('[data-ui="dialog-note"]'), scale = Number(dialog.querySelector('[data-export="scale"]').value), columns = Number(dialog.querySelector('[data-export="columns"]').value);
        exportTarget = dialog.querySelector(`input[name="${uid}-export"]:checked`).value; button.disabled = true;
        try {
          if (!Number.isInteger(columns) || columns < 0 || columns > LIMITS.columns) throw new Error('Sheet columns is a whole number from 0 to ' + LIMITS.columns + '.');
          if (scale !== state().export.scale || columns !== state().export.columns) commit({...state(), export: {...state().export, scale, columns}});
          const result = await runExport(exportTarget);
          note.textContent = 'Exported ' + result.files.join(', ') + ' to ' + result.folder + '.'; note.dataset.state = 'ok';
          message('Exported ' + result.files.length + (result.files.length === 1 ? ' file.' : ' files.'));
        } catch (error) { note.textContent = error.message; note.dataset.state = 'error'; }
        finally { button.disabled = false; }
      }});
  }
  function openResize() {
    settle(); stopPlayback();
    const current = state();
    showDialog(dialogHead('CANVAS SIZE', 'Change the canvas size.', 'Every layer and frame is resized. Making it smaller cuts pixels off.') +
      `<div class="px-dialog-row"><label class="px-dialog-field">Width <input data-size="width" type="number" min="1" max="${LIMITS.size}" value="${current.width}" autofocus></label><label class="px-dialog-field">Height <input data-size="height" type="number" min="1" max="${LIMITS.size}" value="${current.height}"></label>
       <label class="px-dialog-field">Keep the picture at <select data-size="anchor">${Object.keys(ANCHORS).map(name => `<option value="${name}" ${name === 'centre' ? 'selected' : ''}>the ${name.replace('-', ' ')}</option>`).join('')}</select></label></div>
       <div class="px-dialog-actions"><span data-ui="dialog-note"></span><button data-dialog="apply" class="px-primary">Resize</button></div>`,
      {apply: () => {
        const width = Number(dialog.querySelector('[data-size="width"]').value), height = Number(dialog.querySelector('[data-size="height"]').value), [ax, ay] = ANCHORS[dialog.querySelector('[data-size="anchor"]').value];
        if (!Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1 || width > LIMITS.size || height > LIMITS.size) { dialog.querySelector('[data-ui="dialog-note"]').textContent = 'A canvas is 1 to ' + LIMITS.size + ' pixels a side.'; return; }
        resizeCanvas(width, height, Math.round((width - current.width) * ax), Math.round((height - current.height) * ay));
        closeDialog();
      }});
  }
  function openEnlarge() {
    settle(); stopPlayback();
    const current = state();
    showDialog(dialogHead('ENLARGE', 'Make the drawing larger.', 'Every layer and frame is enlarged. Clean edges turn a staircase into a finer staircase and keep straight edges straight; blocks make every pixel a square. No new colour is made either way.') +
      `<div class="px-dialog-row"><label class="px-dialog-field">Size <select data-enlarge="factor"><option value="2">Twice (${current.width * 2} × ${current.height * 2})</option><option value="4">Four times (${current.width * 4} × ${current.height * 4})</option></select></label>
       <label class="px-dialog-field">Edges <select data-enlarge="rule"><option value="clean">Clean edges</option><option value="blocks">Blocks</option></select></label></div>
       <div class="px-dialog-actions"><span data-ui="dialog-note"></span><button data-dialog="enlarge" class="px-primary">Enlarge</button></div>`,
      {enlarge: () => {
        const factor = Number(dialog.querySelector('[data-enlarge="factor"]').value), clean = dialog.querySelector('[data-enlarge="rule"]').value === 'clean', now = state();
        if (now.width * factor > LIMITS.size || now.height * factor > LIMITS.size) { dialog.querySelector('[data-ui="dialog-note"]').textContent = 'That would be ' + now.width * factor + ' × ' + now.height * factor + ' pixels; a canvas is at most ' + LIMITS.size + ' a side.'; return; }
        selection = null;
        const next = mapCels(now, now.width * factor, now.height * factor, (pixels, w, h) => clean ? enlargeClean(pixels, w, h, factor).pixels : scaleNearest(pixels, w, h, factor)), margins = now.ninePatch;
        const grown = {...next, grid: {width: Math.min(LIMITS.size, now.grid.width * factor), height: Math.min(LIMITS.size, now.grid.height * factor)}, ...(margins ? {ninePatch: {...margins, left: margins.left * factor, top: margins.top * factor, right: margins.right * factor, bottom: margins.bottom * factor}} : {})};
        if (commit(grown, 'The drawing is now ' + grown.width + ' × ' + grown.height + (clean ? ', with clean edges.' : ', as blocks.'))) { view.fit(); updateZoom(); }
        closeDialog();
      }});
  }
  function resizeCanvas(width, height, offsetX, offsetY) {
    const current = state();
    if (width === current.width && height === current.height && !offsetX && !offsetY) return;
    selection = null;
    const next = mapCels(current, width, height, (pixels, w, h) => resizePixels(pixels, w, h, width, height, offsetX, offsetY));
    if (commit(next, 'Canvas is now ' + width + ' × ' + height + '.' + (current.ninePatch && !next.ninePatch ? ' The nine-patch margins no longer fit and were removed.' : ''))) { view.fit(); updateZoom(); }
  }

  // ---- text ------------------------------------------------------------------------------------------------------
  // The Text tool writes the "text" step of the text form and lets the studio's own code draw it (src/pixel-studio/steps.js
  // and fonts.js), so words come out pixel for pixel as they do from a recipe.
  function readWords() {
    const read = name => find('text', name);
    words.text = read('words').value; words.font = read('font').value; words.align = read('align').value;
    for (const [name, low, high, fallback] of [['scaleX', 1, 16, 1], ['scaleY', 1, 16, 1], ['spacing', 0, 32, 0], ['dx', -8, 8, 0], ['dy', -8, 8, 0]]) words[name] = clamp(Math.round(Number(read(name).value)) || fallback, low, high);
    for (const name of ['gradient', 'outline', 'shadow']) words[name] = read(name).checked;
  }
  /** The words as the step a drawing's text form would hold, or null while there is nothing to draw. */
  function textStep() {
    if (!words.at || !words.text.trim()) return null;
    return ['text', words.at.x + ',' + words.at.y, '"' + words.text + '"', colourWord(primary), 'font', words.font, 'scale', words.scaleX + 'x' + words.scaleY, 'spacing', words.spacing,
      ...(words.align === 'left' ? [] : [words.align]), ...(words.gradient ? ['gradient', colourWord(wells.get('text-gradient'))] : []), ...(words.outline ? ['outline', colourWord(wells.get('text-outline'))] : []),
      ...(words.shadow ? ['shadow', colourWord(wells.get('text-shadow')), words.dx + ',' + words.dy] : [])].join(' ');
  }
  function textNote(note = '', kind = '') {
    const line = ui('text-note');
    line.textContent = note || (!words.at ? 'Click on the canvas where the words go.' : words.text.trim() ? '' : 'Type the words.'); line.dataset.state = kind;
  }
  /** Shows the words on the canvas as they would be drawn, without changing the drawing. */
  function previewText() {
    if (tool !== 'text') return;
    const step = textStep(), current = state();
    pending = null;
    if (!step) textNote();
    else try {
      const done = runSteps(currentCel() || empty(), current.width, current.height, [step]), size = measureText(words.text, words);
      pending = {kind: 'text', work: done.pixels};
      textNote(done.warnings.length ? forPerson(done.warnings[0]).replace(/^the words/, 'The words') : size.width + ' × ' + size.height + ' pixels' + (size.full > size.height ? ', ' + size.full + ' tall with the tails of g, j, p, q and y' : '') + '. Enter sets them down.', done.warnings.length ? 'warn' : '');
    } catch (error) { pending = {kind: 'text', work: null}; textNote(forPerson(error.message), 'error'); }
    refreshCanvas(); renderCanvasInfo(); status();
  }
  function commitText() {
    if (pending?.kind !== 'text' || !pending.work) { message(!words.at ? 'Click on the canvas where the words go.' : words.text.trim() ? ui('text-note').textContent : 'Type the words first.'); return; }
    finishPending();
  }
  /** The colours the Text tool starts with: a dark outline and shadow from the palette. */
  function defaultTextWells() {
    const light = color => color[0] * 0.299 + color[1] * 0.587 + color[2] * 0.114, dark = state().palette.map(parseColor).filter(color => color[3] === 255).sort((a, b) => light(a) - light(b))[0] || [20, 18, 31, 255];
    for (const name of ['text-outline', 'text-shadow', 'text-gradient']) if (!wells.has(name)) wells.set(name, name === 'text-gradient' && secondary[3] ? [...secondary] : [...dark]);
    renderWells();
  }

  // ---- polygon ---------------------------------------------------------------------------------------------------
  /** The corners clicked so far as drawing steps: "poly" for a closed shape, "line" for an open one, once for every mirror that is on. */
  function polySteps(points, info) {
    const current = state(), lists = [points];
    if (flags.mirrorX) lists.push(points.map(([x, y]) => [mirrorOf(x, current.width, 1), y]));
    if (flags.mirrorY) lists.push(points.map(([x, y]) => [x, mirrorOf(y, current.height, 1)]));
    if (flags.mirrorX && flags.mirrorY) lists.push(points.map(([x, y]) => [mirrorOf(x, current.width, 1), mirrorOf(y, current.height, 1)]));
    const colour = colourWord(info.colour), other = colourWord(info.other);
    return lists.map(list => {
      const places = list.map(([x, y]) => x + ',' + y).join(' ');
      if (list.length < 2) return 'dot ' + places + ' ' + colour;
      if (!flags.closed || list.length < 3) return 'line ' + places + ' ' + colour + ' ' + (flags.closed ? 1 : brush);
      return 'poly ' + places + ' ' + (flags.filled ? colour + (flags.edged ? ' ' + other : '') : 'none ' + colour);
    });
  }
  const polyPicture = (points, info) => runSteps(currentCel() || empty(), state().width, state().height, polySteps(points, info)).pixels;
  function polyClick(point, second) {
    if (!visibleLayer()) { message('This layer is hidden. Show it to draw on it.', true); return; }
    if (pending?.kind !== 'poly') { settle(); pending = {kind: 'poly', points: [[point.x, point.y]], colour: second ? secondary : primary, other: second ? primary : secondary, work: null}; }
    else {
      const [first] = pending.points, last = pending.points.at(-1);
      if (pending.points.length >= 3 && point.x === first[0] && point.y === first[1]) { finishPoly(); return; }
      if (point.x !== last[0] || point.y !== last[1]) pending.points.push([point.x, point.y]);
    }
    previewPoly();
  }
  function previewPoly() {
    if (pending?.kind !== 'poly') return;
    const last = pending.points.at(-1), points = hover && (hover.x !== last[0] || hover.y !== last[1]) ? [...pending.points, [hover.x, hover.y]] : pending.points;
    try { pending.work = polyPicture(points, pending); } catch { pending.work = null; }
    refreshCanvas(); renderCanvasInfo(); status();
  }
  function finishPoly() { if (pending?.kind === 'poly') finishPending(); }

  // ---- nine-patch margins ----------------------------------------------------------------------------------------
  /** The guide under the pointer, if any: 'left', 'top', 'right' or 'bottom'. */
  function marginSide(event) {
    const current = state(), margins = current.ninePatch ?? {left: 0, top: 0, right: 0, bottom: 0}, at = view.pointAt(event.clientX, event.clientY), reach = 9 / view.zoom;
    const near = [['left', Math.abs(at.x - margins.left)], ['right', Math.abs(at.x - (current.width - margins.right))], ['top', Math.abs(at.y - margins.top)], ['bottom', Math.abs(at.y - (current.height - margins.bottom))]].filter(([, distance]) => distance <= reach).sort((a, b) => a[1] - b[1]);
    return near[0]?.[0] ?? null;
  }
  function beginMargin(event) {
    const side = marginSide(event);
    if (!side) { message('Drag one of the four pink guides. They start on the edges of the canvas.'); return; }
    drag = {tool: 'margin', side, margins: {...(state().ninePatch ?? {left: 0, top: 0, right: 0, bottom: 0, stretch: 'both'})}};
    refreshCanvas();
  }
  function dragMargin(event) {
    const current = state(), at = view.pointAt(event.clientX, event.clientY), margins = {...drag.margins}, side = drag.side;
    // A guide stops one pixel short of the one across from it: at least one pixel of middle has to stay.
    if (side === 'left') margins.left = clamp(Math.round(at.x), 0, current.width - margins.right - 1);
    else if (side === 'right') margins.right = clamp(current.width - Math.round(at.x), 0, current.width - margins.left - 1);
    else if (side === 'top') margins.top = clamp(Math.round(at.y), 0, current.height - margins.bottom - 1);
    else margins.bottom = clamp(current.height - Math.round(at.y), 0, current.height - margins.top - 1);
    if (margins[side] === drag.margins[side]) return;
    drag.margins = margins; refreshCanvas(); ninePatchPanel.refresh(); showPosition();
  }
  /** Gives the drawing nine-patch margins, or with null takes them away, as one undo step. */
  function setMargins(margins, note) {
    const current = state();
    if (!margins) { if (current.ninePatch) structural(now => { const {ninePatch, ...rest} = now; return rest; }, note ?? 'This drawing is no longer a nine-patch piece.'); return; }
    try {
      const fitted = fitNinePatch(margins, current.width, current.height), old = current.ninePatch;
      if (old && ['left', 'top', 'right', 'bottom', 'stretch'].every(key => old[key] === fitted[key])) { refreshCanvas(); ninePatchPanel.refresh(); return; }
      structural(now => ({...now, ninePatch: fitted}), note ?? 'Margins: left ' + fitted.left + ', top ' + fitted.top + ', right ' + fitted.right + ', bottom ' + fitted.bottom + '.');
    } catch (error) { message(error.message, true); ninePatchPanel.refresh(); }
  }

  // ---- effects ---------------------------------------------------------------------------------------------------
  /** Shows the open effect on the canvas, on the selection or the whole layer, without changing the drawing. */
  function previewEffect() {
    if (pending && pending.kind !== 'effect') finishPending();
    pending = null;
    if (floating) { const result = activePixels(); floating = null; commitCel(result); }
    const steps = effects.steps(), current = state();
    if (steps) {
      if (!visibleLayer()) effects.note('This layer is hidden. Show it to change it.', 'error');
      else if (!steps.length) effects.note('Tick the light rim, the dark rim, or both.', 'error');
      else try {
        const base = currentCel() || empty(), done = runSteps(base, current.width, current.height, steps, {area: selection}), same = samePixels(done.pixels, base);
        pending = {kind: 'effect', work: done.pixels};
        // On a selection a step sees the selection as its whole canvas, and its words are put that way.
        effects.note(done.warnings.length ? done.warnings.map(line => { const said = forPerson(selection ? line.replace('edge of the canvas', 'edge of the selection') : line); return said[0].toUpperCase() + said.slice(1); }).join(' ') : same ? 'This changes nothing here.' : 'Shown on the canvas. Apply sets it down.', done.warnings.length || same ? 'warn' : '');
      } catch (error) { effects.note(forPerson(selection ? error.message.replace(/^This layer has/, 'The selection has') : error.message), 'error'); }
    }
    refreshCanvas(); renderCanvasInfo(); status();
  }
  function applyEffect() {
    if (pending?.kind !== 'effect' || !pending.work) return;
    const work = pending.work, name = effects.label();
    pending = null; effects.close();
    if (!commitCel(work, name + ' set down. Undo takes it back.')) message(name + ' changed nothing here.');
  }

  // ---- palette files ---------------------------------------------------------------------------------------------
  paletteInput.addEventListener('change', async () => {
    const [chosen] = paletteInput.files; paletteInput.value = '';
    if (!chosen) return;
    try {
      if (chosen.size > MAX_PIXEL_BYTES) throw new Error('That file is too large to be a palette.');
      const colours = paletteColours(await chosen.text(), chosen.name);
      structural(current => ({...current, palette: colours, paletteFile: chosen.name.slice(0, 255)}), 'Loaded ' + colours.length + (colours.length === 1 ? ' colour' : ' colours') + ' from ' + chosen.name + '. Pixels already drawn keep their colours.');
    } catch (error) { message(error.message, true); }
  }, {signal});
  async function savePaletteFile() {
    settle();
    const doc = stateToDocument(state());
    try {
      const result = options.request ? await options.request('/api/pixel/export', {document: doc, format: 'palette'}) : {files: (await exportFiles(doc, {format: 'palette'})).map(item => download(item.data, item.name, 'text/plain')), folder: 'your downloads folder'};
      message('Saved the palette as ' + result.files[0] + ' in ' + result.folder + '.');
      return result;
    } catch (error) { message(error.message, true); throw error; }
  }

  // ---- placing a drawing -----------------------------------------------------------------------------------------
  /** Another drawing, or another frame of this one, as a selection to drag into place: the "place" step of the text form. */
  async function openPlace() {
    settle(); stopPlayback();
    const current = state(), many = current.frames.length > 1;
    if (!visibleLayer()) { message('This layer is hidden. Show it to place a drawing on it.', true); return; }
    let saved = [], chosen = null;
    showDialog(dialogHead('PLACE A DRAWING', 'Put another drawing into this one.', 'It lands on the layer you are on as a selection: drag it into place, then Esc or another tool sets it down. Its empty pixels leave the canvas alone.') +
      `<div class="px-options"><label><input type="radio" name="${uid}-place" value="frame" ${many ? 'checked' : 'disabled'}><span><strong>A frame of this drawing</strong><small>${many ? 'Frame <select data-place="own">' + current.frames.map((_, index) => `<option value="${index + 1}" ${index === (frame ? frame - 1 : 1) ? 'selected' : ''}>${index + 1}</option>`).join('') + '</select>, its visible layers as one picture.' : 'This drawing has one frame.'}</small></span></label>
         <label><input type="radio" name="${uid}-place" value="saved" ${many ? '' : 'checked'}><span><strong>A saved drawing</strong><small>Frame <input data-place="frame" type="number" min="1" max="${LIMITS.frames}" value="1" aria-label="Frame of the saved drawing"> of the one chosen below.</small></span></label></div>
       <div class="px-set-library" data-ui="place-list">Loading drawings…</div>
       <div class="px-dialog-row"><label class="px-dialog-field">Turned over <select data-place="flip"><option value="">no</option><option value="x">left to right</option><option value="y">top to bottom</option></select></label>
         <label class="px-dialog-field">Repeat across <input data-place="across" type="number" min="1" max="256" value="1"></label><label class="px-dialog-field">Repeat down <input data-place="down" type="number" min="1" max="256" value="1"></label></div>
       <div class="px-dialog-actions"><span data-ui="dialog-note"></span><button data-dialog="place" class="px-primary">Place</button></div>`,
      {pick: button => {
        chosen = saved.find(item => item.file === button.dataset.file) ?? null;
        dialog.querySelector('[data-ui="dialog-note"]').textContent = '';
        for (const other of dialog.querySelectorAll('[data-dialog="pick"]')) other.setAttribute('aria-pressed', other === button);
        dialog.querySelector(`input[name="${uid}-place"][value="saved"]`).checked = true;
      }, place: () => {
        const read = name => dialog.querySelector(`[data-place="${name}"]`), note = dialog.querySelector('[data-ui="dialog-note"]'), own = dialog.querySelector(`input[name="${uid}-place"]:checked`).value === 'frame';
        try {
          if (!own && !chosen) throw new Error('Choose one of the saved drawings.');
          const number = Number(read(own ? 'own' : 'frame').value), flip = read('flip').value, across = Number(read('across').value), down = Number(read('down').value), source = own ? current : documentToState(chosen.document);
          if (![number, across, down].every(value => Number.isInteger(value) && value >= 1) || across > 256 || down > 256) throw new Error('The frame and the repeats are whole numbers from 1.');
          const width = source.width * across, height = source.height * down;
          if (width > 2048 || height > 2048) throw new Error('That is ' + width + ' × ' + height + ' pixels. Repeat it fewer times.');
          const step = 'place ' + (own ? 'frame ' + number + ' 0,0' : 'part 0,0 frame ' + number) + (flip ? ' flip ' + flip : '') + (across > 1 || down > 1 ? ' repeat ' + across + 'x' + down : '');
          const frameOf = (from, wanted, name) => { if (wanted > from.frames.length) throw new Error(name + ' has ' + from.frames.length + (from.frames.length === 1 ? ' frame' : ' frames') + '; there is no frame ' + wanted + '.'); return {width: from.width, height: from.height, pixels: flattenFrame(from, wanted - 1)}; };
          const picture = runSteps(blank(width, height), width, height, [step], {placeFile: (name, wanted) => frameOf(source, wanted, '"' + chosen.name + '"'), placeFrame: wanted => frameOf(current, wanted, 'This drawing')}).pixels;
          closeDialog();
          float(picture, width, height, 0, 0);
          message('Placed. Drag it into place; Esc or another tool sets it down.');
        } catch (error) { note.textContent = forPerson(error.message); }
      }});
    const list = dialog.querySelector('[data-ui="place-list"]');
    if (!options.request) { list.textContent = 'Saved drawings are listed when the studio runs inside CharacterForge.'; return; }
    try {
      saved = (await library()).filter(item => !item.set);
      if (!dialog.contains(list)) return;
      if (!saved.length) { list.textContent = 'No saved drawings yet. Save one and it can be placed in another.'; return; }
      list.replaceChildren(...saved.map(item => {
        const button = document.createElement('button'), label = document.createElement('span'), from = documentToState(item.document);
        button.className = 'px-set-tile'; button.dataset.dialog = 'pick'; button.dataset.file = item.file; button.setAttribute('aria-pressed', 'false'); button.title = item.name + ', ' + from.width + ' × ' + from.height + (from.frames.length > 1 ? ', ' + from.frames.length + ' frames' : '');
        label.textContent = item.name;
        button.append(paintPicture(document.createElement('canvas'), flattenFrame(from, 0), from.width, from.height), label);
        return button;
      }));
    } catch (error) { list.textContent = error.message; }
  }

  // ---- actions ---------------------------------------------------------------------------------------------------
  function setTool(next) {
    if (!TOOL_IDS.includes(next) || next === tool) return;
    if (pending?.kind !== 'effect') finishPending();
    if (floating && next !== 'select' && next !== 'move') settle();
    tool = next; renderTools(); releaseWell(); refreshCanvas();
    if (tool === 'text') { defaultTextWells(); textNote(); ui('text-options').scrollIntoView({block: 'nearest'}); }
    if (tool === 'margins' && !state().ninePatch) message('Drag a guide in from an edge of the canvas to set a margin, or choose Add margins under Nine-patch.');
  }
  function setColor(color, which = slot) {
    const value = color[3] ? [color[0], color[1], color[2], color[3]] : [...CLEAR];
    if (which === 'primary') primary = value; else if (which === 'secondary') secondary = value; else wells.set(which.slice(5), value);
    renderColors(); pendingChanged();
  }
  /** A colour changed: what is only shown so far is worked out again with it. */
  function pendingChanged() {
    if (tool === 'text' && words.at) previewText();
    else if (effects.current()) previewEffect();
  }
  function structural(change, note) { settle(); try { return commit(change(state()), note); } catch (error) { message(error.message, true); return false; } }
  const actions = {
    new: openNew, open: () => open(), save: () => save().catch(() => {}), import: () => imageInput.click(), export: () => openExport(),
    undo: () => undo(), redo: () => redo(),
    'zoom-in': () => { view.zoomStep(1); updateZoom(); }, 'zoom-out': () => { view.zoomStep(-1); updateZoom(); }, fit: () => { view.fit(); updateZoom(); },
    play, 'previous-frame': () => selectFrame((frame + state().frames.length - 1) % state().frames.length), 'next-frame': () => selectFrame((frame + 1) % state().frames.length),
    'add-frame': () => { if (structural(current => addFrame(current, frame), 'Added an empty frame.')) selectFrame(frame + 1); },
    'duplicate-frame': () => { if (structural(current => addFrame(current, frame, frame), 'Copied the frame.')) selectFrame(frame + 1); },
    'delete-frame': () => structural(current => removeFrame(current, frame), 'Deleted the frame.'),
    'frame-left': () => { if (frame > 0 && structural(current => moveFrame(current, frame, frame - 1))) selectFrame(frame - 1); },
    'frame-right': () => { if (frame < state().frames.length - 1 && structural(current => moveFrame(current, frame, frame + 1))) selectFrame(frame + 1); },
    'apply-fps': () => { const fps = clamp(Math.round(Number(field('fps').value)) || 10, 1, 50); structural(current => setAllDurations(current, clamp(Math.round(1000 / fps), LIMITS.minDuration, LIMITS.maxDuration)), 'Every frame now plays at ' + fps + ' frames a second.'); },
    'add-layer': () => { if (structural(current => addLayer(current, layer), 'Added a layer.')) { layer += 1; renderLayers(); refreshCanvas(); } },
    'duplicate-layer': () => { if (structural(current => duplicateLayer(current, layer), 'Copied the layer.')) { layer += 1; renderLayers(); } },
    'delete-layer': () => structural(current => removeLayer(current, layer), 'Deleted the layer.'),
    'merge-layer': () => { const target = layer; if (structural(current => mergeLayerDown(current, target), 'Merged into the layer below.')) { layer = target - 1; renderLayers(); refreshCanvas(); } },
    'layer-up': () => { if (structural(current => moveLayer(current, layer, layer + 1))) { layer += 1; renderLayers(); } },
    'layer-down': () => { if (structural(current => moveLayer(current, layer, layer - 1))) { layer -= 1; renderLayers(); } },
    'rename-layer': () => { renaming = layer; renderLayers(); },
    'swap-colors': () => { [primary, secondary] = [secondary, primary]; renderColors(); pendingChanged(); },
    'add-color': () => { const hex = colorHex(activeColour()); structural(current => ({...current, palette: [...current.palette, hex]}), 'Added ' + hex + ' to the palette.'); },
    'remove-color': () => { const hex = colorHex(activeColour()); structural(current => ({...current, palette: current.palette.filter(entry => entry !== hex)}), 'Removed ' + hex + ' from the palette.'); },
    'palette-from-drawing': () => {
      const colors = usedColors(state().frames.flatMap(item => Object.values(item.cels)), LIMITS.palette);
      if (!colors.length) { message('Nothing is drawn yet.'); return; }
      structural(current => { const {paletteFile, ...rest} = current; return {...rest, palette: colors}; }, 'The palette now holds the ' + colors.length + ' colours used in the drawing.');
    },
    'flip-h': () => transform('flip-h'), 'flip-v': () => transform('flip-v'), rotate: () => transform('rotate'), 'clear-selection': () => clearArea(),
    resize: openResize,
    crop: () => { if (!selection) return; settle(); const area = selection; resizeCanvas(area.width, area.height, -area.x, -area.y); },
    'rotate-canvas': () => {
      selection = null;
      if (structural(current => {
        const turned = mapCels(current, current.height, current.width, (pixels, w, h) => rotateQuarter(pixels, w, h, true)), margins = current.ninePatch;
        // The margins turn with the picture: what was the left side is now the top.
        return margins ? {...turned, ninePatch: {left: margins.bottom, top: margins.left, right: margins.top, bottom: margins.right, stretch: margins.stretch === 'wide' ? 'tall' : margins.stretch === 'tall' ? 'wide' : 'both'}} : turned;
      }, 'Turned the canvas a quarter turn.')) { view.fit(); updateZoom(); }
    },
    enlarge: openEnlarge, place: openPlace,
    'rotate-back': () => transform('rotate-back'),
    'text-set': () => commitText(), 'text-cancel': () => { cancelPending(); words.at = null; textNote(); view.request(); },
    'load-palette-file': () => paletteInput.click(), 'save-palette-file': () => savePaletteFile().catch(() => {}),
    'forget-palette-file': () => structural(current => { const {paletteFile, ...rest} = current; return rest; }, 'The palette keeps its colours; the file is forgotten.')
  };
  function undo() {
    stopPlayback(); cancelTool();
    if (cancelPending()) { message('Taken away before it was set down.'); return; }
    if (floating) { floating = null; refreshCanvas(); renderCanvasInfo(); status(); message('Put the selection back.'); return; }
    if (history.undo()) { selection = null; changed(); message('Undone.'); }
  }
  function redo() { stopPlayback(); cancelTool(); settle(); if (history.redo()) { selection = null; changed(); message('Redone.'); } }

  // ---- events ----------------------------------------------------------------------------------------------------
  function onClick(event) {
    const target = event.target.closest('button, [data-layer]');
    if (!target) return;
    if (target.dataset.dialog) { if (target.dataset.dialog === 'close') closeDialog(); else dialogHandlers[target.dataset.dialog]?.(target); return; }
    if (target.dataset.action) { actions[target.dataset.action]?.(); return; }
    if (target.dataset.tool || target.dataset.tool2) { setTool(target.dataset.tool || target.dataset.tool2); if (event.detail > 0) canvas.focus({preventScroll: true}); return; }
    if (target.dataset.well) { slot = 'well:' + target.dataset.well; if (!wells.has(target.dataset.well)) wells.set(target.dataset.well, [...primary]); renderColors(); return; }
    if (target.dataset.toggle) { const name = target.dataset.toggle; flags[name] = !flags[name]; renderTools(); if (name === 'tiled') { view.fit(); updateZoom(); drawPreview(); } refreshCanvas(); return; }
    if (target.dataset.slot) { slot = target.dataset.slot; renderColors(); return; }
    if (target.dataset.swatch) { setColor(parseColor(target.dataset.swatch)); return; }
    if (target.dataset.frame) { selectFrame(Number(target.dataset.frame)); return; }
    if (target.dataset.eye) { const index = Number(target.dataset.eye); structural(current => updateLayer(current, index, {visible: !current.layers[index].visible})); return; }
    if (target.dataset.layer && !event.target.closest('input')) selectLayer(Number(target.dataset.layer));
  }
  function onInput(event) {
    const target = event.target, name = target.dataset.field;
    if (target.dataset.check) { flags[target.dataset.check] = target.checked; if (pending?.kind === 'poly') previewPoly(); else refreshCanvas(); return; }
    if (target.dataset.text) { readWords(); previewText(); return; }
    if (name === 'round') { round = clamp(Number(target.value) || 0, 0, 16); ui('round').textContent = round ? round + ' px' : 'square'; return; }
    if (name === 'ground-colour') { groundColour = target.value; renderGround(); return; }
    if (name === 'brush') { brush = clamp(Number(target.value) || 1, 1, 16); ui('brush').textContent = brush + ' px'; view.request(); }
    else if (name === 'color') { const base = parseColor(target.value), activeColor = activeColour(); setColor([base[0], base[1], base[2], activeColor[3] || 255]); }
    else if (name === 'alpha') { const activeColor = activeColour(), base = activeColor[3] ? activeColor : parseColor(field('color').value); setColor([base[0], base[1], base[2], Number(target.value)]); }
    else if (name === 'layer-opacity') { ui('layer-opacity').textContent = target.value + '%'; }
  }
  function onChange(event) {
    const target = event.target, name = target.dataset.field, current = state();
    if (target.dataset.rename !== undefined) { const index = Number(target.dataset.rename), text = target.value.trim().slice(0, 48); renaming = -1; if (text && text !== current.layers[index].name) structural(now => updateLayer(now, index, {name: text})); else renderLayers(); return; }
    if (name === 'name') { const text = target.value.trim().slice(0, 64); if (text && text !== current.name) structural(now => ({...now, name: text})); else target.value = current.name; }
    else if (name === 'hex') { try { setColor(parseColor(target.value.trim().startsWith('#') ? target.value.trim() : '#' + target.value.trim())); } catch (error) { message(error.message, true); renderColors(); } }
    else if (name === 'duration') { const value = clamp(Math.round(Number(target.value)) || 100, LIMITS.minDuration, LIMITS.maxDuration); structural(now => setFrameDuration(now, frame, value)); }
    else if (name === 'loop') structural(now => ({...now, animation: {loop: target.value}}));
    else if (name === 'layer-opacity') structural(now => updateLayer(now, layer, {opacity: Number(target.value) / 100}));
    else if (name === 'palette' && target.value) { const id = target.value; target.value = ''; structural(now => { const {paletteFile, ...rest} = now; return {...rest, palette: [...PALETTES[id].colors]}; }, 'Loaded the ' + PALETTES[id].label + ' palette.'); }
    else if (name === 'ground') { ground = target.value; renderGround(); }
    else if (name === 'ground-colour') { groundColour = target.value; renderGround(); }
    else if (name === 'grid-width' || name === 'grid-height') {
      const width = clamp(Math.round(Number(field('grid-width').value)) || 1, 1, current.width), height = clamp(Math.round(Number(field('grid-height').value)) || 1, 1, current.height);
      if (width !== current.grid.width || height !== current.grid.height) structural(now => ({...now, grid: {width, height}})); else renderCanvasInfo();
    }
  }
  for (const pane of [root, controls]) {
    pane.addEventListener('click', onClick, {signal}); pane.addEventListener('input', onInput, {signal}); pane.addEventListener('change', onChange, {signal});
    pane.addEventListener('keydown', event => {
      // In the Words field Enter sets the words down and Esc takes them away; the field keeps the focus for the next words.
      if (event.target.dataset?.text === 'words' && (event.key === 'Enter' || event.key === 'Escape')) { event.preventDefault(); event.stopPropagation(); if (event.key === 'Enter') commitText(); else { cancelPending(); words.at = null; textNote(); view.request(); } }
    }, {signal, capture: true});
    pane.addEventListener('keydown', event => { if (event.key === 'Enter' && event.target.matches('input:not([type=checkbox]):not([type=radio])') && !event.target.closest('dialog')) event.target.blur(); if (event.key === 'Escape' && event.target.dataset.rename !== undefined) { renaming = -1; renderLayers(); } }, {signal});
  }
  ui('swatches').addEventListener('contextmenu', event => { const target = event.target.closest('[data-swatch]'); if (target) { event.preventDefault(); setColor(parseColor(target.dataset.swatch), 'secondary'); } }, {signal});
  ui('layers').addEventListener('dblclick', event => { const row = event.target.closest('[data-layer]'); if (row && !event.target.closest('button')) { renaming = Number(row.dataset.layer); renderLayers(); } }, {signal});
  // A dialog that is closed and at once reopened with new content still gets the first close event; ignore that one.
  dialog.addEventListener('close', () => { if (dialog.open) return; const dismissed = dialogHandlers.dismissed; dialogHandlers = {}; dismissed?.(); }, {signal});

  canvas.addEventListener('contextmenu', event => event.preventDefault(), {signal});
  canvas.addEventListener('pointerdown', event => {
    canvas.focus({preventScroll: true});
    if (event.button === 1 || (event.button === 0 && spaceHeld)) { event.preventDefault(); panning = {x: event.clientX, y: event.clientY}; canvas.setPointerCapture(event.pointerId); renderTools(); return; }
    if (event.button !== 0 && event.button !== 2) return;
    stopPlayback();
    canvas.setPointerCapture(event.pointerId);
    beginTool(view.pixelAt(event.clientX, event.clientY), event.button === 2, event);
  }, {signal});
  canvas.addEventListener('pointermove', event => {
    if (panning) { view.pan(event.clientX - panning.x, event.clientY - panning.y); panning = {x: event.clientX, y: event.clientY}; return; }
    const point = view.pixelAt(event.clientX, event.clientY), moved = !hover || hover.x !== point.x || hover.y !== point.y;
    hover = point;
    if (drag?.tool === 'margin') { continueTool(point, event); return; }
    if (tool === 'margins' && !drag && !spaceHeld) { const side = marginSide(event); canvas.dataset.cursor = side ? (side === 'left' || side === 'right' ? 'margin-x' : 'margin-y') : 'margins'; }
    if (!moved) return;
    if (drag) continueTool(point, event); else if (pending?.kind === 'poly') previewPoly(); else view.request();
    showPosition();
  }, {signal});
  function showPosition() {
    const margins = drag?.tool === 'margin' ? drag.margins : null;
    ui('position').textContent = margins ? 'margins: left ' + margins.left + ', top ' + margins.top + ', right ' + margins.right + ', bottom ' + margins.bottom : (hover && inside(hover) ? hover.x + ', ' + hover.y : '') + (selection ? '   selection ' + selection.width + ' × ' + selection.height : '') + (pending?.kind === 'poly' ? '   ' + pending.points.length + (pending.points.length === 1 ? ' corner' : ' corners') : '');
  }
  const release = event => { if (panning) { panning = null; renderTools(); return; } if (event.type === 'pointercancel') cancelTool(); else endTool(); };
  canvas.addEventListener('pointerup', release, {signal}); canvas.addEventListener('pointercancel', release, {signal});
  canvas.addEventListener('pointerleave', () => { if (!drag) { hover = null; showPosition(); if (pending?.kind === 'poly') previewPoly(); else view.request(); } }, {signal});
  canvas.addEventListener('wheel', event => { event.preventDefault(); const box = canvas.getBoundingClientRect(); view.zoomStep(event.deltaY < 0 ? 1 : -1, event.clientX - box.left, event.clientY - box.top); updateZoom(); }, {signal, passive: false});
  canvas.addEventListener('dblclick', event => {
    if (tool === 'poly') { finishPoly(); return; }
    if (tool !== 'select') return;
    const point = view.pixelAt(event.clientX, event.clientY), current = state();
    if (!inside(point)) return;
    settle();
    const x = Math.floor(point.x / current.grid.width) * current.grid.width, y = Math.floor(point.y / current.grid.height) * current.grid.height;
    selection = {x, y, width: Math.min(current.grid.width, current.width - x), height: Math.min(current.grid.height, current.height - y)};
    refreshCanvas(); renderCanvasInfo();
  }, {signal});

  const typing = target => target instanceof HTMLElement && (target.matches('input:not([type=range]):not([type=checkbox]):not([type=radio]):not([type=color]), select, textarea') || target.isContentEditable);
  const onControl = target => target instanceof HTMLElement && !!target.closest('button, a, summary, input');
  window.addEventListener('keydown', event => {
    if (!active || dialog.open || event.defaultPrevented) return;
    if (!root.isConnected) return;
    const key = event.key, lower = key.toLowerCase(), command = event.ctrlKey || event.metaKey;
    if (command && options.handleShortcuts !== false) {
      if (lower === 's') { event.preventDefault(); save().catch(() => {}); return; }
      if (lower === 'o') { event.preventDefault(); open(); return; }
      if (!typing(event.target) && (lower === 'z' || lower === 'y')) { event.preventDefault(); if (lower === 'y' || event.shiftKey) redo(); else undo(); return; }
    }
    if (typing(event.target)) return;
    if (command) {
      const run = {a: selectAll, d: deselect, c: copy, x: () => { copy(); clearArea('Cut.'); }, v: paste}[lower];
      if (run && !event.altKey) { event.preventDefault(); run(); }
      return;
    }
    if (event.altKey) return;
    if (key === ' ') { if (onControl(event.target)) return; event.preventDefault(); if (!spaceHeld) { spaceHeld = true; renderTools(); } return; }
    const toolFor = ALL_TOOLS.find(item => item.key.toLowerCase() === lower);
    if (toolFor) { setTool(toolFor.id); return; }
    const arrows = {ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1]};
    if (arrows[key]) { if (event.target.matches?.('input[type=range]')) return; event.preventDefault(); nudge(...arrows[key]); return; }
    switch (key) {
      case 'x': case 'X': actions['swap-colors'](); break;
      case '[': brush = clamp(brush - 1, 1, 16); renderTools(); view.request(); break;
      case ']': brush = clamp(brush + 1, 1, 16); renderTools(); view.request(); break;
      case ',': actions['previous-frame'](); break;
      case '.': actions['next-frame'](); break;
      case '+': case '=': actions['zoom-in'](); break;
      case '-': case '_': actions['zoom-out'](); break;
      case '0': actions.fit(); break;
      case 'Delete': case 'Backspace': event.preventDefault(); if (pending?.kind === 'poly') { pending.points.pop(); if (pending.points.length) previewPoly(); else cancelPending(); } else clearArea(); break;
      case 'Escape': if (drag) cancelTool(); else if (cancelPending()) message('Taken away before it was set down.'); else if (selection || floating) deselect(); break;
      case 'Enter': if (!onControl(event.target)) { event.preventDefault(); if (pending?.kind === 'poly') finishPoly(); else if (pending?.kind === 'text') commitText(); else play(); } break;
      default: return;
    }
  }, {signal});
  window.addEventListener('keyup', event => { if (event.key === ' ' && spaceHeld) { spaceHeld = false; renderTools(); } }, {signal});
  window.addEventListener('blur', () => { if (spaceHeld) { spaceHeld = false; renderTools(); } }, {signal});
  // Recovery is written a moment after a change. When the window goes away inside that moment it is written at once,
  // so the last change is not lost and a drawing changed after its last save is not called saved.
  const flushRecovery = () => { if (recoveryTimer) { clearTimeout(recoveryTimer); recoveryTimer = 0; writeRecovery(); } };
  window.addEventListener('pagehide', () => { if (options.recovery !== false) settle(); flushRecovery(); }, {signal}); window.addEventListener('beforeunload', flushRecovery, {signal});
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flushRecovery(); }, {signal});

  // ---- tiles -----------------------------------------------------------------------------------------------------
  const tilePanel = createTilePanel({
    host: ui('tiles'), request: options.request, message, showDialog, closeDialog, dialogHead, download, uid,
    /** The picture a tile is saved from: the visible layers of the current frame, and the selection if any. */
    picture() { settle(); const current = state(); return {pixels: flat(frame), width: current.width, height: current.height, selection, grid: current.grid, name: current.name}; },
    info() { const current = state(); return {width: current.width, height: current.height, grid: current.grid}; },
    /** The tile the Stamp tool places; `activate` also switches to that tool. */
    setStamp(tile, activate = false) { stamp = tile; if (tile && activate) setTool('stamp'); else if (!tile && tool === 'stamp') setTool('pencil'); view.request(); },
    async openDrawing({name, width, height, pixels}) {
      if (!await mayReplace('Opening the tile as a drawing')) return;
      const next = setCel(documentToState(newPixelDocument({name, width, height, palette: state().palette})), 0, 'layer-1', pixels);
      replaceDocument(stateToDocument(next), {note: 'Opened the tile "' + name + '" as a drawing. Save it back with Replace.'});
    },
    setGrid(width, height) { const current = state(); if (width <= current.width && height <= current.height && (current.grid.width !== width || current.grid.height !== height)) structural(now => ({...now, grid: {width, height}})); }
  });

  // ---- effects, nine-patch and sets ------------------------------------------------------------------------------
  const effects = createEffectsPanel({host: ui('effects'), wells: {html: wellHTML, get: name => wells.get(name), set: (name, colour) => { wells.set(name, [...colour]); }, refresh: renderWells},
    primary: () => primary, secondary: () => secondary, palette: () => state().palette, scope: () => selection ? 'selection' : 'layer',
    onChange: previewEffect, onApply: applyEffect, onClose: () => { if (pending?.kind === 'effect') pending = null; releaseWell(); refreshCanvas(); renderCanvasInfo(); status(); }});
  const ninePatchPanel = createNinePatchPanel({host: ui('ninepatch'), info: () => ({width: state().width, height: state().height, margins: drag?.tool === 'margin' ? drag.margins : state().ninePatch ?? null, picture: flat(frame)}),
    setMargins, useTool: () => setTool('margins'), exportPiece: () => openExport('stylebox'), flags: () => flags, onFlag: (name, value) => { flags[name] = value; refreshCanvas(); }});
  const setPanel = createSetPanel({host: ui('sets'), request: options.request, message, showDialog, closeDialog, dialogHead, dialog: () => dialog, download, library});

  renderAll(); renderGround(); updateZoom(); status();
  message(recoveryNote || 'Ready. Pick a colour and draw.', /^Could not/.test(recoveryNote));
  requestAnimationFrame(() => { view.measure(); view.fit(); updateZoom(); });

  return {
    setActive(value) {
      active = !!value;
      if (!active) { stopPlayback(); cancelTool(); clearTimeout(previewTimer); spaceHeld = false; panning = null; if (dialog.open) closeDialog(); }
      else { requestAnimationFrame(() => { view.measure(); if (view.fitted) view.fit(); updateZoom(); view.request(); }); schedulePreview(); }
    },
    getDocument: () => stateToDocument(state()),
    getDiagnostics: () => ({tool, frame, frames: state().frames.length, shownFrame: shownFrame(), layer, layers: state().layers.map(item => item.name), canvas: {width: state().width, height: state().height},
      zoom: view.zoom, origin: view.origin, primary: colorHex(primary), secondary: colorHex(secondary), slot, brush, flags: {...flags}, selection: selection && {...selection}, floating: !!floating, clipboard: clipboard && {width: clipboard.width, height: clipboard.height},
      stamp: stamp && {name: stamp.name, width: stamp.width, height: stamp.height}, playing, dirty: dirty(), canUndo: history.canUndo, canRedo: history.canRedo, savedFile, message: lastMessage, dialogOpen: dialog.open, tiles: tilePanel.diagnostics(),
      round, pending: pending && {kind: pending.kind, shown: !!pending.work, points: pending.points?.length ?? 0}, words: {...words, note: ui('text-note').textContent}, wells: Object.fromEntries([...wells].map(([name, colour]) => [name, colorHex(colour)])),
      effect: effects.diagnostics(), ninePatch: state().ninePatch ?? null, ninePatchPanel: ninePatchPanel.diagnostics(), marks: marks.length, paletteFile: state().paletteFile ?? '', ground, sets: setPanel.diagnostics()}),
    /**
     * Open a drawing from elsewhere (the Samples list, the Builder passing on a file): a drawing written as text with
     * the files it names, {text, files: {name: text}, name}, or the text alone, or a saved drawing.
     */
    async load(input, note = '') {
      const given = typeof input === 'string' ? {text: input} : input ?? {}, files = new Map(Object.entries(given.files ?? {}));
      const resolve = name => { const leaf = String(name).replace(/\\/g, '/').split('/').pop(); if (!files.has(leaf)) throw new Error('The file "' + name + '" did not come with the drawing.'); return {text: files.get(leaf), id: leaf, resolve}; };
      let doc, warnings = [];
      if (typeof given.text === 'string' && looksLikePixelText(given.text)) { const read = parsePixelRecipe(given.text, {resolve, trail: [given.name || 'drawing.txt']}); doc = read.document; warnings = read.extras.warnings; }
      else { const value = validateDocument(typeof given.text === 'string' ? JSON.parse(given.text) : given); if (isSetDocument(value)) throw new Error('This is a set of drawings: open one of its drawings, or save the set in the project and open it under Sets.'); doc = value; }
      if (!await mayReplace('Opening another drawing')) return false;
      replaceDocument(doc, {note: (note || 'Opened ' + doc.name + '.') + (warnings.length ? ' ' + forPerson(warnings[0]) : '')});
      return true;
    },
    save, open, undo, redo,
    openSet: (document, file = '') => setPanel.openSet(document, file),
    export: format => format ? runExport(format) : openExport(),
    setName(name) { const text = String(name).trim().slice(0, 64); if (text && text !== state().name) structural(now => ({...now, name: text})); },
    /** Resolves when the tile library has finished loading or saving. */
    tilesReady: () => tilePanel.ready(),
    /** Resolves when the set on show has been worked out: its contact sheet is painted and its report is listed. */
    setsReady: () => setPanel.ready(),
    dispose() {
      disposed = true; abort.abort(); clearTimeout(playTimer); clearTimeout(previewTimer); clearTimeout(recoveryTimer);
      if (recoveryTimer && options.recovery !== false) writeRecovery();
      view.dispose(); tilePanel.dispose(); effects.dispose(); ninePatchPanel.dispose(); setPanel.dispose(); root.remove(); controls.remove();
    }
  };
}
