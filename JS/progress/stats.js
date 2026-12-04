// ===== STATS =====
// Two donut charts (tasks by category, tasks by priority), each with a legend that lists
// name, count and share — so close values can be read exactly, not just guessed by angle.
// Clicking a slice or row opens the Tasks view filtered to it.
// Scope: Active (open tasks) · Completed (done + archived) · All.
// Below them: a routine heatmap — one square per day for the last 26 weeks.
// Uses core.js (state, $, esc, renderers, PRIO, dateKey, mondayIndex, setView, toast),
// categories.js (catColor) and tasks.js (daysLate, setFilter, catFilter, query).

let statsScope = 'active';
let statsMode = 'charts';   // 'charts' or 'progress' (the 🏆 button on the right: level & medals, see progress.js)

// priority slices in a fixed order, colored like the priority tags
const PRIO_SLICES = [
    { key: 3, label: PRIO[3], color: 'var(--prio-3)' },
    { key: 2, label: PRIO[2], color: 'var(--prio-2)' },
    { key: 1, label: PRIO[1], color: 'var(--prio-1)' },
    { key: 0, label: 'No priority', color: 'var(--prio-0)' }
];

function statsTasks() {
    const open = state.tasks.filter(t => !t.done);
    const finished = [...state.tasks.filter(t => t.done), ...state.archive];
    return statsScope === 'active' ? open : statsScope === 'done' ? finished : [...open, ...finished];
}

function renderStats() {
    hideStatTip();                       // the charts are redrawn, so any hover is over
    const open = state.tasks.filter(t => !t.done);
    $('statActive').textContent = open.length;
    $('statLate').textContent = open.filter(t => daysLate(t) > 0).length;
    $('statDone').textContent = state.tasks.filter(t => t.done).length + state.archive.length;
    const charts = statsMode === 'charts';
    document.querySelectorAll('.scope-btn').forEach(b => b.classList.toggle('on', charts && b.dataset.scope === statsScope));
    $('progressBtn').classList.toggle('on', !charts);
    $('statCharts').hidden = !charts;
    $('progressPanel').hidden = charts;
    if (!charts) return renderGrowth();

    const tasks = statsTasks();
    const byCat = Object.keys(state.catColors)
        .map(c => ({ key: c, label: c, color: catColor(c), count: tasks.filter(t => t.cat === c).length }))
        .filter(s => s.count).sort((a, b) => b.count - a.count);      // largest first; color stays the category's
    const byPrio = PRIO_SLICES.map(s => ({ ...s, count: tasks.filter(t => (t.prio || 0) === s.key).length })).filter(s => s.count);

    $('statCat').innerHTML = chartCard('By category', byCat, tasks.length);
    $('statPrio').innerHTML = chartCard('By priority', byPrio, tasks.length);
    renderHeatmap();
}

// ----- one card: donut + legend -----
function chartCard(title, slices, total) {
    if (!total) return `<h3 class="chart-title">${title}</h3><div class="empty chart-empty"><div><img class="empty-ico" src="img/stats.svg" alt=""></div>No tasks here yet.</div>`;
    return `<h3 class="chart-title">${title}</h3>
      <p class="chart-hint">Click a slice to see those tasks</p>
      <div class="chart-body">
        <div class="donut-wrap">
          ${donut(slices, total)}
          <div class="donut-center"><b>${total}</b><small>${total === 1 ? 'task' : 'tasks'}</small></div>
        </div>
        <ul class="legend">${slices.map((s, i) => `
          <li class="legend-row" data-i="${i}" data-key="${esc(s.key)}" title="Show these tasks">
            <i class="swatch" style="--c:${s.color}"></i>
            <span class="legend-name">${esc(s.label)}</span>
            <b class="legend-count">${s.count}</b>
            <span class="legend-pct">${pct(s.count, total)}</span>
            <span class="legend-go">›</span>
          </li>`).join('')}
        </ul>
      </div>`;
}
const pct = (n, total) => Math.round(n / total * 100) + '%';

