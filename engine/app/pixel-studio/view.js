// The drawing surface of the Pixel Art studio: shows the picture enlarged with hard pixel edges, the
// transparency checker, onion skins, the pixel and tile grids, the selection, the tool cursor, and for a
// nine-patch piece the four margin guides with marks where an edge does not stretch cleanly.
// It knows nothing about documents; the workspace hands it ready pictures through `scene()`.

export const ZOOM_STEPS = Object.freeze([1, 2, 3, 4, 6, 8, 10, 12, 16, 20, 24, 32, 40, 48, 64]);

function pictureCanvas(owner) { const canvas = owner.createElement('canvas'); canvas.width = canvas.height = 1; return canvas; }
/** Puts an RGBA buffer on a small canvas so the browser can draw it scaled. */
export function paintPicture(canvas, pixels, width, height) {
  if (canvas.width !== width || canvas.height !== height) { canvas.width = width; canvas.height = height; }
  canvas.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(pixels), width, height), 0, 0);
  return canvas;
}

export function createPixelView(canvas, scene, onZoom = null) {
  const context = canvas.getContext('2d'), owner = canvas.ownerDocument;
  const layers = {art: pictureCanvas(owner), before: pictureCanvas(owner), after: pictureCanvas(owner), stamp: pictureCanvas(owner)};
  let zoom = 8, originX = 0, originY = 0, cssWidth = 1, cssHeight = 1, ratio = 1, fitted = true, pending = 0, checker = null;

  function measure() {
    const box = canvas.getBoundingClientRect();
    cssWidth = Math.max(1, Math.round(box.width)); cssHeight = Math.max(1, Math.round(box.height)); ratio = Math.max(1, window.devicePixelRatio || 1);
    const width = Math.round(cssWidth * ratio), height = Math.round(cssHeight * ratio);
    if (canvas.width !== width || canvas.height !== height) { canvas.width = width; canvas.height = height; }
  }
  function fit() {
    const {width, height, tiled} = scene(), span = tiled ? 3 : 1, room = 0.9;
    let best = ZOOM_STEPS[0];
    for (const step of ZOOM_STEPS) if (width * span * step <= cssWidth * room && height * span * step <= cssHeight * room) best = step;
    zoom = best; originX = Math.round((cssWidth - width * zoom) / 2); originY = Math.round((cssHeight - height * zoom) / 2); fitted = true;
    request();
  }
  /** Changes the zoom, keeping the picture point under (x, y) where it is. */
  function zoomAt(next, x = cssWidth / 2, y = cssHeight / 2) {
    next = Math.min(ZOOM_STEPS.at(-1), Math.max(ZOOM_STEPS[0], next));
    if (next === zoom) return;
    originX = Math.round(x - (x - originX) / zoom * next); originY = Math.round(y - (y - originY) / zoom * next);
    zoom = next; fitted = false; request();
  }
  function zoomStep(direction, x, y) {
    const index = ZOOM_STEPS.findIndex(step => step >= zoom), at = direction > 0 ? (ZOOM_STEPS[index] === zoom ? index + 1 : index) : index - 1;
    zoomAt(ZOOM_STEPS[Math.min(ZOOM_STEPS.length - 1, Math.max(0, at))], x, y);
  }
  function pan(dx, dy) { originX += dx; originY += dy; fitted = false; request(); }
  /** The picture pixel under a pointer position (may lie outside the picture). */
  function pixelAt(clientX, clientY) {
    const box = canvas.getBoundingClientRect();
    return {x: Math.floor((clientX - box.left - originX) / zoom), y: Math.floor((clientY - box.top - originY) / zoom)};
  }
  /** The same position as a fraction of pixels, for dragging a guide that lies between two pixels. */
  function pointAt(clientX, clientY) {
    const box = canvas.getBoundingClientRect();
    return {x: (clientX - box.left - originX) / zoom, y: (clientY - box.top - originY) / zoom};
  }
  function checkerPattern() {
    if (checker) return checker;
    const tile = owner.createElement('canvas'); tile.width = tile.height = 16;
    const paint = tile.getContext('2d');
    paint.fillStyle = '#2a363b'; paint.fillRect(0, 0, 16, 16); paint.fillStyle = '#323f45'; paint.fillRect(0, 0, 8, 8); paint.fillRect(8, 8, 8, 8);
    return checker = context.createPattern(tile, 'repeat');
  }
  function request() { if (!pending) pending = requestAnimationFrame(() => { pending = 0; render(); }); }

  function render() {
    const view = scene(), {width, height} = view, w = width * zoom, h = height * zoom;
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    context.imageSmoothingEnabled = false;
    const themed = getComputedStyle(context.canvas); context.fillStyle = themed.getPropertyValue('--cf-well').trim() || '#0f191d'; context.fillRect(0, 0, cssWidth, cssHeight);
    const copies = view.tiled ? [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1], [0, 0]] : [[0, 0]];
    paintPicture(layers.art, view.art, width, height);
    if (view.before) paintPicture(layers.before, view.before, width, height);
    if (view.after) paintPicture(layers.after, view.after, width, height);
    for (const [cx, cy] of copies) {
      const x = originX + cx * w, y = originY + cy * h, centre = !cx && !cy;
      context.save(); context.translate(x, y);
      context.fillStyle = checkerPattern(); context.fillRect(0, 0, w, h);
      context.restore();
      if (centre && view.before) { context.globalAlpha = 0.34; context.drawImage(layers.before, x, y, w, h); }
      if (centre && view.after) { context.globalAlpha = 0.34; context.drawImage(layers.after, x, y, w, h); }
      context.globalAlpha = centre ? 1 : 0.82;
      context.drawImage(layers.art, x, y, w, h);
      context.globalAlpha = 1;
    }
    if (view.stamp) {
      paintPicture(layers.stamp, view.stamp.pixels, view.stamp.width, view.stamp.height);
      context.globalAlpha = 0.72; context.drawImage(layers.stamp, originX + view.stamp.x * zoom, originY + view.stamp.y * zoom, view.stamp.width * zoom, view.stamp.height * zoom); context.globalAlpha = 1;
    }
    if (view.showGrid && zoom >= 6) {
      context.beginPath();
      for (let x = 1; x < width; x++) { context.moveTo(originX + x * zoom + 0.5, originY); context.lineTo(originX + x * zoom + 0.5, originY + h); }
      for (let y = 1; y < height; y++) { context.moveTo(originX, originY + y * zoom + 0.5); context.lineTo(originX + w, originY + y * zoom + 0.5); }
      context.strokeStyle = 'rgba(255,255,255,.07)'; context.lineWidth = 1; context.stroke();
    }
    if (view.showGrid && view.grid && (view.grid.width < width || view.grid.height < height) && view.grid.width * zoom >= 6 && view.grid.height * zoom >= 6) {
      context.beginPath();
      for (let x = view.grid.width; x < width; x += view.grid.width) { context.moveTo(originX + x * zoom + 0.5, originY); context.lineTo(originX + x * zoom + 0.5, originY + h); }
      for (let y = view.grid.height; y < height; y += view.grid.height) { context.moveTo(originX, originY + y * zoom + 0.5); context.lineTo(originX + w, originY + y * zoom + 0.5); }
      context.strokeStyle = 'rgba(164,223,192,.42)'; context.lineWidth = 1; context.stroke();
    }
    context.strokeStyle = themed.getPropertyValue('--cf-line-strong').trim() || '#5d7f86'; context.lineWidth = 1; context.strokeRect(originX - 0.5, originY - 0.5, w + 1, h + 1);
    for (const mirror of view.mirrors || []) {
      context.beginPath();
      if (mirror === 'x') { context.moveTo(originX + w / 2, originY - 8); context.lineTo(originX + w / 2, originY + h + 8); }
      else { context.moveTo(originX - 8, originY + h / 2); context.lineTo(originX + w + 8, originY + h / 2); }
      context.strokeStyle = 'rgba(246,198,47,.75)'; context.setLineDash([4, 4]); context.stroke(); context.setLineDash([]);
    }
    if (view.guides) {
      // Nine-patch margins: what lies outside the four lines keeps its size, what lies between them stretches.
      const {left, top, right, bottom, active, marks} = view.guides, reach = active ? 10 : 4;
      const lines = [[originX + left * zoom, originY - reach, originX + left * zoom, originY + h + reach], [originX + w - right * zoom, originY - reach, originX + w - right * zoom, originY + h + reach],
        [originX - reach, originY + top * zoom, originX + w + reach, originY + top * zoom], [originX - reach, originY + h - bottom * zoom, originX + w + reach, originY + h - bottom * zoom]];
      for (const [colour, width, dash] of [['rgba(11,17,20,.85)', active ? 4 : 3, []], [active ? '#ff8fd0' : 'rgba(255,143,208,.8)', active ? 2 : 1, active ? [] : [6, 3]]]) {
        context.beginPath();
        for (const [x0, y0, x1, y1] of lines) { context.moveTo(Math.round(x0) + 0.5, Math.round(y0) + 0.5); context.lineTo(Math.round(x1) + 0.5, Math.round(y1) + 0.5); }
        context.strokeStyle = colour; context.lineWidth = width; context.setLineDash(dash); context.stroke(); context.setLineDash([]);
      }
      if (active) for (const [x0, y0, x1, y1] of lines) {
        const cx = Math.round((x0 + x1) / 2), cy = Math.round((y0 + y1) / 2);
        context.fillStyle = '#0b1114'; context.fillRect(cx - 6, cy - 6, 12, 12); context.fillStyle = '#ff8fd0'; context.fillRect(cx - 4, cy - 4, 8, 8);
      }
      if (marks?.length && zoom >= 3) {
        context.lineWidth = 1;
        for (const mark of marks.slice(0, 400)) {
          context.strokeStyle = '#0b1114'; context.strokeRect(originX + mark.x * zoom + 0.5, originY + mark.y * zoom + 0.5, zoom - 1, zoom - 1);
          context.strokeStyle = '#ff5a4d'; context.strokeRect(originX + mark.x * zoom + 1.5, originY + mark.y * zoom + 1.5, zoom - 3, zoom - 3);
        }
      }
    }
    if (view.path) {
      // The corners of a shape that is being clicked together, point by point.
      for (const [index, [x, y]] of view.path.entries()) {
        const cx = originX + (x + 0.5) * zoom, cy = originY + (y + 0.5) * zoom, size = index ? 3 : 4;
        context.fillStyle = '#0b1114'; context.fillRect(cx - size - 1, cy - size - 1, size * 2 + 2, size * 2 + 2);
        context.fillStyle = index ? '#f4fbf8' : '#f6c62f'; context.fillRect(cx - size, cy - size, size * 2, size * 2);
      }
    }
    if (view.anchor) {
      // Where the words of the Text tool start (or their middle, or their end).
      const x = originX + view.anchor.x * zoom + (view.anchor.align === 'right' ? zoom : view.anchor.align === 'center' ? zoom / 2 : 0), y = originY + view.anchor.y * zoom;
      context.beginPath(); context.moveTo(Math.round(x) + 0.5, y - 7); context.lineTo(Math.round(x) + 0.5, y + view.anchor.height * zoom + 7);
      context.strokeStyle = 'rgba(11,17,20,.85)'; context.lineWidth = 3; context.stroke();
      context.strokeStyle = '#f6c62f'; context.lineWidth = 1; context.stroke();
    }
    if (view.selection) {
      const {x, y, width: sw, height: sh} = view.selection, left = originX + x * zoom + 0.5, top = originY + y * zoom + 0.5;
      context.lineWidth = 1; context.strokeStyle = '#0b1114'; context.strokeRect(left, top, sw * zoom - 1, sh * zoom - 1);
      context.strokeStyle = '#f4fbf8'; context.setLineDash([4, 4]); context.strokeRect(left, top, sw * zoom - 1, sh * zoom - 1); context.setLineDash([]);
    }
    if (view.cursor) {
      const {x, y, size} = view.cursor, start = -Math.floor((size - 1) / 2);
      context.lineWidth = 1; context.strokeStyle = 'rgba(0,0,0,.8)'; context.strokeRect(originX + (x + start) * zoom - 0.5, originY + (y + start) * zoom - 0.5, size * zoom + 1, size * zoom + 1);
      context.strokeStyle = 'rgba(255,255,255,.9)'; context.strokeRect(originX + (x + start) * zoom + 0.5, originY + (y + start) * zoom + 0.5, size * zoom - 1, size * zoom - 1);
    }
  }
  const observer = new ResizeObserver(() => { measure(); if (fitted) { fit(); onZoom?.(); } else request(); });
  observer.observe(canvas);
  measure();
  return {
    request, render, fit, zoomAt, zoomStep, pan, pixelAt, pointAt, measure,
    get zoom() { return zoom; }, get fitted() { return fitted; },
    /** Where the picture's top-left corner is, in CSS pixels from the canvas corner. */
    get origin() { return {x: originX, y: originY}; },
    dispose() { observer.disconnect(); cancelAnimationFrame(pending); }
  };
}
