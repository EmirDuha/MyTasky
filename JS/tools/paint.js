// ===== SCRATCHPAD =====
// A paint-like pop-up for quick notes and calculations, opened from the header.
// Strokes are stored as points (not pixels), so undo is simple and the default "ink"
// color follows the theme. Saved separately from tasks under its own key.
// Uses core.js ($, dateKey, renderers) and effects.js (popOpen, popClose). Ink colors are defined in CSS (--p-ink, --p-orange, ...).

const PAINT_KEY = 'MyTasky.paint';
const PAINT_W = 720, PAINT_H = 460;        // drawing coordinates; the canvas scales to fit
const ERASER_SCALE = 3;                    // eraser is wider than the pen at the same size

const padCanvas = $('paintCanvas'), padCtx = padCanvas.getContext('2d');
let padStrokes = loadPaint();                 // [{ tool: 'pen'|'eraser', color, size, points: [[x, y], ...] }]
let padPast = [], padFuture = [];                // undo / redo history (snapshots of the strokes list)
let padBrush = { tool: 'pen', color: 'ink', size: 3 };
let padCurrent = null;                        // the stroke being drawn right now

function loadPaint() { try { return JSON.parse(localStorage.getItem(PAINT_KEY)) || []; } catch (e) { return []; } }
function savePaint() { storageWrite(PAINT_KEY, JSON.stringify(padStrokes)); }
// another window drew something: show it here too
window.addEventListener('storage', e => {
    if (e.key !== PAINT_KEY) return;
    padStrokes = loadPaint(); padPast = []; padFuture = [];
    if ($('paintDialog').open) { drawAll(); renderPaintBar(); }
});

// every change goes through here so it can be undone
function setStrokes(next) { padPast.push(padStrokes); padFuture = []; padStrokes = next; savePaint(); drawAll(); renderPaintBar(); }

// ----- drawing -----
function inkColor(name) { return getComputedStyle(padCanvas).getPropertyValue('--p-' + name).trim() || '#000'; }

function fitCanvas() {
    const ratio = window.devicePixelRatio || 1;
    padCanvas.width = PAINT_W * ratio; padCanvas.height = PAINT_H * ratio;
    padCtx.setTransform(ratio, 0, 0, ratio, 0, 0);
}

function drawStroke(c, s) {
    const p = s.points, w = s.tool === 'eraser' ? s.size * ERASER_SCALE : s.size;
    c.save();
    c.globalCompositeOperation = s.tool === 'eraser' ? 'destination-out' : 'source-over';
    c.strokeStyle = c.fillStyle = inkColor(s.color);
    c.lineWidth = w; c.lineCap = c.lineJoin = 'round';
    if (p.length === 1) {                                   // a single tap draws a dot
        c.beginPath(); c.arc(p[0][0], p[0][1], w / 2, 0, Math.PI * 2); c.fill();
    } else {                                                // smooth curve through the midpoints
        c.beginPath(); c.moveTo(p[0][0], p[0][1]);
        for (let i = 1; i < p.length - 1; i++) {
            c.quadraticCurveTo(p[i][0], p[i][1], (p[i][0] + p[i + 1][0]) / 2, (p[i][1] + p[i + 1][1]) / 2);
        }
        c.lineTo(p[p.length - 1][0], p[p.length - 1][1]); c.stroke();
    }
    c.restore();
}

function drawAll(c = padCtx) {
    c.clearRect(0, 0, PAINT_W, PAINT_H);
    padStrokes.forEach(s => drawStroke(c, s));
    if (padCurrent) drawStroke(c, padCurrent);
}

// ----- pointer input (mouse, touch and pen) -----
function pointOf(e) {
    const r = padCanvas.getBoundingClientRect();
    const round = n => Math.round(n * 10) / 10;
    return [round((e.clientX - r.left) * PAINT_W / r.width), round((e.clientY - r.top) * PAINT_H / r.height)];
}
let padFrame = 0;
padCanvas.addEventListener('pointerdown', e => {
    padCanvas.setPointerCapture(e.pointerId);
    padCurrent = { ...padBrush, points: [pointOf(e)] };
    drawAll();
});
padCanvas.addEventListener('pointermove', e => {
    if (!padCurrent) return;
    padCurrent.points.push(pointOf(e));
    if (!padFrame) padFrame = requestAnimationFrame(() => { padFrame = 0; drawAll(); });
});
function endStroke() {
    if (!padCurrent) return;
    const s = padCurrent; padCurrent = null;
    setStrokes([...padStrokes, s]);
}
padCanvas.addEventListener('pointerup', endStroke);
padCanvas.addEventListener('pointercancel', endStroke);