// ring of slices; a thin card-colored gap separates neighbours
function donut(slices, total) {
    const R = 80, r = 52, C = 90;                                   // outer / inner radius, center
    const pt = (rad, a) => `${(C + rad * Math.sin(a)).toFixed(2)} ${(C - rad * Math.cos(a)).toFixed(2)}`;
    let start = 0;
    const paths = slices.map((s, i) => {
        const sweep = s.count / total * Math.PI * 2, end = start + sweep, mid = start + sweep / 2;
        let d;
        if (slices.length === 1) {                                  // a full ring: two half circles each way
            d = `M${pt(R, 0)} A${R} ${R} 0 1 1 ${pt(R, Math.PI)} A${R} ${R} 0 1 1 ${pt(R, 0)} Z
                 M${pt(r, 0)} A${r} ${r} 0 1 0 ${pt(r, Math.PI)} A${r} ${r} 0 1 0 ${pt(r, 0)} Z`;
        } else {
            const big = sweep > Math.PI ? 1 : 0;
            d = `M${pt(R, start)} A${R} ${R} 0 ${big} 1 ${pt(R, end)} L${pt(r, end)} A${r} ${r} 0 ${big} 0 ${pt(r, start)} Z`;
        }
        start = end;
        return `<path class="slice" data-i="${i}" data-key="${esc(s.key)}" d="${d}" fill-rule="evenodd" style="--c:${s.color};--dx:${(Math.sin(mid) * 4).toFixed(2)}px;--dy:${(-Math.cos(mid) * 4).toFixed(2)}px"></path>`;
    }).join('');
    return `<svg class="donut" viewBox="0 0 180 180" role="img" aria-label="${slices.map(s => `${s.label} ${s.count}`).join(', ')}">${paths}</svg>`;
}

// ----- tooltip (shared by the charts and the heatmap) -----
function showStatTip(html, e) {
    const tip = $('statTip');
    tip.innerHTML = html; tip.hidden = false;
    // just above the pointer, so it never covers what you're looking at
    const box = $('statsView').getBoundingClientRect();
    tip.style.left = (e.clientX - box.left + 12) + 'px';
    tip.style.top = (e.clientY - box.top - tip.offsetHeight - 12) + 'px';
}
function hideStatTip() { $('statTip').hidden = true; }

// ----- hover: slice and legend row light up together -----
function statsHover(card, i, e) {
    card.querySelectorAll('.slice, .legend-row').forEach(el => el.classList.toggle('hot', i !== null && el.dataset.i === String(i)));
    card.classList.toggle('hovering', i !== null);
    if (i === null) return hideStatTip();
    const row = card.querySelector(`.legend-row[data-i="${i}"]`), n = row.querySelector('.legend-count').textContent;
    showStatTip(`<i class="swatch" style="--c:${row.querySelector('.swatch').style.getPropertyValue('--c')}"></i>
        <b>${row.querySelector('.legend-name').textContent}</b>
        <span>${n} ${n === '1' ? 'task' : 'tasks'} · ${row.querySelector('.legend-pct').textContent}</span>`, e);
}
['statCat', 'statPrio'].forEach(id => {
    const card = $(id);
    card.addEventListener('mousemove', e => {
        const hit = e.target.closest('.slice, .legend-row');
        statsHover(card, hit ? +hit.dataset.i : null, e);
    });
    card.addEventListener('mouseleave', e => statsHover(card, null, e));
    card.addEventListener('click', e => {
        const hit = e.target.closest('.slice, .legend-row');
        if (hit) openFiltered(id === 'statCat' ? 'cat' : 'prio', hit.dataset.key);
    });
});

// ----- click → Tasks view filtered to that category / priority -----
function openFiltered(kind, key) {
    if (kind === 'cat' && !state.tasks.some(t => t.cat === key))
        return toast(`No ${key} tasks in your list — they're all in the archive`, false);
    if (kind === 'prio' && !state.tasks.some(t => String(t.prio || 0) === key))
        return toast('No tasks with this priority in your list — they\'re all in the archive', false);
    query = ''; $('search').value = '';
    catFilter = kind === 'cat' ? key : 'All';
    setView('tasks');
    setFilter(kind === 'prio' ? key : 'all');      // redraws the list with both filters
    window.scrollTo({ top: $('chips').getBoundingClientRect().top + window.scrollY - 20, behavior: calm() ? 'auto' : 'smooth' });
}

