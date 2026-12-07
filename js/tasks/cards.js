// ===== TASK CARDS =====
// The HTML of a task card and the bits on it (tags, due date, the open panel). Only drawing —
// what happens when you click lives in tasks.js, actions.js and bulk.js.
// Shared with the archive (archive.js) and the calendar (calendar.js).
// Uses core.js (esc, PRIO, daysBetween, fmtDate, dateKey), categories.js (catColor), files.js (fileSize, fileIcon)
// and tasks.js (picked, selecting).
// Texts go through i18n.js (T).

// ----- tags -----
function prioTag(prio) { return prio ? `<span class="tag prio prio-${prio}">${PRIO[prio]}</span>` : ''; }
function subsTag(t) {
    const subs = t.subs || [];
    return subs.length ? `<span class="tag">☑ ${subs.filter(s => s.done).length}/${subs.length}</span>` : '';
}
// 📝 when the task has a note, 📎 n when it has attachments
function extrasTags(t) {
    const n = (t.files || []).length;
    return (t.note ? `<span class="tag" title="${T('Has a note')}">📝</span>` : '') + (n ? `<span class="tag" title="${T('Attachments')}">📎 ${n}</span>` : '');
}
// 'Today', 'Tomorrow', '3 days late', weekday or date — plus a style class
function fmtDue(due) {
    if (!due) return null;
    const diff = daysBetween(dateKey(), due);
    if (diff === 0) return [T('Today'), 'today'];
    if (diff === 1) return [T('Tomorrow'), ''];
    if (diff === -1) return [T('Yesterday'), 'late'];
    if (diff < 0) return [T('{n} days late', { n: -diff }), 'late'];
    if (diff < 7) return [fmtDate(due, { weekday: 'long' }), ''];
    return [fmtDate(due, { day: 'numeric', month: 'short' }), ''];
}
function cardMeta(t) {
    const due = fmtDue(t.due);
    return subsTag(t) + prioTag(t.prio) + (due ? `<span class="tag ${t.done ? '' : due[1]}">📅 ${due[0]}</span>` : '') + extrasTags(t);
}
function hasDetails(t) { return (t.subs || []).length || t.note || (t.files || []).length; }

// search a task by its title, its subtasks' titles and its note (q is lower-case)
function matchesQuery(t, q) {
    return !q || [t, ...(t.subs || [])].some(x => x.title.toLowerCase().includes(q)) || (t.note || '').toLowerCase().includes(q);
}

// ----- cards -----
function taskCard(t) {
    if (selecting) return pickCard(t);
    return `<li class="task ${t.done ? 'done' : ''}" draggable="true" data-id="${t.id}" style="--c:${catColor(t.cat)}">
      <button class="check" data-a="toggle" title="${T('Done / not done')}">${t.done ? '✓' : ''}</button>
      <div class="body">
        <div class="title">${esc(t.title)}</div>
        <div class="meta">${cardMeta(t)}</div>
      </div>
      <button class="chev ${t.open ? 'open' : ''} ${hasDetails(t) ? 'has' : ''}" data-a="open" title="${T('Subtasks, notes & files')}"><i></i></button>
      <div class="actions">
        <button class="act" data-a="prio" title="${T('Change priority')}">⚑</button>
        <button class="act" data-a="del" title="${T('Delete')}">🗑</button>
      </div>
    </li>${t.open ? subsPanel(t) : ''}`;
}

// the same card in select mode (bulk.js): a square tick box, no buttons, no open panel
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

// panel under an opened task: subtasks, then the note and attachments
function subsPanel(t) {
    return `<li class="subs" data-id="${t.id}" style="--c:${catColor(t.cat)}">
      <ul class="sub-list">${(t.subs || []).map(s => `
        <li class="sub ${s.done ? 'done' : ''}" data-sid="${s.id}">
          <button class="check sm" data-a="subtoggle" title="${T('Done / not done')}">${s.done ? '✓' : ''}</button>
          <div class="title">${esc(s.title)}</div>
          <button class="act" data-a="subdel" title="${T('Delete subtask')}">✕</button>
        </li>`).join('')}
      </ul>
      <form class="sub-add"><input type="text" name="subtask" placeholder="${T('+ Add a subtask...')}" maxlength="200"></form>
      <div class="extras">
        <textarea class="note-input" name="note" rows="1" placeholder="${T('📝 Add a note...')}">${esc(t.note || '')}</textarea>
        <div class="files">${(t.files || []).map(f => `
          <span class="file-item">
            <button type="button" class="file-chip" data-a="fileopen" data-fid="${f.id}" title="${T('Open')}">
              ${fileIcon(f)} <span>${esc(f.name)}</span><small>${fileSize(f.size)}</small>
            </button>
            <button type="button" class="act" data-a="filedel" data-fid="${f.id}" title="${T('Remove file')}">✕</button>
          </span>`).join('')}
          <button type="button" class="attach-btn" data-a="attach" title="${T('Images, PDF, text, audio, PowerPoint, Word or Excel (up to 50 MB)')}">${T('📎 Attach a file')}</button>
        </div>
      </div>
    </li>`;
}

// a finished task in the archive: no tick box, Restore + delete forever
function archiveCard(t) {
    return `<li class="task arch" data-id="${t.id}" style="--c:${catColor(t.cat)}">
      <div class="body">
        <div class="title">${esc(t.title)}</div>
        <div class="meta">${subsTag(t)}${prioTag(t.prio)}${extrasTags(t)}</div>
      </div>
      <div class="actions">
        <button class="restore-btn" data-a="restore" title="${T('Back to tasks')}">${T('↺ Restore')}</button>
        <button class="act" data-a="purge" title="${T('Delete forever')}">🗑</button>
      </div>
    </li>`;
}