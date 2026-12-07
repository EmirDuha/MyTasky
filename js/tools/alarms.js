// ===== TIMER ALARMS =====
// Extra short alerts at chosen times LEFT (e.g. 0:20 = "20 minutes to go"), shown as red notches on the
// dial — the knob reaching a notch is when it rings. Alarms that land on the same spot (long timers)
// show as red dots stacked on that notch; click one to remove it.
// Set them in the hh : mm fields, which type like a digital clock.
// Uses timer.js (tm, changed, cdLeft, claimRing, ringWait, pad2), dial.js (dialFraction), sounds.js (sfx, alarmVolume).
// Texts go through i18n.js (T).

// ----- alarms (times left) -----
// "30 min" / "1 h 10 min" — easier to read than a clock for an alarm label
function fmtLeft(ms) {
    const m = Math.round(ms / 60000), h = Math.floor(m / 60);
    return h ? (m % 60 ? T('{h} h {m} min', { h, m: m % 60 }) : T('{h} h', { h })) : T('{m} min', { m });
}
function addAlarms(list) {
    tm.cd.alarms = [...new Set([...tm.cd.alarms, ...list])].sort((a, b) => b - a);   // in the order they ring
    if (tm.cd.running) markPassedAlarms();
    changed();
}
function removeAlarm(ms) { tm.cd.alarms = tm.cd.alarms.filter(a => a !== ms); tm.cd.fired = tm.cd.fired.filter(a => a !== ms); changed(); }
// alarms at or above the time left can't ring any more in this run: count them as done (silently)
function markPassedAlarms() { const left = cdLeft(); tm.cd.alarms.forEach(a => { if (a >= left && !tm.cd.fired.includes(a)) tm.cd.fired.push(a); }); }
function checkAlarms() {
    if (!tm.cd.running || !tm.cd.alarmsOn) return;
    const left = cdLeft() + ringWait();
    const due = tm.cd.alarms.filter(a => left <= a && !tm.cd.fired.includes(a));
    if (!due.length) return;
    tm.cd.fired.push(...due);
    if (!claimRing(`alarm:${tm.cd.endAt}:${Math.min(...due)}`)) return changed();   // another window rang it
    sfx('chime', { always: true, volume: alarmVolume() });   // like the main alarm, rings even when sound effects are off
    toast('⏰ ' + T('{time} left', { time: fmtLeft(Math.min(...due)) }), false);
    $('timerBtn').classList.add('ring'); setTimeout(() => $('timerBtn').classList.remove('ring'), 2000);
    changed();
}
function renderAlarms() {
    $('cdAlarmsOn').checked = tm.cd.alarmsOn;
    $('cdAlarmPanel').hidden = !tm.cd.alarmsOn;
    if (!tm.cd.alarmsOn) { setHTML($('cdNotches'), ''); return; }
    // alarms still to ring, grouped by where they land on the dial (a long timer can put
    // e.g. "1 h 20 left" and "20 min left" on the same spot). Per spot: the first to ring is
    // the notch; every other one is a red dot stacked outward. Ones that rang disappear.
    const spots = new Map();
    tm.cd.alarms.filter(a => a < tm.cd.duration && !tm.cd.fired.includes(a)).forEach(a => {
        const spot = Math.round(dialFraction(a) * 60) % 60;
        spots.set(spot, [...(spots.get(spot) || []), a]);
    });
    setHTML($('cdNotches'), [...spots.values()].map(group => {
        group.sort((a, b) => b - a);                                    // in the order they ring
        const ang = dialFraction(group[0]) * 2 * Math.PI;
        const x = r => (100 + r * Math.sin(ang)).toFixed(2), y = r => (100 - r * Math.cos(ang)).toFixed(2);
        const tip = a => `<title>⏰ ${T('{time} left — click to remove', { time: fmtLeft(a) })}</title>`;
        return `<g class="notch" data-ms="${group[0]}">${tip(group[0])}
            <line class="notch-hit" x1="${x(76)}" y1="${y(76)}" x2="${x(100)}" y2="${y(100)}"></line>
            <line class="notch-mark" x1="${x(78)}" y1="${y(78)}" x2="${x(98)}" y2="${y(98)}"></line></g>` +
            group.slice(1).map((a, k) => {
                const r = 107 + k * 9;
                return `<g class="notch notch-dot" data-ms="${a}">${tip(a)}
                  <circle class="notch-hit" cx="${x(r)}" cy="${y(r)}" r="6"></circle>
                  <circle class="notch-mark" cx="${x(r)}" cy="${y(r)}" r="3.7"></circle></g>`;
            }).join('');
    }).join(''));
}