// ----- routine heatmap: one square per day, darker = more of that day's routines done -----
const HM_WEEKS = 26;
function renderHeatmap() {
    const box = $('statHeat'), rs = state.routines;
    if (!rs.length) {
        box.innerHTML = `<h3 class="chart-title">Routine activity</h3><div class="empty chart-empty"><div><img class="empty-ico" src="img/routine.svg" alt=""></div>Add routines to see your activity here.</div>`;
        return;
    }
    const today = dateKey(), start = new Date(); start.setHours(0, 0, 0, 0);
    start.setDate(start.getDate() - mondayIndex(start) - (HM_WEEKS - 1) * 7);   // Monday, 26 weeks ago

    let cells = '', months = '', perfect = 0, active = 0, lastMonth = -1;
    for (let w = 0; w < HM_WEEKS; w++) {
        const weekStart = new Date(start); weekStart.setDate(start.getDate() + w * 7);
        const m = weekStart.getMonth();
        months += `<span>${m !== lastMonth ? weekStart.toLocaleDateString('en-US', { month: 'short' }) : ''}</span>`;
        lastMonth = m;
        for (let d = 0; d < 7; d++) {
            const day = new Date(weekStart); day.setDate(weekStart.getDate() + d);
            const k = dateKey(day);
            if (k > today) { cells += '<i class="hm-cell future"></i>'; continue; }
            const existing = rs.filter(r => r.created <= k);
            if (!existing.length) { cells += `<i class="hm-cell none" data-day="${k}"></i>`; continue; }
            const done = existing.filter(r => r.done[k]).length;
            const level = done ? Math.ceil(done / existing.length * 4) : 0;   // 0 … 4
            if (done) active++;
            if (done === existing.length) perfect++;
            cells += `<i class="hm-cell l${level}${k === today ? ' today' : ''}" data-day="${k}" data-done="${done}" data-of="${existing.length}"></i>`;
        }
    }
    box.innerHTML = `
      <h3 class="chart-title">Routine activity</h3>
      <p class="chart-hint">Last 6 months · ${perfect} perfect ${perfect === 1 ? 'day' : 'days'} · ${active} ${active === 1 ? 'day' : 'days'} with at least one routine</p>
      <div class="hm-scroll">
        <div class="hm">
          <div class="hm-days"><span>Mon</span><span></span><span>Wed</span><span></span><span>Fri</span><span></span><span></span></div>
          <div class="hm-main">
            <div class="hm-months">${months}</div>
            <div class="hm-grid">${cells}</div>
          </div>
        </div>
      </div>
      <div class="hm-legend">Less ${[0, 1, 2, 3, 4].map(l => `<i class="hm-cell l${l}"></i>`).join('')} More</div>`;
    const scroller = box.querySelector('.hm-scroll'); scroller.scrollLeft = scroller.scrollWidth;   // newest weeks in view
}
$('statHeat').addEventListener('mousemove', e => {
    const c = e.target.closest('.hm-cell[data-day]');
    if (!c) return hideStatTip();
    const date = new Date(c.dataset.day + 'T00:00').toLocaleDateString('en-US', { weekday: 'short', day: 'numeric', month: 'short' });
    showStatTip(`<b>${date}</b><span>${c.classList.contains('none') ? 'no routines yet' : `${c.dataset.done}/${c.dataset.of} routines`}</span>`, e);
});
$('statHeat').addEventListener('mouseleave', hideStatTip);

$('statScope').addEventListener('click', e => {
    const b = e.target.closest('.scope-btn'); if (!b) return;
    if (statsMode !== 'charts' || statsScope !== b.dataset.scope) sfx('tab');
    statsScope = b.dataset.scope; statsMode = 'charts'; renderStats();
});

// 🏆 Progress: opens like its own tab in place of the charts; picking a scope goes back to the charts
function openProgress() { statsMode = 'progress'; renderStats(); }
$('progressBtn').addEventListener('click', () => { if (statsMode !== 'progress') sfx('tab'); openProgress(); });
// the level next to the title takes you there too
$('lvlBadge').addEventListener('click', () => { setView('stats'); openProgress(); });

renderers.push(renderStats);          // first drawn with everything else when the app starts (main.js)