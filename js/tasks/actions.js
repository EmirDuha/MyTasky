// ===== TASK ACTIONS =====
// The things that happen to whole tasks, in one place, so a single task and a selection (bulk.js)
// behave exactly the same:
//   setDone       tick / un-tick a task together with its subtasks
//   doneSound     the sound + confetti that go with it
//   deleteTasks   cards break apart, the tasks go (their XP stays earned), Undo can bring them back
//   archiveTasks  finished tasks move to the archive, Undo can bring them back
// Undo: lastUndo remembers the last delete / archive / bulk change for the toast's Undo button:
//   { tasks, idx }                  deleted — put back at their old places
//   { tasks, idx, archived: true }  sent to the archive — taken out of it again
//   { prev: [[task, copy]] }        changed in bulk — each task gets its old copy back (also with the above)
// Uses core.js (state, commit, toast, dateKey), effects.js (breakAll, celebrate), sounds.js (sfx)
// and progress.js (bankTasks).
// Texts go through i18n.js (T, plural).

let lastUndo = null;

function setDone(t, done) { t.done = done; (t.subs || []).forEach(s => s.done = done); }

// ding + a tiny confetti pop when a task gets done, a soft note when un-ticked — and a party when it was the last one:
//   every task done → fanfare + big confetti burst
//   the last task due today (or late) done → small burst + a toast
// `from` is the button that was pressed (confetti flies out of it), `changed` the tasks just finished
function doneSound(done, from, changed = []) {
    if (!done) return sfx('undo');
    const dueNow = x => x.due && x.due <= dateKey();
    if (state.tasks.every(x => x.done)) { sfx('confetti'); sfx('cheer'); celebrate(from, 'big'); }
    else if (changed.some(dueNow) && state.tasks.filter(dueNow).every(x => x.done)) {
        sfx('yay'); celebrate(from, 'small'); toast(T("That's everything for today! 🎉"), false);
    }
    else { sfx('done'); celebrate(from, 'tiny'); }
}

// a copy of each task as it is now, so Undo can put it back exactly
const copyTask = t => JSON.parse(JSON.stringify(t));
function remember(tasks) { return tasks.map(t => [t, copyTask(t)]); }

// tasks: in list order · cards: the elements that break apart (card + its open panel)
async function deleteTasks(tasks, cards, { stagger = 70, message } = {}) {
    sfx('crack');
    await breakAll(cards, stagger);
    const idx = tasks.map(t => state.tasks.indexOf(t)).filter(i => i >= 0).sort((a, b) => a - b);   // Undo puts them back in this order
    const gone = idx.map(i => state.tasks[i]);
    if (!gone.length) return;
    state.tasks = state.tasks.filter(t => !gone.includes(t));
    lastUndo = { tasks: gone, idx };
    bankTasks(gone);                      // their XP stays earned
    commit(); toast(message || T('{n} deleted', { n: plural(gone.length, 'task') }));
}

// the archive holds finished tasks: unfinished ones are ticked off on the way in (prev keeps how they were)
function archiveTasks(tasks) {
    if (!tasks.length) return;
    tasks = [...tasks].sort((a, b) => state.tasks.indexOf(a) - state.tasks.indexOf(b));
    const prev = remember(tasks), idx = tasks.map(t => state.tasks.indexOf(t)), now = Date.now();
    tasks.forEach(t => { setDone(t, true); t.open = false; t.archivedAt = now; });
    state.tasks = state.tasks.filter(t => !tasks.includes(t));
    state.archive = [...tasks, ...state.archive];
    lastUndo = { tasks, idx, archived: true, prev };
    sfx('whoosh');
    commit(); toast(T('{n} sent to archive', { n: plural(tasks.length, 'task') }));
}

// "Send to Archive" at the bottom: every finished task
$('archiveDone').addEventListener('click', () => archiveTasks(state.tasks.filter(t => t.done)));

$('undoBtn').addEventListener('click', () => {
    if (!lastUndo) return;
    const { tasks = [], idx = [], archived, prev } = lastUndo;
    if (prev) prev.forEach(([t, old]) => { Object.keys(t).forEach(k => delete t[k]); Object.assign(t, old); });
    if (archived) state.archive = state.archive.filter(a => !tasks.includes(a));
    else bankTasks(tasks, -1);            // deleted ones come back: their XP is counted on them again
    idx.forEach((i, k) => state.tasks.splice(i, 0, tasks[k]));
    lastUndo = null; $('toast').classList.remove('show'); sfx('restore'); commit();
});