// alarm panel: tick the box to open it, set hh : mm + Enter; click a red notch on the dial to remove one
$('cdAlarmsOn').addEventListener('change', e => {
    tm.cd.alarmsOn = e.target.checked; changed();
    if (tm.cd.alarmsOn) $('cdAlarmH').focus();
});
// the alarm fields read "hh : mm" time left; it has to fit inside the timer, or it can't ring
function alarmFieldsMs() { return ((parseInt($('cdAlarmH').value, 10) || 0) * 60 + (parseInt($('cdAlarmM').value, 10) || 0)) * 60000; }
function alarmProblem(ms) {
    const limit = tm.cd.running ? cdLeft() : tm.cd.duration;
    if (ms <= 0) return T('Set a time first');
    if (ms >= limit) return T(tm.cd.running ? "That's not inside the timer ({time} left) — pick less" : "That's not inside the timer ({time}) — pick less", { time: fmtLeft(limit) });
    if (tm.cd.alarms.includes(ms)) return T('That alarm is already set');
    return '';
}
function submitAlarmInput() {
    const ms = alarmFieldsMs(), problem = alarmProblem(ms), box = $('cdAlarmTime');
    $('cdAlarmError').textContent = problem;
    $('cdAlarmError').hidden = !problem;
    box.classList.remove('invalid'); void box.offsetWidth;            // restart the little shake
    box.classList.toggle('invalid', !!problem);
    if (problem) return sfx('error');
    addAlarms([ms]);
    ['cdAlarmH', 'cdAlarmM'].forEach(id => { $(id).value = '00'; $(id).dataset.last = '00'; });
    $('cdAlarmH').focus();
}
$('cdAlarmAdd').addEventListener('click', submitAlarmInput);
// the hh : mm fields work like a digital clock, wherever the cursor is:
//   hours: one digit (0–5), then it moves on to the minutes
//   minutes: digits slide in from the right — 4 → 04, then 5 → 45
//   ↑ / ↓ change by one, Backspace removes the last digit, Enter adds the alarm
const alarmFields = $('cdAlarmTime');
function clearAlarmWarning() { alarmFields.classList.remove('invalid'); $('cdAlarmError').hidden = true; }
function alarmDigit(field, d) {
    if (field.id === 'cdAlarmH') {
        field.value = pad2(Math.min(5, d));
        $('cdAlarmM').dataset.fresh = '1';         // (set here too: no focus event comes while the window is in the background)
        $('cdAlarmM').focus();
    }
    else {
        const next = (field.dataset.fresh ? 0 : +field.value % 10) * 10 + d;
        field.value = pad2(next > 59 ? d : next);
        delete field.dataset.fresh;
    }
    clearAlarmWarning();
}
alarmFields.addEventListener('focusin', e => { if (e.target.matches('.a-in')) { e.target.dataset.fresh = '1'; e.target.select(); } });
alarmFields.addEventListener('keydown', e => {
    const f = e.target; if (!f.matches('.a-in')) return;
    const max = f.id === 'cdAlarmH' ? 5 : 59;
    if (/^\d$/.test(e.key)) { e.preventDefault(); alarmDigit(f, +e.key); }
    else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
        e.preventDefault();
        f.value = pad2(Math.max(0, Math.min(max, (+f.value || 0) + (e.key === 'ArrowUp' ? 1 : -1))));
        delete f.dataset.fresh; clearAlarmWarning();
    }
    else if (e.key === 'Backspace') { e.preventDefault(); f.value = pad2(Math.floor((+f.value || 0) / 10)); delete f.dataset.fresh; clearAlarmWarning(); }
    else if (e.key === 'Enter') { e.preventDefault(); submitAlarmInput(); }
    else if (e.key.length === 1) e.preventDefault();                       // letters etc. do nothing
});
// phones' on-screen keyboards may skip the key events: take the digit typed from the text instead
alarmFields.addEventListener('input', e => {
    const f = e.target, d = (f.value.match(/\d(?=\D*$)/) || [])[0];
    f.value = f.dataset.last || '00';
    if (d !== undefined) alarmDigit(f, +d);
});
alarmFields.addEventListener('focusout', e => { if (e.target.matches('.a-in')) e.target.dataset.last = e.target.value; });
alarmFields.addEventListener('keyup', e => { if (e.target.matches('.a-in')) e.target.dataset.last = e.target.value; });
$('cdNotches').addEventListener('click', e => { const n = e.target.closest('.notch'); if (n) { removeAlarm(+n.dataset.ms); sfx('undo'); } });