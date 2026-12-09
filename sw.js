// ===== OFFLINE SUPPORT (service worker) =====
// Lets Clementask open without internet once it has been opened online, and is what makes it
// installable (Chrome / Edge "Install app", Microsoft Store). Registered by main.js, only when the
// page comes from a web address (http / https); opening index.html straight from disk can't use it.
//
// Network first: online, every file comes fresh from the site (so updates show up at once) and a
// copy is kept; offline, the kept copy is used. The *.test.js files are never kept (tests.js is,
// since index.html always loads it; without ?test it does nothing).
//
// FILES must list everything index.html loads (the test "Offline support" checks this): if a file
// is missing here the app won't open offline; if a listed file doesn't exist, nothing gets kept.
// Bump CACHE when you rename or remove files, so old copies are thrown away.

const CACHE = 'clementask-v4';
const FILES = [
    './', 'index.html', 'privacy.html', 'manifest.webmanifest',
    'css/base.css', 'css/tasks.css', 'css/routines.css', 'css/stats.css', 'css/progress.css',
    'css/effects.css', 'css/dialogs.css', 'css/tools.css', 'css/mobile.css',
    'js/core/effects.js', 'js/core/lang-tr.js', 'js/core/i18n.js', 'js/core/core.js', 'js/core/modal.js', 'js/core/sounds.js',
    'js/core/backup.js', 'js/core/settings.js', 'js/core/main.js',
    'js/tasks/files.js', 'js/tasks/categories.js', 'js/tasks/cards.js', 'js/tasks/tasks.js',
    'js/tasks/actions.js', 'js/tasks/bulk.js', 'js/tasks/archive.js',
    'js/routines/routines.js',
    'js/progress/progress.js', 'js/progress/tree.js', 'js/progress/stats.js',
    'js/tools/calendar.js', 'js/tools/paint.js', 'js/tools/dial.js', 'js/tools/alarms.js', 'js/tools/timer.js',
    'js/test/tests.js',
    'img/logo.svg', 'img/icon.svg', 'img/icon.png', 'img/icon-192.png', 'img/icon-512.png', 'img/icon-maskable-512.png',
    'img/tasks.svg', 'img/routine.svg', 'img/stats.svg', 'img/archive.svg', 'img/settings.svg'
];

self.addEventListener('install', e => {
    e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});

// a new version takes over at once and clears the copies of older versions
self.addEventListener('activate', e => {
    e.waitUntil(caches.keys()
        .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
        .then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
    const req = e.request, url = new URL(req.url);
    if (req.method !== 'GET' || url.origin !== location.origin || url.pathname.endsWith('.test.js')) return;
    e.respondWith(
        fetch(req)
            .then(res => {
                if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); }
                return res;
            })
            .catch(() => caches.match(req, { ignoreSearch: true })
                .then(hit => hit || (req.mode === 'navigate' ? caches.match('index.html') : Response.error())))
    );
});