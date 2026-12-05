// ===== TESTS: TOOLS =====
// Calendar, scratchpad, stopwatch, timer, timer alarms, and two windows sharing one alarm.
// Runs inside tests.js (open the app as index.html?test); the helpers come from there.

testArea(async ({ q, qa, shown, check, fxCheck, eq, sleep, key, dayKey, click, task, until, reset, section, played, freshTimer, alerts, counts, real }) => {
    section('Calendar');
    const today = dayKey(0);
    reset({
        catColors: { Casual: 1, Project: 2, Study: 3, Erasmus: 4, Game: 5, Anime: 6 },
        tasks: [
            { id: 'c1', title: 'Zeta', prio: 3, cat: 'Game', due: today, done: false },
            { id: 'c2', title: 'alpha', prio: 3, cat: 'Study', due: today, done: false },
            { id: 'c3', title: 'Low one', prio: 1, cat: 'Anime', due: today, done: true }
        ]
    });
    click('#calBtn');
    check('calendar opens on this month', q('#calDialog').open && q('#calTitle').textContent === new Date().toLocaleDateString('en-US', { month: 'long', year: 'numeric' }));
    const cell = q(`.cal-day[data-day="${today}"]`);
    check('today is marked', cell.classList.contains('today') && cell.classList.contains('has'));
    eq('tie on priority → alphabetical first wins the color', cell.style.getPropertyValue('--c'), 'var(--cat-3)');
    cell.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
    eq('tooltip lists all, in order', qa('#calTip .tip-title').map(e => e.textContent), ['alpha', 'Zeta', 'Low one']);
    check('done task is struck through', qa('#calTip .tip-item')[2].classList.contains('done'));
    q('#calGrid').dispatchEvent(new MouseEvent('mouseleave'));
    check('tooltip hides — really gone from the screen', !shown(q('#calTip')));
    const title0 = q('#calTitle').textContent;
    click('#calNext'); check('next month', q('#calTitle').textContent !== title0);
    click('#calToday'); eq('Today button', q('#calTitle').textContent, title0);
    click('#calClose');
    fxCheck('closing shrinks back first (still open mid-animation)', q('#calDialog').open);
    await sleep(350);
    check('then closes', !q('#calDialog').open);
    click('#calBtn');
    fxCheck('opening grows from the button (animated)', q('#calDialog').getAnimations().length > 0);
    await sleep(400);
    q('#calDialog').dispatchEvent(new Event('cancel', { cancelable: true }));
    fxCheck('Esc also closes with the animation', q('#calDialog').open);
    await sleep(350);
    check('Esc close finishes', !q('#calDialog').open);
    check('no animation left behind after closing', q('#calDialog').getAnimations({ subtree: true }).length === 0);

    section('Scratchpad');
    reset();
    click('#paintBtn');
    check('scratchpad opens', q('#paintDialog').open);
    check('canvas sized for the screen', q('#paintCanvas').width === 720 * (window.devicePixelRatio || 1));
    check('undo / redo / clear disabled on an empty page', q('#paintUndo').disabled && q('#paintRedo').disabled && q('#paintClear').disabled);
    const cv = q('#paintCanvas');
    const stroke = pts => {
        const r = cv.getBoundingClientRect(), at = ([x, y]) => ({ clientX: r.left + x * r.width / 720, clientY: r.top + y * r.height / 460, pointerId: 1, bubbles: true });
        cv.dispatchEvent(new PointerEvent('pointerdown', at(pts[0])));
        pts.slice(1).forEach(p => cv.dispatchEvent(new PointerEvent('pointermove', at(p))));
        cv.dispatchEvent(new PointerEvent('pointerup', at(pts[pts.length - 1])));
    };
    stroke([[100, 100], [150, 120], [200, 100]]);
    eq('drawing a line stores one pen stroke', padStrokes.map(s => [s.tool, s.color, s.size, s.points.length]), [['pen', 'ink', 3, 3]]);
    check('points are in drawing coordinates', Math.abs(padStrokes[0].points[0][0] - 100) < 1 && Math.abs(padStrokes[0].points[0][1] - 100) < 1, JSON.stringify(padStrokes[0].points[0]));
    // count painted pixels on a copy made for reading (reading the app's own canvas over and over makes
    // Chrome suggest "willReadFrequently", which the app doesn't need: it only draws)
    const readable = (src, w = src.width, h = src.height) => {
        const c = document.createElement('canvas'); c.width = w; c.height = h;
        const cx = c.getContext('2d', { willReadFrequently: true }); cx.drawImage(src, 0, 0); return cx;
    };
    const inked = () => { const d = readable(cv).getImageData(0, 0, cv.width, cv.height).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i]) n++; return n; };
    check('the line is painted on the canvas', inked() > 50, inked());
    click('.p-color[data-color="red"]'); click('.p-size[data-size="12"]');
    stroke([[300, 300]]);
    eq('color + size apply; a tap is a dot', [padStrokes[1].color, padStrokes[1].size, padStrokes[1].points.length], ['red', 12, 1]);
    click('.p-tool[data-tool="eraser"]');
    stroke([[90, 100], [210, 100]]);
    eq('eraser stroke', padStrokes[2].tool, 'eraser');
    click('.p-color[data-color="blue"]');
    eq('picking a color switches back to the pen', [padBrush.tool, padBrush.color], ['pen', 'blue']);
    click('#paintUndo');
    eq('undo removes the last stroke', padStrokes.length, 2);
    click('#paintRedo');
    eq('redo brings it back', padStrokes.length, 3);
    click('#paintClear');
    check('clear empties the page', padStrokes.length === 0 && inked() === 0);
    q('#paintDialog').dispatchEvent(new KeyboardEvent('keydown', { key: 'z', ctrlKey: true, bubbles: true }));
    eq('Ctrl+Z undoes the clear', padStrokes.length, 3);
    q('#paintDialog').dispatchEvent(new KeyboardEvent('keydown', { key: 'e', bubbles: true }));
    eq('E picks the eraser', padBrush.tool, 'eraser');
    let png = null, pngUrl = null; const oc = HTMLAnchorElement.prototype.click;
    HTMLAnchorElement.prototype.click = function () { png = this.download; pngUrl = this.href; };
    let asked = null;
    askChoice = (title, choices) => { asked = choices.map(c => c.value); return Promise.resolve('paper'); };
    click('#paintSave'); await sleep(0);
    eq('⬇ asks: with paper or transparent', asked, ['paper', 'clear']);
    check('save as PNG', /^scratch-\d{4}-\d{2}-\d{2}\.png$/.test(png), png);
    // look at a corner pixel of the saved picture (nothing is drawn there)
    const cornerAlpha = async url => {
        const img = new Image(); img.src = url; await img.decode();
        return readable(img).getImageData(2, 2, 1, 1).data[3];
    };
    eq('...with the paper color behind the drawing', await cornerAlpha(pngUrl), 255);
    askChoice = () => Promise.resolve('clear');
    click('#paintSave'); await sleep(0);
    check('transparent PNG gets its own name', /^scratch-\d{4}-\d{2}-\d{2}-transparent\.png$/.test(png), png);
    eq('...and nothing behind the drawing', await cornerAlpha(pngUrl), 0);
    const strokeAlpha = await (async () => {
        const img = new Image(); img.src = pngUrl; await img.decode();
        const d = readable(img).getImageData(0, 0, img.width, img.height).data; let n = 0;
        for (let i = 3; i < d.length; i += 4) if (d[i] > 200) n++; return n;
    })();
    check('...but the drawing itself is there', strokeAlpha > 50, strokeAlpha);
    askChoice = () => Promise.resolve(null); png = null;
    click('#paintSave'); await sleep(0);
    eq('cancelling the question saves nothing', png, null);
    askChoice = real.choice; HTMLAnchorElement.prototype.click = oc;
    click('#paintClose');
    await sleep(350);
    check('scratchpad closes', !q('#paintDialog').open);
    click('#paintBtn');
    fxCheck('scratchpad grows from its button', q('#paintDialog').getAnimations().length > 0);
    await sleep(400);
    q('#paintDialog').dispatchEvent(new MouseEvent('click', { bubbles: true }));   // click on the backdrop
    await sleep(350);
    check('backdrop click closes it', !q('#paintDialog').open);

    section('Stopwatch');
    reset(); tm = freshTimer(); renderTimer();
    click('#timerBtn'); await sleep(50);
    check('opens from its button on the stopwatch tab', q('#timerDialog').open && shown(q('#swDisplay')) && !shown(q('#cdInputs')));
    eq('starts at zero', q('#swDisplay').textContent, '00:00.00');
    check('Lap and Reset disabled before starting', q('#swLap').disabled && q('#swReset').disabled);
    click('#swStart');
    // the display ticks every frame while you watch, but only once a second in a window that's behind
    // another one, so wait for the first tick instead of a fixed time
    await until(() => q('#swDisplay').textContent !== '00:00.00', 2500);
    check('Start runs it', tm.sw.running && q('#swDisplay').textContent !== '00:00.00' && q('#swStart').textContent === 'Pause', q('#swDisplay').textContent);
    check('header button shows it is running', q('#timerBtn').classList.contains('live'));
    check('window title shows the stopwatch', document.title.startsWith('⏱'));
    click('#swLap'); await sleep(60); click('#swLap');
    eq('laps are listed, newest first', qa('#swLaps li span').map(s => s.textContent), ['Lap 2', 'Lap 1']);
    click('#swStart'); const frozen = q('#swDisplay').textContent; await sleep(120);
    check('Pause freezes the time', q('#swDisplay').textContent === frozen && q('#swStart').textContent === 'Resume' && !q('#timerBtn').classList.contains('live'));
    check('title back to normal when nothing runs', !document.title.startsWith('⏱'));
    q('#timerDialog').dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true }));
    check('Space starts / pauses', tm.sw.running);
    q('#timerDialog').dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true }));
    click('#swReset');
    check('Reset clears time and laps', q('#swDisplay').textContent === '00:00.00' && !qa('#swLaps li').length && q('#swStart').textContent === 'Start');
    click('#swStart'); click('#timerClose'); await sleep(450);
    check('keeps running while the pop-up is closed', !q('#timerDialog').open && tm.sw.running && q('#timerBtn').classList.contains('live'));
    click('#timerBtn'); await until(() => parseFloat(q('#swDisplay').textContent.split(':')[1]) >= 0.4, 2500);
    check('...and shows the time that passed', parseFloat(q('#swDisplay').textContent.split(':')[1]) >= 0.4, q('#swDisplay').textContent);
    click('#swStart'); click('#swReset');
    check('changes are saved', counts.timerSaves > 5);

    section('Timer');
    click('.tmode[data-mode="timer"]');
    check('timer tab shows the time inputs', shown(q('#cdInputs')) && !shown(q('#cdDisplay')) && shown(q('.t-ring')));
    eq('default 5 minutes', [q('#cdH').value, q('#cdM').value, q('#cdS').value], ['00', '05', '00']);
    eq('only three presets: 10 min, 30 min, 1 h', qa('.preset').map(b => b.textContent), ['10 min', '30 min', '1 h']);
    click('.preset[data-min="30"]');
    check('preset sets 30 minutes', tm.cd.duration === 30 * 60000 && q('#cdM').value === '30' && q('.preset.on')?.dataset.min === '30');
    click('.preset[data-min="60"]');
    check('1 h preset', tm.cd.duration === 3600000 && q('#cdH').value === '01' && q('#cdM').value === '00');
    q('#cdH').value = '0'; q('#cdM').value = '0'; q('#cdS').value = '1'; q('#cdInputs').dispatchEvent(new Event('change'));
    eq('typing a custom time (1 s)', tm.cd.duration, 1000);
    click('#cdStart'); await sleep(50);
    check('Start: countdown shows, inputs hide, presets locked', shown(q('#cdDisplay')) && !shown(q('#cdInputs')) && q('.preset').disabled && q('#cdStart').textContent === 'Pause');
    check('title shows the countdown', document.title.startsWith('⏳'));
    alerts.length = 0; counts.alarms = 0;
    click('#timerClose');
    await until(() => counts.alarms > 0 && alerts.length > 0, 3500);      // ~1 s, a bit more in a window that's behind another one
    check('when it ends: alarm sounds', counts.alarms === 1, counts.alarms);
    check('...and a "Time\'s up" message appears', alerts.some(a => a.includes('1-second timer is done')), alerts.join('|'));
    check('...header button shakes', q('#timerBtn').classList.contains('ring'));
    check('finished state: 00:00, Restart, title normal', !tm.cd.running && tm.cd.left === 0 && q('#cdStart').textContent === 'Restart' && !document.title.startsWith('⏳'));
    click('#timerBtn'); await sleep(50);
    click('#cdReset');
    check('Reset brings back the set time', shown(q('#cdInputs')) && q('#cdS').value === '01' && q('#cdStart').textContent === 'Start');
    click('.preset[data-min="10"]'); click('#cdStart'); await sleep(80); click('#cdStart');
    check('Pause keeps the remaining time', !tm.cd.running && tm.cd.left < 600000 && tm.cd.left > 590000 && q('#cdStart').textContent === 'Resume');
    click('#cdReset');
    q('#cdH').value = '0'; q('#cdM').value = '7'; q('#cdS').value = '30'; q('#cdInputs').dispatchEvent(new Event('change'));
    check('any time can be typed by hand (7:30), no preset highlighted', tm.cd.duration === 450000 && !q('.preset.on'));
    // the dial: one turn = 60 min, keep turning for hours, locked while running
    const dial = q('#cdDial');
    const dialEv = (type, min, radius = 0.88) => {
        const r = dial.getBoundingClientRect(), a = min / 60 * 2 * Math.PI, R = r.width / 2 * radius;
        dial.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerId: 7, clientX: r.left + r.width / 2 + R * Math.sin(a), clientY: r.top + r.height / 2 - R * Math.cos(a) }));
    };
    const turn = path => { dialEv('pointerdown', path[0]); path.slice(1).forEach(m => dialEv('pointermove', m)); dialEv('pointerup', path[path.length - 1]); return Math.round(tm.cd.duration / 60000); };
    cdSet(0);
    eq('dragging a quarter turn sets 15 min', turn([0, 5, 10, 15]), 15);
    check('inputs follow the dial', q('#cdM').value === '15');
    eq('turning past the top adds an hour (1h 05)', turn([15, 40, 55, 59, 2, 5]), 65);
    eq('turning back across the top (55 min)', turn([5, 1, 58, 55]), 55);
    eq('can\'t wind below zero', turn([55, 30, 10, 1, 58, 50]), 0);
    eq('grabbing the ring anywhere jumps the knob there (40 min)', turn([40]), 40);
    dialEv('pointerdown', 20, 0.3); dialEv('pointerup', 20, 0.3);
    eq('the center (time inputs) is not part of the dial', Math.round(tm.cd.duration / 60000), 40);
    const knobAngle = () => Math.round(Math.atan2(q('#cdKnob').cx.baseVal.value - 100, 100 - q('#cdKnob').cy.baseVal.value) * 180 / Math.PI);
    eq('knob sits at 40 min = 240°', (knobAngle() + 360) % 360, 240);
    q('#cdKnob').dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true }));
    q('#cdKnob').dispatchEvent(new KeyboardEvent('keydown', { key: 'PageDown', bubbles: true }));
    eq('keyboard on the knob: ↑ +1, Page Down −5', Math.round(tm.cd.duration / 60000), 36);
    click('#cdStart'); tm.cd.endAt = Date.now() + 9.5 * 60000; renderTimer();
    eq('running: knob winds back with the time left (9:30 → 57°)', knobAngle(), 57);
    check('running: dial locked', turn([9.5, 30]) === 36 && q('#cdDial').classList.contains('locked'));
    click('#cdStart');
    q('#cdKnob').dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true }));
    eq('paused at 9:30: ↑ continues from what you see (10:00)', tm.cd.duration, 600000);
    cdSet(80 * 60000);
    eq('80 min: knob at the 20-min mark on its second turn', (knobAngle() + 360) % 360, 120);
    cdSet(60 * 60000);
    check('a whole hour shows a full ring, not an empty one', Math.abs(parseFloat(q('#cdRing').style.strokeDashoffset)) < 0.01);
    const layers = () => [q('#cdBase').style.display === 'none' ? null : `var(--lap-${q('#cdBase').dataset.lap})`, `var(--lap-${q('#cdRing').dataset.lap})`];
    eq('1 h: one full ring in the normal orange', layers(), [null, 'var(--lap-1)']);
    cdSet(80 * 60000);
    eq('1 h 20: full first hour + the extra 20 min in a lighter orange', layers(), ['var(--lap-1)', 'var(--lap-2)']);
    check('arcs use a soft gradient of their shade', q('#cdRing').style.stroke.includes('lapGrad2') && q('#cdBase').style.stroke.includes('lapGrad1') && q('#lapGrad5'));
    check('arcs glow softly', getComputedStyle(q('#cdRing')).filter.includes('drop-shadow'));
    cdSet(165 * 60000);
    eq('2 h 45: each extra hour one shade lighter', layers(), ['var(--lap-2)', 'var(--lap-3)']);
    cdSet(9 * 3600000);
    eq('longest timer is 5 h (typing more is capped)', [tm.cd.duration, q('#cdH').value, layers()[1]], [5 * 3600000, '05', 'var(--lap-5)']);
    cdSet(290 * 60000);
    eq('turning past 5 h stops at 5 h', turn([50, 55, 59, 3, 20]), 300);
    eq('...and turning back works from there', turn([0, 58, 50]), 290);
    q('#cdKnob').dispatchEvent(new KeyboardEvent('keydown', { key: 'PageUp', bubbles: true }));
    q('#cdKnob').dispatchEvent(new KeyboardEvent('keydown', { key: 'PageUp', bubbles: true }));
    eq('keyboard can\'t go past 5 h either', Math.round(tm.cd.duration / 60000), 300);
    cdSet(90 * 60000); click('#cdStart');
    tm.cd.endAt = Date.now() + 61 * 60000; renderTimer();
    eq('running at 1:01 left: still the lighter second-hour arc', layers(), ['var(--lap-1)', 'var(--lap-2)']);
    tm.cd.endAt = Date.now() + 59 * 60000; renderTimer();
    eq('...below 1 h the extra layer is gone', layers(), [null, 'var(--lap-1)']);
    click('#cdStart'); click('#cdReset');
    section('Timer alarms');
    tm = freshTimer(); tm.mode = 'timer'; renderTimer(); cdSet(45 * 60000);
    check('alarm panel closed until the box is ticked', !shown(q('#cdAlarmPanel')) && !q('#cdAlarmsOn').checked);
    q('#cdAlarmsOn').checked = true; q('#cdAlarmsOn').dispatchEvent(new Event('change'));
    check('ticking "Alarms" opens the panel', shown(q('#cdAlarmPanel')) && tm.cd.alarmsOn);
    eq('the fields start as 00 : 00', [q('#cdAlarmH').value, q('#cdAlarmM').value], ['00', '00']);
    const setAlarm = (h, m) => {
        q('#cdAlarmH').value = String(h); q('#cdAlarmM').value = String(m);
        q('#cdAlarmM').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));   // Enter goes to the field you're in
    };
    setAlarm(0, 30); setAlarm(0, 15); setAlarm(0, 5);
    eq('Enter adds each alarm, kept in the order they ring', tm.cd.alarms.map(x => x / 60000), [30, 15, 5]);
    eq('...and the fields go back to 00 : 00', [q('#cdAlarmH').value, q('#cdAlarmM').value], ['00', '00']);
    setAlarm(1, 10);
    check('an alarm not inside the timer (1 h 10 > 45 min) is refused', !tm.cd.alarms.includes(70 * 60000));
    check('...with a warning under the box', shown(q('#cdAlarmError')) && q('#cdAlarmError').textContent.includes('45 min') && q('#cdAlarmTime').classList.contains('invalid'));
    q('#cdAlarmM').value = '2'; q('#cdAlarmM').dispatchEvent(new Event('input', { bubbles: true }));
    check('changing the digits clears the warning', !shown(q('#cdAlarmError')) && !q('#cdAlarmTime').classList.contains('invalid'));
    setAlarm(0, 45);
    check('exactly the timer length is refused too (it would ring at the start)', !tm.cd.alarms.includes(45 * 60000) && shown(q('#cdAlarmError')));
    setAlarm(0, 0);
    check('00 : 00 asks for a time', q('#cdAlarmError').textContent === 'Set a time first');
    setAlarm(0, 15);
    check('the same alarm twice is refused', tm.cd.alarms.filter(x => x === 900000).length === 1 && q('#cdAlarmError').textContent.includes('already'));
    const press = (el, ...keys) => keys.forEach(k => el.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true })));
    q('#cdAlarmH').focus(); press(q('#cdAlarmH'), '1');
    check('typing the hour (one digit) jumps to the minutes', q('#cdAlarmH').value === '01' && document.activeElement === q('#cdAlarmM'));
    press(q('#cdAlarmM'), '4'); eq('minutes fill from the right: 4 → 04', q('#cdAlarmM').value, '04');
    press(q('#cdAlarmM'), '5'); eq('...then 5 → 45', q('#cdAlarmM').value, '45');
    press(q('#cdAlarmM'), '7'); eq('...a third digit slides in: 57', q('#cdAlarmM').value, '57');
    press(q('#cdAlarmM'), '8'); eq('...and never above 59 (78 → 08)', q('#cdAlarmM').value, '08');
    press(q('#cdAlarmM'), 'ArrowUp', 'ArrowUp'); eq('↑ adds a minute', q('#cdAlarmM').value, '10');
    press(q('#cdAlarmM'), 'Backspace'); eq('Backspace removes the last digit', q('#cdAlarmM').value, '01');
    press(q('#cdAlarmM'), 'x', 'a'); eq('letters do nothing', q('#cdAlarmM').value, '01');
    q('#cdAlarmH').focus(); press(q('#cdAlarmH'), '9'); eq('hours can\'t go over 5', q('#cdAlarmH').value, '05');
    q('#cdAlarmM').focus(); q('#cdAlarmM').dispatchEvent(new FocusEvent('focusin', { bubbles: true }));   // (a background window gets no focus event)
    press(q('#cdAlarmM'), '3'); eq('a freshly focused field starts over (03, not 13)', q('#cdAlarmM').value, '03');
    q('#cdAlarmM').dataset.last = '03'; q('#cdAlarmM').value = '036'; q('#cdAlarmM').dispatchEvent(new Event('input', { bubbles: true }));
    eq('phone keyboards (text input only) work the same way: 03 + 6 → 36', q('#cdAlarmM').value, '36');
    q('#cdAlarmH').value = '0'; q('#cdAlarmM').value = '00';
    check('the panel has just the time fields and Add (+ a warning line only when needed)', !q('#cdAlarmPanel .alarm-chip') && !shown(q('#cdAlarmError')));
    eq('one red notch per alarm', qa('#cdNotches .notch').map(n => +n.dataset.ms / 60000), [30, 15, 5]);
    check('hovering a notch says what it is', q('#cdNotches .notch title').textContent === '⏰ 30 min left — click to remove');
    const notchAngle = ms => { const n = q(`#cdNotches .notch[data-ms="${ms}"] .notch-mark`); return Math.round((Math.atan2(+n.getAttribute('x2') - 100, 100 - +n.getAttribute('y2')) * 180 / Math.PI + 360) % 360); };
    eq('notches sit where the knob will be at that time left (15 min = 90°, 30 min = 180°)', [notchAngle(15 * 60000), notchAngle(30 * 60000)], [90, 180]);
    played.length = 0; alerts.length = 0;
    click('#cdStart'); tm.cd.endAt = Date.now() + 31 * 60000; checkAlarms();
    check('nothing rings before its time', !played.includes('chime'));
    tm.cd.endAt = Date.now() + 30 * 60000 - 100; checkAlarms();
    check('at 30 min left: a short chime + a note', played.filter(x => x === 'chime').length === 1 && q('#toastMsg').textContent === '⏰ 30 min left');
    check('...the 30-min notch disappears (done)', !q('#cdNotches .notch[data-ms="1800000"]') && q('#cdNotches .notch[data-ms="900000"]'));
    checkAlarms();
    eq('it rings only once', played.filter(x => x === 'chime').length, 1);
    tm.cd.endAt = Date.now() + 4 * 60000; checkAlarms();
    eq('skipping past two alarms at once: one alert', played.filter(x => x === 'chime').length, 2);
    click('#cdStart'); click('#cdReset');
    check('Reset lets them all ring again (their notches come back)', tm.cd.fired.length === 0 && qa('#cdNotches .notch').length === 3);
    const dur0 = tm.cd.duration;
    click(q('#cdNotches .notch[data-ms="300000"] .notch-mark'));
    eq('clicking a red notch removes that alarm', tm.cd.alarms.map(x => x / 60000), [30, 15]);
    eq('...without turning the dial', tm.cd.duration, dur0);
    tm.sw.running = true; tm.sw.startedAt = Date.now();             // the stopwatch redraws the pop-up every frame
    const notchBefore = q('#cdNotches .notch[data-ms="900000"]');
    renderTimer(); renderTimer();
    check('while the stopwatch runs, the notches stay put (so they can still be clicked)', notchBefore.isConnected && q('#cdNotches .notch[data-ms="900000"]') === notchBefore);
    click(q('#cdNotches .notch[data-ms="900000"] .notch-mark'));
    eq('...and clicking one still removes it', tm.cd.alarms.map(x => x / 60000), [30]);
    tm.cd.alarms.push(900000); tm.sw = freshTimer().sw; renderTimer();
    cdSet(20 * 60000); click('#cdStart'); played.length = 0;
    q('#cdAlarmH').value = '0'; q('#cdAlarmM').value = '10'; click('#cdAlarmAdd');
    check('alarms can be added while it runs', tm.cd.alarms.includes(600000));
    q('#cdAlarmH').value = '0'; q('#cdAlarmM').value = '25'; click('#cdAlarmAdd');
    check('while running, more than the time left is refused', !tm.cd.alarms.includes(25 * 60000) && q('#cdAlarmError').textContent.includes('left'));
    check('...alarms already behind won\'t ring late; the rest still will', tm.cd.fired.includes(1800000) && !tm.cd.fired.includes(900000) && !tm.cd.fired.includes(600000));
    tm.cd.endAt = Date.now() + 9 * 60000; checkAlarms();
    eq('...and at 9 min left the 15- and 10-min alarms ring (one alert)', played.filter(x => x === 'chime').length, 1);
    click('#cdStart'); click('#cdReset');
    q('#cdAlarmsOn').checked = false; q('#cdAlarmsOn').dispatchEvent(new Event('change'));
    check('unticking hides the panel and the notches (alarms kept for later)', !shown(q('#cdAlarmPanel')) && !qa('#cdNotches .notch').length && tm.cd.alarms.length === 3);
    click('#cdStart'); tm.cd.endAt = Date.now() + 9 * 60000; played.length = 0; checkAlarms();
    check('...and they don\'t ring while off', !played.includes('chime'));
    click('#cdStart'); click('#cdReset');

    // several alarms on the same spot of the dial (a 3-hour timer)
    q('#cdAlarmsOn').checked = true; q('#cdAlarmsOn').dispatchEvent(new Event('change'));
    tm.cd.alarms = []; cdSet(3 * 3600000);
    [[2, 20], [1, 20], [0, 20], [0, 50]].forEach(([h, m]) => setAlarm(h, m));
    const spotOf = ms => q(`#cdNotches .notch[data-ms="${ms}"]`);
    check('same spot: the first to ring is the notch', spotOf(140 * 60000) && !spotOf(140 * 60000).classList.contains('notch-dot'));
    check('...every other one is a red dot on it', spotOf(80 * 60000)?.classList.contains('notch-dot') && spotOf(20 * 60000)?.classList.contains('notch-dot'));
    eq('...stacked outward, one per alarm', qa('#cdNotches .notch-dot').length, 2);
    const dotR = ms => Math.hypot(+spotOf(ms).querySelector('.notch-mark').getAttribute('cx') - 100, +spotOf(ms).querySelector('.notch-mark').getAttribute('cy') - 100);
    check('...in the order they ring (later ones further out)', dotR(80 * 60000) < dotR(20 * 60000) && dotR(80 * 60000) > 100);
    check('a lone alarm elsewhere is just a notch', spotOf(50 * 60000) && !spotOf(50 * 60000).classList.contains('notch-dot'));
    check('hovering a dot says which alarm it is', spotOf(20 * 60000).querySelector('title').textContent === '⏰ 20 min left — click to remove');
    click(spotOf(20 * 60000).querySelector('.notch-mark'));
    check('clicking a dot removes just that alarm', !tm.cd.alarms.includes(20 * 60000) && tm.cd.alarms.includes(80 * 60000) && qa('#cdNotches .notch-dot').length === 1);
    played.length = 0; click('#cdStart');
    tm.cd.endAt = Date.now() + 140 * 60000 - 100; checkAlarms();
    check('when the notch\'s alarm rings, the next one takes over the notch', played.includes('chime') && spotOf(80 * 60000) && !spotOf(80 * 60000).classList.contains('notch-dot') && !qa('#cdNotches .notch-dot').length);
    tm.cd.endAt = Date.now() + 80 * 60000 - 100; checkAlarms();
    check('...and when the last one there rings, the spot is empty', !qa('#cdNotches .notch').filter(n => [140, 80, 20].includes(+n.dataset.ms / 60000)).length && spotOf(50 * 60000));
    click('#cdStart'); click('#cdReset');
    tm = { mode: 'timer', sw: freshTimer().sw, cd: { running: false, endAt: 0, duration: 600000, left: 600000 } }; renderTimer();
    check('timer data from before alarms existed still works', Array.isArray(tm.cd.alarms) && shown(q('.t-ring')));

    click('#cdReset'); click('.tmode[data-mode="stopwatch"]');
    click('#timerClose'); await sleep(350);

    section('Two windows, one alarm');
    const tmBefore = JSON.parse(JSON.stringify(tm));
    tm.cd.running = true; tm.cd.endAt = Date.now() - 100; tm.cd.by = THIS_WINDOW;
    check('the window that started the timer rings right on time', timeIsUp());
    tm.cd.by = 'another-window';
    check('any other window waits a moment (so it hears the first one rang)', !timeIsUp());
    tm.cd.endAt = Date.now() - OTHER_WAIT - 10;
    check('...but still rings if the first window is gone', timeIsUp());
    const ringId = 'end:test-' + Date.now();
    check('only one ring per timer end: the first window claims it…', claimRing(ringId));
    check('…and the second one stays quiet', !claimRing(ringId));
    tm = tmBefore; saveTimer(); renderTimer();
});