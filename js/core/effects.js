// ===== EFFECTS =====
// breakCard(el): the card cracks in the middle with a zigzag, its two halves tilt
// (broken ends down) and fall away. Returns a Promise that resolves when the
// element can be removed from the list.
// celebrate(from, size): confetti bursts out of `from` and the progress card glows.
// slidingTabs(bar): the highlight of the selected tab slides over to the next one you pick.

// keep things still: the computer asks for less motion, or Settings → Effects is off
const osReducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
function effectsOn() { return typeof state === 'undefined' || state.effects !== false; }
function calm() { return osReducedMotion || !effectsOn(); }
const wait = ms => new Promise(r => setTimeout(r, ms));
// resolves when an animation ends — or once its time is up, because a browser tab in the
// background pauses animations and would otherwise never report that they finished
const ended = (anim, ms) => Promise.race([anim.finished.catch(() => { }), wait(ms + 60)]);
// nobody can see the page (another tab is in front): skip the show, just do the work
const unseen = () => document.hidden;

function fxLayer() {
    let layer = document.querySelector('.fx-layer');
    if (!layer) { layer = document.createElement('div'); layer.className = 'fx-layer'; document.body.appendChild(layer); }
    return layer;
}

// zigzag crack from top to bottom around x = cx
function crackEdge(cx, h) {
    const steps = Math.max(4, Math.round(h / 12)), pts = [];
    for (let i = 0; i <= steps; i++) {
        const jag = i === 0 || i === steps ? 0 : (i % 2 ? 7 : -7) + (Math.random() * 4 - 2);
        pts.push([cx + jag, (h * i) / steps]);
    }
    return pts;
}
const polygon = pts => `polygon(${pts.map(([x, y]) => `${x}px ${y}px`).join(',')})`;

// shrink the card's slot so the list slides up smoothly
function collapse(el, height) {
    const gap = parseFloat(getComputedStyle(el.parentElement).rowGap) || 0;
    el.style.overflow = 'hidden';
    return el.animate([
        { height: height + 'px', marginBottom: '0px' },
        { height: '0px', paddingTop: '0px', paddingBottom: '0px', marginBottom: -gap + 'px' }
    ], { duration: 200, easing: 'ease-out', fill: 'forwards' });
}

function breakCard(el) {
    if (!el || unseen() || !effectsOn()) return Promise.resolve();
    el.style.pointerEvents = 'none';
    const r = el.getBoundingClientRect();

    if (calm()) return ended(el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 120, fill: 'forwards' }), 120);

    const w = r.width, h = r.height;
    const edge = crackEdge(w * (0.45 + Math.random() * 0.1), h);
    const shapes = [
        [[0, 0], ...edge, [0, h]],   // left half
        [[w, 0], ...edge, [w, h]]    // right half
    ];

    const layer = fxLayer();
    shapes.forEach((shape, i) => {
        const piece = el.cloneNode(true);
        piece.removeAttribute('data-id');
        piece.classList.add('fx-piece');
        piece.style.cssText += `;position:fixed;left:${r.left}px;top:${r.top}px;width:${w}px;height:${h}px;
            margin:0;animation:none;clip-path:${polygon(shape)};transform-origin:${i ? '100%' : '0%'} 50%`;
        layer.appendChild(piece);

        const side = i ? 1 : -1;                         // left half drifts left, right half right
        const rot = (i ? -1 : 1) * (22 + Math.random() * 14); // broken ends tip downwards
        const anim = piece.animate([
            { transform: 'translate(0,0) rotate(0deg)', opacity: 1, easing: 'ease-out' },
            // 1) crack: halves part a few pixels
            { transform: `translate(${side * 4}px,0) rotate(${rot * 0.06}deg)`, opacity: 1, offset: 0.12 },
            { transform: `translate(${side * 4}px,0) rotate(${rot * 0.06}deg)`, opacity: 1, offset: 0.2, easing: 'ease-in-out' },
            // 2) broken ends tip down
            { transform: `translate(${side * 14}px,${h * 0.35}px) rotate(${rot * 0.75}deg)`, opacity: 1, offset: 0.5, easing: 'cubic-bezier(.5,0,1,.5)' },
            // 3) fall away
            { transform: `translate(${side * 34}px,${h + 180}px) rotate(${rot * 1.1}deg)`, opacity: 0 }
        ], { duration: 1050, fill: 'forwards' });
        ended(anim, 1050).then(() => piece.remove());
    });

    el.style.visibility = 'hidden';
    // (if the list was redrawn meanwhile, the card is already gone: nothing left to fold away)
    return wait(260).then(() => el.isConnected ? ended(collapse(el, h), 200) : undefined);
}

// break several elements one after another (e.g. emptying the archive)
// never fails: whatever goes wrong with the show, the delete itself still happens
function breakAll(els, stagger = 90) {
    if (unseen()) return Promise.resolve();
    const one = el => { try { return Promise.resolve(breakCard(el)).catch(() => { }); } catch (e) { return Promise.resolve(); } };
    return Promise.all([...els].map((el, i) => i && stagger ? wait(i * stagger).then(() => one(el)) : one(el)));
}

