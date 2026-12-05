// ===== SETTINGS =====
// The ⚙ pop-up in the header. Every change applies at once (no Save button).
//   Sound      sound effects on/off · master volume (every sound) · timer alarm volume (the alarm rings even when effects are off)
//   Effects    all animations & effects on/off (confetti, breaking cards, sliding tabs, growing pop-ups …)
//   Data       download / load a backup · reset everything (asks twice)
// Stored in the state: state.sound (false = off), state.masterVolume (0–1), state.alarmVolume (0–2); both 1 = 100% by default, state.effects (false = off).
// Uses core.js (state, $, KEY, commit, renderers), backup.js (downloadBackup, SNOOZE_KEY), effects.js (wireDialog),
// modal.js (askChoice, askConfirm), sounds.js (sfx, soundOn, masterVolume, alarmVolume), paint.js (PAINT_KEY),
// timer.js (TIMER_KEY) and files.js (FILE_DB, fileDbOpen).

function renderSettings() {
    $('setSound').checked = soundOn();
    $('setEffects').checked = effectsOn();
    showVolume('setMasterVol', masterVolume());
    showVolume('setAlarmVol', alarmVolume());
}
// a volume slider and the % next to it (its <output> is the slider's id + "Out")
function showVolume(id, v) {
    const pct = Math.round(v * 100);
    $(id).value = pct;
    $(id + 'Out').textContent = pct ? pct + '%' : 'Off';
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

// ----- data -----
$('setDownload').addEventListener('click', () => downloadBackup());
$('setLoad').addEventListener('click', () => $('importFile').click());

// Reset: first offer a backup, then ask once more, then wipe and start fresh
$('setReset').addEventListener('click', () => resetEverything($('setReset')));
async function resetEverything(from) {
    const how = await askChoice('Reset everything?', [
        { value: 'backup', icon: '⬇', label: 'Download a backup first', desc: 'Then reset — you can load the file back later' },
        { value: 'reset', icon: '🗑', label: 'Reset without a backup', desc: 'Everything is gone for good' }
    ], { icon: '⚠️', from });
    if (!how) return false;
    if (how === 'backup') downloadBackup();
    const sure = await askConfirm('All tasks, the archive, routines, categories, XP, medals, attached files, the scratchpad, ' +
        "the timer and your settings will be deleted. This can't be undone.",
        { title: 'Really start over?', ok: 'Delete everything', danger: true, from });
    if (!sure) return false;
    wipeAll();
    return true;
}

// delete every MyTasky thing this browser keeps, then start again as on the very first day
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