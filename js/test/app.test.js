// ===== TESTS: APP =====
// Theme & keys, sounds, backup, data safety, the in-app dialogs, celebration, sliding tabs,
// icons, settings, a new day, English everywhere, and "hidden means hidden".
// Runs inside tests.js (open the app as index.html?test); the helpers come from there.

testArea(async ({ q, qa, shown, check, fxCheck, eq, sleep, key, dayKey, click, view, titles, card, task, typeInto, pick, until, key_, addTask, reset, section, played, lastSound, nativeCalls, alerts, counts, real }) => {
    section('Theme & keys');
    reset();
    click('#themeBtn');
    check('dark mode on', document.body.classList.contains('dark') && state.dark && q('#themeBtn').textContent === '☀️');
    click('#themeBtn');
    check('dark mode off', !document.body.classList.contains('dark') && q('#themeBtn').textContent === '🌙');
    key_('/'); check('/ focuses search', document.activeElement === q('#search'));
    document.activeElement.blur(); key_('n'); check('n focuses new task', document.activeElement === q('#newTitle'));
    document.activeElement.blur(); view('archive'); key_('/'); check('/ focuses archive search', document.activeElement === q('#archiveSearch'));
    document.activeElement.blur(); view('routines'); key_('/'); check('/ on a view without search does nothing', document.activeElement === document.body);

    section('Sounds');
    reset(); played.length = 0;
    addTask('One'); addTask('Two');
    eq('adding a task: pop', lastSound(), 'pop');
    click(card('One').querySelector('[data-a=toggle]'));
    eq('finishing a task: done', lastSound(), 'done');
    click(card('Two').querySelector('[data-a=toggle]'));
    eq('finishing the last open task: cheer', lastSound(), 'cheer');
    click(card('Two').querySelector('[data-a=toggle]'));
    eq('un-ticking: undo', lastSound(), 'undo');
    click(card('Two').querySelector('.chev'));
    q('.sub-add input').value = 'a'; q('.sub-add').requestSubmit(); q('.sub-add input').value = 'b'; q('.sub-add').requestSubmit();
    click(qa('li.sub')[0].querySelector('[data-a=subtoggle]'));
    eq('ticking a subtask: tick', lastSound(), 'tick');
    click(qa('li.sub')[1].querySelector('[data-a=subtoggle]'));
    eq('ticking the last subtask finishes the task (and everything): cheer', lastSound(), 'cheer');
    click(card('One').querySelector('[data-a=del]'));
    eq('deleting: crack', lastSound(), 'crack');
    await sleep(700); click('#undoBtn');
    eq('undo: restore', lastSound(), 'restore');
    click('#archiveDone');
    eq('sending to the archive: whoosh', lastSound(), 'whoosh');
    view('archive'); click(qa('#archiveList [data-a=restore]')[0]);
    eq('restoring from the archive: restore', lastSound(), 'restore');
    reset({ routines: [{ id: 'sr', title: 'R', created: dayKey(-3), done: {} }] }); view('routines');
    click(q(`li.routine .r-dot.open`));
    eq('ticking a routine: ding', lastSound(), 'ding');
    // the sounds added for newer features
    const heard = fn => { played.length = 0; fn(); return [...played]; };
    reset(); played.length = 0;
    view('routines');
    eq('adding a routine: create', heard(() => { q('#routineTitle').value = 'Stretch'; q('#routineForm').requestSubmit(); }), ['create']);
    view('tasks');
    eq('switching to another view: tab', heard(() => click('.view-btn[data-view="stats"]')), ['tab']);
    eq('...clicking the view you are on: nothing', heard(() => click('.view-btn[data-view="stats"]')), []);
    eq('stats: the Progress button and back: tab, tab', heard(() => { click('#progressBtn'); click('#statScope [data-scope="active"]'); }), ['tab', 'tab']);
    view('tasks');
    eq('priority tabs: tab (and nothing for the one already on)', heard(() => { click('.tab[data-f="3"]'); click('.tab[data-f="3"]'); click('.tab[data-f="all"]'); }), ['tab', 'tab']);
    eq('theme: night, then day', heard(() => { click('#themeBtn'); click('#themeBtn'); }), ['night', 'day']);
    addTask('S1'); addTask('S2');
    click(card('S1').querySelector('.chev'));
    eq('adding a subtask: blip', heard(() => { q('.sub-add input').value = 'x'; q('.sub-add').requestSubmit(); }), ['blip']);
    eq('removing a subtask: trash', heard(() => click(q('li.sub [data-a=subdel]'))), ['trash']);
    eq('select mode: select, pick, unpick, pick all, deselect', heard(() => {
        click('#selectBtn'); click(card('S1')); click(card('S1')); click('#bulkAll'); click('#selectBtn');
    }), ['select', 'pick', 'unpick', 'pick', 'deselect']);
    click('#selectBtn'); click(card('S1'));
    askChoice = () => Promise.resolve('2');
    played.length = 0; click('#bulkBar [data-b="prio"]'); await sleep(0);
    eq('bulk change: stamp', [...played], ['stamp']);
    askChoice = real.choice; key_('Escape');
    eq('opening and closing a pop-up: open, close', heard(() => { click('#calBtn'); click('#calClose'); }), ['open', 'close']);
    await sleep(400);
    // (the test run swaps askConfirm / showNotice for stand-ins, so open the real box directly)
    played.length = 0; openModal({ title: 'Gone?', cancel: 'Cancel', danger: true }, false); answerModal(false);
    eq('a delete question: warn', [...played], ['warn']);
    played.length = 0; openModal({ title: 'Heads up', text: 'Oops' }, undefined); answerModal(undefined);
    eq('a notice that something went wrong: error', [...played], ['error']);
    played.length = 0; openModal({ title: 'Pick', choices: [{ value: 'a', label: 'A' }], cancel: 'Cancel' }, null); answerModal(null);
    eq('a menu: open', [...played], ['open']);
    await sleep(400);
    played.length = 0; openCats(); typeInto('#catName', 'Casual'); q('#catForm').requestSubmit();
    eq('a category that already exists: open, error', [...played], ['open', 'error']);
    played.length = 0; typeInto('#catName', 'all'); q('#catForm').requestSubmit();
    check('"All" can\'t be a category (it\'s the show-everything chip)', !('all' in state.catColors) && q('#catName').validationMessage.includes('reserved'));
    typeInto('#catName', 'casual'); q('#catForm').requestSubmit();
    check('...and names are compared ignoring capitals ("casual" = Casual)', !('casual' in state.catColors));
    played.length = 0; typeInto('#catName', 'Hobby'); q('#catForm').requestSubmit();
    eq('a new category: create (then the dialog closes)', [...played], ['create', 'close']);
    reset({ tasks: [{ id: 'lv', title: 'Level me', done: false, prio: 0, cat: 'Casual', due: '' }] });
    state.bank.xp = 250; commit(); played.length = 0;
    click(card('Level me').querySelector('[data-a=toggle]'));
    await sleep(450);
    check('reaching a new level: the fanfare plays after the tick', played.includes('levelup') && played.indexOf('levelup') > played.indexOf('cheer'), played.join());
    await sleep(1000);
    check('...and the medal clink after the fanfare', played.includes('medal') && played.indexOf('medal') > played.indexOf('levelup'), played.join());
    check('finishing everything throws confetti with its cheer', played.includes('confetti'));
    // the recipes themselves: rendered offline, each must be audible and must not clip
    // (started at 0.05 + 0.1, which isn't exactly 0.15: that rounding slip used to let a loud click through)
    for (const name of Object.keys(SOUNDS)) {
        const c = new OfflineAudioContext(1, 44100 * 1.4, 44100);
        SOUNDS[name](c, c.destination, 0.05 + 0.1);
        const data = (await c.startRendering()).getChannelData(0);
        let peak = 0; for (const v of data) peak = Math.max(peak, Math.abs(v));
        check(`"${name}" is audible and doesn't clip`, peak > 0.02 && peak < 0.5, peak.toFixed(3));
    }
    // switching sounds off in ⚙ Settings
    click('#settingsBtn'); click('#setSound');
    check('Settings → Sound effects off (and it is saved with your data)', state.sound === false && !soundOn() && !q('#setSound').checked);
    let realPlays = 0; const realRecipe = SOUNDS.done, realAlarmRecipe = SOUNDS.alarm;
    SOUNDS.done = () => { realPlays++; }; SOUNDS.alarm = () => { realPlays += 100; };
    real.sfx('done');
    eq('when off, effects stay silent', realPlays, 0);
    real.sfx('alarm', { always: true });
    eq('...but the timer alarm still rings', realPlays, 100);
    click('#setSound');
    check('...and the switch turns them back on', soundOn() && q('#setSound').checked);
    click('#settingsClose'); await sleep(350);
    SOUNDS.done = realRecipe; SOUNDS.alarm = realAlarmRecipe;

    section('Backup');
    reset(); addTask('Backed up');
    let blob = null, fileName = null;
    const origURL = URL.createObjectURL, origClick = HTMLAnchorElement.prototype.click;
    URL.createObjectURL = b => { blob = b; return 'blob:test'; };
    HTMLAnchorElement.prototype.click = function () { fileName = this.download; };
    click('#setDownload'); await sleep(0);
    URL.createObjectURL = origURL; HTMLAnchorElement.prototype.click = origClick;
    check('download file name', /^clementask-\d{4}-\d{2}-\d{2}\.json$/.test(fileName), fileName);
    eq('backup holds the whole state + the scratchpad', JSON.parse(await blob.text()), JSON.parse(JSON.stringify({ ...state, scratchpad: padStrokes })));
    check('remembers when you last backed up', Date.now() - state.lastBackup < 5000);
    const dt = new DataTransfer();
    dt.items.add(new File([JSON.stringify({ dark: false, tasks: [{ id: 'i', title: 'Imported', done: false, prio: 0, cat: 'Casual', due: '' }] })], 'b.json'));
    q('#importFile').files = dt.files;
    q('#importFile').dispatchEvent(new Event('change'));
    await sleep(100);
    eq('import replaces the list', titles(), ['Imported']);

    section('Data safety');
    // a pretend browser storage, so this group can test real saving without touching your data
    const fake = new Map(); let full = false;
    const realGet = Storage.prototype.getItem, realSet = Storage.prototype.setItem;
    Storage.prototype.getItem = function (k) { return fake.has(k) ? fake.get(k) : null; };
    Storage.prototype.setItem = function (k, v) { if (full) throw new DOMException('full', 'QuotaExceededError'); fake.set(k, String(v)); };
    const storedState = () => JSON.parse(fake.get(KEY) || 'null');
    try {
        save = real.save;
        reset(); addTask('Saved one');
        check('saving writes with a revision number', storedState()?.tasks.some(t => t.title === 'Saved one') && storedState().rev > 0);
        alerts.length = 0; full = true;
        addTask('While full');
        check('storage full: red warning bar appears', shown(q('#saveBar')) && q('#saveBar').classList.contains('danger') && q('#saveBarText').textContent.includes("aren't being saved"));
        check('...and a message explains it once', alerts.length === 1 && alerts[0].includes("can't be saved"));
        check('...the change is still on screen (kept in memory)', titles().includes('While full'));
        addTask('Still full');
        eq('...no repeated pop-ups while it stays full', alerts.length, 1);
        full = false; addTask('Space again');
        check('space again: bar goes away and everything is saved', !shown(q('#saveBar')) && ['While full', 'Still full', 'Space again'].every(x => storedState().tasks.some(t => t.title === x)));

        // another window saves something
        const other = storedState(); other.rev += 1; other.tasks.unshift({ id: 'o1', title: 'From other window', done: false, prio: 0, cat: 'Casual', due: '' });
        fake.set(KEY, JSON.stringify(other));
        window.dispatchEvent(new StorageEvent('storage', { key: KEY, newValue: fake.get(KEY) }));
        check('a change in another window shows up here at once', titles().includes('From other window') && q('#toastMsg').textContent === 'Updated from another window');
        addTask('After sync');
        check('...and saving afterwards keeps both', ['From other window', 'After sync'].every(x => storedState().tasks.some(t => t.title === x)));

        // safety net: this window missed an update (no event) and then tries to save
        const sneaky = storedState(); sneaky.rev += 5; sneaky.tasks.unshift({ id: 'o2', title: 'Saved elsewhere', done: false, prio: 0, cat: 'Casual', due: '' });
        fake.set(KEY, JSON.stringify(sneaky));
        alerts.length = 0;
        addTask('Stale change');
        check("an out-of-date window doesn't overwrite the other window's data", storedState().tasks.some(t => t.title === 'Saved elsewhere') && !storedState().tasks.some(t => t.title === 'Stale change'));
        check('...it refreshes and tells you your last change was not applied', titles().includes('Saved elsewhere') && alerts.some(a => a.includes('another window') && a.includes('not applied')));

        // backup reminder
        fake.delete('MyTasky.backupSnooze');
        state.lastBackup = Date.now() - 8 * 86400000; commit();
        check('8 days without a backup: gentle reminder', shown(q('#saveBar')) && !q('#saveBar').classList.contains('danger') && q('#saveBarText').textContent.includes('8 days'));
        click('#saveBarLater');
        check('"Later" hides it until tomorrow', !shown(q('#saveBar')) && +fake.get('MyTasky.backupSnooze') > Date.now() + 23 * 3600000);
        fake.delete('MyTasky.backupSnooze');
        delete state.lastBackup; state.backupSince = Date.now() - 10 * 86400000; commit();
        check('never backed up (after a week of use): reminder says so', q('#saveBarText').textContent.includes("haven't made a backup"));
        let dl = null; const oc = HTMLAnchorElement.prototype.click, ou = URL.createObjectURL;
        HTMLAnchorElement.prototype.click = function () { dl = this.download; }; URL.createObjectURL = () => 'blob:x';
        click('#saveBarBackup');
        HTMLAnchorElement.prototype.click = oc; URL.createObjectURL = ou;
        check('the bar\'s button downloads a backup, then the reminder goes away', /^clementask-/.test(dl) && !shown(q('#saveBar')) && storedState().lastBackup > Date.now() - 5000);
        state.lastBackup = Date.now() - 3 * 86400000; commit();
        check('backed up 3 days ago: no reminder', !shown(q('#saveBar')));

        // loading an old backup file must not trip the other-window check
        const before = storedState().rev;
        const bdt = new DataTransfer();
        bdt.items.add(new File([JSON.stringify({ rev: 1, tasks: [{ id: 'b', title: 'From backup', done: false, prio: 0, cat: 'Casual', due: '' }], scratchpad: [{ tool: 'pen', color: 'ink', size: 3, points: [[1, 1]] }] })], 'old.json'));
        q('#importFile').files = bdt.files; q('#importFile').dispatchEvent(new Event('change')); await sleep(100);
        check('loading an old backup saves fine (no false "other window" alarm)', storedState().tasks[0]?.title === 'From backup' && storedState().rev > before);
        check('...and restores its scratchpad', padStrokes.length === 1);

        // scratchpad + timer follow other windows too
        fake.set(PAINT_KEY, JSON.stringify([{ tool: 'pen', color: 'red', size: 6, points: [[5, 5]] }, { tool: 'pen', color: 'red', size: 6, points: [[9, 9]] }]));
        window.dispatchEvent(new StorageEvent('storage', { key: PAINT_KEY, newValue: fake.get(PAINT_KEY) }));
        eq('scratchpad follows another window', padStrokes.length, 2);
        fake.set(TIMER_KEY, JSON.stringify({ ...tm, sw: { running: true, startedAt: Date.now() - 5000, base: 0, laps: [] } }));
        window.dispatchEvent(new StorageEvent('storage', { key: TIMER_KEY, newValue: fake.get(TIMER_KEY) }));
        check('stopwatch started in another window runs here too', tm.sw.running && q('#timerBtn').classList.contains('live'));
        tm.sw.running = false; renderTimer();
    } finally {
        Storage.prototype.getItem = realGet; Storage.prototype.setItem = realSet;
        save = () => {}; storageBroken = false; renderSaveBar();
    }
    padStrokes = []; savePaint = () => {};

    section('In-app dialogs');
    reset(); addTask('Keep me', { cat: 'Study' });
    askConfirm = real.ask; showNotice = real.notice; askChoice = real.choice;
    const dlg = q('#askDialog');
    let answer = askConfirm('This cannot be undone.', { title: 'Delete it?', ok: 'Delete', danger: true, from: q('#settingsBtn') });
    check('confirm opens the themed dialog', dlg.open && q('#askTitle').textContent === 'Delete it?' && q('#askText').textContent === 'This cannot be undone.');
    check('danger style + button texts', dlg.classList.contains('danger') && q('#askOk').textContent === 'Delete' && !q('#askCancel').hidden && q('#askChoices').hidden);
    fxCheck('it grows from its button', dlg.getAnimations().length > 0);
    check('OK has the focus (Enter confirms)', document.activeElement === q('#askOk'));
    click('#askOk'); eq('OK answers yes', await answer, true);
    await sleep(350); check('then it closes', !dlg.open);
    answer = askConfirm('x'); click('#askCancel'); eq('Cancel answers no', await answer, false);
    await sleep(350);
    answer = askConfirm('x'); dlg.dispatchEvent(new Event('cancel', { cancelable: true }));
    eq('Esc answers no', await answer, false);
    await sleep(350);
    answer = askConfirm('x'); dlg.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    eq('clicking outside answers no', await answer, false);
    answer = askConfirm('second question while the first is still closing');
    check('a new question can open right away', dlg.open && q('#askText').textContent.startsWith('second'));
    click('#askOk'); eq('...and gets its own answer', await answer, true);
    await sleep(350);
    answer = showNotice('Only PNG, JPG and PDF.\nnotes.txt', { title: 'Heads up' });
    check('notice has one OK button and keeps line breaks', q('#askCancel').hidden && !q('#askOk').hidden && q('#askText').textContent.includes('\n') && !dlg.classList.contains('danger'));
    click('#askOk'); await answer; await sleep(350);
    answer = askChoice('Backup', [{ value: 'download', icon: '⬇', label: 'Download backup', desc: 'd' }, { value: 'load', icon: '⬆', label: 'Load backup' }]);
    eq('choice shows each option', qa('.ask-choice b').map(b => b.textContent), ['Download backup', 'Load backup']);
    check('choice hides OK, shows Cancel', q('#askOk').hidden && !q('#askCancel').hidden);
    click(qa('.ask-choice')[1]); eq('picking an option returns it', await answer, 'load');
    await sleep(350);
    answer = askChoice('Backup', [{ value: 'a', label: 'A' }]); click('#askCancel');
    eq('Cancel on a choice returns nothing', await answer, null);
    await sleep(350);
    // a real flow end to end: delete a category through the dialog
    pick('#newCat', '__manage');
    click('[data-del="Study"]'); await sleep(50);
    check('deleting a category asks first', dlg.open && q('#askTitle').textContent === 'Delete "Study"?' && 'Study' in state.catColors);
    click('#askCancel'); await sleep(350);
    check('Cancel keeps it', 'Study' in state.catColors && task('Keep me').cat === 'Study');
    click('[data-del="Study"]'); await sleep(50); click('#askOk'); await sleep(350);
    check('Delete removes it', !('Study' in state.catColors) && task('Keep me').cat === 'Casual');
    click('#catClose');
    // one question right after another (e.g. Reset: "backup?" then "really?")
    openModal({ title: 'First', choices: [{ value: 'a', label: 'A' }], cancel: 'Cancel' }, null);
    answerModal('a');
    const second = openModal({ title: 'Second?', cancel: 'Cancel' }, false);
    let secondAnswer = 'none'; second.then(v => secondAnswer = v);
    await sleep(60);
    eq('a question asked right after another isn\'t answered "no" by the first one closing', secondAnswer, 'none');
    answerModal(true); await sleep(0);
    eq('...it gets the real answer', secondAnswer, true);
    await sleep(350);
    // Settings → Reset asks with the in-app boxes too
    click('#settingsBtn'); click('#setReset'); await sleep(50);
    eq('Reset asks in-app first (backup or not)', [dlg.open, qa('.ask-choice b').map(b => b.textContent)], [true, ['Download a backup first', 'Reset without a backup']]);
    click('#askCancel'); await sleep(350); click('#settingsClose'); await sleep(350);
    eq('the browser\'s grey boxes were never used', nativeCalls, []);

    section('Celebration');
    const parties = [], realCelebrate = celebrate;
    celebrate = (from, size) => parties.push(size);
    reset(); addTask('One'); addTask('Two');
    click(card('One').querySelector('[data-a=toggle]'));
    eq('one of two done: just a tiny pop, no party yet', parties, ['tiny']);
    eq('...just the normal ding', lastSound(), 'done');
    click(card('Two').querySelector('[data-a=toggle]'));
    eq('the last task done: big party', parties, ['tiny', 'big']);
    eq('...with the fanfare', lastSound(), 'cheer');
    click(card('Two').querySelector('[data-a=toggle]'));
    eq('un-ticking it: no party', parties, ['tiny', 'big']);
    parties.length = 0;
    reset(); addTask('Today A', { due: dayKey(0) }); addTask('Late B', { due: dayKey(-2) }); addTask('Someday'); addTask('Next week', { due: dayKey(7) });
    click(card('Today A').querySelector('[data-a=toggle]'));
    eq('a today task done while a late one is still open: only the tiny pop', parties, ['tiny']);
    click(card('Someday').querySelector('[data-a=toggle]'));
    eq('finishing an undated task never counts as "today done"', parties, ['tiny', 'tiny']);
    click(card('Late B').querySelector('[data-a=toggle]'));
    eq('the last task due today (or late) done: small party', parties, ['tiny', 'tiny', 'small']);
    eq('...and a toast says so', q('#toastMsg').textContent, "That's everything for today! 🎉");
    reset(); addTask('Parent'); task('Parent').subs = [{ id: 'p1', title: 'a', done: true }, { id: 'p2', title: 'b', done: false }]; task('Parent').open = true; commit();
    click(q('#list li.sub[data-sid="p2"] [data-a=subtoggle]'));
    eq('finishing the last subtask of the last task also celebrates', parties, ['tiny', 'tiny', 'small', 'big']);
    celebrate = realCelebrate;
    reset(); addTask('Pop 1'); addTask('Pop 2');
    const popBefore = qa('.confetti').length;
    q('.progress-card').classList.remove('party');
    click(card('Pop 1').querySelector('[data-a=toggle]'));
    const popped = qa('.confetti').length - popBefore;
    fxCheck('ticking one task off throws a small handful of confetti', popped > 0 && popped <= 20, popped);
    check('...without the big glow', !q('.progress-card').classList.contains('party'));
    await sleep(1200);
    eq('...and it is gone quickly', qa('.confetti').length, 0);
    reset(); addTask('Real one');
    const confettiBefore = qa('.confetti').length;
    click(card('Real one').querySelector('[data-a=toggle]'));
    fxCheck('real confetti is thrown', qa('.confetti').length - confettiBefore >= 60, qa('.confetti').length);
    fxCheck('...from the button that was pressed', (() => { const c = qa('.confetti'); return c.length && getComputedStyle(c[c.length - 1]).position === 'fixed'; })());
    check('the progress card glows', q('.progress-card').classList.contains('party'));
    await sleep(2700);
    eq('confetti cleans itself up', qa('.confetti').length, 0);

    section('Sliding tabs');
    reset();
    const pillOf = sel => q(sel + ' > .tab-slider');
    const sits = (pill, btn) => pill.style.transform.replace(/ /g, '') === `translate(${btn.offsetLeft}px,${btn.offsetTop}px)` && pill.style.width === btn.offsetWidth + 'px';
    check('every tab bar has one sliding highlight', ['#tabs', '#statScope', '#timerTabs', '#views'].every(s => qa(s + ' > .tab-slider').length === 1));
    check('it starts on the selected tab', sits(pillOf('#tabs'), q('#tabs .tab.on')));
    click('.tab[data-f="3"]'); await sleep(0);
    check('picking a priority moves it there', sits(pillOf('#tabs'), q('.tab[data-f="3"]')));
    eq('...and takes on that priority\'s color', pillOf('#tabs').dataset.look, '3');
    check('it slides (has a transition) instead of jumping', getComputedStyle(pillOf('#tabs')).transitionDuration.split(',')[0] !== '0s');
    click('.tab[data-f="0"]'); await sleep(0);
    eq('No Priority gets the plain look', pillOf('#tabs').dataset.look, 'plain');
    check('the selected tab has no box of its own (the pill is the box)', getComputedStyle(q('.tab[data-f="0"]')).backgroundColor === 'rgba(0, 0, 0, 0)');
    click('.tab[data-f="all"]');
    view('archive'); await sleep(0);
    check('the Tasks / Routines / Stats / Archive bar slides too', sits(pillOf('#views'), q('.view-btn[data-view="archive"]')));
    view('stats'); await sleep(50);
    check('a bar that was hidden finds its place when it shows up', sits(pillOf('#statScope'), q('#statScope .on')));
    view('tasks');

    section('Logo');
    const logo = q('header img.logo');
    check('the header shows the orange logo', logo && logo.getAttribute('src') === 'img/logo.svg' && logo.complete && logo.naturalWidth > 0, logo && logo.naturalWidth);
    check('...and the browser tab uses it too', q('link[rel="icon"][href="img/logo.svg"]'));

    section('Routine icon');
    reset(); view('routines');
    const rIco = q('.view-btn[data-view="routines"] img.ico');
    check('the Routines tab shows the orange arrows icon', rIco && rIco.getAttribute('src') === 'img/routine.svg' && !q('.view-btn[data-view="routines"]').textContent.includes('🔁'));
    const eIco = q('#routineGrid .empty img');
    check('...and so does the empty routines page', eIco && eIco.getAttribute('src') === 'img/routine.svg');
    await sleep(100);
    check('the icon file loads', rIco.naturalWidth > 0 && eIco.naturalWidth > 0);
    view('tasks');

    section('Stats icon');
    reset(); view('stats');
    const sIco = q('.view-btn[data-view="stats"] img.ico');
    check('the Stats tab shows the orange chart icon', sIco && sIco.getAttribute('src') === 'img/stats.svg' && !q('.view-btn[data-view="stats"]').textContent.includes('📊'));
    const sEmpty = qa('.chart-empty img').filter(i => i.getAttribute('src') === 'img/stats.svg');
    check('...and so do the empty charts', sEmpty.length > 0 && !q('[data-view="stats"].view').textContent.includes('📊'));
    await sleep(100);
    check('the icon file loads', sIco.naturalWidth > 0 && sEmpty.every(i => i.naturalWidth > 0));
    view('tasks');

    section('Tasks & Archive icons');
    reset();
    const tIco = q('.view-btn[data-view="tasks"] img.ico'), aIco = q('.view-btn[data-view="archive"] img.ico');
    check('the Tasks tab shows the orange tick-box icon', tIco && tIco.getAttribute('src') === 'img/tasks.svg' && !q('.view-btn[data-view="tasks"]').textContent.includes('📋'));
    check('the empty task list keeps its heart', q('#list .empty')?.textContent.includes('🧡'));
    check('the Archive tab shows the orange box icon', aIco && aIco.getAttribute('src') === 'img/archive.svg' && !q('.view-btn[data-view="archive"]').textContent.includes('🗄'));
    view('archive');
    const aEmpty = q('#archiveList .empty img');
    check('...and so does the empty archive', aEmpty && aEmpty.getAttribute('src') === 'img/archive.svg');
    await sleep(100);
    check('the icon files load', tIco.naturalWidth > 0 && aIco.naturalWidth > 0 && aEmpty.naturalWidth > 0);
    view('tasks');

    section('Settings');
    reset();
    check('⚙ in the header opens Settings', (click('#settingsBtn'), q('#settingsDialog').open));
    check('...showing what is set now (both volumes start at 100%)', q('#setSound').checked && q('#setEffects').checked && q('#setAlarmVol').value === '100' && q('#setAlarmVolOut').textContent === '100%'
        && q('#setMasterVol').value === '100' && q('#setMasterVolOut').textContent === '100%');
    const langs = qa('#setLang input[type=radio]');
    eq('language: three round choices, Automatic / English / Türkçe', [...langs].map(r => r.value), ['auto', 'en', 'tr']);
    check('...Automatic is picked (nothing chosen yet) and says what it means here', langs[0].checked && !langs[1].checked && !langs[2].checked && q('#setLangAuto').textContent === LANGS[browserLang()]);
    check('...a gear for Automatic and drawn flags for the languages (emoji flags are just letters on Windows)', qa('#setLang .lang-dot svg').length === 3 && !/\p{Regional_Indicator}/u.test(q('#setLang').textContent));
    check('...each one is a single radio group the keyboard can move through', [...langs].every(r => r.name === 'lang') && q('#setLang').getAttribute('role') === 'radiogroup');
    state.lang = 'tr'; renderSettings();
    check('...a chosen language shows as picked', langs[2].checked && !langs[0].checked);
    delete state.lang; renderSettings();
    // master volume
    typeInto('#setMasterVol', '50'); q('#setMasterVol').dispatchEvent(new Event('change'));
    check('master volume is saved (0–1) and plays a sample', state.masterVolume === 0.5 && masterVolume() === 0.5 && q('#setMasterVolOut').textContent === '50%' && lastSound() === 'done');
    let heardM = null; const realDoneR = SOUNDS.done;
    SOUNDS.done = (c, out) => { heardM = out.gain ? out.gain.value : 1; };
    real.sfx('done');
    check('...every sound plays at that volume', Math.abs(heardM - 0.5) < 0.001, heardM);
    SOUNDS.done = realDoneR;
    typeInto('#setMasterVol', '100'); q('#setMasterVol').dispatchEvent(new Event('change'));
    // timer alarm volume
    typeInto('#setAlarmVol', '40'); q('#setAlarmVol').dispatchEvent(new Event('change'));
    check('alarm volume is saved (0–2, 1 = 100%)', state.alarmVolume === 0.4 && alarmVolume() === 0.4 && q('#setAlarmVolOut').textContent === '40%');
    let heardVol = null; const realAlarmR = SOUNDS.alarm, realChimeR = SOUNDS.chime;
    SOUNDS.alarm = SOUNDS.chime = (c, out) => { heardVol = out.gain ? out.gain.value : 1; };
    sfx = real.sfx;
    real.sfx('alarm', { always: true, volume: alarmVolume() });
    check('the timer alarm plays at that volume', Math.abs(heardVol - 0.4) < 0.001, heardVol);
    state.masterVolume = 0.5; heardVol = null;
    real.sfx('alarm', { always: true, volume: alarmVolume() });
    check('...and the master volume turns it down too (50% of 40%)', Math.abs(heardVol - 0.2) < 0.001, heardVol);
    state.masterVolume = 1;
    heardVol = null; state.sound = false;
    real.sfx('alarm', { always: true, volume: alarmVolume() });
    check('...even with sound effects off', Math.abs(heardVol - 0.4) < 0.001);
    heardVol = null; click('#setAlarmTest');
    check('▶ Test plays it', Math.abs(heardVol - 0.4) < 0.001);
    state.sound = true;
    typeInto('#setAlarmVol', '0'); q('#setAlarmVol').dispatchEvent(new Event('change'));
    heardVol = 'silent'; real.sfx('alarm', { always: true, volume: alarmVolume() });
    check('0 means off', alarmVolume() === 0 && heardVol === 'silent' && q('#setAlarmVolOut').textContent === 'Off');
    typeInto('#setAlarmVol', '150'); q('#setAlarmVol').dispatchEvent(new Event('change'));
    heardVol = null; real.sfx('alarm', { always: true, volume: alarmVolume() });
    check('it goes above 100% too (louder than normal)', state.alarmVolume === 1.5 && Math.abs(heardVol - 1.5) < 0.001 && q('#setAlarmVolOut').textContent === '150%', heardVol);
    check('...and the slider stays there when Settings opens again', (click('#settingsClose'), click('#settingsBtn'), q('#setAlarmVol').value === '150'));
    SOUNDS.alarm = realAlarmR; SOUNDS.chime = realChimeR; sfx = (name) => played.push(name);
    state.alarmVolume = 1;
    // effects
    click('#setEffects');
    check('Effects off: saved, and the whole page stands still', state.effects === false && !effectsOn() && calm() && document.body.classList.contains('no-fx'));
    check('...CSS animations are switched off', getComputedStyle(q('.lvl-badge')).transitionDuration === '0s');
    click('#settingsClose');
    check('...pop-ups close at once (no shrinking)', !q('#settingsDialog').open);
    click('#calBtn');
    check('...and open without growing', q('#calDialog').open && !q('#calDialog').getAnimations().length);
    click('#calClose');
    addTask('Calm one'); addTask('Calm two');
    const confBefore = qa('.confetti').length;
    click(card('Calm one').querySelector('[data-a=toggle]'));
    eq('...no confetti', qa('.confetti').length, confBefore);
    click(card('Calm two').querySelector('[data-a=del]')); await sleep(30);
    check('...a deleted card is simply gone (no breaking)', !task('Calm two') && !qa('.fx-piece').length);
    click('#undoBtn');
    click('#settingsBtn'); click('#setEffects');
    check('Effects back on', effectsOn() && !document.body.classList.contains('no-fx'));
    click('#settingsClose'); await sleep(350);
    // reset everything (wiping is stubbed here, so your real data is safe)
    const realWipe = wipeAll, realDl = downloadBackup; let wiped = 0, backedUp = 0;
    wipeAll = () => { wiped++; }; downloadBackup = () => { backedUp++; };
    const realAC = askConfirm;
    askChoice = () => Promise.resolve(null);
    await resetEverything();
    eq('Reset: cancelling the first question does nothing', [wiped, backedUp], [0, 0]);
    askChoice = () => Promise.resolve('reset'); askConfirm = () => Promise.resolve(false);
    await resetEverything();
    eq('...saying no the second time does nothing', [wiped, backedUp], [0, 0]);
    askConfirm = () => Promise.resolve(true);
    await resetEverything();
    eq('...yes twice wipes everything', [wiped, backedUp], [1, 0]);
    askChoice = () => Promise.resolve('backup');
    await resetEverything();
    eq('..."download a backup first" saves the file before wiping', [wiped, backedUp], [2, 1]);
    wipeAll = realWipe; downloadBackup = realDl; askConfirm = realAC; askChoice = real.choice;
    check('the wipe removes every Clementask key and the files database', /KEY, PAINT_KEY, TIMER_KEY, SNOOZE_KEY/.test(String(realWipe)) && /deleteDatabase\(FILE_DB\)/.test(String(realWipe)));

    section('A new day');
    reset(); addTask('Due tomorrow', { due: dayKey(1) });
    check('before midnight it says Tomorrow', card('Due tomorrow').textContent.includes('Tomorrow'));
    const RealDate = Date, shift = 86400000;
    // pretend a day has passed (Date without arguments = now + 1 day)
    Date = class extends RealDate { constructor(...a) { a.length ? super(...a) : super(RealDate.now() + shift); } static now() { return RealDate.now() + shift; } };
    newDayCheck();
    const afterMidnight = [card('Due tomorrow').textContent.includes('Today'), q('#today').textContent];
    Date = RealDate;
    check('after midnight the list moves on by itself: now it says Today', afterMidnight[0]);
    check('...and the date under the title changes too', afterMidnight[1] !== new Date().toLocaleDateString('en-US', { weekday: 'long', day: 'numeric', month: 'long' }), afterMidnight[1]);
    newDayCheck();

    section('English everywhere');
    eq('the date under the title is in English', q('#today').textContent, new Date().toLocaleDateString('en-US', { weekday: 'long', day: 'numeric', month: 'long' }));
    const turkish = /[çğıöşüÇĞİÖŞÜ]/;
    const words = [...document.querySelectorAll('body *')].filter(el => el.children.length === 0 && el.id !== 'list' && !el.closest('#list, #archiveList, #setLang, [translate="no"]'))   // #setLang: "Automatic (Türkçe)" names this computer's language
        .map(el => el.textContent + ' ' + (el.getAttribute('title') || '') + ' ' + (el.getAttribute('placeholder') || ''));
    eq('no Turkish letters in the interface text', words.filter(w => turkish.test(w)), []);

    section('Türkçe');
    const noTurkish = [...usedTexts].filter(t => TR[t] == null);
    eq('every text the app showed in these tests (and every text in the page) has a Turkish version', noTurkish, []);
    const braces = s => (s.match(/\{\w+\}/g) || []).sort().join();
    eq('...with the same {blanks} to fill in', Object.keys(TR).filter(k => braces(k) !== braces(TR[k])), []);
    check('the Turkish list is not missing the big ones', TR['Add'] === 'Ekle' && TR['Casual'] === 'Günlük' && TR['Project'] === 'Proje' && TR['Study'] === 'Ders');
    LANG = 'tr';
    const trSays = [T('Add'), T('{n} selected', { n: 3 }), Tn(1, '{n} active task', '{n} active tasks'), Tn(5, '{n} active task', '{n} active tasks'), plural(3, 'task'), pctText(50)];
    LANG = 'en';
    eq('in Turkish: words, blanks, counts without a plural ending and %50', trSays, ['Ekle', '3 seçildi', '1 aktif görev', '5 aktif görev', '3 görev', '%50']);
    eq('...and back in English', [T('Add'), plural(3, 'task'), plural(1, 'task'), pctText(50)], ['Add', '3 tasks', '1 task', '50%']);

    section('Installable & offline');
    check('the page links its app manifest', q('link[rel="manifest"]')?.getAttribute('href') === 'manifest.webmanifest');
    check('Settings links the privacy policy', q('#settingsDialog a[href="privacy.html"]'));
    if (location.protocol.startsWith('http')) {        // these need a web address (Live Server / the real site)
        const get = async path => { const r = await fetch(path, { cache: 'no-store' }); return r.ok ? r : null; };
        const man = await (await get('manifest.webmanifest'))?.json();
        check('the manifest names the app and opens it as its own window', man?.name === 'Clementask' && man.start_url === './' && man.display === 'standalone', man);
        const sizes = (man?.icons || []).map(i => i.sizes + ' ' + i.purpose);
        check('...with 192 / 512 icons and a maskable one', ['192x192 any', '512x512 any', '512x512 maskable'].every(x => sizes.includes(x)), sizes);
        const iconsLoad = await Promise.all((man?.icons || []).map(i => get(i.src)));
        check('...and every icon file exists', iconsLoad.length && iconsLoad.every(Boolean));
        const shotsLoad = await Promise.all((man?.screenshots || []).map(s => get(s.src)));
        check('...and its screenshots (wide, for the install window) exist', man?.screenshots?.some(s => s.form_factor === 'wide') && shotsLoad.every(Boolean),
            (man?.screenshots || []).map((s, i) => s.form_factor + ' ' + s.src + (shotsLoad[i] ? '' : ' (file missing)')).join(', ') || 'the manifest lists no screenshots');
        const swText = await (await get('sw.js'))?.text() || '';
        const listed = [...(swText.match(/const FILES = \[([\s\S]*?)\];/)?.[1] || '').matchAll(/'([^']+)'/g)].map(m => m[1]);
        const loaded = [...qa('link[href], script[src], img[src]')].map(el => el.getAttribute('href') || el.getAttribute('src'))
            .filter(u => !/^(https?:|data:|blob:|#)/.test(u) && !u.endsWith('.test.js'));   // the test files are left out on purpose
        const used = [...new Set([...loaded, 'img/tasks.svg', 'img/routine.svg', 'img/stats.svg', 'img/archive.svg', 'privacy.html'])];
        eq('sw.js keeps a copy of every file the app loads (so it opens offline)', used.filter(u => !listed.includes(u)), []);
        const missing = [];
        for (const f of listed) if (!(await get(f))) missing.push(f);
        eq('...and every file it lists exists (or nothing gets kept)', missing, []);
        check('the privacy policy says data stays on the device', /stays on your device/.test(await (await get('privacy.html'))?.text() || ''));
    }

    section('Hidden means hidden');
    reset(); view('stats');
    const leaks = qa('[hidden]').filter(shown).map(el => '#' + (el.id || el.className));
    eq('nothing flagged hidden is still drawn on screen', leaks, []);
    const pending = askConfirm('x');                     // a confirm hides the choice list inside the dialog
    eq('...also inside an open dialog', qa('#askDialog [hidden]').filter(shown).map(el => '#' + el.id), []);
    click('#askCancel'); await pending; await sleep(350);
});