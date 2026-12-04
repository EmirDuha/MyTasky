// ===== CORE =====
// Shared state, storage, small helpers, view switching and the toast.
// Loaded first; every other script builds on these globals.

const KEY = 'MyTasky.v1';
const PRIO = { 1: 'Whatever', 2: 'Important', 3: 'Emergency' };
const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

let state = load();
let toastTimer;

// ----- storage -----
function load() {
    let s = null;
    try { s = JSON.parse(localStorage.getItem(KEY)); } catch (e) { }
    if (!s || !Array.isArray(s.tasks)) s = {
        dark: false, tasks: [
            { id: uid(), title: 'Welcome to your task manager 🍊', done: false, prio: 2, cat: 'Casual', due: '', created: Date.now() },
            { id: uid(), title: 'Double-click on a task to edit it', done: false, prio: 1, cat: 'Casual', due: '', created: Date.now() },
            { id: uid(), title: 'You can drag and drop tasks to reorder them', done: true, prio: 0, cat: 'Casual', due: '', created: Date.now() }
        ]
    };
    return ensureLists(s);
}
// older saves / imported backups may miss these lists
function ensureLists(s) {
    if (!Array.isArray(s.archive)) s.archive = [];
    if (!Array.isArray(s.routines)) s.routines = [];
    // progress (progress.js): XP kept from deleted things, medals won
    if (!s.bank || typeof s.bank !== 'object') s.bank = { xp: 0, tasks: 0 };
    if (!s.medals || typeof s.medals !== 'object') s.medals = {};
    if (!s.xpReady) {   // data from before XP existed: finished tasks count as 100 XP, with no finish time
        [...s.tasks, ...s.archive].forEach(t => { if (t.done && t.pts == null) t.pts = 100; });
        s.xpReady = true;
    }
    return s;
}
// ----- safe saving -----
// Every write goes through storageWrite: if the browser refuses (storage full, blocked),
// a red bar says so instead of changes silently getting lost.
let storageBroken = false;
function storageWrite(key, value) {
    try {
        localStorage.setItem(key, value);
        if (storageBroken) { storageBroken = false; renderSaveBar(); }
        return true;
    } catch (e) {
        if (!storageBroken) {
            storageBroken = true; renderSaveBar();
            showNotice("Your browser's storage for MyTasky is full, so your latest changes can't be saved.\n\n" +
                'Download a backup now (button in the red bar), then free up space — for example empty the archive or clear the scratchpad.',
                { title: 'Changes are not being saved', icon: '⚠️' });
        }
        return false;
    }
}

// Two windows of MyTasky: each save carries a revision number. If another window saved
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
    if (lostChange) showNotice('MyTasky is open in another window and changed things there, so this window has been refreshed with the latest data. Your last change here was not applied — please do it again.',
        { title: 'Updated from another window', icon: '🔄' });
    else toast('Updated from another window', false);
}
window.addEventListener('storage', e => {
    if (e.key !== KEY) return;
    if (e.newValue) adoptSaved(false);
    else location.reload();          // another window reset everything: start fresh here too
});

// save + redraw everything; call after any change to state
// stampDone / checkRewards / announce: progress.js (XP, levels, medals)
function commit() { ensureLists(state); ensureColors(); stampDone(); const news = checkRewards(); save(); render(); announce(news); }

// other views (archive.js, routines.js, ...) register their render functions here
const renderers = [];
function render() { applyTheme(); renderTasks(); renderers.forEach(f => f()); }

// ----- small helpers -----
const $ = id => document.getElementById(id);
function uid() { return Math.random().toString(36).slice(2, 10) + Date.now().toString(36); }
function esc(s) { return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }

// dates are stored as local 'YYYY-MM-DD' strings
function dateKey(d = new Date()) {
    const pad = n => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
function mondayIndex(d) { return (d.getDay() + 6) % 7; } // Mon = 0 ... Sun = 6

// search a task by its title, its subtasks' titles and its note (q is lower-case)
function matchesQuery(t, q) {
    return !q || [t, ...(t.subs || [])].some(x => x.title.toLowerCase().includes(q)) || (t.note || '').toLowerCase().includes(q);
}

// shared bits of card markup
function prioTag(prio) { return PRIO[prio] ? `<span class="tag prio prio-${prio}">${PRIO[prio]}</span>` : ''; }
function subsTag(t) {
    const subs = t.subs || [];
    return subs.length ? `<span class="tag">☑ ${subs.filter(s => s.done).length}/${subs.length}</span>` : '';
}
// 📝 when the task has a note, 📎 n when it has attachments
function extrasTags(t) {
    const n = (t.files || []).length;
    return (t.note ? '<span class="tag" title="Has a note">📝</span>' : '') + (n ? `<span class="tag" title="Attachments">📎 ${n}</span>` : '');
}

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

// ----- views (top tabs: Tasks / Routines / Archive) -----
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

// ----- toast (optional undo button; the undo action lives in tasks.js) -----
function toast(msg, canUndo = true) {
    $('toastMsg').textContent = msg; $('undoBtn').hidden = !canUndo; $('toast').classList.add('show');
    clearTimeout(toastTimer); toastTimer = setTimeout(() => $('toast').classList.remove('show'), 4500);
}