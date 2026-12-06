// ===== TESTS: TASKS =====
// Adding, sorting, filtering and editing tasks; subtasks, notes, files, delete & undo,
// the archive, categories, old saves, and select mode (bulk actions).
// Runs inside tests.js (open the app as index.html?test); the helpers come from there.

testArea(async ({ q, qa, shown, check, fxCheck, eq, sleep, key, dayKey, click, view, titles, card, task, typeInto, pick, until, key_, addTask, inlineEdit, drag, reset, section, fileStore, alerts, real }) => {
    section('Tasks');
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

    section('Filters & search');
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

    section('Late tasks first');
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

    section('Due dates');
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

    section('Editing');
    reset(); addTask('Old name');
    inlineEdit(card('Old name').querySelector('.title'), 'New name');
    check('double-click + Enter renames', task('New name'));
    inlineEdit(card('New name').querySelector('.title'), 'Ignored', 'Escape');
    check('Escape cancels the rename', task('New name') && !task('Ignored'));
    const ttl = card('New name').querySelector('.title');
    ttl.dispatchEvent(new MouseEvent('dblclick', { bubbles: true })); ttl.textContent = 'No blur needed'; key_('Enter', ttl);
    check('Enter alone renames (even when the window is in the background and no blur comes)', task('No blur needed'));
    check('...and the title is no longer editable', card('No blur needed').querySelector('.title').contentEditable !== 'true');

    section('Subtasks');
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

    section('Notes');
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

    section('Attachments');
    reset(); addTask('Study paper');
    const pdfFile = new File(['%PDF-1.4 test'], 'paper.pdf', { type: 'application/pdf' });
    const pngFile = new File([new Uint8Array([137, 80, 78, 71])], 'figure.png', { type: 'image/png' });
    const exeFile = new File(['x'], 'setup.exe', { type: 'application/x-msdownload' });
    alerts.length = 0;
    await addFiles(task('Study paper'), [pdfFile, pngFile, exeFile]);
    eq('PNG + PDF attached, other types refused', task('Study paper').files.map(f => [f.name, f.type]), [['paper.pdf', 'application/pdf'], ['figure.png', 'image/png']]);
    check('refused file is reported', alerts.length === 1 && alerts[0].includes('setup.exe'), alerts.join('|'));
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

    section('More file types');
    reset(); addTask('Files galore');
    const mk = (name, type, body = 'x') => new File([body], name, { type });
    const many = [mk('photo.webp', 'image/webp'), mk('fun.gif', 'image/gif'), mk('pic.avif', 'image/avif'),
        mk('todo.txt', 'text/plain', 'Buy milk\n<b>not bold</b>'), mk('readme.md', ''),
        mk('memo.m4a', 'audio/x-m4a'), mk('song.mp3', 'audio/mpeg'), mk('rec.wav', 'audio/wav'), mk('voice.ogg', 'audio/ogg'),
        mk('deck.pptx', ''), mk('essay.docx', OFFICE + 'wordprocessingml.document'), mk('budget.xlsx', '')];
    alerts.length = 0;
    await addFiles(task('Files galore'), [...many, mk('setup.exe', 'application/x-msdownload'), mk('backup.zip', 'application/zip')]);
    const galore = () => task('Files galore').files;
    eq('images, text, sounds and Office files are all accepted', galore().map(f => f.name), many.map(f => f.name));
    check('...a missing file type is filled in from the name', galore().find(f => f.name === 'deck.pptx').type === OFFICE + 'presentationml.presentation'
        && galore().find(f => f.name === 'readme.md').type === 'text/markdown');
    check('other types are refused, and the message says what can be attached',
        alerts.length === 1 && alerts[0].includes('setup.exe') && alerts[0].includes('backup.zip') && alerts[0].includes('PPTX, DOCX, XLSX') && alerts[0].includes('MP3'), alerts[0]);
    eq('each kind has its own icon', qa('.file-chip').map(c => c.textContent.trim().split(/\s/)[0]),
        ['🖼', '🖼', '🖼', '🗒', '🗒', '🎵', '🎵', '🎵', '🎵', '📽', '📘', '📊']);
    const chip = name => qa('.file-chip').find(c => c.textContent.includes(name));
    const closePreview = async () => { click('#fileClose'); await until(() => !q('#fileDialog').open && q('#fileView').innerHTML === ''); };
    click(chip('photo.webp')); await until(() => q('#fileView img'));
    check('a WEBP shows as a picture', q('#fileView img')?.src.startsWith('blob:'));
    await closePreview();
    click(chip('todo.txt')); await until(() => q('#fileView .file-text'));
    check('a text file shows its text (as plain text, never as HTML)', q('.file-text')?.textContent === 'Buy milk\n<b>not bold</b>' && !q('.file-text b'));
    await closePreview();
    click(chip('memo.m4a')); await until(() => q('#fileView audio'));
    check('a sound gets a player', q('#fileView audio')?.src.startsWith('blob:') && q('#fileView audio').controls);
    await closePreview();
    check('closing the preview stops the sound (the player is gone)', !q('#fileView audio'));
    click(chip('deck.pptx')); await until(() => q('#fileCardDownload'));
    check("an Office file says it opens in its app, with a Download button", q('#fileView').textContent.includes('PowerPoint') && shown(q('#fileCardDownload')));
    let gotFile = null; const realAnchorClick = HTMLAnchorElement.prototype.click;
    HTMLAnchorElement.prototype.click = function () { gotFile = this.download; };
    click('#fileCardDownload');
    HTMLAnchorElement.prototype.click = realAnchorClick;
    eq('...which saves it under its own name', gotFile, 'deck.pptx');
    await closePreview();
    click(chip('budget.xlsx')); await until(() => q('#fileCardDownload'));
    check('...Excel for a spreadsheet', q('#fileView').textContent.includes('Excel'));
    await closePreview();

    section('Delete & undo');
    reset(); addTask('Keep 1'); addTask('Bye'); addTask('Keep 2');
    click(card('Bye').querySelector('[data-a=del]'));
    fxCheck('break effect starts', qa('.fx-piece').length === 2, qa('.fx-piece').length);
    await until(() => !titles().includes('Bye'), 5000);   // after the effect (longer in a window that's behind another one)
    eq('task removed', titles(), ['Keep 2', 'Keep 1']);
    check('toast with undo', q('#toast').classList.contains('show') && q('#toastMsg').textContent === 'Task deleted' && !q('#undoBtn').hidden);
    click('#undoBtn');
    eq('undo restores at the same place', titles(), ['Keep 2', 'Bye', 'Keep 1']);
    await until(() => !qa('.fx-piece').length, 5000);
    eq('effect pieces cleaned up', qa('.fx-piece').length, 0);

    section('Archive');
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
    await until(() => !state.archive.length, 5000);
    eq('delete forever', state.archive.length, 0);
    check('empty archive message', q('#archiveList .empty'));
    state.archive = [{ id: 'a1', title: 'x', done: true, prio: 0, cat: 'Casual', archivedAt: Date.now() }, { id: 'a2', title: 'y', done: true, prio: 0, cat: 'Casual', archivedAt: Date.now() }];
    commit(); click('#emptyArchive');
    await until(() => !state.archive.length, 5000);
    eq('empty archive', state.archive.length, 0);

    section('Categories');
    reset(); addTask('In Study', { cat: 'Study' });
    pick('#newCat', '__new');
    check('"+ New Category" opens the dialog', q('#catDialog').open);
    check('select falls back to last category', q('#newCat').value === 'Study' || q('#newCat').value === 'Casual', q('#newCat').value);
    check('first free color is preselected', q('.swatch.on')?.dataset.n === '7', q('.swatch.on')?.dataset.n);
    check('used colors are dimmed', qa('.swatch.used').length === 6, qa('.swatch.used').length);
    click('.swatch[data-n="9"]');
    q('#catName').value = 'Gym'; q('#catForm').requestSubmit();
    eq('new category gets the picked color', state.catColors.Gym, 9);
    await until(() => !q('#catDialog').open);
    check('dialog closes (shrinking away like the others) and selects it', !q('#catDialog').open && q('#newCat').value === 'Gym');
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
    click('#catClose'); await until(() => !q('#catDialog').open);
    check('dialog closes', !q('#catDialog').open);

    section('Data upgrades');
    reset({ catColors: { Casual: '#ff7a1a', Project: '#2a9d8f', Gym: '#f15bb5' }, tasks: [{ id: 'u', title: 'u', done: false, prio: 0, cat: 'NoColor', due: '' }] });
    eq('old hex colors become palette numbers', state.catColors, { Casual: 1, Project: 2, Gym: 3, NoColor: 4 });

    section('Bulk actions');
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
    askChoice = real.choice;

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
    fxCheck('Delete breaks the cards', qa('.fx-piece').length >= 4, qa('.fx-piece').length);
    await until(() => !titles().includes('Other'), 5000);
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
});