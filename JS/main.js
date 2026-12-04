// ===== MAIN =====
// App-wide controls (theme, backup, keyboard shortcuts) and the first render.

// ----- theme -----
function applyTheme() {
    document.body.classList.toggle('dark', !!state.dark);
    $('themeBtn').textContent = state.dark ? '☀️' : '🌙';
}
$('themeBtn').addEventListener('click', () => { state.dark = !state.dark; commit(); });

// ----- backup: download / load a JSON file -----
$('menuBtn').addEventListener('click', async () => {
    const c = await askChoice('Backup', [
        { value: 'download', icon: '⬇', label: 'Download backup', desc: 'Save tasks, routines, categories and notes as a file' },
        { value: 'load', icon: '⬆', label: 'Load backup', desc: 'Replace everything here with a backup file' }
    ], { from: $('menuBtn') });
    if (c === 'download') {
        const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
        const a = document.createElement('a'); a.href = URL.createObjectURL(blob);
        a.download = `tasky-${dateKey()}.json`; a.click(); URL.revokeObjectURL(a.href);
    } else if (c === 'load') $('importFile').click();
});
$('importFile').addEventListener('change', async e => {
    const f = e.target.files[0]; if (!f) return;
    try {
        const data = JSON.parse(await f.text());
        if (!Array.isArray(data.tasks)) throw 0;
        const ok = await askConfirm(`${data.tasks.length} tasks will be loaded and everything here will be replaced.`,
            { title: 'Load this backup?', icon: '⬆', ok: 'Replace', danger: true, from: $('menuBtn') });
        if (ok) { state = data; commit(); }
    } catch (err) { showNotice('This file is not a MyTasky backup, or it is damaged.', { title: "Couldn't load backup", from: $('menuBtn') }); }
    e.target.value = '';
});

// ----- keyboard: '/' search, 'n' new task -----
document.addEventListener('keydown', e => {
    if (['INPUT', 'SELECT', 'TEXTAREA'].includes(document.activeElement.tagName) || document.activeElement.isContentEditable) return;
    if (e.key === '/') { const s = document.querySelector('.view.on .search'); if (s) { e.preventDefault(); s.focus(); } }
    if (e.key === 'n') { e.preventDefault(); $('newTitle').focus(); }
});

// ----- start -----
$('today').textContent = new Date().toLocaleDateString('tr-TR', { weekday: 'long', day: 'numeric', month: 'long' });
render();