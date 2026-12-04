// ===== BULK ACTIONS =====
// Pick several tasks and change them together: done, priority, category, date, archive or delete.
//   start:  the ☑ Select button, or Ctrl/⌘-click any task
//   pick:   click a task (Shift-click picks everything between it and the last one)
//   stop:   ✕, the Select button again, or Esc
// Every change can be undone from the toast.
// Uses tasks.js (selecting, picked, visibleIds, find, lastUndo, doneSound), core.js, modal.js (askChoice),
// categories.js (dot) and effects.js (breakAll).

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
    $('selectBtn').textContent = selecting ? '✕ Cancel' : '☑ Select';
    document.body.classList.toggle('selecting', selecting);
    if (!selecting) return;
    const n = picked.size, tasks = pickedTasks();
    $('bulkCount').textContent = n ? `${n} selected` : 'Pick some tasks';
    $('bulkAll').hidden = !visibleIds.length;
    $('bulkAll').textContent = n && n === visibleIds.length ? 'Select none' : 'Select all';
    bar.querySelectorAll('[data-b]').forEach(b => b.disabled = !n);
    const undone = n && tasks.every(t => t.done);          // all of them done already → the button un-ticks them
    $('bulkDoneLabel').textContent = undone ? 'Undone' : 'Done';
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
    const typing = ['INPUT', 'SELECT', 'TEXTAREA'].includes(document.activeElement.tagName);
    if (e.key === 'Escape') { e.preventDefault(); stopSelecting(); }
    if (!typing && (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'a') { e.preventDefault(); visibleIds.forEach(id => picked.add(id)); render(); }
});

// ----- the actions -----
const copyTask = t => JSON.parse(JSON.stringify(t));
// remember the picked tasks as they are now, so the toast's Undo can put them back
function remember(tasks) { return tasks.map(t => [t, copyTask(t)]); }
function plural(n, word = 'task') { return `${n} ${word}${n === 1 ? '' : 's'}`; }

const DATE_CHOICES = () => {
    const d = n => { const x = new Date(); x.setDate(x.getDate() + n); return dateKey(x); };
    const toMonday = (8 - new Date().getDay()) % 7 || 7;          // days until next Monday
    return [
        { value: d(0), icon: '☀️', label: 'Today' },
        { value: d(1), icon: '🌅', label: 'Tomorrow' },
        { value: d(toMonday), icon: '📆', label: 'Next Monday', desc: new Date(d(toMonday)).toLocaleDateString('en-US', { day: 'numeric', month: 'short' }) },
        { value: d(7), icon: '⏩', label: 'In a week', desc: new Date(d(7)).toLocaleDateString('en-US', { day: 'numeric', month: 'short' }) },
        { value: '', icon: '🚫', label: 'No date' }
    ];
};

$('bulkBar').addEventListener('click', async e => {
    const btn = e.target.closest('[data-b]'); if (!btn || btn.disabled) return;
    const tasks = pickedTasks(); if (!tasks.length) return;
    const n = tasks.length;

    switch (btn.dataset.b) {
        case 'done': {
            const done = !tasks.every(t => t.done);
            lastUndo = { prev: remember(tasks) };
            tasks.forEach(t => { t.done = done; (t.subs || []).forEach(s => s.done = done); });
            doneSound(done, btn, tasks);
            commit(); toast(`${plural(n)} marked ${done ? 'done' : 'not done'}`);
            break;
        }
        case 'prio': {
            const v = await askChoice('Set priority', [3, 2, 1, 0].map(p => ({
                value: String(p), icon: ['⚪', '🟡', '🟠', '🔴'][p], label: p ? PRIO[p] : 'No Priority'
            })), { icon: '⚑', from: btn });
            if (v === null) return;
            lastUndo = { prev: remember(tasks) };
            tasks.forEach(t => t.prio = +v);
            sfx('stamp'); commit(); toast(`${plural(n)} set to ${+v ? PRIO[v] : 'No Priority'}`);
            break;
        }
        case 'cat': {
            const v = await askChoice('Move to category', Object.keys(state.catColors).map(c => ({ value: c, icon: dot(c), label: c })),
                { icon: '🏷', from: btn });
            if (v === null || !(v in state.catColors)) return;
            lastUndo = { prev: remember(tasks) };
            tasks.forEach(t => t.cat = v);
            sfx('stamp'); commit(); toast(`${plural(n)} moved to ${v}`);
            break;
        }
        case 'due': {
            const v = await askChoice('Set the date', DATE_CHOICES(), { icon: '📅', from: btn });
            if (v === null) return;
            lastUndo = { prev: remember(tasks) };
            tasks.forEach(t => t.due = v);
            sfx('stamp'); commit(); toast(v ? `${plural(n)} dated ${fmtDue(v)[0]}` : `Date removed from ${plural(n)}`);
            break;
        }
        case 'archive': {
            // the archive holds finished tasks, so the picked ones are ticked off on the way in
            const prev = remember(tasks), idx = tasks.map(t => state.tasks.indexOf(t)), now = Date.now();
            tasks.forEach(t => { t.done = true; (t.subs || []).forEach(s => s.done = true); t.open = false; t.archivedAt = now; });
            state.tasks = state.tasks.filter(t => !picked.has(t.id));
            state.archive = [...tasks, ...state.archive];
            lastUndo = { tasks, idx, archived: true, prev };
            sfx('whoosh'); selecting = false; picked.clear();
            commit(); toast(`${plural(n)} sent to archive`);
            break;
        }
        case 'del': {
            sfx('crack');
            const cards = tasks.map(t => document.querySelector(`#list li.task[data-id="${t.id}"]`)).filter(Boolean);
            $('bulkBar').querySelectorAll('[data-b]').forEach(b => b.disabled = true);   // no double clicks mid-animation
            await breakAll(cards, 70);
            const idx = tasks.map(t => state.tasks.indexOf(t));
            state.tasks = state.tasks.filter(t => !tasks.includes(t));
            lastUndo = { tasks, idx };
            bankTasks(tasks);
            selecting = false; picked.clear();
            commit(); toast(`${plural(n)} deleted`);
            break;
        }
    }
});