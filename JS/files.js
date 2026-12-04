// ===== FILES =====
// PNG / JPG / PDF attachments on tasks.
// The file itself is stored in IndexedDB (room for large files); the task only keeps
// a small description: t.files = [{ id, name, type, size }].
// Uses core.js (state, $, KEY, uid, commit), effects.js (popOpen, popClose) and modal.js (askConfirm, showNotice).

const FILE_DB = 'MyTasky.files', FILE_STORE = 'files';
const FILE_TYPES = ['image/png', 'image/jpeg', 'application/pdf'];
const FILE_MAX = 50 * 1024 * 1024;   // 50 MB per file

// ----- storage (IndexedDB) -----
let fileDbOpen = null;
function fileDb() {
    return fileDbOpen = fileDbOpen || new Promise((resolve, reject) => {
        const r = indexedDB.open(FILE_DB, 1);
        r.onupgradeneeded = () => r.result.createObjectStore(FILE_STORE);
        r.onsuccess = () => resolve(r.result);
        r.onerror = () => reject(r.error);
    });
}
function fileTx(mode, action) {
    return fileDb().then(db => new Promise((resolve, reject) => {
        const tx = db.transaction(FILE_STORE, mode), req = action(tx.objectStore(FILE_STORE));
        tx.oncomplete = () => resolve(req.result);
        tx.onerror = () => reject(tx.error);
    }));
}
function putFile(id, blob) { return fileTx('readwrite', s => s.put(blob, id)); }
function getFile(id) { return fileTx('readonly', s => s.get(id)); }
function deleteFile(id) { return fileTx('readwrite', s => s.delete(id)); }
function allFileIds() { return fileTx('readonly', s => s.getAllKeys()); }

// delete the stored files of tasks that are gone for good (deleted forever from the archive)
function deleteFilesOf(tasks) { tasks.forEach(t => (t.files || []).forEach(f => deleteFile(f.id).catch(() => { }))); }

// ----- adding / removing -----
function fileSize(n) { return n < 1024 * 1024 ? Math.max(1, Math.round(n / 1024)) + ' KB' : (n / 1024 / 1024).toFixed(1) + ' MB'; }
function isAllowed(f) { return FILE_TYPES.includes(f.type) || /\.(png|jpe?g|pdf)$/i.test(f.name); }

function pickFiles(t, from) {
    const input = document.createElement('input');
    input.type = 'file'; input.multiple = true; input.accept = '.png,.jpg,.jpeg,.pdf';
    input.onchange = () => addFiles(t, [...input.files], from);
    input.click();
}

async function addFiles(t, files, from) {
    const bad = files.filter(f => !isAllowed(f)), big = files.filter(f => isAllowed(f) && f.size > FILE_MAX), failed = [];
    for (const f of files.filter(f => isAllowed(f) && f.size <= FILE_MAX)) {
        const id = uid();
        try { await putFile(id, f); } catch (e) { failed.push(f); continue; }
        t.files = [...(t.files || []), { id, name: f.name, type: f.type || (/\.pdf$/i.test(f.name) ? 'application/pdf' : 'image/jpeg'), size: f.size }];
    }
    t.open = true;
    commit();
    // one message listing everything that couldn't be attached
    const problems = [
        bad.length && `Only PNG, JPG and PDF files can be attached:\n${bad.map(f => f.name).join('\n')}`,
        big.length && `These files are larger than 50 MB:\n${big.map(f => f.name).join('\n')}`,
        failed.length && `These files could not be saved:\n${failed.map(f => f.name).join('\n')}`
    ].filter(Boolean);
    if (problems.length) showNotice(problems.join('\n\n'), { title: 'Some files were not attached', icon: '📎', from });
}

async function removeFile(t, f, from) {
    if (!await askConfirm(`"${f.name}" will be removed from this task.`, { title: 'Remove file?', ok: 'Remove', danger: true, from })) return;
    t.files = t.files.filter(x => x !== f);
    deleteFile(f.id).catch(() => { });
    commit();
}

// ----- preview (grows out of the clicked file) -----
let previewUrl = null, previewFile = null;
function clearPreview() {
    $('fileView').innerHTML = '';
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    previewUrl = previewFile = null;
}
async function openFile(f, from) {
    let blob;
    try { blob = await getFile(f.id); } catch (e) { }
    if (!blob) return showNotice(`"${f.name}" could not be found. It may have been saved in another browser.`, { title: 'File not found', icon: '📄', from });
    clearPreview();                                  // the previous file, if its preview is still closing
    previewFile = f; previewUrl = URL.createObjectURL(blob);
    $('fileName').textContent = f.name;
    $('fileView').innerHTML = f.type === 'application/pdf'
        ? `<iframe src="${previewUrl}" title="${esc(f.name)}"></iframe>`
        : `<img src="${previewUrl}" alt="${esc(f.name)}">`;
    popOpen($('fileDialog'), from);
}
$('fileDownload').addEventListener('click', () => {
    const a = document.createElement('a'); a.href = previewUrl; a.download = previewFile.name; a.click();
});
$('fileClose').addEventListener('click', () => popClose($('fileDialog')));
$('fileDialog').addEventListener('click', e => { if (e.target === $('fileDialog')) popClose($('fileDialog')); }); // backdrop
// the browser reports "closed" a moment later — if a new file has been opened by then, keep it
$('fileDialog').addEventListener('close', () => { if (!$('fileDialog').open) clearPreview(); });

// ----- tidy up on start: drop stored files no task points to anymore -----
// (deleted tasks keep their files until the next start, so Undo still works)
(function cleanUpFiles() {
    if (new URLSearchParams(location.search).has('test')) return;
    let saved = null;
    try { saved = JSON.parse(localStorage.getItem(KEY)); } catch (e) { }
    if (!saved || !Array.isArray(saved.tasks)) return;    // never clean up without real saved data
    const used = new Set([...state.tasks, ...state.archive].flatMap(t => (t.files || []).map(f => f.id)));
    allFileIds().then(ids => ids.filter(id => !used.has(id)).forEach(id => deleteFile(id))).catch(() => { });
})();