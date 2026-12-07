// ===== TIMER DIAL =====
// The countdown's ring, like a kitchen timer: 12 o'clock = 0, one full turn = 60 minutes.
// Drag its knob (or the ring) clockwise to add time — keep turning past the top for more hours (up to 5).
// Each extra hour is drawn on top of the full ring in a lighter orange. While the time runs,
// the knob winds back toward the top with what is left. Arrow keys on the knob work too.
// Uses timer.js (tm, cdSet, cdIdle, cdLeft) and sounds.js (sfx).
// Texts go through i18n.js (T).

const DIAL_R = 88, RING = 2 * Math.PI * DIAL_R;       // ring radius / circumference (SVG units)
const DIAL_MAX = 5 * 60;                              // longest timer: 5 h, in minutes

// ----- the dial: 12 o'clock = 0, one full turn = 60 minutes -----
// where the knob sits for a given time: the minutes within the current hour
// (a whole number of hours shows a full ring, not an empty one)
function dialFraction(ms) {
    if (ms <= 0) return 0;
    const f = (ms % 3600000) / 3600000;
    return f === 0 ? 1 : f;
}
// the time the dial is showing: the set length when idle, otherwise what is left (e.g. when paused)
function dialShown() { return cdIdle() ? tm.cd.duration : cdLeft(); }
// which hour-turn the time is on: 1 for 0–60 min, 2 for 1–2 h ... (0 when empty)
function dialLap(ms) { return ms <= 0 ? 0 : Math.min(5, Math.ceil(ms / 3600000)); }
// paint an arc in an hour-turn's shade: a soft gradient of that orange (see the <defs> below)
function setLap(el, n) { el.dataset.lap = n; el.style.stroke = `url(#lapGrad${n})`; el.style.setProperty('--glow', `var(--lap-${n})`); }
function drawDial(ms) {
    const f = dialFraction(ms), a = f * 2 * Math.PI, lap = dialLap(ms);
    // the hours already full: a whole ring in the previous turn's shade…
    $('cdBase').style.display = lap >= 2 ? '' : 'none';
    setLap($('cdBase'), lap - 1);
    // …and the current turn on top of it, one shade lighter
    setLap($('cdRing'), Math.max(1, lap));
    $('cdRing').style.strokeDashoffset = RING * (1 - f);
    const knob = $('cdKnob');
    knob.setAttribute('cx', (100 + DIAL_R * Math.sin(a)).toFixed(2));
    knob.setAttribute('cy', (100 - DIAL_R * Math.cos(a)).toFixed(2));
    const mins = Math.round(ms / 60000);
    knob.setAttribute('aria-valuenow', mins);
    knob.setAttribute('aria-valuetext', T('{h} hours {m} minutes', { h: Math.floor(mins / 60), m: mins % 60 }));
}

// pointer → minute on the dial (0–59) and how far from the center it is (0 = center, 1 = ring)
function dialPoint(e) {
    const r = $('cdDial').getBoundingClientRect();
    const x = e.clientX - (r.left + r.width / 2), y = e.clientY - (r.top + r.height / 2);
    let a = Math.atan2(x, -y); if (a < 0) a += 2 * Math.PI;
    return { min: Math.round(a / (2 * Math.PI) * 60) % 60, dist: Math.hypot(x, y) / (r.width / 2 * DIAL_R / 100) };
}

let dialDrag = null;   // { hours, prev } while dragging
function dialTurn(min, first) {
    const d = dialDrag;
    if (!first) {                                      // crossing 12 o'clock adds / removes an hour
        if (d.prev > 45 && min < 15) d.hours++;
        else if (d.prev < 15 && min > 45) d.hours--;
    }
    if (d.hours < 0) { d.hours = 0; min = 0; }        // can't wind below zero
    if (d.hours * 60 + min > DIAL_MAX) { d.hours = DIAL_MAX / 60; min = 0; }
    d.prev = min;
    const ms = (d.hours * 60 + min) * 60000;
    if (ms !== tm.cd.duration) sfx('dial');            // a tiny tick for each minute, like a kitchen timer
    cdSet(ms);
}
$('cdDial').addEventListener('pointerdown', e => {
    if (tm.cd.running) return;                         // locked while counting down
    const p = dialPoint(e);
    if (e.target.closest('.notch')) return;                                      // clicking a notch removes it instead
    if (e.target !== $('cdKnob') && (p.dist < 0.8 || p.dist > 1.25)) return;   // only the ring band, not the center
    e.preventDefault();
    try { $('cdDial').setPointerCapture(e.pointerId); } catch (err) { }   // keep getting moves outside the ring
    document.activeElement?.blur?.();
    dialDrag = { hours: Math.floor(Math.round(dialShown() / 60000) / 60), prev: 0 };
    dialTurn(p.min, true);
    $('cdDial').classList.add('dragging');
});
$('cdDial').addEventListener('pointermove', e => { if (dialDrag) dialTurn(dialPoint(e).min); });
function dialEnd() { dialDrag = null; $('cdDial').classList.remove('dragging'); }
$('cdDial').addEventListener('pointerup', dialEnd);
$('cdDial').addEventListener('pointercancel', dialEnd);
// keyboard on the knob: arrows ±1 min, Page Up / Down ±5 min
$('cdKnob').addEventListener('keydown', e => {
    const step = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1, PageUp: 5, PageDown: -5 }[e.key];
    if (!step || tm.cd.running) return;
    e.preventDefault();
    // from 9:30, up goes to 10:00 and down to 9:00 (snaps to whole minutes)
    const shown = dialShown() / 60000, from = step > 0 ? Math.floor(shown) : Math.ceil(shown);
    const mins = Math.max(0, Math.min(DIAL_MAX, from + step));
    if (mins * 60000 !== tm.cd.duration) sfx('dial');
    cdSet(mins * 60000);
});

// drawn once: the ring's dash length, one soft gradient per hour-turn, and the minute ticks
$('cdRing').style.strokeDasharray = RING;
// one soft gradient per hour-turn: from a lighter tint (top-left) to the turn's orange (bottom-right)
$('cdDefs').innerHTML = [1, 2, 3, 4, 5].map(n => `
  <linearGradient id="lapGrad${n}" gradientUnits="userSpaceOnUse" x1="25" y1="15" x2="175" y2="185">
    <stop offset="0" style="stop-color:color-mix(in srgb, var(--lap-${n}) 80%, #fff)"></stop>
    <stop offset="1" style="stop-color:var(--lap-${n})"></stop>
  </linearGradient>`).join('');
// tick marks just outside the ring: a longer one every 5 minutes
$('cdTicks').innerHTML = Array.from({ length: 60 }, (_, m) => {
    const a = m / 60 * 2 * Math.PI, major = m % 5 === 0, r1 = major ? 96 : 97.5, r2 = 100.5;
    return `<line class="${major ? 'major' : ''}" x1="${(100 + r1 * Math.sin(a)).toFixed(2)}" y1="${(100 - r1 * Math.cos(a)).toFixed(2)}" x2="${(100 + r2 * Math.sin(a)).toFixed(2)}" y2="${(100 - r2 * Math.cos(a)).toFixed(2)}"></line>`;
}).join('');