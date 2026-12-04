// ===== STOPWATCH & TIMER =====
// A pop-up with two tabs: a stopwatch (with laps) and a countdown timer (with presets).
// The timer ring is a dial like a kitchen timer: one full turn = 60 minutes. Drag its knob
// (or the ring) clockwise to add time — keep turning past the top for more hours (up to 5).
// Each extra hour is drawn on top of the full ring in a lighter orange. While the time runs,
// the knob winds back toward the top with what is left.
// Alarms: extra short alerts at chosen times LEFT (e.g. 0:20 = "20 minutes to go"), shown as
// red notches on the dial — the knob reaching a notch is when it rings. Alarms that land on the
// same spot (long timers) show as red dots stacked on that notch.
// Time is kept as start / end moments, not by counting ticks, so it stays exact while the
// pop-up is closed, the tab is in the background, or the page is reloaded.
// Saved separately from tasks under its own key.
// Uses core.js ($), effects.js (popOpen, popClose, calm), modal.js (showNotice) and sounds.js (sfx).

const TIMER_KEY = 'MyTasky.timer';
const PRESETS = [10, 30, 60];          // minutes (any other time can be typed into the clock)
const DIAL_R = 88, RING = 2 * Math.PI * DIAL_R;       // ring radius / circumference (SVG units)
const DIAL_MAX = 5 * 60;                              // longest timer: 5 h, in minutes
const APP_TITLE = document.title;

let tm = loadTimer();

function loadTimer() {
    const fresh = {
        mode: 'stopwatch',
        sw: { running: false, startedAt: 0, base: 0, laps: [] },        // laps: total times, newest first
        cd: { running: false, endAt: 0, duration: 5 * 60000, left: 5 * 60000 }
    };
    let t = fresh;
    try { t = Object.assign(fresh, JSON.parse(localStorage.getItem(TIMER_KEY)) || {}); } catch (e) { }
    return withAlarmFields(t);
}
// timer data saved before alarms existed (or arriving from another window) gets the missing fields
function withAlarmFields(t) {
    t.cd.alarms = Array.isArray(t.cd.alarms) ? t.cd.alarms : [];   // times left (ms) that ring a short alert
    t.cd.fired = Array.isArray(t.cd.fired) ? t.cd.fired : [];      // the ones that already rang in this run
    t.cd.alarmsOn = !!t.cd.alarmsOn;
    return t;
}
function saveTimer() { storageWrite(TIMER_KEY, JSON.stringify(tm)); }
// started / paused in another window: follow it here
window.addEventListener('storage', e => { if (e.key === TIMER_KEY && e.newValue) { tm = loadTimer(); renderTimer(); } });

// ----- time math -----
const swElapsed = () => tm.sw.base + (tm.sw.running ? Date.now() - tm.sw.startedAt : 0);
const cdLeft = () => tm.cd.running ? Math.max(0, tm.cd.endAt - Date.now()) : tm.cd.left;
const cdIdle = () => !tm.cd.running && tm.cd.left === tm.cd.duration;
const pad2 = n => String(n).padStart(2, '0');

// 01:02.34 (stopwatch, with hundredths) or 1:02:03
function fmtClock(ms, hundredths) {
    const h = Math.floor(ms / 3600000), m = Math.floor(ms / 60000) % 60, s = Math.floor(ms / 1000) % 60;
    const main = (h ? `${h}:${pad2(m)}` : pad2(m)) + ':' + pad2(s);
    return hundredths ? `${main}<small>.${pad2(Math.floor(ms / 10) % 100)}</small>` : main;
}
const plain = html => html.replace(/<[^>]+>/g, '');

// ----- stopwatch -----
function swToggle() {
    const now = Date.now();
    if (tm.sw.running) { tm.sw.base += now - tm.sw.startedAt; tm.sw.running = false; }
    else { tm.sw.startedAt = now; tm.sw.running = true; sfx('start'); }
    changed();
}
function swLap() { if (tm.sw.running) { tm.sw.laps.unshift(swElapsed()); sfx('tick'); changed(); } }
function swReset() { tm.sw = { running: false, startedAt: 0, base: 0, laps: [] }; changed(); }

