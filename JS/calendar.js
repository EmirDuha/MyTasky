// ===== CALENDAR =====
// Month view opened from the header. Days with due tasks show their number in a
// category color; hovering lists every task due that day.
// Color rule: highest priority wins; on a tie, the alphabetically first title wins.
// Uses core.js (state, $, esc, renderers, dateKey, mondayIndex, WEEKDAYS, prioTag), categories.js (catColor)
// and effects.js (popOpen, popClose).

let calMonth = new Date();


// tasks grouped by due date, each list ordered: priority high→low, then title A→Z
function tasksByDay() {
    const map = {};
    state.tasks.filter(t => t.due).forEach(t => (map[t.due] = map[t.due] || []).push(t));
    Object.values(map).forEach(list => list.sort((a, b) =>
        (b.prio || 0) - (a.prio || 0) || a.title.localeCompare(b.title, undefined, { sensitivity: 'base' })));
    return map;
}

function renderCalendar() {
    const y = calMonth.getFullYear(), m = calMonth.getMonth();
    $('calTitle').textContent = calMonth.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });

    const first = new Date(y, m, 1);
    const lead = mondayIndex(first);                    // days shown from the previous month
    const weeks = Math.ceil((lead + new Date(y, m + 1, 0).getDate()) / 7);
    const today = dateKey(), byDay = tasksByDay();

    let html = WEEKDAYS.map(d => `<div class="cal-wd">${d}</div>`).join('');
    for (let i = 0; i < weeks * 7; i++) {
        const d = new Date(y, m, 1 - lead + i), k = dateKey(d), list = byDay[k];
        const cls = ['cal-day', d.getMonth() !== m && 'out', k === today && 'today', list && 'has'].filter(Boolean).join(' ');
        html += `<div class="${cls}" data-day="${k}" ${list ? `style="--c:${catColor(list[0].cat)}"` : ''}>${d.getDate()}</div>`;
    }
    $('calGrid').innerHTML = html;
    hideTip();
}

// hover tooltip
function showTip(cell) {
    const list = tasksByDay()[cell.dataset.day]; if (!list) return hideTip();
    const tip = $('calTip');
    const date = new Date(cell.dataset.day + 'T00:00').toLocaleDateString('en-US', { weekday: 'short', day: 'numeric', month: 'short' });
    tip.innerHTML = `<div class="tip-date">${date}</div>` + list.map(t => `
      <div class="tip-item ${t.done ? 'done' : ''}">
        <i class="dot" style="--c:${catColor(t.cat)}"></i><span class="tip-title">${esc(t.title)}</span>
        ${prioTag(t.prio)}
      </div>`).join('');
    tip.hidden = false;
    // center under the day, kept inside the calendar box
    const box = tip.offsetParent, half = tip.offsetWidth / 2;
    const x = Math.min(Math.max(cell.offsetLeft + cell.offsetWidth / 2, half + 8), box.clientWidth - half - 8);
    tip.style.left = x + 'px';
    tip.style.top = cell.offsetTop + cell.offsetHeight + 6 + 'px';
}
function hideTip() { $('calTip').hidden = true; }

$('calGrid').addEventListener('mouseover', e => { const c = e.target.closest('.cal-day.has'); c ? showTip(c) : hideTip(); });
$('calGrid').addEventListener('mouseleave', hideTip);

// open / navigate / close
$('calBtn').addEventListener('click', () => { calMonth = new Date(); renderCalendar(); popOpen($('calDialog'), $('calBtn')); });
$('calPrev').addEventListener('click', () => { calMonth = new Date(calMonth.getFullYear(), calMonth.getMonth() - 1, 1); renderCalendar(); });
$('calNext').addEventListener('click', () => { calMonth = new Date(calMonth.getFullYear(), calMonth.getMonth() + 1, 1); renderCalendar(); });
$('calToday').addEventListener('click', () => { calMonth = new Date(); renderCalendar(); });
$('calClose').addEventListener('click', () => popClose($('calDialog')));
$('calDialog').addEventListener('click', e => { if (e.target === $('calDialog')) popClose($('calDialog')); }); // backdrop

// keep it fresh if tasks change while it's open
renderers.push(() => { if ($('calDialog').open) renderCalendar(); });