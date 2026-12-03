// ===== ARCHIVE =====
// Completed tasks sent from the Tasks view live in state.archive (newest first).
// Uses helpers from core.js / categories.js: state, $, esc, commit, render, toast, catColor, PRIO, renderers.

let archiveQuery = '';

function dayLabel(ts) {
    const d = new Date(ts), today = new Date();
    const days = Math.round((new Date(today.toDateString()) - new Date(d.toDateString())) / 86400000);
    if (days === 0) return 'Today';
    if (days === 1) return 'Yesterday';
    return d.toLocaleDateString('en-US', { weekday: 'short', day: 'numeric', month: 'short' });
}

function renderArchive() {
    if (!Array.isArray(state.archive)) state.archive = [];
    const all = state.archive;
    $('archiveBadge').textContent = all.length || '';
    $('archiveCount').textContent = all.length ? `${all.length} archived tasks` : '';
    $('emptyArchive').style.visibility = all.length ? 'visible' : 'hidden';

    const q = archiveQuery.toLowerCase();
    const items = all.filter(t => !q || [t, ...(t.subs || [])].some(x => x.title.toLowerCase().includes(q)));
    const list = $('archiveList');
    if (!items.length) {
        list.innerHTML = `<div class="empty"><div>🗄</div>${q ? 'Nothing in the archive matches your search.' : 'Archive is empty. Completed tasks you send here will show up.'}</div>`;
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
    const subs = t.subs || [], p = PRIO[t.prio];
    return `<li class="task arch" data-id="${t.id}" style="--c:${catColor(t.cat)}">
      <div class="body">
        <div class="title">${esc(t.title)}</div>
        <div class="meta">
          ${subs.length ? `<span class="tag">☑ ${subs.filter(s => s.done).length}/${subs.length}</span>` : ''}
          ${p ? `<span class="tag prio prio-${t.prio}">${p}</span>` : ''}
        </div>
      </div>
      <div class="actions">
        <button class="restore-btn" data-a="restore" title="Back to tasks">↺ Restore</button>
        <button class="act" data-a="purge" title="Delete forever">🗑</button>
      </div>
    </li>`;
}

// restore / delete forever
$('archiveList').addEventListener('click', e => {
    const btn = e.target.closest('[data-a]'); if (!btn) return;
    const t = state.archive.find(x => x.id === btn.closest('[data-id]').dataset.id); if (!t) return;
    if (btn.dataset.a === 'restore') {
        state.archive = state.archive.filter(x => x !== t);
        delete t.archivedAt;
        t.done = false; // comes back as an active task
        (t.subs || []).forEach(s => s.done = false);
        state.tasks.unshift(t);
        commit(); toast('Task restored to your list', false);
    }
    if (btn.dataset.a === 'purge') {
        if (!confirm(`Delete "${t.title}" forever?`)) return;
        breakCard(btn.closest('li.task')).then(() => { state.archive = state.archive.filter(x => x !== t); commit(); });
    }
});

$('emptyArchive').addEventListener('click', () => {
    if (!confirm(`Delete all ${state.archive.length} archived tasks forever? This can't be undone.`)) return;
    breakAll(document.querySelectorAll('#archiveList li.task')).then(() => { state.archive = []; commit(); });
});

$('archiveSearch').addEventListener('input', e => { archiveQuery = e.target.value.trim(); renderArchive(); });

renderers.push(renderArchive);
renderArchive();