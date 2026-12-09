// ===== CORE =====
// The app's data (state), saving it, redrawing, and small helpers every other file uses.
// Loaded right after effects.js and i18n.js; every other script builds on these globals.
//
// ----- what's in state (saved under KEY) -----
//   tasks[]       { id, title, done, prio 0–3, cat, due 'YYYY-MM-DD' | '', created (ms),
//                   subs[] { id, title, done }, note, files[] { id, name, type, size }, open (panel shown),
//                   doneAt (ms) + pts (XP earned) once ticked off — progress.js,
//                   archivedAt (ms) once in the archive, welcome: true for the first-run examples }
//   archive[]     finished tasks sent away (same shape), newest first — archive.js
//   routines[]    { id, title, created 'YYYY-MM-DD', done { 'YYYY-MM-DD': true } } — routines.js
//   catColors     { categoryName: paletteNumber 1–20 } — also the list of categories — categories.js
//   defaultCat    the category that can't be deleted (named in the language of the first run; 'Casual' if missing)
//   bank, medals, seenLevel, xpReady, logoEaten, timeLord — XP & medals — progress.js
//   dark, sound, masterVolume (0–1), alarmVolume (0–2), effects, lang ('en' | 'tr', none = auto) — settings — main.js, settings.js, i18n.js
//   lastBackup, backupSince — the backup reminder — backup.js
//   rev — how many times this data was saved (keeps two windows from overwriting each other)
// The scratchpad (paint.js) and the timer (timer.js) are saved under their own keys; attachments in
// the browser's file database (files.js).

const KEY = 'MyTasky.v1';   // every storage key keeps the app's first name (MyTasky), so data saved before the rename is still found
const PRIO = { 0: T('No Priority'), 1: T('Whatever'), 2: T('Important'), 3: T('Emergency') };
const WEEKDAYS = [T('Mon'), T('Tue'), T('Wed'), T('Thu'), T('Fri'), T('Sat'), T('Sun')];

let state = load();

// ----- loading -----
function load() {
    let s = null;
    try { s = JSON.parse(localStorage.getItem(KEY)); } catch (e) { }
    // first run: the starting categories and examples are made in the language the app opens in
    if (!s || !Array.isArray(s.tasks)) s = { dark: false, defaultCat: T('Casual'), tasks: welcomeTasks(T('Casual')) };
    return ensureLists(s);
}
// the first-run examples. welcome: true → they never earn XP or count for medals (one of them starts ticked)
function welcomeTasks(cat) {
    const t = (title, prio, done = false) => ({ id: uid(), title, done, prio, cat, due: '', created: Date.now(), welcome: true });
    return [
        t(T('Welcome to your task manager 🍊'), 2),
        t(T('Double-click on a task to edit it'), 1),
        t(T('You can send the completed task to the archive with the button right-below'), 0, true)
    ];
}
// older saves / imported backups may miss some parts
function ensureLists(s) {
    if (!Array.isArray(s.archive)) s.archive = [];
    if (!Array.isArray(s.routines)) s.routines = [];
    if (!s.bank || typeof s.bank !== 'object') s.bank = { xp: 0, tasks: 0 };
    if (!s.medals || typeof s.medals !== 'object') s.medals = {};
    if (!s.xpReady) {   // data from before XP existed: finished tasks count as 100 XP, with no finish time
        [...s.tasks, ...s.archive].forEach(t => { if (t.done && t.pts == null && !t.welcome) t.pts = 100; });
        s.xpReady = true;
    }
    return s;
}

// ----- safe saving -----
// Every write goes through storageWrite: if the browser refuses (storage full, blocked),
// a red bar says so instead of changes silently getting lost (backup.js draws the bar).
let storageBroken = false;
function storageWrite(key, value) {
    try {
        localStorage.setItem(key, value);
        if (storageBroken) { storageBroken = false; renderSaveBar(); }
        return true;
    } catch (e) {
        if (!storageBroken) {
            storageBroken = true; renderSaveBar();
            showNotice(T("Your browser's storage for Clementask is full, so your latest changes can't be saved.") + '\n\n' +
                T('Download a backup now (button in the red bar), then free up space — for example empty the archive or clear the scratchpad.'),
                { title: T('Changes are not being saved'), icon: '⚠️' });
        }
        return false;
    }
}

// Two windows of Clementask: each save carries a revision number. If another window saved
// something this one hasn't seen yet, this window refreshes instead of overwriting it.
function storedRev() { try { return (JSON.parse(localStorage.getItem(KEY)) || {}).rev || 0; } catch (e) { return 0; } }
function save() {
    if (storedRev() > (state.rev || 0)) { adoptSaved(true); return false; }
    state.rev = (state.rev || 0) + 1;
    const ok = storageWrite(KEY, JSON.stringify(state));
    if (!ok) state.rev--;
    return ok;
}
// load what the other window saved and redraw (lostChange: this window's last change was dropped)
function adoptSaved(lostChange) {
    state = load(); render();
    if (lostChange) showNotice(T('Clementask is open in another window and changed things there, so this window has been refreshed with the latest data. Your last change here was not applied — please do it again.'),
        { title: T('Updated from another window'), icon: '🔄' });
    else toast(T('Updated from another window'), false);
}
window.addEventListener('storage', e => {
    if (e.key !== KEY) return;
    if (e.newValue) adoptSaved(false);
    else location.reload();          // another window reset everything: start fresh here too
});

