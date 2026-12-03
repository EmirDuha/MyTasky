// constant values

const KEY = 'MyTasky.v1';
const CATS = ['Casual', 'Project', 'Study', 'Erasmus', 'Game', 'Anime']; // starting categories (first run only)
const DEFAULT_CAT = 'Casual'; // can't be deleted; tasks of deleted categories move here
const PRIO = { 1: 'Whatever', 2: 'Important', 3: 'Say Wallahi' };
const PALETTE_SIZE = 20; // colors are defined in CSS as --cat-1 ... --cat-20

let state = load();
let filter = 'all', // 'all' or a priority number as string ('3', '2', '1', '0')
    catFilter = 'All', query = '', lastDeleted = null, toastTimer;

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
// categories: state.catColors = { name: paletteNumber (1-20) } — this is the category list
function isValidColor(n) { return Number.isInteger(n) && n >= 1 && n <= PALETTE_SIZE; }
function nextColor() {
    const used = new Set(Object.values(state.catColors));
    for (let n = 1; n <= PALETTE_SIZE; n++) if (!used.has(n)) return n;
    return (Object.keys(state.catColors).length % PALETTE_SIZE) + 1;
}
function ensureColors() {
    if (!state.catColors || typeof state.catColors !== 'object') state.catColors = {};
    const firstRun = Object.keys(state.catColors).length === 0;
    const names = [...Object.keys(state.catColors), ...(firstRun ? CATS : []), DEFAULT_CAT, ...state.tasks.map(t => t.cat).filter(Boolean)];
    names.forEach(c => { if (!isValidColor(state.catColors[c])) delete state.catColors[c]; });
    names.forEach(c => { if (!state.catColors[c]) state.catColors[c] = nextColor(); });
}
function catColor(c) { return state.catColors && state.catColors[c] ? `var(--cat-${state.catColors[c]})` : 'transparent'; }
function dot(c) { return `<i class="dot" style="--c:${catColor(c)}"></i>`; }

function save() { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { } }
function uid() { return Math.random().toString(36).slice(2, 10) + Date.now().toString(36); }
const $ = id => document.getElementById(id);

function todayStr() { const d = new Date(); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 10); }
function fmtDue(due) {
    if (!due) return null;
    const t = todayStr();
    const diff = Math.round((new Date(due) - new Date(t)) / 86400000);
    if (diff === 0) return ['Today', 'today'];
    if (diff === 1) return ['Tomorrow', ''];
    if (diff === -1) return ['Yesterday', 'late'];
    if (diff < 0) return [Math.abs(diff) + ' days late', 'late'];
    if (diff < 7) return [new Date(due).toLocaleDateString('en-US', { weekday: 'long' }), ''];
    return [new Date(due).toLocaleDateString('en-US', { day: 'numeric', month: 'short' }), ''];
}

// other views (e.g. archive.js) register their render functions here
const renderers = [];
function render() { renderTasks(); renderers.forEach(f => f()); }

// ===== VIEWS (top tabs: Tasks / Archive / ...) =====
function setView(v) {
    document.querySelectorAll('.view-btn').forEach(b => b.classList.toggle('on', b.dataset.view === v));
    document.querySelectorAll('.view').forEach(s => s.classList.toggle('on', s.dataset.view === v));
}
$('views').addEventListener('click', e => { const b = e.target.closest('.view-btn'); if (b) setView(b.dataset.view); });