// ----- countdown -----
function cdToggle() {
    if (tm.cd.running) { tm.cd.left = cdLeft(); tm.cd.running = false; }
    else {
        if (tm.cd.left <= 0) tm.cd.left = tm.cd.duration;
        if (tm.cd.left <= 0) return;                      // nothing set
        if (tm.cd.left === tm.cd.duration) tm.cd.fired = [];         // a fresh run: every alarm may ring again
        tm.cd.endAt = Date.now() + tm.cd.left; tm.cd.running = true;
        markPassedAlarms();
        sfx('start');
    }
    changed();
}
function cdReset() { tm.cd.running = false; tm.cd.left = tm.cd.duration; tm.cd.fired = []; changed(); }
function cdSet(ms) {
    if (tm.cd.running) return;
    tm.cd.duration = tm.cd.left = Math.max(0, Math.min(ms, DIAL_MAX * 60000));
    tm.cd.fired = [];
    changed();
}

// ----- alarms (times left) -----
// "30 min" / "1 h 10 min" — easier to read than a clock for an alarm label
function fmtLeft(ms) {
    const m = Math.round(ms / 60000), h = Math.floor(m / 60);
    return h ? `${h} h${m % 60 ? ` ${m % 60} min` : ''}` : `${m} min`;
}
function addAlarms(list) {
    tm.cd.alarms = [...new Set([...tm.cd.alarms, ...list])].sort((a, b) => b - a);   // in the order they ring
    if (tm.cd.running) markPassedAlarms();
    changed();
}
function removeAlarm(ms) { tm.cd.alarms = tm.cd.alarms.filter(a => a !== ms); tm.cd.fired = tm.cd.fired.filter(a => a !== ms); changed(); }
// alarms at or above the time left can't ring any more in this run: count them as done (silently)
function markPassedAlarms() { const left = cdLeft(); tm.cd.alarms.forEach(a => { if (a >= left && !tm.cd.fired.includes(a)) tm.cd.fired.push(a); }); }
function checkAlarms() {
    withAlarmFields(tm);
    if (!tm.cd.running || !tm.cd.alarmsOn) return;
    const left = cdLeft();
    const due = tm.cd.alarms.filter(a => left <= a && !tm.cd.fired.includes(a));
    if (!due.length) return;
    tm.cd.fired.push(...due);
    sfx('chime', { always: true, volume: alarmVolume() });   // like the main alarm, rings even when sound effects are off
    toast(`⏰ ${fmtLeft(Math.min(...due))} left`, false);
    $('timerBtn').classList.add('ring'); setTimeout(() => $('timerBtn').classList.remove('ring'), 2000);
    changed();
}
function renderAlarms() {
    $('cdAlarmsOn').checked = tm.cd.alarmsOn;
    $('cdAlarmPanel').hidden = !tm.cd.alarmsOn;
    if (!tm.cd.alarmsOn) { $('cdNotches').innerHTML = ''; return; }
    // alarms still to ring, grouped by where they land on the dial (a long timer can put
    // e.g. "1 h 20 left" and "20 min left" on the same spot). Per spot: the first to ring is
    // the notch; every other one is a red dot stacked outward. Ones that rang disappear.
    const spots = new Map();
    tm.cd.alarms.filter(a => a < tm.cd.duration && !tm.cd.fired.includes(a)).forEach(a => {
        const spot = Math.round(dialFraction(a) * 60) % 60;
        spots.set(spot, [...(spots.get(spot) || []), a]);
    });
    $('cdNotches').innerHTML = [...spots.values()].map(group => {
        group.sort((a, b) => b - a);                                    // in the order they ring
        const ang = dialFraction(group[0]) * 2 * Math.PI;
        const x = r => (100 + r * Math.sin(ang)).toFixed(2), y = r => (100 - r * Math.cos(ang)).toFixed(2);
        const tip = a => `<title>⏰ ${fmtLeft(a)} left — click to remove</title>`;
        return `<g class="notch" data-ms="${group[0]}">${tip(group[0])}
            <line class="notch-hit" x1="${x(76)}" y1="${y(76)}" x2="${x(100)}" y2="${y(100)}"></line>
            <line class="notch-mark" x1="${x(78)}" y1="${y(78)}" x2="${x(98)}" y2="${y(98)}"></line></g>` +
            group.slice(1).map((a, k) => {
                const r = 107 + k * 9;
                return `<g class="notch notch-dot" data-ms="${a}">${tip(a)}
                  <circle class="notch-hit" cx="${x(r)}" cy="${y(r)}" r="6"></circle>
                  <circle class="notch-mark" cx="${x(r)}" cy="${y(r)}" r="3.7"></circle></g>`;
            }).join('');
    }).join('');
}
function cdFinish() {
    tm.cd.running = false; tm.cd.left = 0;
    changed();
    playAlarm();
    $('timerBtn').classList.add('ring');
    setTimeout(() => $('timerBtn').classList.remove('ring'), 2400);
    showNotice(`Your ${fmtMinutes(tm.cd.duration)} timer is done.`,
        { title: "Time's up!", icon: '⏰', ok: 'OK', from: $('timerDialog').open ? $('cdStart') : $('timerBtn') });
}
function fmtMinutes(ms) {
    const m = Math.round(ms / 60000);
    return ms < 60000 ? `${Math.round(ms / 1000)}-second` : m >= 60 && m % 60 === 0 ? `${m / 60}-hour` : `${m}-minute`;
}

