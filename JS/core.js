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
    return s;
}
function save() { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { } }

// save + redraw everything; call after any change to state
function commit() { ensureLists(state); ensureColors(); save(); render(); }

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
    const finish = keep => {
        el.contentEditable = false;
        const v = el.textContent.trim();
        if (keep && v) apply(v.slice(0, maxLen));
        commit();
    };
    el.onkeydown = ev => { if (ev.key === 'Enter') { ev.preventDefault(); el.blur(); } if (ev.key === 'Escape') { el.onblur = null; finish(false); } };
    el.onblur = () => finish(true);
}

// ----- views (top tabs: Tasks / Routines / Archive) -----
function setView(v) {
    document.querySelectorAll('.view-btn').forEach(b => b.classList.toggle('on', b.dataset.view === v));
    document.querySelectorAll('.view').forEach(s => s.classList.toggle('on', s.dataset.view === v));
}
$('views').addEventListener('click', e => { const b = e.target.closest('.view-btn'); if (b) setView(b.dataset.view); });

// ----- toast (optional undo button; the undo action lives in tasks.js) -----
function toast(msg, canUndo = true) {
    $('toastMsg').textContent = msg; $('undoBtn').hidden = !canUndo; $('toast').classList.add('show');
    clearTimeout(toastTimer); toastTimer = setTimeout(() => $('toast').classList.remove('show'), 4500);
}