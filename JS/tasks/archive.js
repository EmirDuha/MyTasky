// ===== ARCHIVE =====
// Completed tasks sent from the Tasks view live in state.archive (newest first).
// Uses core.js (state, $, esc, commit, toast, renderers, matchesQuery, prioTag, subsTag, extrasTags),
// categories.js (catColor), effects.js (breakCard, breakAll), files.js (deleteFilesOf) and modal.js (askConfirm).

let archiveQuery = '';

function dayLabel(ts) {
    const d = new Date(ts), today = new Date();
    const days = Math.round((new Date(today.toDateString()) - new Date(d.toDateString())) / 86400000);
    if (days === 0) return 'Today';
    if (days === 1) return 'Yesterday';
    return d.toLocaleDateString('en-US', { weekday: 'short', day: 'numeric', month: 'short' });
}

function renderArchive() {
    const all = state.archive;
    $('archiveBadge').textContent = all.length || '';
    $('archiveCount').textContent = all.length ? `${all.length} archived tasks` : '';
    $('emptyArchive').style.visibility = all.length ? 'visible' : 'hidden';

    const q = archiveQuery.toLowerCase();
    const items = all.filter(t => matchesQuery(t, q));
    const list = $('archiveList');
    if (!items.length) {
        list.innerHTML = `<div class="empty"><div><img class="empty-ico" src="img/archive.svg" alt=""></div>${q ? 'Nothing in the archive matches your search.' : 'Archive is empty. Completed tasks you send here will show up.'}</div>`;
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

function archiveCard(t) {
    return `<li class="task arch" data-id="${t.id}" style="--c:${catColor(t.cat)}">
      <div class="body">
        <div class="title">${esc(t.title)}</div>
        <div class="meta">
          ${subsTag(t)}
          ${prioTag(t.prio)}
          ${extrasTags(t)}
        </div>
      </div>
      <div class="actions">
        <button class="restore-btn" data-a="restore" title="Back to tasks">↺ Restore</button>
        <button class="act" data-a="purge" title="Delete forever">🗑</button>
      </div>
    </li>`;
}

// restore / delete forever
$('archiveList').addEventListener('click', async e => {
    const btn = e.target.closest('[data-a]'); if (!btn) return;
    const t = state.archive.find(x => x.id === btn.closest('[data-id]').dataset.id); if (!t) return;
    if (btn.dataset.a === 'restore') {
        sfx('restore');
        state.archive = state.archive.filter(x => x !== t);
        delete t.archivedAt;
        t.done = false; // comes back as an active task
        (t.subs || []).forEach(s => s.done = false);
        state.tasks.unshift(t);
        commit(); toast('Task restored to your list', false);
    }
    if (btn.dataset.a === 'purge') {
        if (!await askConfirm(`"${t.title}" will be gone for good, with its files.`, { title: 'Delete forever?', ok: 'Delete', danger: true, from: btn })) return;
        sfx('crack');
        breakCard(btn.closest('li.task')).then(() => { state.archive = state.archive.filter(x => x !== t); bankTasks([t]); commit(); deleteFilesOf([t]); });
    }
});

$('emptyArchive').addEventListener('click', async () => {
    if (!await askConfirm(`All ${state.archive.length} archived tasks will be deleted for good. This can't be undone.`,
        { title: 'Empty the archive?', ok: 'Delete all', danger: true, from: $('emptyArchive') })) return;
    sfx('crack');
    breakAll(document.querySelectorAll('#archiveList li.task')).then(() => { const gone = state.archive; state.archive = []; bankTasks(gone); commit(); deleteFilesOf(gone); });
});

$('archiveSearch').addEventListener('input', e => { archiveQuery = e.target.value.trim(); renderArchive(); });

renderers.push(renderArchive);          // first drawn with everything else when the app starts (main.js)