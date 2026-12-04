// ===== TASKS =====
// Task list: rendering, subtasks, notes & files, editing, drag & drop, filters, archive sending and undo.
// (selecting several tasks at once lives in bulk.js; this file only draws the cards for it)

let filter = 'all',   // 'all' or a priority number as string ('3', '2', '1', '0')
    catFilter = 'All',
    query = '',
    lastUndo = null,  // what the toast's Undo button brings back
    selecting = false,      // select mode: clicking a card picks it (bulk.js)
    picked = new Set(),     // ids of the picked tasks
    visibleIds = [];        // ids in the order they're shown right now

function find(id) { return state.tasks.find(t => t.id === id); }

// ----- rendering -----
function renderTasks() {
    renderCategorySelect();
    renderChips();
    renderProgress();
    renderList();
    renderBulk();
}

function renderChips() {
    const used = ['All', ...Object.keys(state.catColors).filter(c => state.tasks.some(t => t.cat === c))];
    if (!used.includes(catFilter)) catFilter = 'All';
    $('chips').innerHTML = used.length > 2 ? used.map(c =>
        `<button class="chip ${c === catFilter ? 'on' : ''}" data-c="${esc(c)}">${c === 'All' ? '' : dot(c)}${esc(c)}</button>`).join('') : '';
}

function renderProgress() {
    const total = state.tasks.length, done = state.tasks.filter(t => t.done).length, left = total - done;
    $('progressText').textContent = `${done} / ${total} completed`;
    $('barFill').style.width = total ? (done / total * 100) + '%' : '0%';
    $('greet').textContent = total === 0 ? 'Nothing to see here...' :
        left === 0 ? 'All done, congratulations! 🎉' : greeting() + ` — ${left} tasks remaining`;
    $('leftText').textContent = left ? `${left} active tasks` : '';
    $('archiveDone').style.visibility = done ? 'visible' : 'hidden';
}
function greeting() { const h = new Date().getHours(); return h < 6 ? 'Good night' : h < 12 ? 'Good morning' : h < 18 ? 'Good day' : 'Good evening'; }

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
        `<div class="empty"><div>🧡</div>${q ? 'No tasks match your search.' : filter !== 'all' ? 'No tasks with this priority.' : 'Nothing to do, so add some!'}</div>`;
    document.querySelectorAll('#list .note-input').forEach(growNote);
}

function taskCard(t) {
    if (selecting) return pickCard(t);
    return `<li class="task ${t.done ? 'done' : ''}" draggable="true" data-id="${t.id}" style="--c:${catColor(t.cat)}">
      <button class="check" data-a="toggle" title="Toggle">${t.done ? '✓' : ''}</button>
      <div class="body">
        <div class="title">${esc(t.title)}</div>
        <div class="meta">${cardMeta(t)}</div>
      </div>
      <button class="chev ${t.open ? 'open' : ''} ${hasDetails(t) ? 'has' : ''}" data-a="open" title="Subtasks, notes & files"><i></i></button>
      <div class="actions">
        <button class="act" data-a="prio" title="Change Priority">⚑</button>
        <button class="act" data-a="del" title="Delete">🗑</button>
      </div>
    </li>${t.open ? subsPanel(t) : ''}`;
}

// the same card in select mode: a square tick box, no buttons, no open panel
function pickCard(t) {
    const on = picked.has(t.id);
    return `<li class="task picking ${t.done ? 'done' : ''} ${on ? 'picked' : ''}" data-id="${t.id}" style="--c:${catColor(t.cat)}"
        role="checkbox" aria-checked="${on}" tabindex="0">
      <span class="check pick" aria-hidden="true">${on ? '✓' : ''}</span>
      <div class="body">
        <div class="title">${esc(t.title)}</div>
        <div class="meta">${cardMeta(t)}</div>
      </div>
    </li>`;
}

function cardMeta(t) {
    const due = fmtDue(t.due);
    return subsTag(t) + prioTag(t.prio) + (due ? `<span class="tag ${t.done ? '' : due[1]}">📅 ${due[0]}</span>` : '') + extrasTags(t);
}
function hasDetails(t) { return (t.subs || []).length || t.note || (t.files || []).length; }

// panel under an opened task: subtasks, then the note and attachments
function subsPanel(t) {
    return `<li class="subs" data-id="${t.id}" style="--c:${catColor(t.cat)}">
      <ul class="sub-list">${(t.subs || []).map(s => `
        <li class="sub ${s.done ? 'done' : ''}" data-sid="${s.id}">
          <button class="check sm" data-a="subtoggle" title="Toggle">${s.done ? '✓' : ''}</button>
          <div class="title">${esc(s.title)}</div>
          <button class="act" data-a="subdel" title="Delete subtask">✕</button>
        </li>`).join('')}
      </ul>
      <form class="sub-add"><input type="text" placeholder="+ Add a subtask..." maxlength="200"></form>
      <div class="extras">
        <textarea class="note-input" rows="1" placeholder="📝 Add a note...">${esc(t.note || '')}</textarea>
        <div class="files">${(t.files || []).map(f => `
          <span class="file-item">
            <button type="button" class="file-chip" data-a="fileopen" data-fid="${f.id}" title="Open">
              ${f.type === 'application/pdf' ? '📄' : '🖼'} <span>${esc(f.name)}</span><small>${fileSize(f.size)}</small>
            </button>
            <button type="button" class="act" data-a="filedel" data-fid="${f.id}" title="Remove file">✕</button>
          </span>`).join('')}
          <button type="button" class="attach-btn" data-a="attach">📎 Attach PNG, JPG or PDF</button>
        </div>
      </div>
    </li>`;
}

