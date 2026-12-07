// ===== BULK ACTIONS =====
// Pick several tasks and change them together: done, priority, category, date, archive or delete.
//   start:  the ☑ Select button, or Ctrl/⌘-click any task
//   pick:   click a task (Shift-click picks everything between it and the last one)
//   stop:   ✕, the Select button again, or Esc
// Every change can be undone from the toast.
// The actions themselves are the same ones a single task uses (actions.js: setDone, deleteTasks,
// archiveTasks, remember for Undo).
// Uses tasks.js (selecting, picked, visibleIds), cards.js (fmtDue), core.js, modal.js (askChoice), categories.js (dot).
// Texts go through i18n.js (T, plural).

let lastPick = null;   // anchor for Shift-click ranges

function startSelecting() { sfx('select'); selecting = true; picked.clear(); lastPick = null; render(); }
function stopSelecting() { sfx('deselect'); selecting = false; picked.clear(); lastPick = null; render(); }
const pickedTasks = () => state.tasks.filter(t => picked.has(t.id));   // in list order

function pickTask(id, range) {
    if (range && lastPick && visibleIds.includes(lastPick)) {
        const a = visibleIds.indexOf(lastPick), b = visibleIds.indexOf(id);
        visibleIds.slice(Math.min(a, b), Math.max(a, b) + 1).forEach(x => picked.add(x));
        sfx('pick');
    } else if (picked.has(id)) { picked.delete(id); sfx('unpick'); }
    else { picked.add(id); sfx('pick'); }
    lastPick = id;
    render();
    const li = document.querySelector(`#list li.task[data-id="${id}"]`); if (li) li.focus({ preventScroll: true });
}

function renderBulk() {
    const bar = $('bulkBar');
    bar.hidden = !selecting;
    $('taskFooter').hidden = selecting;
    $('selectBtn').classList.toggle('on', selecting);
    $('selectBtn').textContent = T(selecting ? '✕ Cancel' : '☑ Select');
    document.body.classList.toggle('selecting', selecting);
    if (!selecting) return;
    const n = picked.size, tasks = pickedTasks();
    $('bulkCount').textContent = n ? T('{n} selected', { n }) : T('Pick some tasks');
    $('bulkAll').hidden = !visibleIds.length;
    $('bulkAll').textContent = T(n && n === visibleIds.length ? 'Select none' : 'Select all');
    bar.querySelectorAll('[data-b]').forEach(b => b.disabled = !n);
    const undone = n && tasks.every(t => t.done);          // all of them done already → the button un-ticks them
    $('bulkDoneLabel').textContent = T(undone ? 'Undone' : 'Done');
    bar.querySelector('[data-b="done"]').title = undone ? 'Mark as not done' : 'Mark as done';
}

// ----- picking -----
// capture phase: in select mode a click picks the card instead of pressing anything on it
$('list').addEventListener('click', e => {
    const li = e.target.closest('li.task'); if (!li) return;
    if (!selecting && !(e.ctrlKey || e.metaKey)) return;
    if (!selecting && li.querySelector('.title[contenteditable=true]')) return;   // renaming: leave it alone
    e.preventDefault(); e.stopImmediatePropagation();
    if (!selecting) { selecting = true; picked.clear(); lastPick = null; sfx('select'); }
    pickTask(li.dataset.id, e.shiftKey);
}, true);
$('list').addEventListener('dblclick', e => { if (selecting) e.stopImmediatePropagation(); }, true);   // no renaming while picking
$('list').addEventListener('keydown', e => {
    const li = e.target.closest('li.task.picking'); if (!li) return;
    if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); pickTask(li.dataset.id, e.shiftKey); }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        const next = e.key === 'ArrowDown' ? li.nextElementSibling : li.previousElementSibling;
        if (next) next.focus();
    }
});

$('selectBtn').addEventListener('click', () => selecting ? stopSelecting() : startSelecting());
$('bulkCancel').addEventListener('click', stopSelecting);
$('bulkAll').addEventListener('click', () => {
    if (picked.size === visibleIds.length) { picked.clear(); sfx('unpick'); } else { visibleIds.forEach(id => picked.add(id)); sfx('pick'); }
    render();
});
document.addEventListener('keydown', e => {
    if (!selecting || document.querySelector('dialog[open]')) return;
    if (e.key === 'Escape') { e.preventDefault(); stopSelecting(); }
    if (!isTyping() && (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'a') { e.preventDefault(); visibleIds.forEach(id => picked.add(id)); render(); }
});

// ----- the actions -----
const DATE_CHOICES = () => {
    const day = n => dateKey(addDays(n)), short = n => fmtDate(addDays(n), { day: 'numeric', month: 'short' });
    const toMonday = (8 - new Date().getDay()) % 7 || 7;          // days until next Monday
    return [
        { value: day(0), icon: '☀️', label: T('Today') },
        { value: day(1), icon: '🌅', label: T('Tomorrow') },
        { value: day(toMonday), icon: '📆', label: T('Next Monday'), desc: short(toMonday) },
        { value: day(7), icon: '⏩', label: T('In a week'), desc: short(7) },
        { value: '', icon: '🚫', label: T('No date') }
    ];
};
// priority choices with the same color dots as the add form
const PRIO_CHOICES = () => [3, 2, 1, 0].map(p => ({ value: String(p), icon: `<i class="dot" style="--c:var(--prio-${p})"></i>`, label: PRIO[p] }));

// change something on every picked task; Undo puts them back as they were
function editPicked(tasks, change, message) {
    lastUndo = { prev: remember(tasks) };
    tasks.forEach(change);
    sfx('stamp'); commit(); toast(message);
}

$('bulkBar').addEventListener('click', async e => {
    const btn = e.target.closest('[data-b]'); if (!btn || btn.disabled) return;
    const tasks = pickedTasks(); if (!tasks.length) return;
    const n = plural(tasks.length, 'task');

    switch (btn.dataset.b) {
        case 'done': {
            const done = !tasks.every(t => t.done);
            lastUndo = { prev: remember(tasks) };
            tasks.forEach(t => setDone(t, done));
            doneSound(done, btn, tasks);
            commit(); toast(T(done ? '{n} marked done' : '{n} marked not done', { n }));
            break;
        }
        case 'prio': {
            const v = await askChoice(T('Set priority'), PRIO_CHOICES(), { icon: '⚑', from: btn });
            if (v !== null) editPicked(tasks, t => t.prio = +v, T('{n} set to {prio}', { n, prio: PRIO[v] }));
            break;
        }
        case 'cat': {
            const v = await askChoice(T('Move to category'), Object.keys(state.catColors).map(c => ({ value: c, icon: dot(c), label: c })),
                { icon: '🏷', from: btn });
            if (v !== null && v in state.catColors) editPicked(tasks, t => t.cat = v, T('{n} moved to {cat}', { n, cat: v }));
            break;
        }
        case 'due': {
            const v = await askChoice(T('Set the date'), DATE_CHOICES(), { icon: '📅', from: btn });
            if (v !== null) editPicked(tasks, t => t.due = v, v ? T('{n} dated {date}', { n, date: fmtDue(v)[0] }) : T('Date removed from {n}', { n }));
            break;
        }
        case 'archive':
            selecting = false; picked.clear();
            archiveTasks(tasks);
            break;
        case 'del': {
            const cards = tasks.map(t => document.querySelector(`#list li.task[data-id="${t.id}"]`)).filter(Boolean);
            $('bulkBar').querySelectorAll('[data-b]').forEach(b => b.disabled = true);   // no double clicks mid-animation
            selecting = false; picked.clear();
            deleteTasks(tasks, cards);
            break;
        }
    }
});