function renderTasks() {
    document.body.classList.toggle('dark', !!state.dark);
    $('themeBtn').textContent = state.dark ? '☀️' : '🌙';

    // categories
    ensureColors();
    const cats = Object.keys(state.catColors);
    const sel = $('newCat'), cur = sel.value || DEFAULT_CAT;
    sel.innerHTML = cats.map(c => `<option>${esc(c)}</option>`).join('') +
        '<option value="__new">+ New Category</option><option value="__manage">⚙ Manage Categories</option>';
    sel.value = cats.includes(cur) ? cur : DEFAULT_CAT;
    paintSelect();
    const used = ['All', ...cats.filter(c => state.tasks.some(t => t.cat === c))];
    if (!used.includes(catFilter)) catFilter = 'All';
    $('chips').innerHTML = used.length > 2 ? used.map(c => `<button class="chip ${c === catFilter ? 'on' : ''}" data-c="${esc(c)}">${c === 'All' ? '' : dot(c)}${esc(c)}</button>`).join('') : '';

    // progress
    const total = state.tasks.length, done = state.tasks.filter(t => t.done).length;
    $('progressText').textContent = `${done} / ${total} completed`;
    $('barFill').style.width = total ? (done / total * 100) + '%' : '0%';
    const left = total - done;
    $('greet').textContent = total === 0 ? 'Nothing to see here...' :
        left === 0 ? 'All done, congratulations! 🎉' : greeting() + ` — ${left} tasks remaining`;
    $('leftText').textContent = left ? `${left} active tasks` : '';
    $('archiveDone').style.visibility = done ? 'visible' : 'hidden';

    // list
    const q = query.toLowerCase();
    const items = state.tasks.filter(t =>
        (filter === 'all' || (t.prio || 0) === +filter) &&
        (catFilter === 'All' || t.cat === catFilter) &&
        (!q || [t, ...(t.subs || [])].some(x => x.title.toLowerCase().includes(q)))
    ).sort(byPrio);
    const list = $('list');
    if (!items.length) {
        list.innerHTML = `<div class="empty"><div>🧡</div>${q ? 'No tasks match your search.' : filter !== 'all' ? 'No tasks with this priority.' : 'Nothing to do, so make some!'}</div>`;
        return;
    }
    list.innerHTML = items.map(t => {
        const due = fmtDue(t.due);
        const p = PRIO[t.prio];
        const subs = t.subs || [];
        const subsDone = subs.filter(s => s.done).length;
        return `<li class="task ${t.done ? 'done' : ''}" draggable="true" data-id="${t.id}" style="--c:${catColor(t.cat)}">
      <button class="check" data-a="toggle" title="Toggle"> ${t.done ? '✓' : ''}</button>
      <div class="body">
        <div class="title" data-a="edit">${esc(t.title)}</div>
        <div class="meta">
          ${subs.length ? `<span class="tag">☑ ${subsDone}/${subs.length}</span>` : ''}
          ${p ? `<span class="tag prio prio-${t.prio}">${p}</span>` : ''}
          ${due ? `<span class="tag ${t.done ? '' : due[1]}">📅 ${due[0]}</span>` : ''}
        </div>
      </div>
      <button class="chev ${t.open ? 'open' : ''} ${subs.length ? 'has' : ''}" data-a="open" title="Subtasks"><i></i></button>
      <div class="actions">
        <button class="act" data-a="prio" title="Change Priority">⚑</button>
        <button class="act" data-a="del" title="Delete">🗑</button>
      </div>
    </li>${t.open ? renderSubs(t) : ''}`;
    }).join('');
}

// highest priority first; same priority keeps your manual (drag) order
function byPrio(a, b) { return (b.prio || 0) - (a.prio || 0); }
function samePrio(idA, idB) { return (find(idA)?.prio || 0) === (find(idB)?.prio || 0); }

// subtasks panel under an opened task
function renderSubs(t) {
    return `<li class="subs" data-id="${t.id}" style="--c:${catColor(t.cat)}">
      <ul class="sub-list">${(t.subs || []).map(s => `
        <li class="sub ${s.done ? 'done' : ''}" data-sid="${s.id}">
          <button class="check sm" data-a="subtoggle" title="Toggle">${s.done ? '✓' : ''}</button>
          <div class="title" data-a="edit">${esc(s.title)}</div>
          <button class="act" data-a="subdel" title="Delete subtask">✕</button>
        </li>`).join('')}
      </ul>
      <form class="sub-add"><input type="text" placeholder="+ Add a subtask..." maxlength="200"></form>
    </li>`;
}
// a task with subtasks is done exactly when all of them are done
function syncParent(t) { if (t.subs && t.subs.length) t.done = t.subs.every(s => s.done); }

