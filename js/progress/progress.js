// ===== PROGRESS =====
// The reward for getting things done: XP, levels and medals.
//   a finished task:            100 XP   (50 XP if it was finished after its date)
//   a routine day:               10 XP   once that day is over and it stayed done (the dot turned green)
// Levels: every level asks a bit more XP than the one before, up to level 100.
//         From level 100 on, every level costs the same.
//
// What is stored:
//   t.doneAt   when the task was ticked off (ms)      — removed again when it's un-ticked
//   t.pts      the XP it earned, fixed at that moment — so changing its date later doesn't change it
//   state.bank      { xp, tasks } that deleted tasks / routines had earned: deleting never takes XP away
//   state.medals    { medalId: time it was won }     — once won, a medal stays
//   state.seenLevel the highest level already celebrated
//   state.logoEaten the logo was clicked 10 times back to back (a secret medal)
//   state.timeLord  a 5-hour timer ran to its end (a secret medal; set by timer.js)
// Tasks finished before this existed have no doneAt: they count as 100 XP and towards the "finish N
// tasks" medals, but not towards medals about timing.
// Uses core.js (state, $, esc, dateKey, renderers, save, render), effects.js (celebrate),
// sounds.js (sfx) and routines.js (streaks).
// Texts go through i18n.js (T, Tn, num).

const XP_TASK = 100, XP_LATE = 50, XP_ROUTINE_DAY = 10, LEVEL_FLAT = 100, GOLD_LEVEL = 100;
// XP needed to go from level L to L + 1: 300, 360, 420 … then the same from level 100 on
const levelCost = L => 300 + 60 * (Math.min(L, LEVEL_FLAT) - 1);

// ----- stamping: on every commit, before saving (see the hooks below) -----
// whatever way a task got ticked (its button, its last subtask, bulk Done, ...) it gets its time and XP here
function stampDone() {
    const now = Date.now(), today = dateKey();
    [...state.tasks, ...state.archive].forEach(t => {
        if (t.welcome) return;          // the first-run example tasks earn nothing (core.js → welcomeTasks)
        if (t.done && t.pts == null) { t.doneAt = now; t.pts = t.due && today > t.due ? XP_LATE : XP_TASK; }
        if (!t.done && (t.pts != null || t.doneAt != null)) { delete t.pts; delete t.doneAt; }
    });
}

// deleting keeps what was earned: the XP moves into the bank (sign -1 takes it back out, for Undo)
function bankTasks(tasks, sign = 1) {
    tasks.forEach(t => { if (t.done && t.pts) { state.bank.xp += sign * t.pts; state.bank.tasks += sign; } });
}
function bankRoutine(r) { state.bank.xp += routineDays(r) * XP_ROUTINE_DAY; }

// ----- counting -----
// routine days that are over and stayed done
function routineDays(r) { const today = dateKey(); return Object.keys(r.done).filter(k => r.done[k] && k < today && k >= r.created).length; }
function totalXp() {
    const tasks = [...state.tasks, ...state.archive].reduce((sum, t) => sum + (t.done && t.pts ? t.pts : 0), 0);
    const routines = state.routines.reduce((sum, r) => sum + routineDays(r) * XP_ROUTINE_DAY, 0);
    return tasks + routines + state.bank.xp;
}
// level, XP gathered inside this level, XP this level needs
function levelOf(xp) {
    let level = 1, need = levelCost(1);
    while (xp >= need) { xp -= need; level++; need = levelCost(level); }
    return { level, into: xp, need };
}

function tomorrowKey() { const d = new Date(); d.setDate(d.getDate() + 1); return dateKey(d); }

