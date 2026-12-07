// ===== TASKS =====
// The task list: what is shown (filters, search, order), the summary card on top, and what happens when
// you click, type, rename or drag on a card.
// Card HTML → cards.js · tick / delete / archive / undo → actions.js · select mode → bulk.js
// Uses core.js, categories.js (renderCategorySelect, dot), files.js (pickFiles, openFile, removeFile),
// effects.js (breakCard), sounds.js (sfx).
// Texts go through i18n.js (T, Tn).

let filter = 'all',   // 'all' or a priority number as string ('3', '2', '1', '0')
    catFilter = 'All',
    query = '',
    selecting = false,      // select mode: clicking a card picks it (bulk.js)
    picked = new Set(),     // ids of the picked tasks
    visibleIds = [];        // ids in the order they're shown right now

function find(id) { return state.tasks.find(t => t.id === id); }

// ----- the order of the list -----
// 1) late tasks above tasks that aren't late, whatever their priority
// 2) between late tasks: the one that is more days late first
// 3) same number of days late (or neither late): higher priority first
// 4) still equal: your manual (drag) order
function daysLate(t) {
    if (t.done || !t.due) return 0;                 // finished tasks don't count as late
    return Math.max(0, daysBetween(t.due, dateKey()));
}
function byUrgency(a, b) { return (daysLate(b) - daysLate(a)) || ((b.prio || 0) - (a.prio || 0)); }
// drag & drop only between tasks the order rules treat as equal (otherwise they'd jump back)
function sameRank(idA, idB) { const a = find(idA), b = find(idB); return !!a && !!b && byUrgency(a, b) === 0; }
// a task with subtasks is done exactly when all of them are done
function syncParent(t) { if (t.subs && t.subs.length) t.done = t.subs.every(s => s.done); }

// ----- drawing -----
function renderTasks() {
    renderCategorySelect();
    renderChips();
    renderSummary();
    renderList();
    renderBulk();
}
renderers.push(renderTasks);

function renderChips() {
    const used = ['All', ...Object.keys(state.catColors).filter(c => state.tasks.some(t => t.cat === c))];
    if (!used.includes(catFilter)) catFilter = 'All';
    $('chips').innerHTML = used.length > 2 ? used.map(c =>
        `<button class="chip ${c === catFilter ? 'on' : ''}" data-c="${esc(c)}">${c === 'All' ? T('All') : dot(c) + esc(c)}</button>`).join('') : '';
}

// the orange card on top: greeting, how many are left, progress bar
function renderSummary() {
    const total = state.tasks.length, done = state.tasks.filter(t => t.done).length, left = total - done;
    $('progressText').textContent = T('{done} / {total} completed', { done, total });
    $('barFill').style.width = total ? (done / total * 100) + '%' : '0%';
    $('greet').textContent = total === 0 ? T('Nothing to see here...') :
        left === 0 ? T('All done, congratulations! 🎉') : greeting() + ' — ' + Tn(left, '{n} task remaining', '{n} tasks remaining');
    $('leftText').textContent = left ? Tn(left, '{n} active task', '{n} active tasks') : '';
    $('archiveDone').style.visibility = done ? 'visible' : 'hidden';
}
function greeting() { const h = new Date().getHours(); return T(h < 6 ? 'Good night' : h < 12 ? 'Good morning' : h < 18 ? 'Good day' : 'Good evening'); }

function renderList() {
    const q = query.toLowerCase();
    const items = state.tasks.filter(t =>
        (filter === 'all' || (t.prio || 0) === +filter) &&
        (catFilter === 'All' || t.cat === catFilter) &&
        matchesQuery(t, q)
    ).sort(byUrgency);
    visibleIds = items.map(t => t.id);
    picked.forEach(id => { if (!visibleIds.includes(id)) picked.delete(id); });   // only what you can see stays picked
    $('list').innerHTML = items.length ? items.map(taskCard).join('') :
        emptyState('🧡', T(q ? 'No tasks match your search.' : filter !== 'all' ? 'No tasks with this priority.' : 'Nothing to do, so add some!'));
    document.querySelectorAll('#list .note-input').forEach(growNote);
}

// ----- add a task -----
$('addForm').addEventListener('submit', e => {
    e.preventDefault();
    const title = $('newTitle').value.trim();
    if (!title) return $('newTitle').focus();
    state.tasks.unshift({ id: uid(), title, done: false, prio: +$('newPrio').value, cat: $('newCat').value, due: $('newDate').value, created: Date.now() });
    sfx('pop');
    if (filter !== 'all' && filter !== $('newPrio').value) setFilter('all'); // keep the new task visible
    $('newTitle').value = ''; $('newDate').value = ''; $('newPrio').value = '0';
    commit(); $('newTitle').focus();
});

