// ===== ROUTINES =====
// Daily habits checked off per day, shown as a Mon–Sun attendance grid.
// state.routines = [{ id, title, created: 'YYYY-MM-DD', done: { 'YYYY-MM-DD': true } }]
// Uses helpers from MyTasky.js / effects.js: state, $, esc, uid, commit, renderers, breakCard.

const DOW = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
let weekOffset = 0; // 0 = this week, -1 = last week, ...

const pad = n => String(n).padStart(2, '0');
const dkey = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const todayKey = () => dkey(new Date());

function weekDays(offset) {
    const start = new Date(); start.setHours(0, 0, 0, 0);
    start.setDate(start.getDate() - (start.getDay() + 6) % 7 + offset * 7); // back to Monday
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

// done / missed since the routine was created (today counts only once it's done)
function allTimeStats(r) {
    const today = todayKey();
    let done = 0, missed = 0;
    for (const d = new Date(r.created + 'T00:00'); dkey(d) <= today; d.setDate(d.getDate() + 1)) {
        const s = dayState(r, dkey(d), today);
        if (isDone(s)) done++; else if (s === 'missed') missed++;
    }
    return { done, missed };
}

function renderRoutines() {
    if (!Array.isArray(state.routines)) state.routines = [];
    const today = todayKey(), days = weekDays(weekOffset), keys = days.map(dkey);
    const fmt = d => d.toLocaleDateString('en-US', { day: 'numeric', month: 'short' });

    $('routineBadge').textContent = state.routines.filter(r => dayState(r, today, today) === 'open').length || '';
    $('weekLabel').textContent = `${fmt(days[0])} – ${fmt(days[6])}` + (weekOffset === 0 ? ' · This week' : '');
    $('weekNext').disabled = weekOffset >= 0;

    if (!state.routines.length) {
        $('routineGrid').innerHTML = `<div class="empty"><div>🔁</div>No routines yet. Add something you want to do every day!</div>`;
        return;
    }

    const head = `<div class="r-row r-head"><span></span>${days.map((d, i) =>
        `<span class="r-day ${keys[i] === today ? 'today' : ''}"><b>${DOW[i]}</b><small>${d.getDate()}</small></span>`).join('')}
        <span class="r-score">Week</span></div>`;

    const rows = state.routines.map(r => {
        const states = keys.map(k => dayState(r, k, today));
        const counted = states.filter(s => isDone(s) || s === 'missed').length;
        const doneWeek = states.filter(isDone).length;
        const all = allTimeStats(r);
        const cells = keys.map((k, i) => {
            const s = states[i], off = s !== 'open' && s !== 'marked'; // only today is clickable
            return `<button class="r-dot ${s}" data-day="${k}" ${off ? 'disabled' : ''} title="${DOW[i]} · ${s}">${isDone(s) ? '✓' : ''}</button>`;
        }).join('');
        return `<li class="r-row routine" data-id="${r.id}">
          <div class="r-name"><span class="title" title="Double-click to rename">${esc(r.title)}</span>
            <button class="act" data-a="rdel" title="Delete routine">🗑</button></div>
          ${cells}
          <div class="r-score"><b>${counted ? `${doneWeek}/${counted}` : '–'}</b><small title="All time">✓${all.done} ✗${all.missed}</small></div>
        </li>`;
    }).join('');

    $('routineGrid').innerHTML = head + `<ul class="r-list">${rows}</ul>`;
}

// add
$('routineForm').addEventListener('submit', e => {
    e.preventDefault();
    const input = $('routineTitle'), title = input.value.trim();
    if (!title) return input.focus();
    state.routines.push({ id: uid(), title: title.slice(0, 60), created: todayKey(), done: {} });
    input.value = ''; weekOffset = 0; commit(); input.focus();
});

// tick a day / delete a routine
$('routineGrid').addEventListener('click', e => {
    const row = e.target.closest('li.routine'); if (!row) return;
    const r = state.routines.find(x => x.id === row.dataset.id); if (!r) return;
    const dot = e.target.closest('.r-dot');
    if (dot && !dot.disabled) {
        const k = dot.dataset.day;
        if (r.done[k]) delete r.done[k]; else r.done[k] = true;
        commit();
    }
    if (e.target.closest('[data-a=rdel]')) {
        if (!confirm(`Delete "${r.title}" and its whole history?`)) return;
        breakCard(row).then(() => { state.routines = state.routines.filter(x => x !== r); commit(); });
    }
});

// rename on double-click
$('routineGrid').addEventListener('dblclick', e => {
    const el = e.target.closest('.r-name .title'); if (!el) return;
    const r = state.routines.find(x => x.id === el.closest('li.routine').dataset.id);
    el.contentEditable = true; el.focus(); document.getSelection().selectAllChildren(el);
    const finish = keep => { el.contentEditable = false; const v = el.textContent.trim(); if (keep && v) r.title = v.slice(0, 60); commit(); };
    el.onkeydown = ev => { if (ev.key === 'Enter') { ev.preventDefault(); el.blur(); } if (ev.key === 'Escape') { el.onblur = null; finish(false); } };
    el.onblur = () => finish(true);
});

// week navigation
$('weekPrev').addEventListener('click', () => { weekOffset--; renderRoutines(); });
$('weekNext').addEventListener('click', () => { if (weekOffset < 0) { weekOffset++; renderRoutines(); } });

// if the app stays open past midnight, move "today" along
let shownDay = todayKey();
setInterval(() => { if (todayKey() !== shownDay) { shownDay = todayKey(); renderRoutines(); } }, 60000);

renderers.push(renderRoutines);
renderRoutines();