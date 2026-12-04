// The Nine-patch panel of the Pixel Art studio: the four margins of a panel or a button that stretches, the
// check that says where it does not stretch cleanly, and the piece drawn at three sizes the way a game engine
// stretches it. The margins live in the drawing; the check, the stretching and the Godot resource are the
// studio's own (src/pixel-studio/ninepatch.js), the same the command line uses.
import {STRETCH_WAYS, checkNinePatch, ninePatchPreview} from '/apps/pixel/engine/src/pixel-studio/ninepatch.js';
import {paintPicture} from './view.js';

const SIDES = ['left', 'top', 'right', 'bottom'], WAYS = {both: 'wider and taller', wide: 'only wider', tall: 'only taller'};
/** The check's sentences are written for the text form; here they name what the panel shows. */
const forPerson = text => text.replace(', or write "wide" after the margins if the piece only stretches in width', ', or choose "only wider" under Stretches if the piece only stretches in width');

/**
 * `info()` gives {width, height, margins, picture}: the canvas size, the margins as they are right now (also while
 * a guide is being dragged), or null, and the frame as one picture. `setMargins(margins | null)` changes the
 * drawing as one undo step.
 */
export function createNinePatchPanel({host, info, setMargins, useTool, exportPiece, flags, onFlag}) {
  const abort = new AbortController(), signal = abort.signal;
  host.innerHTML = `<div class="px-section-title"><span>NINE-PATCH</span><button data-nine="add" title="Give this drawing margins: it becomes a panel or a button that stretches">Add margins</button><button data-nine="remove" title="This drawing stops being a nine-patch piece" hidden>Remove</button></div>
    <p class="px-hint" data-nine-ui="hint">A panel or a button of any size from one small picture: the corners keep their size, the edges and the middle stretch. Add margins to say where the corners end.</p>
    <div data-nine-ui="body" hidden>
      <div class="px-row px-nine-fields">${SIDES.map(side => `<label>${side[0].toUpperCase() + side.slice(1)} <input data-nine-field="${side}" type="number" min="0" max="255" aria-label="${side[0].toUpperCase() + side.slice(1)} margin in pixels"></label>`).join('')}</div>
      <div class="px-row"><label>Stretches <select data-nine-field="stretch">${STRETCH_WAYS.map(way => `<option value="${way}">${WAYS[way]}</option>`).join('')}</select></label><button data-nine="tool" title="Drag the four guides on the canvas (N)">Drag the guides</button></div>
      <div class="px-checks"><label><input type="checkbox" data-nine-field="guides"> Show the guides while drawing</label></div>
      <ul class="px-problems" data-nine-ui="problems" role="status"></ul>
      <div class="px-stretched"><canvas data-nine-ui="stretched" aria-label="The piece at its own size and stretched to two larger sizes"></canvas></div>
      <p class="px-hint" data-nine-ui="sizes"></p>
      <div class="px-row"><button data-nine="export" class="px-primary" title="The picture, a Godot StyleBoxTexture with these margins, and the stretched preview">Export for Godot…</button></div>
    </div>`;
  const part = name => host.querySelector(`[data-nine-ui="${name}"]`), control = name => host.querySelector(`[data-nine-field="${name}"]`), button = name => host.querySelector(`[data-nine="${name}"]`);
  let shown = '';

  /** `force` also rewrites a field that has the focus: after a change the fields show the margins as they now are. */
  function render(force = false) {
    const {width, height, margins, picture} = info();
    button('add').hidden = !!margins; button('remove').hidden = !margins;
    part('hint').hidden = !!margins; part('body').hidden = !margins;
    control('guides').checked = flags().guides;
    if (!margins) { shown = ''; return; }
    for (const side of SIDES) if (force === true || document.activeElement !== control(side)) control(side).value = margins[side];
    control('stretch').value = margins.stretch || 'both';
    const check = checkNinePatch(picture, width, height, margins), list = part('problems');
    list.replaceChildren(...(check.problems.length ? check.problems : ['Stretches cleanly: every edge is uniform where it stretches.']).map(text => { const item = document.createElement('li'); item.textContent = forPerson(text); return item; }));
    list.dataset.state = check.problems.length ? 'warn' : 'ok';
    const preview = ninePatchPreview(picture, width, height, margins), surface = part('stretched');
    paintPicture(surface, preview.pixels, preview.width, preview.height);
    const scale = Math.max(1, Math.min(4, Math.floor(312 / preview.width)));
    surface.style.width = Math.min(312, preview.width * scale) + 'px';
    part('sizes').textContent = 'The piece at ' + preview.sizes.map(size => size.width + ' × ' + size.height).join(', ') + ' pixels, stretched as a game engine does it. The red squares on the canvas mark where a stretched part changes colour.';
    shown = JSON.stringify({margins, problems: check.problems, sizes: preview.sizes});
  }
  host.addEventListener('click', event => {
    const target = event.target.closest('button');
    if (!target?.dataset.nine) return;
    const {width, height, margins} = info();
    if (target.dataset.nine === 'add') {
      // A third of the smaller side, at most 16: corners of a size that suits most panels, to be dragged from there.
      const start = Math.max(1, Math.min(16, Math.floor((Math.min(width, height) - 1) / 3)));
      if (width < 3 || height < 3) setMargins({left: 0, top: 0, right: 0, bottom: 0, stretch: 'both'}); else setMargins({left: start, top: start, right: start, bottom: start, stretch: 'both'});
      useTool();
    } else if (target.dataset.nine === 'remove') setMargins(null);
    else if (target.dataset.nine === 'tool') useTool();
    else if (target.dataset.nine === 'export' && margins) exportPiece();
  }, {signal});
  host.addEventListener('change', event => {
    const name = event.target.dataset.nineField, {margins} = info();
    if (!name) return;
    if (name === 'guides') { onFlag('guides', event.target.checked); return; }
    if (!margins) return;
    const next = {...margins};
    if (name === 'stretch') next.stretch = event.target.value; else next[name] = Math.max(0, Math.round(Number(event.target.value)) || 0);
    setMargins(next);
    render(true);
  }, {signal});
  render();
  return {refresh: () => render(), diagnostics: () => shown ? JSON.parse(shown) : null, dispose() { abort.abort(); }};
}