// numbers the medals are measured against
function rewardStats() {
    const all = [...state.tasks, ...state.archive].filter(t => !t.welcome), done = all.filter(t => t.done);
    const real = state.tasks.filter(t => !t.welcome);
    const timed = done.filter(t => t.doneAt), day = t => dateKey(new Date(t.doneAt));
    const onTime = timed.filter(t => t.due && day(t) <= t.due);
    // longest run of days with at least one task finished
    const days = [...new Set(timed.map(day))].sort();
    let streak = 0, run = 0, prev = null;
    days.forEach(k => {
        const p = new Date(k + 'T00:00'); p.setDate(p.getDate() - 1);
        run = prev === dateKey(p) ? run + 1 : 1; prev = k; streak = Math.max(streak, run);
    });
    return {
        finished: done.length + state.bank.tasks,
        early: timed.filter(t => t.due && day(t) < t.due).length,
        onTime: onTime.length,
        fire: onTime.filter(t => t.prio === 3).length,
        sameDay: timed.filter(t => t.created && day(t) === dateKey(new Date(t.created))).length,
        clean: real.length >= 5 && real.every(t => t.done) ? 1 : 0,
        streak,
        routine: Math.max(0, ...state.routines.map(r => streaks(r).best)),
        night: timed.some(t => new Date(t.doneAt).getHours() < 5) ? 1 : 0,
        logo: state.logoEaten ? 1 : 0,
        leap: timed.some(t => { const d = new Date(t.doneAt); return d.getMonth() === 1 && d.getDate() === 29; }) ? 1 : 0,
        fine: state.tasks.filter(t => !t.done && t.prio === 3 && t.due === tomorrowKey()).length,
        timeLord: state.timeLord ? 1 : 0,
        level: levelOf(totalXp()).level
    };
}

// ----- medals -----
// goal: the number to reach; of: which number from rewardStats() counts; secret: hidden until won
// icon: an emoji (also used in the pop-up text); art (optional) draws something else on the tile — see medalArt()
const MEDALS = [
    { id: 'first', icon: '🌱', name: T('Quick Start'), desc: T('Finish your first task'), goal: 1, of: 'finished' },
    { id: 't10', icon: '🍊', name: T('Gettin\' Juicy'), desc: T('Finish 10 tasks'), goal: 10, of: 'finished' },
    { id: 't50', icon: '🍊', art: 'trio', name: T('Fifty... Fifty!'), desc: T('Finish 50 tasks'), goal: 50, of: 'finished' },
    { id: 't100', icon: '🍊', art: 'gold', name: T('Centurion'), desc: T('Finish 100 tasks'), goal: 100, of: 'finished' },
    { id: 't500', icon: '🚀', name: T('Sensei'), desc: T('Finish 500 tasks'), goal: 500, of: 'finished' },
    { id: 't1000', icon: '🐐', name: T('GOAT of Tasking'), desc: T('Finish 1000 tasks'), goal: 1000, of: 'finished' },
    { id: 'early', icon: '🐦', name: T('Not Hanging Around'), desc: T('Finish 10 tasks before their date'), goal: 10, of: 'early' },
    { id: 'ontime', icon: '⏰', name: T('Right on Time'), desc: T('Finish 25 dated tasks on time'), goal: 25, of: 'onTime' },
    { id: 'sameday', icon: '⚡', name: T('Non-damaged Brain'), desc: T('Finish 10 tasks on the day you added them'), goal: 10, of: 'sameDay' },
    { id: 'fire', icon: '🧯', name: T('Firefighter'), desc: T('Finish 10 Emergency tasks on time'), goal: 10, of: 'fire' },
    { id: 'clean', icon: '✨', name: T('All Over'), desc: T('Tick off every task on a list of 5 or more'), goal: 1, of: 'clean' },
    { id: 'streak7', icon: '🔥', name: T('On a Roll'), desc: T('Finish a task 7 days in a row'), goal: 7, of: 'streak' },
    { id: 'streak30', icon: '☄️', name: T('We Busy'), desc: T('Finish a task 30 days in a row'), goal: 30, of: 'streak' },
    { id: 'habit7', icon: '🔁', name: T('Not a Quitter'), desc: T('Keep a routine 7 days in a row'), goal: 7, of: 'routine' },
    { id: 'habit30', icon: '🏅', name: T('Power of Will'), desc: T('Keep a routine 30 days in a row'), goal: 30, of: 'routine' },
    { id: 'lv10', icon: '⭐', name: T('1UP'), desc: T('Reach level 10'), goal: 10, of: 'level' },
    { id: 'lv25', icon: '🌟', name: T('Quarters'), desc: T('Reach level 25'), goal: 25, of: 'level' },
    { id: 'lv50', icon: '💫', name: T('International Orange'), desc: T('Reach level 50'), goal: 50, of: 'level' },
    { id: 'lv100', icon: '🏆', name: T('Grand Orange'), desc: T('Reach level 100'), goal: 100, of: 'level' },
    { id: 'night', icon: '🦉', name: T('Night Owl'), desc: T('Finish a task between midnight and 5 am'), goal: 1, of: 'night', secret: true },
    { id: 'logo', icon: '🍊', art: 'logo', name: T('You Can\'t Eat That'), desc: T('Click to the MyTasky Logo 10 times back to back'), goal: 1, of: 'logo', secret: true },
    { id: 'leap', icon: '🐸', name: T('Leap of Faith'), desc: T('Finish a task on February 29'), goal: 1, of: 'leap', secret: true },
    { id: 'fine', icon: '🔥', name: T('Everything Is Fine'), desc: T('Have 3 open Emergency tasks that are all due tomorrow'), goal: 3, of: 'fine', secret: true },
    { id: 'timelord', icon: '⏳', name: T('Hardworker or Jobless'), desc: T('Let a 5-hour timer run all the way to the end'), goal: 1, of: 'timeLord', secret: true }
];

