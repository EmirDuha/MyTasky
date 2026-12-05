// ===== TESTS: ROUTINES =====
// The weekly grid and streaks.
// Runs inside tests.js (open the app as index.html?test); the helpers come from there.

testArea(async ({ q, qa, shown, check, fxCheck, eq, dayKey, click, view, until, inlineEdit, reset, section, counts }) => {
    section('Routines');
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
    await until(() => !state.routines.some(r => r.id === 'r2'), 5000);
    check('delete routine', !state.routines.some(r => r.id === 'r2'));

    section('Streaks');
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
    fxCheck('flame is animated', getComputedStyle(streakOf('s1').querySelector('.flame')).animationName === 'flicker');
    click(q(`li.routine[data-id="s1"] .r-dot.open`));
    eq('ticking today extends it', streakOf('s1')?.textContent, '🔥 4');
    click(q(`li.routine[data-id="s1"] .r-dot.marked`));
    eq('unticking today goes back', streakOf('s1')?.textContent, '🔥 3');
});