// ----- toolbar -----
function renderPaintBar() {
    document.querySelectorAll('.p-tool').forEach(b => b.classList.toggle('on', b.dataset.tool === padBrush.tool));
    document.querySelectorAll('.p-color').forEach(b => b.classList.toggle('on', b.dataset.color === padBrush.color));
    document.querySelectorAll('.p-size').forEach(b => b.classList.toggle('on', +b.dataset.size === padBrush.size));
    $('paintUndo').disabled = !padPast.length;
    $('paintRedo').disabled = !padFuture.length;
    $('paintClear').disabled = !padStrokes.length;
}

function padUndo() { if (!padPast.length) return; padFuture.push(padStrokes); padStrokes = padPast.pop(); savePaint(); drawAll(); renderPaintBar(); }
function padRedo() { if (!padFuture.length) return; padPast.push(padStrokes); padStrokes = padFuture.pop(); savePaint(); drawAll(); renderPaintBar(); }

$('paintBar').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.tool) padBrush.tool = b.dataset.tool;
    if (b.dataset.color) { padBrush.color = b.dataset.color; padBrush.tool = 'pen'; }   // picking a color switches back to the pen
    if (b.dataset.size) padBrush.size = +b.dataset.size;
    if (b.id === 'paintUndo') return padUndo();
    if (b.id === 'paintRedo') return padRedo();
    if (b.id === 'paintClear') return setStrokes([]);                            // clearing can be undone too
    if (b.id === 'paintSave') return chooseDownload(b);
    if (b.id === 'paintClose') return popClose($('paintDialog'));
    renderPaintBar();
});

// ⬇ asks how: on its paper, or just the drawing on a see-through background
async function chooseDownload(from) {
    const how = await askChoice('Save as PNG', [
        { value: 'paper', icon: '📄', label: 'With paper', desc: 'The drawing on the scratchpad\'s background' },
        { value: 'clear', icon: '🔲', label: 'Transparent', desc: 'Only the drawing — to put on top of other things' }
    ], { icon: '⬇', from });
    if (how) downloadPaint(how === 'clear');
}

// save the page as a PNG: with the paper color behind it, or with nothing behind it
function downloadPaint(transparent = false) {
    const out = document.createElement('canvas'), ratio = 2;
    out.width = PAINT_W * ratio; out.height = PAINT_H * ratio;
    const c = out.getContext('2d'); c.scale(ratio, ratio);
    drawAll(c);
    if (!transparent) {
        c.globalCompositeOperation = 'destination-over';
        c.fillStyle = getComputedStyle(padCanvas).backgroundColor; c.fillRect(0, 0, PAINT_W, PAINT_H);
    }
    const a = document.createElement('a');
    a.href = out.toDataURL('image/png'); a.download = `scratch-${dateKey()}${transparent ? '-transparent' : ''}.png`; a.click();
}

// keyboard inside the pad: Ctrl+Z undo, Ctrl+Y / Ctrl+Shift+Z redo, P pen, E eraser
$('paintDialog').addEventListener('keydown', e => {
    const k = e.key.toLowerCase(), mod = e.ctrlKey || e.metaKey;
    if (mod && k === 'z') { e.preventDefault(); e.shiftKey ? padRedo() : padUndo(); }
    else if (mod && k === 'y') { e.preventDefault(); padRedo(); }
    else if (!mod && (k === 'p' || k === 'e')) { padBrush.tool = k === 'p' ? 'pen' : 'eraser'; renderPaintBar(); }
});

// ----- open / close -----
$('paintBtn').addEventListener('click', () => { fitCanvas(); drawAll(); renderPaintBar(); popOpen($('paintDialog'), $('paintBtn')); });
$('paintDialog').addEventListener('click', e => { if (e.target === $('paintDialog')) popClose($('paintDialog')); }); // backdrop
$('paintDialog').addEventListener('close', () => { padCurrent = null; });

// redraw if the theme changes (ink color follows it)
renderers.push(() => { if ($('paintDialog').open) drawAll(); });