// ----- sound: the alarm rings even when sound effects are switched off (sounds.js) -----
function playAlarm() { sfx('alarm', { always: true, volume: alarmVolume() }); }

// ----- drawing -----
function changed() { saveTimer(); renderTimer(); }

function renderTimer() {
    withAlarmFields(tm);
    // tabs
    document.querySelectorAll('.tmode').forEach(b => b.classList.toggle('on', b.dataset.mode === tm.mode));
    document.querySelectorAll('.tpane').forEach(p => p.classList.toggle('on', p.dataset.mode === tm.mode));

    // stopwatch
    const el = swElapsed();
    $('swDisplay').innerHTML = fmtClock(el, true);
    $('swStart').textContent = tm.sw.running ? 'Pause' : el ? 'Resume' : 'Start';
    $('swLap').disabled = !tm.sw.running;
    $('swReset').disabled = !el;
    $('swLaps').innerHTML = tm.sw.laps.map((total, i) => {
        const split = total - (tm.sw.laps[i + 1] || 0), n = tm.sw.laps.length - i;
        return `<li><span>Lap ${n}</span><b>${plain(fmtClock(split, true))}</b><small>${plain(fmtClock(total, true))}</small></li>`;
    }).join('');

    // countdown
    const left = cdLeft(), idle = cdIdle();
    $('cdInputs').hidden = !idle;
    $('cdDisplay').hidden = idle;
    $('cdDisplay').textContent = fmtClock(Math.ceil(left / 1000) * 1000, false);
    if (idle && document.activeElement?.closest?.('#cdInputs') == null) {
        const total = Math.round(tm.cd.duration / 1000);
        $('cdH').value = pad2(Math.floor(total / 3600)); $('cdM').value = pad2(Math.floor(total / 60) % 60); $('cdS').value = pad2(total % 60);
    }
    drawDial(dialShown());
    $('cdDial').classList.toggle('locked', tm.cd.running);
    $('cdHint').style.visibility = idle ? 'visible' : 'hidden';   // keeps its space, so nothing jumps
    $('cdStart').textContent = tm.cd.running ? 'Pause' : idle ? 'Start' : left > 0 ? 'Resume' : 'Restart';
    $('cdStart').disabled = !tm.cd.duration;
    $('cdReset').disabled = idle;
    renderAlarms();
    document.querySelectorAll('.preset').forEach(b => {
        b.disabled = tm.cd.running;
        b.classList.toggle('on', +b.dataset.min * 60000 === tm.cd.duration);
    });

    // header button + window title show what's running
    const busy = tm.cd.running || tm.sw.running;
    $('timerBtn').classList.toggle('live', busy);
    document.title = tm.cd.running ? `⏳ ${fmtClock(Math.ceil(left / 1000) * 1000)} · ${APP_TITLE}`
        : tm.sw.running ? `⏱ ${plain(fmtClock(el, false))} · ${APP_TITLE}` : APP_TITLE;
}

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
    knob.setAttribute('aria-valuetext', `${Math.floor(mins / 60)} hours ${mins % 60} minutes`);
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

