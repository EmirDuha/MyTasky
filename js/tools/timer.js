// ===== STOPWATCH & TIMER =====
// A pop-up with two tabs: a stopwatch (with laps) and a countdown timer (with presets).
// Time is kept as start / end moments, not by counting ticks, so it stays exact while the
// pop-up is closed, the tab is in the background, or the page is reloaded.
// Saved separately from tasks under its own key.
// The dial → dial.js · alarms at times left → alarms.js (both loaded before this file).
// Uses core.js ($, storageWrite, uid), effects.js (wireDialog), modal.js (showNotice) and sounds.js (sfx).
// Texts go through i18n.js (T).

const TIMER_KEY = 'MyTasky.timer';
const PRESETS = [10, 30, 60];          // minutes (any other time can be typed into the clock)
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

// ----- with the app open in two windows, only one of them rings -----
// The window where the timer was started rings on time. Any other window waits a moment (OTHER_WAIT):
// by then it has heard that the first one rang, and stays quiet. If the first window was closed, the
// other one still rings — just a second later. A shared note ("this one has rung") settles any tie.
const RING_KEY = 'MyTasky.rang', OTHER_WAIT = 1500;
const THIS_WINDOW = uid();
const ringWait = () => tm.cd.by === THIS_WINDOW ? 0 : OTHER_WAIT;
function claimRing(id) {
    try { if (localStorage.getItem(RING_KEY) === id) return false; localStorage.setItem(RING_KEY, id); } catch (e) { }
    return true;
}
const timeIsUp = () => tm.cd.running && Date.now() >= tm.cd.endAt + ringWait();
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
        tm.cd.endAt = Date.now() + tm.cd.left; tm.cd.running = true; tm.cd.by = THIS_WINDOW;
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

function cdFinish() {
    const id = `end:${tm.cd.endAt}`;
    tm.cd.running = false; tm.cd.left = 0;
    changed();
    if (!claimRing(id)) return;               // another window already rang for this timer
    // the longest timer there is, waited out to the end: the secret "Time Lord" medal (progress.js)
    if (tm.cd.duration >= DIAL_MAX * 60000 && !state.timeLord) { state.timeLord = true; commit(); }
    playAlarm();
    $('timerBtn').classList.add('ring');
    setTimeout(() => $('timerBtn').classList.remove('ring'), 2400);
    showNotice(T('Your {len} timer is done.', { len: fmtMinutes(tm.cd.duration) }),
        { title: T("Time's up!"), icon: '⏰', ok: T('OK'), from: $('timerDialog').open ? $('cdStart') : $('timerBtn') });
}
function fmtMinutes(ms) {
    const m = Math.round(ms / 60000);
    return ms < 60000 ? T('{n}-second', { n: Math.round(ms / 1000) }) : m >= 60 && m % 60 === 0 ? T('{n}-hour', { n: m / 60 }) : T('{n}-minute', { n: m });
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
    $('swStart').textContent = T(tm.sw.running ? 'Pause' : el ? 'Resume' : 'Start');
    $('swLap').disabled = !tm.sw.running;
    $('swReset').disabled = !el;
    setHTML($('swLaps'), tm.sw.laps.map((total, i) => {
        const split = total - (tm.sw.laps[i + 1] || 0), n = tm.sw.laps.length - i;
        return `<li><span>${T('Lap {n}', { n })}</span><b>${plain(fmtClock(split, true))}</b><small>${plain(fmtClock(total, true))}</small></li>`;
    }).join(''));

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
    $('cdStart').textContent = T(tm.cd.running ? 'Pause' : idle ? 'Start' : left > 0 ? 'Resume' : 'Restart');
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

// a light loop: smooth while the pop-up is open, and keeps the title / finish check going when closed
let lastPaint = 0;
function tick(now) {
    checkAlarms();
    if (timeIsUp()) cdFinish();
    const open = $('timerDialog').open, busy = tm.cd.running || tm.sw.running;
    if (busy && (open || now - lastPaint > 500)) { lastPaint = now; renderTimer(); }
    requestAnimationFrame(tick);
}
setInterval(() => { checkAlarms(); if (timeIsUp()) cdFinish(); else if (tm.cd.running || tm.sw.running) renderTimer(); }, 1000);  // background tabs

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

// keyboard inside the pop-up: Space start/pause, L lap, R reset
$('timerDialog').addEventListener('keydown', e => {
    if (e.target.closest('input') || e.target.closest('button')) return;
    const k = e.key.toLowerCase();
    if (k === ' ') { e.preventDefault(); tm.mode === 'stopwatch' ? swToggle() : cdToggle(); }
    else if (k === 'l' && tm.mode === 'stopwatch') swLap();
    else if (k === 'r') tm.mode === 'stopwatch' ? swReset() : cdReset();
});

wireDialog($('timerDialog'), { openBtn: $('timerBtn'), closeBtn: $('timerClose'), onOpen: renderTimer });

$('cdPresets').innerHTML = PRESETS.map(m => `<button type="button" class="preset" data-min="${m}">${m < 60 ? T('{m} min', { m }) : T('{h} h', { h: m / 60 })}</button>`).join('');
renderTimer();
requestAnimationFrame(tick);