// ===== POP-UP DIALOGS =====
// popOpen(dialog, button): the dialog grows out of the button that opened it (button is optional).
// popClose(dialog): it shrinks back into that button, then closes.
// wireDialog(dialog, { openBtn, closeBtn, onOpen }): the usual buttons + backdrop click, in one line.
// Esc goes through popClose too, so every way of closing looks the same.

// where the dialog grows from: its button — or, if there is none (or it was redrawn away), a gentle zoom
function popTransform(dlg) {
    if (!dlg._from || !dlg._from.isConnected) return 'scale(.92)';
    const d = dlg.getBoundingClientRect(), b = dlg._from.getBoundingClientRect();
    const dx = (b.left + b.width / 2) - (d.left + d.width / 2);
    const dy = (b.top + b.height / 2) - (d.top + d.height / 2);
    return `translate(${dx}px,${dy}px) scale(${Math.max(b.width / d.width, 0.04)})`;
}

function popOpen(dlg, from, { quiet = false } = {}) {   // quiet: no sound, no grow (e.g. Settings coming back after a reload)
    // still shrinking away from the last time? finish that now, so its late close can't shut this one
    if (dlg.open) { dlg.getAnimations({ subtree: true }).forEach(a => a.cancel()); dlg._closing = false; dlg.close(); }
    dlg._from = from;
    dlg.showModal();
    if (!quiet && !('ownSound' in dlg.dataset)) sfx('open');     // (the question box picks its own sound, modal.js)
    placeSliders();                // tab bars inside it (e.g. the timer) find their spot
    if (!dlg._popReady) {          // Esc goes the same way as every other close (popClose)
        dlg._popReady = true;
        dlg.addEventListener('cancel', e => { e.preventDefault(); popClose(dlg); });
    }
    if (quiet || calm() || unseen()) return;
    dlg.animate([
        { transform: popTransform(dlg), opacity: 0 },
        { opacity: 1, offset: 0.35 },
        { transform: 'scale(1.012)', offset: 0.75 },   // tiny overshoot, then settle
        { transform: 'none', opacity: 1 }
    ], { duration: 340, easing: 'cubic-bezier(.2,.8,.2,1)' });
    dlg.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 300, pseudoElement: '::backdrop' });
}

// wire up a pop-up: the button that opens it (onOpen draws it first), its ✕ button, and a click on the dim backdrop
function wireDialog(dlg, { openBtn, closeBtn, onOpen } = {}) {
    if (openBtn) openBtn.addEventListener('click', () => { if (onOpen) onOpen(); popOpen(dlg, openBtn); });
    if (closeBtn) closeBtn.addEventListener('click', () => popClose(dlg));
    dlg.addEventListener('click', e => { if (e.target === dlg) popClose(dlg); });
}

function popClose(dlg) {
    if (!dlg.open || dlg._closing) return;
    if (!('ownSound' in dlg.dataset)) sfx('close');
    if (calm() || unseen()) return dlg.close();     // nobody sees it shrink (e.g. a tab in the background): just close
    dlg._closing = true;
    dlg.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 220, pseudoElement: '::backdrop', fill: 'forwards' });
    const shrink = dlg.animate([
        { transform: 'none', opacity: 1 },
        { opacity: 1, offset: 0.6 },
        { transform: popTransform(dlg), opacity: 0 }
    ], { duration: 240, easing: 'cubic-bezier(.4,0,.8,.4)', fill: 'forwards' });
    // close when the animation ends — or after its time is up, if the browser is slow to report it
    // (a heavy PDF preview can delay that report)
    // (if a new dialog cancels this animation, its promise rejects — that's fine, ignore it)
    Promise.race([shrink.finished.catch(() => { }), wait(280)]).then(() => {
        if (!dlg._closing) return;
        dlg.close();
        dlg.getAnimations({ subtree: true }).forEach(a => a.cancel()); // incl. the ::backdrop fade
        dlg._closing = false;
    });
}