// a light loop: smooth while the pop-up is open, and keeps the title / finish check going when closed
let lastPaint = 0;
function tick(now) {
    checkAlarms();
    if (tm.cd.running && Date.now() >= tm.cd.endAt) cdFinish();
    const open = $('timerDialog').open, busy = tm.cd.running || tm.sw.running;
    if (busy && (open || now - lastPaint > 500)) { lastPaint = now; renderTimer(); }
    requestAnimationFrame(tick);
}
setInterval(() => { checkAlarms(); if (tm.cd.running && Date.now() >= tm.cd.endAt) cdFinish(); else if (tm.cd.running || tm.sw.running) renderTimer(); }, 1000);  // background tabs

// ----- controls -----
$('timerTabs').addEventListener('click', e => { const b = e.target.closest('.tmode'); if (b) { if (tm.mode !== b.dataset.mode) sfx('tab'); tm.mode = b.dataset.mode; changed(); } });
$('swStart').addEventListener('click', swToggle);
$('swLap').addEventListener('click', swLap);
$('swReset').addEventListener('click', swReset);
$('cdStart').addEventListener('click', cdToggle);
$('cdReset').addEventListener('click', cdReset);
$('cdPresets').addEventListener('click', e => { const b = e.target.closest('.preset'); if (b) cdSet(+b.dataset.min * 60000); });
$('cdInputs').addEventListener('change', () => {
    const v = id => Math.max(0, parseInt($(id).value, 10) || 0);
    cdSet((v('cdH') * 3600 + v('cdM') * 60 + v('cdS')) * 1000);
});
$('cdInputs').addEventListener('keydown', e => { if (e.key === 'Enter') { e.target.blur(); cdToggle(); } });
$('cdInputs').addEventListener('focusin', e => e.target.select());

