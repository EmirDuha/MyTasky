// ===== ROUTINES =====
// Daily habits checked off per day, shown as a Mon–Sun attendance grid.
// state.routines = [{ id, title, created: 'YYYY-MM-DD', done: { 'YYYY-MM-DD': true } }]
// Uses core.js (state, $, esc, uid, commit, renderers, dateKey, mondayIndex, WEEKDAYS, editInline)
// and effects.js (breakAll).
// Texts go through i18n.js (T).

let weekOffset = 0; // 0 = this week, -1 = last week, ...

function weekDays(offset) {
    const start = new Date(); start.setHours(0, 0, 0, 0);
    start.setDate(start.getDate() - mondayIndex(start) + offset * 7); // back to Monday
    return Array.from({ length: 7 }, (_, i) => { const d = new Date(start); d.setDate(start.getDate() + i); return d; });
}

// what a circle means for a routine on a given day:
// today: 'open' (empty, clickable) or 'marked' (orange)
// past days are locked in when the day ends: 'done' (green) or 'missed' (red)
function dayState(r, key, today) {
    if (key < r.created) return 'none';           // routine didn't exist yet
    if (key > today) return 'future';
    if (key === today) return r.done[key] ? 'marked' : 'open';
    return r.done[key] ? 'done' : 'missed';
}
const isDone = s => s === 'done' || s === 'marked';
// how each day is described when you hover it
const DAY_WORDS = { done: T('done'), marked: T('done'), missed: T('missed'), open: T('not done yet'), future: T('still to come'), none: T('before this routine') };

// done / missed since the routine was created (today counts only once it's done)
function allTimeStats(r) {
    const today = dateKey();
    let done = 0, missed = 0;
    for (const d = new Date(r.created + 'T00:00'); dateKey(d) <= today; d.setDate(d.getDate() + 1)) {
        const s = dayState(r, dateKey(d), today);
        if (isDone(s)) done++; else if (s === 'missed') missed++;
    }
    return { done, missed };
}

// 🔥 streak: days in a row done, up to today. Until today is ticked the streak still
// counts from yesterday — it only breaks once a day ends without a tick.
function streaks(r) {
    const today = dateKey(), d = new Date();
    if (!r.done[today]) d.setDate(d.getDate() - 1);
    let current = 0;
    for (; dateKey(d) >= r.created && r.done[dateKey(d)]; d.setDate(d.getDate() - 1)) current++;
    let best = 0, run = 0;
    for (const x = new Date(r.created + 'T00:00'); dateKey(x) <= today; x.setDate(x.getDate() + 1)) {
        run = r.done[dateKey(x)] ? run + 1 : 0;
        best = Math.max(best, run);
    }
    return { current, best };
}

function renderRoutines() {
    const today = dateKey(), days = weekDays(weekOffset), keys = days.map(d => dateKey(d));
    const fmt = d => fmtDate(d, { day: 'numeric', month: 'short' });

    $('routineBadge').textContent = state.routines.filter(r => dayState(r, today, today) === 'open').length || '';
    $('weekLabel').textContent = `${fmt(days[0])} – ${fmt(days[6])}` + (weekOffset === 0 ? ' · ' + T('This week') : '');
    $('weekNext').disabled = weekOffset >= 0;

    if (!state.routines.length) {
        $('routineGrid').innerHTML = emptyState('routine.svg', T('No routines yet. Add something you want to do every day!'));
        return;
    }

    const head = `<div class="r-row r-head"><span></span>${days.map((d, i) =>
        `<span class="r-day ${keys[i] === today ? 'today' : ''}"><b>${WEEKDAYS[i]}</b><small>${d.getDate()}</small></span>`).join('')}
        <span class="r-score">${T('Week')}</span></div>`;

    const rows = state.routines.map(r => {
        const states = keys.map(k => dayState(r, k, today));
        const counted = states.filter(s => isDone(s) || s === 'missed').length;
        const doneWeek = states.filter(isDone).length;
        const all = allTimeStats(r), streak = streaks(r);
        const cells = keys.map((k, i) => {
            const s = states[i], off = s !== 'open' && s !== 'marked'; // only today is clickable
            return `<button class="r-dot ${s}" data-day="${k}" ${off ? 'disabled' : ''} title="${WEEKDAYS[i]} · ${DAY_WORDS[s]}">${isDone(s) ? '✓' : ''}</button>`;
        }).join('');
        return `<li class="r-row routine" data-id="${r.id}">
          <div class="r-name"><span class="title" title="${T('Double-click to rename')}">${esc(r.title)}</span>
            ${streak.current ? `<span class="streak" title="${T('{n} days in a row · best {best}', { n: streak.current, best: streak.best })}"><i class="flame">🔥</i> ${streak.current}</span>` : ''}
            <button class="act" data-a="rdel" title="${T('Delete routine')}">🗑</button></div>
          ${cells}
          <div class="r-score"><b>${counted ? `${doneWeek}/${counted}` : '–'}</b><small title="${T('All time')}">✓${all.done} ✗${all.missed}</small></div>
        </li>`;
    }).join('');

    $('routineGrid').innerHTML = head + `<ul class="r-list">${rows}</ul>`;
}

// add
$('routineForm').addEventListener('submit', e => {
    e.preventDefault();
    const input = $('routineTitle'), title = input.value.trim();
    if (!title) return input.focus();
    state.routines.push({ id: uid(), title: title.slice(0, 60), created: dateKey(), done: {} });
    sfx('create');
    input.value = ''; weekOffset = 0; commit(); input.focus();
});

// tick a day / delete a routine
$('routineGrid').addEventListener('click', async e => {
    const row = e.target.closest('li.routine'); if (!row) return;
    const r = state.routines.find(x => x.id === row.dataset.id); if (!r) return;
    const dot = e.target.closest('.r-dot');
    if (dot && !dot.disabled) {
        const k = dot.dataset.day;
        if (r.done[k]) delete r.done[k]; else r.done[k] = true;
        sfx(r.done[k] ? 'ding' : 'undo');
        commit();
    }
    if (e.target.closest('[data-a=rdel]')) {
        if (!await askConfirm(T('Its whole history and streak will be deleted too.'), { title: T('Delete "{name}"?', { name: r.title }), ok: T('Delete'), danger: true, from: e.target.closest('[data-a=rdel]') })) return;
        sfx('crack');
        breakAll([row], 0).then(() => { state.routines = state.routines.filter(x => x !== r); bankRoutine(r); commit(); });
    }
});

// rename on double-click
$('routineGrid').addEventListener('dblclick', e => {
    const el = e.target.closest('.r-name .title'); if (!el) return;
    const r = state.routines.find(x => x.id === el.closest('li.routine').dataset.id);
    editInline(el, 60, v => { r.title = v; });
});

// week navigation
$('weekPrev').addEventListener('click', () => { weekOffset--; renderRoutines(); });
$('weekNext').addEventListener('click', () => { if (weekOffset < 0) { weekOffset++; renderRoutines(); } });

// (if the app stays open past midnight, main.js redraws everything for the new day)

renderers.push(renderRoutines);          // first drawn with everything else when the app starts (main.js)