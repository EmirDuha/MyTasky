// ===== BACKUP =====
// Saving everything to a file and bringing it back, plus the bar at the top of the page:
//   red     "changes aren't being saved" (the browser's storage is full — see storageWrite in core.js)
//   orange  a gentle reminder when the last backup is over a week old (Later = ask again tomorrow)
// The buttons live in ⚙ Settings → Data (settings.js) and in the bar itself.
// Uses core.js (state, $, commit, save, storageWrite, storageBroken, downloadFile, dateKey, DAY, renderers),
// modal.js (askConfirm, showNotice) and paint.js (padStrokes, padPast, padFuture, savePaint).
// Texts go through i18n.js (T, plural).

// ----- download: one JSON file with tasks, archive, routines, categories, progress, settings + scratchpad -----
function downloadBackup() {
    state.lastBackup = Date.now();
    const data = { ...state, scratchpad: padStrokes };
    const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
    downloadFile(url, `clementask-${dateKey()}.json`);
    URL.revokeObjectURL(url);
    commit();                      // remembers when you last backed up (and hides the reminder)
}

// ----- load: replaces everything here with the file (after asking) -----
$('importFile').addEventListener('change', async e => {
    const f = e.target.files[0]; if (!f) return;
    try {
        const data = JSON.parse(await f.text());
        if (!Array.isArray(data.tasks)) throw 0;
        const ok = await askConfirm(T('{n} will be loaded and everything here will be replaced.', { n: plural(data.tasks.length, 'task') }),
            { title: T('Load this backup?'), icon: '⬆', ok: T('Replace'), danger: true, from: $('setLoad') });
        if (ok) {
            if (Array.isArray(data.scratchpad)) { padStrokes = data.scratchpad; padPast = []; padFuture = []; savePaint(); }
            delete data.scratchpad;
            data.rev = state.rev || 0;   // continue this window's save count (the file's may be older)
            state = data; commit();
        }
    } catch (err) { showNotice(T('This file is not a Clementask backup, or it is damaged.'), { title: T("Couldn't load backup"), from: $('setLoad') }); }
    e.target.value = '';
});

// ----- the bar at the top -----
const BACKUP_EVERY = 7 * DAY, SNOOZE_KEY = 'MyTasky.backupSnooze';
function backupDue() {
    if (!state.tasks.length && !state.routines.length) return false;
    if (!state.backupSince) { state.backupSince = Date.now(); save(); }      // start counting from the first run
    let snoozed = 0; try { snoozed = +localStorage.getItem(SNOOZE_KEY) || 0; } catch (e) { }
    return Date.now() - (state.lastBackup || state.backupSince) > BACKUP_EVERY && Date.now() > snoozed;
}
function renderSaveBar() {
    const bar = $('saveBar');
    if (storageBroken) {
        bar.className = 'save-bar danger';
        $('saveBarText').textContent = T("⚠️ Changes aren't being saved — your browser storage is full.");
        $('saveBarLater').hidden = true;
    } else if (backupDue()) {
        const days = Math.floor((Date.now() - (state.lastBackup || state.backupSince)) / DAY);
        bar.className = 'save-bar';
        $('saveBarText').textContent = state.lastBackup ? T("💾 It's been {n} days since your last backup.", { n: days }) : T("💾 You haven't made a backup yet.");
        $('saveBarLater').hidden = false;
    } else { bar.hidden = true; return; }
    bar.hidden = false;
}
$('saveBarBackup').addEventListener('click', downloadBackup);
$('saveBarLater').addEventListener('click', () => {
    storageWrite(SNOOZE_KEY, String(Date.now() + DAY));                  // ask again tomorrow
    renderSaveBar();
});
renderers.push(renderSaveBar);