// ----- celebration -----
// Confetti in the app's warm colors pops up out of the button you pressed, then flutters down.
// size 'big' (everything done), 'small' (today's tasks done) or 'tiny' (any task ticked off: a little pop
// right at the tick, no glow). Reduced motion: only a soft glow (none for 'tiny').
const CONFETTI_COLORS = ['--orange', '--prio-1', '--hm-2', '--lap-4', '--prio-3', '--cat-7'];
function celebrate(from, size = 'big') {
    const tiny = size === 'tiny';
    const card = document.querySelector('.progress-card');
    if (card && !tiny) { card.classList.remove('party'); void card.offsetWidth; card.classList.add('party'); }
    if (calm() || unseen()) return;

    const origin = from && from.isConnected ? from : card;
    if (!origin) return;
    const r = origin.getBoundingClientRect(), x0 = r.left + r.width / 2, y0 = r.top + r.height / 2;
    const css = getComputedStyle(document.body);
    const colors = [...CONFETTI_COLORS.map(v => css.getPropertyValue(v).trim()).filter(Boolean), '#ffffff'];
    const big = size === 'big', count = big ? 90 : tiny ? 14 : 38, power = big ? 1 : tiny ? 0.3 : 0.7;
    const layer = fxLayer();

    for (let i = 0; i < count; i++) {
        const bit = document.createElement('i');
        const kind = Math.random();
        const [w, h] = (kind < 0.3 ? [7, 7] : kind < 0.75 ? [6, 10] : [4, 13]).map(n => tiny ? Math.ceil(n * 0.7) : n);   // dots, flakes, strips
        bit.className = 'confetti' + (kind < 0.3 ? ' round' : '');
        bit.style.cssText = `width:${w}px;height:${h}px;background:${colors[i % colors.length]}`;
        layer.appendChild(bit);

        const angle = (-90 + (Math.random() * 2 - 1) * (big ? 75 : 55)) * Math.PI / 180;   // mostly upwards
        const speed = (140 + Math.random() * 230) * power;
        const dx = Math.cos(angle) * speed, dy = Math.sin(angle) * speed;
        const fall = dy + (tiny ? 50 + Math.random() * 40 : 280 + Math.random() * 260), drift = dx * 1.5 + (Math.random() * 60 - 30) * (tiny ? 0.3 : 1);
        const spin = (Math.random() < 0.5 ? -1 : 1) * (360 + Math.random() * 720);
        const flip = 2 + Math.floor(Math.random() * 4);                          // flutter: flips over a few times
        const at = (x, y) => `translate(${x0 + x - w / 2}px,${y0 + y - h / 2}px)`;
        const dur = tiny ? 650 + Math.random() * 300 : 1500 + Math.random() * 900;
        const fly = bit.animate([
            { transform: `${at(0, 0)} rotate(0deg) rotateX(0deg)`, opacity: 1, easing: 'cubic-bezier(.2,.75,.35,1)' },
            { transform: `${at(dx, dy)} rotate(${spin * 0.35}deg) rotateX(${flip * 120}deg)`, opacity: 1, offset: 0.28, easing: 'cubic-bezier(.45,0,.85,.6)' },
            { transform: `${at(drift, fall)} rotate(${spin}deg) rotateX(${flip * 360}deg)`, opacity: 0 }
        ], { duration: dur, delay: Math.random() * 90, fill: 'both' });
        ended(fly, dur + 90).then(() => bit.remove());
    }
}

// ----- sliding tab highlight -----
// Instead of each tab lighting up on its own, one highlight ("pill") glides from the old tab
// to the new one. It follows the .on class, so the code that switches tabs doesn't need to know.
//   behind (default): the pill sits under the buttons — for the joined tab bars
//   over: an outline on top of the buttons — for the separate Tasks / Routines / ... buttons
// On the priority tabs the pill also fades into that priority's color.
const sliderPlacers = [];
function placeSliders() { sliderPlacers.forEach(f => f()); }   // after a view or dialog shows up
function slidingTabs(bar, { over = false } = {}) {
    if (!bar || bar.classList.contains('has-slider')) return;
    const pill = document.createElement('span');
    pill.className = 'tab-slider' + (over ? ' over' : '');
    pill.setAttribute('aria-hidden', 'true');
    pill.innerHTML = '<i class="l-plain"></i><i class="l-1"></i><i class="l-2"></i><i class="l-3"></i>';
    bar.prepend(pill);
    bar.classList.add('has-slider');

    let placed = false;        // false → jump into place without sliding (first time, or after being hidden)
    const place = () => {
        const btn = [...bar.children].find(el => el.classList.contains('on') && el !== pill);
        if (!btn || !bar.offsetWidth) { placed = false; pill.style.opacity = btn ? '' : '0'; return; }
        const slide = placed && !calm();
        if (!slide) pill.style.transition = 'none';
        pill.style.opacity = '';
        pill.style.width = btn.offsetWidth + 'px';
        pill.style.height = btn.offsetHeight + 'px';
        pill.style.transform = `translate(${btn.offsetLeft}px,${btn.offsetTop}px)`;
        pill.dataset.look = bar.id === 'tabs' && ['1', '2', '3'].includes(btn.dataset.f) ? btn.dataset.f : 'plain';
        if (!slide) { void pill.offsetWidth; pill.style.transition = ''; }
        placed = true;
    };
    new MutationObserver(place).observe(bar, { subtree: true, attributes: true, attributeFilter: ['class'] });
    new ResizeObserver(place).observe(bar);
    sliderPlacers.push(place);
    place();
}
document.querySelectorAll('.tabs').forEach(bar => slidingTabs(bar));
document.addEventListener('visibilitychange', placeSliders);
slidingTabs(document.getElementById('views'), { over: true });