// alarm panel: tick the box to open it, set hh : mm + Enter; click a red notch on the dial to remove one
$('cdAlarmsOn').addEventListener('change', e => {
    tm.cd.alarmsOn = e.target.checked; changed();
    if (tm.cd.alarmsOn) $('cdAlarmH').focus();
});
// the alarm fields read "hh : mm" time left; it has to fit inside the timer, or it can't ring
function alarmFieldsMs() { return ((parseInt($('cdAlarmH').value, 10) || 0) * 60 + (parseInt($('cdAlarmM').value, 10) || 0)) * 60000; }
function alarmProblem(ms) {
    const limit = tm.cd.running ? cdLeft() : tm.cd.duration;
    if (ms <= 0) return 'Set a time first';
    if (ms >= limit) return `That's not inside the timer (${fmtLeft(limit)}${tm.cd.running ? ' left' : ''}) — pick less`;
    if (tm.cd.alarms.includes(ms)) return 'That alarm is already set';
    return '';
}
function submitAlarmInput() {
    const ms = alarmFieldsMs(), problem = alarmProblem(ms), box = $('cdAlarmTime');
    $('cdAlarmError').textContent = problem;
    $('cdAlarmError').hidden = !problem;
    box.classList.remove('invalid'); void box.offsetWidth;            // restart the little shake
    box.classList.toggle('invalid', !!problem);
    if (problem) return sfx('error');
    addAlarms([ms]);
    ['cdAlarmH', 'cdAlarmM'].forEach(id => { $(id).value = '00'; $(id).dataset.last = '00'; });
    $('cdAlarmH').focus();
}
$('cdAlarmAdd').addEventListener('click', submitAlarmInput);
// the hh : mm fields work like a digital clock, wherever the cursor is:
//   hours: one digit (0–5), then it moves on to the minutes
//   minutes: digits slide in from the right — 4 → 04, then 5 → 45
//   ↑ / ↓ change by one, Backspace removes the last digit, Enter adds the alarm
const alarmFields = $('cdAlarmTime');
function clearAlarmWarning() { alarmFields.classList.remove('invalid'); $('cdAlarmError').hidden = true; }
function alarmDigit(field, d) {
    if (field.id === 'cdAlarmH') { field.value = pad2(Math.min(5, d)); $('cdAlarmM').focus(); }
    else {
        const next = (field.dataset.fresh ? 0 : +field.value % 10) * 10 + d;
        field.value = pad2(next > 59 ? d : next);
        delete field.dataset.fresh;
    }
    clearAlarmWarning();
}
alarmFields.addEventListener('focusin', e => { if (e.target.matches('.a-in')) { e.target.dataset.fresh = '1'; e.target.select(); } });
alarmFields.addEventListener('keydown', e => {
    const f = e.target; if (!f.matches('.a-in')) return;
    const max = f.id === 'cdAlarmH' ? 5 : 59;
    if (/^\d$/.test(e.key)) { e.preventDefault(); alarmDigit(f, +e.key); }
    else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
        e.preventDefault();
        f.value = pad2(Math.max(0, Math.min(max, (+f.value || 0) + (e.key === 'ArrowUp' ? 1 : -1))));
        delete f.dataset.fresh; clearAlarmWarning();
    }
    else if (e.key === 'Backspace') { e.preventDefault(); f.value = pad2(Math.floor((+f.value || 0) / 10)); delete f.dataset.fresh; clearAlarmWarning(); }
    else if (e.key === 'Enter') { e.preventDefault(); submitAlarmInput(); }
    else if (e.key.length === 1) e.preventDefault();                       // letters etc. do nothing
});
// phones' on-screen keyboards may skip the key events: take the digit typed from the text instead
alarmFields.addEventListener('input', e => {
    const f = e.target, d = (f.value.match(/\d(?=\D*$)/) || [])[0];
    f.value = f.dataset.last || '00';
    if (d !== undefined) alarmDigit(f, +d);
});
alarmFields.addEventListener('focusout', e => { if (e.target.matches('.a-in')) e.target.dataset.last = e.target.value; });
alarmFields.addEventListener('keyup', e => { if (e.target.matches('.a-in')) e.target.dataset.last = e.target.value; });$('cdNotches').addEventListener('click', e => { const n = e.target.closest('.notch'); if (n) { removeAlarm(+n.dataset.ms); sfx('undo'); } });

// keyboard inside the pop-up: Space start/pause, L lap, R reset
$('timerDialog').addEventListener('keydown', e => {
    if (e.target.closest('input') || e.target.closest('button')) return;
    const k = e.key.toLowerCase();
    if (k === ' ') { e.preventDefault(); tm.mode === 'stopwatch' ? swToggle() : cdToggle(); }
    else if (k === 'l' && tm.mode === 'stopwatch') swLap();
    else if (k === 'r') tm.mode === 'stopwatch' ? swReset() : cdReset();
});

$('timerBtn').addEventListener('click', () => { renderTimer(); popOpen($('timerDialog'), $('timerBtn')); });
$('timerClose').addEventListener('click', () => popClose($('timerDialog')));
$('timerDialog').addEventListener('click', e => { if (e.target === $('timerDialog')) popClose($('timerDialog')); }); // backdrop

$('cdPresets').innerHTML = PRESETS.map(m => `<button type="button" class="preset" data-min="${m}">${m < 60 ? m + ' min' : m / 60 + ' h'}</button>`).join('');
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
renderTimer();
requestAnimationFrame(tick);