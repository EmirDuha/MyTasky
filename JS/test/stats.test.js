// ===== TESTS: STATS =====
// Tiles, donut charts (and jumping from a slice to the task list), the routine heatmap.
// Runs inside tests.js (open the app as MyTasky.html?test); the helpers come from there.

testArea(async ({ q, qa, shown, check, eq, dayKey, click, view, titles, task, typeInto, reset, section, counts }) => {
    section('Stats');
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
    eq('NP shown as "No Priority"', legend('statPrio').map(r => r[0]), ['Emergency', 'Important', 'Whatever', 'No Priority']);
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

    section('Stats → Tasks');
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

    section('Routine heatmap');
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
});
