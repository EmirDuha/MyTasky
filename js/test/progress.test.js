// ===== TESTS: PROGRESS =====
// XP, levels, medals, the Progress tab and the orange tree.
// Runs inside tests.js (open the app as index.html?test); the helpers come from there.

testArea(async ({ q, qa, shown, check, eq, sleep, dayKey, click, view, card, task, until, announced, addTask, reset, section, counts, real }) => {
    section('XP & levels');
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

    section('Medals');
    // a brand-new start: the example tasks (one of them already ticked) give nothing away
    reset();
    state = ensureLists({ dark: false, tasks: welcomeTasks() }); rewardQueue.length = 0; q('#rewardPop').textContent = ''; commit();
    eq('first run: the starting categories are Casual, Project and Study', Object.keys(state.catColors), ['Casual', 'Project', 'Study']);
    check('first run: the example tasks earn no XP and no medal', totalXp() === 0 && !Object.keys(state.medals).length && !announced('medal'));
    click(card('Welcome to your task manager 🍊').querySelector('[data-a=toggle]'));
    check('...not even when you tick one yourself', totalXp() === 0 && !state.medals.first && task('Welcome to your task manager 🍊').pts == null);
    addTask('My first real task'); click(card('My first real task').querySelector('[data-a=toggle]'));
    check('your own first task is the one that wins Quick Start', state.medals.first && totalXp() === 100);
    reset();
    check('no medals at the start', !Object.keys(state.medals).length);
    addTask('M1', { due: dayKey(3) }); click(card('M1').querySelector('[data-a=toggle]'));
    check('first task finished: Quick Start', state.medals.first);
    check('...announced', announced('New medal: Quick Start'));
    const st = rewardStats();
    eq('finishing before its date counts for Early Bird, on time and same day', [st.early, st.onTime, st.sameDay], [1, 1, 1]);
    ['M2', 'M3', 'M4', 'M5'].forEach(n => addTask(n));
    ['M2', 'M3', 'M4', 'M5'].forEach(n => click(card(n).querySelector('[data-a=toggle]')));
    check('every task on a list of 5 done: Clean Slate', state.medals.clean);
    const firstWon = state.medals.first;
    click(card('M1').querySelector('[data-a=toggle]'));
    eq('a medal stays once won', state.medals.first, firstWon);

    // the secret logo medal
    const logoImg = q('header .logo'), realNow = Date.now;
    let fakeNow = realNow();
    Date.now = () => fakeNow;
    const clickLogo = (gap = 200) => { fakeNow += gap; logoImg.click(); };
    for (let i = 0; i < 9; i++) clickLogo();
    check('9 quick clicks on the logo: not yet', !state.medals.logo);
    clickLogo(1500);
    for (let i = 0; i < 8; i++) clickLogo();
    check('a pause starts the count over (1 + 8 clicks: still no)', !state.medals.logo);
    clickLogo();
    check('10 clicks back to back: You Can\'t Eat That', state.medals.logo && state.logoEaten && announced("New medal: You Can't Eat That"));
    const logoWon = state.medals.logo; logoCount = 0;
    for (let i = 0; i < 12; i++) clickLogo();
    check('...after that the clicks aren\'t counted any more', logoCount === 0 && state.medals.logo === logoWon);
    Date.now = realNow;
    const logoMedal = MEDALS.find(x => x.id === 'logo');
    check('...once won, its tile shows its name', medalTile(logoMedal, rewardStats()).includes('Eat That'));
    delete state.medals.logo;
    check('before that it is a hidden secret', medalTile(logoMedal, rewardStats()).includes('Secret medal') && !medalTile(logoMedal, rewardStats()).includes('Eat'));
    state.medals.logo = logoWon;

    // more secret medals
    reset();
    const tomorrow = dayKey(1);
    addTask('Fire 1', { prio: '3', due: tomorrow }); addTask('Fire 2', { prio: '3', due: tomorrow });
    addTask('Fire 3', { prio: '3', due: dayKey(2) }); addTask('Fire 4', { prio: '2', due: tomorrow });
    check('2 Emergency tasks due tomorrow (+ one due later, + an Important one): not yet', !state.medals.fine);
    state.tasks.push({ id: 'f5', title: 'Fire 5', done: true, prio: 3, cat: 'Casual', due: tomorrow }); commit();
    check('...a third one that is already done doesn\'t count', !state.medals.fine);
    addTask('Fire 6', { prio: '3', due: tomorrow });
    check('3 open Emergency tasks all due tomorrow: Everything Is Fine', state.medals.fine && announced('New medal: Everything Is Fine'));
    reset();
    state.tasks = [{ id: 'lp', title: 'Leap', done: true, prio: 0, cat: 'Casual', due: '', created: 1, pts: 100, doneAt: new Date(2028, 1, 28, 12).getTime() }];
    commit();
    check('finished on February 28: no frog', !state.medals.leap);
    state.tasks[0].doneAt = new Date(2028, 1, 29, 12).getTime(); commit();
    check('finished on February 29: Leap of Faith', state.medals.leap);
    reset();
    const realTm = JSON.parse(JSON.stringify(tm));
    tm.cd.duration = 4 * 3600000; tm.cd.running = true; tm.cd.endAt = Date.now() - 1; cdFinish(); await sleep(400);
    check('a 4-hour timer running out: not yet', !state.medals.timelord && !state.timeLord);
    tm.cd.duration = 5 * 3600000; tm.cd.running = true; tm.cd.endAt = Date.now() - 1; cdFinish(); await sleep(400);
    check('a 5-hour timer running out: Time Lord', state.medals.timelord && state.timeLord);
    tm = realTm; saveTimer(); renderTimer();
    check('all the new ones are secret until won', ['leap', 'fine', 'timelord'].every(id => MEDALS.find(m => m.id === id).secret));

    // medals with drawn art instead of a plain emoji
    const tileOf = id => { const m = MEDALS.find(x => x.id === id); return medalTile(m, rewardStats()); };
    check('Fifty... Fifty!: three oranges', (tileOf('t50').match(/🍊/g) || []).length === 3 && tileOf('t50').includes('m-trio'));
    check('Centurion: a golden orange', tileOf('t100').includes('m-gold'));
    state.medals.logo = Date.now();
    check('You Can\'t Eat That: the logo itself (once won)', tileOf('logo').includes('img/logo.svg'));
    delete state.medals.logo;
    check('...and still a secret before that', !tileOf('logo').includes('img/logo.svg'));

    section('Progress tab');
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

    section('Orange tree');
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
    check('...and says what comes next, with the right "a"/"an"', q('#treeInfo').textContent.includes('becomes an orange tree at level 50'), q('#treeInfo').textContent);
    let xpGold = 0; for (let L = 1; L < 100; L++) xpGold += levelCost(L);
    state.bank.xp = xpGold; commit();
    check('level 100: a golden tree with twinkles', q('#treeSpot svg').classList.contains('gold') && qa('#treeSpot .t-twinkle').length > 0);
    state.bank.xp = 0;
    click('#statScope [data-scope="active"]'); view('tasks');
});