// ===== MAIN =====
// App-wide controls (theme, backup, keyboard shortcuts) and the first render.

// ----- theme -----
function applyTheme() {
    document.body.classList.toggle('dark', !!state.dark);
    $('themeBtn').textContent = state.dark ? '☀️' : '🌙';
}
$('themeBtn').addEventListener('click', () => { state.dark = !state.dark; commit(); });

// ----- backup: download / load a JSON file -----
$('menuBtn').addEventListener('click', () => {
    const c = prompt('1 → Download Backup (JSON)\n2 → Load Backup\n\nYour Choice:');
    if (c === '1') {
        const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
        const a = document.createElement('a'); a.href = URL.createObjectURL(blob);
        a.download = `tasky-${dateKey()}.json`; a.click(); URL.revokeObjectURL(a.href);
    } else if (c === '2') $('importFile').click();
});
$('importFile').addEventListener('change', async e => {
    const f = e.target.files[0]; if (!f) return;
    try {
        const data = JSON.parse(await f.text());
        if (!Array.isArray(data.tasks)) throw 0;
        if (confirm(`${data.tasks.length} tasks will be loaded and the current list will be replaced. Continue?`)) { state = data; commit(); }
    } catch (err) { alert('Failed to read file.'); }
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