// ----- commit = tidy up + save + redraw; call after any change to state -----
// Other files hook in without core having to know them:
//   beforeSave  runs on the data first (e.g. categories.js fills in colors, progress.js stamps XP)
//   renderers   draw a part of the page (every view registers one)
//   afterRender runs once the page is drawn (e.g. progress.js pops up a new level)
const beforeSave = [], renderers = [], afterRender = [];
function commit() {
    ensureLists(state);
    beforeSave.forEach(f => f());
    save();
    render();
    afterRender.forEach(f => f());
}
function render() { renderers.forEach(f => f()); }

// ----- small helpers -----
const $ = id => document.getElementById(id);
function uid() { return Math.random().toString(36).slice(2, 10) + Date.now().toString(36); }
function esc(s) { return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
// is the keyboard busy in a text field? (then single-key shortcuts must stay quiet)
function isTyping() {
    const el = document.activeElement;
    return ['INPUT', 'SELECT', 'TEXTAREA'].includes(el.tagName) || el.isContentEditable;
}
// start downloading a file (href: a blob: / data: address)
function downloadFile(href, name) {
    const a = document.createElement('a');
    a.href = href; a.download = name; a.click();
}
// put new HTML inside an element only if it is different from last time. Things redrawn every frame
// (the stopwatch / timer) would otherwise swap the elements under the mouse, and clicks on them get lost
function setHTML(el, html) {
    if (el._html === html) return;
    el.innerHTML = html; el._html = html;
}
// the friendly message shown where a list is empty (icon: an emoji or a picture from img/)
function emptyState(icon, text, extraClass = '') {
    const pic = icon.endsWith('.svg') ? `<img class="empty-ico" src="img/${icon}" alt="">` : icon;
    return `<div class="empty ${extraClass}"><div>${pic}</div>${text}</div>`;
}

// ----- dates: stored as local 'YYYY-MM-DD' strings -----
const DAY = 86400000;
function dateKey(d = new Date()) {
    const pad = n => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
const fromKey = key => new Date(key + 'T00:00');                     // 'YYYY-MM-DD' → that day, 00:00
function addDays(n, from = new Date()) { const d = new Date(from); d.setDate(d.getDate() + n); return d; }
// whole days from a to b (dates or keys): 1 = b is the day after a
function daysBetween(a, b) {
    const day = x => typeof x === 'string' ? fromKey(x) : new Date(x.getFullYear(), x.getMonth(), x.getDate());
    return Math.round((day(b) - day(a)) / DAY);
}
// write a date for people: fmtDate(d, { weekday: 'long' }) → "Saturday"
function fmtDate(d, opts) { return (typeof d === 'string' ? fromKey(d) : new Date(d)).toLocaleDateString(LOCALE, opts); }
function mondayIndex(d) { return (d.getDay() + 6) % 7; } // Mon = 0 ... Sun = 6

// double-click rename: Enter saves, Escape cancels, clicking away saves
function editInline(el, maxLen, apply) {
    el.contentEditable = true; el.focus();
    document.getSelection().selectAllChildren(el);
    let done = false;
    const finish = keep => {
        if (done) return; done = true;
        el.onblur = el.onkeydown = null;
        el.contentEditable = false;
        const v = el.textContent.trim();
        if (keep && v) apply(v.slice(0, maxLen));
        commit();
    };
    // Enter/Esc finish at once: the blur event alone isn't reliable (it doesn't fire while the window is in the background)
    el.onkeydown = ev => {
        if (ev.key === 'Enter') { ev.preventDefault(); finish(true); el.blur(); }
        if (ev.key === 'Escape') { ev.preventDefault(); finish(false); el.blur(); }
    };
    el.onblur = () => finish(true);
}

// ----- views (top tabs: Tasks / Routines / Stats / Archive) -----
function setView(v) {
    document.querySelectorAll('.view-btn').forEach(b => b.classList.toggle('on', b.dataset.view === v));
    document.querySelectorAll('.view').forEach(s => s.classList.toggle('on', s.dataset.view === v));
    placeSliders();   // tab bars that were hidden in the other views
}
$('views').addEventListener('click', e => {
    const b = e.target.closest('.view-btn'); if (!b) return;
    if (!b.classList.contains('on')) sfx('tab');
    setView(b.dataset.view);
});

// ----- toast (optional undo button; what it undoes lives in tasks/actions.js) -----
let toastTimer;
function toast(msg, canUndo = true) {
    $('toastMsg').textContent = msg; $('undoBtn').hidden = !canUndo; $('toast').classList.add('show');
    clearTimeout(toastTimer); toastTimer = setTimeout(() => $('toast').classList.remove('show'), 4500);
}