// ----- card buttons -----
$('list').addEventListener('click', e => {
    const btn = e.target.closest('[data-a]'); if (!btn) return;
    const t = find(btn.closest('[data-id]').dataset.id); if (!t) return;
    const subLi = btn.closest('li.sub');
    const s = subLi && (t.subs || []).find(x => x.id === subLi.dataset.sid);
    const f = btn.dataset.fid && (t.files || []).find(x => x.id === btn.dataset.fid);
    switch (btn.dataset.a) {
        case 'toggle': setDone(t, !t.done); doneSound(t.done, btn, [t]); commit(); break;
        case 'open': t.open = !t.open; commit(); if (t.open) focusSubInput(t.id); break;
        case 'prio': t.prio = (t.prio + 1) % 4; commit(); break;
        case 'subtoggle': if (s) {
            const was = t.done; s.done = !s.done; syncParent(t);
            t.done !== was ? doneSound(t.done, btn, [t]) : sfx(s.done ? 'tick' : 'undo');   // finishing the last subtask finishes the task
            commit();
        } break;
        case 'subdel': if (s) { sfx('trash'); t.subs = t.subs.filter(x => x !== s); syncParent(t); commit(); } break;
        case 'del': {
            const card = btn.closest('li.task'), panel = card.nextElementSibling;
            deleteTasks([t], [card, panel && panel.classList.contains('subs') ? panel : null].filter(Boolean),
                { stagger: 0, message: T('Task deleted') });
            break;
        }
        case 'attach': pickFiles(t, btn); break;
        case 'fileopen': if (f) openFile(f, btn); break;
        case 'filedel': if (f) removeFile(t, f, btn); break;
    }
});

// ----- subtasks: add with Enter in the panel's input -----
function focusSubInput(id) { const i = document.querySelector(`.subs[data-id="${id}"] input`); if (i) i.focus(); }
$('list').addEventListener('submit', e => {
    const form = e.target.closest('.sub-add'); if (!form) return;
    e.preventDefault();
    const t = find(form.closest('[data-id]').dataset.id), input = form.querySelector('input');
    const title = input.value.trim(); if (!t || !title) return;
    t.subs = [...(t.subs || []), { id: uid(), title, done: false }];
    sfx('blip'); syncParent(t); commit(); focusSubInput(t.id);
});

// ----- notes: saved while typing (no full redraw, so the box keeps focus) -----
function growNote(el) { el.style.height = 'auto'; el.style.height = el.scrollHeight + 'px'; }
// update just one card's tags + chevron in place
function refreshCard(t) {
    const card = document.querySelector(`#list li.task[data-id="${t.id}"]`); if (!card) return;
    card.querySelector('.meta').innerHTML = cardMeta(t);
    card.querySelector('.chev').classList.toggle('has', !!hasDetails(t));
}
let noteTimer;
$('list').addEventListener('input', e => {
    if (!e.target.matches('.note-input')) return;
    const t = find(e.target.closest('[data-id]').dataset.id); if (!t) return;
    t.note = e.target.value.trim() ? e.target.value : '';
    growNote(e.target); refreshCard(t);
    clearTimeout(noteTimer); noteTimer = setTimeout(save, 300);
});
$('list').addEventListener('change', e => { if (e.target.matches('.note-input')) { clearTimeout(noteTimer); save(); } });

// ----- rename task / subtask on double-click -----
$('list').addEventListener('dblclick', e => {
    const el = e.target.closest('.title'); if (!el) return;
    const task = find(el.closest('[data-id]').dataset.id), subLi = el.closest('li.sub');
    const t = subLi ? task.subs.find(x => x.id === subLi.dataset.sid) : task;
    editInline(el, 200, v => { t.title = v; });
});

// ----- drag & drop (only between tasks of the same rank: same days late + same priority) -----
let dragId = null;
$('list').addEventListener('dragstart', e => { const li = e.target.closest('li.task'); if (!li) return; dragId = li.dataset.id; li.classList.add('dragging'); e.dataTransfer.effectAllowed = 'move'; });
$('list').addEventListener('dragend', () => { dragId = null; document.querySelectorAll('li.task').forEach(l => l.classList.remove('dragging', 'over')); });
$('list').addEventListener('dragover', e => {
    e.preventDefault(); const li = e.target.closest('li.task');
    document.querySelectorAll('li.over').forEach(l => l !== li && l.classList.remove('over'));
    if (li && li.dataset.id !== dragId && sameRank(li.dataset.id, dragId)) li.classList.add('over');
});
$('list').addEventListener('drop', e => {
    e.preventDefault(); const li = e.target.closest('li.task'); if (!li || !dragId || li.dataset.id === dragId || !sameRank(li.dataset.id, dragId)) return;
    const from = state.tasks.findIndex(t => t.id === dragId);
    const [m] = state.tasks.splice(from, 1);
    const to = state.tasks.findIndex(t => t.id === li.dataset.id);
    state.tasks.splice(from <= to ? to + 1 : to, 0, m);
    commit();
});

// ----- filters -----
function setFilter(f) { filter = f; $('tabs').querySelectorAll('.tab').forEach(b => b.classList.toggle('on', b.dataset.f === f)); render(); }
$('tabs').addEventListener('click', e => { const b = e.target.closest('.tab'); if (b && b.dataset.f !== filter) { sfx('tab'); setFilter(b.dataset.f); } });
$('chips').addEventListener('click', e => { const b = e.target.closest('.chip'); if (b) { catFilter = b.dataset.c; render(); } });
$('search').addEventListener('input', e => { query = e.target.value.trim(); render(); });