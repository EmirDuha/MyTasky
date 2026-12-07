// ===== FILES =====
// Attachments on tasks: images, PDFs, text, audio and Office files (see FILE_KINDS).
// The file itself is stored in IndexedDB (room for large files); the task only keeps
// a small description: t.files = [{ id, name, type, size }].
// Images, PDFs, text and audio are shown in the preview; Office files can only be downloaded
// (browsers can't show them) and open in PowerPoint / Word / Excel.
// Uses core.js (state, $, KEY, uid, commit, downloadFile), effects.js (popOpen, wireDialog) and modal.js (askConfirm, showNotice).
// Texts go through i18n.js (T).

const FILE_DB = 'MyTasky.files', FILE_STORE = 'files';
const FILE_MAX = 50 * 1024 * 1024;   // 50 MB per file
const OFFICE = 'application/vnd.openxmlformats-officedocument.';
// what can be attached: kind (how it is previewed), its icon, and each extension with its file type
const FILE_KINDS = [
    { kind: 'image', icon: '🖼', label: T('images (PNG, JPG, WEBP, GIF, AVIF)'),
      ext: { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif', avif: 'image/avif' } },
    { kind: 'pdf', icon: '📄', label: T('PDF files'), ext: { pdf: 'application/pdf' } },
    { kind: 'text', icon: '🗒', label: T('text (TXT, MD)'), ext: { txt: 'text/plain', md: 'text/markdown' } },
    { kind: 'audio', icon: '🎵', label: T('audio (MP3, M4A, WAV, OGG)'),
      ext: { mp3: 'audio/mpeg', m4a: 'audio/mp4', wav: 'audio/wav', ogg: 'audio/ogg' } },
    { kind: 'office', icon: '📊', label: T('PowerPoint, Word, Excel (PPTX, DOCX, XLSX)'),
      ext: { pptx: OFFICE + 'presentationml.presentation', docx: OFFICE + 'wordprocessingml.document', xlsx: OFFICE + 'spreadsheetml.sheet' },
      icons: { pptx: '📽', docx: '📘', xlsx: '📊' } },
];
const extOf = name => (/\.([a-z0-9]+)$/i.exec(name) || [])[1]?.toLowerCase() || '';
// the kind of an attached file, by its extension (file types reported by browsers vary, especially for audio)
function fileKind(f) {
    const e = extOf(f.name);
    return FILE_KINDS.find(k => e in k.ext) || FILE_KINDS.find(k => Object.values(k.ext).includes(f.type)) || null;
}
function fileIcon(f) { const k = fileKind(f); return k?.icons?.[extOf(f.name)] || k?.icon || '📎'; }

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
function isAllowed(f) { return !!fileKind(f); }

function pickFiles(t, from) {
    const input = document.createElement('input');
    input.type = 'file'; input.name = 'attach'; input.multiple = true; input.accept = FILE_KINDS.flatMap(k => Object.keys(k.ext).map(e => '.' + e)).join(',');
    input.onchange = () => addFiles(t, [...input.files], from);
    input.click();
}

async function addFiles(t, files, from) {
    const bad = files.filter(f => !isAllowed(f)), big = files.filter(f => isAllowed(f) && f.size > FILE_MAX), failed = [];
    for (const f of files.filter(f => isAllowed(f) && f.size <= FILE_MAX)) {
        const id = uid();
        try { await putFile(id, f); } catch (e) { failed.push(f); continue; }
        t.files = [...(t.files || []), { id, name: f.name, type: f.type || fileKind(f).ext[extOf(f.name)], size: f.size }];
    }
    t.open = true;
    commit();
    // one message listing everything that couldn't be attached
    const problems = [
        bad.length && `${T("These files can't be attached:")}\n${bad.map(f => f.name).join('\n')}\n\n${T('You can attach:')}\n${FILE_KINDS.map(k => '• ' + k.label).join('\n')}`,
        big.length && `${T('These files are larger than 50 MB:')}\n${big.map(f => f.name).join('\n')}`,
        failed.length && `${T('These files could not be saved:')}\n${failed.map(f => f.name).join('\n')}`
    ].filter(Boolean);
    if (problems.length) showNotice(problems.join('\n\n'), { title: T('Some files were not attached'), icon: '📎', from });
}

async function removeFile(t, f, from) {
    if (!await askConfirm(T('"{name}" will be removed from this task.', { name: f.name }), { title: T('Remove file?'), ok: T('Remove'), danger: true, from })) return;
    t.files = t.files.filter(x => x !== f);
    deleteFile(f.id).catch(() => { });
    commit();
}

// ----- preview (grows out of the clicked file) -----
let previewUrl = null, previewFile = null;
function clearPreview() {
    $('fileView').innerHTML = ''; delete $('fileView').dataset.kind;   // (stops a playing sound too)
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    previewUrl = previewFile = null;
}
async function openFile(f, from) {
    let blob;
    try { blob = await getFile(f.id); } catch (e) { }
    if (!blob) return showNotice(T('"{name}" could not be found. It may have been saved in another browser.', { name: f.name }), { title: T('File not found'), icon: '📄', from });
    clearPreview();                                  // the previous file, if its preview is still closing
    previewFile = f; previewUrl = URL.createObjectURL(blob);
    $('fileName').textContent = f.name;
    const kind = fileKind(f)?.kind, view = $('fileView');
    view.dataset.kind = kind || 'other';
    if (kind === 'pdf') view.innerHTML = `<iframe src="${previewUrl}" title="${esc(f.name)}"></iframe>`;
    else if (kind === 'image') view.innerHTML = `<img src="${previewUrl}" alt="${esc(f.name)}">`;
    else if (kind === 'text') {
        const text = await blob.text(), MAX = 200000;
        view.innerHTML = `<pre class="file-text"></pre>`;
        view.firstChild.textContent = text.length > MAX ? text.slice(0, MAX) + '\n\n… ' + T('(the rest is in the file: download it to see everything)') : text;
    }
    else view.innerHTML = `
        <div class="file-card">
          <div class="file-big-icon">${fileIcon(f)}</div>
          <b>${esc(f.name)}</b><small>${fileSize(f.size)}</small>
          ${kind === 'audio'
            ? `<audio controls src="${previewUrl}"></audio>`
            : `<p>${T("This file can't be shown here. Download it to open it in {app}.", { app: { pptx: 'PowerPoint', docx: 'Word', xlsx: 'Excel' }[extOf(f.name)] || T('its app') })}</p>
               <button type="button" class="add-btn" id="fileCardDownload">${T('⬇ Download')}</button>`}
        </div>`;
    popOpen($('fileDialog'), from);
}
$('fileDownload').addEventListener('click', () => downloadFile(previewUrl, previewFile.name));
$('fileView').addEventListener('click', e => { if (e.target.closest('#fileCardDownload')) downloadFile(previewUrl, previewFile.name); });
wireDialog($('fileDialog'), { closeBtn: $('fileClose') });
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