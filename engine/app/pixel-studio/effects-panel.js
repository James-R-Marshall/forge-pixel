// The Effects panel of the Pixel Art studio: Outline, Mirror, Shift, Shade, Bevel, Dither and Replace colour.
// Each is one drawing step of the text form (src/pixel-studio/steps.js). This file only shows the options and
// writes the step as text; the workspace runs it with the studio's own code, shows the result on the canvas
// before anything is changed, and sets it down when Apply is pressed. Nothing here draws a pixel.
import {parseColor, colorHex} from '/apps/pixel/engine/src/pixel-studio/pixels.js';
import {colourWord} from '/apps/pixel/engine/src/pixel-studio/apply.js';

const DIRECTIONS = [['down', 'top to bottom'], ['up', 'bottom to top'], ['right', 'left to right'], ['left', 'right to left'], ['diag', 'from the top left corner']];
const EFFECTS = [
  {id: 'outline', label: 'Outline', hint: 'A line around everything drawn here. Give a part its own layer when it needs its own outline.'},
  {id: 'mirror', label: 'Mirror', hint: 'Copies one half of the picture onto the other, so only one half has to be drawn.'},
  {id: 'shift', label: 'Shift', hint: 'Slides the picture by a number of pixels. The Move tool and the arrow keys do the same by hand.'},
  {id: 'shade', label: 'Shade', hint: 'Recolours one colour in bands, the first where the light comes from. Use your palette\'s shades of one material, light to dark.'},
  {id: 'bevel', label: 'Bevel', hint: 'Light from the top left: the upper and left rim of one colour gets the light colour, the lower and right rim the dark one.'},
  {id: 'dither', label: 'Dither', hint: 'Recolours one colour as an even mix of two: grain, rust, a soft change from one colour to the other.'},
  {id: 'replace', label: 'Replace colour', hint: 'Every pixel of one colour becomes another colour.'}
];
const luminance = colour => colour[0] * 0.299 + colour[1] * 0.587 + colour[2] * 0.114;

/**
 * `wells` is the workspace's colour wells: html(name, label), get(name), set(name, colour).
 * `onChange()` asks for a new preview, `onApply()` sets the effect down, `onClose()` takes the preview away.
 */
