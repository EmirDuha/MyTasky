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
    // wait until something is true (slow machines / heavy PDF previews need longer than others)
    const until = async (fn, ms = 3000) => { const end = Date.now() + ms; while (!fn() && Date.now() < end) await sleep(25); return fn(); };
    // shown in the reward pop-up now, or waiting its turn
    const announced = s => q('#rewardPop').textContent.includes(s) || rewardQueue.some(m => m.includes(s));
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
        selecting = false; picked.clear();
        rewardQueue.length = 0;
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
        const realSave = save;
        save = () => {};                         // never write to your real storage
        savePaint = () => {};                    // ...including your scratchpad drawings
        let timerSaves = 0; saveTimer = () => { timerSaves++; };   // ...and your stopwatch / timer
        let alarms = 0; playAlarm = () => { alarms++; };
        const realSfx = sfx, played = [];
        sfx = (name, opts) => { played.push(name); };   // the tests stay silent; they only note which sound would play
        const lastSound = () => played[played.length - 1];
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
        typeInto('#search', ''); reset();
        check('empty list message', q('#list .empty')?.textContent.includes('Nothing to do, so add some!'));
        addTask('Alpha task'); addTask('Beta errand'); typeInto('#search', 'zzz');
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
        const ttl = card('New name').querySelector('.title');
        ttl.dispatchEvent(new MouseEvent('dblclick', { bubbles: true })); ttl.textContent = 'No blur needed'; key_('Enter', ttl);
        check('Enter alone renames (even when the window is in the background and no blur comes)', task('No blur needed'));
        check('...and the title is no longer editable', card('No blur needed').querySelector('.title').contentEditable !== 'true');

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
        await until(() => q('#fileView iframe'));
        check('PDF opens in the preview', q('#fileDialog').open && q('#fileView iframe')?.src.startsWith('blob:') && q('#fileName').textContent === 'paper.pdf');
        click('#fileClose');
        await until(() => !q('#fileDialog').open && q('#fileView').innerHTML === '');
        check('preview closes and is emptied', !q('#fileDialog').open && q('#fileView').innerHTML === '');
        click(qa('.file-chip')[1]);
        await until(() => q('#fileView img'));
        check('image opens in the preview', q('#fileView img')?.src.startsWith('blob:'));
        click('#fileClose'); await until(() => !q('#fileDialog').open);
        // opening another file while the last preview is still shrinking away must not lose the new one
        click(qa('.file-chip')[0]); await until(() => q('#fileView iframe'));
        click('#fileClose'); click(qa('.file-chip')[1]);
        await sleep(700);
        check('a file opened right after closing another stays open', q('#fileDialog').open && q('#fileView img')?.src.startsWith('blob:') && q('#fileName').textContent === 'figure.png',
            [q('#fileDialog').open, q('#fileView').innerHTML.slice(0, 40), q('#fileName').textContent]);
        click('#fileClose'); await until(() => !q('#fileDialog').open);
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
        const gymOpt = qa('#newCat option').find(o => o.value === 'Gym');
        check('each category in the dropdown has its color dot', gymOpt?.querySelector('.dot')?.style.getPropertyValue('--c') === 'var(--cat-9)'
            && qa('#newCat option').filter(o => !o.value.startsWith('__')).every(o => o.querySelector('.dot')));
        eq('...but the option values stay the plain names', gymOpt?.value, 'Gym');
        check('no <span> inside dropdown options (Chrome flags it as an accessibility issue)', !q('#newCat option span, #newPrio option span'));
        check('priority options have their color dots too', [0, 1, 2, 3].every(n => q(`#newPrio option[value="${n}"] .dot`)?.style.getPropertyValue('--c') === `var(--prio-${n})`));
        check('...and the emoji only show where the dots can\'t', !CSS.supports('appearance', 'base-select') || getComputedStyle(q('#newPrio .emo')).display === 'none');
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
            const cv = document.createElement('canvas'); cv.width = img.width; cv.height = img.height;
            const cx = cv.getContext('2d'); cx.drawImage(img, 0, 0); return cx.getImageData(2, 2, 1, 1).data[3];
        };
        eq('...with the paper color behind the drawing', await cornerAlpha(pngUrl), 255);
        askChoice = () => Promise.resolve('clear');
        click('#paintSave'); await sleep(0);
        check('transparent PNG gets its own name', /^scratch-\d{4}-\d{2}-\d{2}-transparent\.png$/.test(png), png);
        eq('...and nothing behind the drawing', await cornerAlpha(pngUrl), 0);
        const strokeAlpha = await (async () => {
            const img = new Image(); img.src = pngUrl; await img.decode();
            const cv = document.createElement('canvas'); cv.width = img.width; cv.height = img.height;
            const cx = cv.getContext('2d'); cx.drawImage(img, 0, 0);
            const d = cx.getImageData(0, 0, cv.width, cv.height).data; let n = 0;
            for (let i = 3; i < d.length; i += 4) if (d[i] > 200) n++; return n;
        })();
        check('...but the drawing itself is there', strokeAlpha > 50, strokeAlpha);
        askChoice = () => Promise.resolve(null); png = null;
        click('#paintSave'); await sleep(0);
        eq('cancelling the question saves nothing', png, null);
        askChoice = realChoice; HTMLAnchorElement.prototype.click = oc;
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
        group = 'Timer alarms';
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
        q('#cdAlarmM').focus(); press(q('#cdAlarmM'), '3'); eq('a freshly focused field starts over (03, not 13)', q('#cdAlarmM').value, '03');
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

        group = 'Sounds';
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
        askChoice = realChoice; key_('Escape');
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
        played.length = 0; typeInto('#catName', 'Hobby'); q('#catForm').requestSubmit();
        eq('a new category: create', [...played], ['create']);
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
        realSfx('done');
        eq('when off, effects stay silent', realPlays, 0);
        realSfx('alarm', { always: true });
        eq('...but the timer alarm still rings', realPlays, 100);
        click('#setSound');
        check('...and the switch turns them back on', soundOn() && q('#setSound').checked);
        click('#settingsClose'); await sleep(350);
        SOUNDS.done = realRecipe; SOUNDS.alarm = realAlarmRecipe;

        group = 'Backup';
        reset(); addTask('Backed up');
        let blob = null, fileName = null;
        const origURL = URL.createObjectURL, origClick = HTMLAnchorElement.prototype.click;
        URL.createObjectURL = b => { blob = b; return 'blob:test'; };
        HTMLAnchorElement.prototype.click = function () { fileName = this.download; };
        click('#setDownload'); await sleep(0);
        URL.createObjectURL = origURL; HTMLAnchorElement.prototype.click = origClick;
        check('download file name', /^tasky-\d{4}-\d{2}-\d{2}\.json$/.test(fileName), fileName);
        eq('backup holds the whole state + the scratchpad', JSON.parse(await blob.text()), JSON.parse(JSON.stringify({ ...state, scratchpad: padStrokes })));
        check('remembers when you last backed up', Date.now() - state.lastBackup < 5000);
        const dt = new DataTransfer();
        dt.items.add(new File([JSON.stringify({ dark: false, tasks: [{ id: 'i', title: 'Imported', done: false, prio: 0, cat: 'Casual', due: '' }] })], 'b.json'));
        q('#importFile').files = dt.files;
        q('#importFile').dispatchEvent(new Event('change'));
        await sleep(100);
        eq('import replaces the list', titles(), ['Imported']);

        group = 'Data safety';
        // a pretend browser storage, so this group can test real saving without touching your data
        const fake = new Map(); let full = false;
        const realGet = Storage.prototype.getItem, realSet = Storage.prototype.setItem;
        Storage.prototype.getItem = function (k) { return fake.has(k) ? fake.get(k) : null; };
        Storage.prototype.setItem = function (k, v) { if (full) throw new DOMException('full', 'QuotaExceededError'); fake.set(k, String(v)); };
        const storedState = () => JSON.parse(fake.get(KEY) || 'null');
        try {
            save = realSave;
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
            check('the bar\'s button downloads a backup, then the reminder goes away', /^tasky-/.test(dl) && !shown(q('#saveBar')) && storedState().lastBackup > Date.now() - 5000);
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

        group = 'In-app dialogs';
        reset(); addTask('Keep me', { cat: 'Study' });
        askConfirm = realAsk; showNotice = realNotice; askChoice = realChoice;
        const dlg = q('#askDialog');
        let answer = askConfirm('This cannot be undone.', { title: 'Delete it?', ok: 'Delete', danger: true, from: q('#settingsBtn') });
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

        group = 'Celebration';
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
        check('ticking one task off throws a small handful of confetti', popped > 0 && popped <= 20, popped);
        check('...without the big glow', !q('.progress-card').classList.contains('party'));
        await sleep(1200);
        eq('...and it is gone quickly', qa('.confetti').length, 0);
        reset(); addTask('Real one');
        const confettiBefore = qa('.confetti').length;
        click(card('Real one').querySelector('[data-a=toggle]'));
        check('real confetti is thrown', qa('.confetti').length - confettiBefore >= 60, qa('.confetti').length);
        check('...from the button that was pressed', (() => { const c = qa('.confetti'); return c.length && getComputedStyle(c[c.length - 1]).position === 'fixed'; })());
        check('the progress card glows', q('.progress-card').classList.contains('party'));
        await sleep(2700);
        eq('confetti cleans itself up', qa('.confetti').length, 0);

        group = 'Bulk actions';
        reset();
        addTask('A', { prio: '1' }); addTask('B', { prio: '1' }); addTask('C', { prio: '1' }); addTask('D', { prio: '1' }); addTask('Other', { prio: '3' });
        check('select bar is hidden at first', !shown(q('#bulkBar')) && shown(q('#taskFooter')));
        click('#selectBtn');
        check('Select opens the bar instead of the footer', shown(q('#bulkBar')) && !shown(q('#taskFooter')));
        eq('cards turn into tick boxes, no buttons', [qa('#list li.task.picking').length, qa('#list li.task [data-a]').length], [5, 0]);
        eq('nothing picked yet', q('#bulkCount').textContent, 'Pick some tasks');
        check('actions wait for a pick', qa('#bulkBar [data-b]').every(b => b.disabled));
        click(card('B')); click(card('D'));
        eq('clicking cards picks them', [...picked].map(id => find(id).title).sort(), ['B', 'D']);
        eq('count', q('#bulkCount').textContent, '2 selected');
        check('picked cards are marked', card('B').classList.contains('picked') && card('B').getAttribute('aria-checked') === 'true' && !card('A').classList.contains('picked'));
        check('picking does not tick the task off', !task('B').done);
        click(card('B'));
        eq('click again un-picks', [...picked].map(id => find(id).title), ['D']);
        click(card('D')); click(card('D'));   // D picked again, so the range starts from D
        card('A').dispatchEvent(new MouseEvent('click', { bubbles: true, shiftKey: true }));
        eq('Shift-click picks the whole range', [...picked].map(id => find(id).title).sort(), ['A', 'B', 'C', 'D']);
        card('C').dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true }));
        eq('Space on a card toggles it too', picked.has(task('C').id), false);
        click('#bulkAll');
        eq('Select all picks every visible task', picked.size, 5);
        eq('...and turns into Select none', q('#bulkAll').textContent, 'Select none');
        click('#bulkAll');
        eq('Select none clears', picked.size, 0);
        click('.tab[data-f="1"]');
        click('#bulkAll');
        eq('Select all only takes what the filter shows', picked.size, 4);
        click('.tab[data-f="3"]');
        eq('changing the filter drops picks you can no longer see', picked.size, 0);
        click('.tab[data-f="all"]');

        click(card('A')); click(card('C'));
        askChoice = () => Promise.resolve('3');
        click('#bulkBar [data-b="prio"]'); await sleep(0);
        eq('priority for all picked at once', [task('A').prio, task('B').prio, task('C').prio], [3, 1, 3]);
        eq('toast', q('#toastMsg').textContent, '2 tasks set to Emergency');
        check('still selecting after an edit', selecting && picked.size === 2);
        click('#undoBtn');
        eq('undo puts the old priorities back', [task('A').prio, task('C').prio], [1, 1]);
        askChoice = () => Promise.resolve('Study');
        click('#bulkBar [data-b="cat"]'); await sleep(0);
        eq('category for all picked', [task('A').cat, task('C').cat, task('B').cat], ['Study', 'Study', 'Casual']);
        askChoice = () => Promise.resolve(dayKey(1));
        click('#bulkBar [data-b="due"]'); await sleep(0);
        eq('date for all picked', [task('A').due, task('C').due], [dayKey(1), dayKey(1)]);
        eq('date toast', q('#toastMsg').textContent, '2 tasks dated Tomorrow');
        askChoice = () => Promise.resolve('');
        click('#bulkBar [data-b="due"]'); await sleep(0);
        eq('"No date" clears it', [task('A').due, task('C').due], ['', '']);
        askChoice = () => Promise.resolve(null);
        click('#bulkBar [data-b="prio"]'); await sleep(0);
        eq('cancelling the choice changes nothing', [task('A').prio, task('C').prio], [1, 1]);
        askChoice = realChoice;

        task('A').subs = [{ id: 'x1', title: 'x', done: false }]; commit();
        click('#bulkBar [data-b="done"]');
        check('Done ticks all picked (and their subtasks)', task('A').done && task('C').done && task('A').subs[0].done && !task('B').done);
        eq('the button now offers Undone', q('#bulkDoneLabel').textContent, 'Undone');
        click('#bulkBar [data-b="done"]');
        check('Undone un-ticks them', !task('A').done && !task('C').done && !task('A').subs[0].done);
        click('#bulkBar [data-b="done"]'); click('#undoBtn');
        check('undo after Done', !task('A').done && !task('C').done);

        click('#bulkBar [data-b="archive"]');
        eq('Archive moves the picked tasks out', titles(), ['Other', 'D', 'B']);
        check('...as finished tasks in the archive', state.archive.length === 2 && state.archive.every(t => t.done && t.archivedAt));
        check('select mode ends', !selecting && !shown(q('#bulkBar')) && shown(q('#taskFooter')));
        click('#undoBtn');
        eq('undo brings them back in place', titles(), ['Other', 'D', 'C', 'B', 'A']);
        check('...not done, archive empty again', !task('A').done && !task('C').done && state.archive.length === 0 && !('archivedAt' in task('A')));

        click('#selectBtn'); click(card('B')); click(card('Other'));
        click('#bulkBar [data-b="del"]'); await sleep(120);
        check('Delete breaks the cards', qa('.fx-piece').length >= 4, qa('.fx-piece').length);
        await sleep(900);
        eq('...and removes them', titles(), ['D', 'C', 'A']);
        eq('toast', q('#toastMsg').textContent, '2 tasks deleted');
        click('#undoBtn');
        eq('undo restores both at their places', titles(), ['Other', 'D', 'C', 'B', 'A']);

        card('D').dispatchEvent(new MouseEvent('click', { bubbles: true, ctrlKey: true }));
        check('Ctrl-click a task starts selecting with it', selecting && picked.size === 1 && picked.has(task('D').id));
        check('...without ticking it', !task('D').done);
        key_('Escape');
        check('Esc stops selecting', !selecting && picked.size === 0 && qa('#list li.task [data-a]').length > 0);
        click('#selectBtn'); click('#selectBtn');
        check('the Select button toggles back off', !selecting);
        await sleep(700);

        group = 'Sliding tabs';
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

        group = 'Logo';
        const logo = q('header img.logo');
        check('the header shows the orange logo', logo && logo.getAttribute('src') === 'img/logo.svg' && logo.complete && logo.naturalWidth > 0, logo && logo.naturalWidth);
        check('...and the browser tab uses it too', q('link[rel="icon"][href="img/logo.svg"]'));

        group = 'Routine icon';
        reset(); view('routines');
        const rIco = q('.view-btn[data-view="routines"] img.ico');
        check('the Routines tab shows the orange arrows icon', rIco && rIco.getAttribute('src') === 'img/routine.svg' && !q('.view-btn[data-view="routines"]').textContent.includes('🔁'));
        const eIco = q('#routineGrid .empty img');
        check('...and so does the empty routines page', eIco && eIco.getAttribute('src') === 'img/routine.svg');
        await sleep(100);
        check('the icon file loads', rIco.naturalWidth > 0 && eIco.naturalWidth > 0);
        view('tasks');

        group = 'Stats icon';
        reset(); view('stats');
        const sIco = q('.view-btn[data-view="stats"] img.ico');
        check('the Stats tab shows the orange chart icon', sIco && sIco.getAttribute('src') === 'img/stats.svg' && !q('.view-btn[data-view="stats"]').textContent.includes('📊'));
        const sEmpty = qa('.chart-empty img').filter(i => i.getAttribute('src') === 'img/stats.svg');
        check('...and so do the empty charts', sEmpty.length > 0 && !q('[data-view="stats"].view').textContent.includes('📊'));
        await sleep(100);
        check('the icon file loads', sIco.naturalWidth > 0 && sEmpty.every(i => i.naturalWidth > 0));
        view('tasks');

        group = 'Tasks & Archive icons';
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

        group = 'XP & levels';
        eq('level costs grow: 300, 360, 420 …', [levelCost(1), levelCost(2), levelCost(3)], [300, 360, 420]);
        check('...until level 100, then stay the same', levelCost(99) < levelCost(100) && levelCost(100) === levelCost(101) && levelCost(100) === levelCost(250));
        eq('299 XP is still level 1', levelOf(299), { level: 1, into: 299, need: 300 });
        eq('300 XP is level 2', levelOf(300), { level: 2, into: 0, need: 360 });
        check('XP far past level 100 keeps counting levels', levelOf(1e7).level > 1000);
        reset(); addTask('On time'); addTask('Late one', { due: dayKey(-1) }); addTask('Due today', { due: dayKey(0) });
        eq('nothing finished: 0 XP, level 1', [totalXp(), q('#lvlBadge').textContent], [0, 'Lv 1']);
        click(card('On time').querySelector('[data-a=toggle]'));
        check('a finished task gets its finish time', Math.abs(task('On time').doneAt - Date.now()) < 5000);
        eq('...and 100 XP', [task('On time').pts, totalXp()], [100, 100]);
        click(card('Late one').querySelector('[data-a=toggle]'));
        eq('finished after its date: 50 XP', task('Late one').pts, 50);
        click(card('Due today').querySelector('[data-a=toggle]'));
        eq('finished on its day still counts as on time', task('Due today').pts, 100);
        eq('250 XP so far', totalXp(), 250);
        click(card('Late one').querySelector('[data-a=toggle]'));
        check('un-ticking takes its XP and time away', task('Late one').pts == null && task('Late one').doneAt == null && totalXp() === 200);
        task('On time').due = dayKey(-5); commit();
        eq('changing the date later doesn\'t change XP already earned', task('On time').pts, 100);
        addTask('Third'); click(card('Third').querySelector('[data-a=toggle]'));
        eq('300 XP → level 2, shown next to the title', q('#lvlBadge').textContent, 'Lv 2');
        check('a level-up pops up', announced("Level up! You're now level 2"), q('#rewardPop').textContent);
        click(card('Third').querySelector('[data-a=toggle]'));
        eq('dropping back below', q('#lvlBadge').textContent, 'Lv 1');
        rewardQueue.length = 0; q('#rewardPop').textContent = '';
        click(card('Third').querySelector('[data-a=toggle]'));
        check('...and reaching it again doesn\'t celebrate twice', !announced('Level up'), q('#rewardPop').textContent);

        reset(); addTask('Gone'); click(card('Gone').querySelector('[data-a=toggle]'));
        click(card('Gone').querySelector('[data-a=del]')); await until(() => !task('Gone'));
        eq('deleting a finished task keeps its XP', totalXp(), 100);
        click('#undoBtn');
        eq('undo brings it back without counting it twice', [totalXp(), state.bank.xp], [100, 0]);
        click('#archiveDone'); view('archive');
        eq('archiving keeps XP', totalXp(), 100);
        click(q('#archiveList [data-a=restore]'));
        eq('restoring makes it unfinished again: XP goes with it', totalXp(), 0);
        view('tasks'); click(card('Gone').querySelector('[data-a=toggle]')); click('#archiveDone'); view('archive');
        click(q('#archiveList [data-a=purge]')); await until(() => !state.archive.length);
        eq('deleting forever from the archive keeps the XP too', totalXp(), 100);
        view('tasks');

        reset({ routines: [{ id: 'rx', title: 'Read', created: dayKey(-3), done: { [dayKey(-2)]: true, [dayKey(-1)]: true, [dayKey(0)]: true } }] });
        eq('routine days that are over pay 10 XP each (today not yet)', totalXp(), 20);
        state.routines = []; bankRoutine({ id: 'rx', title: 'Read', created: dayKey(-3), done: { [dayKey(-2)]: true, [dayKey(-1)]: true } }); commit();
        eq('deleting a routine keeps its XP', totalXp(), 20);

        reset();
        state = { dark: false, catColors: { Casual: 1 }, routines: [], archive: [{ id: 'old1', title: 'Old', done: true, prio: 0, cat: 'Casual', due: '', archivedAt: 1 }],
            tasks: [{ id: 'old2', title: 'Older', done: true, prio: 0, cat: 'Casual', due: '' }, { id: 'old3', title: 'Open', done: false, prio: 0, cat: 'Casual', due: '' }] };
        rewardQueue.length = 0; q('#rewardPop').textContent = '';
        commit();
        check('old finished tasks count 100 XP each, without a made-up finish time', find('old2').pts === 100 && find('old2').doneAt == null && totalXp() === 200);
        check('...and that first look doesn\'t throw a level-up party', !announced('Level up'));
        eq('...but medals already earned are handed out', !!state.medals.first, true);

        group = 'Medals';
        reset();
        check('no medals at the start', !Object.keys(state.medals).length);
        addTask('M1', { due: dayKey(3) }); click(card('M1').querySelector('[data-a=toggle]'));
        check('first task finished: First Step', state.medals.first);
        check('...announced', announced('New medal: First Step'));
        const st = rewardStats();
        eq('finishing before its date counts for Early Bird, on time and same day', [st.early, st.onTime, st.sameDay], [1, 1, 1]);
        ['M2', 'M3', 'M4', 'M5'].forEach(n => addTask(n));
        ['M2', 'M3', 'M4', 'M5'].forEach(n => click(card(n).querySelector('[data-a=toggle]')));
        check('every task on a list of 5 done: Clean Slate', state.medals.clean);
        const firstWon = state.medals.first;
        click(card('M1').querySelector('[data-a=toggle]'));
        eq('a medal stays once won', state.medals.first, firstWon);

        group = 'Progress tab';
        reset(); view('stats');
        check('charts show by default', shown(q('#statCharts')) && !shown(q('#progressPanel')));
        click('#progressBtn');
        check('🏆 Progress opens in place of the charts', !shown(q('#statCharts')) && shown(q('#progressPanel')));
        check('...the button is on, the scope tabs are not', q('#progressBtn').classList.contains('on') && !qa('#statScope .on').length);
        check('...with the tree spot, the level bar and the medals in that order',
            [...q('#progressPanel').children].map(c => c.classList.contains('tree-card') ? 'tree' : c.id).join() === 'tree,levelCard,medalCard');
        check('the level card shows the bar', q('#levelCard .lvl-bar i') && q('#levelCard').textContent.includes('0 / 300 XP'));
        eq('every medal has a tile', qa('#medalCard .medal').length, MEDALS.length);
        check('secret medals stay hidden until won', q('#medalCard .medal.secret') && !q('#medalCard').textContent.includes('Night Owl'));
        click('#statScope [data-scope="all"]');
        check('a scope tab goes back to the charts', shown(q('#statCharts')) && !shown(q('#progressPanel')) && !q('#progressBtn').classList.contains('on'));
        view('tasks'); click('#lvlBadge');
        check('the level next to the title opens the Progress tab', q('.view[data-view="stats"]').classList.contains('on') && shown(q('#progressPanel')));
        click('#statScope [data-scope="active"]'); view('tasks');
        check('the header only shows the level', /^Lv \d+$/.test(q('#lvlBadge').textContent));
        check('below level 100 the badge is orange', !q('#lvlBadge').classList.contains('gold'));
        let xp100 = 0; for (let L = 1; L < 100; L++) xp100 += levelCost(L);
        state.bank.xp = xp100; commit();
        view('stats'); click('#progressBtn');
        check('level 100: the badge turns gold', q('#lvlBadge').textContent === 'Lv 100' && q('#lvlBadge').classList.contains('gold'));
        check('...and so does the big circle on the Progress tab', q('#levelCard .lvl-num').classList.contains('gold'));
        state.bank.xp = xp100 + levelCost(100) * 5; commit();
        check('...and stays gold above it', q('#lvlBadge').textContent === 'Lv 105' && q('#lvlBadge').classList.contains('gold'));
        state.bank.xp = xp100 - 1; commit();
        check('level 99 is still orange', q('#lvlBadge').textContent === 'Lv 99' && !q('#lvlBadge').classList.contains('gold') && !q('#levelCard .lvl-num').classList.contains('gold'));
        click('#statScope [data-scope="active"]'); view('tasks');
        state.bank.xp = 0; commit();

        group = 'Orange tree';
        eq('stages by level', [1, 4, 5, 15, 30, 50, 99, 100, 250].map(l => treeStage(l).name),
            ['Seedling', 'Seedling', 'Sapling', 'Young tree', 'Blossoming tree', 'Orange tree', 'Orange tree', 'Golden tree', 'Golden tree']);
        check('it keeps growing until level 50, then stays full size', treeSize(1, 0) === 0 && treeSize(25, 0.5) > treeSize(25, 0) && treeSize(50, 0) === 1 && treeSize(200, 0) === 1);
        reset(); view('stats'); click('#progressBtn');
        check('the tree is drawn on the Progress tab', q('#treeSpot svg.tree-svg') && q('#treeInfo').textContent.includes('Seedling'));
        eq('no oranges yet', qa('#treeSpot .t-orange').length, 0);
        const lastWeek = new Date(); lastWeek.setDate(lastWeek.getDate() - mondayIndex(lastWeek) - 2);
        state.tasks = [
            { id: 'tw1', title: 'Water plants', done: true, prio: 0, cat: 'Casual', due: '', created: Date.now(), doneAt: Date.now(), pts: 100 },
            { id: 'tw2', title: 'Pay rent', done: true, prio: 0, cat: 'Casual', due: '', created: Date.now(), doneAt: Date.now() - 1000, pts: 100 },
            { id: 'tl1', title: 'Old one', done: true, prio: 0, cat: 'Casual', due: '', created: lastWeek.getTime(), doneAt: lastWeek.getTime(), pts: 100 },
            { id: 'to1', title: 'Still open', done: false, prio: 0, cat: 'Casual', due: '' }];
        treeSeen = null;     // as if the app had just been opened with these
        commit();
        eq('each task finished this week is one orange', qa('#treeSpot .t-orange').length, 2);
        eq('...named after its task (hover)', qa('#treeSpot .t-orange title').map(x => x.textContent).sort(), ['Pay rent', 'Water plants']);
        check('last week\'s is already in the basket', q('#treeInfo').textContent.includes('Basket 1') && q('#treeSpot .t-count').textContent === '1');
        check('the oranges shown at the start don\'t pop in again', !q('#treeSpot .t-orange.new'));
        task('Still open').done = true; commit();
        check('a newly finished task pops onto the tree', qa('#treeSpot .t-orange.new').length === 1 && q('#treeSpot .t-orange.new title').textContent === 'Still open');
        state.tasks = Array.from({ length: 20 }, (_, i) => ({ id: 'm' + i, title: 'Many ' + i, done: true, prio: 0, cat: 'Casual', due: '', created: Date.now(), doneAt: Date.now() - i, pts: 1 }));   // tiny XP: stay a seedling
        commit();
        check('a seedling can\'t hold oranges: they wait on the grass (14 shown + the rest counted)',
            qa('#treeSpot .t-orange').length === 14 && q('#treeSpot .t-more').textContent === '+6 more on the grass', q('#treeSpot .t-more')?.textContent);
        let xp30 = 0; for (let L = 1; L < 30; L++) xp30 += levelCost(L);
        state.bank.xp = xp30; commit();
        check('a bigger tree holds them on its branches', qa('#treeSpot .t-crown .t-orange, #treeSpot .t-sway .t-orange').length > 0 && !q('#treeSpot .t-more'));
        check('blossoms from level 30', qa('#treeSpot .t-flower').length > 5 && q('#treeInfo').textContent.includes('Blossoming tree'));
        let xpGold = 0; for (let L = 1; L < 100; L++) xpGold += levelCost(L);
        state.bank.xp = xpGold; commit();
        check('level 100: a golden tree with twinkles', q('#treeSpot svg').classList.contains('gold') && qa('#treeSpot .t-twinkle').length > 0);
        state.bank.xp = 0;
        click('#statScope [data-scope="active"]'); view('tasks');

        group = 'Settings';
        reset();
        check('⚙ in the header opens Settings', (click('#settingsBtn'), q('#settingsDialog').open));
        check('...showing what is set now', q('#setSound').checked && q('#setEffects').checked && q('#setAlarmVol').value === '100' && q('#setAlarmVolOut').textContent === '100%');
        // timer alarm volume
        typeInto('#setAlarmVol', '40'); q('#setAlarmVol').dispatchEvent(new Event('change'));
        check('alarm volume is saved (0–1)', state.alarmVolume === 0.4 && alarmVolume() === 0.4 && q('#setAlarmVolOut').textContent === '40%');
        let heardVol = null; const realAlarmR = SOUNDS.alarm, realChimeR = SOUNDS.chime;
        SOUNDS.alarm = SOUNDS.chime = (c, out) => { heardVol = out.gain ? out.gain.value : 1; };
        sfx = realSfx;
        realSfx('alarm', { always: true, volume: alarmVolume() });
        check('the timer alarm plays at that volume', Math.abs(heardVol - 0.4) < 0.001, heardVol);
        heardVol = null; state.sound = false;
        realSfx('alarm', { always: true, volume: alarmVolume() });
        check('...even with sound effects off', Math.abs(heardVol - 0.4) < 0.001);
        heardVol = null; click('#setAlarmTest');
        check('▶ Test plays it', Math.abs(heardVol - 0.4) < 0.001);
        state.sound = true;
        typeInto('#setAlarmVol', '0'); q('#setAlarmVol').dispatchEvent(new Event('change'));
        heardVol = 'silent'; realSfx('alarm', { always: true, volume: alarmVolume() });
        check('0 means off', alarmVolume() === 0 && heardVol === 'silent' && q('#setAlarmVolOut').textContent === 'Off');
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
        wipeAll = realWipe; downloadBackup = realDl; askConfirm = realAC; askChoice = realChoice;
        check('the wipe removes every MyTasky key and the files database', /KEY, PAINT_KEY, TIMER_KEY, SNOOZE_KEY/.test(String(realWipe)) && /deleteDatabase\(FILE_DB\)/.test(String(realWipe)));

        group = 'English everywhere';
        eq('the date under the title is in English', q('#today').textContent, new Date().toLocaleDateString('en-US', { weekday: 'long', day: 'numeric', month: 'long' }));
        const turkish = /[çğıöşüÇĞİÖŞÜ]/;
        const words = [...document.querySelectorAll('body *')].filter(el => el.children.length === 0 && el.id !== 'list' && !el.closest('#list, #archiveList'))
            .map(el => el.textContent + ' ' + (el.getAttribute('title') || '') + ' ' + (el.getAttribute('placeholder') || ''));
        eq('no Turkish letters in the interface text', words.filter(w => turkish.test(w)), []);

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