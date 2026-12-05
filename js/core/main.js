// ===== MAIN =====
// App-wide bits: the theme, keyboard shortcuts, noticing a new day, the first draw, and turning on
// offline support (sw.js).
// Settings → settings.js, backups and the top bar → backup.js.

// ----- theme -----
function applyTheme() {
    document.body.classList.toggle('dark', !!state.dark);
    document.body.classList.toggle('no-fx', !effectsOn());   // Settings → Effects off: no animations anywhere
    $('themeBtn').textContent = state.dark ? '☀️' : '🌙';
}
$('themeBtn').addEventListener('click', () => { state.dark = !state.dark; sfx(state.dark ? 'night' : 'day'); commit(); });
renderers.push(applyTheme);

// ----- keyboard: '/' search, 'n' new task -----
document.addEventListener('keydown', e => {
    if (isTyping()) return;
    if (e.key === '/') { const s = document.querySelector('.view.on .search'); if (s) { e.preventDefault(); s.focus(); } }
    if (e.key === 'n') { e.preventDefault(); $('newTitle').focus(); }
});

// ----- a new day while the app is open -----
// At midnight "today", "tomorrow", "late", the routine week and the tree's week all move on: redraw everything.
// Checked every minute, and when the window comes back (a sleeping laptop doesn't run timers).
let shownDay = null;
function showToday() {
    shownDay = dateKey();
    $('today').textContent = fmtDate(new Date(), { weekday: 'long', day: 'numeric', month: 'long' });
}
function newDayCheck() { if (dateKey() !== shownDay) { showToday(); render(); } }
setInterval(newDayCheck, 60000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) newDayCheck(); });

// ----- start -----
// once every file has loaded (so the scripts can be listed in any order in the HTML)
document.addEventListener('DOMContentLoaded', () => {
    showToday();
    ensureLists(state); ensureColors();
    render();
});

// ----- offline & installable (sw.js) -----
// only when the page comes from a web address (opening the file from disk can't use it), and not
// during a test run (tests should never touch the offline copies)
if ('serviceWorker' in navigator && location.protocol.startsWith('http') && !new URLSearchParams(location.search).has('test')) {
    addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => { }));
}