export function createEffectsPanel({host, wells, primary, secondary, palette, scope, onChange, onApply, onClose}) {
  const abort = new AbortController(), signal = abort.signal;
  let open = null, shades = 3;
  const options = {thickness: 1, corners: false, inside: false, mirror: 'x', dx: 1, dy: 0, wrap: false, direction: 'down', soft: false, light: true, dark: true, how: 'share', share: 50, gradient: 'down'};
  host.innerHTML = `<div class="px-section-title"><span>EFFECTS</span><span data-effect-ui="scope"></span></div>
    <div class="px-row px-effect-list">${EFFECTS.map(effect => `<button data-effect="${effect.id}" aria-pressed="false" title="${effect.hint}">${effect.label}</button>`).join('')}</div>
    <div class="px-effect-options" data-effect-ui="options" hidden></div>`;
  const part = name => host.querySelector(`[data-effect-ui="${name}"]`), control = name => host.querySelector(`[data-effect-field="${name}"]`);
  const well = (name, label) => `<span class="px-well-row">${wells.html(name, label)}<span>${label}</span></span>`;
  const number = (name, label, min, max) => `<label>${label} <input data-effect-field="${name}" type="number" min="${min}" max="${max}" value="${options[name]}"></label>`;
  const tick = (name, label) => `<label><input type="checkbox" data-effect-field="${name}" ${options[name] ? 'checked' : ''}> ${label}</label>`;
  const select = (name, label, items) => `<label>${label} <select data-effect-field="${name}">${items.map(([value, text]) => `<option value="${value}" ${options[name] === value ? 'selected' : ''}>${text}</option>`).join('')}</select></label>`;

  /** The palette colour nearest to a colour moved towards white (amount above 0) or black (below 0); the moved colour itself when the palette is empty. */
  function neighbour(colour, amount) {
    const wanted = colour.slice(0, 3).map(value => Math.round(amount > 0 ? value + (255 - value) * amount : value * (1 + amount)));
    let best = null, least = Infinity;
    for (const hex of palette()) {
      const entry = parseColor(hex);
      if (entry[3] !== 255 || colorHex(entry) === colorHex(colour) || (amount > 0 ? luminance(entry) <= luminance(colour) : luminance(entry) >= luminance(colour))) continue;
      const distance = (entry[0] - wanted[0]) ** 2 + (entry[1] - wanted[1]) ** 2 + (entry[2] - wanted[2]) ** 2;
      if (distance < least) { least = distance; best = entry; }
    }
    return best || [...wanted, 255];
  }
  const darkest = () => palette().map(parseColor).filter(entry => entry[3] === 255).sort((a, b) => luminance(a) - luminance(b))[0] || [20, 18, 31, 255];
  /** Sensible colours when an effect opens: it works on the Left colour, with its lighter and darker neighbours in the palette. */
  function defaults(id) {
    const target = primary()[3] ? [...primary()] : darkest();
    if (id === 'outline') wells.set('fx-outline', darkest());
    if (id === 'shade') { wells.set('fx-target', target); wells.set('fx-shade-0', neighbour(target, 0.4)); wells.set('fx-shade-1', target); wells.set('fx-shade-2', neighbour(target, -0.35)); for (let n = 3; n < 8; n++) wells.set('fx-shade-' + n, neighbour(target, -0.35)); shades = 3; }
    if (id === 'bevel') { wells.set('fx-target', target); wells.set('fx-light', neighbour(target, 0.4)); wells.set('fx-dark', neighbour(target, -0.35)); }
    if (id === 'dither') { wells.set('fx-target', target); wells.set('fx-a', target); wells.set('fx-b', neighbour(target, -0.35)); }
    if (id === 'replace') { wells.set('fx-target', target); wells.set('fx-to', secondary()[3] ? [...secondary()] : neighbour(target, -0.35)); }
  }
  function render() {
    for (const button of host.querySelectorAll('[data-effect]')) button.setAttribute('aria-pressed', button.dataset.effect === open);
    part('scope').textContent = scope() === 'selection' ? 'on the selection' : 'on this layer';
    const box = part('options'), effect = EFFECTS.find(item => item.id === open);
    box.hidden = !effect;
    if (!effect) { box.replaceChildren(); return; }
    const body = {
      outline: () => `<div class="px-wells">${well('fx-outline', 'Outline colour')}</div><div class="px-row">${number('thickness', 'Thickness', 1, 8)}</div><div class="px-checks">${tick('corners', 'Corners too')}${tick('inside', 'Inside the shape')}</div>`,
      mirror: () => `<div class="px-row">${select('mirror', 'Copy', [['x', 'the left half onto the right'], ['y', 'the top half onto the bottom'], ['xy', 'both: one corner makes all four']])}</div>`,
      shift: () => `<div class="px-row">${number('dx', 'Right', -256, 256)}${number('dy', 'Down', -256, 256)}</div><div class="px-checks">${tick('wrap', 'What leaves one side returns on the other')}</div>`,
      shade: () => `<div class="px-wells">${well('fx-target', 'Colour to shade')}</div><div class="px-wells px-shades"><span>Shades, light first</span>${Array.from({length: shades}, (_, n) => wells.html('fx-shade-' + n, 'Shade ' + (n + 1))).join('')}<button data-effect-do="fewer" title="One shade fewer" aria-label="One shade fewer" ${shades <= 2 ? 'disabled' : ''}>&minus;</button><button data-effect-do="more" title="One shade more" aria-label="One shade more" ${shades >= 8 ? 'disabled' : ''}>+</button></div>
        <div class="px-row">${select('direction', 'Bands run', DIRECTIONS)}</div><div class="px-checks">${tick('soft', 'Checkered borders between bands')}</div>`,
      bevel: () => `<div class="px-wells">${well('fx-target', 'Colour to bevel')}</div><div class="px-wells">${tick('light', '')}${well('fx-light', 'Light rim (top and left)')}</div><div class="px-wells">${tick('dark', '')}${well('fx-dark', 'Dark rim (bottom and right)')}</div>`,
      dither: () => `<div class="px-wells">${well('fx-target', 'Colour to change')}</div><div class="px-wells">${well('fx-a', 'First colour')}${well('fx-b', 'Second colour')}</div>
        <div class="px-row">${select('how', 'Mix', [['share', 'evenly, a share of the second'], ['gradient', 'from the first to the second']])}${options.how === 'share' ? number('share', '', 0, 100) + '<span>%</span>' : select('gradient', '', DIRECTIONS)}</div>`,
      replace: () => `<div class="px-wells">${well('fx-target', 'This colour')}${well('fx-to', 'becomes this one')}</div>`
    }[open]();
    box.innerHTML = `<p class="px-hint">${effect.hint}</p>${body}<p class="px-hint px-effect-note" data-effect-ui="note" role="status"></p>
      <div class="px-row"><button data-effect-do="apply" class="px-primary">Apply</button><button data-effect-do="cancel">Cancel</button></div>`;
    wells.refresh();
  }
  function read() {
    for (const input of host.querySelectorAll('[data-effect-field]')) {
      const name = input.dataset.effectField;
      options[name] = input.type === 'checkbox' ? input.checked : input.type === 'number' ? Math.min(Number(input.max), Math.max(Number(input.min), Math.round(Number(input.value)) || 0)) : input.value;
    }
  }
  /** The open effect as the lines a drawing's text form would hold, or null when none is open. */
  function steps() {
    const word = name => colourWord(wells.get(name));
    switch (open) {
      case 'outline': return ['outline ' + word('fx-outline') + (options.thickness > 1 ? ' ' + options.thickness : '') + (options.corners ? ' corners' : '') + (options.inside ? ' inside' : '')];
      case 'mirror': return ['mirror ' + options.mirror];
      case 'shift': return ['shift ' + options.dx + ',' + options.dy + (options.wrap ? ' wrap' : '')];
      case 'shade': return ['shade ' + word('fx-target') + ' ' + Array.from({length: shades}, (_, n) => word('fx-shade-' + n)).join(' ') + ' ' + options.direction + (options.soft ? ' dither' : '')];
      case 'bevel': return options.light || options.dark ? ['bevel ' + word('fx-target') + ' ' + (options.light ? word('fx-light') : 'none') + ' ' + (options.dark ? word('fx-dark') : 'none')] : [];
      case 'dither': return ['dither ' + word('fx-target') + ' ' + word('fx-a') + ' ' + word('fx-b') + ' ' + (options.how === 'share' ? options.share : options.gradient)];
      case 'replace': return ['replace ' + word('fx-target') + ' ' + word('fx-to')];
      default: return null;
    }
  }
  function close() {
    if (!open) return;
    open = null; render(); onClose();
  }
  host.addEventListener('click', event => {
    const target = event.target.closest('button');
    if (!target) return;
    if (target.dataset.effect) {
      if (target.dataset.effect === open) { close(); return; }
      open = target.dataset.effect; defaults(open); render(); onChange();
      part('options').scrollIntoView({block: 'nearest'});
    } else if (target.dataset.effectDo === 'apply') onApply();
    else if (target.dataset.effectDo === 'cancel') close();
    else if (target.dataset.effectDo === 'more' || target.dataset.effectDo === 'fewer') { shades = Math.min(8, Math.max(2, shades + (target.dataset.effectDo === 'more' ? 1 : -1))); render(); onChange(); }
  }, {signal});
  const changed = event => { if (!event.target.dataset.effectField) return; read(); if (event.target.dataset.effectField === 'how') render(); onChange(); };
  host.addEventListener('input', changed, {signal}); host.addEventListener('change', changed, {signal});
  render();

  return {
    steps, close,
    /** Opens an effect by its id, as a click on its button does. */
    open(id) { if (EFFECTS.some(effect => effect.id === id) && id !== open) { open = id; defaults(id); render(); onChange(); } },
    current: () => open,
    label: () => EFFECTS.find(effect => effect.id === open)?.label ?? '',
    /** What the preview says: a warning from the step, or why it cannot be done. */
    note(text, state = '') { const note = part('note'); if (note) { note.textContent = text; note.dataset.state = state; } },
    refresh() { part('scope').textContent = scope() === 'selection' ? 'on the selection' : 'on this layer'; },
    diagnostics: () => ({open, steps: steps(), options: {...options}, shades, note: part('note')?.textContent ?? ''}),
    dispose() { abort.abort(); }
  };
}
