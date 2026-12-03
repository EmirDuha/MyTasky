// constant values

const KEY = 'MyTasky.v1';
const CATS = ['Casual', 'Project', 'Study', 'Erasmus', 'Game', 'Anime'];
const PRIO = { 1: ['Whatever', 'var(--low)'], 2: ['Important', 'var(--mid)'], 3: ['Say Wallahi', 'var(--high)'] };

let state = load();
let filter = 'all', catFilter = 'All', query = '', lastDeleted = null, toastTimer;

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

function render() {
    document.body.classList.toggle('dark', !!state.dark);
    $('themeBtn').textContent = state.dark ? '☀️' : '🌙';

    // categories
    const cats = [...new Set([...CATS, ...state.tasks.map(t => t.cat).filter(Boolean)])];
    const sel = $('newCat'), cur = sel.value || 'Casual';
    sel.innerHTML = cats.map(c => `<option>${esc(c)}</option>`).join('') + '<option value="__new">+ New Category</option>';
    sel.value = cats.includes(cur) ? cur : 'Casual';
    const used = ['All', ...cats.filter(c => state.tasks.some(t => t.cat === c))];
    if (!used.includes(catFilter)) catFilter = 'All';
    $('chips').innerHTML = used.length > 2 ? used.map(c => `<button class="chip ${c === catFilter ? 'on' : ''}" data-c="${esc(c)}">${esc(c)}</button>`).join('') : '';

    // progress
    const total = state.tasks.length, done = state.tasks.filter(t => t.done).length;
    $('progressText').textContent = `${done} / ${total} completed`;
    $('barFill').style.width = total ? (done / total * 100) + '%' : '0%';
    const left = total - done;
    $('greet').textContent = total === 0 ? 'Nothing to see here...' :
        left === 0 ? 'All done, congratulations! 🎉' : greeting() + ` — ${left} tasks remaining`;
    $('leftText').textContent = left ? `${left} active tasks` : '';
    $('clearDone').style.visibility = done ? 'visible' : 'hidden';

    // list
    const q = query.toLowerCase();
    const items = state.tasks.filter(t =>
        (filter === 'all' || (filter === 'done') === t.done) &&
        (catFilter === 'All' || t.cat === catFilter) &&
        (!q || t.title.toLowerCase().includes(q))
    );
    const list = $('list');
    if (!items.length) {
        list.innerHTML = `<div class="empty"><div>${filter === 'done' ? '🌱' : '🧡'}</div>${q ? 'No tasks match your search.' : filter === 'done' ? 'No completed tasks yet.' : 'Nothing to do so make some!'}</div>`;
        return;
    }
    list.innerHTML = items.map(t => {
        const due = fmtDue(t.due);
        const p = PRIO[t.prio];
        return `<li class="task ${t.done ? 'done' : ''}" draggable="true" data-id="${t.id}" style="--p:${p ? p[1] : 'transparent'}">
      <button class="check" data-a="toggle" title="Toggle"> ${t.done ? '✓' : ''}</button>
      <div class="body">
        <div class="title" data-a="edit">${esc(t.title)}</div>
        <div class="meta">
          ${t.cat && t.cat !== 'Casual' ? `<span class="tag">${esc(t.cat)}</span>` : ''}
          ${p ? `<span class="tag">${p[0]}</span>` : ''}
          ${due ? `<span class="tag ${t.done ? '' : due[1]}">📅 ${due[0]}</span>` : ''}
        </div>
      </div>
      <div class="actions">
        <button class="act" data-a="prio" title="Change Priority">⚑</button>
        <button class="act" data-a="del" title="Delete">🗑</button>
      </div>
    </li>`;
    }).join('');
}

function greeting() { const h = new Date().getHours(); return h < 6 ? 'Good night' : h < 12 ? 'Good morning' : h < 18 ? 'Good day' : 'Good evening'; }
function esc(s) { return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
function find(id) { return state.tasks.find(t => t.id === id); }
function commit() { save(); render(); }

// add
$('addForm').addEventListener('submit', e => {
    e.preventDefault();
    const title = $('newTitle').value.trim();
    if (!title) return $('newTitle').focus();
    state.tasks.unshift({ id: uid(), title, done: false, prio: +$('newPrio').value, cat: $('newCat').value, due: $('newDate').value, created: Date.now() });
    $('newTitle').value = ''; $('newDate').value = ''; $('newPrio').value = '0';
    if (filter === 'done') setFilter('all');
    commit(); $('newTitle').focus();
});
$('newCat').addEventListener('change', e => {
    if (e.target.value !== '__new') return;
    const name = (prompt('New category name:') || '').trim().slice(0, 24);
    if (name) { const o = document.createElement('option'); o.textContent = name; e.target.insertBefore(o, e.target.lastChild); e.target.value = name; }
    else e.target.value = 'Casual';
});

// list actions
$('list').addEventListener('click', e => {
    const btn = e.target.closest('[data-a]'); if (!btn) return;
    const li = btn.closest('li'); const t = find(li.dataset.id); if (!t) return;
    const a = btn.dataset.a;
    if (a === 'toggle') { t.done = !t.done; commit(); }
    if (a === 'prio') { t.prio = (t.prio + 1) % 4; commit(); }
    if (a === 'del') {
        const i = state.tasks.indexOf(t);
        state.tasks.splice(i, 1); lastDeleted = { tasks: [t], idx: [i] };
        commit(); toast('Task deleted');
    }
});
$('list').addEventListener('dblclick', e => {
    const el = e.target.closest('.title'); if (!el) return;
    const t = find(el.closest('li').dataset.id);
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
$('list').addEventListener('dragstart', e => { const li = e.target.closest('li'); if (!li) return; dragId = li.dataset.id; li.classList.add('dragging'); e.dataTransfer.effectAllowed = 'move'; });
$('list').addEventListener('dragend', e => { dragId = null; document.querySelectorAll('li.task').forEach(l => l.classList.remove('dragging', 'over')); });
$('list').addEventListener('dragover', e => {
    e.preventDefault(); const li = e.target.closest('li');
    document.querySelectorAll('li.over').forEach(l => l !== li && l.classList.remove('over'));
    if (li && li.dataset.id !== dragId) li.classList.add('over');
});
$('list').addEventListener('drop', e => {
    e.preventDefault(); const li = e.target.closest('li'); if (!li || !dragId || li.dataset.id === dragId) return;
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

$('clearDone').addEventListener('click', () => {
    const idx = [], tasks = [];
    state.tasks.forEach((t, i) => { if (t.done) { idx.push(i); tasks.push(t); } });
    state.tasks = state.tasks.filter(t => !t.done);
    lastDeleted = { tasks, idx }; commit(); toast(`${tasks.length} tasks deleted`);
});

// undo toast
function toast(msg) {
    $('toastMsg').textContent = msg; $('toast').classList.add('show');
    clearTimeout(toastTimer); toastTimer = setTimeout(() => $('toast').classList.remove('show'), 4500);
}
$('undoBtn').addEventListener('click', () => {
    if (!lastDeleted) return;
    lastDeleted.idx.forEach((i, k) => state.tasks.splice(i, 0, lastDeleted.tasks[k]));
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
    if (e.key === '/') { e.preventDefault(); $('search').focus(); }
    if (e.key === 'n') { e.preventDefault(); $('newTitle').focus(); }
});

$('today').textContent = new Date().toLocaleDateString('tr-TR', { weekday: 'long', day: 'numeric', month: 'long' });
render();