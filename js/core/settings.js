// ===== SETTINGS =====
// The ⚙ pop-up in the header. Every change applies at once (no Save button).
//   Sound      sound effects on/off · master volume (every sound) · timer alarm volume (the alarm rings even when effects are off)
//   Effects    all animations & effects on/off (confetti, breaking cards, sliding tabs, growing pop-ups …)
//   Language   three round choices: ⚙ Automatic (the browser's language) / 🇬🇧 English / 🇹🇷 Türkçe — reloads the page (i18n.js)
//              and opens Settings again at the same spot, so it feels like it never left
//   Data       download / load a backup · reset everything (asks twice)
// Stored in the state: state.sound (false = off), state.masterVolume (0–1), state.alarmVolume (0–2); both 1 = 100% by default, state.effects (false = off), state.lang ('en' / 'tr', none = automatic).
// Uses core.js (state, $, KEY, commit, renderers), backup.js (downloadBackup, SNOOZE_KEY), effects.js (wireDialog, popOpen),
// modal.js (askChoice, askConfirm), sounds.js (sfx, soundOn, masterVolume, alarmVolume), paint.js (PAINT_KEY),
// timer.js (TIMER_KEY) and files.js (FILE_DB, fileDbOpen).

function renderSettings() {
    $('setSound').checked = soundOn();
    $('setEffects').checked = effectsOn();
    showVolume('setMasterVol', masterVolume());
    showVolume('setAlarmVol', alarmVolume());
    const lang = state.lang in LANGS ? state.lang : 'auto';
    $('setLang').querySelectorAll('input').forEach(r => r.checked = r.value === lang);
    $('setLangAuto').textContent = LANGS[browserLang()];   // what Automatic means on this computer
}
// a volume slider and the % next to it (its <output> is the slider's id + "Out")
function showVolume(id, v) {
    const pct = Math.round(v * 100);
    $(id).value = pct;
    $(id + 'Out').textContent = pct ? pctText(pct) : T('Off');
}

wireDialog($('settingsDialog'), { openBtn: $('settingsBtn'), closeBtn: $('settingsClose'), onOpen: renderSettings });

// ----- sound -----
$('setSound').addEventListener('change', e => {
    state.sound = e.target.checked; commit();
    if (state.sound) sfx('done');                  // a little proof that it's on
});
$('setMasterVol').addEventListener('input', e => { state.masterVolume = +e.target.value / 100; showVolume('setMasterVol', state.masterVolume); });
$('setMasterVol').addEventListener('change', () => { commit(); sfx('done', { always: true }); });   // a sample at the new volume
$('setAlarmVol').addEventListener('input', e => { state.alarmVolume = +e.target.value / 100; showVolume('setAlarmVol', state.alarmVolume); });
$('setAlarmVol').addEventListener('change', () => { commit(); playAlarmPreview(); });
$('setAlarmTest').addEventListener('click', playAlarmPreview);
function playAlarmPreview() { sfx('chime', { always: true, volume: alarmVolume() }); }

// ----- effects -----
$('setEffects').addEventListener('change', e => { state.effects = e.target.checked; commit(); });

// ----- language: saved, then the page reloads in it — and Settings opens again right where it was -----
const REOPEN_KEY = 'MyTasky.reopenSettings';   // in sessionStorage: only for this one reload of this tab
let langByPointer = false;   // picked with the mouse/finger (no focus ring afterwards) or the keyboard (keep the focus there)
$('setLang').addEventListener('pointerdown', () => langByPointer = true);
$('setLang').addEventListener('keydown', () => langByPointer = false);
$('setLang').addEventListener('change', e => {
    if (e.target.value === 'auto') delete state.lang; else state.lang = e.target.value;
    commit();
    try { sessionStorage.setItem(REOPEN_KEY, $('settingsDialog').scrollTop + ',' + $('settingsDialog').firstElementChild.scrollTop + ',' + (langByPointer ? '' : 'key')); } catch {}
    location.reload();
});
(function reopenAfterLanguage() {
    let at = null;
    try { at = sessionStorage.getItem(REOPEN_KEY); sessionStorage.removeItem(REOPEN_KEY); } catch {}
    if (at === null || new URLSearchParams(location.search).has('test')) return;
    const dlg = $('settingsDialog');
    popOpen(dlg, $('settingsBtn'), { quiet: true });
    renderSettings();
    const [outer, inner, how] = at.split(',');
    dlg.scrollTop = +outer || 0; dlg.firstElementChild.scrollTop = +inner || 0;
    if (how === 'key') dlg.querySelector('#setLang input:checked')?.focus({ preventScroll: true });
})();

// ----- data -----
$('setDownload').addEventListener('click', () => downloadBackup());
$('setLoad').addEventListener('click', () => $('importFile').click());

// Reset: first offer a backup, then ask once more, then wipe and start fresh
$('setReset').addEventListener('click', () => resetEverything($('setReset')));
async function resetEverything(from) {
    const how = await askChoice(T('Reset everything?'), [
        { value: 'backup', icon: '⬇', label: T('Download a backup first'), desc: T('Then reset — you can load the file back later') },
        { value: 'reset', icon: '🗑', label: T('Reset without a backup'), desc: T('Everything is gone for good') }
    ], { icon: '⚠️', from });
    if (!how) return false;
    if (how === 'backup') downloadBackup();
    const sure = await askConfirm(T("All tasks, the archive, routines, categories, XP, medals, attached files, the scratchpad, the timer and your settings will be deleted. This can't be undone."),
        { title: T('Really start over?'), ok: T('Delete everything'), danger: true, from });
    if (!sure) return false;
    wipeAll();
    return true;
}

// delete every Clementask thing this browser keeps, then start again as on the very first day
function wipeAll() {
    [KEY, PAINT_KEY, TIMER_KEY, SNOOZE_KEY, RING_KEY].forEach(k => { try { localStorage.removeItem(k); } catch (e) { } });
    const restart = () => location.reload();
    // the attachments database can only be deleted once our own connection to it is closed
    Promise.resolve(fileDbOpen).then(db => db && db.close()).catch(() => { }).then(() => {
        try {
            const req = indexedDB.deleteDatabase(FILE_DB);
            req.onsuccess = req.onerror = req.onblocked = restart;
        } catch (e) { restart(); }
    });
    setTimeout(restart, 2000);      // never get stuck here
}

renderers.push(() => { if ($('settingsDialog').open) renderSettings(); });