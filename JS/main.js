// ===== MAIN =====
// App-wide controls (theme, backup + reminder, keyboard shortcuts) and the first render.

// ----- theme -----
function applyTheme() {
    document.body.classList.toggle('dark', !!state.dark);
    $('themeBtn').textContent = state.dark ? '☀️' : '🌙';
}
$('themeBtn').addEventListener('click', () => { state.dark = !state.dark; commit(); });

// ----- backup: download / load a JSON file (tasks, routines, categories, notes + scratchpad) -----
function downloadBackup() {
    state.lastBackup = Date.now();
    const data = { ...state, scratchpad: padStrokes };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob);
    a.download = `tasky-${dateKey()}.json`; a.click(); URL.revokeObjectURL(a.href);
    commit();                      // remembers when you last backed up (and hides the reminder)
}
$('menuBtn').addEventListener('click', async () => {
    const c = await askChoice('Menu', [
        { value: 'download', icon: '⬇', label: 'Download backup', desc: 'Save tasks, routines, categories, notes and your scratchpad as a file' },
        { value: 'load', icon: '⬆', label: 'Load backup', desc: 'Replace everything here with a backup file' },
        soundOn() ? { value: 'sound', icon: '🔊', label: 'Sounds: on', desc: 'Turn sound effects off (the timer alarm still rings)' }
                  : { value: 'sound', icon: '🔇', label: 'Sounds: off', desc: 'Turn sound effects back on' }
    ], { from: $('menuBtn'), icon: '⋯' });
    if (c === 'download') downloadBackup();
    else if (c === 'load') $('importFile').click();
    else if (c === 'sound') {
        state.sound = !soundOn(); commit();
        toast(soundOn() ? '🔊 Sounds on' : '🔇 Sounds off', false);
        sfx('done');
    }
});
$('importFile').addEventListener('change', async e => {
    const f = e.target.files[0]; if (!f) return;
    try {
        const data = JSON.parse(await f.text());
        if (!Array.isArray(data.tasks)) throw 0;
        const ok = await askConfirm(`${data.tasks.length} tasks will be loaded and everything here will be replaced.`,
            { title: 'Load this backup?', icon: '⬆', ok: 'Replace', danger: true, from: $('menuBtn') });
        if (ok) {
            if (Array.isArray(data.scratchpad)) { padStrokes = data.scratchpad; padPast = []; padFuture = []; savePaint(); }
            delete data.scratchpad;
            data.rev = state.rev || 0;   // continue this window's save count (the file's may be older)
            state = data; commit();
        }
    } catch (err) { showNotice('This file is not a MyTasky backup, or it is damaged.', { title: "Couldn't load backup", from: $('menuBtn') }); }
    e.target.value = '';
});

// ----- keyboard: '/' search, 'n' new task -----
document.addEventListener('keydown', e => {
    if (['INPUT', 'SELECT', 'TEXTAREA'].includes(document.activeElement.tagName) || document.activeElement.isContentEditable) return;
    if (e.key === '/') { const s = document.querySelector('.view.on .search'); if (s) { e.preventDefault(); s.focus(); } }
    if (e.key === 'n') { e.preventDefault(); $('newTitle').focus(); }
});

// ----- top bar: "not saving" warning (red) or a gentle backup reminder (orange) -----
const BACKUP_EVERY = 7 * 86400000, SNOOZE_KEY = 'MyTasky.backupSnooze';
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
        $('saveBarText').textContent = "⚠️ Changes aren't being saved — your browser storage is full.";
        $('saveBarLater').hidden = true;
    } else if (backupDue()) {
        const days = Math.floor((Date.now() - (state.lastBackup || state.backupSince)) / 86400000);
        bar.className = 'save-bar';
        $('saveBarText').textContent = state.lastBackup ? `💾 It's been ${days} days since your last backup.` : "💾 You haven't made a backup yet.";
        $('saveBarLater').hidden = false;
    } else { bar.hidden = true; return; }
    bar.hidden = false;
}
$('saveBarBackup').addEventListener('click', downloadBackup);
$('saveBarLater').addEventListener('click', () => {
    storageWrite(SNOOZE_KEY, String(Date.now() + 86400000));                  // ask again tomorrow
    renderSaveBar();
});
renderers.push(renderSaveBar);

// ----- start -----
$('today').textContent = new Date().toLocaleDateString('en-US', { weekday: 'long', day: 'numeric', month: 'long' });
render();