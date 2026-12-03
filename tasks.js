// ===== TASKS =====
// Task list: rendering, subtasks, editing, drag & drop, filters, archive sending and undo.

let filter = 'all', // 'all' or a priority number as string ('3', '2', '1', '0')
    catFilter = 'All', query = '', lastDeleted = null;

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
        list.innerHTML = `<div class="empty"><div>🧡</div>${q ? 'No tasks match your search.' : filter !== 'all' ? 'No tasks with this priority.' : 'Nothing to do so make some!'}</div>`;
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
function find(id) { return state.tasks.find(t => t.id === id); }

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