// ===== TESTS =====
// Open the app as  MyTasky.html?test  to run. Your real data is never touched:
// saving is switched off while tests run, and reloading the page brings everything back.
// The tests drive the app through the page (clicks, typing, forms) and only rely on
// these globals: state, save, commit, askConfirm, showNotice, askChoice, addFiles + the file store functions (putFile, getFile, deleteFile,
// allFileIds), the scratchpad (savePaint, padStrokes, padPast, padFuture) and the timer (tm, saveTimer,
// playAlarm, renderTimer).

(() => {
    if (!new URLSearchParams(location.search).has('test')) return;

    // ---------- tiny test harness ----------
    const results = [];
    let group = '';
    const sleep = ms => new Promise(r => setTimeout(r, ms));
    const q = s => document.querySelector(s);
    // really on screen? (an element can be flagged hidden and still be drawn if CSS overrides it)
    const shown = el => !!el && getComputedStyle(el).display !== 'none' && el.getClientRects().length > 0;
    const qa = s => [...document.querySelectorAll(s)];
    const check = (name, ok, detail = '') => results.push({ group, name, ok: !!ok, detail: ok ? '' : String(detail) });
    const eq = (name, got, want) => check(name, JSON.stringify(got) === JSON.stringify(want), `got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`);

    const pad = n => String(n).padStart(2, '0');
    const key = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
    const dayKey = (offset = 0) => { const d = new Date(); d.setDate(d.getDate() + offset); return key(d); };

    const click = sel => {          // SVG shapes (chart slices) have no .click(), so send a real click event
        const el = typeof sel === 'string' ? q(sel) : sel;
        el.click ? el.click() : el.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    };
    const view = v => click(`.view-btn[data-view="${v}"]`);
    const titles = () => qa('#list li.task .title').map(e => e.textContent);
    const card = title => qa('#list li.task').find(li => li.querySelector('.title').textContent === title);
    const task = title => state.tasks.find(t => t.title === title);
    const typeInto = (sel, value) => { const el = q(sel); el.value = value; el.dispatchEvent(new Event('input', { bubbles: true })); };
    const pick = (sel, value) => { const el = q(sel); el.value = value; el.dispatchEvent(new Event('change', { bubbles: true })); };
    const key_ = (k, target = document) => target.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true }));

    function addTask(title, { prio = '0', cat = 'Casual', due = '' } = {}) {
        q('#newPrio').value = prio; pick('#newCat', cat); q('#newDate').value = due;
        q('#newTitle').value = title; q('#addForm').requestSubmit();
    }
    function inlineEdit(el, text, keyName = 'Enter') {
        el.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
        el.textContent = text;
        key_(keyName, el);
        if (keyName === 'Enter') el.blur();
    }
    function drag(fromLi, toLi) {
        const dt = new DataTransfer();
        fromLi.dispatchEvent(new DragEvent('dragstart', { bubbles: true, dataTransfer: dt }));
        toLi.dispatchEvent(new DragEvent('dragover', { bubbles: true, cancelable: true, dataTransfer: dt }));
        toLi.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt }));
        fromLi.dispatchEvent(new DragEvent('dragend', { bubbles: true, dataTransfer: dt }));
    }

    // a clean starting point for every test group
    function reset(extra = {}) {
        state = Object.assign({
            dark: false,
            catColors: { Casual: 1, Project: 2, Study: 3, Erasmus: 4, Game: 5, Anime: 6 },
            tasks: [], archive: [], routines: []
        }, extra);
        commit();
        view('tasks');
        click('.tab[data-f="all"]');
        typeInto('#search', ''); typeInto('#archiveSearch', '');
        const allChip = q('.chip[data-c="All"]'); if (allChip) allChip.click();
        document.activeElement.blur();
        qa('dialog[open]').forEach(d => d.close());
    }

    // ---------- the tests ----------
    async function run() {
        save = () => {};                         // never write to your real storage
        savePaint = () => {};                    // ...including your scratchpad drawings
        let timerSaves = 0; saveTimer = () => { timerSaves++; };   // ...and your stopwatch / timer
        let alarms = 0; playAlarm = () => { alarms++; };
        const freshTimer = () => ({ mode: 'stopwatch', sw: { running: false, startedAt: 0, base: 0, laps: [] }, cd: { running: false, endAt: 0, duration: 300000, left: 300000 } });
        tm = freshTimer(); renderTimer();
        const fileStore = new Map();             // ...and your attached files (kept in memory instead)
        putFile = (id, b) => { fileStore.set(id, b); return Promise.resolve(); };
        getFile = id => Promise.resolve(fileStore.get(id));
        deleteFile = id => { fileStore.delete(id); return Promise.resolve(); };
        allFileIds = () => Promise.resolve([...fileStore.keys()]);
        padStrokes = []; padPast = []; padFuture = [];
        // the app must never fall back to the browser's grey boxes
        const nativeCalls = [];
        window.confirm = m => { nativeCalls.push('confirm: ' + m); return true; };
        window.alert = m => { nativeCalls.push('alert: ' + m); };
        window.prompt = m => { nativeCalls.push('prompt: ' + m); return null; };
        // in-app dialogs: answer "yes" automatically in the feature tests (they get their own tests below)
        const realAsk = askConfirm, realNotice = showNotice, realChoice = askChoice;
        const alerts = [];
        askConfirm = () => Promise.resolve(true);
        showNotice = m => { alerts.push(m); return Promise.resolve(); };

        group = 'Tasks';
        reset();
        addTask('Low', { prio: '1', cat: 'Study' });
        addTask('High', { prio: '3', cat: 'Erasmus', due: dayKey(2) });
        addTask('None');
        addTask('Mid', { prio: '2' });
        eq('list is sorted by priority', titles(), ['High', 'Mid', 'Low', 'None']);
        eq('new task keeps its fields', (({ prio, cat, due, done }) => ({ prio, cat, due, done }))(task('High')), { prio: 3, cat: 'Erasmus', due: dayKey(2), done: false });
        eq('add form is cleared', [q('#newTitle').value, q('#newPrio').value, q('#newDate').value], ['', '0', '']);
        check('card stripe uses the category color', card('High').style.getPropertyValue('--c') === 'var(--cat-4)', card('High').style.getPropertyValue('--c'));
        check('category name is not written on the card', !card('High').textContent.includes('Erasmus'));
        eq('priority tag text and class', [card('High').querySelector('.tag.prio').textContent, card('High').querySelector('.tag.prio').className], ['Emergency', 'tag prio prio-3']);

        click(card('None').querySelector('[data-a=prio]'));
        eq('⚑ cycles priority 0 → 1', task('None').prio, 1);
        click(card('None').querySelector('[data-a=prio]')); click(card('None').querySelector('[data-a=prio]')); click(card('None').querySelector('[data-a=prio]'));
        eq('⚑ cycles back to 0 after 3', task('None').prio, 0);

        addTask('Low2', { prio: '1' });
        eq('same priority: newest first', titles().filter(t => t.startsWith('Low')), ['Low2', 'Low']);
        drag(card('Low2'), card('Low'));
        eq('drag reorders within the same priority', titles().filter(t => t.startsWith('Low')), ['Low', 'Low2']);
        drag(card('Low'), card('High'));
        eq('drag onto another priority does nothing', titles(), ['High', 'Mid', 'Low', 'Low2', 'None']);

        click(card('Mid').querySelector('[data-a=toggle]'));
        check('toggle marks task done', task('Mid').done && card('Mid').classList.contains('done'));
        eq('progress text', q('#progressText').textContent, '1 / 5 completed');
        check('progress bar width', q('#barFill').style.width === '20%', q('#barFill').style.width);
        eq('active count', q('#leftText').textContent, '4 active tasks');

        group = 'Filters & search';
        click('.tab[data-f="1"]');
        eq('priority tab shows only that priority', titles(), ['Low', 'Low2']);
        click('.tab[data-f="0"]');
        eq('NP tab shows tasks without priority', titles(), ['None']);
        click('.tab[data-f="3"]');
        addTask('Another low', { prio: '1' });
        eq('adding another priority switches to All', q('.tab.on').dataset.f, 'all');
        click('.tab[data-f="2"]'); addTask('Mid2', { prio: '2' });
        eq('adding the same priority stays on the tab', q('.tab.on').dataset.f, '2');
        click('.tab[data-f="all"]');
        check('category chips appear', qa('.chip').length >= 3, qa('.chip').length);
        click('.chip[data-c="Study"]');
        eq('category chip filters', titles(), ['Low']);
        click('.chip[data-c="All"]');
        typeInto('#search', 'mid');
        eq('search by title', titles(), ['Mid2', 'Mid']);
        typeInto('#search', '');
        typeInto('#search', 'zzz');
        check('empty search message', q('#list .empty')?.textContent.includes('No tasks match your search.'));
        typeInto('#search', '');

        group = 'Late tasks first';
        reset();
        addTask('Emergency, not late', { prio: '3', due: dayKey(1) });
        addTask('NP, 1 day late', { due: dayKey(-1) });
        addTask('Whatever, 5 days late', { prio: '1', due: dayKey(-5) });
        addTask('Emergency, 5 days late', { prio: '3', due: dayKey(-5) });
        addTask('Important, 2 days late', { prio: '2', due: dayKey(-2) });
        addTask('Important, due today', { prio: '2', due: dayKey(0) });
        addTask('Emergency, no date', { prio: '3' });
        addTask('Done, 9 days late', { prio: '1', due: dayKey(-9) });
        click(card('Done, 9 days late').querySelector('[data-a=toggle]'));
        eq('late before not late, more late first, then priority', titles(), [
            'Emergency, 5 days late', 'Whatever, 5 days late',   // 5 days late: priority decides
            'Important, 2 days late', 'NP, 1 day late',          // fewer days late
            'Emergency, no date', 'Emergency, not late',         // not late: priority only (newest first on ties)
            'Important, due today',                              // due today is not late yet
            'Done, 9 days late'                                  // finished tasks are not late
        ]);
        drag(card('NP, 1 day late'), card('Emergency, not late'));
        eq('drag between a late and a not-late task does nothing', titles()[3], 'NP, 1 day late');
        drag(card('Emergency, not late'), card('Emergency, no date'));
        eq('drag works between tasks of the same rank', titles().slice(4, 6), ['Emergency, not late', 'Emergency, no date']);

        group = 'Due dates';
        reset();
        [['T0', 0], ['T1', 1], ['Tm1', -1], ['Tm3', -3], ['T3', 3], ['T20', 20]].forEach(([t, o]) => addTask(t, { due: dayKey(o) }));
        const dueTag = t => [...card(t).querySelectorAll('.tag')].find(x => x.textContent.startsWith('📅'));
        eq('today', [dueTag('T0').textContent, dueTag('T0').className], ['📅 Today', 'tag today']);
        eq('tomorrow', dueTag('T1').textContent, '📅 Tomorrow');
        eq('yesterday is late', [dueTag('Tm1').textContent, dueTag('Tm1').className], ['📅 Yesterday', 'tag late']);
        eq('3 days late', dueTag('Tm3').textContent, '📅 3 days late');
        const d3 = new Date(); d3.setDate(d3.getDate() + 3);
        eq('within a week shows weekday', dueTag('T3').textContent, '📅 ' + d3.toLocaleDateString('en-US', { weekday: 'long' }));
        const d20 = new Date(); d20.setDate(d20.getDate() + 20);
        eq('later shows day + month', dueTag('T20').textContent, '📅 ' + d20.toLocaleDateString('en-US', { day: 'numeric', month: 'short' }));

        group = 'Editing';
        reset(); addTask('Old name');
        inlineEdit(card('Old name').querySelector('.title'), 'New name');
        check('double-click + Enter renames', task('New name'));
        inlineEdit(card('New name').querySelector('.title'), 'Ignored', 'Escape');
        check('Escape cancels the rename', task('New name') && !task('Ignored'));

        group = 'Subtasks';
        reset(); addTask('Parent');
        click(card('Parent').querySelector('.chev'));
        check('chevron opens the panel', q('li.subs') && task('Parent').open);
        check('panel input gets focus', document.activeElement === q('.sub-add input'));
        const addSub = t => { q('.sub-add input').value = t; q('.sub-add').requestSubmit(); };
        addSub('A'); addSub('B');
        eq('subtasks added', task('Parent').subs.map(s => s.title), ['A', 'B']);
        check('counter tag', card('Parent').textContent.includes('☑ 0/2'));
        click(qa('li.sub')[0].querySelector('[data-a=subtoggle]'));
        check('one subtask done: parent still open', !task('Parent').done);
        click(qa('li.sub')[1].querySelector('[data-a=subtoggle]'));
        check('all subtasks done → parent done', task('Parent').done);
        addSub('C');
        check('new subtask re-opens the parent', !task('Parent').done);
        click(card('Parent').querySelector('[data-a=toggle]'));
        check('checking parent checks all subtasks', task('Parent').done && task('Parent').subs.every(s => s.done));
        click(card('Parent').querySelector('[data-a=toggle]'));
        check('unchecking parent unchecks all subtasks', !task('Parent').done && task('Parent').subs.every(s => !s.done));
        inlineEdit(qa('li.sub .title')[0], 'A renamed');
        eq('subtask rename', task('Parent').subs[0].title, 'A renamed');
        click(qa('li.sub')[2].querySelector('[data-a=subdel]'));
        eq('subtask delete is instant (no effect)', [task('Parent').subs.length, qa('.fx-piece').length], [2, 0]);
        typeInto('#search', 'renamed');
        eq('search finds subtask titles', titles(), ['Parent']);
        typeInto('#search', '');
        click(card('Parent').querySelector('.chev'));
        check('chevron closes the panel', !q('li.subs') && !task('Parent').open);

        group = 'Notes';
        reset(); addTask('Read article'); addTask('Other');
        click(card('Read article').querySelector('.chev'));
        const note = q('.note-input');
        check('note box in the open panel', note && note.value === '');
        note.value = 'Pages 12-30\nfocus on chapter 2'; note.dispatchEvent(new Event('input', { bubbles: true }));
        eq('note saved while typing', task('Read article').note, 'Pages 12-30\nfocus on chapter 2');
        check('note box grows with the text', note.offsetHeight > 30, note.offsetHeight);
        check('card shows 📝 right away, box keeps focus target', card('Read article').querySelector('.meta').textContent.includes('📝') && q('.note-input') === note);
        note.dispatchEvent(new Event('change', { bubbles: true }));
        check('leaving the box does not redraw the panel', q('.note-input') === note);
        check('chevron marked when a note exists', card('Read article').querySelector('.chev').classList.contains('has'));
        typeInto('#search', 'chapter 2');
        eq('search finds note text', titles(), ['Read article']);
        typeInto('#search', '');
        const note2 = q('.note-input'); note2.value = '   '; note2.dispatchEvent(new Event('input', { bubbles: true }));
        check('blank note is cleared', task('Read article').note === '' && !card('Read article').querySelector('.meta').textContent.includes('📝'));

        group = 'Attachments';
        reset(); addTask('Study paper');
        const pdfFile = new File(['%PDF-1.4 test'], 'paper.pdf', { type: 'application/pdf' });
        const pngFile = new File([new Uint8Array([137, 80, 78, 71])], 'figure.png', { type: 'image/png' });
        const txtFile = new File(['x'], 'notes.txt', { type: 'text/plain' });
        alerts.length = 0;
        await addFiles(task('Study paper'), [pdfFile, pngFile, txtFile]);
        eq('PNG + PDF attached, other types refused', task('Study paper').files.map(f => [f.name, f.type]), [['paper.pdf', 'application/pdf'], ['figure.png', 'image/png']]);
        check('refused file is reported', alerts.length === 1 && alerts[0].includes('notes.txt'), alerts.join('|'));
        check('file contents stored separately', fileStore.size === 2 && fileStore.get(task('Study paper').files[0].id) === pdfFile);
        check('task info stays small (no file data in it)', JSON.stringify(task('Study paper')).length < 600);
        check('panel opens to show them', task('Study paper').open && qa('.file-chip').length === 2);
        check('card shows 📎 2', card('Study paper').querySelector('.meta').textContent.includes('📎 2'));
        click(qa('.file-chip')[0]);
        await sleep(450);
        check('PDF opens in the preview', q('#fileDialog').open && q('#fileView iframe')?.src.startsWith('blob:') && q('#fileName').textContent === 'paper.pdf');
        click('#fileClose'); await sleep(350);
        check('preview closes and is emptied', !q('#fileDialog').open && q('#fileView').innerHTML === '');
        click(qa('.file-chip')[1]);
        await sleep(450);
        check('image opens in the preview', q('#fileView img')?.src.startsWith('blob:'));
        click('#fileClose'); await sleep(350);
        const big = { name: 'huge.pdf', type: 'application/pdf', size: 60 * 1024 * 1024 };
        alerts.length = 0;
        await addFiles(task('Study paper'), [big]);
        check('files over 50 MB are refused', task('Study paper').files.length === 2 && alerts[0]?.includes('huge.pdf'));
        click(qa('.file-item')[1].querySelector('[data-a=filedel]')); await sleep(0);
        check('remove a file', task('Study paper').files.length === 1 && fileStore.size === 1);
        task('Study paper').done = true; commit();
        click('#archiveDone'); view('archive');
        check('archive card keeps 📎', q('#archiveList li.task').textContent.includes('📎 1'));
        click(q('#archiveList [data-a=purge]'));
        await sleep(1150);   // let the falling pieces finish too
        eq('deleting forever also deletes the stored file', fileStore.size, 0);

        group = 'Delete & undo';
        reset(); addTask('Keep 1'); addTask('Bye'); addTask('Keep 2');
        click(card('Bye').querySelector('[data-a=del]'));
        check('break effect starts', qa('.fx-piece').length === 2, qa('.fx-piece').length);
        await sleep(700);
        eq('task removed', titles(), ['Keep 2', 'Keep 1']);
        check('toast with undo', q('#toast').classList.contains('show') && q('#toastMsg').textContent === 'Task deleted' && !q('#undoBtn').hidden);
        click('#undoBtn');
        eq('undo restores at the same place', titles(), ['Keep 2', 'Bye', 'Keep 1']);
        await sleep(700);
        eq('effect pieces cleaned up', qa('.fx-piece').length, 0);

        group = 'Archive';
        reset(); addTask('Done A'); addTask('Active'); addTask('Done B');
        task('Done A').done = task('Done B').done = true;
        task('Done B').subs = [{ id: 's1', title: 'sub', done: true }];
        commit();
        click('#archiveDone');
        eq('completed tasks leave the list', titles(), ['Active']);
        eq('archive gets them', state.archive.map(t => t.title), ['Done B', 'Done A']);
        eq('archive badge', q('#archiveBadge').textContent, '2');
        click('#undoBtn');
        eq('undo brings them back', titles(), ['Done B', 'Active', 'Done A']);
        check('undo empties archive', state.archive.length === 0 && !('archivedAt' in task('Done A')));
        click('#archiveDone');
        view('archive');
        check('archive view visible', q('.view[data-view="archive"]').classList.contains('on') && !q('.view[data-view="tasks"]').classList.contains('on'));
        eq('grouped under Today', q('.arch-day').textContent, 'Today');
        typeInto('#archiveSearch', 'sub');
        eq('archive search incl. subtasks', qa('#archiveList li.task .title').map(e => e.textContent), ['Done B']);
        typeInto('#archiveSearch', '');
        click(qa('#archiveList li.task')[0].querySelector('[data-a=restore]'));
        const back = task('Done B');
        check('restore → top of tasks, not done, subtasks unchecked', state.tasks[0] === back && !back.done && back.subs.every(s => !s.done) && !('archivedAt' in back));
        check('restore toast has no undo', q('#undoBtn').hidden);
        click(qa('#archiveList li.task')[0].querySelector('[data-a=purge]'));
        await sleep(700);
        eq('delete forever', state.archive.length, 0);
        check('empty archive message', q('#archiveList .empty'));
        state.archive = [{ id: 'a1', title: 'x', done: true, prio: 0, cat: 'Casual', archivedAt: Date.now() }, { id: 'a2', title: 'y', done: true, prio: 0, cat: 'Casual', archivedAt: Date.now() }];
        commit(); click('#emptyArchive');
        await sleep(1000);
        eq('empty archive', state.archive.length, 0);

        group = 'Categories';
        reset(); addTask('In Study', { cat: 'Study' });
        pick('#newCat', '__new');
        check('"+ New Category" opens the dialog', q('#catDialog').open);
        check('select falls back to last category', q('#newCat').value === 'Study' || q('#newCat').value === 'Casual', q('#newCat').value);
        check('first free color is preselected', q('.swatch.on')?.dataset.n === '7', q('.swatch.on')?.dataset.n);
        check('used colors are dimmed', qa('.swatch.used').length === 6, qa('.swatch.used').length);
        click('.swatch[data-n="9"]');
        q('#catName').value = 'Gym'; q('#catForm').requestSubmit();
        eq('new category gets the picked color', state.catColors.Gym, 9);
        check('dialog closes and selects it', !q('#catDialog').open && q('#newCat').value === 'Gym');
        check('select border shows its color', q('#newCat').style.getPropertyValue('--c') === 'var(--cat-9)');
        pick('#newCat', '__manage');
        q('#catName').value = 'Gym'; q('#catForm').requestSubmit();
        check('duplicate name is refused', q('#catDialog').open && q('#catName').validity.customError);
        check('Casual cannot be deleted', !q('[data-del="Casual"]') && q('[data-del="Study"]'));
        state.archive = [{ id: 'z', title: 'old', done: true, prio: 0, cat: 'Study', archivedAt: Date.now() }];
        click('[data-del="Study"]'); await sleep(0);
        check('deleting moves tasks + archived to Casual', task('In Study').cat === 'Casual' && state.archive[0].cat === 'Casual' && !('Study' in state.catColors));
        click('#catClose');
        check('dialog closes', !q('#catDialog').open);

        group = 'Data upgrades';
        reset({ catColors: { Casual: '#ff7a1a', Project: '#2a9d8f', Gym: '#f15bb5' }, tasks: [{ id: 'u', title: 'u', done: false, prio: 0, cat: 'NoColor', due: '' }] });
        eq('old hex colors become palette numbers', state.catColors, { Casual: 1, Project: 2, Gym: 3, NoColor: 4 });

        group = 'Routines';
        reset({
            routines: [
                { id: 'r1', title: 'Old habit', created: dayKey(-10), done: { [dayKey(-1)]: true } },
                { id: 'r2', title: 'New habit', created: dayKey(0), done: {} }
            ]
        });
        view('routines');
        const dot = (rid, k) => q(`li.routine[data-id="${rid}"] .r-dot[data-day="${k}"]`);
        const today = dayKey(0);
        eq('today starts empty', dot('r1', today).className, 'r-dot open');
        eq('badge counts unmarked routines', q('#routineBadge').textContent, '2');
        click(dot('r1', today));
        eq('click marks today orange', dot('r1', today).className, 'r-dot marked');
        eq('badge updates', q('#routineBadge').textContent, '1');
        check('next week button disabled on this week', q('#weekNext').disabled);
        check('this week label', q('#weekLabel').textContent.endsWith('· This week'));
        // find yesterday / two days ago, possibly in last week
        const findDot = (rid, k) => { for (let i = 0; i < 3 && !dot(rid, k); i++) click('#weekPrev'); return dot(rid, k); };
        const y = findDot('r1', dayKey(-1));
        check('past done day is green and locked', y.classList.contains('done') && y.disabled);
        click('#weekNext'); click('#weekNext'); click('#weekNext');
        const m = findDot('r1', dayKey(-2));
        check('past undone day is red and locked', m.classList.contains('missed') && m.disabled);
        while (!q('#weekNext').disabled) click('#weekNext');
        eq('all-time counter', q('li.routine[data-id="r1"] .r-score small').textContent, '✓2 ✗9');
        const before = qa('li.routine[data-id="r2"] .r-dot.none').length;
        eq('days before creation are not counted', before, (new Date().getDay() + 6) % 7);
        eq('future days', qa('li.routine[data-id="r2"] .r-dot.future').length, 6 - (new Date().getDay() + 6) % 7);
        q('#routineTitle').value = 'Fresh'; q('#routineForm').requestSubmit();
        check('add routine', state.routines.some(r => r.title === 'Fresh' && r.created === today));
        inlineEdit(q('li.routine[data-id="r2"] .r-name .title'), 'Renamed habit');
        check('rename routine', state.routines.find(r => r.id === 'r2').title === 'Renamed habit');
        click(q('li.routine[data-id="r2"] [data-a=rdel]'));
        await sleep(700);
        check('delete routine', !state.routines.some(r => r.id === 'r2'));

        group = 'Streaks';
        reset({
            routines: [
                { id: 's1', title: 'Gym', created: dayKey(-20), done: { [dayKey(-1)]: 1, [dayKey(-2)]: 1, [dayKey(-3)]: 1, [dayKey(-8)]: 1, [dayKey(-9)]: 1, [dayKey(-10)]: 1, [dayKey(-11)]: 1, [dayKey(-12)]: 1 } },
                { id: 's2', title: 'Read', created: dayKey(-20), done: { [dayKey(-3)]: 1 } }
            ]
        });
        view('routines');
        const streakOf = id => q(`li.routine[data-id="${id}"] .streak`);
        eq('streak counts days in a row up to yesterday (today still open)', streakOf('s1')?.textContent, '🔥 3');
        check('best streak in the tooltip', streakOf('s1')?.title.includes('best 5'), streakOf('s1')?.title);
        check('no streak shown when the chain is broken', !streakOf('s2'));
        check('streak sits right before the delete button', streakOf('s1').nextElementSibling?.dataset.a === 'rdel');
        check('flame is animated', getComputedStyle(streakOf('s1').querySelector('.flame')).animationName === 'flicker');
        click(q(`li.routine[data-id="s1"] .r-dot.open`));
        eq('ticking today extends it', streakOf('s1')?.textContent, '🔥 4');
        click(q(`li.routine[data-id="s1"] .r-dot.marked`));
        eq('unticking today goes back', streakOf('s1')?.textContent, '🔥 3');

        group = 'Stats';
        reset({
            tasks: [
                { id: 't1', title: 'a', prio: 3, cat: 'Study', due: dayKey(-2), done: false },
                { id: 't2', title: 'b', prio: 3, cat: 'Study', due: '', done: false },
                { id: 't3', title: 'c', prio: 1, cat: 'Game', due: '', done: false },
                { id: 't4', title: 'd', prio: 0, cat: 'Study', due: '', done: true }
            ],
            archive: [{ id: 'a1', title: 'e', prio: 2, cat: 'Anime', done: true, archivedAt: Date.now() }]
        });
        view('stats');
        eq('tiles: active / late / completed (incl. archive)', ['#statActive', '#statLate', '#statDone'].map(x => q(x).textContent), ['3', '1', '2']);
        const legend = id => qa(`#${id} .legend-row`).map(r => [r.querySelector('.legend-name').textContent, r.querySelector('.legend-count').textContent, r.querySelector('.legend-pct').textContent]);
        eq('Active: by category, largest first', legend('statCat'), [['Study', '2', '67%'], ['Game', '1', '33%']]);
        eq('Active: by priority, fixed order', legend('statPrio'), [['Emergency', '2', '67%'], ['Whatever', '1', '33%']]);
        check('slices use the category colors', q('#statCat .slice').style.getPropertyValue('--c') === 'var(--cat-3)');
        eq('one slice per part + total in the middle', [qa('#statCat .slice').length, q('#statCat .donut-center b').textContent], [2, '3']);
        click('.scope-btn[data-scope="done"]');
        eq('Completed: done + archived', legend('statCat'), [['Study', '1', '50%'], ['Anime', '1', '50%']]);
        click('.scope-btn[data-scope="all"]');
        eq('All: everything', q('#statCat .donut-center b').textContent, '5');
        eq('NP shown as "No priority"', legend('statPrio').map(r => r[0]), ['Emergency', 'Important', 'Whatever', 'No priority']);
        const sl = qa('#statPrio .slice')[1], r0 = sl.getBoundingClientRect();
        sl.dispatchEvent(new MouseEvent('mousemove', { bubbles: true, clientX: r0.left + r0.width / 2, clientY: r0.top + r0.height / 2 }));
        check('hover lights the slice and its legend row', sl.classList.contains('hot') && qa('#statPrio .legend-row')[1].classList.contains('hot'));
        check('tooltip shows name, count and share', !q('#statTip').hidden && q('#statTip').textContent.includes('Important') && q('#statTip').textContent.includes('1 task · 20%'));
        q('#statPrio').dispatchEvent(new MouseEvent('mouseleave'));
        check('tooltip hides — really gone from the screen', !shown(q('#statTip')) && !q('#statPrio .hot'));
        state.tasks = [{ id: 'x', title: 'only', prio: 2, cat: 'Casual', due: '', done: false }]; state.archive = []; commit();
        click('.scope-btn[data-scope="active"]');
        check('a single slice draws a full ring', qa('#statCat .slice').length === 1 && q('#statCat .slice').getBBox().width > 150);
        click('.scope-btn[data-scope="done"]');
        check('empty scope shows a message', q('#statCat .chart-empty'));
        click('.tab[data-f="all"]');
        check('task filters do not touch the scope buttons', q('.scope-btn[data-scope="done"]').classList.contains('on'));
        click('.scope-btn[data-scope="active"]');

        group = 'Stats → Tasks';
        reset({
            tasks: [
                { id: 'g1', title: 'Study A', prio: 3, cat: 'Study', due: '', done: false },
                { id: 'g2', title: 'Study B', prio: 1, cat: 'Study', due: '', done: false },
                { id: 'g3', title: 'Game A', prio: 3, cat: 'Game', due: '', done: false }
            ],
            archive: [{ id: 'g4', title: 'Old anime', prio: 2, cat: 'Anime', done: true, archivedAt: Date.now() }]
        });
        typeInto('#search', 'zzz'); view('stats');
        click(qa('#statCat .legend-row').find(r => r.dataset.key === 'Study'));
        check('clicking a category opens Tasks', q('.view[data-view="tasks"]').classList.contains('on'));
        eq('...filtered to that category, search cleared', [titles(), q('.chip.on')?.dataset.c, q('#search').value], [['Study A', 'Study B'], 'Study', '']);
        view('stats');
        click(qa('#statPrio .slice').find(s => s.dataset.key === '3'));
        eq('clicking a priority slice filters by priority (category reset)', [titles(), q('.tab.on').dataset.f, q('.chip.on')?.dataset.c], [['Study A', 'Game A'], '3', 'All']);
        click('.tab[data-f="all"]');
        view('stats'); click('.scope-btn[data-scope="done"]');
        click(qa('#statCat .legend-row').find(r => r.dataset.key === 'Anime'));
        check('archived-only category: stays on Stats with a note', q('.view[data-view="stats"]').classList.contains('on') && q('#toastMsg').textContent.includes('archive'));
        click('.scope-btn[data-scope="active"]');

        group = 'Routine heatmap';
        const hmDay = o => q(`#statHeat .hm-cell[data-day="${dayKey(o)}"]`);
        reset(); view('stats');
        check('empty state without routines', q('#statHeat .chart-empty'));
        reset({
            routines: [
                { id: 'h1', title: 'A', created: dayKey(-30), done: { [dayKey(-1)]: 1, [dayKey(-2)]: 1, [dayKey(-3)]: 1 } },
                { id: 'h2', title: 'B', created: dayKey(-30), done: { [dayKey(-1)]: 1, [dayKey(-3)]: 1 } },
                { id: 'h3', title: 'C', created: dayKey(-2), done: { [dayKey(-1)]: 1 } }
            ]
        });
        view('stats');
        eq('26 weeks of days up to today', qa('#statHeat .hm-grid .hm-cell[data-day]').length, 25 * 7 + mondayIndex(new Date()) + 1);
        check('every routine done → darkest', hmDay(-1).classList.contains('l4') && hmDay(-1).dataset.done === '3');
        check('a routine added later is not counted before it existed (2/2 → darkest)', hmDay(-3).classList.contains('l4') && hmDay(-3).dataset.of === '2');
        check('1 of 3 done → level 2', hmDay(-2).classList.contains('l2') && hmDay(-2).dataset.of === '3');
        check('nothing done → lightest', hmDay(-10).classList.contains('l0'));
        check('before any routine existed → empty square', hmDay(-60).classList.contains('none'));
        check('today is outlined', hmDay(0).classList.contains('today'));
        check('summary counts perfect days', q('#statHeat .chart-hint').textContent.includes('2 perfect days') && q('#statHeat .chart-hint').textContent.includes('3 days with at least one routine'));
        const hb = hmDay(-3).getBoundingClientRect();
        hmDay(-3).dispatchEvent(new MouseEvent('mousemove', { bubbles: true, clientX: hb.left + 4, clientY: hb.top + 4 }));
        check('hover shows the day and 2/2 routines', shown(q('#statTip')) && q('#statTip').textContent.includes('2/2 routines'));
        q('#statHeat').dispatchEvent(new MouseEvent('mouseleave'));
        check('tooltip hides on leave', !shown(q('#statTip')));
        check('newest weeks scrolled into view', (() => { const s = q('#statHeat .hm-scroll'); return s.scrollLeft + s.clientWidth >= s.scrollWidth - 1; })());

        group = 'Calendar';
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
        check('closing shrinks back first (still open mid-animation)', q('#calDialog').open);
        await sleep(350);
        check('then closes', !q('#calDialog').open);
        click('#calBtn');
        check('opening grows from the button (animated)', q('#calDialog').getAnimations().length > 0);
        await sleep(400);
        q('#calDialog').dispatchEvent(new Event('cancel', { cancelable: true }));
        check('Esc also closes with the animation', q('#calDialog').open);
        await sleep(350);
        check('Esc close finishes', !q('#calDialog').open);
        check('no animation left behind after closing', q('#calDialog').getAnimations({ subtree: true }).length === 0);

        group = 'Theme & keys';
        reset();
        click('#themeBtn');
        check('dark mode on', document.body.classList.contains('dark') && state.dark && q('#themeBtn').textContent === '☀️');
        click('#themeBtn');
        check('dark mode off', !document.body.classList.contains('dark') && q('#themeBtn').textContent === '🌙');
        key_('/'); check('/ focuses search', document.activeElement === q('#search'));
        document.activeElement.blur(); key_('n'); check('n focuses new task', document.activeElement === q('#newTitle'));
        document.activeElement.blur(); view('archive'); key_('/'); check('/ focuses archive search', document.activeElement === q('#archiveSearch'));
        document.activeElement.blur(); view('routines'); key_('/'); check('/ on a view without search does nothing', document.activeElement === document.body);

        group = 'Scratchpad';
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
        const inked = () => { const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i]) n++; return n; };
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
        let png = null; const oc = HTMLAnchorElement.prototype.click;
        HTMLAnchorElement.prototype.click = function () { png = this.download; };
        click('#paintSave'); HTMLAnchorElement.prototype.click = oc;
        check('save as PNG', /^scratch-\d{4}-\d{2}-\d{2}\.png$/.test(png), png);
        click('#paintClose');
        await sleep(350);
        check('scratchpad closes', !q('#paintDialog').open);
        click('#paintBtn');
        check('scratchpad grows from its button', q('#paintDialog').getAnimations().length > 0);
        await sleep(400);
        q('#paintDialog').dispatchEvent(new MouseEvent('click', { bubbles: true }));   // click on the backdrop
        await sleep(350);
        check('backdrop click closes it', !q('#paintDialog').open);

        group = 'Stopwatch';
        reset(); tm = freshTimer(); renderTimer();
        click('#timerBtn'); await sleep(50);
        check('opens from its button on the stopwatch tab', q('#timerDialog').open && shown(q('#swDisplay')) && !shown(q('#cdInputs')));
        eq('starts at zero', q('#swDisplay').textContent, '00:00.00');
        check('Lap and Reset disabled before starting', q('#swLap').disabled && q('#swReset').disabled);
        click('#swStart'); await sleep(250);
        check('Start runs it', tm.sw.running && q('#swDisplay').textContent !== '00:00.00' && q('#swStart').textContent === 'Pause');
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
        click('#timerBtn'); await sleep(50);
        check('...and shows the time that passed', parseFloat(q('#swDisplay').textContent.split(':')[1]) >= 0.4, q('#swDisplay').textContent);
        click('#swStart'); click('#swReset');
        check('changes are saved', timerSaves > 5);

        group = 'Timer';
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
        alerts.length = 0; alarms = 0;
        click('#timerClose');
        await sleep(1400);
        check('when it ends: alarm sounds', alarms === 1, alarms);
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
        click('#cdReset'); click('.tmode[data-mode="stopwatch"]');
        click('#timerClose'); await sleep(350);

        group = 'Backup';
        reset(); addTask('Backed up');
        let blob = null, fileName = null;
        const origURL = URL.createObjectURL, origClick = HTMLAnchorElement.prototype.click;
        URL.createObjectURL = b => { blob = b; return 'blob:test'; };
        HTMLAnchorElement.prototype.click = function () { fileName = this.download; };
        askChoice = () => Promise.resolve('download');
        click('#menuBtn'); await sleep(0);
        URL.createObjectURL = origURL; HTMLAnchorElement.prototype.click = origClick; askChoice = realChoice;
        check('download file name', /^tasky-\d{4}-\d{2}-\d{2}\.json$/.test(fileName), fileName);
        eq('backup holds the whole state', JSON.parse(await blob.text()), JSON.parse(JSON.stringify(state)));
        const dt = new DataTransfer();
        dt.items.add(new File([JSON.stringify({ dark: false, tasks: [{ id: 'i', title: 'Imported', done: false, prio: 0, cat: 'Casual', due: '' }] })], 'b.json'));
        q('#importFile').files = dt.files;
        q('#importFile').dispatchEvent(new Event('change'));
        await sleep(100);
        eq('import replaces the list', titles(), ['Imported']);

        group = 'In-app dialogs';
        reset(); addTask('Keep me', { cat: 'Study' });
        askConfirm = realAsk; showNotice = realNotice; askChoice = realChoice;
        const dlg = q('#askDialog');
        let answer = askConfirm('This cannot be undone.', { title: 'Delete it?', ok: 'Delete', danger: true, from: q('#menuBtn') });
        check('confirm opens the themed dialog', dlg.open && q('#askTitle').textContent === 'Delete it?' && q('#askText').textContent === 'This cannot be undone.');
        check('danger style + button texts', dlg.classList.contains('danger') && q('#askOk').textContent === 'Delete' && !q('#askCancel').hidden && q('#askChoices').hidden);
        check('it grows from its button', dlg.getAnimations().length > 0);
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
        // backup menu uses the choice dialog
        click('#menuBtn'); await sleep(50);
        check('backup menu is an in-app choice', dlg.open && qa('.ask-choice').length === 2);
        click('#askCancel'); await sleep(350);
        eq('the browser\'s grey boxes were never used', nativeCalls, []);

        group = 'Hidden means hidden';
        reset(); view('stats');
        const leaks = qa('[hidden]').filter(shown).map(el => '#' + (el.id || el.className));
        eq('nothing flagged hidden is still drawn on screen', leaks, []);
        const pending = askConfirm('x');                     // a confirm hides the choice list inside the dialog
        eq('...also inside an open dialog', qa('#askDialog [hidden]').filter(shown).map(el => '#' + el.id), []);
        click('#askCancel'); await pending; await sleep(350);
    }

    // ---------- report ----------
    function report(crash) {
        const failed = results.filter(r => !r.ok);
        window.__testResults = { passed: results.length - failed.length, failed: failed.length, results, crash: crash ? String(crash) : null };
        console.table(results);
        const box = document.createElement('div');
        box.style.cssText = 'position:fixed;top:12px;right:12px;z-index:9999;width:380px;max-height:90vh;overflow:auto;background:#fff;color:#222;border-radius:14px;box-shadow:0 10px 40px rgba(0,0,0,.3);font:13px system-ui;padding:14px';
        const ok = !failed.length && !crash;
        box.innerHTML = `<b style="font-size:15px;color:${ok ? '#2a9d50' : '#d62f3c'}">${ok ? '✓ All' : '✗'} ${results.length - failed.length}/${results.length} passed</b>
          ${crash ? `<div style="color:#d62f3c;margin-top:6px">Crashed: ${String(crash)}</div>` : ''}
          <div style="margin:6px 0 8px;color:#888">Your data was not changed. <a href="${location.pathname}">Back to the app</a></div>
          ${[...failed, ...results.filter(r => r.ok)].map(r => `<div style="padding:2px 0;color:${r.ok ? '#444' : '#d62f3c'}">${r.ok ? '✓' : '✗'} <span style="color:#999">${r.group} ·</span> ${r.name}${r.detail ? `<div style="font-size:11px;margin-left:16px">${r.detail.replace(/</g, '&lt;')}</div>` : ''}</div>`).join('')}`;
        document.body.appendChild(box);
    }

    setTimeout(() => run().then(() => report(), err => report(err.stack || err)), 300);
})();