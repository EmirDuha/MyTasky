// ===== IN-APP DIALOGS =====
// One themed pop-up instead of the browser's grey confirm / alert / prompt boxes.
//   askConfirm(text, options)   → Promise<true | false>       e.g. "Delete this?"
//   showNotice(text, options)   → Promise<void>               e.g. "Some files were not attached"
//   askChoice(title, choices, options) → Promise<value | null> e.g. the backup menu
// options: { title, icon, ok, cancel, danger, from }  — `from` is the button it grows out of.
// Uses core.js ($, esc) and effects.js (popOpen, popClose).
// Texts go through i18n.js (T).

let modalResolve = null, modalResult = null;
$('askDialog').dataset.ownSound = '';     // its sound depends on the question (below), not the usual pop-up bubble

function openModal({ icon = '💬', title = '', text = '', choices = null, ok = T('OK'), cancel = null, danger = false, from = null }, fallback) {
    const dlg = $('askDialog');
    // a new question replaces one that is still closing
    if (modalResolve) { const r = modalResolve; modalResolve = null; r(modalResult); }
    if (dlg.open) { dlg.getAnimations({ subtree: true }).forEach(a => a.cancel()); dlg._closing = false; dlg.close(); }

    dlg.classList.toggle('danger', danger);
    $('askIcon').textContent = icon;
    $('askTitle').textContent = title;
    $('askText').textContent = text;
    $('askText').hidden = !text;
    $('askChoices').innerHTML = (choices || []).map(c => `
      <button type="button" class="ask-choice" data-value="${esc(c.value)}">
        <span class="choice-icon">${c.icon || ''}</span>
        <span class="choice-text"><b>${esc(c.label)}</b>${c.desc ? `<small>${esc(c.desc)}</small>` : ''}</span>
      </button>`).join('');
    $('askChoices').hidden = !choices;
    $('askOk').textContent = ok; $('askOk').hidden = !!choices;
    $('askCancel').textContent = cancel || T('Cancel'); $('askCancel').hidden = !cancel;

    modalResult = fallback;
    return new Promise(resolve => {
        modalResolve = resolve;
        // a delete question sounds serious, a notice (something went wrong) says "uh-uh", the rest open softly
        sfx(danger ? 'warn' : !choices && !cancel ? 'error' : 'open');
        popOpen(dlg, from);
        (choices ? dlg.querySelector('.ask-choice') : $('askOk')).focus();
    });
}

// answer right away (so e.g. a file picker opened next still counts as your click), then animate out
function answerModal(value) {
    const r = modalResolve; modalResolve = null; modalResult = value;
    if (r) r(value);
    popClose($('askDialog'));
}

function askConfirm(text, opts = {}) {
    return openModal({ icon: opts.danger ? '🗑' : '❓', title: T('Are you sure?'), cancel: T('Cancel'), ...opts, text }, false);
}
function showNotice(text, opts = {}) {
    return openModal({ icon: '⚠️', title: T('Heads up'), ...opts, text, cancel: null }, undefined);
}
function askChoice(title, choices, opts = {}) {
    return openModal({ icon: '💾', cancel: T('Cancel'), ...opts, title, choices }, null);
}

$('askOk').addEventListener('click', () => answerModal(true));
$('askCancel').addEventListener('click', () => answerModal(modalResult));
$('askChoices').addEventListener('click', e => { const b = e.target.closest('.ask-choice'); if (b) answerModal(b.dataset.value); });
$('askDialog').addEventListener('click', e => { if (e.target === $('askDialog')) answerModal(modalResult); }); // backdrop
// Esc (or any other close) without an answer = "no".
// The browser reports "closed" a moment late: if a new question has opened by then (one question
// right after another), that report belongs to the old one — ignore it, or it would answer "no" for the new one.
$('askDialog').addEventListener('close', () => {
    if ($('askDialog').open) return;
    if (modalResolve) { const r = modalResolve; modalResolve = null; r(modalResult); }
});