// 'Today', 'Tomorrow', '3 days late', weekday or date — plus a style class
function fmtDue(due) {
    if (!due) return null;
    const diff = Math.round((new Date(due) - new Date(dateKey())) / 86400000);
    if (diff === 0) return ['Today', 'today'];
    if (diff === 1) return ['Tomorrow', ''];
    if (diff === -1) return ['Yesterday', 'late'];
    if (diff < 0) return [Math.abs(diff) + ' days late', 'late'];
    if (diff < 7) return [new Date(due).toLocaleDateString('en-US', { weekday: 'long' }), ''];
    return [new Date(due).toLocaleDateString('en-US', { day: 'numeric', month: 'short' }), ''];
}

// ----- rules -----
// list order:
// 1) late tasks above tasks that aren't late, whatever their priority
// 2) between late tasks: the one that is more days late first
// 3) same number of days late (or neither late): higher priority first
// 4) still equal: your manual (drag) order
function daysLate(t) {
    if (t.done || !t.due) return 0;                 // finished tasks don't count as late
    return Math.max(0, Math.round((new Date(dateKey()) - new Date(t.due)) / 86400000));
}
function byUrgency(a, b) { return (daysLate(b) - daysLate(a)) || ((b.prio || 0) - (a.prio || 0)); }
// drag & drop only between tasks the order rules treat as equal (otherwise they'd jump back)
function sameRank(idA, idB) { const a = find(idA), b = find(idB); return !!a && !!b && byUrgency(a, b) === 0; }
// a task with subtasks is done exactly when all of them are done
function syncParent(t) { if (t.subs && t.subs.length) t.done = t.subs.every(s => s.done); }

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
        case 'toggle': t.done = !t.done; (t.subs || []).forEach(x => x.done = t.done); doneSound(t.done, btn, [t]); commit(); break;
        case 'open': t.open = !t.open; commit(); if (t.open) focusSubInput(t.id); break;
        case 'prio': t.prio = (t.prio + 1) % 4; commit(); break;
        case 'subtoggle': if (s) {
            const was = t.done; s.done = !s.done; syncParent(t);
            t.done !== was ? doneSound(t.done, btn, [t]) : sfx(s.done ? 'tick' : 'undo');   // finishing the last subtask finishes the task
            commit();
        } break;
        case 'subdel': if (s) { sfx('trash'); t.subs = t.subs.filter(x => x !== s); syncParent(t); commit(); } break;
        case 'del': deleteTask(t, btn.closest('li.task')); break;
        case 'attach': pickFiles(t, btn); break;
        case 'fileopen': if (f) openFile(f, btn); break;
        case 'filedel': if (f) removeFile(t, f, btn); break;
    }
});

// ding + a tiny confetti pop when a task gets done, a soft note when un-ticked — and a party when it was the last one:
//   every task done → fanfare + big confetti burst
//   the last task due today (or late) done → small burst + a toast
// `from` is the button that was pressed (confetti flies out of it), `changed` the tasks just finished
function doneSound(done, from, changed = []) {
    if (!done) return sfx('undo');
    const dueNow = x => x.due && x.due <= dateKey();
    if (state.tasks.every(x => x.done)) { sfx('confetti'); sfx('cheer'); celebrate(from, 'big'); }
    else if (changed.some(dueNow) && state.tasks.filter(dueNow).every(x => x.done)) {
        sfx('yay'); celebrate(from, 'small'); toast("That's everything for today! 🎉", false);
    }
    else { sfx('done'); celebrate(from, 'tiny'); }
}

function deleteTask(t, card) {
    sfx('crack');
    const panel = card.nextElementSibling;
    const els = [card, panel && panel.classList.contains('subs') ? panel : null];
    Promise.all(els.map(breakCard)).then(() => {
        const i = state.tasks.indexOf(t); if (i < 0) return;
        state.tasks.splice(i, 1); lastUndo = { tasks: [t], idx: [i] };
        bankTasks([t]);                       // its XP stays earned
        commit(); toast('Task deleted');
    });
}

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
$('list').addEventListener('dragend', e => { dragId = null; document.querySelectorAll('li.task').forEach(l => l.classList.remove('dragging', 'over')); });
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

// ----- send all completed tasks to the archive (archive.js shows them) -----
$('archiveDone').addEventListener('click', () => {
    const idx = [], tasks = [], now = Date.now();
    state.tasks.forEach((t, i) => { if (t.done) { idx.push(i); tasks.push(t); t.archivedAt = now; } });
    state.tasks = state.tasks.filter(t => !t.done);
    state.archive = [...tasks, ...state.archive];
    lastUndo = { tasks, idx, archived: true };
    sfx('whoosh');
    commit(); toast(`${tasks.length} tasks sent to archive`);
});

// ----- undo (deleted tasks, tasks sent to the archive, bulk changes) -----
$('undoBtn').addEventListener('click', () => {
    if (!lastUndo) return;
    const { tasks = [], idx = [], archived, prev } = lastUndo;
    // bulk edits keep a copy of each task as it was before
    if (prev) prev.forEach(([t, old]) => { Object.keys(t).forEach(k => delete t[k]); Object.assign(t, old); });
    if (!archived) bankTasks(tasks, -1);      // deleted ones come back: their XP is counted on them again
    if (archived) {
        state.archive = state.archive.filter(a => !tasks.includes(a));
        tasks.forEach(t => delete t.archivedAt);
    }
    idx.forEach((i, k) => state.tasks.splice(i, 0, tasks[k]));
    lastUndo = null; $('toast').classList.remove('show'); sfx('restore'); commit();
});