// ----- the logo: click it 10 times back to back (each click within LOGO_GAP of the last) -----
// Counting stops for good once the medal is won.
const LOGO_CLICKS = 10, LOGO_GAP = 1000;     // ms
let logoCount = 0, logoLast = 0;
document.querySelector('header .logo').addEventListener('click', () => {
    if (state.medals.logo) return;
    const now = Date.now();
    logoCount = now - logoLast <= LOGO_GAP ? logoCount + 1 : 1;
    logoLast = now;
    if (logoCount >= LOGO_CLICKS) { logoCount = 0; state.logoEaten = true; commit(); }
});

// ----- on every commit (core.js): stamp finished tasks, check for medals/levels, then show what's new -----
let rewardNews = null;
beforeSave.push(() => { stampDone(); rewardNews = checkRewards(); });
afterRender.push(() => { if (rewardNews) { announce(rewardNews); rewardNews = null; } });

// ----- checking -----
// hands out new medals and notices a new level; returns what happened so it can be shown after drawing
function checkRewards() {
    const s = rewardStats(), level = s.level;
    const first = state.seenLevel == null;           // first look (new install / old data): nothing to celebrate yet
    const fresh = MEDALS.filter(m => !state.medals[m.id] && s[m.of] >= m.goal);
    fresh.forEach(m => state.medals[m.id] = Date.now());
    const up = !first && level > state.seenLevel ? level : 0;
    state.seenLevel = Math.max(state.seenLevel || 0, level);    // un-ticking doesn't make you level up twice
    return { first, up, fresh };
}

// level-ups and medals pop up under the header, one after the other
const rewardQueue = [];
let rewardTimer = null;
function announce({ first, up, fresh }) {
    if (first) { if (fresh.length) rewardQueue.push('🏅 ' + Tn(fresh.length, '{n} medal unlocked from your past work', '{n} medals unlocked from your past work')); }
    else {
        if (up) {
            rewardQueue.push('⭐ ' + T("Level up! You're now level {n}", { n: up }));
            setTimeout(() => sfx('levelup'), 350);     // after the tick's own sound
            celebrate($('lvlBadge'), 'small');
            const b = $('lvlBadge'); b.classList.remove('bump'); void b.offsetWidth; b.classList.add('bump');
        }
        fresh.forEach(m => rewardQueue.push(`${m.icon} ${T('New medal: {name}', { name: m.name })}`));
        if (fresh.length) setTimeout(() => sfx('medal'), up ? 1300 : 350);   // after the level-up fanfare if both
    }
    if (!rewardTimer) nextReward();
}
function nextReward() {
    const pop = $('rewardPop'), msg = rewardQueue.shift();
    if (!msg) { pop.classList.remove('show'); rewardTimer = null; return; }
    pop.textContent = msg; pop.hidden = false;
    pop.classList.remove('show'); void pop.offsetWidth; pop.classList.add('show');
    rewardTimer = setTimeout(nextReward, 3200);
}

