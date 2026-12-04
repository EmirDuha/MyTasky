// ===== TESTS =====
// Open the app as  MyTasky.html?test  to run. Your real data is never touched:
// saving is switched off while tests run, and reloading the page brings everything back.
// The tests drive the app through the page (clicks, typing, forms) and only rely on
// these globals: state, save, commit.

(() => {
    if (!new URLSearchParams(location.search).has('test')) return;

    // ---------- tiny test harness ----------
    const results = [];
    let group = '';
    const sleep = ms => new Promise(r => setTimeout(r, ms));
    const q = s => document.querySelector(s);
    const qa = s => [...document.querySelectorAll(s)];
    const check = (name, ok, detail = '') => results.push({ group, name, ok: !!ok, detail: ok ? '' : String(detail) });
    const eq = (name, got, want) => check(name, JSON.stringify(got) === JSON.stringify(want), `got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`);

    const pad = n => String(n).padStart(2, '0');
    const key = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
    const dayKey = (offset = 0) => { const d = new Date(); d.setDate(d.getDate() + offset); return key(d); };

    const click = sel => (typeof sel === 'string' ? q(sel) : sel).click();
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
        window.confirm = () => true;
        window.alert = () => {};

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
        eq('No Priority tab shows tasks without priority', titles(), ['None']);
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
        click('[data-del="Study"]');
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
        check('tooltip hides', q('#calTip').hidden);
        const title0 = q('#calTitle').textContent;
        click('#calNext'); check('next month', q('#calTitle').textContent !== title0);
        click('#calToday'); eq('Today button', q('#calTitle').textContent, title0);
        click('#calClose'); check('close', !q('#calDialog').open);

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

        group = 'Backup';
        reset(); addTask('Backed up');
        let blob = null, fileName = null;
        const origURL = URL.createObjectURL, origClick = HTMLAnchorElement.prototype.click;
        URL.createObjectURL = b => { blob = b; return 'blob:test'; };
        HTMLAnchorElement.prototype.click = function () { fileName = this.download; };
        window.prompt = () => '1';
        click('#menuBtn');
        URL.createObjectURL = origURL; HTMLAnchorElement.prototype.click = origClick;
        check('download file name', /^tasky-\d{4}-\d{2}-\d{2}\.json$/.test(fileName), fileName);
        eq('backup holds the whole state', JSON.parse(await blob.text()), JSON.parse(JSON.stringify(state)));
        const dt = new DataTransfer();
        dt.items.add(new File([JSON.stringify({ dark: false, tasks: [{ id: 'i', title: 'Imported', done: false, prio: 0, cat: 'Casual', due: '' }] })], 'b.json'));
        q('#importFile').files = dt.files;
        q('#importFile').dispatchEvent(new Event('change'));
        await sleep(100);
        eq('import replaces the list', titles(), ['Imported']);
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