function greeting() { const h = new Date().getHours(); return h < 6 ? 'Good night' : h < 12 ? 'Good morning' : h < 18 ? 'Good day' : 'Good evening'; }
function esc(s) { return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
function find(id) { return state.tasks.find(t => t.id === id); }
function commit() { ensureColors(); save(); render(); }

// add
$('addForm').addEventListener('submit', e => {
    e.preventDefault();
    const title = $('newTitle').value.trim();
    if (!title) return $('newTitle').focus();
    state.tasks.unshift({ id: uid(), title, done: false, prio: +$('newPrio').value, cat: $('newCat').value, due: $('newDate').value, created: Date.now() });
    if (filter !== 'all' && filter !== $('newPrio').value) setFilter('all'); // keep the new task visible
    $('newTitle').value = ''; $('newDate').value = ''; $('newPrio').value = '0';
    commit(); $('newTitle').focus();
});
// color strip on the category dropdown shows the selected category's color
function paintSelect() { const s = $('newCat'); s.style.setProperty('--c', catColor(s.value)); }

let lastCat = DEFAULT_CAT;
$('newCat').addEventListener('change', e => {
    const v = e.target.value;
    if (v === '__new' || v === '__manage') { e.target.value = lastCat; paintSelect(); return openCats(); }
    lastCat = v; paintSelect();
});

// category dialog: list + delete, create with a picked color
let pickedColor = 1;
function openCats() {
    pickedColor = nextColor();
    $('catName').value = '';
    renderCatDialog();
    $('catDialog').showModal();
    $('catName').focus();
}
function renderCatDialog() {
    const count = c => state.tasks.filter(t => t.cat === c).length;
    $('catList').innerHTML = Object.keys(state.catColors).map(c => `
      <li class="cat-row">
        ${dot(c)}<span class="cat-name">${esc(c)}</span>
        <span class="cat-count">${count(c)} tasks</span>
        ${c === DEFAULT_CAT ? '' : `<button type="button" class="act" data-del="${esc(c)}" title="Delete category">🗑</button>`}
      </li>`).join('');
    const owner = n => Object.keys(state.catColors).find(c => state.catColors[c] === n);
    $('swatches').innerHTML = Array.from({ length: PALETTE_SIZE }, (_, i) => i + 1).map(n => {
        const o = owner(n);
        return `<button type="button" class="swatch ${n === pickedColor ? 'on' : ''} ${o ? 'used' : ''}" data-n="${n}"
          style="--c:var(--cat-${n})" title="${o ? 'Used by ' + esc(o) : 'Free'}"></button>`;
    }).join('');
}
$('swatches').addEventListener('click', e => {
    const b = e.target.closest('.swatch'); if (!b) return;
    pickedColor = +b.dataset.n; renderCatDialog();
});
$('catList').addEventListener('click', e => {
    const b = e.target.closest('[data-del]'); if (!b) return;
    const c = b.dataset.del, n = state.tasks.filter(t => t.cat === c).length;
    if (!confirm(`Delete "${c}"?` + (n ? ` Its ${n} tasks will move to ${DEFAULT_CAT}.` : ''))) return;
    [...state.tasks, ...(state.archive || [])].forEach(t => { if (t.cat === c) t.cat = DEFAULT_CAT; });
    delete state.catColors[c];
    if (catFilter === c) catFilter = 'All';
    if (lastCat === c) lastCat = DEFAULT_CAT;
    commit(); renderCatDialog();
});
$('catName').addEventListener('input', e => e.target.setCustomValidity(''));
$('catForm').addEventListener('submit', e => {
    e.preventDefault();
    const input = $('catName'), name = input.value.trim().slice(0, 24);
    if (!name) return input.focus();
    if (state.catColors[name]) { input.setCustomValidity('This category already exists'); return input.reportValidity(); }
    state.catColors[name] = pickedColor;
    lastCat = name; commit();
    $('newCat').value = name; paintSelect();
    $('catDialog').close();
});
$('catClose').addEventListener('click', () => $('catDialog').close());

// list actions
$('list').addEventListener('click', e => {
    const btn = e.target.closest('[data-a]'); if (!btn) return;
    const t = find(btn.closest('[data-id]').dataset.id); if (!t) return;
    const subLi = btn.closest('li.sub');
    const s = subLi && (t.subs || []).find(x => x.id === subLi.dataset.sid);
    const a = btn.dataset.a;
    if (a === 'toggle') { t.done = !t.done; (t.subs || []).forEach(x => x.done = t.done); commit(); }
    if (a === 'open') { t.open = !t.open; commit(); if (t.open) focusSubInput(t.id); }
    if (a === 'subtoggle' && s) { s.done = !s.done; syncParent(t); commit(); }
    if (a === 'subdel' && s) {
        t.subs = t.subs.filter(x => x !== s); syncParent(t); commit();
    }
    if (a === 'prio') { t.prio = (t.prio + 1) % 4; commit(); }
    if (a === 'del') {
        const card = btn.closest('li.task'), panel = card.nextElementSibling;
        const els = [card, panel && panel.classList.contains('subs') ? panel : null];
        Promise.all(els.map(breakCard)).then(() => {
            const i = state.tasks.indexOf(t); if (i < 0) return;
            state.tasks.splice(i, 1); lastDeleted = { tasks: [t], idx: [i] };
            commit(); toast('Task deleted');
        });
    }
});
// add subtask (Enter in the panel's input)
function focusSubInput(id) { const i = document.querySelector(`.subs[data-id="${id}"] input`); if (i) i.focus(); }
$('list').addEventListener('submit', e => {
    const form = e.target.closest('.sub-add'); if (!form) return;
    e.preventDefault();
    const t = find(form.closest('[data-id]').dataset.id), input = form.querySelector('input');
    const title = input.value.trim(); if (!t || !title) return;
    t.subs = [...(t.subs || []), { id: uid(), title, done: false }];
    syncParent(t); commit(); focusSubInput(t.id);
});

$('list').addEventListener('dblclick', e => {
    const el = e.target.closest('.title'); if (!el) return;
    const task = find(el.closest('[data-id]').dataset.id), subLi = el.closest('li.sub');
    const t = subLi ? task.subs.find(x => x.id === subLi.dataset.sid) : task;
    el.contentEditable = true; el.focus();
    document.getSelection().selectAllChildren(el);
    const finish = keep => {
        el.contentEditable = false;
        const v = el.textContent.trim();
        if (keep && v) t.title = v.slice(0, 200);
        commit();
    };
    el.onkeydown = ev => { if (ev.key === 'Enter') { ev.preventDefault(); el.blur(); } if (ev.key === 'Escape') { el.onblur = null; finish(false); } };
    el.onblur = () => finish(true);
});

// drag reorder
let dragId = null;
$('list').addEventListener('dragstart', e => { const li = e.target.closest('li.task'); if (!li) return; dragId = li.dataset.id; li.classList.add('dragging'); e.dataTransfer.effectAllowed = 'move'; });
$('list').addEventListener('dragend', e => { dragId = null; document.querySelectorAll('li.task').forEach(l => l.classList.remove('dragging', 'over')); });
$('list').addEventListener('dragover', e => {
    e.preventDefault(); const li = e.target.closest('li.task');
    document.querySelectorAll('li.over').forEach(l => l !== li && l.classList.remove('over'));
    if (li && li.dataset.id !== dragId && samePrio(li.dataset.id, dragId)) li.classList.add('over');
});
$('list').addEventListener('drop', e => {
    e.preventDefault(); const li = e.target.closest('li.task'); if (!li || !dragId || li.dataset.id === dragId || !samePrio(li.dataset.id, dragId)) return;
    const from = state.tasks.findIndex(t => t.id === dragId);
    const [m] = state.tasks.splice(from, 1);
    const to = state.tasks.findIndex(t => t.id === li.dataset.id);
    state.tasks.splice(from <= to ? to + 1 : to, 0, m);
    commit();
});

// filters
function setFilter(f) { filter = f; document.querySelectorAll('.tab').forEach(b => b.classList.toggle('on', b.dataset.f === f)); render(); }
$('tabs').addEventListener('click', e => { const b = e.target.closest('.tab'); if (b) setFilter(b.dataset.f); });
$('chips').addEventListener('click', e => { const b = e.target.closest('.chip'); if (b) { catFilter = b.dataset.c; render(); } });
$('search').addEventListener('input', e => { query = e.target.value.trim(); render(); });

// send all completed tasks to the archive (archive.js shows them)
$('archiveDone').addEventListener('click', () => {
    const idx = [], tasks = [], now = Date.now();
    state.tasks.forEach((t, i) => { if (t.done) { idx.push(i); tasks.push(t); t.archivedAt = now; } });
    state.tasks = state.tasks.filter(t => !t.done);
    state.archive = [...tasks, ...(state.archive || [])];
    lastDeleted = { tasks, idx, archived: true };
    commit(); toast(`${tasks.length} tasks sent to archive`);
});

// undo toast
function toast(msg, canUndo = true) {
    $('toastMsg').textContent = msg; $('undoBtn').hidden = !canUndo; $('toast').classList.add('show');
    clearTimeout(toastTimer); toastTimer = setTimeout(() => $('toast').classList.remove('show'), 4500);
}
$('undoBtn').addEventListener('click', () => {
    if (!lastDeleted) return;
    const { tasks, idx, archived } = lastDeleted;
    if (archived) {
        state.archive = (state.archive || []).filter(a => !tasks.includes(a));
        tasks.forEach(t => delete t.archivedAt);
    }
    idx.forEach((i, k) => state.tasks.splice(i, 0, tasks[k]));
    lastDeleted = null; $('toast').classList.remove('show'); commit();
});

// theme
$('themeBtn').addEventListener('click', () => { state.dark = !state.dark; commit(); });

// backup menu
$('menuBtn').addEventListener('click', () => {
    const c = prompt('1 → Download Backup (JSON)\n2 → Load Backup\n\nYour Choice:');
    if (c === '1') {
        const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
        const a = document.createElement('a'); a.href = URL.createObjectURL(blob);
        a.download = `tasky-${todayStr()}.json`; a.click(); URL.revokeObjectURL(a.href);
    } else if (c === '2') $('importFile').click();
});
$('importFile').addEventListener('change', async e => {
    const f = e.target.files[0]; if (!f) return;
    try {
        const data = JSON.parse(await f.text());
        if (!Array.isArray(data.tasks)) throw 0;
        if (confirm(`${data.tasks.length} tasks will be loaded and the current list will be replaced. Continue?`)) { state = data; commit(); }
    } catch (err) { alert('Failed to read file.'); }
    e.target.value = '';
});

// keyboard
document.addEventListener('keydown', e => {
    if (['INPUT', 'SELECT', 'TEXTAREA'].includes(document.activeElement.tagName) || document.activeElement.isContentEditable) return;
    if (e.key === '/') { const s = document.querySelector('.view.on .search'); if (s) { e.preventDefault(); s.focus(); } }
    if (e.key === 'n') { e.preventDefault(); $('newTitle').focus(); }
});

$('today').textContent = new Date().toLocaleDateString('tr-TR', { weekday: 'long', day: 'numeric', month: 'long' });
render();