// ----- drawing -----
function renderGrowth() {
    const xp = totalXp(), { level, into, need } = levelOf(xp);
    $('lvlBadge').textContent = T('Lv {n}', { n: level });
    $('lvlBadge').classList.toggle('gold', level >= GOLD_LEVEL);     // level 100 and up: the badge (and the big circle) turn gold
    $('lvlBadge').title = T('Level {n} · {xp} XP — see your progress', { n: level, xp: num(xp) });
    if ($('progressPanel').hidden) return;          // the rest only when it's on screen
    renderTree();                                   // tree.js

    const pctIn = Math.floor(into / need * 100);
    $('levelCard').innerHTML = `
      <h3 class="chart-title">${T('Level')}</h3>
      <div class="lvl-head">
        <div class="lvl-num${level >= GOLD_LEVEL ? ' gold' : ''}"><small>${T('Level')}</small><b>${level}</b></div>
        <div class="lvl-info">
          <div class="lvl-bar" role="progressbar" aria-valuemin="0" aria-valuemax="${need}" aria-valuenow="${into}" aria-label="${T('Progress to level {n}', { n: level + 1 })}">
            <i style="width:${pctIn}%"></i>
          </div>
          <div class="lvl-nums"><span><b>${num(into)}</b> / ${num(need)} XP</span>
            <span>${T('{xp} XP to level {n}', { xp: num(need - into), n: level + 1 })}</span></div>
        </div>
      </div>
      <div class="lvl-foot">
        <span>${T('Total')} <b>${num(xp)} XP</b></span>
        <span class="lvl-rules">${T('Task')} +${XP_TASK} · ${T('Late task')} +${XP_LATE} · ${T('Routine day')} +${XP_ROUTINE_DAY}</span>
      </div>`;

    const s = rewardStats(), won = MEDALS.filter(m => state.medals[m.id]).length;
    $('medalCard').innerHTML = `
      <h3 class="chart-title">${T('Medals')}</h3>
      <p class="chart-hint">${T('{won} of {all} collected', { won, all: MEDALS.length })}</p>
      <ul class="medals">${MEDALS.map(m => medalTile(m, s)).join('')}</ul>`;
}

// what sits in a medal's circle: its emoji, or one of these
//   trio  three oranges stacked as an upside-down triangle
//   gold  a golden orange
//   logo  the MyTasky logo
function medalArt(m) {
    if (m.art === 'trio') return `<span class="m-trio">${'<i>🍊</i>'.repeat(3)}</span>`;
    if (m.art === 'gold') return `<span class="m-gold">🍊</span>`;
    if (m.art === 'logo') return `<img class="m-logo" src="img/logo.svg" alt="">`;
    return m.icon;
}

function medalTile(m, s) {
    const at = state.medals[m.id];
    if (at) return `<li class="medal won" title="${esc(m.desc)}">
        <span class="medal-icon">${medalArt(m)}</span><b>${esc(m.name)}</b><small>${esc(m.desc)}</small>
        <em>${T('Won {date}', { date: fmtDate(at, { day: 'numeric', month: 'short', year: 'numeric' }) })}</em></li>`;
    if (m.secret) return `<li class="medal locked secret"><span class="medal-icon">❔</span><b>${T('Secret medal')}</b><small>${T('Keep going, it will find you')}</small></li>`;
    const have = Math.min(s[m.of], m.goal);
    return `<li class="medal locked">
        <span class="medal-icon">${medalArt(m)}</span><b>${esc(m.name)}</b><small>${esc(m.desc)}</small>
        ${m.goal > 1 ? `<span class="medal-bar"><i style="width:${have / m.goal * 100}%"></i></span><em>${have} / ${m.goal}</em>` : `<em>${T('Not yet')}</em>`}</li>`;
}

// a routine day only pays out once it's over: look again every minute so midnight is noticed
setInterval(() => { const news = checkRewards(); if (news.up || news.fresh.length) { save(); render(); announce(news); } else renderGrowth(); }, 60000);

// on opening: medals earned while the app was closed (or by older data) — once every file has loaded
document.addEventListener('DOMContentLoaded', () => {
    const news = checkRewards();
    if (news.fresh.length || news.up) { save(); render(); }
    announce(news);
});

renderers.push(renderGrowth);