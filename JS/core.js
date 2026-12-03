// ===== CORE =====
// Shared state, storage, small helpers, view switching and the toast.
// Loaded first; every other script builds on these globals.

const KEY = 'MyTasky.v1';
const PRIO = { 1: 'Whatever', 2: 'Important', 3: 'Say Wallahi' };

let state = load();
let toastTimer;

function load() {
    try {
        const s = JSON.parse(localStorage.getItem(KEY));
        if (s && Array.isArray(s.tasks)) return s;
    } catch (e) { }
    return {
        dark: false, tasks: [
            { id: uid(), title: 'Welcome to your task manager 🍊', done: false, prio: 2, cat: 'Casual', due: '', created: Date.now() },
            { id: uid(), title: 'Double-click on a task to edit it', done: false, prio: 1, cat: 'Casual', due: '', created: Date.now() },
            { id: uid(), title: 'You can drag and drop tasks to reorder them', done: true, prio: 0, cat: 'Casual', due: '', created: Date.now() }
        ]
    };
}

function save() { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { } }
function uid() { return Math.random().toString(36).slice(2, 10) + Date.now().toString(36); }
const $ = id => document.getElementById(id);

function todayStr() { const d = new Date(); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 10); }
function esc(s) { return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
function commit() { ensureColors(); save(); render(); }

// other views (e.g. archive.js) register their render functions here
const renderers = [];
function render() { renderTasks(); renderers.forEach(f => f()); }

// ===== VIEWS (top tabs: Tasks / Archive / ...) =====
function setView(v) {
    document.querySelectorAll('.view-btn').forEach(b => b.classList.toggle('on', b.dataset.view === v));
    document.querySelectorAll('.view').forEach(s => s.classList.toggle('on', s.dataset.view === v));
}
$('views').addEventListener('click', e => { const b = e.target.closest('.view-btn'); if (b) setView(b.dataset.view); });

// toast (with optional undo button — the undo action lives in tasks.js)
function toast(msg, canUndo = true) {
    $('toastMsg').textContent = msg; $('undoBtn').hidden = !canUndo; $('toast').classList.add('show');
    clearTimeout(toastTimer); toastTimer = setTimeout(() => $('toast').classList.remove('show'), 4500);
}