// ===== TESTS =====
// Open the app as  index.html?test  to run. Your real data is never touched:
// saving is switched off while tests run, and reloading the page brings everything back.
// The tests drive the app through the page (clicks, typing, forms) and only rely on
// these globals: state, save, commit, askConfirm, showNotice, askChoice, addFiles + the file store functions (putFile, getFile, deleteFile,
// allFileIds), the scratchpad (savePaint, padStrokes, padPast, padFuture) and the timer (tm, saveTimer,
// playAlarm, renderTimer).
//
// This file is the harness: the helpers, the stand-ins that keep your data safe, and the report.
// The tests themselves are in the *.test.js files next to it, one per part of the app. They are only
// loaded in test mode, one after another in the order below (the order matters: the in-app dialogs
// answer "yes" by themselves until app.test.js switches the real ones back on).
// Each one calls  testArea(async ({ helpers it needs }) => { ... }).

(() => {
    if (!new URLSearchParams(location.search).has('test')) return;
    const AREAS = ['tasks', 'routines', 'stats', 'progress', 'tools', 'app'];

    // ---------- tiny test harness ----------
    const results = [];
    let group = '';
    const section = name => { group = name; };   // the heading the next checks are listed under
    const sleep = ms => new Promise(r => setTimeout(r, ms));
    const q = s => document.querySelector(s);
    // really on screen? (an element can be flagged hidden and still be drawn if CSS overrides it)
    const shown = el => !!el && getComputedStyle(el).display !== 'none' && el.getClientRects().length > 0;
    const qa = s => [...document.querySelectorAll(s)];
    const check = (name, ok, detail = '') => {
        results.push({ group, name, ok: !!ok, detail: ok ? '' : String(detail) });
        window.__lastCheck = group + ' | ' + name;          // where the run is (handy if it ever gets stuck)
    };
    // checks about visible effects (breaking cards, confetti): they only play when someone can see them —
    // with the tab in the background, or with motion reduced, the app skips them on purpose
    const fxCheck = (name, ok, detail) => fxShown() ? check(name, ok, detail) : check(name + ' (skipped: effects not shown right now)', true);
    const fxShown = () => !unseen() && !calm();
    const eq = (name, got, want) => check(name, JSON.stringify(got) === JSON.stringify(want), `got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`);

    const pad = n => String(n).padStart(2, '0');
    const key = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
    const dayKey = (offset = 0) => { const d = new Date(); d.setDate(d.getDate() + offset); return key(d); };

    const click = sel => {          // SVG shapes (chart slices) have no .click(), so send a real click event
        const el = typeof sel === 'string' ? q(sel) : sel;
        el.click ? el.click() : el.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    };
    const view = v => click(`.view-btn[data-view="${v}"]`);
    const titles = () => qa('#list li.task .title').map(e => e.textContent);
    const card = title => qa('#list li.task').find(li => li.querySelector('.title').textContent === title);
    const task = title => state.tasks.find(t => t.title === title);
    const typeInto = (sel, value) => { const el = q(sel); el.value = value; el.dispatchEvent(new Event('input', { bubbles: true })); };
    const pick = (sel, value) => { const el = q(sel); el.value = value; el.dispatchEvent(new Event('change', { bubbles: true })); };
    // wait until something is true (slow machines / heavy PDF previews need longer than others)
    const until = async (fn, ms = 5000) => { const end = Date.now() + ms; while (!fn() && Date.now() < end) await sleep(25); return fn(); };
    // shown in the reward pop-up now, or waiting its turn
    const announced = s => q('#rewardPop').textContent.includes(s) || rewardQueue.some(m => m.includes(s));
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
        selecting = false; picked.clear();
        rewardQueue.length = 0;
        commit();
        view('tasks');
        click('.tab[data-f="all"]');
        typeInto('#search', ''); typeInto('#archiveSearch', '');
        const allChip = q('.chip[data-c="All"]'); if (allChip) allChip.click();
        document.activeElement.blur();
        qa('dialog[open]').forEach(d => d.close());
    }

    // ---------- stand-ins: nothing real gets saved, played or asked ----------
    const real = { save, sfx, ask: askConfirm, notice: showNotice, choice: askChoice };   // the app's own versions, to put back
    const counts = { timerSaves: 0, alarms: 0 };
    const played = [];                                   // the sounds that would have played, in order
    const lastSound = () => played[played.length - 1];
    const alerts = [];                                   // messages shown with showNotice
    const nativeCalls = [];                              // the browser's own confirm / alert / prompt (should stay empty)
    const fileStore = new Map();
    const freshTimer = () => ({ mode: 'stopwatch', sw: { running: false, startedAt: 0, base: 0, laps: [] }, cd: { running: false, endAt: 0, duration: 300000, left: 300000 } });
    function standIns() {
        // a silent stand-in for the speakers: the tests that play real sounds draw into it, nothing is heard,
        // and the browser has no reason to warn that sound was started without a click
        audioCtx = new OfflineAudioContext(2, 44100, 44100);
        save = () => {};                         // never write to your real storage
        savePaint = () => {};                    // ...including your scratchpad drawings
        saveTimer = () => { counts.timerSaves++; };   // ...and your stopwatch / timer
        playAlarm = () => { counts.alarms++; };
        sfx = (name, opts) => { played.push(name); };   // the tests stay silent; they only note which sound would play
        tm = freshTimer(); renderTimer();
        // ...and your attached files (kept in memory instead)
        putFile = (id, b) => { fileStore.set(id, b); return Promise.resolve(); };
        getFile = id => Promise.resolve(fileStore.get(id));
        deleteFile = id => { fileStore.delete(id); return Promise.resolve(); };
        allFileIds = () => Promise.resolve([...fileStore.keys()]);
        padStrokes = []; padPast = []; padFuture = [];
        // the app must never fall back to the browser's grey boxes
        window.confirm = m => { nativeCalls.push('confirm: ' + m); return true; };
        window.alert = m => { nativeCalls.push('alert: ' + m); };
        window.prompt = m => { nativeCalls.push('prompt: ' + m); return null; };
        // in-app dialogs: answer "yes" by themselves in the feature tests (app.test.js tests the real ones)
        askConfirm = () => Promise.resolve(true);
        showNotice = m => { alerts.push(m); return Promise.resolve(); };
    }

    // ---------- the test files ----------
    const areas = [];
    window.testArea = fn => areas.push(fn);
    const loadScript = name => new Promise((ok, fail) => {
        const s = document.createElement('script');
        s.src = `js/test/${name}.test.js`;
        s.onload = ok; s.onerror = () => fail(new Error(`could not load js/test/${name}.test.js`));
        document.body.appendChild(s);
    });
    const helpers = {
        q, qa, shown, check, fxCheck, fxShown, eq, sleep, pad, key, dayKey, click, view, titles, card, task, typeInto, pick,
        until, announced, key_, addTask, inlineEdit, drag, reset, section,
        played, lastSound, freshTimer, fileStore, nativeCalls, alerts, counts, real
    };
    async function run() {
        for (const name of AREAS) await loadScript(name);
        standIns();
        for (const area of areas) await area(helpers);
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