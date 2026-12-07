// ===== ARCHIVE =====
// Completed tasks sent from the Tasks view live in state.archive (newest first).
// Uses core.js (state, $, commit, toast, renderers, emptyState, daysBetween, fmtDate), cards.js (archiveCard,
// matchesQuery), actions.js (setDone), effects.js (breakAll), files.js (deleteFilesOf), modal.js (askConfirm)
// and progress.js (bankTasks).
// Texts go through i18n.js (T, Tn).

let archiveQuery = '';

function dayLabel(ts) {
    const days = daysBetween(new Date(ts), new Date());
    return days === 0 ? T('Today') : days === 1 ? T('Yesterday') : fmtDate(ts, { weekday: 'short', day: 'numeric', month: 'short' });
}

function renderArchive() {
    const all = state.archive;
    $('archiveBadge').textContent = all.length || '';
    $('archiveCount').textContent = all.length ? Tn(all.length, '{n} archived task', '{n} archived tasks') : '';
    $('emptyArchive').style.visibility = all.length ? 'visible' : 'hidden';

    const q = archiveQuery.toLowerCase();
    const items = all.filter(t => matchesQuery(t, q));
    const list = $('archiveList');
    if (!items.length) {
        list.innerHTML = emptyState('archive.svg', T(q ? 'Nothing in the archive matches your search.' : 'Archive is empty. Completed tasks you send here will show up.'));
        return;
    }

    // group by the day they were archived
    const groups = [];
    items.forEach(t => {
        const label = dayLabel(t.archivedAt || 0);
        const g = groups[groups.length - 1];
        if (g && g.label === label) g.items.push(t); else groups.push({ label, items: [t] });
    });

    list.innerHTML = groups.map(g => `
      <div class="arch-day">${g.label}</div>
      <ul class="arch-list">${g.items.map(archiveCard).join('')}</ul>`).join('');
}

// restore / delete forever
$('archiveList').addEventListener('click', async e => {
    const btn = e.target.closest('[data-a]'); if (!btn) return;
    const t = state.archive.find(x => x.id === btn.closest('[data-id]').dataset.id); if (!t) return;
    if (btn.dataset.a === 'restore') {
        sfx('restore');
        state.archive = state.archive.filter(x => x !== t);
        delete t.archivedAt;
        setDone(t, false);              // comes back as an active task
        state.tasks.unshift(t);
        commit(); toast(T('Task restored to your list'), false);
    }
    if (btn.dataset.a === 'purge') {
        if (!await askConfirm(T('"{name}" will be gone for good, with its files.', { name: t.title }), { title: T('Delete forever?'), ok: T('Delete'), danger: true, from: btn })) return;
        sfx('crack');
        breakAll([btn.closest('li.task')], 0).then(() => { state.archive = state.archive.filter(x => x !== t); bankTasks([t]); commit(); deleteFilesOf([t]); });
    }
});

$('emptyArchive').addEventListener('click', async () => {
    if (!await askConfirm(Tn(state.archive.length, "The archived task will be deleted for good. This can't be undone.", "All {n} archived tasks will be deleted for good. This can't be undone."),
        { title: T('Empty the archive?'), ok: T('Delete all'), danger: true, from: $('emptyArchive') })) return;
    sfx('crack');
    breakAll(document.querySelectorAll('#archiveList li.task')).then(() => { const gone = state.archive; state.archive = []; bankTasks(gone); commit(); deleteFilesOf(gone); });
});

$('archiveSearch').addEventListener('input', e => { archiveQuery = e.target.value.trim(); renderArchive(); });

renderers.push(renderArchive);          // first drawn with everything else when the app starts (main.js)